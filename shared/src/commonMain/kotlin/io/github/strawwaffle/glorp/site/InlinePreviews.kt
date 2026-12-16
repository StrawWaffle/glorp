package io.github.strawwaffle.glorp.site

import io.ktor.http.Url

/**
 * Pictures and X posts shown under the message that links them, as the
 * userscript's "Show pictures and X posts in chat" does (its `inline`): off
 * unless turned on, and kept on this device. Links in a message marked NSFW
 * or NSFL are previewed only with their own setting; spoilers never.
 */
data class InlineOptions(
    val on: Boolean = false,
    val nsfw: Boolean = false,
    val nsfl: Boolean = false,
    /** The site's own "preview images from any site" (`previewallimages`). */
    val anyHost: Boolean = false,
    /** Video links as tiles, YouTube and Reddit as cards (each on unless turned off), a Reddit post's text (off). */
    val videos: Boolean = true,
    val youtube: Boolean = true,
    val reddit: Boolean = true,
    val redditText: Boolean = false,
)

/** One preview under a message, for the link [link]. */
sealed interface InlinePreview {
    val link: String

    /**
     * A picture: [url] is what shows under the message (an Imgur page's
     * thumbnail), [full] what opens large (that thumbnail's original).
     */
    data class Picture(override val link: String, val url: String, val full: String) : InlinePreview

    /** An X post, shown as a small card once api.fxtwitter.com has it. */
    data class Post(override val link: String, val id: String) : InlinePreview

    /** A video file ([url]: .mp4 or .webm; Imgur's .gifv as its .mp4), with Imgur's [thumb] when there is one; it plays in Glorp's player. */
    data class Video(override val link: String, val url: String, val thumb: String?, val host: String) : InlinePreview

    /** A YouTube video as a card (its picture); it plays in Glorp's player from where the link starts. */
    data class Youtube(override val link: String, val embed: io.github.strawwaffle.glorp.site.Embed) : InlinePreview

    /** A Reddit post as a card: subreddit, title, picture, and its text with [text]. */
    data class Reddit(override val link: String, val id: String, val text: Boolean) : InlinePreview
}

/**
 * A link to a video file Glorp plays: Imgur's .gifv/.mp4 (with its thumbnail),
 * or any https .mp4, or .webm where the player plays WebM (not iOS's AVPlayer:
 * there a .webm link stays a link).
 */
fun videoLink(link: String): InlinePreview.Video? {
    val url = runCatching { Url(link) }.getOrNull() ?: return null
    if (url.protocol.name != "https") return null
    val host = url.host.lowercase()
    if (host == "imgur.com" || host == "www.imgur.com" || host == "m.imgur.com" || host == "i.imgur.com") {
        val m = Regex("""^/(\w{5,8})\.(?:gifv|mp4)$""").find(url.encodedPath) ?: return null
        return InlinePreview.Video(link, "https://i.imgur.com/${m.groupValues[1]}.mp4", "https://i.imgur.com/${m.groupValues[1]}m.jpg", "Imgur")
    }
    if (!Regex("""\.(?:mp4|webm)$""", RegexOption.IGNORE_CASE).containsMatchIn(url.encodedPath)) return null
    if (url.encodedPath.endsWith(".webm", ignoreCase = true) &&
        io.github.strawwaffle.glorp.video.Playable.Format.Webm !in io.github.strawwaffle.glorp.ui.nativeFormats
    ) return null
    return InlinePreview.Video(link, link, null, host.removePrefix("www.").removePrefix("files."))
}

/** At most this many previews under one message, as the userscript's `INLINE_MAX`. */
const val INLINE_MAX = 2

/**
 * What to show under a message saying [messageText], whose links are
 * [links] in order, with [options]. Nothing at all while the feature is off,
 * so nothing is looked up.
 */
fun inlinePreviews(messageText: String, links: List<String>, options: InlineOptions): List<InlinePreview> {
    if (!options.on || links.isEmpty()) return emptyList()
    when (linkFlag(messageText)) {
        LinkFlag.Spoilers -> return emptyList()
        LinkFlag.Nsfl -> if (!options.nsfl) return emptyList()
        LinkFlag.Nsfw -> if (!options.nsfw) return emptyList()
        null -> {}
    }
    val out = ArrayList<InlinePreview>(INLINE_MAX)
    // The same thing linked twice in a message (a YouTube video at any time, a post, a
    // picture) gets one preview, as in the userscript (its `previewKey`).
    val seen = HashSet<String>()
    fun add(key: String, preview: InlinePreview) { if (seen.add(key)) out += preview }
    for (link in links) {
        if (out.size >= INLINE_MAX) break
        if (options.youtube) youtubeEmbed(link)?.let { add("youtube:${it.id}", InlinePreview.Youtube(link, it)); continue }
        if (options.reddit) redditPostId(link)?.let { add("reddit:$it", InlinePreview.Reddit(link, it, options.redditText)); continue }
        videoLink(link)?.let { if (options.videos) add("video:${it.url}", it); continue }
        val id = xPostId(link)
        if (id != null) {
            add("x:$id", InlinePreview.Post(link, id))
            continue
        }
        val url = picturePreviewUrl(link, options.anyHost) ?: continue
        add("picture:$url", InlinePreview.Picture(link, url, pictureOriginal(link, url)))
    }
    return out
}

/**
 * The userscript's `previewOriginal`: an Imgur page previewed by its
 * thumbnail opens as its original picture; anything else as it showed.
 * Imgur's .gifv and .mp4 are videos, which this doesn't play, so those
 * open as their thumbnail.
 */
internal fun pictureOriginal(link: String, shown: String): String {
    val url = runCatching { Url(link) }.getOrNull() ?: return shown
    val host = url.host.lowercase()
    if (host == "imgur.com" || host == "www.imgur.com" || host == "m.imgur.com" || host == "i.imgur.com") {
        val m = Regex("""^/(\w{5,8})(?:\.(gifv|mp4))?$""").find(url.encodedPath) ?: return shown
        if (m.groupValues[2].isEmpty()) return "https://i.imgur.com/${m.groupValues[1]}.jpg"
    }
    return shown
}
