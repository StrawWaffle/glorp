package io.github.strawwaffle.glorp.community

import io.ktor.client.engine.mock.respond
import kotlin.math.abs
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

class DvrTest {
    // Trimmed from strawwaffle.dev/dgg-dvr/data/vods.json on 2026-12-03.
    private val vods = """[
      {"id":"tjbAO_t8B5U","title":"2026-12-02 destiny chillin' breh","date":"2026-12-02","duration":31966,"start":1796239213,"source":"live","fixes":[],"chapters":[[0,"AFK: Intro screen (made by mrGemzar)"],[430,"Chatting: Twitch ban update"]]},
      {"id":"D33I_U6f7iM","title":"2026-11-30 destiny Let's Play MINECRAFT","date":"2026-11-30","duration":10834,"start":1795999974,"source":"kick","fixes":[[1800,-2],[5400,-2],[9000,-1],[12600,-13]],"chapters":[[160,"HaSLOP: cope"]],"extra":1},
      {"id":"old","title":"2022 08 30 The Great Purge II","date":"2022-08-30","duration":3600,"start":1661900000,"source":"live","fixes":[],"chapters":[]},
      {"title":"no id"}
    ]"""

    // Trimmed from kick-vods.json: [channel, start, end, expires, playlist, title, thumbnail].
    private val kick = """[
      ["prsek",1796287954,1796300558,1798879954,"https://stream.kick.com/a/master.m3u8","chiller mornin stream","https://web.kick.com/t.jpeg"],
      ["destiny",1795999937,1796010900,1798591974,"https://stream.kick.com/b/master.m3u8","Let's Play MINECRAFT",""],
      ["destiny",1796239213,1796271179,1798831213,"https://stream.kick.com/c/master.m3u8","chillin' breh"]
    ]"""

    private val streams = DvrApi.parseStreams(vods)
    private val recordings = DvrApi.parseRecordings(kick)
    private val minecraft = streams[1]

    private fun near(expected: Double, actual: Double) = assertTrue(abs(expected - actual) < 1e-6, "expected $expected, got $actual")

    @Test
    fun readsTheLists() {
        assertEquals(listOf("tjbAO_t8B5U", "D33I_U6f7iM", "old"), streams.map { it.id })
        assertEquals("chillin' breh", streams[0].shortTitle)
        assertEquals("The Great Purge II", streams[2].shortTitle)
        assertEquals(listOf(1800 to -2.0, 5400 to -2.0, 9000 to -1.0, 12600 to -13.0), minecraft.fixes)
        assertEquals(DvrChapter(430, "Chatting: Twitch ban update"), streams[0].chapters[1])
        assertEquals(3, recordings.size)
        assertNull(recordings[1].thumbnail)
        assertNull(recordings[2].thumbnail)
        assertEquals("https://web.kick.com/t.jpeg", recordings[0].thumbnail)
    }

    // The same moments in DGG DVR's player (site/app.js fixAt, site/kick.js kickMap), run in Node.
    @Test
    fun mapsTimeAsTheSiteDoes() {
        val expected = listOf(0 to -2.0, 1000 to -2.0, 1800 to -2.0, 3600 to -2.0, 7000 to -2.0, 9000 to -2.0,
            11000 to -1.4444444444444444, 12600 to -1.0, 20000 to -1.0)
        for ((t, fix) in expected) near(fix, fixAt(minecraft.fixes, t.toDouble()))
        // The -13 at 12600 is a stray: the median of its neighbours drops it.
        val rec = recordings[1].copy(start = minecraft.start - 37)
        val time = KickTime(minecraft, rec)
        near(35.0, time.inner(0.0))
        near(11035.555555582047, time.inner(11000.0))
        near(12636.0, time.inner(12600.0))
        for (t in listOf(0.0, 3600.0, 11000.0, 20000.0)) assertTrue(abs(time.outer(time.inner(t)) - t) < 1e-3)
        val spike = listOf(1800 to 5.0, 5400 to -40.0, 9000 to 6.0)
        near(5.0, fixAt(spike, 5400.0))
        near(5.5, fixAt(spike, 7200.0))
        near(0.0, fixAt(emptyList(), 100.0))
    }

    @Test
    fun findsKicksCopy() {
        val now = 1796300000L
        assertEquals("https://stream.kick.com/b/master.m3u8", kickCopy(minecraft, recordings, now)?.playlist)
        assertEquals("https://stream.kick.com/c/master.m3u8", kickCopy(streams[0], recordings, now)?.playlist)
        assertNull(kickCopy(streams[2], recordings, now), "older than Kick keeps")
        assertNull(kickCopy(minecraft, recordings, 1798591974L), "deleted by then")
        val short = recordings[1].copy(end = minecraft.start + 5000) // under half the stream
        assertNull(kickCopy(minecraft, listOf(short), now))
        assertNull(kickCopy(minecraft, listOf(recordings[1].copy(channel = "prsek")), now))
    }

    @Test
    fun writesTimesAndLinks() {
        assertEquals("0s", dvrLinkTime(0.0))
        assertEquals("10m0s", dvrLinkTime(600.0))
        assertEquals("1h1m40s", dvrLinkTime(3700.9))
        assertEquals("https://strawwaffle.dev/dgg-dvr/watch.html?v=D33I_U6f7iM&t=2m40s", dvrWatchLink(minecraft, 160.0))
        assertEquals("8h 52m", dvrDuration(31966))
        assertEquals("45m", dvrDuration(2700))
        assertEquals("1:02:03", dvrClock(3723))
        assertEquals("7:10", dvrClock(430))
    }

    @Test
    fun listsReplaysWithChannels() {
        val now = 1796300000L
        val withLoose = recordings + KickRecording("anythingelse", 1796100000, 1796110000, 1798842000, "https://stream.kick.com/d/master.m3u8", "", null) +
            KickRecording("someoneelse", 1796250000, 1796260000, 1798842000, "https://stream.kick.com/e/master.m3u8", "x", null)
        val items = dvrItems(streams, withLoose, now)
        // Newest first; Kick's copies ride on their streams; other channels' recordings stand alone; unlisted channels are left out.
        assertEquals(listOf("tjbAO_t8B5U", "https://stream.kick.com/d/master.m3u8", "D33I_U6f7iM", "old"), items.map { it.key })
        assertEquals("https://stream.kick.com/c/master.m3u8", items[0].recording?.playlist)
        assertEquals("https://i.ytimg.com/vi/tjbAO_t8B5U/mqdefault.jpg", items[0].thumbnail)
        val loose = items[1]
        assertEquals("anythingelse", loose.channel)
        assertEquals("Untitled", loose.title)
        assertEquals(10000, loose.duration)
        assertEquals(
            "https://strawwaffle.dev/dgg-dvr/watch.html?kick=https%3A%2F%2Fstream.kick.com%2Fd%2Fmaster.m3u8&start=1796100000&title=&exp=1798842000&t=1m0s",
            loose.link(60.0),
        )
        // Once Kick deletes them, the copies go and the stream stays.
        assertEquals(listOf("tjbAO_t8B5U", "D33I_U6f7iM", "old"), dvrItems(streams, withLoose, 1799000000L).map { it.key })
    }

    @Test
    fun searchesTitlesAndChapters() {
        val items = dvrItems(streams, recordings, 1796300000L)
        assertEquals(listOf("D33I_U6f7iM"), searchReplays(items, "minecraft").map { it.first.key })
        val twitch = searchReplays(items, "twitch BAN")
        assertEquals(listOf("tjbAO_t8B5U"), twitch.map { it.first.key })
        assertEquals(listOf(430), twitch[0].second.map { it.at })
        assertEquals(3, searchReplays(items, "  ").size)
        assertTrue(searchReplays(items, "destiny").isEmpty(), "the uploads' 'destiny' prefix isn't searched")
    }

    @Test
    fun aReplayComesBackWhereItWas() {
        val prefs = io.github.strawwaffle.glorp.chat.MemoryChatPrefs()
        DvrReplays.prefs = prefs
        val items = dvrItems(streams, recordings, 1796300000L)
        val embed = DvrReplays.embed(items[0], 160.0)
        val key = DvrReplays.playerKey(embed)
        assertEquals("dvr/tjbAO_t8B5U@160", key)
        DvrReplays.savePlace(key, 3_600_000)
        DvrReplays.savePlace("dvr/other@0", 5) // another replay's place isn't this one's
        // Glorp closed by Android and opened again: the replay, Kick's copy and the place come back.
        DvrReplays.picked(embed)
        val back = DvrReplays.restore(1796300100L)
        assertEquals(embed, back)
        assertEquals("https://stream.kick.com/c/master.m3u8", DvrReplays.item(back!!.id)?.recording?.playlist)
        assertEquals(3_600_000L, DvrReplays.placeOf(key))
        // A day later it's let go; picking something else forgets it at once.
        // picked() saved it by the real clock.
        assertNull(DvrReplays.restore(kotlin.time.Clock.System.now().epochSeconds + 2 * 86_400))
        DvrReplays.embed(items[0])
        DvrReplays.picked(io.github.strawwaffle.glorp.site.Embed("kick", "destiny"))
        assertNull(DvrReplays.restore(1796300100L))
        DvrReplays.prefs = null
    }

    @Test
    fun keepsPlacesForContinueWatching() {
        val prefs = io.github.strawwaffle.glorp.chat.MemoryChatPrefs()
        DvrReplays.prefs = prefs
        val items = dvrItems(streams, recordings, 1796300000L)
        val chillin = items[0] // with Kick's copy
        val old = items.first { it.key == "old" }
        DvrReplays.savePlace(DvrReplays.playerKey(DvrReplays.embed(old)), 1_200_000)
        // Kick's copy starts at the same moment here, so its time is the upload's, through the corrections (none).
        DvrReplays.savePlace(DvrReplays.playerKey(DvrReplays.embed(chillin)), 3_600_000)
        assertEquals(listOf("tjbAO_t8B5U", "old"), DvrReplays.places().map { it.first }, "newest first")
        assertEquals(3600.0, DvrReplays.resumeAt(chillin))
        assertEquals(1200.0, DvrReplays.resumeAt(old))
        // Watched to the end: nothing to carry on with.
        DvrReplays.savePlace(DvrReplays.playerKey(DvrReplays.embed(old)), 3_590_000)
        assertNull(DvrReplays.resumeAt(old))
        DvrReplays.forget("tjbAO_t8B5U")
        assertEquals(listOf("old"), DvrReplays.places().map { it.first })
        // One place per replay, whatever chapter it was started from.
        for (i in 1..25) DvrReplays.savePlace(DvrReplays.playerKey(DvrReplays.embed(old, i.toDouble())), 100_000L + i)
        assertEquals(1, DvrReplays.places().size)
        DvrReplays.prefs = null
    }

    @Test
    fun marksChaptersInThePlayersTime() {
        val item = dvrItems(streams, recordings, 1796300000L)[1] // Minecraft, Kick's copy 37 s early
        val key = DvrReplays.playerKey(DvrReplays.embed(item))
        assertEquals(listOf((KickTime(minecraft, item.recording!!).inner(160.0) * 1000).toLong() to "HaSLOP: cope"), DvrReplays.marks(key))
        assertTrue(DvrReplays.marks("youtube/x").isEmpty())
        assertTrue(DvrReplays.marks(null).isEmpty())
    }

    @Test
    fun readsDvrLinks() {
        val e = dvrLinkEmbed("https://strawwaffle.dev/dgg-dvr/watch.html?v=D33I_U6f7iM&t=1h2m3s")
        assertEquals(io.github.strawwaffle.glorp.site.Embed("dvr", "D33I_U6f7iM", 3723), e)
        assertEquals(io.github.strawwaffle.glorp.site.Embed("dvr", "D33I_U6f7iM", null), dvrLinkEmbed("https://strawwaffle.dev/dgg-dvr/?v=D33I_U6f7iM"))
        assertNull(dvrLinkEmbed("https://strawwaffle.dev/dgg-dvr/"))
        assertNull(dvrLinkEmbed("https://strawwaffle.dev/dgg-dvr/watch.html?v=short"))
        assertNull(dvrLinkEmbed("https://example.com/dgg-dvr/watch.html?v=D33I_U6f7iM"))
        assertNull(dvrLinkEmbed("https://strawwaffle.dev/dgg-dvr/watch.html?kick=https%3A%2F%2Fevil.example%2Fa.m3u8"))
        val link = dvrItems(streams, recordings + KickRecording("anythingelse", 1796100000, 1796110000, 1798842000, "https://stream.kick.com/d/master.m3u8", "hi there", null), 1796300000L)
            .first { it.channel == "anythingelse" }.link(60.0)
        val kick = dvrLinkEmbed(link)!!
        assertEquals(60, kick.startSeconds)
        val item = DvrReplays.item(kick.id)!!
        assertEquals("https://stream.kick.com/d/master.m3u8", item.recording?.playlist)
        assertEquals("hi there", item.title)
        assertEquals(1796100000L, item.start)
        assertEquals(3723, readLinkTime("1h2m3s"))
        assertEquals(754, readLinkTime("754"))
        assertEquals(720, readLinkTime("12m"))
        assertNull(readLinkTime("abc"))
    }

    @Test
    fun looksUpAReplayFromALink() = kotlinx.coroutines.test.runTest {
        DvrReplays.forgetItems()
        val asked = ArrayList<String>()
        var format = """{"format":1}"""
        val http = io.ktor.client.HttpClient(io.ktor.client.engine.mock.MockEngine { request ->
            asked += request.url.toString()
            val path = request.url.encodedPath
            respond(when {
                path.endsWith("app.json") -> format
                path.endsWith("kick-vods.json") -> kick
                else -> vods
            }, io.ktor.http.HttpStatusCode.OK)
        })
        val item = DvrReplays.lookup(http, "D33I_U6f7iM")
        assertEquals("Let's Play MINECRAFT", item?.title)
        assertEquals(item, DvrReplays.item("D33I_U6f7iM"))
        assertEquals(setOf("app.json", "vods.json", "kick-vods.json").map { "https://strawwaffle.dev/dgg-dvr/data/$it" }.toSet(), asked.toSet())
        // Known now: no second fetch.
        DvrReplays.lookup(http, "D33I_U6f7iM")
        assertEquals(3, asked.size)
        assertNull(DvrReplays.lookup(http, "nonexistent1"))
        // Kept once looked up, as one picked from the list is.
        val prefs = io.github.strawwaffle.glorp.chat.MemoryChatPrefs()
        DvrReplays.prefs = prefs
        val linked = io.github.strawwaffle.glorp.site.Embed("dvr", "D33I_U6f7iM", 3723)
        DvrReplays.picked(linked)
        assertEquals(linked, DvrReplays.restore())
        DvrReplays.prefs = null
        // Lists in a newer shape aren't read: the link falls back to DGG DVR's page.
        DvrReplays.forgetItems()
        format = """{"format":2}"""
        assertNull(DvrReplays.lookup(http, "D33I_U6f7iM"))
        assertTrue(DvrApi(http).readable().not())
        // An app.json that can't be read doesn't hide the replays.
        format = "<html>404</html>"
        assertTrue(DvrApi(http).readable())
    }

    @Test
    fun aReplayPastKicksCopyGoesBackToYouTube() {
        val prefs = io.github.strawwaffle.glorp.chat.MemoryChatPrefs()
        DvrReplays.prefs = prefs
        val item = dvrItems(streams, recordings, 1796300000L)[0]
        val embed = DvrReplays.embed(item)
        DvrReplays.savePlace(DvrReplays.playerKey(embed), 60_000)
        // Restored after Kick deleted its copy (saved that day, for the test): the upload, from the start.
        prefs.put("dvr.replay", prefs.get("dvr.replay")!!.replace(Regex(""""at":\d+"""), "\"at\":${recordings[2].expires}"))
        val again = DvrReplays.restore(recordings[2].expires + 10)!!
        assertNull(DvrReplays.item(again.id)?.recording)
        assertNull(DvrReplays.placeOf(DvrReplays.playerKey(again)), "a Kick place means nothing on YouTube")
        DvrReplays.prefs = null
    }
}
