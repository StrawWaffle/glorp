package io.github.strawwaffle.glorp.ui

import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.ime
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalDensity

// The keyboard is up while it takes room at the bottom of the window.
@Composable
internal actual fun imeShown(): Boolean = WindowInsets.ime.getBottom(LocalDensity.current) > 0
