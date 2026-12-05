package io.github.strawwaffle.glorp.video

internal actual fun playInBackground(playable: Playable): Boolean = io.github.strawwaffle.glorp.ui.NowPlayingCenter.switchTo(playable)

// Not known on iOS yet (NWPathMonitor would say): treated as Wi-Fi.
internal actual fun onMobileData(): Boolean = false

internal actual fun dataSaverOnMobile(on: Boolean) {}
