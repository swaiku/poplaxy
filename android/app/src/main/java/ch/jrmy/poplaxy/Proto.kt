package ch.jrmy.poplaxy

import java.io.ByteArrayOutputStream
import java.io.EOFException
import java.io.InputStream

/** The little of Protocol Buffers that TvRemote needs: numbers, and bytes that may be a text or another message. */
object Proto {
    private const val LONGEST = 1_000_000 // bytes, far more than any message of a TV

    fun number(field: Int, value: Int) = varint(field shl 3) + varint(value)

    fun bytes(field: Int, value: ByteArray) = varint(field shl 3 or 2) + varint(value.size) + value

    fun text(field: Int, value: String) = bytes(field, value.toByteArray())

    /** With its length first, as they follow each other on the network. */
    fun framed(message: ByteArray) = varint(message.size) + message

    fun read(input: InputStream): Map<Int, Any> {
        val size = varint(input).toInt()
        check(size in 0..LONGEST)
        val message = ByteArray(size)
        var read = 0
        while (read < size) read += input.read(message, read, size - read).also { if (it < 0) throw EOFException() }
        return fields(message)
    }

    /** Values by field: a Long or a ByteArray, the last one when it is repeated. */
    fun fields(message: ByteArray): Map<Int, Any> {
        val input = message.inputStream()
        val found = mutableMapOf<Int, Any>()
        while (input.available() > 0) {
            val key = varint(input).toInt()
            found[key ushr 3] = when (key and 7) {
                0 -> varint(input)
                1 -> take(input, 8)
                2 -> take(input, varint(input).toInt())
                5 -> take(input, 4)
                else -> error("unknown kind of field")
            }
        }
        return found
    }

    private fun take(input: InputStream, size: Int): ByteArray {
        check(size in 0..input.available())
        return ByteArray(size).also { input.read(it) }
    }

    private fun varint(value: Int): ByteArray {
        val out = ByteArrayOutputStream()
        var left = value
        while (left ushr 7 != 0) {
            out.write(left and 0x7f or 0x80)
            left = left ushr 7
        }
        out.write(left)
        return out.toByteArray()
    }

    private fun varint(input: InputStream): Long {
        var value = 0L
        for (shift in 0..63 step 7) {
            val next = input.read()
            if (next < 0) throw EOFException()
            value = value or ((next and 0x7f).toLong() shl shift)
            if (next and 0x80 == 0) return value
        }
        error("number too long")
    }
}
