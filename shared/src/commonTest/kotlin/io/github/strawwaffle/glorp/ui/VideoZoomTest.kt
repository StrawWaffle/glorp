package io.github.strawwaffle.glorp.ui

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.unit.IntSize
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class VideoZoomTest {
    private val box = IntSize(1600, 900)

    @Test
    fun zoomsAroundTheFingers() {
        val zoom = VideoZoom()
        // Pinching 2× at 400 px right of centre keeps that point under the fingers:
        // it was at +400 and is now at 2 × 400 + pan, so pan is −400.
        zoom.change(2f, Offset(400f, 0f), Offset.Zero, box)
        assertEquals(2f, zoom.scale)
        assertEquals(Offset(-400f, 0f), zoom.pan)
        assertTrue(zoom.zoomed)
    }

    @Test
    fun keepsThePictureOverTheWholeBox() {
        val zoom = VideoZoom()
        zoom.change(2f, Offset.Zero, Offset.Zero, box)
        // At 2× the picture can move half the box each way, no further.
        zoom.change(1f, Offset.Zero, Offset(5000f, -5000f), box)
        assertEquals(Offset(800f, -450f), zoom.pan)
        // Zooming back out pulls it in again.
        zoom.change(0.5f, Offset.Zero, Offset.Zero, box)
        assertEquals(1f, zoom.scale)
        assertEquals(Offset.Zero, zoom.pan)
        assertFalse(zoom.zoomed)
    }

    @Test
    fun staysBetweenTheWholePictureAndFourTimes() {
        val zoom = VideoZoom()
        zoom.change(10f, Offset.Zero, Offset.Zero, box)
        assertEquals(VideoZoom.MAX, zoom.scale)
        zoom.change(0.01f, Offset.Zero, Offset.Zero, box)
        assertEquals(1f, zoom.scale)
        zoom.change(3f, Offset.Zero, Offset(100f, 0f), box)
        zoom.reset()
        assertEquals(1f, zoom.scale)
        assertEquals(Offset.Zero, zoom.pan)
    }
}
