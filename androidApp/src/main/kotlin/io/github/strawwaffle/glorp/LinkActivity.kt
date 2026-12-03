package io.github.strawwaffle.glorp

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.os.Bundle
import io.github.strawwaffle.glorp.notify.AlertCheck
import io.github.strawwaffle.glorp.notify.Notifier
import io.github.strawwaffle.glorp.site.kickLinkEmbed

/**
 * kick.com links opened from other apps, once the owner lets Glorp open them
 * (Android's "Open by default" for Glorp; kick.com can't name Glorp as its
 * app, so Android doesn't do it unasked). A channel or a recording opens in
 * Glorp's player, in Glorp's own task; anything else (clips, Kick's own
 * pages) goes on to the browser. Shows nothing.
 */
class LinkActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val uri = intent?.data
        val embed = uri?.toString()?.let(::kickLinkEmbed)
        if (embed != null) {
            startActivity(
                Intent(this, MainActivity::class.java)
                    .putExtra(Notifier.EXTRA_OPEN, AlertCheck.OPEN_EMBED + embed.key + (embed.startSeconds?.let { "?t=$it" } ?: ""))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            )
        } else if (uri != null) {
            // The browser, by name: a plain VIEW would come straight back here.
            val browser = Intent(Intent.ACTION_VIEW, uri)
                .addCategory(Intent.CATEGORY_BROWSABLE)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            browser.selector = Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_BROWSER)
            try { startActivity(browser) } catch (_: ActivityNotFoundException) { /* no browser */ }
        }
        finish()
    }
}
