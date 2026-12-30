package ch.jrmy.poplaxy

import android.content.Context
import android.util.Log
import androidx.webkit.WebViewAssetLoader
import java.math.BigInteger
import java.net.Inet4Address
import java.net.NetworkInterface
import java.security.MessageDigest
import java.security.SecureRandom

/**
 * Serves the interface to phones on the local network, to edit the settings of the TV.
 * The settings hold personal keys (addresses of the addons): they require the code of the QR shown on screen.
 */
class PhoneServer(context: Context, private val settings: (String) -> String) : LocalServer() {
    private val files = WebViewAssetLoader.AssetsPathHandler(context)
    private val code = BigInteger(48, SecureRandom()).toString(16).padStart(12, '0')

    init {
        start()
    }

    /** Empty without a local network. The code follows a "#": the browser does not send it when asking for the page. */
    fun address(): String {
        val ip = NetworkInterface.getNetworkInterfaces()?.toList().orEmpty()
            .filter { it.isUp && !it.isLoopback && !it.isPointToPoint } // point to point: a VPN
            .flatMap { it.inetAddresses.toList() }
            .firstOrNull { it is Inet4Address && it.isSiteLocalAddress } ?: return ""
        return "http://${ip.hostAddress}:$port/#tv=$code"
    }

    override fun answer(request: Request): Answer {
        val (method, path) = request.method to request.path
        if (path == "/") Log.i("Poplaxy", "Phone: ${request.headers["user-agent"]}")
        if (method == "GET") return file(path.substringBefore('?').trimStart('/').ifEmpty { "index.html" })
        if (method != "POST" || path != "/settings") return Answer("404 Not Found")
        if (!MessageDigest.isEqual(request.headers["x-code"].orEmpty().toByteArray(), code.toByteArray())) return Answer("403 Forbidden")
        return json(settings(request.body(MAX_BODY) ?: return Answer("413 Content Too Large")))
    }

    private fun file(path: String): Answer {
        val found = files.handle(path)
        return Answer("200 OK", found?.mimeType ?: "application/octet-stream", found?.data ?: return Answer("404 Not Found"))
    }

    private companion object {
        const val MAX_BODY = 12_000_000 // a backup: the page keeps 5 million characters at most
    }
}
