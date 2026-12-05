package io.github.strawwaffle.glorp.ui

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay

/**
 * The player's lock, as YouTube's: while locked, touches on the video (and
 * the bar under it) do nothing but show a small "locked" control for a
 * moment. Unlocking takes two taps on that control, or holding it. Chat
 * keeps working; Back and picture in picture too.
 *
 * Only for the stream it was locked on: another stream, or the player
 * closing, unlocks it ([follow]). Nothing runs while the control is hidden.
 */
@Stable
class PlayerLock {
    var locked by mutableStateOf(false)
        private set

    /** The "locked" control is on screen. */
    var shown by mutableStateOf(false)
        private set

    /** The control was tapped once: the next tap on it unlocks. */
    var armed by mutableStateOf(false)
        private set

    /** Bumped by every touch while locked; the control hides [SHOWN_MS] after the last one. */
    var touches by mutableIntStateOf(0)
        private set

    /**
     * Whether the playing player has controls of its own to put the lock
     * button in (the native player's); a web player's lock button sits on
     * the bar or over the video instead.
     */
    var ownControls by mutableStateOf(false)

    private var stream: Any? = null

    /** Locks, and shows the control so it's clear how to get out. */
    fun lock() {
        locked = true
        armed = false
        show()
    }

    /** A touch on the locked player: the control shows (again), for a while. */
    fun touched() {
        if (locked) show()
    }

    /** A tap on the control: the first one asks for another, the second unlocks. */
    fun tapControl() {
        when {
            !locked -> Unit
            // Gone already: the tap only brings it back.
            !shown -> show()
            armed -> unlock()
            else -> {
                armed = true
                show()
            }
        }
    }

    /** Holding the control: unlocks. */
    fun holdControl() {
        if (!locked) return
        if (shown) unlock() else show()
    }

    /** The control's time is up, unless it was touched again since [touch]. */
    fun fade(touch: Int) {
        if (touch != touches) return
        shown = false
        armed = false
    }

    fun unlock() {
        locked = false
        shown = false
        armed = false
    }

    /** What plays now (null: nothing, or the player closed); a change unlocks. */
    fun follow(stream: Any?) {
        if (stream == this.stream) return
        this.stream = stream
        unlock()
    }

    private fun show() {
        shown = true
        touches++
    }

    companion object {
        const val SHOWN_MS = 2_500L
    }
}

/** The player's lock, given to the player, its bar and its controls; null where there is none. */
val LocalPlayerLock = staticCompositionLocalOf<PlayerLock?> { null }

/**
 * Whether the lock button is offered: sideways and full screen, where the
 * device is held with hands around the video, as YouTube offers it in full
 * screen. Upright, chat under the video takes the thumbs.
 */
val LocalLockOffered = compositionLocalOf { false }

/** Which side chat lies over the video on (true: left), so the locked control isn't under it; null when it isn't over it. */
val LocalChatOverLeft = compositionLocalOf<Boolean?> { null }

/**
 * Over the player while [lock] is locked: takes every touch (nothing below
 * sees it) and, with [control], shows the locked control. Not there while
 * unlocked.
 */
@Composable
fun LockShield(lock: PlayerLock, modifier: Modifier = Modifier, control: Boolean = true) {
    if (!lock.locked) return
    val pip = LocalPictureInPicture.current.active
    Box(
        modifier
            .pointerInput(lock) {
                awaitEachGesture {
                    awaitFirstDown(requireUnconsumed = false)
                    lock.touched()
                    // Every move and lift, so no gesture reaches the player.
                    do {
                        val event = awaitPointerEvent()
                        event.changes.forEach { it.consume() }
                    } while (event.changes.any { it.pressed })
                }
            }
            .semantics {
                contentDescription = "The player is locked"
                onClick("Show the unlock button") { lock.touched(); true }
            },
    ) {
        if (control && !pip) LockedControl(lock, Modifier.align(lockedAlignment()))
    }
}

@Composable
private fun lockedAlignment(): Alignment = when (LocalChatOverLeft.current) {
    null -> Alignment.Center
    true -> Alignment.CenterEnd
    false -> Alignment.CenterStart
}

/**
 * The lock icon and "Tap to unlock", for [PlayerLock.SHOWN_MS] after the
 * last touch, then it fades. Only while it shows can it be tapped: the
 * touch that brings it back is never also the one that unlocks.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun LockedControl(lock: PlayerLock, modifier: Modifier) {
    LaunchedEffect(lock.touches) {
        val touch = lock.touches
        delay(PlayerLock.SHOWN_MS)
        lock.fade(touch)
    }
    val alpha by animateFloatAsState(if (lock.shown) 1f else 0f, tween(if (lock.shown) 120 else 400))
    if (alpha == 0f && !lock.shown) return
    Row(
        modifier.padding(24.dp)
            .graphicsLayer { this.alpha = alpha }
            .background(Color.Black.copy(alpha = 0.7f), RoundedCornerShape(24.dp))
            .then(
                if (lock.shown) Modifier.combinedClickable(
                    interactionSource = remember { MutableInteractionSource() },
                    indication = null,
                    onClickLabel = "Unlock the player",
                    onLongClickLabel = "Unlock the player",
                    onLongClick = lock::holdControl,
                    onClick = lock::tapControl,
                ) else Modifier,
            )
            .padding(horizontal = 16.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(
            if (lock.armed) GlorpIcons.LockOpen else GlorpIcons.Lock,
            contentDescription = "Unlock the player",
            tint = if (lock.armed) Palette.Glorp else Color.White,
            modifier = Modifier.size(22.dp),
        )
        Text(
            if (lock.armed) "Tap again to unlock" else "Locked · tap to unlock",
            color = Color.White,
            fontSize = 13.sp,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.padding(start = 10.dp),
        )
    }
}

/**
 * The lock button on a see-through round tile over the video, solid while
 * pressed, as the cinema mode button is: for web players, where there are
 * no controls of Glorp's own to put it in.
 */
@Composable
fun LockTile(lock: PlayerLock, modifier: Modifier = Modifier) =
    CornerTile(GlorpIcons.Lock, "Lock the player", modifier, lock::lock)

/**
 * A button on a see-through round tile over the video, solid while pressed:
 * where the player has no controls of Glorp's own to put it in.
 */
@Composable
internal fun CornerTile(icon: androidx.compose.ui.graphics.vector.ImageVector, label: String, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val press = remember { MutableInteractionSource() }
    val pressed by press.collectIsPressedAsState()
    Box(
        modifier.size(40.dp)
            .graphicsLayer { alpha = if (pressed) 1f else 0.45f }
            .background(Color.Black.copy(alpha = 0.6f), CircleShape)
            .clickable(interactionSource = press, indication = null, onClickLabel = label, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Icon(icon, contentDescription = label, tint = Color.White, modifier = Modifier.size(20.dp))
    }
}
