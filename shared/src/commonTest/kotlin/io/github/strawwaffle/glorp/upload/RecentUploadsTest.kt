package io.github.strawwaffle.glorp.upload

import io.github.strawwaffle.glorp.auth.MemorySecretStore
import io.github.strawwaffle.glorp.chat.MemoryChatPrefs
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** The recent uploads list, kept on this phone; nothing goes on the network. */
class RecentUploadsTest {
    private var clock = 1_000_000_000_000L
    private fun host(id: String) = BUILT_IN_HOSTS.first { it.id == id }

    @Test
    fun keepsTheLastTwentyNewestFirst() {
        val prefs = MemoryChatPrefs()
        val recent = RecentUploads(prefs) { clock }
        repeat(25) { recent.add(host("catbox"), Uploaded("https://files.catbox.moe/f$it.png"), null, null); clock += 1000 }
        assertEquals(20, recent.list.size)
        assertEquals("https://files.catbox.moe/f24.png", recent.list.first().link)
        assertEquals("https://files.catbox.moe/f5.png", recent.list.last().link)
        assertEquals("catbox", recent.list.first().host)
        assertEquals(recent.list, RecentUploads(prefs) { clock }.list)
    }

    @Test
    fun oldRowsNameTheirHostByTheFilesIds() {
        val prefs = MemoryChatPrefs()
        prefs.put("upload-recent", """[{"host":"FemboyBeauty","link":"https://femboy.beauty/a","at":1},{"host":"Catbox","link":"https://files.catbox.moe/b.png","at":2}]""")
        val list = RecentUploads(prefs) { clock }.list
        assertEquals(listOf("femboy", "catbox"), list.map { it.hostId })
    }

    @Test
    fun femboyBeautysOldDeleteLinksAreEmptied() {
        val secrets = MemorySecretStore()
        secrets.save("""{"https://femboy.beauty/a":"https://femboy.beauty/delete?k"}""")
        RecentUploads(MemoryChatPrefs(), secrets) { clock }
        assertNull(secrets.load())
    }

    @Test
    fun hostsThatDeleteByThemselvesDropOffAtTheirTime() {
        val prefs = MemoryChatPrefs()
        val recent = RecentUploads(prefs) { clock }
        recent.add(host("catbox"), Uploaded("https://files.catbox.moe/a.png"), null, byteArrayOf(1, 2, 3))
        recent.add(host("litterbox"), Uploaded("https://litter.catbox.moe/b.png"), 3_600_000L, null)
        recent.add(host("controlc"), Uploaded("https://controlc.com/c"), 300_000L, null)
        assertEquals(clock + 300_000L, recent.nextExpiry())
        assertTrue(recent.list.last().thumbBytes!!.contentEquals(byteArrayOf(1, 2, 3)))
        clock += 300_001L
        recent.prune()
        assertEquals(listOf("https://litter.catbox.moe/b.png", "https://files.catbox.moe/a.png"), recent.list.map { it.link })
        // Closed past the hour: gone at the next launch.
        clock += 3_600_000L
        assertEquals(listOf("https://files.catbox.moe/a.png"), RecentUploads(prefs) { clock }.list.map { it.link })
        assertEquals("1 hour", keptFor(3_600_000L))
        assertEquals("3 days", keptFor(72 * 3_600_000L))
        assertEquals("5 minutes", keptFor(300_000L))
    }
}
