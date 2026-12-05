package io.github.strawwaffle.glorp.notify

import io.github.strawwaffle.glorp.diag.AppLog
import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.cinterop.UIntVar
import kotlinx.cinterop.addressOf
import kotlinx.cinterop.alloc
import kotlinx.cinterop.memScoped
import kotlinx.cinterop.ptr
import kotlinx.cinterop.reinterpret
import kotlinx.cinterop.usePinned
import kotlinx.cinterop.value
import platform.AudioToolbox.AudioServicesCreateSystemSoundID
import platform.AudioToolbox.AudioServicesPlaySystemSound
import platform.CoreFoundation.CFURLRef
import platform.Foundation.CFBridgingRelease
import platform.Foundation.CFBridgingRetain
import platform.Foundation.NSData
import platform.Foundation.NSTemporaryDirectory
import platform.Foundation.NSURL
import platform.Foundation.dataWithBytes
import platform.Foundation.writeToFile

/**
 * [chimeSamples] as a system sound: a short WAV written once per volume to
 * the temporary folder and played by Audio Services, which mixes with the
 * stream's sound and keeps quiet with the ring switch on silent, as a
 * notification sound does. Main thread (where chat's lines arrive).
 */
@OptIn(ExperimentalForeignApi::class)
actual fun playChime(volume: Int) {
    val level = volume.coerceIn(0, 100)
    val id = sounds[level] ?: runCatching { makeSound(level) }
        .onFailure { AppLog.note("chime", "couldn't make the sound: ${it.message}") }
        .getOrNull()?.also { sounds[level] = it }
        ?: return
    AudioServicesPlaySystemSound(id)
}

/** System sound ids by volume; a handful at most. */
private val sounds = HashMap<Int, UInt>()

@OptIn(ExperimentalForeignApi::class)
private fun makeSound(volume: Int): UInt? {
    val samples = chimeSamples(volume) ?: return null
    val wav = wav(samples)
    val path = NSTemporaryDirectory() + "glorp-chime-$volume.wav"
    val data = wav.usePinned { NSData.dataWithBytes(it.addressOf(0), wav.size.toULong()) }
    if (!data.writeToFile(path, atomically = true)) return null
    val url = NSURL.fileURLWithPath(path)
    return memScoped {
        val out = alloc<UIntVar>()
        val ref: CFURLRef? = CFBridgingRetain(url)?.reinterpret()
        val status = try {
            AudioServicesCreateSystemSoundID(ref, out.ptr)
        } finally {
            CFBridgingRelease(ref)
        }
        if (status != 0) null else out.value
    }
}

/** 16-bit mono PCM samples as a WAV file. */
private fun wav(samples: ShortArray): ByteArray {
    val dataBytes = samples.size * 2
    val out = ByteArray(44 + dataBytes)
    var at = 0
    fun text(s: String) { for (c in s) out[at++] = c.code.toByte() }
    fun int(v: Int) { for (k in 0 until 4) out[at++] = (v shr (8 * k)).toByte() }
    fun short(v: Int) { for (k in 0 until 2) out[at++] = (v shr (8 * k)).toByte() }
    text("RIFF"); int(36 + dataBytes); text("WAVE")
    text("fmt "); int(16); short(1); short(1); int(CHIME_RATE); int(CHIME_RATE * 2); short(2); short(16)
    text("data"); int(dataBytes)
    for (s in samples) short(s.toInt())
    return out
}
