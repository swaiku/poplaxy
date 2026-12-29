package ch.jrmy.poplaxy

import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.util.UnstableApi
import androidx.media3.extractor.DefaultExtractorsFactory
import androidx.media3.extractor.Extractor
import androidx.media3.extractor.ExtractorInput
import androidx.media3.extractor.ExtractorOutput
import androidx.media3.extractor.ExtractorsFactory
import androidx.media3.extractor.ForwardingExtractorOutput
import androidx.media3.extractor.PositionHolder
import androidx.media3.extractor.SeekMap
import androidx.media3.extractor.SeekPoint
import androidx.media3.extractor.mkv.MatroskaExtractor
import androidx.media3.extractor.text.SubtitleParser

/**
 * Media3 plays an MKV without an index from its beginning only: any seek goes back to 0, and so does resuming. Its parts
 * (clusters) say their time though, so the right one can be looked for, as mpv does.
 */
@OptIn(UnstableApi::class)
class SeekableMkv(private val mkv: Extractor) : Extractor by mkv {
    private var length = C.LENGTH_UNSET.toLong()
    private var scale = 0L // ns per unit of time of the file
    private var indexless = false
    private var search: ClusterSearch? = null

    // Kotlin does not hand over the methods that Java gives a body to.
    override fun getSniffFailureDetails() = mkv.sniffFailureDetails

    override fun getUnderlyingImplementation() = mkv.underlyingImplementation

    override fun init(output: ExtractorOutput) = mkv.init(
        object : ForwardingExtractorOutput(output) {
            override fun seekMap(seekMap: SeekMap) {
                indexless = !seekMap.isSeekable && seekMap.durationUs > 0 && length > 0
                super.seekMap(if (indexless) Guess(seekMap.durationUs, length) else seekMap)
            }
        }
    )

    override fun read(input: ExtractorInput, seekPosition: PositionHolder): Int {
        length = input.length
        if (scale == 0L) scale = scale(input)
        val search = search ?: return mkv.read(input, seekPosition)
        val found = search.run(input, scale)
        if (search.done) this.search = null
        if (found == input.position) return Extractor.RESULT_CONTINUE
        seekPosition.position = found
        return Extractor.RESULT_SEEK
    }

    override fun seek(position: Long, timeUs: Long) {
        mkv.seek(position, timeUs)
        search = if (indexless && timeUs > 0) ClusterSearch(timeUs, position, length) else null
    }

    /** Where to start looking, as if each second took the same room. */
    private class Guess(private val duration: Long, private val length: Long) : SeekMap {
        override fun isSeekable() = true

        override fun getDurationUs() = duration

        override fun getSeekPoints(timeUs: Long): SeekMap.SeekPoints {
            val share = (timeUs.toDouble() / duration).coerceIn(0.0, 1.0)
            return SeekMap.SeekPoints(SeekPoint(timeUs, (length * share).toLong().coerceAtMost(length - 1)))
        }
    }

    private companion object {
        const val HEADER = 64 * 1024 // bytes, the scale is well before
        const val USUAL_SCALE = 1_000_000L // ns
        val SCALE = byteArrayOf(0x2A, 0xD7.toByte(), 0xB1.toByte())

        fun scale(input: ExtractorInput): Long {
            if (input.position != 0L) return USUAL_SCALE
            val header = ByteArray(HEADER)
            var size = 0
            while (size < HEADER) size += input.peek(header, size, HEADER - size).takeIf { it > 0 } ?: break
            input.resetPeekPosition()
            for (i in 0 until size - 12) {
                if (SCALE.indices.all { header[i + it] == SCALE[it] }) return number(header, i + 3)?.takeIf { it > 0 } ?: USUAL_SCALE
            }
            return USUAL_SCALE
        }
    }
}

/** Finds the last cluster that starts before `target`, in µs, by halving where it may be. */
@OptIn(UnstableApi::class)
class ClusterSearch(target: Long, private var probe: Long, length: Long) {
    // Its first picture may come a little after the start of a cluster: rather a few seconds decoded for nothing.
    private val target = target - EARLY
    private var low = 0L
    private var high = length
    var done = false
        private set

    /** Where to read next: from there on for good once `done`. */
    fun run(input: ExtractorInput, scale: Long): Long {
        while (!done) {
            probe = probe.coerceIn(low, high - 1)
            if (input.position != probe) return probe
            val cluster = next(input, high)
            val time = cluster?.let { it.time * scale / 1000 }
            if (cluster == null || time!! > target) {
                high = probe
            } else {
                low = cluster.position
                if (target - time <= CLOSE) done = true
            }
            if (high - low <= NEAR) done = true
            probe = low + (high - low) / 2
        }
        return low
    }

    private class Cluster(val position: Long, val time: Long)

    /** Reads on without keeping anything: a cluster can take 50 MB in 4K. */
    private fun next(input: ExtractorInput, end: Long): Cluster? {
        val seen = ByteArray(CHUNK + START)
        var kept = 0 // from the chunk before, when a cluster may start at its end
        while (true) {
            val from = input.position - kept
            val read = input.read(seen, kept, CHUNK)
            if (read == C.RESULT_END_OF_INPUT) return null
            val size = kept + read
            for (i in 0..size - START) {
                if (from + i >= end) return null
                time(seen, i)?.let { return Cluster(from + i, it) }
            }
            kept = minOf(size, START - 1)
            seen.copyInto(seen, 0, size - kept, size)
        }
    }

    companion object {
        private const val EARLY = 3_000_000L // µs
        private const val CLOSE = 5_000_000L // µs, about the length of a cluster
        private const val NEAR = 256 * 1024L // bytes
        private const val CHUNK = 64 * 1024 // bytes
        const val START = 4 + 8 + 6 + 10 // bytes: mark and size of a cluster, its checksum if any, then its time

        /** That of the cluster that starts at `at`, in units of the file; nothing when it is not one. */
        fun time(data: ByteArray, at: Int): Long? {
            if (data[at] != 0x1F.toByte() || data[at + 1] != 0x43.toByte()) return null
            if (data[at + 2] != 0xB6.toByte() || data[at + 3] != 0x75.toByte()) return null
            var next = at + 4 + (width(data[at + 4]) ?: return null)
            if (data[next] == 0xBF.toByte() && data[next + 1] == 0x84.toByte()) next += 6
            return if (data[next] == 0xE7.toByte()) number(data, next + 1) else null
        }
    }
}

/** Bytes taken by a size, told by its first one. */
private fun width(first: Byte) = (first.toInt() and 0xff).takeIf { it > 0 }?.let { Integer.numberOfLeadingZeros(it) - 23 }

/** A size on one byte, then as many bytes of a number. */
private fun number(data: ByteArray, at: Int): Long? {
    val size = data[at].toInt() and 0xff xor 0x80
    if (size !in 1..8 || at + size >= data.size) return null
    return (1..size).fold(0L) { sum, i -> (sum shl 8) or (data[at + i].toLong() and 0xff) }
}

@OptIn(UnstableApi::class)
class SeekableExtractors(private val all: DefaultExtractorsFactory = DefaultExtractorsFactory()) : ExtractorsFactory {
    override fun setSubtitleParserFactory(factory: SubtitleParser.Factory) = apply { all.setSubtitleParserFactory(factory) }

    @Deprecated("Deprecated in Java")
    @Suppress("DEPRECATION")
    override fun experimentalSetTextTrackTranscodingEnabled(enabled: Boolean) =
        apply { all.experimentalSetTextTrackTranscodingEnabled(enabled) }

    override fun experimentalSetCodecsToParseWithinGopSampleDependencies(codecs: Int) =
        apply { all.experimentalSetCodecsToParseWithinGopSampleDependencies(codecs) }

    override fun setParseHagcMetadata(parse: Boolean) = apply { all.setParseHagcMetadata(parse) }

    override fun createExtractors() = all.createExtractors().map(::seekable).toTypedArray()

    override fun createExtractors(uri: Uri, headers: Map<String, List<String>>) =
        all.createExtractors(uri, headers).map(::seekable).toTypedArray()

    private fun seekable(extractor: Extractor) = if (extractor is MatroskaExtractor) SeekableMkv(extractor) else extractor
}
