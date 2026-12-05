package io.github.strawwaffle.glorp.ui

import androidx.compose.ui.graphics.painter.Painter
import coil3.Image
import coil3.PlatformContext
import coil3.compose.asPainter

internal actual fun playingPainter(image: Image, context: PlatformContext): Painter? =
    if (image is FramesImage && image.plays) image.asPainter(context) else null
