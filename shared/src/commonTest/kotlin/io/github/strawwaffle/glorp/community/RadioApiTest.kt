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

    @Test
    fun theConnectedPagesToken() {
        assertEquals("t0k%en" to "Some Name", radioConnected(RadioApi.CONNECTED + "#token=t0k%25en&expiresAt=2027-01-01T00%3A00%3A00Z&username=Some%20Name"))
        assertNull(radioConnected(RadioApi.CONNECTED + "#cancelled=1"))
        assertNull(radioConnected("https://example.com/#token=x"))
    }
}
