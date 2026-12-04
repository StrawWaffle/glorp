package io.github.strawwaffle.glorp.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.AnimationVector1D
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import io.github.strawwaffle.glorp.diag.AppLog
import kotlinx.cinterop.ExperimentalForeignApi
import platform.CoreGraphics.CGRectGetHeight
import platform.CoreGraphics.CGRectGetMaxY
import platform.CoreGraphics.CGRectIntersection
import platform.CoreGraphics.CGRectIsEmpty
import platform.CoreGraphics.CGRectIsNull
import platform.Foundation.NSNotification
import platform.Foundation.NSNotificationCenter
import platform.Foundation.NSNumber
import platform.Foundation.NSOperationQueue
import platform.Foundation.NSValue
import platform.UIKit.CGRectValue
import platform.UIKit.UIApplication
import platform.UIKit.UIKeyboardAnimationDurationUserInfoKey
import platform.UIKit.UIKeyboardDidHideNotification
import platform.UIKit.UIKeyboardFrameEndUserInfoKey
import platform.UIKit.UIKeyboardWillChangeFrameNotification
import platform.UIKit.UIKeyboardWillHideNotification
import platform.UIKit.UIWindow
import platform.UIKit.UIWindowScene

/**
 * How far the keyboard covers the app's window, from UIKit's own
 * notifications rather than Compose's keyboard inset, which after the phone
 * turned with the keyboard up kept a keyboard's height of room under the
 * message box with the keyboard gone.
 *
 * Only a keyboard docked at the bottom counts: a floating or split one
 * (iPad), or one off the window, gives no room. A turn of the screen (or any
 * change of the window's size) that brings no word from the keyboard takes
 * the room away; the next notification gives the right one. Three
 * notifications per keyboard shown or hidden, nothing kept but a height.
 */
internal object IosKeyboard {
    /** Points (Compose's dp on iOS) of the window's bottom the keyboard covers. */
    var height by mutableDoubleStateOf(0.0)
        private set

    /** How long the keyboard takes to get to [height], as UIKit said. */
    var animationMs by mutableIntStateOf(0)
        private set

    private var installed = false
    private var turning = false
    private var heardWhileTurning = false

    fun install() {
        if (installed) return
        installed = true
        val center = NSNotificationCenter.defaultCenter
        val main = NSOperationQueue.mainQueue
        center.addObserverForName(UIKeyboardWillChangeFrameNotification, null, main) { set(overlap(it), duration(it)) }
        center.addObserverForName(UIKeyboardWillHideNotification, null, main) { set(0.0, duration(it)) }
        center.addObserverForName(UIKeyboardDidHideNotification, null, main) { set(0.0, 0) }
    }

    /** The window starts to change size (the phone turns): see [didTurn]. */
    fun willTurn() {
        turning = true
        heardWhileTurning = false
    }

    /** The window has its new size. No word from the keyboard meanwhile: it isn't where it was. */
    fun didTurn() {
        turning = false
        if (!heardWhileTurning && height > 0.0) {
            AppLog.note("keyboard", "turned with no word from the keyboard: its room taken away")
            set(0.0, 0)
        }
    }

    private fun set(points: Double, ms: Int) {
        if (turning) heardWhileTurning = true
        animationMs = ms
        height = points
    }

    @OptIn(ExperimentalForeignApi::class)
    private fun overlap(note: NSNotification?): Double {
        val value = note?.userInfo?.get(UIKeyboardFrameEndUserInfoKey) as? NSValue ?: return 0.0
        val window = window() ?: return 0.0
        // The frame is in the screen's coordinates; the window's may differ (iPad multitasking).
        val frame = window.convertRect(value.CGRectValue(), fromCoordinateSpace = window.screen.coordinateSpace)
        val bounds = window.bounds
        val over = CGRectIntersection(bounds, frame)
        if (CGRectIsNull(over) || CGRectIsEmpty(over)) return 0.0
        // Docked only: a floating or split keyboard doesn't reach the window's bottom.
        if (CGRectGetMaxY(over) < CGRectGetMaxY(bounds) - 1.0) return 0.0
        return CGRectGetHeight(over)
    }

    private fun duration(note: NSNotification?): Int {
        val seconds = when (val d = note?.userInfo?.get(UIKeyboardAnimationDurationUserInfoKey)) {
            is NSNumber -> d.doubleValue
            is Number -> d.toDouble()
            else -> 0.25
        }
        return (seconds * 1000).toInt().coerceIn(0, 1000)
    }

    private fun window(): UIWindow? {
        val scenes = UIApplication.sharedApplication.connectedScenes.filterIsInstance<UIWindowScene>()
        return scenes.firstNotNullOfOrNull { it.keyWindow } ?: scenes.firstNotNullOfOrNull { it.windows.firstOrNull() as? UIWindow }
    }
}

/**
 * Told by the Swift host (iosApp/iOSApp.swift, `ComposeHost`) when the window
 * starts and ends changing size: the phone turning, or an iPad's window
 * resized. Also turns the other way up (landscape left to right), which
 * change nothing Compose sees.
 */
object ScreenTurns {
    /** Counts finished turns, for what depends on which way up the screen is. */
    internal var count by mutableIntStateOf(0)
        private set

    fun willTurn() = IosKeyboard.willTurn()

    fun didTurn() {
        IosKeyboard.didTurn()
        count++
    }
}

@Composable
internal actual fun Modifier.keyboardPadding(): Modifier {
    val target = IosKeyboard.height.toFloat()
    val ms = IosKeyboard.animationMs
    val shown = remember { Animatable(target) }
    LaunchedEffect(target) {
        if (ms <= 0) shown.snapTo(target) else shown.animateTo(target, tween(ms, easing = FastOutSlowInEasing))
    }
    // Read while measuring, so the animation lays out again without composing again.
    val insets = remember(shown) { KeyboardInsets(shown) }
    return windowInsetsPadding(insets)
}

private class KeyboardInsets(private val points: Animatable<Float, AnimationVector1D>) : WindowInsets {
    override fun getLeft(density: Density, layoutDirection: LayoutDirection) = 0
    override fun getTop(density: Density) = 0
    override fun getRight(density: Density, layoutDirection: LayoutDirection) = 0
    override fun getBottom(density: Density) = with(density) { points.value.coerceAtLeast(0f).dp.roundToPx() }
}
