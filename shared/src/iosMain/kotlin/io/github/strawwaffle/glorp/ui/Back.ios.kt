package io.github.strawwaffle.glorp.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.backhandler.BackHandler

@OptIn(ExperimentalComposeUiApi::class)
@Composable
internal actual fun OnBack(enabled: Boolean, onBack: () -> Unit) = BackHandler(enabled, onBack)

internal actual val backFromChat: Boolean = false
