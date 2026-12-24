package io.github.strawwaffle.glorp.community

import io.github.strawwaffle.glorp.chat.chatJson
import kotlinx.serialization.json.JsonObject
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

class RadioApiTest {
    private val snapshot = """
        {"station":{"slug":"main","name":"DGG Radio","owner":null},"serverTime":"2026-12-05T12:00:10.000Z","revision":42,"onAir":true,
         "listenerCount":7,"me":{"id":"u1","username":"Acorn"},
         "current":{"id":"q1","media":{"id":"m1","provider":"youtube","providerMediaId":"abcdefghijk","canonicalUrl":"https://www.youtube.com/watch?v=abcdefghijk",
           "title":"Sunset Drive","artist":"Neon Pines","durationSeconds":188,"thumbnailUrl":null},
           "requestedBy":{"id":"u2","username":"MoonPie"},"startedAt":"2026-12-05T12:00:00.000Z","upvotes":3,"downvotes":1,"myVote":1},
         "queue":[{"id":"q2","media":{"id":"m2","provider":"soundcloud","providerMediaId":"9","canonicalUrl":"https://soundcloud.com/a/b","title":"Low Tide","artist":"Harbor","durationSeconds":200,"thumbnailUrl":"https://x/y.jpg"},
           "requestedBy":null,"startedAt":null,"upvotes":0,"downvotes":0,"myVote":0,"away":true}],
         "myQueue":[],"inQueue":false,"stillHere":{"expiresAt":"2026-12-05T12:01:00.000Z"},"queueNotice":null,
         "myNotices":[{"queueItemId":"q9","title":"Old","artist":"x","message":"Played too recently","removedAt":"2026-12-05T11:00:00.000Z"}]}
    """.trimIndent()

    @Test
    fun aStationAsTheAppReadsIt() {
        val now = kotlin.time.Instant.parse("2026-12-05T12:00:05.000Z").toEpochMilliseconds()
        val s = parseRadioSnapshot(chatJson.parseToJsonElement(snapshot) as JsonObject, now)!!
        assertEquals("main", s.slug)
        assertEquals(42L, s.revision)
        assertEquals(5_000L, s.clockOffsetMs)
        assertEquals("Acorn", s.me)
        assertEquals("Sunset Drive", s.current!!.media.title)
        assertEquals("MoonPie", s.current!!.requestedBy)
        assertEquals(1, s.current!!.myVote)
        assertEquals("soundcloud", s.queue.single().media.provider)
        assertTrue(s.queue.single().away)
        assertNull(s.queue.single().requestedBy)
        assertEquals(kotlin.time.Instant.parse("2026-12-05T12:01:00.000Z").toEpochMilliseconds(), s.stillHereUntil)
        assertEquals("Played too recently", s.myNotices.single().message)
    }

    private fun limitOf(fields: String): RadioLimit? =
        parseRadioSnapshot(chatJson.parseToJsonElement("""{"station":{"slug":"main"}$fields}""") as JsonObject, 0)!!.limit

    @Test
    fun aStationsLengthLimit() {
        val limit = limitOf(""","settings":{"maxDurationSeconds":480},"durationLimit":{"seconds":480,"people":5}""")!!
        assertEquals("Tracks can be up to 8:00 long.", limit.text)
        assertNull(limit.note(480))
        assertEquals("over the 8:00 limit", limit.note(481))
        assertTrue(limit.refuses(481))
        assertNull(limitOf(""))
    }

    @Test
    fun aLimitSharedAmongTheQueue() {
        val limit = limitOf(""","settings":{"maxDurationSeconds":600},"durationLimit":{"seconds":300,"people":2}""")!!
        assertEquals("Tracks can be up to 10:00 long. With 2 in the queue it's 5:00 for now; longer ones wait until the queue is smaller.", limit.text)
        assertNull(limit.note(300))
        assertEquals("over 5:00 for now, waits", limit.note(301))
        assertTrue(!limit.refuses(600))
        assertEquals("over the 10:00 limit", limit.note(601))
    }

    @Test
    fun aStationsRulesAndWhatItSaysOfItself() {
        val s = parseRadioSnapshot(chatJson.parseToJsonElement("""{"station":{"slug":"main"},"settings":{"description":"One.\n\nTwo.","targetCountry":"AE"},
            "rules":[{"id":"1","name":"No AI music","description":"Skipped.","station":null},{"id":"2","name":"Be civil","description":"","station":{"slug":"x","name":"Late Night"}}]}""") as JsonObject, 0)!!
        assertEquals("One.\n\nTwo.", s.description)
        assertEquals(listOf(RadioRule("No AI music", "Skipped.", null), RadioRule("Be civil", "", "Late Night")), s.rules)
        assertEquals("AE", s.country)
    }

    @Test
    fun whatTheStationWouldRefuse() {
        val s = parseRadioSnapshot(chatJson.parseToJsonElement("""{"station":{"slug":"main"},"settings":{"maxDurationSeconds":480,"targetCountry":"AE"}}""") as JsonObject, 0)!!
        fun result(seconds: Int, regions: RadioRegions?) = RadioSearchResult("youtube", "https://www.youtube.com/watch?v=abcdefghijk", "T", "A", seconds, null, regions)
        assertNull(s.refusal(result(200, null)))
        assertNull(s.refusal(result(200, RadioRegions(null, setOf("DE")))))
        assertNull(s.refusal(result(200, RadioRegions(setOf("AE"), null))))
        assertEquals("blocked in the station's country (AE)", s.refusal(result(200, RadioRegions(null, setOf("AE")))))
        assertEquals("blocked in the station's country (AE)", s.refusal(result(200, RadioRegions(setOf("US"), null))))
        assertEquals("blocked in the station's country (AE)", s.refusal(result(200, RadioRegions(emptySet(), null))))
        assertEquals("over the 8:00 limit", s.refusal(result(500, null)))
        assertEquals("abcdefghijk", result(1, null).youtubeId)
        assertEquals("abcdefghijk", result(1, null).copy(url = "https://youtu.be/abcdefghijk").youtubeId)
    }

    @Test
    fun theConnectedPagesToken() {
        assertEquals("t0k%en" to "Some Name", radioConnected(RadioApi.CONNECTED + "#token=t0k%25en&expiresAt=2027-01-01T00%3A00%3A00Z&username=Some%20Name"))
        assertNull(radioConnected(RadioApi.CONNECTED + "#cancelled=1"))
        assertNull(radioConnected("https://example.com/#token=x"))
    }
}
