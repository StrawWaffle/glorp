package io.github.strawwaffle.glorp.upload

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import io.github.strawwaffle.glorp.auth.SecretStore
import io.github.strawwaffle.glorp.chat.ChatPrefs
import io.github.strawwaffle.glorp.chat.chatJson
import io.ktor.client.HttpClient
import io.ktor.client.request.get
import io.ktor.client.statement.bodyAsText
import io.ktor.http.Url
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.MapSerializer
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive
import kotlin.io.encoding.Base64
import kotlin.time.Clock

/** What a host gave back for an upload: the link, and femboy.beauty's delete link. */
class Uploaded(val link: String, val delete: String? = null)

/**
 * One upload in the list, kept on this phone only. [host] is a [PictureHost]'s
 * name; [at] and [expires] are epoch ms ([expires] null where the host keeps
 * it); [thumb] a small JPEG made from the bytes that went up, in Base64.
 * The delete link isn't here: it's kept apart, encrypted ([RecentUploads]).
 */
@Serializable
data class RecentUpload(
    val host: String,
    val link: String,
    val at: Long,
    val expires: Long? = null,
    val thumb: String? = null,
    val deleted: Boolean = false,
) {
    val pictureHost: PictureHost? get() = PictureHost.entries.firstOrNull { it.name == host }

    /** The thumbnail's bytes; null when there's none. */
    val thumbBytes: ByteArray? get() = thumb?.let { runCatching { Base64.decode(it) }.getOrNull() }
}

/**
 * The last [MAX] uploads made on this phone, newest first, for taking one
 * down later where the host allows it. The list is in [prefs] (not synced:
 * sync only sends the settings it names); femboy.beauty's delete links, which
 * delete the picture for anyone holding one, are in [deleteLinks]
 * (encrypted on Android, as the ControlC and sync tokens). Rows that expire
 * (Litterbox, ControlC) drop off after their time. Nothing here goes on the
 * network except the delete asked for.
 */
class RecentUploads(
    private val prefs: ChatPrefs,
    private val deleteLinks: SecretStore,
    private val http: HttpClient,
    private val now: () -> Long = { Clock.System.now().toEpochMilliseconds() },
) {
    private var links: Map<String, String> = readLinks()

    var list by mutableStateOf(fresh(readList()))
        private set

    /** Links being deleted right now. */
    var deleting by mutableStateOf(emptySet<String>())
        private set

    /** Why the last delete of a link failed, by link. */
    var problems by mutableStateOf(emptyMap<String, String>())
        private set

    init {
        // What expired while Glorp was closed.
        if (list.size != readList().size) save(list)
    }

    /** Adds an upload at the top, which the host deletes after [keptMs] (null: kept); the oldest drop off past [MAX]. */
    fun add(host: PictureHost, uploaded: Uploaded, keptMs: Long?, thumb: ByteArray?) {
        val at = now()
        val item = RecentUpload(host.name, uploaded.link, at, keptMs?.let { at + it }, thumb?.let { Base64.encode(it) })
        val delete = uploaded.delete?.takeIf { host == PictureHost.FemboyBeauty && femboyDeleteUrl(it) != null }
        if (delete != null) links = links + (uploaded.link to delete)
        save(fresh(listOf(item) + list.filter { it.link != uploaded.link }))
    }

    /** Whether Glorp can delete [item]: a femboy.beauty upload with its delete link kept. */
    fun canDelete(item: RecentUpload): Boolean =
        item.pictureHost == PictureHost.FemboyBeauty && !item.deleted && links[item.link] != null

    /** Forgets every row and delete link (nothing is deleted at the hosts). */
    fun clear() = save(emptyList())

    /** Drops the rows whose time is up. */
    fun prune() {
        val kept = fresh(list)
        if (kept.size != list.size) save(kept)
    }

    /** When the next row expires, epoch ms; null when none will. */
    fun nextExpiry(): Long? = list.mapNotNull { it.expires }.minOrNull()

    /** Deletes [item] from femboy.beauty; on success the row says so, otherwise [problems] says why. */
    suspend fun delete(item: RecentUpload) {
        val link = links[item.link]
        if (link == null || item.pictureHost != PictureHost.FemboyBeauty) {
            problems = problems + (item.link to "Glorp has no delete link for this picture")
            return
        }
        if (item.link in deleting) return
        deleting = deleting + item.link
        problems = problems - item.link
        val reason = try {
            deleteFromFemboy(http, link)
        } finally {
            deleting = deleting - item.link
        }
        if (reason == null) {
            links = links - item.link
            save(list.map { if (it.link == item.link) it.copy(deleted = true) else it })
        } else {
            problems = problems + (item.link to reason)
        }
    }

    private fun fresh(rows: List<RecentUpload>): List<RecentUpload> {
        val t = now()
        return rows.filter { it.expires == null || it.expires > t }.take(MAX)
    }

    private fun save(rows: List<RecentUpload>) {
        list = rows
        prefs.put(KEY, if (rows.isEmpty()) null else chatJson.encodeToString(rowsSerializer, rows))
        // Delete links only for rows still listed and not yet deleted.
        links = links.filterKeys { k -> rows.any { it.link == k && !it.deleted } }
        saveLinks()
    }

    private fun saveLinks() {
        val text = if (links.isEmpty()) null else chatJson.encodeToString(linksSerializer, links)
        if (text != deleteLinks.load()) deleteLinks.save(text)
    }

    private fun readList(): List<RecentUpload> =
        prefs.get(KEY)?.let { runCatching { chatJson.decodeFromString(rowsSerializer, it) }.getOrNull() }.orEmpty()

    private fun readLinks(): Map<String, String> =
        deleteLinks.load()?.let { runCatching { chatJson.decodeFromString(linksSerializer, it) }.getOrNull() }.orEmpty()

    companion object {
        const val MAX = 20
        private const val KEY = "upload-recent"
        private val rowsSerializer = ListSerializer(RecentUpload.serializer())
        private val linksSerializer = MapSerializer(String.serializer(), String.serializer())
    }
}

/**
 * The delete link out of femboy.beauty's answer (`"delete": "https://femboy.beauty/delete?<key>"`),
 * or null when there's none Glorp would use.
 */
fun readDeleteLink(body: String): String? {
    val link = runCatching {
        (chatJson.parseToJsonElement(body.trim()) as? JsonObject)?.get("delete")?.jsonPrimitive?.contentOrNull
    }.getOrNull() ?: return null
    return link.takeIf { femboyDeleteUrl(it) != null }
}

/**
 * What a delete link asks: femboy.beauty's own delete page (`/delete?<key>`)
 * calls `GET /api/delete?key=<key>` on the same host, so Glorp does the same.
 * Null for anything that isn't such a link.
 */
fun femboyDeleteUrl(deleteLink: String): String? {
    if (!deleteLink.startsWith("https://") || deleteLink.any { it.isWhitespace() }) return null
    val url = runCatching { Url(deleteLink) }.getOrNull() ?: return null
    if (url.protocol.name != "https" || !PictureHost.FemboyBeauty.owns(url.host)) return null
    if (url.encodedPath != "/delete" && url.encodedPath != "/delete/") return null
    val key = url.encodedQuery
    if (key.isEmpty() || !key.all { it.isLetterOrDigit() && it.code < 128 || it in "-_.~" }) return null
    return "https://${url.host}/api/delete?key=$key"
}

/** Asks femboy.beauty to delete the picture behind [deleteLink]; null when it did, otherwise why not. */
suspend fun deleteFromFemboy(http: HttpClient, deleteLink: String): String? {
    val api = femboyDeleteUrl(deleteLink) ?: return "Glorp has no usable delete link for this picture"
    val response = try {
        http.get(api)
    } catch (e: kotlinx.coroutines.CancellationException) {
        throw e
    } catch (e: Exception) {
        return "Couldn't reach femboy.beauty. Check your connection and try again"
    }
    val body = try {
        response.bodyAsText()
    } catch (e: kotlinx.coroutines.CancellationException) {
        throw e
    } catch (e: Exception) {
        ""
    }
    return readDeleteAnswer(response.status.value, body)
}

/**
 * femboy.beauty's answer to a delete: `{"success":true}`, or
 * `{"error":<code>,"message":"…"}`; 503 while it's under maintenance.
 * Null when it's deleted, otherwise why not, in a line.
 */
fun readDeleteAnswer(status: Int, body: String): String? {
    val json = runCatching { chatJson.parseToJsonElement(body.trim()) as? JsonObject }.getOrNull()
    if (status in 200..299 && json?.get("success")?.jsonPrimitive?.booleanOrNull == true) return null
    val message = runCatching { json?.get("message")?.jsonPrimitive?.contentOrNull }.getOrNull()
        ?.map { if (it.isISOControl()) ' ' else it }?.joinToString("")?.trim()?.take(200)?.takeIf { it.isNotEmpty() }
    return when {
        status == 503 -> "femboy.beauty is down for maintenance. Try again later"
        message != null -> "femboy.beauty didn't delete it: $message" + if (status in 200..299) "" else " (HTTP $status)"
        status in 200..299 -> "femboy.beauty didn't say it was deleted"
        else -> "femboy.beauty answered with an error (HTTP $status)"
    }
}

/** "1 hour", "12 hours", "3 days": how long a host keeps an upload, from its [ms]. */
fun keptFor(ms: Long): String {
    val minutes = (ms + 30_000) / 60_000
    fun plural(n: Long, one: String) = if (n == 1L) "1 $one" else "$n ${one}s"
    return when {
        minutes >= 24 * 60 && minutes % (24 * 60) == 0L -> plural(minutes / (24 * 60), "day")
        minutes >= 60 && minutes % 60 == 0L -> plural(minutes / 60, "hour")
        else -> plural(minutes, "minute")
    }
}
