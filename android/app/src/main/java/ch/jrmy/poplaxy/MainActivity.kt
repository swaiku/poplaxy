package ch.jrmy.poplaxy

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.util.Log
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.ui.PlayerView
import androidx.webkit.WebViewAssetLoader
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit
import org.json.JSONArray
import org.json.JSONTokener

/** The embedded web interface, transparent, laid over the native video surface. */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var player: NativePlayer
    private var phone: PhoneServer? = null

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
        player = NativePlayer(this, video) { patch -> web.evaluateJavascript("window.__player?.($patch)", null) }
        setContentView(
            FrameLayout(this).apply {
                addView(video)
                addView(web)
            }
        )
        web.loadUrl(PAGE)
        web.requestFocus()
    }

    private inner class Bridge {
        @JavascriptInterface
        fun player(command: String, value: String) = runOnUiThread {
            player.handle(command, JSONTokener(value).nextValue())
        }

        /** Lets phones in until the app is closed, and gives the address to open. */
        @JavascriptInterface
        fun phone(): String = synchronized(this@MainActivity) {
            (phone ?: PhoneServer(this@MainActivity, ::settings).also { phone = it }).address()
        }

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

    /** Command from a phone, run by the page (addons.svelte.ts), which answers with the current settings. */
    private fun settings(command: String): String {
        val args = JSONArray(command) // parsed then written again: only valid JSON gets into the script
        val state = CompletableFuture<String>()
        runOnUiThread { web.evaluateJavascript("window.settings?.(...$args)", state::complete) }
        return state.get(PAGE_TIMEOUT, TimeUnit.SECONDS)
    }

    private companion object {
        const val PAGE = "https://${WebViewAssetLoader.DEFAULT_DOMAIN}/index.html"
        const val PAGE_TIMEOUT = 5L // seconds
    }

    // Home button: the movie pauses.
    override fun onStop() {
        player.pause()
        super.onStop()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        web.evaluateJavascript("window.back?.()") { if (it != "true") finish() }
    }

    override fun onDestroy() {
        phone?.close()
        player.handle("stop", null)
        web.destroy()
        super.onDestroy()
    }
}
