package io.github.strawwaffle.glorp.notify

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import kotlin.concurrent.thread
import kotlin.math.PI
import kotlin.math.sin

/** Two sine notes (880 and 1320 Hz, 0.35 s each, the second 0.12 s in) with a quick fade, as the userscript's. */
actual fun playChime(volume: Int) {
    val gain = volume.coerceIn(0, 100) / 100f * 0.35f
    if (gain <= 0f) return
    thread(name = "glorp-chime") {
        runCatching {
            val rate = 44_100
            val samples = ShortArray((rate * 0.5).toInt())
            for ((freq, start) in listOf(880.0 to 0.0, 1320.0 to 0.12)) {
                val from = (start * rate).toInt()
                val length = (0.35 * rate).toInt()
                for (i in 0 until length) {
                    val t = i.toDouble() / rate
                    val envelope = if (t < 0.015) t / 0.015 else kotlin.math.exp(-(t - 0.015) * 14)
                    val v = sin(2 * PI * freq * t) * envelope * gain
                    val at = from + i
                    if (at < samples.size) samples[at] = (samples[at] + v * Short.MAX_VALUE).toInt().coerceIn(-32768, 32767).toShort()
                }
            }
            val track = AudioTrack.Builder()
                .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(rate).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                .setTransferMode(AudioTrack.MODE_STATIC)
                .setBufferSizeInBytes(samples.size * 2)
                .build()
            track.write(samples, 0, samples.size)
            track.play()
            Thread.sleep(600)
            track.release()
        }
    }
}
