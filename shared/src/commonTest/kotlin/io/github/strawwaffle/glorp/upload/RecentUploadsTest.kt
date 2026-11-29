package io.github.strawwaffle.glorp.upload

import io.github.strawwaffle.glorp.auth.MemorySecretStore
import io.github.strawwaffle.glorp.chat.MemoryChatPrefs
import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import kotlinx.coroutines.test.runTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** The recent uploads list, and femboy.beauty's delete against a fake (Ktor's MockEngine); nothing reaches a real host. */
class RecentUploadsTest {
    private val answer = """{"id":"abc123","ext":".jpg","type":"image/jpeg","checksum":"00ff","key":"k3yAbc","link":"https://femboy.beauty/abc123","delete":"https://femboy.beauty/delete?k3yAbc"}"""
    private var clock = 1_000_000_000_000L
    private val requests = mutableListOf<String>()

    private fun fake(status: HttpStatusCode = HttpStatusCode.OK, body: String = """{"success":true}""") = HttpClient(
        MockEngine { request ->
            requests += "${request.method.value} ${request.url}"
            respond(body, status, headersOf("Content-Type", "application/json"))
        },
    )

    private fun femboy(n: Int = 1) = Uploaded("https://femboy.beauty/f$n", "https://femboy.beauty/delete?key$n")

    @Test
    fun theDeleteLinkComesOutOfFemboyBeautysAnswer() {
        assertEquals("https://femboy.beauty/delete?k3yAbc", readDeleteLink(answer))
        assertNull(readDeleteLink(answer.replace("https://femboy.beauty/delete", "https://evil.example/delete")))
        assertNull(readDeleteLink(answer.replace("https://femboy.beauty/delete", "http://femboy.beauty/delete")))
        assertNull(readDeleteLink(answer.replace("/delete?k3yAbc", "/delete?")))
        assertNull(readDeleteLink(answer.replace("k3yAbc\"}", "k3y&x=<b>\"}")))
        assertNull(readDeleteLink("""{"link":"https://femboy.beauty/abc123"}"""))
        assertEquals("https://femboy.beauty/api/delete?key=k3yAbc", femboyDeleteUrl("https://femboy.beauty/delete?k3yAbc"))
        assertEquals("https://i.femboy.beauty/api/delete?key=k3y", femboyDeleteUrl("https://i.femboy.beauty/delete/?k3y"))
        assertNull(femboyDeleteUrl("https://femboy.beauty/api/delete?k3y"))
    }

    @Test
    fun keepsTheLastTwentyNewestFirstAndTheDeleteLinksApart() {
        val prefs = MemoryChatPrefs()
        val secrets = MemorySecretStore()
        val recent = RecentUploads(prefs, secrets, fake()) { clock }
        repeat(25) { recent.add(PictureHost.FemboyBeauty, femboy(it), null, null); clock += 1000 }
        assertEquals(20, recent.list.size)
        assertEquals("https://femboy.beauty/f24", recent.list.first().link)
        assertEquals("https://femboy.beauty/f5", recent.list.last().link)
        // The delete links are only in the secret store, and only for rows still listed.
        assertFalse(prefs.get("upload-recent")!!.contains("delete?"))
        assertTrue(secrets.load()!!.contains("delete?key24"))
        assertFalse(secrets.load()!!.contains("delete?key4\""))
        // Read back as it was.
        val again = RecentUploads(prefs, secrets, fake()) { clock }
        assertEquals(recent.list, again.list)
        assertTrue(again.canDelete(again.list.first()))
    }

    @Test
    fun hostsThatDeleteByThemselvesDropOffAtTheirTime() {
        val prefs = MemoryChatPrefs()
        val recent = RecentUploads(prefs, MemorySecretStore(), fake()) { clock }
        recent.add(PictureHost.Catbox, Uploaded("https://files.catbox.moe/a.png"), null, byteArrayOf(1, 2, 3))
        recent.add(PictureHost.Litterbox, Uploaded("https://litter.catbox.moe/b.png"), 3_600_000L, null)
        recent.add(PictureHost.ControlC, Uploaded("https://controlc.com/c"), 300_000L, null)
        assertEquals(clock + 300_000L, recent.nextExpiry())
        assertFalse(recent.canDelete(recent.list[0]))
        assertTrue(recent.list.last().thumbBytes!!.contentEquals(byteArrayOf(1, 2, 3)))
        clock += 300_001L
        recent.prune()
        assertEquals(listOf("https://litter.catbox.moe/b.png", "https://files.catbox.moe/a.png"), recent.list.map { it.link })
        // Closed past the hour: gone at the next launch.
        clock += 3_600_000L
        assertEquals(listOf("https://files.catbox.moe/a.png"), RecentUploads(prefs, MemorySecretStore(), fake()) { clock }.list.map { it.link })
        assertEquals("1 hour", keptFor(3_600_000L))
        assertEquals("3 days", keptFor(72 * 3_600_000L))
        assertEquals("5 minutes", keptFor(300_000L))
        // No delete link is kept for anyone but femboy.beauty.
        val secrets = MemorySecretStore()
        RecentUploads(MemoryChatPrefs(), secrets, fake()) { clock }
            .add(PictureHost.Catbox, Uploaded("https://files.catbox.moe/a.png", "https://femboy.beauty/delete?x"), null, null)
        assertNull(secrets.load())
    }

    @Test
    fun aDeleteAsksAsFemboyBeautysOwnPageAndMarksTheRow() = runTest {
        val secrets = MemorySecretStore()
        val recent = RecentUploads(MemoryChatPrefs(), secrets, fake()) { clock }
        recent.add(PictureHost.FemboyBeauty, Uploaded("https://femboy.beauty/abc123", readDeleteLink(answer)), null, null)
        assertTrue(requests.isEmpty(), "nothing goes out until Delete")
        recent.delete(recent.list.single())
        assertEquals(listOf("GET https://femboy.beauty/api/delete?key=k3yAbc"), requests)
        assertTrue(recent.list.single().deleted)
        assertFalse(recent.canDelete(recent.list.single()))
        assertNull(recent.problems["https://femboy.beauty/abc123"])
        assertNull(secrets.load(), "the delete link goes once it's used")
    }

    @Test
    fun aFailedDeleteSaysWhyAndKeepsTheRow() = runTest {
        val recent = RecentUploads(
            MemoryChatPrefs(), MemorySecretStore(),
            fake(HttpStatusCode.NotFound, """{"error":404,"message":"File not found"}"""),
        ) { clock }
        recent.add(PictureHost.FemboyBeauty, femboy(), null, null)
        recent.delete(recent.list.single())
        assertEquals("femboy.beauty didn't delete it: File not found (HTTP 404)", recent.problems["https://femboy.beauty/f1"])
        assertFalse(recent.list.single().deleted)
        assertTrue(recent.canDelete(recent.list.single()), "it can be tried again")

        val offline = RecentUploads(MemoryChatPrefs(), MemorySecretStore(), HttpClient(MockEngine { error("no network") })) { clock }
        offline.add(PictureHost.FemboyBeauty, femboy(), null, null)
        offline.delete(offline.list.single())
        assertEquals("Couldn't reach femboy.beauty. Check your connection and try again", offline.problems["https://femboy.beauty/f1"])
    }

    @Test
    fun deleteAnswersReadPlainly() {
        assertNull(readDeleteAnswer(200, """{"success":true}"""))
        assertEquals("femboy.beauty is down for maintenance. Try again later", readDeleteAnswer(503, "<html>"))
        assertEquals("femboy.beauty didn't say it was deleted", readDeleteAnswer(200, """{"success":false}"""))
        assertEquals("femboy.beauty answered with an error (HTTP 502)", readDeleteAnswer(502, "<html>Bad Gateway</html>"))
        assertEquals("femboy.beauty didn't delete it: Invalid key (HTTP 400)", readDeleteAnswer(400, """{"error":400,"message":"Invalid\nkey"}"""))
        assertNotNull(readDeleteAnswer(400, """{"error":400}"""))
    }

    @Test
    fun theUploaderListsWhatWentUp() = runTest {
        val recent = RecentUploads(MemoryChatPrefs(), MemorySecretStore(), fake()) { clock }
        val http = HttpClient(
            MockEngine { request ->
                requests += "${request.method.value} ${request.url}"
                respond(answer, HttpStatusCode.OK, headersOf("Content-Type", "application/json"))
            },
        )
        val uploaded = uploadPicture(http, PictureHost.FemboyBeauty, LitterboxTime.Hour, Stripped(byteArrayOf(1), PictureFormat.Jpeg, 1, 1, 1, Removed())) {}
        assertEquals("https://femboy.beauty/abc123", uploaded.link)
        assertEquals("https://femboy.beauty/delete?k3yAbc", uploaded.delete)
        assertEquals(listOf("POST https://femboy.beauty/api/upload"), requests)
        recent.add(PictureHost.FemboyBeauty, uploaded, null, null)
        assertTrue(recent.canDelete(recent.list.single()))
    }
}
