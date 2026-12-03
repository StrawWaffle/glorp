package io.github.strawwaffle.glorp.video

import io.github.strawwaffle.glorp.diag.AppLog
import io.ktor.client.HttpClient
import io.ktor.client.request.get
import io.ktor.client.request.head
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsBytes
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.contentType
import io.ktor.http.isSuccess
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.sync.withPermit
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlin.concurrent.Volatile
import kotlin.time.Clock
import kotlin.time.Instant

/**
 * A YouTube live stream further back than its HLS playlist's hour, up to
 * [WINDOW_MS], the way yt-dlp's `--live-from-start` reads it.
 *
 * YouTube's visionOS client (the one whose HLS address the Grayjay plugin
 * plays) also lists the stream's live formats: one address per quality and
 * one for the sound, where `&sq=N` is the stream's Nth piece, about five
 * seconds, kept for days. Each piece is a whole small MP4 (its own `moov`),
 * so the player can start at any of them. The newest piece's number and time
 * come back in every answer's `X-Head-Seqnum` and `X-Head-Time-Millis`.
 *
 * Pieces aren't exactly five seconds (twelve hours of one stream averaged
 * 4.983 s), so the manifest's timeline is drawn through checkpoints: the
 * first 4 KB of a piece every [CHECKPOINT_PIECES] holds its start time
 * (`tfdt`). Between two, pieces share the time evenly.
 *
 * The player reads it all through addresses of its own,
 * `glorp-ytdvr://<video id>/manifest.mpd` and `.../sq/<itag>/<n>` (see
 * YouTubeDvrDataSource on Android), so the manifest stays small and is
 * refreshed every few seconds with the newest pieces.
 */
class YouTubeDvr internal constructor(
    private val client: HttpClient,
    val videoId: String,
    private val visitor: String,
    formats: List<DvrFormat>,
    checkpoints: List<Checkpoint>,
    private val pieceMs: Long,
    /** Where the stream's wall clock stood at the manifest's first piece. */
    val startedAtMs: Long,
    private val now: () -> Long,
) {
    /** One live format: its address (pieces are `&sq=N`) and what it is. */
    internal data class DvrFormat(
        val itag: Int,
        val url: String,
        val mime: String,
        val codecs: String,
        val bitrate: Long,
        val width: Int?,
        val height: Int?,
        val fps: Int?,
    ) {
        val video: Boolean get() = mime.startsWith("video/")
    }

    /** Where piece [seq] starts on YouTube's media clock, in milliseconds. */
    internal data class Checkpoint(val seq: Long, val timeMs: Long)

    private class State(val formats: List<DvrFormat>, val checkpoints: List<Checkpoint>, val expiresAtMs: Long, val checkedAtMs: Long)

    @Volatile
    private var state = State(formats, checkpoints, expiry(formats), now())
    private val refreshing = Mutex()

    /** The real address of piece [seq] of format [itag]. */
    fun pieceUrl(itag: Int, seq: Long): String? =
        state.formats.firstOrNull { it.itag == itag }?.url?.let { "$it&sq=$seq" }

    val userAgent: String get() = VISIONOS_USER_AGENT

    /**
     * The manifest as it stands, after asking YouTube for its newest piece if
     * that's more than a few seconds old, and for new addresses if these are
     * about to expire. A failed refresh keeps what was known.
     */
    suspend fun manifest(): String {
        refreshing.withLock {
            val current = state
            val at = now()
            if (at - current.checkedAtMs >= REFRESH_MS) {
                try {
                    val formats = if (at >= current.expiresAtMs - RENEW_BEFORE_MS) {
                        AppLog.note("player", "youtube recording: renewing its addresses")
                        liveFormats(client, videoId, visitor) ?: current.formats
                    } else current.formats
                    val audio = formats.firstOrNull { !it.video }
                    val head = audio?.let { head(client, it.url) }
                    val points = if (head != null) withHead(current.checkpoints, head) else current.checkpoints
                    state = State(formats, points, expiry(formats), at)
                } catch (e: kotlinx.coroutines.CancellationException) {
                    throw e
                } catch (e: Exception) {
                    AppLog.note("player", "youtube recording: refresh failed", e)
                    state = State(current.formats, current.checkpoints, current.expiresAtMs, at)
                }
            }
        }
        val s = state
        return dvrManifest(s.formats, s.checkpoints, pieceMs, startedAtMs, now())
    }

    companion object {
        /** How far back it reaches at most. YouTube keeps more (120 hours); twelve keep the timeline usable. */
        const val WINDOW_MS = 12 * 3_600_000L

        /** A checkpoint every ten minutes of five-second pieces. */
        internal const val CHECKPOINT_PIECES = 120

        private const val REFRESH_MS = 4_000L
        private const val RENEW_BEFORE_MS = 30 * 60_000L
        const val SCHEME = "glorp-ytdvr"

        internal const val VISIONOS_USER_AGENT =
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15"

        /** The streams found, by video ID, for the player's addresses to find them. Only the latest few are kept. */
        private val found = LinkedHashMap<String, YouTubeDvr>()
        private val foundLock = Mutex()

        @Volatile
        private var snapshot: Map<String, YouTubeDvr> = emptyMap()

        fun stream(videoId: String): YouTubeDvr? = snapshot[videoId]

        /**
         * Looks for [videoId]'s recording: live, with YouTube's DVR on, and
         * its live formats readable. Null otherwise, or on any failure, and
         * the player keeps to the HLS playlist's hour.
         */
        suspend fun find(client: HttpClient, videoId: String, now: () -> Long = { Clock.System.now().toEpochMilliseconds() }): LiveRecording? {
            val visitor = visitorId(client, videoId) ?: return null.also { AppLog.note("player", "youtube recording: no visitor ID") }
            val formats = liveFormats(client, videoId, visitor) ?: return null
            val audio = formats.firstOrNull { !it.video } ?: return null
            val head = head(client, audio.url) ?: return null.also { AppLog.note("player", "youtube recording: no head piece") }
            val pieceMs = head.pieceMs
            val first = maxOf(0L, head.seq - WINDOW_MS / pieceMs)
            val seqs = (first until head.seq step CHECKPOINT_PIECES.toLong()).toList()
            // A few at a time: 72 small requests for twelve hours.
            val gate = Semaphore(6)
            val sampled = coroutineScope {
                seqs.map { seq -> async { gate.withPermit { pieceStart(client, audio.url, seq)?.let { Checkpoint(seq, it) } } } }.awaitAll()
            }.filterNotNull()
            val points = withHead(sampled, Checkpoint(head.seq, head.timeMs))
            if (points.size < 2) return null.also { AppLog.note("player", "youtube recording: no checkpoints") }
            val start = points.first()
            // The wall clock at the first piece: the head piece is about now, less its own length.
            val startedAt = now() - (head.timeMs + pieceMs - start.timeMs)
            val dvr = YouTubeDvr(client, videoId, visitor, formats, points, pieceMs, startedAt, now)
            foundLock.withLock {
                found.remove(videoId)
                found[videoId] = dvr
                while (found.size > 3) found.remove(found.keys.first())
                snapshot = found.toMap()
            }
            AppLog.note("player", "youtube recording: ${(head.timeMs - start.timeMs) / 60_000} min back, ${points.size} checkpoints")
            return LiveRecording("$SCHEME://$videoId/manifest.mpd", startedAt, Playable.Format.Dash)
        }

        /** The watch page's visitor ID: without one YouTube asks the client to sign in. */
        private suspend fun visitorId(client: HttpClient, videoId: String): String? {
            val page = client.get("https://www.youtube.com/watch?v=$videoId&bpctr=9999999999&has_verified=1") {
                header(HttpHeaders.UserAgent, "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36")
                header(HttpHeaders.AcceptLanguage, "en")
                // Past the EU consent page, as yt-dlp does: consent declined.
                header(HttpHeaders.Cookie, "SOCS=CAI")
            }
            if (!page.status.isSuccess()) return null
            return Regex("\"VISITOR_DATA\":\"([^\"]+)\"").find(page.bodyAsText())?.groupValues?.get(1)
        }

        @Serializable
        private data class Player(
            val playabilityStatus: Playability? = null,
            val videoDetails: Details? = null,
            val streamingData: Streaming? = null,
        )

        @Serializable
        private data class Playability(val status: String? = null)

        @Serializable
        private data class Details(val isLive: Boolean = false, val isLiveDvrEnabled: Boolean = false)

        @Serializable
        private data class Streaming(val adaptiveFormats: List<Adaptive> = emptyList())

        @Serializable
        private data class Adaptive(
            val itag: Int = 0,
            val url: String? = null,
            val mimeType: String? = null,
            val bitrate: Long = 0,
            val width: Int? = null,
            val height: Int? = null,
            val fps: Int? = null,
            val targetDurationSec: Double? = null,
        )

        private val json = Json { ignoreUnknownKeys = true; isLenient = true }

        /** The stream's live MP4 formats from the visionOS client, or null if it isn't a live stream with DVR. */
        internal suspend fun liveFormats(client: HttpClient, videoId: String, visitor: String): List<DvrFormat>? {
            val body = """{"videoId":"$videoId","context":{"client":{"clientName":"VISIONOS","clientVersion":"1.02",""" +
                """"deviceMake":"Apple","deviceModel":"RealityDevice17,1","userAgent":"$VISIONOS_USER_AGENT",""" +
                """"osName":"visionOS","osVersion":"26.5.23O471","hl":"en","visitorData":"$visitor"}},""" +
                """"contentCheckOk":true,"racyCheckOk":true}"""
            val response = client.post("https://www.youtube.com/youtubei/v1/player?prettyPrint=false") {
                header(HttpHeaders.UserAgent, VISIONOS_USER_AGENT)
                header("X-YouTube-Client-Name", "101")
                header("X-YouTube-Client-Version", "1.02")
                header("X-Goog-Visitor-Id", visitor)
                header(HttpHeaders.Origin, "https://www.youtube.com")
                contentType(ContentType.Application.Json)
                setBody(body)
            }
            if (!response.status.isSuccess()) return null
            val player = json.decodeFromString<Player>(response.bodyAsText())
            val status = player.playabilityStatus?.status
            val details = player.videoDetails
            if (status != "OK" || details == null || !details.isLive || !details.isLiveDvrEnabled) {
                AppLog.note("player", "youtube recording: not available ($status, live ${details?.isLive}, dvr ${details?.isLiveDvrEnabled})")
                return null
            }
            return liveMp4Formats(player.streamingData?.adaptiveFormats.orEmpty().map {
                AdaptiveFormat(it.itag, it.url, it.mimeType, it.bitrate, it.width, it.height, it.fps, it.targetDurationSec)
            })
        }

        /** The newest piece, from any answer's headers. */
        internal suspend fun head(client: HttpClient, url: String): Head? {
            val response: HttpResponse = client.head(url) { header(HttpHeaders.UserAgent, VISIONOS_USER_AGENT) }
            val seq = response.headers["X-Head-Seqnum"]?.toLongOrNull() ?: return null
            val time = response.headers["X-Head-Time-Millis"]?.toLongOrNull() ?: return null
            return Head(seq, time, 5_000)
        }

        /** Where piece [seq] starts, from its first 4 KB; null if YouTube doesn't have it. */
        private suspend fun pieceStart(client: HttpClient, url: String, seq: Long): Long? = try {
            val response = client.get("$url&sq=$seq") {
                header(HttpHeaders.UserAgent, VISIONOS_USER_AGENT)
                header(HttpHeaders.Range, "bytes=0-4095")
            }
            if (response.status.isSuccess()) mp4StartMs(response.bodyAsBytes()) else null
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (e: Exception) {
            null
        }

        private fun expiry(formats: List<DvrFormat>): Long =
            formats.firstNotNullOfOrNull { f -> Regex("[?&]expire=(\\d+)").find(f.url)?.groupValues?.get(1)?.toLongOrNull() }
                ?.let { it * 1000 } ?: Long.MAX_VALUE
    }
}

/** The newest piece: its number, its start on the media clock, and the pieces' nominal length. */
internal data class Head(val seq: Long, val timeMs: Long, val pieceMs: Long)

/** An adaptive format as YouTube lists it. */
internal data class AdaptiveFormat(
    val itag: Int,
    val url: String?,
    val mimeType: String?,
    val bitrate: Long,
    val width: Int?,
    val height: Int?,
    val fps: Int?,
    val targetDurationSec: Double?,
)

/**
 * The live formats the player can read from pieces: MP4 with H.264 video or
 * AAC sound, each with an address. The best sound only.
 */
internal fun liveMp4Formats(formats: List<AdaptiveFormat>): List<YouTubeDvr.DvrFormat>? {
    val usable = formats.mapNotNull { f ->
        val url = f.url ?: return@mapNotNull null
        if (f.targetDurationSec == null) return@mapNotNull null
        val mime = f.mimeType ?: return@mapNotNull null
        val container = mime.substringBefore(';').trim()
        val codecs = Regex("codecs=\"([^\"]+)\"").find(mime)?.groupValues?.get(1) ?: return@mapNotNull null
        val ok = (container == "video/mp4" && codecs.startsWith("avc1")) || (container == "audio/mp4" && codecs.startsWith("mp4a"))
        if (!ok) null else YouTubeDvr.DvrFormat(f.itag, url, container, codecs, f.bitrate, f.width, f.height, f.fps)
    }
    val video = usable.filter { it.video }
    val audio = usable.filter { !it.video }.maxByOrNull { it.bitrate }
    if (video.isEmpty() || audio == null) return null
    return video + audio
}

/** The checkpoints with the head added, keeping them at least half a checkpoint apart. */
internal fun withHead(points: List<YouTubeDvr.Checkpoint>, head: YouTubeDvr.Checkpoint): List<YouTubeDvr.Checkpoint> {
    val before = points.filter { it.seq < head.seq }.sortedBy { it.seq }
    val last = before.lastOrNull()
    // The previous head stays only as a checkpoint far enough from the one before it.
    val kept = if (last != null && before.size >= 2 && last.seq - before[before.size - 2].seq < YouTubeDvr.CHECKPOINT_PIECES / 2) before.dropLast(1) else before
    return kept + head
}

internal fun withHead(points: List<YouTubeDvr.Checkpoint>, head: Head): List<YouTubeDvr.Checkpoint> =
    withHead(points, YouTubeDvr.Checkpoint(head.seq, head.timeMs))

/**
 * A piece's start in milliseconds, from the `mdhd` timescale and the first
 * `tfdt` in its opening bytes; null if they aren't there.
 */
internal fun mp4StartMs(bytes: ByteArray): Long? {
    fun u32(i: Int): Long = ((bytes[i].toLong() and 0xff) shl 24) or ((bytes[i + 1].toLong() and 0xff) shl 16) or
        ((bytes[i + 2].toLong() and 0xff) shl 8) or (bytes[i + 3].toLong() and 0xff)
    fun find(tag: String, from: Int = 0): Int {
        val t = tag.encodeToByteArray()
        for (i in from until bytes.size - 3) if (bytes[i] == t[0] && bytes[i + 1] == t[1] && bytes[i + 2] == t[2] && bytes[i + 3] == t[3]) return i
        return -1
    }
    val mdhd = find("mdhd").takeIf { it >= 0 && it + 32 <= bytes.size } ?: return null
    val timescale = if (bytes[mdhd + 4].toInt() == 0) u32(mdhd + 16) else u32(mdhd + 24)
    if (timescale <= 0) return null
    val tfdt = find("tfdt", mdhd).takeIf { it >= 0 && it + 16 <= bytes.size } ?: return null
    val time = if (bytes[tfdt + 4].toInt() == 0) u32(tfdt + 8) else (u32(tfdt + 8) shl 32) or u32(tfdt + 12)
    return time * 1000 / timescale
}

/**
 * A live DASH manifest of the pieces from the first checkpoint to the newest,
 * their times drawn through the checkpoints. [startedAtMs] is the wall clock
 * at the first piece; it stays the same for the stream's life, so the player
 * sees one window growing at its end.
 */
internal fun dvrManifest(
    formats: List<YouTubeDvr.DvrFormat>,
    points: List<YouTubeDvr.Checkpoint>,
    pieceMs: Long,
    startedAtMs: Long,
    nowMs: Long,
): String {
    val first = points.first()
    val timeline = StringBuilder()
    timeline.append("""<S t="${first.timeMs}"""")
    var openS = true
    fun run(d: Long, count: Long) {
        if (count <= 0) return
        if (openS) {
            timeline.append(""" d="$d"""")
            if (count > 1) timeline.append(""" r="${count - 1}"""")
            timeline.append("/>")
            openS = false
        } else {
            timeline.append("""<S d="$d"""")
            if (count > 1) timeline.append(""" r="${count - 1}"""")
            timeline.append("/>")
        }
    }
    for ((a, b) in points.zipWithNext()) {
        val n = b.seq - a.seq
        val total = b.timeMs - a.timeMs
        if (n <= 0 || total <= 0) continue
        val d = total / n
        val extra = total - d * n
        run(d, n - extra)
        run(d + 1, extra)
    }
    // The newest piece, as long as pieces are meant to be.
    run(pieceMs, 1)
    val last = points.last()
    val video = formats.filter { it.video }
    val audio = formats.filter { !it.video }
    val out = StringBuilder()
    out.append("""<?xml version="1.0" encoding="UTF-8"?>""").append('\n')
    out.append("""<MPD xmlns="urn:mpeg:dash:schema:mpd:2011" profiles="urn:mpeg:dash:profile:isoff-live:2011" type="dynamic"""")
    out.append(""" availabilityStartTime="${iso(startedAtMs)}" publishTime="${iso(nowMs)}" minimumUpdatePeriod="PT10S"""")
    out.append(""" timeShiftBufferDepth="PT24H" suggestedPresentationDelay="PT15S" minBufferTime="PT2S">""").append('\n')
    out.append("""<Period id="0" start="PT0S">""").append('\n')
    for ((kind, group) in listOf("video" to video, "audio" to audio)) {
        if (group.isEmpty()) continue
        out.append("""<AdaptationSet contentType="$kind" mimeType="${group.first().mime}" segmentAlignment="true"""")
        if (kind == "audio") out.append(""" lang="und"""")
        out.append(">\n")
        out.append("""<SegmentTemplate timescale="1000" presentationTimeOffset="${first.timeMs}" startNumber="${first.seq}" media="sq/${'$'}RepresentationID${'$'}/${'$'}Number${'$'}">""")
        out.append("<SegmentTimeline>").append(timeline).append("</SegmentTimeline></SegmentTemplate>\n")
        for (f in group) {
            out.append("""<Representation id="${f.itag}" codecs="${f.codecs}" bandwidth="${maxOf(1, f.bitrate)}"""")
            if (f.width != null && f.height != null) out.append(""" width="${f.width}" height="${f.height}"""")
            if (f.fps != null) out.append(""" frameRate="${f.fps}"""")
            if (!f.video) out.append(""" audioSamplingRate="44100"""")
            out.append(">")
            if (!f.video) out.append("""<AudioChannelConfiguration schemeIdUri="urn:mpeg:dash:23003:3:audio_channel_configuration:2011" value="2"/>""")
            out.append("</Representation>\n")
        }
        out.append("</AdaptationSet>\n")
    }
    out.append("</Period>\n")
    // The phone's own clock, which startedAtMs was taken by: the player mustn't ask a time server instead.
    out.append("""<UTCTiming schemeIdUri="urn:mpeg:dash:utc:direct:2014" value="${iso(nowMs)}"/>""").append('\n')
    out.append("</MPD>\n")
    check(last.seq >= first.seq)
    return out.toString()
}

private fun iso(ms: Long): String = Instant.fromEpochMilliseconds(ms).toString()
