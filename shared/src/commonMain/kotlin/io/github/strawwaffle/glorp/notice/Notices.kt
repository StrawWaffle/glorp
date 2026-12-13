package io.github.strawwaffle.glorp.notice

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import io.github.strawwaffle.glorp.chat.ChatPrefs
import io.github.strawwaffle.glorp.chat.getList
import io.github.strawwaffle.glorp.chat.putList
import io.github.strawwaffle.glorp.update.isNewer
import io.ktor.client.HttpClient
import io.ktor.client.request.get
import io.ktor.client.statement.bodyAsText
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlin.time.Clock
import kotlin.time.Instant

/** Which platform's notices this build shows: "android" or "ios" (the userscript is "userscript"). */
expect val noticePlatform: String

/**
 * Where this build was published, for notices limited to [Notice.sources]: on
 * iPhone the `GlorpSource` Info.plist key (set at build time, e.g. "github" for
 * the last build in the old GitHub SideStore source); null when unmarked.
 */
expect val noticeSource: String?

/**
 * One announcement from https://strawwaffle.dev/glorp/notices.json
 * (`pages/notices.json`, docs/NOTICES.md). Shown only on the [platforms] named,
 * to versions from [minVersion] to [maxVersion] (both included), between
 * [start] and [end] (UTC; a date alone is that whole day). With [sources],
 * only builds marked with one of them ([noticeSource]).
 */
@Serializable
data class Notice(
    val id: String,
    val title: String,
    val text: String,
    val link: String? = null,
    val linkLabel: String? = null,
    val platforms: List<String> = emptyList(),
    val sources: List<String>? = null,
    val minVersion: String? = null,
    val maxVersion: String? = null,
    val start: String? = null,
    val end: String? = null,
)

private val noticeJson = Json { ignoreUnknownKeys = true }

/**
 * The notices in a copy of the file, or null when it isn't one (wrong schema,
 * not JSON). A notice that can't be read is left out; the others still count.
 */
fun readNotices(text: String): List<Notice>? = runCatching {
    val root = noticeJson.parseToJsonElement(text).jsonObject
    if (root["schema"]?.jsonPrimitive?.int != 1) return null
    root["notices"]!!.jsonArray.mapNotNull { element ->
        runCatching { noticeJson.decodeFromJsonElement<Notice>(element as JsonObject) }.getOrNull()
            ?.takeIf { it.id.isNotBlank() && it.title.isNotBlank() && it.link.isSafeLink() }
    }
}.getOrNull()

/** Only web links open from a notice. */
private fun String?.isSafeLink() = this == null || startsWith("https://")

/** A time from the file in milliseconds: an ISO instant, or a date alone (its first moment, or with [endOfDay] the next day's). */
internal fun noticeTime(value: String, endOfDay: Boolean = false): Long? = runCatching {
    if (value.length == 10) {
        Instant.parse("${value}T00:00:00Z").toEpochMilliseconds() + if (endOfDay) DAY_MS else 0L
    } else {
        Instant.parse(value).toEpochMilliseconds()
    }
}.getOrNull()

/**
 * Whether [notice] is for [platform] at [version] at [now], in a build from
 * [source]. A version-limited notice isn't shown when the version is unknown, a
 * source-limited one in an unmarked build, nor one whose dates can't be read.
 */
fun Notice.appliesTo(platform: String, version: String?, now: Long, source: String? = null): Boolean {
    if (platform !in platforms) return false
    if (sources != null && (source.isNullOrBlank() || source !in sources)) return false
    val known = version?.takeIf { it.isNotBlank() && it != "?" }
    if (minVersion != null && (known == null || isNewer(minVersion, known))) return false
    if (maxVersion != null && (known == null || isNewer(known, maxVersion))) return false
    if (start != null && (noticeTime(start) ?: return false) > now) return false
    if (end != null && (noticeTime(end, endOfDay = true) ?: return false) <= now) return false
    return true
}

private const val DAY_MS = 24 * 3_600_000L

/**
 * The notices this build shows in the menu, until dismissed. The file is read
 * with a plain GET ([refresh]: at start, then every [REFRESH_MS] while the app
 * runs); nothing is sent with it. The last copy read and the dismissed ids
 * stay in [prefs] on this device (not synced).
 */
class Notices(
    private val prefs: ChatPrefs,
    private val version: String?,
    private val platform: String = noticePlatform,
    private val source: String? = noticeSource,
    private val now: () -> Long = { Clock.System.now().toEpochMilliseconds() },
) {
    private var all: List<Notice> = prefs.get(CACHED)?.let(::readNotices).orEmpty()

    /** The notices to show, oldest in the file first. */
    var unread by mutableStateOf(pick())
        private set

    private fun pick(): List<Notice> {
        val dismissed = prefs.getList(DISMISSED).toSet()
        val t = now()
        return all.filter { it.id !in dismissed && it.appliesTo(platform, version, t, source) }
    }

    /** Reads the published file. A failed read keeps what was there. */
    suspend fun refresh(http: HttpClient) {
        val text = try {
            // No headers or ids of Glorp's own: the client's plain request.
            val response = http.get(REMOTE_URL)
            if (response.status.value !in 200..299) return
            response.bodyAsText()
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (e: Exception) {
            return
        }
        val read = readNotices(text) ?: return
        all = read
        prefs.put(CACHED, text)
        // Ids no longer in the file needn't be remembered.
        val ids = read.map { it.id }.toSet()
        val dismissed = prefs.getList(DISMISSED)
        if (dismissed.any { it !in ids }) prefs.putList(DISMISSED, dismissed.filter { it in ids })
        unread = pick()
    }

    /** Hides [id] on this device for good. */
    fun dismiss(id: String) {
        prefs.putList(DISMISSED, (prefs.getList(DISMISSED) + id).distinct())
        unread = pick()
    }

    /** Shows again what started, or stops ended, since the last look (dates pass while the app runs). */
    fun recheck() {
        unread = pick()
    }

    companion object {
        const val REMOTE_URL = "https://strawwaffle.dev/glorp/notices.json"
        const val REFRESH_MS = 6 * 3_600_000L
        private const val CACHED = "notices-file"
        private const val DISMISSED = "notices-dismissed"
    }
}
