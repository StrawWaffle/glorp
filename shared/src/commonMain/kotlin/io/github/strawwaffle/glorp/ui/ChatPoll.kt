package io.github.strawwaffle.glorp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.strawwaffle.glorp.chat.ChatViewModel
import io.github.strawwaffle.glorp.chat.Poll
import io.github.strawwaffle.glorp.site.Embed
import io.github.strawwaffle.glorp.site.Emotes
import io.github.strawwaffle.glorp.site.Flairs
import kotlinx.coroutines.delay
import kotlin.math.roundToInt
import kotlin.time.Clock

/**
 * The poll above chat, as chat-gui's poll frame: the question, a bar per
 * option, a timer running down. Tapping an option votes. A poll with many
 * options starts folded to its question, so it doesn't push chat off a
 * phone's screen.
 */
@Composable
internal fun PollCard(poll: Poll, onVote: (Int) -> Unit, onClose: () -> Unit) {
    // The reader's own choice (the arrow, or a tap on the question); until then a poll is folded only when it would
    // take much of the screen.
    var choice by remember(poll.startedAt, poll.question) { mutableStateOf<Boolean?>(null) }
    BoxWithConstraints(Modifier.fillMaxWidth().background(Palette.Navy)) {
        val plan = pollLayout(poll.options, maxWidth - 20.dp, poll.hidden)
        val folded = choice ?: (plan.height > (if (poll.options.size <= 4) 260.dp else 180.dp))
        // What's left of the screen under the player and the pin.
        val room = (maxHeight - CHAT_ROOM).coerceIn(100.dp, 260.dp)
        val winner = poll.winner
        Column(Modifier.padding(start = 12.dp, bottom = 8.dp)) {
            Row(verticalAlignment = Alignment.Top) {
                Column(
                    Modifier.weight(1f).clickable(onClickLabel = if (folded) "Show the options" else "Hide the options") { choice = !folded }
                        .padding(top = 8.dp, bottom = 4.dp),
                ) {
                    Row {
                        Text(poll.heading, color = Palette.TextDim, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                        Text("${poll.votes} votes", color = Palette.TextDim, fontSize = 12.sp, maxLines = 1, modifier = Modifier.padding(start = 8.dp))
                    }
                    Text(poll.question, color = Palette.White, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, maxLines = if (folded) 2 else 6, overflow = TextOverflow.Ellipsis)
                }
                Box(
                    Modifier.size(40.dp, 41.dp).clickable { choice = !folded },
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        if (folded) GlorpIcons.ExpandMore else GlorpIcons.ExpandLess,
                        if (folded) "Show the options" else "Hide the options",
                        tint = Palette.TextDim, modifier = Modifier.size(22.dp),
                    )
                }
                CloseButton("Close the poll", onClose)
            }
            val scroll = rememberScrollState()
            val back = Palette.Navy
            // More options than there's room for: the last ones fade out, to say it scrolls.
            Column(
                Modifier.padding(end = 8.dp).heightIn(max = room).drawWithContent {
                    drawContent()
                    val fade = 28.dp.toPx()
                    if (scroll.canScrollForward) drawRect(
                        Brush.verticalGradient(listOf(back.copy(alpha = 0f), back), startY = size.height - fade, endY = size.height),
                        topLeft = Offset(0f, size.height - fade), size = Size(size.width, fade),
                    )
                }.verticalScroll(scroll),
            ) {
                if (folded) winner?.let { PollOption(poll, it, true, onVote) }
                else for (row in plan.rows) Row(horizontalArrangement = Arrangement.spacedBy(COLUMN_GAP)) {
                    for (i in row) PollOption(poll, i, winner == i, onVote, Modifier.weight(1f), under = plan.under)
                    // The last row's empty places; a long name alone on its row fills it.
                    if (row !in plan.whole) repeat(plan.columns - row.size) { Spacer(Modifier.weight(1f)) }
                }
            }
            if (folded) Text(
                "Show all ${poll.options.size} options",
                color = Palette.Blue,
                fontSize = 13.sp,
                modifier = Modifier.clickable { choice = false }.padding(vertical = 4.dp),
            )
            if (poll.ended) {
                Text("Poll ended! ${poll.votes} votes cast.", color = Palette.TextDim, fontSize = 12.sp, modifier = Modifier.padding(top = 4.dp))
            } else {
                PollTimer(poll, Modifier.padding(top = 6.dp, end = 8.dp))
            }
        }
    }
}

/** Kept free of an open poll's options: its question and timer, the message field, and a couple of lines of chat. */
private val CHAT_ROOM = 80.dp + 56.dp + 50.dp

private val COLUMN_GAP = 8.dp

/** What an option has beside its name: its number and the room around both. */
private val NAME_EXTRA = 22.dp + 12.dp

/** The room a plain option's votes take on its name's line. */
private val VOTES_ROOM = 100.dp

/** How a poll's options are laid out: [rows] of option numbers from 0, those in [whole] with the row to themselves, votes [under] the names or beside them, and about how tall it all is. */
internal class PollLayout(val columns: Int, val rows: List<List<Int>>, val whole: Set<List<Int>>, val under: Boolean, val height: Dp)

/**
 * The shortest way to show [count] options that still reads well: one to a row with the votes
 * beside the name, the name over its bar, or (from four options on) two columns if no name needs
 * more than two lines there. The bars of a poll are all one length, so they can be compared.
 * A [hidden] poll has only names to show until it ends: up to three columns, and a long name
 * among short ones gets a row of its own. [lines] says how many lines option i takes in a width,
 * [splits] whether a word of it is wider than that.
 */
internal fun layPoll(count: Int, width: Dp, hidden: Boolean, splits: (Int, Dp) -> Boolean = { _, _ -> false }, lines: (Int, Dp) -> Int): PollLayout {
    fun tall(i: Int, w: Dp, under: Boolean): Dp = 12.dp + 19.dp * lines(i, w) + when { hidden -> 8.dp; under -> 14.dp; else -> 7.dp }
    val single = List(count) { listOf(it) }
    fun rowed(under: Boolean, w: Dp) = PollLayout(1, single, emptySet(), under, (0 until count).fold(0.dp) { h, i -> h + tall(i, w, under) })
    var best = rowed(under = false, w = width - NAME_EXTRA - (if (hidden) 0.dp else VOTES_ROOM))
    if (!hidden) rowed(under = true, w = width - NAME_EXTRA).let { if (it.height < best.height) best = it }
    if (count < (if (hidden) 2 else 4)) return best
    for (n in 2..minOf(count, if (hidden) 3 else 2)) {
        val each = (width - COLUMN_GAP * (n - 1)) / n
        // Three and a fourth alone under them reads worse than two and two.
        if (each < (if (hidden) 84.dp else 130.dp) || (n == 3 && count == 4)) continue
        val w = each - NAME_EXTRA
        val long = (0 until count).filter { splits(it, w) || lines(it, w) > (if (n > 2) 1 else 2) }.toSet()
        if (long.isNotEmpty() && (!hidden || n > 2)) continue
        val rows = ArrayList<List<Int>>()
        val whole = HashSet<List<Int>>()
        var i = 0
        while (i < count) {
            var end = i + 1
            if (i !in long) while (end < count && end - i < n && end !in long) end++
            val row = (i until end).toList()
            rows += row
            if (i in long || (row.size == 1 && long.isNotEmpty())) whole += row
            i = end
        }
        val height = rows.fold(0.dp) { h, row -> h + row.maxOf { tall(it, if (row in whole) width - NAME_EXTRA else w, under = true) } }
        if (height < best.height) best = PollLayout(n, rows, whole, under = true, height = height)
    }
    return best
}

@Composable
private fun pollLayout(options: List<String>, width: Dp, hidden: Boolean): PollLayout {
    val measurer = rememberTextMeasurer(cacheSize = 0)
    val style = LocalTextStyle.current.merge(optionStyle)
    val density = LocalDensity.current
    return remember(options, width, hidden, density, style) {
        fun room(w: Dp) = with(density) { w.roundToPx() }.coerceAtLeast(1)
        layPoll(
            options.size, width, hidden,
            splits = { i, w -> options[i].split(' ').any { it.length > 5 && measurer.measure(it, style, softWrap = false, maxLines = 1, density = density).size.width > room(w) } },
        ) { i, w -> measurer.measure(options[i], style, constraints = Constraints(maxWidth = room(w)), density = density).lineCount }
    }
}

private val optionStyle = TextStyle(fontSize = 14.sp, lineHeight = 19.sp)

/** One option: its number and name, its votes, its bar. [under] puts the votes beside the bar, so the name has the whole width. A hidden poll's is only its name. */
@Composable
private fun PollOption(poll: Poll, index: Int, winner: Boolean, onVote: (Int) -> Unit, modifier: Modifier = Modifier, under: Boolean = false) {
    val mine = poll.myVote == index + 1
    val share = poll.percent(index)
    val fill = (share / 100).toFloat()
    val barColor = if (winner) Palette.Glorp else Palette.Blue
    val votes = @Composable {
        Text(
            if (under) "${share.roundToInt()}% (${poll.totals[index]})" else "${share.roundToInt()}% (${poll.totals[index]} votes)",
            color = if (winner) Palette.Glorp else Palette.TextDim,
            fontSize = 12.sp,
            textAlign = TextAlign.End,
            lineHeight = if (under) 14.sp else TextUnit.Unspecified,
            maxLines = 1,
            // The same room for each, so the bars beside them can be compared.
            modifier = Modifier.padding(start = 8.dp).then(if (under) Modifier.widthIn(min = 58.dp) else Modifier),
        )
    }
    val bar = @Composable { m: Modifier ->
        Box(
            m.height(4.dp).background(Palette.Black, RoundedCornerShape(2.dp))
                .drawBehind { drawRect(barColor, size = Size(size.width * fill, size.height)) },
        )
    }
    Column(
        modifier.fillMaxWidth().padding(vertical = 2.dp)
            .then(if (mine) Modifier.border(1.dp, Palette.Orange, RoundedCornerShape(4.dp)) else Modifier)
            .then(if (poll.hidden) Modifier.background(Palette.NavyLight, RoundedCornerShape(4.dp)) else Modifier)
            .clickable(enabled = !poll.ended) { onVote(index + 1) }
            // Hidden, with no bar under the name: still tall enough for a finger.
            .padding(horizontal = 6.dp, vertical = if (poll.hidden) 8.dp else 4.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("${index + 1}", color = Palette.White, fontWeight = FontWeight.Bold, fontSize = 14.sp, modifier = Modifier.width(22.dp))
            Text(poll.options[index], color = Palette.White, style = LocalTextStyle.current.merge(optionStyle), modifier = Modifier.weight(1f))
            if (!under && !poll.hidden) votes()
        }
        if (poll.hidden) return@Column
        if (under) Row(verticalAlignment = Alignment.CenterVertically) { bar(Modifier.weight(1f)); votes() }
        else bar(Modifier.fillMaxWidth().padding(top = 3.dp))
    }
}

/** The time left as a bar that empties. It steps twice a second, not every frame: a poll runs up to ten minutes. */
@Composable
private fun PollTimer(poll: Poll, modifier: Modifier) {
    var left by remember(poll.startedAt) { mutableFloatStateOf(1f) }
    LaunchedEffect(poll.startedAt, poll.durationMs) {
        while (true) {
            val remaining = poll.endsAt - Clock.System.now().toEpochMilliseconds()
            left = (remaining.toFloat() / poll.durationMs).coerceIn(0f, 1f)
            if (remaining <= 0) break
            delay(500)
        }
    }
    Box(
        modifier.fillMaxWidth().height(3.dp).background(Palette.Black)
            .drawBehind { drawRect(Palette.Orange, size = Size(size.width * left, size.height)) },
    )
}

/**
 * The pinned message, drawn as its chat line, with a button to close it.
 * Closed, a small tab brings it back.
 */
@Composable
internal fun PinnedBar(
    pin: ChatViewModel.Pinned,
    flairs: Flairs,
    emotes: Emotes,
    me: String?,
    onEmbed: (Embed) -> Unit,
    onNick: (String) -> Unit,
    onShow: (Boolean) -> Unit,
) {
    KeptLine(GlorpIcons.Pin, "Close the pinned message", { onShow(false) }) { pad ->
        Box(Modifier.heightIn(max = 120.dp).verticalScroll(rememberScrollState())) {
            ChatRow(pin.line, false, flairs, emotes, me, null, false, onEmbed, onNick, pad = pad)
        }
    }
}
