package io.github.strawwaffle.glorp.chat

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlin.time.Clock

/**
 * A word or phrase as the d.gg utilities userscript matches them: text
 * anywhere in the message (ignoring case), or a pattern written `/like this/`.
 */
class Trap(raw: String) {
    private val typed = raw.trim()
    private val text = typed.lowercase()
    // The pattern keeps its case (`\S` isn't `\s`); IGNORE_CASE does the rest.
    private val pattern: Regex? = if (typed.length > 2 && typed.startsWith('/') && typed.endsWith('/')) {
        runCatching { Regex(typed.substring(1, typed.length - 1), RegexOption.IGNORE_CASE) }.getOrNull()
    } else null

    fun catches(message: String): Boolean =
        if (pattern != null) pattern.containsMatchIn(message) else text.isNotEmpty() && message.lowercase().contains(text)
}

/** A nuke a moderator has running: saying [word] gets you a [type] ("mute", "ban") for [duration]. */
data class Nuke(val word: String, val type: String, val duration: String) {
    // As the chat bot matches it (destinygg/chat-bot, nuke.js): the whole word only, unlike a
    // Trap, and read as a pattern even when plain. JavaScript's \b, which knows only ASCII letters.
    private val whole: Regex? by lazy {
        val t = word.trim()
        if (t.isEmpty() || (t.length > 2 && t.startsWith('/') && t.endsWith('/'))) null
        else runCatching { Regex("$EDGE(?:${t.lowercase()})$EDGE", RegexOption.IGNORE_CASE) }.getOrNull()
    }
    private val trap by lazy { Trap(word) }

    fun catches(message: String): Boolean = whole?.containsMatchIn(message) ?: trap.catches(message)
}

private const val EDGE = "(?:(?<![A-Za-z0-9_])(?=[A-Za-z0-9_])|(?<=[A-Za-z0-9_])(?![A-Za-z0-9_]))"

/**
 * Mutelinks as the chat bot has it, for [duration]: [status] "all" mutes any link, "on" one in a
 * message that names [by], "repeat" one posted in the last 10 minutes; "off" none.
 */
data class Mutelinks(val status: String, val by: String?, val duration: String) {
    val active get() = status == "on" || status == "all" || status == "repeat"
}

private const val ENDINGS = "com|org|ru|net|uk|au|in|de|ir|ca|gov|be|tv|it|gg|io|ly|co|me"
// Braces escaped: Android's own pattern engine is stricter than the one the tests run on.
private val linksIn = Regex("""(?:https?://|www\.)[^\s<>"\\\{\}]+|(?:[\w-]+\.)+(?:$ENDINGS)\b(?::\d+)?(?:/[^\s<>"\\\{\}]*)?""", RegexOption.IGNORE_CASE)
private val scheme = Regex("^https?://", RegexOption.IGNORE_CASE)

/**
 * The links in a message as the chat bot tells them apart (normalize-url.js): site and path, and
 * for a YouTube watch page its video. What follows a ? or # doesn't count.
 */
internal fun linkKeys(text: String): List<String> = linksIn.findAll(text).mapNotNull { found ->
    var l = found.value
    // The end of a sentence isn't the link's; a closing bracket is when it was opened in it.
    while (l.isNotEmpty() && l.last() in ".,:'?!#@|)]([") {
        if (l.last() == ')' && l.count { it == '(' } >= l.count { it == ')' }) break
        if (l.last() == ']' && l.count { it == '[' } >= l.count { it == ']' }) break
        l = l.dropLast(1)
    }
    l = l.replace(scheme, "")
    val host = l.takeWhile { it !in "/?#" }.substringAfterLast('@').substringBefore(':').lowercase()
    if (host.isEmpty()) return@mapNotNull null
    val rest = l.dropWhile { it !in "/?#" }.substringBefore('#')
    val video = if (host == "youtube.com" || host == "www.youtube.com") {
        rest.substringAfter('?', "").split('&').firstOrNull { it.startsWith("v=") }?.drop(2)?.takeIf { it.isNotEmpty() }
    } else null
    if (video != null) "youtube.com/watch?v=$video" else host + rest.substringBefore('?').ifEmpty { "/" }
}.toList()

/** The links posted in the last 10 minutes, as long as the bot remembers them for "!mutelinks repeat". */
class RecentLinks {
    /** Each link's key and when it was last posted. */
    var seen by mutableStateOf(emptyMap<String, Long>())
        private set

    fun note(text: String, at: Long) {
        if ('.' !in text) return
        val keys = linkKeys(text).filter { (seen[it] ?: 0) < at }
        if (keys.isEmpty()) return
        seen = seen.filterValues { at - it < TTL_MS } + keys.associateWith { at }
    }

    fun has(text: String, now: Long): Boolean = linkKeys(text).any { key -> seen[key]?.let { now - it < TTL_MS } == true }

    private companion object {
        const val TTL_MS = 600_000L
    }
}

/** Whether a message names [nick], as the bot tells (message-matching.js). */
private fun namesUser(text: String, nick: String) =
    Regex("(?:^|\\s)@?${Regex.escape(nick)}(?=$|\\s|[?!,]|\\.(?!\\S))", RegexOption.IGNORE_CASE).containsMatchIn(text)

/**
 * Why a draft would get its sender in trouble. For links, [what] is mutelinks' status and [by] who
 * it's about. [soft]: a note about links while mutelinks is on, for one it wouldn't catch; nothing is held back.
 */
data class Warning(val kind: Kind, val what: String, val type: String, val duration: String, val by: String? = null, val soft: Boolean = false) {
    enum class Kind { Nuke, Links, Alert }

    /** One line, for over the input. */
    val text: String
        get() {
            val penalty = if (type.startsWith("ban", ignoreCase = true)) "a $duration ban" else "a $duration mute"
            return when (kind) {
                Kind.Nuke -> "\"$what\" is nuked: $penalty."
                Kind.Links -> when {
                    what == "repeat" && soft -> "Repeated links get you $penalty right now. Glorp hasn't seen this one in the last 10 minutes."
                    what == "repeat" -> "This link was posted in the last 10 minutes. Repeating it gets you $penalty."
                    what == "on" && by != null -> "Mutelinks is on. A link in a message that names $by gets you $penalty."
                    else -> "Mutelinks is on. Posting a link gets you $penalty."
                }
                Kind.Alert -> "\"$what\" is one of your alert words."
            }
        }
}

/**
 * Nukes and mutelinks as they stand (filled by `VyneerTools`), and the check
 * of a draft against them. No banned phrases: destiny.gg's chat sends those
 * only to moderators, so nothing outside can follow them.
 */
class ModWatch {
    var nukes by mutableStateOf(emptyList<Nuke>())
    var mutelinks by mutableStateOf<Mutelinks?>(null)
    val links = RecentLinks()

    /** What the draft would set off, the userscript's order: links, nukes, your own words. Null when nothing. */
    fun check(draft: String, alertWords: List<String> = emptyList()): Warning? =
        checkDraft(draft, mutelinks, nukes, alertWords) { links.has(it, Clock.System.now().toEpochMilliseconds()) }
}

private val whisperCommands = listOf("/w ", "/whisper ", "/msg ", "/message ", "/notify ", "/tell ", "/t ", "/r ", "/reply ")

// The userscript's link test: an address, or a word ending in a common top-level domain.
private val link = Regex("""(?:https?://|www\.)\S|\b[\w-]+\.(?:com|org|ru|net|uk|au|in|de|ir|ca|gov|be|tv|it|gg|io|ly|co|me)\b""", RegexOption.IGNORE_CASE)

internal fun checkDraft(
    draft: String,
    mutelinks: Mutelinks?,
    nukes: List<Nuke>,
    alertWords: List<String> = emptyList(),
    repeats: (String) -> Boolean = { false },
): Warning? {
    val text = draft.trim()
    if (text.isEmpty()) return null
    val lower = text.lowercase()
    // Whispers and the app's own commands don't go to chat; `/me` does.
    if (whisperCommands.any { lower.startsWith(it) }) return null
    if (lower.startsWith("/") && !lower.startsWith("/me ")) return null
    var note: Warning? = null
    if (mutelinks?.active == true && link.containsMatchIn(text)) {
        val caught = when (mutelinks.status) {
            "repeat" -> repeats(text)
            "on" -> mutelinks.by == null || namesUser(text, mutelinks.by)
            else -> true
        }
        note = Warning(Warning.Kind.Links, mutelinks.status, "mute", mutelinks.duration, mutelinks.by, soft = !caught)
        if (caught) return note
    }
    nukes.firstOrNull { it.catches(text) }?.let { return Warning(Warning.Kind.Nuke, it.word, it.type, it.duration) }
    alertWords.firstOrNull { it.isNotBlank() && Trap(it).catches(text) }?.let { return Warning(Warning.Kind.Alert, it, "", "") }
    return note
}
