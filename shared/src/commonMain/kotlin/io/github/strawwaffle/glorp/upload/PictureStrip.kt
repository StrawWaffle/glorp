package io.github.strawwaffle.glorp.upload

/**
 * Takes out everything a picture carries besides the picture, byte by byte,
 * without re-encoding it: EXIF (location, camera, dates), XMP, IPTC, comments,
 * text chunks. What draws the picture (and its colours and animation) is
 * copied as it is. Then the result is checked: stripping it again must find
 * nothing and change nothing, and none of the usual metadata signatures may
 * be left anywhere in the file.
 */

/** The kinds of picture Glorp uploads. */
enum class PictureFormat(val label: String, val mime: String, val ext: String) {
    Jpeg("JPEG", "image/jpeg", "jpg"),
    Png("PNG", "image/png", "png"),
    WebP("WebP", "image/webp", "webp"),
    Gif("GIF", "image/gif", "gif"),
}

/** A picture that can't be read, or can't be cleaned; the message says which. */
class BadPicture(message: String) : Exception(message)

/** What a picture carried besides the picture. */
data class Removed(val location: Boolean = false, val camera: Boolean = false, val other: Boolean = false) {
    val any: Boolean get() = location || camera || other

    /** For the prompt's "Removed: …"; null when nothing was. */
    fun describe(): String? {
        val parts = buildList {
            if (location) add("location")
            if (camera) add("camera details")
        }
        return when {
            parts.isNotEmpty() -> parts.joinToString(", ")
            other -> "hidden details"
            else -> null
        }
    }

    operator fun plus(o: Removed) = Removed(location || o.location, camera || o.camera, other || o.other)
}

/** A stripped picture and what came out of it. */
class Stripped(val bytes: ByteArray, val format: PictureFormat, val width: Int, val height: Int, val frames: Int, val removed: Removed)

/** What one pass over a picture found. */
internal class Findings {
    /** Everything left out, by name (also what isn't private, such as JFIF). */
    val dropped = mutableListOf<String>()
    var location = false
    var camera = false
    var other = false
    /** The EXIF orientation of a JPEG (1, upright, when there's none). */
    var orientation = 1
    var width = 0
    var height = 0
    var frames = 0

    fun drop(name: String, hidden: Boolean = true) {
        dropped += name
        if (hidden) other = true
    }

    val removed get() = Removed(location, camera, other)
}

fun pictureFormat(b: ByteArray): PictureFormat? = when {
    b.size >= 3 && b.u8(0) == 0xFF && b.u8(1) == 0xD8 && b.u8(2) == 0xFF -> PictureFormat.Jpeg
    b.size >= 8 && b.startsWith(PNG_SIGNATURE) -> PictureFormat.Png
    b.size >= 12 && b.ascii(0, 4) == "RIFF" && b.ascii(8, 4) == "WEBP" -> PictureFormat.WebP
    b.size >= 6 && (b.ascii(0, 6) == "GIF87a" || b.ascii(0, 6) == "GIF89a") -> PictureFormat.Gif
    else -> null
}

object PictureStrip {
    /** The EXIF orientation of a JPEG, 1 to 8; 1 when it has none (or isn't a JPEG). */
    fun orientation(b: ByteArray): Int {
        if (pictureFormat(b) != PictureFormat.Jpeg) return 1
        val f = Findings()
        stripJpeg(b, f)
        return f.orientation
    }

    /** Strips [b]. Throws [BadPicture] when it isn't a picture Glorp can read. */
    fun strip(b: ByteArray): Stripped {
        val format = pictureFormat(b) ?: throw BadPicture("This isn't a JPEG, PNG, WebP or GIF picture")
        val f = Findings()
        val out = run(format, b, f)
        if (f.width <= 0 || f.height <= 0) throw BadPicture("The picture has no size")
        return Stripped(out, format, f.width, f.height, maxOf(1, f.frames), f.removed)
    }

    /**
     * What's left in [b] that shouldn't be: an empty list when it's clean.
     * Throws [BadPicture] when it doesn't parse.
     */
    fun leftovers(b: ByteArray): List<String> {
        val format = pictureFormat(b) ?: throw BadPicture("The cleaned picture can't be read")
        val f = Findings()
        val again = run(format, b, f)
        return buildList {
            addAll(f.dropped)
            if (!again.contentEquals(b) && f.dropped.isEmpty()) add("changed by a second pass")
            for ((name, signature) in SIGNATURES) if (b.indexOf(signature) >= 0) add(name)
        }
    }

    /** Strips [b] and checks the result; throws [BadPicture] if anything is left. */
    fun clean(b: ByteArray): Stripped {
        val s = strip(b)
        val left = leftovers(s.bytes)
        if (left.isNotEmpty()) throw BadPicture("Some hidden details couldn't be removed (${left.distinct().joinToString(", ")}), so it wasn't uploaded")
        return s
    }

    private fun run(format: PictureFormat, b: ByteArray, f: Findings): ByteArray = when (format) {
        PictureFormat.Jpeg -> stripJpeg(b, f)
        PictureFormat.Png -> stripPng(b, f)
        PictureFormat.WebP -> stripWebP(b, f)
        PictureFormat.Gif -> stripGif(b, f)
    }

    // Signatures of metadata blocks; none may be left anywhere in a cleaned file.
    private val SIGNATURES = listOf(
        "Exif" to "Exif\u0000\u0000".encodeToByteArray(),
        "XMP" to "http://ns.adobe.com/xap/1.0/".encodeToByteArray(),
        "XMP" to "<x:xmpmeta".encodeToByteArray(),
        "IPTC" to "Photoshop 3.0".encodeToByteArray(),
    )
}

// JPEG: the markers from SOI to EOI. APPn segments go except APP2 ICC_PROFILE
// (colour) and APP14 Adobe (colour transform, needed for CMYK); comments go.
// Tables, frames and scans are copied as they are, the entropy-coded data
// byte for byte. Anything after EOI (a second picture, a motion photo's video)
// goes too.

private fun stripJpeg(b: ByteArray, f: Findings): ByteArray {
    val out = Bytes(b.size)
    out.add(0xFF, 0xD8)
    var i = 2
    var sawFrame = false
    var sawScan = false
    var sawExif = false
    while (true) {
        if (i >= b.size) throw BadPicture("The JPEG ends early")
        if (b.u8(i) != 0xFF) throw BadPicture("The JPEG is damaged")
        while (i < b.size && b.u8(i) == 0xFF) i++
        if (i >= b.size) throw BadPicture("The JPEG ends early")
        val m = b.u8(i)
        i++
        when {
            m == 0xD9 -> {
                if (!sawScan) throw BadPicture("The JPEG has no picture in it")
                out.add(0xFF, 0xD9)
                if (i < b.size && (i until b.size).any { b[it] != 0.toByte() }) f.drop("data after the picture")
                return out.toByteArray()
            }
            m == 0x01 || m in 0xD0..0xD7 -> out.add(0xFF, m)
            m == 0xD8 || m == 0x00 -> throw BadPicture("The JPEG is damaged")
            else -> {
                if (i + 2 > b.size) throw BadPicture("The JPEG ends early")
                val len = b.be16(i)
                if (len < 2 || i + len > b.size) throw BadPicture("The JPEG is damaged")
                val p = i + 2
                val end = i + len
                val keep = when (m) {
                    in 0xE0..0xEF -> {
                        when {
                            m == 0xE2 && b.startsWithAt(p, end, ICC) -> true
                            m == 0xEE && b.startsWithAt(p, end, ADOBE) -> true
                            m == 0xE0 && (b.startsWithAt(p, end, JFIF)) -> { f.drop("JFIF", hidden = false); false }
                            m == 0xE1 && b.startsWithAt(p, end, EXIF) -> {
                                f.drop("Exif")
                                readExif(b, p + 6, end, f, orientation = !sawExif)
                                sawExif = true
                                false
                            }
                            m == 0xE1 && (b.startsWithAt(p, end, XMP) || b.startsWithAt(p, end, XMP_EXT)) -> { f.drop("XMP"); false }
                            m == 0xED -> { f.drop("IPTC"); false }
                            else -> { f.drop("APP${m - 0xE0}"); false }
                        }
                    }
                    0xFE -> { f.drop("comment"); false }
                    else -> true
                }
                if (m in SOF_MARKERS) {
                    if (len < 8) throw BadPicture("The JPEG is damaged")
                    if (!sawFrame) {
                        f.height = b.be16(p + 1)
                        f.width = b.be16(p + 3)
                        f.frames = 1
                    }
                    sawFrame = true
                }
                if (keep) {
                    out.add(0xFF, m)
                    out.add(b, i, end)
                }
                i = end
                if (m == 0xDA) {
                    if (!sawFrame) throw BadPicture("The JPEG is damaged")
                    sawScan = true
                    // The entropy-coded data, up to the next marker that isn't
                    // a stuffed byte or a restart.
                    var j = i
                    while (true) {
                        if (j + 1 >= b.size) throw BadPicture("The JPEG ends early")
                        if (b.u8(j) == 0xFF) {
                            val n = b.u8(j + 1)
                            if (n == 0x00 || n in 0xD0..0xD7) { j += 2; continue }
                            if (n == 0xFF) { j++; continue }
                            break
                        }
                        j++
                    }
                    out.add(b, i, j)
                    i = j
                }
            }
        }
    }
}

private val SOF_MARKERS = (0xC0..0xCF).toSet() - setOf(0xC4, 0xC8, 0xCC)
private val ICC = "ICC_PROFILE\u0000".encodeToByteArray()
private val ADOBE = "Adobe".encodeToByteArray()
private val JFIF = "JFIF\u0000".encodeToByteArray()
private val EXIF = "Exif\u0000\u0000".encodeToByteArray()
private val XMP = "http://ns.adobe.com/xap/1.0/\u0000".encodeToByteArray()
private val XMP_EXT = "http://ns.adobe.com/xmp/extension/\u0000".encodeToByteArray()

/**
 * Reads a TIFF-structured EXIF block in [start, end) for what the prompt
 * names: location (a GPS directory), camera details (make, model, lens,
 * serial numbers, maker notes) and, when [orientation], the orientation.
 * A damaged block is still removed; it just can't say what it held.
 */
internal fun readExif(b: ByteArray, start: Int, end: Int, f: Findings, orientation: Boolean) {
    if (end - start < 8) return
    val little = when (b.ascii(start, 2)) {
        "II" -> true
        "MM" -> false
        else -> return
    }
    fun u16(at: Int): Int = if (at < start || at + 2 > end) -1 else if (little) b.le16(at) else b.be16(at)
    fun u32(at: Int): Long = if (at < start || at + 4 > end) -1 else if (little) b.le32(at) else b.be32(at)
    val seen = HashSet<Long>()
    fun ifd(offset: Long, visit: (tag: Int, entry: Int) -> Unit) {
        if (offset < 8 || offset >= end - start || !seen.add(offset)) return
        val at = start + offset.toInt()
        val count = u16(at)
        if (count < 0) return
        for (k in 0 until count) {
            val entry = at + 2 + k * 12
            if (entry + 12 > end) return
            visit(u16(entry), entry)
        }
    }
    ifd(u32(start + 4)) { tag, entry ->
        when (tag) {
            0x0112 -> if (orientation) u16(entry + 8).takeIf { it in 1..8 }?.let { f.orientation = it }
            0x010F, 0x0110 -> if (u32(entry + 4) > 1) f.camera = true
            0x8825 -> f.location = true
            0x8769 -> ifd(u32(entry + 8)) { t, e ->
                when (t) {
                    0xA431, 0xA433, 0xA434, 0xA435, 0x927C -> if (u32(e + 4) > 1) f.camera = true
                }
            }
        }
    }
}

// PNG: the chunks that draw the picture, its transparency and colour, and
// APNG's animation; nothing else (text, eXIf, tIME, unknown chunks).

private val PNG_SIGNATURE = byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)
private val PNG_KEEP = setOf(
    "IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "cHRM", "sRGB", "iCCP", "sBIT", "bKGD", "pHYs",
    "acTL", "fcTL", "fdAT",
)

private fun stripPng(b: ByteArray, f: Findings): ByteArray {
    val out = Bytes(b.size)
    out.add(b, 0, 8)
    var i = 8
    var first = true
    var sawData = false
    while (true) {
        if (i + 12 > b.size) throw BadPicture("The PNG ends early")
        val len = b.be32(i)
        if (len > b.size - i - 12L) throw BadPicture("The PNG ends early")
        val type = b.ascii(i + 4, 4)
        if (!type.all { it in 'A'..'Z' || it in 'a'..'z' }) throw BadPicture("The PNG is damaged")
        val data = i + 8
        val end = data + len.toInt() + 4
        if (first) {
            if (type != "IHDR" || len < 8) throw BadPicture("The PNG is damaged")
            f.width = b.be32(data).toInt()
            f.height = b.be32(data + 4).toInt()
            f.frames = 1
            first = false
        }
        when (type) {
            "IDAT" -> sawData = true
            "acTL" -> if (len >= 4) f.frames = maxOf(1, b.be32(data).toInt())
            "eXIf" -> readExif(b, data, data + len.toInt(), f, orientation = false)
        }
        if (type in PNG_KEEP) out.add(b, i, end) else f.drop(type)
        i = end
        if (type == "IEND") {
            if (!sawData) throw BadPicture("The PNG has no picture in it")
            if (i < b.size && (i until b.size).any { b[it] != 0.toByte() }) f.drop("data after the picture")
            return out.toByteArray()
        }
    }
}

// WebP: the RIFF chunks that draw the picture, its alpha, colour profile and
// animation. EXIF and XMP go, and VP8X's flags stop announcing them.

private val WEBP_KEEP = setOf("VP8 ", "VP8L", "VP8X", "ALPH", "ANIM", "ANMF", "ICCP")
private const val VP8X_EXIF = 0x08
private const val VP8X_XMP = 0x04

private fun stripWebP(b: ByteArray, f: Findings): ByteArray {
    val riff = b.le32(4)
    if (riff < 4 || riff + 8 > b.size) throw BadPicture("The WebP ends early")
    val total = (riff + 8).toInt()
    if (total < b.size && (total until b.size).any { b[it] != 0.toByte() }) f.drop("data after the picture")
    val out = Bytes(total)
    out.add(b, 0, 12)
    var i = 12
    var sawData = false
    while (i < total) {
        if (i + 8 > total) throw BadPicture("The WebP is damaged")
        val type = b.ascii(i, 4)
        val len = b.le32(i + 4)
        val padded = len + (len and 1)
        if (padded > total - i - 8L) throw BadPicture("The WebP is damaged")
        val data = i + 8
        val end = data + padded.toInt()
        val size = len.toInt()
        when (type) {
            "VP8X" -> {
                if (size < 10) throw BadPicture("The WebP is damaged")
                f.width = b.le24(data + 4) + 1
                f.height = b.le24(data + 7) + 1
            }
            "VP8 " -> {
                if (size < 10 || b.u8(data + 3) != 0x9D || b.u8(data + 4) != 0x01 || b.u8(data + 5) != 0x2A) throw BadPicture("The WebP is damaged")
                if (f.width == 0) { f.width = b.le16(data + 6) and 0x3FFF; f.height = b.le16(data + 8) and 0x3FFF }
                sawData = true
            }
            "VP8L" -> {
                if (size < 5 || b.u8(data) != 0x2F) throw BadPicture("The WebP is damaged")
                if (f.width == 0) {
                    val bits = b.le32(data + 1)
                    f.width = (bits and 0x3FFF).toInt() + 1
                    f.height = ((bits shr 14) and 0x3FFF).toInt() + 1
                }
                sawData = true
            }
            "ANMF" -> { f.frames++; sawData = true }
            "EXIF" -> {
                val exif = if (b.startsWithAt(data, data + size, EXIF)) data + 6 else data
                readExif(b, exif, data + size, f, orientation = false)
            }
        }
        if (type in WEBP_KEEP) {
            if (type == "VP8X" && b.u8(data) and (VP8X_EXIF or VP8X_XMP) != 0) {
                f.drop("VP8X metadata flags", hidden = false)
                val start = out.size
                out.add(b, i, end)
                out.set(start + 8, b.u8(data) and (VP8X_EXIF or VP8X_XMP).inv())
            } else {
                out.add(b, i, end)
            }
        } else {
            f.drop(type.trim())
        }
        i = end
    }
    if (!sawData) throw BadPicture("The WebP has no picture in it")
    if (f.frames == 0) f.frames = 1
    out.setLe32(4, (out.size - 8).toLong())
    return out.toByteArray()
}

// GIF: the screen, colour tables, frames with their graphic controls, plain
// text and the looping extension (NETSCAPE2.0 / ANIMEXTS1.0); comments and
// every other application extension (XMP, ICC from editors) go.

private fun stripGif(b: ByteArray, f: Findings): ByteArray {
    if (b.size < 13) throw BadPicture("The GIF ends early")
    f.width = b.le16(6)
    f.height = b.le16(8)
    val packed = b.u8(10)
    val head = 13 + if (packed and 0x80 != 0) 3 * (1 shl ((packed and 7) + 1)) else 0
    if (head > b.size) throw BadPicture("The GIF ends early")
    val out = Bytes(b.size)
    out.add(b, 0, head)
    var i = head
    fun subBlocks(from: Int): Int {
        var j = from
        while (true) {
            if (j >= b.size) throw BadPicture("The GIF ends early")
            val n = b.u8(j)
            j++
            if (n == 0) return j
            j += n
        }
    }
    while (true) {
        if (i >= b.size) throw BadPicture("The GIF ends early")
        when (b.u8(i)) {
            0x3B -> {
                if (f.frames == 0) throw BadPicture("The GIF has no picture in it")
                out.add(0x3B)
                i++
                if (i < b.size && (i until b.size).any { b[it] != 0.toByte() }) f.drop("data after the picture")
                return out.toByteArray()
            }
            0x2C -> {
                if (i + 10 > b.size) throw BadPicture("The GIF ends early")
                val p = b.u8(i + 9)
                val table = if (p and 0x80 != 0) 3 * (1 shl ((p and 7) + 1)) else 0
                val code = i + 10 + table
                if (code >= b.size) throw BadPicture("The GIF ends early")
                val end = subBlocks(code + 1)
                out.add(b, i, end)
                f.frames++
                i = end
            }
            0x21 -> {
                if (i + 2 > b.size) throw BadPicture("The GIF ends early")
                val label = b.u8(i + 1)
                val end = subBlocks(i + 2)
                when (label) {
                    0xF9, 0x01 -> out.add(b, i, end)
                    0xFF -> {
                        val n = b.u8(i + 2)
                        val id = if (i + 3 + n <= b.size) b.ascii(i + 3, n) else ""
                        if (id == "NETSCAPE2.0" || id == "ANIMEXTS1.0") out.add(b, i, end)
                        else f.drop("GIF ${id.take(8).ifEmpty { "application" }} extension")
                    }
                    0xFE -> f.drop("GIF comment")
                    else -> f.drop("GIF extension")
                }
                i = end
            }
            else -> throw BadPicture("The GIF is damaged")
        }
    }
}

// Byte helpers.

internal fun ByteArray.u8(i: Int): Int = this[i].toInt() and 0xFF
internal fun ByteArray.be16(i: Int): Int = (u8(i) shl 8) or u8(i + 1)
internal fun ByteArray.le16(i: Int): Int = u8(i) or (u8(i + 1) shl 8)
internal fun ByteArray.le24(i: Int): Int = u8(i) or (u8(i + 1) shl 8) or (u8(i + 2) shl 16)
internal fun ByteArray.be32(i: Int): Long = (be16(i).toLong() shl 16) or be16(i + 2).toLong()
internal fun ByteArray.le32(i: Int): Long = le16(i).toLong() or (le16(i + 2).toLong() shl 16)
internal fun ByteArray.ascii(i: Int, n: Int): String =
    if (i < 0 || i + n > size) "" else CharArray(n) { (this[i + it].toInt() and 0xFF).toChar() }.concatToString()

private fun ByteArray.startsWith(p: ByteArray) = startsWithAt(0, size, p)
private fun ByteArray.startsWithAt(at: Int, end: Int, p: ByteArray): Boolean {
    if (end - at < p.size || at + p.size > size) return false
    for (k in p.indices) if (this[at + k] != p[k]) return false
    return true
}

internal fun ByteArray.indexOf(p: ByteArray): Int {
    if (p.isEmpty()) return 0
    val first = p[0]
    var i = 0
    val last = size - p.size
    while (i <= last) {
        if (this[i] == first) {
            var k = 1
            while (k < p.size && this[i + k] == p[k]) k++
            if (k == p.size) return i
        }
        i++
    }
    return -1
}

/** A growing byte buffer. */
private class Bytes(capacity: Int) {
    private var buf = ByteArray(maxOf(16, capacity))
    var size = 0
        private set

    private fun room(n: Int) {
        if (size + n <= buf.size) return
        var cap = buf.size
        while (cap < size + n) cap *= 2
        buf = buf.copyOf(cap)
    }

    fun add(vararg v: Int) {
        room(v.size)
        for (x in v) buf[size++] = x.toByte()
    }

    fun add(src: ByteArray, from: Int, to: Int) {
        val n = to - from
        room(n)
        src.copyInto(buf, size, from, to)
        size += n
    }

    fun set(at: Int, v: Int) { buf[at] = v.toByte() }

    fun setLe32(at: Int, v: Long) {
        for (k in 0..3) buf[at + k] = (v shr (8 * k)).toByte()
    }

    fun toByteArray(): ByteArray = buf.copyOf(size)
}
