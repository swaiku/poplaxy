package ch.jrmy.poplaxy

import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.audio.TeeAudioProcessor
import java.nio.ByteBuffer
import kotlin.math.log10
import kotlin.math.sqrt

/** How loud the sound is, block after block. It is decoded ahead: each level waits for the time it is heard. */
@OptIn(UnstableApi::class)
class LevelMeter : TeeAudioProcessor.AudioBufferSink {
    private class Level(val at: Long, val decibels: Double)

    private val levels = ArrayDeque<Level>()
    private var rate = 0 // samples per second, all channels together; 0 for a format that is not read
    private var heard = 0L // samples
    private var sum = 0.0
    private var count = 0

    // Called by the playback thread, and `at` by the main one.
    @Synchronized
    override fun flush(sampleRateHz: Int, channelCount: Int, encoding: Int) {
        rate = if (encoding == C.ENCODING_PCM_16BIT) sampleRateHz * channelCount else 0
        heard = 0
        sum = 0.0
        count = 0
        levels.clear()
    }

    @Synchronized
    override fun handleBuffer(buffer: ByteBuffer) {
        if (rate == 0) return
        while (buffer.remaining() >= 2) {
            val sample = buffer.getShort() / FULL
            sum += sample * sample
            heard++
            if (++count < rate * BLOCK / 1000) continue
            levels.addLast(Level(heard * 1000 / rate, (20 * log10(sqrt(sum / count))).coerceAtLeast(SILENCE)))
            if (levels.size > KEPT) levels.removeFirst()
            sum = 0.0
            count = 0
        }
    }

    /** In dB, 0 being the loudest, at this position in ms, or of the last block without one. */
    @Synchronized
    fun at(position: Long?): Double? = (if (position == null) levels.lastOrNull() else levels.lastOrNull { it.at <= position })?.decibels

    private companion object {
        const val FULL = 32768.0
        const val SILENCE = -90.0 // dB
        const val BLOCK = 100 // ms
        const val KEPT = 100 // blocks: more than what is decoded ahead
    }
}
