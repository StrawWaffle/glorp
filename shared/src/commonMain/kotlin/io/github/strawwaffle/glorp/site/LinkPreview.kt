package io.github.strawwaffle.glorp.site

import io.github.strawwaffle.glorp.chat.ChatSocket
import io.github.strawwaffle.glorp.chat.chatJson
import io.github.strawwaffle.glorp.video.LinkersStream
import io.github.strawwaffle.glorp.video.PicartoStream
import io.ktor.client.HttpClient
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpHeaders
import io.ktor.http.Url
import io.ktor.http.isSuccess
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject

/**
 * The previews chat-gui shows when a link is hovered (its linkpreview.js),
 * shown here when a link is tapped: YouTube's thumbnail, title and channel,
 * an X post's author, text and first picture (from api.fxtwitter.com), and
 * pictures from the hosts chat-gui trusts (or any host, with the site's
 * "preview images" setting), and from Glorp's own upload hosts once asked
 * for ([pictureAskHost]). Rumble gets one too, from its oEmbed, and
 * channels on Linkers Streaming and Picarto, from their own lookups.
 *
 * Nothing is asked of anyone until the link is tapped.
 */
sealed interface LinkPreview {
    data class Video(val title: LinkTitles.Title, val embed: Embed?) : LinkPreview
    data class Post(val name: String, val handle: String, val text: String, val image: String?) : LinkPreview
    data class Picture(val url: String) : LinkPreview
}

/** What a preview would come from, worked out from the link alone. */
sealed interface PreviewKind {
    data object Video : PreviewKind
    /**
     * A live-streaming channel on a platform bigscreen doesn't have, by its
     * name: Linkers Streaming (null for the one the site features, see
     * [LinkersStream]) or Picarto ([PicartoStream]).
     */
    data class Stream(val platform: String, val channel: String?) : PreviewKind
    data class Post(val id: String) : PreviewKind
    data class Picture(val url: String) : PreviewKind
    /** A link with no preview of its own, held in a message: its address, and its title if chat has it already. */
    data object Link : PreviewKind
}

/**
 * How the message holding a link is marked, as chat-gui reads it: a message
 * saying NSFL, NSFW or SPOILERS gets no picture or post preview until asked.
 */
enum class LinkFlag(val label: String) { Nsfl("NSFL"), Nsfw("NSFW"), Spoilers("spoilers") }

fun linkFlag(messageText: String): LinkFlag? = when {
    Regex("""\bNSFL\b""", RegexOption.IGNORE_CASE).containsMatchIn(messageText) -> LinkFlag.Nsfl
    Regex("""\bNSFW\b""", RegexOption.IGNORE_CASE).containsMatchIn(messageText) -> LinkFlag.Nsfw
    Regex("""\bSPOILERS\b""", RegexOption.IGNORE_CASE).containsMatchIn(messageText) -> LinkFlag.Spoilers
    else -> null
}

private val imageExtension = Regex("""\.(?:png|jpe?g|gif|webp|avif)$""", RegexOption.IGNORE_CASE)
private val imgurHosts = setOf("imgur.com", "www.imgur.com", "m.imgur.com")
private val imgurId = Regex("""^/(\w{5,8})(?:\.(?:gifv|mp4))?$""")

// Upload hosts that serve the file itself at a short link.
private val shortLinkHosts = setOf("catbox.moe", "files.catbox.moe", "kappa.lol", "gachi.gay", "femboy.beauty", "segs.lol")
private val shortLinkPath = Regex("""^/\w+$""")
// Chat's own list: chat-gui loads pictures only from these, since loading one shares the
// viewer's IP address with the site the poster picked.
private val chatImageHosts = imgurHosts + "i.imgur.com" + shortLinkHosts + "pbs.twimg.com"
// The domains of Glorp's own upload hosts (pages/upload-hosts.json) that chat-gui doesn't
// load from (dead hosts left out): pictures from them show in Glorp only once asked for,
// see [pictureAskHost].
private val uploadImageHosts by lazy {
    io.github.strawwaffle.glorp.upload.BUILT_IN_HOSTS.filter { it.flow != "gone" }
        .flatMap { it.linkHosts }.map { it.lowercase() }.toSet() - chatImageHosts
}
private val knownImageHosts by lazy { chatImageHosts + uploadImageHosts }

/**
 * The site a picture at [url] comes from, when Glorp must ask before loading
 * it: one of Glorp's upload sites that chat-gui doesn't load pictures from,
 * not in [allowed] (the sites the person said to always load from). Null
 * when it loads as before: a site on chat-gui's own list, or anything at all
 * with the site's "preview pictures from any site" ([anyHost]) on, since
 * that person chose to load from any site.
 */
fun pictureAskHost(url: String, anyHost: Boolean, allowed: Set<String>): String? {
    if (anyHost) return null
    val host = runCatching { Url(url).host.lowercase() }.getOrNull() ?: return null
    return host.takeIf { it in uploadImageHosts && it !in allowed }
}
private val xHosts = setOf("x.com", "www.x.com", "mobile.x.com", "twitter.com", "www.twitter.com", "mobile.twitter.com")
private val xPost = Regex("""^/\w{1,15}/status/(\d{2,19})""")

/** chat-gui's getImagePreviewUrl: only HTTPS, only known hosts unless [anyHost]. */
internal fun picturePreviewUrl(href: String, anyHost: Boolean): String? {
    val url = runCatching { Url(href) }.getOrNull() ?: return null
    if (url.protocol.name != "https") return null
    val host = url.host.lowercase()
    val path = url.encodedPath
    if (host in imgurHosts || host == "i.imgur.com") {
        imgurId.find(path)?.let { return "https://i.imgur.com/${it.groupValues[1]}m.jpg" }
    }
    if (host in shortLinkHosts && shortLinkPath.matches(path)) return href
    if (!anyHost && host !in knownImageHosts) return null
    return if (imageExtension.containsMatchIn(path)) href else null
}

internal fun xPostId(href: String): String? {
    val url = runCatching { Url(href) }.getOrNull() ?: return null
    if (url.host.lowercase() !in xHosts) return null
    return xPost.find(url.encodedPath)?.groupValues?.get(1)
}

/** Whether [href] gets a preview, and of what; null for a link that just opens. */
fun previewKind(href: String, anyHost: Boolean): PreviewKind? {
    if (mediaOf(href) != null) return PreviewKind.Video
    LinkersStream.linkOf(href)?.let { return PreviewKind.Stream(LinkersStream.PLATFORM, it.channel) }
    PicartoStream.channelOf(href)?.let { return PreviewKind.Stream(PicartoStream.PLATFORM, it) }
    xPostId(href)?.let { return PreviewKind.Post(it) }
    picturePreviewUrl(href, anyHost)?.let { return PreviewKind.Picture(it) }
    return null
}

/** Loads the preview for [href] (see [previewKind]); null when there's nothing to show. */
suspend fun loadLinkPreview(client: HttpClient, titles: LinkTitles, href: String, kind: PreviewKind): LinkPreview? = when (kind) {
    PreviewKind.Video -> titles.load(href)?.let { LinkPreview.Video(it, youtubeEmbed(href)) }
    is PreviewKind.Post -> loadXPost(client, kind.id)
    is PreviewKind.Picture -> LinkPreview.Picture(kind.url)
    PreviewKind.Link -> titles.titleOf(href)?.let { LinkPreview.Video(it.copy(title = linkTitleText(it, href), channel = null), null) }
    is PreviewKind.Stream -> try {
        when (kind.platform) {
            PicartoStream.PLATFORM -> kind.channel?.let { PicartoStream.info(client, it, ChatSocket.USER_AGENT) }?.let(::picartoPreview)
            else -> LinkersStream.info(client, kind.channel, ChatSocket.USER_AGENT)?.let(::linkersPreview)
        }
    } catch (e: CancellationException) {
        throw e
    } catch (_: Exception) {
        null
    }
}

/** An X post from api.fxtwitter.com, as chat-gui asks it; null when it can't be had. */
suspend fun loadXPost(client: HttpClient, id: String): LinkPreview.Post? = try {
    val response = client.get("https://api.fxtwitter.com/status/$id") { header(HttpHeaders.UserAgent, ChatSocket.USER_AGENT) }
    if (response.status.isSuccess()) parseXPost(response.bodyAsText()) else null
} catch (e: CancellationException) {
    throw e
} catch (_: Exception) {
    null
}

/** A Linkers channel's card: what it's called, whether it's on, and Watch while it is. */
internal fun linkersPreview(info: LinkersStream.Info): LinkPreview.Video {
    val status = when {
        !info.live -> "offline"
        info.viewers != null -> "live, ${info.viewers} watching"
        else -> "live"
    }
    return LinkPreview.Video(
        LinkTitles.Title(info.title ?: "${info.name}'s stream", "${info.name} · $status", LinkersStream.PLATFORM),
        Embed(LinkersStream.PLATFORM, info.slug).takeIf { info.live },
    )
}

/** A Picarto channel's card, as a Linkers one; a private stream gets no Watch, since only those it lets in can see it. */
internal fun picartoPreview(info: PicartoStream.Info): LinkPreview.Video {
    val status = when {
        !info.live -> "offline"
        info.private -> "live, private"
        info.viewers != null -> "live, ${info.viewers} watching"
        else -> "live"
    } + if (info.adult) ", 18+" else ""
    return LinkPreview.Video(
        LinkTitles.Title(info.title ?: "${info.name}'s stream", "${info.name} · $status", PicartoStream.PLATFORM),
        Embed(PicartoStream.PLATFORM, info.name).takeIf { info.playlist != null },
    )
}

/** A YouTube video plays in Glorp's own player, from where the link starts. */
internal fun youtubeEmbed(href: String): Embed? =
    mediaOf(href)?.takeIf { it.platform == "youtube" }?.let {
        Embed("youtube", it.key.removePrefix("youtube:"), youtubeStart(href).takeIf { s -> s > 0 })
    }

/** api.fxtwitter.com: `{tweet: {author: {name, screen_name}, text, media: {all: [{type, url, thumbnail_url}]}}}`. */
internal fun parseXPost(body: String): LinkPreview.Post? = runCatching {
    val tweet = chatJson.parseToJsonElement(body).jsonObject["tweet"] as? JsonObject ?: return null
    val author = tweet["author"] as? JsonObject ?: return null
    fun JsonObject.str(key: String) = (this[key] as? JsonPrimitive)?.contentOrNull
    val media = ((tweet["media"] as? JsonObject)?.get("all") as? JsonArray)?.firstOrNull() as? JsonObject
    val image = media?.let { if (it.str("type") == "photo") it.str("url") else it.str("thumbnail_url") }
    LinkPreview.Post(
        name = author.str("name") ?: return null,
        handle = author.str("screen_name") ?: return null,
        text = tweet.str("text").orEmpty(),
        image = image?.takeIf { it.startsWith("https://") },
    )
}.getOrNull()
