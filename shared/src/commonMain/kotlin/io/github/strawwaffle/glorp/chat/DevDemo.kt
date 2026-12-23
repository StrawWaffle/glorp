package io.github.strawwaffle.glorp.chat

/**
 * Dev builds only, for screenshots with made-up chat (set from the
 * activity's `--es` extras; release builds never touch it).
 *
 * - [framesOnly] (`--es chat-demo 1`): chat shows only what `files/dev-frames`
 *   plays. The server's backlog, its live lines, its `ME` and everything else
 *   it sends are dropped, except the user list's count.
 * - [nukes] and [mutelinks] (`--es demo-nuke word`, `--es demo-mutelinks 10m`):
 *   stand in for vyneer.me's lists, which aren't asked.
 * - [syncNick] (`--es sync-demo Nick`): Settings → Sync shows this device as
 *   connected as that nick. Nothing is sent: there's no token.
 * - [anyPictures] (`--es demo-any-pictures 1`): pictures from any site show under
 *   their messages, as with the site's "preview pictures from any site", without
 *   changing the account's chat settings.
 * - [answers] (`files/dev-answers.json`, `{"<part of the address>": <JSON>}`):
 *   DGG Radio's, the Glorp API's chat logs' and polecat.me's reads answered with made-up data instead of
 *   asking them; their writes do nothing. The longest matching part wins.
 */
object DevDemo {
    var framesOnly = false
    var nukes: List<Nuke>? = null
    var mutelinks: Mutelinks? = null
    var syncNick: String? = null
    var anyPictures = false
    var answers: Map<String, String> = emptyMap()

    /** [answers] from the file's text; nothing when it can't be read. */
    fun loadAnswers(text: String) {
        answers = runCatching { (chatJson.parseToJsonElement(text) as kotlinx.serialization.json.JsonObject).mapValues { it.value.toString() } }.getOrDefault(emptyMap())
    }

    /** The made-up answer for [url], or null to ask the real site. */
    fun answer(url: String): String? = answers.entries.filter { it.key in url }.maxByOrNull { it.key.length }?.value

    internal val standIn get() = nukes != null || mutelinks != null

    /** A frame from the server that [framesOnly] keeps out of chat. */
    internal fun drops(event: ChatEvent?): Boolean = framesOnly && event !is ChatEvent.Names
}
