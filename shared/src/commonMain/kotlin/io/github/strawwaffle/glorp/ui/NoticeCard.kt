package io.github.strawwaffle.glorp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.strawwaffle.glorp.notice.Notice

/** A notice from strawwaffle.dev at the top of the menu, as the update note is: its link, and Dismiss. */
@Composable
fun NoticeCard(notice: Notice, onDismiss: () -> Unit) {
    val links = LocalUriHandler.current
    Column(Modifier.fillMaxWidth().background(Palette.Navy).padding(start = 16.dp, end = 8.dp, top = 12.dp)) {
        Text(notice.title, color = Palette.White, fontWeight = FontWeight.Bold, fontSize = 14.sp, modifier = Modifier.padding(end = 8.dp))
        if (notice.text.isNotBlank()) {
            Text(notice.text, color = Palette.TextDim, fontSize = 12.sp, modifier = Modifier.padding(top = 4.dp, end = 8.dp))
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
            notice.link?.let { link ->
                TextButton(onClick = { runCatching { links.openUri(link) } }) {
                    Text(notice.linkLabel ?: "Open", color = Palette.Blue)
                }
            }
            TextButton(onClick = onDismiss) { Text("Dismiss", color = Palette.Glorp) }
        }
    }
}
