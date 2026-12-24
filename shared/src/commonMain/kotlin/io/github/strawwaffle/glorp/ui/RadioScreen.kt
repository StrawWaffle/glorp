package io.github.strawwaffle.glorp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.ui.draw.alpha
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.selectable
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
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.semantics.Role
import kotlinx.coroutines.launch
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import io.github.strawwaffle.glorp.community.Radio
import io.github.strawwaffle.glorp.community.RadioItem
import io.github.strawwaffle.glorp.community.RadioLimit
import io.github.strawwaffle.glorp.community.RadioSnapshot
import io.github.strawwaffle.glorp.community.radioClock
import io.github.strawwaffle.glorp.site.Embed
import kotlin.time.Clock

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
            if (current != null) Text("${radioClock(elapsed(current, now))} / ${radioClock(current.media.durationSeconds)}", color = Palette.TextDim, fontSize = 11.sp)
            (radio.listeners?.count ?: s?.listenerCount)?.let {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    androidx.compose.material3.Icon(GlorpIcons.Headphones, contentDescription = "listening", tint = Palette.TextDim, modifier = Modifier.size(11.dp))
                    Text(" $it", color = Palette.TextDim, fontSize = 11.sp)
                }
            }
        }
        androidx.compose.material3.Icon(
            if (radio.listening) GlorpIcons.Headphones else GlorpIcons.ExpandLess, contentDescription = null, tint = Palette.Glorp,
            modifier = Modifier.padding(start = 8.dp).size(20.dp),
        )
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
@OptIn(ExperimentalLayoutApi::class, androidx.compose.foundation.ExperimentalFoundationApi::class)
@Composable
fun RadioView(radio: Radio, onWatch: (Embed) -> Unit, onSignIn: () -> Unit) {
    val s = radio.snapshot
    val now = stationNow(s)
    var picking by remember { mutableStateOf(false) }
    // Which lists are open (and shown in full): long ones fold, so the rest is a tap away.
    var tab by androidx.compose.runtime.saveable.rememberSaveable { mutableStateOf("next") }
    var nextAll by androidx.compose.runtime.saveable.rememberSaveable { mutableStateOf(false) }
    var mineAll by androidx.compose.runtime.saveable.rememberSaveable { mutableStateOf(false) }
    var mineFolded by androidx.compose.runtime.saveable.rememberSaveable { mutableStateOf(false) }
    var account by remember { mutableStateOf(false) }
    val uri = androidx.compose.ui.platform.LocalUriHandler.current
    var savingTo by remember { mutableStateOf(false) }
    if (savingTo && radio.playlists != null) PlaylistPicker(radio) { savingTo = false }
    var showListeners by remember { mutableStateOf(false) }
    var showRules by remember { mutableStateOf(false) }
    if (showRules && s != null) StationRules(s) { showRules = false }
    var words by remember { mutableStateOf("") }
    var provider by remember { mutableStateOf("all") }
    val keyboard = LocalSoftwareKeyboardController.current
    val station = radio.stations.firstOrNull { it.slug == radio.slug }
    // What played before: asked when the view opens and again as each track ends.
    LaunchedEffect(radio.slug, s?.current?.id) { if (s != null) radio.loadHistory() }

    val list = androidx.compose.foundation.lazy.rememberLazyListState()
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    val searchFocus = remember { androidx.compose.ui.focus.FocusRequester() }
    // "Add": Your queue's tab, scrolled to the tabs (the items before
    // them are counted as the list below makes them), the cursor in search.
    fun toSearch() {
        tab = "mine"
        val before = 3 + (if (s?.stillHereUntil != null) 1 else 0) +
            (if (showListeners && radio.listeners != null) 1 else 0) +
            (if (s != null && s.myNotices.isNotEmpty()) 1 + s.myNotices.size else 0)
        scope.launch {
            list.animateScrollToItem(before)
            if (radio.signedIn != null) runCatching { searchFocus.requestFocus() }
        }
    }

    Column(Modifier.fillMaxSize().background(Palette.Black)) {
        // Above the list, not in it: a refused track is answered while the list is scrolled down to the search.
        radio.message?.let { text ->
            Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp).background(Palette.Navy, RoundedCornerShape(8.dp)).padding(start = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(text, color = Palette.White, fontSize = 13.sp, modifier = Modifier.weight(1f))
                TextButton(onClick = { radio.message = null }) { Text("OK", color = Palette.Blue) }
            }
        }
        LazyColumn(Modifier.fillMaxWidth().weight(1f), state = list) {
            item(key = "head") {
                Row(Modifier.fillMaxWidth().padding(start = 12.dp, end = 4.dp, top = 6.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box {
                        Text(
                            (s?.name ?: station?.name ?: "DGG Radio") + "  ▾",
                            color = Palette.White, fontSize = 14.sp, fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.border(1.dp, RadioLine, RoundedCornerShape(6.dp)).background(Palette.Navy, RoundedCornerShape(6.dp))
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
                        Row(
                            Modifier.clip(RoundedCornerShape(6.dp)).clickable(onClickLabel = "Who's listening") { showListeners = !showListeners }.padding(horizontal = 10.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            androidx.compose.material3.Icon(GlorpIcons.Headphones, contentDescription = null, tint = Palette.Blue, modifier = Modifier.size(16.dp))
                            Text(" $count", color = Palette.Blue, fontSize = 13.sp)
                        }
                    }
                    // Signing in and out, here rather than down a list.
                    val name = radio.signedIn
                    if (name == null) {
                        Row(
                            Modifier.clip(RoundedCornerShape(6.dp)).border(1.dp, RadioLine, RoundedCornerShape(6.dp))
                                .clickable(role = Role.Button, onClick = onSignIn).padding(horizontal = 10.dp, vertical = 7.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            androidx.compose.material3.Icon(GlorpIcons.LogIn, contentDescription = null, tint = Palette.White, modifier = Modifier.size(14.dp))
                            Text(" Sign in", color = Palette.White, fontSize = 13.sp)
                        }
                    } else Box {
                        Text(
                            "$name  ▾", color = Palette.White, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.widthIn(max = 140.dp).clip(RoundedCornerShape(6.dp)).border(1.dp, RadioLine, RoundedCornerShape(6.dp))
                                .clickable(role = Role.DropdownList, onClickLabel = "Your DGG Radio account") { account = true }.padding(horizontal = 10.dp, vertical = 7.dp),
                        )
                        DropdownMenu(account, { account = false }) {
                            Text("Signed in to DGG Radio as $name", fontSize = 12.sp, modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp))
                            DropdownMenuItem(text = { Text("Your profile, and Glorp under Connected sites") }, onClick = {
                                account = false
                                runCatching { uri.openUri(io.github.strawwaffle.glorp.community.RadioApi.SITE + "profile") }
                            })
                            DropdownMenuItem(text = { Text("Sign out") }, onClick = { account = false; radio.signOut() })
                        }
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
                    Section("Now playing", GlorpIcons.RadioTower, Modifier.padding(start = 12.dp, top = 4.dp))
                    Row(Modifier.fillMaxWidth().padding(start = 12.dp, end = 12.dp, top = 4.dp)) {
                        Art(current?.media?.thumbnailUrl, 84)
                        Column(Modifier.weight(1f).padding(start = 12.dp)) {
                            when {
                                s == null && radio.unreachable -> Text("DGG Radio isn't answering. Trying again…", color = Palette.TextDim)
                                s == null -> Text("Loading…", color = Palette.TextDim)
                                !s.onAir -> Text("${s.name} is off air", color = Palette.White, fontWeight = FontWeight.Bold)
                                current == null -> Text("Between tracks", color = Palette.White, fontWeight = FontWeight.Bold)
                                else -> {
                                    Text(current.media.title, color = Palette.White, fontWeight = FontWeight.Bold, fontSize = 15.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                                    if (current.media.artist.isNotBlank()) Text(current.media.artist, color = Palette.TextDim, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(current.requestedBy?.let { "requested by $it" } ?: "requester hidden until the end", color = Palette.TextDim, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Provider(current.media.provider)
                                }
                            }
                        }
                    }
                    if (s != null && current != null) {
                        // How far in, as the site's player shows it: a bar, and the times either end.
                        val at = elapsed(current, now)
                        val length = current.media.durationSeconds.coerceAtLeast(1)
                        Column(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp)) {
                            Box(Modifier.fillMaxWidth().height(4.dp).clip(RoundedCornerShape(2.dp)).background(Palette.NavyLight)) {
                                Box(Modifier.fillMaxWidth((at.toFloat() / length).coerceIn(0f, 1f)).height(4.dp).background(Palette.Glorp))
                            }
                            Row(Modifier.fillMaxWidth().padding(top = 3.dp)) {
                                Text(radioClock(at), color = Palette.TextDim, fontSize = 11.sp, modifier = Modifier.weight(1f))
                                Text("−" + radioClock((current.media.durationSeconds - at).coerceAtLeast(0)), color = Palette.TextDim, fontSize = 11.sp)
                            }
                        }
                        val mine = s.meId != null && current.requestedById == s.meId
                        val canVote = radio.signedIn != null && !mine
                        Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                            VoteButton(true, current.upvotes, current.myVote == 1, canVote) { radio.vote(1) }
                            VoteButton(false, current.downvotes, current.myVote == -1, canVote) { radio.vote(-1) }
                            if (radio.signedIn != null && radio.playlists?.likedId != null) {
                                val p = radio.playlists!!
                                HeartControl(saved = p.likedId in p.memberships, onLike = radio::like, onPick = { savingTo = true })
                            }
                            if (radio.signedIn == null) Text("Sign in to vote", color = Palette.TextDim, fontSize = 12.sp, modifier = Modifier.padding(start = 4.dp))
                            else if (mine) Text("Your request", color = Palette.TextDim, fontSize = 12.sp, modifier = Modifier.padding(start = 4.dp))
                        }
                    }
                }
            }
            item(key = "buttons") {
                Column(Modifier.padding(top = 12.dp)) {
                    // One line: it scrolls sideways rather than wrapping when the screen (or the font) is too narrow.
                    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        // Tracks play through the YouTube and SoundCloud plugins; where they can't run
                        // each track would fall back to the station's page, loaded again every track,
                        // so there's no Listen there.
                        if (radio.listening) Button("Stop", GlorpIcons.Stop, primary = false) { radio.stop() }
                        else if (listenHere) Button("Listen", GlorpIcons.Play, primary = true) { radio.listen(true) }
                        if (s != null) Button("Add", GlorpIcons.Plus, primary = false, onClick = ::toSearch)
                        station?.stream?.let { st -> Button("Watch on ${PlatformIcons.name(st.platform)}", null, primary = false) { radio.stoppedElsewhere(); onWatch(Embed(st.platform, st.id)) } }
                    }
                    Text(
                        if (!listenHere) "Listening here isn't available on this device."
                        else if (!tracksWithPicture) "Listen plays each track here, sound only."
                        else if (radio.soundOnly) "Listen plays each track here, sound only (Settings, Player)." else "Listen plays each track here, with its picture.",
                        color = Palette.TextDim, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                    )
                    if (s != null) RulesLink(s, Modifier.padding(horizontal = 12.dp)) { showRules = true }
                }
            }
            if (showListeners) radio.listeners?.let { l ->
                item(key = "who") {
                    Column(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp)) {
                        Section("Listening", GlorpIcons.Headphones)
                        Text(l.nicks.sorted().joinToString(", ").ifEmpty { "Nobody signed in shows as listening." }, color = Palette.White, fontSize = 13.sp)
                        if (l.watching.isNotEmpty()) {
                            Section("Watching the stream")
                            Text(l.watching.sorted().joinToString(", "), color = Palette.White, fontSize = 13.sp)
                        }
                    }
                }
            }
            if (s != null && s.myNotices.isNotEmpty()) {
                item(key = "noticesHead") { Section("About your tracks", null, Modifier.padding(horizontal = 12.dp)) }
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
            if (s != null) {
                // The three lists as tabs: each starts at its own top; the tabs stay on top while one scrolls.
                stickyHeader(key = "tabs") {
                    RadioTabs(tab, listOf("next" to "Up next · ${s.queue.size}", "mine" to "Your queue" + if (radio.signedIn != null) " · ${s.myQueue.size}" else "", "past" to "Played before")) { tab = it }
                }
                when (tab) {
                    "mine" -> if (radio.signedIn == null) {
                        item(key = "mineSignIn") {
                            Column(Modifier.fillMaxWidth().padding(12.dp)) {
                                Text("Sign in to DGG Radio to add tracks (by search or a link), join the rotation, vote and save tracks to your playlists.", color = Palette.TextDim, fontSize = 13.sp)
                                s.limit?.let { LimitLine(it) }
                                Box(Modifier.padding(top = 10.dp)) { Button("Sign in", GlorpIcons.LogIn, primary = true, onClick = onSignIn) }
                            }
                        }
                    } else {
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
                                    modifier = Modifier.fillMaxWidth().focusRequester(searchFocus),
                                )
                                Row(Modifier.fillMaxWidth().padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                    if (!link) for ((id, label) in listOf("all" to "All", "youtube" to "YouTube", "soundcloud" to "SoundCloud")) {
                                        io.github.strawwaffle.glorp.community.Chip(label, provider == id) { provider = id; if (words.trim().length >= 2) radio.search(words, id) }
                                    }
                                    Box(Modifier.weight(1f))
                                    if (radio.searching) CircularProgressIndicator(color = Palette.Glorp, strokeWidth = 2.dp, modifier = Modifier.size(20.dp))
                                    else TextButton(onClick = ::go, enabled = words.trim().length >= 2) { Text(if (link) "Add" else "Search", color = Palette.Blue) }
                                }
                                s.limit?.let { LimitLine(it) }
                                RulesLink(s) { showRules = true }
                                radio.searchNote?.let { Text(it, color = Palette.TextDim, fontSize = 12.sp) }
                            }
                        }
                        if (radio.results.isNotEmpty()) item(key = "resultsHead") {
                            Row(Modifier.fillMaxWidth().padding(start = 12.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                                Section("Found", null, Modifier.weight(1f))
                                TextButton(onClick = radio::clearResults) { Text("Clear", color = Palette.Blue, fontSize = 13.sp) }
                            }
                        }
                        items(radio.results, key = { "r" + it.url }) { r ->
                            val refusal = s.refusal(r)
                            Row(Modifier.fillMaxWidth().padding(start = 12.dp, end = 4.dp, top = 4.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                                Art(r.thumbnailUrl, 36)
                                Column(Modifier.weight(1f).padding(horizontal = 8.dp)) {
                                    Text(r.title, color = Palette.White, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(listOf(r.artist, radioClock(r.durationSeconds), if (r.provider == "soundcloud") "SoundCloud" else "YouTube").filter { it.isNotBlank() }.joinToString(" · "), color = Palette.TextDim, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Warning(refusal ?: s.limit?.note(r.durationSeconds))
                                }
                                if (r.provider == "soundcloud" || r.youtubeId != null) {
                                    val open = radio.previewing == r.url
                                    IconAction(if (open) GlorpIcons.Stop else GlorpIcons.Play, if (open) "Close the preview of ${r.title}" else "Preview ${r.title}") { radio.preview(r) }
                                }
                                AddButton(refusal == null) { radio.add(r.url) }
                            }
                        }
                        // Your queue folds to one line, so search and its results stay in reach.
                        if (s.myQueue.isNotEmpty()) item(key = "mineFold") {
                            Row(
                                Modifier.fillMaxWidth().heightIn(min = 44.dp)
                                    .clickable(role = Role.Button, onClickLabel = if (mineFolded) "Show your queue" else "Hide your queue") { mineFolded = !mineFolded }
                                    .padding(start = 12.dp, end = 12.dp, top = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Section("Your queue · ${s.myQueue.size}", null, Modifier.weight(1f))
                                androidx.compose.material3.Icon(
                                    GlorpIcons.ChevronDown, contentDescription = null, tint = Palette.TextDim,
                                    modifier = Modifier.size(16.dp).graphicsLayer { rotationZ = if (mineFolded) 0f else 180f },
                                )
                            }
                        }
                        item(key = "mineHead") {
                            Row(Modifier.fillMaxWidth().padding(start = 12.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                                Text(
                                    when {
                                        s.myQueue.isEmpty() -> "Nothing waiting. Search above to add a track."
                                        !s.inQueue -> "Join the rotation for your tracks to play."
                                        else -> "You're in the rotation."
                                    },
                                    color = Palette.TextDim, fontSize = 12.sp, modifier = Modifier.weight(1f),
                                )
                                if (s.myQueue.isNotEmpty() || s.inQueue) TextButton(onClick = { radio.seat(!s.inQueue) }) {
                                    Text(if (s.inQueue) "Leave the rotation" else "Join the rotation", color = Palette.Blue, fontSize = 13.sp)
                                }
                            }
                        }
                        if (!mineFolded) items(s.myQueue.take(if (mineAll) Int.MAX_VALUE else SHOWN), key = { "m" + it.id }) { item ->
                            Track(item, null, s.limit) {
                                if (item != s.myQueue.first()) IconAction(GlorpIcons.ToTop, "To the top") { radio.toTop(item.id) }
                                IconAction(GlorpIcons.Trash, "Take back") { radio.withdraw(item.id) }
                            }
                        }
                        if (!mineFolded && s.myQueue.size > SHOWN) item(key = "mineAll") { ShowAll(s.myQueue.size, mineAll) { mineAll = !mineAll } }
                    }
                    "past" -> {
                        if (radio.history.isEmpty()) item(key = "pastNone") { Text("Loading what played…", color = Palette.TextDim, fontSize = 12.sp, modifier = Modifier.padding(12.dp)) }
                        items(radio.history, key = { "h" + it.id }) { item ->
                            val at = item.startedAt?.let { io.github.strawwaffle.glorp.community.stamp(it, local = true).substring(11, 16) }
                            Track(item, listOfNotNull(at, "${item.upvotes} up, ${item.downvotes} down").joinToString(" · ")) {
                                if (radio.signedIn != null && item.media.url.isNotBlank()) AddButton(s.limit?.refuses(item.media.durationSeconds) != true) { radio.add(item.media.url) }
                            }
                        }
                        if (radio.historyMore) item(key = "pastMore") {
                            Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                                TextButton(onClick = { radio.loadHistory(more = true) }) { Text("Older", color = Palette.Blue) }
                            }
                        }
                    }
                    else -> {
                        if (s.queue.isEmpty()) item(key = "nextNone") { Text("Nobody has a track waiting.", color = Palette.TextDim, fontSize = 12.sp, modifier = Modifier.padding(12.dp)) }
                        items(s.queue.take(if (nextAll) Int.MAX_VALUE else SHOWN), key = { "q" + it.id }) { item -> Track(item, if (item.away) "away" else null, s.limit) {} }
                        if (s.queue.size > SHOWN) item(key = "nextAll") { ShowAll(s.queue.size, nextAll) { nextAll = !nextAll } }
                    }
                }
            }
        }
    }
}

@Composable
private fun Track(item: RadioItem, mark: String?, limit: RadioLimit? = null, actions: @Composable () -> Unit) {
    Row(Modifier.fillMaxWidth().heightIn(min = 44.dp).padding(start = 12.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Art(item.media.thumbnailUrl, 30)
        Column(Modifier.weight(1f).padding(horizontal = 8.dp)) {
            Text(listOf(item.media.title, item.media.artist).filter { it.isNotBlank() }.joinToString(" · "), color = Palette.White, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(listOfNotNull(item.requestedBy, radioClock(item.media.durationSeconds), mark).joinToString(" · "), color = Palette.TextDim, fontSize = 11.sp)
            Warning(limit?.note(item.media.durationSeconds))
        }
        actions()
    }
}

/** How long the station's tracks may be, where they're added. */
@Composable
private fun LimitLine(limit: RadioLimit) {
    Text(limit.text, color = Palette.TextDim, fontSize = 12.sp, modifier = Modifier.padding(top = 4.dp))
}

/** Under a track: why the station refuses it, or holds it back. */
@Composable
private fun Warning(text: String?) {
    if (text != null) Text(text, color = Palette.Orange, fontSize = 11.sp)
}

/** Add, off for a track the station would refuse. */
@Composable
private fun AddButton(fits: Boolean, onAdd: () -> Unit) {
    TextButton(onClick = onAdd, enabled = fits) { Text("Add", color = if (fits) Palette.Blue else Palette.TextDim) }
}

/** Opens [StationRules]; nothing for a station with neither rules nor a description. */
@Composable
private fun RulesLink(s: RadioSnapshot, modifier: Modifier = Modifier, onOpen: () -> Unit) {
    if (s.rules.isEmpty() && s.description.isEmpty()) return
    TextButton(onClick = onOpen, modifier = modifier, contentPadding = androidx.compose.foundation.layout.PaddingValues(0.dp)) {
        Text(if (s.rules.isEmpty()) "About ${s.name}" else "Station rules · ${s.rules.size}", color = Palette.Blue, fontSize = 13.sp)
    }
}

/** What the station says about itself, how long tracks may be, and its rules, as its page lists them. */
@Composable
private fun StationRules(s: RadioSnapshot, onClose: () -> Unit) {
    androidx.compose.material3.AlertDialog(
        onDismissRequest = onClose,
        title = { Text(s.name) },
        text = {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (s.rules.isNotEmpty()) item { Text("Rules", fontWeight = FontWeight.Bold, fontSize = 15.sp) }
                items(s.rules.size) { i ->
                    val rule = s.rules[i]
                    Column {
                        Text("${i + 1}. ${rule.name}", fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                        rule.from?.let { Text("from $it", fontSize = 12.sp, color = Palette.TextDim) }
                        if (rule.description.isNotEmpty()) Text(rule.description, fontSize = 13.sp)
                    }
                }
                item { Text("About this station", fontWeight = FontWeight.Bold, fontSize = 15.sp) }
                items(s.description.split(Regex("\\n\\s*\\n")).filter { it.isNotBlank() }) { Text(it.trim(), fontSize = 13.sp) }
                s.limit?.let { item { Text(it.text, fontSize = 13.sp) } }
            }
        },
        confirmButton = { TextButton(onClick = onClose) { Text("Done") } },
    )
}

// DGG Radio's own colours for what they mean (its site's tokens): an active like, an active dislike, the lines.
private val Success = androidx.compose.ui.graphics.Color(0xFF1FD8A4)
private val SuccessBg = androidx.compose.ui.graphics.Color(0xFF0F2E22)
private val SuccessLine = androidx.compose.ui.graphics.Color(0xFF1B5745)
private val Danger = androidx.compose.ui.graphics.Color(0xFFFF9592)
private val DangerBg = androidx.compose.ui.graphics.Color(0xFF3B1219)
private val DangerLine = androidx.compose.ui.graphics.Color(0xFF72232D)
private val RadioLine = androidx.compose.ui.graphics.Color(0xFF43484E)

@Composable
private fun Section(text: String, icon: androidx.compose.ui.graphics.vector.ImageVector? = null, modifier: Modifier = Modifier) {
    Row(modifier.padding(top = 6.dp, bottom = 2.dp), verticalAlignment = Alignment.CenterVertically) {
        if (icon != null) androidx.compose.material3.Icon(icon, contentDescription = null, tint = Palette.TextDim, modifier = Modifier.size(14.dp).padding(end = 2.dp))
        Text((if (icon != null) " " else "") + text, color = Palette.TextDim, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
    }
}

/** YouTube or SoundCloud, in its own colour, as the site labels a track. */
@Composable
private fun Provider(provider: String) {
    val (name, colour) = if (provider == "soundcloud") "SoundCloud" to androidx.compose.ui.graphics.Color(0xFFFF6A21) else "YouTube" to androidx.compose.ui.graphics.Color(0xFFFF4057)
    Text(name, color = colour, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 2.dp))
}

/** The site's vote button: a thumb and its count; filled and green (or red) when it's yours. */
@Composable
private fun VoteButton(up: Boolean, count: Int, on: Boolean, enabled: Boolean, onClick: () -> Unit) {
    val (ink, bg, line) = when {
        on && up -> Triple(Success, SuccessBg, SuccessLine)
        on -> Triple(Danger, DangerBg, DangerLine)
        else -> Triple(Palette.White, Palette.Navy, RadioLine)
    }
    Row(
        Modifier.height(34.dp).clip(RoundedCornerShape(6.dp)).border(1.dp, line, RoundedCornerShape(6.dp)).background(bg)
            .then(if (enabled) Modifier.clickable(role = Role.Button, onClickLabel = if (up) "Like" else "Dislike", onClick = onClick) else Modifier)
            .padding(horizontal = 10.dp)
            .then(if (enabled) Modifier else Modifier.alpha(0.5f)),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        val icon = if (up) (if (on) GlorpIcons.ThumbsUpFilled else GlorpIcons.ThumbsUp) else (if (on) GlorpIcons.ThumbsDownFilled else GlorpIcons.ThumbsDown)
        androidx.compose.material3.Icon(icon, contentDescription = null, tint = ink, modifier = Modifier.size(16.dp))
        Text(" $count", color = ink, fontSize = 13.sp)
    }
}

/**
 * The heart and its chevron, one control as on the site: the heart saves to
 * Liked (filled once there); the chevron, or holding the heart, picks a playlist.
 */
@OptIn(androidx.compose.foundation.ExperimentalFoundationApi::class)
@Composable
private fun HeartControl(saved: Boolean, onLike: () -> Unit, onPick: () -> Unit) {
    val ink = if (saved) Danger else Palette.White
    val line = if (saved) DangerLine else RadioLine
    Row(Modifier.height(34.dp).clip(RoundedCornerShape(6.dp)).border(1.dp, line, RoundedCornerShape(6.dp)), verticalAlignment = Alignment.CenterVertically) {
        Box(
            Modifier.fillMaxHeight().background(if (saved) DangerBg else Palette.Navy)
                .combinedClickable(role = Role.Button, onClickLabel = if (saved) "Take out of Liked" else "Save to Liked", onLongClickLabel = "Pick a playlist", onLongClick = onPick, onClick = onLike)
                .padding(horizontal = 9.dp),
            contentAlignment = Alignment.Center,
        ) { androidx.compose.material3.Icon(if (saved) GlorpIcons.HeartFilled else GlorpIcons.Heart, contentDescription = null, tint = ink, modifier = Modifier.size(16.dp)) }
        Box(Modifier.width(1.dp).fillMaxHeight().background(line))
        Box(
            Modifier.fillMaxHeight().background(Palette.Navy).clickable(role = Role.Button, onClickLabel = "Pick a playlist", onClick = onPick).padding(horizontal = 6.dp),
            contentAlignment = Alignment.Center,
        ) { androidx.compose.material3.Icon(GlorpIcons.ChevronDown, contentDescription = null, tint = Palette.White, modifier = Modifier.size(14.dp)) }
    }
}

/** Which playlists the track on air is in: tap one to save or take it out, or make a new one with it. */
@Composable
private fun PlaylistPicker(radio: Radio, onClose: () -> Unit) {
    val p = radio.playlists ?: return
    var name by remember { mutableStateOf("") }
    androidx.compose.material3.AlertDialog(
        onDismissRequest = onClose,
        title = { Text("Save to a playlist") },
        text = {
            Column {
                for ((id, label) in p.all) {
                    val inIt = id in p.memberships
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = 44.dp).clip(RoundedCornerShape(6.dp)).clickable { radio.saveIn(id) }.padding(horizontal = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        androidx.compose.material3.Icon(
                            if (id == p.likedId) (if (inIt) GlorpIcons.HeartFilled else GlorpIcons.Heart) else GlorpIcons.ListMusic,
                            contentDescription = null, tint = if (inIt) Danger else Palette.TextDim, modifier = Modifier.size(18.dp),
                        )
                        Text(label, fontSize = 14.sp, modifier = Modifier.weight(1f).padding(start = 10.dp))
                        if (inIt) androidx.compose.material3.Icon(GlorpIcons.Check, contentDescription = "In it", tint = Success, modifier = Modifier.size(18.dp))
                    }
                }
                Row(Modifier.fillMaxWidth().padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(name, { name = it.take(80) }, singleLine = true, label = { Text("New playlist") }, modifier = Modifier.weight(1f))
                    IconAction(GlorpIcons.Plus, "Make it, with this track", enabled = name.isNotBlank()) { radio.newPlaylist(name); name = "" }
                }
            }
        },
        confirmButton = { TextButton(onClick = onClose) { Text("Done") } },
    )
}

@Composable
private fun IconAction(icon: androidx.compose.ui.graphics.vector.ImageVector, label: String, enabled: Boolean = true, onClick: () -> Unit) {
    Box(
        Modifier.size(44.dp).clip(RoundedCornerShape(6.dp)).clickable(enabled = enabled, role = Role.Button, onClickLabel = label, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) { androidx.compose.material3.Icon(icon, contentDescription = label, tint = if (enabled) Palette.Blue else Palette.TextDim, modifier = Modifier.size(18.dp)) }
}

@Composable
private fun Button(label: String, icon: androidx.compose.ui.graphics.vector.ImageVector?, primary: Boolean, onClick: () -> Unit) {
    val ink = if (primary) androidx.compose.ui.graphics.Color.White else Palette.White
    Row(
        Modifier.height(40.dp).clip(RoundedCornerShape(6.dp))
            .then(if (primary) Modifier.background(androidx.compose.ui.graphics.Color(0xFF0090FF)) else Modifier.border(1.dp, RadioLine, RoundedCornerShape(6.dp)).background(Palette.Navy))
            .clickable(role = Role.Button, onClick = onClick).padding(horizontal = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (icon != null) androidx.compose.material3.Icon(icon, contentDescription = null, tint = ink, modifier = Modifier.size(15.dp).padding(end = 1.dp))
        Text((if (icon != null) "  " else "") + label, color = ink, fontSize = 13.sp, fontWeight = if (primary) FontWeight.Bold else FontWeight.Normal)
    }
}

private const val SHOWN = 10

@Composable
private fun ShowAll(count: Int, all: Boolean, onToggle: () -> Unit) {
    Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
        TextButton(onClick = onToggle) { Text(if (all) "Show the first $SHOWN" else "Show all $count", color = Palette.Blue) }
    }
}

/** The three lists' tabs, as the Mentions window's: the picked one underlined. */
@Composable
private fun RadioTabs(tab: String, tabs: List<Pair<String, String>>, onPick: (String) -> Unit) {
    Row(Modifier.fillMaxWidth().background(Palette.Black)) {
        for ((id, label) in tabs) {
            val picked = id == tab
            Column(
                Modifier.weight(1f).heightIn(min = 44.dp).selectable(selected = picked, role = Role.Tab) { onPick(id) },
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(
                    label, color = if (picked) Palette.White else Palette.TextDim, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    fontWeight = if (picked) FontWeight.SemiBold else FontWeight.Normal, modifier = Modifier.padding(top = 12.dp, bottom = 8.dp, start = 4.dp, end = 4.dp),
                )
                Box(Modifier.fillMaxWidth().height(2.dp).background(if (picked) Palette.Glorp else Palette.Navy))
            }
        }
    }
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
            Text(if (io.github.strawwaffle.glorp.video.RadioTracks.isPreview(embed)) "Preview · sound only" else "DGG Radio · sound only", color = androidx.compose.ui.graphics.Color(0xFFB4B8C0), fontSize = 11.sp)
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
    // Where the player has no DASH (iOS), YouTube tracks are sound only anyway.
    if (tracksWithPicture) SwitchRow(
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

/** Whether Listen can play the station's tracks here: through the Grayjay plugins, which run where their signatures are checked. */
private val listenHere: Boolean get() = io.github.strawwaffle.glorp.grayjay.pluginSignaturesChecked

/**
 * Whether a YouTube track can play with its picture: YouTube sends picture
 * and sound apart, which only a DASH player puts together (not AVPlayer, so
 * not on iOS, where tracks are sound only).
 */
private val tracksWithPicture: Boolean get() = io.github.strawwaffle.glorp.video.Playable.Format.Dash in nativeFormats
