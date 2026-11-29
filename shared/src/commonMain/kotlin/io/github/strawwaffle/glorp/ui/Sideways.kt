package io.github.strawwaffle.glorp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraintsScope
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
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
)

/** The sideways layout's settings, given to the bar under the video there (its switch between beside and over). */
val LocalSideways = staticCompositionLocalOf<SidewaysChat?> { null }

private val MIN_CHAT = 200.dp
private val EDGE = 14.dp

/** Chat's share of the screen until it's dragged: as it always was. */
internal fun defaultChatWidth(screen: Dp): Dp = (screen * 0.38f).coerceIn(280.dp, 420.dp)

/**
 * The sideways layout. Beside: video and its bar on one side, chat the whole
 * height on the other, a draggable edge between. Over: the video and bar the
 * whole width, chat over the video's side on a see-through background, its
 * lines outlined (see [LocalOverVideo]).
 *
 * Both are one layout with the same four pieces in the same order, only
 * placed differently: the video surface has to stay where it is in the
 * tree, or it keeps its old size and place when the layout changes.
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
    Layout(
        contents = listOf(
            { Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { player() } },
            { CompositionLocalProvider(LocalSideways provides sideways) { bar() } },
            {
                ChatEdge(
                    chatOnLeft = left,
                    overVideo = over,
                    onDrag = { by -> dragged = ((dragged ?: width) + by).coerceIn(MIN_CHAT, widest) },
                    onDone = { dragged?.let { sideways.setWidth(it.value) }; dragged = null },
                    onReset = { dragged = null; sideways.setWidth(null) },
                )
            },
            {
                Box(Modifier.fillMaxSize().then(if (over) Modifier.background(Color.Black.copy(alpha = sideways.shade)) else Modifier).imePadding()) {
                    CompositionLocalProvider(LocalOverVideo provides over) { chat() }
                }
            },
        ),
        modifier = Modifier.fillMaxSize().safeDrawingPadding(),
    ) { (videoM, barM, edgeM, chatM), constraints ->
        val w = constraints.maxWidth
        val h = constraints.maxHeight
        val chatW = width.roundToPx().coerceAtMost(w)
        val edgeW = EDGE.roundToPx()
        fun exact(width: Int, height: Int) = Constraints.fixed(width.coerceAtLeast(0), height.coerceAtLeast(0))
        if (!over) {
            // Beside: [video over bar] | edge | chat, or mirrored.
            val videoW = w - chatW - edgeW
            val barP = barM.first().measure(Constraints(minWidth = videoW.coerceAtLeast(0), maxWidth = videoW.coerceAtLeast(0), maxHeight = h))
            val videoP = videoM.first().measure(exact(videoW, h - barP.height))
            val edgeP = edgeM.first().measure(exact(edgeW, h))
            val chatP = chatM.first().measure(exact(chatW, h))
            layout(w, h) {
                val videoX = if (left) chatW + edgeW else 0
                videoP.place(videoX, 0)
                barP.place(videoX, h - barP.height)
                edgeP.place(if (left) chatW else videoW, 0)
                chatP.place(if (left) 0 else videoW + edgeW, 0)
            }
        } else {
            // Over: the video and bar the whole width, edge and chat over the video's side.
            val barP = barM.first().measure(Constraints(minWidth = w, maxWidth = w, maxHeight = h))
            val above = h - barP.height
            val videoP = videoM.first().measure(exact(w, above))
            val edgeP = edgeM.first().measure(exact(edgeW, above))
            val chatP = chatM.first().measure(exact(chatW, above))
            layout(w, h) {
                videoP.place(0, 0)
                barP.place(0, above)
                edgeP.place(if (left) chatW else w - chatW - edgeW, 0)
                chatP.place(if (left) 0 else w - chatW, 0)
            }
        }
    }
}

/**
 * The line between video and chat: drag it to make chat wider or narrower,
 * double-tap it for the default width. A narrow strip with a grip in the
 * middle; over the video it's see-through apart from the grip.
 */
@Composable
private fun ChatEdge(chatOnLeft: Boolean, overVideo: Boolean, onDrag: (Dp) -> Unit, onDone: () -> Unit, onReset: () -> Unit) {
    val density = LocalDensity.current
    val drag by rememberUpdatedState(onDrag)
    val done by rememberUpdatedState(onDone)
    val reset by rememberUpdatedState(onReset)
    Box(
        Modifier.width(EDGE).fillMaxHeight()
            .then(if (overVideo) Modifier else Modifier.background(Palette.Black))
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
        Box(Modifier.size(4.dp, 40.dp).background(Palette.TextDim.copy(alpha = if (overVideo) 0.9f else 0.6f), RoundedCornerShape(2.dp)))
    }
}
