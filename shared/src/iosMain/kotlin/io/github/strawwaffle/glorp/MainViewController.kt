package io.github.strawwaffle.glorp

import androidx.compose.ui.window.ComposeUIViewController
import io.github.strawwaffle.glorp.auth.MemorySessionStore
import io.github.strawwaffle.glorp.chat.UserDefaultsChatPrefs
import io.github.strawwaffle.glorp.diag.AppLog
import io.github.strawwaffle.glorp.diag.Crashes
import io.github.strawwaffle.glorp.diag.IosDiagnostics
import platform.UIKit.UIViewController

/**
 * The iOS app's root view controller (iosApp/ hosts it in SwiftUI). Chat is
 * signed out: there's no sign-in web view on iOS yet, so the login store is a
 * memory one. Settings stay in the user defaults; problem reports and settings
 * sync go to the Glorp API (`glorp.apiUrl`, see [IosBuild]).
 */
fun MainViewController(): UIViewController {
    Crashes.install(IosDiagnostics.version)
    AppLog.note("app", "started: Glorp ${IosDiagnostics.version} on ${IosDiagnostics.device}")
    Crashes.crashTestIfAsked()
    val api = IosBuild.API_URL.ifBlank { null }
    return ComposeUIViewController {
        GlorpApp(
            origin = "https://www.destiny.gg",
            sessions = MemorySessionStore(),
            prefs = UserDefaultsChatPrefs(),
            diagnostics = IosDiagnostics,
            syncServer = api,
            appVersion = IosDiagnostics.version,
        )
    }
}
