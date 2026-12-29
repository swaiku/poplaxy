package ch.jrmy.poplaxy

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MkvIndexTest {
    private fun bytes(hex: String) = hex.replace(" ", "").chunked(2).map { it.toInt(16).toByte() }.toByteArray()

    /** At 0 s and 5 s for the video (1), at 2 s for the subtitles (2), after a checksum. */
    private val points = "BF84AABBCCDD" +
        "BB8B B38100 B786 F78101 F1811A" +
        "BB8C B38207D0 B786 F78102 F1811A" +
        "BB8D B3821388 B787 F78101 F1821234"
    private val index = bytes("1C53BB6B B0 $points")

    private fun read(data: ByteArray, video: Int) = MkvIndex.read(data, video).map { it.time to it.position }

    @Test
    fun `finds where a table of contents sends to`() {
        val table = bytes("114D9B74 90 4DBB8D 53AB84 114D9B74 53AC83 28774B")
        assertEquals(0x28774BL, MkvIndex.position(table, MkvIndex.CONTENTS))
        assertNull(MkvIndex.position(table, MkvIndex.CUES))
        assertNull(MkvIndex.position(table.copyOf(table.size - 2), MkvIndex.CONTENTS)) // cut short
    }

    @Test
    fun `reads the points of the video only`() {
        assertEquals(index.size, MkvIndex.size(index))
        assertEquals(listOf(0L to 0x1AL, 5000L to 0x1234L), read(index, 1))
        assertEquals(listOf(0L to 0x1AL, 5000L to 0x1234L), read(index, 9)) // no such track: the first one
    }

    @Test
    fun `gives up on what is not an index`() {
        assertEquals(0, MkvIndex.size(bytes("1F43B675 85 E7821388 00")))
        assertEquals(0, MkvIndex.size(bytes("1C53BB6B 01FFFFFFFFFFFFFF 00"))) // of unknown size
        assertEquals(0, MkvIndex.size(bytes("1C53BB6B")))
        for (size in index.indices) assertTrue(read(index.copyOf(size), 1).size < 2) // cut short: no crash
        assertTrue(read(bytes("1C53BB6B 85 BBFFFFFFFF"), 1).isEmpty())
    }
}
