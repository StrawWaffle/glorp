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

// In the shape of linkers.ooo's /api/media-links (2026-11-25), with made-up posts.
class LinkersTest {
    @Test
    fun readsAPage() {
        val body = """{"links":[
            {"id":11,"timestamp":"2026-11-25T09:40:14.000Z","user":"Kettle","message":"look https://example.com/a.jpg","user_flairs":["flair13","subscriber"],
             "url":"https://example.com/a.jpg","mediaType":"image","nsfw":false,"reactions":{"@":{"count":2,"users":["MoonPie","Rook"]},"HUH":{"count":5,"users":[]}}},
            {"id":12,"timestamp":"2026-11-25T09:32:29.000Z","user":"Bot","message":"a video","user_flairs":[],
             "url":"https://youtu.be/abcdefghijk","mediaType":"youtube","nsfw":true,"reactions":{}},
            {"id":13,"user":"NoTime","url":"https://example.com","mediaType":"image"}
        ],"limit":20,"offset":26,"hasMore":true}"""
        val page = parseLinksPage(body, asked = 0)!!
        assertEquals(26, page.next)
        assertEquals(true, page.hasMore)
        assertEquals(2, page.posts.size)
        val first = page.posts[0]
        assertEquals(1795599614000L, first.at)
        assertEquals(listOf("flair13", "subscriber"), first.flairs)
        assertEquals("image", first.kind)
        // Most used first.
        assertEquals(listOf("HUH", "@"), first.reactions.map { it.name })
        assertEquals(listOf("MoonPie", "Rook"), first.reactions[1].users)
        assertEquals(true, page.posts[1].nsfw)
    }

    @Test
    fun picturesComeFromLinkersSavedCopy() {
        val body = """{"links":[{"id":21,"timestamp":"2026-11-25T01:44:48.000Z","user":"Kettle","message":"x","user_flairs":[],
            "url":"https://www.reddit.com/r/x/comments/abc/","previewUrl":"https://i.redd.it/abc.jpeg","mediaType":"image","nsfw":false,"reactions":{}}],"hasMore":false}"""
        assertEquals("https://i.redd.it/abc.jpeg", parseLinksPage(body, 0)!!.posts[0].previewUrl)
        assertEquals(
            "https://linkers.ooo/api/media-proxy?url=https%3A%2F%2Fcdn.discordapp.com%2Fa%2Fb.png%3Fex%3D1%26is%3D2",
            Linkers.savedPicture("https://cdn.discordapp.com/a/b.png?ex=1&is=2"),
        )
    }

    @Test
    fun withoutAnOffsetTheNextPageFollowsThisOne() {
        assertEquals(40, parseLinksPage("""{"links":[],"hasMore":false}""", asked = 20)!!.next)
    }

    @Test
    fun readsReactionMessages() {
        val body = """{"messages":[{"id":1,"timestamp":"2026-11-25T09:41:19.000Z","user":"MoonPie","message":"Kettle HUH","message_type":"MSG","user_flairs":["flair1"]}]}"""
        assertEquals(listOf(ReactionMessage(1795599679000L, "MoonPie", listOf("flair1"), "Kettle HUH")), parseReactionMessages(body))
    }

    @Test
    fun rejectsOtherShapes() {
        assertNull(parseLinksPage("""{"error":"nope"}""", 0))
        assertNull(parseLinksPage("not json", 0))
        assertNull(parseReactionMessages("[]"))
    }

    @Test
    fun waitsAsTheHeadersSay() {
        val now = 1_795_600_000_000L
        assertEquals(now + 30_000, restUntil(now, retryAfter = 30, reset = null))
        // X-RateLimit-Reset as a time: linkers.ooo sends epoch seconds.
        assertEquals(now + 45_000, restUntil(now, retryAfter = null, reset = 1_795_600_045L))
        assertEquals(now + 20_000, restUntil(now, retryAfter = null, reset = 20))
        assertEquals(now + 60_000, restUntil(now, retryAfter = null, reset = null))
    }

    /** The archive answering when [archiveUp], linkers.ooo always, each with one post. */
    private fun client(archiveUp: Boolean, asked: MutableList<String>) = HttpClient(MockEngine { request ->
        asked += request.url.encodedPath
        val json = headersOf(HttpHeaders.ContentType, "application/json")
        val post = """{"links":[{"id":%d,"timestamp":"2026-11-25T09:40:14.000Z","user":"a","url":"https://x.com/a/status/1","mediaType":"twitter"}],"offset":20,"hasMore":true}"""
        when {
            request.url.host == "linkers.ooo" -> respond(post.replace("%d", "2"), HttpStatusCode.OK, json)
            archiveUp && request.url.encodedPath.endsWith("/reactions") -> respond("""{"messages":[]}""", HttpStatusCode.OK, json)
            archiveUp -> respond(post.replace("%d", "1"), HttpStatusCode.OK, json)
            else -> respond("{}", HttpStatusCode.BadGateway, json)
        }
    })

    @Test
    fun theArchiveFirstAndAListKeepsItsSource() = runTest {
        val asked = mutableListOf<String>()
        val up = Linkers(client(true, asked), "https://api.test")
        val first = up.page(LinksQuery(), 0)!!
        assertTrue(first.archive && first.posts[0].archive)
        assertEquals(listOf("/links"), asked)
        assertEquals(emptyList(), up.reactions(first.posts[0]))
        assertEquals("/links/1/reactions", asked.last())

        asked.clear()
        val down = Linkers(client(false, asked), "https://api.test")
        val fallback = down.page(LinksQuery(), 0)!!
        assertEquals(false, fallback.archive)
        assertEquals(listOf("/links", "/api/media-links"), asked)
        // A list that began at the archive doesn't carry on at linkers.ooo: the offsets differ.
        asked.clear()
        assertNull(down.page(LinksQuery(), 20, from = true))
        assertEquals(listOf("/links"), asked)
        // And one that began at linkers.ooo stays there.
        asked.clear()
        down.page(LinksQuery(), 20, from = false)
        assertEquals(listOf("/api/media-links"), asked)
    }
}
