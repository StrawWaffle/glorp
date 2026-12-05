package io.github.strawwaffle.glorp.ui

import android.annotation.SuppressLint
import android.graphics.Bitmap
import android.os.Message
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebStorage
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.webkit.WebSettingsCompat
import androidx.webkit.WebViewFeature
import io.github.strawwaffle.glorp.auth.WebSignIn

internal actual val siteLoginAvailable: Boolean = true

@Composable
internal actual fun SiteLoginView(
    startUrl: String,
    origin: String,
    onProgress: (Int) -> Unit,
    onLanded: ((String?) -> Unit)?,
    goBack: (() -> Boolean) -> Unit,
    trace: io.github.strawwaffle.glorp.auth.SignInTrace,
    modifier: Modifier,
    plant: String?,
    onAddress: ((String) -> Boolean)?,
) {
    // Bumped when the web view's renderer is gone: a dead web view can't be
    // used again, so a new one starts the login over.
    var views by remember { mutableIntStateOf(0) }
    key(views) {
        SignInWebView(startUrl, origin, onProgress, onLanded, goBack, trace, modifier, plant, onAddress) { detail ->
            trace.note("web view's renderer ${detail.how()}; starting again")
            views++
        }
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun SignInWebView(
    startUrl: String,
    origin: String,
    onProgress: (Int) -> Unit,
    onLanded: ((String?) -> Unit)?,
    goBack: (() -> Boolean) -> Unit,
    trace: io.github.strawwaffle.glorp.auth.SignInTrace,
    modifier: Modifier,
    plant: String?,
    onAddress: ((String) -> Boolean)?,
    onGone: (RenderProcessGoneDetail) -> Unit,
) {
    val address by rememberUpdatedState(onAddress)
    val context = LocalContext.current
    val gone by rememberUpdatedState(onGone)
    // Set when the renderer is gone: the view then takes nothing but destroy().
    var dead by remember { mutableStateOf(false) }
    val progress by rememberUpdatedState(onProgress)
    val landed by rememberUpdatedState(onLanded)
    // Set once the login is in hand: nothing more is read from this view.
    var done by remember { mutableStateOf(false) }

    val view = remember {
        val webView = WebView.getCurrentWebViewPackage()?.versionName ?: "unknown"
        trace.note("web view opened (WebView $webView, Android ${android.os.Build.VERSION.RELEASE})")
        WebView(context).apply {
            // Exactly the space it's given. A web view left to wrap its content
            // gives pages a zero-height viewport, so a page laid out in `vh`
            // (Twitch's login is) comes out blank.
            layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
            // The stock user agent, as the providers expect of an Android web view.
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.setSupportMultipleWindows(true)
            settings.javaScriptCanOpenWindowsAutomatically = true
            // The app's package name stays out of the requests.
            if (WebViewFeature.isFeatureSupported(WebViewFeature.REQUESTED_WITH_HEADER_ALLOW_LIST)) {
                WebSettingsCompat.setRequestedWithHeaderOriginAllowList(settings, emptySet())
            }
            // Providers keep their own login state in third-party cookies.
            CookieManager.getInstance().setAcceptCookie(true)
            CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
        }
    }

    // A page to stay on: signing in there goes back to it, twice at most.
    var returns by remember { mutableIntStateOf(0) }

    fun finish(page: WebView, url: String?) {
        if (done) return
        if (landed == null) {
            if (returns++ < 2) page.loadUrl(startUrl)
            return
        }
        done = true
        val cookies = CookieManager.getInstance().getCookie(origin)
        trace.landed(url)
        val names = WebSignIn.parseCookies(cookies)
        trace.cookies(sid = !names["sid"].isNullOrEmpty(), rememberMe = !names["rememberme"].isNullOrEmpty())
        page.stopLoading()
        page.loadUrl("about:blank")
        forget()
        landed?.invoke(cookies)
    }

    // An address the caller was waiting for: the end, and nothing is kept.
    fun ended(page: WebView, url: String?): Boolean {
        if (done || url == null || address?.invoke(url) != true) return false
        done = true
        page.stopLoading()
        page.loadUrl("about:blank")
        forget()
        return true
    }

    remember(view) {
        view.webViewClient = object : WebViewClient() {
            // Every page of the login stays in here; links to other apps (intent:, market:) go nowhere.
            override fun shouldOverrideUrlLoading(page: WebView, request: WebResourceRequest): Boolean {
                if (request.isForMainFrame && ended(page, request.url.toString())) return true
                val scheme = request.url.scheme?.lowercase()
                return scheme != "https" && scheme != "http"
            }

            override fun onPageStarted(page: WebView, url: String?, favicon: Bitmap?) {
                if (done) return
                if (ended(page, url)) return
                trace.visited(url)
                if (WebSignIn.landedSignedIn(url, origin)) finish(page, url)
            }

            override fun onReceivedError(page: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (!done && request.isForMainFrame) trace.error(error.errorCode, request.url.toString(), error.description?.toString())
            }

            override fun onReceivedHttpError(page: WebView, request: WebResourceRequest, response: WebResourceResponse) {
                if (!done && request.isForMainFrame) trace.error(response.statusCode, request.url.toString())
            }

            // Without this, a renderer that crashes or that Android stops takes the app with it.
            override fun onRenderProcessGone(page: WebView, detail: RenderProcessGoneDetail): Boolean {
                if (!dead) {
                    dead = true
                    if (!done) gone(detail)
                }
                return true
            }

            override fun onPageFinished(page: WebView, url: String?) {
                if (done) return
                if (WebSignIn.landedSignedIn(url, origin)) finish(page, url)
                else if (WebSignIn.isLoginPage(url, origin)) page.evaluateJavascript(WebSignIn.TICK_REMEMBER_ME, null)
            }
        }
        view.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(page: WebView, newProgress: Int) = progress(newProgress)

            // A provider that opens its page in a new window gets it in this view
            // instead: a throwaway view catches the window's first address.
            override fun onCreateWindow(page: WebView, isDialog: Boolean, isUserGesture: Boolean, resultMsg: Message): Boolean {
                val popup = WebView(context)
                popup.webViewClient = object : WebViewClient() {
                    private fun take(url: String?): Boolean {
                        if (url.isNullOrEmpty() || url == "about:blank") return false
                        page.loadUrl(url)
                        popup.post { popup.destroy() }
                        return true
                    }

                    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = take(request.url.toString())
                    override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
                        if (take(url)) view.stopLoading()
                    }

                    override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                        popup.post { popup.destroy() }
                        return true
                    }
                }
                (resultMsg.obj as WebView.WebViewTransport).webView = popup
                resultMsg.sendToTarget()
                return true
            }
        }
        Unit
    }

    remember(view) { goBack { if (!done && !dead && view.canGoBack()) { view.goBack(); true } else false } }

    DisposableEffect(view) {
        // Loaded once the view has its size, so the page's viewport is right from the start.
        val load = {
            // The app's own login, so the page opens signed in (forgotten with everything else).
            plant?.split(';')?.map { it.trim() }?.filter { '=' in it }?.forEach {
                CookieManager.getInstance().setCookie(origin, "$it; Path=/; Secure")
            }
            if (plant != null) CookieManager.getInstance().flush()
            view.loadUrl(startUrl)
        }
        val waitForSize = object : View.OnLayoutChangeListener {
            override fun onLayoutChange(v: View, l: Int, t: Int, r: Int, b: Int, ol: Int, ot: Int, or: Int, ob: Int) {
                if (v.height > 0) {
                    v.removeOnLayoutChangeListener(this)
                    load()
                }
            }
        }
        if (view.height > 0) load() else view.addOnLayoutChangeListener(waitForSize)
        onDispose {
            view.removeOnLayoutChangeListener(waitForSize)
            // Closed before or after the login: the web view keeps nothing.
            if (!done) forget()
        }
    }

    AndroidView(
        factory = { view },
        modifier = modifier,
        onRelease = { it.destroy() },
    )
}

/** Forgets every cookie and all web storage the app's web views hold. */
private fun forget() {
    CookieManager.getInstance().removeAllCookies(null)
    CookieManager.getInstance().flush()
    WebStorage.getInstance().deleteAllData()
}
