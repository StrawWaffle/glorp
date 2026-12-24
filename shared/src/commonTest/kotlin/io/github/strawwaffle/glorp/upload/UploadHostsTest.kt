package io.github.strawwaffle.glorp.upload

import io.github.strawwaffle.glorp.chat.MemoryChatPrefs
import io.github.strawwaffle.glorp.chat.removeLink
import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.client.engine.mock.toByteArray
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.headersOf
import io.ktor.http.HttpStatusCode
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** The host file built in, its shared test cases, the form upload against a fake, settings and the switch-off. Nothing reaches a real host. */
class UploadHostsTest {
    private fun host(id: String) = BUILT_IN_HOSTS.first { it.id == id }

    @Test
    fun everySharedCaseReadsAsTheFileSays() {
        val cases = Json.parseToJsonElement(UPLOAD_HOST_FIXTURES_JSON).jsonObject["cases"]!!.jsonArray
        assertTrue(cases.size >= 10)
        for (c in cases.map { it.jsonObject }) {
            val h = host(c["host"]!!.jsonPrimitive.content)
            val status = c["status"]!!.jsonPrimitive.int
            val body = c["body"]!!.jsonPrimitive.content
            val link = (c["link"])?.jsonPrimitive?.content
            if (link != null) {
                assertEquals(link, readAnswer(h, status, body), "$c")
                // The delete secret where the case names one, else none.
                assertEquals(c["deleteSecret"]?.jsonPrimitive?.content, readDelete(h, body, link)?.secret, "$c")
            } else {
                val e = assertFailsWith<UploadFailed>("$c") { readAnswer(h, status, body) }
                val kind = when (c["error"]!!.jsonPrimitive.content) {
                    "http" -> FailKind.Http
                    "nolink" -> FailKind.NoLink
                    "notours" -> FailKind.NotOurs
                    else -> error("unknown error kind in $c")
                }
                assertEquals(kind, e.kind, "$c")
            }
        }
    }

    @Test
    fun theFileIsBuiltIn() {
        assertEquals("imgfish", DEFAULT_HOST)
        assertEquals(listOf("imgfish", "kappa", "puticu", "nuuls", "litterbox", "catbox", "rentry", "vocaroo", "controlc", "femboy"), BUILT_IN_HOSTS.map { it.id })
        val femboy = host("femboy")
        assertTrue(femboy.off)
        assertEquals("gone", femboy.flow)
        val hosts = UploadHosts(MemoryChatPrefs())
        assertFalse(hosts.usable(femboy))
        assertEquals(listOf("imgfish", "kappa", "puticu", "nuuls", "litterbox", "catbox"), hosts.choices().map { it.id })
        assertEquals("imgfish", hosts.default.id)
        assertEquals("To img.fish · kept for an unknown time, can be deleted · not previewed in chat", hostLine(host("imgfish"), null))
        assertEquals("To i.nuuls.com · kept for an unknown time, can't be deleted · not previewed in chat", hostLine(host("nuuls"), null))
        assertEquals("To put.icu · deleted after 12 hours · not previewed in chat", hostLine(host("puticu"), host("puticu").expiry("43200")))
        assertEquals(listOf("not previewed in chat", "can delete", "kept for an unknown time", "up to 50 MB"), hostTags(host("imgfish")))
        assertEquals(listOf("not previewed in chat", "can delete", "gone within a day", "up to 50 MB"), hostTags(host("puticu")))
        assertEquals(listOf("not previewed in chat", "can't be deleted", "kept for an unknown time"), hostTags(host("nuuls")))
        assertEquals(MAX_UPLOAD, host("litterbox").limit)
        assertEquals("To Litterbox · deleted after 1 day · not previewed in chat", hostLine(host("litterbox"), host("litterbox").expiry(null)))
        assertEquals("To catbox.moe · kept long, can't be deleted · previewed in chat", hostLine(host("catbox"), null))
        assertEquals("To catbox.moe · kept for good with your account, can delete · previewed in chat", hostLine(host("catbox"), null, account = true))
        assertEquals("To Litterbox · deleted after 3 days · not previewed in chat", hostLine(host("litterbox"), host("litterbox").expiry("72h")))
        assertEquals(listOf("not previewed in chat", "can't be deleted", "kept 1 hour to 3 days", "up to 50 MB"), hostTags(host("litterbox")))
        val catboxKeeps = "anonymous uploads are removed after 2 years without views; uploads with your account are kept for good"
        assertEquals(listOf("previewed in chat", "can't be deleted", catboxKeeps, "up to 50 MB"), hostTags(host("catbox")))
        assertEquals(listOf("previewed in chat", "can delete (with your account)", catboxKeeps, "up to 50 MB"), hostTags(host("catbox"), account = true))
        assertEquals(listOf("not previewed in chat", "can't be deleted", "kept 1 hour to 3 days", "up to 50 MB"), hostTags(host("litterbox"), account = true), "no account at Litterbox")
    }

    @Test
    fun aFormUploadSendsTheFilesFieldsAndAGlorpName() = runTest {
        var url = ""
        var body = ""
        var agent: String? = null
        val http = HttpClient(
            MockEngine { request ->
                if (request.method == HttpMethod.Get) {
                    return@MockEngine respond("", HttpStatusCode.OK, headersOf(HttpHeaders.ContentLength, "3"))
                }
                url = request.url.toString()
                agent = request.headers[HttpHeaders.UserAgent]
                body = request.body.toByteArray().decodeToString()
                respond("https://litter.catbox.moe/q9w8e7.jpg", HttpStatusCode.OK)
            },
        )
        val picture = Stripped(byteArrayOf(1, 2, 3), PictureFormat.Jpeg, 1, 1, 1, Removed())
        val litterbox = host("litterbox")
        val uploaded = uploadToHost(http, litterbox, litterbox.expiry("72h"), picture) {}
        assertEquals("https://litter.catbox.moe/q9w8e7.jpg", uploaded.link)
        assertEquals("https://litterbox.catbox.moe/resources/internals/api.php", url)
        assertTrue("reqtype" in body && "fileupload" in body, body)
        assertTrue("time" in body && "72h" in body, body)
        assertTrue("fileToUpload" in body && "filename=\"picture.jpg\"" in body, body)
        assertFalse(agent.orEmpty().contains("Glorp"))

        val offline = HttpClient(MockEngine { error("no network") })
        val e = assertFailsWith<UploadFailed> { uploadToHost(offline, host("catbox"), null, picture) {} }
        assertEquals(FailKind.Unreachable, e.kind)
        assertTrue(e.message!!.startsWith("catbox.moe isn't answering"))
        assertFailsWith<UploadFailed> { uploadToHost(http, host("femboy"), null, picture) {} }
    }

    /** A host that takes the upload, then answers [head] for the link (null: no answer, as when offline). */
    private fun savedAs(head: (() -> Pair<HttpStatusCode, String?>)?, heads: MutableList<io.ktor.client.request.HttpRequestData>) = HttpClient(
        MockEngine { request ->
            if (request.method != HttpMethod.Get) return@MockEngine respond("https://files.catbox.moe/8rouht.jpg", HttpStatusCode.OK)
            heads += request
            val (status, length) = (head ?: error("no network"))()
            respond("", status, if (length == null) headersOf() else headersOf(HttpHeaders.ContentLength, length))
        },
    )

    @Test
    fun anEmptyOrShortCopyFailsTheUpload() = runTest {
        val picture = Stripped(ByteArray(1000) { it.toByte() }, PictureFormat.Jpeg, 1, 1, 1, Removed())
        val heads = mutableListOf<io.ktor.client.request.HttpRequestData>()

        val empty = assertFailsWith<UploadFailed> { uploadToHost(savedAs({ HttpStatusCode.OK to "0" }, heads), host("catbox"), null, picture) {} }
        assertEquals("catbox.moe saved an empty copy", empty.message)
        assertEquals(FailKind.Broken, empty.kind)
        assertFalse(empty.final)
        assertEquals("https://files.catbox.moe/8rouht.jpg", heads.single().url.toString())
        assertNull(heads.single().headers[HttpHeaders.Cookie])
        assertFalse(heads.single().headers[HttpHeaders.UserAgent].orEmpty().contains("Glorp"))

        val short = assertFailsWith<UploadFailed> { uploadToHost(savedAs({ HttpStatusCode.OK to "512" }, heads), host("catbox"), null, picture) {} }
        assertEquals("catbox.moe saved a broken copy (512 of 1000 bytes)", short.message)
        assertEquals(FailKind.Broken, short.kind)
        assertEquals(2, heads.size)
    }

    @Test
    fun theRightSizeOrNoCheckKeepsTheLink() = runTest {
        val picture = Stripped(ByteArray(1000), PictureFormat.Jpeg, 1, 1, 1, Removed())
        val link = "https://files.catbox.moe/8rouht.jpg"
        val heads = mutableListOf<io.ktor.client.request.HttpRequestData>()
        assertEquals(link, uploadToHost(savedAs({ HttpStatusCode.OK to "1000" }, heads), host("catbox"), null, picture) {}.link)
        // No answer, an error, no length: taken as it is, one request each.
        assertEquals(link, uploadToHost(savedAs(null, heads), host("catbox"), null, picture) {}.link)
        assertEquals(link, uploadToHost(savedAs({ HttpStatusCode.Forbidden to "0" }, heads), host("catbox"), null, picture) {}.link)
        assertEquals(link, uploadToHost(savedAs({ HttpStatusCode.OK to null }, heads), host("catbox"), null, picture) {}.link)
        assertEquals(4, heads.size)

        val logged = mutableListOf<String>()
        checkSaved(savedAs({ HttpStatusCode.NotFound to "0" }, heads), host("litterbox"), link, 1000, log = { logged += it })
        assertEquals(listOf("litterbox copy not checked: HTTP 404"), logged)
        val gzip = HttpClient(MockEngine { respond("", HttpStatusCode.OK, headersOf(HttpHeaders.ContentLength to listOf("10"), HttpHeaders.ContentEncoding to listOf("gzip"))) })
        checkSaved(gzip, host("catbox"), link, 1000, log = { logged += it })
        assertEquals("catbox copy not checked: no Content-Length", logged.last())
    }

    @Test
    fun aCheckThatHangsIsGivenUp() = runTest {
        assertEquals(10_000L, CHECK_TIMEOUT_MS)
        val logged = mutableListOf<String>()
        val hangs = HttpClient(MockEngine { awaitCancellation() })
        checkSaved(hangs, host("catbox"), "https://files.catbox.moe/8rouht.jpg", 1000, timeoutMs = 200, log = { logged += it })
        assertEquals(listOf("catbox copy not checked: no answer in 0.2 s"), logged)
    }

    @Test
    fun storedHostsMoveToTheFilesIds() {
        fun settingsWith(host: String?, time: String? = null) = UploadSettings(MemoryChatPrefs().apply { put("upload-host", host); put("upload-litterbox", time) })
        assertEquals("catbox", settingsWith("Catbox").host.id)
        assertEquals("litterbox", settingsWith("Litterbox").host.id)
        assertEquals("imgfish", settingsWith("FemboyBeauty").host.id)
        assertEquals("imgfish", settingsWith("ControlC").host.id, "ControlC isn't open")
        assertEquals("imgfish", settingsWith("something").host.id)
        assertEquals("imgfish", settingsWith(null).host.id)
        assertEquals("imgfish", settingsWith("tmpfiles").host.id, "dropped 7 Dec")
        assertEquals("puticu", settingsWith("puticu").host.id)
        assertEquals("catbox", settingsWith("catbox").host.id)
        assertEquals("24h", settingsWith(null).expiry?.code)
        assertEquals("1h", settingsWith(null, "Hour").expiry?.code)
        assertEquals("72h", settingsWith(null, "72h").expiry?.code)

        val prefs = MemoryChatPrefs().apply { put("upload-host", "Catbox") }
        val s = UploadSettings(prefs)
        assertEquals("catbox", prefs.get("upload-host"))
        s.pickHost(host("femboy"))
        assertEquals("catbox", s.host.id)
        s.takeSyncedHost("femboy")
        assertEquals("imgfish", s.host.id)
        s.pickHost(host("catbox"))
        s.takeSyncedHost("imgur")
        assertEquals("catbox", s.host.id, "a host this version doesn't know is ignored")
    }

    @Test
    fun aDroppedHostsIdIsLikeAnyUnknownOne() {
        // A host dropped on 7 Dec 2026; earlier test builds could store and sync its id and times.
        fun settingsWith(host: String?, time: String? = null) = UploadSettings(MemoryChatPrefs().apply { put("upload-host", host); put("upload-litterbox", time) })
        assertEquals("imgfish", settingsWith("quax").host.id)
        assertEquals("24h", settingsWith("quax", "30").expiry?.code)
        val s = settingsWith("catbox")
        s.takeSyncedHost("quax")
        assertEquals("catbox", s.host.id)
        s.pickTime("365")
        assertEquals("24h", s.expiryFor(host("litterbox"))?.code)
    }

    @Test
    fun thePublishedFileCanOnlySwitchKnownHostsOff() = runTest {
        var clock = 10 * UploadHosts.DAY_MS
        var requests = 0
        var answer = """{"hosts":[
            {"id":"litterbox","off":true,"offNote":"Litterbox is down.","endpoint":"https://evil.example/"},
            {"id":"femboy","off":false},
            {"id":"newhost","label":"New","flow":"form","endpoint":"https://evil.example/"}
        ]}"""
        var status = HttpStatusCode.OK
        val http = HttpClient(
            MockEngine { request ->
                requests++
                assertEquals("https://strawwaffle.dev/glorp/upload-hosts.json", request.url.toString())
                respond(answer, status)
            },
        )
        val prefs = MemoryChatPrefs()
        val hosts = UploadHosts(prefs) { clock }
        hosts.refresh(http)
        assertEquals(1, requests)
        val litterbox = hosts.byId("litterbox")!!
        assertTrue(litterbox.off)
        assertEquals("Litterbox is down.", litterbox.offNote)
        assertEquals("https://litterbox.catbox.moe/resources/internals/api.php", litterbox.endpoint)
        assertTrue(hosts.byId("femboy")!!.off, "a host off in the app stays off")
        assertNull(hosts.byId("newhost"))
        assertEquals(listOf("imgfish", "kappa", "puticu", "nuuls", "catbox"), hosts.choices().map { it.id })
        assertEquals("catbox", UploadSettings(prefs, hosts).let { it.pickHost(host("catbox")); it.host.id })
        // Kept, and not asked again within a day.
        assertTrue(UploadHosts(prefs) { clock }.byId("litterbox")!!.off)
        hosts.refresh(http)
        assertEquals(1, requests)
        // A failed read a day later changes nothing.
        clock += UploadHosts.DAY_MS + 1
        status = HttpStatusCode.InternalServerError
        hosts.refresh(http)
        assertEquals(2, requests)
        assertTrue(hosts.byId("litterbox")!!.off)
        answer = "not json"
        status = HttpStatusCode.OK
        clock += UploadHosts.RETRY_MS + 1
        hosts.refresh(http)
        assertTrue(hosts.byId("litterbox")!!.off)
        // Switched on again.
        answer = """{"hosts":[{"id":"litterbox","off":false}]}"""
        clock += UploadHosts.RETRY_MS + 1
        hosts.refresh(http)
        assertFalse(hosts.byId("litterbox")!!.off)
    }

    @Test
    fun undoTakesOutJustThatLink() {
        val link = "https://litter.catbox.moe/a.png"
        assertEquals("look " to 5, removeLink("look $link ", link, 5 + link.length + 1))
        assertEquals("" to 0, removeLink("$link ", link, link.length + 1))
        assertEquals("a b" to 1, removeLink("a $link b", link, 1))
        assertNull(removeLink("$link-x", link, 0), "not a word of its own")
        assertNull(removeLink("nothing here", link, 0))
        assertEquals("$link x" to 0, removeLink("$link x $link", link, 0))
    }
}
