package ch.jrmy.poplaxy

import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.content.pm.PackageInstaller.SessionParams
import android.os.Build
import android.util.Log
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/**
 * Downloads the latest version and hands it to Android, which refuses it unless it is signed with the key of this one.
 * `tell` gets the step and the percentage. Nothing is told of a success: Android closes the app to replace it.
 */
class Updater(private val activity: Activity, private val tell: (step: String, percent: Int) -> Unit) {
    private val installer = activity.packageManager.packageInstaller

    @Volatile private var current = -1

    @Volatile private var downloading = false

    init {
        open = this
    }

    /** Only reachable by this app (see the manifest): the question to show comes with the answer. */
    class Answers : BroadcastReceiver() {
        override fun onReceive(context: Context, answer: Intent) = open?.follow(answer) ?: Unit
    }

    private fun follow(answer: Intent) {
        if (answer.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, -1) != current) return // one that was given up
        when (val status = answer.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
            PackageInstaller.STATUS_SUCCESS -> {}

            // The button is back under the question of the system: whoever says no can ask again.
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                @Suppress("DEPRECATION") // its replacement fails on Android 13
                val question = answer.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)
                val asked = runCatching { activity.startActivity(question!!) }.onFailure { Log.w(TAG, "No installer", it) }
                tell(if (asked.isSuccess) "" else "failed", 0)
            }

            PackageInstaller.STATUS_FAILURE_ABORTED -> tell("", 0)

            else -> {
                Log.w(TAG, "Update refused: $status ${answer.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)}")
                tell("failed", 0)
            }
        }
    }

    @Synchronized
    fun install() {
        if (downloading) return
        downloading = true
        tell("running", 0)
        thread {
            try {
                download()
            } catch (e: Exception) { // offline, disk full, or a system without an installer
                Log.w(TAG, "No update", e)
                tell("failed", 0)
            } finally {
                downloading = false
            }
        }
    }

    private fun download() {
        current = -1
        installer.mySessions.forEach { runCatching { installer.abandonSession(it.sessionId) } } // left by a cut download
        val params = SessionParams(SessionParams.MODE_FULL_INSTALL).apply {
            setAppPackageName(activity.packageName) // nothing else can be installed
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) setRequireUserAction(SessionParams.USER_ACTION_NOT_REQUIRED)
        }
        val id = installer.createSession(params)
        installer.openSession(id).use { session ->
            try {
                fetch(session)
                current = id
                session.commit(answerTo(id))
            } catch (e: Exception) {
                session.abandon()
                throw e
            }
        }
    }

    private fun fetch(session: PackageInstaller.Session) {
        val connection = URL(LATEST).openConnection() as HttpURLConnection
        connection.connectTimeout = TIMEOUT
        connection.readTimeout = TIMEOUT
        try {
            if (connection.responseCode != HttpURLConnection.HTTP_OK) throw IOException("HTTP ${connection.responseCode}")
            val size = connection.contentLengthLong
            session.openWrite("poplaxy", 0, size).use { out ->
                connection.inputStream.use { input ->
                    val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
                    var written = 0L
                    var told = 0
                    while (true) {
                        val read = input.read(buffer)
                        if (read < 0) break
                        out.write(buffer, 0, read)
                        written += read
                        val percent = if (size > 0) (written * 100 / size).toInt() else 0
                        if (percent != told) tell("running", percent)
                        told = percent
                    }
                }
                session.fsync(out)
            }
        } finally {
            connection.disconnect()
        }
    }

    // Mutable: Android writes its answer in it.
    private fun answerTo(id: Int) = PendingIntent.getBroadcast(
        activity,
        id,
        Intent(activity, Answers::class.java),
        PendingIntent.FLAG_UPDATE_CURRENT or if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
    ).intentSender

    fun close() {
        if (open === this) open = null
    }

    private companion object {
        const val TAG = "Poplaxy"
        const val LATEST = "https://github.com/swaiku/poplaxy/releases/latest/download/Poplaxy-android-tv.apk"
        const val TIMEOUT = 15_000 // milliseconds

        /** The one of the window, for the answers of Android. */
        var open: Updater? = null
    }
}
