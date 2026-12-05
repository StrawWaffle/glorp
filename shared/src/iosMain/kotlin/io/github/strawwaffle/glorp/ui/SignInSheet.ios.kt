package io.github.strawwaffle.glorp.ui

import io.github.strawwaffle.glorp.diag.AppLog
import platform.AuthenticationServices.ASPresentationAnchor
import platform.AuthenticationServices.ASWebAuthenticationPresentationContextProvidingProtocol
import platform.AuthenticationServices.ASWebAuthenticationSession
import platform.Foundation.NSURL
import platform.UIKit.UIApplication
import platform.UIKit.UIWindow
import platform.UIKit.UIWindowScene
import platform.darwin.NSObject

private val presenter = Presenter()

/** The sheet open now, if any. */
private var open: ASWebAuthenticationSession? = null

/**
 * Where the sheet shows: the app's window. A class with one instance held in
 * [presenter] (the session holds it weakly): Kotlin objects can't extend
 * Objective-C classes on iOS (the linker fails).
 */
private class Presenter : NSObject(), ASWebAuthenticationPresentationContextProvidingProtocol {
    override fun presentationAnchorForWebAuthenticationSession(session: ASWebAuthenticationSession): ASPresentationAnchor {
        val scene = UIApplication.sharedApplication.connectedScenes.firstOrNull { it is UIWindowScene } as? UIWindowScene
        return scene?.windows?.firstOrNull { (it as? UIWindow)?.isKeyWindow() == true } as? UIWindow
            ?: scene?.windows?.firstOrNull() as? UIWindow
            ?: UIWindow()
    }
}

/**
 * No callback address: the page ends on Glorp's server, which the app asks
 * (GlorpSync.claim), so the sheet ends only by [closeSignInSheet] or the
 * person closing it. It shares Safari's logins (not an ephemeral session):
 * someone signed in to destiny.gg in Safari only has to allow it.
 */
internal actual fun openSignInSheet(url: String): Boolean {
    val address = NSURL.URLWithString(url) ?: return false
    closeSignInSheet()
    var session: ASWebAuthenticationSession? = null
    session = ASWebAuthenticationSession(uRL = address, callbackURLScheme = null) { _, error ->
        if (open === session) open = null
        error?.let { AppLog.note("sync", "sign-in sheet closed (${it.code})") }
    }
    session.presentationContextProvider = presenter
    if (!session.start()) {
        AppLog.note("sync", "the sign-in sheet didn't open; the browser instead")
        return false
    }
    open = session
    return true
}

internal actual fun closeSignInSheet() {
    val session = open ?: return
    open = null
    session.cancel()
}
