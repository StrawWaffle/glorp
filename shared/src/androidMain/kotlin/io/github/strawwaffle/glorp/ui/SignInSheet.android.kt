package io.github.strawwaffle.glorp.ui

// Android opens the browser (see SignInSheet.kt).
internal actual fun openSignInSheet(url: String): Boolean = false

internal actual fun closeSignInSheet() = Unit
