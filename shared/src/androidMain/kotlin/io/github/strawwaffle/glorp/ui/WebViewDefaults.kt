package io.github.strawwaffle.glorp.ui

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.provider.Browser
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebView

/**
 * What a web view with no `WebViewClient` does with a navigation the page
 * starts (Chromium's `AwContentsClient.sendBrowsingIntent`), for a web view
 * that needs a client but should treat links as if it had none:
 *  - without a user gesture and not a redirect, the navigation is dropped;
 *  - `about:`, `chrome://` and the app's own `file:///android_asset|res/`
 *    stay in the web view;
 *  - anything else goes to whatever app takes it as a browsable intent (the
 *    browser, or the platform's app), and stays in the web view only when
 *    no app does.
 * Returns what `shouldOverrideUrlLoading` should: true when the web view
 * mustn't load it.
 */
internal fun navigateAsWithoutClient(view: WebView, request: WebResourceRequest): Boolean {
    if (!request.hasGesture() && !request.isRedirect) return true
    val url = request.url.toString()
    if (url.startsWith("about:") || url.startsWith("chrome://") || ASSET_PAGE.matches(url)) return false
    val intent = try {
        Intent.parseUri(url, Intent.URI_INTENT_SCHEME)
    } catch (e: Exception) {
        return false
    }
    intent.flags = intent.flags and ALLOWED_INTENT_FLAGS
    intent.addCategory(Intent.CATEGORY_BROWSABLE)
    intent.component = null
    intent.selector = null
    intent.putExtra(Browser.EXTRA_APPLICATION_ID, view.context.packageName)
    val activity = view.context.activity() ?: return false
    return try {
        activity.startActivity(intent)
        true
    } catch (e: ActivityNotFoundException) {
        false
    } catch (e: SecurityException) {
        false
    }
}

/** "crashed" or "was stopped by Android", for a log line about a renderer that's gone. */
internal fun RenderProcessGoneDetail.how(): String = if (didCrash()) "crashed" else "was stopped by Android"

private val ASSET_PAGE = Regex("^file:///android_(asset|res)/.*")

private const val ALLOWED_INTENT_FLAGS = Intent.FLAG_EXCLUDE_STOPPED_PACKAGES or
    Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP or
    Intent.FLAG_ACTIVITY_MATCH_EXTERNAL or Intent.FLAG_ACTIVITY_NEW_TASK or
    Intent.FLAG_ACTIVITY_MULTIPLE_TASK or Intent.FLAG_ACTIVITY_NEW_DOCUMENT or
    Intent.FLAG_ACTIVITY_RETAIN_IN_RECENTS or Intent.FLAG_ACTIVITY_LAUNCH_ADJACENT

private tailrec fun Context.activity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.activity()
    else -> null
}
