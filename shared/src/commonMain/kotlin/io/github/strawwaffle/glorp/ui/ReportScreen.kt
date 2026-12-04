package io.github.strawwaffle.glorp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.TextButton
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.strawwaffle.glorp.diag.AppLog
import io.github.strawwaffle.glorp.diag.Diagnostics
import io.github.strawwaffle.glorp.diag.ProblemReport
import io.github.strawwaffle.glorp.diag.ReportResult
import io.github.strawwaffle.glorp.diag.sendReport
import io.ktor.client.HttpClient
import kotlinx.coroutines.launch

/** Shown before a report is sent to Glorp's server (the same words in the userscript and on the homepage). */
const val REPORT_NOTE = "Sends this report to Glorp's server (only you and StrawWaffle see it; deleted after 90 days). " +
    "You get a code to whisper to StrawWaffle if you'd like a reply."

/** The whisper a sent report's code goes in, ready to send. */
fun reportWhisper(code: String) = "Problem report $code"

/**
 * Reporting a problem: the user says what happened, sees everything that
 * would be sent, and sends it to Glorp's server ([server], where the build
 * has one), which answers with a code to whisper to StrawWaffle. It can also
 * go as a GitHub issue they submit themselves, or be copied. Nothing leaves
 * the phone until one of those is tapped.
 */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
fun ReportScreen(
    diagnostics: Diagnostics,
    /** The Glorp API's base address; null where the build has none (GitHub and copying only). */
    server: String? = null,
    client: HttpClient? = null,
    /** The signed-in nick, offered to add to the report; null signed out. */
    nick: String? = null,
    /** Opens a whisper to StrawWaffle with the given text in the input, unsent; null signed out. */
    onWhisper: ((String) -> Unit)? = null,
) {
    var what by rememberSaveable { mutableStateOf("") }
    var withLog by rememberSaveable { mutableStateOf(true) }
    val crash = remember { diagnostics.lastCrash() }
    var withCrash by rememberSaveable { mutableStateOf(crash != null) }
    var withNick by rememberSaveable { mutableStateOf(false) }
    val log = remember { AppLog.lines() }
    val report = ProblemReport(
        what = what.trim(),
        version = diagnostics.version,
        device = diagnostics.device,
        crash = crash?.takeIf { withCrash },
        log = if (withLog) log else emptyList(),
        app = diagnostics.app,
        dev = diagnostics.dev,
    )
    val addedNick = nick?.takeIf { withNick }
    val links = LocalUriHandler.current
    @Suppress("DEPRECATION") // The newer clipboard API is suspend-only and platform-typed.
    val clipboard = LocalClipboardManager.current
    var copied by remember { mutableStateOf(false) }
    var codeCopied by remember { mutableStateOf(false) }
    // The code once sent (kept if the screen turns), the busy flag, and what went wrong.
    var code by rememberSaveable { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var failed by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    val sendTo = if (server != null && client != null) server to client else null
    fun sent() {
        if (withCrash) diagnostics.clearCrash()
    }
    fun send() {
        val (base, http) = sendTo ?: return
        if (busy) return
        busy = true
        failed = null
        val toSend = report
        val withName = addedNick
        scope.launch {
            when (val result = sendReport(http, base, toSend, withName)) {
                is ReportResult.Sent -> { code = result.code; sent() }
                is ReportResult.Failed -> failed = result.why
            }
            busy = false
        }
    }
    val primary = ButtonDefaults.buttonColors(containerColor = Palette.Blue, contentColor = Palette.OnAction)

    LazyColumn(Modifier.fillMaxSize().background(Palette.Black)) {
        item {
            Column(Modifier.padding(16.dp)) {
                Text("Report a problem", color = Palette.White, fontWeight = FontWeight.Bold, fontSize = 20.sp)
                Text(
                    if (sendTo != null) "$REPORT_NOTE You can also open it as a GitHub issue, or copy it to send another way."
                    else "This opens a new issue on GitHub with what's below filled in. You can read and change all of it there, " +
                        "and nothing is sent until you submit it. No GitHub account? Copy it and whisper it to StrawWaffle in destiny.gg chat.",
                    color = Palette.TextDim,
                    fontSize = 12.sp,
                    modifier = Modifier.padding(top = 4.dp),
                )
            }
        }
        code?.let { sentCode ->
            item {
                Column(
                    Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, bottom = 16.dp)
                        .background(Palette.Navy, RoundedCornerShape(6.dp)).padding(16.dp),
                ) {
                    Text("Sent. Your report's code:", color = Palette.TextDim, fontSize = 13.sp)
                    Text(
                        sentCode,
                        color = Palette.Glorp,
                        fontWeight = FontWeight.Bold,
                        fontSize = 32.sp,
                        fontFamily = FontFamily.Monospace,
                        modifier = Modifier.padding(vertical = 8.dp),
                    )
                    Text(
                        if (onWhisper != null) "Whisper it to StrawWaffle if you'd like a reply."
                        else "Whisper it to StrawWaffle in destiny.gg chat if you'd like a reply.",
                        color = Palette.TextDim,
                        fontSize = 12.sp,
                    )
                    FlowRow(
                        Modifier.padding(top = 12.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        OutlinedButton(onClick = { clipboard.setText(AnnotatedString(sentCode)); codeCopied = true }) {
                            Text(if (codeCopied) "Copied" else "Copy code", color = Palette.White)
                        }
                        if (onWhisper != null) Button(onClick = { onWhisper(reportWhisper(sentCode)) }, colors = primary) {
                            Text("Whisper it to StrawWaffle")
                        }
                    }
                }
            }
        }
        item {
            Column(Modifier.padding(horizontal = 16.dp)) {
                Text("What happened?", color = Palette.White, fontSize = 15.sp)
                BasicTextField(
                    what,
                    onValueChange = { what = it },
                    textStyle = TextStyle(color = Palette.White, fontSize = 15.sp),
                    cursorBrush = SolidColor(Palette.White),
                    modifier = Modifier.fillMaxWidth().padding(top = 8.dp).heightIn(min = 96.dp)
                        .background(Palette.Navy, RoundedCornerShape(6.dp)).padding(10.dp),
                    decorationBox = { field ->
                        if (what.isEmpty()) Text("What you did, what you expected, what you saw", color = Palette.TextDim, fontSize = 15.sp)
                        field()
                    },
                )
            }
        }
        if (crash != null) item {
            SwitchRow("Include the crash", "Glorp closed because of an error last time; this is where in the code it happened", withCrash) { withCrash = it }
        }
        item {
            SwitchRow(
                "Include the app's recent log",
                "${log.size} lines about connections, failures and the player, with times. No chat messages, names or logins",
                withLog,
            ) { withLog = it }
        }
        if (sendTo != null && nick != null) item {
            SwitchRow("Add my nick", "Sends $nick with it to Glorp's server, so StrawWaffle knows who it's from", withNick) { withNick = it }
        }
        item {
            Column(Modifier.fillMaxWidth().padding(16.dp)) {
                if (sendTo != null && code == null) {
                    Button(onClick = ::send, enabled = !busy, colors = primary) { Text(if (busy) "Sending…" else "Send to Glorp") }
                    failed?.let { Text(it, color = Palette.Orange, fontSize = 13.sp, modifier = Modifier.padding(top = 8.dp)) }
                    Spacer(Modifier.height(12.dp))
                }
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    val openIssue = { runCatching { links.openUri(report.issueLink()) }; sent() }
                    // With the server to send to, GitHub is the other way; without, the main one.
                    if (sendTo != null) OutlinedButton(onClick = openIssue) { Text("Open as a GitHub issue", color = Palette.White) }
                    else Button(onClick = openIssue, colors = primary) { Text("Open as a GitHub issue") }
                    OutlinedButton(onClick = { clipboard.setText(AnnotatedString(report.text())); copied = true; sent() }) {
                        Text(if (copied) "Copied" else "Copy", color = Palette.White)
                    }
                }
            }
        }
        item {
            Text("What would be sent", color = Palette.TextDim, fontSize = 11.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(start = 16.dp, top = 8.dp))
        }
        item {
            Text(
                (addedNick?.let { "Nick: $it\n" } ?: "") + report.text(),
                color = Palette.TextDim,
                fontSize = 11.sp,
                fontFamily = FontFamily.Monospace,
                softWrap = false,
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp, vertical = 8.dp),
            )
            Spacer(Modifier.height(24.dp))
        }
    }
}

/** Asked once, on the start after a crash. */
@Composable
fun CrashPrompt(onReport: () -> Unit, onDismiss: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Palette.Navy,
        title = { Text("Glorp closed because of an error", color = Palette.White) },
        text = {
            Text(
                "Reporting it helps get it fixed. You'll see everything the report holds before anything is sent.",
                color = Palette.TextDim,
            )
        },
        confirmButton = { TextButton(onClick = onReport) { Text("Report it", color = Palette.Glorp) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Not now", color = Palette.TextDim) } },
    )
}
