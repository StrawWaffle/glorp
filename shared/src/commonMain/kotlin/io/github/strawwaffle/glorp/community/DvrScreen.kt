package io.github.strawwaffle.glorp.community

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import io.github.strawwaffle.glorp.ui.Palette
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlin.time.Clock

/**
 * Past streams from DGG DVR: Destiny's (YouTube uploads, and Kick's copies
 * while Kick has them) and anythingelse's Kick recordings, newest first,
 * filtered by channel and searchable by title and chapter. A replay or
 * chapter plays in Glorp's player (chat stays live for now; the DVR's site
 * has it as it happened). Fetches only while open; pictures load as cards come on screen.
 */
@Composable
fun DvrScreen(env: CommunityEnv) {
    var items by remember { mutableStateOf<List<DvrItem>?>(null) }
    var failed by remember { mutableStateOf(false) }
    /** DGG DVR's lists are in a newer format than this Glorp reads. */
    var outdated by remember { mutableStateOf(false) }
    var attempt by remember { mutableStateOf(0) }
    var query by remember { mutableStateOf("") }
    /** Null: every channel. */
    var channel by rememberSaveable { mutableStateOf<String?>(null) }
    val open = remember { mutableStateListOf<String>() }
    val now = remember { Clock.System.now().epochSeconds }

    LaunchedEffect(env.http, attempt) {
        failed = false
        outdated = false
        val api = DvrApi(env.http)
        runCatching {
            coroutineScope {
                // Asked alongside the lists, so it costs no time; the lists are read only if it allows.
                val readable = async { api.readable() }
                // Without Kick's list Destiny's streams still show, just without the recordings.
                val kick = async { runCatching { api.recordings() }.getOrDefault(emptyList()) }
                // Held until the format is known: a list in a newer shape may not read at all.
                val streams = async { runCatching { api.streams() } }
                if (!readable.await()) { outdated = true; return@coroutineScope }
                items = dvrItems(streams.await().getOrThrow(), kick.await(), now)
            }
        }.onFailure { failed = true }
    }

    var searched by remember { mutableStateOf("") }
    LaunchedEffect(query) {
        if (query.trim() == searched) return@LaunchedEffect
        delay(400)
        searched = query.trim()
    }
    val all = items
    val shown = remember(all, searched, channel) {
        all?.let { list -> searchReplays(if (channel == null) list else list.filter { it.channel == channel }, searched) }
    }
    // Replays left part way, newest first; only on the plain list (not while searching or filtered).
    val places = remember(DvrReplays.placesVersion) { DvrReplays.places() }
    val placeOf = remember(places) { places.associate { it.first to it.second } }
    val going = remember(all, places, searched, channel) {
        if (all == null || searched.isNotEmpty() || channel != null) emptyList()
        else {
            val byId = all.associateBy(DvrReplays::idOf)
            places.mapNotNull { byId[it.first] }.filter { DvrReplays.resumeAt(it) != null }
        }
    }
    val listState = rememberLazyListState()
    LaunchedEffect(searched, channel) { listState.scrollToItem(0) }

    Column(Modifier.fillMaxSize().background(Palette.Black)) {
        Header(all?.size)
        SearchField(query, onChange = { query = it }, onSearch = { searched = query.trim() })
        Channels(channel) { channel = it }
        LazyColumn(state = listState, modifier = Modifier.fillMaxSize()) {
            when {
                outdated -> item {
                    Column(Modifier.fillMaxWidth().padding(16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Dim("DGG DVR's lists have changed. Update Glorp to see the replays here.")
                        val uri = LocalUriHandler.current
                        Text("Open DGG DVR", color = Palette.Blue, fontSize = 14.sp, modifier = Modifier.clickable { runCatching { uri.openUri(DvrApi.SITE) } }.padding(8.dp))
                    }
                }
                failed -> item {
                    Column(Modifier.fillMaxWidth().padding(16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Dim("Couldn't load the streams.")
                        Text("Try again", color = Palette.Blue, fontSize = 14.sp, modifier = Modifier.clickable { attempt++ }.padding(8.dp))
                    }
                }
                shown == null -> item { Dim("Loading streams…", Modifier.fillMaxWidth().padding(16.dp)) }
                shown.isEmpty() -> item { Dim("No stream or chapter matches.", Modifier.fillMaxWidth().padding(16.dp)) }
                else -> {
                    if (going.isNotEmpty()) {
                        item(key = "h:going") { Section("Continue watching") }
                        items(going, key = { "c:" + it.key }) { item ->
                            val k = "c:" + item.key
                            ReplayCard(
                                item = item,
                                matched = emptyList(),
                                showChannel = true,
                                expanded = k in open,
                                onToggle = { if (k in open) open.remove(k) else open.add(k) },
                                now = now,
                                place = placeOf[DvrReplays.idOf(item)],
                                onPlay = { t -> env.onWatch(DvrReplays.embed(item, t)) },
                                onForget = { DvrReplays.forget(DvrReplays.idOf(item)) },
                            )
                        }
                        item(key = "h:all") { Section("All streams") }
                    }
                    items(shown, key = { it.first.key }) { (item, matched) ->
                        ReplayCard(
                            item = item,
                            matched = matched,
                            showChannel = channel == null,
                            expanded = item.key in open,
                            onToggle = { if (item.key in open) open.remove(item.key) else open.add(item.key) },
                            now = now,
                            place = placeOf[DvrReplays.idOf(item)],
                            onPlay = { t -> env.onWatch(DvrReplays.embed(item, t)) },
                        )
                    }
                }
            }
        }
    }
}

private val linkStyle get() = TextLinkStyles(SpanStyle(color = Palette.Blue, textDecoration = TextDecoration.Underline))

@Composable
private fun Header(count: Int?) {
    Column(Modifier.fillMaxWidth().background(Palette.Navy).padding(horizontal = 16.dp, vertical = 10.dp)) {
        Text("Stream replays", color = Palette.White, fontWeight = FontWeight.Bold, fontSize = 17.sp)
        Text(
            buildAnnotatedString {
                count?.let { append("${grouped(it)} streams · ") }
                append("From ")
                withLink(LinkAnnotation.Url(DvrApi.SITE, linkStyle)) { append("DGG DVR") }
            },
            color = Palette.TextDim,
            fontSize = 12.sp,
        )
    }
}

@Composable
private fun SearchField(text: String, onChange: (String) -> Unit, onSearch: () -> Unit) {
    val focus = LocalFocusManager.current
    Box(
        Modifier.fillMaxWidth().padding(start = 12.dp, end = 12.dp, top = 8.dp)
            .background(Palette.Navy, RoundedCornerShape(4.dp)).padding(horizontal = 10.dp, vertical = 9.dp),
    ) {
        if (text.isEmpty()) Text("Search titles and chapters", color = Palette.TextDim, fontSize = 14.sp)
        BasicTextField(
            value = text,
            onValueChange = onChange,
            singleLine = true,
            textStyle = TextStyle(color = Palette.White, fontSize = 14.sp),
            cursorBrush = SolidColor(Palette.Blue),
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
            keyboardActions = KeyboardActions(onSearch = { focus.clearFocus(); onSearch() }),
            modifier = Modifier.fillMaxWidth().padding(end = if (text.isEmpty()) 0.dp else 28.dp),
        )
        if (text.isNotEmpty()) {
            Text("✕", color = Palette.TextDim, fontSize = 14.sp, modifier = Modifier.align(Alignment.CenterEnd).clickable { onChange("") })
        }
    }
}

/** All, Destiny, anythingelse: which channels the list shows. */
@Composable
private fun Channels(picked: String?, onPick: (String?) -> Unit) {
    Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp)) {
        for ((value, label) in listOf<Pair<String?, String>>(null to "All") + DVR_CHANNELS.map { it to channelName(it) }) {
            val on = picked == value
            Text(
                label,
                color = if (on) Palette.White else Palette.TextDim,
                fontSize = 13.sp,
                fontWeight = if (on) FontWeight.Bold else FontWeight.Normal,
                modifier = Modifier.padding(end = 8.dp)
                    .background(if (on) Palette.NavyLight else Palette.Navy, RoundedCornerShape(4.dp))
                    .clickable { onPick(value) }
                    .padding(horizontal = 12.dp, vertical = 6.dp),
            )
        }
    }
}

@Composable
private fun Section(title: String) = Text(
    title,
    color = Palette.White,
    fontSize = 13.sp,
    fontWeight = FontWeight.Bold,
    modifier = Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 4.dp),
)

private fun channelName(channel: String) = if (channel == "destiny") "Destiny" else channel

/**
 * A replay: its picture (a tap plays it here), day, length and title; a tap
 * elsewhere shows its chapters, each playing from its moment. While
 * searching, the chapters that matched show at once.
 */
@Composable
private fun ReplayCard(
    item: DvrItem,
    matched: List<DvrChapter>,
    showChannel: Boolean,
    expanded: Boolean,
    onToggle: () -> Unit,
    now: Long,
    /** Seconds into it when last watched, for the bar under its picture. */
    place: Double? = null,
    /** Plays it in Glorp's player from [t] seconds in. */
    onPlay: (t: Double) -> Unit,
    /** Takes it off Continue watching; null where it isn't on it. */
    onForget: (() -> Unit)? = null,
) {
    val uri = LocalUriHandler.current
    val resume = DvrReplays.resumeAt(item)
    Column(
        Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp)
            .background(Palette.Navy, RoundedCornerShape(6.dp))
            .clickable(onClick = onToggle).padding(10.dp),
    ) {
        Row {
            Box(Modifier.size(width = 128.dp, height = 72.dp).clip(RoundedCornerShape(4.dp)).background(Palette.Black).clickable(onClickLabel = if (resume != null) "Continue" else "Play") { onPlay(resume ?: 0.0) }) {
                item.thumbnail?.let { AsyncImage(it, contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize()) }
                if (place != null && item.duration > 0) {
                    val done = (place / item.duration).toFloat().coerceIn(0.02f, 1f)
                    Box(Modifier.align(Alignment.BottomStart).fillMaxWidth().height(3.dp).background(androidx.compose.ui.graphics.Color.White.copy(alpha = 0.35f))) {
                        Box(Modifier.fillMaxWidth(done).height(3.dp).background(Palette.Glorp))
                    }
                }
                Text(
                    dvrDuration(item.duration),
                    color = Palette.White,
                    fontSize = 11.sp,
                    modifier = Modifier.align(Alignment.BottomEnd).padding(3.dp)
                        .background(Palette.Black.copy(alpha = 0.75f), RoundedCornerShape(2.dp)).padding(horizontal = 4.dp),
                )
            }
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) {
                Text(
                    buildList {
                        if (showChannel) add(channelName(item.channel))
                        add(replayDay(item))
                        if (item.chapters.isNotEmpty()) add(if (item.chapters.size == 1) "1 chapter" else "${item.chapters.size} chapters")
                    }.joinToString(" · "),
                    color = Palette.TextDim,
                    fontSize = 12.sp,
                )
                Text(
                    item.title,
                    color = Palette.White,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    maxLines = if (expanded) Int.MAX_VALUE else 2,
                    overflow = TextOverflow.Ellipsis,
                )
                item.recording?.let { r ->
                    val days = ((r.expires - now) / 86_400).coerceAtLeast(0)
                    val left = if (days == 1L) "1 day left" else "$days days left"
                    Text(
                        if (item.stream != null) "Kick's copy too · $left" else "On Kick · $left",
                        color = Palette.Glorp,
                        fontSize = 12.sp,
                    )
                }
            }
        }
        val chapters = if (expanded) item.chapters else matched
        if (chapters.isNotEmpty()) {
            Spacer(Modifier.height(6.dp))
            for (c in chapters) {
                Row(Modifier.fillMaxWidth().clickable { onPlay(c.at.toDouble()) }.padding(vertical = 4.dp)) {
                    Text(dvrClock(c.at), color = Palette.Blue, fontSize = 13.sp, modifier = Modifier.width(64.dp))
                    Text(c.title, color = Palette.White, fontSize = 13.sp)
                }
            }
        }
        if (expanded) {
            Row(Modifier.padding(top = 8.dp, bottom = 2.dp)) {
                if (resume != null) {
                    Text("Continue · ${dvrClock(resume.toInt())}", color = Palette.Blue, fontSize = 14.sp, fontWeight = FontWeight.Bold, modifier = Modifier.clickable { onPlay(resume) }.padding(end = 20.dp))
                    Text("From the start", color = Palette.Blue, fontSize = 14.sp, modifier = Modifier.clickable { onPlay(0.0) }.padding(end = 20.dp))
                } else {
                    Text("Play", color = Palette.Blue, fontSize = 14.sp, fontWeight = FontWeight.Bold, modifier = Modifier.clickable { onPlay(0.0) }.padding(end = 24.dp))
                }
                // Chat as it happened is only on the site, until Glorp replays it too.
                Text("On DGG DVR, with chat", color = Palette.Blue, fontSize = 14.sp, modifier = Modifier.clickable { runCatching { uri.openUri(item.link(resume ?: 0.0)) } })
            }
            onForget?.let { forget ->
                Text("Remove from Continue watching", color = Palette.TextDim, fontSize = 13.sp, modifier = Modifier.padding(top = 6.dp).clickable(onClick = forget))
            }
        }
    }
}

private val monthNames = listOf("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")

/** The replay's day, as "2 Dec 2026". */
internal fun replayDay(item: DvrItem): String = item.stream?.date?.let(::dayText) ?: utcDate(item.start * 1000)

/** "2026-12-02" as "2 Dec 2026". */
private fun dayText(date: String): String {
    val p = date.split('-')
    val m = p.getOrNull(1)?.toIntOrNull()
    val d = p.getOrNull(2)?.toIntOrNull()
    if (p.size != 3 || m == null || d == null || m !in 1..12) return date
    return "$d ${monthNames[m - 1]} ${p[0]}"
}

@Composable
private fun Dim(text: String, modifier: Modifier = Modifier) = Text(text, color = Palette.TextDim, fontSize = 12.sp, modifier = modifier)
