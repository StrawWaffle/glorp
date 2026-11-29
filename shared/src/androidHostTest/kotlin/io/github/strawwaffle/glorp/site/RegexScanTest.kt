package io.github.strawwaffle.glorp.site

import kotlin.test.Test
import kotlin.test.assertEquals

/** The single-matcher scan finds what `findAll` finds, look-behinds and empty groups included. */
class RegexScanTest {
    private val css = """
        .emote.A{width:28px}.emote.B:hover::before{content:"x"}
        /* note */ .text > .emote.C { animation: spin 1s steps(4) }
        @keyframes spin { 0% { background-position: 0 } 100% { background-position: -112px } }
        .chat-lines .emote.D + .emote.E{margin-left:-4px}
    """.trimIndent()

    private val patterns = listOf(
        Regex("""(?:^|(?<=\}))\s*(?:\.text\s*>\s*)?\.emote\.([A-Za-z0-9_-]+)(:hover)?(::?(?:before|after))?\s*\{([^{}]*)\}"""),
        Regex("""@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}"""),
        Regex("""(?:^|(?<=[}]))([^{}@]+)\{([^{}]*)\}"""),
    )

    @Test
    fun matchesFindAll() {
        for (pattern in patterns) {
            assertEquals(pattern.findAll(css).map { it.groupValues }.toList(), pattern.groupsOfAll(css), pattern.pattern)
        }
    }

    /** The same on the site's real stylesheet, when one is given (`-Pglorp.emotes=<dir>`, as [RealStylesheetTest]). */
    @Test
    fun matchesFindAllOnTheRealStylesheet() {
        val dir = System.getProperty("glorp.emotes")?.let { java.io.File(it) } ?: return
        val real = java.io.File(dir, "emotes.css").readText().replace(Regex("""(?s)/\*.*?\*/"""), "")
        for (pattern in patterns) {
            val found = pattern.groupsOfAll(real)
            assertEquals(pattern.findAll(real).map { it.groupValues }.toList(), found, pattern.pattern)
            println("${found.size} matches: ${pattern.pattern.take(40)}")
        }
    }
}
