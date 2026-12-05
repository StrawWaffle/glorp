package io.github.strawwaffle.glorp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import io.github.strawwaffle.glorp.community.Radio
import io.github.strawwaffle.glorp.community.RadioItem
import io.github.strawwaffle.glorp.community.RadioSnapshot
import io.github.strawwaffle.glorp.site.Embed
import kotlin.time.Clock

/** m:ss */
private fun clock(seconds: Int): String = "${seconds / 60}:${(seconds % 60).toString().padStart(2, '0')}"

/** The station's clock now, ticking once a second while shown. */
@Composable
private fun stationNow(s: RadioSnapshot?): Long {
    var now by remember { mutableLongStateOf(Clock.System.now().toEpochMilliseconds()) }
    LaunchedEffect(Unit) {
        while (true) {
            kotlinx.coroutines.delay(1_000)
            now = Clock.System.now().toEpochMilliseconds()
        }
    }
    return now + (s?.clockOffsetMs ?: 0)
}

private fun elapsed(item: RadioItem, now: Long): Int =
    item.startedAt?.let { ((now - it) / 1000).toInt().coerceIn(0, item.media.durationSeconds) } ?: 0

/**
 * The radio's line under the player bar: the track on air, who asked for it,
 * how far in, how many listen. A tap opens the radio in chat's place.
 */
@Composable
fun RadioLine(radio: Radio, onOpen: () -> Unit) {
    val s = radio.snapshot
    val current = s?.current
    val now = stationNow(s)
    Row(
        Modifier.fillMaxWidth().background(Palette.Navy).clickable(onClickLabel = "Open DGG Radio", onClick = onOpen)
            .padding(horizontal = 10.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Art(current?.media?.thumbnailUrl, 34)
        Column(Modifier.weight(1f).padding(horizontal = 8.dp)) {
            Text(
                when {
                    s == null -> "DGG Radio"
                    !s.onAir -> "${s.name} is off air"
                    current == null -> "${s.name}: nothing playing"
                    else -> listOf(current.media.title, current.media.artist).filter { it.isNotBlank() }.joinToString(" · ")
                },
                color = Palette.White, fontWeight = FontWeight.SemiBold, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
            )
            Text(
                current?.requestedBy?.let { "requested by $it" } ?: s?.name ?: "Loading…",
                color = Palette.TextDim, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
            )
            if (current != null && current.media.durationSeconds > 0) {
                val part = elapsed(current, now).toFloat() / current.media.durationSeconds
                Box(Modifier.padding(top = 4.dp).fillMaxWidth().height(2.dp).background(Palette.NavyLight, RoundedCornerShape(2.dp))) {
                    Box(Modifier.fillMaxWidth(part.coerceIn(0f, 1f)).height(2.dp).background(Palette.Glorp, RoundedCornerShape(2.dp)))
                }
            }
        }
        Column(horizontalAlignment = Alignment.End) {
            if (current != null) Text("${clock(elapsed(current, now))} / ${clock(current.media.durationSeconds)}", color = Palette.TextDim, fontSize = 11.sp)
            (radio.listeners?.count ?: s?.listenerCount)?.let { Text("$it listening", color = Palette.TextDim, fontSize = 11.sp) }
        }
        Text(if (radio.listening) " ♪ ▲" else " ▲", color = Palette.Glorp, fontSize = 14.sp, modifier = Modifier.padding(start = 6.dp))
    }
}

@Composable
private fun Art(url: String?, size: Int) {
    val shape = RoundedCornerShape(if (size > 40) 8.dp else 6.dp)
    if (url != null) AsyncImage(url, contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.size(size.dp).clip(shape).background(Palette.NavyLight))
    else Box(Modifier.size(size.dp).clip(shape).background(Palette.NavyLight), contentAlignment = Alignment.Center) { Text("♪", color = Palette.Glorp, fontSize = (size / 2).sp) }
}

/**
 * DGG Radio in chat's place: the station, the track (votes and the heart once
 * signed in), listening here or on the station's stream, who's on, up next,
 * and signed in, the listener's queue and adding to it.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun RadioView(radio: Radio, onWatch: (Embed) -> Unit, onSignIn: () -> Unit) {
    val s = radio.snapshot
    val now = stationNow(s)
    var picking by remember { mutableStateOf(false) }
    var showListeners by remember { mutableStateOf(false) }
    var words by remember { mutableStateOf("") }
    var provider by remember { mutableStateOf("all") }
    val keyboard = LocalSoftwareKeyboardController.current
    val station = radio.stations.firstOrNull { it.slug == radio.slug }
    // What played before: asked when the view opens and again as each track ends.
    LaunchedEffect(radio.slug, s?.current?.id) { if (s != null) radio.loadHistory() }

    LazyColumn(Modifier.fillMaxSize().background(Palette.Black)) {
        item(key = "head") {
            Row(Modifier.fillMaxWidth().padding(start = 12.dp, end = 4.dp, top = 6.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                Box {
                    Text(
                        (s?.name ?: station?.name ?: "DGG Radio") + "  ▾",
                        color = Palette.White, fontSize = 14.sp, fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.background(Palette.Navy, RoundedCornerShape(8.dp))
                            .clickable(role = Role.DropdownList) { radio.loadStations(); picking = true }
                            .padding(horizontal = 10.dp, vertical = 8.dp),
                    )
                    DropdownMenu(picking, { picking = false }) {
                        for (st in radio.stations) DropdownMenuItem(
                            text = {
                                Column {
                                    Text(st.name, fontWeight = if (st.slug == radio.slug) FontWeight.Bold else FontWeight.Normal)
                                    Text(listOfNotNull("${st.listenerCount} listening", st.nowPlaying).joinToString(" · "), fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                }
                            },
                            onClick = { picking = false; radio.pick(st.slug) },
                        )
                    }
                }
                Box(Modifier.weight(1f))
                (radio.listeners?.count ?: s?.listenerCount)?.let { count ->
                    TextButton(onClick = { showListeners = !showListeners }) { Text("$count listening", color = Palette.Blue, fontSize = 13.sp) }
                }
            }
        }
        radio.message?.let { text ->
            item(key = "message") {
                Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp).background(Palette.Navy, RoundedCornerShape(8.dp)).padding(start = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(text, color = Palette.White, fontSize = 13.sp, modifier = Modifier.weight(1f))
                    TextButton(onClick = { radio.message = null }) { Text("OK", color = Palette.Blue) }
                }
            }
        }
        s?.stillHereUntil?.let { until ->
            item(key = "still") {
                val left = ((until - now) / 1000).toInt()
                Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp).background(Palette.Orange.copy(alpha = 0.18f), RoundedCornerShape(8.dp)).padding(start = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        if (left > 0) "It's almost your turn. Want to keep your spot? ${left}s" else "Your turn is being passed over. Keep your spot?",
                        color = Palette.White, fontSize = 13.sp, modifier = Modifier.weight(1f),
                    )
                    TextButton(onClick = radio::stillHere) { Text("Keep my spot", color = Palette.Glorp, fontWeight = FontWeight.Bold) }
                }
            }
        }
        item(key = "now") {
            Column {
            val current = s?.current
            Section("Now playing", Modifier.padding(start = 12.dp, top = 4.dp))
            Row(Modifier.fillMaxWidth().padding(start = 12.dp, end = 12.dp, top = 4.dp, bottom = 12.dp)) {
                Art(current?.media?.thumbnailUrl, 84)
                Column(Modifier.weight(1f).padding(start = 12.dp)) {
                    when {
                        s == null && radio.unreachable -> Text("DGG Radio isn't answering. Trying again…", color = Palette.TextDim)
                        s == null -> Text("Loading…", color = Palette.TextDim)
                        !s.onAir -> Text("${s.name} is off air", color = Palette.White, fontWeight = FontWeight.Bold)
                        current == null -> Text("Nothing playing", color = Palette.White, fontWeight = FontWeight.Bold)
                        else -> {
                            Text(current.media.title, color = Palette.White, fontWeight = FontWeight.Bold, fontSize = 15.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            Text(
                                listOfNotNull(current.media.artist.takeIf { it.isNotBlank() }, current.requestedBy?.let { "requested by $it" }).joinToString(" · "),
                                color = Palette.TextDim, fontSize = 12.sp, maxLines = 2, overflow = TextOverflow.Ellipsis,
                            )
                            Text("${clock(elapsed(current, now))} / ${clock(current.media.durationSeconds)} · ${if (current.media.provider == "soundcloud") "SoundCloud" else "YouTube"}", color = Palette.TextDim, fontSize = 12.sp)
                            Row(Modifier.padding(top = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                                val mine = s.meId != null && current.requestedById == s.meId
                                val canVote = radio.signedIn != null && !mine
                                Vote("▲ ${current.upvotes}", current.myVote == 1, canVote) { radio.vote(1) }
                                Vote("▼ ${current.downvotes}", current.myVote == -1, canVote) { radio.vote(-1) }
                                val liked = radio.playlists?.let { p -> p.likedId != null && p.likedId in p.memberships } == true
                                if (radio.signedIn != null && radio.playlists?.likedId != null) Vote(if (liked) "♥ Liked" else "♡ Like", liked, true) { radio.like() }
                            }
                        }
                    }
                }
            }
                    }
        }
        item(key = "buttons") {
            Column {
            FlowRow(Modifier.fillMaxWidth().padding(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(if (radio.listening) "Stop listening" else "Listen", primary = !radio.listening) { radio.listen(!radio.listening) }
                station?.stream?.let { st -> Button("Watch on ${PlatformIcons.name(st.platform)}", primary = false) { radio.stoppedElsewhere(); onWatch(Embed(st.platform, st.id)) } }
                if (radio.signedIn == null) Button("Sign in to vote and queue", primary = false, onClick = onSignIn)
            }
            Text(
                if (io.github.strawwaffle.glorp.video.RadioTracks.audioOnly) "Listen plays each track's sound only (Settings, Player, to see the picture)." else "Listen plays each track with its picture.",
                color = Palette.TextDim, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
            )
                    }
        }
        if (showListeners) radio.listeners?.let { l ->
            item(key = "who") {
                Column(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp)) {
                    Section("Listening")
                    Text(l.nicks.sorted().joinToString(", ").ifEmpty { "Nobody signed in shows as listening." }, color = Palette.White, fontSize = 13.sp)
                    if (l.watching.isNotEmpty()) {
                        Section("Watching the stream")
                        Text(l.watching.sorted().joinToString(", "), color = Palette.White, fontSize = 13.sp)
                    }
                }
            }
        }
        if (s != null && s.myNotices.isNotEmpty()) {
            item(key = "noticesHead") { Section("About your tracks", Modifier.padding(horizontal = 12.dp)) }
            items(s.myNotices, key = { "n" + it.queueItemId }) { n ->
                Row(Modifier.fillMaxWidth().padding(start = 12.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(n.title, color = Palette.White, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(n.message, color = Palette.TextDim, fontSize = 12.sp)
                    }
                    TextButton(onClick = { radio.dismiss(n.queueItemId) }) { Text("OK", color = Palette.Blue) }
                }
            }
        }
        if (s != null && radio.signedIn != null) {
            item(key = "mineHead") {
            Column {
                Row(Modifier.fillMaxWidth().padding(start = 12.dp, end = 4.dp, top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Section("Your queue", Modifier.weight(1f))
                    if (s.myQueue.isNotEmpty() || s.inQueue) TextButton(onClick = { radio.seat(!s.inQueue) }) {
                        Text(if (s.inQueue) "Leave the rotation" else "Join the rotation", color = Palette.Blue, fontSize = 13.sp)
                    }
                }
                if (s.myQueue.isEmpty()) Text("Nothing waiting. Search below to add a track.", color = Palette.TextDim, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 12.dp))
                else if (!s.inQueue) Text("Join the rotation for your tracks to play.", color = Palette.TextDim, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 12.dp))
                        }
        }
            items(s.myQueue, key = { "m" + it.id }) { item ->
                Track(item, null) {
                    if (item != s.myQueue.first()) TextButton(onClick = { radio.moveUp(item.id) }) { Text("↑", color = Palette.Blue) }
                    TextButton(onClick = { radio.withdraw(item.id) }) { Text("✕", color = Palette.Blue) }
                }
            }
            item(key = "search") {
                Column(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 6.dp)) {
                    val link = words.trim().startsWith("https://")
                    fun go() {
                        keyboard?.hide()
                        if (link) { radio.add(words.trim()); words = "" } else radio.search(words, provider)
                    }
                    OutlinedTextField(
                        words, { words = it }, singleLine = true,
                        label = { Text("Search, or paste a YouTube or SoundCloud link") },
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                        keyboardActions = KeyboardActions(onSearch = { go() }),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Row(Modifier.fillMaxWidth().padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                        if (!link) for ((id, label) in listOf("all" to "All", "youtube" to "YouTube", "soundcloud" to "SoundCloud")) {
                            io.github.strawwaffle.glorp.community.Chip(label, provider == id) { provider = id; if (words.trim().length >= 2) radio.search(words, id) }
                        }
                        Box(Modifier.weight(1f))
                        if (radio.searching) CircularProgressIndicator(color = Palette.Glorp, strokeWidth = 2.dp, modifier = Modifier.size(20.dp))
                        else TextButton(onClick = ::go, enabled = words.trim().length >= 2) { Text(if (link) "Add" else "Search", color = Palette.Blue) }
                    }
                    radio.searchNote?.let { Text(it, color = Palette.TextDim, fontSize = 12.sp) }
                }
            }
            items(radio.results, key = { "r" + it.url }) { r ->
                Row(Modifier.fillMaxWidth().padding(start = 12.dp, end = 4.dp, top = 4.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    Art(r.thumbnailUrl, 36)
                    Column(Modifier.weight(1f).padding(horizontal = 8.dp)) {
                        Text(r.title, color = Palette.White, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(listOf(r.artist, clock(r.durationSeconds), if (r.provider == "soundcloud") "SoundCloud" else "YouTube").filter { it.isNotBlank() }.joinToString(" · "), color = Palette.TextDim, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                    TextButton(onClick = { radio.add(r.url) }) { Text("Add", color = Palette.Blue) }
                }
            }
        }
        if (s != null) {
            item(key = "nextHead") { Section("Up next", Modifier.padding(start = 12.dp, top = 10.dp)) }
            if (s.queue.isEmpty()) item(key = "nextNone") { Text("Nobody has a track waiting.", color = Palette.TextDim, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 12.dp)) }
            items(s.queue, key = { "q" + it.id }) { item -> Track(item, if (item.away) "away" else null) {} }
        }
        if (s != null && radio.history.isNotEmpty()) {
            item(key = "pastHead") { Section("Played before", Modifier.padding(start = 12.dp, top = 10.dp)) }
            items(radio.history, key = { "h" + it.id }) { item ->
                val at = item.startedAt?.let { io.github.strawwaffle.glorp.community.stamp(it, local = true).substring(11, 16) }
                Track(item, listOfNotNull(at, "▲ ${item.upvotes} ▼ ${item.downvotes}").joinToString(" · ")) {
                    if (radio.signedIn != null && item.media.url.isNotBlank()) TextButton(onClick = { radio.add(item.media.url) }) { Text("Add", color = Palette.Blue) }
                }
            }
            if (radio.historyMore) item(key = "pastMore") {
                Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                    TextButton(onClick = { radio.loadHistory(more = true) }) { Text("Older", color = Palette.Blue) }
                }
            }
        }
        if (radio.signedIn != null) item(key = "signout") {
            Row(Modifier.fillMaxWidth().padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Signed in to DGG Radio as ${radio.signedIn}", color = Palette.TextDim, fontSize = 12.sp, modifier = Modifier.weight(1f))
                TextButton(onClick = radio::signOut) { Text("Sign out", color = Palette.Blue, fontSize = 13.sp) }
            }
        }
    }
}

@Composable
private fun Track(item: RadioItem, mark: String?, actions: @Composable () -> Unit) {
    Row(Modifier.fillMaxWidth().heightIn(min = 44.dp).padding(start = 12.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Art(item.media.thumbnailUrl, 30)
        Column(Modifier.weight(1f).padding(horizontal = 8.dp)) {
            Text(listOf(item.media.title, item.media.artist).filter { it.isNotBlank() }.joinToString(" · "), color = Palette.White, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(listOfNotNull(item.requestedBy, clock(item.media.durationSeconds), mark).joinToString(" · "), color = Palette.TextDim, fontSize = 11.sp)
        }
        actions()
    }
}

@Composable
private fun Section(text: String, modifier: Modifier = Modifier) {
    Text(text, color = Palette.TextDim, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, modifier = modifier.padding(top = 6.dp, bottom = 2.dp))
}

@Composable
private fun Vote(label: String, on: Boolean, enabled: Boolean, onClick: () -> Unit) {
    Text(
        label,
        color = if (on) Palette.Glorp else if (enabled) Palette.White else Palette.TextDim,
        fontSize = 13.sp, fontWeight = if (on) FontWeight.Bold else FontWeight.Normal,
        modifier = Modifier.padding(end = 6.dp).clip(RoundedCornerShape(6.dp))
            .then(if (enabled) Modifier.clickable(onClick = onClick) else Modifier)
            .padding(horizontal = 8.dp, vertical = 6.dp),
    )
}

@Composable
private fun Button(label: String, primary: Boolean, onClick: () -> Unit) {
    Text(
        label,
        color = if (primary) Palette.OnAction else Palette.White,
        fontSize = 13.sp, fontWeight = if (primary) FontWeight.Bold else FontWeight.Normal,
        modifier = Modifier.clip(RoundedCornerShape(8.dp)).background(if (primary) Palette.Glorp else Palette.Navy)
            .clickable(role = Role.Button, onClick = onClick).padding(horizontal = 14.dp, vertical = 9.dp),
    )
}

/** Over the player while a radio track plays as sound only: its artwork and name. */
@Composable
fun RadioArtwork(embed: Embed, modifier: Modifier) {
    val item = io.github.strawwaffle.glorp.video.RadioTracks.itemOf(embed) ?: return
    Row(modifier.background(androidx.compose.ui.graphics.Color.Black).padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
        Art(item.media.thumbnailUrl, 96)
        Column(Modifier.padding(start = 14.dp).width(220.dp)) {
            Text(item.media.title, color = androidx.compose.ui.graphics.Color.White, fontWeight = FontWeight.Bold, fontSize = 15.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(listOfNotNull(item.media.artist.takeIf { it.isNotBlank() }, item.requestedBy?.let { "requested by $it" }).joinToString(" · "), color = androidx.compose.ui.graphics.Color(0xFFB4B8C0), fontSize = 12.sp, maxLines = 2)
            Text("DGG Radio · sound only", color = androidx.compose.ui.graphics.Color(0xFFB4B8C0), fontSize = 11.sp)
        }
    }
}

/** Settings, Player: DGG Radio's own, and the data saver. */
@Composable
internal fun RadioSettings(radio: Radio) {
    SwitchRow(
        "Data saver on mobile data",
        "On mobile data, streams open in standard definition, and DGG Radio doesn't look up the next track ahead. A quality you pick by hand still wins",
        radio.dataSaver,
        radio::dataSaver,
    )
    SwitchRow(
        "DGG Radio: sound only",
        "Listen plays each track's sound without its picture: about 1 MB a minute instead of many. SoundCloud tracks are sound only either way. From the next track",
        radio.soundOnly,
        radio::soundOnly,
    )
    Choices(
        "DGG Radio's line under the player",
        "What's on, who asked for it and how many listen; tap it to open the radio",
        listOf("auto", "always", "off"),
        radio.line,
        label = { when (it) { "auto" -> "While it plays"; "always" -> "Always"; else -> "Never" } },
        onPick = radio::line,
    )
    SwitchRow(
        "Mark DGG Radio listeners in chat",
        "A ♪ after the names of people listening to the station or watching its stream, while the radio's line shows",
        radio.marks,
        radio::marks,
    )
}
