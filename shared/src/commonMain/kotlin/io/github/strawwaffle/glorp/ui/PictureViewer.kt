package io.github.strawwaffle.glorp.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculateCentroid
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChanged
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlin.math.abs

/**
 * A picture from chat over the whole screen: pinch to zoom (up to
 * [VideoZoom.MAX]), drag to move it while zoomed, double tap to zoom in or
 * out, and swipe up or down to close, as does Back. It shows the picture
 * decoded to the screen's size from what chat already downloaded.
 */
@Composable
internal fun PictureViewer(inline: InlinePictures, viewing: InlinePictures.Viewing, onClose: () -> Unit) {
    val uri = LocalUriHandler.current
    Dialog(onDismissRequest = onClose, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        val zoom = remember(viewing) { VideoZoom() }
        var drag by remember(viewing) { mutableFloatStateOf(0f) }
        BoxWithConstraints(Modifier.fillMaxSize().background(Color.Black.copy(alpha = (0.92f * (1f - abs(drag) / 1200f)).coerceIn(0.3f, 0.92f)))) {
            val box = IntSize(constraints.maxWidth, constraints.maxHeight)
            val closeAfter = with(androidx.compose.ui.platform.LocalDensity.current) { 120.dp.toPx() }
            when (val loaded = rememberViewerPicture(inline, viewing.url, maxWidth, maxHeight)) {
                is Loaded.Picture -> Image(
                    loaded.painter,
                    contentDescription = "Picture from chat",
                    contentScale = ContentScale.Fit,
                    modifier = Modifier.fillMaxSize()
                        .pointerInput(viewing) {
                            awaitEachGesture {
                                awaitFirstDown(requireUnconsumed = false)
                                var dragging = false
                                var pinched = false
                                var travelled = Offset.Zero
                                do {
                                    val event = awaitPointerEvent()
                                    val fingers = event.changes.count { it.pressed }
                                    if (fingers >= 2) {
                                        pinched = true
                                        val centroid = event.calculateCentroid(useCurrent = true) - Offset(box.width / 2f, box.height / 2f)
                                        zoom.change(event.calculateZoom(), centroid, event.calculatePan(), box)
                                        event.changes.forEach { if (it.positionChanged()) it.consume() }
                                    } else if (fingers == 1 && !pinched) {
                                        val move = event.calculatePan()
                                        if (!dragging) {
                                            travelled += move
                                            dragging = abs(travelled.x) + abs(travelled.y) > viewConfiguration.touchSlop
                                        }
                                        if (dragging) {
                                            if (zoom.zoomed) zoom.change(1f, Offset.Zero, move, box) else drag += move.y
                                            event.changes.forEach { if (it.positionChanged()) it.consume() }
                                        }
                                    }
                                } while (event.changes.any { it.pressed })
                                if (zoom.scale < 1.05f) zoom.reset()
                                if (abs(drag) > closeAfter) onClose() else drag = 0f
                            }
                        }
                        .pointerInput(viewing) {
                            detectTapGestures(onDoubleTap = { at ->
                                if (zoom.zoomed) zoom.reset()
                                else zoom.change(2.5f, at - Offset(box.width / 2f, box.height / 2f), Offset.Zero, box)
                            })
                        }
                        .graphicsLayer {
                            scaleX = zoom.scale
                            scaleY = zoom.scale
                            translationX = zoom.pan.x
                            translationY = zoom.pan.y + drag
                        },
                )
                Loaded.Waiting -> CircularProgressIndicator(color = Palette.Glorp, strokeWidth = 2.dp, modifier = Modifier.size(32.dp).align(Alignment.Center))
                Loaded.Failed -> Text("Couldn't load the picture.", color = Palette.TextDim, fontSize = 14.sp, modifier = Modifier.align(Alignment.Center))
            }
            Row(Modifier.fillMaxWidth().align(Alignment.TopCenter).padding(8.dp), horizontalArrangement = Arrangement.End) {
                TextButton(onClick = { runCatching { uri.openUri(viewing.link) } }) { Text("Open link", color = Color.White) }
                TextButton(onClick = onClose) { Text("Close", color = Color.White) }
            }
            if (zoom.zoomed) ZoomChip(zoom, Modifier.align(Alignment.BottomCenter).padding(bottom = 16.dp))
        }
    }
}
