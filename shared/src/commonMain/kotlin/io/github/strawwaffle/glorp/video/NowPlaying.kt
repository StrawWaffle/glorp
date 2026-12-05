package io.github.strawwaffle.glorp.video

import kotlinx.coroutines.flow.MutableStateFlow

/** What the media notification, the lock screen and a car's screen show for the stream playing. */
data class NowPlayingInfo(
    val title: String,
    val artist: String,
    /** A third line where the platform shows one (the album's place): who asked for a radio track. */
    val album: String? = null,
    val artworkUrl: String? = null,
)

/**
 * The stream playing as the platform's media controls show it, and what their
 * next and previous buttons do: the next or previous stream in the bar's
 * "What chat is watching" list, round from the last to the first (a car's
 * buttons hop between embeds). Set by the app (GlorpApp) on the main thread;
 * the players read it (`Playback` on Android, `NowPlayingCenter` on iOS).
 */
object NowPlaying {
    val info = MutableStateFlow<NowPlayingInfo?>(null)

    /** Whether there's another stream to step to. */
    val canStep = MutableStateFlow(false)

    /** Steps to the next stream; set with [canStep]. */
    var next: () -> Unit = {}
    var previous: () -> Unit = {}
}
