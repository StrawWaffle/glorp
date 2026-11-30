package io.github.strawwaffle.glorp.update

import io.github.strawwaffle.glorp.chat.MemoryChatPrefs
import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpStatusCode
import io.ktor.http.Url
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class UpdateCountTest {
    private val digest = "c".repeat(64)
    private val latestJson = """{"tag_name":"v0.2.0","html_url":"https://github.com/StrawWaffle/glorp/releases/tag/v0.2.0",
        "assets":[{"name":"glorp-0.2.0.apk","browser_download_url":"https://example/glorp-0.2.0.apk","digest":"sha256:$digest"}]}"""

    private val installer = object : Installer {
        override suspend fun install(release: Release, progress: (Int) -> Unit): UpdateState = UpdateState.Idle
    }

    @Test
    fun countsAtMostOncePerUtcDay() {
        assertTrue(shouldCount(null, 20_000))
        assertFalse(shouldCount(20_000, 20_000))
        assertTrue(shouldCount(19_999, 20_000))
        // The UTC day turns at midnight UTC, whatever the phone's time zone.
        val midnight = 20_000L * 86_400_000
        assertEquals(19_999, utcDay(midnight - 1))
        assertEquals(20_000, utcDay(midnight))
    }

    @Test
    fun theApiAddress() {
        assertEquals("https://api/latest?app=android&version=0.1.67", latestUrl("https://api", "0.1.67", tests = false, count = false))
        assertEquals(
            "https://api/latest?app=android&version=0.1.67-test.2&tests=1&count=1",
            latestUrl("https://api", "0.1.67-test.2", tests = true, count = true),
        )
    }

    /** Every request's address, an API that answers (or not) and a day that can move on. */
    private inner class Fixture(var apiUp: Boolean = true) {
        val asked = mutableListOf<String>()
        var day = 20_000L
        val prefs = MemoryChatPrefs()

        fun updates(scope: CoroutineScope, counts: Boolean = true): Updates {
            val client = HttpClient(MockEngine { request ->
                asked += request.url.toString()
                when {
                    request.url.host == "api.glorp" && apiUp -> respond(latestJson)
                    request.url.host == "api.glorp" -> respond("", HttpStatusCode.BadGateway)
                    request.url.host == "api.github.com" -> respond(latestJson)
                    else -> respond("", HttpStatusCode.NotFound)
                }
            })
            return Updates(client, prefs, "0.1.0", installer, scope, apiUrl = "https://api.glorp", counts = counts, today = { day })
        }
    }

    /** Checks and waits, in real time (the mock engine answers on its own threads), for the check to end. */
    private suspend fun Updates.checked(force: Boolean = true): UpdateState {
        check(force)
        return withContext(Dispatchers.Default) {
            withTimeout(10_000) { state.first { it !is UpdateState.Checking && it !is UpdateState.Idle } }
        }
    }

    @Test
    fun theFirstCheckOfTheDayCountsAndTheNextDoesNot() = runTest {
        val f = Fixture()
        val updates = f.updates(this)
        // Before the note on counting has been answered, nothing counts.
        assertTrue(updates.checked() is UpdateState.Available)
        assertEquals("https://api.glorp/latest?app=android&version=0.1.0", f.asked.single())
        assertNull(f.prefs.get(Updates.COUNTED))
        updates.noteAnswered(off = false)

        f.asked.clear()
        assertTrue(updates.checked() is UpdateState.Available)
        assertEquals("https://api.glorp/latest?app=android&version=0.1.0&count=1", f.asked.single())
        assertEquals("20000", f.prefs.get(Updates.COUNTED))

        f.asked.clear()
        updates.checked()
        assertEquals("https://api.glorp/latest?app=android&version=0.1.0", f.asked.single())

        f.asked.clear()
        f.day++
        updates.checked()
        assertEquals("https://api.glorp/latest?app=android&version=0.1.0&count=1", f.asked.single())
        assertEquals("20001", f.prefs.get(Updates.COUNTED))
    }

    @Test
    fun whenTheApiFailsGitHubIsAskedAndNothingIsCounted() = runTest {
        val f = Fixture(apiUp = false)
        val state = f.updates(this).checked()
        assertTrue(state is UpdateState.Available, "$state")
        assertEquals(listOf("api.glorp", "api.github.com"), f.asked.map { Url(it).host })
        assertNull(f.prefs.get(Updates.COUNTED))
    }

    @Test
    fun turnedOffThereIsNoCheckAndAskingInTheMenuDoesNotCount() = runTest {
        val f = Fixture()
        val updates = f.updates(this)
        assertTrue(updates.checking)
        updates.checking = false
        updates.check()
        testScheduler.advanceUntilIdle()
        assertTrue(f.asked.isEmpty())
        assertEquals(UpdateState.Idle, updates.state.value)

        updates.checked(force = true)
        assertEquals("https://api.glorp/latest?app=android&version=0.1.0", f.asked.single())
        assertNull(f.prefs.get(Updates.COUNTED))
    }

    @Test
    fun theDevDemoNeverCounts() = runTest {
        val f = Fixture()
        f.updates(this, counts = false).checked()
        assertEquals("https://api.glorp/latest?app=android&version=0.1.0", f.asked.single())
    }

    @Test
    fun theNoteIsShownUntilAnswered() = runTest {
        val f = Fixture()
        val updates = f.updates(this)
        assertTrue(updates.noteDue)
        updates.noteAnswered(off = true)
        assertFalse(updates.noteDue)
        assertFalse(updates.checking)
        assertFalse(f.updates(this).noteDue)
    }
}
