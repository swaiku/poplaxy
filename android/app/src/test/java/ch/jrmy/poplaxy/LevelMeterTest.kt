package ch.jrmy.poplaxy

import androidx.media3.common.C
import java.nio.ByteBuffer
import java.nio.ByteOrder
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class LevelMeterTest {
    /** 100 ms of a constant sample, on two channels at 1000 Hz. */
    private fun block(sample: Int) = ByteBuffer.allocate(400).order(ByteOrder.LITTLE_ENDIAN).apply {
        repeat(200) { putShort(sample.toShort()) }
        flip()
    }

    @Test
    fun givesTheLevelOfWhatIsHeard() {
        val meter = LevelMeter()
        meter.flush(1000, 2, C.ENCODING_PCM_16BIT)
        meter.handleBuffer(block(16384))
        meter.handleBuffer(block(0))
        assertNull(meter.at(50))
        assertEquals(-6.0, meter.at(150)!!, 0.1)
        assertEquals(-90.0, meter.at(200)!!, 0.0)
        assertEquals(-90.0, meter.at(null)!!, 0.0)
        meter.flush(1000, 2, C.ENCODING_PCM_FLOAT)
        meter.handleBuffer(block(16384))
        assertNull(meter.at(null))
    }
}
