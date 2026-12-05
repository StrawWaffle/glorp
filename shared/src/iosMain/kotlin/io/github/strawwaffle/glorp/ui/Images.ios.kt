package io.github.strawwaffle.glorp.ui

import coil3.ComponentRegistry

// GIF, animated PNG and WebP emotes play, and AVIF shows, through ImageIO (Coil has no animated decoder on iOS).
internal actual fun ComponentRegistry.Builder.addAnimatedDecoders() {
    add(ImageIoDecoder.Factory())
}
