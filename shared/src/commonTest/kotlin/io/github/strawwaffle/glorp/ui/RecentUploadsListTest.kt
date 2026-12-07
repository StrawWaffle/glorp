package io.github.strawwaffle.glorp.ui

import io.github.strawwaffle.glorp.upload.BUILT_IN_HOSTS
import io.github.strawwaffle.glorp.upload.RecentUpload
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class RecentUploadsListTest {
    @Test
    fun daysBecomeDates() {
        assertEquals(Triple(1970L, 1, 1), civil(0))
        assertEquals(Triple(1969L, 12, 31), civil(-1))
        assertEquals(Triple(1970L, 3, 1), civil(59))
        assertEquals(Triple(2000L, 2, 29), civil(11_016))
    }

    @Test
    fun timesAreShortTodayAndDatedOtherwise() {
        val now = 1_795_976_000_000L
        assertTrue(Regex("""\d\d:\d\d""").matches(uploadTime(now, now)))
        assertTrue(Regex("""\d{1,2} [A-Z][a-z]{2} \d\d:\d\d""").matches(uploadTime(now - 3 * 86_400_000L, now)), uploadTime(now - 3 * 86_400_000L, now))
        assertTrue(Regex("""\d{1,2} [A-Z][a-z]{2} \d{4} \d\d:\d\d""").matches(uploadTime(now - 400 * 86_400_000L, now)))
    }

    @Test
    fun eachHostSaysWhatBecomesOfIt() {
        val at = 1_795_976_000_000L
        fun host(id: String) = BUILT_IN_HOSTS.first { it.id == id }
        assertEquals(
            "Can't be deleted. Anonymous uploads are removed after 2 years without views; uploads with your account are kept for good.",
            uploadFate(RecentUpload("catbox", "https://files.catbox.moe/a.png", at), host("catbox"), at),
        )
        // Made with the account: kept for good, and deletable here while the key is kept.
        val mine = RecentUpload("catbox", "https://files.catbox.moe/eh871k.png", at, account = true)
        assertEquals("Kept for good with your catbox.moe account; you can delete it here", uploadFate(mine, host("catbox"), at, keySet = true))
        assertTrue(uploadFate(mine, host("catbox"), at)!!.contains("add your catbox.moe userhash above"))
        assertTrue(canDeleteHere(mine, host("catbox"), keySet = true))
        assertFalse(canDeleteHere(mine, host("catbox"), keySet = false))
        assertFalse(canDeleteHere(RecentUpload("catbox", "https://files.catbox.moe/a.png", at), host("catbox"), keySet = true), "uploaded without the account")
        assertFalse(canDeleteHere(mine.copy(deleted = true), host("catbox"), keySet = true))
        assertEquals("Deleted from catbox.moe", uploadFate(mine.copy(deleted = true), host("catbox"), at, keySet = true))
        assertFalse(canDeleteHere(RecentUpload("litterbox", "https://litter.catbox.moe/a.png", at, account = true), host("litterbox"), keySet = true))
        assertTrue(uploadFate(RecentUpload("litterbox", "https://litter.catbox.moe/a.png", at, at + 3_600_000L), host("litterbox"), at)!!.startsWith("Can't be deleted sooner: Litterbox deletes it after 1 hour, at "))
        assertTrue(uploadFate(RecentUpload("controlc", "https://controlc.com/a", at, at + 300_000L), host("controlc"), at)!!.startsWith("Deleted after 5 minutes, at "))
        // femboy.beauty is off: its rows say its links no longer work.
        assertTrue(uploadFate(RecentUpload("FemboyBeauty", "https://femboy.beauty/a", at), host("femboy"), at)!!.contains("its links no longer work"))
        assertNull(uploadFate(RecentUpload("gone", "https://example.com/a", at), null, at))
    }
}
