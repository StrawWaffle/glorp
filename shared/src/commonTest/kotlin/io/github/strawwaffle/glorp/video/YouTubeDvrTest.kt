package io.github.strawwaffle.glorp.video

import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import kotlinx.coroutines.test.runTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class YouTubeDvrTest {
    /** A piece's opening: ftyp, then moov with an mdhd, then a moof with a tfdt. */
    private fun piece(timescale: Long, time: Long, version1: Boolean = false): ByteArray {
        val out = ArrayList<Byte>()
        fun u32(v: Long) { for (s in listOf(24, 16, 8, 0)) out += (v shr s and 0xff).toByte() }
        fun tag(t: String) { t.encodeToByteArray().forEach { out += it } }
        u32(16); tag("ftyp"); tag("iso6"); u32(0)
        u32(40); tag("mdhd"); out += 0; out += 0; out += 0; out += 0; u32(0); u32(0); u32(timescale); u32(0); u32(0); u32(0)
        if (version1) { u32(20); tag("tfdt"); out += 1; out += 0; out += 0; out += 0; u32(time shr 32); u32(time and 0xffffffffL) }
        else { u32(16); tag("tfdt"); out += 0; out += 0; out += 0; out += 0; u32(time) }
        repeat(32) { out += 0 }
        return out.toByteArray()
    }

    @Test
    fun readsAPiecesStart() {
        assertEquals(1_000_000L, mp4StartMs(piece(44_100, 44_100_000)))
        assertEquals(10_000_000_000L, mp4StartMs(piece(90_000, 900_000_000_000, version1 = true)))
        assertNull(mp4StartMs(ByteArray(64)))
    }

    private val formats = listOf(
        YouTubeDvr.DvrFormat(299, "https://v/videoplayback?itag=299", "video/mp4", "avc1.64002A", 4_000_000, 1920, 1080, 60),
        YouTubeDvr.DvrFormat(140, "https://v/videoplayback?itag=140", "audio/mp4", "mp4a.40.2", 128_000, null, null, null),
    )

    @Test
    fun theTimelineRunsThroughTheCheckpoints() {
        // 120 pieces over 599,000 ms: 40 of 4991 ms and 80 of 4992.
        val points = listOf(YouTubeDvr.Checkpoint(1000, 50_000), YouTubeDvr.Checkpoint(1120, 50_000 + 599_000))
        val mpd = dvrManifest(formats, points, 5_000, startedAtMs = 1_796_000_000_000, nowMs = 1_796_000_604_000)
        val d = 599_000 / 120
        val extra = 599_000 - d * 120
        assertTrue("""<S t="50000" d="$d" r="${120 - extra - 1}"/><S d="${d + 1}" r="${extra - 1}"/><S d="5000"/>""" in mpd, mpd)
        assertTrue("""startNumber="1000"""" in mpd)
        assertTrue("""presentationTimeOffset="50000"""" in mpd)
        assertTrue("""type="dynamic"""" in mpd)
        assertTrue("""<Representation id="299" codecs="avc1.64002A"""" in mpd)
        assertTrue("""<Representation id="140" codecs="mp4a.40.2"""" in mpd)
        assertTrue("sq/\$RepresentationID\$/\$Number\$" in mpd)
        assertTrue("""availabilityStartTime="2026-11-30T00:53:20Z"""" in mpd, mpd)
    }

    @Test
    fun keepsOnlyPlayableLiveFormats() {
        val listed = listOf(
            AdaptiveFormat(299, "https://v/299", "video/mp4; codecs=\"avc1.64002A\"", 4_000_000, 1920, 1080, 60, 5.0),
            AdaptiveFormat(303, "https://v/303", "video/webm; codecs=\"vp9\"", 4_000_000, 1920, 1080, 60, 5.0),
            AdaptiveFormat(140, "https://v/140", "audio/mp4; codecs=\"mp4a.40.2\"", 128_000, null, null, null, 5.0),
            AdaptiveFormat(139, "https://v/139", "audio/mp4; codecs=\"mp4a.40.5\"", 48_000, null, null, null, 5.0),
            AdaptiveFormat(137, "https://v/137", "video/mp4; codecs=\"avc1.640028\"", 4_000_000, 1920, 1080, 30, null),
        )
        assertEquals(listOf(299, 140), liveMp4Formats(listed)!!.map { it.itag })
        assertNull(liveMp4Formats(listed.filter { it.itag != 299 }))
    }

    @Test
    fun aNewHeadReplacesAnOldOneTooCloseToTheCheckpointBefore() {
        val a = YouTubeDvr.Checkpoint(0, 0)
        val b = YouTubeDvr.Checkpoint(120, 600_000)
        val oldHead = YouTubeDvr.Checkpoint(130, 650_000)
        val newHead = YouTubeDvr.Checkpoint(132, 660_000)
        assertEquals(listOf(a, b, newHead), withHead(listOf(a, b, oldHead), newHead))
        // Far enough past the one before, the old head stays as a checkpoint.
        val farHead = YouTubeDvr.Checkpoint(190, 950_000)
        val newer = YouTubeDvr.Checkpoint(191, 955_000)
        assertEquals(listOf(a, b, farHead, newer), withHead(listOf(a, b, farHead), newer))
    }

    @Test
    fun findsTheRecordingAndServesItsManifest() = runTest {
        val head = 20_000L
        val asked = mutableListOf<String>()
        val client = HttpClient(MockEngine { request ->
            val url = request.url.toString()
            when {
                request.url.encodedPath == "/watch" -> respond("""ytcfg.set({"VISITOR_DATA":"CgtWaXNpdG9y"});""", HttpStatusCode.OK)
                request.url.encodedPath == "/youtubei/v1/player" -> {
                    asked += "player ${request.headers["X-Goog-Visitor-Id"]}"
                    respond(
                        """{"playabilityStatus":{"status":"OK"},"videoDetails":{"isLive":true,"isLiveDvrEnabled":true},
                        "streamingData":{"adaptiveFormats":[
                        {"itag":299,"url":"https://v.googlevideo.com/videoplayback?itag=299&expire=1796100000","mimeType":"video/mp4; codecs=\"avc1.64002A\"","bitrate":4000000,"width":1920,"height":1080,"fps":60,"targetDurationSec":5},
                        {"itag":140,"url":"https://v.googlevideo.com/videoplayback?itag=140&expire=1796100000","mimeType":"audio/mp4; codecs=\"mp4a.40.2\"","bitrate":128000,"targetDurationSec":5}]}}""",
                        HttpStatusCode.OK,
                        headersOf(HttpHeaders.ContentType, "application/json"),
                    )
                }
                request.method == HttpMethod.Head ->
                    respond("", HttpStatusCode.OK, headersOf("X-Head-Seqnum" to listOf("$head"), "X-Head-Time-Millis" to listOf("${head * 4_990}")))
                "&sq=" in url -> {
                    val sq = url.substringAfter("&sq=").toLong()
                    // Pieces of 4.99 s on a 44.1 kHz clock.
                    respond(piece(44_100, sq * 4_990 * 441 / 10), HttpStatusCode.PartialContent)
                }
                else -> respond("", HttpStatusCode.NotFound)
            }
        })
        val now = 1_796_000_000_000L
        val found = YouTubeDvr.find(client, "53SxFKpbKDE") { now }
        assertNotNull(found)
        assertEquals("glorp-ytdvr://53SxFKpbKDE/manifest.mpd", found.url)
        assertEquals(Playable.Format.Dash, found.format)
        assertEquals(listOf("player CgtWaXNpdG9y"), asked)
        // Twelve hours of five-second pieces back from the head, ending now.
        val first = head - YouTubeDvr.WINDOW_MS / 5_000
        assertEquals(now - (head * 4_990 + 5_000 - first * 4_990), found.startedAtMs)
        val stream = assertNotNull(YouTubeDvr.stream("53SxFKpbKDE"))
        assertEquals("https://v.googlevideo.com/videoplayback?itag=299&expire=1796100000&sq=42", stream.pieceUrl(299, 42))
        val mpd = stream.manifest()
        assertTrue("""startNumber="$first"""" in mpd, mpd)
        // 4.99 s per piece, exactly, between every checkpoint.
        assertTrue("""d="4990"""" in mpd && """d="4991"""" !in mpd, mpd)
    }

    @Test
    fun noRecordingWithoutDvr() = runTest {
        val client = HttpClient(MockEngine { request ->
            when (request.url.encodedPath) {
                "/watch" -> respond(""""VISITOR_DATA":"v"""", HttpStatusCode.OK)
                else -> respond("""{"playabilityStatus":{"status":"OK"},"videoDetails":{"isLive":true,"isLiveDvrEnabled":false}}""", HttpStatusCode.OK)
            }
        })
        assertNull(YouTubeDvr.find(client, "53SxFKpbKDE"))
        val refused = HttpClient(MockEngine { respond("", HttpStatusCode.Forbidden) })
        assertNull(YouTubeDvr.find(refused, "53SxFKpbKDE"))
    }
}
