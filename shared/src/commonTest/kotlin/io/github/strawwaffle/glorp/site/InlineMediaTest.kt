package io.github.strawwaffle.glorp.site

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Video tiles and YouTube and Reddit cards under messages, as the userscript has them. */
class InlineMediaTest {
    private val on = InlineOptions(on = true)

    @Test
    fun videoLinksAreImgursAndAnyMp4OrWebm() {
        val gifv = videoLink("https://imgur.com/Ab12Cd3.gifv")!!
        assertEquals("https://i.imgur.com/Ab12Cd3.mp4", gifv.url)
        assertEquals("https://i.imgur.com/Ab12Cd3m.jpg", gifv.thumb)
        val catbox = videoLink("https://files.catbox.moe/k2x9.mp4")!!
        assertEquals("https://files.catbox.moe/k2x9.mp4", catbox.url)
        assertEquals("catbox.moe", catbox.host)
        assertNull(catbox.thumb)
        // WebM only where the player plays it (not iOS's AVPlayer): there it stays a link.
        val webm = videoLink("https://files.catbox.moe/k2x9.webm")
        if (webmPlays) assertEquals("https://files.catbox.moe/k2x9.webm", webm!!.url) else assertNull(webm)
        assertNull(videoLink("http://example.com/a.mp4"), "https only")
        assertNull(videoLink("https://imgur.com/Ab12Cd3"), "an Imgur page is a picture")
    }

    @Test
    fun redditPostIdsFromTheirLinks() {
        assertEquals("1yd5cj4", redditPostId("https://www.reddit.com/r/Seattle/comments/1yd5cj4/what/"))
        assertEquals("abc123", redditPostId("https://old.reddit.com/comments/ABC123"))
        assertNull(redditPostId("https://www.reddit.com/r/Seattle/"))
    }

    @Test
    fun eachKindInItsPlaceAndTurnedOffOneByOne() {
        val links = listOf("https://youtu.be/dQw4w9WgXcQ?t=42", "https://www.reddit.com/r/Seattle/comments/1yd5cj4/what/")
        val both = inlinePreviews("look", links, on)
        assertTrue(both[0] is InlinePreview.Youtube && (both[0] as InlinePreview.Youtube).embed.startSeconds == 42, both.toString())
        assertTrue(both[1] is InlinePreview.Reddit, both.toString())
        assertEquals(emptyList(), inlinePreviews("look", links, on.copy(youtube = false, reddit = false)))
        assertEquals(emptyList(), inlinePreviews("look", listOf("https://imgur.com/Ab12Cd3.gifv"), on.copy(videos = false)))
        assertTrue(inlinePreviews("look", listOf("https://imgur.com/Ab12Cd3.gifv"), on).single() is InlinePreview.Video)
        // Spoilers never, NSFW only with its setting.
        assertEquals(emptyList(), inlinePreviews("nsfw https://imgur.com/Ab12Cd3.gifv", listOf("https://imgur.com/Ab12Cd3.gifv"), on))
    }
}
