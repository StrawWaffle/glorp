package io.github.strawwaffle.glorp.update

import io.github.strawwaffle.glorp.chat.ChatPrefs
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.suspendCancellableCoroutine
import platform.Foundation.NSBundle
import platform.Foundation.NSURL
import platform.UIKit.UIApplication

/**
 * "Installing" on iOS opens SideStore, which shows the update under My Apps:
 * only SideStore can sign the new build with the user's Apple ID. `sidestore://`
 * is the URL scheme SideStore declares (CFBundleURLSchemes in its Info.plist;
 * its URLHandler opens the app for any address with it). Without SideStore
 * (AltStore, or installed another way) the menu says to update there by hand.
 */
private object SideStoreOpener : Installer {
    override val downloads = false

    override fun offer(release: Release): Pair<String, String> =
        "Glorp ${release.version}" + (release.build?.let { " (build $it)" } ?: "") + " is out" to
            "A newer test build. Tap to open SideStore and update it there"

    override suspend fun install(release: Release, progress: (Int) -> Unit): UpdateState {
        val url = NSURL.URLWithString("sidestore://") ?: return notOpened(release)
        val opened = suspendCancellableCoroutine { done ->
            UIApplication.sharedApplication.openURL(url, options = emptyMap<Any?, Any?>()) { ok -> done.resumeWith(Result.success(ok)) }
        }
        return if (opened) UpdateState.Available(release) else notOpened(release)
    }

    private fun notOpened(release: Release) =
        UpdateState.Failed(release, "SideStore didn't open. Update Glorp in SideStore or AltStore yourself (My Apps).")
}

/**
 * Glorp's update check on iOS: once a day (Settings → Updates), it reads the
 * SideStore source ([SideStoreSource]) and offers a newer build in the menu.
 * Nothing is counted: the API's counts have no iPhone app.
 */
fun iosUpdates(prefs: ChatPrefs, version: String): Updates {
    val build = (NSBundle.mainBundle.infoDictionary?.get("CFBundleVersion") as? String)?.toIntOrNull()
    return Updates(
        io.github.strawwaffle.glorp.net.createHttpClient(), prefs, version, SideStoreOpener, MainScope(),
        apiUrl = null, counts = false, feed = SideStoreSource(build),
    )
}
