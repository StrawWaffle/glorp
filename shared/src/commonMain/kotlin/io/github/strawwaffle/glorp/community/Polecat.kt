package io.github.strawwaffle.glorp.community

import io.github.strawwaffle.glorp.chat.ChatSocket
import io.github.strawwaffle.glorp.chat.chatJson
import io.github.strawwaffle.glorp.diag.AppLog
import io.ktor.client.HttpClient
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.parameter
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.encodeURLPathPart
import io.ktor.http.isSuccess
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.longOrNull
import kotlin.time.Clock

/**
 * polecat.me's chat logger: every destiny.gg message naming someone, back to
 * December 2025, with no sign-in. It allows 60 requests a minute and says so
 * in `RateLimit-*` headers; when it's used up (or answers 429) nothing more
 * is asked of it until it says it has refilled. The fallback for when the
 * Glorp API (StrawWaffle's chat archive, [GlorpChat]) doesn't answer.
 */
class Polecat(private val client: HttpClient) : ChatHistory {
    override val credit = "polecat.me's chat logs"

    override suspend fun mentions(nick: String, loaded: List<ChatLogLine>): MentionsPage? =
        mentions(nick, PAGE, loaded.size)?.let { MentionsPage(it, it.size < PAGE) }

    // polecat's cursor is its message id.
    override fun after(line: ChatLogLine) = line.id

    /** A page of mentions of [nick], newest first; null when polecat can't be asked or didn't answer. */
    suspend fun mentions(nick: String, size: Int = PAGE, offset: Int = 0): List<ChatLogLine>? {
        io.github.strawwaffle.glorp.chat.DevDemo.answer("$BASE/api/mentions/$nick")?.let { return if (offset > 0) emptyList() else parsePolecat(it)?.sortedByDescending { l -> l.at } }
        if (Clock.System.now().toEpochMilliseconds() < resting) return null
        return try {
            val response = client.get("$BASE/api/mentions/${nick.encodeURLPathPart()}") {
                header(HttpHeaders.UserAgent, ChatSocket.USER_AGENT)
                parameter("size", size)
                parameter("offset", offset)
            }
            heed(response)
            if (!response.status.isSuccess()) null
            else parsePolecat(response.bodyAsText())?.sortedByDescending { it.at }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            AppLog.note("polecat", "request failed", e)
            null
        }
    }

    /**
     * Chat between [from] and [to] (epoch ms; null for now), oldest first, for
     * everyone or only [users], a page of [size] after [afterId]; null when
     * polecat can't be asked or didn't answer.
     */
    override suspend fun convo(users: List<String>, from: Long, to: Long?, after: Long?): ConvoPage? = convo(users, from, to, after, CONVO_PAGE)

    suspend fun convo(users: List<String>, from: Long, to: Long?, afterId: Long?, size: Int): ConvoPage? {
        io.github.strawwaffle.glorp.chat.DevDemo.answer("$BASE/api/convo_range?users=${users.joinToString(",")}")?.let { return if (afterId != null) ConvoPage(emptyList(), null) else parseConvo(it) }
        if (Clock.System.now().toEpochMilliseconds() < resting) return null
        return try {
            val response = client.get("$BASE/api/convo_range") {
                header(HttpHeaders.UserAgent, ChatSocket.USER_AGENT)
                parameter("from", polecatTime(from))
                if (to != null) parameter("to", polecatTime(to))
                parameter("size", size)
                if (users.isNotEmpty()) parameter("users", users.joinToString(","))
                if (afterId != null) parameter("after_id", afterId)
            }
            heed(response)
            if (!response.status.isSuccess()) null else parseConvo(response.bodyAsText())
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            AppLog.note("polecat", "convo failed", e)
            null
        }
    }

    /** Stops asking until polecat's limit refills, when it says it's used up. */
    private fun heed(response: HttpResponse) {
        val remaining = response.headers["RateLimit-Remaining"]?.toIntOrNull()
        val limited = response.status == HttpStatusCode.TooManyRequests || remaining == 0
        if (!limited) return
        val seconds = response.headers[HttpHeaders.RetryAfter]?.toLongOrNull()
            ?: response.headers["RateLimit-Reset"]?.toLongOrNull()
            ?: 60L
        resting = Clock.System.now().toEpochMilliseconds() + seconds.coerceIn(1, 3600) * 1000
    }

    companion object {
        const val BASE = "https://polecat.me"
        const val PAGE = 50
        const val CONVO_PAGE = 200

        /** polecat's logs start here (1 December 2025, UTC); before it, rustlesearch.dev. */
        const val LOGS_START = 1_764_547_200_000L

        /** Until when not to ask (epoch ms): shared by everything in the app that asks. */
        @kotlin.concurrent.Volatile
        private var resting = 0L
    }
}

/** A polecat.me mentions page: whose (the first of `usernames`, or `username`) and the message it points at, if any. */
data class PolecatLink(val nick: String, val message: Long?)

/** `https://polecat.me/mentions?usernames=a,b&message=123`, or null for any other address. */
fun polecatLinkOf(link: String): PolecatLink? {
    val url = runCatching { io.ktor.http.Url(link.trim()) }.getOrNull() ?: return null
    if (url.host.lowercase().removePrefix("www.") != "polecat.me" || url.encodedPath.trimEnd('/') != "/mentions") return null
    val p = url.parameters
    val nick = (p["usernames"] ?: p["username"])?.split(',')?.firstOrNull()?.trim()?.takeIf { it.isNotEmpty() } ?: return null
    return PolecatLink(nick, p["message"]?.toLongOrNull())
}

/** A page of a conversation, oldest first, and the id to ask after for the next (null at the end). */
data class ConvoPage(val lines: List<ChatLogLine>, val next: Long?)

/** `{messages: [...as mentions], next_after_id}`. */
internal fun parseConvo(body: String): ConvoPage? = runCatching {
    val o = chatJson.parseToJsonElement(body) as JsonObject
    ConvoPage(
        lines = polecatLines(o["messages"] as? JsonArray ?: JsonArray(emptyList())),
        next = (o["next_after_id"] as? JsonPrimitive)?.longOrNull,
    )
}.getOrNull()

/** `2026-12-05T14:30Z` (seconds only when there are some), as polecat's convo takes times. */
internal fun polecatTime(at: Long): String {
    val iso = kotlin.time.Instant.fromEpochMilliseconds(at / 1000 * 1000).toString() // 2026-12-05T14:30:00Z
    val minute = iso.substring(0, 16)
    val seconds = iso.substring(17, 19)
    return if (seconds == "00") "${minute}Z" else "$minute:${seconds}Z"
}

/** `[{id, date (ms), nick, flairs ("a,b"), text}]`. */
internal fun parsePolecat(body: String): List<ChatLogLine>? = runCatching {
    polecatLines(chatJson.parseToJsonElement(body) as JsonArray)
}.getOrNull()

private fun polecatLines(array: JsonArray): List<ChatLogLine> =
    array.mapNotNull { item ->
        val o = item as? JsonObject ?: return@mapNotNull null
        ChatLogLine(
            id = (o["id"] as? JsonPrimitive)?.longOrNull ?: 0L,
            at = (o["date"] as? JsonPrimitive)?.longOrNull ?: return@mapNotNull null,
            nick = (o["nick"] as? JsonPrimitive)?.contentOrNull ?: return@mapNotNull null,
            flairs = (o["flairs"] as? JsonPrimitive)?.contentOrNull.orEmpty().split(',').filter { it.isNotBlank() },
            text = (o["text"] as? JsonPrimitive)?.contentOrNull.orEmpty(),
        )
    }
