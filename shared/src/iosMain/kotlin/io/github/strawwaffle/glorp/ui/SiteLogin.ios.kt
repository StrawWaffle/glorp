package io.github.strawwaffle.glorp.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.UIKitView
import io.github.strawwaffle.glorp.auth.SignInTrace
import io.github.strawwaffle.glorp.auth.WebSignIn
import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.cinterop.ObjCSignatureOverride
import kotlinx.cinterop.readValue
import platform.CoreGraphics.CGRectZero
import platform.Foundation.NSDate
import platform.Foundation.NSError
import platform.Foundation.NSHTTPCookie
import platform.Foundation.NSHTTPCookieDomain
import platform.Foundation.NSHTTPCookieName
import platform.Foundation.NSHTTPCookiePath
import platform.Foundation.NSHTTPCookieSecure
import platform.Foundation.NSHTTPCookieValue
import platform.Foundation.NSURL
import platform.Foundation.NSURLRequest
import platform.Foundation.distantPast
import platform.WebKit.WKNavigation
import platform.WebKit.WKNavigationAction
import platform.WebKit.WKNavigationActionPolicy
import platform.WebKit.WKNavigationDelegateProtocol
import platform.WebKit.WKUIDelegateProtocol
import platform.WebKit.WKWebView
import platform.WebKit.WKWebViewConfiguration
import platform.WebKit.WKWebsiteDataStore
import platform.WebKit.WKWindowFeatures
import platform.darwin.NSObject

internal actual val siteLoginAvailable: Boolean = true

/**
 * The site's login page in a WKWebView of its own. Its website data store is
 * a non-persistent one made for this view: nothing it holds (cookies, storage)
 * outlives it, and it is emptied once the login is in hand or the view goes.
 */
@Composable
internal actual fun SiteLoginView(
    startUrl: String,
    origin: String,
    onProgress: (Int) -> Unit,
    onLanded: ((String?) -> Unit)?,
    goBack: (() -> Boolean) -> Unit,
    trace: SignInTrace,
    modifier: Modifier,
    plant: String?,
    onAddress: ((String) -> Boolean)?,
) {
    val progress by rememberUpdatedState(onProgress)
    val address by rememberUpdatedState(onAddress)
    val landed by rememberUpdatedState(onLanded)
    val stays = onLanded == null
    val login = remember { LoginWebView(startUrl, origin, trace, { progress(it) }, if (stays) null else { cookies -> landed?.invoke(cookies) }, plant, { url -> address?.invoke(url) == true }) }
    remember(login) { goBack { login.back() } }
    DisposableEffect(login) { onDispose { login.close() } }
    UIKitView(factory = { login.view }, modifier = modifier)
}

@OptIn(ExperimentalForeignApi::class)
private class LoginWebView(
    private val startUrl: String,
    private val origin: String,
    private val trace: SignInTrace,
    private val progress: (Int) -> Unit,
    /** Null: a page to stay on (see SiteLoginView). */
    private val landed: ((String?) -> Unit)?,
    plant: String?,
    /** True for the address the caller waits for: the end, and nothing is kept. */
    private val ended: (String) -> Boolean,
) : NSObject(), WKNavigationDelegateProtocol, WKUIDelegateProtocol {
    private val store = WKWebsiteDataStore.nonPersistentDataStore()
    val view = WKWebView(
        frame = CGRectZero.readValue(),
        configuration = WKWebViewConfiguration().apply {
            websiteDataStore = store
            // A provider that opens its page in a new window gets it in this view (see createWebView).
            preferences.javaScriptCanOpenWindowsAutomatically = true
        },
    )

    /** Set once the login is in hand: nothing more is read from this view. */
    private var done = false

    init {
        trace.note("web view opened (WKWebView)")
        view.navigationDelegate = this
        view.UIDelegate = this
        // The app's own login first, so the page opens signed in (forgotten with everything else).
        val host = NSURL.URLWithString(origin)?.host
        val cookies = plant?.split(';')?.map { it.trim() }?.filter { '=' in it && host != null }?.mapNotNull {
            NSHTTPCookie.cookieWithProperties(
                mapOf<Any?, Any?>(
                    NSHTTPCookieName to it.substringBefore('='),
                    NSHTTPCookieValue to it.substringAfter('='),
                    NSHTTPCookieDomain to host,
                    NSHTTPCookiePath to "/",
                    NSHTTPCookieSecure to "TRUE",
                ),
            )
        }.orEmpty()
        plantThenLoad(cookies)
    }

    private fun plantThenLoad(cookies: List<NSHTTPCookie>) {
        val next = cookies.firstOrNull()
        if (next == null) {
            NSURL.URLWithString(startUrl)?.let { view.loadRequest(NSURLRequest(it)) }
            return
        }
        store.httpCookieStore.setCookie(next) { plantThenLoad(cookies.drop(1)) }
    }

    /** A page to stay on: signing in there goes back to it, twice at most. */
    private var returns = 0

    fun back(): Boolean {
        if (done || !view.canGoBack) return false
        view.goBack()
        return true
    }

    fun close() {
        view.stopLoading()
        view.navigationDelegate = null
        view.UIDelegate = null
        forget()
    }

    private fun forget() {
        store.removeDataOfTypes(WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince = NSDate.distantPast) {}
    }

    private fun finish(url: String?) {
        if (done) return
        val landed = landed
        if (landed == null) {
            if (returns++ < 2) NSURL.URLWithString(startUrl)?.let { view.loadRequest(NSURLRequest(it)) }
            return
        }
        done = true
        trace.landed(url)
        view.stopLoading()
        val host = NSURL.URLWithString(origin)?.host?.lowercase()?.removePrefix("www.")
        store.httpCookieStore.getAllCookies { all ->
            // The site's own cookies, as `a=1; b=2`, like Android's cookie manager gives them.
            val header = all.orEmpty().filterIsInstance<NSHTTPCookie>()
                .filter { host != null && it.domain.lowercase().trimStart('.').removePrefix("www.") == host }
                .joinToString("; ") { "${it.name}=${it.value}" }
                .ifEmpty { null }
            val names = WebSignIn.parseCookies(header)
            trace.cookies(sid = !names["sid"].isNullOrEmpty(), rememberMe = !names["rememberme"].isNullOrEmpty())
            NSURL.URLWithString("about:blank")?.let { view.loadRequest(NSURLRequest(it)) }
            forget()
            landed(header)
        }
    }

    // Every page of the login stays in here; links to other apps go nowhere.
    override fun webView(
        webView: WKWebView,
        decidePolicyForNavigationAction: WKNavigationAction,
        decisionHandler: (WKNavigationActionPolicy) -> Unit,
    ) {
        val address = decidePolicyForNavigationAction.request.URL?.absoluteString
        if (!done && address != null && ended(address)) {
            done = true
            decisionHandler(WKNavigationActionPolicy.WKNavigationActionPolicyCancel)
            forget()
            return
        }
        val scheme = decidePolicyForNavigationAction.request.URL?.scheme?.lowercase()
        decisionHandler(
            if (scheme == "https" || scheme == "http" || scheme == "about") WKNavigationActionPolicy.WKNavigationActionPolicyAllow
            else WKNavigationActionPolicy.WKNavigationActionPolicyCancel,
        )
    }

    @ObjCSignatureOverride
    override fun webView(webView: WKWebView, didStartProvisionalNavigation: WKNavigation?) {
        if (done) return
        progress(10)
        val url = webView.URL?.absoluteString
        trace.visited(url)
        if (WebSignIn.landedSignedIn(url, origin)) finish(url)
    }

    @ObjCSignatureOverride
    override fun webView(webView: WKWebView, didFinishNavigation: WKNavigation?) {
        progress(100)
        if (done) return
        val url = webView.URL?.absoluteString
        if (WebSignIn.landedSignedIn(url, origin)) finish(url)
        else if (WebSignIn.isLoginPage(url, origin)) webView.evaluateJavaScript(WebSignIn.TICK_REMEMBER_ME, null)
    }

    override fun webView(webView: WKWebView, didFailProvisionalNavigation: WKNavigation?, withError: NSError) {
        if (!done) trace.error(withError.code.toInt(), webView.URL?.absoluteString, withError.localizedDescription)
    }

    // A provider that opens its page in a new window gets it in this view instead.
    override fun webView(
        webView: WKWebView,
        createWebViewWithConfiguration: WKWebViewConfiguration,
        forNavigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures,
    ): WKWebView? {
        webView.loadRequest(forNavigationAction.request)
        return null
    }
}
