package io.github.strawwaffle.glorp.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.foundation.layout.WindowInsets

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

/**
 * How far buttons, text and the video keep off each edge, for layouts that
 * draw backgrounds on into the rest (sideways, [SidewaysLayout]; under the
 * message box upright, ChatScreen): the keyboard not counted (it takes room
 * from the whole layout first) but the bottom less what it covers. Android: the safe area as
 * it says (the cutout on its side only). iOS reports the safe area the same
 * on both sides; there the side away from the Dynamic Island keeps off only
 * the rounded corners. Read while measuring, so changes lay out again
 * without composing again.
 */
@Composable
internal expect fun screenKeepOut(): WindowInsets
