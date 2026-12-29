package ch.jrmy.poplaxy

/** Reads the index of an MKV (cues), and where the tables of contents say it is. */
object MkvIndex {
    /** Time in units of the file, and position from the start of its content. */
    class Point(val time: Long, val position: Long)

    val CONTENTS = byteArrayOf(0x11, 0x4D, 0x9B.toByte(), 0x74)
    val CUES = byteArrayOf(0x1C, 0x53, 0xBB.toByte(), 0x6B)
    private const val LARGEST = 4 * 1024 * 1024 // bytes, those of a long movie with 40 tracks take less than one million
    private const val POINT = 0xBB
    private const val TIME = 0xB3
    private const val PLACE = 0xB7
    private const val TRACK = 0xF7
    private const val POSITION = 0xF1

    /** Where a table of contents says that `part` is, from the start of the content. */
    fun position(data: ByteArray, part: ByteArray): Long? {
        val entry = byteArrayOf(0x53, 0xAB.toByte(), 0x84.toByte()) + part + byteArrayOf(0x53, 0xAC.toByte())
        val at = data.find(entry)
        return if (at < 0) null else number(data, at + entry.size)?.takeIf { it >= 0 }
    }

    /** Bytes taken by the index that starts there; 0 when it is not one, or an absurd one. */
    fun size(start: ByteArray): Int {
        if (start.find(CUES) != 0) return 0
        val (from, to) = content(start, CUES.size) ?: return 0
        return if (to in from..LARGEST) to.toInt() else 0
    }

    /** The points of the video, or of the first track there is when `video` has none, in order. */
    fun read(data: ByteArray, video: Int): List<Point> {
        val tracks = mutableMapOf<Int, MutableList<Point>>()
        val (start, end) = content(data, CUES.size) ?: return emptyList()
        each(data, start, end) { point, from, to ->
            if (point != POINT) return@each
            var time = -1L
            each(data, from, to) { part, partFrom, partTo ->
                if (part == TIME) time = value(data, partFrom, partTo)
                if (part != PLACE) return@each
                var track = -1L
                var position = -1L
                each(data, partFrom, partTo) { id, valueFrom, valueTo ->
                    if (id == TRACK) track = value(data, valueFrom, valueTo)
                    if (id == POSITION) position = value(data, valueFrom, valueTo)
                }
                if (time >= 0 && position >= 0) tracks.getOrPut(track.toInt()) { mutableListOf() }.add(Point(time, position))
            }
        }
        return (tracks[video] ?: tracks.values.firstOrNull()).orEmpty().sortedBy { it.time }
    }

    /** Where what follows a mark starts and ends, from the size written at `at`. */
    private fun content(data: ByteArray, at: Int): Pair<Int, Long>? {
        val width = data.getOrNull(at)?.let(::width) ?: return null
        if (at + width > data.size) return null
        val size = value(data, at, at + width) and (1L shl 7 * width) - 1
        return at + width to at + width + size
    }

    /** Goes through the parts between two places. All the marks inside an index take one byte, but those of rare parts it skips. */
    private fun each(data: ByteArray, start: Int, end: Long, part: (id: Int, from: Int, to: Long) -> Unit) {
        var at = start
        val stop = minOf(end, data.size.toLong())
        while (at < stop) {
            val mark = width(data[at]) ?: return
            val (from, to) = content(data, at + mark) ?: return
            if (to > stop) return
            part(if (mark == 1) data[at].toInt() and 0xff else 0, from, to)
            at = to.toInt()
        }
    }

    private fun value(data: ByteArray, from: Int, to: Long) =
        (from until to.toInt()).fold(0L) { sum, i -> (sum shl 8) or (data[i].toLong() and 0xff) }

    private fun value(data: ByteArray, from: Int, to: Int) = value(data, from, to.toLong())
}

/** Where these bytes first are, or -1. */
internal fun ByteArray.find(bytes: ByteArray) =
    (0..size - bytes.size).indexOfFirst { at -> bytes.indices.all { this[at + it] == bytes[it] } }
