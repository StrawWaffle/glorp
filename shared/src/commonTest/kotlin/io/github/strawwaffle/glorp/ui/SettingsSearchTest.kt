package io.github.strawwaffle.glorp.ui

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class SettingsSearchTest {
    private fun titles(query: String) = searchSettings(query).map { it.title }

    @Test
    fun findsByTitleFirst() {
        assertEquals("Show timestamps", titles("TIME").first())
        assertEquals("Show timestamps", titles("timestamps").first())
    }

    @Test
    fun findsByOtherWords() {
        assertTrue("Show pictures and X posts in chat" in titles("nsfw"))
        assertTrue("Sound when someone mentions you" in titles("volume"))
        assertTrue("Sound when someone mentions you" in titles("chime"))
        assertTrue("Data saver on mobile data" in titles("radio"))
        assertTrue(titles("radio").containsAll(listOf("DGG Radio: sound only", "Mark DGG Radio listeners in chat")))
        assertTrue("Theme" in titles("dark"))
        assertTrue("Theme" in titles("light"))
    }

    @Test
    fun findsBySection() {
        assertTrue("Font" in titles("look"))
    }

    @Test
    fun everyWordMustMatch() {
        assertEquals(listOf("Show NSFW"), titles("show nsfw").take(1))
        assertTrue(titles("timestamps zebra").isEmpty())
        assertTrue(titles("   ").isEmpty())
    }
}
