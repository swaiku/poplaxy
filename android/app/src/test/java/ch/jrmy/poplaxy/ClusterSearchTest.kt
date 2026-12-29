package ch.jrmy.poplaxy

import androidx.media3.common.C
import androidx.media3.extractor.DefaultExtractorInput
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ClusterSearchTest {
    private fun bytes(hex: String) = hex.replace(" ", "").chunked(2).map { it.toInt(16).toByte() }.toByteArray()

    private fun start(time: Int) = bytes("1F43B675 01000000000A0000 E784 %08x".format(time))

    /** Clusters of 5 s, each with its own size, after a header. */
    private val sizes = List(200) { if (it in 60..90) 900_000 else 40_000 + it * 97 }
    private val starts = sizes.runningFold(1000) { at, size -> at + size }
    private val file = ByteArray(starts.last()).also { file -> sizes.indices.forEach { start(it * 5000).copyInto(file, starts[it]) } }

    private fun open(at: Long): DefaultExtractorInput {
        var next = at.toInt()
        return DefaultExtractorInput(
            { buffer, offset, length ->
                val size = minOf(length, file.size - next)
                if (size > 0) file.copyInto(buffer, offset, next, next + size)
                next += size
                if (size > 0) size else C.RESULT_END_OF_INPUT
            },
            at,
            file.size.toLong()
        )
    }

    private fun clusters() = Clusters(sizes.size * 5_000_000L, file.size.toLong())

    private var opened = 0

    private fun find(seconds: Int, from: Long, known: Clusters = clusters()): Int {
        val search = ClusterSearch(seconds * 1_000_000L, from, known)
        opened = 0
        var input = open(from)
        repeat(40) {
            val at = search.run(input, 1_000_000)
            if (search.done) return at.toInt()
            input = open(at)
            opened++
        }
        throw AssertionError("never ends")
    }

    @Test
    fun `finds the part to start from, wherever it looks first`() {
        for (seconds in listOf(20, 299, 350, 452, 700, 999)) {
            for (from in listOf(0L, file.size / 2L, file.size - 1L)) {
                val at = find(seconds, from)
                val cluster = if (at == 0) 0 else starts.indexOf(at) // 0: the header, read again before the first one
                // Close enough counts, as does a small part of the file that is quickly read.
                assertTrue("$seconds s from $from: $cluster", cluster >= 0 && cluster * 5 <= seconds && seconds - cluster * 5 < 45)
            }
        }
    }

    @Test
    fun `goes there in a few tries, and at once the second time`() {
        val known = clusters()
        for (seconds in listOf(120, 320, 452, 700, 999)) {
            val first = find(seconds, known.guess(seconds * 1_000_000L), known)
            assertTrue("$seconds s: $opened", opened <= 4)
            assertEquals(first, find(seconds, first.toLong(), known))
            assertEquals(0, opened)
        }
    }

    @Test
    fun `starts over for the first seconds`() = assertEquals(0, find(2, 100))

    @Test
    fun `reads the time of a part, and nothing else`() {
        val rest = "00".repeat(ClusterSearch.START)
        assertEquals(5000L, ClusterSearch.time(bytes("1F43B675 85 E7821388 $rest"), 0))
        assertEquals(5000L, ClusterSearch.time(bytes("1F43B675 85 BF84AABBCCDD E7821388 $rest"), 0))
        assertEquals(5000L, ClusterSearch.time(bytes("1F43B675 01FFFFFFFFFFFFFF E7821388 $rest"), 0)) // of unknown size
        assertNull(ClusterSearch.time(bytes("1F43B675 00 E7821388 $rest"), 0))
        assertNull(ClusterSearch.time(bytes("1F43B675 85 A3821388 $rest"), 0))
        assertNull(ClusterSearch.time(bytes("1F43B675 85 E7FF1388 $rest"), 0))
    }
}
