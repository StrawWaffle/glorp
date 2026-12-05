package io.github.strawwaffle.glorp.community

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class ConvoTest {
    private val at = 1_764_945_000_000L // 2025-12-05T14:30:00Z

    @Test
    fun timesAsPolecatTakesThem() {
        assertEquals("2025-12-05T14:30Z", polecatTime(at))
        assertEquals("2025-12-05T14:30:07Z", polecatTime(at + 7_400))
        assertEquals(at, parsePolecatTime("2025-12-05T14:30Z"))
        assertEquals(at + 7_000, parsePolecatTime("2025-12-05T14:30:07Z"))
        assertNull(parsePolecatTime("yesterday"))
    }

    @Test
    fun pagesOfAConversation() {
        val page = parseConvo("""{"messages":[{"id":5,"date":$at,"nick":"a","flairs":"flair1","text":"hi"}],"next_after_id":5}""")!!
        assertEquals(listOf(PolecatLine(5, at, "a", listOf("flair1"), "hi")), page.lines)
        assertEquals(5L, page.next)
        assertNull(parseConvo("""{"messages":[],"next_after_id":null}""")!!.next)
        assertNull(parseConvo("not json"))
    }

    @Test
    fun convoLinks() {
        val (q, mutual) = polecatConvoOf("https://polecat.me/convo?from=2025-12-05T14:30Z&to=2025-12-05T15:00Z&users=a,b,bad name&mutual=true")!!
        assertEquals(ConvoQuery(listOf("a", "b"), at, at + 30 * 60_000), q)
        assertTrue(mutual)
        assertEquals(ConvoQuery(emptyList(), at, null) to false, polecatConvoOf("https://www.polecat.me/convo?from=2025-12-05T14:30Z"))
        assertNull(polecatConvoOf("https://polecat.me/mentions?usernames=a"))
        assertNull(polecatConvoOf("https://polecat.me/convo"))
    }

    @Test
    fun theMarkedLine() {
        val mark = ConvoMark("Someone", at, "hello there")
        assertTrue(mark.matches(PolecatLine(1, at + 900, "someone", emptyList(), " hello there")))
        assertFalse(mark.matches(PolecatLine(1, at + 3_000, "someone", emptyList(), "hello there")))
        assertFalse(mark.matches(PolecatLine(1, at, "someone", emptyList(), "other")))
    }
}
