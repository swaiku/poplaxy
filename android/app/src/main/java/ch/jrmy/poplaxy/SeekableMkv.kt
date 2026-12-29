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
import androidx.media3.extractor.IndexSeekMap
import androidx.media3.extractor.PositionHolder
import androidx.media3.extractor.SeekMap
import androidx.media3.extractor.SeekPoint
import androidx.media3.extractor.TrackOutput
import androidx.media3.extractor.mkv.MatroskaExtractor
import androidx.media3.extractor.text.SubtitleParser
import java.util.concurrent.ConcurrentSkipListMap

/**
 * Media3 plays an MKV without an index from its beginning only: any seek goes back to 0, and so does resuming. It also
 * misses the index of those edited after they were made, that only a second table of contents, at the end, tells about:
 * it is read at the first jump. Without any, the parts (clusters) say their time, so the right one can be looked for, as
 * mpv does.
 */
@OptIn(UnstableApi::class)
class SeekableMkv(private val mkv: Extractor) : Extractor by mkv {
    private var length = C.LENGTH_UNSET.toLong()
    private var scale = 0L // ns per unit of time of the file
    private var known: Clusters? = null // only without an index, as far as Media3 knows
    private var wanted = C.TIME_UNSET // µs, until the place to start from is found
    private var search: ClusterSearch? = null
    private var video = C.INDEX_UNSET // number of its track
    private var start = 0L // positions are written from there

    // Also asked from the playback thread.
    @Volatile private var contents: Long? = null // the second table of contents, until it is read

    private var cues: Long? = null // where the index is

    @Volatile private var index: SeekMap? = null

    // Kotlin does not hand over the methods that Java gives a body to.
    override fun getSniffFailureDetails() = mkv.sniffFailureDetails

    override fun getUnderlyingImplementation() = mkv.underlyingImplementation

    override fun init(output: ExtractorOutput) = mkv.init(
        object : ForwardingExtractorOutput(output) {
            override fun track(id: Int, type: Int): TrackOutput {
                if (type == C.TRACK_TYPE_VIDEO && video == C.INDEX_UNSET) video = id
                return super.track(id, type)
            }

            override fun seekMap(seekMap: SeekMap) {
                val searched = !seekMap.isSeekable && seekMap.durationUs > 0 && length > 0
                known = if (searched) Clusters(seekMap.durationUs, length) else null
                super.seekMap(known?.let { Places(it) } ?: seekMap)
            }
        }
    )

    override fun read(input: ExtractorInput, seekPosition: PositionHolder): Int {
        length = input.length
        if (scale == 0L) readHeader(input)
        val known = known
        if (known == null || wanted == C.TIME_UNSET) return mkv.read(input, seekPosition)
        val place = findIndex(input, known) ?: indexed() ?: search(input, known)
        if (place == input.position) return Extractor.RESULT_CONTINUE
        seekPosition.position = place
        return Extractor.RESULT_SEEK
    }

    private fun indexed() = index?.getSeekPoints(wanted)?.first?.position?.also { wanted = C.TIME_UNSET }

    private fun search(input: ExtractorInput, known: Clusters): Long {
        val search = search ?: ClusterSearch(wanted, known.guess(wanted), known).also { search = it }
        return search.run(input, scale).also { if (search.done) wanted = C.TIME_UNSET }
    }

    override fun seek(position: Long, timeUs: Long) {
        mkv.seek(position, timeUs)
        search = null
        // Also with the index: it may have come after the position was chosen.
        wanted = if (timeUs > 0) timeUs else C.TIME_UNSET
    }

    private fun readHeader(input: ExtractorInput) {
        scale = USUAL_SCALE
        if (input.position != 0L) return
        val header = peek(input, HEADER)
        val at = header.find(SCALE)
        if (at >= 0) number(header, at + SCALE.size)?.takeIf { it > 0 }?.let { scale = it }
        val segment = header.find(SEGMENT) + SEGMENT.size
        if (segment < SEGMENT.size || segment >= header.size) return
        start = segment + (width(header[segment]) ?: return).toLong()
        contents = MkvIndex.position(header, MkvIndex.CONTENTS)?.let { start + it }?.takeIf { it < input.length }
    }

    /** Where to read next to get the index, or nothing once it is read or missing. */
    private fun findIndex(input: ExtractorInput, known: Clusters): Long? {
        val from = contents ?: return null
        val at = cues ?: from
        if (input.position != at) return at
        if (cues == null) {
            cues = MkvIndex.position(peek(input, HEADER), MkvIndex.CUES)?.let { start + it }?.takeIf { it < input.length }
            cues?.let { return it }
        } else {
            val points = MkvIndex.read(peek(input, MkvIndex.size(peek(input, ClusterSearch.START))), video)
                .filter { start + it.position < input.length }
            if (points.isNotEmpty()) {
                val positions = LongArray(points.size) { start + points[it].position }
                index = IndexSeekMap(positions, LongArray(points.size) { points[it].time * scale / 1000 }, known.duration)
            }
        }
        contents = null
        return null
    }

    /** Where to start reading. */
    private inner class Places(private val known: Clusters) : SeekMap {
        override fun isSeekable() = true

        override fun getDurationUs() = known.duration

        override fun getSeekPoints(timeUs: Long) =
            index?.getSeekPoints(timeUs) ?: SeekMap.SeekPoints(SeekPoint(timeUs, contents?.takeIf { timeUs > 0 } ?: known.guess(timeUs)))
    }

    private companion object {
        const val HEADER = 64 * 1024 // bytes, the scale is well before
        const val USUAL_SCALE = 1_000_000L // ns
        val SCALE = byteArrayOf(0x2A, 0xD7.toByte(), 0xB1.toByte())
        val SEGMENT = byteArrayOf(0x18, 0x53, 0x80.toByte(), 0x67)

        /** What comes next, `size` bytes at most, without moving on. */
        fun peek(input: ExtractorInput, size: Int): ByteArray {
            val data = ByteArray(size)
            var read = 0
            while (read < size) read += input.peek(data, read, size - read).takeIf { it > 0 } ?: break
            input.resetPeekPosition()
            return data.copyOf(read)
        }
    }
}

/** The clusters met so far, from their time in µs to their position: each search helps the next ones. */
class Clusters(val duration: Long, val length: Long) {
    private val all = ConcurrentSkipListMap(mapOf(0L to 0L, duration to length)) // asked and filled from two threads

    fun add(time: Long, position: Long) = all.putIfAbsent(time, position)

    fun before(time: Long): Map.Entry<Long, Long> = all.floorEntry(time.coerceAtLeast(0))

    /** The one to start from, when it is known already. */
    fun found(time: Long) = before(time - ClusterSearch.EARLY).takeIf { time - ClusterSearch.EARLY - it.key <= ClusterSearch.CLOSE }?.value

    fun after(time: Long): Map.Entry<Long, Long> = all.higherEntry(time) ?: all.lastEntry()

    /** Where to read to come across the right cluster, as if each second took the same room between two known ones. */
    fun guess(time: Long): Long {
        found(time)?.let { return it }
        val aim = time - ClusterSearch.AIM
        val (from, low) = before(aim)
        val (to, high) = after(aim)
        val share = if (to > from) ((aim - from).toDouble() / (to - from)).coerceIn(0.0, 1.0) else 0.0
        return (low + ((high - low) * share).toLong()).coerceIn(0, length - 1)
    }
}

/** Finds a cluster that starts shortly before `time`, in µs. Each place read may be a new connection: as few as possible. */
@OptIn(UnstableApi::class)
class ClusterSearch(private val time: Long, private var probe: Long, private val known: Clusters) {
    // Its first picture may come a little after the start of a cluster: rather a few seconds decoded for nothing.
    private val target = time - EARLY
    private var low = known.before(target).value
    private var high = known.length
    private var tries = 0
    var done = known.found(time) != null
        private set

    /** Where to read next: from there on for good once `done`. */
    fun run(input: ExtractorInput, scale: Long): Long {
        while (!done) {
            probe = probe.coerceIn(low, high - 1)
            if (input.position != probe) return probe
            val cluster = next(input, high)
            val at = cluster?.let { it.time * scale / 1000 }
            if (at != null) known.add(at, cluster.position)
            if (at == null || at > target) {
                high = probe
            } else {
                low = cluster.position
                if (target - at <= CLOSE) done = true
            }
            if (high - low <= NEAR) done = true
            // Halving always ends, when the bitrate changes too much to guess.
            probe = if (++tries % 3 == 0) low + (high - low) / 2 else known.guess(time)
        }
        return low
    }

    private class Cluster(val position: Long, val time: Long)

    /** Reads on until the next one, and stops there. Nothing is kept: a cluster can take 50 MB in 4K. */
    private fun next(input: ExtractorInput, end: Long): Cluster? {
        val seen = ByteArray(CHUNK)
        while (input.position < end) {
            input.resetPeekPosition()
            var size = 0
            while (size < CHUNK) size += input.peek(seen, size, CHUNK - size).takeIf { it > 0 } ?: break
            for (i in 0..size - START) {
                if (input.position + i >= end) return null
                val time = time(seen, i) ?: continue
                input.skipFully(i)
                return Cluster(input.position, time)
            }
            if (size < CHUNK) return null
            input.skipFully(CHUNK - START + 1) // one may start at the end of this chunk
        }
        return null
    }

    companion object {
        const val EARLY = 3_000_000L // µs
        const val CLOSE = 7_000_000L // µs, more than most clusters last
        const val AIM = EARLY + CLOSE - 1_000_000L // µs before the time asked for: the next cluster is then close enough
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
internal fun width(first: Byte) = (first.toInt() and 0xff).takeIf { it > 0 }?.let { Integer.numberOfLeadingZeros(it) - 23 }

/** A size on one byte, then as many bytes of a number. */
internal fun number(data: ByteArray, at: Int): Long? {
    if (at !in data.indices) return null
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
