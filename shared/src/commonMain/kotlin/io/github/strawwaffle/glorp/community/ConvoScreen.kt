package io.github.strawwaffle.glorp.community

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TimePicker
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.strawwaffle.glorp.chat.ChatLine
import io.github.strawwaffle.glorp.ui.Palette
import io.github.strawwaffle.glorp.ui.continues
import io.github.strawwaffle.glorp.ui.mentionPattern
import io.ktor.http.encodeURLParameter
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.launch
import kotlin.time.Clock
import kotlin.time.Instant

/** A stretch of chat: everyone's, or only [users]'s, from [from] to [to] (epoch ms; null for now). */
internal data class ConvoQuery(val users: List<String>, val from: Long, val to: Long?)

/** The line a conversation was opened around, marked in it. */
internal data class ConvoMark(val nick: String, val at: Long, val text: String, val to: String? = null) {
    fun matches(line: ChatLogLine) = line.nick.equals(nick, ignoreCase = true) && kotlin.math.abs(line.at - at) < 2_000 &&
        (text.isBlank() || line.text.trim() == text.trim())
}

/** What's loaded of one conversation, page by page. */
@Stable
internal class Convo(val query: ConvoQuery) {
    var lines by mutableStateOf<List<ChatLogLine>>(emptyList())
    var next: Long? = null
    var loading by mutableStateOf(false)
    var failed by mutableStateOf(false)
    var ended by mutableStateOf(false)
    /** Whichever answered the first page; [next] is its cursor, so the rest come from it. */
    var source by mutableStateOf<ChatHistory?>(null)
}

/**
 * The Conversation tab: chat between two times, oldest first, 200 lines a
 * page, asked only when shown or scrolled to the end. It comes from
 * StrawWaffle's chat archive (every message since 2013) through the Glorp
 * API, or polecat.me's logs (from December 2025) when that doesn't answer.
 * The last [KEPT] are kept while the window is open, so going back to one
 * asks nothing.
 */
@Stable
internal class Conversations(private val histories: ChatHistories, private val scope: CoroutineScope) {
    /** Where the current conversation's lines come from, once one has answered. */
    val source: ChatHistory? get() = current?.source

    /** The earliest time the sources can answer for. */
    val logsStart get() = if (histories.glorp != null) GlorpChat.LOGS_START else Polecat.LOGS_START

    var current by mutableStateOf<Convo?>(null)
        private set
    var mark by mutableStateOf<ConvoMark?>(null)
        private set
    /** Only lines where one of the names mentions another. */
    var mutual by mutableStateOf(false)
    /** Counts conversations opened (not stretched), for scrolling to the mark once per opening. */
    var opened by mutableStateOf(0)
        private set
    /** Asking for the stretch before. */
    var extending by mutableStateOf(false)
        private set
    var extendFailed by mutableStateOf(false)
        private set
    private val kept = LinkedHashMap<ConvoQuery, Convo>()

    private fun keep(convo: Convo) {
        kept.remove(convo.query)
        kept[convo.query] = convo
        while (kept.size > KEPT) kept.remove(kept.keys.first())
    }

    fun show(query: ConvoQuery, mark: ConvoMark? = null) {
        val convo = kept[query] ?: Convo(query)
        keep(convo)
        this.mark = mark
        if (query.users.size < 2) mutual = false
        current = convo
        opened++
        extendFailed = false
        if (convo.lines.isEmpty() && !convo.ended) more()
    }

    /** Ten minutes either side of a line, the line marked; [to] is whom it names, when known. */
    fun around(nick: String, at: Long, text: String, to: String? = null) =
        show(ConvoQuery(emptyList(), at - AROUND, at + AROUND), ConvoMark(nick, at, text, to))

    /** The marked line's writer and the person it names (from the lines loaded, or [ConvoMark.to]), while showing everyone. */
    fun pair(): List<String>? {
        val m = mark ?: return null
        val c = current ?: return null
        if (c.query.users.isNotEmpty()) return null
        val nicks = c.lines.associateBy({ it.nick.lowercase() }, { it.nick })
        val other = m.text.split(Regex("""\W+""")).firstNotNullOfOrNull { w -> nicks[w.lowercase()]?.takeIf { !it.equals(m.nick, ignoreCase = true) } }
            ?: m.to?.takeIf { !it.equals(m.nick, ignoreCase = true) }
        return other?.let { listOf(nicks[m.nick.lowercase()] ?: m.nick, it) }
    }

    /** Only [users] to each other, an hour either side of the mark. */
    fun justThese(users: List<String>) {
        val m = mark ?: return
        show(ConvoQuery(users, m.at - PAIR, m.at + PAIR), m)
        mutual = true
    }

    /** Everyone again, around the mark. */
    fun everyone() {
        val m = mark ?: return
        around(m.nick, m.at, m.text, m.to)
    }

    /**
     * [STEP] more before: only that stretch is asked (a few pages at most),
     * put ahead of what's loaded.
     */
    fun earlier() {
        val old = current ?: return
        if (extending) return
        val q = old.query
        val wider = q.copy(from = q.from - STEP)
        extending = true
        extendFailed = false
        scope.launch {
            val got = ArrayList<ChatLogLine>()
            var after: Long? = null
            var pages = 0
            // The same source as what's loaded, so the lines join up.
            var source = old.source
            while (true) {
                val answer = histories.first(source?.let(::listOf) ?: histories.all) { it.convo(q.users, wider.from, q.from, after) }
                if (answer == null) { extending = false; extendFailed = true; return@launch }
                source = answer.first
                val page = answer.second
                got += page.lines
                after = page.next
                if (after == null || ++pages >= EXTEND_PAGES) break
            }
            extending = false
            if (current !== old) return@launch
            val convo = Convo(wider).also {
                val known = old.lines.mapTo(HashSet()) { l -> l.id }
                it.lines = got.filter { l -> l.id !in known } + old.lines
                it.next = old.next
                it.ended = old.ended
                it.source = source
            }
            keep(convo)
            current = convo
        }
    }

    /** [STEP] more after (up to now): carries on from the last line loaded. */
    fun later() {
        val old = current ?: return
        val to = old.query.to ?: return
        val now = Clock.System.now().toEpochMilliseconds()
        val wider = old.query.copy(to = (to + STEP).takeIf { it < now })
        val convo = kept[wider] ?: Convo(wider).also {
            it.lines = old.lines
            it.source = old.source
            it.next = old.lines.lastOrNull()?.let { l -> old.source?.after(l) }
        }
        keep(convo)
        current = convo
        if (!convo.ended) more()
    }

    fun more() {
        val convo = current ?: return
        if (convo.loading || convo.ended) return
        convo.loading = true
        convo.failed = false
        scope.launch {
            val q = convo.query
            val answer = histories.first(convo.source?.let(::listOf) ?: histories.all) { it.convo(q.users, q.from, q.to, convo.next) }
            convo.loading = false
            if (answer == null) { convo.failed = true; return@launch }
            val page = answer.second
            convo.source = answer.first
            convo.lines = convo.lines + page.lines
            convo.next = page.next
            if (page.next == null) convo.ended = true
            // A busy stretch: pages until the marked line is in.
            val mark = mark
            if (mark != null && current === convo && !convo.ended && convo.lines.size < SEEK_LINES &&
                (convo.lines.lastOrNull()?.at ?: 0) < mark.at + 2_000 && convo.lines.none(mark::matches)
            ) more()
        }
    }

    /** polecat.me's page for this conversation, when it's polecat's; the archive has no page. */
    fun siteLink(): String? {
        if (source !is Polecat) return null
        val q = current?.query ?: return null
        return buildString {
            append("${Polecat.BASE}/convo?from=").append(polecatTime(q.from))
            q.to?.let { append("&to=").append(polecatTime(it)) }
            if (q.users.isNotEmpty()) append("&users=").append(q.users.joinToString(",") { it.encodeURLParameter() })
            if (mutual && q.users.size > 1) append("&mutual=true")
        }
    }

    companion object {
        const val AROUND = 10 * 60_000L
        const val PAIR = 60 * 60_000L
        const val STEP = 10 * 60_000L
        const val EXTEND_PAGES = 5
        const val KEPT = 20
        /** How far pages load by themselves to reach a marked line. */
        const val SEEK_LINES = 10 * Polecat.CONVO_PAGE
        const val MAX_USERS = 10
    }
}

/** A polecat.me convo page (`/convo?from=…&to=…&users=a,b&mutual=true`), or null for any other address. */
internal fun polecatConvoOf(link: String): Pair<ConvoQuery, Boolean>? {
    val url = runCatching { io.ktor.http.Url(link.trim()) }.getOrNull() ?: return null
    if (url.host.lowercase().removePrefix("www.") != "polecat.me" || url.encodedPath.trimEnd('/') != "/convo") return null
    val p = url.parameters
    val from = p["from"]?.let(::parsePolecatTime) ?: return null
    val users = p["users"].orEmpty().split(',').map { it.trim() }.filter { NAME.matches(it) }.take(Conversations.MAX_USERS)
    return ConvoQuery(users, from, p["to"]?.let(::parsePolecatTime)) to (p["mutual"] == "true")
}

private val NAME = Regex("""^\w{1,30}$""")

/** `2026-12-05T14:30Z` or with seconds, as epoch ms. */
internal fun parsePolecatTime(text: String): Long? {
    val t = text.trim().let { if (Regex("""T\d\d:\d\dZ$""").containsMatchIn(it)) it.dropLast(1) + ":00Z" else it }
    return runCatching { Instant.parse(t).toEpochMilliseconds() }.getOrNull()
}

/** "Sat 5 Dec 2026 14:30", in the phone's time. */
internal fun localWhen(at: Long): String {
    val s = stamp(at, local = true)
    return dayLabel(s.take(10)) + " " + s.substring(11, 16)
}

@Composable
internal fun ConvoScreen(
    env: CommunityEnv,
    convos: Conversations,
    title: @Composable () -> Unit,
    onNick: (String) -> Unit,
    onRustle: (ConvoMark) -> Unit,
) {
    val uri = LocalUriHandler.current
    val convo = convos.current
    var editing by remember(convo) { mutableStateOf(convo == null) }
    Column(Modifier.fillMaxSize().background(Palette.Black)) {
        Row(Modifier.fillMaxWidth().padding(start = 16.dp, end = 4.dp, top = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                title()
                convos.source?.let { Text("From ${it.credit}", color = Palette.TextDim, fontSize = 12.sp) }
            }
            convos.siteLink()?.let { link ->
                TextButton(onClick = { runCatching { uri.openUri(link) } }) {
                    Text("Open on site", color = Palette.Blue, fontSize = 13.sp)
                }
            }
        }
        if (editing || convo == null) ConvoForm(convos) { editing = false }
        else {
            val q = convo.query
            Row(
                Modifier.fillMaxWidth().clickable { editing = true }.background(Palette.Navy)
                    .padding(start = 16.dp, end = 4.dp, top = 2.dp, bottom = 2.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    listOf(
                        if (q.users.isEmpty()) "Everyone" else q.users.joinToString(", ") + if (convos.mutual && q.users.size > 1) " (to each other)" else "",
                        localWhen(q.from) + " to " + (q.to?.let { if (localWhen(it).take(15) == localWhen(q.from).take(15)) localWhen(it).takeLast(5) else localWhen(it) } ?: "now"),
                    ).joinToString(" · "),
                    color = Palette.White, fontSize = 13.sp, maxLines = 2, overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
                TextButton(onClick = { editing = true }) { Text("Edit", color = Palette.Blue, fontSize = 13.sp) }
            }
            // Around a line: the two people in it, or everyone again.
            val pair = convos.pair()
            if (convos.mark != null && (pair != null || q.users.isNotEmpty())) {
                Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (pair != null) Chip("Just ${pair[0]} and ${pair[1]}", false) { convos.justThese(pair) }
                    else Chip("Everyone around it", false) { convos.everyone() }
                }
            }
        }
        if (convo == null) {
            Text(
                "Pick a start time (and names, if you like), or tap a line in Mentions or Log search to see the chat around it.",
                color = Palette.TextDim, fontSize = 13.sp, modifier = Modifier.padding(16.dp),
            )
            return@Column
        }
        ConvoLines(env, convos, convo, onNick, onRustle)
    }
}

private data class ConvoItem(val id: Long, val line: ChatLine, val time: String, val marked: Boolean, val continued: Boolean)

@Composable
private fun ConvoLines(env: CommunityEnv, convos: Conversations, convo: Convo, onNick: (String) -> Unit, onRustle: (ConvoMark) -> Unit) {
    val mark = convos.mark
    val names = convo.query.users.map { it.lowercase() }
    val mutual = convos.mutual && names.size > 1
    val items: List<Any> = remember(convo.lines, mutual, mark) {
        val known = convo.lines.mapTo(HashSet()) { it.nick.lowercase() }
        buildList {
            var day: String? = null
            var last: ChatLine? = null
            for (m in convo.lines) {
                if (mutual) {
                    val from = m.nick.lowercase()
                    val words = m.text.lowercase().split(Regex("""\W+"""))
                    if (names.none { it != from && it in words }) continue
                }
                val stamp = stamp(m.at, local = true)
                val date = stamp.take(10)
                if (date != day) { add(dayLabel(date)); day = date; last = null }
                val line = ChatLine.user(m.nick, m.flairs, m.text, m.at, subTier = Int.MAX_VALUE).withNames(known, env.inChat)
                add(ConvoItem(m.id, line, stamp.substring(11, 16), mark?.matches(m) == true, last != null && continues(last, line)))
                last = line
            }
        }
    }
    val list = rememberLazyListState()
    val me = env.account?.nick
    val mention = remember(me) { me?.let(::mentionPattern) }
    val markedAt = items.indexOfFirst { (it as? ConvoItem)?.marked == true }
    // The marked line a third of the way down, once it's there.
    LaunchedEffect(convos.opened, markedAt >= 0) { if (markedAt >= 0) list.scrollToItem(maxOf(0, markedAt - 4)) }
    LaunchedEffect(list, convo) {
        snapshotFlow {
            val info = list.layoutInfo
            val lastSeen = info.visibleItemsInfo.lastOrNull()?.index ?: -1
            info.totalItemsCount > 0 && lastSeen >= info.totalItemsCount - 20
        }.distinctUntilChanged().filter { it }.collect { if (!convo.failed) convos.more() }
    }
    LazyColumn(Modifier.fillMaxSize(), state = list) {
        if (convo.lines.isNotEmpty() || convo.ended) item(key = "earlier") {
            Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                when {
                    convos.extending -> CircularProgressIndicator(color = Palette.Blue, modifier = Modifier.padding(8.dp))
                    else -> TextButton(onClick = convos::earlier) {
                        Text(if (convos.extendFailed) "Chat logs didn't answer. Try again" else "10 minutes earlier", color = Palette.Blue, fontSize = 13.sp)
                    }
                }
            }
        }
        // Kept by line, so the place holds when earlier lines come in above.
        items.forEachIndexed { i, item ->
            when (item) {
                is String -> item(key = "day $item", contentType = "day") { DayDivider(item) }
                is ConvoItem -> item(key = item.id.takeIf { it != 0L } ?: "i$i", contentType = "line") {
                    LogRow(env, item.line, item.continued, item.time, item.marked, me, mention, onNick, onTap = null)
                }
            }
        }
        item(key = "end") {
            Box(Modifier.fillMaxWidth().padding(12.dp), contentAlignment = Alignment.Center) {
                when {
                    convo.loading -> CircularProgressIndicator(color = Palette.Blue)
                    convo.failed -> Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text("Chat logs aren't answering right now. Try again in a minute.", color = Palette.TextDim, fontSize = 13.sp)
                        TextButton(onClick = convos::more) { Text("Try again", color = Palette.Blue) }
                    }
                    // Nothing logged then (polecat starts in December 2025): rustlesearch.dev might have it.
                    convo.ended && items.isEmpty() -> Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(if (convo.lines.isEmpty()) "No chat logged then." else "No lines to each other here.", color = Palette.TextDim, fontSize = 13.sp)
                        if (mark != null) TextButton(onClick = { onRustle(mark) }) { Text("Look in Log search", color = Palette.Blue) }
                    }
                    convo.ended && (convo.query.to ?: Long.MAX_VALUE) < Clock.System.now().toEpochMilliseconds() -> TextButton(onClick = convos::later) { Text("10 minutes later", color = Palette.Blue, fontSize = 13.sp) }
                    convo.ended -> Text("Up to now", color = Palette.TextDim, fontSize = 12.sp)
                }
            }
        }
    }
}

/** Names, from, to and "only to each other", then Show. Times are the phone's. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ConvoForm(convos: Conversations, onShown: () -> Unit) {
    val q = convos.current?.query
    var names by remember { mutableStateOf(q?.users?.joinToString(", ").orEmpty()) }
    var from by remember { mutableStateOf(q?.from ?: (Clock.System.now().toEpochMilliseconds() / 60_000 * 60_000 - 30 * 60_000)) }
    var to by remember { mutableStateOf(q?.to) }
    var picking by remember { mutableStateOf<String?>(null) } // "from" or "to"
    val keyboard = LocalSoftwareKeyboardController.current
    val users = names.split(',').map { it.trim() }.filter { NAME.matches(it) }.take(Conversations.MAX_USERS)
    fun show() {
        keyboard?.hide()
        convos.show(ConvoQuery(users, from, to?.takeIf { it > from }))
        onShown()
    }
    Column(Modifier.fillMaxWidth().padding(horizontal = 12.dp)) {
        OutlinedTextField(
            names, { names = it },
            label = { Text("Names (empty for everyone)") },
            singleLine = true,
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
            keyboardActions = KeyboardActions(onSearch = { show() }),
            modifier = Modifier.fillMaxWidth(),
        )
        Row(Modifier.fillMaxWidth().padding(top = 4.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            Chip("From " + localWhen(from).drop(4), false) { picking = "from" }
            Chip(to?.let { "To " + localWhen(it).drop(4) } ?: "To now", false) { picking = "to" }
        }
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Checkbox(
                convos.mutual, { convos.mutual = it }, enabled = users.size > 1,
                colors = CheckboxDefaults.colors(checkedColor = Palette.Blue),
            )
            Text("Only to each other", color = if (users.size > 1) Palette.White else Palette.TextDim, fontSize = 13.sp, modifier = Modifier.weight(1f))
            if (to != null) TextButton(onClick = { to = null }) { Text("Up to now", color = Palette.Blue, fontSize = 13.sp) }
            Button(onClick = ::show, modifier = Modifier.padding(start = 4.dp)) { Text("Show") }
        }
    }
    picking?.let { which ->
        PickTime(if (which == "from") from else to ?: from, convos.logsStart, onDismiss = { picking = null }) {
            if (which == "from") from = it else to = it
            picking = null
        }
    }
}

/** A day, then a time of it, in the phone's time; never after now. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun PickTime(start: Long, earliest: Long, onDismiss: () -> Unit, onPick: (Long) -> Unit) {
    val now = remember { Clock.System.now().toEpochMilliseconds() }
    val local = start + localOffsetMillis(start)
    var day by remember { mutableStateOf<Long?>(null) } // the day picked, as UTC midnight
    if (day == null) {
        val state = rememberDatePickerState(
            initialSelectedDateMillis = local / 86_400_000L * 86_400_000L,
            selectableDates = object : SelectableDates {
                override fun isSelectableDate(utcTimeMillis: Long) = utcTimeMillis <= now + localOffsetMillis(now) &&
                    utcTimeMillis >= earliest - 86_400_000L
            },
        )
        DatePickerDialog(
            onDismissRequest = onDismiss,
            confirmButton = { TextButton(onClick = { day = state.selectedDateMillis }, enabled = state.selectedDateMillis != null) { Text("Next") } },
            dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
        ) { DatePicker(state, title = null) }
    } else {
        val minutes = (local % 86_400_000L) / 60_000L
        val state = rememberTimePickerState(initialHour = (minutes / 60).toInt(), initialMinute = (minutes % 60).toInt(), is24Hour = true)
        AlertDialog(
            onDismissRequest = onDismiss,
            title = { Text(dayLabel(Instant.fromEpochMilliseconds(day!!).toString().take(10))) },
            text = { TimePicker(state) },
            confirmButton = {
                TextButton(onClick = {
                    val wall = day!! + state.hour * 3_600_000L + state.minute * 60_000L
                    onPick(minOf(now, wall - localOffsetMillis(wall)))
                }) { Text("Done") }
            },
            dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
        )
    }
}
