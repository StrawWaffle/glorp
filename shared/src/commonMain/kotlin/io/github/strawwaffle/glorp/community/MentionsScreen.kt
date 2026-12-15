package io.github.strawwaffle.glorp.community

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.strawwaffle.glorp.chat.ChatLine
import io.github.strawwaffle.glorp.ui.Palette
import io.github.strawwaffle.glorp.ui.mentionPattern
import io.ktor.http.encodeURLParameter
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.launch
import kotlin.time.Instant

/** What the mentions screen has loaded for one name, page by page. */
private class MentionsState(
    private val histories: ChatHistories,
    private val scope: CoroutineScope,
    val nick: String,
    /** A polecat.me message a link pointed at: pages load from polecat until it's found, up to [SEEK_PAGES]. */
    val seek: Long? = null,
) {
    var lines by mutableStateOf<List<ChatLogLine>>(emptyList())
    var loading by mutableStateOf(false)
    var failed by mutableStateOf(false)
    var ended by mutableStateOf(false)
    /** Whichever answered the first page; the rest come from it. */
    var source by mutableStateOf<ChatHistory?>(null)
    private var job: Job? = null

    fun more() {
        if (loading || ended || nick.isBlank()) return
        loading = true
        failed = false
        job = scope.launch {
            val order = source?.let(::listOf) ?: if (seek != null) listOf(histories.polecat) else histories.all
            val got = histories.first(order) { it.mentions(nick, lines) }
            loading = false
            if (got == null) { failed = true; return@launch }
            val (from, page) = got
            source = from
            val known = lines.mapTo(HashSet()) { it.id }
            lines = lines + page.lines.filter { it.id !in known }
            if (page.ended || page.lines.isEmpty()) ended = true
            if (seek != null && lines.none { it.id == seek } && !ended && lines.size < SEEK_PAGES * Polecat.PAGE) more()
        }
    }

    companion object {
        const val SEEK_PAGES = 10
    }
}

/**
 * Everything said to someone (you, unless another name is typed), newest
 * first, from StrawWaffle's chat archive through the Glorp API: the last ~35
 * days. polecat.me's logger stands in when the API doesn't answer. Tapping a
 * line opens the chat around it.
 */
@Composable
fun MentionsScreen(
    env: CommunityEnv,
    title: @Composable () -> Unit = { Text("Mentions", color = Palette.White, fontWeight = FontWeight.Bold, fontSize = 17.sp) },
    /** A line tapped, and whose mentions these are: the chat around it; by default rustlesearch.dev's. */
    onLine: ((ChatLogLine, String) -> Unit)? = null,
) {
    val scope = rememberCoroutineScope()
    val histories = remember(env.http, env.api) { env.histories() }
    // Opened from a polecat.me link: its name, and the message it points at.
    val link = remember(env.argument) { env.argument?.let(::polecatLinkOf) }
    var typed by remember { mutableStateOf(link?.nick ?: env.argument ?: env.account?.nick.orEmpty()) }
    var shown by remember { mutableStateOf(typed.trim()) }
    val state = remember(shown) { MentionsState(histories, scope, shown, link?.message?.takeIf { shown.equals(link.nick, ignoreCase = true) }) }
    val list = rememberLazyListState()
    val uri = LocalUriHandler.current
    val me = env.account?.nick
    val mention = remember(shown) { shown.takeIf { it.isNotBlank() }?.let(::mentionPattern) }

    LaunchedEffect(state) { state.more() }
    // Near the end, the next page.
    LaunchedEffect(list, state) {
        snapshotFlow {
            val info = list.layoutInfo
            val last = info.visibleItemsInfo.lastOrNull()?.index ?: -1
            info.totalItemsCount > 0 && last >= info.totalItemsCount - 10
        }.distinctUntilChanged().filter { it }.collect { state.more() }
    }

    Column(Modifier.fillMaxSize().background(Palette.Black)) {
        Row(Modifier.fillMaxWidth().padding(start = 16.dp, end = 4.dp, top = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                title()
                state.source?.let { Text("From ${it.credit}", color = Palette.TextDim, fontSize = 12.sp) }
            }
            if (state.source is Polecat) TextButton(onClick = { runCatching { uri.openUri("${Polecat.BASE}/mentions") } }) {
                Text("Open on site", color = Palette.Blue, fontSize = 13.sp)
            }
        }
        Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                typed, { typed = it },
                label = { Text("Name") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                keyboardActions = KeyboardActions(onSearch = { shown = typed.trim() }),
                modifier = Modifier.weight(1f),
            )
            TextButton(onClick = { shown = typed.trim() }) { Text("Show", color = Palette.Blue) }
        }
        // The linked message, once loaded: scrolled to and marked.
        val sought = state.seek
        val items = remember(state.lines) {
            buildList {
                var day: String? = null
                for (m in state.lines) {
                    val stamp = stamp(m.at, local = true)
                    val date = stamp.take(10)
                    if (date != day) { add(date); day = date }
                    add(m)
                }
            }
        }
        when {
            shown.isBlank() -> Hint("Type a name to see the messages that mention it.")
            state.lines.isEmpty() && state.loading -> Box(Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = Palette.Blue)
            }
            state.lines.isEmpty() && state.failed -> Retry(state)
            state.lines.isEmpty() && state.ended -> Column {
                Hint("No mentions of $shown.")
                Older(state, uri)
            }
        }
        if (state.lines.isEmpty()) return@Column
        val known = remember(state.lines) { state.lines.mapTo(HashSet()) { it.nick.lowercase() }.apply { add(shown.lowercase()) } }
        val soughtIndex = if (sought == null) -1 else items.indexOfFirst { it is ChatLogLine && it.id == sought }
        LaunchedEffect(soughtIndex) { if (soughtIndex >= 0) list.scrollToItem(maxOf(0, soughtIndex - 2)) }
        if (sought != null && soughtIndex < 0 && !state.loading && (state.ended || state.lines.size >= MentionsState.SEEK_PAGES * Polecat.PAGE)) {
            Hint("The linked message wasn't found in the newest ${state.lines.size}; it may be older.")
        }
        LazyColumn(Modifier.fillMaxSize(), state = list) {
            items.forEachIndexed { i, item ->
                when (item) {
                    is String -> item(key = "day$i", contentType = "day") { DayDivider(dayLabel(item)) }
                    is ChatLogLine -> item(key = item.id, contentType = "line") {
                        val line = remember(item, known) { ChatLine.user(item.nick, item.flairs, item.text, item.at, subTier = Int.MAX_VALUE).withNames(known, env.inChat) }
                        LogRow(env, line, false, stamp(item.at, local = true).substring(11, 16), item.id == sought, me, null, onNick = { env.onOpen("nick", it) }) {
                            if (onLine != null) onLine(item, shown) else env.onOpen("rustle", LogMessage("Destinygg", item.text, Instant.fromEpochMilliseconds(item.at).toString(), item.nick, item.at).siteLink())
                        }
                    }
                }
            }
            item(key = "end") {
                Box(Modifier.fillMaxWidth().padding(12.dp), contentAlignment = Alignment.Center) {
                    when {
                        state.loading -> CircularProgressIndicator(color = Palette.Blue)
                        state.failed -> Retry(state)
                        state.ended -> Older(state, uri)
                    }
                }
            }
        }
    }
}

/** Where the list stops: the archive's mentions go back ~35 days, polecat.me's further. */
@Composable
private fun Older(state: MentionsState, uri: androidx.compose.ui.platform.UriHandler) {
    val glorp = state.source as? GlorpChat
    val from = glorp?.windowFrom
    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
        Text(
            if (from != null) "Mentions here go back to ${localWhen(from)}" else "No older mentions",
            color = Palette.TextDim, fontSize = 12.sp,
        )
        if (glorp != null) TextButton(onClick = { runCatching { uri.openUri("${Polecat.BASE}/mentions?usernames=${state.nick.encodeURLParameter()}") } }) {
            Text("Older ones on polecat.me", color = Palette.Blue, fontSize = 13.sp)
        }
    }
}

@Composable
private fun Retry(state: MentionsState) {
    Column(Modifier.fillMaxWidth().padding(16.dp)) {
        Text("Chat logs aren't answering right now. Try again in a minute.", color = Palette.TextDim, fontSize = 13.sp)
        TextButton(onClick = state::more) { Text("Try again", color = Palette.Blue) }
    }
}

@Composable
private fun Hint(text: String) {
    Text(text, color = Palette.TextDim, fontSize = 13.sp, modifier = Modifier.padding(16.dp))
}
