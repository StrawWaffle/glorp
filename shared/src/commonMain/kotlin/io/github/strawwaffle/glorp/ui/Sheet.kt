package io.github.strawwaffle.glorp.ui

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SheetState
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/**
 * Every sheet in the app: Material's bottom sheet, its content no taller
 * than the window.
 *
 * On iOS, a sheet opened after the phone turned sideways (with the layout
 * first built upright) was measured with no height limit, and a list or a
 * scrolling column in it then threw ("Vertically scrollable component was
 * measured with an infinity maximum height constraints"), which closed the
 * app. Bounded here, the content measures the same as before wherever the
 * sheet has a limit of its own (the window is the most it ever gives), and
 * still has one where it doesn't.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun GlorpSheet(
    onDismissRequest: () -> Unit,
    sheetState: SheetState = rememberModalBottomSheetState(),
    containerColor: Color = Palette.Navy,
    content: @Composable ColumnScope.() -> Unit,
) {
    val tallest = windowHeight()
    ModalBottomSheet(onDismissRequest = onDismissRequest, sheetState = sheetState, containerColor = containerColor) {
        Column(Modifier.fillMaxWidth().heightIn(max = tallest), content = content)
    }
}

/** The window's height, or a phone's if it isn't known yet. */
@Composable
internal fun windowHeight(): Dp {
    val px = LocalWindowInfo.current.containerSize.height
    return if (px > 0) with(LocalDensity.current) { px.toDp() } else FALLBACK_HEIGHT
}

private val FALLBACK_HEIGHT = 800.dp
