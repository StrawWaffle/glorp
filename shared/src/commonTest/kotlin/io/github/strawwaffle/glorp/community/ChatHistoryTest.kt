package io.github.strawwaffle.glorp.community

import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import kotlinx.coroutines.test.runTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

// In the shape of the Glorp API's /mentions and /convo (server/README.md), with made-up messages.
class ChatHistoryTest {
    @Test
    fun readsMentions() {
        val body = """{"mentions":[
            {"id":5,"nick":"someone","text":"Glorpy hello","at":1797360107174,"flairs":[]},
            {"id":6,"nick":"Bot","text":"Glorpy a link","at":1797360108000,"flairs":["protected","bot"]},
            {"id":7,"nick":"noat","text":"skipped"}
        ],"windowFrom":1794336784382}"""
        val (lines, from) = parseGlorpMentions(body)!!
        assertEquals(2, lines.size)
        assertEquals(ChatLogLine(5, 1797360107174, "someone", emptyList(), "Glorpy hello"), lines[0])
        assertEquals(listOf("protected", "bot"), lines[1].flairs)
        assertEquals(1794336784382, from)
    }

    @Test
    fun readsConvo() {
        val page = parseGlorpConvo("""{"messages":[{"id":179477702504200,"nick":"a","text":"hi","at":1794777025042,"flairs":["flair14"]}],"next":1794777025042}""")!!
        assertEquals(1, page.lines.size)
        assertEquals(1794777025042, page.next)
        assertNull(parseGlorpConvo("""{"messages":[],"next":null}""")!!.next)
        assertNull(parseGlorpConvo("not json"))
    }

    /** The Glorp API answering [api] (null: a 502), polecat.me answering an empty mentions list. */
    private fun client(api: String?, asked: MutableList<String>) = HttpClient(MockEngine { request ->
        asked += request.url.toString()
        val json = headersOf(HttpHeaders.ContentType, "application/json")
        when {
            request.url.host == "polecat.me" -> respond("[]", HttpStatusCode.OK, json)
            api == null -> respond("{}", HttpStatusCode.BadGateway, json)
            else -> respond(api, HttpStatusCode.OK, json)
        }
    })

    @Test
    fun theArchiveFirstThenPolecat() = runTest {
        val asked = mutableListOf<String>()
        val up = client("""{"mentions":[{"id":1,"nick":"a","text":"hi Glorp","at":1000,"flairs":[]}],"windowFrom":500}""", asked)
        val histories = ChatHistories(GlorpChat(up, "https://api.test"), Polecat(up))
        val (source, page) = histories.first { it.mentions("Glorp", emptyList()) }!!
        assertTrue(source is GlorpChat)
        assertEquals(1, page.lines.size)
        assertTrue(page.ended, "fewer than a page: nothing older")
        assertEquals(500, (source as GlorpChat).windowFrom)
        assertTrue(asked.single().startsWith("https://api.test/mentions?nick=Glorp&before="), asked.single())

        // Older pages ask before the oldest line loaded.
        source.mentions("Glorp", page.lines)
        assertTrue(asked.last().endsWith("before=1000"), asked.last())

        asked.clear()
        val down = client(null, asked)
        val fallback = ChatHistories(GlorpChat(down, "https://api.test"), Polecat(down))
        val (other, _) = fallback.first { it.mentions("Glorp", emptyList()) }!!
        assertTrue(other is Polecat)
        assertEquals(2, asked.size)
    }

    @Test
    fun convoCarriesOnFromTheLastLinesTime() = runTest {
        val asked = mutableListOf<String>()
        val api = GlorpChat(client("""{"messages":[],"next":null}""", asked), "https://api.test/")
        api.convo(listOf("a", "b"), 1000, null, 2000)
        assertEquals("https://api.test/convo?from=1000&users=a%2Cb&after=2000", asked.single())
        assertEquals(1234, api.after(ChatLogLine(99, 1234, "a", emptyList(), "x")))
    }
}
