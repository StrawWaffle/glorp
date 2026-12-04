package io.github.strawwaffle.glorp.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import io.github.strawwaffle.glorp.diag.AppLog
import platform.UIKit.UIApplication
import platform.UIKit.setNeedsUpdateOfSupportedInterfaceOrientations
import platform.UIKit.UIInterfaceOrientationMaskLandscape
import platform.UIKit.UIWindowScene
import platform.UIKit.UIWindowSceneGeometryPreferencesIOS

/**
 * Full screen on iOS, as Android's: the status bar and the home indicator
 * hide and the screen turns sideways, either way up, until it ends; then the
 * phone follows how it's held again.
 */
@Composable
internal actual fun SystemFullscreen(active: Boolean) {
    DisposableEffect(active) {
        if (!active) return@DisposableEffect onDispose {}
        SystemChrome.setFullscreen(true)
        onDispose { SystemChrome.setFullscreen(false) }
    }
}

@Composable
internal actual fun SystemBarsLight(light: Boolean) {}

/**
 * What the app's window shows around Compose, for the Swift host
 * (iosApp/iOSApp.swift): it hides the status bar and the home indicator
 * while [fullscreen], and its app delegate allows only landscape then.
 */
object SystemChrome {
    /** Whether the video has the whole screen. */
    var fullscreen: Boolean = false
        private set

    private var listener: ((Boolean) -> Unit)? = null

    /** Told [fullscreen] now and on every change; one listener, the host's. */
    fun observe(listener: (Boolean) -> Unit) {
        this.listener = listener
        listener(fullscreen)
    }

    internal fun setFullscreen(on: Boolean) {
        if (on == fullscreen) return
        fullscreen = on
        listener?.invoke(on)
        // The app delegate reads [fullscreen] for the orientations allowed; ask again.
        val scene = scene() ?: return
        scene.keyWindow?.rootViewController?.setNeedsUpdateOfSupportedInterfaceOrientations()
        // Sideways now. Leaving, nothing is asked: the phone turns back as it's held.
        if (on) turnSideways(scene)
    }

    /** Turns the screen sideways (also for the simulator test, `GLORP_TEST_LANDSCAPE`). */
    internal fun turnSideways(scene: UIWindowScene? = scene()) {
        scene ?: return
        // An iPad in Split View or Stage Manager says no; that's fine.
        scene.requestGeometryUpdateWithPreferences(UIWindowSceneGeometryPreferencesIOS(UIInterfaceOrientationMaskLandscape)) { error ->
            AppLog.note("player", "couldn't turn sideways: ${error?.localizedDescription}")
        }
    }

    private fun scene(): UIWindowScene? =
        UIApplication.sharedApplication.connectedScenes.firstOrNull { it is UIWindowScene } as? UIWindowScene
}
