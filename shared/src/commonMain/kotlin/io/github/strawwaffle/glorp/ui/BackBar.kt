package io.github.strawwaffle.glorp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Where back goes from a page, and how. */
@Stable
internal class BackTarget(val label: String, val go: () -> Unit)

/** The pages open inside a screen, innermost last: the screen's back row goes to the last one's parent. */
@Stable
internal class BackStack {
    val targets = mutableStateListOf<BackTarget>()
}

internal val LocalBackStack = staticCompositionLocalOf<BackStack?> { null }

/**
 * A screen in chat's place, with one back row on top ("‹ Menu", the menu's "‹ Chat"), or
 * while a page inside it is open (a settings section, a poll), back to
 * where that page came from ("‹ Settings"). iOS has no system Back, so this
 * row is the way out there; the edge swipe and Android's Back do the same
 * (see [BackTo]; the screen's own way out is the app's).
 */
@Composable
internal fun ScreenWithBack(label: String, onBack: () -> Unit, content: @Composable () -> Unit) {
    val stack = remember { BackStack() }
    val top = stack.targets.lastOrNull()
    Column(Modifier.fillMaxSize().background(Palette.Black)) {
        BackButton(top?.label ?: label, top?.go ?: onBack)
        Box(Modifier.fillMaxWidth().weight(1f)) {
            CompositionLocalProvider(LocalBackStack provides stack) { content() }
        }
    }
}

/**
 * While composed: a page inside a screen is open, and back (the screen's
 * back row, Android's Back, iOS's edge swipe) goes to [label] by [onBack].
 */
@Composable
internal fun BackTo(label: String, onBack: () -> Unit) {
    val current by rememberUpdatedState(onBack)
    val stack = LocalBackStack.current
    if (stack != null) {
        DisposableEffect(stack, label) {
            val target = BackTarget(label) { current() }
            stack.targets.add(target)
            onDispose { stack.targets.remove(target) }
        }
    }
    OnBack(enabled = true) { current() }
}

/** "‹ Settings": a chevron and where it goes, at least 48 dp tall. The one back control. */
@Composable
internal fun BackButton(label: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    Row(
        modifier.heightIn(min = 48.dp).clickable(onClickLabel = "Back to $label", onClick = onClick).padding(start = 6.dp, end = 16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(GlorpIcons.Back, contentDescription = null, tint = Palette.Blue, modifier = Modifier.size(26.dp))
        Text(label, color = Palette.Blue, fontSize = 15.sp)
    }
}
