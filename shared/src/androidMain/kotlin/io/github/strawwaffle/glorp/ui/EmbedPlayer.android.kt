package io.github.strawwaffle.glorp.ui

import android.annotation.SuppressLint
import android.graphics.Color
import android.os.SystemClock
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.compose.LifecycleStartEffect
import io.github.strawwaffle.glorp.diag.AppLog

@Composable
internal actual fun EmbedPlayer(url: String, origin: String, modifier: Modifier) {
    // Bumped when the web view's renderer is gone: a dead web view can't be
    // used again, so a new one takes its place and loads the embed afresh.
    var views by remember { mutableIntStateOf(0) }
    var lastGone by remember { mutableLongStateOf(0L) }
    // A renderer that dies again within a minute isn't brought back by
    // itself (a page that kills it every time would loop); a tap does.
    var stopped by remember(url) { mutableStateOf(false) }
    if (stopped) {
        Box(modifier.clickable { stopped = false; views++ }, contentAlignment = Alignment.Center) {
            Text("Player stopped, tap to reload", color = androidx.compose.ui.graphics.Color(0xFFB4B8C0), fontSize = 13.sp, modifier = Modifier.padding(16.dp))
        }
        return
    }
    key(views) {
        EmbedWebView(url, origin, modifier) { detail ->
            val now = SystemClock.elapsedRealtime()
            val again = lastGone != 0L && now - lastGone < 60_000
            lastGone = now
            AppLog.note("player", "web player's renderer ${detail.how()}; " + if (again) "stopped until a tap" else "loading it again")
            if (again) stopped = true else views++
        }
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun EmbedWebView(url: String, origin: String, modifier: Modifier, onGone: (RenderProcessGoneDetail) -> Unit) {
    val context = LocalContext.current
    val gone by rememberUpdatedState(onGone)
    // Set when the renderer is gone: the view then takes nothing but destroy().
    val dead = remember { booleanArrayOf(false) }
    // One web view for as long as the player is on screen; embeds swap pages in it.
    val view = remember {
        WebView(context).apply {
            setBackgroundColor(Color.BLACK)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                // Links and redirects go where they would with no client at all.
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) =
                    navigateAsWithoutClient(view, request)

                // Without this, a renderer that crashes or that Android stops takes the app with it.
                override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                    if (!dead[0]) {
                        dead[0] = true
                        gone(detail)
                    }
                    return true
                }
            }
        }
    }
    AndroidView(
        factory = { view },
        modifier = modifier,
        onRelease = { it.destroy() },
    )
    // The page is there only while the app is on screen. Left playing in the
    // background, a web view keeps decoding video, holding the network and
    // draining the battery; picture in picture will be the way to keep watching.
    LifecycleStartEffect(url, origin) {
        if (!dead[0]) view.onResume()
        // Loaded once the view has its size: a page loaded into a view that
        // hasn't been laid out yet keeps a zero-height viewport for `vh`.
        val load = { if (!dead[0]) view.loadDataWithBaseURL("$origin/bigscreen", frame(url), "text/html", "utf-8", null) }
        val waitForSize = object : android.view.View.OnLayoutChangeListener {
            override fun onLayoutChange(v: android.view.View, l: Int, t: Int, r: Int, b: Int, ol: Int, ot: Int, or: Int, ob: Int) {
                if (v.height > 0) {
                    v.removeOnLayoutChangeListener(this)
                    load()
                }
            }
        }
        if (view.height > 0) load() else view.addOnLayoutChangeListener(waitForSize)
        onStopOrDispose {
            view.removeOnLayoutChangeListener(waitForSize)
            if (!dead[0]) {
                view.loadUrl("about:blank")
                view.onPause()
            }
        }
    }
}

private fun frame(url: String): String {
    val src = url.replace("&", "&amp;").replace("\"", "&quot;")
    return """<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;background:#000;overflow:hidden}iframe{position:fixed;left:0;top:0;border:0}</style>
</head><body><iframe src="$src" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen></iframe>
<script>(function(){var f=document.querySelector('iframe');function fit(){f.style.width=innerWidth+'px';f.style.height=innerHeight+'px'}fit();addEventListener('resize',fit)})()</script>
</body></html>"""
}
