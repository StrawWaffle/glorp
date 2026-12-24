package io.github.strawwaffle.glorp.upload

import io.github.strawwaffle.glorp.auth.MemorySecretStore
import io.github.strawwaffle.glorp.chat.ChatPrefs
import io.github.strawwaffle.glorp.chat.LocalOptions
import io.github.strawwaffle.glorp.chat.MemoryChatPrefs
import io.github.strawwaffle.glorp.chat.syncedSettings
import io.github.strawwaffle.glorp.ui.firstChoices
import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.client.engine.mock.toByteArray
import io.ktor.client.request.HttpRequestData
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import kotlinx.coroutines.test.runTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** What the host file gained: list items in json paths, directPrefix, `for`, form fields, catbox's account. Nothing reaches a real host. */
class HostFileFeaturesTest {
    private fun host(id: String) = BUILT_IN_HOSTS.first { it.id == id }
    private val key = "a1B2c3D4e5F6g7H8"

    @Test
    fun jsonPathsTakeListItemsByNumber() {
        val h = host("litterbox").copy(answer = "json:a.1.b")
        assertEquals("https://litter.catbox.moe/x.png", readAnswer(h, 200, """{"a":[{"b":"https://litter.catbox.moe/no.png"},{"b":"https://litter.catbox.moe/x.png"}]}"""))
        for (body in listOf("""{"a":[{"b":"https://litter.catbox.moe/x.png"}]}""", """{"a":{"1":{"b":5}}}""", """{"a":"x"}""", "[]")) {
            assertEquals(FailKind.NoLink, assertFailsWith<UploadFailed>(body) { readAnswer(h, 200, body) }.kind, body)
        }
        // A key that's a number on an object is still a key.
        assertEquals("https://litter.catbox.moe/k.png", readAnswer(h, 200, """{"a":{"1":{"b":"https://litter.catbox.moe/k.png"}}}"""))
        assertEquals(FailKind.NoLink, assertFailsWith<UploadFailed> { readAnswer(h.copy(answer = "json:a.-1.b"), 200, """{"a":[{"b":"https://litter.catbox.moe/x.png"}]}""") }.kind)
    }

    @Test
    fun directPrefixGoesBeforeThePathOnce() {
        assertEquals("https://tmpfiles.org/dl/123/x.png", withPrefix("https://tmpfiles.org/123/x.png", "/dl"))
        assertEquals("https://tmpfiles.org/dl/123/x.png", withPrefix("https://tmpfiles.org/dl/123/x.png", "/dl"))
        assertEquals("https://tmpfiles.org/dl/123/x.png", withPrefix("https://tmpfiles.org/123/x.png", "dl/"))
        // A host like tmpfiles.org was (dropped 7 Dec): its API's link is a page, the file under /dl.
        val tmpfiles = host("litterbox").copy(label = "tmpfiles.org", answer = "json:data.url", linkHosts = listOf("tmpfiles.org"), directPrefix = "/dl")
        assertEquals("https://tmpfiles.org/dl/9/a.png", readAnswer(tmpfiles, 200, """{"data":{"url":"https://tmpfiles.org/9/a.png"}}"""))
        // The prefix goes in after the link was checked as the host's own.
        assertEquals(FailKind.NotOurs, assertFailsWith<UploadFailed> { readAnswer(tmpfiles, 200, """{"data":{"url":"https://evil.example/9/a.png"}}""") }.kind)
        // Hosts without one keep the link as given.
        val json = host("litterbox").copy(answer = "json:files.0.url")
        assertEquals("https://litter.catbox.moe/AbCd.png", readAnswer(json, 200, """{"files":[{"url":"https://litter.catbox.moe/AbCd.png"}]}"""))
    }

    @Test
    fun theAppOffersOnlyHostsForTheApp() {
        val hosts = UploadHosts(MemoryChatPrefs())
        assertEquals(listOf("rentry", "vocaroo"), BUILT_IN_HOSTS.filter { !it.inApp }.map { it.id }, "for text and sound, which only the userscript uploads")
        assertFalse(hosts.usable(host("rentry")))
        assertFalse(hosts.usable(host("nuuls").copy(forProjects = listOf("dvr"))))
        assertTrue(hosts.usable(host("catbox")))
        assertFalse(hosts.usable(host("catbox").copy(forProjects = listOf("userscript", "dvr"))))
        assertFalse(hosts.usable(host("catbox").copy(forProjects = emptyList())))
        val s = UploadSettings(MemoryChatPrefs())
        s.pickHost(host("litterbox").copy(id = "dvronly", forProjects = listOf("dvr")))
        assertEquals("imgfish", s.host.id)
        s.takeSyncedHost("tmpfiles")
        assertEquals("imgfish", s.host.id)
        // Times no app host has aren't taken.
        s.pickTime("172800")
        assertEquals("24h", s.expiry?.code)
    }

    @Test
    fun aTimeIsPickedAndKeptAcrossHosts() {
        val s = UploadSettings(MemoryChatPrefs())
        s.pickTime("72h")
        assertEquals("72h", s.expiry?.code)
        // A host without times: Litterbox's is still the one synced.
        s.pickHost(host("catbox"))
        assertEquals("catbox", s.host.id)
        assertEquals("72h", s.expiry?.code)
        assertNull(s.expiryFor(host("catbox")))
    }

    @Test
    fun theFirstChoiceStartsWithImgFish() {
        val choices = firstChoices(UploadHosts(MemoryChatPrefs()))
        assertEquals(
            listOf("imgfish:null", "puticu:3600", "puticu:43200", "puticu:86400", "nuuls:null", "litterbox:72h", "catbox:null"),
            choices.map { "${it.host.id}:${it.time?.code}" },
        )
        assertEquals("Unknown time, can be deleted (img.fish)", choices[0].label)
        assertEquals("12 hours (put.icu)", choices[2].label)
        assertEquals("3 days (Litterbox)", choices[5].label)
        assertEquals("For good, previewed in chat (catbox.moe)", choices.last().label)
        // Without put.icu, Litterbox offers all its times; a host that's off is left out.
        val prefs = MemoryChatPrefs()
        prefs.put("upload-hosts-switches", """{"puticu":{"off":true},"litterbox":{"off":true}}""")
        assertEquals(listOf("imgfish", "nuuls", "catbox"), firstChoices(UploadHosts(prefs)).map { it.host.id })
        val noPut = MemoryChatPrefs().apply { put("upload-hosts-switches", """{"puticu":{"off":true}}""") }
        assertEquals(listOf("1h", "12h", "24h", "72h"), firstChoices(UploadHosts(noPut)).filter { it.host.id == "litterbox" }.map { it.time?.code })
    }

    /** A host that takes the upload with [answer] and says the copy is [size] bytes; every request lands in [seen]. */
    private fun fakeHost(answer: String, size: Int, seen: MutableList<Pair<HttpRequestData, String>>) = HttpClient(
        MockEngine { request ->
            val body = if (request.method == HttpMethod.Get) "" else request.body.toByteArray().decodeToString()
            seen += request to body
            if (request.method == HttpMethod.Get) respond("", HttpStatusCode.OK, headersOf(HttpHeaders.ContentLength, "$size"))
            else respond(answer, HttpStatusCode.OK)
        },
    )

    @Test
    fun aFormUploadUsesTheHostsFieldNamesAndJsonAnswer() = runTest {
        val seen = mutableListOf<Pair<HttpRequestData, String>>()
        val picture = Stripped(ByteArray(100) { 7 }, PictureFormat.Png, 1, 1, 1, Removed())
        // A host with other field names and a list in its answer.
        val form = host("litterbox").copy(
            label = "tmpfiles.org", endpoint = "https://tmpfiles.org/api/v1/upload", fileField = "files[]", expiryField = "expiry",
            answer = "json:files.0.url", linkHosts = listOf("tmpfiles.org"), fields = emptyMap(),
            expiries = listOf(HostExpiry("172800", "2 days", 48)),
        )
        val http = fakeHost("""{"success":true,"files":[{"url":"https://tmpfiles.org/AbCd.png"}]}""", 100, seen)
        val up = uploadToHost(http, form, form.expiry("172800"), picture) {}
        assertEquals("https://tmpfiles.org/AbCd.png", up.link)
        assertFalse(up.withAccount)
        val (post, body) = seen.first()
        assertEquals("https://tmpfiles.org/api/v1/upload", post.url.toString())
        assertTrue(Regex("""name="?files\[]"?""").containsMatchIn(body), body)
        assertEquals("172800", formField(body, "expiry"), body)
        assertTrue("filename=\"picture.png\"" in body, body)
        // The after-upload check, as for the others.
        assertEquals(HttpMethod.Get, seen[1].first.method)
        assertEquals("https://tmpfiles.org/AbCd.png", seen[1].first.url.toString())
        val broken = assertFailsWith<UploadFailed> { uploadToHost(fakeHost("""{"files":[{"url":"https://tmpfiles.org/AbCd.png"}]}""", 0, seen), form, null, picture) {} }
        assertEquals("tmpfiles.org saved an empty copy", broken.message)
    }

    @Test
    fun theUserhashGoesOnlyWhenSetAndOnlyToCatbox() = runTest {
        val picture = Stripped(ByteArray(10) { 1 }, PictureFormat.Jpeg, 1, 1, 1, Removed())
        val answer = "https://files.catbox.moe/eh871k.jpg"
        fun userhashIn(body: String) = formField(body, "userhash")

        val without = mutableListOf<Pair<HttpRequestData, String>>()
        val plain = uploadToHost(fakeHost(answer, 10, without), host("catbox"), null, picture) {}
        assertFalse(plain.withAccount)
        assertEquals("", userhashIn(without.first().second), "the file's empty field")

        val with = mutableListOf<Pair<HttpRequestData, String>>()
        val mine = uploadToHost(fakeHost(answer, 10, with), host("catbox"), null, picture, key) {}
        assertTrue(mine.withAccount)
        assertEquals(key, userhashIn(with.first().second))
        assertEquals(1, Regex("userhash").findAll(with.first().second).count(), "sent once, in place of the empty one")
        // Not in the check that follows.
        assertFalse(with[1].first.url.toString().contains(key))

        val bad = mutableListOf<Pair<HttpRequestData, String>>()
        assertFalse(uploadToHost(fakeHost(answer, 10, bad), host("catbox"), null, picture, "short") {}.withAccount)
        assertEquals("", userhashIn(bad.first().second))

        // A host without an account never gets it.
        val other = mutableListOf<Pair<HttpRequestData, String>>()
        uploadToHost(fakeHost("https://litter.catbox.moe/x.jpg", 10, other), host("litterbox"), null, picture, key) {}
        assertFalse(other.first().second.contains(key))
    }

    @Test
    fun theKeptKeyGoesUpButNeverIntoPrefsOrSync() = runTest {
        val prefs = RecordingPrefs()
        val accounts = UploadAccounts(MemorySecretStore())
        assertTrue(accounts.set(host("catbox"), "  $key "))
        val settings = UploadSettings(prefs)
        settings.pickHost(host("catbox"))
        settings.enable(true)
        val recent = RecentUploads(prefs)
        val seen = mutableListOf<Pair<HttpRequestData, String>>()
        val picture = Stripped(byteArrayOf(1, 2, 3), PictureFormat.Jpeg, 1, 1, 1, Removed())
        // What PictureUploader does for a form host: the kept key for that host, then the list.
        val up = uploadToHost(fakeHost("https://files.catbox.moe/eh871k.jpg", 3, seen), settings.host, null, picture, accounts.key(settings.host.id)) {}
        recent.add(settings.host, up, null, null)
        assertTrue(seen.first().second.contains(key))
        assertTrue(recent.list.single().account)
        assertTrue(prefs.written.isNotEmpty())
        assertTrue(prefs.written.none { (_, v) -> v?.contains(key) == true }, "${prefs.written}")
        val synced = syncedSettings(LocalOptions(prefs), settings, { false }, {}).mapNotNull { it.read() }.joinToString()
        assertFalse(synced.contains(key), synced)
    }

    @Test
    fun keysAreCheckedKeptSealedAndRemoved() {
        val store = MemorySecretStore()
        val accounts = UploadAccounts(store)
        assertFalse(accounts.set(host("catbox"), "short"))
        assertFalse(accounts.set(host("catbox"), "has spaces in it 123"))
        assertFalse(accounts.set(host("litterbox"), key), "no account there")
        assertNull(store.load())
        assertTrue(accounts.set(host("catbox"), key))
        assertEquals(key, UploadAccounts(store).key("catbox"))
        accounts.remove("catbox")
        assertNull(store.load())
        assertNull(UploadAccounts(store).key("catbox"))
    }

    @Test
    fun deletingSendsTheFilesNameAndReadsTheAnswer() = runTest {
        val seen = mutableListOf<Pair<HttpRequestData, String>>()
        var answer = "Files successfully deleted."
        var status = HttpStatusCode.OK
        val http = HttpClient(
            MockEngine { request ->
                seen += request to request.body.toByteArray().decodeToString()
                respond(answer, status)
            },
        )
        val catbox = host("catbox")
        deleteWithAccount(http, catbox, key, "https://files.catbox.moe/eh871k.png")
        val (request, body) = seen.single()
        assertEquals(HttpMethod.Post, request.method)
        assertEquals("https://catbox.moe/user/api.php", request.url.toString())
        fun field(name: String) = formField(body, name)
        assertEquals("deletefiles", field("reqtype"))
        assertEquals(key, field("userhash"))
        assertEquals("eh871k.png", field("files"))
        assertFalse(request.headers[HttpHeaders.UserAgent].orEmpty().contains("Glorp"))

        answer = "SUCCESSFULLY deleted"
        deleteWithAccount(http, catbox, key, "https://files.catbox.moe/eh871k.png")

        answer = "File doesn't exist? $key"
        val no = assertFailsWith<UploadFailed> { deleteWithAccount(http, catbox, key, "https://files.catbox.moe/eh871k.png") }
        assertEquals("catbox.moe didn't delete it: File doesn't exist? …", no.message)

        answer = "Files successfully deleted."
        status = HttpStatusCode.InternalServerError
        val http500 = assertFailsWith<UploadFailed> { deleteWithAccount(http, catbox, key, "https://files.catbox.moe/eh871k.png") }
        assertEquals(FailKind.Http, http500.kind)
        assertTrue(http500.message!!.startsWith("catbox.moe didn't delete it (HTTP 500)"))

        val before = seen.size
        assertFailsWith<UploadFailed> { deleteWithAccount(http, catbox, key, "https://evil.example/eh871k.png") }
        assertFailsWith<UploadFailed> { deleteWithAccount(http, catbox, "bad", "https://files.catbox.moe/eh871k.png") }
        assertFailsWith<UploadFailed> { deleteWithAccount(http, host("litterbox"), key, "https://litter.catbox.moe/eh871k.png") }
        assertEquals(before, seen.size, "nothing sent for those")
    }

    @Test
    fun aDeletedRowStaysMarked() {
        val prefs = MemoryChatPrefs()
        val recent = RecentUploads(prefs)
        recent.add(host("catbox"), Uploaded("https://files.catbox.moe/eh871k.png", withAccount = true), null, null)
        recent.add(host("catbox"), Uploaded("https://files.catbox.moe/other.png"), null, null)
        recent.markDeleted("https://files.catbox.moe/eh871k.png")
        val again = RecentUploads(prefs).list
        assertEquals(listOf(false to false, true to true), again.map { it.account to it.deleted })
    }

    /** A multipart form field's value (after the part's own headers), or null when it isn't there. */
    private fun formField(body: String, name: String): String? =
        Regex("""name="?${Regex.escape(name)}"?\r\n(?:[^\r\n]+\r\n)*\r\n([^\r]*)\r\n""").find(body)?.groupValues?.get(1)

    /** Prefs that remember every write. */
    private class RecordingPrefs : ChatPrefs {
        private val inner = MemoryChatPrefs()
        val written = mutableListOf<Pair<String, String?>>()
        override fun get(key: String) = inner.get(key)
        override fun put(key: String, value: String?) {
            written += key to value
            inner.put(key, value)
        }
    }
}
