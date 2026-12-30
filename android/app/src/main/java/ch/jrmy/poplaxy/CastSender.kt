package ch.jrmy.poplaxy

import android.app.Activity
import android.content.Context
import android.net.Uri
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.os.Build
import android.util.Log
import java.math.BigInteger
import java.net.HttpURLConnection
import java.net.Inet4Address
import java.net.Inet6Address
import java.net.InetAddress
import java.net.URL
import java.security.SecureRandom
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import kotlin.concurrent.thread
import org.json.JSONArray
import org.json.JSONObject

/**
 * Finds the TVs that let phones play on them, and the Android TVs where Poplaxy may be opened first.
 * `found` gets the whole list each time it changes: `address` when Poplaxy answers there, `host` when it can be opened.
 */
class CastSearch(private val activity: Activity, private val found: (JSONArray) -> Unit) {
    private val network = activity.getSystemService(NsdManager::class.java)
    private val ready = linkedMapOf<String, Pair<String, Int>>()
    private val remotes = linkedMapOf<String, String>()
    private val waiting = ArrayDeque<Pair<NsdServiceInfo, Boolean>>()
    private var resolving = false
    private var closed = false
    private val listeners = listOf(CastReceiver.SERVICE to false, TvRemote.SERVICE to true).map { (service, isRemote) ->
        Listener(isRemote).also { network.discoverServices(service, NsdManager.PROTOCOL_DNS_SD, it) }
    }

    private inner class Listener(private val isRemote: Boolean) : NsdManager.DiscoveryListener {
        override fun onServiceFound(info: NsdServiceInfo) = onScreen {
            waiting.add(info to isRemote)
            resolve()
        }

        override fun onServiceLost(info: NsdServiceInfo) = onScreen {
            if ((if (isRemote) remotes else ready).remove(name(info)) != null) tell()
        }

        override fun onStartDiscoveryFailed(type: String, error: Int) {
            Log.w("Poplaxy", "Cast: cannot search the network ($error)")
        }

        override fun onDiscoveryStarted(type: String) = Unit

        override fun onDiscoveryStopped(type: String) = Unit

        override fun onStopDiscoveryFailed(type: String, error: Int) = Unit
    }

    fun close() {
        closed = true
        listeners.forEach { runCatching { network.stopServiceDiscovery(it) } } // it may never have started
    }

    private fun onScreen(action: () -> Unit) = activity.runOnUiThread { if (!closed) action() }

    private fun name(info: NsdServiceInfo) = info.serviceName.replace(CastReceiver.SUFFIX, "")

    private fun tell() {
        val open = ready.map { (name, at) ->
            JSONObject().put("name", name).put("address", "${at.first}:${at.second}").putOpt(
                "host",
                remotes[name] ?: remotes.values.find { it == at.first }
            )
        }
        val others = remotes.filter { (name, host) -> name !in ready && ready.values.none { it.first == host } }
        found(JSONArray(open + others.map { (name, host) -> JSONObject().put("name", name).put("host", host) }))
    }

    // The system only looks for one address at a time.
    @Suppress("DEPRECATION") // what replaces it needs Android 14
    private fun resolve() {
        if (resolving) return
        val (next, isRemote) = waiting.removeFirstOrNull() ?: return
        resolving = true
        network.resolveService(
            next,
            object : NsdManager.ResolveListener {
                override fun onServiceResolved(info: NsdServiceInfo) = onScreen {
                    address(info)?.let {
                        if (isRemote) remotes[name(info)] = it else ready[name(info)] = it to info.port
                        tell()
                    }
                    done()
                }

                override fun onResolveFailed(info: NsdServiceInfo, error: Int) = onScreen(::done)
            }
        )
    }

    private fun done() {
        resolving = false
        resolve()
    }

    @Suppress("DEPRECATION")
    private fun address(info: NsdServiceInfo): String? {
        val all: List<InetAddress> = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            info.hostAddresses
        } else {
            listOfNotNull(info.host)
        }
        val best = all.firstOrNull { it is Inet4Address } ?: all.firstOrNull() ?: return null
        return if (best is Inet6Address) "[${best.hostAddress}]" else best.hostAddress
    }
}

/**
 * Plays on a TV instead of here: sends it the commands of the page, one at a time and in order, and asks it how it goes.
 * Not left to the page, whose timers the system slows down once the screen is off.
 * `onanswer` gets nothing when the TV does not answer.
 */
class CastSender(private val activity: Activity, address: String, private val onanswer: (String?) -> Unit) {
    private val address = "http://$address"
    private val queue = Executors.newSingleThreadScheduledExecutor()
    private val waiting = AtomicInteger()
    private val name = deviceName(activity)
    private val code = code(activity)

    init {
        queue.scheduleWithFixedDelay({ tell(post("/cast", JSONArray().put("read"))) }, 0, ASK_EVERY, TimeUnit.MILLISECONDS)
    }

    fun send(command: String, value: Any?) {
        waiting.incrementAndGet()
        queue.execute {
            val answer = post("/cast", JSONArray().put(command).put(value))
            waiting.decrementAndGet()
            tell(answer)
        }
    }

    /** The sources of a video, asked by the TV. Beside the others: an addon can take its time. */
    fun sources(url: String, onend: (String?) -> Unit) {
        thread {
            val answer = post("/sources", JSONArray().put(url), SOURCES_TIMEOUT)
            activity.runOnUiThread { onend(answer) }
        }
    }

    /** What was already sent still goes through. */
    fun close() = queue.shutdown()

    // With another command on its way, this answer already tells the past.
    private fun tell(answer: String?) = activity.runOnUiThread {
        if (waiting.get() == 0 && !queue.isShutdown) onanswer(answer)
    }

    private fun post(path: String, command: JSONArray, timeout: Int = TIMEOUT): String? = try {
        val connection = URL(address + path).openConnection() as HttpURLConnection
        try {
            connection.connectTimeout = TIMEOUT
            connection.readTimeout = timeout
            connection.doOutput = true
            connection.setRequestProperty("X-Code", code)
            connection.setRequestProperty("X-Name", Uri.encode(name))
            connection.outputStream.use { it.write(command.toString().toByteArray()) }
            // From another device: only valid JSON gets into the script.
            JSONObject(connection.inputStream.use { String(it.readBytes()) }).toString()
        } finally {
            connection.disconnect()
        }
    } catch (e: Exception) {
        Log.w("Poplaxy", "Cast: no answer", e)
        null
    }

    private companion object {
        const val ASK_EVERY = 1000L // ms
        const val TIMEOUT = 4000 // ms
        const val SOURCES_TIMEOUT = 20_000 // ms, longer than the TV waits for the addon

        /** What the TV knows this phone by, once it was let in. */
        fun code(context: Context): String {
            val saved = context.getSharedPreferences("cast", Context.MODE_PRIVATE)
            return saved.getString("code", null) ?: BigInteger(128, SecureRandom()).toString(16).padStart(32, '0')
                .also { saved.edit().putString("code", it).apply() }
        }
    }
}
