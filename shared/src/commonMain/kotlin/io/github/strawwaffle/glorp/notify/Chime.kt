package io.github.strawwaffle.glorp.notify

/**
 * A short two-note chime at [volume] (0 to 100): the in-app sound for a line
 * that mentions you while Glorp is on screen (the notification has its own
 * when it isn't). Made from samples, no sound file. Returns at once.
 */
expect fun playChime(volume: Int)

/** Sample rate of [chimeSamples]. */
internal const val CHIME_RATE = 44_100

/**
 * The chime as 16-bit mono samples at [CHIME_RATE]: two sine notes (880 and
 * 1320 Hz, 0.35 s each, the second 0.12 s in) with a quick fade, as the
 * userscript's; null when [volume] is 0.
 */
internal fun chimeSamples(volume: Int): ShortArray? {
    val gain = volume.coerceIn(0, 100) / 100f * 0.35f
    if (gain <= 0f) return null
    val samples = ShortArray((CHIME_RATE * 0.5).toInt())
    for ((freq, start) in listOf(880.0 to 0.0, 1320.0 to 0.12)) {
        val from = (start * CHIME_RATE).toInt()
        val length = (0.35 * CHIME_RATE).toInt()
        for (i in 0 until length) {
            val t = i.toDouble() / CHIME_RATE
            val envelope = if (t < 0.015) t / 0.015 else kotlin.math.exp(-(t - 0.015) * 14)
            val v = kotlin.math.sin(2 * kotlin.math.PI * freq * t) * envelope * gain
            val at = from + i
            if (at < samples.size) samples[at] = (samples[at] + v * Short.MAX_VALUE).toInt().coerceIn(-32768, 32767).toShort()
        }
    }
    return samples
}
