package io.github.strawwaffle.glorp.chat

import io.github.strawwaffle.glorp.auth.MemorySecretStore
import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.MockRequestHandleScope
import io.ktor.client.engine.mock.respond
import io.ktor.client.request.HttpRequestData
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.http.content.TextContent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import kotlinx.serialization.json.put
import okio.ByteString.Companion.encodeUtf8
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** GlorpSync against a fake of the Glorp API's /sync (server/sync.go), through Ktor's MockEngine. */
class GlorpSyncTest {
    private class FakeApi {
        var data = JsonObject(emptyMap())
        var version = 0L
        val tokens = mutableSetOf<String>()
        /** The claim hash the browser's login was for, and whether destiny.gg has answered. */
        var loginFor: String? = null
        var signedIn = false
        val requests = mutableListOf<String>()
        /** Runs before a PUT is handled: another device writing in between. */
        var beforePut: (() -> Unit)? = null
        var puts = 0

        fun MockRequestHandleScope.handle(request: HttpRequestData) = run {
            val path = request.url.encodedPath
            requests += "${request.method.value} $path"
            val token = request.headers["Authorization"]?.removePrefix("Bearer ")
            val body = (request.body as? TextContent)?.text
            fun stored() = buildJsonObject { put("data", data); put("version", version); put("nick", "Glorpy") }.toString()
            when {
                path == "/sync/claim" -> {
                    val secret = kotlinx.serialization.json.Json.parseToJsonElement(body!!).jsonObject["claim"]!!.jsonPrimitive.content
                    val hash = secret.encodeUtf8().sha256().hex()
                    when {
                        loginFor != hash -> respond("{}", HttpStatusCode.NotFound)
                        !signedIn -> respond("{}", HttpStatusCode.Accepted)
                        else -> {
                            loginFor = null
                            tokens += "token-1"
                            respond("""{"token":"token-1","nick":"Glorpy"}""")
                        }
                    }
                }
                token !in tokens -> respond("{}", HttpStatusCode.Unauthorized)
                path == "/sync" && request.method == HttpMethod.Get -> respond(stored())
                path == "/sync" && request.method == HttpMethod.Put -> {
                    beforePut.also { beforePut = null }?.invoke()
                    puts++
                    val sent = kotlinx.serialization.json.Json.parseToJsonElement(body!!).jsonObject
                    if (sent["version"]!!.jsonPrimitive.long != version) respond(stored(), HttpStatusCode.Conflict)
                    else {
                        data = sent["data"]!!.jsonObject
                        version++
                        respond("""{"version":$version}""")
                    }
                }
                path == "/sync/data" && request.method == HttpMethod.Delete -> {
                    data = JsonObject(emptyMap())
                    version++
                    respond("""{"version":$version}""")
                }
                path == "/sync/logout" -> {
                    tokens -= token!!
                    respond("""{"ok":true}""")
                }
                else -> respond("{}", HttpStatusCode.NotFound)
            }
        }
    }

    private val api = FakeApi()
    private val prefs = MemoryChatPrefs()
    private val options = LocalOptions(prefs)
    private var theme = "Glorp"
    private var clock = 1_000_000L
    private val tokens = MemorySecretStore()

    private fun newSync() = GlorpSync(
        prefs, options, theme = { theme }, setTheme = { theme = it },
        client = HttpClient(MockEngine { with(api) { handle(it) } }),
        server = "https://api.test", tokens = tokens, now = { clock },
    )

    private fun setting(value: Any, t: Long) = buildJsonObject {
        when (value) {
            is String -> put("v", value)
            is Boolean -> put("v", value)
            else -> error("value")
        }
        put("t", t)
    }

    /** Connects [sync] the way the settings screen does, the browser signing in after two polls. */
    private suspend fun connect(sync: GlorpSync) {
        val url = sync.connect()!!
        val claim = url.substringAfter("claim=")
        assertTrue(url.startsWith("https://api.test/sync/login?claim="))
        assertEquals(64, claim.length)
        // The browser hasn't reached the server yet: not found, and still waiting.
        assertFalse(sync.claim())
        assertTrue(sync.claiming)
        api.loginFor = claim
        assertFalse(sync.claim())
        api.signedIn = true
        assertTrue(sync.claim())
        assertFalse(sync.claiming)
    }

    @Test
    fun claimPollingConnects() = runTest {
        val sync = newSync()
        assertNull(sync.nick)
        connect(sync)
        assertEquals("Glorpy", sync.nick)
        assertEquals("token-1", tokens.load())
        assertEquals(listOf("POST /sync/claim", "POST /sync/claim", "POST /sync/claim"), api.requests)
        // A later Glorp start knows it's connected.
        assertEquals("Glorpy", newSync().nick)
    }

    @Test
    fun claimEndsWhenTheSignInFailsOrTakesTooLong() = runTest {
        val sync = newSync()
        val claim = sync.connect()!!.substringAfter("claim=")
        api.loginFor = claim
        assertFalse(sync.claim()) // 202: under way
        api.loginFor = null // the callback failed: the server forgot it
        assertFalse(sync.claim())
        assertFalse(sync.claiming)
        assertEquals("The sign-in didn't finish. Try again.", sync.status)

        sync.connect()
        clock += GlorpSync.CLAIM_FOR_MS + 1
        assertFalse(sync.claim())
        assertFalse(sync.claiming)
        assertEquals("The sign-in took too long. Try again.", sync.status)
    }

    @Test
    fun connectingTakesWhatIsThere() = runTest {
        api.data = buildJsonObject { put("theme", setting("AerithDark", 5)); put("fromTheScript", setting("x", 7)) }
        api.version = 3
        theme = "DestinyClassic" // never synced, so it loses
        val sync = newSync()
        connect(sync)
        sync.sync()
        assertEquals("Synced", sync.status)
        assertEquals("AerithDark", theme)
        // Sent back with this device's other settings, and the script's own kept.
        assertEquals(4, api.version)
        assertEquals("x", api.data["fromTheScript"]!!.jsonObject["v"]!!.jsonPrimitive.content)
        assertTrue("alertWords" in api.data)
        // Nothing changed: no second write.
        clock += GlorpSync.EVERY_MS + 1
        assertTrue(sync.due())
        sync.sync()
        assertEquals(1, api.puts)
    }

    @Test
    fun aChangeHereGoesUpAndA409MergesAndRetriesOnce() = runTest {
        val sync = newSync()
        connect(sync)
        sync.sync()
        clock += 10_000
        theme = "GlorpLight"
        assertTrue(sync.due())
        // Another device writes in between this device's read and write.
        api.beforePut = {
            api.data = JsonObject(api.data + ("stickyMentions" to setting(false, clock + 5)))
            api.version++
        }
        sync.sync()
        assertEquals("Synced", sync.status)
        assertEquals(3, api.puts)
        assertEquals("GlorpLight", api.data["theme"]!!.jsonObject["v"]!!.jsonPrimitive.content)
        assertEquals(JsonPrimitive(false), api.data["stickyMentions"]!!.jsonObject["v"])
        assertFalse(options.stickyMentions)
        assertFalse(sync.due())
    }

    @Test
    fun aSecondConflictGivesUpForNow() = runTest {
        val sync = newSync()
        connect(sync)
        sync.sync()
        theme = "GlorpLight"
        clock += 1000
        // Before each of the two writes another device has written: the second 409 ends this run.
        var bumps = 0
        val bump: () -> Unit = { api.version++; bumps++ }
        api.beforePut = { bump(); api.beforePut = bump }
        sync.sync()
        assertTrue(sync.status!!.startsWith("Couldn't sync: another device was saving"), sync.status)
        assertEquals(2, bumps)
        // It tries again within a minute, not five.
        clock += GlorpSync.RETRY_MS + 1
        assertTrue(sync.due())
    }

    @Test
    fun pausedDoesNothing() = runTest {
        val sync = newSync()
        connect(sync)
        sync.pause(true)
        theme = "GlorpLight"
        assertFalse(sync.due())
        sync.sync()
        assertEquals(0, api.requests.count { it.startsWith("GET") || it.startsWith("PUT") })
        assertTrue(newSync().paused)
        sync.pause(false)
        assertTrue(sync.due())
        sync.sync()
        assertEquals("GlorpLight", api.data["theme"]!!.jsonObject["v"]!!.jsonPrimitive.content)
    }

    @Test
    fun deleteEmptiesTheServerAndPausesHere() = runTest {
        val sync = newSync()
        connect(sync)
        sync.sync()
        assertTrue(api.data.isNotEmpty())
        sync.deleteRemote()
        assertTrue(api.data.isEmpty())
        assertTrue(sync.paused)
        assertEquals("Glorpy", sync.nick)
        assertEquals("Glorp", theme) // this device keeps its settings
        sync.sync()
        assertTrue(api.data.isEmpty())
    }

    @Test
    fun disconnectLogsOutAndForgets() = runTest {
        val sync = newSync()
        connect(sync)
        sync.sync()
        sync.disconnect()
        assertNull(sync.nick)
        assertNull(tokens.load())
        assertTrue(api.tokens.isEmpty())
        assertTrue("POST /sync/logout" in api.requests)
        assertFalse(sync.due())
    }

    @Test
    fun aTokenTheServerDroppedDisconnects() = runTest {
        val sync = newSync()
        connect(sync)
        api.tokens.clear() // expired after 180 days unused, or logged out elsewhere
        sync.sync()
        assertNull(sync.nick)
        assertNull(tokens.load())
        assertEquals("This device was disconnected. Sync with destiny.gg to connect it again.", sync.status)
    }

    // ---- Look profiles, settings kept on this device, the userscript's other keys

    private fun withLooks(): Pair<GlorpSync, Looks> {
        val looks = Looks(prefs, appTheme = { theme }, applyTheme = { theme = it })
        var nsfw = false
        val extra = listOf(SyncedSetting("picturesNsfw", { JsonPrimitive(nsfw) }, { nsfw = it.jsonPrimitive.content == "true" }))
        return GlorpSync(
            prefs, options, theme = { theme }, setTheme = { theme = it },
            client = HttpClient(MockEngine { with(api) { handle(it) } }),
            server = "https://api.test", tokens = tokens, now = { clock }, looks = looks, extra = extra,
        ) to looks
    }

    private fun profiles(vararg p: Pair<String, String>) = buildJsonObject {
        put("v", kotlinx.serialization.json.JsonArray(p.map { (id, name) -> buildJsonObject { put("id", id); put("name", name) } }))
        put("t", 1L)
    }

    @Test
    fun profilesFromTheScriptComeInAndTheAppStartsOnPhoneAndTablet() = runTest {
        api.data = buildJsonObject {
            put("profiles", profiles("browser" to "Browser", "mobile" to "Phone and tablet", "work1234" to "Work"))
            put("look.browser.theme", setting("", 1))
            put("look.mobile.theme", setting("AerithDark", 1))
            put("look.work1234.theme", setting("GlorpLight", 9))
            put("look.work1234.mentionColor", setting("#336699", 9))
        }
        val (sync, looks) = withLooks()
        connect(sync)
        sync.sync()
        assertEquals(listOf("browser", "mobile", "work1234"), looks.profiles.map { it.id })
        assertEquals("mobile", looks.profileId)
        assertEquals("AerithDark", theme)
        // Picking another profile here: its theme and colour, and `theme` (older apps) stays as the default profile's.
        looks.choose("work1234")
        assertEquals("GlorpLight", theme)
        assertEquals("#336699", looks.mentionColor)
        clock += 10_000
        sync.sync()
        assertEquals("AerithDark", api.data["theme"]?.jsonObject?.get("v")?.jsonPrimitive?.content ?: "AerithDark")
        assertEquals("AerithDark", api.data["look.mobile.theme"]!!.jsonObject["v"]!!.jsonPrimitive.content)
    }

    @Test
    fun aDeletedProfileStaysDeleted() = runTest {
        val (sync, looks) = withLooks()
        connect(sync)
        sync.sync()
        val work = looks.add("Work")!!
        assertEquals(work.id, looks.profileId)
        clock += 10_000
        sync.sync()
        assertTrue("look.${work.id}.theme" in api.data)
        looks.delete(work.id)
        assertEquals("mobile", looks.profileId)
        clock += 10_000
        sync.sync()
        assertEquals(kotlinx.serialization.json.JsonNull, api.data["look.${work.id}.theme"]!!.jsonObject["v"])
        assertFalse(api.data["profiles"]!!.jsonObject["v"].toString().contains(work.id))
        // A device that missed the delete sends its older value: the null, newer, stays.
        api.data = JsonObject(api.data + ("look.${work.id}.theme" to setting("Glorp", clock - 50_000)))
        clock += 10_000
        sync.sync()
        assertTrue(looks.profiles.none { it.id == work.id })
    }

    @Test
    fun aSettingKeptOnThisDeviceDoesNotTouchTheAccount() = runTest {
        api.data = buildJsonObject { put("picturesNsfw", setting(true, 5)); put("videos", setting(false, 5)) }
        val (sync, _) = withLooks()
        connect(sync)
        sync.sync()
        sync.keepOnDevice("stickyMentions", true)
        options.keepMentions(false)
        clock += 10_000
        // Unknown keys (`videos`) and a setting kept here don't make it sync again and again.
        assertFalse(sync.due())
        sync.sync()
        assertEquals(JsonPrimitive(true), api.data["stickyMentions"]!!.jsonObject["v"])
        // Following the account again takes its value at once.
        sync.keepOnDevice("stickyMentions", false)
        assertTrue(options.stickyMentions)
        assertFalse(sync.due())
    }

    @Test
    fun linkTitlesAnOlderVersionSyncedStayOnEverywhere() = runTest {
        // An older version, where titles were on unless turned off, synced that default without it being stored here.
        val sync = newSync()
        connect(sync)
        options.showLinkTitles(true)
        sync.sync()
        assertEquals(JsonPrimitive(true), api.data["linkTitles"]!!.jsonObject["v"])
        prefs.put("link.titles", null)
        val puts = api.puts

        // This version defaults to off, but keeps what this device last synced instead of sending off as a change.
        val updated = LocalOptions(prefs)
        assertFalse(updated.linkTitles)
        val again = GlorpSync(
            prefs, updated, theme = { theme }, setTheme = { theme = it },
            client = HttpClient(MockEngine { with(api) { handle(it) } }),
            server = "https://api.test", tokens = tokens, now = { clock },
        )
        assertTrue(updated.linkTitles)
        clock += GlorpSync.EVERY_MS + 1
        again.sync()
        assertEquals(JsonPrimitive(true), api.data["linkTitles"]!!.jsonObject["v"])
        assertEquals(puts, api.puts)
    }
}
