package io.github.strawwaffle.glorp.community

import io.github.strawwaffle.glorp.auth.MemorySecretStore
import io.github.strawwaffle.glorp.chat.MemoryChatPrefs
import io.github.strawwaffle.glorp.site.Embed
import io.github.strawwaffle.glorp.video.RadioTracks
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

/** Previewing a search result, against the station playing on. */
@OptIn(ExperimentalCoroutinesApi::class)
class RadioPreviewTest {
    private var revision = 1

    private fun body(path: String) = when (path) {
        "/api/stations/main/revision" -> """{"revision":$revision}"""
        "/api/stations/main" -> """{"station":{"slug":"main","name":"DGG Radio"},"revision":$revision,"onAir":true,"current":{"id":"q$revision",
            "media":{"id":"m$revision","title":"Song $revision","provider":"youtube","durationSeconds":200}},"queue":[],"myQueue":[]}"""
        else -> "{}"
    }

    private fun TestScope.radio(played: MutableList<String>) = Radio(
        HttpClient(MockEngine.create {
            dispatcher = UnconfinedTestDispatcher(testScheduler)
            addHandler { respond(body(it.url.encodedPath), HttpStatusCode.OK, headersOf(HttpHeaders.ContentType, "application/json")) }
        }),
        backgroundScope, MemorySecretStore(), MemoryChatPrefs(), savesData = {},
    ).apply {
        onTrack = { played += it.id }
        onPreview = { played += if (it == null) "back" else "preview " + RadioTracks.itemOf(it)!!.media.title }
    }

    private fun result(id: String, title: String) = RadioSearchResult("youtube", "https://www.youtube.com/watch?v=$id", title, "Band", 100, null)

    @Test
    fun theStationsNextTrackWaitsForThePreviewToClose() = runTest {
        val played = mutableListOf<String>()
        val radio = radio(played)
        radio.listen(true)
        runCurrent()
        assertEquals(listOf("main:q1"), played)
        radio.preview(result("aaaaaaaaaaa", "Clip"))
        revision = 2
        advanceTimeBy(Radio.POLL_MS * 2)
        assertEquals("q2", radio.snapshot?.current?.id)
        assertEquals(listOf("main:q1", "preview Clip"), played)
        // Another one, then closed by pressing it again: the station, at the track it's on now.
        radio.preview(result("bbbbbbbbbbb", "Other"))
        radio.preview(result("bbbbbbbbbbb", "Other"))
        assertNull(radio.previewing)
        assertEquals(listOf("main:q1", "preview Clip", "preview Other", "main:q2"), played)
    }

    @Test
    fun withoutListeningThePlayerGoesBackToWhatItHad() = runTest {
        val played = mutableListOf<String>()
        val radio = radio(played)
        radio.preview(result("aaaaaaaaaaa", "Clip"))
        radio.clearResults()
        radio.closePreview()
        assertEquals(listOf("preview Clip", "back"), played)
    }

    @Test
    fun aPreviewsOwnPlayerWhenTheAppCantPlayIt() {
        val video = RadioTracks.preview("main", result("aaaaaaaaaaa", "Clip"))
        assertTrue(RadioTracks.isPreview(video))
        assertEquals("https://www.youtube.com/embed/aaaaaaaaaaa?autoplay=1&playsinline=1", RadioTracks.previewUrl(video))
        val sound = RadioTracks.preview("main", RadioSearchResult("soundcloud", "https://soundcloud.com/a/b", "S", "A", 100, null))
        assertTrue(RadioTracks.previewUrl(sound)!!.startsWith("https://w.soundcloud.com/player/?url=https%3A%2F%2Fsoundcloud.com%2Fa%2Fb&"))
        val station = Embed(RadioTracks.PLATFORM, "main:q1")
        assertTrue(!RadioTracks.isPreview(station))
        assertNull(RadioTracks.previewUrl(station))
    }
}
