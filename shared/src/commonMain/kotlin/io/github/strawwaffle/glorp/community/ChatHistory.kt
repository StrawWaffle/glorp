package io.github.strawwaffle.glorp.community

import io.github.strawwaffle.glorp.chat.ChatSocket
import io.github.strawwaffle.glorp.chat.DevDemo
import io.github.strawwaffle.glorp.chat.chatJson
import io.github.strawwaffle.glorp.diag.AppLog
import io.ktor.client.HttpClient
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpHeaders
import io.ktor.http.URLBuilder
import io.ktor.http.isSuccess
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.longOrNull
import kotlin.time.Clock

/** A logged chat message, from StrawWaffle's chat archive or polecat.me. */
data class ChatLogLine(val id: Long, val at: Long, val nick: String, val flairs: List<String>, val text: String) {
    fun logLine() = LogLine(at, nick, text)
}

/** A page of mentions, newest first, and whether there are no older ones to ask for. */
data class MentionsPage(val lines: List<ChatLogLine>, val ended: Boolean)

/**
 * Where logged chat comes from. A list (one name's mentions, one
 * conversation) keeps whichever answered its first page, because their
 * cursors don't mean the same thing.
 */
interface ChatHistory {
    /** As the screens credit it: "From …"; null for Glorp's own archive, which needs no credit. */
    val credit: String?

    /** The mentions of [nick] older than those [loaded] (newest first); null when it didn't answer. */
    suspend fun mentions(nick: String, loaded: List<ChatLogLine>): MentionsPage?

    /** Chat from [from] to [to] (null for now), oldest first, after [after]; null when it didn't answer. */
    suspend fun convo(users: List<String>, from: Long, to: Long?, after: Long?): ConvoPage?

    /** The cursor that carries on after [line]. */
    fun after(line: ChatLogLine): Long
}

/** The Glorp API first (StrawWaffle's chat archive), polecat.me when it can't answer. */
class ChatHistories(val glorp: GlorpChat?, val polecat: Polecat) {
    val all: List<ChatHistory> get() = listOfNotNull(glorp, polecat)

    /** The first of [order] that answers [ask], with its answer; null when none does. */
    suspend fun <T : Any> first(order: List<ChatHistory> = all, ask: suspend (ChatHistory) -> T?): Pair<ChatHistory, T>? {
        for (source in order) ask(source)?.let { return source to it }
        return null
    }
}

/**
 * StrawWaffle's chat archive, through the Glorp API ([base], server/): every
 * destiny.gg message since 2013-12-30 for conversations, and the last ~35
 * days for mentions. No sign-in; the API allows 60 requests a minute.
 */
class GlorpChat(private val client: HttpClient, private val base: String) : ChatHistory {
    override val credit: String? = null

    /** How far back mentions go (epoch ms), once a page has said; null before. */
    var windowFrom: Long? = null
        private set

    override suspend fun mentions(nick: String, loaded: List<ChatLogLine>): MentionsPage? {
        val before = loaded.lastOrNull()?.at ?: (Clock.System.now().toEpochMilliseconds() + 60_000)
        val body = get("/mentions", "nick" to nick, "before" to before.toString()) ?: return null
        val (lines, from) = parseGlorpMentions(body) ?: return null
        from?.let { windowFrom = it }
        return MentionsPage(lines.reversed(), lines.size < PAGE)
    }

    override suspend fun convo(users: List<String>, from: Long, to: Long?, after: Long?): ConvoPage? {
        val params = buildList {
            add("from" to from.toString())
            if (to != null) add("to" to to.toString())
            if (users.isNotEmpty()) add("users" to users.joinToString(","))
            if (after != null) add("after" to after.toString())
        }
        return get("/convo", *params.toTypedArray())?.let(::parseGlorpConvo)
    }

    // The API's cursor is a time: pages never split a millisecond.
    override fun after(line: ChatLogLine) = line.at

    private suspend fun get(path: String, vararg params: Pair<String, String>): String? {
        val url = URLBuilder(base.trimEnd('/') + path).apply { params.forEach { (k, v) -> parameters.append(k, v) } }.buildString()
        DevDemo.answer(url)?.let { return it }
        return try {
            val response = client.get(url) { header(HttpHeaders.UserAgent, ChatSocket.USER_AGENT) }
            if (response.status.isSuccess()) response.bodyAsText() else null
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            AppLog.note("glorp-chat", "$path failed", e)
            null
        }
    }

    companion object {
        const val PAGE = 50

        /** The archive's first day (30 December 2013, UTC): conversations can start here. */
        const val LOGS_START = 1_388_361_600_000L
    }
}

/** `{mentions: [{id, nick, text, at, flairs}] oldest first, windowFrom}`. */
internal fun parseGlorpMentions(body: String): Pair<List<ChatLogLine>, Long?>? = runCatching {
    val o = chatJson.parseToJsonElement(body) as JsonObject
    glorpLines(o["mentions"] as? JsonArray ?: JsonArray(emptyList())) to (o["windowFrom"] as? JsonPrimitive)?.longOrNull?.takeIf { it > 0 }
}.getOrNull()

/** `{messages: [...as mentions], next}`. */
internal fun parseGlorpConvo(body: String): ConvoPage? = runCatching {
    val o = chatJson.parseToJsonElement(body) as JsonObject
    ConvoPage(glorpLines(o["messages"] as? JsonArray ?: JsonArray(emptyList())), (o["next"] as? JsonPrimitive)?.longOrNull)
}.getOrNull()

private fun glorpLines(array: JsonArray): List<ChatLogLine> =
    array.mapNotNull { item ->
        val o = item as? JsonObject ?: return@mapNotNull null
        ChatLogLine(
            id = (o["id"] as? JsonPrimitive)?.longOrNull ?: 0L,
            at = (o["at"] as? JsonPrimitive)?.longOrNull ?: return@mapNotNull null,
            nick = (o["nick"] as? JsonPrimitive)?.contentOrNull ?: return@mapNotNull null,
            flairs = (o["flairs"] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.contentOrNull }.orEmpty(),
            text = (o["text"] as? JsonPrimitive)?.contentOrNull.orEmpty(),
        )
    }
