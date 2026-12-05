package io.github.strawwaffle.glorp.community

import io.github.strawwaffle.glorp.site.Embed
import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** DggRadio against a fake of DGG Radio's API (dgg-radio's docs/userscript-api.md). */
@OptIn(ExperimentalCoroutinesApi::class)
class DggRadioTest {
    private class FakeStation {
        var revision = 1
        var onAir = true
        var track = "First Song"
        val paths = ArrayList<String>()

        fun body(path: String): String {
            paths += path
            return when (path) {
                "/api/stations" -> """{"stations":[
                    {"slug":"main","name":"DGG Radio","streamChannel":{"platform":"kick","id":"dggjams"}},
                    {"slug":"late-night","name":"Late Night","streamChannel":null}]}"""
                "/api/stations/main/revision" -> """{"revision":$revision}"""
                "/api/stations/main" -> """{"onAir":$onAir,"serverTime":"2026-12-05T01:00:00Z","current":{
                    "id":"q$revision","startedAt":"2026-12-05T01:00:00Z","requestedBy":{"username":"Somebody"},
                    "media":{"title":"$track","artist":"An Artist","thumbnailUrl":"https://i.ytimg.com/x.jpg"}}}"""
                else -> "{}"
            }
        }
    }

    // On the test's own clock, so its answers come within virtual time.
    private fun TestScope.client(station: FakeStation) = HttpClient(MockEngine.create {
        dispatcher = UnconfinedTestDispatcher(testScheduler)
        addHandler { request ->
            respond(station.body(request.url.encodedPath), HttpStatusCode.OK, headersOf(HttpHeaders.ContentType, "application/json"))
        }
    })

    @Test
    fun followsTheStationWhoseChannelPlaysAndShowsTracksAsTheyReachTheListener() = runTest {
        val station = FakeStation()
        val radio = DggRadio(client(station), backgroundScope, api = "https://radio.example")
        radio.follow(Embed("kick", "dggJams"), behindMs = 4_000)
        runCurrent()
        // Started at the server's now: heard after the restream's lag and the player's 4 s.
        assertNull(radio.track.value)
        advanceTimeBy(DggRadio.RESTREAM_LAG_MS + 4_000 + 1)
        val first = radio.track.value!!
        assertEquals("First Song", first.title)
        assertEquals("An Artist", first.artist)
        assertEquals("Somebody", first.requestedBy)
        assertEquals("DGG Radio", first.station)

        station.revision = 2
        station.track = "Second Song"
        advanceTimeBy(DggRadio.POLL_MS + DggRadio.RESTREAM_LAG_MS + 4_000 + 1)
        assertEquals("Second Song", radio.track.value?.title)

        station.onAir = false
        station.revision = 3
        advanceTimeBy(DggRadio.POLL_MS + 1)
        assertNull(radio.track.value)
    }

    @Test
    fun asksNothingMoreForAStreamNoStationPlaysOn() = runTest {
        val station = FakeStation()
        val radio = DggRadio(client(station), backgroundScope, api = "https://radio.example")
        radio.follow(Embed("kick", "destiny"), behindMs = 0)
        advanceTimeBy(DggRadio.POLL_MS * 3)
        assertNull(radio.track.value)
        assertEquals(listOf("/api/stations"), station.paths)
    }

    @Test
    fun stopsWhenTheStreamChanges() = runTest {
        val station = FakeStation()
        val radio = DggRadio(client(station), backgroundScope, api = "https://radio.example")
        radio.follow(Embed("kick", "dggjams"), behindMs = 0)
        advanceTimeBy(DggRadio.RESTREAM_LAG_MS + 1)
        assertEquals("First Song", radio.track.value?.title)
        radio.follow(null, behindMs = 0)
        assertNull(radio.track.value)
        val asked = station.paths.size
        advanceTimeBy(DggRadio.POLL_MS * 3)
        assertTrue(station.paths.size == asked, "no more requests once stopped")
    }
}
