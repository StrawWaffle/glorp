package io.github.strawwaffle.glorp.site

/** Whether this platform's player plays WebM (so .webm links get a video tile). */
internal val webmPlays: Boolean
    get() = io.github.strawwaffle.glorp.video.Playable.Format.Webm in io.github.strawwaffle.glorp.ui.nativeFormats
