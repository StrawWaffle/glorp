package io.github.strawwaffle.glorp.community

import io.github.strawwaffle.glorp.diag.AppLog
import io.github.strawwaffle.glorp.chat.ChatSocket
import io.ktor.client.HttpClient
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.contentType
import io.ktor.http.isSuccess
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import kotlin.io.encoding.Base64
import kotlin.time.Instant

/** What the search screen asks rustlesearch for; a fake stands in for it in tests. */
interface RustleSource {
    /** One page (up to [RustleApi.PAGE] messages, newest first) of [query], continuing after [searchAfter] when given. */
    suspend fun search(query: RustleQuery, searchAfter: Long? = null): RustleReply<List<LogMessage>>

    /** The lines logged around [message]. */
    suspend fun surrounds(message: LogMessage): RustleReply<Surrounds>

    /** The channels rustlesearch logs. */
    suspend fun channels(): RustleReply<List<String>>
}

/**
 * rustlesearch.dev's API: chat log search, the lines around a message, and
 * the channels it logs. Since December 2026 it is GraphQL (`POST /graphql`;
 * the old `/anon/search` and the rest answer 404). Anonymous use was limited per address
 * (200 requests a day, said in a `Ratelimit` header); the GraphQL replies
 * carry no such header, so [Quota] is read only if it comes back.
 */
class RustleApi(private val http: HttpClient, private val base: String = BASE) : RustleSource {

    override suspend fun search(query: RustleQuery, searchAfter: Long?): RustleReply<List<LogMessage>> =
        call(SEARCH, buildJsonObject {
            putJsonObject("input") {
                put("channel", query.channel)
                if (query.username.isNotBlank()) put("username", query.username.trim())
                if (query.text.isNotBlank()) put("text", query.text.trim())
                query.startDate?.let { put("startDate", it) }
                query.endDate?.let { put("endDate", it) }
                searchAfter?.let { put("after", cursorBefore(it, query.channel)) }
            }
        }, ::parseSearch)

    override suspend fun surrounds(message: LogMessage): RustleReply<Surrounds> =
        call(SURROUNDS, buildJsonObject {
            put("channel", message.channel)
            put("username", message.username)
            put("datetime", message.ts)
        }, ::parseSurrounds)

    /** Asked once per run of the app. */
    override suspend fun channels(): RustleReply<List<String>> {
        cachedChannels?.let { return RustleReply.Ok(it, null) }
        val reply = call(CHANNELS, null, ::parseChannels)
        if (reply is RustleReply.Ok && reply.value.isNotEmpty()) cachedChannels = reply.value
        return reply
    }

    private suspend fun <T> call(query: String, variables: JsonObject?, parse: (String) -> T): RustleReply<T> = try {
        val response = http.post("$base/graphql") {
            header(HttpHeaders.UserAgent, ChatSocket.USER_AGENT)
            contentType(ContentType.Application.Json)
            setBody(buildJsonObject {
                put("query", query)
                variables?.let { put("variables", it) }
            }.toString())
        }
        val quota = parseQuota(response.headers["Ratelimit"])
        val body = response.bodyAsText()
        val error = errorOf(body)
        when {
            response.status.value == 429 -> RustleReply.Limited(quota)
            response.status.isSuccess() && error == null -> RustleReply.Ok(parse(body), quota)
            else -> RustleReply.Failed(error ?: "rustlesearch.dev answered ${response.status.value}", quota)
        }
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        AppLog.note("rustlesearch", "${query.substringBefore('(').trim()} failed", e)
        RustleReply.Failed("Couldn't reach rustlesearch.dev", null)
    }

    companion object {
        const val BASE = "https://api-v2.rustlesearch.dev"
        const val SITE = "https://rustlesearch.dev/"

        private const val SEARCH = "query Search(\$input: SearchInput!) { search(input: \$input) { nextCursor messages { channel text ts username } } }"
        private const val SURROUNDS = "query Surrounds(\$channel: String!, \$username: String!, \$datetime: DateTime!) " +
            "{ surrounds(channel: \$channel, username: \$username, datetime: \$datetime) { lines matched } }"
        private const val CHANNELS = "query Channels { channels }"

        /** Messages per page; a shorter page is the last. */
        const val PAGE = 100

        private var cachedChannels: List<String>? = null
    }
}

/** What to search for. Dates are `YYYY-MM-DD`, in UTC. */
data class RustleQuery(
    val username: String = "",
    val text: String = "",
    val channel: String = "Destinygg",
    val startDate: String? = null,
    val endDate: String? = null,
)

sealed interface RustleReply<out T> {
    val quota: Quota?

    data class Ok<T>(val value: T, override val quota: Quota?) : RustleReply<T>
    data class Failed(val message: String, override val quota: Quota?) : RustleReply<Nothing>

    /** Out of requests until [quota]'s reset. */
    data class Limited(override val quota: Quota?) : RustleReply<Nothing>
}

/** The `Ratelimit` header: `limit=200, remaining=190, reset=38705` (seconds until it refills). */
data class Quota(val limit: Int, val remaining: Int, val resetSeconds: Long)

@Serializable
data class LogMessage(
    val channel: String,
    val text: String,
    /** ISO time, as the API wrote it; surrounds wants it back unchanged. */
    val ts: String,
    val username: String,
    /** The message's time in epoch milliseconds; the search continues from just before it. */
    val searchAfter: Long,
) {
    val at: Long get() = searchAfter
}

/** A logged line: `[2026-11-18 22:46:56.801 UTC] nick: text`. */
data class LogLine(val at: Long, val nick: String, val text: String)

data class Surrounds(val lines: List<LogLine>, val matched: Int?)

private val json = Json { ignoreUnknownKeys = true }

@Serializable
private class Reply<T>(val data: T? = null)

@Serializable
private class SearchData(val search: SearchPage? = null)

@Serializable
private class SearchPage(val messages: List<Logged> = emptyList())

@Serializable
private class Logged(val channel: String = "Destinygg", val text: String = "", val ts: String, val username: String)

@Serializable
private class SurroundsData(val surrounds: SurroundsPage? = null)

@Serializable
private class SurroundsPage(val lines: List<String> = emptyList(), val matched: String? = null)

@Serializable
private class ChannelsData(val channels: List<String> = emptyList())

internal fun parseSearch(body: String): List<LogMessage> =
    json.decodeFromString<Reply<SearchData>>(body).data?.search?.messages.orEmpty().mapNotNull { m ->
        val at = runCatching { Instant.parse(m.ts).toEpochMilliseconds() }.getOrNull() ?: return@mapNotNull null
        LogMessage(m.channel, m.text, m.ts, m.username, at)
    }

internal fun parseChannels(body: String): List<String> =
    json.decodeFromString<Reply<ChannelsData>>(body).data?.channels.orEmpty()

internal fun parseSurrounds(body: String): Surrounds {
    val data = json.decodeFromString<Reply<SurroundsData>>(body).data?.surrounds ?: return Surrounds(emptyList(), null)
    var matched: Int? = null
    val lines = ArrayList<LogLine>(data.lines.size)
    for (raw in data.lines) {
        val line = parseLogLine(raw) ?: continue
        if (matched == null && raw == data.matched) matched = lines.size
        lines += line
    }
    return Surrounds(lines, matched)
}

/** The first GraphQL error's message, or the old API's `error`; null when the reply has neither (or isn't JSON). */
internal fun errorOf(body: String): String? = runCatching {
    val o = json.parseToJsonElement(body).jsonObject
    ((o["errors"] as? JsonArray)?.firstOrNull() as? JsonObject)?.get("message")?.let { (it as? JsonPrimitive)?.contentOrNull }
        ?: (o["error"] as? JsonPrimitive)?.contentOrNull
}.getOrNull()

/**
 * A search cursor for the messages strictly before [ms], as the old API's
 * `search_after` was. The site's `nextCursor` is base64url of
 * `[epoch ms, channel, username]`, and a cursor includes the messages at its
 * own millisecond, so this one starts a millisecond earlier.
 */
internal fun cursorBefore(ms: Long, channel: String): String {
    val raw = JsonArray(listOf(JsonPrimitive(ms - 1), JsonPrimitive(channel), JsonPrimitive(""))).toString()
    return Base64.UrlSafe.withPadding(Base64.PaddingOption.ABSENT).encode(raw.encodeToByteArray())
}

private val logLine = Regex("""(?s)^\[(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d(?:\.\d+)?) UTC] ([^:]+): ?(.*)$""")

internal fun parseLogLine(line: String): LogLine? {
    val m = logLine.find(line) ?: return null
    val (date, time, nick, text) = m.destructured
    val at = runCatching { Instant.parse("${date}T${time}Z").toEpochMilliseconds() }.getOrDefault(0L)
    return LogLine(at, nick, text)
}

internal fun parseQuota(header: String?): Quota? {
    header ?: return null
    val fields = header.split(',').mapNotNull { part ->
        val (k, v) = part.split('=', limit = 2).takeIf { it.size == 2 } ?: return@mapNotNull null
        k.trim() to v.trim()
    }.toMap()
    val remaining = fields["remaining"]?.toIntOrNull() ?: return null
    return Quota(fields["limit"]?.toIntOrNull() ?: 0, remaining, fields["reset"]?.toLongOrNull() ?: 0L)
}
