package io.github.strawwaffle.glorp.ui

import android.os.Build
import coil3.ComponentRegistry
import coil3.gif.AnimatedImageDecoder

// Android 9's ImageDecoder decodes GIF and animated WebP frames at the size asked for.
// Before that a GIF shows its first frame, decoded sampled like any picture.
internal actual fun ComponentRegistry.Builder.addSampledAnimatedDecoder() {
    if (Build.VERSION.SDK_INT >= 28) add(AnimatedImageDecoder.Factory())
}
