package io.github.strawwaffle.glorp.site

import io.github.strawwaffle.glorp.chat.BannedPhrase
import io.github.strawwaffle.glorp.chat.ChatSocket
import io.github.strawwaffle.glorp.chat.ModWatch
import io.github.strawwaffle.glorp.chat.Mutelinks
import io.github.strawwaffle.glorp.chat.Nuke
import io.github.strawwaffle.glorp.chat.chatJson
import io.ktor.client.HttpClient
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpHeaders
import io.ktor.http.isSuccess
import kotlinx.coroutines.delay
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlin.time.Duration.Companion.seconds

/**
 * Nukes, mutelinks and banned phrases. Nukes and mutelinks come from
 * StrawWaffle's chat archive through the Glorp API ([api], server/), which
 * reads the chat bot's own answers: one small request every 30 seconds while
 * chat is open. Banned phrases, and nukes and mutelinks whenever the Glorp
 * API doesn't answer, come from vyneer.me, the service behind the d.gg
 * utilities userscript: a request for its lists' timestamps, and a list again
 * only when its timestamp moves. With the Glorp API answering, vyneer.me is
 * asked every 5 minutes, for phrases only.
 */
class VyneerTools(private val client: HttpClient) {
    /** The Glorp API; null asks vyneer.me for everything. */
    var api: String? = null

    private var stamps = emptyMap<String, Long>()
    private var vyneerAt = 0L

    /** Keeps [watch] up to date until cancelled. */
    suspend fun run(watch: ModWatch) {
        if (io.github.strawwaffle.glorp.chat.DevDemo.standIn) {
            watch.nukes = io.github.strawwaffle.glorp.chat.DevDemo.nukes.orEmpty()
            watch.mutelinks = io.github.strawwaffle.glorp.chat.DevDemo.mutelinks
            kotlinx.coroutines.awaitCancellation()
        }
        while (true) {
            val archive = api?.let { fetch("${it.trimEnd('/')}/modstate") }?.let(::readModstate)
            if (archive != null) {
                watch.nukes = archive.first
                watch.mutelinks = archive.second
            }
            val now = kotlin.time.Clock.System.now().toEpochMilliseconds()
            if (archive == null || now - vyneerAt >= 5 * 60_000) {
                vyneerAt = now
                val moved = fetch("$VYNEER/nmptimestamps")?.let(::readStamps)
                if (moved != null) {
                    if (archive == null) {
                        if (moved["nukes"] != stamps["nukes"]) fetch("$VYNEER/nukes?ts=1")?.let(::readNukes)?.let { watch.nukes = it }
                        if (moved["mutelinks"] != stamps["mutelinks"]) fetch("$VYNEER/mutelinks?ts=1")?.let(::readMutelinks)?.let { watch.mutelinks = it }
                    }
                    if (moved["phrases"] != stamps["phrases"]) fetch("$VYNEER/phrases?ts=1")?.let(::readPhrases)?.let { watch.phrases = it }
                    // With the archive answering, vyneer's nuke and mutelinks stamps aren't kept, so a
                    // fallback later fetches those lists afresh.
                    stamps = if (archive == null) moved else mapOf("phrases" to (moved["phrases"] ?: 0L))
                }
            }
            delay(30.seconds)
        }
    }

    private suspend fun fetch(url: String): JsonElement? = try {
        val response = client.get(url) { header(HttpHeaders.UserAgent, ChatSocket.USER_AGENT) }
        if (response.status.isSuccess()) chatJson.parseToJsonElement(response.bodyAsText()) else null
    } catch (e: kotlinx.coroutines.CancellationException) {
        throw e
    } catch (_: Exception) {
        null
    }

    private companion object {
        const val VYNEER = "https://vyneer.me/tools"
    }
}

private fun JsonElement?.str() = (this as? JsonPrimitive)?.contentOrNull

private fun entries(body: JsonElement): List<JsonObject>? =
    ((body as? JsonObject)?.get("data") as? JsonArray)?.mapNotNull { it as? JsonObject }

internal fun readStamps(body: JsonElement): Map<String, Long>? =
    (body as? JsonObject)?.mapNotNull { (key, value) -> value.str()?.toLongOrNull()?.let { key to it } }?.toMap()

internal fun readNukes(body: JsonElement): List<Nuke>? = entries(body)?.mapNotNull { e ->
    val word = e["word"].str() ?: return@mapNotNull null
    Nuke(word, e["type"].str() ?: "mute", e["duration"].str() ?: "")
}

internal fun readPhrases(body: JsonElement): List<BannedPhrase>? = entries(body)?.mapNotNull { e ->
    val phrase = e["phrase"].str()?.takeIf { it.isNotBlank() } ?: return@mapNotNull null
    BannedPhrase(phrase, e["type"].str() ?: "mute", e["duration"].str() ?: "")
}

/** The newest entry says how mutelinks stands; none means off. */
internal fun readMutelinks(body: JsonElement): Mutelinks? = entries(body)?.let { list ->
    val e = list.firstOrNull() ?: return@let Mutelinks("off", null, "")
    Mutelinks(e["status"].str() ?: "off", e["user"].str(), e["duration"].str() ?: "")
}

/**
 * The Glorp API's `/modstate`: `{"nukes":[{"word","type","duration",...}],"mutelinks":{"status","user","duration"}|null,"stale"}`.
 * Null when it doesn't read, or when the archive says its chat is stale (then vyneer.me is asked).
 */
internal fun readModstate(body: JsonElement): Pair<List<Nuke>, Mutelinks>? {
    val o = body as? JsonObject ?: return null
    if ((o["stale"] as? JsonPrimitive)?.contentOrNull == "true") return null
    val nukes = (o["nukes"] as? JsonArray ?: return null).mapNotNull { e ->
        val n = e as? JsonObject ?: return@mapNotNull null
        val word = n["word"].str()?.takeIf { it.isNotBlank() } ?: return@mapNotNull null
        Nuke(word, n["type"].str() ?: "mute", n["duration"].str() ?: "")
    }
    val m = o["mutelinks"] as? JsonObject
    val mutelinks = if (m == null) Mutelinks("off", null, "") else Mutelinks(m["status"].str() ?: "off", m["user"].str(), m["duration"].str() ?: "")
    return nukes to mutelinks
}
