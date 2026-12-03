package io.github.strawwaffle.glorp.video

import io.github.strawwaffle.glorp.site.Embed
import io.github.strawwaffle.glorp.ui.speedLabel
import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.client.engine.mock.toByteArray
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

class KickRecordingTest {
    private val json = headersOf(HttpHeaders.ContentType, "application/json")
    private val dvr = "https://stream.kick.com/abc/ivs/v1/1/2/2026/12/2/19/20/x/media/hls/byte-range-multivariant.m3u8"

    @Test
    fun kickTimesAreUtc() {
        assertEquals(1796239213000, kickTime("2026-12-02 19:20:13"))
        assertEquals(1796239213000, kickTime("2026-12-02T19:20:13Z"))
        assertNull(kickTime(null))
        assertNull(kickTime("yesterday"))
    }

    @Test
    fun findsTheBroadcastsRecordingThroughItsVodId() = runTest {
        val asked = mutableListOf<String>()
        var playbackBody = ""
        val client = HttpClient(MockEngine { request ->
            asked += "${request.method.value} ${request.url.host}${request.url.encodedPath}"
            when (request.url.encodedPath) {
                "/api/v2/channels/destiny/info" ->
                    respond("""{"livestream":{"id":141579556,"vod_id":"01a23833-41c8","start_time":"2026-12-02 19:20:13"}}""", HttpStatusCode.OK, json)
                "/api/v1/stream/01a23833-41c8/playback" -> {
                    assertEquals(HttpMethod.Post, request.method)
                    playbackBody = request.body.toByteArray().decodeToString()
                    respond("""{"playback_url":{"dvr":"$dvr","live":"https://example.live-video.net/x.m3u8"}}""", HttpStatusCode.OK, json)
                }
                else -> respond("", HttpStatusCode.NotFound)
            }
        })
        val found = Resolver(client).kickRecording("destiny")
        assertEquals(LiveRecording(dvr, 1796239213000), found)
        assertEquals(listOf("GET kick.com/api/v2/channels/destiny/info", "POST web.kick.com/api/v1/stream/01a23833-41c8/playback"), asked)
        assertTrue("video_player" in playbackBody, playbackBody)
    }

    @Test
    fun noRecordingWithoutAVodIdOrADvrAddress() = runTest {
        val noVod = HttpClient(MockEngine { respond("""{"livestream":{"id":1,"vod_id":null,"start_time":"2026-12-02 19:20:13"}}""", HttpStatusCode.OK, json) })
        assertNull(Resolver(noVod).kickRecording("destiny"))
        val noDvr = HttpClient(MockEngine { request ->
            if (request.url.encodedPath.endsWith("/info")) respond("""{"livestream":{"vod_id":"v","start_time":"2026-12-02 19:20:13"}}""", HttpStatusCode.OK, json)
            else respond("""{"playback_url":{"live":"https://x/y.m3u8"}}""", HttpStatusCode.OK, json)
        })
        assertNull(Resolver(noDvr).kickRecording("destiny"))
        val refused = HttpClient(MockEngine { respond("", HttpStatusCode.Forbidden) })
        assertNull(Resolver(refused).kickRecording("destiny"))
    }

    @Test
    fun aLiveKickStreamCarriesTheLookup() = runTest {
        val client = HttpClient(MockEngine {
            respond("""{"slug":"destiny","playback_url":"https://example.live-video.net/x.m3u8","livestream":{"session_title":"t","is_live":true}}""", HttpStatusCode.OK, json)
        })
        val found = Resolver(client).resolve(Embed("kick", "destiny"))
        assertTrue(found is Resolution.Native)
        assertNotNull(found.playable.recording)
        assertTrue(found.playable.lowLatency)
    }

    @Test
    fun speedLabels() {
        assertEquals("1.25×", speedLabel(1.25f))
        assertEquals("1.5×", speedLabel(1.5f))
        assertEquals("2×", speedLabel(2f))
    }
}
