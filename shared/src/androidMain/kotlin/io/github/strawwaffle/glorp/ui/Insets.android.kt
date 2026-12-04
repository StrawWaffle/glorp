package io.github.strawwaffle.glorp.ui

import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier

@Composable
internal actual fun Modifier.screenPadding(): Modifier = safeDrawingPadding()

@Composable
internal actual fun Modifier.keyboardPadding(): Modifier = imePadding()
