package io.github.strawwaffle.glorp

import androidx.compose.ui.uikit.OnFocusBehavior
import androidx.compose.ui.window.ComposeUIViewController
import io.github.strawwaffle.glorp.auth.KeychainSecretStore
import io.github.strawwaffle.glorp.auth.KeychainSessionStore
import io.github.strawwaffle.glorp.chat.ChatPrefs
import io.github.strawwaffle.glorp.chat.DevDemo
import io.github.strawwaffle.glorp.chat.UserDefaultsChatPrefs
import io.github.strawwaffle.glorp.diag.AppLog
import io.github.strawwaffle.glorp.diag.Crashes
import io.github.strawwaffle.glorp.diag.IosDiagnostics
import io.github.strawwaffle.glorp.ui.IosKeyboard
import io.github.strawwaffle.glorp.ui.KeyboardLog
import io.github.strawwaffle.glorp.ui.SystemChrome
import io.github.strawwaffle.glorp.update.iosUpdates
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import okio.FileSystem
import okio.Path.Companion.toPath
import platform.Foundation.NSApplicationSupportDirectory
import platform.Foundation.NSProcessInfo
import platform.Foundation.NSSearchPathForDirectoriesInDomains
import platform.Foundation.NSUserDomainMask
import platform.UIKit.UIViewController

/**
 * The iOS app's root view controller (iosApp/ hosts it in SwiftUI). Signing in
 * runs the site's login in a WKWebView (SiteLogin.ios.kt); the login and the
 * tokens are kept in the Keychain, settings in the user defaults. Problem
 * reports and settings sync go to the Glorp API (`glorp.apiUrl`, see [IosBuild]).
 * Pictures are picked with PHPicker (upload/PhotoPicker.ios.kt).
 * Notifications are local ([io.github.strawwaffle.glorp.notify.IosNotifications], started
 * by iosApp/'s app delegate), and the update check reads SideStore's source ([iosUpdates]).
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
    // iOS's memory warning: what holds memory it can get back cheaply (the idle
    // plugin engine, emote pictures) lets go, as on Android's onTrimMemory.
    // One observer, called only when iOS warns.
    platform.Foundation.NSNotificationCenter.defaultCenter.addObserverForName(
        platform.UIKit.UIApplicationDidReceiveMemoryWarningNotification, null, platform.Foundation.NSOperationQueue.mainQueue,
    ) { _ ->
        val active = platform.UIKit.UIApplication.sharedApplication.applicationState == platform.UIKit.UIApplicationState.UIApplicationStateActive
        io.github.strawwaffle.glorp.diag.Memory.trim(if (active) io.github.strawwaffle.glorp.diag.Memory.Trim.RunningLow else io.github.strawwaffle.glorp.diag.Memory.Trim.Background)
    }
    val api = IosBuild.API_URL.ifBlank { null }
    val prefs = UserDefaultsChatPrefs()
    val frames = chatDemo(prefs)
    // Where the background check asks for mentions and movie nights (see IosNotifications).
    prefs.put(io.github.strawwaffle.glorp.notify.NotifyOptions.SERVER, api)
    prefs.put(io.github.strawwaffle.glorp.notify.MovieNightOptions.SERVER, api)
    val updates = iosUpdates(prefs, IosDiagnostics.version)
    // The layouts make room for the keyboard themselves (keyboardPadding, from
    // UIKit's keyboard notifications: see IosKeyboard), as on Android.
    // Compose's default here also slid the whole view up to uncover the message box:
    // twice the room, and after turning the phone with the keyboard up the view
    // stayed slid up, the top cut off and black under it.
    return ComposeUIViewController(configure = { onFocusBehavior = OnFocusBehavior.DoNothing }) {
        GlorpApp(
            origin = "https://www.destiny.gg",
            sessions = KeychainSessionStore(),
            prefs = prefs,
            devFrames = frames,
            diagnostics = IosDiagnostics,
            notify = io.github.strawwaffle.glorp.notify.IosNotifications.controls,
            updates = updates,
            syncServer = api,
            syncTokens = KeychainSecretStore("sync-token"),
            radioTokens = KeychainSecretStore("radio-token"),
            controlcTokens = KeychainSecretStore("controlc-token"),
            uploadDeleteLinks = KeychainSecretStore("upload-delete-links"),
            uploadAccounts = KeychainSecretStore("upload-accounts"),
            // The photo picker (PHPicker); no share sheet entry on iOS.
            pictures = io.github.strawwaffle.glorp.upload.IosPictures,
            appVersion = IosDiagnostics.version,
        )
    }
}

/**
 * Screenshots with made-up chat (codemagic.yaml, `SHOTS=yes`), as Android dev
 * builds' `--es chat-demo 1`: only when launched with `GLORP_CHAT_DEMO=1`
 * (`SIMCTL_CHILD_GLORP_CHAT_DEMO`), so a normal launch never looks. Chat then
 * shows only the frames in Application Support's `dev-frames` (deleted once
 * read; see [DevDemo]), DGG Radio's, polecat's and the Glorp API's reads are
 * answered from `dev-answers.json` beside it when it's there, and
 * `GLORP_THEME` (a [io.github.strawwaffle.glorp.ui.ColorTheme] name) sets the theme.
 */
private fun chatDemo(prefs: ChatPrefs): List<String> {
    val env = NSProcessInfo.processInfo.environment
    if (env["GLORP_CHAT_DEMO"] != "1") return emptyList()
    DevDemo.framesOnly = true
    (env["GLORP_THEME"] as? String)?.let { prefs.put("color-theme", it) }
    val dir = NSSearchPathForDirectoriesInDomains(NSApplicationSupportDirectory, NSUserDomainMask, true).firstOrNull() as? String
        ?: return emptyList()
    val fs = FileSystem.SYSTEM
    "$dir/dev-answers.json".toPath().takeIf { fs.exists(it) }?.let { DevDemo.loadAnswers(fs.read(it) { readUtf8() }) }
    val file = "$dir/dev-frames".toPath()
    if (!fs.exists(file)) return emptyList()
    val lines = fs.read(file) { readUtf8() }.lines().map { it.trim() }.filter { it.isNotEmpty() }
    fs.delete(file)
    AppLog.note("app", "chat demo: ${lines.size} frames")
    return lines
}
