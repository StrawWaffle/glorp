package io.github.strawwaffle.glorp.community

import io.github.strawwaffle.glorp.site.Account
import io.github.strawwaffle.glorp.site.Embed
import io.github.strawwaffle.glorp.site.Emotes
import io.github.strawwaffle.glorp.site.Flairs
import io.ktor.client.HttpClient

/**
 * What a community-site screen gets from the app: the shared HTTP client,
 * the emote and flair lists for drawing chat text, who's signed in, and ways
 * back out. Each screen fetches only while it's open.
 */
class CommunityEnv(
    val http: HttpClient,
    val emotes: Emotes,
    val flairs: Flairs,
    val account: Account?,
    /** Back to the menu. */
    val onClose: () -> Unit,
    /** Opens an embed in the player and returns to chat. */
    val onWatch: (Embed) -> Unit,
    /** Opens another community screen ("rustle", "polls", "dinkdonk") with an optional argument (e.g. a username). */
    val onOpen: (screen: String, argument: String?) -> Unit,
    /** The argument this screen was opened with, if any. */
    val argument: String? = null,
    /** Chat's link titles, for the Links panel's Reddit cards (asked only for cards on screen). */
    val titles: io.github.strawwaffle.glorp.site.LinkTitles? = null,
    /** Whether someone (lower case) is in chat now: names in logged lines become tappable. */
    val inChat: (String) -> Boolean = { false },
    /** The Glorp API (server/), for logged chat from StrawWaffle's archive; null leaves polecat.me. */
    val api: String? = null,
) {
    /** Logged chat: StrawWaffle's archive through [api], polecat.me when it can't answer. */
    fun histories() = ChatHistories(api?.let { GlorpChat(http, it) }, Polecat(http))

    /** The same, opened with [argument], and other screens opened through [onOpen]. */
    fun with(argument: String?, onOpen: (String, String?) -> Unit = this.onOpen) =
        CommunityEnv(http, emotes, flairs, account, onClose, onWatch, onOpen, argument, titles, inChat, api)
}
