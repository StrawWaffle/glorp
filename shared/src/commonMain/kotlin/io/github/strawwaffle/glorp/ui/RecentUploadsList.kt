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
import io.github.strawwaffle.glorp.upload.PictureHost
import io.github.strawwaffle.glorp.upload.RecentUpload
import io.github.strawwaffle.glorp.upload.RecentUploads
import io.github.strawwaffle.glorp.upload.keptFor
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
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

/** What becomes of [item] at its host, in a line. */
internal fun uploadFate(item: RecentUpload, now: Long): String? {
    val expires = item.expires
    return when (item.pictureHost) {
        PictureHost.FemboyBeauty -> if (item.deleted) "Deleted from femboy.beauty" else null
        // Catbox deletes only uploads made with an account, and Glorp uploads without one.
        PictureHost.Catbox -> "Can't be deleted: catbox.moe deletes only uploads made with an account"
        // Litterbox has no delete at all; it takes every upload down at its time.
        PictureHost.Litterbox ->
            expires?.let { "Can't be deleted sooner: Litterbox deletes it after ${keptFor(it - item.at)}, at ${uploadTime(it, now)}" }
        PictureHost.ControlC ->
            expires?.let { "Deleted after ${keptFor(it - item.at)}, at ${uploadTime(it, now)}" }
        null -> null
    }
}

/**
 * The last uploads on this phone: a thumbnail, the link to copy, the time,
 * and Delete for femboy.beauty's (asked first). Rows whose host deletes them
 * drop off at their time while this is on screen, and at the next launch.
 */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
internal fun RecentUploadsList(recent: RecentUploads) {
    val list = recent.list
    // Wakes once, at the next expiry, and only while this is shown.
    LaunchedEffect(list) {
        val next = recent.nextExpiry() ?: return@LaunchedEffect
        delay((next - Clock.System.now().toEpochMilliseconds()).coerceAtLeast(0) + 500)
        recent.prune()
    }
    var asking by remember { mutableStateOf<RecentUpload?>(null) }
    val scope = rememberCoroutineScope()
    asking?.let { item ->
        AlertDialog(
            onDismissRequest = { asking = null },
            containerColor = Palette.Navy,
            title = { Text("Delete this picture?", color = Palette.White) },
            text = {
                Text(
                    "femboy.beauty deletes it for everyone and the link stops working, also in messages already sent. This can't be undone.",
                    color = Palette.White, fontSize = 14.sp,
                )
            },
            confirmButton = {
                TextButton(onClick = { asking = null; scope.launch { recent.delete(item) } }) { Text("Delete", color = Palette.Orange) }
            },
            dismissButton = { TextButton(onClick = { asking = null }) { Text("Cancel", color = Palette.TextDim) } },
        )
    }
    SettingsHeading("Recent uploads")
    if (list.isEmpty()) {
        Text(
            "Nothing uploaded from this phone yet. The last ${RecentUploads.MAX} uploads show here, kept on this phone only.",
            color = Palette.TextDim, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
        )
        return
    }
    Text(
        "The last ${RecentUploads.MAX} uploads, kept on this phone only. Only femboy.beauty's can be deleted from here; ControlC's on its site.",
        color = Palette.TextDim, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp),
    )
    val now = Clock.System.now().toEpochMilliseconds()
    val clipboard = androidx.compose.ui.platform.LocalClipboardManager.current
    val uri = androidx.compose.ui.platform.LocalUriHandler.current
    for (item in list) {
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
                        color = if (item.deleted) Palette.TextDim else Palette.White,
                        fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    )
                }
                Text(
                    "${item.pictureHost?.label ?: item.host} · ${uploadTime(item.at, now)}",
                    color = Palette.TextDim, fontSize = 12.sp,
                )
                uploadFate(item, now)?.let { Text(it, color = Palette.TextDim, fontSize = 12.sp) }
                if (item.pictureHost == PictureHost.FemboyBeauty && !item.deleted && !recent.canDelete(item)) {
                    Text("No delete link was kept for it", color = Palette.TextDim, fontSize = 12.sp)
                }
                recent.problems[item.link]?.let { Text(it, color = Palette.Orange, fontSize = 12.sp, modifier = Modifier.padding(top = 2.dp)) }
                FlowRow {
                    if (!item.deleted) {
                        TextButton(onClick = { clipboard.setText(androidx.compose.ui.text.AnnotatedString(item.link)) }) {
                            Text("Copy link", color = Palette.Blue)
                        }
                    }
                    if (recent.canDelete(item)) {
                        val busy = item.link in recent.deleting
                        TextButton(onClick = { asking = item }, enabled = !busy) {
                            Text(if (busy) "Deleting …" else "Delete", color = if (busy) Palette.TextDim else Palette.Orange)
                        }
                    }
                    if (item.pictureHost == PictureHost.ControlC) {
                        TextButton(onClick = { runCatching { uri.openUri(CONTROLC_MEDIA) } }) { Text("Manage on ControlC", color = Palette.Blue) }
                    }
                }
            }
        }
    }
}
