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
import io.github.strawwaffle.glorp.community.localDateTime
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

/** "17:42" today, a date and time otherwise, in the phone's time zone. */
internal fun uploadTime(at: Long, now: Long): String {
    val day = 86_400_000L
    val sameDay = (at + localOffsetMillis(at)).floorDiv(day) == (now + localOffsetMillis(now)).floorDiv(day)
    return if (sameDay) localTime(at, "HH:mm") else localDateTime(at / 1000)
}

/** What becomes of [item] at its host, in a line. */
internal fun uploadFate(item: RecentUpload, now: Long): String? {
    val expires = item.expires
    return when (item.pictureHost) {
        PictureHost.FemboyBeauty -> if (item.deleted) "Deleted from femboy.beauty" else null
        PictureHost.Catbox -> "Can't be deleted"
        PictureHost.Litterbox, PictureHost.ControlC ->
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
        "The last ${RecentUploads.MAX} uploads, kept on this phone only. Only femboy.beauty's can be deleted from here.",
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
