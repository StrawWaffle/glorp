package io.github.strawwaffle.glorp.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot

/**
 * Settings search: every setting on the Settings pages, the section it's on,
 * what it does and a few other words people might look for it by, as the
 * userscript's settings search finds them.
 *
 * The rows keep their titles as plain text (SwitchRow and Choices also serve
 * screens outside Settings), and the index repeats them here. What keeps the
 * two in step is SettingsIndexTest (androidHostTest): it reads every
 * SwitchRow, Choices, ColourRow, WordsSetting, LinkRow and `found(…)` title in
 * SettingsScreen.kt, LookSettings.kt and RadioSettings, and fails when a row
 * has no entry here or an entry no longer has a row. Title constants shared
 * by both would only move the problem: a new row written with a literal title
 * would still go unnoticed without that same scan, so the scan is the guard
 * and the rows stay readable. Descriptions are copied by hand (some rows'
 * change with the state) and may be shorter.
 */
internal class Findable(
    val section: SettingsSection,
    val title: String,
    val detail: String?,
    /** Other words people might search by, between spaces. */
    val words: String = "",
    /** What has to be there for the row to show; null: always on its page. */
    val needs: Needs? = null,
    /**
     * The row it shows under, when it shows only while that one is on (or
     * set a certain way): landing on it then goes to that row.
     */
    val under: String? = null,
)

/** Rows that show only on some devices or in some states. */
internal enum class Needs { Looks, Radio, ControlC, SyncConnected, UpdateCheck, TestVersions, ShareTarget }

private fun look(title: String, detail: String?, words: String = "", needs: Needs? = null) = Findable(SettingsSection.Look, title, detail, words, needs)
private fun chat(title: String, detail: String?, words: String = "") = Findable(SettingsSection.Chat, title, detail, words)
private fun hiding(title: String, detail: String?, words: String = "") = Findable(SettingsSection.Hiding, title, detail, words)
private fun highlights(title: String, detail: String?, words: String = "") = Findable(SettingsSection.Highlights, title, detail, words)
private fun notifications(title: String, detail: String?, words: String = "", under: String? = null) =
    Findable(SettingsSection.Notifications, title, detail, words, under = under)
private fun player(title: String, detail: String?, words: String = "", needs: Needs? = null) = Findable(SettingsSection.Player, title, detail, words, needs)
private fun uploads(title: String, detail: String?, words: String = "", needs: Needs? = null, under: String? = null) =
    Findable(SettingsSection.Uploads, title, detail, words, needs, under)

internal val SETTINGS_INDEX: List<Findable> = listOf(
    look("Look profile", "The theme and colours belong to it, and sync with your other devices", "profiles phone tablet browser", Needs.Looks),
    look("Theme", "The Aerith themes are stolen from Aerith's themes for the site", "dark light colours colors aerith appearance"),
    look("Chat text size", "On top of your phone's text size, which Glorp follows everywhere", "font bigger smaller larger zoom scale"),
    look("Mentions of you", "The background of lines that mention you or your highlight words", "colour color highlight", Needs.Looks),
    look("Greentext", "Lines that start with >", "colour color green quote", Needs.Looks),
    look("Font", null, "typeface roboto text"),
    look("Chat", "With the phone sideways: chat over the video or beside it", "sideways landscape overlay over beside video layout"),
    look("Chat's side", "With the phone sideways: left or right", "sideways landscape left right"),
    look("Behind chat over the video", "Lines get a dark outline, so they stay readable on any background", "sideways landscape overlay shade dark background opacity"),

    chat("Show timestamps", "In the format /timestampformat sets", "time clock date"),
    chat("Show flair icons", null, "badges subscriber"),
    chat("Hold to send", "Send sends once held for a moment, so a stray tap doesn't post a half-written message", "accidental send button"),
    chat("Show what you sent", "Your last messages above the message box while it's empty, to send one again", "history sent repeat recent"),
    chat("Animate emotes and names", "When off, emotes and Tier 5 names stand still, like the site's Disable animations", "animation motion gif still battery"),
    chat("Links show their title", "In place of the link, its title, for YouTube, Rumble, Kick videos, Reddit posts, X posts and more", "url titles embeds"),
    chat("Show pictures and X posts in chat", "A small picture under a message that links one, and X posts as cards", "images photos previews thumbnails embeds twitter nsfw nsfl inline"),
    chat("Show NSFW", "Pictures in messages marked NSFW too", "images photos nsfw"),
    chat("Show NSFL", "Pictures in messages marked NSFL too", "images photos nsfl gore"),
    chat("Videos", "Imgur videos and .mp4 or .webm links as a tile; tap it to play it in Glorp's player", "mp4 webm gifv clips"),
    chat("YouTube", "Its picture under the message; tap it to play it here", "video cards thumbnail"),
    chat("Reddit posts", "A card with the subreddit, title and picture", "cards"),
    chat("Show the post's text", "The first lines of a Reddit post on its card", "reddit"),
    chat("Preview pictures from any site", "Tapping a picture's link shows it first, from any site", "images photos"),
    chat("Picture sites you allowed", "Upload sites Glorp loads pictures from without asking first", "images photos always allow ip address img.fish litterbox privacy"),
    chat("Messages kept", "How far back you can scroll in chat. The site calls it maxlines", "maxlines history memory scrollback lines"),
    chat("Warn about nukes and mutelinks", "Before a message would get you muted or banned", "warnings mute ban nuke mutelinks banned phrases"),
    chat("My alert words", "Words to be warned about before sending", "warnings"),

    hiding("Hide messages that mention people I ignore", null, "ignore ignored block"),
    hiding("Censor messages from muted or banned users", "Their earlier messages show as <censored> until tapped, as on the site", "removed ban mute"),
    hiding("Hide messages marked NSFW", null, "nsfw"),
    hiding("Hide messages marked NSFL", null, "nsfl gore"),
    hiding("Chat from people watching another stream", "While something plays here. Dim is the site's eye button", "other streams embeds dim eye watching"),
    hiding("Streams", "Hide, highlight or show only the chat of people watching a stream", "embeds rules other streams watching"),
    hiding("Hide messages with these words", "A word can be a /pattern/", "phrases filter mute words regex"),
    hiding("Flair icons to hide", null, "badges flairs"),

    highlights("Highlight messages that mention me", null, "mentions"),
    highlights("Keep my latest mention in view", "After it scrolls past, it stays at the top of chat until you close it", "sticky mentions pinned"),
    highlights("Highlight words", "Messages with these words stand out", "keywords"),
    highlights("Tagged people", "Tag colours, notes and Glorp's name icons, all in one list", "tags notes names icons"),
    highlights("Make tagged users stand out", "A lighter background as well as the colour bar", "tags tagged"),

    notifications("Destiny goes live", null, "stream live alert"),
    notifications("Destiny hosts someone", null, "bigscreen host"),
    notifications("Which hosts", "Anyone but muted, or only channels I follow", "bigscreen host", under = "Destiny hosts someone"),
    notifications("Channels I follow", "When chat puts them on its embeds list", "bigscreen follow embeds"),
    notifications("Chat piles onto something", "Anything on chat's embeds list, once this many in chat watch it", "bigscreen embeds pile"),
    notifications("Watching", "How many in chat have to watch it", "bigscreen embeds pile", under = "Chat piles onto something"),
    notifications("Muted", "Never notify for these", "bigscreen mute channels"),
    notifications("A poll or rating opens", "Movie nights (dinkdonk.mov): they close after about 3 minutes", "movie night vote dinkdonk"),
    notifications("A movie night is about to start", "A quarter of an hour before each session on dinkdonk.mov's schedule", "movie night reminder dinkdonk"),
    notifications("Someone mentions me", "Tapping it opens the chat around the message", "mentions"),
    notifications("Whispers", "Tapping it opens the conversation", "messages dm private"),
    notifications("Look every", "How often Glorp checks the site when it's closed", "interval often check minutes battery"),
    notifications("Sound and vibration", "Android's settings for each kind set its sound and vibration", "vibrate ringtone silent"),
    notifications("Sound when someone mentions you", "A short chime while Glorp is on screen", "chime sound volume ping beep mentions"),
    notifications("Volume", "How loud the mention chime is", "chime sound loud", under = "Sound when someone mentions you"),

    uploads("Upload pictures", "A button beside the message box uploads a picture from your phone and puts its link in your message", "images photos upload"),
    uploads("Upload to", "Which site keeps your pictures", "host catbox litterbox controlc previewed delete size userhash account", under = "Upload pictures"),
    uploads("Keep uploads for", "How long the site keeps them before deleting them", "expiry delete hours days litterbox", under = "Upload pictures"),
    uploads("ControlC keeps them for", null, "expiry delete", needs = Needs.ControlC, under = "Upload pictures"),
    uploads("Upload pictures shared to Glorp", "Puts Glorp in your phone's share menu for pictures", "share menu", needs = Needs.ShareTarget, under = "Upload pictures"),
    uploads("Show the picture button", "Beside the message box", "upload button images photos"),

    player("Data saver on mobile data", "On mobile data, streams open in standard definition, and DGG Radio doesn't look up the next track ahead", "data mobile cellular quality sd bandwidth radio", Needs.Radio),
    player("DGG Radio: sound only", "Listen plays each track's sound without its picture", "radio audio music data", Needs.Radio),
    player("DGG Radio's line under the player", "What's on, who asked for it and how many listen", "radio music now playing", Needs.Radio),
    player("Mark DGG Radio listeners in chat", "A ♪ after the names of people listening to the station or watching its stream", "radio music listeners names", Needs.Radio),
    player("When Destiny is live or hosting", "What the player does with it when you haven't picked a stream", "autoplay auto play stream"),
    player("Destiny's stream on", "When he's live on several platforms", "platform kick youtube twitch rumble"),
    player("Keep playing with the screen off", "Streams and recordings keep their sound when you lock the phone", "background audio lock sound"),
    player("Delay on Kick and Twitch", "How far behind live they play", "latency buffer lag live"),
    player("Steadiest on mobile data", "On mobile data, Kick and Twitch play about 15 s behind, to ride out dead spots", "data mobile cellular buffer delay"),
    player("Catch-up speed", "How fast a live stream that fell behind plays until it's back", "speed faster delay live"),

    Findable(SettingsSection.Updates, "Check for updates", "Looks for a new version once a day", "update version", Needs.UpdateCheck),
    Findable(SettingsSection.Updates, "Get test versions", "Try what's next before everyone else", "beta probe test update", Needs.TestVersions),

    Findable(SettingsSection.Sync, "Sync with destiny.gg", "Keeps Glorp's own settings the same on your other phones and in the userscript", "account computer userscript devices"),
    Findable(SettingsSection.Sync, "Pause syncing", "Stops syncing on this device only; it stays connected", "sync", Needs.SyncConnected),
)

/**
 * The entries matching [query], each of its words in the title, description,
 * section or other words (any case); title matches first, then other words,
 * then the rest, each in the index's order.
 */
internal fun searchSettings(query: String, entries: List<Findable> = SETTINGS_INDEX): List<Findable> {
    val words = query.lowercase().split(' ', '\t', '\n').filter { it.isNotEmpty() }
    if (words.isEmpty()) return emptyList()
    return entries
        .filter { e ->
            val text = listOf(e.title, e.detail.orEmpty(), e.section.title, e.words).joinToString(" ").lowercase()
            words.all { it in text }
        }
        .sortedBy { e ->
            when {
                words.all { it in e.title.lowercase() } -> 0
                words.all { it in e.words.lowercase() || it in e.title.lowercase() } -> 1
                else -> 2
            }
        }
}

/**
 * The setting a search result opened: its row (or the row it shows under)
 * reports where it is, the screen scrolls to it and flashes it.
 */
internal class FoundSetting(val title: String, val under: String?) {
    /** Where the row is on screen (root coordinates), once it's laid out; null before or while off screen. */
    var y by mutableStateOf<Float?>(null)
    /** The same for the row it shows under. */
    var underY by mutableStateOf<Float?>(null)
    /** 1 at the flash's start, fading to 0. */
    val flash = Animatable(0f)
}

internal val LocalFoundSetting = compositionLocalOf<FoundSetting?> { null }

/**
 * Marks a Settings row as the one titled [title]: when a search result
 * opened it, it reports where it is and flashes. Nothing otherwise.
 */
@Composable
internal fun Modifier.found(title: String): Modifier {
    val target = LocalFoundSetting.current ?: return this
    val exact = target.title == title
    if (!exact && target.under != title) return this
    return onGloballyPositioned { if (exact) target.y = it.positionInRoot().y else target.underY = it.positionInRoot().y }
        .drawBehind { drawRect(Palette.Blue.copy(alpha = 0.3f * target.flash.value)) }
}
