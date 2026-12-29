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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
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
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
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
    // The reader's own choice; until then a poll is folded only when it would
    // take much of the screen.
    var choice by remember(poll.startedAt, poll.question) { mutableStateOf<Boolean?>(null) }
    Column(Modifier.fillMaxWidth().background(Palette.Navy).padding(start = 12.dp, end = 4.dp, top = 6.dp, bottom = 8.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                poll.heading,
                color = Palette.TextDim,
                fontSize = 12.sp,
                modifier = Modifier.weight(1f),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text("${poll.votes} votes", color = Palette.TextDim, fontSize = 12.sp)
            CloseButton("Close the poll", onClose)
        }
        Text(
            poll.question,
            color = Palette.White,
            fontSize = 15.sp,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.padding(end = 8.dp, bottom = 4.dp),
        )
        val winner = poll.winner
        BoxWithConstraints(Modifier.fillMaxWidth().padding(end = 8.dp)) {
            val columns = pollColumns(poll.options, maxWidth)
            val long = (poll.options.size + columns - 1) / columns > (if (columns == 1) 4 else 3)
            val folded = choice ?: long
            // What's left of the screen under the player, the pin and the question.
            val room = (maxHeight - CHAT_ROOM).coerceIn(100.dp, 260.dp)
            Column {
                Column(Modifier.heightIn(max = room).verticalScroll(rememberScrollState())) {
                    if (folded) winner?.let { PollOption(poll, it, true, onVote) }
                    else if (columns == 1) for (i in poll.options.indices) PollOption(poll, i, winner == i, onVote)
                    else for (row in poll.options.indices.chunked(columns)) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        for (i in row) PollOption(poll, i, winner == i, onVote, Modifier.weight(1f), narrow = true)
                        repeat(columns - row.size) { Spacer(Modifier.weight(1f)) }
                    }
                }
                if (long) Text(
                    if (folded) "Show all ${poll.options.size} options" else "Hide options",
                    color = Palette.Blue,
                    fontSize = 13.sp,
                    modifier = Modifier.clickable { choice = !folded }.padding(vertical = 4.dp),
                )
            }
        }
        if (poll.ended) {
            Text("Poll ended! ${poll.votes} votes cast.", color = Palette.TextDim, fontSize = 12.sp, modifier = Modifier.padding(top = 4.dp))
        } else {
            PollTimer(poll, Modifier.padding(top = 6.dp, end = 8.dp))
        }
    }
}

/** Kept free under an open poll: the message field, and a few lines of chat. */
private val CHAT_ROOM = 56.dp + 110.dp

/** From this many options, a poll may go in two columns. */
private const val TWO_FROM = 4

/** What an option in two columns has beside its name: its number and the room around both. */
private val NARROW_EXTRA = 22.dp + 12.dp
private val NARROW_MIN = 130.dp

/** Two columns for a poll of several options when every name fits on one line of half the width, else one. */
@Composable
private fun pollColumns(options: List<String>, width: Dp): Int {
    val half = (width - 8.dp) / 2
    if (options.size < TWO_FROM || half < NARROW_MIN) return 1
    val measurer = rememberTextMeasurer(cacheSize = 0)
    val style = LocalTextStyle.current.merge(optionStyle)
    val density = LocalDensity.current
    return remember(options, half, density, style) {
        val room = with(density) { (half - NARROW_EXTRA).toPx() }
        if (options.all { measurer.measure(it, style, softWrap = false, maxLines = 1, density = density).size.width <= room }) 2 else 1
    }
}

private val optionStyle = TextStyle(fontSize = 14.sp, lineHeight = 19.sp)

/** One option: its number and name, its votes, its bar. [narrow] (in two columns) puts the votes beside the bar, so the name has the whole width. */
@Composable
private fun PollOption(poll: Poll, index: Int, winner: Boolean, onVote: (Int) -> Unit, modifier: Modifier = Modifier, narrow: Boolean = false) {
    val mine = poll.myVote == index + 1
    val share = poll.percent(index)
    val fill = if (poll.hidden) 1f else (share / 100).toFloat()
    val barColor = when {
        winner -> Palette.Glorp
        poll.hidden -> Palette.NavyLight
        else -> Palette.Blue
    }
    val votes = @Composable {
        Text(
            when {
                poll.hidden -> "?"
                narrow -> "${share.roundToInt()}% (${poll.totals[index]})"
                else -> "${share.roundToInt()}% (${poll.totals[index]} votes)"
            },
            color = if (winner) Palette.Glorp else Palette.TextDim,
            fontSize = 12.sp,
            textAlign = TextAlign.End,
            lineHeight = if (narrow) 14.sp else TextUnit.Unspecified,
            maxLines = 1,
            // The same room for each, so the bars beside them can be compared.
            modifier = Modifier.padding(start = 8.dp).then(if (narrow && !poll.hidden) Modifier.widthIn(min = 58.dp) else Modifier),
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
            .clickable(enabled = !poll.ended) { onVote(index + 1) }
            .padding(horizontal = 6.dp, vertical = 4.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("${index + 1}", color = Palette.White, fontWeight = FontWeight.Bold, fontSize = 14.sp, modifier = Modifier.width(22.dp))
            Text(poll.options[index], color = Palette.White, style = LocalTextStyle.current.merge(optionStyle), modifier = Modifier.weight(1f))
            if (!narrow) votes()
        }
        if (narrow) Row(verticalAlignment = Alignment.CenterVertically) { bar(Modifier.weight(1f)); votes() }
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
