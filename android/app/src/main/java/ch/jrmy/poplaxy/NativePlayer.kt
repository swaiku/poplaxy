package ch.jrmy.poplaxy

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.PixelCopy
import android.view.Surface
import android.view.SurfaceView
import androidx.annotation.OptIn
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.ColorInfo
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.TrackSelectionOverride
import androidx.media3.common.Tracks
import androidx.media3.common.VideoSize
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.SeekParameters
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.CaptionStyleCompat
import androidx.media3.ui.PlayerView
import androidx.media3.ui.SubtitleView
import org.json.JSONArray
import org.json.JSONObject

/** Media3 behind the same contract as mpv on Linux: commands come in, pieces of state go out. */
@OptIn(UnstableApi::class)
class NativePlayer(private val context: Context, private val view: PlayerView, private val emit: (JSONObject) -> Unit) {
    private var player: ExoPlayer? = null
    private var url = ""
    private var external: String? = null
    private val clock = Handler(Looper.getMainLooper())
    private val tick = object : Runnable {
        override fun run() {
            player?.let { if (it.isPlaying) emit(JSONObject().put("pos", it.currentPosition / 1000.0).putOpt("level", level(it))) }
            clock.postDelayed(this, if (meter == null) POSITION_EVERY else LEVEL_EVERY)
        }
    }

    private var meter: LevelMeter? = null

    // The position of an HLS radio is that of a window that moves: the last level is close enough.
    private fun level(player: ExoPlayer) = meter?.at(if (player.isCurrentMediaItemDynamic) null else player.currentPosition)

    fun handle(command: String, value: Any?) {
        if (command == "load") return load(value as JSONObject)
        val player = player ?: return
        when (command) {
            "stop" -> stop()

            "pause" -> player.playWhenReady = value != true

            "seek" -> player.seekTo(((value as Number).toDouble() * 1000).toLong())

            "sub" -> select(C.TRACK_TYPE_TEXT, value as? String)

            "audio" -> select(C.TRACK_TYPE_AUDIO, value as? String)

            "addsub" -> addSubtitle(value as JSONObject)

            "substyle" -> subtitleStyle(value as JSONObject)

            "aspect" -> imageFormat(value as String)

            "lift" -> {
                lifted = value == true
                placeSubtitles()
            }
        }
    }

    private var lifted = false
    private var subtitlePosition = SubtitleView.DEFAULT_BOTTOM_PADDING_FRACTION

    private fun placeSubtitles() =
        view.subtitleView?.setBottomPaddingFraction(if (lifted) maxOf(ABOVE_CONTROLS, subtitlePosition) else subtitlePosition)

    private fun subtitleStyle(style: JSONObject) {
        val subtitles = view.subtitleView ?: return
        val color = { key: String -> Color.parseColor(style.getString(key)) }
        val background = color("background")
        val edge = when (style.getString("edge")) {
            "outline" -> CaptionStyleCompat.EDGE_TYPE_OUTLINE
            "shadow" -> CaptionStyleCompat.EDGE_TYPE_DROP_SHADOW
            else -> CaptionStyleCompat.EDGE_TYPE_NONE
        }
        subtitles.setStyle(
            CaptionStyleCompat(
                color("color"),
                Color.argb(style.getInt("opacity") * 255 / 100, Color.red(background), Color.green(background), Color.blue(background)),
                Color.TRANSPARENT,
                edge,
                color("edgeColor"),
                if (style.getBoolean("bold")) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
            )
        )
        subtitles.setFractionalTextSize(SubtitleView.DEFAULT_TEXT_SIZE_FRACTION * style.getDouble("size").toFloat())
        subtitles.setApplyEmbeddedStyles(style.getBoolean("original"))
        subtitlePosition = style.getInt("position") / 100f
        placeSubtitles()
    }

    private val frame get() = view.findViewById<AspectRatioFrameLayout>(androidx.media3.ui.R.id.exo_content_frame)
    private var crop: CropView? = null
    private var format = "fit"

    private fun imageFormat(wanted: String) {
        format = wanted
        clock.removeCallbacks(measure)
        if (STRETCHES_CROPS && format == "fill") return if (isHdr() && header() != null) cropWithDecoder() else cropWithGpu()
        stopGpu()
        cut(null)
        place()
    }

    /** Also after each change of size: the view then goes back to the shape of the video. */
    private fun place() {
        if (crop != null) return
        view.resizeMode = when (format) {
            "fill" -> AspectRatioFrameLayout.RESIZE_MODE_ZOOM
            "stretch" -> AspectRatioFrameLayout.RESIZE_MODE_FILL
            else -> AspectRatioFrameLayout.RESIZE_MODE_FIT
        }
        val ratio = format.split(":").mapNotNull(String::toFloatOrNull)
        frame.setAspectRatio(if (ratio.size == 2) ratio[0] / ratio[1] else player?.videoSize?.let(::shape) ?: return)
    }

    private fun shape(video: VideoSize) = if (video.height > 0) video.width * video.pixelWidthHeightRatio / video.height else 0f

    private var renderer: Renderers.Video? = null
    private var isCut = false
    private var bars = Bars()

    private fun isHdr() = player?.videoFormat?.let {
        it.sampleMimeType == MimeTypes.VIDEO_DOLBY_VISION || ColorInfo.isTransferHdr(it.colorInfo)
    } == true

    /** That of the video, when the decoder can be asked to cut the picture. */
    private fun header() = player?.videoFormat?.initializationData?.firstOrNull()?.takeIf { HevcCrop.cut(it, 0, 0) != null }

    /** Keeps HDR and Dolby Vision, but only cuts once: the bars are looked for on the whole picture. */
    private fun cropWithDecoder() {
        val video = player?.videoSize ?: return
        if (isCut || video.height == 0) return
        bars = Bars()
        if (shape(video) > screen() * WIDER) cutToScreen(0f) else measure.run()
    }

    private fun screen() = view.width.toFloat() / view.height

    private val measure = object : Runnable {
        override fun run() {
            val surface = (view.videoSurfaceView as SurfaceView).holder.surface
            val video = player?.videoSize ?: return
            if (!surface.isValid || video.height == 0) return
            val seen = Bitmap.createBitmap(COLUMNS, video.height, Bitmap.Config.ARGB_8888)
            PixelCopy.request(surface, seen, { result ->
                if (format != "fill" || isCut || player == null) return@request
                if (result != PixelCopy.SUCCESS) return@request cropWithGpu()
                val pixels = IntArray(seen.width * seen.height).also { seen.getPixels(it, 0, seen.width, 0, 0, seen.width, seen.height) }
                val rows = IntArray(seen.height) { y ->
                    (0 until COLUMNS).maxOf { x -> pixels[y * COLUMNS + x].let { maxOf(Color.red(it), Color.green(it), Color.blue(it)) } }
                }
                val bar = bars.next(rows)
                // Dark scenes say nothing: as long as it takes.
                if (bars.seen < Bars.ENOUGH) {
                    clock.postDelayed(this, MEASURE_EVERY)
                } else if (bar > 0) {
                    cutToScreen(bar)
                }
            }, clock)
        }
    }

    private fun cutToScreen(bar: Float) {
        val video = player?.videoSize ?: return
        val (across, down) = visible(shape(video), screen(), bar)
        val side = { size: Int, shown: Float -> (size * (1 - shown) / 4).toInt() * 2 }
        cut(Renderers.Cut(side(video.width, across), side(video.height, down)))
        place()
    }

    private fun cut(cut: Renderers.Cut?) {
        if (cut == null && !isCut) return
        val player = player ?: return
        player.createMessage(renderer ?: return).setType(Renderers.MSG_CUT).setPayload(cut).send()
        // The decoder can only start at a whole picture: a few seconds seen again, rather than as many without any picture.
        player.setSeekParameters(SeekParameters.PREVIOUS_SYNC)
        player.seekTo(player.currentPosition)
        player.setSeekParameters(SeekParameters.DEFAULT)
        isCut = cut != null
    }

    /** Also cuts the bars that are part of the picture. HDR is turned into ordinary colors on the way. */
    private fun cropWithGpu() {
        val player = player ?: return
        val video = player.videoSize
        val format = player.videoFormat
        // The colors of this Dolby Vision only make sense to the video chip: rather bars than a green picture.
        if (crop != null || video.height == 0 || format?.codecs?.matches(OWN_COLORS) == true) return
        val light = when (format?.colorInfo?.colorTransfer) {
            C.COLOR_TRANSFER_ST2084 -> CropView.Light.PQ
            C.COLOR_TRANSFER_HLG -> CropView.Light.HLG
            else -> CropView.Light.SDR
        }
        view.resizeMode = AspectRatioFrameLayout.RESIZE_MODE_FILL
        val picture = CropView.Picture(shape(video), video.height, light)
        crop = CropView(
            context,
            picture,
            object : CropView.Listener {
                override fun onInput(surface: Surface) = player.setVideoSurface(surface)

                override fun onInputLost(surface: Surface) = player.clearVideoSurface(surface)

                override fun onUseless() = imageFormat("fit")
            }
        ).also { frame.addView(it, 1) } // under the subtitles
    }

    private fun stopGpu() {
        val view = crop ?: return
        crop = null
        player?.setVideoSurfaceView(this.view.videoSurfaceView as SurfaceView)
        frame.removeView(view)
    }

    fun pause() = player?.pause()

    private fun load(request: JSONObject) {
        stop()
        url = request.getString("url")
        // The addresses come from addons: never a local file.
        if (!isHttp(url)) return fail("invalid address")
        val headers = request.optJSONObject("headers") ?: JSONObject()
        val http = DefaultHttpDataSource.Factory()
            .setAllowCrossProtocolRedirects(true)
            .setDefaultRequestProperties(headers.keys().asSequence().associateWith { headers.getString(it) })
        meter = if (request.optBoolean("levels")) LevelMeter() else null
        val renderers = Renderers(context, meter)
        player = ExoPlayer.Builder(context, renderers)
            .setMediaSourceFactory(DefaultMediaSourceFactory(DefaultDataSource.Factory(context, http)))
            .setAudioAttributes(AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MOVIE).build(), true)
            .build().apply {
                addListener(listener)
                // From the beginning, or from the present for a live stream, whose beginning may be hours ago.
                val start = request.optDouble("start", 0.0)
                setMediaItem(MediaItem.fromUri(url), if (start > 0) (start * 1000).toLong() else C.TIME_UNSET)
                prepare()
                play()
            }
        renderer = renderers.video
        view.player = player
        view.resizeMode = AspectRatioFrameLayout.RESIZE_MODE_FIT
        view.visibility = PlayerView.VISIBLE
        view.keepScreenOn = true
        clock.post(tick)
    }

    private fun stop() {
        clock.removeCallbacks(tick)
        clock.removeCallbacks(measure)
        stopGpu()
        view.player = null
        view.visibility = PlayerView.GONE
        view.keepScreenOn = false
        player?.release()
        player = null
        renderer = null
        isCut = false
        format = "fit"
        external = null
    }

    private fun fail(message: String) = emit(JSONObject().put("error", message))

    private val listener = object : Player.Listener {
        override fun onPlayerError(error: PlaybackException) =
            fail("the source does not answer or is not supported (${error.errorCodeName})")

        override fun onPlaybackStateChanged(state: Int) {
            val player = player ?: return
            emit(
                JSONObject().put("buffering", state == Player.STATE_BUFFERING).put("ended", state == Player.STATE_ENDED)
                    .put("dur", if (player.duration == C.TIME_UNSET) 0 else player.duration / 1000.0)
            )
        }

        override fun onVideoSizeChanged(size: VideoSize) {
            clock.post(::place) // after the view, which hears about it too
        }

        // Also when another app takes the sound.
        override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) = emit(JSONObject().put("paused", !playWhenReady))

        // What a radio is playing.
        override fun onMediaMetadataChanged(metadata: MediaMetadata) =
            emit(JSONObject().put("song", listOfNotNull(metadata.artist, metadata.title).joinToString(" - ")))

        override fun onTracksChanged(tracks: Tracks) {
            // The added subtitle shows up here: select it once.
            val added = tracks.groups.find { it.type == C.TRACK_TYPE_TEXT && isExternal(it) }
            if (added != null && !added.isSelected && pendingExternal) {
                pendingExternal = false
                return override(added, 0)
            }
            val list = JSONArray()
            tracks.groups.forEachIndexed { g, group ->
                val type = when (group.type) {
                    C.TRACK_TYPE_AUDIO -> "audio"
                    C.TRACK_TYPE_TEXT -> "sub"
                    else -> return@forEachIndexed
                }
                for (t in 0 until group.length) {
                    val format = group.getTrackFormat(t)
                    if (!group.isTrackSupported(t)) continue
                    list.put(
                        JSONObject().put("id", "$g:$t").put("type", type).put("lang", format.language ?: "").put(
                            "title",
                            format.label ?: ""
                        )
                            .put("selected", group.isTrackSelected(t)).put("forced", format.selectionFlags and C.SELECTION_FLAG_FORCED != 0)
                            .put("codec", format.codecs ?: format.sampleMimeType ?: "") // converted subtitles keep their format in codecs
                            .put("external", if (isExternal(group)) external else "")
                    )
                }
            }
            emit(JSONObject().put("tracks", list))
        }
    }

    private var pendingExternal = false

    private fun isExternal(group: Tracks.Group) = group.getTrackFormat(0).id?.endsWith(EXTERNAL) == true

    private fun override(group: Tracks.Group, track: Int) {
        val player = player ?: return
        player.trackSelectionParameters = player.trackSelectionParameters.buildUpon()
            .setTrackTypeDisabled(group.type, false)
            .setOverrideForType(TrackSelectionOverride(group.mediaTrackGroup, track))
            .build()
    }

    private fun select(type: Int, id: String?) {
        val player = player ?: return
        if (id == null) {
            player.trackSelectionParameters = player.trackSelectionParameters.buildUpon().setTrackTypeDisabled(type, true).build()
            return
        }
        val (group, track) = id.split(":").map(String::toInt)
        player.currentTracks.groups.getOrNull(group)?.let { override(it, track) }
    }

    /** Media3 wants external subtitles from the start: open the video again at the same position. */
    private fun addSubtitle(subtitle: JSONObject) {
        val player = player ?: return
        val address = subtitle.getString("url")
        if (!isHttp(address)) return
        val mime = when (address.substringBefore('?').substringAfterLast('.').lowercase()) {
            "vtt" -> MimeTypes.TEXT_VTT
            "ass", "ssa" -> MimeTypes.TEXT_SSA
            else -> MimeTypes.APPLICATION_SUBRIP
        }
        external = address
        pendingExternal = true
        val track =
            MediaItem.SubtitleConfiguration.Builder(Uri.parse(address)).setId(EXTERNAL).setMimeType(mime).setLanguage(
                subtitle.optString("lang")
            ).build()
        player.setMediaItem(MediaItem.Builder().setUri(url).setSubtitleConfigurations(listOf(track)).build(), player.currentPosition)
        player.prepare()
    }

    private companion object {
        const val EXTERNAL = "poplaxy-sub"
        const val POSITION_EVERY = 250L // ms
        const val LEVEL_EVERY = 200L // ms: each one draws the page again
        const val ABOVE_CONTROLS = 0.24f // share of the height
        const val WIDER = 1.01f // than the screen, from which there is something to cut on the sides
        const val COLUMNS = 32 // looked at to find the black bars
        const val MEASURE_EVERY = 400L // ms
        val OWN_COLORS = Regex("dv(he|h1|av|a1)\\.05.*")

        // shortcut: only the chip seen doing it (Vestel Cosmos), add the others when someone reports a stretched "Fill the screen".
        val STRETCHES_CROPS = Build.HARDWARE == "m7322"

        fun isHttp(url: String) = Uri.parse(url).scheme?.lowercase() in listOf("http", "https")
    }
}
