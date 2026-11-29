package io.github.strawwaffle.glorp.upload

import io.github.strawwaffle.glorp.auth.MemorySecretStore
import io.github.strawwaffle.glorp.chat.MemoryChatPrefs
import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.client.request.HttpRequestData
import io.ktor.http.HttpStatusCode
import io.ktor.http.content.OutgoingContent
import io.ktor.http.content.TextContent
import io.ktor.http.headersOf
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.yield
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** ControlC against a made-up server (Ktor's MockEngine): nothing leaves the test. */
class ControlCTest {
    private class Sent(val method: String, val path: String, val headers: Map<String, String>, val json: JsonObject?, val bytes: ByteArray?)

    private class Fake(val answer: (Sent) -> Pair<Int, String>) {
        val log = ArrayList<Sent>()
        val http = HttpClient(MockEngine { req: HttpRequestData ->
            val body = req.body
            val sent = Sent(
                req.method.value,
                req.url.encodedPath,
                req.headers.entries().associate { it.key to it.value.joinToString() },
                (body as? TextContent)?.let { Json.parseToJsonElement(it.text).jsonObject },
                (body as? OutgoingContent.ByteArrayContent)?.takeIf { it !is TextContent }?.bytes(),
            )
            log += sent
            val (status, text) = answer(sent)
            respond(text, HttpStatusCode.fromValue(status), headersOf("Content-Type", "application/json"))
        }) { followRedirects = false }
        fun paths() = log.map { "${it.method} ${it.path}" }
    }

    private val token = "a".repeat(64)
    private val paired = """{"token":"$token","code":"VN6S-CQEF","url":"https://controlc.com/desktop/connect?id=abc"}"""
    private var waits = 0

    private fun controlc(fake: Fake, stored: String? = null, prefs: MemoryChatPrefs = MemoryChatPrefs()) =
        ControlC(fake.http, MemorySecretStore(stored), prefs, "0.1.62", fallbackPlatform = "linux", wait = { waits++ })

    private fun named(fake: Fake) = fake.log.forEach {
        assertEquals("Glorp/0.1.62 (unofficial ControlC client; +https://strawwaffle.dev/glorp)", it.headers["User-Agent"])
        assertEquals("Glorp/0.1.62", it.headers["X-Client"])
        assertNull(it.headers["Cookie"])
    }

    @Test
    fun pairingPollsUntilApprovedAndKeepsTheTokenNotTheEmail() = runTest {
        var me = 0
        val fake = Fake { s ->
            when (s.path) {
                "/api/desktop/pair" -> 200 to paired
                "/api/desktop/me" -> if (++me < 3) 401 to """{"error":"pending"}""" else 200 to """{"email":"x@example.com"}"""
                else -> 404 to "{}"
            }
        }
        val tokens = MemorySecretStore()
        val prefs = MemoryChatPrefs()
        val c = ControlC(fake.http, tokens, prefs, "0.1.62", wait = { waits++ })
        c.connect()
        assertEquals("glorp", fake.log[0].json!!["platform"]!!.jsonPrimitive.content)
        assertEquals(listOf("POST /api/desktop/pair", "GET /api/desktop/me", "GET /api/desktop/me", "GET /api/desktop/me"), fake.paths())
        fake.log.drop(1).forEach { assertEquals("Bearer $token", it.headers["Authorization"]) }
        assertEquals(3, waits)
        assertTrue(c.connected)
        assertEquals(token, tokens.load())
        assertEquals("x@example.com", c.email)
        assertNull(c.pairing)
        assertNull(prefs.get(ControlC.PLATFORM))
        named(fake)
    }

    @Test
    fun pairingGivesUpAfterTenMinutesAndWithdrawsTheRequest() = runTest {
        val fake = Fake { s -> if (s.path == "/api/desktop/pair") 200 to paired else if (s.path == "/api/desktop/me") 401 to "{}" else 200 to "{}" }
        val c = controlc(fake)
        c.connect()
        assertEquals(200, fake.log.count { it.path == "/api/desktop/me" })
        assertEquals("POST /api/desktop/logout", fake.paths().last())
        assertEquals("Bearer $token", fake.log.last().headers["Authorization"])
        assertFalse(c.connected)
        assertTrue(c.problem!!.contains("expired"))
    }

    @Test
    fun cancellingThePairingWithdrawsIt() = runTest {
        val fake = Fake { s -> if (s.path == "/api/desktop/pair") 200 to paired else if (s.path == "/api/desktop/me") 401 to "{}" else 200 to "{}" }
        lateinit var c: ControlC
        var shown: String? = null
        // Cancelled (Cancel tapped, or the screen left) during the third wait.
        c = ControlC(fake.http, MemorySecretStore(), MemoryChatPrefs(), "0.1.62", wait = {
            if (++waits == 3) {
                shown = c.pairing?.code
                kotlinx.coroutines.currentCoroutineContext().cancel()
                yield()
            }
        })
        launch { c.connect() }.join()
        assertEquals("VN6S-CQEF", shown)
        val polls = fake.log.count { it.path == "/api/desktop/me" }
        assertEquals(2, polls)
        assertEquals("POST /api/desktop/logout", fake.paths().last())
        assertNull(c.pairing)
        assertFalse(c.connected)
    }

    @Test
    fun turnedAwayWhilePairingStopsIt() = runTest {
        for (status in listOf(403, 429)) {
            val fake = Fake { s -> if (s.path == "/api/desktop/pair") 200 to paired else if (s.path == "/api/desktop/me") status to """{"error":"nope"}""" else 200 to "{}" }
            val c = controlc(fake)
            c.connect()
            assertEquals(1, fake.log.count { it.path == "/api/desktop/me" })
            assertTrue(c.problem!!.startsWith("ControlC turned Glorp away (HTTP $status: nope)"), c.problem)
        }
    }

    @Test
    fun platformFallsBackOnceAndIsRemembered() = runTest {
        val fake = Fake { s ->
            when (s.path) {
                "/api/desktop/pair" -> if (s.json!!["platform"]!!.jsonPrimitive.content == "glorp") 400 to """{"error":"Invalid platform."}""" else 200 to paired
                "/api/desktop/me" -> 200 to "{}"
                else -> 200 to "{}"
            }
        }
        val prefs = MemoryChatPrefs()
        val c = controlc(fake, prefs = prefs)
        c.connect()
        assertEquals(listOf("glorp", "linux"), fake.log.filter { it.path == "/api/desktop/pair" }.map { it.json!!["platform"]!!.jsonPrimitive.content })
        assertEquals("linux", prefs.get(ControlC.PLATFORM))
        assertTrue(c.connected)
        c.disconnect()
        fake.log.clear()
        c.connect()
        assertEquals(listOf("linux"), fake.log.filter { it.path == "/api/desktop/pair" }.map { it.json!!["platform"]!!.jsonPrimitive.content })
        named(fake)
    }

    @Test
    fun noFallbackForOtherRefusalsOrA403() = runTest {
        val other = Fake { 400 to """{"error":"Bad request"}""" }
        controlc(other).connect()
        assertEquals(1, other.log.size)
        val blocked = Fake { 403 to """{"error":"platform glorp is blocked"}""" }
        val c = controlc(blocked)
        c.connect()
        assertEquals(1, blocked.log.size)
        assertTrue(c.problem!!.startsWith("ControlC turned Glorp away (HTTP 403"))
    }

    @Test
    fun disconnectTellsControlCAndForgets() = runTest {
        val fake = Fake { 500 to "{}" }
        val tokens = MemorySecretStore(token)
        val c = ControlC(fake.http, tokens, MemoryChatPrefs(), "0.1.62", wait = {})
        assertTrue(c.connected)
        c.disconnect()
        assertEquals(listOf("POST /api/desktop/logout"), fake.paths())
        assertNull(tokens.load())
        assertFalse(c.connected)
    }

    // ---- Uploading

    private val bytes = ByteArray(10) { (it * 37 % 256).toByte() }
    private fun picture(b: ByteArray = bytes, format: PictureFormat = PictureFormat.Png, w: Int = 640, h: Int = 480) =
        Stripped(b, format, w, h, 1, Removed())

    private class Check(val report: String?) : NudityCheck {
        var calls = 0
        override suspend fun check(bytes: ByteArray, mime: String): NudityResult { calls++; return nudityVerdict(bytes, report) }
    }
    private val clean = """{"classes":{"Drawing":0.1,"Hentai":0.02,"Neutral":0.8,"Porn":0.03,"Sexy":0.05},"frames":1}"""

    private fun server(over: Map<String, (Sent) -> Pair<Int, String>> = emptyMap()) = Fake { s ->
        over[s.path]?.invoke(s) ?: when {
            s.path == "/api/media/init" -> 200 to """{"files":[{"id":"Ab3dE5g","partSize":4,"deleteToken":"up-token"}]}"""
            s.path.startsWith("/api/media/Ab3dE5g/part/") -> 200 to """{"n":${s.path.substringAfterLast('/')},"etag":"e"}"""
            s.path == "/api/media/Ab3dE5g/complete" -> 200 to """{"url":"/i/Ab3dE5g"}"""
            s.path == "/api/media/status/Ab3dE5g" -> 200 to """{"status":"approved"}"""
            else -> 200 to "{}"
        }
    }

    @Test
    fun uploadGoesInitPartsOneAtATimeCompleteStatus() = runTest {
        val fake = server()
        val link = controlc(fake, stored = token).upload(picture(), ControlCTime.Hour, Check(clean)) { _, _ -> }
        assertEquals("https://controlc.com/i/Ab3dE5g", link)
        assertEquals(
            listOf(
                "POST /api/media/init", "PUT /api/media/Ab3dE5g/part/1", "PUT /api/media/Ab3dE5g/part/2", "PUT /api/media/Ab3dE5g/part/3",
                "POST /api/media/Ab3dE5g/complete", "GET /api/media/status/Ab3dE5g",
            ),
            fake.paths(),
        )
        val init = fake.log[0].json!!
        assertEquals(3600, init["expires"]!!.jsonPrimitive.content.toInt())
        val file = init["files"]!!.jsonArray[0].jsonObject
        assertEquals("picture.png", file["name"]!!.jsonPrimitive.content)
        assertEquals("10", file["size"]!!.jsonPrimitive.content)
        assertEquals("image/png", file["type"]!!.jsonPrimitive.content)
        val parts = fake.log.filter { it.method == "PUT" }
        assertEquals(listOf(4, 4, 2), parts.map { it.bytes!!.size })
        assertContentEquals(bytes, parts.flatMap { it.bytes!!.toList() }.toByteArray())
        parts.forEach { assertEquals("up-token", it.headers["X-Upload-Token"]) }
        val done = fake.log[4]
        assertEquals("up-token", done.headers["X-Upload-Token"])
        assertEquals(3, done.json!!["parts"]!!.jsonArray.size)
        assertEquals("d8cbfe7d2596c1215a4d8bf38a78aae6", done.json["scanChecksum"]!!.jsonPrimitive.content)
        fake.log.forEach { assertEquals("Bearer $token", it.headers["Authorization"]) }
        named(fake)
    }

    @Test
    fun theChecksumIsMd5OfHashAndTheBytes() {
        val passed = nudityVerdict(ByteArray(0), clean) as NudityResult.Passed
        assertEquals("90f52bba2be8ef353d283b35bfef1255", passed.scanChecksum())
    }

    @Test
    fun rejectedOrRemovedMeansNoLinkStillCheckingMeansTheLink() = runTest {
        for (answer in listOf(200 to """{"status":"rejected"}""", 404 to """{"error":"gone"}""")) {
            val fake = server(mapOf("/api/media/status/Ab3dE5g" to { _ -> answer }))
            val e = assertFailsWith<UploadFailed> { controlc(fake, stored = token).upload(picture(), ControlCTime.Hour, Check(clean)) { _, _ -> } }
            assertTrue(e.final && "rejected" in e.message!!)
            assertFalse(fake.log.any { it.method == "DELETE" })
        }
        val fake = server(mapOf("/api/media/status/Ab3dE5g" to { _ -> 200 to """{"status":"processing"}""" }))
        assertEquals("https://controlc.com/i/Ab3dE5g", controlc(fake, stored = token).upload(picture(), ControlCTime.Hour, Check(clean)) { _, _ -> })
        assertEquals(2, fake.log.count { it.path.startsWith("/api/media/status/") })
    }

    @Test
    fun a401StopsAndForgetsTheToken() = runTest {
        val fake = server(mapOf("/api/media/init" to { _ -> 401 to """{"error":"Device revoked"}""" }))
        val tokens = MemorySecretStore(token)
        val c = ControlC(fake.http, tokens, MemoryChatPrefs(), "0.1.62", wait = {})
        val e = assertFailsWith<ControlCTurnedAway> { c.upload(picture(), ControlCTime.Hour, Check(clean)) { _, _ -> } }
        assertTrue(e.message!!.startsWith("ControlC turned Glorp away (HTTP 401: Device revoked). The connection was ended"))
        assertEquals(1, fake.log.size)
        assertNull(tokens.load())
        assertFalse(c.connected)
    }

    @Test
    fun a403Or429StopsWithoutCleaningUpOrTryingAgain() = runTest {
        for (status in listOf(403, 429)) {
            val fake = server(mapOf("/api/media/Ab3dE5g/part/2" to { _ -> status to """{"error":"slow down"}""" }))
            val c = controlc(fake, stored = token)
            val e = assertFailsWith<ControlCTurnedAway> { c.upload(picture(), ControlCTime.Hour, Check(clean)) { _, _ -> } }
            assertEquals(status, e.status)
            assertEquals(listOf("POST /api/media/init", "PUT /api/media/Ab3dE5g/part/1", "PUT /api/media/Ab3dE5g/part/2"), fake.paths())
            assertTrue(c.connected, "only a 401 ends the connection")
        }
    }

    @Test
    fun anotherFailureDeletesTheHalfUpload() = runTest {
        val fake = server(mapOf("/api/media/Ab3dE5g/part/2" to { _ -> 500 to """{"error":"oops"}""" }))
        val e = assertFailsWith<UploadFailed> { controlc(fake, stored = token).upload(picture(), ControlCTime.Hour, Check(clean)) { _, _ -> } }
        assertEquals("ControlC didn't take it (HTTP 500: oops)", e.message)
        assertEquals("DELETE /api/desktop/files/Ab3dE5g", fake.paths().last())
    }

    @Test
    fun nothingIsSentWhenTheCheckFlagsFailsOrCantRun() = runTest {
        val reports = listOf(
            """{"classes":{"Porn":0.5,"Hentai":0.1,"Neutral":0.4,"Drawing":0,"Sexy":0}}""", // 0.60: refused
            """{"error":"the model didn't load"}""",
            """{"classes":{"Neutral":1}}""",
            "not json",
            null,
        )
        for (report in reports) {
            val fake = server()
            val e = assertFailsWith<UploadFailed> { controlc(fake, stored = token).upload(picture(), ControlCTime.Hour, Check(report)) { _, _ -> } }
            assertTrue("doesn't take this picture" in e.message!! || "couldn't run ControlC's nudity check" in e.message!!, e.message)
            assertEquals(emptyList(), fake.paths(), "no request, so no checksum, for $report")
        }
        val unavailable = object : NudityCheck {
            override suspend fun check(bytes: ByteArray, mime: String) = NudityResult.Unavailable("it isn't in Glorp for iOS yet")
        }
        val fake = server()
        assertFailsWith<UploadFailed> { controlc(fake, stored = token).upload(picture(), ControlCTime.Hour, unavailable) { _, _ -> } }
        assertEquals(emptyList(), fake.paths())
    }

    @Test
    fun aCheckOfOtherBytesIsntTaken() = runTest {
        val other = object : NudityCheck {
            override suspend fun check(bytes: ByteArray, mime: String) = nudityVerdict(ByteArray(3), clean)
        }
        val fake = server()
        assertFailsWith<UploadFailed> { controlc(fake, stored = token).upload(picture(), ControlCTime.Hour, other) { _, _ -> } }
        assertEquals(emptyList(), fake.paths())
    }

    @Test
    fun notConnectedOrOutsideTheLimitsChecksAndSendsNothing() = runTest {
        val fake = server()
        val check = Check(clean)
        assertFailsWith<UploadFailed> { controlc(fake).upload(picture(), ControlCTime.Hour, check) { _, _ -> } }
        val c = controlc(fake, stored = token)
        assertFailsWith<UploadFailed> { c.upload(picture(w = 7), ControlCTime.Hour, check) { _, _ -> } }
        assertFailsWith<UploadFailed> { c.upload(picture(w = 12_001), ControlCTime.Hour, check) { _, _ -> } }
        assertFailsWith<UploadFailed> { c.upload(picture(format = PictureFormat.Gif, w = 5000, h = 4000), ControlCTime.Hour, check) { _, _ -> } }
        assertEquals(0, check.calls)
        assertEquals(emptyList(), fake.paths())
    }

    @Test
    fun theVerdictIsTheDesktopAppsLine() {
        fun of(porn: Double, hentai: Double) = nudityVerdict(bytes, """{"classes":{"Porn":$porn,"Hentai":$hentai,"Neutral":0,"Drawing":0,"Sexy":0.9}}""")
        assertTrue(of(0.3, 0.29) is NudityResult.Passed)
        assertTrue(of(0.3, 0.3) is NudityResult.Flagged)
        assertTrue(of(0.0, 0.7) is NudityResult.Flagged)
        // Sexy alone isn't counted, as in the desktop app.
        assertTrue(of(0.0, 0.0) is NudityResult.Passed)
    }

    @Test
    fun expiryAndRetention() {
        assertEquals(listOf(300, 3600, 10800, 21600, 43200, 86400, 172800), ControlCTime.entries.map { it.seconds })
        assertEquals(ControlCTime.Hour, ControlCTime.default)
        assertEquals("deleted after 1 hour", retention(PictureHost.ControlC, LitterboxTime.Day))
        assertEquals("deleted after 2 days", retention(PictureHost.ControlC, LitterboxTime.Hour, ControlCTime.TwoDays))
        assertEquals("https://controlc.com/terms", PictureHost.ControlC.terms)
    }
}
