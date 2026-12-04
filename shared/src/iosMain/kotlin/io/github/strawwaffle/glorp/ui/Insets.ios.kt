package io.github.strawwaffle.glorp.ui

import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.displayCutout
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.systemBars
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import platform.UIKit.UIApplication
import platform.UIKit.UIInterfaceOrientationLandscapeLeft
import platform.UIKit.UIInterfaceOrientationLandscapeRight
import platform.UIKit.UIWindowScene

/**
 * Sideways, the side away from the Dynamic Island (or notch) keeps off only
 * the rounded corners, not the whole safe area iOS reports for both sides.
 */
private val CORNER = 20.dp

@Composable
internal actual fun Modifier.screenPadding(): Modifier {
    val safe = WindowInsets.systemBars.union(WindowInsets.displayCutout)
    val island = islandOnLeft()
    val area = remember(safe, island) { SafeArea(safe, island, keyboardTakesBottom = false) }
    // Compose's own keyboard inset (in safeDrawing) is marked used only after
    // the keyboard's room is made from UIKit's word (see IosKeyboard), so that
    // a stale one can't take from it, nor be made room for again inside.
    return windowInsetsPadding(area).keyboardPadding().consumeWindowInsets(WindowInsets.safeDrawing)
}

@Composable
internal actual fun sidewaysKeepOut(): WindowInsets {
    val safe = WindowInsets.systemBars.union(WindowInsets.displayCutout)
    val island = islandOnLeft()
    return remember(safe, island) { SafeArea(safe, island, keyboardTakesBottom = true) }
}

/**
 * The safe area without the keyboard, the side away from the island only
 * [CORNER] in. With [keyboardTakesBottom], no room at the bottom while the
 * keyboard is up: it covers the home indicator, and the room for it was made
 * already.
 */
private class SafeArea(
    private val safe: WindowInsets,
    private val islandLeft: Boolean?,
    private val keyboardTakesBottom: Boolean,
) : WindowInsets {
    override fun getLeft(density: Density, layoutDirection: LayoutDirection): Int {
        val inset = safe.getLeft(density, layoutDirection)
        return if (islandLeft == false) minOf(inset, with(density) { CORNER.roundToPx() }) else inset
    }

    override fun getRight(density: Density, layoutDirection: LayoutDirection): Int {
        val inset = safe.getRight(density, layoutDirection)
        return if (islandLeft == true) minOf(inset, with(density) { CORNER.roundToPx() }) else inset
    }

    override fun getTop(density: Density) = safe.getTop(density)

    override fun getBottom(density: Density) =
        if (keyboardTakesBottom && IosKeyboard.height > 0.0) 0 else safe.getBottom(density)
}

/**
 * Which side the Dynamic Island or notch is on with the screen sideways: true
 * left, false right, null upright or not known (then both sides keep the
 * whole safe area, as before). Read again after every turn, both ways round.
 */
@OptIn(ExperimentalComposeUiApi::class)
@Composable
private fun islandOnLeft(): Boolean? {
    val turns = ScreenTurns.count
    val size = LocalWindowInfo.current.containerSize
    return remember(turns, size) { readIslandOnLeft() }
}

private fun readIslandOnLeft(): Boolean? {
    val scene = UIApplication.sharedApplication.connectedScenes.firstOrNull { it is UIWindowScene } as? UIWindowScene
        ?: return null
    // The interface's "landscape right" has the home button side on the right,
    // so the top of the phone, with the island, on the left.
    return when (scene.interfaceOrientation) {
        UIInterfaceOrientationLandscapeRight -> true
        UIInterfaceOrientationLandscapeLeft -> false
        else -> null
    }
}
