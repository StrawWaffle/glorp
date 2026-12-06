package io.github.strawwaffle.glorp.update

import io.github.strawwaffle.glorp.chat.MemoryChatPrefs
import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpStatusCode
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class UpdateRouteTest {
    private val digest = "b".repeat(64)
    private val list = """{"schema":1,"app":"glorp","releases":[
        {"version":"0.2.1-test.1","tag":"v0.2.1-test.1","prerelease":true,"android":{"apk":"glorp-0.2.1-test.1.apk","sha256":"$digest"}},
        {"version":"0.2.0","tag":"v0.2.0","date":"2026-12-06","notes":"x","android":{"apk":"glorp-0.2.0.apk","size":1,"sha256":"$digest"}}]}"""

    private val installer = object : Installer {
        override suspend fun install(release: Release, progress: (Int) -> Unit): UpdateState = UpdateState.Idle
    }

    private val asked = mutableListOf<String>()

    private fun updates(scope: CoroutineScope, up: Boolean = true, prefs: MemoryChatPrefs = MemoryChatPrefs()) = Updates(
        HttpClient(MockEngine { request ->
            asked += request.url.toString()
            if (up && request.url.toString() == Updates.RELEASES_URL) respond(list) else respond("", HttpStatusCode.NotFound)
        }),
        prefs, "0.1.0", installer, scope,
    )

    /** Checks and waits, in real time (the mock engine answers on its own threads), for the check to end. */
    private suspend fun Updates.checked(): UpdateState {
        check(force = true)
        return withContext(Dispatchers.Default) {
            withTimeout(10_000) { state.first { it !is UpdateState.Checking && it !is UpdateState.Idle } }
        }
    }

    @Test
    fun readsTheListOnStrawwaffleDev() = runTest {
        val state = updates(this).checked()
        assertTrue(state is UpdateState.Available, "got $state")
        assertEquals("0.2.0", state.release.version)
        assertEquals("https://strawwaffle.dev/dl/glorp/glorp-0.2.0.apk", state.release.apkUrl)
        assertEquals(digest, state.release.sha256)
        assertEquals(listOf(Updates.RELEASES_URL), asked)
    }

    @Test
    fun testVersionsWhenAskedFor() = runTest {
        val u = updates(this)
        u.testVersions = true
        val state = u.checked()
        assertTrue(state is UpdateState.Available, "got $state")
        assertEquals("0.2.1-test.1", state.release.version)
    }

    @Test
    fun whenTheListCantBeReadTheCheckFails() = runTest {
        val state = updates(this, up = false).checked()
        assertTrue(state is UpdateState.Failed, "got $state")
    }
}
