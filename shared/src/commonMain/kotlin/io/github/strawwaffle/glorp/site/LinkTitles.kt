package io.github.strawwaffle.glorp.site

import androidx.compose.runtime.mutableStateMapOf
import io.github.strawwaffle.glorp.chat.ChatSocket
import io.github.strawwaffle.glorp.chat.chatJson
import io.ktor.client.HttpClient
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.Url
import io.ktor.http.encodeURLParameter
import io.ktor.http.isSuccess
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlin.time.Duration
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds
import kotlin.time.TimeMark
import kotlin.time.TimeSource

/**
 * Titles for links in chat (Settings → Chat, "Links show their title"), from
 * each platform's own public lookup, with no key, login or cookie:
 *
 * - YouTube and Rumble videos, Vimeo, SoundCloud, Spotify and TikTok: their oEmbed;
 * - Reddit posts: reddit.com's oEmbed;
 * - X posts: api.fxtwitter.com, as chat-gui's own preview asks it;
 * - Kick videos: kick.com's video lookup, which the player already uses.
 *
 * What it costs: a link is looked up only once its line is placed on screen
 * with the app in front (see [request]), each one once, two at a time, and
 * the last [KEEP] answers are remembered (failures too, so a dead link is
 * asked once). A host that answers 429 is left alone for a while
 * ([Retry-After], or [REST]). Every request names the app in its
 * User-Agent, as the chat connection does.
 */
class LinkTitles(private val client: HttpClient, private val scope: CoroutineScope) {
    /**
     * A link's title as it reads in chat (see [linkTitleText]). [channel] is
     * who made it (a channel, an author, `r/sub` or `@handle`); [by] the
     * poster, where a card shows one apart (Reddit's `u/name`).
     */
    data class Title(
        val title: String,
        val channel: String?,
        val platform: String,
        val thumbnail: String? = null,
        val by: String? = null,
    )

    /** Off: [request] asks nothing (the setting is off). [load] still answers a tap. */
    var on = true

    // Null: asked, and there's nothing to show (gone, private, offline).
    private val known = mutableStateMapOf<String, Title?>()
    // Oldest use first.
    private val order = ArrayDeque<String>()
    private val gate = Semaphore(2)
    private val resting = HashMap<String, TimeMark>()

    /** The title for [url], once known; reading it redraws when it arrives. */
    fun titleOf(url: String): Title? = titledOf(url)?.let { known[it.key] }

    /** [url]'s title, looked up now if it isn't known (for a preview or a card, opened or shown on screen). */
    suspend fun load(url: String): Title? {
        val media = titledOf(url) ?: return null
        if (media.key in known) return known[media.key].also { touch(media.key) }
        val title = ask(media) ?: return null
        keep(media.key, title.value)
        return title.value
    }

    /** Looks up [url]'s title unless that's been done or is under way. */
    fun request(url: String) {
        if (!on) return
        val media = titledOf(url) ?: return
        if (media.key in known || media.key in order) { touch(media.key); return }
        if (isResting(media.host)) return
        order.addLast(media.key)
        trim()
        scope.launch {
            val title = ask(media)
            if (title == null) order.remove(media.key) // Not answered (resting): may be asked again later.
            else if (media.key in order) known[media.key] = title.value
        }
    }

    /** One answer per link; null when the host asked to wait, so nothing is remembered. */
    private class Answer(val value: Title?)

    private suspend fun ask(media: Media): Answer? = gate.withPermit {
        if (isResting(media.host)) return null
        try {
            val response = client.get(media.request) {
                header(HttpHeaders.UserAgent, ChatSocket.USER_AGENT)
                // Kick's video lookup is gone; its video page names the video instead.
                header(HttpHeaders.Accept, if (media.platform == "kick") "text/html" else "application/json")
            }
            if (response.status == HttpStatusCode.TooManyRequests) {
                rest(media.host, response)
                return null
            }
            Answer(if (response.status.isSuccess()) parseTitle(media, response.bodyAsText()) else null)
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            Answer(null)
        }
    }

    private fun rest(host: String, response: HttpResponse) {
        val wait = response.headers[HttpHeaders.RetryAfter]?.trim()?.toLongOrNull()?.seconds?.coerceIn(30.seconds, 60.minutes) ?: REST
        resting[host] = TimeSource.Monotonic.markNow() + wait
    }

    private fun isResting(host: String): Boolean {
        val until = resting[host] ?: return false
        if (until.hasPassedNow()) { resting.remove(host); return false }
        return true
    }

    private fun keep(key: String, title: Title?) {
        known[key] = title
        order.remove(key)
        order.addLast(key)
        trim()
    }

    private fun touch(key: String) {
        if (order.lastOrNull() == key || !order.remove(key)) return
        order.addLast(key)
    }

    private fun trim() {
        while (order.size > KEEP) known.remove(order.removeFirst())
    }

    internal companion object {
        const val KEEP = 300
        val REST: Duration = 10.minutes
    }
}

/**
 * A link with a title to look up. [key] is the same for different spellings
 * of one link; [request] is the lookup, [host] what a 429 rests.
 */
internal class Media(val key: String, val platform: String, val page: String, val request: String) {
    val host: String get() = runCatching { Url(request).host }.getOrDefault(request)
}

private fun oembed(endpoint: String, page: String, json: Boolean = false) =
    endpoint + "?" + (if (json) "format=json&" else "") + "url=" + page.encodeURLParameter()

private val youtube = Regex("""^https?://(?:www\.|m\.|music\.)?(?:youtube\.com/(?:watch\?(?:[^#\s]*&)?v=|shorts/|live/|embed/)|youtu\.be/)([\w-]{11})""", RegexOption.IGNORE_CASE)
private val rumble = Regex("""^https?://(?:www\.)?rumble\.com/(v[a-z0-9]+-[^?#\s]*\.html)""", RegexOption.IGNORE_CASE)
private val reddit = Regex("""^https?://(?:www\.|old\.|new\.|np\.|m\.)?reddit\.com/(?:r/(\w{2,21})/)?comments/([a-z0-9]{4,10})(?:/([^/?#\s]+))?""", RegexOption.IGNORE_CASE)
private val soundcloud = Regex("""^https?://(?:www\.|m\.)?soundcloud\.com/([\w-]+)/(sets/)?([\w-]+)/?(?:[?#]|$)""", RegexOption.IGNORE_CASE)
private val spotify = Regex("""^https?://open\.spotify\.com/(?:intl-[\w-]+/)?(track|album|playlist|episode|show|artist)/([A-Za-z0-9]{22})""")
private val vimeo = Regex("""^https?://(?:www\.|player\.)?vimeo\.com/(?:video/|channels/[\w-]+/)?(\d{6,12})(?:/([0-9a-f]{6,20}))?(?:[/?#]|$)""", RegexOption.IGNORE_CASE)
private val tiktok = Regex("""^https?://(?:www\.|m\.)?tiktok\.com/@([\w.-]{2,24})/video/(\d{8,20})""", RegexOption.IGNORE_CASE)
private val kickVideo = Regex("""^https?://(?:www\.)?kick\.com/([\w-]+)/videos/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})""", RegexOption.IGNORE_CASE)

// A profile's own pages on SoundCloud, not a track or a set.
private val soundcloudPages = setOf(
    "discover", "search", "stream", "you", "upload", "charts", "pages", "settings", "messages", "notifications", "people", "tags", "mobile",
)
private val soundcloudTabs = setOf("tracks", "albums", "sets", "likes", "reposts", "followers", "following", "popular-tracks", "comments", "spotlight")

/** A YouTube or Rumble video link: the ones that preview as videos and play here. */
internal fun mediaOf(url: String): Media? = titledOf(url)?.takeIf { it.platform == "youtube" || it.platform == "rumble" }

/** A link whose title can be looked up, on any platform in [LinkTitles]. */
internal fun titledOf(url: String): Media? {
    youtube.find(url)?.let {
        val id = it.groupValues[1]
        val page = "https://www.youtube.com/watch?v=$id"
        return Media("youtube:$id", "youtube", page, oembed("https://www.youtube.com/oembed", page, json = true))
    }
    rumble.find(url)?.let {
        val path = it.groupValues[1]
        val page = "https://rumble.com/$path"
        return Media("rumble:${path.lowercase()}", "rumble", page, oembed("https://rumble.com/api/Media/oembed.json", page))
    }
    reddit.find(url)?.let {
        val (sub, id, slug) = it.destructured
        val page = "https://www.reddit.com/" + (if (sub.isNotEmpty()) "r/$sub/" else "") + "comments/$id/" + (if (slug.isNotEmpty()) "$slug/" else "")
        return Media("reddit:${id.lowercase()}", "reddit", page, oembed("https://www.reddit.com/oembed", page))
    }
    xPostId(url)?.let { id ->
        return Media("x:$id", "x", url, "https://api.fxtwitter.com/status/$id")
    }
    soundcloud.find(url)?.let {
        val (user, sets, name) = it.destructured
        if (user.lowercase() in soundcloudPages || (sets.isEmpty() && name.lowercase() in soundcloudTabs)) return@let
        val page = "https://soundcloud.com/$user/$sets$name"
        return Media("soundcloud:${(user + "/" + sets + name).lowercase()}", "soundcloud", page, oembed("https://soundcloud.com/oembed", page, json = true))
    }
    spotify.find(url)?.let {
        val (kind, id) = it.destructured
        val page = "https://open.spotify.com/$kind/$id"
        return Media("spotify:$kind/$id", "spotify", page, oembed("https://open.spotify.com/oembed", page))
    }
    vimeo.find(url)?.let {
        val (id, hash) = it.destructured
        val page = "https://vimeo.com/$id" + (if (hash.isNotEmpty()) "/$hash" else "")
        return Media("vimeo:$id", "vimeo", page, oembed("https://vimeo.com/api/oembed.json", page))
    }
    tiktok.find(url)?.let {
        val (user, id) = it.destructured
        val page = "https://www.tiktok.com/@$user/video/$id"
        return Media("tiktok:$id", "tiktok", page, oembed("https://www.tiktok.com/oembed", page))
    }
    kickVideo.find(url)?.let {
        val channel = it.groupValues[1].lowercase()
        val id = it.groupValues[2].lowercase()
        // The video's page (about 0.5 MB): Kick's video lookup no longer answers.
        val page = "https://kick.com/$channel/videos/$id"
        return Media("kick:$id", "kick", page, page)
    }
    return null
}

internal fun parseTitle(media: Media, body: String): LinkTitles.Title? = when (media.platform) {
    "reddit" -> parseReddit(body, reddit.find(media.page)?.groupValues?.get(1)?.takeIf { it.isNotEmpty() })
    "x" -> parseXTitle(body)
    "tiktok" -> parseTiktok(body)
    "kick" -> parseKickVideo(body, kickVideo.find(media.page)?.groupValues?.get(1))
    "soundcloud" -> parseOembed(body, "soundcloud")?.let { t ->
        // SoundCloud titles say "Track by Author" already.
        val by = t.channel?.let { " by $it" }
        if (by != null && t.title.endsWith(by) && t.title.length > by.length) t.copy(title = t.title.removeSuffix(by)) else t
    }
    "spotify" -> parseOembed(body, "spotify")?.copy(channel = null)
    else -> parseOembed(body, media.platform)
}

private fun JsonObject.str(key: String) = (this[key] as? JsonPrimitive)?.contentOrNull?.trim()?.takeIf { it.isNotEmpty() }

internal fun parseOembed(body: String, platform: String): LinkTitles.Title? = runCatching {
    val o = chatJson.parseToJsonElement(body).jsonObject
    val title = o.str("title") ?: return null
    LinkTitles.Title(title, o.str("author_name"), platform, o.str("thumbnail_url")?.takeIf { it.startsWith("https://") })
}.getOrNull()

/** reddit.com's oEmbed: `{title, author_name, html}`; the subreddit from the link, else from the html. */
internal fun parseReddit(body: String, sub: String?): LinkTitles.Title? = runCatching {
    val o = chatJson.parseToJsonElement(body).jsonObject
    val title = o.str("title") ?: return null
    val name = sub ?: o.str("html")?.let { Regex("""reddit\.com/r/(\w{2,21})/?"""").find(it)?.groupValues?.get(1) }
    LinkTitles.Title(title, name?.let { "r/$it" }, "reddit", by = o.str("author_name")?.let { "u/$it" })
}.getOrNull()

/** An X post's start, from api.fxtwitter.com (see [parseXPost]). */
internal fun parseXTitle(body: String): LinkTitles.Title? {
    val post = parseXPost(body) ?: return null
    val text = post.text.takeIf { it.isNotBlank() }?.let { shorten(it, TITLE_CHARS) } ?: "post"
    return LinkTitles.Title(text, "@${post.handle}", "x", post.image, by = post.name)
}

/** TikTok's oEmbed: `{title (the caption), author_name, author_unique_id, thumbnail_url}`. */
internal fun parseTiktok(body: String): LinkTitles.Title? = runCatching {
    val o = chatJson.parseToJsonElement(body).jsonObject
    val author = o.str("author_name") ?: o.str("author_unique_id") ?: return null
    val caption = o.str("title")?.let { shorten(it, TITLE_CHARS) } ?: "video"
    LinkTitles.Title(caption, author, "tiktok", o.str("thumbnail_url")?.takeIf { it.startsWith("https://") })
}.getOrNull()

/** A Kick video page's VideoObject name; [channel] from the link. */
internal fun parseKickVideo(html: String, channel: String?): LinkTitles.Title? {
    val title = io.github.strawwaffle.glorp.video.kickVideoPage(html)?.second?.trim()?.takeIf { it.isNotEmpty() } ?: return null
    return LinkTitles.Title(title, channel, "kick")
}

/** How long an X post's or a TikTok's text may run in a title, as the userscript cuts it. */
internal const val TITLE_CHARS = 80

/** [text] on one line, cut at a word to at most [max] characters with an ellipsis. */
internal fun shorten(text: String, max: Int): String {
    val flat = text.replace(Regex("""\s+"""), " ").trim()
    if (flat.length <= max) return flat
    val cut = flat.substring(0, max - 1)
    val space = cut.lastIndexOf(' ')
    return (if (space > max / 2) cut.substring(0, space) else cut).trimEnd(' ', ',', '.', ';', ':') + "…"
}

/**
 * How a titled link reads in chat: "r/sub: title", "@handle: text" and
 * "author: caption" for posts, "title · channel" for the rest, and a
 * YouTube link that starts part way through says where ("· from 1:23").
 */
fun linkTitleText(title: LinkTitles.Title, url: String): String {
    val base = when (title.platform) {
        "reddit", "x", "tiktok" -> title.channel?.let { "$it: ${title.title}" } ?: title.title
        else -> title.title + (title.channel?.let { " · $it" } ?: "")
    }
    val start = if (title.platform == "youtube") youtubeStart(url) else 0
    return if (start > 0) "$base · from ${clockOf(start)}" else base
}

private val startClock = Regex("""^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$""")

/**
 * Where in the video a YouTube link starts, in seconds, as the userscript's
 * `youtubeStart`: `t=` or `start=` in the query, or `#t=`, as 90, 90s or
 * 1h2m3s. 0 when it starts at the start.
 */
fun youtubeStart(url: String): Int {
    val parsed = runCatching { Url(url) }.getOrNull() ?: return 0
    val t = parsed.parameters["t"] ?: parsed.parameters["start"]
        ?: Regex("""(?:^|[#&])t=([^&]+)""").find(parsed.fragment)?.groupValues?.get(1) ?: return 0
    Regex("""^(\d+)s?$""").find(t)?.let { return it.groupValues[1].toIntOrNull() ?: 0 }
    val m = startClock.find(t) ?: return 0
    if (t.isEmpty()) return 0
    val (h, min, s) = m.destructured
    return (h.toIntOrNull() ?: 0) * 3600 + (min.toIntOrNull() ?: 0) * 60 + (s.toIntOrNull() ?: 0)
}

/** 83 → "1:23", 3723 → "1:02:03", as the userscript's `clockOf`. */
fun clockOf(seconds: Int): String {
    val h = seconds / 3600
    val m = seconds % 3600 / 60
    val s = seconds % 60
    val ss = s.toString().padStart(2, '0')
    return if (h > 0) "$h:${m.toString().padStart(2, '0')}:$ss" else "$m:$ss"
}
