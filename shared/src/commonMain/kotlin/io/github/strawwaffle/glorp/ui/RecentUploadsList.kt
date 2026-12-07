package io.github.strawwaffle.glorp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import io.github.strawwaffle.glorp.community.localOffsetMillis
import io.github.strawwaffle.glorp.community.localTime
import io.github.strawwaffle.glorp.upload.UploadHost
import io.github.strawwaffle.glorp.upload.UploadHosts
import io.github.strawwaffle.glorp.upload.RecentUpload
import io.github.strawwaffle.glorp.upload.RecentUploads
import io.github.strawwaffle.glorp.upload.UploadAccounts
import io.github.strawwaffle.glorp.upload.UploadFailed
import io.github.strawwaffle.glorp.upload.deleteWithAccount
import io.github.strawwaffle.glorp.upload.deleteWithSecret
import io.github.strawwaffle.glorp.upload.keptFor
import kotlinx.coroutines.launch
import kotlinx.coroutines.delay
import kotlin.time.Clock

/** Where ControlC uploads are managed: Glorp doesn't delete them. */
const val CONTROLC_MEDIA = "https://controlc.com/dashboard/media"

/** The civil date (year, month 1-12, day) of a day count since 1970-01-01 (Howard Hinnant's civil_from_days). */
internal fun civil(days: Long): Triple<Long, Int, Int> {
    val z = days + 719_468
    val era = z.floorDiv(146_097)
    val doe = z - era * 146_097
    val yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365
    val doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
    val mp = (5 * doy + 2) / 153
    val m = (if (mp < 10) mp + 3 else mp - 9).toInt()
    return Triple(yoe + era * 400 + if (m <= 2) 1 else 0, m, (doy - (153 * mp + 2) / 5 + 1).toInt())
}

private val MONTHS = listOf("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")

/** "17:42" today, "28 Nov 17:42" otherwise (with the year when it isn't this one), in the phone's time zone; 24-hour, as chat's default timestamps. */
internal fun uploadTime(at: Long, now: Long): String {
    val dayMs = 86_400_000L
    val day = (at + localOffsetMillis(at)).floorDiv(dayMs)
    val today = (now + localOffsetMillis(now)).floorDiv(dayMs)
    val time = localTime(at, "HH:mm")
    if (day == today) return time
    val (y, m, d) = civil(day)
    return "$d ${MONTHS[m - 1]}" + (if (y != civil(today).first) " $y" else "") + " $time"
}

/**
 * Whether [item] can be deleted here: uploaded with the person's account at a
 * host that deletes that way and [keySet], or kept with the delete secret its
 * host gave back.
 */
internal fun canDeleteHere(item: RecentUpload, host: UploadHost?, keySet: Boolean): Boolean =
    host != null && !host.off && !item.deleted && (
        (host.account != null && item.account && keySet) || (host.delete != null && item.hasSecret)
        )

/** What becomes of [item] at [host], in a line. [keySet]: the person's key for the host is kept on this phone. */
internal fun uploadFate(item: RecentUpload, host: UploadHost?, now: Long, keySet: Boolean = false): String? {
    val expires = item.expires
    return when {
        host == null -> null
        item.deleted -> "Deleted from ${host.label}"
        // Switched off: its links are gone, and the note says so.
        host.off -> host.offNote ?: "${host.label} is switched off; its links may not work."
        host.account != null && item.account ->
            if (keySet) "Kept for good with your ${host.label} account; you can delete it here"
            else "Kept for good with your ${host.label} account. To delete it here, add your ${host.account.keyLabel} above"
        // Hosts that give a delete secret with each upload: rows kept without one (older versions, an answer without it) can't be.
        host.delete != null && !item.hasSecret ->
            if (expires != null) "Can't be deleted here (no delete key was kept); ${host.label} deletes it after ${keptFor(expires - item.at)}, at ${uploadTime(expires, now)}"
            else "Can't be deleted here: no delete key was kept for it"
        host.delete != null && expires != null -> "Deleted after ${keptFor(expires - item.at)}, at ${uploadTime(expires, now)}; you can delete it sooner here"
        host.delete != null && host.keeps == "unknown" -> "Kept for an unknown time; you can delete it here"
        host.delete != null -> "You can delete it here"
        host.keepsNote != null && host.canDelete == "none" -> "Can't be deleted. ${host.keepsNote}"
        host.keeps == "forever" && host.canDelete == "none" -> "Can't be deleted: ${host.label} keeps it for good"
        expires == null -> null
        host.canDelete == "none" -> "Can't be deleted sooner: ${host.label} deletes it after ${keptFor(expires - item.at)}, at ${uploadTime(expires, now)}"
        else -> "Deleted after ${keptFor(expires - item.at)}, at ${uploadTime(expires, now)}"
    }
}

/**
 * The last uploads on this phone: a thumbnail, the link to copy, the time,
 * and what becomes of it. Rows whose host deletes them drop off at their
 * time while this is on screen, and at the next launch; rows from a host
 * that's switched off say its links no longer work.
 */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
internal fun RecentUploadsList(recent: RecentUploads, hosts: UploadHosts, accounts: UploadAccounts? = null) {
    val list = recent.list
    val scope = rememberCoroutineScope()
    val http = remember { io.github.strawwaffle.glorp.net.uploadHttpClient() }
    // The row asked about, the one being deleted, and what the host said when it didn't work.
    var asking by remember { mutableStateOf<RecentUpload?>(null) }
    var deleting by remember { mutableStateOf<String?>(null) }
    var problem by remember { mutableStateOf<Pair<String, String>?>(null) }
    asking?.let { item ->
        val host = hosts.byId(item.hostId)
        AlertDialog(
            onDismissRequest = { asking = null },
            containerColor = Palette.Navy,
            title = { Text("Delete this upload?", color = Palette.White) },
            text = { Text("${host?.label ?: item.host} deletes ${item.link} for good. Links to it in chat stop working.", color = Palette.TextDim) },
            confirmButton = {
                TextButton(onClick = {
                    asking = null
                    val key = accounts?.key(item.hostId)
                    val secret = recent.deleteSecret(item.link)
                    if (host == null || (secret == null && key == null)) return@TextButton
                    deleting = item.link
                    problem = null
                    scope.launch {
                        try {
                            // The row's own secret where its host gave one, else the person's account key.
                            if (secret != null && host.delete != null) deleteWithSecret(http, host, secret)
                            else deleteWithAccount(http, host, key ?: return@launch, item.link)
                            recent.markDeleted(item.link)
                        } catch (e: UploadFailed) {
                            problem = item.link to (e.message ?: "${host.label} didn't delete it")
                        } finally {
                            deleting = null
                        }
                    }
                }) { Text("Delete", color = Palette.Orange) }
            },
            dismissButton = { TextButton(onClick = { asking = null }) { Text("Cancel", color = Palette.TextDim) } },
        )
    }
    // Wakes once, at the next expiry, and only while this is shown.
    LaunchedEffect(list) {
        val next = recent.nextExpiry() ?: return@LaunchedEffect
        delay((next - Clock.System.now().toEpochMilliseconds()).coerceAtLeast(0) + 500)
        recent.prune()
    }
    SettingsHeading("Recent uploads")
    if (list.isEmpty()) {
        Text(
            "Nothing uploaded from this phone yet. The last ${RecentUploads.MAX} uploads show here, kept on this phone only.",
            color = Palette.TextDim, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
        )
        return
    }
    val deleters = hosts.all.filter { it.delete != null && !it.off && it.inApp }.joinToString(" and ") { it.label }
    Text(
        "The last ${RecentUploads.MAX} uploads, kept on this phone only. Glorp can delete " +
            (if (deleters.isNotEmpty()) "$deleters uploads, and " else "") +
            "catbox.moe ones made with your account; ControlC's can be deleted on its site.",
        color = Palette.TextDim, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp),
    )
    val now = Clock.System.now().toEpochMilliseconds()
    val clipboard = androidx.compose.ui.platform.LocalClipboardManager.current
    val uri = androidx.compose.ui.platform.LocalUriHandler.current
    for (item in list) {
        val host = hosts.byId(item.hostId)
        val dead = item.deleted || host?.off == true
        Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp), verticalAlignment = Alignment.Top) {
            val thumb = remember(item.thumb) { item.thumbBytes }
            Box(Modifier.size(48.dp).clip(RoundedCornerShape(4.dp)).background(Palette.Navy)) {
                if (thumb != null) {
                    AsyncImage(model = thumb, contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.size(48.dp))
                }
            }
            Column(Modifier.weight(1f).padding(start = 12.dp)) {
                SelectionContainer {
                    Text(
                        item.link,
                        color = if (dead) Palette.TextDim else Palette.White,
                        fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    )
                }
                Text(
                    "${host?.label ?: item.host} · ${uploadTime(item.at, now)}",
                    color = Palette.TextDim, fontSize = 12.sp,
                )
                val keySet = accounts?.has(item.hostId) == true
                uploadFate(item, host, now, keySet)?.let { Text(it, color = if (host?.off == true) Palette.Orange else Palette.TextDim, fontSize = 12.sp) }
                FlowRow {
                    if (!dead) {
                        TextButton(onClick = { clipboard.setText(androidx.compose.ui.text.AnnotatedString(item.link)) }) {
                            Text("Copy link", color = Palette.Blue)
                        }
                    }
                    if (host?.flow == "controlc" && !dead) {
                        TextButton(onClick = { runCatching { uri.openUri(CONTROLC_MEDIA) } }) { Text("Manage on ControlC", color = Palette.Blue) }
                    }
                    if (canDeleteHere(item, host, keySet)) {
                        TextButton(onClick = { asking = item }, enabled = deleting == null) {
                            Text(if (deleting == item.link) "Deleting …" else "Delete", color = Palette.Orange)
                        }
                    }
                }
                problem?.takeIf { it.first == item.link }?.let { Text(it.second, color = Palette.Orange, fontSize = 12.sp) }
            }
        }
    }
}
