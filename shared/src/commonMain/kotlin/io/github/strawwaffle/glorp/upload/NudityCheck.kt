package io.github.strawwaffle.glorp.upload

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.doubleOrNull
import okio.Buffer

/**
 * ControlC's nudity check, as its desktop app (1.2.3) runs it before every
 * upload: nsfwjs 2.4.2 (with TensorFlow.js 3.7.0) and its quantized
 * MobileNetV2 model at 224×224, the picture drawn at most 512 px on its longer
 * side; Porn + Hentai at 0.60 or more is refused. A GIF is checked a frame a
 * second and its worst frame counts. ControlC relies on it: it's the only
 * nudity check before a picture goes up, so Glorp runs the same one and never
 * uploads to ControlC without it.
 */
interface NudityCheck {
    suspend fun check(bytes: ByteArray, mime: String): NudityResult
}

/** The platform's check: a hidden web view (WebView on Android, WKWebView on iOS) with the same page and model. */
expect fun nudityCheck(): NudityCheck

/** nsfwjs's five classes, each 0 to 1. */
class NudityScores(val classes: Map<String, Double>) {
    /** As the desktop app adds them up. */
    val score: Double get() = (classes["Porn"] ?: Double.NaN) + (classes["Hentai"] ?: Double.NaN)

    override fun toString() = classes.entries.joinToString { "${it.key} ${(it.value * 1000).toInt() / 1000.0}" }
}

sealed interface NudityResult {
    /** [bytes] passed; only a passed picture has a checksum to send. */
    class Passed internal constructor(val bytes: ByteArray, val scores: NudityScores) : NudityResult

    class Flagged(val scores: NudityScores) : NudityResult

    /** The check couldn't run (the model didn't load, the picture couldn't be read …): nothing goes to ControlC. */
    class Unavailable(val reason: String) : NudityResult
}

/** The desktop app's line: refused at 0.60 or more. */
const val NUDITY_LIMIT = 0.60

/**
 * What the check page reported for [bytes] (JSON: `{"classes":{...}}` or
 * `{"error":"..."}`), decided here rather than in the page.
 */
fun nudityVerdict(bytes: ByteArray, report: String?): NudityResult {
    val o = runCatching { report?.let { Json.parseToJsonElement(it) as? JsonObject } }.getOrNull()
        ?: return NudityResult.Unavailable("it gave no answer")
    (o["error"] as? JsonPrimitive)?.content?.let { return NudityResult.Unavailable(it.take(160)) }
    val classes = (o["classes"] as? JsonObject)?.mapNotNull { (k, v) -> (v as? JsonPrimitive)?.doubleOrNull?.let { k to it } }?.toMap()
        ?: return NudityResult.Unavailable("it gave no scores")
    val scores = NudityScores(classes)
    if (!scores.score.isFinite()) return NudityResult.Unavailable("it gave no score")
    return if (scores.score >= NUDITY_LIMIT) NudityResult.Flagged(scores) else NudityResult.Passed(bytes, scores)
}

/**
 * The `scanChecksum` ControlC's upload ends with: MD5 of "hash:" and the
 * picture's bytes, as the desktop app makes it once the check has passed.
 */
fun NudityResult.Passed.scanChecksum(): String = Buffer().writeUtf8("hash:").write(bytes).md5().hex()
