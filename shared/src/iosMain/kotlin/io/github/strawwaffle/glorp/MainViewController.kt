package io.github.strawwaffle.glorp

import androidx.compose.ui.uikit.OnFocusBehavior
import androidx.compose.ui.window.ComposeUIViewController
import io.github.strawwaffle.glorp.auth.KeychainSecretStore
import io.github.strawwaffle.glorp.auth.KeychainSessionStore
import io.github.strawwaffle.glorp.chat.UserDefaultsChatPrefs
import io.github.strawwaffle.glorp.diag.AppLog
import io.github.strawwaffle.glorp.diag.Crashes
import io.github.strawwaffle.glorp.diag.IosDiagnostics
import io.github.strawwaffle.glorp.ui.IosKeyboard
import io.github.strawwaffle.glorp.ui.KeyboardLog
import io.github.strawwaffle.glorp.ui.SystemChrome
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import platform.Foundation.NSProcessInfo
import platform.UIKit.UIViewController

/**
 * The iOS app's root view controller (iosApp/ hosts it in SwiftUI). Signing in
 * runs the site's login in a WKWebView (SiteLogin.ios.kt); the login and the
 * tokens are kept in the Keychain, settings in the user defaults. Problem
 * reports and settings sync go to the Glorp API (`glorp.apiUrl`, see [IosBuild]).
 */
fun MainViewController(): UIViewController {
    Crashes.install(IosDiagnostics.version)
    AppLog.note("app", "started: Glorp ${IosDiagnostics.version} on ${IosDiagnostics.device}")
    Crashes.crashTestIfAsked()
    // The simulator test (ios.yml): built upright, then turned sideways, as a phone is.
    NSProcessInfo.processInfo.environment["GLORP_TEST_LANDSCAPE"]?.let {
        MainScope().launch { delay(20_000); AppLog.note("app", "test: turning sideways"); SystemChrome.turnSideways() }
    }
    KeyboardLog.install()
    IosKeyboard.install()
    val api = IosBuild.API_URL.ifBlank { null }
    // The layouts make room for the keyboard themselves (keyboardPadding, from
    // UIKit's keyboard notifications: see IosKeyboard), as on Android.
    // Compose's default here also slid the whole view up to uncover the message box:
    // twice the room, and after turning the phone with the keyboard up the view
    // stayed slid up, the top cut off and black under it.
    return ComposeUIViewController(configure = { onFocusBehavior = OnFocusBehavior.DoNothing }) {
        GlorpApp(
            origin = "https://www.destiny.gg",
            sessions = KeychainSessionStore(),
            prefs = UserDefaultsChatPrefs(),
            diagnostics = IosDiagnostics,
            syncServer = api,
            syncTokens = KeychainSecretStore("sync-token"),
            radioTokens = KeychainSecretStore("radio-token"),
            controlcTokens = KeychainSecretStore("controlc-token"),
            uploadDeleteLinks = KeychainSecretStore("upload-delete-links"),
            uploadAccounts = KeychainSecretStore("upload-accounts"),
            appVersion = IosDiagnostics.version,
        )
    }
}
