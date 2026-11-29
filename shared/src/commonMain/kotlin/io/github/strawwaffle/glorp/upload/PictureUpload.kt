package io.github.strawwaffle.glorp.upload

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import io.github.strawwaffle.glorp.chat.ChatPrefs
import io.ktor.client.HttpClient
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * What the platform does for uploads: its photo picker and its share sheet.
 * Android's is in MainActivity; null where there's none yet (iOS).
 */
interface PicturePlatform {
    /** Opens the system's photo picker; null when nothing was picked. */
    fun pick(onPicked: (PickedPicture?) -> Unit)

    /** Puts Glorp in the system's share sheet for pictures, or takes it out. */
    fun setShareTarget(on: Boolean)
}

/** A picture's bytes as read from the phone, or why they couldn't be. */
class PickedPicture(val bytes: ByteArray?, val problem: String? = null)

/** A picture shared to Glorp from another app, waiting for the prompt. */
object SharedPictures {
    val pending = MutableStateFlow<PickedPicture?>(null)
}

/**
 * Turns a JPEG or PNG upright by its EXIF [orientation] (2 to 8), decoding
 * and encoding it again as the same kind; the result is stripped like any
 * picture. Null where it can't.
 */
expect fun uprightPicture(picture: ByteArray, orientation: Int): ByteArray?

/**
 * A small JPEG of [picture] for the list of recent uploads (at most
 * [THUMB_SIZE] px a side), or null where it can't be made.
 */
expect fun thumbnail(picture: ByteArray): ByteArray?

/** The longest side of a recent upload's thumbnail, in px. */
const val THUMB_SIZE = 96

/**
 * Decodes a picture of another kind (HEIC, AVIF …) and encodes it as JPEG,
 * or PNG when it has transparency; the result carries no metadata. Null
 * where it can't.
 */
expect fun convertPicture(bytes: ByteArray): ByteArray?

/** The upload settings, kept on this phone. Off until turned on. */
class UploadSettings(private val prefs: ChatPrefs) {
    var enabled by mutableStateOf(prefs.get(ENABLED) == "true")
        private set
    /** The explanation shown on turning uploads on, once. */
    var explained by mutableStateOf(prefs.get(EXPLAINED) == "true")
        private set
    var host by mutableStateOf(
        PictureHost.entries.firstOrNull { it.name == prefs.get(HOST) && (it != PictureHost.ControlC || ControlC.OPEN) } ?: PictureHost.FemboyBeauty,
    )
        private set
    var litterboxTime by mutableStateOf(LitterboxTime.entries.firstOrNull { it.name == prefs.get(LITTERBOX) } ?: LitterboxTime.Hour)
        private set
    var controlcTime by mutableStateOf(ControlCTime.entries.firstOrNull { it.name == prefs.get(CONTROLC_TIME) } ?: ControlCTime.default)
        private set
    /**
     * The picture button beside the message box, shown until hidden. While
     * uploads are off it opens their settings, so it doubles as the way in.
     */
    var buttonHidden by mutableStateOf(prefs.get(BUTTON_HIDDEN) == "true")
        private set

    fun hideButton(hidden: Boolean) {
        buttonHidden = hidden
        prefs.put(BUTTON_HIDDEN, hidden.toString())
    }

    /** Glorp in the share sheet for pictures (only while uploads are on). */
    var shareTarget by mutableStateOf(prefs.get(SHARE) == "true")
        private set

    fun enable(on: Boolean) {
        enabled = on
        prefs.put(ENABLED, on.toString())
        if (on) {
            explained = true
            prefs.put(EXPLAINED, "true")
        }
    }

    fun pickHost(h: PictureHost) {
        if (h == PictureHost.ControlC && !ControlC.OPEN) return
        host = h
        prefs.put(HOST, h.name)
    }

    fun pickTime(t: LitterboxTime) {
        litterboxTime = t
        prefs.put(LITTERBOX, t.name)
    }

    fun pickControlCTime(t: ControlCTime) {
        controlcTime = t
        prefs.put(CONTROLC_TIME, t.name)
    }

    fun share(on: Boolean) {
        shareTarget = on
        prefs.put(SHARE, on.toString())
    }

    private companion object {
        const val ENABLED = "upload-enabled"
        const val EXPLAINED = "upload-explained"
        const val HOST = "upload-host"
        const val LITTERBOX = "upload-litterbox"
        const val CONTROLC_TIME = "upload-controlc-time"
        const val SHARE = "upload-share"
        const val BUTTON_HIDDEN = "upload-button-hidden"
    }
}

/** A picture ready to go: stripped and checked. */
class Prepared(
    val picture: Stripped,
    val removed: Removed,
    /** It was another kind of picture, made a JPEG or PNG on the phone. */
    val converted: Boolean,
) {
    /** "Removed: …" or "No hidden details found". */
    val removedLine: String
        get() = when {
            converted -> "Removed: ${removed.describe() ?: "hidden details"} (made a ${picture.format.label} on your phone)"
            else -> removed.describe()?.let { "Removed: $it" } ?: "No hidden details found"
        }

    /** "1920×1080 JPEG, 2.4 MB". */
    val sizeLine: String
        get() = "${picture.width}×${picture.height} ${picture.format.label}, ${sizeLabel(picture.bytes.size.toLong())}"
}

/**
 * Gets [raw] ready to upload: another kind of picture is made a JPEG or PNG,
 * a JPEG or PNG that's turned by its EXIF is made upright, then everything is
 * stripped and checked. Throws [BadPicture] when it can't be.
 */
fun preparePicture(
    raw: ByteArray,
    upright: (ByteArray, Int) -> ByteArray? = ::uprightPicture,
    convert: (ByteArray) -> ByteArray? = ::convertPicture,
): Prepared {
    var bytes = raw
    var converted = false
    if (pictureFormat(bytes) == null) {
        bytes = convert(bytes) ?: throw BadPicture("Glorp can't read this kind of picture. It takes JPEG, PNG, WebP and GIF")
        val format = pictureFormat(bytes)
        if (format != PictureFormat.Jpeg && format != PictureFormat.Png) throw BadPicture("The picture couldn't be converted")
        converted = true
    }
    // What the original carried, for the prompt, before it's turned upright.
    val first = PictureStrip.strip(bytes)
    var removed = first.removed
    if (first.orientation != 1) {
        bytes = upright(bytes, first.orientation) ?: throw BadPicture("The picture couldn't be turned upright")
        if (pictureFormat(bytes) != first.format) throw BadPicture("The picture couldn't be turned upright")
    }
    val clean = PictureStrip.clean(bytes)
    removed += clean.removed
    if (clean.bytes.size > MAX_UPLOAD) throw BadPicture(tooBig(clean.bytes.size.toLong()))
    return Prepared(clean, removed, converted)
}

/** Where the prompt is. */
sealed interface UploadStep {
    data object Preparing : UploadStep
    class Ready(val prepared: Prepared) : UploadStep
    /** [progress] null while there's nothing to count; [what] says which step when it isn't plain uploading. */
    class Uploading(val prepared: Prepared, val progress: Float?, val what: String? = null) : UploadStep
    /** [prepared] is there to try again; null when there's nothing to retry. */
    class Failed(val prepared: Prepared?, val reason: String) : UploadStep
}

/**
 * The upload prompt's state: a picked or shared picture is prepared, shown,
 * and uploaded only on Upload. The link goes to [onLink]; nothing is posted.
 */
class PictureUploader(
    private val http: HttpClient,
    val settings: UploadSettings,
    private val scope: CoroutineScope,
    /** The ControlC account, for uploads there; null where it isn't offered. */
    val controlc: ControlC? = null,
    private val check: () -> NudityCheck = ::nudityCheck,
    /** Where each upload is listed afterwards; null keeps no list. */
    val recent: RecentUploads? = null,
    private val shrink: (ByteArray) -> ByteArray? = ::thumbnail,
) {
    var step by mutableStateOf<UploadStep?>(null)
        private set
    private var job: Job? = null

    fun open(picked: PickedPicture) {
        job?.cancel()
        val bytes = picked.bytes
        if (bytes == null) {
            step = UploadStep.Failed(null, picked.problem ?: "The picture couldn't be read")
            return
        }
        step = UploadStep.Preparing
        job = scope.launch {
            step = try {
                UploadStep.Ready(withContext(Dispatchers.Default) { preparePicture(bytes) })
            } catch (e: BadPicture) {
                UploadStep.Failed(null, e.message ?: "The picture couldn't be read")
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (e: Throwable) {
                // Out of memory decoding a huge picture, say.
                UploadStep.Failed(null, "The picture couldn't be read")
            }
        }
    }

    /** Shows [reason] in the prompt, with nothing to retry. */
    fun fail(reason: String) {
        job?.cancel()
        step = UploadStep.Failed(null, reason)
    }

    /**
     * Uploads the prepared picture, unless [refuse] gives a reason not to
     * (signed out, no room for the link), which shows with Retry.
     */
    fun upload(refuse: () -> String? = { null }, onLink: (String) -> Unit) {
        val prepared = when (val s = step) {
            is UploadStep.Ready -> s.prepared
            is UploadStep.Failed -> s.prepared
            else -> null
        } ?: return
        refuse()?.let {
            step = UploadStep.Failed(prepared, it)
            return
        }
        val host = settings.host
        val time = settings.litterboxTime
        val controlcTime = settings.controlcTime
        step = UploadStep.Uploading(prepared, 0f)
        job?.cancel()
        job = scope.launch {
            try {
                val uploaded = if (host == PictureHost.ControlC) {
                    val account = controlc ?: throw UploadFailed("ControlC isn't available here")
                    Uploaded(
                        account.upload(prepared.picture, controlcTime, check()) { what, p ->
                            if (step is UploadStep.Uploading) step = UploadStep.Uploading(prepared, p, what)
                        },
                    )
                } else {
                    uploadPicture(http, host, time, prepared.picture) { p ->
                        if (step is UploadStep.Uploading) step = UploadStep.Uploading(prepared, p)
                    }
                }
                step = null
                onLink(uploaded.link)
                recent?.let { list ->
                    val kept = when (host) {
                        PictureHost.Litterbox -> time.hours * 3_600_000L
                        PictureHost.ControlC -> controlcTime.seconds * 1000L
                        else -> null
                    }
                    // A thumbnail from the bytes that went up; nothing is fetched back.
                    val thumb = withContext(Dispatchers.Default) { runCatching { shrink(prepared.picture.bytes) }.getOrNull() }
                    list.add(host, uploaded, kept, thumb)
                }
            } catch (e: UploadFailed) {
                step = UploadStep.Failed(prepared.takeUnless { e.final }, e.message ?: "The upload failed")
            }
        }
    }

    fun cancel() {
        job?.cancel()
        job = null
        step = null
    }
}
