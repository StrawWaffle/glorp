package io.github.strawwaffle.glorp.ui

import coil3.ComponentRegistry

// Coil has no animated decoder on iOS yet: a GIF under a message shows its first frame.
internal actual fun ComponentRegistry.Builder.addSampledAnimatedDecoder() = Unit
