package ch.jrmy.poplaxy

import android.content.Context
import android.util.Log
import androidx.webkit.WebViewAssetLoader
import java.io.InputStream
import java.math.BigInteger
import java.net.Inet4Address
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.concurrent.Executors
import kotlin.concurrent.thread

/**
 * Serves the interface to phones on the local network, to edit the settings of the TV.
 * The settings hold personal keys (addresses of the addons): they require the code of the QR shown on screen.
 */
class PhoneServer(context: Context, private val settings: (String) -> String) {
    private val files = WebViewAssetLoader.AssetsPathHandler(context)
    private val code = BigInteger(48, SecureRandom()).toString(16).padStart(12, '0')
    private val socket = ServerSocket(0)
    private val workers = Executors.newFixedThreadPool(8)

    init {
        thread(isDaemon = true) {
            while (!socket.isClosed) {
                try {
                    val client = socket.accept()
                    workers.execute { client.use(::answer) }
                } catch (e: Exception) {
                    if (!socket.isClosed) Log.w("Poplaxy", "Phone: connection refused", e)
                }
            }
        }
    }

    /** Empty without a local network. The code follows a "#": the browser does not send it when asking for the page. */
    fun address(): String {
        val ip = NetworkInterface.getNetworkInterfaces()?.toList().orEmpty()
            .filter { it.isUp && !it.isLoopback && !it.isPointToPoint } // point to point: a VPN
            .flatMap { it.inetAddresses.toList() }
            .firstOrNull { it is Inet4Address && it.isSiteLocalAddress } ?: return ""
        return "http://${ip.hostAddress}:${socket.localPort}/#tv=$code"
    }

    fun close() {
        socket.close()
        workers.shutdownNow()
    }

    private fun answer(client: Socket) {
        try {
            client.soTimeout = TIMEOUT
            val input = client.getInputStream().buffered()
            val (method, path) = line(input).split(' ')
            val headers = generateSequence { line(input).ifEmpty { null } }.take(MAX_HEADERS)
                .associate { it.substringBefore(':').trim().lowercase() to it.substringAfter(':').trim() }
            if (path == "/") Log.i("Poplaxy", "Phone: ${headers["user-agent"]}")
            if (method == "GET") return file(client, path.substringBefore('?').trimStart('/').ifEmpty { "index.html" })
            if (method != "POST" || path != "/settings") return send(client, "404 Not Found")
            if (!MessageDigest.isEqual(headers["x-code"].orEmpty().toByteArray(), code.toByteArray())) return send(client, "403 Forbidden")
            val length = headers["content-length"]?.toIntOrNull() ?: 0
            if (length !in 1..MAX_BODY) return send(client, "413 Content Too Large")
            val body = ByteArray(length)
            var read = 0
            while (read < length) read += input.read(body, read, length - read).also { check(it > 0) }
            send(client, "200 OK", "application/json", settings(String(body)).byteInputStream())
        } catch (e: Exception) {
            Log.w("Poplaxy", "Phone: request dropped", e)
        }
    }

    private fun file(client: Socket, path: String) {
        val found = files.handle(path)
        val data = found?.data ?: return send(client, "404 Not Found")
        send(client, "200 OK", found.mimeType ?: "application/octet-stream", data)
    }

    private fun send(client: Socket, status: String, type: String = "text/plain", data: InputStream = status.byteInputStream()) = data.use {
        val out = client.getOutputStream()
        val headers = listOf(
            "Content-Type: $type; charset=utf-8",
            "Cache-Control: no-store",
            "X-Content-Type-Options: nosniff",
            "Connection: close"
        )
        out.write("HTTP/1.1 $status\r\n${headers.joinToString("\r\n")}\r\n\r\n".toByteArray())
        it.copyTo(out)
        out.flush()
    }

    private companion object {
        const val TIMEOUT = 5000 // ms
        const val MAX_HEADERS = 100
        const val MAX_LINE = 8192
        const val MAX_BODY = 12_000_000 // a backup: the page keeps 5 million characters at most
    }

    private fun line(input: InputStream): String {
        val text = StringBuilder()
        while (true) {
            val c = input.read()
            check(c >= 0 && text.length < MAX_LINE)
            if (c == '\n'.code) return text.toString().trimEnd('\r')
            text.append(c.toChar())
        }
    }
}
