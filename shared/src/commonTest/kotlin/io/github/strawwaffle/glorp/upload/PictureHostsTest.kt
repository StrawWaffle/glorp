package io.github.strawwaffle.glorp.upload

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class PictureHostsTest {
    private val html = "<!DOCTYPE html><html><head><title>502 Bad Gateway</title></head><body>nginx</body></html>"

    @Test
    fun femboyBeautyGivesItsLinkInJson() {
        val body = """{"id":"abc123","ext":"jpg","type":"image/jpeg","checksum":"00ff","key":"k3y","link":"https://femboy.beauty/abc123","delete":"https://femboy.beauty/delete?k3y"}"""
        assertEquals("https://femboy.beauty/abc123", readAnswer(PictureHost.FemboyBeauty, 200, body))
        assertFailsWith<UploadFailed> {
            readAnswer(PictureHost.FemboyBeauty, 200, body.replace("https://femboy.beauty/abc123", "https://evil.example/abc123"))
        }
        assertFailsWith<UploadFailed> {
            readAnswer(PictureHost.FemboyBeauty, 200, body.replace("https://femboy.beauty/abc123", "http://femboy.beauty/abc123"))
        }
        assertFailsWith<UploadFailed> {
            readAnswer(PictureHost.FemboyBeauty, 200, body.replace("https://femboy.beauty/abc123", "https://femboy.beauty.evil.example/x"))
        }
        assertFailsWith<UploadFailed> { readAnswer(PictureHost.FemboyBeauty, 502, html) }
        assertFailsWith<UploadFailed> { readAnswer(PictureHost.FemboyBeauty, 200, html) }
        assertFailsWith<UploadFailed> { readAnswer(PictureHost.FemboyBeauty, 200, """{"error":"too big"}""") }
    }

    @Test
    fun catboxGivesItsLinkAsText() {
        assertEquals("https://files.catbox.moe/a1b2c3.png", readAnswer(PictureHost.Catbox, 200, "https://files.catbox.moe/a1b2c3.png\n"))
        assertFailsWith<UploadFailed> { readAnswer(PictureHost.Catbox, 200, "https://litter.catbox.moe/a1b2c3.png") }
        assertFailsWith<UploadFailed> { readAnswer(PictureHost.Catbox, 200, "https://files.catbox.moe.evil.example/a.png") }
        assertFailsWith<UploadFailed> { readAnswer(PictureHost.Catbox, 412, html) }
        assertFailsWith<UploadFailed> { readAnswer(PictureHost.Catbox, 200, html) }
        assertFailsWith<UploadFailed> { readAnswer(PictureHost.Catbox, 200, "File too large") }
    }

    @Test
    fun litterboxGivesItsLinkAsText() {
        assertEquals("https://litter.catbox.moe/q9w8e7.jpg", readAnswer(PictureHost.Litterbox, 200, "https://litter.catbox.moe/q9w8e7.jpg"))
        assertFailsWith<UploadFailed> { readAnswer(PictureHost.Litterbox, 200, "https://files.catbox.moe/q9w8e7.jpg") }
        assertFailsWith<UploadFailed> { readAnswer(PictureHost.Litterbox, 200, "https://litter.catbox.moe/") }
        assertFailsWith<UploadFailed> { readAnswer(PictureHost.Litterbox, 500, html) }
        assertFailsWith<UploadFailed> { readAnswer(PictureHost.Litterbox, 200, html) }
    }

    @Test
    fun retentionIsSaidPlainly() {
        assertEquals("kept on femboy.beauty", retention(PictureHost.FemboyBeauty, LitterboxTime.Hour))
        assertEquals("kept permanently; it can't be deleted", retention(PictureHost.Catbox, LitterboxTime.Hour))
        assertEquals("deleted after 1 hour", retention(PictureHost.Litterbox, LitterboxTime.Hour))
        assertEquals("deleted after 3 days", retention(PictureHost.Litterbox, LitterboxTime.ThreeDays))
    }

    @Test
    fun eachHostLinksItsTerms() {
        assertEquals("https://femboy.beauty/terms", PictureHost.FemboyBeauty.terms)
        assertEquals("https://catbox.moe/legal.php", PictureHost.Catbox.terms)
        // Litterbox is catbox's service, under catbox's terms.
        assertEquals(PictureHost.Catbox.terms, PictureHost.Litterbox.terms)
    }

    @Test
    fun sizesReadNaturally() {
        assertEquals("900 bytes", sizeLabel(900))
        assertEquals("380 KB", sizeLabel(380 * 1024))
        assertEquals("2.4 MB", sizeLabel(2_516_582))
    }
}
