package io.github.strawwaffle.glorp.ui

import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.exclude
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier

@Composable
internal actual fun Modifier.screenPadding(): Modifier = safeDrawingPadding()

@Composable
internal actual fun Modifier.keyboardPadding(): Modifier = imePadding()

// The same room safeDrawingPadding() made here before, the keyboard's part
// taken first by keyboardPadding().
@Composable
internal actual fun sidewaysKeepOut(): WindowInsets = WindowInsets.safeDrawing.exclude(WindowInsets.ime)
