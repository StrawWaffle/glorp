package io.github.strawwaffle.glorp.video

// AVPlayer playing on (sound in the background, picture in picture): chat stays
// connected while whispers or mentions notify, as on Android.
actual fun nativePlaybackPlaying(): Boolean = io.github.strawwaffle.glorp.ui.NowPlayingCenter.playing
