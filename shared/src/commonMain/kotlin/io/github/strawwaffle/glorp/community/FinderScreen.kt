package io.github.strawwaffle.glorp.community

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectable
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.layout
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.strawwaffle.glorp.ui.OnBack
import io.github.strawwaffle.glorp.ui.Palette
import kotlin.time.Instant

/** The window's tabs, as the app's screen names: Mentions, Log search, Conversation. */
val FINDER_TABS = listOf("mentions" to "Mentions", "rustle" to "Log search", "convo" to "Conversation")

/**
 * Mentions, Log search and Conversation in one window, as in the userscript.
 * A line tapped in Mentions or Log search opens the chat around it in
 * Conversation (from StrawWaffle's chat archive, back to 2013; with only
 * polecat.me, from December 2025, and older lines keep rustlesearch.dev's view). A tab is made the first time it's shown and
 * kept while the window is open, so going back to one asks nothing again;
 * Back goes to the tab before.
 */
@Composable
fun FinderScreen(env: CommunityEnv, start: String) {
    val scope = rememberCoroutineScope()
    val convos = remember(env.http, env.api) { Conversations(env.histories(), scope) }
    var tab by remember { mutableStateOf(start) }
    // A name tapped: their messages, or what's said to them.
    var asking by remember { mutableStateOf<String?>(null) }
    val history = remember { mutableStateListOf<String>() }
    val shown = remember { mutableStateListOf(start) }
    // What each tab was last opened with; a new one makes the tab afresh.
    val args = remember { mutableStateMapOf<String, String?>(start to env.argument) }
    val versions = remember { mutableStateMapOf<String, Int>() }

    fun open(target: String, argument: String?, fresh: Boolean) {
        if (target != tab) {
            history.remove(target)
            history.add(tab)
            while (history.size > 10) history.removeAt(0)
            tab = target
        }
        if (target !in shown) shown.add(target)
        if (fresh && target != "convo") {
            args[target] = argument
            versions[target] = (versions[target] ?: 0) + 1
        }
    }
    OnBack(enabled = history.isNotEmpty()) { tab = history.removeAt(history.lastIndex) }

    // A polecat.me convo link.
    LaunchedEffect(Unit) {
        if (start == "convo") env.argument?.let(::polecatConvoOf)?.let { (query, mutual) ->
            convos.show(query)
            convos.mutual = mutual && query.users.size > 1
        }
    }
    val inner = remember(env) {
        { argument: String? ->
            env.with(argument) { target, arg ->
                when {
                    target == "nick" -> asking = arg
                    FINDER_TABS.any { it.first == target } -> open(target, arg, fresh = true)
                    else -> env.onOpen(target, arg)
                }
            }
        }
    }
    fun around(nick: String, at: Long, text: String, to: String? = null) {
        convos.around(nick, at, text, to)
        open("convo", null, fresh = false)
    }

    Column(Modifier.fillMaxSize().background(Palette.Black)) {
        Row(Modifier.fillMaxWidth().background(Palette.Black)) {
            for ((id, label) in FINDER_TABS) {
                val picked = id == tab
                Column(
                    Modifier.weight(1f).heightIn(min = 44.dp)
                        .selectable(selected = picked, role = Role.Tab) { open(id, null, fresh = false) },
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Text(
                        label, color = if (picked) Palette.White else Palette.TextDim, fontSize = 15.sp,
                        fontWeight = if (picked) FontWeight.SemiBold else FontWeight.Normal, maxLines = 1,
                        modifier = Modifier.padding(top = 12.dp, bottom = 8.dp),
                    )
                    Box(Modifier.fillMaxWidth().height(2.dp).background(if (picked) Palette.Blue else Palette.Navy))
                }
            }
        }
        Box(Modifier.fillMaxSize()) {
            for (id in shown) {
                // Kept measured but not placed while another tab shows: nothing drawn, no taps.
                Box(Modifier.fillMaxSize().layout { measurable, constraints ->
                    val p = measurable.measure(constraints)
                    layout(p.width, p.height) { if (id == tab) p.place(0, 0) }
                }) {
                    key(id, versions[id] ?: 0) {
                        val tabEnv = remember(env, args[id]) { inner(args[id]) }
                        when (id) {
                            "mentions" -> MentionsScreen(tabEnv, title = {}) { line, of -> around(line.nick, line.at, line.text, of) }
                            "rustle" -> RustleSearchScreen(tabEnv, title = {}) { m ->
                                (m.channel.equals("Destinygg", ignoreCase = true) && m.at >= convos.logsStart)
                                    .also { if (it) around(m.username, m.at, m.text) }
                            }
                            else -> ConvoScreen(tabEnv, convos, title = {}, onNick = { asking = it }) { mark ->
                                open("rustle", LogMessage("Destinygg", mark.text, Instant.fromEpochMilliseconds(mark.at).toString(), mark.nick, mark.at).siteLink(), fresh = true)
                            }
                        }
                    }
                }
            }
        }
    }
    asking?.let { nick ->
        AlertDialog(
            onDismissRequest = { asking = null },
            title = { Text(nick) },
            text = {
                Column {
                    TextButton(onClick = { asking = null; open("rustle", nick, fresh = true) }) { Text("Their messages (Log search)", color = Palette.Blue) }
                    TextButton(onClick = { asking = null; open("mentions", nick, fresh = true) }) { Text("Mentions of them", color = Palette.Blue) }
                }
            },
            confirmButton = {},
            dismissButton = { TextButton(onClick = { asking = null }) { Text("Cancel") } },
        )
    }
}
