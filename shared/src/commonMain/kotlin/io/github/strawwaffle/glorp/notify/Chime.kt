package io.github.strawwaffle.glorp.notify

/**
 * A short two-note chime at [volume] (0 to 100): the in-app sound for a line
 * that mentions you while Glorp is on screen (the notification has its own
 * when it isn't). Made from samples, no sound file. Returns at once.
 */
expect fun playChime(volume: Int)
