package io.github.strawwaffle.glorp.notice

import io.github.strawwaffle.glorp.chat.MemoryChatPrefs
import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpStatusCode
import kotlinx.coroutines.test.runTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Reading pages/notices.json, which notices a build shows, dismissing. Nothing reaches the real site. */
class NoticesTest {
    private val noon12Dec = 1_797_076_800_000L // 2026-12-12T12:00:00Z

    private fun notice(
        platforms: List<String> = listOf("android", "ios"),
        min: String? = null,
        max: String? = null,
        start: String? = null,
        end: String? = null,
    ) = Notice("n", "Title", "Text", platforms = platforms, minVersion = min, maxVersion = max, start = start, end = end)

    @Test
    fun theShippedFileReadsAsEmpty() {
        assertEquals(emptyList(), readNotices("""{"schema":1,"notices":[]}"""))
    }

    @Test
    fun aFileThatIsntOneReadsAsNull() {
        assertNull(readNotices("not json"))
        assertNull(readNotices("""{"schema":2,"notices":[]}"""))
        assertNull(readNotices("""{"notices":[]}"""))
    }

    @Test
    fun badNoticesAreLeftOutAndTheRestKept() {
        val read = readNotices(
            """{"schema":1,"notices":[
              {"id":"a","title":"A","text":"x","platforms":["ios"],"extra":1},
              {"title":"no id","text":"x","platforms":["ios"]},
              {"id":"c","title":"C","text":"x","link":"javascript:alert(1)","platforms":["ios"]},
              {"id":"d","title":"D","text":"x","link":"https://strawwaffle.dev/glorp/","linkLabel":"Read","platforms":["android"]}
            ]}""",
        )!!
        assertEquals(listOf("a", "d"), read.map { it.id })
        assertEquals("Read", read[1].linkLabel)
    }

    @Test
    fun platformMustBeNamed() {
        assertTrue(notice().appliesTo("ios", "0.1.80", noon12Dec))
        assertTrue(!notice(platforms = listOf("userscript")).appliesTo("android", "0.1.80", noon12Dec))
        assertTrue(!notice(platforms = emptyList()).appliesTo("android", "0.1.80", noon12Dec))
    }

    @Test
    fun versionsAreInclusive() {
        val n = notice(min = "0.1.74", max = "0.1.78")
        assertTrue(n.appliesTo("ios", "0.1.74", noon12Dec))
        assertTrue(n.appliesTo("ios", "0.1.78", noon12Dec))
        assertTrue(!n.appliesTo("ios", "0.1.73", noon12Dec))
        assertTrue(!n.appliesTo("ios", "0.1.79", noon12Dec))
        assertTrue(!n.appliesTo("ios", "?", noon12Dec))
        assertTrue(notice().appliesTo("ios", "?", noon12Dec))
    }

    @Test
    fun sourcesLimitToMarkedBuilds() {
        val n = notice().copy(sources = listOf("github"))
        assertTrue(n.appliesTo("ios", "0.1.80", noon12Dec, source = "github"))
        assertTrue(!n.appliesTo("ios", "0.1.80", noon12Dec, source = "dl"))
        assertTrue(!n.appliesTo("ios", "0.1.80", noon12Dec, source = null))
        assertTrue(!n.appliesTo("ios", "0.1.80", noon12Dec, source = ""))
        // Without sources, every build, marked or not.
        assertTrue(notice().appliesTo("ios", "0.1.80", noon12Dec, source = "github"))
        assertTrue(notice().appliesTo("ios", "0.1.80", noon12Dec))
        val read = readNotices("""{"schema":1,"notices":[{"id":"s","title":"S","text":"t","platforms":["ios"],"sources":["github"]}]}""")!!
        assertEquals(listOf("github"), read.single().sources)
        val notices = Notices(MemoryChatPrefs().apply { put("notices-file", """{"schema":1,"notices":[{"id":"s","title":"S","text":"t","platforms":["ios"],"sources":["github"]}]}""") },
            "0.1.80", platform = "ios", source = "github", now = { noon12Dec })
        assertEquals(listOf("s"), notices.unread.map { it.id })
    }

    @Test
    fun datesAreWholeDaysAndTimesAreExact() {
        assertTrue(notice(start = "2026-12-12", end = "2026-12-12").appliesTo("ios", "1", noon12Dec))
        assertTrue(!notice(start = "2026-12-13").appliesTo("ios", "1", noon12Dec))
        assertTrue(!notice(end = "2026-12-11").appliesTo("ios", "1", noon12Dec))
        assertTrue(!notice(end = "2026-12-12T12:00:00Z").appliesTo("ios", "1", noon12Dec))
        assertTrue(notice(start = "2026-12-12T11:59:00Z").appliesTo("ios", "1", noon12Dec))
        assertTrue(!notice(start = "soon").appliesTo("ios", "1", noon12Dec))
    }

    @Test
    fun refreshShowsDismissKeepsAndFailuresChangeNothing() = runTest {
        var body = """{"schema":1,"notices":[{"id":"a","title":"A","text":"x","platforms":["ios"]},{"id":"b","title":"B","text":"y","platforms":["android"]}]}"""
        var status = HttpStatusCode.OK
        val asked = mutableListOf<String>()
        val http = HttpClient(MockEngine { request ->
            asked += request.url.toString()
            assertTrue(request.headers.names().none { it.startsWith("X-", ignoreCase = true) })
            respond(body, status)
        })
        val prefs = MemoryChatPrefs()
        val notices = Notices(prefs, "0.1.80", platform = "ios", now = { noon12Dec })
        assertEquals(emptyList(), notices.unread)
        notices.refresh(http)
        assertEquals(listOf(Notices.REMOTE_URL), asked)
        assertEquals(listOf("a"), notices.unread.map { it.id })

        notices.dismiss("a")
        assertEquals(emptyList(), notices.unread)
        // Kept across launches, with the last copy of the file.
        assertEquals(emptyList(), Notices(prefs, "0.1.80", platform = "ios", now = { noon12Dec }).unread)

        status = HttpStatusCode.NotFound
        notices.refresh(http)
        body = "garbage"; status = HttpStatusCode.OK
        notices.refresh(http)
        body = """{"schema":1,"notices":[{"id":"c","title":"C","text":"z","platforms":["ios"]}]}"""
        val offline = Notices(prefs, "0.1.80", platform = "ios", now = { noon12Dec })
        offline.refresh(http)
        assertEquals(listOf("c"), offline.unread.map { it.id })
        assertEquals("[]", prefs.get("notices-dismissed") ?: "[]")
    }
}
