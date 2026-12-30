package ch.jrmy.poplaxy

import java.io.EOFException
import java.math.BigInteger
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Test

/** The expected values come from androidtvremote2, which was tried on a TV. */
class TvRemoteTest {
    private fun hex(bytes: ByteArray) = bytes.joinToString("") { "%02x".format(it) }

    @Test
    fun writesMessages() {
        val link = Proto.bytes(90, Proto.text(1, "market://launch?id=a.b"))
        assertEquals("d205180a166d61726b65743a2f2f6c61756e63683f69643d612e62", hex(link))
        val encoding = Proto.number(1, 3) + Proto.number(2, 6)
        val options = Proto.number(1, 2) + Proto.number(2, 200) + Proto.bytes(20, Proto.bytes(1, encoding) + Proto.number(3, 1))
        assertEquals("080210c801a201080a04080310061801", hex(options))
    }

    @Test
    fun readsWhatItWrites() {
        val message = Proto.number(2, 200) + Proto.bytes(300, ByteArray(200) { 7 })
        val read = Proto.read(Proto.framed(message).inputStream())
        assertEquals(200L, read[2])
        assertArrayEquals(ByteArray(200) { 7 }, read[300] as ByteArray)
    }

    @Test
    fun refusesBrokenMessages() {
        assertThrows(EOFException::class.java) { Proto.read(byteArrayOf(5, 1).inputStream()) }
        assertThrows(EOFException::class.java) { Proto.read(byteArrayOf().inputStream()) }
        assertThrows(IllegalStateException::class.java) { Proto.read(ByteArray(12) { -1 }.inputStream()) }
        assertThrows(IllegalStateException::class.java) { Proto.fields(byteArrayOf(0x0a, 0x7f, 1)) } // longer than what is left
    }

    @Test
    fun provesTheCode() {
        val exponent = BigInteger.valueOf(65537)
        val two = BigInteger.valueOf(2)
        val numbers = listOf(two.pow(2047) + BigInteger.valueOf(12345), exponent, two.pow(2046) + BigInteger.valueOf(678), exponent)
        assertEquals("e426ed4d9999e2b659fe582370d5706258a957937413418aaa951092f78eb461", hex(TvRemote.secret(numbers, "E49F8a")!!))
        listOf("e59f8a", "e49f8b", "e49f8", "", "zzzzzz").forEach { assertNull(it, TvRemote.secret(numbers, it)) }
    }
}
