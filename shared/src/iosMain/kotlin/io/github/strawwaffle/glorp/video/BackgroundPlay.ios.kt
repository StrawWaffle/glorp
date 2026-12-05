package io.github.strawwaffle.glorp.video

internal actual fun playInBackground(playable: Playable): Boolean = io.github.strawwaffle.glorp.ui.NowPlayingCenter.switchTo(playable)
