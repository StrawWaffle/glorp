package io.github.strawwaffle.glorp.chat

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import io.github.strawwaffle.glorp.auth.SecretStore
import io.ktor.client.HttpClient
import io.ktor.client.request.HttpRequestBuilder
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.http.isSuccess
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import okio.ByteString.Companion.encodeUtf8
import kotlin.time.Clock
import kotlin.uuid.ExperimentalUuidApi
import kotlin.uuid.Uuid

/**
 * Keeps Glorp's own settings (those destiny.gg has no place for) the same in
 * every Glorp app and in the Glorp userscript, through the Glorp API's
 * settings sync (server/README.md), tied to a destiny.gg account. The
 * settings go as plain JSON over HTTPS; the server can read them.
 *
 * Connecting: [connect] gives a page to open in the browser, which signs in
 * on destiny.gg; meanwhile [claim] is called every 2 s until the server hands
 * over this device's token, which is kept in [tokens] (encrypted on Android).
 *
 * Each setting carries when it was last changed. What changed here since the
 * last sync is found by comparing with what that sync left ([SNAPSHOT]), so
 * nothing else has to report its changes; the newer of each setting wins.
 */
class GlorpSync(
    private val prefs: ChatPrefs,
    private val options: LocalOptions,
    private val theme: () -> String,
    private val setTheme: (String) -> Unit,
    private val client: HttpClient,
    /** The Glorp API's base URL; null in builds without one (sync is then off). */
    private val server: String?,
    private val tokens: SecretStore,
    private val now: () -> Long = { Clock.System.now().toEpochMilliseconds() },
    /** Look profiles (`profiles`, `look.*`); null keeps the theme as the one `theme` setting. */
    private val looks: Looks? = null,
    /** More synced settings, each read and written by its owner. */
    private val extra: List<SyncedSetting> = emptyList(),
) {
    /**
     * Settings kept only on this device: left out of what's sent and not taken
     * from the account, whose values pass through untouched for the others.
     */
    var deviceOnly by mutableStateOf(prefs.getList(DEVICE_ONLY).toSet())
        private set

    init {
        // Link titles were on unless turned off before 0.1.75, and older versions synced that default
        // as `linkTitles: true`. A device that synced it keeps what it synced, rather than sending the
        // new default (off) as a change and turning titles off on the account's other devices.
        if (!options.linkTitlesStored && LINK_TITLES_KEY !in deviceOnly) {
            (snapshot()[LINK_TITLES_KEY]?.first as? JsonPrimitive)?.booleanOrNull?.let(options::showLinkTitles)
        }
    }

    /** Keeps [key] on this device only, or follows the account again (taking its value at once). */
    fun keepOnDevice(key: String, on: Boolean) {
        deviceOnly = if (on) deviceOnly + key else deviceOnly - key
        prefs.putList(DEVICE_ONLY, deviceOnly.sorted())
        if (!on) snapshot()[key]?.let { take(key, it.first) }
    }

    /** The destiny.gg nick this device syncs as; null when it isn't connected. */
    var nick by mutableStateOf(DevDemo.syncNick ?: if (tokens.load() != null) prefs.get(NICK) ?: "" else null)
        private set
    /** Syncing is paused on this device (it stays connected). */
    var paused by mutableStateOf(prefs.get(PAUSED) == "true")
        private set
    /** What the last sync or step did: null before one, else a sentence for the settings screen. */
    var status by mutableStateOf<String?>(DevDemo.syncNick?.let { "Synced" })
        private set
    /** Waiting for the browser's sign-in on destiny.gg to finish. */
    var claiming by mutableStateOf(false)
        private set
    private var claimSecret: String? = null
    private var claimUntil = 0L
    private var claimStarted = false
    private var lastRun = 0L

    val available: Boolean get() = server != null
    val connected: Boolean get() = nick != null

    /** Starts connecting: the page to open in the browser, where destiny.gg's sign-in follows. */
    @OptIn(ExperimentalUuidApi::class)
    fun connect(): String? {
        val base = server ?: return null
        // 244 random bits from the platform's secure generator; only its hash goes in the link.
        val secret = Uuid.random().toHexString() + Uuid.random().toHexString()
        claimSecret = secret
        claimUntil = now() + CLAIM_FOR_MS
        claimStarted = false
        claiming = true
        status = null
        return "$base/sync/login?claim=${secret.encodeUtf8().sha256().hex()}"
    }

    fun cancelConnect() {
        claimSecret = null
        claiming = false
    }

    /** Asks once whether the sign-in finished; true once connected. */
    suspend fun claim(): Boolean {
        val base = server ?: return false
        val secret = claimSecret ?: return false
        if (now() > claimUntil) {
            cancelConnect()
            status = "The sign-in took too long. Try again."
            return false
        }
        val response = try {
            client.post("$base/sync/claim") {
                header(HttpHeaders.UserAgent, ChatSocket.USER_AGENT)
                contentType(ContentType.Application.Json)
                setBody(buildJsonObject { put("claim", secret) }.toString())
            }
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (e: Exception) {
            return false // offline for a moment: the next poll tries again
        }
        when (response.status) {
            HttpStatusCode.OK -> {
                val body = chatJson.parseToJsonElement(response.bodyAsText()).jsonObject
                val token = body["token"]?.jsonPrimitive?.contentOrNull ?: return false
                val name = body["nick"]?.jsonPrimitive?.contentOrNull.orEmpty()
                tokens.save(token)
                prefs.put(NICK, name)
                // Connecting: what's there wins over this device's settings, which were never synced.
                prefs.put(SNAPSHOT, null)
                cancelConnect()
                nick = name
                lastRun = 0
                return true
            }
            HttpStatusCode.Accepted -> claimStarted = true
            // Before the browser reached the server there is nothing yet; after, it ended without a token.
            HttpStatusCode.NotFound -> if (claimStarted) {
                cancelConnect()
                status = "The sign-in didn't finish. Try again."
            }
            else -> Unit
        }
        return false
    }

    fun pause(on: Boolean) {
        paused = on
        prefs.put(PAUSED, if (on) "true" else null)
        if (!on) lastRun = 0
    }

    /** Whether to sync now: something changed here, or it's been a while. */
    fun due(at: Long = now()): Boolean =
        connected && !paused && (at - lastRun > EVERY_MS || changedHere())

    /** Whether one of this device's settings differs from what the last sync left. Keys the account has and this app doesn't (or keeps here) don't count. */
    private fun changedHere(): Boolean {
        val was = snapshot()
        return current().any { (k, v) -> was[k]?.first != v }
    }

    /** This device's synced settings as they are now (but those kept on this device). */
    private fun current(): Map<String, JsonElement> = buildMap {
        // The app's theme setting from before profiles: kept in step with the default profile, for older versions.
        if (looks == null || looks.profileId == Looks.DEFAULT_ID) put("theme", JsonPrimitive(theme()))
        put("nameIcons", JsonObject(options.nameIcons.mapValues { JsonPrimitive(it.value) }))
        put("otherStreams", JsonPrimitive(options.otherStreams.name))
        put("stickyMentions", JsonPrimitive(options.stickyMentions))
        put(LINK_TITLES_KEY, JsonPrimitive(options.linkTitles))
        put("hiddenPhrases", JsonArray(options.hiddenPhrases.map(::JsonPrimitive)))
        put("hiddenFlairs", JsonArray(options.hiddenFlairs.sorted().map(::JsonPrimitive)))
        put("alertWords", JsonArray(options.alertWords.map(::JsonPrimitive)))
        looks?.let { putAll(it.synced()) }
        for (s in extra) s.read()?.let { put(s.key, it) }
    }.filterKeys { it !in deviceOnly }

    /** Takes a synced value for [key], where this app has the setting. */
    private fun take(key: String, value: JsonElement) {
        if (key in deviceOnly) return
        runCatching {
            if (looks?.take(key, value) == true) return
            extra.firstOrNull { it.key == key }?.let { it.write(value); return }
            when (key) {
                "theme" -> value.jsonPrimitive.contentOrNull?.takeIf { it.isNotEmpty() }?.let(setTheme)
                "nameIcons" -> options.replaceIcons(value.jsonObject.mapValues { it.value.jsonPrimitive.content })
                "otherStreams" -> OtherStreams.entries.firstOrNull { it.name == value.jsonPrimitive.content }?.let(options::treatOtherStreams)
                "stickyMentions" -> value.jsonPrimitive.booleanOrNull?.let(options::keepMentions)
                LINK_TITLES_KEY -> value.jsonPrimitive.booleanOrNull?.let(options::showLinkTitles)
                "hiddenPhrases" -> options.hidePhrases((value as JsonArray).map { it.jsonPrimitive.content })
                "hiddenFlairs" -> options.replaceHiddenFlairs((value as JsonArray).map { it.jsonPrimitive.content }.toSet())
                "alertWords" -> options.alertOn((value as JsonArray).map { it.jsonPrimitive.content })
            }
        }
    }

    /** What the last sync left: value and time, by setting. */
    private fun snapshot(): Map<String, Pair<JsonElement, Long>> = runCatching {
        decode(chatJson.parseToJsonElement(prefs.get(SNAPSHOT) ?: return emptyMap()).jsonObject)
    }.getOrDefault(emptyMap())

    private fun decode(settings: JsonObject): Map<String, Pair<JsonElement, Long>> = settings.mapNotNull { (k, e) ->
        val o = e as? JsonObject ?: return@mapNotNull null
        val v = o["v"] ?: return@mapNotNull null
        k to (v to (o["t"]?.jsonPrimitive?.longOrNull ?: 0L))
    }.toMap()

    private fun encode(settings: Map<String, Pair<JsonElement, Long>>): JsonObject = buildJsonObject {
        for ((k, vt) in settings) put(k, buildJsonObject { put("v", vt.first); put("t", vt.second) })
    }

    /** The newer of each setting; settings this app doesn't have are kept as they came. */
    private fun merge(mine: Map<String, Pair<JsonElement, Long>>, theirs: Map<String, Pair<JsonElement, Long>>) =
        HashMap(theirs).also { merged ->
            for ((k, vt) in mine) {
                val other = theirs[k]
                if (other == null || vt.second > other.second) merged[k] = vt
            }
        }

    /** Applies [given] here and remembers it as what this sync left; that, as it may be evened out, is what to send. */
    private fun keep(given: Map<String, Pair<JsonElement, Long>>): Map<String, Pair<JsonElement, Long>> {
        val here = current()
        var merged = given
        // `theme` (older versions) and the default profile's theme are one setting: the newer wins, and both say it.
        val lookTheme = "look.${Looks.DEFAULT_ID}.theme"
        val skip = if (looks != null && merged["theme"] != null && merged[lookTheme] != null) {
            val old = merged.getValue("theme")
            val new = merged.getValue(lookTheme)
            if (old.second > new.second) { merged = merged + (lookTheme to old); lookTheme } else { merged = merged + ("theme" to new); "theme" }
        } else null
        for ((k, vt) in merged) {
            if (k == skip) continue
            // Profiles and their looks come in even when new here (another device made them).
            val known = here[k] != null || k == Looks.PROFILES_KEY || k.startsWith("look.")
            if (known && here[k] != vt.first) take(k, vt.first)
        }
        prefs.put(SNAPSHOT, encode(merged).toString())
        return merged
    }

    private class Stored(val settings: Map<String, Pair<JsonElement, Long>>, val version: Long)

    private suspend fun stored(response: HttpResponse): Stored {
        val body = chatJson.parseToJsonElement(response.bodyAsText()).jsonObject
        return Stored(
            (body["data"] as? JsonObject)?.let(::decode).orEmpty(),
            body["version"]?.jsonPrimitive?.longOrNull ?: 0L,
        )
    }

    private fun HttpRequestBuilder.authorized(token: String) {
        header(HttpHeaders.UserAgent, ChatSocket.USER_AGENT)
        header(HttpHeaders.Authorization, "Bearer $token")
    }

    /** Fetches, keeps the newer of each setting, applies them here and sends the result back if it differs. */
    suspend fun sync() {
        val base = server ?: return
        val token = tokens.load() ?: return
        if (paused) return
        val at = now()
        lastRun = at
        status = try {
            // Mine: as last synced, with what changed since stamped now.
            val before = snapshot()
            val mine = current().mapValues { (k, v) ->
                val was = before[k]
                if (was != null && was.first == v) was else v to (if (before.isEmpty()) 0L else at)
            }
            val response = client.get("$base/sync") { authorized(token) }
            if (response.status == HttpStatusCode.Unauthorized) return forget(DISCONNECTED)
            if (!response.status.isSuccess()) error("the server answered ${response.status.value}")
            var theirs = stored(response)
            var merged = keep(merge(mine, theirs.settings))
            // Once more after a 409: another device wrote in between, and its settings came back with it.
            for (attempt in 0..1) {
                if (merged == theirs.settings) break
                val sent = client.put("$base/sync") {
                    authorized(token)
                    contentType(ContentType.Application.Json)
                    setBody(buildJsonObject { put("data", encode(merged)); put("version", theirs.version) }.toString())
                }
                when {
                    sent.status == HttpStatusCode.Conflict && attempt == 0 -> {
                        theirs = stored(sent)
                        merged = keep(merge(merged, theirs.settings))
                    }
                    sent.status == HttpStatusCode.Conflict -> error("another device was saving at the same time; trying again soon")
                    sent.status == HttpStatusCode.Unauthorized -> return forget(DISCONNECTED)
                    sent.status.isSuccess() -> break
                    else -> error("the server answered ${sent.status.value}")
                }
            }
            "Synced"
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (e: Exception) {
            // Try again at the next turn of the loop rather than in 5 minutes.
            lastRun = at - EVERY_MS + RETRY_MS
            "Couldn't sync: ${e.message ?: "no connection"}"
        }
    }

    /**
     * Deletes the account's settings on the server. This device stays connected,
     * but pauses, so that it doesn't send its own straight back.
     */
    suspend fun deleteRemote() {
        val base = server ?: return
        val token = tokens.load() ?: return
        status = try {
            val response = client.delete("$base/sync/data") { authorized(token) }
            when {
                response.status == HttpStatusCode.Unauthorized -> return forget(DISCONNECTED)
                !response.status.isSuccess() -> error("the server answered ${response.status.value}")
            }
            pause(true)
            "Deleted from Glorp's server. Syncing is paused here; turn it back on to send this device's settings again."
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (e: Exception) {
            "Couldn't delete them: ${e.message ?: "no connection"}"
        }
    }

    /** Signs this device out of sync: the server forgets its token; the settings stay as they are. */
    suspend fun disconnect() {
        val base = server
        val token = tokens.load()
        if (base != null && token != null) {
            try {
                client.post("$base/sync/logout") { authorized(token) }
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (_: Exception) {
                // Offline: the token is forgotten here anyway, and the server drops it after 180 days unused.
            }
        }
        forget(null)
    }

    private fun forget(why: String?) {
        tokens.save(null)
        prefs.put(NICK, null)
        prefs.put(SNAPSHOT, null)
        prefs.put(PAUSED, null)
        paused = false
        nick = null
        status = why
    }

    companion object {
        private const val DISCONNECTED = "This device was disconnected. Sync with destiny.gg to connect it again."
        private const val NICK = "sync.nick"
        private const val PAUSED = "sync.paused"
        private const val SNAPSHOT = "sync.snapshot"
        private const val DEVICE_ONLY = "sync.deviceOnly"
        private const val LINK_TITLES_KEY = "linkTitles"
        /** A sync at least this often while Glorp is open, for changes made elsewhere. */
        const val EVERY_MS = 5 * 60_000L
        /** After a failed sync, the next try. */
        const val RETRY_MS = 60_000L
        /** How often to ask whether the browser's sign-in finished, and for how long. */
        const val CLAIM_EVERY_MS = 2_000L
        const val CLAIM_FOR_MS = 10 * 60_000L
    }
}

/** A setting that syncs under [key]: [read] gives its value here (null when it has none), [write] takes the account's. */
class SyncedSetting(val key: String, val read: () -> JsonElement?, val write: (JsonElement) -> Unit)
