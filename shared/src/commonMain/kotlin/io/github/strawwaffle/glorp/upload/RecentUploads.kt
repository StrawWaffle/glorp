package io.github.strawwaffle.glorp.upload

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import io.github.strawwaffle.glorp.auth.SecretStore
import io.github.strawwaffle.glorp.chat.ChatPrefs
import io.github.strawwaffle.glorp.chat.chatJson
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlin.io.encoding.Base64
import kotlin.time.Clock

/**
 * One upload in the list, kept on this phone only. [host] is the host's id
 * (older rows: the enum's name, see [hostId]); [at] and [expires] are epoch ms
 * ([expires] null where the host keeps it); [thumb] a small JPEG made from
 * the bytes that went up, in Base64. [account]: uploaded with the person's
 * key for the host (catbox's userhash), so it can be deleted with it; the key
 * itself is never kept here. [hasSecret]: the host gave back a secret that
 * deletes it ([DeleteSecret]), kept apart in the sealed store
 * ([RecentUploads.deleteSecret]), never here.
 */
@Serializable
data class RecentUpload(
    val host: String,
    val link: String,
    val at: Long,
    val expires: Long? = null,
    val thumb: String? = null,
    val deleted: Boolean = false,
    val account: Boolean = false,
    val hasSecret: Boolean = false,
) {
    /** The host's id in the host file. */
    val hostId: String get() = hostIdOf(host) ?: host

    /** The thumbnail's bytes; null when there's none. */
    val thumbBytes: ByteArray? get() = thumb?.let { runCatching { Base64.decode(it) }.getOrNull() }
}

/**
 * The last [MAX] uploads made on this phone, newest first. The list is in
 * [prefs] (not synced: sync only sends the settings it names). Rows that
 * expire (Litterbox, put.icu, ControlC) drop off after their time. Nothing
 * here goes on the network (deleting at the host is [deleteWithAccount] and
 * [deleteWithSecret]).
 *
 * Delete secrets (img.fish's delete link, put.icu's key and page link) go in
 * [secrets], sealed like the login (Keystore on Android, Keychain on iOS), as
 * `{link: {s, p}}`: never in prefs, logs, problem reports or sync. Without a
 * store none are kept. A row's secret goes when the row is deleted at its
 * host, expires or drops off the list, so none is left without its row
 * (femboy.beauty's old delete links, kept there as plain strings, go too).
 */
class RecentUploads(
    private val prefs: ChatPrefs,
    private val secrets: SecretStore? = null,
    private val now: () -> Long = { Clock.System.now().toEpochMilliseconds() },
) {
    var list by mutableStateOf(fresh(readList()))
        private set

    init {
        // What expired while Glorp was closed, and secrets whose rows are gone.
        if (list.size != readList().size) save(list) else keepSecretsOf(list)
    }

    /** Adds an upload at the top, which the host deletes after [keptMs] (null: kept); the oldest drop off past [MAX]. */
    fun add(host: UploadHost, uploaded: Uploaded, keptMs: Long?, thumb: ByteArray?) {
        val at = now()
        val secret = uploaded.delete?.takeIf { secrets != null }
        val item = RecentUpload(
            host.id, uploaded.link, at, keptMs?.let { at + it }, thumb?.let { Base64.encode(it) }, account = uploaded.withAccount,
            hasSecret = secret != null,
        )
        if (secret != null) writeSecrets(readSecrets() + (uploaded.link to secret))
        save(fresh(listOf(item) + list.filter { it.link != uploaded.link }))
    }

    /** What deletes the upload at [link] at its host; null when nothing is kept for it. */
    fun deleteSecret(link: String): DeleteSecret? =
        list.firstOrNull { it.link == link && it.hasSecret && !it.deleted }?.let { readSecrets()[link] }

    /** Marks the row with [link] deleted at its host (it stays, greyed, as the others age out); its delete secret goes. */
    fun markDeleted(link: String) = save(list.map { if (it.link == link) it.copy(deleted = true, hasSecret = false) else it })

    /** Forgets every row (nothing is deleted at the hosts), and their secrets. */
    fun clear() = save(emptyList())

    /** Drops the rows whose time is up. */
    fun prune() {
        val kept = fresh(list)
        if (kept.size != list.size) save(kept)
    }

    /** When the next row expires, epoch ms; null when none will. */
    fun nextExpiry(): Long? = list.mapNotNull { it.expires }.minOrNull()

    private fun fresh(rows: List<RecentUpload>): List<RecentUpload> {
        val t = now()
        return rows.filter { it.expires == null || it.expires > t }.take(MAX)
    }

    private fun save(rows: List<RecentUpload>) {
        list = rows
        prefs.put(KEY, if (rows.isEmpty()) null else chatJson.encodeToString(rowsSerializer, rows))
        keepSecretsOf(rows)
    }

    private fun readList(): List<RecentUpload> =
        prefs.get(KEY)?.let { runCatching { chatJson.decodeFromString(rowsSerializer, it) }.getOrNull() }.orEmpty()

    /** Keeps only the secrets of [rows] that still have one. */
    private fun keepSecretsOf(rows: List<RecentUpload>) {
        val store = secrets ?: return
        if (store.load() == null) return
        val wanted = rows.filter { it.hasSecret && !it.deleted }.map { it.link }.toSet()
        val all = readSecrets()
        val kept = all.filterKeys { it in wanted }
        // Also rewrites a store holding anything else (femboy.beauty's old plain links).
        if (kept.size != all.size || store.load() != encodeSecrets(kept)) writeSecrets(kept)
    }

    private fun readSecrets(): Map<String, DeleteSecret> = runCatching {
        val text = secrets?.load() ?: return@runCatching emptyMap()
        (chatJson.parseToJsonElement(text) as JsonObject).mapNotNull { (link, v) ->
            val o = v as? JsonObject ?: return@mapNotNull null
            val s = (o["s"] as? JsonPrimitive)?.contentOrNull ?: return@mapNotNull null
            link to DeleteSecret(s, (o["p"] as? JsonPrimitive)?.contentOrNull)
        }.toMap()
    }.getOrDefault(emptyMap())

    private fun writeSecrets(next: Map<String, DeleteSecret>) {
        secrets?.save(if (next.isEmpty()) null else encodeSecrets(next))
    }

    private fun encodeSecrets(m: Map<String, DeleteSecret>): String = JsonObject(
        m.mapValues { (_, d) -> JsonObject(buildMap { put("s", JsonPrimitive(d.secret)); d.page?.let { put("p", JsonPrimitive(it)) } }) },
    ).toString()

    companion object {
        const val MAX = 20
        private const val KEY = "upload-recent"
        private val rowsSerializer = ListSerializer(RecentUpload.serializer())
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
