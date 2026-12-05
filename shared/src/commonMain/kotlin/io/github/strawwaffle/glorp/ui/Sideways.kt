package io.github.strawwaffle.glorp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraintsScope
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.material3.Icon
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.clickable
import kotlinx.coroutines.delay
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.animation.core.tween
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp

/**
 * How chat sits with the phone sideways: beside the video or over it, on
 * which side, how wide, and how dark behind it when over the video.
 */
class SidewaysChat(
    /** Chat's width as last dragged, in dp; null for the default share of the screen. */
    val widthDp: Float?,
    val overVideo: Boolean,
    val onLeft: Boolean,
    /** How dark chat's background is over the video, 0 to 1. */
    val shade: Float,
    val setWidth: (Float?) -> Unit,
    val setOverVideo: (Boolean) -> Unit,
    val setShade: (Float) -> Unit,
    /** Cinema mode: no bottom row (the player bar, chat's input), only video and chat. */
    val cinema: Boolean = false,
    val setCinema: (Boolean) -> Unit = {},
)

/** Chat's input left out (cinema mode); chat's lines run to the bottom. */
val LocalChatInputHidden = staticCompositionLocalOf { false }

/** Told chat's bottom row's height (its input, or the sign-in row); 0 when it's gone. */
val LocalChatBottom = staticCompositionLocalOf<((Int) -> Unit)?> { null }

/** The sideways layout's settings, given to the bar under the video there (its switch between beside and over). */
val LocalSideways = staticCompositionLocalOf<SidewaysChat?> { null }

private val MIN_CHAT = 200.dp
private val EDGE = 20.dp
private const val GRIP_SHOWN_MS = 2_500L

/** Chat's share of the screen until it's dragged: as it always was. */
internal fun defaultChatWidth(screen: Dp): Dp = (screen * 0.38f).coerceIn(280.dp, 420.dp)

/**
 * The sideways layout. Chat the whole height on one side, the bar along the
 * bottom of the other, level with chat's input, a draggable grip on the line
 * between. Beside: the video above the bar on its side. Over: the video the
 * whole width above the bar, chat over its side on a see-through
 * background, its lines outlined (see [LocalOverVideo]).
 *
 * Cinema mode leaves out the bottom row; a see-through button over the
 * video brings it back.
 *
 * Both are one layout with the same pieces in the same order, only
 * placed differently: the video surface has to stay where it is in the
 * tree, or it keeps its old size and place when the layout changes.
 *
 * The pieces keep off the screen's edges as [screenKeepOut] says (the
 * cutout or Dynamic Island, the rounded corners, the home indicator or
 * navigation bar); the bar's and chat's input's backgrounds go on to the
 * edges and the bottom, so no strip of black is left beside or under them.
 * The video goes on to the screen's edge on its side, under the cutout or
 * Dynamic Island if that's where it is (over: the whole width), so it stays
 * put when the phone is turned the other way round; only a sliver of picture
 * is under the island, and a web player's controls sit at its bottom, away
 * from it. Chat and the bar's buttons keep clear.
 */
@Composable
internal fun BoxWithConstraintsScope.SidewaysLayout(
    sideways: SidewaysChat,
    player: @Composable () -> Unit,
    bar: @Composable () -> Unit,
    chat: @Composable () -> Unit,
) {
    val screen = maxWidth
    val widest = maxOf(MIN_CHAT, screen * 0.7f)
    // While a finger is on the edge, the width follows it; it's kept when let go.
    var dragged by remember { mutableStateOf<Dp?>(null) }
    val width = (dragged ?: sideways.widthDp?.dp ?: defaultChatWidth(screen)).coerceIn(MIN_CHAT, widest)
    val over = sideways.overVideo
    val left = sideways.onLeft
    // The whole video side takes pinches, not just the picture inside it.
    val zoomArea = remember { ZoomArea() }
    // The player bar takes the height of chat's input beside it.
    // The last height it had is kept, for while it's gone (the menu in chat's place).
    var chatBottom by remember { mutableIntStateOf(0) }
    var chatBottomShown by remember { mutableStateOf(false) }
    val reportBottom = remember { { height: Int -> if (height > 0) chatBottom = height; chatBottomShown = height > 0 } }
    val keep = screenKeepOut()
    Layout(
        // Drawn in this order: the backgrounds first, the edge last, over the line between video and chat.
        contents = listOf(
            { Box(Modifier.fillMaxSize().background(Palette.Bar)) },
            { Box(Modifier.fillMaxSize().background(Palette.Navy)) },
            {
                Box(Modifier.fillMaxSize().zoomArea(zoomArea), contentAlignment = Alignment.Center) {
                    CompositionLocalProvider(
                        LocalZoomArea provides zoomArea,
                        LocalChatOverLeft provides left.takeIf { over },
                        LocalVideoAlign provides if (over) Alignment.CenterHorizontally else if (left) Alignment.End else Alignment.Start,
                    ) {
                        // Locked, the space around the picture is covered too. Under the
                        // player, so the picture's own cover (with the control) is on top.
                        LocalPlayerLock.current?.let { LockShield(it, Modifier.matchParentSize(), control = false) }
                        player()
                    }
                }
            },
            { CompositionLocalProvider(LocalSideways provides sideways) { bar() } },
            {
                Box(Modifier.fillMaxSize().then(if (over) Modifier.background(Color.Black.copy(alpha = sideways.shade)) else Modifier).keyboardPadding()) {
                    CompositionLocalProvider(
                        LocalOverVideo provides over,
                        LocalChatBottom provides reportBottom,
                        LocalChatInputHidden provides sideways.cinema,
                    ) { chat() }
                }
            },
            {
                ChatEdge(
                    chatOnLeft = left,
                    layoutKey = over to left,
                    onDrag = { by -> dragged = ((dragged ?: width) + by).coerceIn(MIN_CHAT, widest) },
                    onDone = { dragged?.let { sideways.setWidth(it.value) }; dragged = null },
                    onReset = { dragged = null; sideways.setWidth(null) },
                )
            },
            { CinemaButtons(chatOnLeft = left) { sideways.setCinema(false) } },
        ),
        // The keyboard takes room from the whole layout, as it always did; the
        // rest of the screen's insets are kept off below, by hand.
        modifier = Modifier.fillMaxSize().keyboardPadding().consumeWindowInsets(WindowInsets.safeDrawing),
    ) { pieces, constraints ->
        val (barBackM, inputBackM, videoM, barM, chatM) = pieces
        val edgeM = pieces[5]
        val exitM = pieces[6]
        val fullW = constraints.maxWidth
        val fullH = constraints.maxHeight
        val keepL = keep.getLeft(this, LayoutDirection.Ltr)
        val keepT = keep.getTop(this)
        val keepR = keep.getRight(this, LayoutDirection.Ltr)
        val keepB = keep.getBottom(this)
        // Everything below inside what's left; placed at (keepL, keepT).
        val w = (fullW - keepL - keepR).coerceAtLeast(0)
        val h = (fullH - keepT - keepB).coerceAtLeast(0)
        val chatW = width.roundToPx().coerceAtMost(w)
        val sideW = (w - chatW).coerceAtLeast(0)
        val edgeW = EDGE.roundToPx()
        fun exact(width: Int, height: Int) = Constraints.fixed(width.coerceAtLeast(0), height.coerceAtLeast(0))
        // Chat the whole height on its side in both; the bar along the
        // bottom of the other side, level with chat's input.
        val barP = barM.first().measure(Constraints(minWidth = sideW, maxWidth = sideW, minHeight = chatBottom.coerceAtMost(h / 3), maxHeight = h))
        // Cinema mode: the bar is kept (so it isn't built again) but not shown.
        val barH = if (sideways.cinema) 0 else barP.height
        val exitP = exitM.first().measure(Constraints())
        val chatP = chatM.first().measure(exact(chatW, h))
        val edgeP = edgeM.first().measure(exact(edgeW, h - if (over) barH else 0))
        val sideX = if (left) chatW else 0
        val chatX = if (left) 0 else sideW
        // Beside: the video on its side, on to the screen's edge there. Over: the
        // screen's whole width, under chat.
        val videoW = if (over) fullW else sideW + if (left) keepR else keepL
        val videoX = if (over || !left) 0 else keepL + chatW
        val videoP = videoM.first().measure(exact(videoW, h - barH))
        // The edge sits on the line between video and chat, taking no room of its own.
        val line = if (left) chatW else sideW
        // The backgrounds of the bar and of chat's input, from the line to the
        // screen's edge on their side and down to its bottom.
        val lineX = keepL + line
        fun back(m: List<androidx.compose.ui.layout.Measurable>, onLeft: Boolean, top: Int) =
            m.first().measure(exact(if (onLeft) lineX else fullW - lineX, fullH - top))
        val barTop = keepT + h - barH
        val barBack = back(barBackM, onLeft = !left, top = barTop).takeIf { !sideways.cinema && barH > 0 }
        val inputTop = keepT + h - chatBottom.coerceAtMost(h)
        val inputBack = back(inputBackM, onLeft = left, top = inputTop).takeIf { !sideways.cinema && chatBottomShown }
        layout(fullW, fullH) {
            barBack?.place(if (left) lineX else 0, barTop)
            inputBack?.place(if (left) 0 else lineX, inputTop)
            videoP.place(videoX, keepT)
            if (!sideways.cinema) barP.place(keepL + sideX, keepT + h - barP.height)
            chatP.place(keepL + chatX, keepT)
            edgeP.place(lineX - edgeW / 2, keepT)
            // In the video's top corner away from chat.
            if (sideways.cinema) {
                val margin = 8.dp.roundToPx()
                exitP.place(keepL + if (left) w - exitP.width - margin else margin, keepT + margin)
            }
        }
    }
}

/**
 * Over the video in cinema mode, where the bar's buttons are gone: the way
 * out, and for a web player (no controls of Glorp's own) the lock. Both
 * hidden while locked, so a touch can't leave cinema mode.
 */
@Composable
private fun CinemaButtons(chatOnLeft: Boolean, onExit: () -> Unit) {
    val lock = LocalPlayerLock.current
    // Always there, if empty: the layout measures it.
    androidx.compose.foundation.layout.Row(horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(8.dp)) {
        if (lock?.locked == true) return@Row
        // The lock on the side towards chat, the way out in the corner.
        if (!chatOnLeft) CinemaExit(onExit)
        if (lock != null && !lock.ownControls) LockTile(lock)
        if (chatOnLeft) CinemaExit(onExit)
    }
}

/**
 * Leaves cinema mode: the same icon as the bar's button, on a see-through
 * round tile over the video, solid while pressed.
 */
@Composable
private fun CinemaExit(onClick: () -> Unit) {
    val press = remember { androidx.compose.foundation.interaction.MutableInteractionSource() }
    val pressed by press.collectIsPressedAsState()
    Box(
        Modifier.size(40.dp)
            .graphicsLayer { alpha = if (pressed) 1f else 0.45f }
            .background(Color.Black.copy(alpha = 0.6f), CircleShape)
            .clickable(interactionSource = press, indication = null, onClickLabel = "Leave cinema mode", onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Icon(GlorpIcons.Cinema, contentDescription = "Leave cinema mode", tint = Color.White, modifier = Modifier.size(22.dp))
    }
}

/**
 * The line between video and chat: drag it to make chat wider or narrower,
 * double-tap it for the default width. A grip laid over the line, half on
 * each side of it, see-through apart from the grip.
 */
@Composable
private fun ChatEdge(chatOnLeft: Boolean, layoutKey: Any, onDrag: (Dp) -> Unit, onDone: () -> Unit, onReset: () -> Unit) {
    val density = LocalDensity.current
    val drag by rememberUpdatedState(onDrag)
    val done by rememberUpdatedState(onDone)
    val reset by rememberUpdatedState(onReset)
    // The grip shows while it's touched and for a moment after, and when the
    // layout changes; then it fades. Hidden, it can still be dragged.
    var touches by remember { mutableIntStateOf(0) }
    var held by remember { mutableStateOf(false) }
    var shown by remember { mutableStateOf(true) }
    LaunchedEffect(touches, held, layoutKey) {
        shown = true
        if (!held) {
            delay(GRIP_SHOWN_MS)
            shown = false
        }
    }
    val alpha by animateFloatAsState(if (shown) 1f else 0f, tween(if (shown) 120 else 400))
    Box(
        Modifier.width(EDGE).fillMaxHeight()
            .pointerInput(Unit) {
                awaitEachGesture {
                    awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
                    held = true
                    touches++
                    do {
                        val event = awaitPointerEvent(PointerEventPass.Initial)
                    } while (event.changes.any { it.pressed })
                    held = false
                }
            }
            .pointerInput(chatOnLeft) {
                detectHorizontalDragGestures(onDragEnd = { done() }, onDragCancel = { done() }) { change, dx ->
                    change.consume()
                    // Towards chat makes it narrower.
                    val by = with(density) { dx.toDp() }
                    drag(if (chatOnLeft) by else -by)
                }
            }
            .pointerInput(Unit) { detectTapGestures(onDoubleTap = { reset() }) }
            .semantics { contentDescription = "Chat's width: drag to change, double-tap to reset" },
        contentAlignment = Alignment.Center,
    ) {
        Box(Modifier.size(4.dp, 40.dp).graphicsLayer { this.alpha = alpha }.background(Palette.TextDim.copy(alpha = 0.8f), RoundedCornerShape(2.dp)))
    }
}
