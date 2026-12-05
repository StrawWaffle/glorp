package io.github.strawwaffle.glorp.video

import kotlin.test.Test
import kotlin.test.assertEquals

class FileFormatTest {
    @Test
    fun webmByItsExtension() {
        assertEquals(Playable.Format.Webm, fileFormat("https://example.com/a/clip.webm"))
        assertEquals(Playable.Format.Webm, fileFormat("https://example.com/clip.WEBM?x=1#t=2"))
    }

    @Test
    fun anythingElseIsMp4() {
        assertEquals(Playable.Format.Mp4, fileFormat("https://i.imgur.com/abcde.mp4"))
        assertEquals(Playable.Format.Mp4, fileFormat("https://example.com/webm/clip.mp4?f=.webm"))
    }
}
