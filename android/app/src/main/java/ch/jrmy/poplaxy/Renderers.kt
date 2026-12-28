package ch.jrmy.poplaxy

import android.content.Context
import android.media.MediaFormat
import android.os.Handler
import androidx.annotation.OptIn
import androidx.media3.common.Format
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.common.util.Util
import androidx.media3.decoder.DecoderInputBuffer
import androidx.media3.exoplayer.DecoderReuseEvaluation
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.FormatHolder
import androidx.media3.exoplayer.Renderer
import androidx.media3.exoplayer.audio.AudioOutputProvider
import androidx.media3.exoplayer.audio.AudioSink
import androidx.media3.exoplayer.audio.AudioTrackAudioOutputProvider
import androidx.media3.exoplayer.audio.DefaultAudioSink
import androidx.media3.exoplayer.audio.ForwardingAudioOutputProvider
import androidx.media3.exoplayer.audio.TeeAudioProcessor
import androidx.media3.exoplayer.mediacodec.MediaCodecSelector
import androidx.media3.exoplayer.mediacodec.MediaCodecUtil
import androidx.media3.exoplayer.video.MediaCodecVideoRenderer
import androidx.media3.exoplayer.video.VideoRendererEventListener
import java.nio.ByteBuffer

/** Dolby Vision of the 4K discs (profile 7): an HDR10 picture any HEVC decoder reads, and a layer on top it ignores. */
fun hasHdr10Inside(codecs: String?) = codecs != null && Regex("dv(he|h1)\\.07\\..*").matches(codecs)

/** Those of Media3, with what some TVs and phones need. */
@OptIn(UnstableApi::class)
class Renderers(context: Context, private val meter: LevelMeter?) : DefaultRenderersFactory(context) {
    init {
        setExtensionRendererMode(EXTENSION_RENDERER_MODE_ON) // FFmpeg, after the decoders of the device
    }

    var video: Video? = null
        private set

    override fun buildVideoRenderers(
        context: Context,
        extensionRendererMode: Int,
        mediaCodecSelector: MediaCodecSelector,
        enableDecoderFallback: Boolean,
        eventHandler: Handler,
        eventListener: VideoRendererEventListener,
        allowedVideoJoiningTimeMs: Long,
        out: ArrayList<Renderer>
    ) {
        val builder = MediaCodecVideoRenderer.Builder(context)
            .setCodecAdapterFactory(codecAdapterFactory)
            .setMediaCodecSelector(mediaCodecSelector)
            .setAllowedJoiningTimeMs(allowedVideoJoiningTimeMs)
            .setEnableDecoderFallback(enableDecoderFallback)
            .setEventHandler(eventHandler)
            .setEventListener(eventListener)
            .setMaxDroppedFramesToNotify(MAX_DROPPED_VIDEO_FRAME_COUNT_TO_NOTIFY)
        out.add(Video(context, builder).also { video = it })
    }

    /** Pixels to cut on each side of the picture. */
    class Cut(val x: Int, val y: Int)

    /** Can have the decoder cut the picture (HevcCrop.kt). It starts again for that: the player has to seek right after. */
    class Video(private val context: Context, builder: Builder) : MediaCodecVideoRenderer(builder) {
        private var cut: Cut? = null // playback thread

        // Media3 gives up on this Dolby Vision without a decoder for it: a black screen.
        private fun readable(format: Format): Format {
            if (format.sampleMimeType != MimeTypes.VIDEO_DOLBY_VISION || !hasHdr10Inside(format.codecs)) return format
            val decoders = MediaCodecUtil.getDecoderInfos(MimeTypes.VIDEO_DOLBY_VISION, false, false)
            if (decoders.any { it.isFormatFunctionallySupported(context, format) }) return format
            return format.buildUpon().setSampleMimeType(MimeTypes.VIDEO_H265).setCodecs(null).build()
        }

        override fun supportsFormat(mediaCodecSelector: MediaCodecSelector, format: Format) =
            super.supportsFormat(mediaCodecSelector, readable(format))

        override fun onInputFormatChanged(formatHolder: FormatHolder): DecoderReuseEvaluation? {
            formatHolder.format = formatHolder.format?.let(::readable)
            return super.onInputFormatChanged(formatHolder)
        }

        override fun handleMessage(messageType: Int, message: Any?) {
            if (messageType != MSG_CUT) return super.handleMessage(messageType, message)
            cut = message as Cut?
            releaseCodec()
        }

        override fun getMediaFormat(
            format: Format,
            codecMimeType: String,
            codecMaxValues: CodecMaxValues,
            codecOperatingRate: Float,
            deviceNeedsNoPostProcessWorkaround: Boolean,
            tunnelingAudioSessionId: Int
        ): MediaFormat = super.getMediaFormat(
            format,
            codecMimeType,
            codecMaxValues,
            codecOperatingRate,
            deviceNeedsNoPostProcessWorkaround,
            tunnelingAudioSessionId
        ).apply {
            val cut = cut ?: return@apply
            val header = format.initializationData.firstOrNull()?.let { HevcCrop.cut(it, cut.x, cut.y) } ?: return@apply
            setByteBuffer("csd-0", ByteBuffer.wrap(header))
        }

        // Most videos repeat their header along the way.
        override fun onQueueInputBuffer(buffer: DecoderInputBuffer) {
            super.onQueueInputBuffer(buffer)
            val cut = cut ?: return
            val data = buffer.data ?: return
            if (!buffer.isKeyFrame || buffer.isEncrypted) return
            val bytes = ByteArray(data.remaining()).also(data.duplicate()::get)
            val changed = HevcCrop.cut(bytes, cut.x, cut.y) ?: return
            if (changed.size > data.capacity()) return
            data.clear()
            data.put(changed)
            data.flip()
        }
    }

    // Some TVs give 1 MB to the sound: Media3 asks for 2 to 4 with DTS-HD, and its own retries never go low enough.
    override fun buildAudioSink(context: Context, enableFloatOutput: Boolean, enableAudioOutputPlaybackParams: Boolean): AudioSink =
        DefaultAudioSink.Builder(context)
            .setEnableFloatOutput(enableFloatOutput)
            .setEnableAudioOutputPlaybackParameters(enableAudioOutputPlaybackParams)
            .setAudioOutputProvider(SmallerBuffer(AudioTrackAudioOutputProvider.Builder(context).build()))
            .apply { meter?.let { setAudioProcessors(arrayOf(TeeAudioProcessor(it))) } }
            .build()

    private class SmallerBuffer(provider: AudioOutputProvider) : ForwardingAudioOutputProvider(provider) {
        override fun getAudioOutput(config: AudioOutputProvider.OutputConfig) = try {
            super.getAudioOutput(config)
        } catch (error: AudioOutputProvider.InitializationException) {
            // PCM must hold whole frames, and Media3 already retries it well.
            if (Util.isEncodingLinearPcm(config.encoding) || config.bufferSize <= SMALL_BUFFER) throw error
            super.getAudioOutput(config.buildUpon().setBufferSize(SMALL_BUFFER).build())
        }
    }

    companion object {
        const val MSG_CUT = Renderer.MSG_CUSTOM_BASE + 1 // the first one is taken by Media3
        private const val SMALL_BUFFER = 512 * 1024 // bytes: Android rounds up to a power of two, and 1 MB does not fit in 1 MB
    }
}
