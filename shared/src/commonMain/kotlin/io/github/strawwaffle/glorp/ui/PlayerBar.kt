package io.github.strawwaffle.glorp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.strawwaffle.glorp.chat.OtherStreams
import io.github.strawwaffle.glorp.site.Embed
import io.github.strawwaffle.glorp.video.LinkersStream
import androidx.compose.runtime.produceState
import io.github.strawwaffle.glorp.site.LiveState
import io.github.strawwaffle.glorp.site.EmbedListing
import io.github.strawwaffle.glorp.notify.BigscreenOptions
import io.github.strawwaffle.glorp.notify.Channel
import io.github.strawwaffle.glorp.notify.ChannelLookup
import io.github.strawwaffle.glorp.notify.Reach
import io.github.strawwaffle.glorp.notify.followablePlatforms
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.runtime.LaunchedEffect
import kotlin.math.roundToInt
import io.github.strawwaffle.glorp.chat.LocalOptions
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Slider
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.heightIn

/** The narrowest the bar leaves what's playing (the button for what chat is watching) before it gathers buttons. */
private val MIN_TITLE = 160.dp

/**
 * The bar between the player and chat, there with the player hidden too: the
 * menu, what's playing (tap for what chat is watching), whispers, full
 * screen, and hiding or showing the player. Icons with 48 dp targets.
 *
 * Sideways it also has chat over or beside the video, cinema mode and a web
 * player's lock. Where that leaves what's playing narrower than [MIN_TITLE]
 * (a phone, chat at its usual width), those and hiding the player go into
 * one "More" button in the chevron's place.
 */
@Composable
fun PlayerBar(
    embed: Embed?,
    live: LiveState,
    /** Whether something other than what bigscreen shows was picked. */
    picked: Boolean,
    playerShown: Boolean,
    menuOpen: Boolean,
    /** Null when signed out: no whispers button. */
    unreadWhispers: Int?,
    /** A newer Glorp to install: a dot on the menu button, where the update is offered. */
    updateReady: Boolean = false,
    /** A notice waits in the menu. */
    noticeUnread: Boolean = false,
    onMenu: () -> Unit,
    onPick: (Embed?) -> Unit,
    onTogglePlayer: () -> Unit,
    onFullscreen: () -> Unit,
    onWhispers: () -> Unit,
    /** What chat from people watching another stream does; set from the list too. */
    otherStreams: OtherStreams = OtherStreams.Show,
    onOtherStreams: (OtherStreams) -> Unit = {},
    /** Following and muting from the list (long-press); null where there are no notifications. */
    follows: BigscreenFollows? = null,
    /** The live stream Linkers features, asked when the list opens; null leaves it out. */
    linkersFeatured: (suspend () -> LinkersStream.Info?)? = null,
    /** Rules for one stream's chatters (hide, highlight, only), by `platform/id`, set from the list (long-press). */
    streamRules: Map<String, String> = emptyMap(),
    onStreamRule: (String, String?) -> Unit = { _, _ -> },
) {
    var listOpen by remember { mutableStateOf(false) }
    var replayOpen by remember { mutableStateOf(false) }
    val replays = io.github.strawwaffle.glorp.community.DvrReplays
    val replay = embed?.takeIf { it.platform == replays.PLATFORM }?.let { replays.item(it.id) }
    // Sideways only: chat beside the video or over it, cinema mode, a web player's lock.
    val sideways = LocalSideways.current?.takeIf { embed != null && playerShown }
    // A web player's lock; the app's own player has it in its controls.
    val webLock = if (sideways != null) LocalPlayerLock.current?.takeIf { !it.ownControls } else null
    // Sideways, the bar takes the height of chat's input beside it: kept as the least height.
    BoxWithConstraints(propagateMinConstraints = true) {
    val buttons = 2 + (if (unreadWhispers != null) 1 else 0) + (if (embed != null && playerShown) 1 else 0)
    val extras = if (sideways == null) 0 else 2 + (if (webLock != null) 1 else 0)
    val logo = if (embed != null) 26.dp else 0.dp
    val gathered = sideways != null && maxWidth - logo - 48.dp * (buttons + extras) < MIN_TITLE
    Row(
        // At least 48 dp; sideways, as tall as chat's input beside it.
        Modifier.fillMaxWidth().heightIn(min = 48.dp).background(Palette.Bar),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box {
            BarIcon(
                if (menuOpen) GlorpIcons.Close else GlorpIcons.Menu,
                if (menuOpen) "Back to chat" else if (updateReady) "Menu, an update is ready" else if (noticeUnread) "Menu, a notice to read" else "Menu",
                onMenu,
            )
            if ((updateReady || noticeUnread) && !menuOpen) {
                // The theme's attention colour, ringed in the bar's text colour so it shows on every bar.
                Box(Modifier.align(Alignment.TopEnd).offset(x = (-10).dp, y = 10.dp).size(10.dp).background(Palette.OnBar, CircleShape).padding(1.5.dp).background(Palette.Orange, CircleShape))
            }
        }
        if (embed != null) PlatformIcon(embed.platform, 18.dp, Modifier.padding(end = 8.dp), on = Palette.Bar)
        Column(
            Modifier.weight(1f).heightIn(min = 48.dp).clickable(onClickLabel = if (replay != null) "The replay's chapters" else "What chat is watching") {
                if (replay != null) replayOpen = true else listOpen = true
            },
            verticalArrangement = Arrangement.Center,
        ) {
            Text(
                embed?.let { label(it, live) } ?: "Nothing on",
                color = Palette.OnBar,
                fontSize = 13.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                replay?.let { replayNote(it) }
                    ?: "Only you hear this".takeIf { io.github.strawwaffle.glorp.video.RadioTracks.isPreview(embed) }
                    ?: io.github.strawwaffle.glorp.video.RadioTracks.itemOf(embed)?.let { item -> item.requestedBy?.let { "Requested by $it · listening here" } ?: "Listening here" }
                    ?: barNote(picked, if (embed == null) OtherStreams.Show else otherStreams),
                color = Palette.OnBar,
                fontSize = 11.sp,
                maxLines = 1,
            )
        }
        if (unreadWhispers != null) Badged(unreadWhispers) { BarIcon(GlorpIcons.Mail, "Whispers", onWhispers) }
        if (sideways != null && !gathered) {
            if (sideways.overVideo) OverlayMenu(sideways)
            else BarIcon(GlorpIcons.ChatOver, "Chat over the video") { sideways.setOverVideo(true) }
            BarIcon(GlorpIcons.Cinema, "Cinema mode: hide this bar and chat's input") { sideways.setCinema(true) }
            webLock?.let { lock -> BarIcon(GlorpIcons.Lock, "Lock the player", lock::lock) }
        }
        if (embed != null && playerShown) BarIcon(GlorpIcons.Fullscreen, "Full screen", onFullscreen)
        if (sideways != null && gathered) MoreMenu(sideways, webLock, onTogglePlayer)
        else BarIcon(if (playerShown) GlorpIcons.ExpandLess else GlorpIcons.ExpandMore, if (playerShown) "Hide the player" else "Show the player", onTogglePlayer)
    }
    }
    if (replayOpen && replay != null && embed != null) {
        ReplaySheet(
            replay,
            embed,
            onPick = { replayOpen = false; onPick(it) },
            onWhatChat = { replayOpen = false; listOpen = true },
            onDismiss = { replayOpen = false },
        )
    }
    if (listOpen) {
        EmbedList(live, picked, otherStreams, onOtherStreams, follows, linkersFeatured, streamRules, onStreamRule, onPick = { listOpen = false; onPick(it) }, onDismiss = { listOpen = false })
    }
}

@Composable
private fun BarIcon(icon: ImageVector, label: String, onClick: () -> Unit) {
    // Aerith's bar: each button on a round tile of its own.
    val tile = Palette.BarTile
    Box(Modifier.size(48.dp).clickable(onClickLabel = label, onClick = onClick), contentAlignment = Alignment.Center) {
        if (tile != null) Box(Modifier.size(36.dp).background(tile, RoundedCornerShape(10.dp)))
        Icon(icon, contentDescription = label, tint = if (tile != null) Palette.OnBarTile else Palette.OnBar, modifier = Modifier.size(22.dp))
    }
}

/** A count over the corner of [content], when there is one. */
@Composable
private fun Badged(count: Int, content: @Composable () -> Unit) {
    Box {
        content()
        if (count > 0) {
            Text(
                if (count > 99) "99+" else "$count",
                color = Palette.Black,
                fontSize = 10.sp,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.align(Alignment.TopEnd).offset(x = (-4).dp, y = 6.dp)
                    .widthIn(min = 16.dp).background(Palette.Orange, CircleShape).padding(horizontal = 4.dp),
            )
        }
    }
}

/**
 * Chat over the video: how see-through its background is, from clear to
 * dark, changed as the slider moves, and the way back to chat beside it.
 */
@Composable
private fun OverlayMenu(sideways: SidewaysChat) {
    var open by remember { mutableStateOf(false) }
    Box {
        BarIcon(GlorpIcons.ChatOver, "Chat over the video: background and layout") { open = true }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }, modifier = Modifier.background(Palette.Navy)) {
            ShadeSlider(sideways)
            HorizontalDivider(color = Palette.NavyLight)
            DropdownMenuItem(
                text = { Text("Chat beside the video", color = Palette.White) },
                onClick = { open = false; sideways.setOverVideo(false) },
            )
        }
    }
}

/**
 * A narrow bar's less-used buttons, in one menu: hiding the player, chat over
 * or beside the video (and over it, how dark behind chat), cinema mode, and a
 * web player's lock.
 */
@Composable
private fun MoreMenu(sideways: SidewaysChat, lock: PlayerLock?, onHidePlayer: () -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box {
        BarIcon(GlorpIcons.More, "More: hide the player, chat over the video, cinema mode") { open = true }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }, modifier = Modifier.background(Palette.Navy)) {
            @Composable
            fun Item(icon: ImageVector, label: String, onClick: () -> Unit) = DropdownMenuItem(
                text = { Text(label, color = Palette.White) },
                leadingIcon = { Icon(icon, contentDescription = null, tint = Palette.White, modifier = Modifier.size(22.dp)) },
                onClick = { open = false; onClick() },
            )
            Item(GlorpIcons.ExpandLess, "Hide the player", onHidePlayer)
            if (sideways.overVideo) {
                Item(GlorpIcons.ChatBeside, "Chat beside the video") { sideways.setOverVideo(false) }
                ShadeSlider(sideways)
            } else {
                Item(GlorpIcons.ChatOver, "Chat over the video") { sideways.setOverVideo(true) }
            }
            Item(GlorpIcons.Cinema, "Cinema mode") { sideways.setCinema(true) }
            lock?.let { Item(GlorpIcons.Lock, "Lock the player", it::lock) }
        }
    }
}

/** How see-through chat's background is over the video, from clear to dark, changed as the slider moves. */
@Composable
private fun ShadeSlider(sideways: SidewaysChat) {
    Text(
        "Behind chat: " + if (sideways.shade <= 0.01f) "clear" else "${(sideways.shade * 100).roundToInt()}% dark",
        color = Palette.TextDim,
        fontSize = 12.sp,
        modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp),
    )
    Slider(
        value = sideways.shade,
        onValueChange = sideways.setShade,
        valueRange = 0f..LocalOptions.MAX_OVERLAY_SHADE,
        colors = SliderDefaults.colors(thumbColor = Palette.Glorp, activeTrackColor = Palette.Glorp),
        modifier = Modifier.width(220.dp).padding(horizontal = 16.dp),
    )
}

/** What chat is watching, in a sheet: Destiny's streams, then the embeds by viewers. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun EmbedList(
    live: LiveState,
    picked: Boolean,
    otherStreams: OtherStreams,
    onOtherStreams: (OtherStreams) -> Unit,
    follows: BigscreenFollows?,
    linkersFeatured: (suspend () -> LinkersStream.Info?)?,
    streamRules: Map<String, String>,
    onStreamRule: (String, String?) -> Unit,
    onPick: (Embed?) -> Unit,
    onDismiss: () -> Unit,
) {
    // Not on destiny.gg's lists: looked up once while the sheet is open.
    val featured by produceState<LinkersStream.Info?>(null) { value = linkersFeatured?.invoke() }
    // Bumped when a follow or mute changes, to redraw the marks.
    var version by remember { mutableStateOf(0) }
    GlorpSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(), containerColor = Palette.Navy) {
        Text(
            "What chat is watching",
            color = Palette.White,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
        )
        Choices(
            "Chat from people watching another stream",
            null,
            OtherStreams.entries,
            otherStreams,
            label = { it.label },
            onPick = onOtherStreams,
        )
        val streams = live.liveStreams
        // Each embed once: the rows are keyed by it, and the list comes straight from the site.
        val embeds = live.embeds.filter { !live.isBanned(it.embed) }.distinctBy { it.embed.key }
        LazyColumn(Modifier.navigationBarsPadding()) {
            if (picked) item { Entry("Follow bigscreen", "Back to what destiny.gg shows", null) { onPick(null) } }
            items(streams, key = { "d:" + it.embed.key }) { stream ->
                Entry("Destiny on ${PlatformIcons.name(stream.embed.platform)}", stream.title, null, stream.embed.platform) { onPick(stream.embed) }
            }
            items(embeds, key = { "e:" + it.embed.key }) { listing ->
                EmbedEntry(listing, follows, version, streamRules, onStreamRule, onChanged = { version++; follows?.onChanged?.invoke() }) { onPick(listing.embed) }
            }
            featured?.let { stream ->
                item(key = "linkers") {
                    Entry(stream.name, "Featured on Linkers" + (stream.title?.let { ": $it" } ?: ""), stream.viewers, LinkersStream.PLATFORM) {
                        onPick(Embed(LinkersStream.PLATFORM, stream.slug))
                    }
                }
            }
            if (streams.isEmpty() && embeds.isEmpty() && featured == null) {
                item { Text("Nothing right now.", color = Palette.TextDim, modifier = Modifier.padding(16.dp)) }
            }
        }
    }
}

private fun replayNote(item: io.github.strawwaffle.glorp.community.DvrItem): String =
    // The title is the line above; a tap opens the chapters (or the way back), as on any stream.
    "Replay · " + io.github.strawwaffle.glorp.community.replayDay(item)

/**
 * A replay's sheet, from the bar: its chapters (the one playing marked; a
 * tap moves the player there), the DVR's page with chat at this moment, and
 * the way back to what chat is watching.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ReplaySheet(
    item: io.github.strawwaffle.glorp.community.DvrItem,
    embed: Embed,
    onPick: (Embed?) -> Unit,
    onWhatChat: () -> Unit,
    onDismiss: () -> Unit,
) {
    val replays = io.github.strawwaffle.glorp.community.DvrReplays
    val uri = androidx.compose.ui.platform.LocalUriHandler.current
    // Where the player is in the replay, read once a second while the sheet is open.
    val at by produceState<Double?>(null, item) {
        while (true) {
            value = replays.nowPlaying()?.takeIf { it.first === item }?.second
            kotlinx.coroutines.delay(1000)
        }
    }
    val current = at?.let { t -> item.chapters.lastOrNull { it.at <= t } }
    fun go(t: Double) {
        val playing = replays.player?.first == replays.playerKey(embed)
        if (playing) { replays.seek(t); onDismiss() } else onPick(replays.embed(item, t))
    }
    GlorpSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(), containerColor = Palette.Navy) {
        Column(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
            Text(item.title, color = Palette.White, fontWeight = FontWeight.Bold, fontSize = 15.sp)
            Text(
                listOf(
                    if (item.channel == "destiny") "Destiny" else item.channel,
                    io.github.strawwaffle.glorp.community.replayDay(item),
                    io.github.strawwaffle.glorp.community.dvrDuration(item.duration),
                ).joinToString(" · "),
                color = Palette.TextDim,
                fontSize = 12.sp,
            )
        }
        LazyColumn(Modifier.navigationBarsPadding()) {
            item { Entry("On DGG DVR, with chat", "Chat as it happened, in the browser", null) { runCatching { uri.openUri(item.link(at ?: 0.0)) } } }
            item { Entry("What chat is watching", "Destiny's streams and the embeds", null, onClick = onWhatChat) }
            item { Entry("Follow bigscreen", "Back to what destiny.gg shows", null) { onPick(null) } }
            if (item.chapters.isNotEmpty()) {
                item { HorizontalDivider(color = Palette.NavyLight) }
                items(item.chapters, key = { "c:${it.at}" }) { c ->
                    val on = c == current
                    Row(
                        Modifier.fillMaxWidth().background(if (on) Palette.NavyLight else Palette.Navy)
                            .clickable { go(c.at.toDouble()) }.padding(horizontal = 16.dp, vertical = 10.dp),
                    ) {
                        Text(io.github.strawwaffle.glorp.community.dvrClock(c.at), color = Palette.Blue, fontSize = 13.sp, modifier = Modifier.width(64.dp))
                        Text(c.title, color = Palette.White, fontSize = 13.sp, fontWeight = if (on) FontWeight.Bold else FontWeight.Normal)
                    }
                }
            }
        }
    }
}

/** The bar's second line, short enough for a phone held upright. */
private fun barNote(picked: Boolean, otherStreams: OtherStreams): String {
    val others = when (otherStreams) {
        OtherStreams.Show -> null
        OtherStreams.Dim -> "dimmed"
        OtherStreams.Hide -> "hidden"
    }
    return when {
        picked && others != null -> "Picked from chat · others $others"
        others != null -> "Other streams' chat $others"
        picked -> "Picked from chat · tap for more"
        else -> "Tap for what chat is watching"
    }
}

/** What the embeds list needs to follow and mute: the lists, who a video is from, and a word when they change. */
class BigscreenFollows(val options: BigscreenOptions, val lookup: ChannelLookup, val onChanged: () -> Unit)

/**
 * One embed on the list. Long-press: notify about it (on the list, top 3,
 * #1) or mute it. A YouTube video is followed by its channel, looked up
 * when the menu opens if it isn't known yet.
 */
@Composable
private fun EmbedEntry(
    listing: EmbedListing, follows: BigscreenFollows?, version: Int,
    streamRules: Map<String, String>, onStreamRule: (String, String?) -> Unit,
    onChanged: () -> Unit, onPick: () -> Unit,
) {
    var menu by remember { mutableStateOf(false) }
    var channel by remember(listing.embed.key) { mutableStateOf(follows?.lookup?.cached(listing.embed, listing)) }
    val embedKey = listing.embed.key.lowercase()
    val key = channel?.key ?: embedKey
    val options = follows?.options
    val followed = remember(version, key) { options?.followOf(key) }
    val muted = remember(version, key) { options != null && (options.isMuted(key) || options.isMuted(embedKey)) }
    // This stream's chat rule, kept by the key the userscript uses (any case).
    val ruleKey = streamRules.keys.firstOrNull { it.equals(embedKey, ignoreCase = true) } ?: listing.embed.key
    val rule = streamRules[ruleKey]
    val ruleMark = when {
        rule == "hide" -> "\u2298"
        rule == "only" -> "\u25C9"
        rule?.startsWith("highlight:") == true -> "\u25CF"
        else -> null
    }
    val mark = listOfNotNull(ruleMark, when {
        muted -> "\uD83D\uDD15 muted"
        followed != null -> "\uD83D\uDD14" + when (followed.reach) { Reach.Listed -> ""; Reach.Top3 -> " top 3"; Reach.First -> " #1" }
        else -> null
    }).joinToString(" ").ifEmpty { null }
    Box {
        Entry(
            listing.displayName ?: listing.embed.key, listing.title ?: listing.embed.key, listing.watchers, listing.embed.platform,
            mark = mark,
            onLongClick = { menu = true },
            onClick = onPick,
        )
        if (menu) {
            val followable = listing.embed.platform.lowercase() in followablePlatforms
            if (followable && channel == null && follows != null) LaunchedEffect(listing.embed.key) { channel = follows.lookup.channelOf(listing.embed, listing) }
            val name = channel?.name ?: listing.displayName ?: listing.embed.id
            val target = channel ?: Channel(embedKey, name)
            fun done() { menu = false; onChanged() }
            DropdownMenu(expanded = true, onDismissRequest = { menu = false }, modifier = Modifier.background(Palette.Navy)) {
                // Chat from people watching it: hidden, highlighted (in a colour) or the only chat shown.
                Text("Chat from people watching ${listing.displayName ?: listing.embed.id}", color = Palette.TextDim, fontSize = 12.sp,
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp))
                val lit = rule?.takeIf { it.startsWith("highlight:") }?.removePrefix("highlight:")
                DropdownMenuItem(text = { Text((if (rule == "hide") "\u2713 " else "") + "Hide their chat", color = Palette.White) },
                    onClick = { onStreamRule(ruleKey, if (rule == "hide") null else "hide"); menu = false })
                DropdownMenuItem(text = { Text((if (lit != null) "\u2713 " else "") + "Highlight their chat", color = Palette.White) },
                    onClick = { onStreamRule(ruleKey, if (lit != null) null else "highlight:" + LOOK_SWATCHES[(ruleKey.hashCode() and 0x7fffffff) % LOOK_SWATCHES.size]); menu = false })
                Row(Modifier.padding(start = 16.dp, end = 16.dp, bottom = 6.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    for (hex in LOOK_SWATCHES) Swatch(hex, hex.equals(lit, ignoreCase = true)) { onStreamRule(ruleKey, "highlight:$hex"); menu = false }
                }
                DropdownMenuItem(text = { Text((if (rule == "only") "\u2713 " else "") + "Only their chat", color = Palette.White) },
                    onClick = { onStreamRule(ruleKey, if (rule == "only") null else "only"); menu = false })
                if (options != null && follows != null) {
                HorizontalDivider(color = Palette.NavyLight)
                Text(
                    if (followable) "Notify me about $name" else "Notifications for $name",
                    color = Palette.TextDim, fontSize = 12.sp,
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp),
                )
                when {
                    followable && channel == null -> Text("Finding the channel\u2026", color = Palette.TextDim, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp))
                    followable -> {
                        for (reach in Reach.entries) {
                            DropdownMenuItem(
                                text = { Text((if (followed?.reach == reach) "\u2713 " else "") + reach.menu, color = Palette.White) },
                                onClick = { options.follow(target, reach); done() },
                            )
                        }
                        if (followed != null) DropdownMenuItem(text = { Text("Stop following", color = Palette.White) }, onClick = { options.unfollow(key); done() })
                    }
                }
                HorizontalDivider(color = Palette.NavyLight)
                DropdownMenuItem(
                    text = { Text(if (muted) "Unmute" else "Mute it (never notify)", color = Palette.Orange) },
                    onClick = {
                        if (muted) { options.unmute(key); options.unmute(embedKey) } else options.mute(target)
                        done()
                    },
                )
                }
            }
        }
    }
}
