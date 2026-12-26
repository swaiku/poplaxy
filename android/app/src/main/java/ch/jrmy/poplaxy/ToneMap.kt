package ch.jrmy.poplaxy

import java.nio.ByteBuffer
import kotlin.math.exp
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.pow

/** HDR colors for an ordinary picture, worked out once: the graphics chip then only looks them up. */
object ToneMap {
    const val SIZE = 33 // colors per side of the cube
    const val SQUARES = 6 // per side of the image that holds the cube, one for each blue: OpenGL ES 2 has no cubes
    const val SIDE = SIZE * SQUARES // pixels

    private const val WHITE = 203.0 // nits, white of an ordinary picture in HDR (BT.2408)
    private const val PEAK = 1000.0 // nits, shown as the brightest white
    private const val KNEE = 0.6 // of the output: below, the light stays as it was filmed

    /** RGBA, one byte each. In a square, red goes across and green down. */
    fun table(hlg: Boolean): ByteBuffer {
        val light = DoubleArray(SIZE) { (it / (SIZE - 1.0)).let { v -> if (hlg) fromHlg(v) else fromPq(v) } / WHITE }
        val out = ByteBuffer.allocateDirect(SIDE * SIDE * 4)
        for ((square, b) in light.withIndex()) {
            for ((row, g) in light.withIndex()) {
                out.position(((square / SQUARES * SIZE + row) * SIDE + square % SQUARES * SIZE) * 4)
                for (r in light) {
                    // From the wide colors of BT.2020 to those of BT.709.
                    val red = max(0.0, 1.6605 * r - 0.5876 * g - 0.0728 * b)
                    val green = max(0.0, -0.1246 * r + 1.1329 * g - 0.0083 * b)
                    val blue = max(0.0, -0.0182 * r - 0.1006 * g + 1.1187 * b)
                    // The same factor for the three: the hue stays.
                    val brightest = max(red, max(green, blue))
                    val factor = if (brightest > 0) compress(brightest) / brightest else 0.0
                    for (part in listOf(red, green, blue)) {
                        val shown = (part * factor).pow(1 / 2.2)
                        out.put((shown * 255 + 0.5).toInt().coerceIn(0, 255).toByte())
                    }
                    out.put(-1)
                }
            }
        }
        out.rewind()
        return out
    }

    /** Untouched up to the knee, then squeezed smoothly up to the peak. */
    fun compress(light: Double): Double {
        if (light <= KNEE) return light
        val room = 1 - KNEE
        val most = 1 - exp(-(PEAK / WHITE - KNEE) / room)
        return (KNEE + room * (1 - exp(-(light - KNEE) / room)) / most).coerceAtMost(1.0)
    }

    /** Nits, from SMPTE ST 2084. */
    fun fromPq(value: Double): Double {
        val v = value.pow(1 / 78.84375)
        return 10_000 * (max(0.0, v - 0.8359375) / (18.8515625 - 18.6875 * v)).pow(1 / 0.1593017578125)
    }

    /** Nits on a screen of 1000, from ARIB STD-B67. */
    private fun fromHlg(value: Double): Double {
        val a = 0.17883277
        val scene = if (value <= 0.5) value * value / 3 else (exp((value - (0.5 - a * ln(4 * a))) / a) + 1 - 4 * a) / 12
        return PEAK * scene.pow(1.2)
    }
}
