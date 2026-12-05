package io.github.strawwaffle.glorp.video

internal actual fun playInBackground(playable: Playable): Boolean = Playback.switchInBackground(playable)

internal actual fun onMobileData(): Boolean = Playback.onMobileDataNow()

internal actual fun dataSaverOnMobile(on: Boolean) { Playback.dataSaverOnMobile = on }
