package io.github.strawwaffle.glorp.community

import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runCurrent
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Instant

class RustleSearchTest {
    /** Pages of [PAGE] messages counting down from [newest], [total] in all. */
    private class FakeSource(private val newest: Long = 1_000_000, private val total: Int = 1000) : RustleSource {
        val asked = ArrayList<Long?>()
        var reply: RustleReply<List<LogMessage>>? = null

        override suspend fun search(query: RustleQuery, searchAfter: Long?): RustleReply<List<LogMessage>> {
            asked += searchAfter
            reply?.let { return it }
            val first = searchAfter?.let { it - 1 } ?: newest
            val left = (first - (newest - total)).toInt().coerceAtLeast(0)
            val page = (0 until minOf(RustleApi.PAGE, left)).map { i ->
                val at = first - i
                LogMessage("Destinygg", "message $at", "ts", "someone", at)
            }
            return RustleReply.Ok(page, Quota(200, 150, 3600))
        }

        override suspend fun surrounds(message: LogMessage) = RustleReply.Ok(Surrounds(emptyList(), null), null)
        override suspend fun channels() = RustleReply.Ok(listOf("Destinygg"), null)
    }

    private val query = RustleQuery(username = "someone")

    @Test
    fun pagesOnUntilTheCapThenReplaces() {
        val scope = TestScope()
        val source = FakeSource()
        val state = SearchState(source, scope)
        state.search(query)
        scope.runCurrent()
        assertEquals(RustleApi.PAGE, state.results.size)
        assertTrue(state.hasMore)
        repeat(4) { state.more(); scope.runCurrent() }
        assertEquals(MAX_KEPT, state.results.size)
        assertTrue(state.capped)
        // Each page continues from the last message's searchAfter.
        assertEquals(listOf(null, 999_901L, 999_801L, 999_701L, 999_601L), source.asked)
        val generation = state.generation
        state.more()
        scope.runCurrent()
        assertEquals(RustleApi.PAGE, state.results.size)
        assertEquals(999_500L, state.results.first().searchAfter)
        assertEquals(generation + 1, state.generation)
    }

    @Test
    fun aShortPageIsTheLast() {
        val scope = TestScope()
        val source = FakeSource(total = 150)
        val state = SearchState(source, scope)
        state.search(query)
        scope.runCurrent()
        state.more()
        scope.runCurrent()
        assertEquals(150, state.results.size)
        assertFalse(state.hasMore)
        state.more()
        scope.runCurrent()
        assertEquals(2, source.asked.size)
    }

    @Test
    fun anEmptySearchAsksNothing() {
        val scope = TestScope()
        val source = FakeSource()
        val state = SearchState(source, scope)
        state.search(RustleQuery())
        scope.runCurrent()
        assertTrue(source.asked.isEmpty())
        assertNotNull(state.error)
    }

    @Test
    fun waitsOutTheLimit() {
        val scope = TestScope()
        val source = FakeSource()
        var now = 0L
        val state = SearchState(source, scope, now = { now })
        source.reply = RustleReply.Limited(Quota(200, 0, 7200))
        state.search(query)
        scope.runCurrent()
        assertEquals(7_200_000L, state.limitedUntil)
        source.reply = null
        state.search(query)
        scope.runCurrent()
        assertEquals(1, source.asked.size)
        now = 7_200_000L
        state.search(query)
        scope.runCurrent()
        assertEquals(2, source.asked.size)
        assertEquals(RustleApi.PAGE, state.results.size)
    }

    /** A day of someone's messages, and the lines around whichever one is asked for. */
    private class DaySource(private val day: List<LogMessage>) : RustleSource {
        val searched = ArrayList<Pair<RustleQuery, Long?>>()
        val around = ArrayList<LogMessage>()
        var reply: RustleReply<List<LogMessage>>? = null

        override suspend fun search(query: RustleQuery, searchAfter: Long?): RustleReply<List<LogMessage>> {
            searched += query to searchAfter
            reply?.let { return it }
            return RustleReply.Ok(day.filter { searchAfter == null || it.at < searchAfter }, null)
        }

        override suspend fun surrounds(message: LogMessage): RustleReply<Surrounds> {
            around += message
            return RustleReply.Ok(Surrounds(listOf(LogLine(message.at, message.username, message.text)), 0), null)
        }

        override suspend fun channels() = RustleReply.Ok(listOf("Destinygg"), null)
    }

    private fun logged(ts: String, text: String, nick: String = "roshampoe") =
        LogMessage("Destinygg", text, ts, nick, Instant.parse(ts).toEpochMilliseconds())

    private val ree = "REE I just got woken up for the third time this week"
    private val loggedDay = listOf(
        logged("2026-11-29T12:34:32.787Z", "he can probably change the audio"),
        logged("2026-11-29T12:33:22.100Z", "another line"),
        logged("2026-11-29T12:33:21.266Z", ree),
        logged("2026-11-29T12:30:00.000Z", ree),
    )

    /** As polecat gives it: to the second, the sender's name as typed. */
    private fun mention(at: Long, text: String = ree) =
        LogMessage("Destinygg", text, Instant.fromEpochMilliseconds(at).toString(), "RoShamPoe", at)

    @Test
    fun matchesTheSameTextWithinThreeSeconds() {
        // Exact to the second.
        assertEquals(loggedDay[2], matchLogged(loggedDay, mention(1795955601000)))
        // A few seconds off, either way.
        assertEquals(loggedDay[2], matchLogged(loggedDay, mention(1795955598500)))
        assertEquals(loggedDay[2], matchLogged(loggedDay, mention(1795955604000)))
        // Further off is another message.
        assertNull(matchLogged(loggedDay, mention(1795955605000)))
        // Spaces and case don't matter; other words do.
        assertEquals(loggedDay[2], matchLogged(loggedDay, mention(1795955601000, "  ree I just got  woken up for the third time this week")))
        assertNull(matchLogged(loggedDay, mention(1795955601000, "something else")))
        // Without the text, the nearest of the sender's messages.
        assertEquals(loggedDay[1], matchLogged(loggedDay, mention(1795955602000, "")))
    }

    @Test
    fun theLookupCoversBothDaysNearMidnight() {
        val midday = lookupQuery(mention(1795955601000))
        assertEquals("2026-11-29" to "2026-11-29", midday.startDate to midday.endDate)
        assertEquals("RoShamPoe", midday.username)
        assertEquals("", midday.text)
        val justAfter = lookupQuery(mention(Instant.parse("2026-11-30T00:00:01Z").toEpochMilliseconds()))
        assertEquals("2026-11-29" to "2026-11-30", justAfter.startDate to justAfter.endDate)
        val justBefore = lookupQuery(mention(Instant.parse("2026-11-29T23:59:58Z").toEpochMilliseconds()))
        assertEquals("2026-11-29" to "2026-11-30", justBefore.startDate to justBefore.endDate)
    }

    @Test
    fun onlyWholeSecondsAreLookedUp() {
        assertFalse(exactTime("2026-11-29T12:33:21Z"))
        assertFalse(exactTime("2026-11-29T12:33:21.000Z"))
        assertTrue(exactTime("2026-11-29T12:33:21.266Z"))
    }

    @Test
    fun opensAroundTheLoggedMessage() {
        val scope = TestScope()
        val source = DaySource(loggedDay)
        val state = SearchState(source, scope)
        state.openAround(mention(1795955601000)) { error("not wanted") }
        // The usual loading sheet while it looks.
        assertNotNull(state.context)
        assertNull(state.context?.surrounds)
        scope.runCurrent()
        // One search: the sender's day, from just past the time back.
        assertEquals<List<Pair<RustleQuery, Long?>>>(listOf(lookupQuery(mention(1795955601000)) to 1795955604001L), source.searched)
        assertEquals(listOf("2026-11-29T12:33:21.266Z"), source.around.map { it.ts })
        assertEquals("2026-11-29T12:33:21.266Z", state.context?.message?.ts)
        assertNotNull(state.context?.surrounds)
    }

    @Test
    fun anExactTimeOpensStraightAway() {
        val scope = TestScope()
        val source = DaySource(loggedDay)
        val state = SearchState(source, scope)
        state.openAround(loggedDay[0])
        scope.runCurrent()
        assertTrue(source.searched.isEmpty())
        assertEquals(listOf(loggedDay[0]), source.around)
    }

    @Test
    fun noMatchShowsThatDay() {
        val scope = TestScope()
        val source = DaySource(loggedDay)
        val state = SearchState(source, scope)
        var day: RustleQuery? = null
        state.openAround(mention(1795955601000, "not what they said")) { day = it }
        scope.runCurrent()
        assertTrue(source.around.isEmpty())
        assertNull(state.context)
        assertEquals(lookupQuery(mention(1795955601000)), day)
        assertEquals(day, state.query)
        assertEquals(loggedDay.drop(1), state.results)
        assertNotNull(state.error)
    }

    @Test
    fun aFailedLookupShowsTheDaysSearch() {
        val scope = TestScope()
        val source = DaySource(loggedDay)
        source.reply = RustleReply.Failed("Couldn't reach rustlesearch.dev", null)
        val state = SearchState(source, scope)
        var day: RustleQuery? = null
        state.openAround(mention(1795955601000)) { day = it }
        scope.runCurrent()
        assertNull(state.context)
        assertEquals(lookupQuery(mention(1795955601000)), state.query)
        assertEquals(state.query, day)
        assertEquals("Couldn't reach rustlesearch.dev", state.error)
    }

    @Test
    fun aLimitedLookupWaitsAndAsksNoMore() {
        val scope = TestScope()
        val now = 0L
        val source = DaySource(loggedDay)
        source.reply = RustleReply.Limited(Quota(200, 0, 3600))
        val state = SearchState(source, scope, now = { now })
        state.openAround(mention(1795955601000))
        scope.runCurrent()
        assertEquals(3_600_000L, state.limitedUntil)
        assertNull(state.context)
        // Until the refill, opening another asks nothing and shows the day's search.
        state.openAround(mention(1795955601000))
        scope.runCurrent()
        assertEquals(1, source.searched.size)
        assertEquals(lookupQuery(mention(1795955601000)), state.query)
    }
}
