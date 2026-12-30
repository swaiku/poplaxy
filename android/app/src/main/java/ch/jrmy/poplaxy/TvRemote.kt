package ch.jrmy.poplaxy

import android.annotation.SuppressLint
import android.app.Activity
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Log
import java.io.IOException
import java.math.BigInteger
import java.net.InetSocketAddress
import java.net.Socket
import java.net.SocketTimeoutException
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.MessageDigest
import java.security.Principal
import java.security.PrivateKey
import java.security.cert.X509Certificate
import java.security.interfaces.RSAPublicKey
import java.util.concurrent.Executors
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLException
import javax.net.ssl.SSLSocket
import javax.net.ssl.X509ExtendedKeyManager
import javax.net.ssl.X509TrustManager

/**
 * Opens Poplaxy on an Android TV where it is closed, the way the remote of the Google TV app would. Google does not document it;
 * the messages are those of https://github.com/tronikos/androidtvremote2. The TV shows a code the first time.
 * `onstep` gets `code`, `wrong` (code), `opened` or `silent`.
 */
class TvRemote(private val activity: Activity, private val host: String, private val onstep: (String) -> Unit) {
    private val worker = Executors.newSingleThreadExecutor()

    @Volatile
    private var closed = false
    private var pairing: SSLSocket? = null

    init {
        run {
            try {
                open()
            } catch (e: SSLException) {
                Log.i("Poplaxy", "TV: this phone is not known yet", e)
                pair()
            }
        }
    }

    /** What the person read on the TV. */
    fun code(text: String) = run {
        if (confirm(text)) open()
    }

    fun close() {
        closed = true
        worker.execute { pairing?.close() }
        worker.shutdown()
    }

    private fun run(action: () -> Unit) = worker.execute {
        try {
            if (!closed) action()
        } catch (e: Exception) {
            Log.w("Poplaxy", "TV: no answer", e)
            tell("silent")
        }
    }

    private fun tell(step: String) = activity.runOnUiThread { if (!closed) onstep(step) }

    private fun connect(port: Int): SSLSocket {
        val context = SSLContext.getInstance("TLSv1.2") // the keys of the system do not all know how to sign for the next one
        context.init(arrayOf(Identity), arrayOf(Anyone), null)
        val plain = Socket().apply { connect(InetSocketAddress(host, port), TIMEOUT) }
        return (context.socketFactory.createSocket(plain, host, port, true) as SSLSocket).apply {
            soTimeout = TIMEOUT
            try {
                startHandshake()
            } catch (e: IOException) {
                close()
                throw e
            }
        }
    }

    private fun SSLSocket.send(message: ByteArray) = outputStream.run {
        write(Proto.framed(message))
        flush()
    }

    private fun open() {
        connect(REMOTE).use { tv ->
            var sent = false
            val until = System.nanoTime() + TIMEOUT * 1_000_000L
            while (System.nanoTime() < until) {
                val message = try {
                    Proto.read(tv.inputStream)
                } catch (e: SocketTimeoutException) {
                    if (sent) break else throw e
                }
                when {
                    CONFIGURE in message -> tv.send(Proto.bytes(CONFIGURE, Proto.number(1, FEATURES) + Proto.bytes(2, DEVICE)))

                    ACTIVE in message -> tv.send(Proto.bytes(ACTIVE, Proto.number(1, FEATURES)))

                    PING in message -> {
                        val number = Proto.fields(message[PING] as ByteArray)[1] as? Long ?: 0
                        tv.send(Proto.bytes(PONG, Proto.number(1, number.toInt())))
                    }

                    STARTED in message && !sent -> {
                        tv.send(Proto.bytes(LINK, Proto.text(1, "market://launch?id=${activity.packageName}")))
                        sent = true
                        tv.soTimeout = LINGER // leaving at once could lose it
                    }
                }
            }
            if (!sent) throw IOException("the remote never started")
        }
        tell("opened")
    }

    private fun pair() {
        val tv = connect(PAIRING)
        pairing = tv
        val steps = listOf(
            Proto.bytes(10, Proto.text(1, "atvremote") + Proto.text(2, deviceName(activity).take(CastReceiver.MAX_NAME))),
            Proto.bytes(20, Proto.bytes(1, ENCODING) + Proto.number(3, INPUT)),
            Proto.bytes(30, Proto.bytes(1, ENCODING) + Proto.number(2, INPUT))
        )
        steps.forEach { ask(tv, it) }
        tell("code")
    }

    private fun ask(tv: SSLSocket, step: ByteArray) {
        tv.send(Proto.number(1, 2) + Proto.number(2, OK) + step)
        val status = Proto.read(tv.inputStream)[2]
        if (status != OK.toLong()) throw IOException("pairing refused: $status")
    }

    private fun confirm(code: String): Boolean {
        val tv = pairing ?: throw IOException("nothing to confirm")
        val secret = secret(Identity.certificate, tv.session.peerCertificates[0] as X509Certificate, code)
        if (secret == null) {
            tell("wrong")
            return false
        }
        tv.use { ask(it, Proto.bytes(40, Proto.bytes(1, secret))) }
        pairing = null
        return true
    }

    /** The key stays in the system, which also makes the certificate. */
    private object Identity : X509ExtendedKeyManager() {
        private const val NAME = "tv-remote"
        private val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }

        init {
            if (!store.containsAlias(NAME)) create()
        }

        val certificate = store.getCertificate(NAME) as X509Certificate

        private fun create() {
            val use = KeyProperties.PURPOSE_SIGN or KeyProperties.PURPOSE_DECRYPT
            val spec = KeyGenParameterSpec.Builder(NAME, use)
                .setKeySize(2048)
                // What TLS needs: it hashes by itself, then signs either way.
                .setDigests(
                    KeyProperties.DIGEST_NONE,
                    KeyProperties.DIGEST_SHA256,
                    KeyProperties.DIGEST_SHA384,
                    KeyProperties.DIGEST_SHA512
                )
                .setSignaturePaddings(KeyProperties.SIGNATURE_PADDING_RSA_PKCS1, KeyProperties.SIGNATURE_PADDING_RSA_PSS)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE, KeyProperties.ENCRYPTION_PADDING_RSA_PKCS1)
                .setRandomizedEncryptionRequired(false)
                .build()
            KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_RSA, "AndroidKeyStore").run {
                initialize(spec)
                generateKeyPair()
            }
        }

        override fun getCertificateChain(alias: String?) = arrayOf(certificate)

        override fun getPrivateKey(alias: String?) = store.getKey(NAME, null) as PrivateKey

        override fun chooseClientAlias(types: Array<out String>?, issuers: Array<out Principal>?, socket: Socket?) = NAME

        override fun getClientAliases(type: String?, issuers: Array<out Principal>?) = arrayOf(NAME)

        override fun getServerAliases(type: String?, issuers: Array<out Principal>?) = null

        override fun chooseServerAlias(type: String?, issuers: Array<out Principal>?, socket: Socket?) = null
    }

    /** A TV signs its own certificate. The code proves that it is the right one, and afterwards it only hears which app to open. */
    @SuppressLint("CustomX509TrustManager", "TrustAllX509TrustManager")
    private object Anyone : X509TrustManager {
        override fun checkClientTrusted(chain: Array<out X509Certificate>?, type: String?) = Unit

        override fun checkServerTrusted(chain: Array<out X509Certificate>?, type: String?) = Unit

        override fun getAcceptedIssuers() = emptyArray<X509Certificate>()
    }

    companion object {
        const val SERVICE = "_androidtvremote2._tcp"
        private const val REMOTE = 6466
        private const val PAIRING = 6467
        private const val TIMEOUT = 8000 // ms
        private const val LINGER = 1500 // ms

        // Fields of the messages.
        private const val CONFIGURE = 1
        private const val ACTIVE = 2
        private const val PING = 8
        private const val PONG = 9
        private const val STARTED = 40
        private const val LINK = 90

        // Answers pings, sends keys, knows about power and opens apps. Only the last one is used, but the TV never starts without power.
        private const val FEATURES = 1 or 2 or 32 or 512
        private const val OK = 200
        private const val INPUT = 1 // the code is typed on this side
        private val ENCODING = Proto.number(1, 3) + Proto.number(2, 6) // six hexadecimal digits
        private val DEVICE = Proto.number(3, 1) + Proto.text(4, "1") + Proto.text(5, "atvremote") + Proto.text(6, "1.0.0")

        /** Proves both sides saw the code and the same certificates. Null when it is not the code of the TV, whose first two digits check the others. */
        fun secret(phone: X509Certificate, tv: X509Certificate, code: String) =
            secret(listOf(phone, tv).map { it.publicKey as RSAPublicKey }.flatMap { listOf(it.modulus, it.publicExponent) }, code)

        fun secret(numbers: List<BigInteger>, code: String): ByteArray? {
            if (!Regex("[0-9a-fA-F]{6}").matches(code)) return null
            val digits = code.chunked(2).map { it.toInt(16).toByte() }.toByteArray()
            val hash = MessageDigest.getInstance("SHA-256").run {
                numbers.forEach { update(it.toByteArray().dropWhile { byte -> byte == 0.toByte() }.toByteArray()) }
                digest(digits.copyOfRange(1, 3))
            }
            return hash.takeIf { it[0] == digits[0] }
        }
    }
}
