package ch.jrmy.poplaxy

/** Black bars that are part of the picture itself. Measured again and again: some movies change format on the way. */
class Bars {
    private val last = ArrayDeque<Float>()

    /** True once enough was seen to say that this movie has none. */
    val none get() = last.size == REMEMBERED && last.all { it == 0f }

    /**
     * Share of the height to cut at the top and at the bottom, from the brightest point of each row (0 to 255).
     * The smallest bars seen lately win: rather a bit of bar than a cut picture.
     */
    fun next(rows: IntArray): Float {
        val first = rows.indexOfFirst { it > BLACK }
        val bar = if (first < 0) rows.size else minOf(first, rows.size - 1 - rows.indexOfLast { it > BLACK })
        // A dark scene, or a title on black, says nothing about the bars.
        if (bar <= rows.size * HIGHEST) {
            if (last.size == REMEMBERED) last.removeFirst()
            last.addLast(if (bar < SMALLEST) 0f else (bar + BLUR).toFloat() / rows.size)
        }
        return last.minOrNull() ?: 0f
    }

    private companion object {
        const val BLACK = 20 // the noise of the compression stays under it
        const val HIGHEST = 0.2f // share of the height: 0.18 for the widest movies, in 2.76:1
        const val SMALLEST = 4 // rows
        const val BLUR = 2 // rows, between the bar and the picture
        const val REMEMBERED = 30 // measures, one per second
    }
}

/** Share of the width and of the height to show so that the picture fills the screen without being distorted. */
fun visible(picture: Float, screen: Float, bar: Float): Pair<Float, Float> {
    val height = 1 - 2 * bar
    val ratio = picture / height
    return if (ratio > screen) screen / ratio to height else 1f to height * ratio / screen
}
