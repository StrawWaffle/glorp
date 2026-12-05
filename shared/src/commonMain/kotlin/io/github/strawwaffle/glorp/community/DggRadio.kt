package io.github.strawwaffle.glorp.community

import io.github.strawwaffle.glorp.chat.ChatSocket
import io.github.strawwaffle.glorp.chat.chatJson
import io.github.strawwaffle.glorp.diag.AppLog
import io.github.strawwaffle.glorp.site.Embed
import io.ktor.client.HttpClient
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpHeaders
import io.ktor.http.isSuccess
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlin.time.Clock
import kotlin.time.Instant

/**
 * DGG Radio (strawwaffle.dev/dgg-radio) while a stream it plays on is
 * playing here: each station says which channel it streams to
 * (`streamChannel` in `GET /api/stations`, set by its admin), so playing
 * that channel (kick/dggjams for the main station) shows the station's track
 * on the lock screen. Nothing is asked otherwise.
 *
 * While following: the station's revision every [POLL_MS] (one indexed read
 * on the station's side, as its docs ask clients to poll), the station
 * itself only when that moves. A new track is shown when it reaches the
 * listener: its start, plus the restream's lag and how far behind live the
 * player is held, both estimated.
 */
class DggRadio(private val http: HttpClient, private val scope: CoroutineScope, private val api: String = API) {
    data class Track(val title: String, val artist: String, val requestedBy: String?, val artworkUrl: String?, val station: String)

    private class Station(val slug: String, val name: String, val platform: String, val channel: String)

    private val _track = MutableStateFlow<Track?>(null)
    /** The station's track as the listener hears it, or null when the stream playing isn't a station's, or it's off air. */
    val track: StateFlow<Track?> = _track

    private var following: String? = null
    private var job: Job? = null
    private var stations: List<Station>? = null
    private var stationsAt = 0L

    /** Follows the station that streams to [embed], if one does; null stops. [behindMs]: how far behind live the player is held. */
    fun follow(embed: Embed?, behindMs: Long) {
        val key = embed?.let { "${it.key.lowercase()}@$behindMs" }
        if (key == following) return
        following = key
        job?.cancel()
        _track.value = null
        if (embed == null) return
        job = scope.launch { run(embed, behindMs) }
    }

    private suspend fun run(embed: Embed, behindMs: Long) {
        val station = stationFor(embed) ?: return
        AppLog.note("radio", "${embed.key} carries ${station.name}: following its track")
        var revision: Long? = null
        var shown: String? = null
        while (true) {
            val now = revisionOf(station.slug)
            if (now != null && now != revision) {
                val snapshot = get("/api/stations/${station.slug}")
                if (snapshot != null) {
                    revision = now
                    val current = snapshot["current"] as? JsonObject
                    val onAir = snapshot["onAir"]?.jsonPrimitive?.contentOrNull != "false"
                    if (!onAir || current == null) {
                        shown = null
                        _track.value = null
                    } else {
                        val id = current["id"]?.jsonPrimitive?.contentOrNull
                        if (id != shown) {
                            // Heard here once it has gone through the restream and the player's delay.
                            val started = current["startedAt"]?.jsonPrimitive?.contentOrNull?.let { runCatching { Instant.parse(it) }.getOrNull() }
                            val serverTime = snapshot["serverTime"]?.jsonPrimitive?.contentOrNull?.let { runCatching { Instant.parse(it) }.getOrNull() }
                            if (started != null && serverTime != null) {
                                val wait = (started - serverTime).inWholeMilliseconds + RESTREAM_LAG_MS + behindMs
                                if (wait > 0) delay(wait.coerceAtMost(MAX_WAIT_MS))
                            }
                            shown = id
                            _track.value = trackOf(current, station)
                        }
                    }
                }
            }
            delay(POLL_MS)
        }
    }

    private fun trackOf(current: JsonObject, station: Station): Track? {
        val media = current["media"] as? JsonObject ?: return null
        val title = media["title"]?.jsonPrimitive?.contentOrNull ?: return null
        return Track(
            title = title,
            artist = media["artist"]?.jsonPrimitive?.contentOrNull.orEmpty(),
            // Null while the station hides requesters until a track's last seconds.
            requestedBy = (current["requestedBy"] as? JsonObject)?.get("username")?.jsonPrimitive?.contentOrNull,
            artworkUrl = media["thumbnailUrl"]?.jsonPrimitive?.contentOrNull,
            station = station.name,
        )
    }

    /** The station streaming to [embed], from the stations list (read again after [STATIONS_FOR_MS]). */
    private suspend fun stationFor(embed: Embed): Station? {
        val now = Clock.System.now().toEpochMilliseconds()
        if (stations == null || now - stationsAt > STATIONS_FOR_MS) {
            val list = get("/api/stations")?.get("stations")?.jsonArray ?: return null
            stations = list.mapNotNull { item ->
                val o = item as? JsonObject ?: return@mapNotNull null
                val channel = o["streamChannel"] as? JsonObject ?: return@mapNotNull null
                Station(
                    slug = o["slug"]?.jsonPrimitive?.contentOrNull ?: return@mapNotNull null,
                    name = o["name"]?.jsonPrimitive?.contentOrNull ?: "DGG Radio",
                    platform = channel["platform"]?.jsonPrimitive?.contentOrNull ?: return@mapNotNull null,
                    channel = channel["id"]?.jsonPrimitive?.contentOrNull ?: return@mapNotNull null,
                )
            }
            stationsAt = now
        }
        return stations?.firstOrNull { it.platform == embed.platform && it.channel.equals(embed.id, ignoreCase = true) }
    }

    private suspend fun revisionOf(slug: String): Long? = get("/api/stations/$slug/revision")?.get("revision")?.jsonPrimitive?.longOrNull

    private suspend fun get(path: String): JsonObject? = try {
        val response = http.get(api + path) { header(HttpHeaders.UserAgent, ChatSocket.USER_AGENT) }
        if (!response.status.isSuccess()) null else chatJson.parseToJsonElement(response.bodyAsText()).jsonObject
    } catch (e: kotlinx.coroutines.CancellationException) {
        throw e
    } catch (e: Exception) {
        null // offline for a moment: the next poll tries again
    }

    companion object {
        const val API = "https://radio-api.strawwaffle.dev"
        const val POLL_MS = 15_000L
        /** From the station starting a track to Kick's live edge: the restream's encoder and Kick's ingest, estimated. */
        const val RESTREAM_LAG_MS = 3_000L
        const val MAX_WAIT_MS = 30_000L
        const val STATIONS_FOR_MS = 30 * 60_000L
    }
}
