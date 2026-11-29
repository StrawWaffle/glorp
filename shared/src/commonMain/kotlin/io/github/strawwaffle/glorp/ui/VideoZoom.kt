package io.github.strawwaffle.glorp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculateCentroid
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.positionInWindow
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.geometry.Rect
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChanged
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * How far the native player is zoomed in, and where to: pinch to zoom up to
 * [MAX], drag with one finger while zoomed. Only the video moves; chat and
 * the controls stay as they are. Nothing runs between touches.
 */
@Stable
class VideoZoom {
    var scale by mutableFloatStateOf(1f)
        private set
    var pan by mutableStateOf(Offset.Zero)
        private set

    val zoomed: Boolean get() = scale > 1.01f

    fun reset() {
        scale = 1f
        pan = Offset.Zero
    }

    /**
     * Zooms by [by] around [centroid] (from the video's centre, which is
     * where it scales from), moves by [move], and keeps the edges of the
     * picture from coming inside the box of [size].
     */
    internal fun change(by: Float, centroid: Offset, move: Offset, size: IntSize) {
        val next = (scale * by).coerceIn(1f, MAX)
        val applied = next / scale
        // The point under the fingers stays under them.
        val moved = (pan - centroid) * applied + centroid + move
        scale = next
        // The whole picture has nowhere to move.
        pan = if (next <= 1f) Offset.Zero else clamp(moved, size)
    }

    private fun clamp(offset: Offset, size: IntSize): Offset {
        val maxX = (scale - 1f) * size.width / 2f
        val maxY = (scale - 1f) * size.height / 2f
        return Offset(offset.x.coerceIn(-maxX, maxX), offset.y.coerceIn(-maxY, maxY))
    }

    companion object {
        const val MAX = 4f
    }
}

/**
 * Where a pinch can start: the native player's zoom, and where its picture
 * is, shared with the area around it. Sideways with chat wide, the picture
 * shrinks to stay 16:9 and leaves space above and below it; a pinch that
 * starts there zooms the picture too.
 */
@Stable
class ZoomArea {
    /** The playing native player's zoom; null while nothing zoomable plays (a web player, nothing). */
    var zoom by mutableStateOf<VideoZoom?>(null)

    /** The picture's box in the window, kept up to date by the player. */
    internal var video: Rect? = null

    /** Where the area itself is in the window. */
    internal var origin: Offset = Offset.Zero
}

/** The area around the player that takes pinches for it; null where the player is its own area. */
val LocalZoomArea = staticCompositionLocalOf<ZoomArea?> { null }

/**
 * Pinch and pan for [area]'s zoom, anywhere in this element. It looks at
 * touches before the controls do: two fingers always zoom, one finger moves
 * the picture only once zoomed and only after it's really moving, so taps
 * still reach the controls. With nothing zoomable playing it does nothing.
 */
fun Modifier.zoomArea(area: ZoomArea): Modifier =
    onGloballyPositioned { area.origin = it.positionInWindow() }.pointerInput(area) {
        awaitEachGesture {
            awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
            val zoom = area.zoom ?: return@awaitEachGesture
            var dragging = false
            var travelled = Offset.Zero
            do {
                val event = awaitPointerEvent(PointerEventPass.Initial)
                val fingers = event.changes.count { it.pressed }
                val video = area.video ?: continue
                val videoSize = IntSize(video.width.roundToInt(), video.height.roundToInt())
                when {
                    fingers >= 2 -> {
                        // The fingers' middle, from the picture's centre: the picture scales from there.
                        val centroid = event.calculateCentroid(useCurrent = true) + area.origin - video.center
                        zoom.change(event.calculateZoom(), centroid, event.calculatePan(), videoSize)
                        event.changes.forEach { if (it.positionChanged()) it.consume() }
                    }
                    fingers == 1 && zoom.zoomed -> {
                        val move = event.calculatePan()
                        if (!dragging) {
                            travelled += move
                            dragging = abs(travelled.x) + abs(travelled.y) > viewConfiguration.touchSlop
                        }
                        if (dragging) {
                            zoom.change(1f, Offset.Zero, move, videoSize)
                            event.changes.forEach { if (it.positionChanged()) it.consume() }
                        }
                    }
                }
            } while (event.changes.any { it.pressed })
            // Let go almost all the way out: all the way.
            if (zoom.scale < 1.05f) zoom.reset()
        }
    }

/** "2.0×" over a zoomed video; tapping it goes back to the whole picture. */
@Composable
fun ZoomChip(zoom: VideoZoom, modifier: Modifier = Modifier) {
    if (!zoom.zoomed) return
    Text(
        "${(zoom.scale * 10).roundToInt() / 10f}× · tap for 1×",
        color = Color.White,
        fontSize = 12.sp,
        modifier = modifier.padding(8.dp)
            .background(Color.Black.copy(alpha = 0.6f), RoundedCornerShape(4.dp))
            .clickable(onClickLabel = "Back to the whole picture") { zoom.reset() }
            .padding(horizontal = 8.dp, vertical = 4.dp),
    )
}
