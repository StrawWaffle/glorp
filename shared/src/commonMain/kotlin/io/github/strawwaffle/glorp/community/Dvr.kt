package io.github.strawwaffle.glorp.community

import io.github.strawwaffle.glorp.chat.ChatSocket
import io.ktor.client.HttpClient
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpHeaders
import io.ktor.http.decodeURLQueryComponent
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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue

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

    /**
     * Whether this Glorp reads the lists' format (`data/app.json`, see the
     * DVR's README): false means they changed shape, so say to update instead
     * of reading them wrong. True when it can't be fetched, so a hiccup there
     * doesn't hide the replays.
     */
    suspend fun readable(): Boolean = runCatching { parseFormat(get("app.json")) }.getOrNull()?.let { it <= FORMAT } ?: true

    private suspend fun get(file: String): String {
        val response = http.get("${SITE}data/$file") { header(HttpHeaders.UserAgent, ChatSocket.USER_AGENT) }
        if (!response.status.isSuccess()) error("DGG DVR answered ${response.status.value}")
        return response.bodyAsText()
    }

    companion object {
        const val SITE = "https://strawwaffle.dev/dgg-dvr/"

        /** The lists' format this version reads; DGG DVR raises it only when a field changes shape. */
        const val FORMAT = 1

        /** app.json's `format`, or null if it has none. */
        internal fun parseFormat(text: String): Int? =
            ((json.parseToJsonElement(text) as? JsonObject)?.get("format") as? JsonPrimitive)?.contentOrNull?.toIntOrNull()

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
 * `dvr/<id>` and the player's resolver finds it here (or looks it up on DGG
 * DVR, for a link). Not on bigscreen, so never reported as watched.
 *
 * Kept in [prefs]: the replay being watched and its place (the replay when
 * picked, the place every few seconds while it plays), so when Android closes
 * Glorp, Glorp opens on it again where it was, for a day; and the places in
 * the last [PLACES_KEPT] replays, for Continue watching. Picking anything
 * else forgets the first, not the second.
 */
object DvrReplays {
    const val PLATFORM = "dvr"
    private const val SAVED = "dvr.replay"
    private const val PLACES = "dvr.places"
    private const val KEEP_SECONDS = 86_400L
    private const val PLACES_KEPT = 20

    /** Set by the chat view model; null keeps nothing. */
    var prefs: io.github.strawwaffle.glorp.chat.ChatPrefs? = null

    // Observed, so the player bar names a replay that was looked up late.
    private val items = androidx.compose.runtime.mutableStateMapOf<String, DvrItem>()
    private val order = ArrayDeque<String>()
    /** The watched replay's player key and place (ms), as last saved. */
    private var place: Pair<String, Long>? = null

    /** The native player now playing a replay, with that replay's player key: the bar's chapters seek it. */
    var player by androidx.compose.runtime.mutableStateOf<Pair<String, io.github.strawwaffle.glorp.video.VideoController>?>(null)

    /** Bumped when a place is saved, so Continue watching redraws. */
    var placesVersion by androidx.compose.runtime.mutableIntStateOf(0)
        private set

    /** The embed that plays [item] from [t] seconds into it (upload time for Destiny's streams). */
    fun embed(item: DvrItem, t: Double = 0.0): io.github.strawwaffle.glorp.site.Embed {
        val embed = io.github.strawwaffle.glorp.site.Embed(PLATFORM, remember(item), t.toInt().takeIf { it > 0 })
        place = null
        save(item, embed, nowSeconds())
        return embed
    }

    fun item(id: String): DvrItem? = items[id]

    /** Forgets the replays picked in this run (tests start from none). */
    internal fun forgetItems() { items.clear(); order.clear() }

    fun idOf(item: DvrItem): String = item.stream?.id ?: "${item.channel}-${item.start}"

    /**
     * The player's key for [embed]: with its start, so picking another
     * chapter of the same replay starts there instead of carrying on.
     */
    fun playerKey(embed: io.github.strawwaffle.glorp.site.Embed): String = "$PLATFORM/${embed.id}@${embed.startSeconds ?: 0}"

    private fun itemOfKey(key: String): DvrItem? =
        key.takeIf { it.startsWith("$PLATFORM/") }?.removePrefix("$PLATFORM/")?.substringBeforeLast('@')?.let { items[it] }

    /** Seconds into what the player plays (Kick's copy when there is one) at [t] seconds into the replay. */
    fun playerSeconds(item: DvrItem, t: Double): Double {
        val r = item.recording ?: return t
        return item.stream?.let { KickTime(it, r).inner(t) } ?: t
    }

    /** The other way: seconds into the replay at [k] seconds into what the player plays. */
    fun replaySeconds(item: DvrItem, k: Double): Double {
        val r = item.recording ?: return k
        return item.stream?.let { KickTime(it, r).outer(k) } ?: k
    }

    /** The replay's chapters in the player's own time (ms), for marks on its timeline. */
    fun marks(key: String?): List<Pair<Long, String>> {
        val item = key?.let(::itemOfKey) ?: return emptyList()
        return item.chapters.map { (playerSeconds(item, it.at.toDouble()) * 1000).toLong().coerceAtLeast(0) to it.title }
    }

    /** The replay now playing, and where in it (replay seconds), for the bar's chapters. */
    fun nowPlaying(): Pair<DvrItem, Double>? {
        val (key, controller) = player ?: return null
        val item = itemOfKey(key) ?: return null
        return item to replaySeconds(item, controller.state.value.positionMs / 1000.0)
    }

    /** Moves the playing replay to [t] seconds into it. */
    fun seek(t: Double) {
        val (key, controller) = player ?: return
        val item = itemOfKey(key) ?: return
        controller.seekTo((playerSeconds(item, t) * 1000).toLong().coerceAtLeast(0))
    }

    /** Where the player was in the replay with [key], if Glorp was closed while it played. */
    fun placeOf(key: String): Long? = place?.takeIf { it.first == key }?.second

    /** The player's place in [key], every few seconds while a replay plays. */
    fun savePlace(key: String, positionMs: Long) {
        if (positionMs <= 0 || place == key to positionMs) return
        place = key to positionMs
        itemOfKey(key)?.let { savePlaceIn(it, replaySeconds(it, positionMs / 1000.0)) }
        val saved = prefs?.get(SAVED)?.let { runCatching { json.parseToJsonElement(it) as? JsonObject }.getOrNull() } ?: return
        if ((saved["key"] as? JsonPrimitive)?.contentOrNull != key) return
        prefs?.put(SAVED, JsonObject(saved + ("ms" to JsonPrimitive(positionMs))).toString())
    }

    /** Seconds into each replay last watched, with when (newest first), for Continue watching. */
    fun places(): List<Triple<String, Double, Long>> {
        val o = prefs?.get(PLACES)?.let { runCatching { json.parseToJsonElement(it) as? JsonObject }.getOrNull() } ?: return emptyList()
        return o.mapNotNull { (id, v) ->
            val a = v as? JsonArray ?: return@mapNotNull null
            val t = (a.getOrNull(0) as? JsonPrimitive)?.doubleOrNull ?: return@mapNotNull null
            val at = (a.getOrNull(1) as? JsonPrimitive)?.longOrNull ?: return@mapNotNull null
            Triple(id, t, at)
        }.sortedByDescending { it.third }
    }

    /** Where to carry on in [item]: its saved place, unless it was watched to (nearly) the end. */
    fun resumeAt(item: DvrItem): Double? {
        val id = idOf(item)
        val t = places().firstOrNull { it.first == id }?.second ?: return null
        return t.takeIf { it > 30 && (item.duration <= 0 || t < item.duration - 60) }
    }

    /** Forgets [id]'s place (Continue watching's ✕). */
    fun forget(id: String) {
        val kept = places().filter { it.first != id }
        writePlaces(kept)
    }

    private fun savePlaceIn(item: DvrItem, t: Double) {
        val id = idOf(item)
        val now = nowSeconds()
        val kept = listOf(Triple(id, t, now)) + places().filter { it.first != id }
        writePlaces(kept.take(PLACES_KEPT))
    }

    private fun writePlaces(list: List<Triple<String, Double, Long>>) {
        val store = prefs ?: return
        store.put(PLACES, JsonObject(list.associate { (id, t, at) ->
            id to JsonArray(listOf(JsonPrimitive(kotlin.math.round(t * 10) / 10), JsonPrimitive(at)))
        }).toString())
        placesVersion++
    }

    /**
     * Something was picked: a replay is kept (one from a link once it's been
     * looked up, see [lookup]); anything else, or bigscreen followed, forgets it.
     */
    fun picked(embed: io.github.strawwaffle.glorp.site.Embed?) {
        if (embed?.platform != PLATFORM) { prefs?.put(SAVED, null); return }
        val item = items[embed.id] ?: return
        val saved = prefs?.get(SAVED)?.let { runCatching { json.parseToJsonElement(it) as? JsonObject }.getOrNull() }
        if ((saved?.get("key") as? JsonPrimitive)?.contentOrNull != playerKey(embed)) save(item, embed, nowSeconds())
    }

    /** Forgets the replay Glorp was showing, so the next start doesn't open it (its place in Continue watching stays). */
    fun forget() { prefs?.put(SAVED, null) }

    /** The replay Glorp was showing when it was closed, if within a day; its place comes back too. */
    fun restore(nowSeconds: Long = nowSeconds()): io.github.strawwaffle.glorp.site.Embed? {
        val text = prefs?.get(SAVED) ?: return null
        val restored = runCatching { decode(text, nowSeconds) }.getOrNull()
        if (restored == null) prefs?.put(SAVED, null)
        return restored
    }

    /**
     * A replay not picked in this run (a DGG DVR link from chat): looked up
     * in DGG DVR's lists, about 750 kB, once per link opened.
     */
    suspend fun lookup(http: HttpClient, id: String): DvrItem? {
        items[id]?.let { return it }
        val api = DvrApi(http)
        if (!api.readable()) return null
        val recordings = runCatching { api.recordings() }.getOrDefault(emptyList())
        val found = dvrItems(api.streams(), recordings, nowSeconds()).firstOrNull { idOf(it) == id } ?: return null
        remember(found)
        return found
    }

    /**
     * What to play and from where: Kick's recording when there is one (its own
     * time, through the stream's corrections), else null for the YouTube upload.
     */
    fun kickStart(item: DvrItem, t: Double): Pair<String, Int>? {
        val r = item.recording ?: return null
        return r.playlist to playerSeconds(item, t).toInt().coerceAtLeast(0)
    }

    private fun remember(item: DvrItem): String {
        val id = idOf(item)
        order.remove(id)
        order.addLast(id)
        items[id] = item
        while (order.size > 10) items.remove(order.removeFirst())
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
                    "chapters" to JsonArray(st.chapters.map { JsonArray(listOf(JsonPrimitive(it.at), JsonPrimitive(it.title))) }),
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

/**
 * What Glorp plays for a DGG DVR link posted in chat: one of Destiny's
 * streams (`…/dgg-dvr/watch.html?v=<upload>&t=1h2m3s`, or the overview with
 * `?v=`), looked up in DGG DVR's lists when it plays; or a Kick recording the
 * link carries itself (`?kick=<playlist>&start=&title=&exp=`). Null otherwise.
 */
fun dvrLinkEmbed(url: String): io.github.strawwaffle.glorp.site.Embed? {
    val m = Regex("""^https?://(?:www\.)?strawwaffle\.dev/dgg-dvr/(?:watch\.html|index\.html)?(?:\?([^#]*))?""", RegexOption.IGNORE_CASE).find(url.trim()) ?: return null
    val q = m.groupValues[1].split('&').filter { it.isNotEmpty() }.associate {
        it.substringBefore('=') to it.substringAfter('=', "").decodeURLQueryComponent(plusIsSpace = true)
    }
    val t = q["t"]?.let(::readLinkTime) ?: 0
    q["v"]?.takeIf { Regex("""[\w-]{11}""").matches(it) }?.let {
        return io.github.strawwaffle.glorp.site.Embed(DvrReplays.PLATFORM, it, t.takeIf { s -> s > 0 })
    }
    val playlist = q["kick"]?.takeIf { Regex("""https://stream\.kick\.com/[^\s"]+\.m3u8""").matches(it) } ?: return null
    val start = q["start"]?.toLongOrNull() ?: 0
    val expires = q["exp"]?.toLongOrNull() ?: (start + 30 * 86_400L)
    val title = q["title"].orEmpty().take(200)
    val recording = KickRecording("kick", start, start, expires, playlist, title, null)
    return DvrReplays.embed(DvrItem("kick", null, recording), t.toDouble())
}

/** "1h2m3s", "754" or "12m" as seconds. */
internal fun readLinkTime(text: String): Int? {
    text.toIntOrNull()?.let { return it }
    val m = Regex("""^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$""").find(text) ?: return null
    if (m.value.isEmpty()) return null
    return (m.groupValues[1].toIntOrNull() ?: 0) * 3600 + (m.groupValues[2].toIntOrNull() ?: 0) * 60 + (m.groupValues[3].toIntOrNull() ?: 0)
}
