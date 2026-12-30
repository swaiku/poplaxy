package ch.jrmy.poplaxy

import android.annotation.SuppressLint
import android.app.Activity
import android.app.PictureInPictureParams
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Rect
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.util.Log
import android.util.Rational
import android.view.View
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.annotation.OptIn
import androidx.annotation.RequiresApi
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.media3.common.util.UnstableApi
import androidx.media3.common.util.Util
import androidx.media3.ui.PlayerView
import androidx.webkit.WebViewAssetLoader
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit
import kotlin.math.pow
import kotlin.math.sqrt
import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener

/** The embedded web interface, transparent, laid over the native video surface. */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var player: NativePlayer
    private lateinit var updater: Updater
    private var phone: PhoneServer? = null
    private var receiver: CastReceiver? = null
    private var castable = false
    private var seen = false
    private var search: CastSearch? = null
    private var sender: CastSender? = null
    private var remote: TvRemote? = null
    private val controls by lazy { MediaControls(this, player, ::act) }

    private fun act(action: String, value: Double = 0.0) = web.evaluateJavascript("window.__media?.('$action', $value)", null)

    // Some TV boxes do not call themselves a TV, but none has a touchscreen.
    private val touch by lazy {
        val television = resources.configuration.uiMode and Configuration.UI_MODE_TYPE_MASK == Configuration.UI_MODE_TYPE_TELEVISION
        !television && !packageManager.hasSystemFeature(PackageManager.FEATURE_LEANBACK) &&
            packageManager.hasSystemFeature(PackageManager.FEATURE_TOUCHSCREEN)
    }

    @OptIn(UnstableApi::class)
    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val assets = WebViewAssetLoader.Builder()
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        web = WebView(this).apply {
            setBackgroundColor(Color.TRANSPARENT)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false // the sound of the opening
            isVerticalScrollBarEnabled = false
            addJavascriptInterface(Bridge(), "android")
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest) = assets.shouldInterceptRequest(request.url)

                // The native bridge is only offered to our page: no navigation elsewhere. It may start itself again.
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = request.url.toString() != PAGE

                // Low memory: the system may kill the page during a movie, reload it.
                override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                    recreate()
                    return true
                }
            }
        }
        val video = PlayerView(this).apply {
            setBackgroundColor(Color.BLACK) // around the picture, instead of the color of the window
            useController = false
            visibility = View.GONE
            isFocusable = false
        }
        player = NativePlayer(this, video, touch, { patch -> web.evaluateJavascript("window.__player?.($patch)", null) }, ::follow)
        updater = Updater(this) { step, percent ->
            runOnUiThread { web.evaluateJavascript("window.__update?.('$step', $percent)", null) }
        }
        setContentView(
            FrameLayout(this).apply {
                addView(video)
                addView(web)
            }
        )
        if (touch) fitBetweenBars()
        picture = video.findViewById(androidx.media3.ui.R.id.exo_content_frame)
        picture.addOnLayoutChangeListener { _, _, _, _, _, _, _, _, _ -> updateSmall() }
        web.loadUrl(PAGE)
        web.requestFocus()
    }

    private var cinema = false

    @Volatile
    private var safe = "[0,0,0,0]"

    @Volatile
    private var brightness = WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE

    /** The page goes under the bars and the camera, and is told how much room they take. It stops above the keyboard. */
    @Suppress("DEPRECATION")
    private fun fitBetweenBars() {
        window.clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN) // from the theme, made for a TV
        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE) // how the keyboard tells its height before Android 11
        WindowCompat.setDecorFitsSystemWindows(window, false)
        ViewCompat.setOnApplyWindowInsetsListener(web) { _, insets ->
            val keyboard = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom
            (web.layoutParams as FrameLayout.LayoutParams).bottomMargin = keyboard
            web.requestLayout()
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            // On its side, a camera in the middle of the edge is between the title and the controls of a movie.
            val metrics = resources.displayMetrics
            val middle = metrics.heightPixels / 3..metrics.heightPixels * 2 / 3
            val clear = cinema && insets.displayCutout?.boundingRects.orEmpty().all { it.centerY() in middle }
            val taken = listOf(
                bars.top,
                if (clear) 0 else bars.right,
                if (keyboard > 0) 0 else bars.bottom,
                if (clear) 0 else bars.left
            )
            safe = taken.map { it / metrics.density }.toString()
            web.evaluateJavascript("window.__safe?.($safe)", null)
            WindowInsetsCompat.CONSUMED
        }
    }

    private fun light(value: Float) {
        brightness = value
        window.attributes = window.attributes.apply { screenBrightness = value }
    }

    private inner class Bridge {
        @JavascriptInterface
        fun touch() = touch

        /** Of the picture sent to the screen: a 4K TV still draws the page in 1080p. */
        @OptIn(UnstableApi::class)
        @JavascriptInterface
        fun screenHeight() = Util.getCurrentDisplayModeSize(this@MainActivity).let { minOf(it.x, it.y) }

        /** Room taken by the bars and the camera, in px of the page: top, right, bottom, left. */
        @JavascriptInterface
        fun safe() = safe

        /** From 0 to 1, as the eye sees it: the screen itself counts in light. */
        @JavascriptInterface
        fun brightness(): Float {
            val light = if (brightness >= 0) {
                brightness
            } else {
                Settings.System.getInt(contentResolver, Settings.System.SCREEN_BRIGHTNESS, BRIGHTEST / 2) / BRIGHTEST.toFloat()
            }
            return sqrt(light.coerceIn(0f, 1f))
        }

        /** Only for the movie: the phone gets its own brightness back afterwards. */
        @JavascriptInterface
        fun brighten(level: Float) = runOnUiThread { if (touch && cinema) light(level.coerceIn(0.01f, 1f).pow(2)) }

        /** A video on a phone: on its side, whichever way it is held, and without the bars. */
        @JavascriptInterface
        fun cinema(on: Boolean) = runOnUiThread {
            if (!touch) return@runOnUiThread
            cinema = on
            if (!on) light(WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE)
            requestedOrientation =
                if (on) ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE else ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
            WindowCompat.getInsetsController(window, web)?.apply {
                systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                if (on) hide(WindowInsetsCompat.Type.systemBars()) else show(WindowInsetsCompat.Type.systemBars())
            }
            ViewCompat.requestApplyInsets(web)
        }

        /** What a phone plays, for its other screens, or null. */
        @JavascriptInterface
        fun media(value: String) = runOnUiThread {
            if (!touch || isDestroyed) return@runOnUiThread
            val media = JSONTokener(value).nextValue() as? JSONObject
            controls.show(media)
            updateSmall()
            // The end of a movie: the page it came from has nothing to do in a small window.
            if (media == null && hasSmall && isInPictureInPictureMode) moveTaskToBack(true)
        }

        @JavascriptInterface
        fun player(command: String, value: String) = runOnUiThread {
            player.handle(command, JSONTokener(value).nextValue())
        }

        /** Until the app is closed at most. The code is a new one each time: turning it off also locks out the phones already in. */
        @JavascriptInterface
        fun letPhones(on: Boolean): Unit = synchronized(this@MainActivity) {
            if (on == (phone != null)) return
            phone?.close()
            phone = if (on) PhoneServer(this@MainActivity, ::settings) else null
        }

        /** Address to open on a phone, null while they are not let in. */
        @JavascriptInterface
        fun phone(): String? = synchronized(this@MainActivity) { phone?.address() }

        /** Lets phones play on this TV, for as long as the app is on the screen. */
        @JavascriptInterface
        fun letCasts(on: Boolean) = runOnUiThread {
            castable = on && !touch
            receive()
        }

        /** Looks for the TVs this phone can play on. */
        @JavascriptInterface
        fun findTvs(on: Boolean) = runOnUiThread {
            search?.close()
            search = if (on && !isDestroyed) CastSearch(this@MainActivity) { web.evaluateJavascript("window.__tvs?.($it)", null) } else null
        }

        /** Connects to one of them, or to none when it is empty. */
        @JavascriptInterface
        fun castTo(address: String) = runOnUiThread {
            sender?.close()
            sender = if (address.isEmpty() || isDestroyed) {
                null
            } else {
                CastSender(this@MainActivity, address) { web.evaluateJavascript("window.__cast?.($it)", null) }
            }
        }

        /** Opens Poplaxy on an Android TV where it is closed. Empty: gives up. */
        @JavascriptInterface
        fun openTv(host: String) = runOnUiThread {
            remote?.close()
            remote = if (host.isEmpty() || isDestroyed) {
                null
            } else {
                TvRemote(this@MainActivity, host.trim('[', ']')) { web.evaluateJavascript("window.__opened?.('$it')", null) }
            }
        }

        /** What the TV shows the first time. */
        @JavascriptInterface
        fun tvCode(code: String) = runOnUiThread { remote?.code(code) }

        @JavascriptInterface
        fun cast(command: String, value: String) = runOnUiThread { sender?.send(command, JSONTokener(value).nextValue()) }

        /** `id`: tells the answers apart. */
        @JavascriptInterface
        fun castSources(id: Int, url: String) = runOnUiThread {
            val answer = { sources: String? -> web.evaluateJavascript("window.__sources?.($id, $sources)", null) }
            sender?.sources(url, answer) ?: answer(null)
        }

        /** Takes no address: the page cannot choose what gets installed. */
        @JavascriptInterface
        fun update() = updater.install()

        // Comes from addons: nothing but an id may end up in the address that gets opened.
        @JavascriptInterface
        fun trailer(id: String) {
            if (!Regex("[\\w-]{11}").matches(id)) return
            try {
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://www.youtube.com/watch?v=$id")))
            } catch (_: ActivityNotFoundException) {
                runOnUiThread { Toast.makeText(this@MainActivity, R.string.no_trailer_app, Toast.LENGTH_LONG).show() }
            }
        }

        /** Opens a title in the app of its platform; without it, its page in the store, then the web page. */
        @JavascriptInterface
        fun open(app: String, page: String) {
            val store = runCatching { Intent.parseUri(app, Intent.URI_INTENT_SCHEME).`package` }.getOrNull()?.let {
                "market://details?id=$it"
            }
            if (listOfNotNull(app, store, page).any(::launch)) return
            runOnUiThread { Toast.makeText(this@MainActivity, R.string.no_platform_app, Toast.LENGTH_LONG).show() }
        }

        // Comes from addons too: opened like a browser would, so only what an app offers to web pages.
        private fun launch(url: String) = try {
            startActivity(
                Intent.parseUri(url, Intent.URI_INTENT_SCHEME).apply {
                    addCategory(Intent.CATEGORY_BROWSABLE)
                    component = null
                    selector = null
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK // and no access to the files of this app
                }
            )
            true
        } catch (e: Exception) { // app not installed, malformed address, or an activity the app keeps to itself
            Log.w("Poplaxy", "Link refused", e)
            false
        }
    }

    /** Only on the screen: behind another app, a video would play without being seen. */
    private fun receive() {
        val on = castable && seen
        if (on == (receiver != null)) return
        receiver?.close()
        receiver = if (on) CastReceiver(this, deviceName(this)) { ask("cast", it) } else null
    }

    /** Command from a phone, run by the page (addons.svelte.ts), which answers with the current settings. */
    private fun settings(command: String) = ask("settings", JSONArray(command))

    /** Parsed then written again by whoever calls: only valid JSON gets into the script. */
    private fun ask(function: String, args: JSONArray): String {
        val state = CompletableFuture<String>()
        runOnUiThread { web.evaluateJavascript("window.$function?.(...$args)", state::complete) }
        return state.get(PAGE_TIMEOUT, TimeUnit.SECONDS)
    }

    private companion object {
        const val PAGE = "https://${WebViewAssetLoader.DEFAULT_DOMAIN}/index.html"
        const val BRIGHTEST = 255 // of the setting of Android
        const val PAGE_TIMEOUT = 5L // seconds
        val RADIO = Rational(4, 3) // shape of its small window
    }

    private val hasSmall by lazy {
        touch && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)
    }

    @RequiresApi(Build.VERSION_CODES.O)
    private fun small() = PictureInPictureParams.Builder().apply {
        val video = !controls.radio && !shown.isEmpty
        // That of the video when it opens or changes in the small window. The system refuses anything longer than 2.39.
        val ratio = player.ratio ?: (shown.width() / shown.height().toFloat())
        setAspectRatio(if (video) Rational((ratio * 100).toInt().coerceIn(42, 238), 100) else RADIO)
        setSourceRectHint(if (video) shown else null)
        setActions(controls.small())
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            setAutoEnterEnabled(controls.here)
            setSeamlessResizeEnabled(video) // not for text
        }
    }.build()

    private lateinit var picture: View
    private val shown = Rect() // where the video is in the window, before it shrinks

    private fun updateSmall() {
        if (!hasSmall || Build.VERSION.SDK_INT < Build.VERSION_CODES.O || isDestroyed) return
        if (!isInPictureInPictureMode && !picture.getGlobalVisibleRect(shown)) shown.setEmpty()
        setPictureInPictureParams(small())
    }

    /** The player starts, waits, stops or jumps. */
    private fun follow() {
        if (!touch) return
        controls.refresh()
        updateSmall()
    }

    /** Leaves what plays in a small window; false when the phone has none, or when the person turned them off. */
    private fun shrink() = hasSmall && runCatching { enterPictureInPictureMode(small()) }.getOrDefault(false)

    // Before Android 12, the system does not do it by itself.
    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S && touch && controls.here) shrink()
    }

    override fun onPictureInPictureModeChanged(isSmall: Boolean, newConfig: Configuration) {
        super.onPictureInPictureModeChanged(isSmall, newConfig)
        web.evaluateJavascript("window.__small?.($isSmall)", null)
        // Closed by hand, rather than opened again. A video has only paused, and waits there.
        if (!isSmall && controls.hidden && controls.radio) act("stop")
    }

    override fun onStart() {
        super.onStart()
        seen = true
        receive()
        if (touch) controls.hidden = false
    }

    // Home button: the movie pauses, unless it is in its small window. A radio also goes on with the screen off.
    override fun onStop() {
        if (!touch || !controls.radio) player.pause()
        if (touch) controls.hidden = true
        seen = false
        receive()
        super.onStop()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        web.evaluateJavascript("window.back?.()") {
            if (it == "true") return@evaluateJavascript
            if (!touch || !controls.playing) {
                finish()
            } else if (!controls.here || !shrink()) {
                moveTaskToBack(true)
            }
        }
    }

    override fun onDestroy() {
        phone?.close()
        search?.close()
        sender?.close()
        remote?.close()
        if (touch) controls.show(null)
        updater.close()
        player.handle("stop", null)
        web.destroy()
        super.onDestroy()
    }
}

/** As its owner named it, since Android 7.1. */
fun deviceName(context: Context): String = Settings.Global.getString(context.contentResolver, "device_name") ?: Build.MODEL
