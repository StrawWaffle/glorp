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
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.SolidColor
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
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.strawwaffle.glorp.ui.Palette
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlin.time.Clock

/**
 * Destiny's past streams from DGG DVR: newest first, searchable by title and
 * chapter. For now a stream or chapter opens on the DVR's site; playing it
 * here with its chat comes next. Fetches only while open.
 */
@Composable
fun DvrScreen(env: CommunityEnv) {
    var streams by remember { mutableStateOf<List<DvrStream>?>(null) }
    var recordings by remember { mutableStateOf<List<KickRecording>>(emptyList()) }
    var failed by remember { mutableStateOf(false) }
    var attempt by remember { mutableStateOf(0) }
    var query by remember { mutableStateOf("") }
    val open = remember { mutableStateListOf<String>() }

    LaunchedEffect(env.http, attempt) {
        failed = false
        val api = DvrApi(env.http)
        runCatching {
            coroutineScope {
                // Kick's list only adds a note to recent streams: without it the list still shows.
                val kick = async { runCatching { api.recordings() }.getOrDefault(emptyList()) }
                streams = api.streams()
                recordings = kick.await()
            }
        }.onFailure { failed = true }
    }

    var searched by remember { mutableStateOf("") }
    LaunchedEffect(query) {
        if (query.trim() == searched) return@LaunchedEffect
        delay(400)
        searched = query.trim()
    }
    val all = streams
    val shown = remember(all, searched) { all?.let { searchStreams(it, searched) } }
    val listState = rememberLazyListState()
    LaunchedEffect(searched) { listState.scrollToItem(0) }
    val now = Clock.System.now().epochSeconds

    Column(Modifier.fillMaxSize().background(Palette.Black)) {
        Header(all?.size)
        SearchField(query, onChange = { query = it }, onSearch = { searched = query.trim() })
        LazyColumn(state = listState, modifier = Modifier.fillMaxSize()) {
            when {
                failed -> item {
                    Column(Modifier.fillMaxWidth().padding(16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Dim("Couldn't load the streams.")
                        Text("Try again", color = Palette.Blue, fontSize = 14.sp, modifier = Modifier.clickable { attempt++ }.padding(8.dp))
                    }
                }
                shown == null -> item { Dim("Loading streams…", Modifier.fillMaxWidth().padding(16.dp)) }
                shown.isEmpty() -> item { Dim("No stream or chapter matches.", Modifier.fillMaxWidth().padding(16.dp)) }
                else -> items(shown, key = { it.first.id }) { (stream, matched) ->
                    StreamCard(
                        stream = stream,
                        kick = remember(stream, recordings) { kickCopy(stream, recordings, now) },
                        matched = matched,
                        expanded = stream.id in open,
                        onToggle = { if (stream.id in open) open.remove(stream.id) else open.add(stream.id) },
                        now = now,
                    )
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
        Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp)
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

/**
 * A stream: its day, length and title; a tap shows its chapters. While
 * searching, the chapters that matched show at once.
 */
@Composable
private fun StreamCard(
    stream: DvrStream,
    kick: KickRecording?,
    matched: List<DvrChapter>,
    expanded: Boolean,
    onToggle: () -> Unit,
    now: Long,
) {
    val uri = LocalUriHandler.current
    fun watch(t: Double) { runCatching { uri.openUri(dvrWatchLink(stream, t)) } }
    Column(
        Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp)
            .background(Palette.Navy, RoundedCornerShape(6.dp))
            .clickable(onClick = onToggle).padding(12.dp),
    ) {
        Text(
            buildList {
                add(dayText(stream.date))
                add(dvrDuration(stream.duration))
                if (stream.chapters.isNotEmpty()) add(if (stream.chapters.size == 1) "1 chapter" else "${stream.chapters.size} chapters")
            }.joinToString(" · "),
            color = Palette.TextDim,
            fontSize = 12.sp,
        )
        Spacer(Modifier.height(2.dp))
        Text(stream.shortTitle, color = Palette.White, fontSize = 15.sp, fontWeight = FontWeight.Bold)
        if (kick != null) {
            val days = ((kick.expires - now) / 86_400).coerceAtLeast(0)
            Text(
                "Kick's copy too, for ${if (days == 1L) "1 more day" else "$days more days"}",
                color = Palette.Glorp,
                fontSize = 12.sp,
                modifier = Modifier.padding(top = 2.dp),
            )
        }
        val chapters = if (expanded) stream.chapters else matched
        if (chapters.isNotEmpty()) {
            Spacer(Modifier.height(6.dp))
            for (c in chapters) {
                Row(Modifier.fillMaxWidth().clickable { watch(c.at.toDouble()) }.padding(vertical = 4.dp)) {
                    Text(dvrClock(c.at), color = Palette.Blue, fontSize = 13.sp, modifier = Modifier.width(64.dp))
                    Text(c.title, color = Palette.White, fontSize = 13.sp)
                }
            }
        }
        if (expanded) {
            Text(
                "Watch on DGG DVR",
                color = Palette.Blue,
                fontSize = 14.sp,
                modifier = Modifier.clickable { watch(0.0) }.padding(top = 8.dp, bottom = 2.dp),
            )
        }
    }
}

private val monthNames = listOf("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")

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
