package app.seance.tv

import android.annotation.SuppressLint
import android.app.Activity
import android.graphics.Color
import android.os.Bundle
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.ui.PlayerView
import androidx.webkit.WebViewAssetLoader
import org.json.JSONTokener

/** L'interface web embarquée, transparente, posée sur la surface vidéo native. */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var player: NativePlayer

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
            isVerticalScrollBarEnabled = false
            addJavascriptInterface(Bridge(), "android")
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest) =
                    assets.shouldInterceptRequest(request.url)

                // Le pont natif n'est offert qu'à notre page : aucune navigation ailleurs.
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true

                // Peu de mémoire : le système peut tuer la page pendant un film, on la recharge.
                override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                    recreate()
                    return true
                }
            }
        }
        val video = PlayerView(this).apply {
            useController = false
            visibility = View.GONE
            isFocusable = false
        }
        player = NativePlayer(this, video) { patch -> web.evaluateJavascript("window.__player?.($patch)", null) }
        setContentView(FrameLayout(this).apply {
            addView(video)
            addView(web)
        })
        web.loadUrl("https://${WebViewAssetLoader.DEFAULT_DOMAIN}/index.html")
        web.requestFocus()
    }

    private inner class Bridge {
        @JavascriptInterface
        fun player(command: String, value: String) = runOnUiThread {
            player.handle(command, JSONTokener(value).nextValue())
        }
    }

    // Bouton Accueil : le film se met en pause.
    override fun onStop() {
        player.pause()
        super.onStop()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        web.evaluateJavascript("window.back?.()") { if (it != "true") finish() }
    }

    override fun onDestroy() {
        player.handle("stop", null)
        web.destroy()
        super.onDestroy()
    }
}
