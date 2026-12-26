package ch.jrmy.poplaxy

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CropTest {
    /** A picture of 1080 rows between two black bars. */
    private fun picture(top: Int, bottom: Int = top) = IntArray(1080) { if (it < top || it >= 1080 - bottom) 12 else 90 }

    @Test
    fun `the bars are measured, and the smallest one is cut on both sides`() {
        assertEquals(140 / 1080f, Bars().next(picture(138)), 0.0001f)
        assertEquals(102 / 1080f, Bars().next(picture(138, 100)), 0.0001f)
        assertEquals(0f, Bars().next(picture(138, 0)), 0f)
    }

    @Test
    fun `dark scenes and titles on black change nothing`() {
        val bars = Bars()
        assertEquals(0f, bars.next(IntArray(1080)), 0f)
        val known = bars.next(picture(138))
        assertEquals(known, bars.next(IntArray(1080)), 0f)
        assertEquals(known, bars.next(picture(480)), 0f)
        assertFalse(bars.none)
    }

    @Test
    fun `a full scene is shown whole at once, and the bars are cut again later`() {
        val bars = Bars()
        val known = bars.next(picture(138))
        assertEquals(0f, bars.next(picture(0)), 0f)
        repeat(29) { assertEquals(0f, bars.next(picture(138)), 0f) }
        assertEquals(known, bars.next(picture(138)), 0f)
    }

    @Test
    fun `no bars only after a while`() {
        val bars = Bars()
        repeat(29) { bars.next(picture(0)) }
        assertFalse(bars.none)
        bars.next(picture(0))
        assertTrue(bars.none)
    }

    @Test
    fun `the part shown always has the shape of the screen`() {
        val screen = 16 / 9f
        for ((picture, bar) in listOf(2.39f to 0f, screen to 0.128f, 4 / 3f to 0f, screen to 0f, 2f to 0.05f)) {
            val (across, down) = visible(picture, screen, bar)
            assertEquals(screen, picture * across / down, 0.001f)
            assertTrue(across <= 1f && down <= 1 - 2 * bar + 0.001f)
        }
    }

    @Test
    fun `HDR light, from black to the peak`() {
        assertEquals(0.0, ToneMap.fromPq(0.0), 0.001)
        assertEquals(100.0, ToneMap.fromPq(0.5081), 0.5) // values of the standard
        assertEquals(1000.0, ToneMap.fromPq(0.7518), 3.0)
        assertEquals(0.3, ToneMap.compress(0.3), 0.0)
        assertEquals(1.0, ToneMap.compress(1000.0 / 203), 0.0001)
        val steps = (0..100).map { ToneMap.compress(it / 20.0) }
        assertEquals(steps.sorted(), steps)
    }

    /** Red, green and blue, from 0 to 255, for a color of the cube. */
    private fun shown(red: Int, green: Int, blue: Int): List<Int> {
        val row = blue / ToneMap.SQUARES * ToneMap.SIZE + green
        val at = (row * ToneMap.SIDE + blue % ToneMap.SQUARES * ToneMap.SIZE + red) * 4
        val table = ToneMap.table(false)
        return (0..2).map { table.get(at + it).toInt() and 0xff }
    }

    @Test
    fun `gray stays gray in the table, from black to white`() {
        val grays = (0 until ToneMap.SIZE).map { shown(it, it, it) }
        for ((red, green, blue) in grays) {
            assertEquals(red.toFloat(), green.toFloat(), 1f)
            assertEquals(red.toFloat(), blue.toFloat(), 1f)
        }
        assertEquals(0, grays.first()[0])
        assertEquals(255, grays.last()[0])
        assertEquals(grays.sortedBy { it[0] }, grays)
    }

    @Test
    fun `each color is in its place in the table`() {
        val half = ToneMap.SIZE / 2
        assertEquals(0, shown(half, 0, 0).indices.maxBy { shown(half, 0, 0)[it] })
        assertEquals(1, shown(0, half, 0).indices.maxBy { shown(0, half, 0)[it] })
        assertEquals(2, shown(0, 0, half).indices.maxBy { shown(0, 0, half)[it] })
    }
}
