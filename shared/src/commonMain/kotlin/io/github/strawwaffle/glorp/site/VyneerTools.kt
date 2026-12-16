package io.github.strawwaffle.glorp.site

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
 * Nukes and mutelinks. They come from StrawWaffle's chat archive through the
 * Glorp API ([api], server/), which reads the chat bot's own answers: one
 * small request every 30 seconds while chat is open. When the Glorp API
 * doesn't answer, or says its chat is stale, vyneer.me is asked instead, the
 * service behind the d.gg utilities userscript: a request for its lists'
 * timestamps, and a list again only when its timestamp moves.
 *
 * Banned phrases aren't fetched: destiny.gg's chat server keeps them and
 * tells only moderators, and vyneer.me's list stopped changing in June 2026.
 */
class VyneerTools(private val client: HttpClient) {
    /** The Glorp API; null asks vyneer.me for everything. */
    var api: String? = null

    private var stamps = emptyMap<String, Long>()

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
                // A fallback later fetches vyneer's lists afresh.
                stamps = emptyMap()
            } else {
                val moved = fetch("$VYNEER/nmptimestamps")?.let(::readStamps)
                if (moved != null) {
                    if (moved["nukes"] != stamps["nukes"]) fetch("$VYNEER/nukes?ts=1")?.let(::readNukes)?.let { watch.nukes = it }
                    if (moved["mutelinks"] != stamps["mutelinks"]) fetch("$VYNEER/mutelinks?ts=1")?.let(::readMutelinks)?.let { watch.mutelinks = it }
                    stamps = moved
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
