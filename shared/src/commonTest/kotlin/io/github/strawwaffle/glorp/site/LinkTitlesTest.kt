package io.github.strawwaffle.glorp.site

import io.github.strawwaffle.glorp.chat.ChatSocket
import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.MockRequestHandleScope
import io.ktor.client.engine.mock.respond
import io.ktor.client.request.HttpRequestData
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Links that show their title in chat: which links, what each lookup answers, how they read, and what is asked. */
class LinkTitlesTest {
    private fun key(url: String) = titledOf(url)?.key

    @Test
    fun knowsEachPlatformsLinks() {
        assertEquals("youtube:dQw4w9WgXcQ", key("https://youtu.be/dQw4w9WgXcQ?t=83"))
        assertEquals("rumble:v2v5pki-diablo-iv.html", key("https://rumble.com/v2v5pki-diablo-iv.html"))
        // Reddit: a post in any spelling, a comment's link as its post; not a subreddit.
        assertEquals("reddit:z1c9z", key("https://www.reddit.com/r/IAmA/comments/z1c9z/i_am_barack_obama_president_of_the_united_states/"))
        assertEquals("reddit:z1c9z", key("https://old.reddit.com/r/IAmA/comments/z1c9z/i_am_barack/c60o0iw/?context=3"))
        assertEquals("https://www.reddit.com/r/IAmA/comments/z1c9z/i_am_barack/", titledOf("https://old.reddit.com/r/IAmA/comments/z1c9z/i_am_barack/c60o0iw/")?.page)
        assertNull(key("https://www.reddit.com/r/IAmA/"))
        // X and Twitter posts, not profiles.
        assertEquals("x:20", key("https://x.com/jack/status/20"))
        assertEquals("x:20", key("https://twitter.com/jack/status/20?s=46"))
        assertNull(key("https://x.com/jack"))
        // SoundCloud tracks and sets, not a profile or its tabs.
        assertEquals("soundcloud:forss/flickermood", key("https://soundcloud.com/forss/flickermood"))
        assertEquals("soundcloud:forss/sets/soulhack", key("https://soundcloud.com/forss/sets/soulhack?si=abc"))
        assertNull(key("https://soundcloud.com/forss"))
        assertNull(key("https://soundcloud.com/forss/likes"))
        assertNull(key("https://soundcloud.com/discover/sets"))
        // Spotify, with or without a language in the path.
        assertEquals("spotify:track/4cOdK2wGLETKBW3PvgPWqT", key("https://open.spotify.com/intl-de/track/4cOdK2wGLETKBW3PvgPWqT?si=x"))
        assertEquals("spotify:episode/4rOoJ6Egrf8K2IrywzwOMk", key("https://open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk"))
        assertNull(key("https://open.spotify.com/user/spotify"))
        // Vimeo, an unlisted one keeping its hash.
        assertEquals("vimeo:76979871", key("https://vimeo.com/76979871"))
        assertEquals("https://vimeo.com/76979871/abc123def0", titledOf("https://vimeo.com/76979871/abc123def0")?.page)
        assertEquals("vimeo:76979871", key("https://player.vimeo.com/video/76979871"))
        assertNull(key("https://vimeo.com/staff"))
        // TikTok videos.
        assertEquals("tiktok:6718335390845095173", key("https://www.tiktok.com/@scout2015/video/6718335390845095173?lang=en"))
        assertNull(key("https://www.tiktok.com/@scout2015"))
        // Kick videos; not channels, and not clips (no lookup the app already uses).
        assertEquals("kick:37d74a91-efc7-4dd2-901d-1c1f178757e6", key("https://kick.com/destiny/videos/37d74a91-efc7-4dd2-901d-1c1f178757e6"))
        assertNull(key("https://kick.com/destiny"))
        assertNull(key("https://kick.com/destiny/clips/clip_01ABCDEF"))
        // Twitch is left out: only its private client id would answer.
        assertNull(key("https://www.twitch.tv/videos/123456789"))
        assertNull(key("https://example.com/watch?v=dQw4w9WgXcQ"))
        // Videos that preview and play are still only YouTube's and Rumble's.
        assertNull(mediaOf("https://vimeo.com/76979871"))
    }

    private class Fake {
        val asked = ArrayList<HttpRequestData>()
        var status = HttpStatusCode.OK
        val client = HttpClient(MockEngine { request ->
            asked += request
            answer(request)
        })

        private fun MockRequestHandleScope.answer(request: HttpRequestData) = respond(
            if (status != HttpStatusCode.OK) "" else when (request.url.host) {
                "www.youtube.com" -> LinkTitleAnswers.YOUTUBE
                "www.reddit.com" -> LinkTitleAnswers.REDDIT
                "api.fxtwitter.com" -> LinkTitleAnswers.X
                "soundcloud.com" -> LinkTitleAnswers.SOUNDCLOUD
                "open.spotify.com" -> LinkTitleAnswers.SPOTIFY
                "vimeo.com" -> LinkTitleAnswers.VIMEO
                "www.tiktok.com" -> TIKTOK_WITH_CAPTION
                "kick.com" -> LinkTitleAnswers.KICK
                else -> "{}"
            },
            status,
            headersOf("Content-Type", "application/json"),
        )
    }

    @Test
    fun readsEachLookupsRecordedAnswer() = runTest {
        val fake = Fake()
        val titles = LinkTitles(fake.client, backgroundScope)
        suspend fun reads(url: String) = titles.load(url)?.let { linkTitleText(it, url) }

        assertEquals("Rick Astley - Never Gonna Give You Up (Official Video) (4K Remaster) · Rick Astley · from 1:23", reads("https://youtu.be/dQw4w9WgXcQ?t=83"))
        assertEquals(
            "r/IAmA: I am Barack Obama, President of the United States -- AMA",
            reads("https://www.reddit.com/r/IAmA/comments/z1c9z/i_am_barack_obama_president_of_the_united_states/"),
        )
        assertEquals("u/PresidentObama", titles.titleOf("https://www.reddit.com/comments/z1c9z/")?.by)
        assertEquals("@jack: just setting up my twttr", reads("https://x.com/jack/status/20"))
        assertEquals("Flickermood · Forss", reads("https://soundcloud.com/forss/flickermood"))
        assertEquals("Never Gonna Give You Up", reads("https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT"))
        assertEquals("The New Vimeo Player (You Know, For Videos) · Vimeo", reads("https://vimeo.com/76979871"))
        assertEquals("Scout, Suki & Stella: Scramble up ur name & I’ll try to guess it😍❤️ #foryoupage", reads("https://www.tiktok.com/@scout2015/video/6718335390845095173"))
        assertEquals("just memein' and streamin' · destiny", reads("https://kick.com/destiny/videos/37d74a91-efc7-4dd2-901d-1c1f178757e6"))

        assertEquals("text/html", fake.asked.first { it.url.host == "kick.com" }.headers[HttpHeaders.Accept])
        // Every request names the app, asks as JSON (Kick's page: HTML) and carries no cookie; the oEmbeds get the link itself.
        for (request in fake.asked) {
            assertEquals(ChatSocket.USER_AGENT, request.headers[HttpHeaders.UserAgent])
            assertNull(request.headers[HttpHeaders.Cookie])
        }
        assertEquals(
            "https://www.reddit.com/r/IAmA/comments/z1c9z/i_am_barack_obama_president_of_the_united_states/",
            fake.asked.first { it.url.host == "www.reddit.com" }.url.parameters["url"],
        )
        assertEquals("json", fake.asked.first { it.url.host == "soundcloud.com" }.url.parameters["format"])
    }

    @Test
    fun anAnswerWithoutATitleKeepsThePlainLink() {
        // TikTok's answer recorded for its own example link has no caption or author any more.
        assertNull(parseTiktok(LinkTitleAnswers.TIKTOK))
        assertNull(parseOembed("""{"html":"<iframe>"}""", "vimeo"))
        assertNull(parseKickVideo("<html><title>Kick</title></html>", "destiny"))
        assertNull(parseXTitle("""{"code":404,"message":"NOT_FOUND"}"""))
    }

    @Test
    fun longTextIsCutAtAWord() {
        val text = "a ".repeat(30) + "supercalifragilistic expialidocious and then some more words after it"
        val cut = shorten(text, TITLE_CHARS)
        assertTrue(cut.length <= TITLE_CHARS, cut)
        assertTrue(cut.endsWith("…"), cut)
        assertEquals("one line now", shorten("one\nline\n\nnow", TITLE_CHARS))
    }

    @Test
    fun youtubeStartTimes() {
        assertEquals(83, youtubeStart("https://youtu.be/dQw4w9WgXcQ?t=83"))
        assertEquals(83, youtubeStart("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=83s"))
        assertEquals(3723, youtubeStart("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1h2m3s"))
        assertEquals(120, youtubeStart("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=2m"))
        assertEquals(42, youtubeStart("https://www.youtube.com/embed/dQw4w9WgXcQ?start=42"))
        assertEquals(95, youtubeStart("https://www.youtube.com/watch?v=dQw4w9WgXcQ#t=1m35s"))
        assertEquals(0, youtubeStart("https://www.youtube.com/watch?v=dQw4w9WgXcQ"))
        assertEquals(0, youtubeStart("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=soon"))
        assertEquals("0:05", clockOf(5))
        assertEquals("1:23", clockOf(83))
        assertEquals("1:02:03", clockOf(3723))
        val title = LinkTitles.Title("lofi", "Lofi Girl", "youtube")
        assertEquals("lofi · Lofi Girl", linkTitleText(title, "https://youtu.be/jfKfPfyJRdk"))
        assertEquals("lofi · Lofi Girl · from 1:02:03", linkTitleText(title, "https://youtu.be/jfKfPfyJRdk?t=3723"))
        // Only YouTube's own links say where they start.
        assertEquals("a · b", linkTitleText(LinkTitles.Title("a", "b", "vimeo"), "https://vimeo.com/76979871#t=30"))
        // Playing it here starts there too.
        assertEquals(Embed("youtube", "jfKfPfyJRdk", 83), youtubeEmbed("https://youtu.be/jfKfPfyJRdk?t=83"))
        assertEquals(Embed("youtube", "jfKfPfyJRdk"), youtubeEmbed("https://youtu.be/jfKfPfyJRdk"))
    }

    @Test
    fun nothingIsAskedWithTheSettingOff() = runTest {
        val fake = Fake()
        val titles = LinkTitles(fake.client, backgroundScope)
        titles.on = false
        titles.request("https://youtu.be/dQw4w9WgXcQ")
        titles.request("https://x.com/jack/status/20")
        testScheduler.advanceUntilIdle()
        withContext(Dispatchers.Default) { delay(100) }
        assertEquals(0, fake.asked.size)
        assertNull(titles.titleOf("https://youtu.be/dQw4w9WgXcQ"))
    }

    @Test
    fun eachLinkIsAskedOnce() = runTest {
        val fake = Fake()
        val titles = LinkTitles(fake.client, backgroundScope)
        titles.request("https://youtu.be/dQw4w9WgXcQ")
        titles.request("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10")
        withContext(Dispatchers.Default) { withTimeout(5_000) { while (titles.titleOf("https://youtu.be/dQw4w9WgXcQ") == null) delay(10) } }
        titles.request("https://m.youtube.com/watch?v=dQw4w9WgXcQ")
        titles.load("https://youtu.be/dQw4w9WgXcQ")
        assertEquals(1, fake.asked.size)
    }

    @Test
    fun aHostThatSays429IsLeftAlone() = runTest {
        val fake = Fake().apply { status = HttpStatusCode.TooManyRequests }
        val titles = LinkTitles(fake.client, backgroundScope)
        assertNull(titles.load("https://www.reddit.com/r/IAmA/comments/z1c9z/"))
        assertNull(titles.load("https://www.reddit.com/r/IAmA/comments/abcde/"))
        titles.request("https://www.reddit.com/r/IAmA/comments/fghij/")
        assertEquals(1, fake.asked.size)
        // Other hosts are still asked.
        fake.status = HttpStatusCode.OK
        assertEquals("just setting up my twttr", titles.load("https://x.com/jack/status/20")?.title)
        assertEquals(2, fake.asked.size)
    }

    @Test
    fun twoAtATime() = runTest {
        val lock = Mutex()
        var inFlight = 0
        var most = 0
        val release = CompletableDeferred<Unit>()
        val client = HttpClient(MockEngine {
            lock.withLock { inFlight++; most = maxOf(most, inFlight) }
            release.await()
            lock.withLock { inFlight-- }
            respond(LinkTitleAnswers.YOUTUBE, HttpStatusCode.OK, headersOf("Content-Type", "application/json"))
        })
        val titles = LinkTitles(client, backgroundScope)
        val ids = listOf("aaaaaaaaaaa", "bbbbbbbbbbb", "ccccccccccc", "ddddddddddd", "eeeeeeeeeee")
        val jobs = ids.map { id -> launch { titles.load("https://youtu.be/$id") } }
        withContext(Dispatchers.Default) {
            withTimeout(5_000) { while (lock.withLock { inFlight } < 2) delay(10) }
            delay(200)
        }
        assertEquals(2, most)
        release.complete(Unit)
        jobs.forEach { it.join() }
        assertEquals(2, most)
    }

    private companion object {
        /** TikTok's oEmbed as its documentation shows it, with the caption and author it no longer gave for the example. */
        const val TIKTOK_WITH_CAPTION = """{"version":"1.0","type":"video","title":"Scramble up ur name & I’ll try to guess it😍❤️ #foryoupage","author_url":"https://www.tiktok.com/@scout2015","author_name":"Scout, Suki & Stella","author_unique_id":"scout2015","provider_name":"TikTok","thumbnail_url":"https://p16-sign-va.tiktokcdn.com/example.jpeg"}"""
    }
}
