package ch.jrmy.poplaxy

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CastReceiverTest {
    @Test
    fun onlyAsksAddonsForSources() {
        val asks = CastReceiver.SOURCES::matches
        assertTrue(asks("https://a.example/stream/movie/tt1.json"))
        assertTrue(asks("https://a.example/my%7Ckey/b/stream/series/kitsu%3A1%3A2.json"))
        val others = listOf(
            "http://192.168.0.1/stream/movie/tt1.json",
            "file:///stream/movie/tt1.json",
            "https://a.example/admin?x=/stream/movie/tt1.json",
            "https://a.example/#/stream/movie/tt1.json",
            "https://a.example/stream/movie/tt1.json?delete=1",
            "https://a.example/manifest.json"
        )
        others.forEach { assertFalse(it, asks(it)) }
    }
}
