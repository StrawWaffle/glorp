package io.github.strawwaffle.glorp.site

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** The userscript's `inline` rules (pages/userscript/glorp.user.js), with the lines its Playwright checks play. */
class InlinePreviewsTest {
    private val gif = "https://files.catbox.moe/fdo2eb.gif"
    private val xPost = "https://x.com/hitochan1271210/status/2126672756595183753"
    private val on = InlineOptions(on = true)

    private fun previews(text: String, options: InlineOptions = on) =
        inlinePreviews(text, Regex("""https?://\S+""").findAll(text).map { it.value }.toList(), options)

    @Test
    fun nothingWhileTurnedOff() {
        assertEquals(emptyList(), previews("look at this $gif", InlineOptions()))
        assertEquals(emptyList(), previews("$xPost wow", InlineOptions(nsfw = true, nsfl = true)))
    }

    @Test
    fun picturesAndPostsFromTheHarnessLines() {
        assertEquals(listOf(InlinePreview.Picture(gif, gif, gif)), previews("look at this $gif"))
        assertEquals(listOf(InlinePreview.Post(xPost, "2126672756595183753")), previews("$xPost wow"))
    }

    @Test
    fun theSameThingLinkedTwiceIsPreviewedOnce() {
        val a = "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3345s"
        val b = "https://youtu.be/dQw4w9WgXcQ"
        val got = previews("REMINDER $a he's a loser $b")
        assertEquals(1, got.size)
        assertEquals(a, got.single().link)
        assertEquals(listOf(InlinePreview.Post(xPost, "2126672756595183753")), previews("$xPost and again $xPost"))
        // Two different things still get one each.
        assertEquals(2, previews("$a $gif").size)
    }

    @Test
    fun nsfwAndNsflOnlyWithTheirOwnSettings() {
        assertEquals(emptyList(), previews("nsfw $gif"))
        assertEquals(1, previews("nsfw $gif", on.copy(nsfw = true)).size)
        assertEquals(emptyList(), previews("nsfw $gif", on.copy(nsfl = true)))
        assertEquals(emptyList(), previews("NSFL $gif"))
        assertEquals(emptyList(), previews("NSFL $gif", on.copy(nsfw = true)))
        assertEquals(1, previews("NSFL $gif", on.copy(nsfl = true)).size)
        // A message saying both is chat-gui's NSFL link.
        assertEquals(emptyList(), previews("nsfw and nsfl $gif", on.copy(nsfw = true)))
        assertEquals(1, previews("nsfw and nsfl $gif", on.copy(nsfl = true)).size)
        // An X post in a marked message waits the same way.
        assertEquals(emptyList(), previews("nsfw $xPost"))
        // Only whole words mark a message.
        assertEquals(1, previews("nsfwish $gif").size)
    }

    @Test
    fun spoilersNever() {
        assertEquals(emptyList(), previews("spoilers $gif"))
        assertEquals(emptyList(), previews("spoilers $gif", on.copy(nsfw = true, nsfl = true, anyHost = true)))
        assertEquals(emptyList(), previews("SPOILERS $xPost", on.copy(nsfw = true, nsfl = true)))
    }

    @Test
    fun theHostsAndEndingsChatGuiTrusts() {
        // Imgur pages by their thumbnail, opening large as the original.
        assertEquals(listOf(InlinePreview.Picture("https://imgur.com/AbC123x", "https://i.imgur.com/AbC123xm.jpg", "https://i.imgur.com/AbC123x.jpg")), previews("https://imgur.com/AbC123x"))
        // Imgur's .gifv is a video: a tile with its thumbnail, played in Glorp's player (InlineMediaTest).
        assertEquals(listOf(InlinePreview.Video("https://i.imgur.com/AbC123x.gifv", "https://i.imgur.com/AbC123x.mp4", "https://i.imgur.com/AbC123xm.jpg", "Imgur")), previews("https://i.imgur.com/AbC123x.gifv"))
        assertEquals("https://i.imgur.com/AbC123x.png", (previews("https://i.imgur.com/AbC123x.png").single() as InlinePreview.Picture).url)
        // Upload hosts' short links are the file itself.
        for (host in listOf("catbox.moe", "files.catbox.moe", "kappa.lol", "gachi.gay", "femboy.beauty", "segs.lol")) {
            assertEquals(1, previews("https://$host/abc123").size, host)
        }
        assertEquals("https://pbs.twimg.com/media/x.jpg", (previews("https://pbs.twimg.com/media/x.jpg").single() as InlinePreview.Picture).url)
        // Extensions: png, jpg, jpeg, gif, webp, avif, any case; nothing else.
        for (ext in listOf("png", "jpg", "jpeg", "gif", "webp", "avif", "JPG")) assertEquals(1, previews("https://files.catbox.moe/a.$ext").size, ext)
        for (ext in listOf("svg", "html")) assertEquals(0, previews("https://files.catbox.moe/a.$ext").size, ext)
        assertTrue(previews("https://files.catbox.moe/a.mp4").single() is InlinePreview.Video)
        // WebM only where the player plays it (not iOS's AVPlayer).
        assertEquals(if (webmPlays) 1 else 0, previews("https://files.catbox.moe/a.webm").count { it is InlinePreview.Video })
        // Other sites only with the site's "preview images from any site"; never over plain http.
        assertEquals(emptyList(), previews("https://example.com/cat.jpg"))
        assertEquals(1, previews("https://example.com/cat.jpg", on.copy(anyHost = true)).size)
        assertEquals(emptyList(), previews("http://files.catbox.moe/fdo2eb.gif", on.copy(anyHost = true)))
        assertEquals(emptyList(), previews("https://example.com/page", on.copy(anyHost = true)))
    }

    @Test
    fun xPostsOnEveryHostOfX() {
        for (host in listOf("x.com", "www.x.com", "mobile.x.com", "twitter.com", "www.twitter.com", "mobile.twitter.com")) {
            assertEquals(listOf(InlinePreview.Post("https://$host/jack/status/20", "20")), previews("https://$host/jack/status/20"), host)
        }
        assertEquals(emptyList(), previews("https://x.com/jack"))
        assertEquals(emptyList(), previews("https://nitter.net/jack/status/20"))
    }

    @Test
    fun twoAtMostInLinkOrder() {
        val three = previews("https://files.catbox.moe/a.png $xPost https://files.catbox.moe/b.png")
        assertEquals(listOf("https://files.catbox.moe/a.png", xPost), three.map { it.link })
        // Links with no preview don't take a place.
        assertEquals(2, previews("https://example.com/x https://files.catbox.moe/a.png https://files.catbox.moe/b.png").size)
    }
}
