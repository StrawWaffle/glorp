package io.github.strawwaffle.glorp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** What the update check sends (the same words in the userscript and on the homepage). */
const val UPDATE_NOTE = "Glorp checks once a day for a newer version, and that check counts which version you're on. " +
    "Nothing else is sent: no ID, no address. The counts are public."

/** The same, where the check counts nothing (iPhone builds read SideStore's source from strawwaffle.dev). */
const val UPDATE_NOTE_UNCOUNTED = "Glorp checks once a day whether a newer test build is out, by reading the list SideStore reads. " +
    "The request says nothing about you or your version, and nothing is counted. Updates install through SideStore."

/** Where the counts are. */
const val STATS_URL = "https://strawwaffle.dev/glorp/stats/"

/** The link to the counts, under the note. */
@Composable
fun StatsLink(modifier: Modifier = Modifier) {
    val links = LocalUriHandler.current
    Text(
        "See the counts: strawwaffle.dev/glorp/stats",
        color = Palette.Blue,
        fontSize = 13.sp,
        modifier = modifier.heightIn(min = 40.dp).clickable(onClickLabel = "Open the counts") { runCatching { links.openUri(STATS_URL) } }
            .padding(vertical = 10.dp),
    )
}

/**
 * The note on what the update check sends, at the top of the menu in a
 * release that counts versions until it's answered: OK, or "Turn off" (no
 * check, no count). Never shown again after either.
 */
@Composable
fun UpdateNoteCard(onOk: () -> Unit, onTurnOff: () -> Unit) {
    Column(Modifier.fillMaxWidth().background(Palette.Navy).padding(start = 16.dp, end = 8.dp, top = 12.dp)) {
        Text(UPDATE_NOTE, color = Palette.TextDim, fontSize = 12.sp, modifier = Modifier.padding(end = 8.dp))
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
            StatsLink(Modifier.weight(1f))
            TextButton(onClick = onTurnOff) { Text("Turn off", color = Palette.TextDim) }
            TextButton(onClick = onOk) { Text("OK", color = Palette.Glorp) }
        }
    }
}
