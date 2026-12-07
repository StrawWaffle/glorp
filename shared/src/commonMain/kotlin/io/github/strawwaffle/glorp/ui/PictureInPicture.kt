package io.github.strawwaffle.glorp.ui

import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.geometry.Rect

/**
 * What the platform's picture-in-picture needs from the screens, and tells
 * them. On platforms without it, the defaults do nothing.
 */
class PictureInPicture(
    /** True while the app is a small floating video window. */
    val active: Boolean = false,
    /** Whether leaving the app should shrink it to the video: true while a player is showing. */
    val setAvailable: (Boolean) -> Unit = {},
    /** Where the video is in the window, so the shrink animates from it. */
    val setVideoBounds: (Rect) -> Unit = {},
)

val LocalPictureInPicture = compositionLocalOf { PictureInPicture() }

/**
 * The player bar's headphones button: Glorp's own player plays the sound
 * without the picture (nothing decoded, the smallest stream), and leaving the
 * app keeps the sound going instead of shrinking to a floating window. For
 * the app's run, across streams; not saved.
 */
object SoundOnly {
    /** Picked with the button. Only Glorp's own player can drop the picture; web players ignore it. */
    var wanted by mutableStateOf(false)

    /** Glorp's own player is on screen (set by it): the floating window offers the button too. */
    var offered by mutableStateOf(false)

    /** Whether Glorp's own player is playing (set by it), for the floating window's play or pause button. */
    var playerPlaying by mutableStateOf(false)

    /** Glorp's own player is on screen and sound only now (set by it), so there's no video to float. */
    var playing by mutableStateOf(false)
}

/** Whether the native player keeps its sound going when the app is left or the screen goes off. */
val LocalBackgroundAudio = compositionLocalOf { false }

/** How fast a live stream that fell behind may play until it's back; 1 is off. */
val LocalCatchUp = compositionLocalOf { 1.5f }

/**
 * How far behind live Kick and Twitch play: the streams Glorp plays close to live. Further
 * back leaves more buffered to ride out a slow connection; catching up only comes back to
 * this. Applies from the next stream opened.
 */
enum class LiveDelay(val key: String, val label: String, val targetMs: Long) {
    Close("close", "Close, about 4 s", io.github.strawwaffle.glorp.video.LOW_LATENCY_TARGET_MS),
    Steadier("steadier", "Steadier, about 8 s", 8_000),
    Steadiest("steadiest", "Steadiest, about 15 s", 15_000);

    companion object {
        fun of(key: String?): LiveDelay = entries.firstOrNull { it.key == key } ?: Close
    }
}

/** The live delay picked in Settings → Player. */
val LocalLiveDelay = compositionLocalOf { LiveDelay.Close }

/** Whether a stream opened on mobile data plays [LiveDelay.Steadiest] whatever is picked. */
val LocalSteadierOnMobile = compositionLocalOf { false }

/** The catch-up speeds the menu offers, off first. */
val catchUpSpeeds = listOf(1f, 1.25f, 1.5f, 2f)
