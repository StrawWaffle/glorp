package io.github.strawwaffle.glorp.video

/**
 * Plays [playable] in place of the stream playing while the app is off
 * screen (sound in the background), for the media controls' next and
 * previous: with the screen off nothing composes, so the player on screen
 * can't be swapped the usual way. False when nothing plays in the background
 * to swap; the app then switches when it's back on screen.
 */
internal expect fun playInBackground(playable: Playable): Boolean

/** Whether the phone is on mobile data now. */
internal expect fun onMobileData(): Boolean

/** The data saver: on mobile data, streams open in standard definition. */
internal expect fun dataSaverOnMobile(on: Boolean)
