package io.github.strawwaffle.glorp.diag

import io.github.strawwaffle.glorp.chat.ChatSocket
import io.ktor.client.HttpClient
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.http.encodeURLParameter
import io.ktor.http.isSuccess
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put

/** What a problem report needs from the platform. */
interface Diagnostics {
    /** Which Glorp sends the report: "android" or "ios" (the API's `app`). */
    val app: String get() = "android"

    /** Glorp's version, such as "0.1.23". */
    val version: String

    /** A dev build (test site, debug key): reports say so after the version. */
    val dev: Boolean get() = false

    /** The phone and its system, such as "Google Pixel 9, Android 16 (API 36)". */
    val device: String

    /** What the last crash saved (see [crashText]), until it's reported or dismissed. */
    fun lastCrash(): String?

    fun clearCrash()
}

/** Where reports go: a GitHub issue form whose fields the link fills in. */
const val ISSUES = "https://github.com/StrawWaffle/glorp/issues/new"

/**
 * A problem report as the user sees it before sending, and the link that
 * opens it as a new issue. The issue form (`.github/ISSUE_TEMPLATE/problem.yml`)
 * takes its fields from the link's query, by field id.
 */
class ProblemReport(
    val what: String,
    val version: String,
    val device: String,
    val crash: String?,
    val log: List<String>,
    /** The API's `app`: "android" or "ios". */
    val app: String = "android",
    /** From a dev build: shown as "0.1.70 (dev)", sent to the API as "0.1.70-dev". */
    val dev: Boolean = false,
) {
    /** The version as people read it. */
    val shownVersion: String get() = if (dev) "$version (dev)" else version

    /**
     * The version as the API takes it (a release's own, or with "-dev" added,
     * ".dev" after a pre-release's suffix, since it allows one suffix).
     */
    val sentVersion: String get() = when {
        !dev -> version
        '-' in version -> "$version.dev"
        else -> "$version-dev"
    }

    val title: String
        get() = what.lineSequence().firstOrNull { it.isNotBlank() }?.trim()?.take(80)
            ?: crash?.lineSequence()?.firstOrNull { it.startsWith("Exception: ") }?.removePrefix("Exception: ")?.take(80)?.let { "Crash: $it" }
            ?: "Problem report"

    /** The crash, then the log, cut from the oldest end to fit [budget] characters. */
    fun details(budget: Int = Int.MAX_VALUE): String {
        val crashPart = crash?.let { "Crash:\n${it.trimEnd()}\n\n" }.orEmpty()
        if (log.isEmpty() || crashPart.length >= budget) return crashPart.trimEnd().take(budget)
        val header = "Recent log (UTC):\n"
        // Room for the note on what was left out, too.
        var room = budget - crashPart.length - header.length - 32
        // Sign-in lines first (up to half the room), newest first, so a report
        // about signing in still has them after a busy while; then the rest,
        // newest first. They're shown in the log's own order.
        val keep = BooleanArray(log.size)
        var signinRoom = room / 2
        for (i in log.indices.reversed()) {
            val line = log[i]
            if (!isSignIn(line) || line.length + 1 > signinRoom) continue
            keep[i] = true
            signinRoom -= line.length + 1
            room -= line.length + 1
        }
        for (i in log.indices.reversed()) {
            if (keep[i]) continue
            val line = log[i]
            if (line.length + 1 > room) break
            keep[i] = true
            room -= line.length + 1
        }
        val kept = log.filterIndexed { i, _ -> keep[i] }
        val cut = log.size - kept.size
        val note = if (cut > 0) "($cut earlier lines left out)\n" else ""
        return crashPart + header + note + kept.joinToString("\n")
    }

    /** All of it as plain text, for copying. */
    fun text(): String = buildString {
        append("What happened: ").append(what.ifBlank { "(not given)" }).append('\n')
        append("Glorp ").append(shownVersion).append(" on ").append(device).append("\n\n")
        append(details())
    }

    /**
     * The new-issue link with the fields filled in. Links past about 8 KB are
     * refused, so the log is cut to fit.
     */
    fun issueLink(limit: Int = 7_500): String {
        fun param(name: String, value: String) = "&$name=" + value.encodeURLParameter()
        val fixed = "$ISSUES?template=problem.yml" + param("title", title.take(200)) + param("what", what.take(2_000)) +
            param("version", shownVersion) + param("device", device) + "&details="
        // Encoding can triple a character; fit the details by trying smaller budgets.
        var budget = limit - fixed.length
        while (budget > 0) {
            val encoded = details(budget).encodeURLParameter()
            if (fixed.length + encoded.length <= limit) return fixed + encoded
            budget -= maxOf(200, (fixed.length + encoded.length - limit) / 2)
        }
        return fixed
    }
}

/** What sending a report to Glorp's server came to. */
sealed interface ReportResult {
    /** Received; [code] ("GLORP-7Q4KX2") names it. */
    data class Sent(val code: String) : ReportResult

    /** Not received; [why] says so plainly. */
    data class Failed(val why: String) : ReportResult
}

/** The body of `POST /report` (the API's limits: what 4,000 characters, details 200,000, device 200, nick 40). */
internal fun ProblemReport.requestJson(nick: String?): String = buildJsonObject {
    put("app", app)
    put("version", sentVersion.take(32))
    put("device", device.take(200))
    put("what", what.take(4_000))
    put("details", details(200_000))
    val name = nick?.trim()?.takeIf { it.isNotEmpty() }?.take(40)
    if (name != null) put("nick", name) else put("nick", JsonNull)
}.toString()

/**
 * Sends [report] to the Glorp API at [base] (`POST /report`), with [nick]
 * only if the person chose to add it. Only on a tap; never retried.
 */
suspend fun sendReport(client: HttpClient, base: String, report: ProblemReport, nick: String?): ReportResult = try {
    val response = client.post(base.trimEnd('/') + "/report") {
        header(HttpHeaders.UserAgent, ChatSocket.USER_AGENT)
        contentType(ContentType.Application.Json)
        setBody(report.requestJson(nick))
    }
    val body = runCatching { response.bodyAsText() }.getOrDefault("")
    fun field(name: String) = runCatching { Json.parseToJsonElement(body).jsonObject[name]?.jsonPrimitive?.content }.getOrNull()
    val code = field("code")
    when {
        response.status.isSuccess() && code != null && code.startsWith("GLORP-") -> ReportResult.Sent(code)
        response.status == HttpStatusCode.TooManyRequests ->
            ReportResult.Failed("Too many reports for now" + (field("error")?.let { ": $it" } ?: ".") + " Try again later, or use one of the other ways below.")
        response.status == HttpStatusCode.PayloadTooLarge ->
            ReportResult.Failed("The report is too big for Glorp's server. Leave out the log, or use one of the other ways below.")
        else -> ReportResult.Failed("Glorp's server didn't take it (${response.status.value}). Use one of the other ways below.")
    }
} catch (e: kotlinx.coroutines.CancellationException) {
    throw e
} catch (_: Exception) {
    ReportResult.Failed("Couldn't reach Glorp's server. Check your connection, or use one of the other ways below.")
}

/** What a crash saves: when, where, the exception and its stack, and the log just before. */
fun crashText(error: Throwable, thread: String, version: String, atIso: String, log: List<String>): String = buildString {
    append("Exception: ").append(error::class.qualifiedName ?: error::class.simpleName).append(": ")
        .append(redact(error.message.orEmpty()).take(300)).append('\n')
    append("Thread: ").append(thread).append(", Glorp ").append(version).append(", at ").append(atIso).append('\n')
    error.stackTraceToString().lineSequence().drop(1).take(40).forEach { append(redact(it)).append('\n') }
    if (log.isNotEmpty()) {
        append("\nLog before it (UTC):\n")
        log.takeLast(60).forEach { append(it).append('\n') }
    }
}

/** A log line written by a sign-in (`HH:MM:SS signin: …`). */
private fun isSignIn(line: String) = line.indexOf(" ${AppLog.SIGNIN}: ").let { it in 0..9 }
