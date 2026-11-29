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
 */
object DevDemo {
    var framesOnly = false
    var nukes: List<Nuke>? = null
    var mutelinks: Mutelinks? = null
    var syncNick: String? = null

    internal val standIn get() = nukes != null || mutelinks != null

    /** A frame from the server that [framesOnly] keeps out of chat. */
    internal fun drops(event: ChatEvent?): Boolean = framesOnly && event !is ChatEvent.Names
}
