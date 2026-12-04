package io.github.strawwaffle.glorp.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier

/**
 * Keeps out of the screen's edges: the status bar, the cutout, the home
 * indicator or navigation bar, and the keyboard. Android's
 * `safeDrawingPadding()`; on iOS the safe area and the keyboard as UIKit
 * last said (see [keyboardPadding]).
 */
@Composable
internal expect fun Modifier.screenPadding(): Modifier

/**
 * Room for the keyboard, less what an outer [screenPadding] already made.
 * Android's `imePadding()`. On iOS from UIKit's own keyboard notifications:
 * Compose's keyboard inset there stayed up after the phone turned with the
 * keyboard open, leaving a keyboard-sized gap under the message box.
 */
@Composable
internal expect fun Modifier.keyboardPadding(): Modifier
