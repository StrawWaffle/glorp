package io.github.strawwaffle.glorp.chat

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import io.github.strawwaffle.glorp.ui.MAX_MESSAGE
import androidx.compose.runtime.setValue
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.TextFieldValue

/**
 * What the input needs that outlives the input itself: the draft (kept
 * through rotation, picture in picture and signing in again), the history,
 * the ignore and highlight lists and the suggestion lists. The view model
 * holds it.
 */
class ChatInputState(
    prefs: ChatPrefs,
    val completer: Completer = Completer(),
    val settings: ChatSettings = ChatSettings(prefs),
) {
    var draft by mutableStateOf(TextFieldValue())

    val history = InputHistory(prefs)
    val ignored = NickSet(settings, "ignorenicks")
    val highlighted = NickSet(settings, "highlightnicks")
    val tags = Tags(settings)

    /** What the site's settings have no place for, kept on this phone. */
    val options = LocalOptions(prefs)

    /** Someone tapped in chat, whose sheet is open; null when none. */
    var tappedNick by mutableStateOf<String?>(null)
        private set

    /** The message long-pressed to open the sheet, if it was opened that way. */
    var tappedLine by mutableStateOf<ChatLine?>(null)
        private set

    /** An emote tapped in chat (or held in the picker), whose card is open; null when none. */
    var tappedEmote by mutableStateOf<String?>(null)
        private set

    fun openEmote(prefix: String) {
        tappedEmote = prefix
    }

    fun closeEmote() {
        tappedEmote = null
    }

    /** The site's favourite emotes (`favoriteemotes`), first in the picker; kept with the account. */
    val favoriteEmotes: List<String> get() = settings.list("favoriteemotes")

    fun setFavorite(prefix: String, on: Boolean) {
        val now = favoriteEmotes
        settings.setList("favoriteemotes", if (on) (now - prefix) + prefix else now - prefix)
    }

    /** Puts [prefix] in the draft at the caret, as the site's emote card does, and the caret in the input. */
    fun addEmote(prefix: String) = mention(prefix)

    /** Bumped to ask the input to take focus and show the keyboard. */
    var focusRequests by mutableIntStateOf(0)
        private set

    /** The requests the input has acted on: each one only once, not on every return to chat. */
    var focusHandled = 0

    fun openUser(nick: String, line: ChatLine? = null) {
        tappedNick = nick
        tappedLine = line
    }

    fun closeUser() {
        tappedNick = null
        tappedLine = null
    }

    /** Puts [nick] in the draft at the caret, and the caret in the input. */
    fun mention(nick: String) {
        val (next, caret) = insertWord(draft.text, draft.selection.end, nick)
        if (next.length <= MAX_MESSAGE) setDraft(next, caret)
        focusRequests++
    }

    /**
     * Puts an uploaded picture's [link] in the draft at the caret, with a
     * space either side as needed, and the caret in the input. Nothing is
     * sent. False when the draft has no room for it.
     */
    fun insertLink(link: String): Boolean {
        val (next, caret) = insertWord(draft.text, draft.selection.end, link)
        if (next.length > MAX_MESSAGE) return false
        setDraft(next, caret)
        focusRequests++
        addedLink = link
        return true
    }

    /** The uploaded link last put in the draft, offered to undo for a few seconds; null when none. */
    var addedLink by mutableStateOf<String?>(null)
        private set

    /** Takes [addedLink] back out of the draft (that link only, with the space put after it), if it's still there. */
    fun undoLink() {
        val link = addedLink ?: return
        addedLink = null
        val (text, caret) = removeLink(draft.text, link, draft.selection.end) ?: return
        setDraft(text, caret)
    }

    fun forgetLink() {
        addedLink = null
    }

    /** Starts a whisper to [nick] in the input. */
    fun whisper(nick: String) {
        setDraft("/w $nick ")
        focusRequests++
    }

    /** Nukes, mutelinks and banned phrases the draft is checked against. */
    val watch = ModWatch()

    /** A draft whose warning was shown once: sending it again goes through. */
    var armed by mutableStateOf<String?>(null)

    /** Who `/r` answers: the last whisperer, or the last one whispered. */
    var replyTo: String? = null

    fun setDraft(text: String, caret: Int = text.length) {
        draft = TextFieldValue(text, TextRange(caret.coerceIn(0, text.length)))
    }
}

/**
 * [text] without the last [link] in it (as a whole word) and one space beside
 * it, and where the caret goes; null when it isn't there.
 */
internal fun removeLink(text: String, link: String, caret: Int): Pair<String, Int>? {
    var at = text.lastIndexOf(link)
    while (at >= 0) {
        val end = at + link.length
        val wordStart = at == 0 || text[at - 1].isWhitespace()
        val wordEnd = end == text.length || text[end].isWhitespace()
        if (wordStart && wordEnd) {
            val (from, to) = when {
                end < text.length && text[end] == ' ' -> at to end + 1
                at > 0 && text[at - 1] == ' ' -> at - 1 to end
                else -> at to end
            }
            val removed = to - from
            val newCaret = when {
                caret >= to -> caret - removed
                caret > from -> from
                else -> caret
            }
            return (text.removeRange(from, to)) to newCaret
        }
        at = if (at == 0) -1 else text.lastIndexOf(link, at - 1)
    }
    return null
}
