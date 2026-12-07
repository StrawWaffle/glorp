package io.github.strawwaffle.glorp.chat

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

/**
 * The d.gg utilities userscript's own options, which the site's settings
 * have no place for, so they stay on this phone: phrases whose messages are
 * hidden, flair icons not drawn, and words to be warned about before sending.
 */
class LocalOptions(private val prefs: ChatPrefs) {
    var hiddenPhrases by mutableStateOf(prefs.getList(HIDDEN_PHRASES))
        private set
    /** Flair names (`flair14`), not labels. */
    var hiddenFlairs by mutableStateOf(prefs.getList(HIDDEN_FLAIRS).toSet())
        private set
    var alertWords by mutableStateOf(prefs.getList(ALERT_WORDS))
        private set
    /** Keep the newest mention of you in view after it scrolls past (on unless turned off). */
    var stickyMentions by mutableStateOf(prefs.get(STICKY_MENTIONS) != "false")
        private set

    /** What to do with messages from people watching another stream than the one playing here. */
    var otherStreams by mutableStateOf(OtherStreams.entries.firstOrNull { it.name == prefs.get(OTHER_STREAMS) } ?: OtherStreams.Show)
        private set

    fun treatOtherStreams(mode: OtherStreams) {
        otherStreams = mode
        prefs.put(OTHER_STREAMS, mode.name)
    }

    /**
     * Glorp's own tag: an emoji (or a few characters) shown before someone's
     * name, by lower-case nick. Kept on this phone; the site has nothing like it.
     */
    var nameIcons by mutableStateOf(readIcons(prefs.getList(NAME_ICONS)))
        private set

    /** Sets [nick]'s icon, or takes it away when [icon] is blank. */
    fun setIcon(nick: String, icon: String?) {
        val key = nick.lowercase()
        val clean = icon?.trim()?.takeIf { it.isNotEmpty() }?.let(::cutIcon)
        nameIcons = if (clean == null) nameIcons - key else nameIcons + (key to clean)
        prefs.putList(NAME_ICONS, nameIcons.map { (n, i) -> "$n $i" }.sorted())
    }

    /** Takes all of [icons] at once (from sync). */
    fun replaceIcons(icons: Map<String, String>) {
        nameIcons = icons.mapKeys { it.key.lowercase() }.mapValues { cutIcon(it.value) }.filterValues { it.isNotBlank() }
        prefs.putList(NAME_ICONS, nameIcons.map { (n, i) -> "$n $i" }.sorted())
    }

    /** Takes all hidden flairs at once (from sync). */
    fun replaceHiddenFlairs(names: Set<String>) {
        hiddenFlairs = names
        prefs.putList(HIDDEN_FLAIRS, names.sorted())
    }

    /**
     * Links show their title (see [io.github.strawwaffle.glorp.site.LinkTitles]); off unless turned on,
     * since each title is asked of the link's site. Synced as `linkTitles`. Before 0.1.75 it was on
     * unless turned off, so a stored value other than "false" still means on.
     */
    var linkTitles by mutableStateOf(prefs.get(LINK_TITLES).let { it != null && it != "false" })
        private set

    /** Whether [linkTitles] was ever set here, by hand or from sync (null in prefs means the default). */
    val linkTitlesStored: Boolean get() = prefs.get(LINK_TITLES) != null

    fun showLinkTitles(on: Boolean) {
        linkTitles = on
        prefs.put(LINK_TITLES, on.toString())
    }

    /**
     * Pictures and X posts linked in chat, under their message (the
     * userscript's "Show pictures and X posts in chat"). Off unless turned on;
     * NSFW and NSFL messages' links only with their own settings, each off
     * unless turned on. Kept on this device, as in the userscript.
     */
    var inlinePictures by mutableStateOf(prefs.get(INLINE_PICTURES) == "true")
        private set
    var inlineNsfw by mutableStateOf(prefs.get(INLINE_NSFW) == "true")
        private set
    var inlineNsfl by mutableStateOf(prefs.get(INLINE_NSFL) == "true")
        private set

    fun showInlinePictures(on: Boolean) {
        inlinePictures = on
        prefs.put(INLINE_PICTURES, on.toString())
    }

    fun showInlineNsfw(on: Boolean) {
        inlineNsfw = on
        prefs.put(INLINE_NSFW, on.toString())
    }

    fun showInlineNsfl(on: Boolean) {
        inlineNsfl = on
        prefs.put(INLINE_NSFL, on.toString())
    }

    /**
     * Sites the person said to always load pictures from ("Always from img.fish"): Glorp's
     * upload sites that chat-gui doesn't load from (see [io.github.strawwaffle.glorp.site.pictureAskHost]).
     * Kept on this device only, never synced.
     */
    var allowedPictureHosts by mutableStateOf(prefs.getList(ALLOWED_PICTURE_HOSTS).toSet())
        private set

    fun allowPictureHost(host: String) {
        allowedPictureHosts = allowedPictureHosts + host.lowercase()
        prefs.putList(ALLOWED_PICTURE_HOSTS, allowedPictureHosts.sorted())
    }

    fun forgetPictureHost(host: String) {
        allowedPictureHosts = allowedPictureHosts - host.lowercase()
        prefs.putList(ALLOWED_PICTURE_HOSTS, allowedPictureHosts.sorted())
    }

    /** Under messages, with pictures on: video links as tiles, YouTube and Reddit as cards (on unless turned off); a Reddit post's text (off). */
    var videos by mutableStateOf(prefs.get(VIDEOS) != "false")
        private set
    var youtubeCards by mutableStateOf(prefs.get(YOUTUBE_CARDS) != "false")
        private set
    var redditCards by mutableStateOf(prefs.get(REDDIT_CARDS) != "false")
        private set
    var redditText by mutableStateOf(prefs.get(REDDIT_TEXT) == "true")
        private set

    fun showVideos(on: Boolean) { videos = on; prefs.put(VIDEOS, on.toString()) }
    fun showYoutubeCards(on: Boolean) { youtubeCards = on; prefs.put(YOUTUBE_CARDS, on.toString()) }
    fun showRedditCards(on: Boolean) { redditCards = on; prefs.put(REDDIT_CARDS, on.toString()) }
    fun showRedditText(on: Boolean) { redditText = on; prefs.put(REDDIT_TEXT, on.toString()) }

    /** A chime for a new line that mentions you, while Glorp is open (off unless turned on), and how loud, 0 to 100. */
    var mentionSound by mutableStateOf(prefs.get(MENTION_SOUND) == "true")
        private set
    var mentionSoundVolume by mutableStateOf(prefs.get(MENTION_SOUND_VOLUME)?.toIntOrNull()?.coerceIn(0, 100) ?: 60)
        private set

    fun soundOnMention(on: Boolean) { mentionSound = on; prefs.put(MENTION_SOUND, on.toString()) }
    fun soundVolumeAt(v: Int) { mentionSoundVolume = v.coerceIn(0, 100); prefs.put(MENTION_SOUND_VOLUME, mentionSoundVolume.toString()) }

    /**
     * Rules for one stream's chatters, by "platform/id": "hide", "only" (at most
     * one) or "highlight:#rrggbb". A line goes by what its sender was watching
     * when they wrote it. Synced as `streamRules`, as the userscript sets them.
     */
    var streamRules by mutableStateOf(readRules(prefs.get(STREAM_RULES)))
        private set

    fun replaceStreamRules(rules: Map<String, String>) {
        streamRules = rules.filter { (k, v) -> STREAM_KEY.matches(k) && STREAM_RULE.matches(v) }
        prefs.put(STREAM_RULES, kotlinx.serialization.json.JsonObject(streamRules.mapValues { kotlinx.serialization.json.JsonPrimitive(it.value) }).toString())
    }

    /** Sets [stream]'s rule, or takes it away with null; a new "only" replaces the one before. */
    fun setStreamRule(stream: String, rule: String?) {
        val next = streamRules.filterValues { rule != "only" || it != "only" }.toMutableMap()
        if (rule == null) next.remove(stream) else next[stream] = rule
        replaceStreamRules(next)
    }

    /**
     * Sideways: how wide chat is, in dp, as dragged by its edge; null for the
     * default share of the screen.
     */
    var sidewaysChatWidth by mutableStateOf(prefs.get(SIDEWAYS_CHAT_WIDTH)?.toFloatOrNull())
        private set

    fun keepSidewaysChatWidth(dp: Float?) {
        sidewaysChatWidth = dp
        prefs.put(SIDEWAYS_CHAT_WIDTH, dp?.toString())
    }

    /** Sideways: chat over the video instead of beside it. */
    var chatOverVideo by mutableStateOf(prefs.get(CHAT_OVER_VIDEO) == "true")
        private set

    fun putChatOverVideo(on: Boolean) {
        chatOverVideo = on
        prefs.put(CHAT_OVER_VIDEO, on.toString())
    }

    /** Sideways: chat on the left of the video instead of the right. */
    var chatOnLeft by mutableStateOf(prefs.get(CHAT_ON_LEFT) == "true")
        private set

    fun putChatOnLeft(on: Boolean) {
        chatOnLeft = on
        prefs.put(CHAT_ON_LEFT, on.toString())
    }

    /** How dark chat's background is over the video, from 0 (clear) to [MAX_OVERLAY_SHADE]. */
    var overlayShade by mutableStateOf(prefs.get(OVERLAY_SHADE)?.toFloatOrNull()?.coerceIn(0f, MAX_OVERLAY_SHADE) ?: DEFAULT_OVERLAY_SHADE)
        private set

    fun shadeOverlay(value: Float) {
        overlayShade = value.coerceIn(0f, MAX_OVERLAY_SHADE)
        prefs.put(OVERLAY_SHADE, overlayShade.toString())
    }

    /** The AngelThump server picked by hand in the player, kept for later streams; null for the fastest. */
    var angelThumpServer by mutableStateOf(prefs.get(ANGELTHUMP_SERVER))
        private set

    fun pickAngelThumpServer(host: String?) {
        angelThumpServer = host
        prefs.put(ANGELTHUMP_SERVER, host)
    }

    fun keepMentions(on: Boolean) {
        stickyMentions = on
        prefs.put(STICKY_MENTIONS, on.toString())
    }

    fun hidePhrases(list: List<String>) {
        hiddenPhrases = list
        prefs.putList(HIDDEN_PHRASES, list)
    }

    fun setFlairHidden(name: String, hidden: Boolean) {
        hiddenFlairs = if (hidden) hiddenFlairs + name else hiddenFlairs - name
        prefs.putList(HIDDEN_FLAIRS, hiddenFlairs.sorted())
    }

    fun alertOn(list: List<String>) {
        alertWords = list
        prefs.putList(ALERT_WORDS, list)
    }

    companion object {
        const val DEFAULT_OVERLAY_SHADE = 0f
        const val MAX_OVERLAY_SHADE = 0.85f
        private const val SIDEWAYS_CHAT_WIDTH = "sideways.chat.width"
        private const val CHAT_OVER_VIDEO = "chat.over.video"
        private const val CHAT_ON_LEFT = "chat.on.left"
        private const val OVERLAY_SHADE = "overlay.shade"
        private const val ANGELTHUMP_SERVER = "angelthump.server"
        private const val HIDDEN_PHRASES = "hide.phrases"
        private const val HIDDEN_FLAIRS = "hide.flairs"
        private const val ALERT_WORDS = "alert.words"
        private const val STICKY_MENTIONS = "sticky.mentions"
        private const val OTHER_STREAMS = "other.streams"
        private const val NAME_ICONS = "name.icons"
        private const val LINK_TITLES = "link.titles"
        private const val INLINE_PICTURES = "inline.pictures"
        private const val INLINE_NSFW = "inline.nsfw"
        private const val INLINE_NSFL = "inline.nsfl"
        private const val ALLOWED_PICTURE_HOSTS = "inline.allowed.hosts"
        private const val VIDEOS = "inline.videos"
        private const val YOUTUBE_CARDS = "inline.youtube"
        private const val REDDIT_CARDS = "inline.reddit"
        private const val REDDIT_TEXT = "inline.reddit.text"
        private const val MENTION_SOUND = "mention.sound"
        private const val MENTION_SOUND_VOLUME = "mention.sound.volume"
        private const val STREAM_RULES = "stream.rules"
        private val STREAM_KEY = Regex("^[a-z]+/[\\w.:-]{1,80}$", RegexOption.IGNORE_CASE)
        private val STREAM_RULE = Regex("^(?:hide|only|highlight:#[0-9a-fA-F]{6})$")

        private fun readRules(json: String?): Map<String, String> = runCatching {
            (chatJson.parseToJsonElement(json ?: return emptyMap()) as kotlinx.serialization.json.JsonObject)
                .mapNotNull { (k, v) -> (v as? kotlinx.serialization.json.JsonPrimitive)?.content?.let { k to it } }.toMap()
                .filter { (k, v) -> STREAM_KEY.matches(k) && STREAM_RULE.matches(v) }
        }.getOrDefault(emptyMap())

        /** Room for one emoji made of several code points (a family, a flag with a modifier). */
        const val MAX_ICON = 12

        /** At most [MAX_ICON] characters, without cutting an emoji's two halves apart. */
        fun cutIcon(icon: String): String {
            val cut = icon.take(MAX_ICON)
            return if (cut.isNotEmpty() && cut.last().isHighSurrogate()) cut.dropLast(1) else cut
        }

        fun readIcons(list: List<String>): Map<String, String> =
            list.mapNotNull { entry -> entry.split(' ', limit = 2).takeIf { it.size == 2 && it[1].isNotBlank() }?.let { it[0] to it[1] } }.toMap()
    }
}

/**
 * The site's eye button ("highlight messages from users watching the same
 * stream") dims the rest; here they can be hidden too.
 */
enum class OtherStreams(val label: String) { Show("Show"), Dim("Dim"), Hide("Hide") }

/**
 * Whether a stream rule hides [line]: its sender watches a stream marked
 * "hide", or another one marked "only" is set (then everyone not watching it
 * goes, watching nothing too). Your own lines always stay; the caller keeps
 * mentions and highlights. [rules] by lower-case `platform/id`.
 */
fun hiddenByStream(line: ChatLine, me: String?, rules: Map<String, String>): Boolean {
    if (rules.isEmpty() || line.kind != ChatLine.Kind.User || line.nick.equals(me, ignoreCase = true)) return false
    val on = line.watching
    if (on != null && rules[on] == "hide") return true
    val only = rules.entries.firstOrNull { it.value == "only" }?.key ?: return false
    return on != only
}

/** The highlight colour (`#rrggbb`) for [line]'s sender's stream, or null. */
fun streamHighlight(line: ChatLine, rules: Map<String, String>): String? =
    line.watching?.let { rules[it] }?.takeIf { it.startsWith("highlight:") }?.removePrefix("highlight:")

/**
 * Whether [line] is from someone known to be watching another embed than
 * [playing] (`platform/id`). Nothing playing, your own lines, and people
 * watching nothing on bigscreen (on the phone, say) don't count.
 */
fun fromOtherStream(line: ChatLine, me: String?, playing: String?): Boolean =
    playing != null && line.kind == ChatLine.Kind.User && line.watching != null &&
        line.watching != playing.lowercase() && !line.nick.equals(me, ignoreCase = true)

/**
 * Which chat messages aren't shown, besides those from ignored users (which
 * never reach the log): chat-gui's `ignorementions` (messages naming someone
 * you ignore), `hidensfw` and `hidensfl` (messages saying NSFW or NSFL), and
 * the userscript's hidden phrases (as its nukes match: text anywhere, or a
 * `/pattern/`). Your own messages always show.
 */
class LineFilter(
    me: String?,
    ignored: Collection<String>,
    ignoreMentions: Boolean,
    hideNsfw: Boolean,
    hideNsfl: Boolean,
    phrases: List<String>,
) {
    private val me = me?.lowercase()
    private val mentions = ignored.takeIf { ignoreMentions && it.isNotEmpty() }
        ?.let { Regex("""\b(?:${it.joinToString("|") { n -> Regex.escape(n) }})\b""", RegexOption.IGNORE_CASE) }
    private val nsfw = if (hideNsfw) Regex("""\bNSFW\b""", RegexOption.IGNORE_CASE) else null
    private val nsfl = if (hideNsfl) Regex("""\bNSFL\b""", RegexOption.IGNORE_CASE) else null
    private val traps = phrases.filter { it.isNotBlank() }.map(::Trap)

    val isEmpty get() = mentions == null && nsfw == null && nsfl == null && traps.isEmpty()

    fun hides(line: ChatLine): Boolean {
        if (line.kind != ChatLine.Kind.User) return false
        if (line.nick?.lowercase() == me) return false
        val text = line.text
        return mentions?.containsMatchIn(text) == true ||
            nsfw?.containsMatchIn(text) == true ||
            nsfl?.containsMatchIn(text) == true ||
            traps.any { it.catches(text) }
    }
}
