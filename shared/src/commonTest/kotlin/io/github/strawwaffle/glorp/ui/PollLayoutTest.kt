package io.github.strawwaffle.glorp.ui

import androidx.compose.ui.unit.dp
import kotlin.math.ceil
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** How polls are laid out, with every letter 8 dp wide, on a phone's 340 dp. */
class PollLayoutTest {
    private fun lay(vararg options: Int, hidden: Boolean = false, width: Int = 340) =
        layPoll(options.size, width.dp, hidden) { i, w -> ceil(options[i] * 8 / w.value).toInt() }

    @Test
    fun twoOptionsStayUnderEachOtherSoTheirBarsCompare() {
        val it = lay(3, 2)
        assertEquals(1, it.columns)
        assertEquals(false, it.under)
    }

    @Test
    fun fourShortOnesGoInTwoColumns() = assertEquals(listOf(listOf(0, 1), listOf(2, 3)), lay(4, 3, 5, 8).rows)

    @Test
    fun oneSentenceAmongShortOnesKeepsOneColumnWithVotes() {
        val it = lay(3, 2, 75, 7)
        assertEquals(1, it.columns)
        assertEquals(4, it.rows.size)
    }

    @Test
    fun longNamesGetTheWholeWidth() = assertTrue(lay(70, 72).under)

    @Test
    fun hiddenShortOnesGoSideBySide() {
        assertEquals(listOf(listOf(0, 1)), lay(3, 2, hidden = true).rows)
        assertEquals(3, lay(4, 4, 4, 4, 5, 5, 2, 5, 5, hidden = true).columns)
    }

    @Test
    fun aHiddenPollsLongNameTakesARowOfItsOwn() {
        val it = lay(3, 2, 75, 7, hidden = true)
        assertEquals(listOf(listOf(0, 1), listOf(2), listOf(3)), it.rows)
        assertEquals(setOf(listOf(2), listOf(3)), it.whole)
    }

    @Test
    fun aNarrowScreenKeepsOneColumn() = assertEquals(1, lay(4, 3, 5, 8, width = 240).columns)
}
