package ch.jrmy.poplaxy

import android.content.Context
import android.net.Uri
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.util.Log
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import org.json.JSONArray
import org.json.JSONObject

/** What the TV listens on when phones may play on it (receiver.svelte.ts, which knows the phones it lets in). */
class CastReceiver(context: Context, name: String, private val page: (JSONArray) -> String) : LocalServer() {
    private val network = context.getSystemService(NsdManager::class.java)
    private val announced = object : NsdManager.RegistrationListener {
        override fun onServiceRegistered(info: NsdServiceInfo) = Unit

        override fun onServiceUnregistered(info: NsdServiceInfo) = Unit

        override fun onRegistrationFailed(info: NsdServiceInfo, error: Int) {
            Log.w("Poplaxy", "Cast: phones cannot find this TV ($error)")
        }

        override fun onUnregistrationFailed(info: NsdServiceInfo, error: Int) = Unit
    }

    init {
        start()
        val info = NsdServiceInfo().apply {
            serviceName = name.take(MAX_NAME) + SUFFIX
            serviceType = SERVICE
            port = this@CastReceiver.port
        }
        network.registerService(info, NsdManager.PROTOCOL_DNS_SD, announced)
    }

    override fun close() {
        runCatching { network.unregisterService(announced) } // it may never have been announced
        super.close()
    }

    // A web page cannot send this header to another address without being let in first, which never happens here.
    override fun answer(request: Request): Answer {
        if (request.method != "POST" || request.path !in listOf("/cast", "/sources")) return Answer("404 Not Found")
        val code = request.headers["x-code"].orEmpty()
        if (!CODE.matches(code)) return Answer("403 Forbidden")
        val command = JSONArray(request.body(MAX_BODY) ?: return Answer("413 Content Too Large"))
        val phone = Uri.decode(request.headers["x-name"].orEmpty()).take(MAX_NAME)
        val ask = { name: String, value: Any? -> page(JSONArray().put(code).put(phone).put(name).put(value)) }
        if (request.path == "/cast") return json(ask(command.getString(0), command.opt(1)))
        if (JSONObject(ask("read", null)).getString("status") !in listOf("ready", "playing")) return Answer("403 Forbidden")
        return json(sources(command.getString(0)) ?: return Answer("502 Bad Gateway"))
    }

    /**
     * The sources an addon has for a video. Some only work from the address that asked for them:
     * that has to be the TV, which plays them, rather than the phone.
     */
    private fun sources(address: String): String? {
        if (!SOURCES.matches(address)) return null
        val connection = URL(address).openConnection() as HttpURLConnection
        try {
            connection.connectTimeout = SOURCES_TIMEOUT
            connection.readTimeout = SOURCES_TIMEOUT
            val text = connection.inputStream.use { input ->
                val read = ByteArrayOutputStream()
                val part = ByteArray(DEFAULT_BUFFER_SIZE)
                while (true) {
                    val size = input.read(part)
                    if (size < 0) break
                    read.write(part, 0, size)
                    check(read.size() <= MAX_SOURCES)
                }
                read.toString("UTF-8")
            }
            return JSONObject().put("streams", JSONObject(text).getJSONArray("streams")).toString() // nothing else gets out
        } finally {
            connection.disconnect()
        }
    }

    companion object {
        const val SERVICE = "_poplaxy._tcp"

        /** The remote of Google already has the name of the TV, and Android 14 drops a second service that has it, without a word. */
        const val SUFFIX = " (Poplaxy)"
        const val MAX_NAME = 30 // the network only takes 63 bytes
        private const val MAX_BODY = 100_000
        private const val MAX_SOURCES = 8_000_000
        private const val SOURCES_TIMEOUT = 12_000 // ms, that of the page
        val SOURCES = Regex("https://[^/?#]+/([^?#]+/)?stream/[^/?#]+/[^/?#]+\\.json")
        private val CODE = Regex("[0-9a-f]{32}")
    }
}
