package io.github.strawwaffle.glorp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import io.github.strawwaffle.glorp.video.AngelThumpEdges
import io.github.strawwaffle.glorp.video.VideoController
import io.github.strawwaffle.glorp.video.VideoState
import kotlinx.coroutines.delay

private val LiveRed = Color(0xFFE5322D)

/**
 * Controls made for live streams: play and pause, a LIVE mark that shows
 * whether you're at the live edge and takes you back there, and the stream's
 * qualities. No timeline: a live stream has no end to scrub towards.
 *
 * They appear on a tap and hide after a few seconds. While hidden nothing is
 * polled.
 */
@Composable
fun PlayerControls(controller: VideoController, modifier: Modifier = Modifier, retry: () -> Unit = controller::restart) {
    val state by controller.state.collectAsStateWithLifecycle()
    var shown by remember { mutableStateOf(true) }
    // Bumped by every tap on a control, so the hide timer starts over.
    var touched by remember { mutableIntStateOf(0) }
    var menuOpen by remember { mutableStateOf(false) }

    LaunchedEffect(shown, touched, menuOpen, state.playing) {
        if (!shown) return@LaunchedEffect
        // Poll the live offset once a second, only while the controls are up.
        repeat(if (state.playing && !menuOpen) HIDE_AFTER_SECONDS else Int.MAX_VALUE) {
            controller.refresh()
            delay(1_000)
        }
        shown = false
    }

    Box(
        modifier.fillMaxSize().clickable(
            interactionSource = remember { MutableInteractionSource() },
            indication = null,
        ) { shown = !shown; touched++ },
    ) {
        if (state.failed) {
            // It tries again by itself; this is for not waiting.
            Column(
                Modifier.align(Alignment.Center).background(Color.Black.copy(alpha = 0.75f), RoundedCornerShape(8.dp))
                    .padding(horizontal = 16.dp, vertical = 8.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text("The stream stopped. Trying again…", color = Palette.TextDim, fontSize = 13.sp)
                TextButton(onClick = { touched++; retry() }) {
                    Text("Retry now", color = Palette.Glorp, fontWeight = FontWeight.Bold)
                }
            }
        } else if (state.buffering) {
            CircularProgressIndicator(color = Palette.Glorp, modifier = Modifier.align(Alignment.Center).size(40.dp))
        }
        // The floating window has the system's own play and pause; locked, there are none.
        val lock = LocalPlayerLock.current
        if (!shown || LocalPictureInPicture.current.active || lock?.locked == true) return@Box
        val timeline = state.durationMs > 0 && (!state.live || state.durationMs >= REWINDABLE_MS)
        if (timeline) {
            // Recordings get a timeline, and so do live streams that can be
            // rewound a long way (a VOD still being recorded); a live stream
            // with only the last few seconds has nothing to scrub.
            var dragging by remember { mutableStateOf<Float?>(null) }
            // A tap on the timeline seeks; it mustn't also reach the player
            // behind, which would hide the controls (and the timeline with
            // them) before the seek is made.
            Column(
                Modifier.align(Alignment.BottomCenter).fillMaxWidth().padding(bottom = 40.dp, start = 12.dp, end = 12.dp)
                    .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) { touched++ },
            ) {
                // The same callbacks every time: the slider starts its state
                // over when they change, which drops a tap halfway through.
                val duration by rememberUpdatedState(state.durationMs)
                val change = remember { { v: Float -> touched++; dragging = v } }
                val finish = remember(controller) {
                    {
                        dragging?.let { controller.seekTo((it * duration).toLong()) }
                        dragging = null
                    }
                }
                Slider(
                    value = dragging ?: (state.positionMs.toFloat() / state.durationMs).coerceIn(0f, 1f),
                    onValueChange = change,
                    onValueChangeFinished = finish,
                    colors = SliderDefaults.colors(thumbColor = Palette.Glorp, activeTrackColor = Palette.Glorp),
                )
            }
        }
        Row(
            Modifier.align(Alignment.BottomCenter).fillMaxWidth()
                .background(Brush.verticalGradient(listOf(Color.Transparent, Color.Black.copy(alpha = 0.7f))))
                .padding(horizontal = 6.dp, vertical = 2.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            TextButton(onClick = { touched++; if (state.playing) controller.pause() else controller.play() }) {
                Text(if (state.playing) "❚❚" else "▶", color = Color.White, fontSize = 16.sp)
            }
            if (timeline && !state.live) {
                Text("${clock(state.positionMs)} / ${clock(state.durationMs)}", color = Color.White, fontSize = 12.sp)
            }
            // Rewound on a live stream with a timeline: how far behind live.
            if (timeline && state.live && !state.atLiveEdge) {
                Text("−${clock((state.durationMs - state.positionMs).coerceAtLeast(0))}", color = Color.White, fontSize = 12.sp)
            }
            if (state.live) {
                val atEdge = state.atLiveEdge && state.playing
                // Behind live it greys out, as other players' do; a tap goes back.
                TextButton(
                    onClick = { touched++; controller.goLive() },
                    contentPadding = BarPadding,
                    modifier = Modifier.semantics { contentDescription = if (atEdge) "Live" else "Behind live: go to live" },
                ) {
                    Box(Modifier.size(8.dp).background(if (atEdge) LiveRed else Palette.TextDim, CircleShape))
                    Spacer(Modifier.size(6.dp))
                    Text(
                        "LIVE",
                        color = if (atEdge) Color.White else Palette.TextDim,
                        fontWeight = FontWeight.Bold,
                        fontSize = 12.sp,
                    )
                }
                // Rewound: a speed to catch up at, each tap the next
                // (normal, 1.25×, 1.5×, 2×); back at live it plays normally again.
                if (!state.atLiveEdge || state.catchUpSpeed > 1f) {
                    val next = CATCH_UP_SPEEDS.firstOrNull { it > state.catchUpSpeed } ?: 1f
                    TextButton(
                        onClick = { touched++; controller.catchUp(next) },
                        contentPadding = BarPadding,
                        modifier = Modifier.semantics {
                            contentDescription = if (state.catchUpSpeed > 1f) "Catching up at ${speedLabel(state.catchUpSpeed)}, tap for ${if (next > 1f) speedLabel(next) else "normal speed"}" else "Catch up with live"
                        },
                    ) {
                        Text(
                            // Catching up: just the speed, in Glorp's colour, so the bar still fits beside chat.
                            if (state.catchUpSpeed > 1f) speedLabel(state.catchUpSpeed) else "Catch up",
                            color = if (state.catchUpSpeed > 1f) Palette.Glorp else Color.White,
                            fontSize = 12.sp,
                        )
                    }
                } else if (state.catchingUp) {
                    // Catching up by itself after a pause or a stall.
                    Text("Catching up", color = Palette.Glorp, fontSize = 12.sp)
                }
            }
            Spacer(Modifier.weight(1f))
            if (lock != null && LocalLockOffered.current) {
                androidx.compose.material3.IconButton(onClick = { touched++; lock.lock() }) {
                    androidx.compose.material3.Icon(GlorpIcons.Lock, contentDescription = "Lock the player", tint = Color.White, modifier = Modifier.size(20.dp))
                }
            }
            val fullscreen = LocalFullscreen.current
            // An icon, so the bar has room for the time and catching up beside chat.
            androidx.compose.material3.IconButton(onClick = { touched++; fullscreen.set(!fullscreen.active) }) {
                androidx.compose.material3.Icon(
                    if (fullscreen.active) GlorpIcons.FullscreenExit else GlorpIcons.Fullscreen,
                    contentDescription = if (fullscreen.active) "Exit full screen" else "Full screen",
                    tint = Color.White,
                    modifier = Modifier.size(22.dp),
                )
            }
            // One button for the stream's quality and, on AngelThump, its server.
            if (state.qualities.isNotEmpty() || state.servers.isNotEmpty()) {
                Box {
                    TextButton(onClick = { touched++; menuOpen = true }, contentPadding = BarPadding) {
                        Text(
                            streamLabel(state, short = state.live && !state.atLiveEdge),
                            color = Color.White,
                            fontSize = 12.sp,
                            maxLines = 1,
                            softWrap = false,
                            modifier = Modifier.background(Color.Black.copy(alpha = 0.3f), RoundedCornerShape(4.dp))
                                .padding(horizontal = 6.dp, vertical = 2.dp),
                        )
                    }
                    DropdownMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
                        if (state.qualities.isNotEmpty()) {
                            if (state.servers.isNotEmpty()) MenuHeading("Quality")
                            DropdownMenuItem(
                                text = { Text("Auto", fontWeight = if (state.chosen == null) FontWeight.Bold else null) },
                                onClick = { menuOpen = false; controller.choose(null) },
                            )
                            for (quality in state.qualities) {
                                DropdownMenuItem(
                                    text = { Text(quality.label, fontWeight = if (state.chosen == quality) FontWeight.Bold else null) },
                                    onClick = { menuOpen = false; controller.choose(quality) },
                                )
                            }
                        }
                        // AngelThump's servers, as the edge picker userscript offers them:
                        // Auto (start on the fastest, move on when one keeps failing) or
                        // one picked by hand, which later AngelThump streams start on too.
                        if (state.servers.isNotEmpty()) {
                            if (state.qualities.isNotEmpty()) HorizontalDivider()
                            MenuHeading("Server")
                            DropdownMenuItem(
                                text = { Text("Auto (fastest)", fontWeight = if (!state.serverPicked) FontWeight.Bold else null) },
                                onClick = { menuOpen = false; controller.chooseServer(null) },
                            )
                            for (edge in state.servers) {
                                DropdownMenuItem(
                                    text = { Text(AngelThumpEdges.label(edge), fontWeight = if (state.serverPicked && state.server == edge) FontWeight.Bold else null) },
                                    onClick = { menuOpen = false; controller.chooseServer(edge) },
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

/**
 * "Auto (1080p)" or "720p"; on AngelThump the quality and server, short
 * enough to fit beside chat ("1080p · fra1"), the menu saying which is picked.
 */
private fun streamLabel(state: VideoState, short: Boolean = false): String {
    val server = state.server?.takeIf { state.servers.isNotEmpty() }?.let(AngelThumpEdges::shortName)
    val quality = when {
        state.qualities.isEmpty() -> null
        // Rewound, the bar also holds how far behind and the catch-up speed: the quality alone.
        server != null || short -> (state.chosen ?: state.current)?.label ?: "Auto"
        else -> state.chosen?.label ?: ("Auto" + (state.current?.let { " (${it.label})" } ?: ""))
    }
    return listOfNotNull(quality, server).joinToString(" · ")
}

@Composable
private fun MenuHeading(text: String) =
    Text(text, color = Palette.TextDim, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp))

private const val HIDE_AFTER_SECONDS = 4

/** The bar's text buttons, closer together than Material's, so a rewound live stream's fit beside chat. */
private val BarPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 6.dp, vertical = 8.dp)
private const val REWINDABLE_MS = 10 * 60 * 1000L

/** The speeds "Catch up" goes through; after the last, back to normal. */
private val CATCH_UP_SPEEDS = listOf(1.25f, 1.5f, 2f)

/** 1.25×, 1.5×, 2×. */
internal fun speedLabel(speed: Float): String {
    val hundredths = kotlin.math.round(speed * 100).toInt()
    val text = if (hundredths % 100 == 0) "${hundredths / 100}" else if (hundredths % 10 == 0) "${hundredths / 100}.${hundredths % 100 / 10}" else "${hundredths / 100}.${(hundredths % 100).toString().padStart(2, '0')}"
    return "$text×"
}

/** 1:02:03 or 2:03. */
internal fun clock(ms: Long): String {
    val total = ms / 1000
    val h = total / 3600
    val m = (total % 3600) / 60
    val s = total % 60
    val ss = s.toString().padStart(2, '0')
    return if (h > 0) "$h:${m.toString().padStart(2, '0')}:$ss" else "$m:$ss"
}
