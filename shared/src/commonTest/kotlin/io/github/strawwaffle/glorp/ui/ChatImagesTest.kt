package io.github.strawwaffle.glorp.ui

import androidx.compose.runtime.snapshots.Snapshot
import androidx.compose.runtime.snapshots.SnapshotStateObserver
import kotlin.test.Test
import kotlin.test.assertEquals

class ChatImagesTest {
    @Test
    fun failedPicturesAreTriedAgainSoonThenLessOften() {
        assertEquals(listOf(1_000L, 2_000L, 4_000L, 8_000L, 16_000L, 32_000L, 60_000L, 60_000L), (1..8).map(ChatImages::retryDelayMs))
        assertEquals(60_000L, ChatImages.retryDelayMs(1_000))
    }

    @Test
    fun picturesAreKeyedByTheirFileNameAcrossSiteVersions() {
        assertEquals(
            ChatImages.cacheKey("https://cdn.destiny.gg/4.50.1/flairs/61952a6b4a85b.png"),
            ChatImages.cacheKey("https://stagingr2cdn.destiny.gg/flairs/61952a6b4a85b.png"),
        )
    }

    /**
     * As chat draws: the first line asking for a picture makes its slot while
     * it is drawn, the next lines read the same slot, and the picture arrives
     * before anything else in the app has changed. Every line must be told.
     */
    private fun linesToldWhenThePictureArrives(write: (PictureSlot<String>) -> Unit): List<String> {
        val told = ArrayList<String>()
        val observer = SnapshotStateObserver { it() }
        observer.start()
        try {
            var slot: PictureSlot<String>? = null
            for (line in listOf("t0", "t1", "t2")) {
                observer.observeReads(line, { told += it }) {
                    val s = slot ?: PictureSlot<String>().also { slot = it }
                    s.painter.value
                    s.retry.intValue
                }
            }
            write(slot!!)
            Snapshot.sendApplyNotifications()
        } finally {
            observer.stop()
        }
        return told.sorted()
    }

    @Test
    fun everyLineWaitingForAPictureIsToldWhenItArrives() {
        assertEquals(listOf("t0", "t1", "t2"), linesToldWhenThePictureArrives { it.deliver("picture") })
    }

    @Test
    fun everyLineWaitingIsToldWhenAFailedPictureMayBeTriedAgain() {
        assertEquals(listOf("t0", "t1", "t2"), linesToldWhenThePictureArrives { it.askAgain() })
    }

    @Test
    fun aPlainWriteToANewSlotReachesNoLine() {
        // Why PictureSlot publishes: written directly, as before, no line hears of it.
        assertEquals(emptyList(), linesToldWhenThePictureArrives { it.painter.value = "picture" })
    }
}
