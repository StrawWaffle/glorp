package io.github.strawwaffle.glorp.video

import io.github.strawwaffle.glorp.chat.chatJson
import io.ktor.client.HttpClient
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.Url
import io.ktor.http.contentType
import io.ktor.http.encodeURLParameter
import io.ktor.http.isSuccess
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject

/**
 * Picarto (picarto.tv): art streams, played from the public HLS playlist its
 * MistServer edges serve. Bigscreen doesn't know it, so it's reached from
 * links in chat only, as the embed `picarto/<channel>`, which Glorp never
 * reports to the site as what it's watching.
 *
 * The site's page asks its GraphQL API (`ptvintern.picarto.tv/ptvapi`) for
 * the channel and for the edge to play from; the edge serves the stream at
 * `/stream/hls/<stream name>/index.m3u8` without a token, cookie or Referer.
 * A broadcast has one quality, the streamer's own (often 1080p at 3 to 9
 * Mbit/s), in 2-second segments. Nothing is polled while it plays.
 */
object PicartoStream {
    const val PLATFORM = "picarto"
    private const val API = "https://ptvintern.picarto.tv/ptvapi"

    /** The page's own fallback, when the API names no edge. */
    private const val DEFAULT_EDGE = "https://edge1-us-losangeles.picarto.tv"

    private val name = Regex("""[A-Za-z0-9_]{1,40}""")
    private val streamName = Regex("""[A-Za-z0-9_+-]{1,64}""")

    /** First parts of the site's own pages, which aren't channels. */
    private val pages = setOf(
        "artwork", "chatpopout", "commission", "contests", "dashboard", "debut", "event", "explore", "feed", "following",
        "gallery", "group", "groups", "home", "images", "kudo", "mobilechat", "myfollowing", "not-found", "obschat",
        "payment", "post", "profile", "recaptcha", "register", "search", "settings", "shop", "site", "stream",
        "streampopout", "videopopout", "videos",
    )

    /**
     * The channel a link points at: `picarto.tv/<name>`, or its player on its
     * own, `/streampopout/<name>/public`. A private stream's popout carries
     * its token instead of `public`; that one isn't read.
     */
    fun channelOf(href: String): String? {
        val url = runCatching { Url(href) }.getOrNull() ?: return null
        if (url.host.removePrefix("www.").lowercase() != "picarto.tv") return null
        val parts = url.encodedPath.trim('/').split('/')
        val channel = when {
            parts.size == 1 && parts[0].lowercase() !in pages -> parts[0]
            parts.size in 2..3 && parts[0] == "streampopout" && parts.getOrNull(2).let { it == null || it == "public" } -> parts[1]
            else -> return null
        }
        return channel.takeIf { name.matches(it) }
    }

    /** The site's player on its own, for when there's no stream the app can play. */
    fun playerUrl(channel: String) = "https://picarto.tv/streampopout/$channel/public"

    @Serializable
    private class Answer(val data: Data? = null)

    @Serializable
    private class Data(val channel: Channel? = null, val getLoadBalancerUrl: Edge? = null)

    @Serializable
    private class Channel(
        val name: String? = null,
        val title: String? = null,
        val online: Boolean = false,
        val private: Boolean = false,
        val adult: Boolean = false,
        val viewers: Int? = null,
        val stream_name: String? = null,
    )

    @Serializable
    private class Edge(val url: String? = null)

    /** What the site says about a channel. */
    data class Info(
        /** Its name as the site writes it, which the embed is made from. */
        val name: String,
        val title: String?,
        val live: Boolean,
        /** Live, but only for those its streamer let in: the app can't play it. */
        val private: Boolean,
        val adult: Boolean,
        val viewers: Int?,
        /** The broadcast's HLS playlist while live and public. */
        val playlist: String?,
    )

    private val query = """
        query (${'$'}name: String!) {
          channel(name: ${'$'}name) { name title online private adult viewers stream_name }
          getLoadBalancerUrl(channel_name: ${'$'}name) { url }
        }
    """.trimIndent()

    /** Reads the API's answer to [query]; null for a channel it doesn't have. */
    internal fun parse(body: String): Info? {
        val data = chatJson.decodeFromString<Answer>(body).data ?: return null
        val found = data.channel ?: return null
        val name = found.name?.takeIf { name.matches(it) } ?: return null
        val playlist = found.stream_name?.takeIf { found.online && !found.private && streamName.matches(it) }?.let { stream ->
            "${edgeOf(data.getLoadBalancerUrl?.url)}/stream/hls/${stream.encodeURLParameter()}/index.m3u8"
        }
        return Info(
            name = name,
            title = found.title?.takeIf { it.isNotBlank() },
            live = found.online,
            private = found.private,
            adult = found.adult,
            viewers = found.viewers?.takeIf { found.online },
            playlist = playlist,
        )
    }

    /** The edge the API picked, over HTTPS as the page uses it (the API names it with `http://`). */
    private fun edgeOf(url: String?): String {
        val host = url?.let { runCatching { Url(it).host.lowercase() }.getOrNull() }
        return if (host != null && host.endsWith(".picarto.tv")) "https://$host" else DEFAULT_EDGE
    }

    /** The page's own lookup, made once: null when there's no such channel or the site can't be reached. */
    suspend fun info(client: HttpClient, channel: String, userAgent: String): Info? {
        if (!name.matches(channel)) return null
        val body = buildJsonObject {
            put("query", query)
            putJsonObject("variables") { put("name", channel) }
        }
        val response = client.post(API) {
            header(HttpHeaders.UserAgent, userAgent)
            header(HttpHeaders.Accept, "application/json")
            contentType(ContentType.Application.Json)
            setBody(body.toString())
        }
        if (!response.status.isSuccess()) return null
        return parse(response.bodyAsText())
    }

    /** The channel as the native player wants it. */
    suspend fun resolve(client: HttpClient, channel: String, userAgent: String): Resolution {
        val info = info(client, channel, userAgent) ?: return Resolution.Web
        val playlist = info.playlist
        return when {
            playlist != null -> Resolution.Native(Playable(playlist, info.title ?: info.name, live = true))
            info.live -> Resolution.Web
            else -> Resolution.Offline(info.name)
        }
    }
}
