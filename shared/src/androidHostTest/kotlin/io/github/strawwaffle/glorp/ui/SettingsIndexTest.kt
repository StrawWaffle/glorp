package io.github.strawwaffle.glorp.ui

import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * Keeps the settings search's index (SETTINGS_INDEX) in step with the rows:
 * every titled row on the Settings pages has an entry, and every entry still
 * has its row. Reads the screens' source, so a new row can't slip by.
 */
class SettingsIndexTest {
    private val ui = listOf("src/commonMain/kotlin/io/github/strawwaffle/glorp/ui", "shared/src/commonMain/kotlin/io/github/strawwaffle/glorp/ui")
        .map(::File).first { it.isDirectory }

    /** The source of the Settings pages: SettingsScreen.kt, LookSettings.kt and RadioScreen.kt's RadioSettings. */
    private fun settingsSource(): String {
        val radio = File(ui, "RadioScreen.kt").readText()
        val start = radio.indexOf("internal fun RadioSettings(")
        assertTrue(start >= 0, "RadioSettings not found")
        val end = radio.indexOf("\n}\n", start)
        return File(ui, "SettingsScreen.kt").readText() + File(ui, "LookSettings.kt").readText() + radio.substring(start, end)
    }

    private fun rowTitles(): Set<String> =
        Regex("""\b(?:SwitchRow|Choices|ColourRow|WordsSetting|LinkRow|found)\(\s*"([^"]*)"""")
            .findAll(settingsSource()).map { it.groupValues[1] }.toSet()

    @Test
    fun everyRowIsInTheIndexAndBack() {
        val rows = rowTitles()
        val index = SETTINGS_INDEX.map { it.title }.toSet()
        assertTrue(rows.size > 60, "found only ${rows.size} rows; has the way rows are written changed?")
        assertEquals(emptySet(), rows - index, "rows missing from SETTINGS_INDEX (SettingsSearch.kt)")
        assertEquals(emptySet(), index - rows, "SETTINGS_INDEX entries with no row")
    }

    @Test
    fun entriesAreUnique() {
        val keys = SETTINGS_INDEX.map { it.section to it.title }
        assertEquals(keys.size, keys.toSet().size)
        for (e in SETTINGS_INDEX) e.under?.let { under -> assertTrue(SETTINGS_INDEX.any { it.section == e.section && it.title == under }, "${e.title}: no row $under") }
    }
}
