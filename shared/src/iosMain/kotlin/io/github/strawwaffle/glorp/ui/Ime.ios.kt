package io.github.strawwaffle.glorp.ui

import androidx.compose.runtime.Composable

// The keyboard is up while it covers the bottom of the window, as UIKit last said (see IosKeyboard).
@Composable
internal actual fun imeShown(): Boolean = IosKeyboard.height > 0.0
