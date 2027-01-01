package io.github.strawwaffle.glorp.chat

import io.github.strawwaffle.glorp.site.readModstate
import io.github.strawwaffle.glorp.site.readMutelinks
import io.github.strawwaffle.glorp.site.readNukes
import io.github.strawwaffle.glorp.site.readStamps
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class WarningsTest {
    private val nukes = listOf(Nuke("Glorp", "mute", "10m"))
    private val on = Mutelinks("on", "RiN_LuX", "10m")

    @Test
    fun trapsMatchAsTheUserscriptDoes() {
        assertTrue(Trap("YKY pepe").catches("lol yky PEPE"))
        assertTrue(Trap("/f[o0]+bar/").catches("F00BAR"))
        assertFalse(Trap("/f[o0]+bar/").catches("fbar"))
        // Text anywhere, not only whole words.
        assertTrue(Trap("glorp").catches("glorpy"))
        // A broken pattern is plain text.
        assertTrue(Trap("/a(b/").catches("x /a(b/ y"))
        // A pattern keeps its case: \S is "not a space", not \s.
        assertTrue(Trap("""/x\Sy/""").catches("XAY"))
        assertFalse(Trap("""/x\Sy/""").catches("x y"))
        assertTrue(Trap("""/^\D+$/""").catches("glorp"))
        assertFalse(Trap("""/\W/""").catches("glorp"))
    }

    @Test
    fun linksComeBeforeNukes() {
        assertEquals(Warning.Kind.Links, checkDraft("glorp @rin_lux https://x.com/a", on, nukes)?.kind)
        assertEquals(Warning.Kind.Nuke, checkDraft("GLORP", on, nukes)?.kind)
        assertEquals("10m", checkDraft("glorp", null, nukes)?.duration)
        assertNull(checkDraft("hello", on, nukes))
    }

    @Test
    fun linksOnlyWhileMutelinksIsOn() {
        assertEquals(false, checkDraft("RiN_LuX see example.com", on, emptyList())?.soft)
        assertNull(checkDraft("see example.com", Mutelinks("off", null, "10m"), emptyList()))
        assertNull(checkDraft("no link here.", on, emptyList()))
    }

    // The same cases as scripts/userscript-test/warnings.test.cjs, from here to the next.
    @Test
    fun nukesCatchTheWholeWordOnly() {
        assertFalse(Nuke("cat", "mute", "10m").catches("a category"))
        assertTrue(Nuke("cat", "mute", "10m").catches("a Cat."))
        assertTrue(Nuke("cat", "mute", "10m").catches("caté"))
        assertTrue(Nuke("a(b", "mute", "10m").catches("say a(b now"))
        assertTrue(Nuke("/gr+ug/", "ban", "1h").catches("xGRRUGx"))
    }

    @Test
    fun mutelinksOnHoldsBackOnlyWhenItNamesTheModerator() {
        for (t in listOf("RiN_LuX x.com/a", "x.com/a @rin_lux, look", "x.com/a rin_lux.")) assertEquals(false, checkDraft(t, on, nukes)?.soft, t)
        for (t in listOf("x.com/a", "x.com/a RiN_LuXury", "x.com/a rin_lux.exe")) assertEquals(true, checkDraft(t, on, nukes)?.soft, t)
        assertEquals(Warning.Kind.Nuke, checkDraft("glorp x.com/a", on, nukes)?.kind)
        assertEquals(false, checkDraft("x.com/a", Mutelinks("on", null, "1m"), emptyList())?.soft)
        assertEquals("Mutelinks is on. A link in a message that names RiN_LuX gets you a 10m mute.", checkDraft("x.com/a", on, nukes)?.text)
    }

    @Test
    fun linksAreToldApartAsTheChatBotDoes() {
        assertEquals(listOf("example.com/"), linkKeys("https://Example.com"))
        assertEquals(listOf("x.com/a/status/1", "kick.com/xqc"), linkKeys("see https://x.com/a/status/1?s=20#m. and (kick.com/xqc), ok"))
        assertEquals(listOf("en.wikipedia.org/wiki/A_(b)"), linkKeys("https://en.wikipedia.org/wiki/A_(b)"))
        assertEquals(List(2) { "youtube.com/watch?v=abc" }, linkKeys("https://www.youtube.com/watch?t=1&v=abc https://youtube.com/watch?v=abc"))
        assertEquals(listOf("youtu.be/abc", "www.youtube.com/@x"), linkKeys("https://youtu.be/abc?t=1 https://www.youtube.com/@x"))
        assertEquals(emptyList(), linkKeys("no link... here"))
    }

    @Test
    fun mutelinksRepeatHoldsBackALinkFromTheLastTenMinutes() {
        val links = RecentLinks()
        val now = 10_000_000L
        val repeat = Mutelinks("repeat", null, "10m")
        fun check(t: String) = checkDraft(t, repeat, emptyList()) { links.has(it, now) }
        links.note("https://x.com/old", now - 600_001)
        links.note("https://x.com/a?s=20", now - 60_000)
        assertEquals("This link was posted in the last 10 minutes. Repeating it gets you a 10m mute.", check("look https://x.com/a")?.text)
        assertEquals("Repeated links get you a 10m mute right now. Glorp hasn't seen this one in the last 10 minutes.", check("https://x.com/old")?.text)
        assertEquals(true, check("https://x.com/old")?.soft)
        links.note("https://x.com/old", now - 5_000)
        links.note("https://x.com/old", now - 900_000)
        assertEquals(false, check("https://x.com/old")?.soft)
        assertNull(check("no link"))
    }

    @Test
    fun whispersAndCommandsArentChecked() {
        assertNull(checkDraft("/w bob glorp", on, nukes))
        assertNull(checkDraft("/ignore glorp", on, nukes))
        assertEquals(Warning.Kind.Nuke, checkDraft("/me says glorp", on, nukes)?.kind)
    }

    @Test
    fun readsVyneerMe() {
        assertEquals(
            mapOf("mutelinks" to 1794962546748, "nukes" to 1795144303307),
            readStamps(chatJson.parseToJsonElement("""{"mutelinks":1794962546748,"nukes":1795144303307}""")),
        )
        assertEquals(
            listOf(Nuke("test", "meganuke", "10m")),
            readNukes(chatJson.parseToJsonElement("""{"data":[{"time":"2020-03-20T14:28:23","type":"meganuke","duration":"10m","word":"test"}],"updatedAt":1}""")),
        )
        assertEquals(
            Mutelinks("off", "RiN_LuX", "10m"),
            readMutelinks(chatJson.parseToJsonElement("""{"data":[{"duration":"10m","status":"off","time":"x","user":"RiN_LuX"}],"updatedAt":1}""")),
        )
        assertEquals(Mutelinks("off", null, ""), readMutelinks(chatJson.parseToJsonElement("""{"data":[],"updatedAt":1}""")))
    }

    @Test
    fun readsTheArchivesModstate() {
        val body = """{"nukes":[{"word":"omgBruh","type":"mute","duration":"10m","by":"Fajosu","at":1,"until":2},
            {"word":"/gr+ug/","type":"ban","duration":"1h"},{"word":""}],
            "mutelinks":{"status":"all","duration":"1m","user":"RiN_LuX","at":1},"updatedAt":1,"stale":false}"""
        val (nukes, mutelinks) = readModstate(chatJson.parseToJsonElement(body))!!
        assertEquals(listOf(Nuke("omgBruh", "mute", "10m"), Nuke("/gr+ug/", "ban", "1h")), nukes)
        assertEquals(Mutelinks("all", "RiN_LuX", "1m"), mutelinks)
        assertTrue(mutelinks.active)
        // Nothing said about mutelinks for a week: off.
        assertEquals(Mutelinks("off", null, ""), readModstate(chatJson.parseToJsonElement("""{"nukes":[],"mutelinks":null}"""))!!.second)
        // The archive's chat is stale: vyneer.me is asked instead.
        assertNull(readModstate(chatJson.parseToJsonElement("""{"nukes":[],"mutelinks":null,"stale":true}""")))
        assertNull(readModstate(chatJson.parseToJsonElement("""{"error":"x"}""")))
    }
}
