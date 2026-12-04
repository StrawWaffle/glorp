package io.github.strawwaffle.glorp.ui

import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.displayCutout
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.systemBars
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier

@Composable
internal actual fun Modifier.screenPadding(): Modifier =
    // Compose's own keyboard inset (in safeDrawing) is marked used only after
    // the keyboard's room is made from UIKit's word (see IosKeyboard), so that
    // a stale one can't take from it, nor be made room for again inside.
    windowInsetsPadding(WindowInsets.systemBars.union(WindowInsets.displayCutout))
        .keyboardPadding()
        .consumeWindowInsets(WindowInsets.safeDrawing)
