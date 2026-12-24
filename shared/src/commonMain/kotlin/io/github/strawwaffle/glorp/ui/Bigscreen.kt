package io.github.strawwaffle.glorp.ui

import androidx.compose.runtime.LaunchedEffect
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.foundation.Image
import io.github.strawwaffle.glorp.resources.Res
import io.github.strawwaffle.glorp.resources.glorp_sleeping
import org.jetbrains.compose.resources.painterResource
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import io.github.strawwaffle.glorp.site.Embed
import io.github.strawwaffle.glorp.site.LiveState
import io.github.strawwaffle.glorp.video.Playable
import io.github.strawwaffle.glorp.video.Resolution
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.produceState

/**
 * The player above chat: what was picked, or what bigscreen would show. The
 * bar under it ([PlayerBar]) picks.
 */
@Composable
fun Bigscreen(
    embed: Embed?,
    playerUrl: String?,
    origin: String,
    live: LiveState,
    resolve: suspend (Embed) -> Resolution,
    /** What bigscreen shows, offered with a Play button instead of playing (the player setting). */
    offered: Embed? = null,
    /** What bigscreen shows now, when something else was picked: offered as a switch. */
    switchTo: Embed? = null,
    onPlay: (Embed) -> Unit = {},
) {
    val pip = LocalPictureInPicture.current
    val fullscreen = LocalFullscreen.current
    val videoOnly = pip.active || fullscreen.active
    // Video sits on black in every theme; with nothing playing (offline, a
    // note) the area takes the theme's own background.
    val fullBlack = videoOnly
    Column(
        Modifier.fillMaxWidth().then(if (fullBlack) Modifier.background(Color.Black) else Modifier),
        horizontalAlignment = LocalVideoAlign.current,
    ) {
        Box(
            // 16:9 in what's left: the full width upright, as wide as fits
            // beside chat when sideways, or as tall as fits under chat laid
            // over a screen wider than 16:9 (so not the full width there).
            (if (videoOnly) Modifier.fillMaxSize() else Modifier.weight(1f, fill = false).aspectRatio(16f / 9f))
                .onGloballyPositioned { if (!pip.active) pip.setVideoBounds(it.boundsInWindow()) },
            contentAlignment = Alignment.Center,
        ) {
            when {
                embed == null && offered != null -> Offered(offered, live) { onPlay(offered) }
                embed == null -> Offline(live)
                embed.let(live::isBanned) -> Note("This embed is banned on the site.")
                playerUrl == null -> Note("${PlatformIcons.name(embed.platform)} can't be embedded.")
                else -> Player(embed, playerUrl, origin, resolve)
            }
            if (switchTo != null && !videoOnly) {
                var dismissed by remember(switchTo) { mutableStateOf(false) }
                if (!dismissed) SwitchChip(switchTo, live, Modifier.align(Alignment.TopCenter).padding(8.dp), { onPlay(switchTo) }) { dismissed = true }
            }
            val lock = LocalPlayerLock.current
            // Full screen, a player without Glorp's controls (a web player, iOS's
            // AVKit, whose own full-screen button opens a second full screen of
            // its own) has nowhere else for the lock and the way out: tiles in
            // the corner. Locked, there's no way out but unlocking.
            if (embed != null && fullscreen.active && !pip.active && lock?.ownControls != true && lock?.locked != true) {
                Column(Modifier.align(Alignment.TopStart).padding(12.dp), verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(12.dp)) {
                    if (lock != null) LockTile(lock)
                    CornerTile(GlorpIcons.FullscreenExit, "Exit full screen") { fullscreen.set(false) }
                }
            }
            if (lock != null && embed != null) {
                // Over the web view or the native player alike: nothing under it sees a touch.
                LockShield(lock, Modifier.matchParentSize())
            }
        }
    }
}

@Composable
private fun Offline(live: LiveState) {
    // Until the site says, nothing is known: not "offline".
    if (!live.known) {
        // A spinner for a few seconds, then still words: no endless animation with no network.
        var waited by remember { mutableStateOf(false) }
        LaunchedEffect(Unit) { kotlinx.coroutines.delay(8_000); waited = true }
        if (!waited) CircularProgressIndicator(color = Palette.Glorp, strokeWidth = 2.dp, modifier = Modifier.size(28.dp))
        else Note("Waiting for destiny.gg to say what's live…")
        return
    }
    val last = live.streams.firstOrNull { it.title != null }
    Column(Modifier.padding(16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        // Glorp, asleep while there's nothing to watch.
        Image(
            painterResource(Res.drawable.glorp_sleeping),
            contentDescription = "Glorp, asleep",
            modifier = Modifier.size(96.dp).padding(bottom = 8.dp),
        )
        Text("No signal", color = Palette.Glorp, fontWeight = FontWeight.Bold, fontSize = 16.sp)
        Text(
            if (last != null) "Destiny is offline. Last stream: ${last.title}" else "Destiny is offline.",
            color = VideoText,
            fontSize = 13.sp,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

/**
 * The app's own player where the embed can be resolved to a stream, the
 * platform's web player where it can't.
 */
@Composable
private fun Player(embed: Embed, playerUrl: String, origin: String, resolve: suspend (Embed) -> Resolution) {
    // Bumped when the player gives up on the stream, to look it up again:
    // a fresh address, or the news that it ended.
    var lookups by remember(embed) { mutableIntStateOf(0) }
    // Each result with the embed it's for: picking another embed must not
    // leave the last one playing while (or after) the new one is looked up.
    val looked by produceState<Pair<Embed, Resolution>?>(null, embed, lookups) {
        val found = resolve(embed)
        val before = value?.takeIf { it.first == embed }?.second
        // A failed lookup while this stream was playing natively (no network,
        // say) keeps the player, which tries again, instead of swapping in
        // the web player.
        value = embed to (if (found == Resolution.Web && before is Resolution.Native) before else found)
    }
    when (val found = looked?.takeIf { it.first == embed }?.second) {
        null -> CircularProgressIndicator(color = Palette.Glorp)
        // A stream the platform's player can't play (DASH on iOS) goes to the web player.
        is Resolution.Native -> if (found.playable.format !in nativeFormats) EmbedPlayer(playerUrl, origin, Modifier.fillMaxSize().background(Color.Black))
        else {
            NativePlayer(found.playable, Modifier.fillMaxSize().background(Color.Black), reload = { lookups++ })
            // A DGG Radio track as sound only: its artwork and name where the picture would be.
            val radioItem = io.github.strawwaffle.glorp.video.RadioTracks.itemOf(embed)
            // Without DASH (iOS) every track is sound only.
            if (radioItem != null && (io.github.strawwaffle.glorp.video.RadioTracks.audioOnly || radioItem.media.provider == "soundcloud" || Playable.Format.Dash !in nativeFormats)) {
                RadioArtwork(embed, Modifier.fillMaxSize())
            }
        }
        is Resolution.Offline -> Note("${found.name} is offline.")
        Resolution.Web -> EmbedPlayer(playerUrl, origin, Modifier.fillMaxSize().background(Color.Black))
    }
}

/** Text in the video area when nothing plays, on the theme's background (black in full screen). */
private val VideoText: Color @Composable get() = if (LocalFullscreen.current.active || LocalPictureInPicture.current.active) Color(0xFFB4B8C0) else Palette.TextDim

/** What's live or hosted, with a Play button: nothing loads until it's pressed. */
@Composable
private fun Offered(embed: Embed, live: LiveState, onPlay: () -> Unit) {
    val stream = live.streams.firstOrNull { it.embed == embed }
    Column(Modifier.padding(16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Text(
            if (stream != null) "Destiny is live on ${PlatformIcons.name(embed.platform)}" else "Destiny is hosting ${hostName(embed, live)}",
            color = Palette.Glorp, fontWeight = FontWeight.Bold, fontSize = 16.sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
        )
        val title = stream?.title ?: live.embeds.firstOrNull { it.embed.key.equals(embed.key, ignoreCase = true) }?.title
        title?.let { Text(it, color = VideoText, fontSize = 13.sp, maxLines = 2, overflow = TextOverflow.Ellipsis) }
        TextButton(onClick = onPlay, modifier = Modifier.padding(top = 4.dp)) {
            Text("▶  Play", color = Palette.Glorp, fontWeight = FontWeight.Bold, fontSize = 15.sp)
        }
    }
}

/** Over a stream that was picked: what bigscreen shows now, to switch to, or dismiss. */
@Composable
private fun SwitchChip(embed: Embed, live: LiveState, modifier: Modifier, onSwitch: () -> Unit, onDismiss: () -> Unit) {
    val what = if (live.streams.any { it.embed == embed }) "Destiny is live" else "Hosting ${hostName(embed, live)}"
    Row(
        modifier.background(Color.Black.copy(alpha = 0.75f), RoundedCornerShape(16.dp)).padding(start = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(what, color = Color.White, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
        TextButton(onClick = onSwitch) { Text("Switch", color = Palette.Glorp, fontWeight = FontWeight.Bold, fontSize = 13.sp) }
        TextButton(onClick = onDismiss) { Text("✕", color = Color.White, fontSize = 13.sp) }
    }
}

private fun hostName(embed: Embed, live: LiveState): String =
    live.embeds.firstOrNull { it.embed.key.equals(embed.key, ignoreCase = true) }?.displayName ?: embed.id

@Composable
private fun Note(text: String) = Text(text, color = VideoText, fontSize = 13.sp, modifier = Modifier.padding(16.dp))

internal fun label(embed: Embed, live: LiveState): String {
    live.streams.firstOrNull { it.embed == embed }?.let { return "Destiny on ${PlatformIcons.name(embed.platform)}" + (it.title?.let { t -> ": $t" } ?: "") }
    live.embeds.firstOrNull { it.embed.key.equals(embed.key, ignoreCase = true) }?.let { listing ->
        return (listing.displayName ?: embed.key) + (listing.title?.let { ": $it" } ?: "")
    }
    io.github.strawwaffle.glorp.video.RadioTracks.itemOf(embed)?.let { item ->
        return (if (io.github.strawwaffle.glorp.video.RadioTracks.isPreview(embed)) "Preview: " else "DGG Radio: ") + listOf(item.media.title, item.media.artist).filter { it.isNotBlank() }.joinToString(" · ")
    }
    if (embed.platform == io.github.strawwaffle.glorp.community.DvrReplays.PLATFORM) {
        return io.github.strawwaffle.glorp.community.DvrReplays.item(embed.id)?.title ?: "Replay"
    }
    // A video link from chat: where it's from, not its whole address.
    if (embed.platform == io.github.strawwaffle.glorp.video.FILE_PLATFORM) {
        val host = runCatching { io.ktor.http.Url(embed.id).host.removePrefix("www.") }.getOrNull()
        return listOfNotNull("Video", host).joinToString(" · ")
    }
    io.github.strawwaffle.glorp.video.PlayerTitles[embed.key]?.let { return "${PlatformIcons.name(embed.platform)}: $it" }
    // Picked from a link to a platform bigscreen doesn't have (Linkers, Picarto): its key would read as a path.
    if (!embed.onBigscreen) return "${embed.id} on ${PlatformIcons.name(embed.platform)}"
    return embed.key
}

@OptIn(androidx.compose.foundation.ExperimentalFoundationApi::class)
@Composable
internal fun Entry(
    name: String,
    detail: String?,
    watchers: Int?,
    platform: String? = null,
    /** A note beside the name: whether it notifies, or is muted. */
    mark: String? = null,
    onLongClick: (() -> Unit)? = null,
    onClick: () -> Unit,
) {
    Row(
        Modifier.fillMaxWidth()
            .combinedClickable(onLongClickLabel = if (onLongClick != null) "Notifications" else null, onLongClick = onLongClick, onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (platform != null) PlatformIcon(platform, 20.dp, Modifier.padding(end = 12.dp), on = Palette.Navy)
        Column(Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(name, color = Palette.White, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                mark?.let { Text(it, color = Palette.Glorp, fontSize = 11.sp, maxLines = 1, modifier = Modifier.padding(start = 6.dp)) }
            }
            detail?.let { Text(it, color = Palette.TextDim, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis) }
        }
        watchers?.let { Text("$it", color = Palette.Glorp, fontSize = 13.sp, modifier = Modifier.padding(start = 8.dp)) }
    }
}

/**
 * The platform's own player for [url], in a page whose origin is the site's
 * ([origin]), the way bigscreen embeds it: YouTube and Twitch check where
 * they're embedded. It plays only while the app is on screen.
 */
@Composable
internal expect fun EmbedPlayer(url: String, origin: String, modifier: Modifier)

/** Plays [playable] in the platform's own video player, only while the app is on screen. */
@Composable
internal expect fun NativePlayer(playable: Playable, modifier: Modifier, reload: () -> Unit)

/** The stream formats [NativePlayer] plays on this platform. */
internal expect val nativeFormats: Set<Playable.Format>

/**
 * Where the picture sits across its space when that's wider than 16:9:
 * centred, but sideways with chat beside it against the screen's edge, so
 * it stays put when the phone is turned the other way round (SidewaysLayout).
 */
internal val LocalVideoAlign = androidx.compose.runtime.staticCompositionLocalOf<Alignment.Horizontal> { Alignment.CenterHorizontally }
