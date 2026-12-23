package io.github.strawwaffle.glorp.update

import io.github.strawwaffle.glorp.chat.MemoryChatPrefs
import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpStatusCode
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

/** iPhone builds: the SideStore source, compared by build number, and nothing counted. */
class SideStoreSourceTest {
    private fun source(version: String, build: String) = """{"name":"Glorp","apps":[
        {"name":"Other","bundleIdentifier":"com.example.other","versions":[{"version":"9.9","buildVersion":"999"}]},
        {"name":"Glorp","bundleIdentifier":"io.github.strawwaffle.glorp","versions":[
          {"version":"$version","buildVersion":"$build","date":"2026-12-20","downloadURL":"https://strawwaffle.dev/dl/glorp-ios/Glorp-$version-b$build.ipa","size":1}]}],
        "news":[]}"""

    @Test
    fun readsGlorpsBuildOnly() {
        val release = newestIosBuild(source("0.1.84", "105"))!!
        assertEquals("0.1.84", release.version)
        assertEquals(105, release.build)
        assertEquals(SideStoreSource.PAGE, release.page)
        assertNull(newestIosBuild("""{"apps":[]}"""))
    }

    @Test
    fun aHigherBuildIsNewerEvenWithTheSameVersion() {
        val feed = SideStoreSource(currentBuild = 105)
        assertTrue(feed.isNewer(newestIosBuild(source("0.1.84", "106"))!!, "0.1.84-b105"))
        assertFalse(feed.isNewer(newestIosBuild(source("0.1.84", "105"))!!, "0.1.84-b105"))
        assertFalse(feed.isNewer(newestIosBuild(source("0.1.85", "104"))!!, "0.1.84-b105"))
        // No build number to go by: the version decides.
        assertTrue(SideStoreSource(null).isNewer(newestIosBuild(source("0.1.85", ""))!!, "0.1.84"))
    }

    @Test
    fun readsOnlyTheSourceAndCountsNothing() = runTest {
        val asked = mutableListOf<String>()
        val client = HttpClient(MockEngine { request ->
            asked += request.url.toString()
            if (request.url.toString() == SideStoreSource.SOURCE_URL) respond(source("0.1.85", "106")) else respond("", HttpStatusCode.NotFound)
        })
        val installer = object : Installer {
            override val downloads = false
            override suspend fun install(release: Release, progress: (Int) -> Unit): UpdateState = UpdateState.Available(release)
        }
        val prefs = MemoryChatPrefs()
        // Even given an API and told to count, an iPhone check doesn't: the API has no iPhone counts.
        val updates = Updates(client, prefs, "0.1.84-b105", installer, this, apiUrl = "https://api.glorp", counts = true, feed = SideStoreSource(105))
        assertFalse(updates.noteDue)
        assertFalse(updates.hasTestVersions)
        updates.check()
        val state = withContext(Dispatchers.Default) { withTimeout(10_000) { updates.state.first { it is UpdateState.Available } } }
        assertEquals(106, (state as UpdateState.Available).release.build)
        assertEquals(listOf(SideStoreSource.SOURCE_URL), asked)
        assertNull(prefs.get(Updates.COUNTED))
        // Found once, it's offered again from what was saved, without asking.
        val again = Updates(client, prefs, "0.1.84-b105", installer, this, feed = SideStoreSource(105))
        again.check()
        assertEquals(106, (again.state.value as UpdateState.Available).release.build)
        assertEquals(1, asked.size)
    }
}
