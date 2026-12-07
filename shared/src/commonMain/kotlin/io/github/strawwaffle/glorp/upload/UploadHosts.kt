package io.github.strawwaffle.glorp.upload

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import io.github.strawwaffle.glorp.chat.ChatPrefs
import io.github.strawwaffle.glorp.diag.AppLog
import io.ktor.client.HttpClient
import io.ktor.client.plugins.onUpload
import io.ktor.client.request.forms.formData
import io.ktor.client.request.forms.submitFormWithBinaryData
import io.ktor.client.request.HttpRequestBuilder
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.put
import io.ktor.client.request.request
import io.ktor.client.request.setBody
import io.ktor.client.request.prepareGet
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.Headers
import io.ktor.http.HttpMethod
import io.ktor.http.content.ByteArrayContent
import io.ktor.http.HttpHeaders
import io.ktor.http.Url
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.time.Clock

/** One of a host's keeping times (Litterbox's 1 hour … 3 days). */
@Serializable
data class HostExpiry(val code: String, val label: String, val hours: Int)

/**
 * An optional key a person pastes in ([keyField], catbox's userhash) that ties
 * uploads to their own account on the host, so they can be deleted: a POST
 * to the host's endpoint with [deleteFields], the key and [deleteFilesField]
 * (the file's name), answered with [deleteOk] when it worked. The key stays
 * on the phone ([UploadAccounts]).
 */
@Serializable
data class HostAccount(
    val keyField: String,
    val keyLabel: String,
    val keyPattern: String,
    val page: String,
    val signup: String? = null,
    val deleteFields: Map<String, String> = emptyMap(),
    val deleteFilesField: String,
    val deleteOk: String,
) {
    /** Whether [key] looks like one of the host's keys. */
    fun valid(key: String): Boolean = runCatching { Regex(keyPattern).matches(key) }.getOrDefault(false)
}

/**
 * How one upload is deleted later without an account ([UploadHost.delete]).
 * [from] reads a secret from the upload's answer (`json:<path>`), kept with
 * the upload on this phone only. [kind] `url`: the secret is a link, requested
 * with [method], only when it's https on one of [urlHosts]. [kind] `key`: the
 * upload's page link (read with [linkFrom], else the link itself) is
 * requested with [method] and the secret in the [header] header. [kind]
 * `query`: [url] is requested with [method] and the secret in its [param]
 * query parameter.
 */
@Serializable
data class HostDelete(
    val kind: String,
    val from: String,
    val method: String,
    val header: String? = null,
    val linkFrom: String? = null,
    val urlHosts: List<String> = emptyList(),
    val url: String? = null,
    val param: String? = null,
)

/**
 * Where uploads go, as `pages/upload-hosts.json` describes it (built into the
 * app; the userscript and DGG DVR carry the same file). [flow] says how it's
 * uploaded to by [uploadToHost]: `form` (multipart POST), `put` (the file as
 * the raw body of a PUT), `controlc` through [ControlC], `gone` not at all
 * (kept so Recent uploads can name it).
 */
@Serializable
data class UploadHost(
    val id: String,
    val label: String,
    val longLabel: String = label,
    val terms: String,
    val flow: String,
    val endpoint: String? = null,
    val fields: Map<String, String> = emptyMap(),
    val fileField: String? = null,
    /** Sent with the upload as they are. */
    val headers: Map<String, String> = emptyMap(),
    val expiryField: String? = null,
    /** `put` hosts: the header the expiry's code goes in. */
    val expiryHeader: String? = null,
    val expiries: List<HostExpiry> = emptyList(),
    val defaultExpiry: String? = null,
    val answer: String? = null,
    val linkHosts: List<String> = emptyList(),
    val linkHasExtension: Boolean = true,
    val maxBytes: Long? = null,
    val kinds: List<String> = emptyList(),
    /** `forever`, `expiry`, `account` or `unknown` (the host doesn't say). */
    val keeps: String,
    /** `none`, `link` or `account`. */
    val canDelete: String,
    val chatPreviews: Boolean,
    val cors: Boolean = false,
    val off: Boolean = false,
    val offNote: String? = null,
    /** The projects that offer it (`app`, `userscript`, `dvr`): the app offers only hosts with `app`. */
    @SerialName("for") val forProjects: List<String> = emptyList(),
    /** Put in front of the returned link's path to make it the file itself (tmpfiles.org's `/dl`). */
    val directPrefix: String? = null,
    /** How long it keeps uploads, where "for good" needs saying more exactly (catbox). */
    val keepsNote: String? = null,
    val rulesNote: String? = null,
    val account: HostAccount? = null,
    val delete: HostDelete? = null,
) {
    /** Whether the app offers it at all. */
    val inApp: Boolean get() = "app" in forProjects

    /** The expiry with [code], else the host's default; null for hosts without a choice. */
    fun expiry(code: String?): HostExpiry? =
        expiries.firstOrNull { it.code == code } ?: expiries.firstOrNull { it.code == defaultExpiry } ?: expiries.firstOrNull()

    /** The most Glorp sends here: the host's limit, or Glorp's own if that's lower. */
    val limit: Long get() = minOf(maxBytes ?: MAX_UPLOAD, MAX_UPLOAD)

    fun takes(kind: String): Boolean = kind in kinds
}

@Serializable
private class HostFile(val format: Int, val defaults: Map<String, String>, val hosts: List<UploadHost>)

private val hostJson = Json { ignoreUnknownKeys = true }

/** The hosts built into this version, in the file's order. */
val BUILT_IN_HOSTS: List<UploadHost> by lazy { builtIn.hosts }

private val builtIn: HostFile by lazy { hostJson.decodeFromString(HostFile.serializer(), UPLOAD_HOSTS_JSON) }

/** The id of the host the app uploads to unless another is picked (the file's `defaults.app`). */
val DEFAULT_HOST: String get() = builtIn.defaults.getValue("app")

/**
 * The built-in hosts with what the published copy of the file says about
 * switching them off. Read when the upload prompt opens and the last read is
 * over a day old ([refresh]); it can only switch a host Glorp knows off (with
 * its note), never add one or change where uploads go. Kept in [prefs].
 */
class UploadHosts(
    private val prefs: ChatPrefs,
    private val now: () -> Long = { Clock.System.now().toEpochMilliseconds() },
) {
    var all by mutableStateOf(withSwitches(readSwitches()))
        private set

    fun byId(id: String?): UploadHost? = all.firstOrNull { it.id == id }

    /** The file's default host for the app; when that's switched off, the first host that can be used. */
    val default: UploadHost get() = byId(DEFAULT_HOST)?.takeIf { usable(it) } ?: choices().firstOrNull() ?: all.first()

    /** Whether uploads can go to [host] here: not off, and a flow Glorp has ([controlc]: whether ControlC is open and connected). */
    fun usable(host: UploadHost, controlc: Boolean = ControlC.OPEN): Boolean = !host.off && host.inApp && when (host.flow) {
        "form" -> host.endpoint != null && host.fileField != null
        "put" -> host.endpoint != null
        "controlc" -> ControlC.OPEN && controlc
        else -> false
    }

    /** Hosts that can be picked here. */
    fun choices(controlc: Boolean = ControlC.OPEN): List<UploadHost> = all.filter { usable(it, controlc) }

    /** Reads the published file again when the last read is over a day old. A failed read changes nothing. */
    suspend fun refresh(http: HttpClient) {
        val t = now()
        val fetched = prefs.get(FETCHED)?.toLongOrNull() ?: 0L
        val tried = prefs.get(TRIED)?.toLongOrNull() ?: 0L
        if (t - fetched < DAY_MS || t - tried < RETRY_MS) return
        prefs.put(TRIED, t.toString())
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
        val switches = readRemoteSwitches(text) ?: return
        prefs.put(SWITCHES, encodeSwitches(switches))
        prefs.put(FETCHED, t.toString())
        all = withSwitches(switches)
    }

    private fun readSwitches(): Map<String, Switch> =
        prefs.get(SWITCHES)?.let { readRemoteSwitches(it, cached = true) }.orEmpty()

    /** What a host's `off` and `offNote` are, from the published file. */
    internal class Switch(val off: Boolean, val note: String?)

    internal companion object {
        const val REMOTE_URL = "https://strawwaffle.dev/glorp/upload-hosts.json"
        const val DAY_MS = 24 * 3_600_000L
        /** After a failed read, the next try waits this long. */
        const val RETRY_MS = 3_600_000L
        private const val SWITCHES = "upload-hosts-switches"
        private const val FETCHED = "upload-hosts-fetched"
        private const val TRIED = "upload-hosts-tried"

        /** The built-in hosts, each switched off where [switches] says so; one off here stays off. */
        fun withSwitches(switches: Map<String, Switch>): List<UploadHost> = BUILT_IN_HOSTS.map { host ->
            val s = switches[host.id]
            if (s != null && s.off && !host.off) host.copy(off = true, offNote = s.note ?: "${host.label} is switched off for now.") else host
        }

        /**
         * `off` and `offNote` of the hosts Glorp knows, from the published file
         * (or the cached copy, [cached]: `{id: {off, offNote}}`); null when it
         * can't be read. Everything else in it is ignored.
         */
        fun readRemoteSwitches(text: String, cached: Boolean = false): Map<String, Switch>? {
            val root = runCatching { hostJson.parseToJsonElement(text) as? JsonObject }.getOrNull() ?: return null
            val known = BUILT_IN_HOSTS.map { it.id }.toSet()
            val entries: List<Pair<String, JsonObject>> = if (cached) {
                root.mapNotNull { (k, v) -> (v as? JsonObject)?.let { k to it } }
            } else {
                (root["hosts"] as? JsonArray ?: return null).mapNotNull { e ->
                    val o = e as? JsonObject ?: return@mapNotNull null
                    val id = (o["id"] as? JsonPrimitive)?.contentOrNull ?: return@mapNotNull null
                    id to o
                }
            }
            return entries.filter { it.first in known }.associate { (id, o) ->
                val off = (o["off"] as? JsonPrimitive)?.booleanOrNull == true
                val note = (o["offNote"] as? JsonPrimitive)?.contentOrNull
                    ?.map { if (it.isISOControl()) ' ' else it }?.joinToString("")?.trim()?.take(300)?.takeIf { it.isNotEmpty() }
                id to Switch(off, note)
            }
        }

        fun encodeSwitches(switches: Map<String, Switch>): String = JsonObject(
            switches.mapValues { (_, s) ->
                JsonObject(buildMap {
                    put("off", JsonPrimitive(s.off))
                    s.note?.let { put("offNote", JsonPrimitive(it)) }
                })
            },
        ).toString()
    }
}

/** Old settings and lists name hosts as the enum did; the file's ids since. */
internal fun hostIdOf(stored: String?): String? = when (stored) {
    "FemboyBeauty" -> "femboy"
    "Catbox" -> "catbox"
    "Litterbox" -> "litterbox"
    "ControlC" -> "controlc"
    else -> stored
}

/**
 * "deleted after 1 day", "kept for good, can't be deleted": what becomes of an
 * upload there. [account]: the person's key for the host is set, so it's
 * kept for good on their account and can be deleted.
 */
fun retention(host: UploadHost, expiry: HostExpiry?, controlc: ControlCTime = ControlCTime.default, account: Boolean = false): String = when {
    host.flow == "controlc" -> "deleted after ${controlc.label}"
    host.keeps == "expiry" && expiry != null -> "deleted after ${expiry.label}"
    host.account != null && account -> "kept for good with your account, can delete"
    host.keeps == "unknown" -> "kept for an unknown time" + if (host.delete != null) ", can be deleted" else ", can't be deleted"
    // Not quite for good (catbox: 2 years without views); the note says how long.
    host.keepsNote != null && host.canDelete == "none" -> "kept long, can't be deleted"
    host.keeps == "forever" && host.canDelete == "none" -> "kept for good, can't be deleted"
    host.keeps == "forever" -> "kept for good"
    else -> "kept while your account keeps it"
}

/** The prompt's host line: "To Litterbox · deleted after 1 day · not previewed in chat". */
fun hostLine(host: UploadHost, expiry: HostExpiry?, controlc: ControlCTime = ControlCTime.default, account: Boolean = false): String =
    listOf("To ${host.label}", retention(host, expiry, controlc, account), if (host.chatPreviews) "previewed in chat" else "not previewed in chat")
        .joinToString(" · ")

/** The host's own site, by its terms page's address: "img.fish", "catbox.moe". */
fun hostSite(host: UploadHost): String =
    runCatching { io.ktor.http.Url(host.terms).host.lowercase().removePrefix("www.") }.getOrNull()?.takeIf { it.isNotEmpty() } ?: host.label

/** The host's home page, to look at before choosing it: "https://img.fish/". */
fun hostHome(host: UploadHost): String = "https://${hostSite(host)}/"

/**
 * What picking [host] means for the people who see the link, in a plain line:
 * whether destiny.gg chat shows the picture (chat-gui loads pictures only from
 * a fixed list, since loading one shares the viewer's IP address with the site),
 * and who then shares their IP address with the host.
 */
fun hostPrivacyNote(host: UploadHost): String {
    val site = hostSite(host)
    return when {
        host.chatPreviews -> "Previewed in destiny.gg chat; everyone who sees it loads it from $site, which sees their IP address."
        host.linkHosts.isEmpty() -> "Not previewed in destiny.gg chat or in Glorp; people see a link, and whoever opens it shares their IP address with $site."
        else -> "Not previewed in destiny.gg chat for most people; they see a link. Glorp users who load it share their IP address with $site."
    }
}

/**
 * What a host is like, in a few words each: previewed in chat, can delete, how
 * long it keeps, size limit. [account]: the person's key for it is set.
 */
fun hostTags(host: UploadHost, account: Boolean = false): List<String> = buildList {
    add(if (host.chatPreviews) "previewed in chat" else "not previewed in chat")
    add(
        when {
            host.account != null && account -> "can delete (with your account)"
            host.canDelete == "link" -> "can delete"
            host.canDelete == "account" -> "can delete on its site"
            else -> "can't be deleted"
        },
    )
    add(
        when {
            host.keeps == "unknown" -> "kept for an unknown time"
            host.keepsNote != null -> host.keepsNote.trim().removeSuffix(".").replaceFirstChar { it.lowercase() }
            host.keeps == "forever" -> "kept for good"
            host.flow == "controlc" -> "kept ${ControlCTime.entries.first().label} to ${ControlCTime.entries.last().label}"
            host.keeps == "expiry" && host.expiries.isNotEmpty() && host.expiries.all { it.hours <= 24 } -> "gone within a day"
            host.keeps == "expiry" && host.expiries.size > 1 -> "kept ${host.expiries.first().label} to ${host.expiries.last().label}"
            host.keeps == "expiry" && host.expiries.size == 1 -> "kept ${host.expiries.single().label}"
            host.keeps == "expiry" -> "deleted after a while"
            else -> "kept by your account"
        },
    )
    if (host.maxBytes != null) add("up to ${limitLabel(host.limit)}")
}

/** "1 GB", "200 MB": a size limit, rounded as hosts state them. */
fun limitLabel(bytes: Long): String {
    val mb = 1024L * 1024
    return when {
        bytes >= 1024 * mb && bytes % (1024 * mb) == 0L -> "${bytes / (1024 * mb)} GB"
        bytes >= mb && bytes % mb == 0L -> "${bytes / mb} MB"
        else -> sizeLabel(bytes)
    }
}

/** The most Glorp uploads (the hosts take more). */
const val MAX_UPLOAD = 50L * 1024 * 1024

/** What went wrong with an upload, as the fixtures name them, and what the prompt makes of it. */
enum class FailKind {
    /** The host answered, not with 2xx. */
    Http,
    /** 2xx without a usable answer. */
    NoLink,
    /** An answer that isn't one of the host's own https links. */
    NotOurs,
    /** The host couldn't be reached. */
    Unreachable,
    /** The host gave a link, but the file there is empty or not what was sent ([checkSaved]). */
    Broken,
    /** Anything else (too big, refused). */
    Other,
}

/** [final]: trying again won't change it (ControlC refused the picture itself). */
open class UploadFailed(message: String, val final: Boolean = false, val kind: FailKind = FailKind.Other) : Exception(message)

/**
 * The link out of a host's answer ([UploadHost.answer]: `text`, or
 * `json:<path>` with dots between keys, numbers for list items). Only a
 * single https link with no whitespace, on one of the host's
 * [UploadHost.linkHosts] and with more of a path than `/`, is taken; anything
 * else fails. A host's [UploadHost.directPrefix] then goes in front of its
 * path (tmpfiles.org/1/a.png → tmpfiles.org/dl/1/a.png).
 */
fun readAnswer(host: UploadHost, status: Int, body: String): String {
    if (status !in 200..299) throw UploadFailed("${host.label} answered with an error (HTTP $status)", kind = FailKind.Http)
    val link = readPath(body, host.answer ?: "text")
    if (link.isNullOrEmpty()) throw UploadFailed("${host.label} gave no link back", kind = FailKind.NoLink)
    if (!isLinkOn(link, host.linkHosts)) {
        throw UploadFailed("${host.label} gave back something that isn't one of its links", kind = FailKind.NotOurs)
    }
    return host.directPrefix?.let { withPrefix(link, it) } ?: link
}

/** What [path] (`text`, or `json:<path>` with dots between keys, numbers for list items) reads from [body]; null when nothing. */
internal fun readPath(body: String, path: String): String? {
    val text = body.trim()
    return when {
        path == "text" -> text
        path.startsWith("json:") -> runCatching {
            var node: kotlinx.serialization.json.JsonElement? = hostJson.parseToJsonElement(text)
            for (key in path.removePrefix("json:").split('.')) {
                node = when (node) {
                    is JsonObject -> node[key]
                    is JsonArray -> key.toIntOrNull()?.let { node.getOrNull(it) }
                    else -> null
                }
            }
            (node as? JsonPrimitive)?.takeIf { it.isString }?.content
        }.getOrNull()
        else -> null
    }
}

/** Whether [link] is a single https link with no whitespace, on one of [hosts], with more of a path than `/`. */
internal fun isLinkOn(link: String, hosts: List<String>): Boolean {
    val url = runCatching { Url(link) }.getOrNull() ?: return false
    return link.startsWith("https://") && url.protocol.name == "https" && url.host in hosts &&
        url.encodedPath.length >= 2 && link.none { it.isWhitespace() }
}

/**
 * What deletes an upload later ([UploadHost.delete]): the [secret] read from
 * the answer and, for kind `key`, the [page] link it's sent to. Kept with the
 * upload on this phone only, never logged, synced or reported.
 */
class DeleteSecret(val secret: String, val page: String? = null)

/**
 * The delete secret in a host's answer, or null when the host has none, the
 * answer holds none, or what it holds can't be used safely: kind `url` needs
 * an https link on [HostDelete.urlHosts]; kind `key` a short secret without
 * control characters and a page link on the host's own [UploadHost.linkHosts].
 */
fun readDelete(host: UploadHost, body: String, link: String): DeleteSecret? {
    val d = host.delete ?: return null
    val secret = readPath(body, d.from)?.trim()?.takeIf { it.isNotEmpty() } ?: return null
    return when (d.kind) {
        "url" -> DeleteSecret(secret).takeIf { isLinkOn(secret, d.urlHosts) }
        "key" -> {
            if (secret.length > 512 || secret.any { it.isISOControl() || it.isWhitespace() }) return null
            val page = d.linkFrom?.let { readPath(body, it) } ?: link
            DeleteSecret(secret, page).takeIf { isLinkOn(page, host.linkHosts) }
        }
        "query" -> DeleteSecret(secret).takeIf { queryKeyOk(secret) }
        else -> null
    }
}

/** A secret fit for a kind `query` delete's parameter: letters, digits, `-` and `_`, at most 200. */
internal fun queryKeyOk(secret: String): Boolean = secret.length in 1..200 && secret.all { it in 'a'..'z' || it in 'A'..'Z' || it in '0'..'9' || it == '-' || it == '_' }

/** [link] with `.[ext]` at the end of its path, unless the path already ends in an extension. */
internal fun withExtension(link: String, ext: String): String {
    if (ext.isEmpty() || ext.any { !it.isLetterOrDigit() }) return link
    val name = link.substringAfterLast('/')
    return if (Regex("\\.\\w+$").containsMatchIn(name) || '?' in link || '#' in link) link else "$link.$ext"
}

/** [link] with [prefix] in front of its path, once: `https://h/1/a.png` → `https://h/dl/1/a.png`. */
internal fun withPrefix(link: String, prefix: String): String {
    val pathStart = link.indexOf('/', "https://".length)
    val p = "/" + prefix.trim('/')
    if (pathStart < 0 || p == "/") return link
    val path = link.substring(pathStart)
    return if (path.startsWith("$p/")) link else link.substring(0, pathStart) + p + path
}

/**
 * What a host gave back for an upload; [withAccount]: made with the person's
 * key for the host; [delete]: what deletes it later, where the host gives one.
 */
class Uploaded(val link: String, val withAccount: Boolean = false, val delete: DeleteSecret? = null)

/** Headers Ktor sets itself and won't take from a caller. */
private val OWN_HEADERS = setOf(HttpHeaders.ContentType.lowercase(), HttpHeaders.ContentLength.lowercase(), HttpHeaders.TransferEncoding.lowercase())

/** Puts the host's [UploadHost.headers] on a request, as they are. */
private fun HttpRequestBuilder.hostHeaders(host: UploadHost) {
    for ((k, v) in host.headers) if (k.lowercase() !in OWN_HEADERS) header(k, v)
}

/**
 * Uploads [picture] to [host], with [expiry] where it takes one: `form` hosts
 * get a multipart POST of their fields and the file as `picture.<ext>` (from
 * its actual format, never its own name); `put` hosts get the bytes as the
 * raw body of a PUT, the expiry in their [UploadHost.expiryHeader]. Both send
 * the host's [UploadHost.headers] and no User-Agent of Glorp's. [progress]
 * goes from 0 to 1. [key]: the person's key for the host's
 * [UploadHost.account], sent in its field instead of the file's empty one;
 * only a valid key is sent. The answer is read by [readAnswer] and
 * [readDelete], and the copy checked by [checkSaved].
 */
suspend fun uploadToHost(
    http: HttpClient,
    host: UploadHost,
    expiry: HostExpiry?,
    picture: Stripped,
    key: String? = null,
    progress: (Float) -> Unit,
): Uploaded {
    val endpoint = host.endpoint
    val fileField = host.fileField
    val form = host.flow == "form" && fileField != null
    val put = host.flow == "put"
    if (!(form || put) || endpoint == null || host.off) throw UploadFailed("Glorp can't upload to ${host.label}")
    if (!host.takes("picture")) throw UploadFailed("${host.label} doesn't take pictures")
    if (picture.bytes.size > host.limit) throw UploadFailed(tooBig(picture.bytes.size.toLong(), host))
    val account = host.account
    val accountKey = key?.takeIf { form && account?.valid(it) == true }
    val time = host.expiry(expiry?.code)
    val onProgress: suspend (Long, Long?) -> Unit = { sent, total -> if (total != null && total > 0) progress((sent.toFloat() / total).coerceIn(0f, 1f)) }
    val response = try {
        if (form) {
            val fields = if (account != null && accountKey != null) host.fields + (account.keyField to accountKey) else host.fields
            val file = Headers.build {
                append(HttpHeaders.ContentType, picture.format.mime)
                append(HttpHeaders.ContentDisposition, "filename=\"${uploadName("picture", picture.format.ext)}\"")
            }
            val parts = formData {
                for ((k, v) in fields) append(k, v)
                val field = host.expiryField
                if (field != null && time != null) append(field, time.code)
                append(fileField!!, picture.bytes, file)
            }
            http.submitFormWithBinaryData(endpoint, parts) {
                // No User-Agent of Glorp's: the hosts get Ktor's generic one, so an upload doesn't say it came from Glorp.
                hostHeaders(host)
                onUpload(onProgress)
            }
        } else {
            http.put(endpoint) {
                hostHeaders(host)
                val h = host.expiryHeader
                if (h != null && time != null) header(h, time.code)
                setBody(ByteArrayContent(picture.bytes, ContentType.parse(picture.format.mime)))
                onUpload(onProgress)
            }
        }
    } catch (e: kotlinx.coroutines.CancellationException) {
        throw e
    } catch (e: Exception) {
        AppLog.note("upload", "${host.id}: no answer (${e::class.simpleName}: ${e.message?.take(120)})")
        throw UploadFailed("${host.label} isn't answering. Check your connection and try again", kind = FailKind.Unreachable)
    }
    val body = try {
        response.bodyAsText()
    } catch (e: kotlinx.coroutines.CancellationException) {
        throw e
    } catch (e: Exception) {
        throw UploadFailed("${host.label} isn't answering. Check your connection and try again", kind = FailKind.Unreachable)
    }
    val answered = try {
        readAnswer(host, response.status.value, body)
    } catch (e: UploadFailed) {
        // What the host said, for the log: never the key (it isn't in the answer, and redact() runs on notes) or a delete secret.
        AppLog.note("upload", "${host.id}: HTTP ${response.status.value} ${response.version}, ${picture.bytes.size} bytes sent, answer: ${answerForLog(host, body)}")
        throw e
    }
    val delete = readDelete(host, body, answered)
    // Links without an extension get the file's own, so chat and Glorp see what kind it is.
    val link = if (host.linkHasExtension) answered else withExtension(answered, picture.format.ext)
    val note = if (host.delete != null && delete == null) ", no usable delete secret" else ""
    AppLog.note("upload", "${host.id}: HTTP ${response.status.value}, ${picture.bytes.size} bytes sent, link back$note")
    checkSaved(http, host, link, picture.bytes.size.toLong())
    return Uploaded(link, withAccount = accountKey != null, delete = delete)
}

/** The start of a host's answer for the log, with any delete secret in it taken out. */
internal fun answerForLog(host: UploadHost, body: String): String {
    var said = body
    host.delete?.let { d -> readPath(body, d.from)?.trim()?.takeIf { it.isNotEmpty() }?.let { said = said.replace(it, "…").replace(it.replace("/", "\\/"), "…") } }
    return said.take(160).replace(Regex("\\s+"), " ")
}

/** How long [checkSaved] waits for the host's answer before taking the link as it is. */
internal const val CHECK_TIMEOUT_MS = 10_000L

/**
 * Asks the host, with one GET request whose body isn't read (no headers of Glorp's, like the
 * upload), what it holds at [link]: hosts have handed back links to empty
 * files. A 2xx answer with a Content-Length of 0, or other than the [sent]
 * bytes, fails the upload (not final, so Retry and the other host stay).
 * When there's no such answer (no connection, timeout, not 2xx, no length)
 * the link is taken as it is, and [log] says why it wasn't checked.
 */
internal suspend fun checkSaved(
    http: HttpClient,
    host: UploadHost,
    link: String,
    sent: Long,
    timeoutMs: Long = CHECK_TIMEOUT_MS,
    log: (String) -> Unit = { AppLog.note("upload", it) },
) {
    val length = try {
        // Timed on Dispatchers.Default: the clock is the real one even where the caller's isn't (tests).
        // A GET whose body is left unread (execute ends before reading it): not HEAD, which
        // files.catbox.moe answers with Content-Length 0 even for a whole file (7 Dec 2026).
        val response = withContext(Dispatchers.Default) {
            withTimeoutOrNull(timeoutMs) {
                http.prepareGet(link).execute { r -> Triple(r.status.value, r.headers[HttpHeaders.ContentEncoding], r.headers[HttpHeaders.ContentLength]) }
            }
        }
        when {
            response == null -> return log("${host.id} copy not checked: no answer in ${timeoutMs / 1000.0} s".replace(".0 s", " s"))
            response.first !in 200..299 -> return log("${host.id} copy not checked: HTTP ${response.first}")
            // An encoded (gzip) answer's length isn't the file's.
            (response.second ?: "identity").trim().lowercase() != "identity" ->
                return log("${host.id} copy not checked: no Content-Length")
            else -> response.third?.trim()?.toLongOrNull()?.takeIf { it >= 0 }
                ?: return log("${host.id} copy not checked: no Content-Length")
        }
    } catch (e: kotlinx.coroutines.CancellationException) {
        throw e
    } catch (e: Exception) {
        return log("${host.id} copy not checked: ${e::class.simpleName}")
    }
    if (length == sent) return
    log("${host.id} saved $length of $sent bytes")
    throw UploadFailed(
        if (length == 0L) "${host.label} saved an empty copy" else "${host.label} saved a broken copy ($length of $sent bytes)",
        kind = FailKind.Broken,
    )
}

/** The file's name in [link], its last path segment ("eh871k.png"); null when there's none. */
internal fun fileNameOf(link: String): String? =
    runCatching { Url(link).encodedPath.substringAfterLast('/') }.getOrNull()?.takeIf { it.isNotEmpty() }

/**
 * Deletes the upload at [link] from [host] with the person's [key] for its
 * account: one POST to the host's endpoint with the account's delete fields,
 * the key and the file's name. Done when the answer is 2xx and says
 * [HostAccount.deleteOk]; otherwise throws with the answer, shortened (and
 * never with the key in it).
 */
suspend fun deleteWithAccount(http: HttpClient, host: UploadHost, key: String, link: String) {
    val account = host.account ?: throw UploadFailed("${host.label} can't delete uploads")
    val endpoint = host.endpoint ?: throw UploadFailed("${host.label} can't delete uploads")
    if (!account.valid(key)) throw UploadFailed("That ${account.keyLabel} doesn't look right")
    val name = fileNameOf(link)?.takeIf { host.linkHosts.any { h -> runCatching { Url(link).host }.getOrNull() == h } }
        ?: throw UploadFailed("That isn't a ${host.label} link")
    val form = formData {
        for ((k, v) in account.deleteFields) append(k, v)
        append(account.keyField, key)
        append(account.deleteFilesField, name)
    }
    val (status, body) = try {
        val response = http.submitFormWithBinaryData(endpoint, form)
        response.status.value to response.bodyAsText()
    } catch (e: kotlinx.coroutines.CancellationException) {
        throw e
    } catch (e: Exception) {
        throw UploadFailed("${host.label} isn't answering. Check your connection and try again", kind = FailKind.Unreachable)
    }
    if (status in 200..299 && body.contains(account.deleteOk, ignoreCase = true)) return
    val said = body.replace(key, "…").map { if (it.isISOControl()) ' ' else it }.joinToString("").trim().take(120)
    throw UploadFailed(
        when {
            status !in 200..299 && said.isEmpty() -> "${host.label} didn't delete it (HTTP $status)"
            status !in 200..299 -> "${host.label} didn't delete it (HTTP $status): $said"
            said.isEmpty() -> "${host.label} didn't say it was deleted"
            else -> "${host.label} didn't delete it: $said"
        },
        kind = if (status in 200..299) FailKind.NoLink else FailKind.Http,
    )
}

/** The methods a host file may name for deleting. */
private val DELETE_METHODS = setOf("GET", "POST", "DELETE")

/**
 * Deletes an upload with what its host gave back for that ([DeleteSecret],
 * kept with the row). Kind `url`: [DeleteSecret.secret] is requested with the
 * host's method, only when it's https on [HostDelete.urlHosts]. Kind `key`:
 * the method goes to [DeleteSecret.page], only when it's https on the host's
 * [UploadHost.linkHosts], with the secret in [HostDelete.header]. Kind
 * `query`: the method goes to [HostDelete.url] (https only) with the secret
 * in its [HostDelete.param] parameter. A 2xx answer
 * means done, and so does a 404 (already gone). Nothing goes out when a check fails, and the secret is never in
 * an error or the log.
 */
suspend fun deleteWithSecret(http: HttpClient, host: UploadHost, delete: DeleteSecret) {
    val d = host.delete
    val cant = UploadFailed("${host.label} can't delete this upload from here")
    if (d == null || host.off || d.method.uppercase() !in DELETE_METHODS) throw cant
    val method = HttpMethod.parse(d.method.uppercase())
    val (target, header) = when (d.kind) {
        "url" -> (delete.secret.takeIf { isLinkOn(it, d.urlHosts) } ?: throw cant) to null
        "key" -> {
            val name = d.header ?: throw cant
            val page = delete.page?.takeIf { isLinkOn(it, host.linkHosts) } ?: throw cant
            if (delete.secret.isEmpty() || delete.secret.any { it.isISOControl() }) throw cant
            page to (name to delete.secret)
        }
        "query" -> {
            val base = d.url?.takeIf { it.startsWith("https://") && it.none { c -> c.isWhitespace() || c == '?' || c == '#' } } ?: throw cant
            val name = d.param?.takeIf { queryKeyOk(it) } ?: throw cant
            if (!queryKeyOk(delete.secret)) throw cant
            "$base?$name=${delete.secret}" to null
        }
        else -> throw cant
    }
    val status = try {
        http.request(target) {
            this.method = method
            header?.let { (k, v) -> header(k, v) }
        }.status.value
    } catch (e: kotlinx.coroutines.CancellationException) {
        throw e
    } catch (e: Exception) {
        AppLog.note("upload", "${host.id} delete: no answer (${e::class.simpleName})")
        throw UploadFailed("${host.label} isn't answering. Check your connection and try again", kind = FailKind.Unreachable)
    }
    AppLog.note("upload", "${host.id} delete: HTTP $status" + if (status == 404) ", taken as already gone" else "")
    // Not there (any more): expired or deleted already, so nothing is left to delete.
    if (status == 404) return
    if (status !in 200..299) throw UploadFailed("${host.label} didn't delete it (HTTP $status)", kind = FailKind.Http)
}

/**
 * The keys people paste in for hosts with an [UploadHost.account] (catbox's
 * userhash), by host id, kept in [store]: sealed by the Keystore on Android
 * and in the Keychain on iOS, like the login. Never in prefs, settings sync,
 * logs or problem reports.
 */
class UploadAccounts(private val store: io.github.strawwaffle.glorp.auth.SecretStore) {
    var keys by mutableStateOf(read())
        private set

    fun key(hostId: String): String? = keys[hostId]

    fun has(hostId: String): Boolean = keys[hostId] != null

    /** Keeps [key] for [host]; false (and nothing kept) when it doesn't fit the host's pattern. */
    fun set(host: UploadHost, key: String): Boolean {
        val account = host.account ?: return false
        val k = key.trim()
        if (!account.valid(k)) return false
        save(keys + (host.id to k))
        return true
    }

    fun remove(hostId: String) = save(keys - hostId)

    private fun save(next: Map<String, String>) {
        keys = next
        store.save(if (next.isEmpty()) null else JsonObject(next.mapValues { JsonPrimitive(it.value) }).toString())
    }

    private fun read(): Map<String, String> = runCatching {
        (hostJson.parseToJsonElement(store.load() ?: return@runCatching emptyMap()) as JsonObject)
            .mapNotNull { (k, v) -> (v as? JsonPrimitive)?.contentOrNull?.let { k to it } }.toMap()
    }.getOrDefault(emptyMap())
}

/** `picture.jpg`, `video.webm`: the name an upload goes as, from what it is after cleaning. */
fun uploadName(kind: String, ext: String): String = "$kind.$ext"

internal fun tooBig(bytes: Long) = "The picture is ${sizeLabel(bytes)}; Glorp uploads pictures up to 50 MB"

internal fun tooBig(bytes: Long, host: UploadHost) =
    if (host.limit >= MAX_UPLOAD) tooBig(bytes) else "The picture is ${sizeLabel(bytes)}; ${host.label} takes up to ${limitLabel(host.limit)}"

/** 2.4 MB, 380 KB. */
fun sizeLabel(bytes: Long): String = when {
    bytes >= 1024 * 1024 -> {
        val tenths = (bytes * 10 + 512 * 1024) / (1024 * 1024)
        "${tenths / 10}.${tenths % 10} MB"
    }
    bytes >= 1024 -> "${(bytes + 512) / 1024} KB"
    else -> "$bytes bytes"
}
