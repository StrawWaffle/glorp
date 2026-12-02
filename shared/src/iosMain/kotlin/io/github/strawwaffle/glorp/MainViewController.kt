package io.github.strawwaffle.glorp

import androidx.compose.ui.window.ComposeUIViewController
import io.github.strawwaffle.glorp.auth.KeychainSecretStore
import io.github.strawwaffle.glorp.auth.KeychainSessionStore
import io.github.strawwaffle.glorp.chat.UserDefaultsChatPrefs
import io.github.strawwaffle.glorp.diag.AppLog
import io.github.strawwaffle.glorp.diag.Crashes
import io.github.strawwaffle.glorp.diag.IosDiagnostics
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
    val api = IosBuild.API_URL.ifBlank { null }
    return ComposeUIViewController {
        GlorpApp(
            origin = "https://www.destiny.gg",
            sessions = KeychainSessionStore(),
            prefs = UserDefaultsChatPrefs(),
            diagnostics = IosDiagnostics,
            syncServer = api,
            syncTokens = KeychainSecretStore("sync-token"),
            controlcTokens = KeychainSecretStore("controlc-token"),
            uploadDeleteLinks = KeychainSecretStore("upload-delete-links"),
            appVersion = IosDiagnostics.version,
        )
    }
}
