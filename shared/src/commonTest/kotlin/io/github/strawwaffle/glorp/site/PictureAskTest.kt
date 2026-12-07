package io.github.strawwaffle.glorp.site

import io.github.strawwaffle.glorp.chat.LocalOptions
import io.github.strawwaffle.glorp.chat.MemoryChatPrefs
import io.github.strawwaffle.glorp.upload.BUILT_IN_HOSTS
import io.github.strawwaffle.glorp.upload.hostHome
import io.github.strawwaffle.glorp.upload.hostPrivacyNote
import io.github.strawwaffle.glorp.upload.hostSite
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Pictures from Glorp's upload sites that chat-gui doesn't load wait to be asked for. */
class PictureAskTest {
    @Test
    fun asksOnlyForUploadSitesChatDoesNotLoad() {
        // Glorp's upload sites that chat-gui leaves out.
        assertEquals("img.fish", pictureAskHost("https://img.fish/abc.png", false, emptySet()))
        assertEquals("put.icu", pictureAskHost("https://put.icu/abc.jpg", false, emptySet()))
        assertEquals("i.nuuls.com", pictureAskHost("https://i.nuuls.com/abc.png", false, emptySet()))
        assertEquals("litter.catbox.moe", pictureAskHost("https://litter.catbox.moe/abc.png", false, emptySet()))
        // chat-gui's own list loads as before.
        assertNull(pictureAskHost("https://files.catbox.moe/abc.png", false, emptySet()))
        assertNull(pictureAskHost("https://i.imgur.com/AbC123x.png", false, emptySet()))
        assertNull(pictureAskHost("https://pbs.twimg.com/media/x.jpg", false, emptySet()))
        // Other sites aren't previewed at all without "any site", so there's nothing to ask.
        assertNull(pictureAskHost("https://example.com/cat.jpg", false, emptySet()))
        // The asked-for ones are still previewed (once allowed).
        assertEquals(PreviewKind.Picture("https://img.fish/abc.png"), previewKind("https://img.fish/abc.png", false))
    }

    @Test
    fun anyHostLoadsWithoutAsking() {
        assertNull(pictureAskHost("https://img.fish/abc.png", true, emptySet()))
        assertNull(pictureAskHost("https://litter.catbox.moe/abc.png", true, emptySet()))
    }

    @Test
    fun rememberedSitesLoadWithoutAsking() {
        assertNull(pictureAskHost("https://img.fish/abc.png", false, setOf("img.fish")))
        assertNull(pictureAskHost("https://IMG.FISH/abc.png", false, setOf("img.fish")))
        // Only that site.
        assertEquals("put.icu", pictureAskHost("https://put.icu/abc.png", false, setOf("img.fish")))
    }

    @Test
    fun allowedSitesAreKeptOnThisDeviceAndCanBeRemoved() {
        val prefs = MemoryChatPrefs()
        val options = LocalOptions(prefs)
        assertTrue(options.allowedPictureHosts.isEmpty())
        options.allowPictureHost("img.fish")
        options.allowPictureHost("Put.icu")
        assertEquals(setOf("img.fish", "put.icu"), options.allowedPictureHosts)
        // Read back after a restart.
        assertEquals(setOf("img.fish", "put.icu"), LocalOptions(prefs).allowedPictureHosts)
        options.forgetPictureHost("img.fish")
        assertEquals(setOf("put.icu"), options.allowedPictureHosts)
        assertEquals(setOf("put.icu"), LocalOptions(prefs).allowedPictureHosts)
        assertEquals("img.fish", pictureAskHost("https://img.fish/abc.png", false, options.allowedPictureHosts))
        options.forgetPictureHost("put.icu")
        assertTrue(LocalOptions(prefs).allowedPictureHosts.isEmpty())
    }

    @Test
    fun hostNotesSayWhoSeesTheIpAddress() {
        val fish = BUILT_IN_HOSTS.single { it.id == "imgfish" }
        val catbox = BUILT_IN_HOSTS.single { it.id == "catbox" }
        val litterbox = BUILT_IN_HOSTS.single { it.id == "litterbox" }
        assertEquals("img.fish", hostSite(fish))
        assertEquals("https://img.fish/", hostHome(fish))
        assertEquals("catbox.moe", hostSite(litterbox))
        assertEquals(
            "Not previewed in destiny.gg chat for most people; they see a link. Glorp users who load it share their IP address with img.fish.",
            hostPrivacyNote(fish),
        )
        assertEquals(
            "Previewed in destiny.gg chat; everyone who sees it loads it from catbox.moe, which sees their IP address.",
            hostPrivacyNote(catbox),
        )
    }
}
