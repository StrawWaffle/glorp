package io.github.strawwaffle.glorp.upload

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import io.github.strawwaffle.glorp.auth.SecretStore
import io.github.strawwaffle.glorp.chat.ChatPrefs
import io.ktor.client.HttpClient
import io.ktor.client.request.header
import io.ktor.client.request.request
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.contentType
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.Json

/**
 * ControlC (controlc.com) has no public API. Glorp uses the one ControlC's
 * desktop app (1.2.3) uses, on its best behaviour: every request names Glorp
 * (User-Agent and X-Client) so ControlC can tell it apart and block it, it
 * pairs as "glorp", nothing is sent but on a tap (connect, upload, disconnect)
 * and the pairing poll while the connect screen is open, parts go one at a
 * time, and a 401, 403 or 429 stops it without trying again. Pictures pass
 * the desktop app's own nudity check first ([NudityCheck]); the checksum the
 * upload ends with is made only from a picture that passed.
 */
class ControlC(
    private val http: HttpClient,
    private val tokens: SecretStore,
    private val prefs: ChatPrefs,
    version: String,
    /** What to pair as if ControlC won't take "glorp": what the desktop app would send here. */
    private val fallbackPlatform: String = controlcPlatform,
    private val wait: suspend (Long) -> Unit = { delay(it) },
) {
    private val userAgent = "Glorp/$version (unofficial ControlC client; +https://strawwaffle.dev/glorp)"
    private val client = "Glorp/$version"

    /** A token is kept (encrypted on Android). Nothing asks ControlC whether it still works until it's used. */
    var connected by mutableStateOf(tokens.load() != null)
        private set

    /** The account's email from the approval, for this run only: never stored. */
    var email by mutableStateOf<String?>(null)
        private set

    /** The code to type on controlc.com while connecting. */
    var pairing by mutableStateOf<Pairing?>(null)
        private set

    /** Why connecting stopped, shown under the button. */
    var problem by mutableStateOf<String?>(null)
        private set

    class Pairing(val code: String, val url: String)

    /**
     * Pairs this phone: asks for a code, shows it ([pairing]), and asks every
     * 3 s whether it was approved, for up to 10 minutes. Runs while the connect
     * screen is open: cancelling it (Cancel, or leaving the screen) withdraws
     * the request.
     */
    suspend fun connect() {
        problem = null
        var pending: String? = null
        try {
            tokens.load()?.let { old -> quietly("POST", "/api/desktop/logout", old) }
            val answer = pair()
            pending = answer.token
            pairing = Pairing(answer.code, answer.url)
            repeat(PAIRING_MS / POLL_MS) {
                wait(POLL_MS.toLong())
                val me = try {
                    send("GET", "/api/desktop/me", answer.token)
                } catch (e: UploadFailed) {
                    if (e is ControlCTurnedAway) throw e
                    null // offline for a moment: ask again next time
                }
                when (me?.status) {
                    200 -> {
                        tokens.save(answer.token)
                        pending = null
                        connected = true
                        email = runCatching { (Json.parseToJsonElement(me.body) as? JsonObject)?.get("email")?.jsonPrimitive?.contentOrNull }.getOrNull()
                        return
                    }
                    401, null -> Unit // not approved yet
                    403, 429 -> throw turnedAway(me.status, me.body)
                    else -> Unit // the server's trouble; keep waiting as the desktop app does
                }
            }
            problem = "The code expired. Connect again for a new one."
        } catch (e: UploadFailed) {
            problem = e.message
        } finally {
            pairing = null
            // Approved or not, a request we gave up on is withdrawn.
            pending?.let { token -> withContext(NonCancellable) { quietly("POST", "/api/desktop/logout", token) } }
        }
    }

    private class PairAnswer(val token: String, val code: String, val url: String)

    /** Pairs as "glorp"; if ControlC won't take that, once as what the desktop app sends here, remembered. */
    private suspend fun pair(): PairAnswer {
        val platform = prefs.get(PLATFORM) ?: GLORP
        var answer = send("POST", "/api/desktop/pair", null, json = buildJsonObject { put("platform", platform) }.toString())
        if (platform == GLORP && answer.status in 400..499 && answer.status !in STOP && "platform" in answer.body.lowercase()) {
            answer = send("POST", "/api/desktop/pair", null, json = buildJsonObject { put("platform", fallbackPlatform) }.toString())
            if (answer.status in 200..299) prefs.put(PLATFORM, fallbackPlatform)
        }
        if (answer.status in STOP) throw turnedAway(answer.status, answer.body)
        if (answer.status !in 200..299) throw UploadFailed("ControlC couldn't start connecting (${detail(answer)})")
        val o = runCatching { Json.parseToJsonElement(answer.body) as? JsonObject }.getOrNull()
        val token = o?.string("token")
        val code = o?.string("code")
        val url = o?.string("url")
        if (token == null || !TOKEN.matches(token) || code == null || !CODE.matches(code) || url == null || !url.startsWith("$SITE/desktop/connect?id=")) {
            throw UploadFailed("ControlC's answer wasn't a connection request")
        }
        return PairAnswer(token, code, url)
    }

    /** Disconnects: tells ControlC, and forgets the token whatever it says. */
    suspend fun disconnect() {
        val token = tokens.load()
        try {
            if (token != null) quietly("POST", "/api/desktop/logout", token)
        } finally {
            forget()
        }
    }

    private fun forget() {
        tokens.save(null)
        connected = false
        email = null
    }

    /**
     * Uploads [picture], checked by [check] first: the link, once ControlC
     * has it. Throws [UploadFailed] with what to tell the person.
     */
    suspend fun upload(picture: Stripped, time: ControlCTime, check: NudityCheck, progress: (String, Float?) -> Unit): String {
        val token = tokens.load() ?: run {
            connected = false
            throw UploadFailed("Connect your ControlC account first: Settings, Uploading pictures")
        }
        limitsProblem(picture)?.let { throw UploadFailed(it) }
        progress("Checking the picture as ControlC's app does …", null)
        val passed = when (val result = check.check(picture.bytes, picture.format.mime)) {
            is NudityResult.Passed -> result
            is NudityResult.Flagged -> throw UploadFailed(
                "ControlC doesn't take this picture: its nudity check flagged it. Nothing was uploaded. Pick another host if you want to post it",
                final = true,
            )
            is NudityResult.Unavailable -> throw UploadFailed("Glorp couldn't run ControlC's nudity check (${result.reason}), so nothing was uploaded")
        }
        // The checked bytes are the ones that go, and only they get a checksum.
        if (!passed.bytes.contentEquals(picture.bytes)) throw UploadFailed("The checked picture isn't the one to upload; nothing was uploaded")
        val checksum = passed.scanChecksum()
        val bytes = picture.bytes

        progress("Uploading to ControlC …", 0f)
        val init = send(
            "POST", "/api/media/init", token,
            json = buildJsonObject {
                put("expires", time.seconds)
                putJsonArray("files") {
                    addJsonObject {
                        put("name", "picture.${picture.format.ext}")
                        put("size", bytes.size)
                        put("type", picture.format.mime)
                    }
                }
            }.toString(),
        )
        refuseUnless(init)
        val file = runCatching { ((Json.parseToJsonElement(init.body) as JsonObject)["files"] as JsonArray)[0] as JsonObject }.getOrNull()
        val id = file?.string("id")
        val partSize = file?.get("partSize")?.let { (it as? JsonPrimitive)?.intOrNull }
        val uploadToken = file?.string("deleteToken")
        if (id == null || !ID.matches(id) || partSize == null || partSize <= 0 || uploadToken.isNullOrEmpty() ||
            (bytes.size + partSize - 1L) / partSize > MAX_PARTS
        ) {
            throw UploadFailed("ControlC's answer didn't say where the picture goes")
        }
        var completed = false
        try {
            val parts = ArrayList<JsonElement>()
            var offset = 0
            var n = 1
            while (offset < bytes.size) {
                val end = minOf(offset + partSize, bytes.size)
                val part = send("PUT", "/api/media/$id/part/$n", token, bytes = bytes.copyOfRange(offset, end), uploadToken = uploadToken)
                refuseUnless(part)
                parts += runCatching { Json.parseToJsonElement(part.body) as JsonObject }.getOrNull()
                    ?: throw UploadFailed("ControlC's answer to a part wasn't readable")
                offset = end
                n++
                progress("Uploading to ControlC …", offset.toFloat() / bytes.size)
            }
            val done = send(
                "POST", "/api/media/$id/complete", token,
                json = buildJsonObject {
                    put("parts", JsonArray(parts))
                    put("scanChecksum", checksum)
                }.toString(),
                uploadToken = uploadToken,
            )
            refuseUnless(done)
            completed = true
            val path = runCatching { (Json.parseToJsonElement(done.body) as JsonObject).string("url") }.getOrNull()
            if (path == null || !LINK_PATH.matches(path)) throw UploadFailed("ControlC gave back something that isn't one of its links")
            progress("ControlC is checking the picture …", null)
            moderated(id, token)
            return SITE + path
        } catch (e: Exception) {
            // Taken away again, as the desktop app does, unless ControlC turned Glorp away.
            if (!completed && e !is ControlCTurnedAway) withContext(NonCancellable) { quietly("DELETE", "/api/desktop/files/$id", token) }
            throw e
        }
    }

    /** Asks twice, 3 s apart, whether ControlC's own check kept the picture; still checking after that, the link goes. */
    private suspend fun moderated(id: String, token: String) {
        repeat(STATUS_CHECKS) {
            wait(POLL_MS.toLong())
            val r = try {
                send("GET", "/api/media/status/$id", token)
            } catch (e: ControlCTurnedAway) {
                throw e
            } catch (e: UploadFailed) {
                return
            }
            if (r.status == 404) throw UploadFailed(REJECTED, final = true)
            refuseUnless(r)
            when (runCatching { (Json.parseToJsonElement(r.body) as JsonObject).string("status") }.getOrNull()) {
                "approved" -> return
                "rejected" -> throw UploadFailed(REJECTED, final = true)
            }
        }
    }

    class Answer(val status: Int, val body: String)

    private suspend fun send(
        method: String,
        path: String,
        token: String?,
        json: String? = null,
        bytes: ByteArray? = null,
        uploadToken: String? = null,
    ): Answer = try {
        val response = http.request(SITE + path) {
            this.method = HttpMethod.parse(method)
            header(HttpHeaders.UserAgent, userAgent)
            header("X-Client", client)
            if (token != null) header(HttpHeaders.Authorization, "Bearer $token")
            if (uploadToken != null) header("X-Upload-Token", uploadToken)
            when {
                json != null -> { contentType(ContentType.Application.Json); setBody(json) }
                bytes != null -> { contentType(ContentType.Application.OctetStream); setBody(bytes) }
            }
        }
        Answer(response.status.value, response.bodyAsText())
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        throw UploadFailed("Couldn't reach ControlC. Check your connection and try again")
    }

    /** A request whose answer doesn't matter (withdrawing, disconnecting, cleaning up). */
    private suspend fun quietly(method: String, path: String, token: String) {
        runCatching { send(method, path, token) }
    }

    private fun refuseUnless(a: Answer) {
        if (a.status in 200..299) return
        if (a.status in STOP) throw turnedAway(a.status, a.body)
        throw UploadFailed("ControlC didn't take it (${detail(a)})")
    }

    private fun turnedAway(status: Int, body: String): ControlCTurnedAway {
        if (status == 401) forget()
        return ControlCTurnedAway(status, errorOf(body))
    }

    private fun detail(a: Answer) = "HTTP ${a.status}" + (errorOf(a.body)?.let { ": $it" } ?: "")

    companion object {
        /**
         * Off until ControlC's owner agrees: its terms (§15) want his consent before
         * any software uses the site, and the browser was refused. Shown, not offered.
         */
        const val OPEN = false
        const val CLOSED_NOTE = "ControlC doesn't allow Glorp yet"
        const val SITE = "https://controlc.com"
        const val TERMS = "https://controlc.com/terms"
        const val POLL_MS = 3_000
        const val PAIRING_MS = 600_000
        const val STATUS_CHECKS = 2
        const val MAX_PARTS = 10_000
        const val GLORP = "glorp"
        const val PLATFORM = "controlc-platform"
        val STOP = setOf(401, 403, 429)
        private val TOKEN = Regex("^[a-f0-9]{64}$")
        private val CODE = Regex("^[A-Z0-9-]{4,12}$")
        private val ID = Regex("^[A-Za-z0-9]{7}$")
        private val LINK_PATH = Regex("^/[iv]/[A-Za-z0-9]{7}$")
        const val REJECTED = "ControlC's own check rejected the picture and removed it, so there's no link to post"

        /** The server's `error`, short and on one line. */
        internal fun errorOf(body: String): String? = runCatching {
            (Json.parseToJsonElement(body) as? JsonObject)?.string("error")
        }.getOrNull()?.replace(Regex("\\s+"), " ")?.trim()?.take(120)?.ifEmpty { null }

        /** What ControlC's desktop app refuses before uploading: its size and dimension limits. */
        fun limitsProblem(picture: Stripped): String? {
            val gif = picture.format == PictureFormat.Gif
            val pixels = picture.width.toLong() * picture.height
            return when {
                picture.bytes.size > MAX_UPLOAD -> tooBig(picture.bytes.size.toLong())
                picture.width < 8 || picture.height < 8 -> "ControlC takes pictures of at least 8×8 pixels"
                picture.width > 12_000 || picture.height > 12_000 -> "ControlC takes pictures of up to 12000 pixels a side"
                pixels > if (gif) 16_777_216L else 40_000_000L -> "ControlC takes pictures of up to ${if (gif) "16.7" else "40"} million pixels"
                else -> null
            }
        }
    }
}

private fun JsonObject.string(key: String): String? = (this[key] as? JsonPrimitive)?.takeIf { it.isString }?.content

/** ControlC answered 401, 403 or 429: Glorp stops there and doesn't try again by itself. */
class ControlCTurnedAway(val status: Int, detail: String?) : UploadFailed(
    "ControlC turned Glorp away (HTTP $status${detail?.let { ": $it" } ?: ""})" +
        when (status) {
            401 -> ". The connection was ended; connect again in Settings"
            429 -> ". Wait a while before trying again"
            else -> ""
        },
)

/** How long ControlC keeps a picture: the values its desktop app offers. */
enum class ControlCTime(val seconds: Int, val label: String) {
    FiveMinutes(300, "5 minutes"),
    Hour(3600, "1 hour"),
    ThreeHours(10800, "3 hours"),
    SixHours(21600, "6 hours"),
    HalfDay(43200, "12 hours"),
    Day(86400, "1 day"),
    TwoDays(172800, "2 days"),
    ;

    companion object {
        /** The shortest that's at least an hour, as Litterbox's 1 hour. */
        val default = Hour
    }
}

/** What ControlC's desktop app would pair as on this platform ("linux" on Android). */
expect val controlcPlatform: String
