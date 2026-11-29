package io.github.strawwaffle.glorp.video

import io.github.strawwaffle.glorp.site.Embed
import io.github.strawwaffle.glorp.site.PreviewKind
import io.github.strawwaffle.glorp.site.picartoPreview
import io.github.strawwaffle.glorp.site.previewKind
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class PicartoStreamTest {
    // The API's answers, as they came.
    private val live = """
        {"data":{"channel":{"name":"RamenNuddel","title":"Ramen","online":true,"private":false,"adult":false,"viewers":24,
        "stream_name":"golive+RamenNuddel"},"getLoadBalancerUrl":{"url":"http://edge1-us-miami.picarto.tv"}}}
    """.trimIndent()
    private val offline = """
        {"data":{"channel":{"name":"Picarto","title":"Picarto.tv","online":false,"private":false,"adult":false,"viewers":0,
        "stream_name":"golive+Picarto"},"getLoadBalancerUrl":{"url":"http://edge1-eu-west.picarto.tv"}}}
    """.trimIndent()
    private val unknown = """{"data":{"channel":null,"getLoadBalancerUrl":{"url":"http://edge1-eu-west.picarto.tv"}}}"""

    @Test
    fun findsTheChannelInItsLinks() {
        assertEquals("RamenNuddel", PicartoStream.channelOf("https://picarto.tv/streampopout/RamenNuddel/public"))
        assertEquals("RamenNuddel", PicartoStream.channelOf("https://picarto.tv/streampopout/RamenNuddel"))
        assertEquals("RamenNuddel", PicartoStream.channelOf("https://picarto.tv/RamenNuddel"))
        assertEquals("ramennuddel", PicartoStream.channelOf("https://www.picarto.tv/ramennuddel/"))
        assertEquals("RamenNuddel", PicartoStream.channelOf("https://PICARTO.TV/RamenNuddel?ref=x"))
        assertNull(PicartoStream.channelOf("https://picarto.tv/"))
        assertNull(PicartoStream.channelOf("https://picarto.tv/explore"))
        assertNull(PicartoStream.channelOf("https://picarto.tv/Settings"))
        assertNull(PicartoStream.channelOf("https://picarto.tv/streampopout/RamenNuddel/s3cr3ttoken"))
        assertNull(PicartoStream.channelOf("https://picarto.tv/chatpopout/RamenNuddel/public"))
        assertNull(PicartoStream.channelOf("https://picarto.tv/RamenNuddel/videos"))
        assertNull(PicartoStream.channelOf("https://notpicarto.tv/RamenNuddel"))
        assertNull(PicartoStream.channelOf("https://picarto.com/RamenNuddel"))
    }

    @Test
    fun readsALiveChannel() {
        val info = PicartoStream.parse(live)!!
        assertTrue(info.live)
        assertEquals("RamenNuddel", info.name)
        assertEquals("Ramen", info.title)
        assertEquals(24, info.viewers)
        // On the edge the API picked, over HTTPS.
        assertEquals("https://edge1-us-miami.picarto.tv/stream/hls/golive%2BRamenNuddel/index.m3u8", info.playlist)
    }

    @Test
    fun readsAnOfflineChannel() {
        val info = PicartoStream.parse(offline)!!
        assertFalse(info.live)
        assertNull(info.playlist)
        assertNull(info.viewers)
    }

    @Test
    fun readsAnUnknownChannel() {
        assertNull(PicartoStream.parse(unknown))
        assertNull(PicartoStream.parse("""{"errors":[{"message":"Syntax Error"}]}"""))
    }

    @Test
    fun aPrivateStreamIsLiveButNotPlayable() {
        val info = PicartoStream.parse(live.replace("\"private\":false", "\"private\":true"))!!
        assertTrue(info.live && info.private)
        assertNull(info.playlist)
        assertEquals("RamenNuddel · live, private", picartoPreview(info).title.channel)
        assertNull(picartoPreview(info).embed)
    }

    @Test
    fun anEdgeOffPicartoIsntUsed() {
        val info = PicartoStream.parse(live.replace("edge1-us-miami.picarto.tv", "example.com"))!!
        assertEquals("https://edge1-us-losangeles.picarto.tv/stream/hls/golive%2BRamenNuddel/index.m3u8", info.playlist)
    }

    @Test
    fun previewsAChannelLinkWithWatchOnlyWhileLive() {
        assertEquals(PreviewKind.Stream("picarto", "RamenNuddel"), previewKind("https://picarto.tv/streampopout/RamenNuddel/public", false))

        val on = picartoPreview(PicartoStream.parse(live)!!)
        assertEquals("Ramen", on.title.title)
        assertEquals("RamenNuddel · live, 24 watching", on.title.channel)
        assertEquals(Embed("picarto", "RamenNuddel"), on.embed)
        assertEquals("RamenNuddel · live, 24 watching, 18+", picartoPreview(PicartoStream.parse(live.replace("\"adult\":false", "\"adult\":true"))!!).title.channel)

        val off = picartoPreview(PicartoStream.parse(offline)!!)
        assertEquals("Picarto · offline", off.title.channel)
        assertNull(off.embed)
    }

    @Test
    fun staysOffBigscreen() {
        val embed = Embed("picarto", "RamenNuddel")
        assertFalse(embed.onBigscreen)
        assertNull(Embed.parse("#picarto/RamenNuddel"))
        assertEquals("https://picarto.tv/streampopout/RamenNuddel/public", PicartoStream.playerUrl("RamenNuddel"))
    }
}
