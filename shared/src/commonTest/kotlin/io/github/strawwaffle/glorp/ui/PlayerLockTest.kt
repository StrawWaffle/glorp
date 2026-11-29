package io.github.strawwaffle.glorp.ui

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class PlayerLockTest {
    private fun locked() = PlayerLock().apply { follow("youtube/lofi"); lock() }

    @Test
    fun lockingShowsTheControlUntilItsTimeIsUp() {
        val lock = locked()
        assertTrue(lock.locked)
        assertTrue(lock.shown)
        lock.fade(lock.touches)
        assertFalse(lock.shown)
        assertTrue(lock.locked)
    }

    @Test
    fun aTouchBringsTheControlBackAndStartsItsTimeOver() {
        val lock = locked()
        lock.fade(lock.touches)
        lock.touched()
        assertTrue(lock.shown)
        val first = lock.touches
        lock.touched()
        // The first touch's timer runs out, but there was another since: still shown.
        lock.fade(first)
        assertTrue(lock.shown)
        lock.fade(lock.touches)
        assertFalse(lock.shown)
    }

    @Test
    fun aTouchWhileUnlockedDoesNothing() {
        val lock = PlayerLock()
        lock.touched()
        lock.tapControl()
        lock.holdControl()
        assertFalse(lock.shown)
        assertFalse(lock.locked)
    }

    @Test
    fun unlockingTakesTwoTaps() {
        val lock = locked()
        lock.tapControl()
        assertTrue(lock.locked)
        assertTrue(lock.armed)
        lock.tapControl()
        assertFalse(lock.locked)
        assertFalse(lock.shown)
    }

    @Test
    fun holdingTheControlUnlocks() {
        val lock = locked()
        lock.holdControl()
        assertFalse(lock.locked)
    }

    @Test
    fun theFirstTapIsForgottenOnceTheControlFades() {
        val lock = locked()
        lock.tapControl()
        lock.fade(lock.touches)
        assertFalse(lock.armed)
        // Gone: a tap brings it back, it doesn't arm or unlock.
        lock.tapControl()
        assertTrue(lock.shown)
        assertFalse(lock.armed)
        lock.tapControl()
        assertTrue(lock.locked)
        assertTrue(lock.armed)
    }

    @Test
    fun anotherStreamOrClosingThePlayerUnlocks() {
        val lock = locked()
        lock.follow("youtube/lofi")
        assertTrue(lock.locked)
        lock.follow("kick/destiny")
        assertFalse(lock.locked)
        lock.lock()
        lock.follow(null)
        assertFalse(lock.locked)
        assertFalse(lock.shown)
        assertEquals(false, lock.armed)
    }
}
