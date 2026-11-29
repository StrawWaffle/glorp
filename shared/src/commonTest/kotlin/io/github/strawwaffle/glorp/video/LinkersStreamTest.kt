package io.github.strawwaffle.glorp.video

import io.github.strawwaffle.glorp.site.Embed
import io.github.strawwaffle.glorp.site.LinkPreview
import io.github.strawwaffle.glorp.site.PreviewKind
import io.github.strawwaffle.glorp.site.linkersPreview
import io.github.strawwaffle.glorp.site.previewKind
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class LinkersStreamTest {
    private val playlist = "https://media.linkers.ooo/live/367da84e/403619ac/master.m3u8"

    // The site's answer for a live channel, trimmed.
    private fun bootstrap(state: String, slug: String = "nuddel", playback: Boolean = true) = """
        {"channel":{"id":"eb20aceb","name":"Nuddel","slug":"$slug","title":"Nuddel's stream","description":"",
        "state":"$state","revision":"204",
        ${if (playback) """"playback":{"url":"$playlist","protocol":"hls","latencyMode":"standard","generationId":"403619ac"},""" else ""}
        "updatedAt":"2026-11-29T02:05:32.993Z","viewerCount":40},
        "me":null,"features":{"chat":true,"recordings":false},"csrfToken":null}
    """.trimIndent()

    @Test
    fun findsTheChannelInItsLinks() {
        assertEquals("nuddel", LinkersStream.channelOf("https://linkers.ooo/streaming/channels/nuddel"))
        assertEquals("nuddel", LinkersStream.channelOf("https://linkers.ooo/streaming/embed/channels/Nuddel"))
        assertEquals("nuddel", LinkersStream.channelOf("https://www.linkers.ooo/user/nuddel/"))
        assertEquals("nuddel", LinkersStream.channelOf("https://linkers.ooo/user/nuddel?tab=links"))
        assertNull(LinkersStream.channelOf("https://linkers.ooo/streaming"))
        assertNull(LinkersStream.channelOf("https://linkers.ooo/streaming/studio"))
        assertNull(LinkersStream.channelOf("https://linkers.ooo/user/nuddel/links"))
        assertNull(LinkersStream.channelOf("https://linkers.ooo/"))
        assertNull(LinkersStream.channelOf("https://notlinkers.ooo/user/nuddel"))
    }

    @Test
    fun readsALiveChannel() {
        val info = LinkersStream.parse(bootstrap("live"), "nuddel")!!
        assertTrue(info.live)
        assertEquals("Nuddel", info.name)
        assertEquals("Nuddel's stream", info.title)
        assertEquals(40, info.viewers)
        assertEquals(playlist, info.playlist)
        // Reconnecting keeps the last broadcast playable, as the site's player does.
        assertTrue(LinkersStream.parse(bootstrap("reconnecting"), "nuddel")!!.live)
    }

    @Test
    fun readsAnOfflineChannel() {
        val info = LinkersStream.parse(bootstrap("offline", playback = false), "nuddel")!!
        assertFalse(info.live)
        assertNull(info.playlist)
        assertNull(info.viewers)
        // A playlist left over while the channel says it's off doesn't count.
        assertFalse(LinkersStream.parse(bootstrap("offline"), "nuddel")!!.live)
    }

    @Test
    fun ignoresTheFeaturedChannelGivenInsteadOfTheOneAskedFor() {
        assertNull(LinkersStream.parse(bootstrap("live", slug = "someoneelse"), "nuddel"))
        assertNull(LinkersStream.parse("""{"channel":null,"me":null}""", "nuddel"))
    }

    @Test
    fun previewsAChannelLinkWithWatchOnlyWhileLive() {
        assertEquals(PreviewKind.Stream("nuddel"), previewKind("https://linkers.ooo/streaming/channels/nuddel", false))

        val live = linkersPreview("nuddel", LinkersStream.parse(bootstrap("live"), "nuddel")!!)
        assertEquals("Nuddel's stream", live.title.title)
        assertEquals("Nuddel · live, 40 watching", live.title.channel)
        assertEquals(Embed("linkers", "nuddel"), live.embed)

        val off: LinkPreview.Video = linkersPreview("nuddel", LinkersStream.parse(bootstrap("offline", playback = false), "nuddel")!!)
        assertEquals("Nuddel · offline", off.title.channel)
        assertNull(off.embed)
    }

    @Test
    fun staysOffBigscreen() {
        val embed = Embed("linkers", "nuddel")
        assertFalse(embed.onBigscreen)
        assertTrue(Embed("kick", "destiny").onBigscreen)
        // Chat's own embed links can't name it.
        assertNull(Embed.parse("#linkers/nuddel"))
    }
}
