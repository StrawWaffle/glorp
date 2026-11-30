package io.github.strawwaffle.glorp.upload

import android.annotation.SuppressLint
import android.content.Context
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader
import io.github.strawwaffle.glorp.diag.AppLog
import io.github.strawwaffle.glorp.ui.how
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import java.io.ByteArrayInputStream

actual val controlcPlatform: String = "linux"

actual fun nudityCheck(): NudityCheck = WebViewNudityCheck

/**
 * Runs ControlC's check in a web view made for it and destroyed afterwards,
 * so its memory (TensorFlow.js, the model, the decoded picture) goes with it.
 * nsfwjs 2.4.2 and the model are bundled (androidApp's assets/controlc/,
 * byte for byte what the desktop app ships); the page loads them and the
 * picture from a made-up https origin served from the app, and nothing else.
 */
object WebViewNudityCheck : NudityCheck {
    /** Set by MainActivity. */
    @Volatile var context: Context? = null

    private const val ORIGIN = "https://appassets.androidplatform.net"
    private const val TIMEOUT_MS = 60_000L

    override suspend fun check(bytes: ByteArray, mime: String): NudityResult {
        val app = context ?: return NudityResult.Unavailable("the app wasn't ready")
        val report = CompletableDeferred<String>()
        var view: WebView? = null
        // Set on the main thread when the renderer is gone: the view then takes nothing but destroy().
        val dead = booleanArrayOf(false)
        return try {
            withContext(Dispatchers.Main) { view = open(app, bytes, mime, report, dead) }
            val answer = withTimeoutOrNull(TIMEOUT_MS) { report.await() }
            if (answer == null) NudityResult.Unavailable("it took too long") else nudityVerdict(bytes, answer)
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (e: RendererGone) {
            AppLog.note("upload", "controlc check's renderer ${e.how}")
            NudityResult.Unavailable("the web view stopped")
        } catch (e: Throwable) {
            AppLog.note("upload", "controlc check couldn't start", e)
            NudityResult.Unavailable("the web view couldn't start")
        } finally {
            withContext(kotlinx.coroutines.NonCancellable + Dispatchers.Main) {
                view?.let {
                    if (!dead[0]) { it.stopLoading(); it.removeJavascriptInterface("GlorpScan") }
                    it.destroy()
                }
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun open(app: Context, bytes: ByteArray, mime: String, report: CompletableDeferred<String>, dead: BooleanArray): WebView {
        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(app))
            .addPathHandler("/scan/") { path ->
                if (path == "picture") WebResourceResponse(mime, null, ByteArrayInputStream(bytes)) else null
            }
            .build()
        val view = WebView(app)
        view.settings.apply {
            javaScriptEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            domStorageEnabled = false
        }
        view.addJavascriptInterface(
            object {
                @JavascriptInterface
                fun done(json: String) {
                    report.complete(json)
                }
            },
            "GlorpScan",
        )
        view.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(v: WebView, request: WebResourceRequest): WebResourceResponse =
                // Only the bundled files and the picture; anything else gets nothing.
                (if (request.url.toString().startsWith("$ORIGIN/")) loader.shouldInterceptRequest(request.url) else null)
                    ?: WebResourceResponse("text/plain", null, 404, "Not here", emptyMap(), ByteArrayInputStream(ByteArray(0)))

            override fun shouldOverrideUrlLoading(v: WebView, request: WebResourceRequest) = true

            // Without this, a renderer that crashes or that Android stops takes the app with it.
            override fun onRenderProcessGone(v: WebView, detail: RenderProcessGoneDetail): Boolean {
                dead[0] = true
                report.completeExceptionally(RendererGone(detail.how()))
                return true
            }
        }
        view.loadUrl("$ORIGIN/assets/controlc/scan.html")
        return view
    }
}

private class RendererGone(val how: String) : Exception("the web view's renderer $how")
