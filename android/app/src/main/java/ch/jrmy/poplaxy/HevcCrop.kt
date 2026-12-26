package ch.jrmy.poplaxy

/**
 * Asks the decoder itself for the middle of the picture, in the header of the video (H.265, 7.3.2.2.1). Vestel TVs ignore
 * the crop of Android and stretch the picture, but follow this one, and the video chip then keeps HDR and Dolby Vision.
 */
object HevcCrop {
    private const val SPS = 33 // type of the header that holds the size of the picture
    private const val PICTURES = 32 // types below: the picture itself, the headers come before
    private const val PROFILE = 88 // bits
    private const val LEVEL = 8 // bits
    private const val LAYERS = 8

    /** `x` and `y`: pixels to cut on each side, even. Nothing without a header that can be changed. */
    fun cut(data: ByteArray, x: Int, y: Int): ByteArray? {
        var found = false
        val out = Bytes(data.size + 16)
        var start = next(data, 0)
        var copied = 0
        while (start + 2 < data.size) {
            val type = data[start].toInt() shr 1 and 0x3f
            if (type < PICTURES) break
            var end = next(data, start).let { if (it > data.size) data.size else it - 3 }
            while (end > start && data[end - 1] == 0.toByte()) end-- // the zero of a longer mark
            val layer = (data[start].toInt() and 1 shl 5) or (data[start + 1].toInt() and 0xff shr 3)
            if (type == SPS && layer == 0) {
                val header = header(plain(data, start, end), x / 2, y / 2) ?: return null
                out.put(data, copied, start)
                protect(header, out)
                copied = end
                found = true
            }
            start = next(data, end)
        }
        if (!found) return null
        out.put(data, copied, data.size)
        return out.array()
    }

    /** Where the next part starts, after its 0 0 1 mark; past the end without any. */
    private fun next(data: ByteArray, from: Int): Int {
        for (i in from until data.size - 2) {
            if (data[i] == 0.toByte() && data[i + 1] == 0.toByte() && data[i + 2] == 1.toByte()) return i + 3
        }
        return data.size + 1
    }

    /** Without the 3 written after two zeros, so that nothing looks like a mark. */
    private fun plain(data: ByteArray, start: Int, end: Int): ByteArray {
        val out = Bytes(end - start)
        var zeros = 0
        for (i in start until end) {
            if (zeros >= 2 && data[i] == 3.toByte()) {
                zeros = 0
                continue
            }
            zeros = if (data[i] == 0.toByte()) zeros + 1 else 0
            out.put(data[i])
        }
        return out.array()
    }

    private fun protect(data: ByteArray, out: Bytes) {
        var zeros = 0
        for (byte in data) {
            if (zeros >= 2 && byte in 0..3) {
                out.put(3)
                zeros = 0
            }
            zeros = if (byte == 0.toByte()) zeros + 1 else 0
            out.put(byte)
        }
    }

    /** `x` and `y` in units of two pixels, those of 4:2:0. */
    private fun header(data: ByteArray, x: Int, y: Int): ByteArray? = try {
        val bits = Bits(data)
        bits.skip(16 + 4)
        val layers = bits.read(3)
        bits.skip(1 + PROFILE + LEVEL)
        val known = List(layers) { bits.read(1) * PROFILE + bits.read(1) * LEVEL }
        if (layers > 0) bits.skip((LAYERS - layers) * 2)
        bits.skip(known.sum())
        bits.number()
        val colors = bits.number()
        bits.number()
        bits.number()
        val before = bits.at
        val window = if (bits.read(1) == 1) List(4) { bits.number() } else List(4) { 0 }
        if (colors != 1) {
            null
        } else {
            val out = Bits(ByteArray(data.size + 16))
            out.copy(data, 0, before)
            out.write(1, 1)
            listOf(x, x, y, y).zip(window).forEach { (more, old) -> out.writeNumber(old + more) }
            // Up to the last 1, which marks the end: what follows only fills the byte.
            val last = data.indexOfLast { it != 0.toByte() }
            out.copy(data, bits.at, last * 8 + 8 - data[last].countTrailingZeroBits())
            out.data.copyOf((out.at + 7) / 8)
        }
    } catch (_: IndexOutOfBoundsException) { // cut short
        null
    }

    private class Bits(val data: ByteArray) {
        var at = 0

        fun skip(count: Int) {
            at += count
        }

        fun read(count: Int): Int {
            var value = 0
            repeat(count) { value = value shl 1 or (data[at / 8].toInt() shr (7 - at++ % 8) and 1) }
            return value
        }

        /** Exp-Golomb: as many zeros as there are digits after the first 1. */
        fun number(): Int {
            var zeros = 0
            while (read(1) == 0) if (++zeros > 30) throw IndexOutOfBoundsException()
            return (1 shl zeros) - 1 + read(zeros)
        }

        fun write(value: Int, count: Int) {
            for (i in count - 1 downTo 0) {
                if (value shr i and 1 == 1) data[at / 8] = (data[at / 8].toInt() or (0x80 shr at % 8)).toByte()
                at++
            }
        }

        fun writeNumber(value: Int) = write(value + 1, 2 * (32 - (value + 1).countLeadingZeroBits()) - 1)

        fun copy(from: ByteArray, start: Int, end: Int) {
            val source = Bits(from).apply { at = start }
            repeat(end - start) { write(source.read(1), 1) }
        }
    }

    private class Bytes(size: Int) : java.io.ByteArrayOutputStream(size) {
        fun put(byte: Byte) = write(byte.toInt())

        fun put(data: ByteArray, start: Int, end: Int) = write(data, start, end - start)

        fun array(): ByteArray = toByteArray()
    }
}
