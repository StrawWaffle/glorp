package io.github.strawwaffle.glorp.upload

import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.cinterop.addressOf
import kotlinx.cinterop.alloc
import kotlinx.cinterop.memScoped
import kotlinx.cinterop.ptr
import kotlinx.cinterop.reinterpret
import kotlinx.cinterop.sizeOf
import kotlinx.cinterop.usePinned
import platform.zlib.ZLIB_VERSION
import platform.zlib.Z_BUF_ERROR
import platform.zlib.Z_NO_FLUSH
import platform.zlib.Z_OK
import platform.zlib.Z_STREAM_END
import platform.zlib.inflate
import platform.zlib.inflateEnd
import platform.zlib.inflateInit_
import platform.zlib.z_stream_s

@OptIn(ExperimentalForeignApi::class)
internal actual fun inflateZlib(b: ByteArray, parts: IntArray, limit: Long, keep: Boolean): Inflated? = memScoped {
    val s = alloc<z_stream_s>()
    s.next_in = null
    s.avail_in = 0u
    s.zalloc = null
    s.zfree = null
    s.opaque = null
    if (inflateInit_(s.ptr, ZLIB_VERSION, sizeOf<z_stream_s>().toInt()) != Z_OK) return@memScoped null
    val buf = ByteArray(64 * 1024)
    val kept = if (keep) ArrayList<ByteArray>() else null
    var total = 0L
    var ended = false
    try {
        var k = 0
        while (k + 1 < parts.size) {
            val start = parts[k]
            val end = parts[k + 1]
            k += 2
            if (end <= start) continue
            if (ended) return@memScoped null
            val result: Boolean = b.usePinned { input ->
                s.next_in = input.addressOf(start).reinterpret()
                s.avail_in = (end - start).toUInt()
                buf.usePinned { output ->
                    while (true) {
                        s.next_out = output.addressOf(0).reinterpret()
                        s.avail_out = buf.size.toUInt()
                        val r = inflate(s.ptr, Z_NO_FLUSH)
                        val n = buf.size - s.avail_out.toInt()
                        total += n
                        if (total > limit) return@usePinned false
                        if (n > 0) kept?.add(buf.copyOf(n))
                        when {
                            r == Z_STREAM_END -> { ended = true; return@usePinned s.avail_in == 0u }
                            r == Z_BUF_ERROR && n == 0 -> return@usePinned s.avail_in == 0u
                            r != Z_OK -> return@usePinned false
                            s.avail_in == 0u && s.avail_out != 0u -> return@usePinned true
                        }
                    }
                    @Suppress("UNREACHABLE_CODE") false
                }
            }
            if (!result) return@memScoped null
        }
        if (!ended) null else Inflated(total, kept?.let { pieces ->
            val all = ByteArray(pieces.sumOf { it.size })
            var o = 0
            for (p in pieces) { p.copyInto(all, o); o += p.size }
            all
        })
    } finally {
        inflateEnd(s.ptr)
    }
}
