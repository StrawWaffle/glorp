package io.github.strawwaffle.glorp.upload

/** What inflating a zlib stream gave: its size, and its bytes when they were wanted. */
internal class Inflated(val size: Long, val bytes: ByteArray?)

/**
 * Inflates the zlib stream made of the pieces of [b] in [parts] (start and
 * end pairs, in order, as a PNG's IDAT chunks hold it). Null unless it is one
 * whole stream that ends exactly at the end of the last piece and inflates to
 * at most [limit] bytes. The bytes are kept only when [keep]; otherwise they
 * are only counted.
 */
internal expect fun inflateZlib(b: ByteArray, parts: IntArray, limit: Long, keep: Boolean): Inflated?

private val CRC_TABLE = IntArray(256) { n ->
    var c = n
    repeat(8) { c = if (c and 1 != 0) (c ushr 1) xor 0xEDB88320.toInt() else c ushr 1 }
    c
}

/** CRC-32 of [b] from [from] to [to], as PNG chunks carry it. */
internal fun crc32(b: ByteArray, from: Int = 0, to: Int = b.size): Int {
    var c = -1
    for (i in from until to) c = CRC_TABLE[(c xor b[i].toInt()) and 0xFF] xor (c ushr 8)
    return c.inv()
}

internal fun adler32(b: ByteArray): Int {
    var s1 = 1L
    var s2 = 0L
    var i = 0
    while (i < b.size) {
        val n = minOf(b.size - i, 5552)
        repeat(n) {
            s1 += b[i++].toInt() and 0xFF
            s2 += s1
        }
        s1 %= 65521
        s2 %= 65521
    }
    return ((s2 shl 16) or s1).toInt()
}

/** [data] as a zlib stream of stored (uncompressed) deflate blocks. */
internal fun zlibStored(data: ByteArray): ByteArray {
    val blocks = maxOf(1, (data.size + 65534) / 65535)
    val out = ByteArray(2 + blocks * 5 + data.size + 4)
    out[0] = 0x78
    out[1] = 0x01
    var o = 2
    var i = 0
    for (k in 0 until blocks) {
        val n = minOf(65535, data.size - i)
        out[o++] = if (k == blocks - 1) 1 else 0
        out[o++] = n.toByte()
        out[o++] = (n shr 8).toByte()
        out[o++] = n.inv().toByte()
        out[o++] = (n.inv() shr 8).toByte()
        data.copyInto(out, o, i, i + n)
        o += n
        i += n
    }
    val a = adler32(data)
    for (k in 0..3) out[o++] = (a shr (24 - 8 * k)).toByte()
    return out
}
