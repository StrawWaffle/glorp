package io.github.strawwaffle.glorp.site

/** kick.com's own pages, which aren't channels: these links go on to the browser. */
private val kickPages = setOf(
    "about", "api", "app", "auth", "blog", "browse", "categories", "category", "clips", "community-guidelines",
    "contact", "dashboard", "dmca-policy", "following", "help", "login", "popout", "privacy-policy", "search",
    "settings", "signup", "subscriptions", "terms-of-service", "video", "videos", "wallet",
)

private val kickChannel = Regex("""[A-Za-z0-9_-]{2,40}""")
private val kickVideoId = Regex("""[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}""")

/**
 * What Glorp plays for a kick.com link opened from another app: a channel
 * (`kick.com/destiny`, live) or one of its recordings
 * (`kick.com/destiny/videos/<id>`, with `?t=` seconds if given). Anything
 * else (clips, categories, Kick's own pages) is null, for the browser.
 */
fun kickLinkEmbed(url: String): Embed? {
    val m = Regex("""^https?://(?:www\.|m\.)?kick\.com(/[^?#]*)?(?:\?([^#]*))?""", RegexOption.IGNORE_CASE).find(url.trim()) ?: return null
    val path = m.groupValues[1].trim('/').split('/').filter { it.isNotEmpty() }
    val query = m.groupValues[2].split('&').associate { it.substringBefore('=') to it.substringAfter('=', "") }
    if ("clip" in query) return null // a clip shown over the channel's page
    val channel = path.firstOrNull() ?: return null
    if (!kickChannel.matches(channel) || channel.lowercase() in kickPages) return null
    return when {
        path.size == 1 -> Embed("kick", channel.lowercase())
        path.size == 3 && path[1] == "videos" && kickVideoId.matches(path[2]) ->
            Embed("kick-vod", "${channel.lowercase()}/${path[2].lowercase()}", query["t"]?.toIntOrNull()?.takeIf { it > 0 })
        else -> null
    }
}
