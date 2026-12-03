package io.github.strawwaffle.glorp.site

import io.github.strawwaffle.glorp.video.kickVideoPage
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class KickLinksTest {
    @Test
    fun readsChannelsAndRecordings() {
        assertEquals(Embed("kick", "destiny"), kickLinkEmbed("https://kick.com/Destiny"))
        assertEquals(Embed("kick", "anythingelse"), kickLinkEmbed("https://www.kick.com/anythingelse/?ref=x"))
        assertEquals(
            Embed("kick-vod", "destiny/01a23833-41c8-7ec4-ae93-5b197cc75b64"),
            kickLinkEmbed("https://kick.com/destiny/videos/01A23833-41C8-7EC4-AE93-5B197CC75B64"),
        )
        assertEquals(
            Embed("kick-vod", "destiny/01a23833-41c8-7ec4-ae93-5b197cc75b64", 754),
            kickLinkEmbed("https://kick.com/destiny/videos/01a23833-41c8-7ec4-ae93-5b197cc75b64?t=754"),
        )
        // The key Glorp opens it by comes back to the same embed.
        val vod = kickLinkEmbed("https://kick.com/destiny/videos/01a23833-41c8-7ec4-ae93-5b197cc75b64?t=754")!!
        assertEquals(vod, Embed.parse(vod.key + "?t=754"))
    }

    @Test
    fun leavesTheRestToTheBrowser() {
        assertNull(kickLinkEmbed("https://kick.com/"))
        assertNull(kickLinkEmbed("https://kick.com/browse"))
        assertNull(kickLinkEmbed("https://kick.com/categories/just-chatting"))
        assertNull(kickLinkEmbed("https://kick.com/destiny?clip=clip_01ABC"))
        assertNull(kickLinkEmbed("https://kick.com/destiny/clips/clip_01ABC"))
        assertNull(kickLinkEmbed("https://kick.com/destiny/videos/not-an-id"))
        assertNull(kickLinkEmbed("https://evil.example/kick.com/destiny"))
    }

    @Test
    fun readsAVideoPage() {
        // Trimmed from kick.com/destiny/videos/01a23833-… on 2026-12-03.
        val page = """<script>{"name":"KICK"}</script><script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"VideoObject","@id":"https://kick.com/destiny/videos/01a23833#video","name":"chillin' breh \"live\"","uploadDate":"2026-12-02T19:20:13.000Z","contentUrl":"https://stream.kick.com/3c81249a5ce0/ivs/v1/196233775518/0PMYoN0I2p4i/2026/12/2/19/20/QuPtntIwvwxc/media/hls/master.m3u8"}]}</script>"""
        assertEquals(
            "https://stream.kick.com/3c81249a5ce0/ivs/v1/196233775518/0PMYoN0I2p4i/2026/12/2/19/20/QuPtntIwvwxc/media/hls/master.m3u8" to "chillin' breh \"live\"",
            kickVideoPage(page),
        )
        assertNull(kickVideoPage("<html>no video</html>"))
    }
}
