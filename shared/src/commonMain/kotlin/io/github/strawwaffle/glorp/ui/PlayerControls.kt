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
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.foundation.layout.widthIn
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
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.setProgress
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.abs

private val LiveRed = Color(0xFFE5322D)

/**
 * Controls made for live streams: play and pause, a LIVE mark that shows
 * whether you're at the live edge and takes you back there, and the stream's
 * qualities. A timeline only where there's something to scrub: recordings,
 * and live streams that rewind a long way.
 *
 * They appear on a tap and hide after a few seconds. While hidden nothing is
 * polled. Touch as video apps do: a double-tap jumps ten seconds back (left
 * half) or on (right), and holding plays faster (2×, sliding sideways for
 * 1× to 3×); where there's a timeline, buttons either side of the middle
 * jump ten seconds too. Recordings also have a speed button (0.75× to 3×),
 * kept for the next recording until the app closes, whose menu holds the
 * sleep timer (15, 30, 60 minutes or the end of the chapter).
 */
@Composable
fun PlayerControls(
    controller: VideoController,
    modifier: Modifier = Modifier,
    retry: () -> Unit = controller::restart,
    /** Whether this player can drop the picture ([SoundOnly]): the headphones button. */
    offerSoundOnly: Boolean = false,
) {
    val state by controller.state.collectAsStateWithLifecycle()
    var shown by remember { mutableStateOf(true) }
    // Bumped by every tap on a control, so the hide timer starts over.
    var touched by remember { mutableIntStateOf(0) }
    var menuOpen by remember { mutableStateOf(false) }
    var speedMenuOpen by remember { mutableStateOf(false) }

    LaunchedEffect(shown, touched, menuOpen, speedMenuOpen, state.playing) {
        if (!shown) return@LaunchedEffect
        // Poll the live offset once a second, only while the controls are up.
        repeat(if (state.playing && !menuOpen && !speedMenuOpen) HIDE_AFTER_SECONDS else Int.MAX_VALUE) {
            controller.refresh()
            delay(1_000)
        }
        shown = false
    }

    val lock = LocalPlayerLock.current
    // A replay's chapters, in this player's time: marks on the timeline, named while scrubbing.
    val replayKey = io.github.strawwaffle.glorp.community.DvrReplays.player?.takeIf { it.second === controller }?.first
    val marks = remember(replayKey) { io.github.strawwaffle.glorp.community.DvrReplays.marks(replayKey) }
    val timeline = state.durationMs > 0 && (!state.live || state.durationMs >= REWINDABLE_MS)
    // A recording plays at the speed picked last in this run.
    val recording = state.durationMs > 0 && !state.live
    LaunchedEffect(controller, recording) {
        if (recording && lastSpeed != 1f && state.speed == 1f) controller.setSpeed(lastSpeed)
    }
    // Double-tap jumps where there's a timeline; holding speeds up where
    // there's somewhere to speed to (not at the live edge).
    val canJump by rememberUpdatedState(timeline && !state.failed && lock?.locked != true)
    val canHold by rememberUpdatedState(state.durationMs > 0 && (!state.live || !state.atLiveEdge) && !state.failed && lock?.locked != true)
    var jump by remember { mutableStateOf<Jump?>(null) }
    var held by remember { mutableStateOf<Float?>(null) }
    val scope = rememberCoroutineScope()
    val haptics = LocalHapticFeedback.current
    // Ten seconds back (side -1) or on (1), from a double-tap or a button; quick ones add up.
    fun jumpBy(side: Int) {
        controller.refresh()
        val now = controller.state.value
        controller.seekTo((now.positionMs + side * JUMP_MS).coerceIn(0, now.durationMs))
        val before = jump
        jump = Jump(side, if (before?.side == side) before.seconds + JUMP_MS / 1000 else JUMP_MS / 1000, (before?.n ?: 0) + 1)
    }

    Box(
        modifier.fillMaxSize().pointerInput(controller) {
            fun toggle() { shown = !shown; touched++ }
            var lastUp = 0L
            var lastAt = Offset.Zero
            var pending: Job? = null
            awaitEachGesture {
                val down = awaitFirstDown()
                var upAt = 0L
                val press = withTimeoutOrNull(viewConfiguration.longPressTimeoutMillis) {
                    var result: Press? = null
                    while (result == null) {
                        val change = awaitPointerEvent().changes.firstOrNull { it.id == down.id }
                        result = when {
                            change == null || change.isConsumed -> Press.Gone
                            !change.pressed -> Press.Tap.also { upAt = change.uptimeMillis }
                            (change.position - down.position).getDistance() > viewConfiguration.touchSlop -> Press.Gone
                            else -> null
                        }
                    }
                    result
                } ?: Press.Held
                when (press) {
                    Press.Tap -> {
                        val again = upAt - lastUp < viewConfiguration.doubleTapTimeoutMillis &&
                            (down.position - lastAt).getDistance() < 100.dp.toPx()
                        lastUp = upAt
                        lastAt = down.position
                        when {
                            // A second tap (and each quick one after): ten seconds back on the left half, on on the right.
                            canJump && again -> {
                                pending?.cancel()
                                jumpBy(if (down.position.x < size.width / 2) -1 else 1)
                            }
                            // Waits to see whether a second tap comes.
                            canJump -> pending = scope.launch { delay(viewConfiguration.doubleTapTimeoutMillis); toggle() }
                            else -> toggle()
                        }
                    }
                    Press.Held -> if (canHold) {
                        // Held: faster while the finger stays down, sliding sideways for slower or faster.
                        haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                        var speed = HOLD_SPEED
                        held = speed
                        controller.holdSpeed(speed)
                        val step = 40.dp.toPx()
                        try {
                            while (true) {
                                val change = awaitPointerEvent().changes.firstOrNull { it.id == down.id } ?: break
                                if (!change.pressed) break
                                change.consume()
                                val next = (HOLD_SPEED + ((change.position.x - down.position.x) / step).toInt() * 0.25f).coerceIn(1f, MAX_SPEED)
                                if (next != speed) {
                                    speed = next
                                    held = next
                                    controller.holdSpeed(next)
                                }
                            }
                        } finally {
                            held = null
                            controller.holdSpeed(null)
                        }
                    } else {
                        do {
                            val event = awaitPointerEvent()
                        } while (event.changes.any { it.pressed })
                        toggle()
                    }
                    Press.Gone -> {}
                }
            }
        },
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
        jump?.let { j ->
            LaunchedEffect(j) { delay(700); jump = null }
            Text(
                if (j.side < 0) "«  ${j.seconds} s" else "${j.seconds} s  »",
                color = Color.White,
                fontWeight = FontWeight.Bold,
                fontSize = 15.sp,
                modifier = Modifier.align(if (j.side < 0) Alignment.CenterStart else Alignment.CenterEnd)
                    .padding(horizontal = 32.dp)
                    .background(Color.Black.copy(alpha = 0.5f), RoundedCornerShape(24.dp))
                    .padding(horizontal = 14.dp, vertical = 8.dp),
            )
        }
        held?.let { speed ->
            Text(
                "${speedLabel(speed)}  ▸▸",
                color = Color.White,
                fontWeight = FontWeight.Bold,
                fontSize = 15.sp,
                modifier = Modifier.align(Alignment.TopCenter).padding(top = 16.dp)
                    .background(Color.Black.copy(alpha = 0.5f), RoundedCornerShape(24.dp))
                    .padding(horizontal = 14.dp, vertical = 6.dp),
            )
        }
        // The floating window has the system's own play and pause; locked, there are none.
        if (!shown || LocalPictureInPicture.current.active || lock?.locked == true) return@Box
        // Ten seconds back and on, either side of the middle of what's above
        // the timeline (so a short player's time and timeline stay clear).
        if (timeline && !state.failed) {
            Box(Modifier.fillMaxSize().padding(bottom = 96.dp), contentAlignment = Alignment.Center) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    JumpButton(GlorpIcons.Back10, "10 seconds back") { touched++; jumpBy(-1) }
                    Spacer(Modifier.size(88.dp))
                    JumpButton(GlorpIcons.On10, "10 seconds on") { touched++; jumpBy(1) }
                }
            }
        }
        // The sleep timer, while it's set: what's left.
        if (state.sleepAtMs != null || state.sleepAtPositionMs != null) {
            val left = state.sleepAtMs?.let { clock((it - kotlin.time.Clock.System.now().toEpochMilliseconds()).coerceAtLeast(0)) }
            Row(
                Modifier.align(Alignment.TopEnd).padding(10.dp)
                    .background(Color.Black.copy(alpha = 0.5f), RoundedCornerShape(24.dp))
                    .padding(horizontal = 10.dp, vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                androidx.compose.material3.Icon(GlorpIcons.Moon, contentDescription = "Sleep timer", tint = Palette.Glorp, modifier = Modifier.size(14.dp))
                Text("  " + (left ?: "end of chapter"), color = Color.White, fontSize = 12.sp)
            }
        }
        if (timeline) {
            // Recordings get a timeline, and so do live streams that can be
            // rewound a long way (a VOD still being recorded); a live stream
            // with only the last few seconds has nothing to scrub.
            // A tap on the timeline seeks; it mustn't also reach the player
            // behind, which would hide the controls (and the timeline with
            // them) before the seek is made.
            Column(
                Modifier.align(Alignment.BottomCenter).fillMaxWidth().padding(bottom = 40.dp, start = 12.dp, end = 12.dp)
                    .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) { touched++ },
            ) {
                // A recording's time sits over the timeline, leaving the bar room for its buttons.
                if (!state.live) Text(
                    "${clock(state.positionMs)} / ${clock(state.durationMs)}", color = Color.White, fontSize = 12.sp,
                    modifier = Modifier.padding(start = 4.dp).background(Color.Black.copy(alpha = 0.4f), RoundedCornerShape(4.dp)).padding(horizontal = 6.dp, vertical = 1.dp),
                )
                ScrubBar(state, marks, touched = { touched++ }, seek = controller::seekTo)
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
            // A recording's speed: the speed itself, in Glorp's colour when not normal.
            if (recording) {
                Box {
                    TextButton(
                        onClick = { touched++; speedMenuOpen = true },
                        contentPadding = BarPadding,
                        modifier = Modifier.semantics { contentDescription = "Speed, ${speedLabel(state.speed)}, and sleep timer" },
                    ) {
                        Text(speedLabel(state.speed), color = if (state.speed != 1f) Palette.Glorp else Color.White, fontSize = 12.sp)
                    }
                    DropdownMenu(expanded = speedMenuOpen, onDismissRequest = { speedMenuOpen = false }) {
                        MenuHeading("Speed")
                        for (speed in SPEEDS) {
                            DropdownMenuItem(
                                text = { Text(if (speed == 1f) "Normal" else speedLabel(speed), fontWeight = if (state.speed == speed) FontWeight.Bold else null) },
                                onClick = { speedMenuOpen = false; lastSpeed = speed; controller.setSpeed(speed) },
                            )
                        }
                        // The sleep timer: pauses after a while, or where this chapter ends.
                        HorizontalDivider()
                        MenuHeading("Sleep timer")
                        val timerOn = state.sleepAtMs != null || state.sleepAtPositionMs != null
                        DropdownMenuItem(
                            text = { Text("Off", fontWeight = if (!timerOn) FontWeight.Bold else null) },
                            onClick = { speedMenuOpen = false; controller.sleep() },
                        )
                        for (minutes in SLEEP_MINUTES) {
                            DropdownMenuItem(
                                text = { Text("$minutes minutes") },
                                onClick = { speedMenuOpen = false; controller.sleep(ms = minutes * 60_000L) },
                            )
                        }
                        marks.firstOrNull { it.first > state.positionMs + 1_000 }?.let { (end, _) ->
                            DropdownMenuItem(
                                text = { Text("End of this chapter", fontWeight = if (state.sleepAtPositionMs != null) FontWeight.Bold else null) },
                                onClick = { speedMenuOpen = false; controller.sleep(positionMs = end) },
                            )
                        }
                    }
                }
            }
            if (lock != null && LocalLockOffered.current) {
                androidx.compose.material3.IconButton(onClick = { touched++; lock.lock() }) {
                    androidx.compose.material3.Icon(GlorpIcons.Lock, contentDescription = "Lock the player", tint = Color.White, modifier = Modifier.size(20.dp))
                }
            }
            if (offerSoundOnly) {
                val on = SoundOnly.wanted
                androidx.compose.material3.IconButton(onClick = { touched++; SoundOnly.wanted = !on }) {
                    androidx.compose.material3.Icon(
                        GlorpIcons.Headphones,
                        contentDescription = if (on) "Show the picture" else "Sound only",
                        tint = if (on) Palette.Glorp else Color.White,
                        modifier = Modifier.size(20.dp),
                    )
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
                            // Short on recordings too, to leave room for the speed.
                            streamLabel(state, short = (state.live && !state.atLiveEdge) || recording),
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
private val CATCH_UP_SPEEDS = listOf(1.25f, 1.5f, 2f, 3f)

/** The sleep timer's choices besides the end of a chapter. */
private val SLEEP_MINUTES = listOf(15, 30, 60)

/** A round button over the video, for jumping ten seconds. */
@Composable
private fun JumpButton(icon: androidx.compose.ui.graphics.vector.ImageVector, label: String, onClick: () -> Unit) {
    Box(
        Modifier.size(52.dp).background(Color.Black.copy(alpha = 0.45f), CircleShape)
            .clickable(onClickLabel = label, role = androidx.compose.ui.semantics.Role.Button, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        androidx.compose.material3.Icon(icon, contentDescription = label, tint = Color.White, modifier = Modifier.size(34.dp))
        Text("10", color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.Bold)
    }
}

/** The speeds a recording can be set to. */
private val SPEEDS = listOf(0.75f, 1f, 1.25f, 1.5f, 1.75f, 2f, 2.5f, 3f)

/** The speed picked last, for the next recording in this run. */
private var lastSpeed = 1f

/** Held, the player plays at this, sliding sideways between 1× and [MAX_SPEED] in quarters. */
private const val HOLD_SPEED = 2f
private const val MAX_SPEED = 3f

/** How far a double-tap jumps. */
private const val JUMP_MS = 10_000L

/** Held still this long while scrubbing, the timeline turns fine. */
private const val FINE_AFTER_MS = 500L

/** Fine, the timeline's whole width is this much time. */
private const val FINE_SPAN_MS = 60_000L

private enum class Press { Tap, Held, Gone }

/** A double-tap's jump, shown for a moment: which way, how far in all, and which tap. */
private data class Jump(val side: Int, val seconds: Long, val n: Int)

/**
 * The timeline. Dragging follows the finger; holding still for a moment
 * mid-drag turns it fine, the bar's width becoming a minute, for finding a
 * moment in hours of stream. The time being picked shows above it.
 */
@Composable
private fun androidx.compose.foundation.layout.ColumnScope.ScrubBar(state: VideoState, marks: List<Pair<Long, String>>, touched: () -> Unit, seek: (Long) -> Unit) {
    var target by remember { mutableStateOf<Long?>(null) }
    var fine by remember { mutableStateOf(false) }
    val duration by rememberUpdatedState(state.durationMs)
    val haptics = LocalHapticFeedback.current
    val playing = (state.positionMs.toFloat() / state.durationMs).coerceIn(0f, 1f)
    val shown = target?.let { (it.toFloat() / state.durationMs).coerceIn(0f, 1f) } ?: playing
    target?.let { ms ->
        val time = if (state.live) "−${clock((state.durationMs - ms).coerceAtLeast(0))}" else clock(ms)
        val chapter = marks.lastOrNull { it.first <= ms }?.second
        Text(
            listOfNotNull(time, chapter, "fine".takeIf { fine }).joinToString(" · "),
            maxLines = 1,
            overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis,
            color = Color.White,
            fontSize = 13.sp,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.align(Alignment.CenterHorizontally)
                .background(Color.Black.copy(alpha = 0.6f), RoundedCornerShape(4.dp))
                .widthIn(max = 320.dp)
                .padding(horizontal = 8.dp, vertical = 2.dp),
        )
    }
    Canvas(
        Modifier.fillMaxWidth().height(40.dp)
            .semantics {
                contentDescription = "Timeline"
                progressBarRangeInfo = ProgressBarRangeInfo(playing, 0f..1f)
                setProgress { value -> seek((value * duration).toLong()); true }
            }
            .pointerInput(Unit) {
                awaitEachGesture {
                    val down = awaitFirstDown()
                    down.consume()
                    touched()
                    val width = size.width.toFloat().coerceAtLeast(1f)
                    fun at(x: Float) = ((x / width).coerceIn(0f, 1f) * duration).toLong()
                    var ms = at(down.position.x)
                    target = ms
                    fine = false
                    var lastX = down.position.x
                    var stillX = down.position.x
                    var stillSince = down.uptimeMillis
                    var lastTime = down.uptimeMillis
                    try {
                        while (true) {
                            val event = if (fine) awaitPointerEvent()
                            else withTimeoutOrNull((FINE_AFTER_MS - (lastTime - stillSince)).coerceAtLeast(1)) { awaitPointerEvent() }
                            if (event == null) {
                                fine = true
                                haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                                stillSince = lastTime
                                continue
                            }
                            val change = event.changes.firstOrNull { it.id == down.id } ?: break
                            if (!change.pressed) {
                                change.consume()
                                seek(ms)
                                break
                            }
                            change.consume()
                            touched()
                            val x = change.position.x
                            lastTime = change.uptimeMillis
                            if (!fine && abs(x - stillX) > viewConfiguration.touchSlop / 2) {
                                stillX = x
                                stillSince = lastTime
                            }
                            ms = if (fine) (ms + ((x - lastX) / width * FINE_SPAN_MS).toLong()).coerceIn(0, duration) else at(x)
                            lastX = x
                            target = ms
                        }
                    } finally {
                        target = null
                        fine = false
                    }
                }
            },
    ) {
        val y = size.height / 2
        val thick = (if (fine) 6.dp else 4.dp).toPx()
        drawLine(Color.White.copy(alpha = 0.3f), Offset(0f, y), Offset(size.width, y), thick, androidx.compose.ui.graphics.StrokeCap.Round)
        drawLine(Palette.Glorp, Offset(0f, y), Offset(size.width * shown, y), thick, androidx.compose.ui.graphics.StrokeCap.Round)
        if (state.durationMs > 0) {
            // A gap in the line where each chapter starts; chapters closer than a few dp share one.
            val gap = 1.5.dp.toPx()
            val apart = 4.dp.toPx()
            var last = -apart
            for ((ms, _) in marks) {
                if (ms <= 0 || ms >= state.durationMs) continue
                val x = size.width * (ms.toFloat() / state.durationMs)
                if (x - last < apart) continue
                last = x
                drawLine(Color.Black.copy(alpha = 0.6f), Offset(x, y - thick / 2), Offset(x, y + thick / 2), gap)
            }
        }
        drawCircle(Palette.Glorp, (if (target != null) 9.dp else 7.dp).toPx(), Offset(size.width * shown, y))
    }
}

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
