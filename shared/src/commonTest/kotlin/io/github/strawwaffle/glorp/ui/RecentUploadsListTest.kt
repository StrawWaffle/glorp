package io.github.strawwaffle.glorp.ui

import io.github.strawwaffle.glorp.upload.RecentUpload
import kotlin.test.Test
import kotlin.test.assertEquals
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
        assertEquals("Can't be deleted: catbox.moe deletes only uploads made with an account", uploadFate(RecentUpload("Catbox", "https://files.catbox.moe/a.png", at), at))
        assertTrue(uploadFate(RecentUpload("Litterbox", "https://litter.catbox.moe/a.png", at, at + 3_600_000L), at)!!.startsWith("Can't be deleted sooner: Litterbox deletes it after 1 hour, at "))
        assertTrue(uploadFate(RecentUpload("ControlC", "https://controlc.com/a", at, at + 300_000L), at)!!.startsWith("Deleted after 5 minutes, at "))
        assertNull(uploadFate(RecentUpload("FemboyBeauty", "https://femboy.beauty/a", at), at))
        assertEquals("Deleted from femboy.beauty", uploadFate(RecentUpload("FemboyBeauty", "https://femboy.beauty/a", at, deleted = true), at))
    }
}
