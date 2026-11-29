package io.github.strawwaffle.glorp.video

import io.github.strawwaffle.glorp.chat.chatJson
import io.ktor.client.HttpClient
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.parameter
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpHeaders
import io.ktor.http.Url
import io.ktor.http.isSuccess
import kotlinx.serialization.Serializable

/**
 * Linkers Streaming (linkers.ooo/streaming): community streams, played from
 * one public HLS playlist per broadcast. Bigscreen doesn't know it, so it's
 * reached from links in chat only, as the embed `linkers/<channel>`, which
 * Glorp never reports to the site as what it's watching.
 *
 * Each broadcast has one quality, 1080p at about 9 Mbit/s, in 12-second
 * segments. A streamer who reconnects starts a new broadcast at a new
 * address: the old one stops, the player gives up, and the lookup run again
 * finds the new one. Nothing is polled while it plays.
 */
object LinkersStream {
    const val PLATFORM = "linkers"
    private const val ORIGIN = "https://linkers.ooo"

    /** A channel's name in a link to it, or null. */
    private val slug = Regex("""[A-Za-z0-9_-]{1,64}""")

    /** A link to a stream on Linkers: a channel, or [channel] null for the one the site features. */
    data class Link(val channel: String?)

    /**
     * The stream a link points at: `linkers.ooo/streaming/channels/<name>`,
     * its player-only `/streaming/embed/channels/<name>`, the streamer's
     * profile `/user/<name>`, where the site shows the stream, or the
     * streaming page itself, `/streaming`, which shows the featured channel.
     * A profile whose owner has no channel has nothing to look up, which the
     * lookup finds out.
     */
    fun linkOf(href: String): Link? {
        val url = runCatching { Url(href) }.getOrNull() ?: return null
        if (url.host.removePrefix("www.").lowercase() != "linkers.ooo") return null
        val parts = url.encodedPath.trim('/').split('/')
        val name = when {
            parts == listOf("streaming") -> return Link(null)
            parts.size == 3 && parts[0] == "streaming" && parts[1] == "channels" -> parts[2]
            parts.size == 4 && parts[0] == "streaming" && parts[1] == "embed" && parts[2] == "channels" -> parts[3]
            parts.size == 2 && parts[0] == "user" -> parts[1]
            else -> return null
        }
        return name.takeIf { slug.matches(it) }?.let { Link(it.lowercase()) }
    }

    /** The site's player on its own, for when there's no stream the app can play. */
    fun playerUrl(channel: String) = "$ORIGIN/streaming/embed/channels/$channel"

    @Serializable
    private class Bootstrap(val channel: Channel? = null)

    @Serializable
    private class Channel(
        val name: String? = null,
        val slug: String? = null,
        val title: String? = null,
        val state: String? = null,
        val viewerCount: Int? = null,
        val playback: Descriptor? = null,
    )

    @Serializable
    private class Descriptor(val url: String? = null, val protocol: String? = null)

    /** What the site says about a channel. */
    data class Info(
        /** Its name in links, which the embed is made from. */
        val slug: String,
        val name: String,
        val title: String?,
        /** Live, or reconnecting with the last broadcast still playable. */
        val live: Boolean,
        val viewers: Int?,
        /** The broadcast's HLS playlist while live. */
        val playlist: String?,
    )

    /** Reads the site's `/streaming/api/v1/bootstrap` answer for [channel], or for the featured one. */
    internal fun parse(body: String, channel: String?): Info? {
        val found = chatJson.decodeFromString<Bootstrap>(body).channel ?: return null
        val slug = found.slug?.lowercase()?.takeIf { this.slug.matches(it) } ?: return null
        // Asked for a channel it doesn't have, the site may answer with its featured one instead.
        if (channel != null && slug != channel.lowercase()) return null
        val playlist = found.playback?.takeIf { it.protocol == "hls" }?.url?.takeIf { it.startsWith("https://") }
        val live = found.state in setOf("live", "reconnecting") && playlist != null
        return Info(
            slug = slug,
            name = found.name?.takeIf { it.isNotBlank() } ?: slug,
            title = found.title?.takeIf { it.isNotBlank() },
            live = live,
            viewers = found.viewerCount?.takeIf { live },
            playlist = playlist.takeIf { live },
        )
    }

    /**
     * The page's own lookup, made once: null when there's no such channel or
     * the site can't be reached. Without a [channel], the featured one. Its watch page also sends a viewer id, which
     * the site may count viewers by; the app sends none.
     */
    suspend fun info(client: HttpClient, channel: String?, userAgent: String): Info? {
        val response = client.get("$ORIGIN/streaming/api/v1/bootstrap") {
            if (channel != null) parameter("channel", channel)
            header(HttpHeaders.UserAgent, userAgent)
            header(HttpHeaders.Accept, "application/json")
        }
        if (!response.status.isSuccess()) return null
        return parse(response.bodyAsText(), channel)
    }

    /** The channel as the native player wants it. */
    suspend fun resolve(client: HttpClient, channel: String, userAgent: String): Resolution {
        val info = info(client, channel, userAgent) ?: return Resolution.Web
        val playlist = info.playlist
        return if (info.live && playlist != null) {
            Resolution.Native(Playable(playlist, info.title ?: info.name, live = true))
        } else {
            Resolution.Offline(info.name)
        }
    }
}
