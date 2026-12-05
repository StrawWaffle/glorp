package io.github.strawwaffle.glorp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/**
 * Signing in: "Sign in with <site>", the site's own login page in the app's
 * sign-in web view ([SiteSignIn]). Its `sid` and `rememberme` cookies open
 * everything (settings that follow the account, whisper history,
 * notifications, /stalk, what you're watching). Every login the site offers
 * loads there (passkeys can't, see SiteSignIn). Where there's no sign-in web
 * view yet (iOS) the screen says so; chat works signed out.
 *
 * The site's OAuth for apps doesn't help: chat takes only login keys made by
 * hand, and turns away any token an app holds (ApiController::userByAuthToken).
 */
@Composable
fun SignInScreen(
    host: String,
    busy: Boolean,
    /** Opens the site's login page in the app (full screen, over everything); null where there's none. */
    onSiteSignIn: (() -> Unit)?,
    /** Why the screen opened by itself (a login key an older version stored was cleared); null otherwise. */
    note: String? = null,
    /** Whether to connect Glorp sync right after signing in; null where it can't be (no server, or connected already). */
    syncAfter: Boolean? = null,
    onSyncAfter: (Boolean) -> Unit = {},
) {
    Column(Modifier.fillMaxSize().background(Palette.Black)) {
        Row(
            Modifier.fillMaxWidth().background(Palette.Navy).padding(horizontal = 16.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Sign in to $host", color = Palette.White, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
        }
        Box(Modifier.fillMaxWidth().weight(1f)) {
            Column(
                Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                note?.let { Text(it, color = Palette.Orange, fontSize = 14.sp) }
                if (onSiteSignIn != null) {
                    SiteOption(host, busy, onSiteSignIn)
                    if (syncAfter != null) SyncAfterOption(syncAfter, onSyncAfter)
                }
                else Option(
                    "Signing in isn't available here yet",
                    "This version of Glorp can't sign in to $host yet. Chat works signed out: you can read it, " +
                        "but not send messages or whispers.",
                ) {}
            }
            if (busy) {
                Box(Modifier.fillMaxSize().background(Palette.Black.copy(alpha = 0.6f)), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = Palette.Glorp)
                }
            }
        }
    }
}

@Composable
private fun Option(title: String, detail: String, content: @Composable () -> Unit) {
    Column(
        Modifier.fillMaxWidth().background(Palette.Navy, RoundedCornerShape(10.dp)).padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text(title, color = Palette.White, fontWeight = FontWeight.Bold, fontSize = 16.sp)
        Text(detail, color = Palette.TextDim, fontSize = 13.sp)
        content()
    }
}

@Composable
private fun SiteOption(host: String, busy: Boolean, open: () -> Unit) = Option(
    "Sign in with $host",
    "Use $host's own login page, here in the app, with any of its logins. For everything: chat and whispers, " +
        "settings that follow your account, whisper history, notifications, /stalk and /mentions.",
) {
    Button(
        onClick = open,
        enabled = !busy,
        colors = ButtonDefaults.buttonColors(containerColor = Palette.Blue, contentColor = Palette.OnAction),
    ) { Text("Sign in with $host") }
}

/** Glorp sync's "Allow" straight after signing in, in the same view: asked for, never assumed (the settings go to Glorp's server). */
@Composable
private fun SyncAfterOption(on: Boolean, onChange: (Boolean) -> Unit) {
    Row(
        Modifier.fillMaxWidth().background(Palette.Navy, RoundedCornerShape(10.dp)).clickable { onChange(!on) }.padding(14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text("Also connect Glorp sync", color = Palette.White, fontWeight = FontWeight.Bold, fontSize = 15.sp)
            Text(
                "Glorp's own settings the same on your other phones and the userscript. They go through Glorp's server, " +
                    "tied to your account. One more tap after signing in: Allow.",
                color = Palette.TextDim, fontSize = 13.sp,
            )
        }
        androidx.compose.material3.Switch(checked = on, onCheckedChange = onChange)
    }
}
