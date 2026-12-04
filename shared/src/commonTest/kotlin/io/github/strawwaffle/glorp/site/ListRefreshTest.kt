package io.github.strawwaffle.glorp.site

import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpStatusCode
import kotlinx.coroutines.test.runTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull

/** Emotes and flairs read again while chat is open: a new list only when the site's changed. */
class ListRefreshTest {
    private val site = Site.guess("https://www.destiny.gg")
    private var emotesJson = """[{"prefix":"PEPE","image":[{"url":"https://cdn.destiny.gg/emotes/pepe.png","width":32,"height":32}]}]"""
    private var emotesCss = ".emote.PEPE { width: 32px; }"
    private var flairsJson = """[{"name":"flair1","color":"#FCE205"}]"""
    private var failing = false

    private val client = HttpClient(MockEngine { request ->
        val path = request.url.encodedPath
        when {
            failing -> respond("", HttpStatusCode.ServiceUnavailable)
            path.endsWith("emotes.json") -> respond(emotesJson, HttpStatusCode.OK)
            path.endsWith("emotes.css") -> respond(emotesCss, HttpStatusCode.OK)
            path.endsWith("flairs.json") -> respond(flairsJson, HttpStatusCode.OK)
            else -> respond("", HttpStatusCode.NotFound)
        }
    })

    @Test
    fun emotesOnlyWhenChanged() = runTest {
        val first = Emotes.fetch(client, site)
        assertEquals(listOf("PEPE"), first.all.map { it.prefix })
        assertNull(Emotes.fetchIfChanged(client, site, first), "the same files")
        emotesCss += "\n.emote.PEPE { height: 32px; }"
        val restyled = assertNotNull(Emotes.fetchIfChanged(client, site, first), "the stylesheet changed")
        emotesJson = emotesJson.dropLast(1) + """,{"prefix":"TDS","image":[{"url":"https://cdn.destiny.gg/emotes/tds.png","width":32,"height":32}]}]"""
        val added = assertNotNull(Emotes.fetchIfChanged(client, site, restyled))
        assertEquals(listOf("PEPE", "TDS"), added.all.map { it.prefix })
        assertNull(Emotes.fetchIfChanged(client, site, added))
        failing = true
        assertNull(Emotes.fetchIfChanged(client, site, added), "unreadable keeps the list")
    }

    @Test
    fun flairsOnlyWhenChanged() = runTest {
        val first = Flairs.fetch(client, site)
        assertEquals(0xFFFCE205, first.nameColor(listOf("flair1")))
        assertNull(Flairs.fetchIfChanged(client, site, first))
        flairsJson = """[{"name":"flair1","color":"#EE1F1F"}]"""
        val recoloured = assertNotNull(Flairs.fetchIfChanged(client, site, first))
        assertEquals(0xFFEE1F1F, recoloured.nameColor(listOf("flair1")))
        failing = true
        assertNull(Flairs.fetchIfChanged(client, site, recoloured))
    }
}
