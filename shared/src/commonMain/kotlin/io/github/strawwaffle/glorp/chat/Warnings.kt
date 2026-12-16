package io.github.strawwaffle.glorp.chat

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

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
    internal val trap by lazy { Trap(word) }
}

/** Mutelinks: [status] "on" or "all" mutes links for [duration]; "off" doesn't. [by] turned it on. */
data class Mutelinks(val status: String, val by: String?, val duration: String) {
    val active get() = status == "on" || status == "all"
}

/** Why a draft would get its sender in trouble. */
data class Warning(val kind: Kind, val what: String, val type: String, val duration: String) {
    enum class Kind { Nuke, Links, Alert }

    /** One line, for over the input. */
    val text: String
        get() {
            val penalty = if (type.startsWith("ban", ignoreCase = true)) "a $duration ban" else "a $duration mute"
            return when (kind) {
                Kind.Nuke -> "\"$what\" is nuked: $penalty."
                Kind.Links -> "Mutelinks is on. Posting a link gets you $penalty."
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

    /** What the draft would set off, the userscript's order: links, nukes, your own words. Null when nothing. */
    fun check(draft: String, alertWords: List<String> = emptyList()): Warning? =
        checkDraft(draft, mutelinks, nukes, alertWords)
}

private val whisperCommands = listOf("/w ", "/whisper ", "/msg ", "/message ", "/notify ", "/tell ", "/t ", "/r ", "/reply ")

// The userscript's link test: an address, or a word ending in a common top-level domain.
private val link = Regex("""(?:https?://|www\.)\S|\b[\w-]+\.(?:com|org|ru|net|uk|au|in|de|ir|ca|gov|be|tv|it|gg|io|ly|co|me)\b""", RegexOption.IGNORE_CASE)

internal fun checkDraft(
    draft: String,
    mutelinks: Mutelinks?,
    nukes: List<Nuke>,
    alertWords: List<String> = emptyList(),
): Warning? {
    val text = draft.trim()
    if (text.isEmpty()) return null
    val lower = text.lowercase()
    // Whispers and the app's own commands don't go to chat; `/me` does.
    if (whisperCommands.any { lower.startsWith(it) }) return null
    if (lower.startsWith("/") && !lower.startsWith("/me ")) return null
    if (mutelinks?.active == true && link.containsMatchIn(text)) {
        return Warning(Warning.Kind.Links, "links", "mute", mutelinks.duration)
    }
    nukes.firstOrNull { it.trap.catches(text) }?.let { return Warning(Warning.Kind.Nuke, it.word, it.type, it.duration) }
    alertWords.firstOrNull { it.isNotBlank() && Trap(it).catches(text) }?.let { return Warning(Warning.Kind.Alert, it, "", "") }
    return null
}
