package io.github.strawwaffle.glorp.notify

import io.github.strawwaffle.glorp.auth.Session
import io.github.strawwaffle.glorp.chat.ChatPrefs
import io.github.strawwaffle.glorp.chat.ChatSettings
import io.github.strawwaffle.glorp.chat.ChatSocket
import io.github.strawwaffle.glorp.chat.chatJson
import io.github.strawwaffle.glorp.community.LogMessage
import io.github.strawwaffle.glorp.community.siteLink
import io.github.strawwaffle.glorp.site.Messages
import io.github.strawwaffle.glorp.site.Site
import io.ktor.client.HttpClient
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.parameter
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpHeaders
import io.ktor.http.isSuccess
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.longOrNull
import kotlin.time.Instant

/**
 * What the platform does for notifications: asking for permission, keeping
 * the background check in step with the options, and its own settings for
 * each kind's sound.
 */
interface NotifyControls {
    /** Whose rules the background check follows, for the settings' words. */
    val platform: NotifyPlatform get() = NotifyPlatform.Android
    val permitted: Boolean
    fun ask(onResult: (Boolean) -> Unit)
    /** The options changed: schedule, move or cancel the check. */
    fun changed()
    fun openSystemSettings()
    /** Shows [alert] now, as the background check would (a whisper or mention heard live). */
    fun show(alert: Alert) {}
    /**
     * Whether chat is connected: while it is, it notifies as things arrive and the background check stays quiet.
     * [catchUp]: connected again off screen, so first look for what came while it was down.
     */
    fun setLive(connected: Boolean, catchUp: Boolean = false) {}
    /** A movie night is on: listen for its votes (on Android, a foreground service; on iOS, while the app runs), while the app may start it. */
    fun listenForVotes() {}
}

/**
 * Android runs the background check when asked (JobScheduler) and listens for
 * movie-night votes in a foreground service; iOS decides by itself when an
 * app may look (BGAppRefreshTask) and has no such service.
 */
enum class NotifyPlatform { Android, Ios }

/** Where a tapped notification asked the app to go (an [Alert.open]), until the app takes it. */
object OpenRequests {
    val pending = kotlinx.coroutines.flow.MutableStateFlow<String?>(null)
}

/** Something worth a notification, where tapping it goes, and any buttons on it. */
data class Alert(val kind: Kind, val title: String, val text: String, val open: String, val actions: List<AlertAction> = emptyList()) {
    enum class Kind { Live, Mention, Whisper, Bigscreen, Vote, MovieNight }
}

/** A button on a notification: done without opening the app ([BigscreenOptions.apply] reads [command]). */
data class AlertAction(val label: String, val command: String)

/**
 * What notifications are wanted and how often to look. Mentions and whispers
 * are chat-gui's own settings (`notificationhighlight`, `notificationwhisper`)
 * and follow the account; the live one and how often are this phone's.
 */
class NotifyOptions(private val prefs: ChatPrefs, private val settings: ChatSettings) {
    val live: Boolean get() = prefs.get(LIVE) == "true"
    val mentions: Boolean get() = (settings["notificationhighlight"] as? JsonPrimitive)?.booleanOrNull == true
    val whispers: Boolean get() = (settings["notificationwhisper"] as? JsonPrimitive)?.booleanOrNull == true
    /** Hosts, channels followed on chat's embeds list, pile-ons. */
    val bigscreen: BigscreenOptions by lazy { BigscreenOptions(prefs) }
    /** dinkdonk.mov's movie nights: votes opening, and reminders before booked sessions. */
    val movieNight: MovieNightOptions by lazy { MovieNightOptions(prefs) }
    val any: Boolean get() = live || mentions || whispers || bigscreen.any || movieNight.any

    /** Minutes between looks. Under 15, Android's own lower limit for repeating work, each check books the next. */
    val intervalMinutes: Int get() = prefs.get(INTERVAL)?.toIntOrNull()?.takeIf { it in INTERVALS } ?: 30

    fun setLive(on: Boolean) = prefs.put(LIVE, on.toString())
    fun setInterval(minutes: Int) = prefs.put(INTERVAL, minutes.toString())

    companion object {
        val INTERVALS = listOf(5, 10, 15, 30, 60)

        /** Left by the running app for the background check: the site's address and the signed-in name. */
        const val ORIGIN = "notify.origin"
        const val NICK = "notify.nick"

        /** The Glorp API's base URL (server/) for mentions, when the build has one. */
        const val SERVER = "notify.server"
        private const val LIVE = "notify.live"
        private const val INTERVAL = "notify.interval"
    }
}

/**
 * One look at the site, made in the background with the app closed: whether
 * Destiny went live, and with the site's cookies, new mentions and whispers.
 * What was already seen is remembered in [prefs], and the very first look
 * only takes note, so turning notifications on doesn't bring up old ones.
 */
class AlertCheck(
    private val client: HttpClient,
    private val site: Site,
    private val prefs: ChatPrefs,
    private val options: NotifyOptions,
    private val cookies: Session.Cookies?,
    /** The signed-in name, for mentions. */
    private val nick: String?,
    /** The Glorp API's mentions (server/), which need no login; null to use the site's list. */
    private val server: String? = null,
    /** One look at the site's live socket (what's hosted, chat's embeds), for bigscreen notifications. */
    private val liveSnapshot: (suspend () -> io.github.strawwaffle.glorp.site.LiveState?)? = null,
) {
    /**
     * Looks at each kind in turn. [onFound] gets each kind's alerts as soon as
     * they're found (and their marker moved on), so a check cut short by
     * Android still posts what it already found.
     */
    // People the account ignores, as live chat leaves them out.
    private val ignored by lazy { io.github.strawwaffle.glorp.chat.NickSet(io.github.strawwaffle.glorp.chat.ChatSettings(prefs), "ignorenicks") }

    suspend fun run(onFound: (List<Alert>) -> Unit = {}): List<Alert> = buildList {
        fun found(alerts: List<Alert>) { if (alerts.isNotEmpty()) { addAll(alerts); onFound(alerts) } }
        if (options.live) found(listOfNotNull(live()))
        if (options.bigscreen.any && liveSnapshot != null) {
            liveSnapshot.invoke()?.let { state ->
                found(BigscreenWatch(prefs, options.bigscreen, ChannelLookup(client, prefs)::channelOf).check(state))
            }
        }
        if (cookies != null && options.whispers) found(whispers(cookies))
        if (nick != null && options.mentions) {
            // Glorp's own service (StrawWaffle's chat archive) first; polecat.me when it
            // doesn't answer; the site's list last.
            val fromServer = server?.let { serverMentions(it, nick) }
            val fromPolecat = if (fromServer == null) polecatMentions(nick) else null
            when {
                fromServer != null -> found(fromServer)
                fromPolecat != null -> found(fromPolecat)
                cookies != null -> found(mentions(nick))
            }
        }
    }

    private suspend fun live(): Alert? {
        val body = get("${site.origin}/api/info/stream") ?: return null
        val streams = runCatching { chatJson.parseToJsonElement(body).jsonObject["data"]!!.jsonObject["streams"]!!.jsonObject }.getOrNull()
            ?: return null
        val live = streams.values.mapNotNull { it as? JsonObject }
            .firstOrNull { (it["live"] as? JsonPrimitive)?.booleanOrNull == true }
        // Remembered: the stream that was live, so each stream notifies once.
        val now = live?.let { (it["started_at"] as? JsonPrimitive)?.contentOrNull ?: "live" }.orEmpty()
        val before = prefs.get(LIVE_SEEN)
        prefs.put(LIVE_SEEN, now)
        if (live == null || before == null || before == now) return null
        val title = (live["status_text"] as? JsonPrimitive)?.contentOrNull?.takeIf { it.isNotBlank() }
        val platform = (live["platform"] as? JsonPrimitive)?.contentOrNull ?: ""
        return Alert(Alert.Kind.Live, "Destiny is live" + if (platform.isNotEmpty()) " on ${platformName(platform)}" else "", title ?: "Tap to watch", OPEN_LIVE)
    }

    private suspend fun whispers(cookies: Session.Cookies): List<Alert> {
        val list = Messages(client, site, cookies).conversations() ?: return emptyList()
        val newest = list.maxOfOrNull { it.lastAt } ?: 0
        val seen = prefs.get(WHISPERS_SEEN)?.toLongOrNull()
        prefs.put(WHISPERS_SEEN, maxOf(newest, seen ?: 0).toString())
        if (seen == null) return emptyList()
        return list.filter { it.unread > 0 && !it.previewMine && it.lastAt > seen && it.nick !in ignored }.take(MAX_EACH).map {
            Alert(Alert.Kind.Whisper, "Whisper from ${it.nick}", it.preview, "$OPEN_WHISPER${it.nick}")
        }
    }

    private suspend fun mentions(nick: String): List<Alert> {
        val body = get("${site.origin}/api/chat/mentions") {
            parameter("username", nick)
            parameter("limit", MENTIONS_LIMIT)
        } ?: return emptyList()
        val found = parseMentions(body) ?: return emptyList()
        val seen = prefs.get(MENTIONS_SEEN)?.toLongOrNull()
        prefs.put(MENTIONS_SEEN, maxOf(found.maxOfOrNull { it.atSeconds } ?: 0, seen ?: 0).toString())
        if (seen == null) return emptyList()
        return found.filter { it.atSeconds > seen && !it.nick.equals(nick, ignoreCase = true) && it.nick !in ignored }
            .sortedBy { it.atSeconds }.takeLast(MAX_EACH).map { m ->
                // Tapping it opens the chat around it in the log search: by then
                // it may have scrolled out of what chat keeps.
                val iso = Instant.fromEpochMilliseconds(m.atSeconds * 1000).toString()
                val link = LogMessage("Destinygg", m.text, iso, m.nick, m.atSeconds * 1000).siteLink()
                Alert(Alert.Kind.Mention, "${m.nick} mentioned you", m.text, link)
            }
    }

    /**
     * Mentions from polecat.me's logger: any sign-in, exact to the second, so
     * tapping one opens straight to it. Shares its marker with the service's,
     * so switching between the two never repeats one. Null when polecat
     * couldn't be asked (resting after its limit, or down).
     */
    private suspend fun polecatMentions(nick: String): List<Alert>? {
        val found = io.github.strawwaffle.glorp.community.Polecat(client).mentions(nick, size = POLECAT_PAGE) ?: return null
        val seen = prefs.get(SERVER_SEEN)?.toLongOrNull()
        prefs.put(SERVER_SEEN, maxOf(found.maxOfOrNull { it.at } ?: 0, seen ?: kotlin.time.Clock.System.now().toEpochMilliseconds()).toString())
        if (seen == null) return emptyList()
        return found.filter { it.at > seen && !it.nick.equals(nick, ignoreCase = true) && it.nick !in ignored }
            .sortedBy { it.at }.takeLast(MAX_EACH).map { m ->
                val link = LogMessage("Destinygg", m.text, Instant.fromEpochMilliseconds(m.at).toString(), m.nick, m.at).siteLink()
                Alert(Alert.Kind.Mention, "${m.nick} mentioned you", m.text, link)
            }
    }

    /**
     * Mentions from Glorp's own service, which reads StrawWaffle's chat
     * archive: any sign-in, and exact times, so tapping one opens straight to
     * it. Null when it didn't answer, so polecat.me can stand in.
     */
    private suspend fun serverMentions(server: String, nick: String): List<Alert>? {
        val seen = prefs.get(SERVER_SEEN)?.toLongOrNull()
        val body = get("${server.trimEnd('/')}/mentions") {
            parameter("nick", nick)
            seen?.let { parameter("since", it) }
        } ?: return null
        val found = parseServerMentions(body) ?: return null
        prefs.put(SERVER_SEEN, maxOf(found.maxOfOrNull { it.at } ?: 0, seen ?: kotlin.time.Clock.System.now().toEpochMilliseconds()).toString())
        if (seen == null) return emptyList()
        return found.filter { it.at > seen && it.username !in ignored }.takeLast(MAX_EACH).map {
            Alert(Alert.Kind.Mention, "${it.username} mentioned you", it.text, it.siteLink())
        }
    }

    private suspend fun get(url: String, more: io.ktor.client.request.HttpRequestBuilder.() -> Unit = {}): String? = try {
        val response = client.get(url) {
            header(HttpHeaders.UserAgent, ChatSocket.USER_AGENT)
            // The login goes to destiny.gg only, never to the Glorp API.
            if (url.startsWith(site.origin + "/")) cookies?.let { header(HttpHeaders.Cookie, it.cookieHeader) }
            more()
        }
        if (response.status.isSuccess()) response.bodyAsText() else null
    } catch (e: kotlinx.coroutines.CancellationException) {
        throw e
    } catch (_: Exception) {
        null
    }

    companion object {
        /** What tapping a live notification opens: the app, on what bigscreen shows. */
        const val OPEN_LIVE = "glorp:live"

        /** Prefix of a bigscreen notification's target: the embed (`kick/name`) follows. */
        const val OPEN_EMBED = "glorp:embed:"

        /** Opens the app on chat (a mention heard live, still in chat). */
        const val OPEN_CHAT = "glorp:chat"

        /** Prefix of a whisper notification's target; the nick follows. */
        const val OPEN_WHISPER = "glorp:whisper:"

        /**
         * Chat was connected until now and told of whispers and mentions as they came:
         * the background check starts from here, so nothing is told twice.
         */
        fun heardUntilNow(prefs: ChatPrefs, until: Long = 0) {
            val now = kotlin.time.Clock.System.now().toEpochMilliseconds()
            val ms = if (until > 0) minOf(until, now) else now
            prefs.put(WHISPERS_SEEN, ms.toString())
            prefs.put(MENTIONS_SEEN, (ms / 1000).toString())
            prefs.put(SERVER_SEEN, ms.toString())
        }

        private const val LIVE_SEEN = "notify.live.seen"
        private const val WHISPERS_SEEN = "notify.whispers.seen"
        private const val MENTIONS_SEEN = "notify.mentions.seen"
        private const val SERVER_SEEN = "notify.server.seen"
        private const val MENTIONS_LIMIT = 10
        private const val POLECAT_PAGE = 20
        private const val MAX_EACH = 5
    }
}

/** One mention as the site's `/api/chat/mentions` gives it: `{date (seconds), nick, text}`. */
internal data class Mention(val atSeconds: Long, val nick: String, val text: String)

internal fun parseMentions(body: String): List<Mention>? = runCatching {
    val root = chatJson.parseToJsonElement(body).jsonObject
    if ((root["success"] as? JsonPrimitive)?.booleanOrNull != true) return null
    root["data"]!!.jsonArray.mapNotNull { item ->
        val o = item as? JsonObject ?: return@mapNotNull null
        val at = (o["date"] as? JsonPrimitive)?.longOrNull ?: return@mapNotNull null
        val nick = (o["nick"] as? JsonPrimitive)?.contentOrNull ?: return@mapNotNull null
        Mention(at, nick, (o["text"] as? JsonPrimitive)?.contentOrNull.orEmpty())
    }
}.getOrNull()

/** `{"mentions":[{"nick","text","at"}]}` from the Glorp API's mentions, as log messages (exact times). */
internal fun parseServerMentions(body: String): List<LogMessage>? = runCatching {
    chatJson.parseToJsonElement(body).jsonObject["mentions"]!!.jsonArray.mapNotNull { item ->
        val o = item as? JsonObject ?: return@mapNotNull null
        val at = (o["at"] as? JsonPrimitive)?.longOrNull ?: return@mapNotNull null
        val nick = (o["nick"] as? JsonPrimitive)?.contentOrNull ?: return@mapNotNull null
        LogMessage("Destinygg", (o["text"] as? JsonPrimitive)?.contentOrNull.orEmpty(), Instant.fromEpochMilliseconds(at).toString(), nick, at)
    }
}.getOrNull()

internal fun platformName(platform: String) = when (platform.lowercase()) {
    "youtube" -> "YouTube"
    "twitch" -> "Twitch"
    "kick" -> "Kick"
    "rumble" -> "Rumble"
    "facebook" -> "Facebook"
    else -> platform
}
