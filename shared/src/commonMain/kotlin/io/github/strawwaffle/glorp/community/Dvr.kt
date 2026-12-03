package io.github.strawwaffle.glorp.community

import io.github.strawwaffle.glorp.chat.ChatSocket
import io.ktor.client.HttpClient
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpHeaders
import io.ktor.http.encodeURLParameter
import io.ktor.http.isSuccess
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.longOrNull

/** A chapter of a stream: seconds into the upload, and what happened. */
data class DvrChapter(val at: Int, val title: String)

/**
 * One of Destiny's streams as DGG DVR lists it: OmniBased's YouTube upload
 * ([id]), when the stream went live ([start], seconds), and how the upload's
 * clock drifts from the wall clock ([fixes]).
 */
data class DvrStream(
    val id: String,
    val title: String,
    /** `yyyy-MM-dd`, the stream's day as the upload names it. */
    val date: String,
    /** Seconds. */
    val duration: Int,
    /** Go-live, seconds since the epoch. */
    val start: Long,
    /** How the start was found: kick, chat, screen or live (rough). */
    val source: String,
    /** Seconds into the upload and the correction measured there; one about every hour. */
    val fixes: List<Pair<Int, Double>>,
    val chapters: List<DvrChapter>,
) {
    /** The title without the date and "destiny" the uploads begin with. */
    val shortTitle: String get() = title.replace(LEADING, "").ifBlank { title }

    /** Seconds since the epoch at [t] seconds into the upload. */
    fun wallAt(t: Double): Double = start + t + fixAt(fixes, t)

    /** The inverse of [wallAt]; two rounds are plenty, the corrections change slowly. */
    fun videoAt(wall: Double): Double {
        var t = wall - start
        t = wall - start - fixAt(fixes, t)
        return wall - start - fixAt(fixes, t)
    }

    private companion object {
        val LEADING = Regex("""^\d{4}[- ]\d{2}[- ]\d{2}\s+(destiny\s+)?""", RegexOption.IGNORE_CASE)
    }
}

/** A recording Kick still has (it deletes them 30 days after go-live). */
data class KickRecording(
    val channel: String,
    /** Go-live and end, seconds since the epoch. */
    val start: Long,
    val end: Long,
    /** When Kick deletes it, seconds since the epoch. */
    val expires: Long,
    /** The HLS master playlist. */
    val playlist: String,
    val title: String,
    val thumbnail: String?,
)

/**
 * The correction at [t] seconds into an upload, as DGG DVR's player works it
 * out: each measured point is the median of itself and its neighbours (a
 * stray measurement doesn't count), with straight lines between them.
 */
fun fixAt(fixes: List<Pair<Int, Double>>, t: Double): Double {
    if (fixes.isEmpty()) return 0.0
    val smooth = fixes.mapIndexed { i, (at, _) ->
        val near = listOfNotNull(fixes.getOrNull(i - 1), fixes[i], fixes.getOrNull(i + 1)).map { it.second }.sorted()
        at to near[near.size / 2]
    }
    if (t <= smooth[0].first) return smooth[0].second
    for (i in 1 until smooth.size) {
        if (t <= smooth[i].first) {
            val (t0, a) = smooth[i - 1]
            val (t1, b) = smooth[i]
            return a + (b - a) * (t - t0) / (t1 - t0)
        }
    }
    return smooth.last().second
}

/**
 * Kick's own recording of [stream], when Kick still has one: Destiny's
 * channel, not yet deleted, overlapping the stream most and for at least half
 * of it. Null otherwise; the YouTube upload is all there is.
 */
fun kickCopy(stream: DvrStream, recordings: List<KickRecording>, nowSeconds: Long): KickRecording? {
    if (stream.start <= 0 || stream.duration <= 0) return null
    val end = stream.start + stream.duration
    var best: KickRecording? = null
    var most = 0L
    for (r in recordings) {
        if (r.channel != "destiny" || r.expires <= nowSeconds) continue
        val overlap = minOf(end, r.end) - maxOf(stream.start, r.start)
        if (overlap > most) { most = overlap; best = r }
    }
    return best?.takeIf { most * 2 >= stream.duration }
}

/** Moves between a stream's upload time and the same moment in Kick's recording of it. */
class KickTime(private val stream: DvrStream, private val recording: KickRecording) {
    /** Seconds into Kick's recording at [t] seconds into the upload. */
    fun inner(t: Double): Double = stream.wallAt(t) - recording.start

    /** Seconds into the upload at [k] seconds into Kick's recording. */
    fun outer(k: Double): Double = stream.videoAt(recording.start + k)
}

/** "1h2m3s", as DGG DVR's links write a time. */
fun dvrLinkTime(seconds: Double): String {
    val s = seconds.toLong().coerceAtLeast(0)
    val h = s / 3600
    val m = s / 60 % 60
    return (if (h > 0) "${h}h" else "") + (if (h > 0 || m > 0) "${m}m" else "") + "${s % 60}s"
}

/** "8h 52m", for a stream's length. */
fun dvrDuration(seconds: Int): String {
    val h = seconds / 3600
    val m = seconds / 60 % 60
    return if (h > 0) "${h}h ${m.toString().padStart(2, '0')}m" else "${m}m"
}

/** "1:02:03", a time into a stream. */
fun dvrClock(seconds: Int): String {
    val h = seconds / 3600
    val m = (seconds / 60 % 60).toString().padStart(2, '0')
    val s = (seconds % 60).toString().padStart(2, '0')
    return if (h > 0) "$h:$m:$s" else "${seconds / 60}:$s"
}

/** DGG DVR's player on [stream] at [t] seconds in. */
fun dvrWatchLink(stream: DvrStream, t: Double = 0.0): String =
    "${DvrApi.SITE}watch.html?v=${stream.id.encodeURLParameter()}&t=${dvrLinkTime(t)}"

/** The channels Stream replays shows, as DGG DVR lists them; Destiny first. */
val DVR_CHANNELS = listOf("destiny", "anythingelse")

/**
 * One replay in the list: one of Destiny's streams (its YouTube upload, and
 * Kick's copy while Kick has it), or a Kick recording with no upload (any
 * channel's, or Destiny's before OmniBased uploads it).
 */
data class DvrItem(
    val channel: String,
    val stream: DvrStream?,
    val recording: KickRecording?,
) {
    val key: String get() = stream?.id ?: recording!!.playlist
    /** Go-live, seconds since the epoch. */
    val start: Long get() = stream?.start ?: recording!!.start
    val duration: Int get() = stream?.duration ?: (recording!!.end - recording.start).toInt()
    val title: String get() = stream?.shortTitle ?: recording!!.title.ifBlank { "Untitled" }
    val chapters: List<DvrChapter> get() = stream?.chapters.orEmpty()
    /** YouTube's picture for an upload (320×180), else Kick's. */
    val thumbnail: String? get() = stream?.let { "https://i.ytimg.com/vi/${it.id}/mqdefault.jpg" } ?: recording?.thumbnail

    /** DGG DVR's player on this at [t] seconds in. */
    fun link(t: Double = 0.0): String = stream?.let { dvrWatchLink(it, t) } ?: recording!!.let { r ->
        "${DvrApi.SITE}watch.html?kick=${r.playlist.encodeURLParameter()}&start=${r.start}" +
            "&title=${r.title.encodeURLParameter()}&exp=${r.expires}&t=${dvrLinkTime(t)}"
    }
}

/**
 * Every replay, newest first: Destiny's streams, each with Kick's copy if
 * there is one, then the Kick recordings of [DVR_CHANNELS] that aren't
 * already one of those copies.
 */
fun dvrItems(streams: List<DvrStream>, recordings: List<KickRecording>, nowSeconds: Long): List<DvrItem> {
    val items = streams.map { DvrItem("destiny", it, kickCopy(it, recordings, nowSeconds)) }
    val copies = items.mapNotNull { it.recording?.playlist }.toSet()
    val loose = recordings.filter { it.channel in DVR_CHANNELS && it.expires > nowSeconds && it.playlist !in copies }
        .map { DvrItem(it.channel, null, it) }
    return (items + loose).sortedByDescending { it.start }
}

/** Replays whose title or a chapter has every word of [query]; each with the chapters that matched. */
fun searchReplays(items: List<DvrItem>, query: String): List<Pair<DvrItem, List<DvrChapter>>> {
    val words = query.lowercase().split(' ').filter { it.isNotBlank() }
    if (words.isEmpty()) return items.map { it to emptyList() }
    return items.mapNotNull { s ->
        val title = s.title.lowercase()
        val chapters = s.chapters.filter { c -> words.all { it in c.title.lowercase() || it in title } }
        when {
            words.all { it in title } -> s to s.chapters.filter { c -> words.any { it in c.title.lowercase() } }
            chapters.isNotEmpty() -> s to chapters
            else -> null
        }
    }
}

/**
 * DGG DVR's lists, published on GitHub Pages with the site (StrawWaffle's
 * own project). Static files: fetched when the screen opens, gzipped on the
 * way (the stream list is about 750 kB so).
 */
class DvrApi(private val http: HttpClient) {
    suspend fun streams(): List<DvrStream> = parseStreams(get("vods.json"))

    suspend fun recordings(): List<KickRecording> = parseRecordings(get("kick-vods.json"))

    private suspend fun get(file: String): String {
        val response = http.get("${SITE}data/$file") { header(HttpHeaders.UserAgent, ChatSocket.USER_AGENT) }
        if (!response.status.isSuccess()) error("DGG DVR answered ${response.status.value}")
        return response.bodyAsText()
    }

    companion object {
        const val SITE = "https://strawwaffle.dev/dgg-dvr/"

        private val json = Json { ignoreUnknownKeys = true }

        private fun JsonObject.str(key: String) = (this[key] as? JsonPrimitive)?.contentOrNull
        private fun JsonObject.num(key: String) = (this[key] as? JsonPrimitive)?.doubleOrNull

        /** vods.json: newest first, as the site has it. Entries that can't be read are left out. */
        internal fun parseStreams(text: String): List<DvrStream> =
            json.parseToJsonElement(text).jsonArray.mapNotNull { e ->
                val o = e as? JsonObject ?: return@mapNotNull null
                val id = o.str("id") ?: return@mapNotNull null
                DvrStream(
                    id = id,
                    title = o.str("title").orEmpty(),
                    date = o.str("date").orEmpty(),
                    duration = o.num("duration")?.toInt() ?: 0,
                    start = o.num("start")?.toLong() ?: 0,
                    source = o.str("source").orEmpty(),
                    fixes = (o["fixes"] as? JsonArray).orEmpty().mapNotNull { p ->
                        val a = p as? JsonArray ?: return@mapNotNull null
                        val at = (a.getOrNull(0) as? JsonPrimitive)?.doubleOrNull ?: return@mapNotNull null
                        val by = (a.getOrNull(1) as? JsonPrimitive)?.doubleOrNull ?: return@mapNotNull null
                        at.toInt() to by
                    },
                    chapters = (o["chapters"] as? JsonArray).orEmpty().mapNotNull { c ->
                        val a = c as? JsonArray ?: return@mapNotNull null
                        val at = (a.getOrNull(0) as? JsonPrimitive)?.doubleOrNull ?: return@mapNotNull null
                        val title = (a.getOrNull(1) as? JsonPrimitive)?.contentOrNull ?: return@mapNotNull null
                        DvrChapter(at.toInt(), title)
                    },
                )
            }

        /** kick-vods.json: rows of `[channel, start, end, expires, playlist, title, thumbnail]`. */
        internal fun parseRecordings(text: String): List<KickRecording> =
            json.parseToJsonElement(text).jsonArray.mapNotNull { e ->
                val a = e as? JsonArray ?: return@mapNotNull null
                fun s(i: Int) = (a.getOrNull(i) as? JsonPrimitive)?.contentOrNull
                fun n(i: Int) = (a.getOrNull(i) as? JsonPrimitive)?.longOrNull ?: (a.getOrNull(i) as? JsonPrimitive)?.doubleOrNull?.toLong()
                KickRecording(
                    channel = s(0) ?: return@mapNotNull null,
                    start = n(1) ?: return@mapNotNull null,
                    end = n(2) ?: return@mapNotNull null,
                    expires = n(3) ?: return@mapNotNull null,
                    playlist = s(4) ?: return@mapNotNull null,
                    title = s(5).orEmpty(),
                    thumbnail = s(6)?.takeIf { it.isNotEmpty() },
                )
            }
    }
}

/**
 * Replays handed to the player: the player plays embeds, so a replay goes as
 * `dvr/<id>` and the player's resolver finds it here. Not on bigscreen, so
 * never reported as watched.
 *
 * The replay being watched and its place are kept in [prefs] (the replay
 * when picked, the place every few seconds while it plays), so when Android
 * closes Glorp in the background, Glorp opens on it again where it was, for
 * a day. Picking anything else forgets it.
 */
object DvrReplays {
    const val PLATFORM = "dvr"
    private const val SAVED = "dvr.replay"
    private const val KEEP_SECONDS = 86_400L

    /** Set by the chat view model; null keeps nothing. */
    var prefs: io.github.strawwaffle.glorp.chat.ChatPrefs? = null

    private val picked = LinkedHashMap<String, DvrItem>()
    /** The watched replay's player key and place (ms), as last saved. */
    private var place: Pair<String, Long>? = null

    /** The embed that plays [item] from [t] seconds into it (upload time for Destiny's streams). */
    fun embed(item: DvrItem, t: Double = 0.0): io.github.strawwaffle.glorp.site.Embed {
        val embed = io.github.strawwaffle.glorp.site.Embed(PLATFORM, remember(item), t.toInt().takeIf { it > 0 })
        place = null
        save(item, embed, nowSeconds())
        return embed
    }

    fun item(id: String): DvrItem? = picked[id]

    /**
     * The player's key for [embed]: with its start, so picking another
     * chapter of the same replay starts there instead of carrying on.
     */
    fun playerKey(embed: io.github.strawwaffle.glorp.site.Embed): String = "$PLATFORM/${embed.id}@${embed.startSeconds ?: 0}"

    /** Where the player was in the replay with [key], if it was saved. */
    fun placeOf(key: String): Long? = place?.takeIf { it.first == key }?.second

    /** The player's place in [key], every few seconds while a replay plays. */
    fun savePlace(key: String, positionMs: Long) {
        if (positionMs <= 0 || place == key to positionMs) return
        place = key to positionMs
        val saved = prefs?.get(SAVED)?.let { runCatching { json.parseToJsonElement(it) as? JsonObject }.getOrNull() } ?: return
        if ((saved["key"] as? JsonPrimitive)?.contentOrNull != key) return
        prefs?.put(SAVED, JsonObject(saved + ("ms" to JsonPrimitive(positionMs))).toString())
    }

    /** Something else was picked (or bigscreen followed): forget the replay. */
    fun picked(embed: io.github.strawwaffle.glorp.site.Embed?) {
        if (embed?.platform != PLATFORM) prefs?.put(SAVED, null)
    }

    /** The replay Glorp was showing when it was closed, if within a day; its place comes back too. */
    fun restore(nowSeconds: Long = nowSeconds()): io.github.strawwaffle.glorp.site.Embed? {
        val text = prefs?.get(SAVED) ?: return null
        val restored = runCatching { decode(text, nowSeconds) }.getOrNull()
        if (restored == null) prefs?.put(SAVED, null)
        return restored
    }

    /**
     * What to play and from where: Kick's recording when there is one (its own
     * time, through the stream's corrections), else null for the YouTube upload.
     */
    fun kickStart(item: DvrItem, t: Double): Pair<String, Int>? {
        val r = item.recording ?: return null
        val k = item.stream?.let { KickTime(it, r).inner(t) } ?: t
        return r.playlist to k.toInt().coerceAtLeast(0)
    }

    private fun remember(item: DvrItem): String {
        val id = item.stream?.id ?: "${item.channel}-${item.start}"
        picked.remove(id)
        picked[id] = item
        while (picked.size > 10) picked.remove(picked.keys.first())
        return id
    }

    private val json = Json { ignoreUnknownKeys = true }

    private fun nowSeconds() = kotlin.time.Clock.System.now().epochSeconds

    private fun save(item: DvrItem, embed: io.github.strawwaffle.glorp.site.Embed, now: Long) {
        val store = prefs ?: return
        val fields = buildMap {
            put("key", JsonPrimitive(playerKey(embed)))
            put("start", JsonPrimitive(embed.startSeconds ?: 0))
            put("at", JsonPrimitive(now))
            put("channel", JsonPrimitive(item.channel))
            // The same shapes as DGG DVR's lists, read back with their parsers.
            item.stream?.let { st ->
                put("stream", JsonObject(mapOf(
                    "id" to JsonPrimitive(st.id), "title" to JsonPrimitive(st.title), "date" to JsonPrimitive(st.date),
                    "duration" to JsonPrimitive(st.duration), "start" to JsonPrimitive(st.start), "source" to JsonPrimitive(st.source),
                    "fixes" to JsonArray(st.fixes.map { (at, by) -> JsonArray(listOf(JsonPrimitive(at), JsonPrimitive(by))) }),
                    "chapters" to JsonArray(emptyList()),
                )))
            }
            item.recording?.let { r ->
                put("recording", JsonArray(listOf(r.channel, r.start, r.end, r.expires, r.playlist, r.title, r.thumbnail.orEmpty()).map {
                    if (it is String) JsonPrimitive(it) else JsonPrimitive(it as Long)
                }))
            }
        }
        store.put(SAVED, JsonObject(fields).toString())
    }

    private fun decode(text: String, now: Long): io.github.strawwaffle.glorp.site.Embed? {
        val o = json.parseToJsonElement(text) as? JsonObject ?: return null
        val at = (o["at"] as? JsonPrimitive)?.longOrNull ?: return null
        if (now - at > KEEP_SECONDS) return null
        val stream = (o["stream"] as? JsonObject)?.let { DvrApi.parseStreams(JsonArray(listOf(it)).toString()).firstOrNull() }
        // Kick deletes its recordings: past that, Destiny's upload still plays, a recording alone doesn't.
        val recording = (o["recording"] as? JsonArray)?.let { DvrApi.parseRecordings(JsonArray(listOf(it)).toString()).firstOrNull() }
            ?.takeIf { it.expires > now }
        if (stream == null && recording == null) return null
        val item = DvrItem((o["channel"] as? JsonPrimitive)?.contentOrNull ?: "destiny", stream, recording)
        val start = (o["start"] as? JsonPrimitive)?.longOrNull?.toInt() ?: 0
        val embed = io.github.strawwaffle.glorp.site.Embed(PLATFORM, remember(item), start.takeIf { it > 0 })
        val key = playerKey(embed)
        // The place counts only for the copy it was in: a Kick place means nothing on YouTube.
        val ms = (o["ms"] as? JsonPrimitive)?.longOrNull
        val sameCopy = (o["recording"] != null) == (recording != null)
        place = if (ms != null && sameCopy && (o["key"] as? JsonPrimitive)?.contentOrNull == key) key to ms else null
        if (!sameCopy) save(item, embed, at)
        return embed
    }
}
