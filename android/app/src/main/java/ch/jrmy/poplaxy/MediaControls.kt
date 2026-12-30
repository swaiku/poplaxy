package ch.jrmy.poplaxy

import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.RemoteAction
import android.app.Service
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.drawable.Icon
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.util.Log
import androidx.annotation.OptIn
import androidx.annotation.RequiresApi
import androidx.core.content.ContextCompat
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DataSourceBitmapLoader
import org.json.JSONObject

/**
 * What plays on a phone, outside of the app: lock screen, notifications, headset and small window. The page runs the buttons.
 * A radio goes on once the app is hidden, and so does what plays on a TV; a video pauses, and leaves nothing behind.
 */
@OptIn(UnstableApi::class)
class MediaControls(private val activity: Activity, private val player: NativePlayer, private val act: (String, Double) -> Unit) {
    private enum class Button(val action: String, val icon: Int, val label: Int) {
        REWIND("rewind", R.drawable.rewind, R.string.rewind),
        FORWARD("forward", R.drawable.forward, R.string.forward),
        PLAY("play", R.drawable.play, R.string.play),
        PAUSE("pause", R.drawable.pause, R.string.pause),
        PREVIOUS("previous", R.drawable.previous, R.string.previous),
        NEXT("next", R.drawable.next, R.string.next)
    }

    private var media: JSONObject? = null
    private var session: MediaSession? = null
    private var art: Bitmap? = null
    private var artOf = ""
    private var notified: List<Any?> = emptyList()
    private val pictures by lazy { DataSourceBitmapLoader.Builder(activity).setMaximumOutputDimension(ART).build() }

    val radio get() = media?.has("live") == true

    /** What plays on a TV: the player of this phone has nothing to say about it. */
    private val away get() = media?.optJSONObject("away")
    val playing get() = away?.run { !getBoolean("paused") }
        ?: if (radio) media?.getString("live") == "playing" else media != null && player.playing

    /** There is something to show in a small window. */
    val here get() = playing && away == null

    /** The app is not on the screen, not even as a small window. */
    var hidden = false
        set(value) {
            field = value
            refresh()
        }

    // The page has its own way to be asked again when a station is cut: the phone must not fall asleep in between.
    private val awake by lazy {
        activity.getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Poplaxy:radio")
            .apply { setReferenceCounted(false) }
    }

    /** What the page plays (media.ts), or nothing. */
    fun show(next: JSONObject?) {
        media = next
        val address = next?.run { optString("wide").ifEmpty { getString("art") } }.orEmpty()
        if (address != artOf) {
            artOf = address
            art = null
            if (isHttp(address)) load(address)
        }
        refresh()
    }

    private fun load(address: String) {
        val loading = pictures.loadBitmap(Uri.parse(address))
        loading.addListener({
            val found = runCatching { loading.get() }.getOrNull() ?: return@addListener // many are gone: the name is enough
            val media = media
            if (address != artOf || media == null) return@addListener
            art = if (radio) framed(found, media.optInt("hue")) else found
            refresh()
        }, ContextCompat.getMainExecutor(activity))
    }

    /** The logo of a station as in the app, with room around it: the system cuts the picture to the shape of its card. */
    private fun framed(logo: Bitmap, hue: Int): Bitmap {
        val picture = Bitmap.createBitmap(ART, ART, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(picture)
        canvas.drawColor(Color.HSVToColor(floatArrayOf(hue.toFloat(), 0.57f, 0.39f))) // that of StationLogo.svelte
        val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG).apply { color = Color.WHITE }
        val side = ART * LOGO
        val card = RectF(0f, 0f, side, side).apply { offset((ART - side) / 2, (ART - side) / 2) }
        canvas.drawRoundRect(card, side / 10, side / 10, paint)
        val scale = side * 0.84f / maxOf(logo.width, logo.height)
        val (across, down) = logo.width * scale / 2 to logo.height * scale / 2
        val middle = ART / 2f
        canvas.drawBitmap(logo, null, RectF(middle - across, middle - down, middle + across, middle + down), paint)
        return picture
    }

    /** Also when the player starts, waits, stops or jumps. */
    @Suppress("WakelockTimeout") // as long as someone listens
    fun refresh() {
        val media = media
        if (media == null || (hidden && !radio && away == null)) return close()
        if ((radio || away != null) && playing) awake.acquire() else awake.release()
        val first = session == null
        val session = session ?: open()
        session.setPlaybackState(state(media))
        val title = media.getString("title")
        val line = media.getString("line")
        session.setMetadata(
            MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, line)
                .putLong(MediaMetadata.METADATA_KEY_DURATION, if (radio) -1 else away?.ms("dur") ?: player.duration) // -1: live
                .putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, art)
                .build()
        )
        // The system drops those of an app that sends too many.
        val shown = listOf(title, line, playing, art, media.getBoolean("next"))
        if (shown != notified || first) {
            notified = shown
            PlaybackService.act = { act(it, 0.0) }
            PlaybackService.notification = notification(title, line, session.sessionToken)
            manager.notify(PlaybackService.ID, PlaybackService.notification)
        }
        if (first) {
            // Refused when the app is just leaving the screen: the controls then only last as long as it is seen.
            runCatching { activity.startService(Intent(activity, PlaybackService::class.java)) }
                .onFailure { Log.w("Poplaxy", "Playback service refused", it) }
        }
    }

    private fun open() = MediaSession(activity, "Poplaxy").also {
        session = it
        it.setCallback(object : MediaSession.Callback() {
            override fun onPlay() = act("play", 0.0)

            override fun onPause() = act("pause", 0.0)

            override fun onSkipToNext() = act("next", 0.0)

            override fun onSkipToPrevious() = act("previous", 0.0)

            override fun onRewind() = act("rewind", 0.0)

            override fun onFastForward() = act("forward", 0.0)

            override fun onSeekTo(pos: Long) = act("seek", pos / 1000.0)

            override fun onCustomAction(action: String, extras: Bundle?) = act(action, 0.0)
        })
        it.isActive = true
    }

    private fun state(media: JSONObject): PlaybackState {
        val next = media.getBoolean("next")
        val state = PlaybackState.Builder()
        var actions = PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_PLAY_PAUSE
        if (radio) {
            if (next) actions = actions or PlaybackState.ACTION_SKIP_TO_NEXT or PlaybackState.ACTION_SKIP_TO_PREVIOUS
        } else {
            actions = actions or PlaybackState.ACTION_SEEK_TO or PlaybackState.ACTION_REWIND or PlaybackState.ACTION_FAST_FORWARD
            // As custom ones, the only way to have them drawn, and on both sides of the timeline.
            listOfNotNull(Button.REWIND, Button.FORWARD, Button.NEXT.takeIf { next }).forEach {
                state.addCustomAction(it.action, activity.getString(it.label), it.icon)
            }
        }
        val now = when {
            !playing -> PlaybackState.STATE_PAUSED
            !radio && (away?.getBoolean("buffering") ?: player.waiting) -> PlaybackState.STATE_BUFFERING
            else -> PlaybackState.STATE_PLAYING
        }
        val position = if (radio) PlaybackState.PLAYBACK_POSITION_UNKNOWN else away?.ms("pos") ?: player.position
        return state.setState(now, position, 1f).setActions(actions).build()
    }

    private fun JSONObject.ms(key: String) = (getDouble(key) * 1000).toLong()

    private val manager get() = activity.getSystemService(NotificationManager::class.java)
    private val toggle get() = if (playing) Button.PAUSE else Button.PLAY

    private fun press(button: Button) = PendingIntent.getService(
        activity,
        0,
        Intent(activity, PlaybackService::class.java).setAction(button.action),
        PendingIntent.FLAG_IMMUTABLE
    )

    /** Those of the small window. A radio has none: the system then draws those of the state above. */
    @RequiresApi(Build.VERSION_CODES.O)
    fun small() = if (radio || media == null) {
        emptyList()
    } else {
        listOf(Button.REWIND, toggle, Button.FORWARD).map {
            val label = activity.getString(it.label)
            RemoteAction(Icon.createWithResource(activity, it.icon), label, label, press(it))
        }
    }

    private fun notification(title: String, line: String, token: MediaSession.Token): Notification {
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            manager.createNotificationChannel(
                NotificationChannel(CHANNEL, activity.getString(R.string.playback), NotificationManager.IMPORTANCE_LOW)
            )
            Notification.Builder(activity, CHANNEL)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(activity)
        }
        // Since Android 13 the system draws the buttons from the state above, before that from these.
        val next = media?.getBoolean("next") == true
        val buttons = when {
            !radio -> listOfNotNull(Button.REWIND, toggle, Button.FORWARD, Button.NEXT.takeIf { next })
            next -> listOf(Button.PREVIOUS, toggle, Button.NEXT)
            else -> listOf(toggle)
        }
        buttons.forEach {
            val icon = Icon.createWithResource(activity, it.icon)
            builder.addAction(Notification.Action.Builder(icon, activity.getString(it.label), press(it)).build())
        }
        val open = activity.packageManager.getLaunchIntentForPackage(activity.packageName)
        return builder
            .setSmallIcon(R.drawable.mark)
            .setLargeIcon(art)
            .setContentTitle(title)
            .setContentText(line)
            .setContentIntent(PendingIntent.getActivity(activity, 0, open, PendingIntent.FLAG_IMMUTABLE))
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOngoing(playing)
            .setStyle(Notification.MediaStyle().setMediaSession(token).setShowActionsInCompactView(*buttons.indices.take(3).toIntArray()))
            .build()
    }

    private fun close() {
        val session = session ?: return
        awake.release()
        activity.stopService(Intent(activity, PlaybackService::class.java))
        manager.cancel(PlaybackService.ID)
        session.release()
        this.session = null
    }

    private companion object {
        const val CHANNEL = "playback"
        const val ART = 640 // px
        const val LOGO = 0.56f // share of the picture: its white edge is cut on a wide card, not the logo
    }
}

/** Tells the system that the app is still in use once hidden. The player itself stays in the activity. */
class PlaybackService : Service() {
    override fun onBind(intent: Intent?) = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        // shortcut: stays while a radio is stopped but open, or Android would refuse to start it again from the lock screen
        startForeground(ID, notification ?: return START_NOT_STICKY)
        intent?.action?.let { act(it) }
        return START_NOT_STICKY
    }

    companion object {
        const val ID = 1
        var notification: Notification? = null
        var act: (String) -> Unit = {}
    }
}
