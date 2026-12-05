package io.github.strawwaffle.glorp.ui

/**
 * Opens [url], a sign-in page on another site (Glorp sync's destiny.gg
 * sign-in), in a sheet over the app where the platform has one for it: iOS's
 * ASWebAuthenticationSession, with Safari's own logins. False where there is
 * none, and the caller opens the browser instead. The app learns the result
 * from its server, not from the sheet, so the sheet only shows the page.
 */
internal expect fun openSignInSheet(url: String): Boolean

/** Closes the sheet [openSignInSheet] opened, if it's still open: the sign-in finished, ran out or was cancelled. */
internal expect fun closeSignInSheet()
