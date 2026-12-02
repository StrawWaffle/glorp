package io.github.strawwaffle.glorp.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.UIKitView
import androidx.lifecycle.compose.LifecycleStartEffect
import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.cinterop.readValue
import platform.CoreGraphics.CGRectZero
import platform.Foundation.NSURL
import platform.UIKit.UIApplication
import platform.UIKit.UIColor
import platform.WebKit.WKAudiovisualMediaTypeNone
import platform.WebKit.WKNavigationAction
import platform.WebKit.WKNavigationActionPolicy
import platform.WebKit.WKNavigationDelegateProtocol
import platform.WebKit.WKNavigationTypeLinkActivated
import platform.WebKit.WKUIDelegateProtocol
import platform.WebKit.WKWebView
import platform.WebKit.WKWebViewConfiguration
import platform.WebKit.WKWindowFeatures
import platform.darwin.NSObject

/**
 * The platform's player for an embed in a WKWebView: the embed's iframe in a
 * page whose address is the site's bigscreen ([embedFrame]). It plays inline,
 * starts without a tap, and is there only while the app is on screen.
 */
@Composable
internal actual fun EmbedPlayer(url: String, origin: String, modifier: Modifier) {
    val player = remember { EmbedWebView() }
    UIKitView(factory = { player.view }, modifier = modifier, onRelease = { player.close() })
    LifecycleStartEffect(url, origin) {
        player.load(url, origin)
        onStopOrDispose { player.blank() }
    }
}

@OptIn(ExperimentalForeignApi::class)
private class EmbedWebView : NSObject(), WKNavigationDelegateProtocol, WKUIDelegateProtocol {
    val view = WKWebView(
        frame = CGRectZero.readValue(),
        configuration = WKWebViewConfiguration().apply {
            allowsInlineMediaPlayback = true
            allowsPictureInPictureMediaPlayback = true
            mediaTypesRequiringUserActionForPlayback = WKAudiovisualMediaTypeNone
        },
    ).apply {
        opaque = false
        backgroundColor = UIColor.blackColor
        scrollView.scrollEnabled = false
    }

    /** The page's own address, so its reloads and the frame's navigations stay in. */
    private var page: String? = null

    init {
        view.navigationDelegate = this
        view.UIDelegate = this
    }

    fun load(url: String, origin: String) {
        page = "$origin/bigscreen"
        view.loadHTMLString(embedFrame(url), baseURL = NSURL.URLWithString(page!!))
    }

    fun blank() {
        view.stopLoading()
        page = null
        view.loadHTMLString("", baseURL = null)
    }

    fun close() {
        blank()
        view.navigationDelegate = null
        view.UIDelegate = null
    }

    // The player's own frames load in place; a link tapped in it opens in the browser, as on
    // Android with no client; anything else that would take the page away is dropped.
    override fun webView(
        webView: WKWebView,
        decidePolicyForNavigationAction: WKNavigationAction,
        decisionHandler: (WKNavigationActionPolicy) -> Unit,
    ) {
        val action = decidePolicyForNavigationAction
        val target = action.request.URL
        val mainFrame = action.targetFrame?.mainFrame ?: true
        val ours = target?.absoluteString.let { it == null || it == page || it == "about:blank" || it.startsWith("about:") }
        if (!mainFrame || ours) {
            decisionHandler(WKNavigationActionPolicy.WKNavigationActionPolicyAllow)
            return
        }
        decisionHandler(WKNavigationActionPolicy.WKNavigationActionPolicyCancel)
        if (action.navigationType == WKNavigationTypeLinkActivated && target != null) openOutside(target)
    }

    // A player that opens a new window (a "watch on YouTube" link) sends it to the browser.
    override fun webView(
        webView: WKWebView,
        createWebViewWithConfiguration: WKWebViewConfiguration,
        forNavigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures,
    ): WKWebView? {
        forNavigationAction.request.URL?.let(::openOutside)
        return null
    }

    private fun openOutside(url: NSURL) {
        val scheme = url.scheme?.lowercase()
        if (scheme == "https" || scheme == "http") UIApplication.sharedApplication.openURL(url, options = emptyMap<Any?, Any>(), completionHandler = null)
    }
}
