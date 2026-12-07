package io.github.strawwaffle.glorp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import io.github.strawwaffle.glorp.upload.FailKind
import io.github.strawwaffle.glorp.upload.HostExpiry
import io.github.strawwaffle.glorp.upload.PictureUploader
import io.github.strawwaffle.glorp.upload.Prepared
import io.github.strawwaffle.glorp.upload.UploadHost
import io.github.strawwaffle.glorp.upload.UploadHosts
import io.github.strawwaffle.glorp.upload.UploadStep
import io.github.strawwaffle.glorp.upload.hostHome
import io.github.strawwaffle.glorp.upload.hostLine
import io.github.strawwaffle.glorp.upload.hostPrivacyNote
import io.github.strawwaffle.glorp.upload.hostSite
import io.github.strawwaffle.glorp.upload.hostTags
import io.github.strawwaffle.glorp.upload.tooBig

/**
 * Asked before every upload: the picture as it will go (drawn from the
 * stripped bytes), what was taken out of it, where it goes and for how long.
 * The host line switches the host (and its time) for this upload only.
 */
@Composable
fun UploadPrompt(
    step: UploadStep,
    uploader: PictureUploader,
    /** ControlC only: whether an account is connected. */
    controlcConnected: Boolean = true,
    onUpload: () -> Unit,
    onCancel: () -> Unit,
) {
    val prepared: Prepared? = when (step) {
        is UploadStep.Ready -> step.prepared
        is UploadStep.Uploading -> step.prepared
        is UploadStep.Failed -> step.prepared
        UploadStep.Preparing -> null
    }
    val host = uploader.host
    val expiry = uploader.expiry
    val withAccount = { h: UploadHost -> uploader.accounts?.has(h.id) == true }
    val uploading = step is UploadStep.Uploading
    var picking by remember { mutableStateOf(false) }
    val size = prepared?.picture?.bytes?.size?.toLong()
    val tooLarge = size != null && size > host.limit
    // Another host that takes it, offered when this one is too small or didn't work.
    val failedAgain = step is UploadStep.Failed && step.prepared != null && step.kind != FailKind.Other
    val other = if (size != null && (tooLarge || failedAgain)) uploader.alternative(size) else null
    AlertDialog(
        // Tapping outside doesn't stop an upload that's under way: Cancel does.
        onDismissRequest = { if (!uploading) onCancel() },
        containerColor = Palette.Navy,
        title = { Text("Upload this picture?", color = Palette.White) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                if (prepared != null) {
                    AsyncImage(
                        model = prepared.picture.bytes,
                        contentDescription = "The picture",
                        contentScale = ContentScale.Fit,
                        modifier = Modifier.fillMaxWidth().heightIn(max = 260.dp).padding(bottom = 10.dp),
                    )
                    Line(prepared.sizeLine, Palette.White)
                    Line(prepared.removedLine, Palette.White)
                    Text(
                        hostLine(host, expiry, uploader.settings.controlcTime, withAccount(host)) + if (picking) " ▴" else " ▾",
                        color = if (uploading) Palette.TextDim else Palette.Blue,
                        fontSize = 14.sp,
                        modifier = Modifier.padding(top = 4.dp).fillMaxWidth()
                            .clickable(enabled = !uploading, role = Role.Button, onClickLabel = "Pick another host for this upload") { picking = !picking }
                            .padding(vertical = 6.dp),
                    )
                    if (picking && !uploading) {
                        HostOptions(uploader.choices, host, expiry, withAccount) { h, time ->
                            uploader.useHost(h, time)
                            picking = false
                        }
                        Line("For this upload only. Settings, Uploading pictures sets where uploads go.", Palette.TextDim)
                    }
                    // How long it's really kept, where "for good" needs saying more exactly (catbox).
                    if (host.keepsNote != null && !withAccount(host)) Line(host.keepsNote, Palette.TextDim)
                    Line("Anyone with the link can see it.", Palette.TextDim)
                    Line(hostPrivacyNote(host), Palette.TextDim)
                    if (host.flow == "controlc") {
                        Line("Glorp runs ControlC's own nudity check on it first, on your phone; ControlC doesn't take pictures it flags.", Palette.TextDim)
                        if (!controlcConnected) Line("Connect your ControlC account first: Settings, Uploading pictures.", Palette.Orange)
                    }
                    if (tooLarge && step !is UploadStep.Failed) Line(tooBig(size, host), Palette.Orange)
                    Line("The link goes into your message. Nothing is sent until you send it.", Palette.TextDim)
                }
                when (step) {
                    UploadStep.Preparing -> Line("Removing hidden details …", Palette.TextDim)
                    is UploadStep.Uploading -> {
                        val progress = step.progress
                        if (progress != null) {
                            LinearProgressIndicator(
                                progress = { progress },
                                color = Palette.Blue,
                                trackColor = Palette.NavyLight,
                                modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                            )
                        } else {
                            LinearProgressIndicator(color = Palette.Blue, trackColor = Palette.NavyLight, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
                        }
                        Line((step.what ?: "Uploading to ${host.label} …") + (progress?.let { " ${(it * 100).toInt()}%" } ?: ""), Palette.TextDim)
                    }
                    is UploadStep.Failed -> Line(step.reason, Palette.Orange)
                    is UploadStep.Ready -> Unit
                }
                if (other != null && !uploading) {
                    TextButton(onClick = { uploader.useHost(other, uploader.settings.expiryFor(other)); onUpload() }) {
                        Text("Upload to ${other.label} instead", color = Palette.Glorp)
                    }
                }
            }
        },
        confirmButton = {
            when {
                tooLarge -> Unit
                step is UploadStep.Ready -> TextButton(onClick = onUpload) { Text("Upload", color = Palette.Glorp) }
                step is UploadStep.Failed && step.prepared != null -> TextButton(onClick = onUpload) { Text("Retry", color = Palette.Glorp) }
            }
        },
        dismissButton = {
            if (uploading) TextButton(onClick = uploader::stopUpload) { Text("Cancel upload", color = Palette.TextDim) }
            else TextButton(onClick = onCancel) { Text("Cancel", color = Palette.TextDim) }
        },
    )
}

/** The hosts to pick from, each time a host has as its own choice, with what each is like. */
@Composable
private fun HostOptions(
    hosts: List<UploadHost>,
    current: UploadHost,
    time: HostExpiry?,
    withAccount: (UploadHost) -> Boolean,
    onPick: (UploadHost, HostExpiry?) -> Unit,
) {
    Column(Modifier.padding(top = 2.dp, bottom = 4.dp)) {
        for (h in hosts) {
            if (h.expiries.isEmpty()) {
                Option(h.label, h.id == current.id) { onPick(h, null) }
            } else {
                for (e in h.expiries) Option("${h.label}, ${e.label}", h.id == current.id && e.code == time?.code) { onPick(h, e) }
            }
            Text(hostTags(h, withAccount(h)).joinToString(" · "), color = Palette.TextDim, fontSize = 12.sp, modifier = Modifier.padding(start = 12.dp, bottom = 6.dp))
            // The highlighted one: what it means for who sees the picture, and its site to look at first.
            if (h.id == current.id) HostAbout(h, Modifier.padding(start = 12.dp, bottom = 8.dp))
        }
    }
}

@Composable
private fun Option(text: String, picked: Boolean, onClick: () -> Unit) {
    Text(
        text,
        color = if (picked) Palette.White else Palette.TextDim,
        fontSize = 14.sp,
        fontWeight = if (picked) FontWeight.SemiBold else FontWeight.Normal,
        modifier = Modifier.fillMaxWidth().heightIn(min = 40.dp)
            .background(if (picked) Palette.NavyLight else Color.Transparent, RoundedCornerShape(8.dp))
            .selectable(selected = picked, role = Role.RadioButton, onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 10.dp),
    )
}

/**
 * What choosing [host] means for the people who see the picture ([hostPrivacyNote]),
 * and links to look at its site and its terms in the browser first.
 */
@Composable
internal fun HostAbout(host: UploadHost, modifier: Modifier = Modifier) {
    val uri = LocalUriHandler.current
    Column(modifier) {
        Text(hostPrivacyNote(host), color = Palette.TextDim, fontSize = 12.sp)
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            val home = hostHome(host)
            val site = hostSite(host)
            HostLink(if (host.terms.trimEnd('/') == home.trimEnd('/')) "Open $site (site and terms)" else "Open $site", "Open $site in the browser") {
                runCatching { uri.openUri(home) }
            }
            if (host.terms.trimEnd('/') != home.trimEnd('/')) {
                HostLink("Terms", "Open ${host.label}'s terms in the browser") { runCatching { uri.openUri(host.terms) } }
            }
        }
    }
}

@Composable
private fun HostLink(text: String, label: String, onClick: () -> Unit) {
    Text(
        text,
        color = Palette.Blue,
        fontSize = 13.sp,
        modifier = Modifier.heightIn(min = 40.dp)
            .clickable(role = Role.Button, onClickLabel = label, onClick = onClick)
            .padding(end = 10.dp, top = 11.dp, bottom = 11.dp),
    )
}

@Composable
private fun Line(text: String, color: Color) {
    Text(text, color = color, fontSize = 14.sp, modifier = Modifier.padding(top = 4.dp))
}

/** The first-time choice: how long uploads stay up, which picks the host (and its time). */
internal class FirstChoice(val host: UploadHost, val time: HostExpiry?, val label: String)

/**
 * img.fish first (the default; kept for an unknown time, can be deleted),
 * put.icu for its times (gone within a day), i.nuuls.com, Litterbox for the
 * times put.icu doesn't have (all of them when put.icu is off), then catbox
 * for good. Each says where it goes; a host that's off is left out.
 */
internal fun firstChoices(hosts: UploadHosts): List<FirstChoice> = buildList {
    fun usable(id: String) = hosts.byId(id)?.takeIf { hosts.usable(it) }
    usable("imgfish")?.let { add(FirstChoice(it, null, "Unknown time, can be deleted (${it.label})")) }
    val put = usable("puticu")
    put?.let { h -> for (e in h.expiries) add(FirstChoice(h, e, "${e.label} (${h.label})")) }
    usable("nuuls")?.let { add(FirstChoice(it, null, "Unknown time (${it.label})")) }
    val longest = put?.expiries?.maxOfOrNull { it.hours } ?: 0
    usable("litterbox")?.let { h -> for (e in h.expiries.filter { it.hours > longest }) add(FirstChoice(h, e, "${e.label} (${h.label})")) }
    usable("catbox")?.let { add(FirstChoice(it, null, "For good, previewed in chat (${it.label})")) }
}

/** Shown once, on turning uploads on in Settings: what happens, and how long uploads should stay up. */
@Composable
fun UploadExplanation(
    hosts: UploadHosts,
    host: UploadHost,
    time: HostExpiry?,
    onTurnOn: (UploadHost, HostExpiry?) -> Unit,
    onDismiss: () -> Unit,
) {
    val choices = remember(hosts.all) { firstChoices(hosts) }
    var picked by remember {
        mutableStateOf(choices.firstOrNull { it.host.id == host.id && it.time?.code == time?.code } ?: choices.firstOrNull())
    }
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Palette.Navy,
        title = { Text("Uploading pictures", color = Palette.White) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                Line(
                    "A button beside the message box lets you pick a picture from your phone. Glorp uploads it " +
                        "and puts the link in your message.",
                    Palette.White,
                )
                Line("The picture becomes public: anyone with the link can see it.", Palette.White)
                Line(
                    "Before uploading, Glorp removes what pictures carry besides the picture, such as where it was taken " +
                        "and the camera, then checks it's gone. If anything is left, nothing is uploaded.",
                    Palette.TextDim,
                )
                Line("You're asked before every upload, and the link only goes into the message box. Nothing is sent until you send it.", Palette.TextDim)
                if (choices.isNotEmpty()) {
                    Text("How long should uploads stay up?", color = Palette.White, fontSize = 15.sp, modifier = Modifier.padding(top = 12.dp, bottom = 4.dp))
                    for (c in choices) Option(c.label, c == picked) { picked = c }
                    picked?.let {
                        Line("${it.host.label}: " + hostTags(it.host).joinToString(" · ") + ". You can change this in these settings.", Palette.TextDim)
                        HostAbout(it.host, Modifier.padding(top = 4.dp))
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = { picked.let { if (it != null) onTurnOn(it.host, it.time) else onTurnOn(host, time) } }) {
                Text("Turn on", color = Palette.Glorp)
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel", color = Palette.TextDim) } },
    )
}
