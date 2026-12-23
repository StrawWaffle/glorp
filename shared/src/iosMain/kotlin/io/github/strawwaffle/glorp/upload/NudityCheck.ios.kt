package io.github.strawwaffle.glorp.upload

import io.github.strawwaffle.glorp.diag.AppLog
import kotlinx.cinterop.BetaInteropApi
import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.cinterop.ObjCSignatureOverride
import kotlinx.cinterop.addressOf
import kotlinx.cinterop.usePinned
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import platform.CoreGraphics.CGRectMake
import platform.Foundation.NSBundle
import platform.Foundation.NSData
import platform.Foundation.NSFileManager
import platform.Foundation.NSHTTPURLResponse
import platform.Foundation.NSURL
import platform.Foundation.NSURLRequest
import platform.Foundation.dataWithBytes
import platform.Foundation.dataWithContentsOfFile
import platform.UIKit.UIApplication
import platform.UIKit.UIWindow
import platform.UIKit.UIWindowScene
import platform.WebKit.WKNavigationAction
import platform.WebKit.WKNavigationActionPolicy
import platform.WebKit.WKNavigationDelegateProtocol
import platform.WebKit.WKScriptMessage
import platform.WebKit.WKScriptMessageHandlerProtocol
import platform.WebKit.WKURLSchemeHandlerProtocol
import platform.WebKit.WKURLSchemeTaskProtocol
import platform.WebKit.WKUserContentController
import platform.WebKit.WKUserScript
import platform.WebKit.WKUserScriptInjectionTime
import platform.WebKit.WKWebView
import platform.WebKit.WKWebViewConfiguration
import platform.WebKit.WKWebsiteDataStore
import platform.darwin.NSObject

actual fun nudityCheck(): NudityCheck = WebKitNudityCheck

// The desktop app sends "" for a platform it doesn't know.
actual val controlcPlatform: String = ""

/**
 * ControlC's check on iOS, as Android's `WebViewNudityCheck`: the same page
 * (scan.html, scan.js, nsfwjs 2.4.2 and its model, androidApp's
 * assets/controlc, put in the app as the `controlc` folder by iosApp's
 * project) in a WKWebView made for one check and closed afterwards. Its files
 * and the picture come from a scheme of the app's own (`glorp-scan://app`,
 * [ScanFiles]); the page's policy lets it load nothing else, and it keeps
 * nothing (a non-persistent data store). The page runs in WebKit's own
 * process, so the model's memory isn't the app's, and goes with the view.
 *
 * The view sits in the app's window, 1 px and all but transparent: WebKit
 * holds back the timers of a view in no window, and TensorFlow.js waits on them.
 * A GIF needs the browser's ImageDecoder, which WebKit may not have; the page
 * then answers with an error and nothing goes to ControlC, as for any failure.
 */
object WebKitNudityCheck : NudityCheck {
    private const val TIMEOUT_MS = 60_000L

    override suspend fun check(bytes: ByteArray, mime: String): NudityResult {
        val folder = NSBundle.mainBundle.pathForResource("controlc", ofType = null)
            ?.takeIf { NSFileManager.defaultManager.fileExistsAtPath("$it/scan.html") }
            ?: return NudityResult.Unavailable("its files aren't in this build")
        val report = CompletableDeferred<String>()
        var page: ScanPage? = null
        return try {
            withContext(Dispatchers.Main) { page = ScanPage(folder, bytes, mime, report) }
            val answer = withTimeoutOrNull(TIMEOUT_MS) { report.await() }
            if (answer == null) NudityResult.Unavailable("it took too long") else nudityVerdict(bytes, answer)
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (e: PageGone) {
            AppLog.note("upload", "controlc check's web content process ended")
            NudityResult.Unavailable("the web view stopped")
        } catch (e: Throwable) {
            AppLog.note("upload", "controlc check couldn't start", e)
            NudityResult.Unavailable("the web view couldn't start")
        } finally {
            withContext(NonCancellable + Dispatchers.Main) { page?.close() }
        }
    }
}

private class PageGone : Exception("the web view's content process ended")

private const val SCHEME = "glorp-scan"
private const val ORIGIN = "$SCHEME://app"

/** Android's page calls `GlorpScan.done(json)`; here that goes to the app as a script message. */
private const val BRIDGE = "window.GlorpScan = { done: function (json) { window.webkit.messageHandlers.glorpScan.postMessage(String(json)); } };"

@OptIn(ExperimentalForeignApi::class)
private class ScanPage(folder: String, bytes: ByteArray, mime: String, private val report: CompletableDeferred<String>) {
    private val messages = ScanMessages(report)
    private val navigation = ScanNavigation(report)
    private val content = WKUserContentController()
    private val view: WKWebView

    init {
        content.addUserScript(WKUserScript(BRIDGE, WKUserScriptInjectionTime.WKUserScriptInjectionTimeAtDocumentStart, forMainFrameOnly = true))
        content.addScriptMessageHandler(messages, "glorpScan")
        val config = WKWebViewConfiguration().apply {
            websiteDataStore = WKWebsiteDataStore.nonPersistentDataStore()
            userContentController = content
            setURLSchemeHandler(ScanFiles(folder, bytes, mime), forURLScheme = SCHEME)
        }
        view = WKWebView(frame = CGRectMake(0.0, 0.0, 1.0, 1.0), configuration = config)
        view.navigationDelegate = navigation
        view.alpha = 0.01
        view.userInteractionEnabled = false
        window()?.addSubview(view)
        NSURL.URLWithString("$ORIGIN/assets/controlc/scan.html")?.let { view.loadRequest(NSURLRequest(it)) }
    }

    fun close() {
        view.stopLoading()
        view.navigationDelegate = null
        content.removeScriptMessageHandlerForName("glorpScan")
        content.removeAllUserScripts()
        view.removeFromSuperview()
        if (!report.isCompleted) report.cancel()
    }

    private fun window(): UIWindow? {
        val scenes = UIApplication.sharedApplication.connectedScenes.filterIsInstance<UIWindowScene>()
        return scenes.firstNotNullOfOrNull { it.keyWindow } ?: scenes.firstNotNullOfOrNull { it.windows.firstOrNull() as? UIWindow }
    }
}

private class ScanMessages(private val report: CompletableDeferred<String>) : NSObject(), WKScriptMessageHandlerProtocol {
    override fun userContentController(userContentController: WKUserContentController, didReceiveScriptMessage: WKScriptMessage) {
        (didReceiveScriptMessage.body as? String)?.let { report.complete(it) }
    }
}

private class ScanNavigation(private val report: CompletableDeferred<String>) : NSObject(), WKNavigationDelegateProtocol {
    // The page stays on the app's own scheme; it goes nowhere else.
    override fun webView(
        webView: WKWebView,
        decidePolicyForNavigationAction: WKNavigationAction,
        decisionHandler: (WKNavigationActionPolicy) -> Unit,
    ) {
        val url = decidePolicyForNavigationAction.request.URL
        decisionHandler(
            if (url?.scheme == SCHEME && url.host == "app") WKNavigationActionPolicy.WKNavigationActionPolicyAllow
            else WKNavigationActionPolicy.WKNavigationActionPolicyCancel,
        )
    }

    // Without an answer the check would only time out.
    override fun webViewWebContentProcessDidTerminate(webView: WKWebView) {
        report.completeExceptionally(PageGone())
    }
}

/**
 * `glorp-scan://app`: `/assets/controlc/<file>` from the app's `controlc`
 * folder, `/scan/picture` the picture; anything else a 404.
 */
@OptIn(ExperimentalForeignApi::class, BetaInteropApi::class)
private class ScanFiles(private val folder: String, private val bytes: ByteArray, private val mime: String) : NSObject(), WKURLSchemeHandlerProtocol {
    @ObjCSignatureOverride
    override fun webView(webView: WKWebView, startURLSchemeTask: WKURLSchemeTaskProtocol) {
        val task = startURLSchemeTask
        val url = task.request.URL ?: return
        val path = url.path.orEmpty()
        val (data, type) = when {
            url.host != "app" -> null to null
            path == "/scan/picture" -> picture() to mime
            path.startsWith("/assets/controlc/") -> {
                val name = path.removePrefix("/assets/controlc/")
                // Only files under the folder: no way up out of it.
                if (name.isEmpty() || name.split('/').any { it.isEmpty() || it == "." || it == ".." }) null to null
                else NSData.dataWithContentsOfFile("$folder/$name") to typeOf(name)
            }
            else -> null to null
        }
        val headers = mutableMapOf<Any?, Any?>(
            "Content-Type" to (type ?: "text/plain"),
            "Cache-Control" to "no-store",
        )
        // The page's own policy: only this scheme (and blob:, data: for the picture's pixels), nothing from the network.
        if (path.endsWith(".html")) {
            headers["Content-Security-Policy"] =
                "default-src 'self' $SCHEME: blob: data: 'unsafe-eval' 'unsafe-inline'; connect-src 'self' $SCHEME: blob: data:"
        }
        val body = data ?: NSData()
        headers["Content-Length"] = body.length.toString()
        val response = NSHTTPURLResponse(uRL = url, statusCode = if (data != null) 200 else 404, HTTPVersion = "HTTP/1.1", headerFields = headers)
        task.didReceiveResponse(response)
        task.didReceiveData(body)
        task.didFinish()
    }

    // Every answer is given at once in start, so there's nothing to stop.
    @ObjCSignatureOverride
    override fun webView(webView: WKWebView, stopURLSchemeTask: WKURLSchemeTaskProtocol) = Unit

    private fun picture(): NSData =
        if (bytes.isEmpty()) NSData() else bytes.usePinned { NSData.dataWithBytes(it.addressOf(0), bytes.size.toULong()) }

    private fun typeOf(name: String): String = when (name.substringAfterLast('.', "")) {
        "html" -> "text/html; charset=utf-8"
        "js" -> "text/javascript; charset=utf-8"
        "json" -> "application/json"
        else -> "application/octet-stream"
    }
}
