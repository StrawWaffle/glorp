package io.github.strawwaffle.glorp.notify

import io.github.strawwaffle.glorp.chat.ChatSettings
import io.github.strawwaffle.glorp.chat.MemoryChatPrefs
import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonPrimitive
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

/** The background check both platforms share (Android's job, iOS's app refresh). */
class BackgroundCheckTest {
    private val json = headersOf(HttpHeaders.ContentType, "application/json")
    private var live = false
    private var served = "[]"
    private var votes = """{"open":[],"nightUntil":0}"""

    private val client = HttpClient(MockEngine { request ->
        when (request.url.encodedPath) {
            "/api/info/stream" -> respond(
                """{"success":true,"data":{"streams":{"kick":{"live":$live,"status_text":"on","started_at":"2026-12-23T20:00:00+0000","platform":"kick"}}}}""",
                headers = json,
            )
            "/m/mentions" -> respond("""{"mentions":$served}""", headers = json)
            "/m/votes" -> respond(votes, headers = json)
            else -> respond("", HttpStatusCode.NotFound)
        }
    })

    private val prefs = MemoryChatPrefs()
    private val options = NotifyOptions(prefs, ChatSettings(prefs))

    private inner class Platform(var chatLive: Boolean = false, var listens: Boolean = false) : CheckPlatform {
        val posted = mutableListOf<Alert>()
        var asked = 0
        override fun post(alert: Alert) { posted += alert }
        override val liveChat: Boolean get() = chatLive
        override fun listenForVotes(): Boolean { asked++; return listens }
        override fun remindAt(start: Long) {}
    }

    private suspend fun check(platform: Platform) = backgroundCheck(client, prefs, null, platform)

    private fun setUp() {
        prefs.put(NotifyOptions.ORIGIN, "https://www.destiny.gg")
        prefs.put(NotifyOptions.NICK, "Me")
        prefs.put(NotifyOptions.SERVER, "https://api.glorp/m")
        prefs.put(MovieNightOptions.SERVER, "https://api.glorp/m")
    }

    @Test
    fun nothingWantedAsksNothing() = runTest {
        setUp()
        assertNull(check(Platform()))
    }

    @Test
    fun whileChatIsLiveOnlyGoingLiveIsPosted() = runTest {
        setUp()
        options.setLive(true)
        ChatSettings(prefs).set("notificationhighlight", JsonPrimitive(true))
        val platform = Platform(chatLive = true)
        // The first look only takes note.
        check(platform)
        live = true
        served = """[{"nick":"Friend","text":"hi Me","at":${kotlin.time.Clock.System.now().toEpochMilliseconds() + 60_000}}]"""
        assertEquals(2, check(platform))
        assertEquals(listOf(Alert.Kind.Live), platform.posted.map { it.kind })
    }

    @Test
    fun aMovieNightIsOfferedOnceWhereTheListenerCantStart() = runTest {
        setUp()
        options.movieNight.setVotes(true)
        val until = kotlin.time.Clock.System.now().toEpochMilliseconds() + 3_600_000
        votes = """{"open":[{"kind":"poll","id":"abc12","title":"Pick"}],"nightUntil":$until}"""
        val platform = Platform(listens = false)
        check(platform)
        check(platform)
        // The open vote once, the offer once per night.
        assertEquals(listOf(Alert.Kind.Vote, Alert.Kind.MovieNight), platform.posted.map { it.kind })
        assertEquals(2, platform.asked)
        assertEquals(until, options.movieNight.nightUntil)

        val listening = Platform(listens = true)
        prefs.put("movienight.offered", null)
        check(listening)
        assertEquals(emptyList(), listening.posted)
    }
}
