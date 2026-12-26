package ch.jrmy.poplaxy

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class HevcCropTest {
    private fun bytes(hex: String) = hex.replace(" ", "").chunked(2).map { it.toInt(16).toByte() }.toByteArray()

    // Headers of a 3840x1600 video in HDR10, before and after `ffmpeg -bsf:v hevc_metadata=crop_left=498:crop_right=498`.
    private val whole = "420101022000000300900000030000030096a001e020064136595952930b9a848804820000030002000003003010"
    private val cropped = "420101022000000300900000030000030096a001e020064180fa01f5b6595952930b9a848804820000030002000003003010"
    private val before = "00000001 40010c01 00000001"
    private val after = "00000001 4401c172 000001 2601af12 000001 4201"

    @Test
    fun `same header as ffmpeg, and nothing else changes`() {
        assertArrayEquals(bytes(before + cropped + after), HevcCrop.cut(bytes(before + whole + after), 498, 0))
        assertArrayEquals(bytes("000001$cropped"), HevcCrop.cut(bytes("000001$whole"), 498, 0))
    }

    @Test
    fun `cuts add up`() {
        val once = HevcCrop.cut(bytes("000001$whole"), 300, 0)!!
        assertArrayEquals(bytes("000001$cropped"), HevcCrop.cut(once, 198, 0))
        val rows = HevcCrop.cut(HevcCrop.cut(once, 0, 40)!!, 0, 24)!!
        assertArrayEquals(HevcCrop.cut(once, 0, 64), rows)
    }

    @Test
    fun `nothing without a whole header`() {
        assertNull(HevcCrop.cut(ByteArray(0), 2, 2))
        assertNull(HevcCrop.cut(bytes("00000001 2601af12"), 2, 2))
        assertNull(HevcCrop.cut(bytes("00000001 67640028"), 2, 2)) // H.264
        for (size in 0 until 24) assertNull(HevcCrop.cut(bytes("000001" + whole.take(size * 2)), 2, 2))
    }

    @Test
    fun `the picture after the header is left alone`() {
        val picture = "000001 2601" + "00".repeat(5) + "000001$whole"
        assertEquals(null, HevcCrop.cut(bytes(picture), 2, 2))
    }
}
