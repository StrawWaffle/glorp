package io.github.strawwaffle.glorp.video

import io.github.strawwaffle.glorp.diag.AppLog
import io.github.strawwaffle.glorp.chat.chatJson
import io.github.strawwaffle.glorp.site.Embed
import io.ktor.client.HttpClient
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.http.encodeURLParameter
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.contentOrNull
import kotlin.random.Random
import io.ktor.client.request.header
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpHeaders
import io.ktor.http.encodeURLPathPart
import io.ktor.http.isSuccess
import kotlinx.serialization.Serializable

/** A stream the app's own player can play. */
data class Playable(
    /**
     * An HLS playlist with every quality (the player picks one), one MP4
     * file, or a DASH manifest (see [format]).
     */
    val hlsUrl: String,
    val title: String?,
    val live: Boolean,
    /** Where a recording starts, from a `?t=` in the link. */
    val startSeconds: Int? = null,
    val format: Format = Format.Hls,
    /** Sent with requests for the stream's media files (YouTube's recordings need them). */
    val headers: Map<String, String> = emptyMap(),
    /**
     * Which video this is, whatever address it was given this time: a
     * recording looked up again (its address expired) picks up where it was.
     */
    val key: String? = null,
    /**
     * Live from Amazon IVS (Kick) or Twitch, whose playlists name the
     * segments being made: the player can sit [LOW_LATENCY_TARGET_MS] behind
     * real time rather than three segments behind the playlist's end.
     */
    val lowLatency: Boolean = false,
    /**
     * A live stream whose broadcast is recorded as it goes (Kick, YouTube): finds that
     * recording, so the player can rewind further than the live playlist
     * reaches. Asked for once playback has started; null when it isn't there (yet).
     */
    val recording: (suspend () -> LiveRecording?)? = null,
) {
    enum class Format { Hls, Mp4, Dash, Webm }
}

/**
 * The current broadcast recorded so far: an HLS playlist that grows as the
 * stream goes on (`#EXT-X-PLAYLIST-TYPE:EVENT`, Kick), or a live DASH manifest
 * reaching hours back (YouTube, see [YouTubeDvr]). [startedAtMs] is the wall
 * clock at its first moment.
 */
data class LiveRecording(val url: String, val startedAtMs: Long, val format: Playable.Format = Playable.Format.Hls)

/** What looking up an embed found. */
sealed interface Resolution {
    data class Native(val playable: Playable) : Resolution
    /** The channel exists but isn't live. */
    data class Offline(val name: String) : Resolution
    /** No native way to play it (yet): use the platform's own player. */
    data object Web : Resolution
}

/**
 * Turns an embed into a stream the native player can play. Each platform's
 * lookup is the one its own site does; none of them is a published API, so a
 * failure falls back to the platform's web player rather than to nothing.
 */
/**
 * The recording's HLS playlist and title from a Kick video page's VideoObject
 * (`"contentUrl":"https://stream.kick.com/…/master.m3u8"`), or null.
 */
internal fun kickVideoPage(html: String): Pair<String, String?>? {
    val url = Regex(""""contentUrl"\s*:\s*"(https://stream\.kick\.com/[^"]+?\.m3u8)"""").find(html)?.groupValues?.get(1) ?: return null
    // The VideoObject's own name follows its "@type"; the page's first "name" is Kick's.
    val obj = html.indexOf("\"VideoObject\"").takeIf { it >= 0 }
    val title = obj?.let { Regex(""""name"\s*:\s*"((?:[^"\\]|\\.)*)"""").find(html, it)?.groupValues?.get(1) }
        ?.let { runCatching { chatJson.decodeFromString<String>("\"$it\"") }.getOrNull() }
    return url to title
}

/** Titles found while looking up what to play, by embed key, for the player's bar (the last few). */
object PlayerTitles {
    private val titles = androidx.compose.runtime.mutableStateMapOf<String, String>()

    fun put(key: String, title: String) {
        if (titles.size >= 20) titles.keys.firstOrNull()?.let(titles::remove)
        titles[key] = title
    }

    operator fun get(key: String): String? = titles[key]
}

class Resolver(
    private val client: HttpClient,
    private val youtube: YouTubePlugin? = null,
    private val soundcloud: SoundCloudPlugin? = null,
    /** What the platform's player plays: without DASH (AVPlayer, iOS), YouTube's recordings go to its web player. */
    formats: Set<Playable.Format> = io.github.strawwaffle.glorp.ui.nativeFormats,
) {
    private val dash = Playable.Format.Dash in formats

    /**
     * Without DASH: videos the plugin said were recordings, so the next look
     * goes straight to the web player instead of loading the plugin again
     * only to find that out. The last few ids, a few hundred bytes.
     */
    private val recordings = LinkedHashSet<String>()

    suspend fun resolve(embed: Embed): Resolution = try {
        when (embed.platform) {
            "kick" -> kick(embed.id)
            "kick-vod" -> kickVod(embed.id, embed.startSeconds)
            io.github.strawwaffle.glorp.community.DvrReplays.PLATFORM -> dvr(embed)
            "twitch" -> twitch(embed.id, vod = false)
            "twitch-vod" -> twitch(embed.id, vod = true, startSeconds = embed.startSeconds)
            "twitch-clip" -> twitchClip(embed.id)
            "youtube" -> youtube(embed.id, embed.startSeconds)
            "angelthump" -> angelThump(client, embed.id, io.github.strawwaffle.glorp.chat.ChatSocket.USER_AGENT)
            LinkersStream.PLATFORM -> LinkersStream.resolve(client, embed.id, io.github.strawwaffle.glorp.chat.ChatSocket.USER_AGENT)
            PicartoStream.PLATFORM -> PicartoStream.resolve(client, embed.id, io.github.strawwaffle.glorp.chat.ChatSocket.USER_AGENT)
            "rumble" -> rumble(client, embed.id, io.github.strawwaffle.glorp.chat.ChatSocket.USER_AGENT, embed.startSeconds)
            // A video file linked in chat (see site.videoLink): played as it is.
            RadioTracks.PLATFORM -> radioTrack(embed.id.substringAfter(':'))
            FILE_PLATFORM -> if (embed.id.startsWith("https://")) Resolution.Native(Playable(embed.id, null, live = false, format = fileFormat(embed.id), key = embed.id)) else Resolution.Web
            else -> Resolution.Web
        }.let { found ->
            // Every stream carries its embed, for the media notification's title (and a recording's place).
            if (found is Resolution.Native && found.playable.key == null) Resolution.Native(found.playable.copy(key = embed.key)) else found
        }
    } catch (e: kotlinx.coroutines.CancellationException) {
        throw e
    } catch (e: Exception) {
        AppLog.note("player", "couldn't look up ${embed.key}, using the web player", e)
        Resolution.Web
    }

    @Serializable
    private data class KickChannel(
        val slug: String = "",
        val playback_url: String? = null,
        val livestream: KickLive? = null,
        val user: KickUser? = null,
    )

    @Serializable
    private data class KickLive(val session_title: String? = null, val is_live: Boolean = false)

    @Serializable
    private data class KickUser(val username: String? = null)

    /**
     * kick.com's own channel lookup. Its answer carries `playback_url`, the
     * channel's HLS playlist (Amazon IVS) with every quality up to 1080p60:
     * the embedded Kick player is held to 360p, this isn't.
     */
    private suspend fun kick(slug: String): Resolution {
        val response = client.get("https://kick.com/api/v2/channels/${slug.encodeURLPathPart()}") {
            // Kick answers 403 to anything that doesn't look like a browser.
            header(HttpHeaders.UserAgent, BROWSER_USER_AGENT)
            header(HttpHeaders.Accept, "application/json")
        }
        if (!response.status.isSuccess()) return Resolution.Web
        val channel = chatJson.decodeFromString<KickChannel>(response.bodyAsText())
        val live = channel.livestream
        val url = channel.playback_url
        return when {
            live == null || !live.is_live -> Resolution.Offline(channel.user?.username ?: slug)
            url.isNullOrEmpty() -> Resolution.Web
            else -> Resolution.Native(
                Playable(url, live.session_title, live = true, lowLatency = true, recording = { kickRecording(slug) }),
            )
        }
    }

    @Serializable
    private data class KickInfo(val livestream: KickInfoLive? = null)

    @Serializable
    private data class KickInfoLive(val vod_id: String? = null, val start_time: String? = null)

    @Serializable
    private data class KickPlayback(val playback_url: KickPlaybackUrls? = null)

    @Serializable
    private data class KickPlaybackUrls(val dvr: String? = null)

    /**
     * The broadcast's recording so far, as Kick's own player finds it (and
     * kickstiny, which does the same in the browser): the channel's `/info`
     * names the broadcast's `vod_id`, and Kick's playback API answers with
     * its addresses, `dvr` among them. Neither is a published API; null when
     * either doesn't answer as expected, and the player keeps to the live
     * playlist's last half minute.
     */
    suspend fun kickRecording(slug: String): LiveRecording? {
        val info = client.get("https://kick.com/api/v2/channels/${slug.encodeURLPathPart()}/info") {
            header(HttpHeaders.UserAgent, BROWSER_USER_AGENT)
            header(HttpHeaders.Accept, "application/json")
        }
        if (!info.status.isSuccess()) return null
        val live = chatJson.decodeFromString<KickInfo>(info.bodyAsText()).livestream ?: return null
        val vod = live.vod_id?.takeIf { it.isNotBlank() } ?: return null
        val startedAt = kickTime(live.start_time) ?: return null
        val playback = client.post("https://web.kick.com/api/v1/stream/${vod.encodeURLPathPart()}/playback") {
            header(HttpHeaders.UserAgent, BROWSER_USER_AGENT)
            header(HttpHeaders.Accept, "application/json")
            contentType(ContentType.Application.Json)
            // Kick's player describes itself here; only these objects are required.
            setBody("""{"video_player":{"player":{}},"video_session":{},"user_session":{}}""")
        }
        if (!playback.status.isSuccess()) return null
        val url = chatJson.decodeFromString<KickPlayback>(playback.bodyAsText()).playback_url?.dvr
        return url?.takeIf { it.startsWith("https://") }?.let { LiveRecording(it, startedAt) }
    }

    /**
     * YouTube through FUTO's Grayjay plugin. Live streams come back as HLS.
     * Recordings come back as separate files for each quality and for the
     * audio, which become one DASH manifest; their requests are rewritten as
     * the plugin's request modifier does (see YouTubeRanges on Android).
     *
     * AVPlayer (iOS) plays the HLS but can't put separate picture and sound
     * files together, and the plugin offers no recording in one file or as
     * HLS, so there a recording plays in YouTube's web player. A link with a
     * start time is a recording, and one seen before is remembered: neither
     * waits for the plugin.
     */
    private suspend fun youtube(id: String, startSeconds: Int?): Resolution {
        val plugin = youtube ?: return Resolution.Web
        if (!Regex("[A-Za-z0-9_-]{11}").matches(id)) return Resolution.Web
        if (!dash && (startSeconds != null || id in recordings)) return Resolution.Web
        val details = plugin.details(id) ?: return Resolution.Web
        val live = details.live?.url
        if (details.isLive) {
            // Its HLS playlist reaches an hour back; YouTube's DVR, when found, twelve.
            return if (live != null) Resolution.Native(Playable(live, details.name, live = true, recording = { YouTubeDvr.find(client, id) })) else Resolution.Web
        }
        if (!dash) {
            recordings.remove(id)
            recordings.add(id)
            while (recordings.size > 50) recordings.remove(recordings.first())
            return Resolution.Web
        }
        val manifest = ytDashManifest(details) ?: return Resolution.Web
        return Resolution.Native(
            Playable(
                dataUri("application/dash+xml", manifest),
                details.name,
                live = false,
                startSeconds = startSeconds,
                format = Playable.Format.Dash,
                headers = ytHeaders(details),
                key = "youtube/$id",
            ),
        )
    }

    /**
     * A DGG Radio track (see [RadioTracks]), from where the station is in it:
     * YouTube's through its plugin, sound only unless the picture is wanted;
     * SoundCloud's through its own plugin (an HLS playlist of AAC). Without
     * DASH (iOS) a YouTube track is always sound only, its AAC file as it is
     * (see [ytAudioFile]). Found
     * ahead for the next track, so only the start point is worked out here.
     * Anything else plays the station's own page in the web player.
     */
    private suspend fun radioTrack(id: String): Resolution {
        val item = RadioTracks.item(id) ?: return Resolution.Web
        val start = RadioTracks.elapsedSeconds(id)
        val found = RadioTracks.ready(id) ?: when (item.media.provider) {
            "youtube" -> {
                val plugin = youtube ?: return Resolution.Web
                val details = plugin.details(item.media.providerMediaId) ?: return Resolution.Web
                if (!dash) {
                    val file = ytAudioFile(details) ?: return Resolution.Web
                    Playable(file.url!!, item.media.title, live = false, format = Playable.Format.Mp4, headers = ytHeaders(details), key = "radio/$id")
                } else {
                    val manifest = ytDashManifest(details, audioOnly = RadioTracks.audioOnly) ?: return Resolution.Web
                    Playable(dataUri("application/dash+xml", manifest), item.media.title, live = false, format = Playable.Format.Dash, headers = ytHeaders(details), key = "radio/$id")
                }
            }
            "soundcloud" -> {
                val plugin = soundcloud ?: return Resolution.Web
                val (_, hls) = plugin.audio(item.media.url) ?: return Resolution.Web
                Playable(hls, item.media.title, live = false, format = Playable.Format.Hls, key = "radio/$id")
            }
            else -> return Resolution.Web
        }.also { RadioTracks.keep(id, it) }
        return Resolution.Native(found.copy(startSeconds = start))
    }

    /**
     * A replay from Stream replays: Kick's recording while Kick has it, else
     * OmniBased's YouTube upload, from the chosen moment.
     */
    private suspend fun dvr(embed: Embed): Resolution {
        val replays = io.github.strawwaffle.glorp.community.DvrReplays
        // A link from chat names a replay this run hasn't listed: looked up on DGG DVR.
        val item = replays.item(embed.id) ?: replays.lookup(client, embed.id)?.also { replays.picked(embed) } ?: return Resolution.Web
        val t = (embed.startSeconds ?: 0).toDouble()
        // Keyed with its start (see DvrReplays.playerKey); where it was, if Glorp was closed while it played.
        val key = replays.playerKey(embed)
        val saved = replays.placeOf(key)?.let { (it / 1000).toInt() }
        replays.kickStart(item, t)?.let { (playlist, start) ->
            return Resolution.Native(Playable(playlist, item.title, live = false, startSeconds = saved ?: start, key = key))
        }
        val stream = item.stream ?: return Resolution.Web
        // A YouTube upload is a recording: no use asking the plugin where DASH can't play (iOS).
        if (!dash) return Resolution.Web
        val found = youtube(stream.id, embed.startSeconds)
        return if (found is Resolution.Native) Resolution.Native(found.playable.copy(key = key, startSeconds = saved ?: found.playable.startSeconds)) else found
    }

    /**
     * A Kick VOD (`channel/id` in the site's embed). kick.com's old video
     * lookup (`/api/v1/video/<id>`) no longer answers for current ids, so the
     * playlist comes from the video's own page, as its VideoObject
     * (`contentUrl`), which is also how DGG DVR finds them. About 0.5 MB, once
     * per tap.
     */
    private suspend fun kickVod(id: String, startSeconds: Int?): Resolution {
        val (channel, video) = id.split('/').takeIf { it.size == 2 } ?: return Resolution.Web
        if (!Regex("[\\w-]{1,40}").matches(channel) || !Regex("[0-9a-fA-F-]{36}").matches(video)) return Resolution.Web
        val response = client.get("https://kick.com/${channel.encodeURLPathPart()}/videos/$video") {
            header(HttpHeaders.UserAgent, io.github.strawwaffle.glorp.chat.ChatSocket.USER_AGENT)
            header(HttpHeaders.Accept, "text/html")
        }
        if (!response.status.isSuccess()) return Resolution.Web
        val (url, title) = kickVideoPage(response.bodyAsText()) ?: return Resolution.Web
        title?.let { PlayerTitles.put("kick-vod/$id", it) }
        return Resolution.Native(Playable(url, title, live = false, startSeconds = startSeconds))
    }

    @Serializable
    private data class TwitchToken(val value: String, val signature: String)

    /**
     * What twitch.tv's own player does: ask its web GraphQL API for a
     * playback token (with the public web client id), then ask usher, Twitch's
     * playlist server, for the HLS playlist that token opens. The playlist has
     * every quality, source included; audio-only is left out by the controls.
     * Ads Twitch puts in the stream play as they do on the site.
     */
    private suspend fun twitch(id: String, vod: Boolean, startSeconds: Int? = null): Resolution {
        val variables = if (vod) {
            JsonObject(mapOf("isLive" to JsonPrimitive(false), "login" to JsonPrimitive(""), "isVod" to JsonPrimitive(true), "vodID" to JsonPrimitive(id), "playerType" to JsonPrimitive("embed")))
        } else {
            JsonObject(mapOf("isLive" to JsonPrimitive(true), "login" to JsonPrimitive(id.lowercase()), "isVod" to JsonPrimitive(false), "vodID" to JsonPrimitive(""), "playerType" to JsonPrimitive("embed")))
        }
        val body = JsonObject(mapOf("operationName" to JsonPrimitive("PlaybackAccessToken_Template"), "query" to JsonPrimitive(TWITCH_TOKEN_QUERY), "variables" to variables))
        val response = client.post("https://gql.twitch.tv/gql") {
            header("Client-ID", TWITCH_WEB_CLIENT_ID)
            header(HttpHeaders.UserAgent, BROWSER_USER_AGENT)
            contentType(ContentType.Text.Plain)
            setBody(body.toString())
        }
        if (!response.status.isSuccess()) return Resolution.Web
        val data = chatJson.parseToJsonElement(response.bodyAsText()).jsonObject["data"]?.jsonObject ?: return Resolution.Web
        val tokenJson = data[if (vod) "videoPlaybackAccessToken" else "streamPlaybackAccessToken"]
        if (tokenJson == null || tokenJson is JsonNull) return if (vod) Resolution.Web else Resolution.Offline(id)
        val token = chatJson.decodeFromJsonElement(TwitchToken.serializer(), tokenJson)
        val query = listOf(
            "sig" to token.signature, "token" to token.value, "allow_source" to "true", "allow_audio_only" to "true",
            "playlist_include_framerate" to "true", "player" to "twitchweb", "p" to Random.nextInt(0, 9_999_999).toString(),
            // Live: ask for the segments still being made (#EXT-X-TWITCH-PREFETCH), as Twitch's low-latency player does.
        ).let { if (vod) it else it + ("fast_bread" to "true") }.joinToString("&") { (k, v) -> "$k=${v.encodeURLParameter()}" }
        val url = if (vod) "https://usher.ttvnw.net/vod/${id.encodeURLPathPart()}.m3u8?$query"
        else "https://usher.ttvnw.net/api/channel/hls/${id.lowercase().encodeURLPathPart()}.m3u8?$query"
        // Usher answers 404 for a channel that isn't live. Asking it costs one
        // small request and saves the player from failing on it.
        val check = client.get(url) { header(HttpHeaders.UserAgent, BROWSER_USER_AGENT) }
        return when {
            check.status.value == 404 && !vod -> Resolution.Offline(id)
            !check.status.isSuccess() -> Resolution.Web
            else -> Resolution.Native(Playable(url, null, live = !vod, startSeconds = startSeconds, lowLatency = !vod))
        }
    }

    @Serializable
    private data class ClipQuality(val quality: String = "", val frameRate: Double = 0.0, val sourceURL: String = "")

    /**
     * A clip, the way twitch.tv's clip player gets it: a clip playback token
     * and the clip's MP4 files, one per quality. Phones get 1080p if the
     * clip has it and the screen is big enough to matter, else the best below.
     */
    private suspend fun twitchClip(slug: String): Resolution {
        val body = JsonObject(
            mapOf(
                "operationName" to JsonPrimitive("VideoAccessToken_Clip"),
                "query" to JsonPrimitive(TWITCH_CLIP_QUERY),
                "variables" to JsonObject(mapOf("slug" to JsonPrimitive(slug))),
            ),
        )
        val response = client.post("https://gql.twitch.tv/gql") {
            header("Client-ID", TWITCH_WEB_CLIENT_ID)
            header(HttpHeaders.UserAgent, BROWSER_USER_AGENT)
            contentType(ContentType.Text.Plain)
            setBody(body.toString())
        }
        if (!response.status.isSuccess()) return Resolution.Web
        val clip = chatJson.parseToJsonElement(response.bodyAsText()).jsonObject["data"]?.jsonObject?.get("clip")
        if (clip == null || clip is JsonNull) return Resolution.Web
        val o = clip.jsonObject
        val token = o["playbackAccessToken"]?.takeIf { it !is JsonNull }
            ?.let { chatJson.decodeFromJsonElement(TwitchToken.serializer(), it) } ?: return Resolution.Web
        val qualities = (o["videoQualities"] as? kotlinx.serialization.json.JsonArray).orEmpty()
            .map { chatJson.decodeFromJsonElement(ClipQuality.serializer(), it) }
            .filter { it.sourceURL.isNotEmpty() }
            .sortedByDescending { it.quality.toIntOrNull() ?: 0 }
        val pick = qualities.firstOrNull { (it.quality.toIntOrNull() ?: 0) <= MAX_CLIP_HEIGHT } ?: qualities.lastOrNull() ?: return Resolution.Web
        val url = pick.sourceURL + "?sig=" + token.signature.encodeURLParameter() + "&token=" + token.value.encodeURLParameter()
        val title = (o["title"] as? JsonPrimitive)?.contentOrNull
        return Resolution.Native(Playable(url, title, live = false, format = Playable.Format.Mp4))
    }

    companion object {
        private const val MAX_CLIP_HEIGHT = 1080
        private const val TWITCH_CLIP_QUERY =
            "query VideoAccessToken_Clip(\$slug: ID!) { clip(slug: \$slug) { id title " +
                "playbackAccessToken(params: {platform: \"web\", playerBackend: \"mediaplayer\", playerType: \"embed\"}) { signature value } " +
                "videoQualities { frameRate quality sourceURL } } }"

        // The id twitch.tv's own web player uses; it's public in every page.
        private const val TWITCH_WEB_CLIENT_ID = "kimne78kx3ncx6brgo4mv6wki5h1ko"
        private const val TWITCH_TOKEN_QUERY =
            "query PlaybackAccessToken_Template(\$login: String!, \$isLive: Boolean!, \$vodID: ID!, \$isVod: Boolean!, \$playerType: String!) " +
                "{ streamPlaybackAccessToken(channelName: \$login, params: {platform: \"web\", playerBackend: \"mediaplayer\", playerType: \$playerType}) @include(if: \$isLive) { value signature __typename } " +
                "videoPlaybackAccessToken(id: \$vodID, params: {platform: \"web\", playerBackend: \"mediaplayer\", playerType: \$playerType}) @include(if: \$isVod) { value signature __typename } }"

        const val BROWSER_USER_AGENT =
            "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36"
    }
}

/** Kick's times, "2026-12-02 19:20:13", are UTC. Milliseconds since 1970, or null. */
internal fun kickTime(text: String?): Long? {
    val t = text?.trim()?.takeIf { it.isNotEmpty() } ?: return null
    val iso = if (' ' in t && !t.endsWith("Z") && '+' !in t) t.replace(' ', 'T') + "Z" else t.replace(' ', 'T')
    return runCatching { kotlin.time.Instant.parse(iso).toEpochMilliseconds() }.getOrNull()
}

/** The platform of a video file linked in chat; its id is the file's address. */
const val FILE_PLATFORM = "file"

/** A linked video file's format, from its address: WebM by its extension, else MP4. */
internal fun fileFormat(url: String): Playable.Format =
    if (url.substringBefore('?').substringBefore('#').endsWith(".webm", ignoreCase = true)) Playable.Format.Webm else Playable.Format.Mp4
