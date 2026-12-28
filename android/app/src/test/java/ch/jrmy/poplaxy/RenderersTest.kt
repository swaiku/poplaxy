package ch.jrmy.poplaxy

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RenderersTest {
    @Test
    fun `only the Dolby Vision of discs has an HDR10 picture to fall back on here`() {
        assertTrue(hasHdr10Inside("dvhe.07.06"))
        assertTrue(hasHdr10Inside("dvh1.07.06"))
        assertFalse(hasHdr10Inside("dvhe.05.06")) // its own colors
        assertFalse(hasHdr10Inside("dvhe.08.06")) // Media3 already handles it
        assertFalse(hasHdr10Inside("hvc1.2.4.L153.B0"))
        assertFalse(hasHdr10Inside(null))
    }
}
