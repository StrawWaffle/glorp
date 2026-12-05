package io.github.strawwaffle.glorp.video

internal actual fun playInBackground(playable: Playable): Boolean = Playback.switchInBackground(playable)
