package io.github.strawwaffle.glorp.upload

import java.io.ByteArrayOutputStream
import java.util.zip.DataFormatException
import java.util.zip.Inflater

internal actual fun inflateZlib(b: ByteArray, parts: IntArray, limit: Long, keep: Boolean): Inflated? {
    val inflater = Inflater()
    val buf = ByteArray(64 * 1024)
    val kept = if (keep) ByteArrayOutputStream() else null
    var total = 0L
    try {
        var k = 0
        while (k + 1 < parts.size) {
            val start = parts[k]
            val end = parts[k + 1]
            k += 2
            if (end <= start) continue
            // Anything after the end of the stream: refused.
            if (inflater.finished()) return null
            inflater.setInput(b, start, end - start)
            while (true) {
                val n = inflater.inflate(buf)
                if (n > 0) {
                    total += n
                    if (total > limit) return null
                    kept?.write(buf, 0, n)
                    continue
                }
                if (inflater.finished() || inflater.needsInput()) break
                return null // it wants a preset dictionary
            }
            if (inflater.finished() && inflater.remaining > 0) return null
        }
        if (!inflater.finished()) return null
        return Inflated(total, kept?.toByteArray())
    } catch (e: DataFormatException) {
        return null
    } finally {
        inflater.end()
    }
}
