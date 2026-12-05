package io.github.strawwaffle.glorp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.strawwaffle.glorp.chat.LocalOptions
import io.github.strawwaffle.glorp.chat.Looks

/** `#rrggbb` as a colour, or null. */
fun hexColor(hex: String?): Color? {
    val h = hex?.takeIf { Regex("^#[0-9a-fA-F]{6}$").matches(it) } ?: return null
    return Color(0xFF000000 or h.substring(1).toLong(16))
}

/** The colours offered for highlights and the profile's colours, as the userscript offers them. */
val LOOK_SWATCHES = listOf("#a37cf0", "#4fb3e8", "#f0a35e", "#e85f8a", "#6fd18f", "#e8d14f")
private val MENTION_SWATCHES = listOf("#2c4a63", "#3d2c63", "#2c6347", "#63422c", "#632c3d")
private val GREENTEXT_SWATCHES = listOf("#6ca528", "#8fd13a", "#4fb3e8", "#e8d14f", "#e85f8a")

/**
 * The look profile this device uses, and the ones there are (Settings, Look):
 * the theme and two colours belong to a profile, which syncs with the
 * userscript. New, rename and delete ask in a dialog.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun LookProfileSettings(looks: Looks) {
    var asking by remember { mutableStateOf<String?>(null) } // "new", "rename" or "delete"
    Column(Modifier.found("Look profile").fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)) {
        Text("Look profile", color = Palette.White, fontSize = 15.sp)
        Text("The theme and colours below belong to it, and sync with your other devices. This phone uses the one picked here.", color = Palette.TextDim, fontSize = 12.sp)
        FlowRow(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            for (p in looks.profiles) Chip(p.name, p.id == looks.profileId) { looks.choose(p.id) }
        }
        FlowRow(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (looks.profiles.size < Looks.MAX) TextButton(onClick = { asking = "new" }) { Text("New profile", color = Palette.Blue) }
            TextButton(onClick = { asking = "rename" }) { Text("Rename", color = Palette.Blue) }
            if (looks.profiles.size > 1) TextButton(onClick = { asking = "delete" }) { Text("Delete", color = Palette.Orange) }
        }
    }
    when (asking) {
        "new", "rename" -> {
            var name by remember(asking) { mutableStateOf(if (asking == "rename") looks.profile.name else "") }
            AlertDialog(
                onDismissRequest = { asking = null },
                title = { Text(if (asking == "new") "New look profile" else "Rename “${looks.profile.name}”") },
                text = {
                    Column {
                        if (asking == "new") Text("It starts as a copy of “${looks.profile.name}”.", fontSize = 13.sp)
                        OutlinedTextField(name, { name = it.take(Looks.MAX_NAME) }, singleLine = true, label = { Text("Name") })
                    }
                },
                confirmButton = {
                    TextButton(enabled = name.isNotBlank(), onClick = {
                        if (asking == "new") looks.add(name) else looks.rename(looks.profileId, name)
                        asking = null
                    }) { Text(if (asking == "new") "Make it" else "Rename") }
                },
                dismissButton = { TextButton(onClick = { asking = null }) { Text("Cancel") } },
            )
        }
        "delete" -> AlertDialog(
            onDismissRequest = { asking = null },
            title = { Text("Delete “${looks.profile.name}”?") },
            text = { Text("Devices using it go back to their default profile.") },
            confirmButton = { TextButton(onClick = { looks.delete(looks.profileId); asking = null }) { Text("Delete") } },
            dismissButton = { TextButton(onClick = { asking = null }) { Text("Cancel") } },
        )
    }
}

/** The profile's mention and greentext colours, over the theme's own. */
@Composable
internal fun LookColours(looks: Looks) {
    ColourRow("Mentions of you", "The background of lines that mention you or your highlight words", MENTION_SWATCHES, looks.mentionColor) { looks.setColour("mentionColor", it) }
    ColourRow("Greentext", "Lines that start with >", GREENTEXT_SWATCHES, looks.greentextColor) { looks.setColour("greentextColor", it) }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ColourRow(title: String, detail: String, swatches: List<String>, current: String?, onPick: (String?) -> Unit) {
    Column(Modifier.found(title).fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)) {
        Text(title, color = Palette.White, fontSize = 15.sp)
        Text(detail, color = Palette.TextDim, fontSize = 12.sp)
        FlowRow(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Chip("Theme's own", current == null) { onPick(null) }
            for (hex in swatches) Swatch(hex, hex.equals(current, ignoreCase = true)) { onPick(hex) }
        }
    }
}

/** A round colour to pick, ringed when picked. */
@Composable
internal fun Swatch(hex: String, picked: Boolean, onPick: () -> Unit) {
    Box(
        Modifier.size(32.dp)
            .border(2.dp, if (picked) Palette.White else Color.Transparent, CircleShape)
            .padding(4.dp)
            .background(hexColor(hex) ?: Color.Gray, CircleShape)
            .selectable(selected = picked, role = Role.RadioButton, onClick = onPick),
    )
}

@Composable
private fun Chip(text: String, picked: Boolean, onClick: () -> Unit) {
    Text(
        text,
        color = if (picked) Palette.White else Palette.TextDim,
        fontSize = 14.sp,
        fontWeight = if (picked) FontWeight.SemiBold else FontWeight.Normal,
        modifier = Modifier.heightIn(min = 40.dp)
            .background(if (picked) Palette.NavyLight else Palette.Navy, RoundedCornerShape(8.dp))
            .selectable(selected = picked, role = Role.RadioButton, onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 10.dp),
    )
}

/** Settings, Hiding: the streams with a rule (from the list of what chat is watching), each to undo. */
@Composable
internal fun StreamRulesSettings(options: LocalOptions) {
    Column(Modifier.found("Streams").fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)) {
        Text("Streams", color = Palette.White, fontSize = 15.sp)
        Text(
            if (options.streamRules.isEmpty()) "None yet. Hold a stream in the list of what chat is watching to hide, highlight or show only the chat of people watching it."
            else "Chat from people watching these streams, as set by holding a stream in the list of what chat is watching.",
            color = Palette.TextDim, fontSize = 12.sp,
        )
        for ((key, rule) in options.streamRules) {
            Row(Modifier.fillMaxWidth().heightIn(min = 44.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(key, color = Palette.White, fontSize = 14.sp, modifier = Modifier.weight(1f))
                val colour = rule.removePrefix("highlight:").takeIf { rule.startsWith("highlight:") }
                Text(
                    when { rule == "hide" -> "Hidden"; rule == "only" -> "Only theirs"; else -> "Highlighted" },
                    color = hexColor(colour) ?: Palette.TextDim, fontSize = 13.sp,
                )
                TextButton(onClick = { options.setStreamRule(key, null) }) { Text("Undo", color = Palette.Blue) }
            }
        }
    }
}

/** Settings, Notifications: a chime for a mention while Glorp is open, and how loud (synced). */
@Composable
internal fun MentionSoundSettings(options: LocalOptions) {
    SwitchRow("Sound when someone mentions you", "A short chime while Glorp is on screen; the notification has its own sound otherwise", options.mentionSound) {
        options.soundOnMention(it)
        if (it) io.github.strawwaffle.glorp.notify.playChime(options.mentionSoundVolume)
    }
    if (options.mentionSound) Choices("Volume", null, listOf(20, 40, 60, 80, 100), (options.mentionSoundVolume + 10) / 20 * 20, label = { "$it%" }) {
        options.soundVolumeAt(it)
        io.github.strawwaffle.glorp.notify.playChime(it)
    }
}
