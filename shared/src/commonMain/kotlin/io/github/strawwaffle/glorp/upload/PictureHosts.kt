package io.github.strawwaffle.glorp.upload

import io.ktor.client.HttpClient
import io.ktor.client.plugins.onUpload
import io.ktor.client.request.forms.formData
import io.ktor.client.request.forms.submitFormWithBinaryData
import io.ktor.client.statement.bodyAsText
import io.ktor.http.Headers
import io.ktor.http.HttpHeaders
import io.ktor.http.Url
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive

/**
 * Where pictures go. All but ControlC take anonymous uploads (ControlC's go through an account, see
 * [ControlC]); destiny.gg chat previews femboy.beauty's and catbox's.
 * [terms] is the service's terms of service, linked under the host picker (Litterbox is catbox's).
 */
enum class PictureHost(val label: String, val endpoint: String, val previewed: Boolean, val terms: String) {
    FemboyBeauty("femboy.beauty", "https://femboy.beauty/api/upload", true, "https://femboy.beauty/terms"),
    Catbox("catbox.moe", "https://catbox.moe/user/api.php", true, "https://catbox.moe/legal.php"),
    Litterbox("Litterbox", "https://litterbox.catbox.moe/resources/internals/api.php", false, "https://catbox.moe/legal.php"),
    ControlC("ControlC", io.github.strawwaffle.glorp.upload.ControlC.SITE, false, io.github.strawwaffle.glorp.upload.ControlC.TERMS),
    ;

    /** Whether [host] is this service's own, where its links may point. */
    fun owns(host: String): Boolean = when (this) {
        FemboyBeauty -> host == "femboy.beauty" || host.endsWith(".femboy.beauty")
        Catbox -> host == "files.catbox.moe"
        Litterbox -> host == "litter.catbox.moe"
        ControlC -> host == "controlc.com"
    }
}

/** How long Litterbox keeps a picture. */
enum class LitterboxTime(val code: String, val label: String, val hours: Int) {
    Hour("1h", "1 hour", 1),
    HalfDay("12h", "12 hours", 12),
    Day("24h", "1 day", 24),
    ThreeDays("72h", "3 days", 72),
}

/** "kept on femboy.beauty", as the prompt says it. */
fun retention(host: PictureHost, time: LitterboxTime, controlc: ControlCTime = ControlCTime.default): String = when (host) {
    PictureHost.FemboyBeauty -> "kept on femboy.beauty"
    PictureHost.Catbox -> "kept permanently; it can't be deleted"
    PictureHost.Litterbox -> "deleted after ${time.label}"
    PictureHost.ControlC -> "deleted after ${controlc.label}"
}

/** The most Glorp uploads (the hosts take more). */
const val MAX_UPLOAD = 50L * 1024 * 1024

/** [final]: trying again won't change it (ControlC refused the picture itself). */
open class UploadFailed(message: String, val final: Boolean = false) : Exception(message)

/**
 * The link out of a host's answer. Only an https link on the host's own
 * domain is taken; anything else (an error page, a link elsewhere) fails.
 */
fun readAnswer(host: PictureHost, status: Int, body: String): String {
    val text = body.trim()
    val link = when (host) {
        PictureHost.FemboyBeauty -> runCatching {
            (Json.parseToJsonElement(text) as? JsonObject)?.get("link")?.jsonPrimitive?.contentOrNull
        }.getOrNull()
        PictureHost.Catbox, PictureHost.Litterbox -> text.takeIf { it.lines().size == 1 }
        PictureHost.ControlC -> null // its own flow, ControlC.upload
    }
    if (status !in 200..299 || link == null) {
        throw UploadFailed(if (status in 200..299) "${host.label} gave no link back" else "${host.label} answered with an error (HTTP $status)")
    }
    val url = runCatching { Url(link) }.getOrNull()
    if (url == null || !link.startsWith("https://") || url.protocol.name != "https" || !host.owns(url.host) ||
        url.encodedPath.length < 2 || link.any { it.isWhitespace() }
    ) {
        throw UploadFailed("${host.label} gave back something that isn't one of its links")
    }
    return link
}

/** Uploads [picture] to [host]; the link to it, and femboy.beauty's delete link. [progress] goes from 0 to 1. */
suspend fun uploadPicture(
    http: HttpClient,
    host: PictureHost,
    time: LitterboxTime,
    picture: Stripped,
    progress: (Float) -> Unit,
): Uploaded {
    if (picture.bytes.size > MAX_UPLOAD) throw UploadFailed(tooBig(picture.bytes.size.toLong()))
    // A name of Glorp's own: the original file name stays on the phone.
    val file = Headers.build {
        append(HttpHeaders.ContentType, picture.format.mime)
        append(HttpHeaders.ContentDisposition, "filename=\"picture.${picture.format.ext}\"")
    }
    val form = formData {
        when (host) {
            PictureHost.FemboyBeauty -> append("file", picture.bytes, file)
            PictureHost.Catbox -> {
                append("reqtype", "fileupload")
                append("userhash", "")
                append("fileToUpload", picture.bytes, file)
            }
            PictureHost.Litterbox -> {
                append("reqtype", "fileupload")
                append("time", time.code)
                append("fileToUpload", picture.bytes, file)
            }
            PictureHost.ControlC -> throw UploadFailed("ControlC uploads go through its own steps")
        }
    }
    val response = try {
        http.submitFormWithBinaryData(host.endpoint, form) {
            // No User-Agent of Glorp's: the hosts get Ktor's generic one, so an upload doesn't say it came from Glorp.
            onUpload { sent, total -> if (total != null && total > 0) progress((sent.toFloat() / total).coerceIn(0f, 1f)) }
        }
    } catch (e: kotlinx.coroutines.CancellationException) {
        throw e
    } catch (e: Exception) {
        throw UploadFailed("Couldn't reach ${host.label}. Check your connection and try again")
    }
    val body = response.bodyAsText()
    val link = readAnswer(host, response.status.value, body)
    return Uploaded(link, if (host == PictureHost.FemboyBeauty) readDeleteLink(body) else null)
}

internal fun tooBig(bytes: Long) = "The picture is ${sizeLabel(bytes)}; Glorp uploads pictures up to 50 MB"

/** 2.4 MB, 380 KB. */
fun sizeLabel(bytes: Long): String = when {
    bytes >= 1024 * 1024 -> {
        val tenths = (bytes * 10 + 512 * 1024) / (1024 * 1024)
        "${tenths / 10}.${tenths % 10} MB"
    }
    bytes >= 1024 -> "${(bytes + 512) / 1024} KB"
    else -> "$bytes bytes"
}
