package ch.jrmy.poplaxy

import android.util.Log
import java.io.InputStream
import java.net.ServerSocket
import java.net.Socket
import java.util.concurrent.Executors
import kotlin.concurrent.thread

/** A small web server for the local network. Whoever extends it decides who gets an answer, and to what. */
abstract class LocalServer {
    private val socket = ServerSocket(0)
    private val workers = Executors.newFixedThreadPool(8)
    val port get() = socket.localPort

    class Request(val method: String, val path: String, val headers: Map<String, String>, private val input: InputStream) {
        /** Null when it is empty or longer than `most`. Only to be read once the sender is known. */
        fun body(most: Int): String? {
            val length = headers["content-length"]?.toIntOrNull() ?: 0
            if (length !in 1..most) return null
            val body = ByteArray(length)
            var read = 0
            while (read < length) read += input.read(body, read, length - read).also { check(it > 0) }
            return String(body)
        }
    }

    class Answer(val status: String, val type: String = "text/plain", val data: InputStream = status.byteInputStream())

    protected fun json(text: String) = Answer("200 OK", "application/json", text.byteInputStream())

    protected abstract fun answer(request: Request): Answer

    /** Not in `init`: what extends this class is not ready yet. */
    protected fun start() {
        thread(isDaemon = true) {
            while (!socket.isClosed) {
                try {
                    val client = socket.accept()
                    workers.execute { client.use(::serve) }
                } catch (e: Exception) {
                    if (!socket.isClosed) Log.w("Poplaxy", "Local network: connection refused", e)
                }
            }
        }
    }

    open fun close() {
        socket.close()
        workers.shutdownNow()
    }

    private fun serve(client: Socket) {
        try {
            client.soTimeout = TIMEOUT
            val input = client.getInputStream().buffered()
            val (method, path) = line(input).split(' ')
            val headers = generateSequence { line(input).ifEmpty { null } }.take(MAX_HEADERS)
                .associate { it.substringBefore(':').trim().lowercase() to it.substringAfter(':').trim() }
            send(client, answer(Request(method, path, headers, input)))
        } catch (e: Exception) {
            Log.w("Poplaxy", "Local network: request dropped", e)
        }
    }

    private fun send(client: Socket, answer: Answer) = answer.data.use {
        val out = client.getOutputStream()
        val headers = listOf(
            "Content-Type: ${answer.type}; charset=utf-8",
            "Cache-Control: no-store",
            "X-Content-Type-Options: nosniff",
            "Connection: close"
        )
        out.write("HTTP/1.1 ${answer.status}\r\n${headers.joinToString("\r\n")}\r\n\r\n".toByteArray())
        it.copyTo(out)
        out.flush()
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

    private companion object {
        const val TIMEOUT = 5000 // ms
        const val MAX_HEADERS = 100
        const val MAX_LINE = 8192
    }
}
