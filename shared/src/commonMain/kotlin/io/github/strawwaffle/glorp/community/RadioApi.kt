package io.github.strawwaffle.glorp.community

import io.github.strawwaffle.glorp.chat.ChatSocket
import io.github.strawwaffle.glorp.chat.chatJson
import io.ktor.client.HttpClient
import io.ktor.client.request.header
import io.ktor.client.request.request
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.contentType
import io.ktor.http.decodeURLQueryComponent
import io.ktor.http.encodeURLParameter
import io.ktor.http.encodeURLPathPart
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlin.time.Instant

/** A track on DGG Radio: what plays, where from (YouTube or SoundCloud). */
data class RadioMedia(
    val id: String,
    val provider: String,
    val providerMediaId: String,
    val url: String,
    val title: String,
    val artist: String,
    val durationSeconds: Int,
    val thumbnailUrl: String?,
)

/** A track in a station's queue, or on air. */
data class RadioItem(
    val id: String,
    val media: RadioMedia,
    /** Null while the station hides requesters. */
    val requestedBy: String?,
    val requestedById: String?,
    /** Epoch ms on the station's clock; null until it starts. */
    val startedAt: Long?,
    val upvotes: Int,
    val downvotes: Int,
    val myVote: Int,
    /** In up-next: its requester is away, so their turn is passed over for now. */
    val away: Boolean = false,
)

/** m:ss, as DGG Radio writes a track's length and its limit. */
fun radioClock(seconds: Int): String = "${seconds / 60}:${(seconds % 60).toString().padStart(2, '0')}"

/**
 * How long a station's tracks may be. Over [maxSeconds] one is refused; over
 * [nowSeconds] (lower while [people] in the queue share the limit) it can be
 * queued, but waits until the queue is smaller.
 */
data class RadioLimit(val maxSeconds: Int, val nowSeconds: Int, val people: Int) {
    fun refuses(seconds: Int): Boolean = seconds > maxSeconds

    /** The limit in words, for where tracks are added. */
    val text: String get() = "Tracks can be up to ${radioClock(maxSeconds)} long." +
        if (nowSeconds < maxSeconds) " With $people in the queue it's ${radioClock(nowSeconds)} for now; longer ones wait until the queue is smaller." else ""

    /** What the limit means for a track of [seconds], or null when it fits. */
    fun note(seconds: Int): String? = when {
        refuses(seconds) -> "over the ${radioClock(maxSeconds)} limit"
        seconds > nowSeconds -> "over ${radioClock(nowSeconds)} for now, waits"
        else -> null
    }
}

/** Where YouTube lets a video play: only in [allowed], or not in [blocked]; null lists say nothing. */
data class RadioRegions(val allowed: Set<String>?, val blocked: Set<String>?) {
    fun playsIn(country: String): Boolean = country.uppercase().let { it !in blocked.orEmpty() && (allowed == null || it in allowed) }
}

/** One of a station's rules; [from] names the station it's kept at, when this one only follows it. */
data class RadioRule(val name: String, val description: String, val from: String?)

data class RadioNotice(val queueItemId: String, val title: String, val message: String)

/** A station as `GET /api/stations/:slug` gives it, what Glorp uses of it. */
data class RadioSnapshot(
    val slug: String,
    val name: String,
    val revision: Long,
    /** The station's clock minus this phone's, in ms, when it was read. */
    val clockOffsetMs: Long,
    val onAir: Boolean,
    val listenerCount: Int,
    val me: String?,
    val meId: String?,
    val current: RadioItem?,
    val queue: List<RadioItem>,
    val myQueue: List<RadioItem>,
    val inQueue: Boolean,
    /** "Keep my spot?" open until this (station clock, epoch ms), or null. */
    val stillHereUntil: Long?,
    val queueNotice: String?,
    val myNotices: List<RadioNotice>,
    /** Null when the station's answer doesn't say. */
    val limit: RadioLimit?,
    /** What the station says about itself, its paragraphs apart by empty lines. */
    val description: String,
    val rules: List<RadioRule>,
    /** The country it plays from (its two-letter code): a video blocked there is refused. */
    val country: String?,
) {
    /** Why the station would refuse [result], or null when it wouldn't. */
    fun refusal(result: RadioSearchResult): String? = when {
        limit?.refuses(result.durationSeconds) == true -> limit.note(result.durationSeconds)
        country != null && result.regions?.playsIn(country) == false ->
            "blocked in the station's country ($country)"
        else -> null
    }
}

data class RadioStationInfo(val slug: String, val name: String, val listenerCount: Int, val nowPlaying: String?, val stream: Embedded?) {
    data class Embedded(val platform: String, val id: String)
}

data class RadioListeners(val count: Int, val nicks: Set<String>, val watching: Set<String>)

data class RadioSearchResult(val provider: String, val url: String, val title: String, val artist: String, val durationSeconds: Int, val thumbnailUrl: String?, val regions: RadioRegions? = null) {
    /** YouTube's id of the video, else null. */
    val youtubeId: String? get() = if (provider != "youtube") null else runCatching { io.ktor.http.Url(url) }.getOrNull()?.let {
        if (it.host == "youtu.be") it.encodedPath.trim('/') else it.parameters["v"]
    }?.takeIf { it.isNotBlank() }
}

data class RadioPlaylists(val likedId: String?, val all: List<Pair<String, String>>, val memberships: Set<String>)

/** An answer from DGG Radio: its JSON, or what went wrong in words. */
sealed interface RadioReply {
    data class Ok(val body: JsonObject) : RadioReply
    data class Failed(val status: Int, val code: String?, val message: String) : RadioReply
}

/**
 * DGG Radio's API (`dgg-radio/docs/userscript-api.md`), as the userscript's
 * card uses it. Signed in with the app's token (Bearer), else signed out.
 */
class RadioApi(private val http: HttpClient, private val base: String = API) {
    var token: String? = null

    /** [signed] false: a public read the app's token isn't for (the history), sent without it, or DGG Radio refuses it. */
    suspend fun call(method: HttpMethod, path: String, body: String? = null, signed: Boolean = true): RadioReply = demo(method, path) ?: try {
        val response = http.request(base + path) {
            this.method = method
            header(HttpHeaders.UserAgent, ChatSocket.USER_AGENT)
            if (signed) token?.let { header(HttpHeaders.Authorization, "Bearer $it") }
            if (body != null) { contentType(ContentType.Application.Json); setBody(body) }
        }
        val text = response.bodyAsText()
        val json = runCatching { chatJson.parseToJsonElement(text) as? JsonObject }.getOrNull()
        if (response.status.value in 200..299) RadioReply.Ok(json ?: JsonObject(emptyMap()))
        else {
            val error = json?.get("error")
            val code = (error as? JsonObject)?.radioText("code") ?: json?.radioText("code") ?: (error as? JsonPrimitive)?.contentOrNull
            val message = (error as? JsonObject)?.radioText("message") ?: json?.radioText("message") ?: "DGG Radio answered ${response.status.value}"
            RadioReply.Failed(response.status.value, code, message)
        }
    } catch (e: kotlinx.coroutines.CancellationException) {
        throw e
    } catch (e: Exception) {
        RadioReply.Failed(0, null, "Couldn't reach DGG Radio")
    }

    /** Dev builds' made-up answers (see DevDemo.answers): reads from the file, writes do nothing. */
    private fun demo(method: HttpMethod, path: String): RadioReply? {
        if (io.github.strawwaffle.glorp.chat.DevDemo.answers.isEmpty()) return null
        if (method != HttpMethod.Get) return RadioReply.Ok(JsonObject(emptyMap()))
        val text = io.github.strawwaffle.glorp.chat.DevDemo.answer(base + path) ?: return null
        return (runCatching { chatJson.parseToJsonElement(text) as JsonObject }.getOrNull())?.let { RadioReply.Ok(it) }
    }

    suspend fun get(path: String, signed: Boolean = true): JsonObject? = (call(HttpMethod.Get, path, signed = signed) as? RadioReply.Ok)?.body

    suspend fun revision(slug: String): Pair<Long, String?>? = get("/api/stations/${slug.encodeURLPathPart()}/revision")?.let {
        val rev = it["revision"]?.jsonPrimitive?.longOrNull ?: return null
        rev to (it["listeners"] as? JsonObject)?.radioText("tag")
    }

    suspend fun snapshot(slug: String): RadioSnapshot? = get("/api/stations/${slug.encodeURLPathPart()}")?.let(::parseRadioSnapshot)

    suspend fun stations(): List<RadioStationInfo>? = (get("/api/stations")?.get("stations") as? JsonArray)?.mapNotNull { item ->
        val o = item as? JsonObject ?: return@mapNotNull null
        val stream = o["streamChannel"] as? JsonObject
        RadioStationInfo(
            slug = o.radioText("slug") ?: return@mapNotNull null,
            name = o.radioText("name") ?: "DGG Radio",
            listenerCount = o["listenerCount"]?.jsonPrimitive?.intOrNull ?: 0,
            nowPlaying = (o["nowPlaying"] as? JsonObject)?.let { np -> listOfNotNull(np.radioText("title"), np.radioText("artist")?.takeIf { it.isNotBlank() }).joinToString(" · ") },
            stream = stream?.let { s -> RadioStationInfo.Embedded(s.radioText("platform") ?: return@let null, s.radioText("id") ?: return@let null) },
        )
    }

    suspend fun listeners(slug: String): RadioListeners? = get("/api/stations/${slug.encodeURLPathPart()}/listeners")?.let { o ->
        fun names(key: String) = (o[key] as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.contentOrNull?.lowercase() }.toSet()
        RadioListeners(o["count"]?.jsonPrimitive?.intOrNull ?: 0, names("nicks"), names("watching"))
    }

    /** A page of what [slug] played, newest first, and how many plays there are in all. */
    suspend fun history(slug: String, page: Int): Pair<List<RadioItem>, Int>? =
        get("/api/history?station=${slug.encodeURLParameter()}&limit=20&page=$page", signed = false)?.let { o ->
            (o["entries"] as? JsonArray).orEmpty().mapNotNull(::parseItem) to (o["total"]?.jsonPrimitive?.intOrNull ?: 0)
        }

    suspend fun vote(itemId: String, value: Int) = call(HttpMethod.Post, "/api/queue/${itemId.encodeURLPathPart()}/vote", """{"value":$value}""")

    suspend fun playlists(mediaId: String): RadioPlaylists? = get("/api/playlists?mediaIds=${mediaId.encodeURLParameter()}")?.let { o ->
        val list = (o["playlists"] as? JsonArray).orEmpty().mapNotNull { it as? JsonObject }
        val holding = ((o["memberships"] as? JsonObject)?.get(mediaId) as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.contentOrNull }.toSet()
        RadioPlaylists(
            likedId = list.firstOrNull { it["builtIn"]?.jsonPrimitive?.booleanOrNull == true }?.radioText("id"),
            all = list.mapNotNull { p -> (p.radioText("id") ?: return@mapNotNull null) to (p.radioText("name") ?: "") },
            memberships = holding,
        )
    }

    suspend fun save(playlistId: String, mediaId: String, on: Boolean) =
        call(if (on) HttpMethod.Put else HttpMethod.Delete, "/api/playlists/${playlistId.encodeURLPathPart()}/tracks/${mediaId.encodeURLPathPart()}")

    /** A new playlist; its id, or the refusal. */
    suspend fun createPlaylist(name: String) = call(HttpMethod.Post, "/api/playlists", """{"name":${JsonPrimitive(name)}}""")

    suspend fun search(words: String, provider: String): Pair<List<RadioSearchResult>, String?> {
        val reply = call(HttpMethod.Get, "/api/search?q=${words.encodeURLParameter()}&provider=${provider.encodeURLParameter()}")
        if (reply is RadioReply.Failed) return emptyList<RadioSearchResult>() to reply.message
        val body = (reply as RadioReply.Ok).body
        val results = (body["results"] as? JsonArray).orEmpty().mapNotNull { item ->
            val o = item as? JsonObject ?: return@mapNotNull null
            RadioSearchResult(
                provider = o.radioText("provider") ?: "",
                url = o.radioText("url") ?: return@mapNotNull null,
                title = o.radioText("title") ?: "",
                artist = o.radioText("artist") ?: "",
                durationSeconds = o["durationSeconds"]?.jsonPrimitive?.intOrNull ?: 0,
                thumbnailUrl = o.radioText("thumbnailUrl"),
                regions = (o["regions"] as? JsonObject)?.let { r ->
                    fun codes(key: String) = (r[key] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.contentOrNull?.uppercase() }?.toSet()
                    RadioRegions(codes("allowed"), codes("blocked"))
                },
            )
        }
        val note = when (body.radioText("youtube")) {
            "empty" -> "YouTube gave nothing for these words."
            "failed" -> "YouTube's search failed; these are SoundCloud's."
            else -> null
        }
        return results to note
    }

    suspend fun add(slug: String, url: String) = call(HttpMethod.Post, "/api/stations/${slug.encodeURLPathPart()}/queue", """{"url":${JsonPrimitive(url)}}""")
    suspend fun seat(slug: String, take: Boolean) = call(if (take) HttpMethod.Put else HttpMethod.Delete, "/api/stations/${slug.encodeURLPathPart()}/queue/seat")
    suspend fun stillHere(slug: String) = call(HttpMethod.Post, "/api/stations/${slug.encodeURLPathPart()}/queue/still-here")
    suspend fun withdraw(itemId: String) = call(HttpMethod.Post, "/api/queue/withdraw", """{"ids":[${JsonPrimitive(itemId)}]}""")
    suspend fun move(itemId: String, to: Int) = call(HttpMethod.Patch, "/api/queue/order", """{"ids":[${JsonPrimitive(itemId)}],"to":$to}""")
    suspend fun dismissNotice(itemId: String) = call(HttpMethod.Delete, "/api/queue/${itemId.encodeURLPathPart()}/notice")
    suspend fun presence(slug: String, listening: Boolean) = call(HttpMethod.Post, "/api/stations/${slug.encodeURLPathPart()}/presence", """{"listening":$listening}""")
    suspend fun signOut() = call(HttpMethod.Post, "/api/auth/logout")

    companion object {
        const val API = "https://radio-api.strawwaffle.dev"
        const val SITE = "https://strawwaffle.dev/dgg-radio/"
        /** Where the app signs in: DGG Radio's own page, in Glorp's sign-in view. */
        const val CONNECT = "https://strawwaffle.dev/dgg-radio/embed/connect-app/?app=glorp"
        /** Where that page goes once allowed, the token in its fragment. */
        const val CONNECTED = "https://strawwaffle.dev/dgg-radio/embed/connect-app/done/"
    }
}

internal fun JsonObject.radioText(key: String): String? = (this[key] as? JsonPrimitive)?.contentOrNull

private fun JsonElement?.time(): Long? = (this as? JsonPrimitive)?.contentOrNull?.let { runCatching { Instant.parse(it).toEpochMilliseconds() }.getOrNull() }

private fun parseItem(e: JsonElement?): RadioItem? {
    val o = e as? JsonObject ?: return null
    val m = o["media"] as? JsonObject ?: return null
    val by = o["requestedBy"] as? JsonObject
    return RadioItem(
        id = o.radioText("id") ?: return null,
        media = RadioMedia(
            id = m.radioText("id") ?: return null,
            provider = m.radioText("provider") ?: "",
            providerMediaId = m.radioText("providerMediaId") ?: "",
            url = m.radioText("canonicalUrl") ?: "",
            title = m.radioText("title") ?: "",
            artist = m.radioText("artist") ?: "",
            durationSeconds = m["durationSeconds"]?.jsonPrimitive?.intOrNull ?: 0,
            thumbnailUrl = m.radioText("thumbnailUrl"),
        ),
        requestedBy = by?.radioText("username"),
        requestedById = by?.radioText("id"),
        startedAt = o["startedAt"].time(),
        upvotes = o["upvotes"]?.jsonPrimitive?.intOrNull ?: 0,
        downvotes = o["downvotes"]?.jsonPrimitive?.intOrNull ?: 0,
        myVote = o["myVote"]?.jsonPrimitive?.intOrNull ?: 0,
        away = o["away"]?.jsonPrimitive?.booleanOrNull == true,
    )
}

/** A station snapshot; [now] is this phone's clock when it arrived (for the clock offset). */
internal fun parseRadioSnapshot(o: JsonObject, now: Long = kotlin.time.Clock.System.now().toEpochMilliseconds()): RadioSnapshot? {
    val station = o["station"] as? JsonObject ?: return null
    val me = o["me"] as? JsonObject
    val settings = o["settings"] as? JsonObject
    return RadioSnapshot(
        slug = station.radioText("slug") ?: return null,
        name = station.radioText("name") ?: "DGG Radio",
        revision = o["revision"]?.jsonPrimitive?.longOrNull ?: 0,
        clockOffsetMs = o["serverTime"].time()?.let { it - now } ?: 0,
        onAir = o["onAir"]?.jsonPrimitive?.booleanOrNull != false,
        listenerCount = o["listenerCount"]?.jsonPrimitive?.intOrNull ?: 0,
        me = me?.radioText("username"),
        meId = me?.radioText("id"),
        current = parseItem(o["current"]),
        queue = (o["queue"] as? JsonArray).orEmpty().mapNotNull(::parseItem),
        myQueue = (o["myQueue"] as? JsonArray).orEmpty().mapNotNull(::parseItem),
        inQueue = o["inQueue"]?.jsonPrimitive?.booleanOrNull == true,
        stillHereUntil = (o["stillHere"] as? JsonObject)?.get("expiresAt").time(),
        queueNotice = o.radioText("queueNotice"),
        myNotices = (o["myNotices"] as? JsonArray).orEmpty().mapNotNull { n ->
            val no = n as? JsonObject ?: return@mapNotNull null
            RadioNotice(no.radioText("queueItemId") ?: return@mapNotNull null, no.radioText("title") ?: "", no.radioText("message") ?: "")
        },
        description = settings?.radioText("description").orEmpty().trim(),
        rules = (o["rules"] as? JsonArray).orEmpty().mapNotNull { r ->
            val rule = r as? JsonObject ?: return@mapNotNull null
            RadioRule(rule.radioText("name") ?: return@mapNotNull null, rule.radioText("description").orEmpty().trim(), (rule["station"] as? JsonObject)?.radioText("name"))
        },
        country = settings?.radioText("targetCountry"),
        limit = settings?.get("maxDurationSeconds")?.jsonPrimitive?.intOrNull?.let { max ->
            val shared = o["durationLimit"] as? JsonObject
            RadioLimit(max, shared?.get("seconds")?.jsonPrimitive?.intOrNull ?: max, shared?.get("people")?.jsonPrimitive?.intOrNull ?: 0)
        },
    )
}

/** `#token=…&expiresAt=…&username=…` from DGG Radio's "connected" page: token and name, or null (cancelled or not that page). */
fun radioConnected(address: String): Pair<String, String?>? {
    if (!address.startsWith(RadioApi.CONNECTED)) return null
    val fragment = address.substringAfter('#', "")
    val parts = fragment.split('&').mapNotNull { p -> p.split('=', limit = 2).takeIf { it.size == 2 }?.let { it[0] to it[1].decodeURLPart() } }.toMap()
    val token = parts["token"]?.takeIf { it.isNotBlank() } ?: return null
    return token to parts["username"]
}

private fun String.decodeURLPart(): String = decodeURLQueryComponent(plusIsSpace = true)
