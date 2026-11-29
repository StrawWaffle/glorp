package io.github.strawwaffle.glorp.upload

/**
 * Takes out everything a picture carries besides the picture, byte by byte,
 * without re-encoding it: EXIF (location, camera, dates), XMP, IPTC, comments,
 * text chunks, colour profiles' device details. Only what draws the picture
 * (and its colours and animation) is kept, from an allow-list, each part at
 * the size its format gives it; what can be rebuilt in a standard form (a
 * colour profile, a GIF's graphic control) is. Then the result is checked:
 * stripping it again must find nothing and change nothing, and none of the
 * usual metadata signatures may be left in it.
 *
 * Accepted risk: bytes inside the image data itself (after the end of a VP8
 * or VP8L bitstream, inside GIF's LZW stream) can't be told apart from the
 * picture without decoding it, so they stay. JPEG's entropy-coded data and
 * PNG's compressed data are checked as far as their structure allows.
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

/**
 * A stripped picture and what came out of it. [orientation] is the EXIF
 * orientation the original asked for (1 to 8; 1 is upright), which went with
 * the EXIF: the caller turns the picture upright when it isn't 1.
 */
class Stripped(
    val bytes: ByteArray,
    val format: PictureFormat,
    val width: Int,
    val height: Int,
    val frames: Int,
    val removed: Removed,
    val orientation: Int = 1,
)

/** What one pass over a picture found. */
internal class Findings {
    /** Everything left out, by name (also what isn't private, such as JFIF). */
    val dropped = mutableListOf<String>()
    var location = false
    var camera = false
    var other = false
    /** The orientation in the first EXIF block of a JPEG or PNG (1, upright, when there's none). */
    var orientation = 1
    var sawExif = false
    var width = 0
    var height = 0
    var frames = 0
    /** Where the image data sits in the input, as start and end pairs: the short signatures aren't looked for there. */
    val pixels = mutableListOf<Long>()

    fun drop(name: String, hidden: Boolean = true) {
        dropped += name
        if (hidden) other = true
    }

    fun pixels(from: Int, to: Int) {
        if (to > from) pixels += (from.toLong() shl 32) or to.toLong()
    }

    val removed get() = Removed(location, camera, other)
}

fun pictureFormat(b: ByteArray): PictureFormat? = when {
    b.size >= 3 && b.u8(0) == 0xFF && b.u8(1) == 0xD8 && b.u8(2) == 0xFF -> PictureFormat.Jpeg
    b.size >= 8 && b.startsWithAt(0, b.size, PNG_SIGNATURE) -> PictureFormat.Png
    b.size >= 12 && b.ascii(0, 4) == "RIFF" && b.ascii(8, 4) == "WEBP" -> PictureFormat.WebP
    b.size >= 6 && (b.ascii(0, 6) == "GIF87a" || b.ascii(0, 6) == "GIF89a") -> PictureFormat.Gif
    else -> null
}

object PictureStrip {
    /** The EXIF orientation of a JPEG or PNG, 1 to 8; 1 when it has none (or is another kind). */
    fun orientation(b: ByteArray): Int {
        val format = pictureFormat(b)
        if (format != PictureFormat.Jpeg && format != PictureFormat.Png) return 1
        val f = Findings()
        run(format, b, f)
        return f.orientation
    }

    /** Strips [b]. Throws [BadPicture] when it isn't a picture Glorp can read. */
    fun strip(b: ByteArray): Stripped {
        val format = pictureFormat(b) ?: throw BadPicture("This isn't a JPEG, PNG, WebP or GIF picture")
        val f = Findings()
        val out = run(format, b, f)
        if (f.width <= 0 || f.height <= 0) throw BadPicture("The picture has no size")
        return Stripped(out, format, f.width, f.height, maxOf(1, f.frames), f.removed, f.orientation)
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
            if (!again.contentEquals(b)) add("changed by a second pass")
            for ((name, signature) in SIGNATURES) if (b.indexOf(signature) >= 0) add(name)
            // The short signatures only where they can't be chance: outside the image data.
            val pixels = f.pixels.sorted()
            var from = 0
            fun gap(to: Int) {
                for ((name, signature) in SHORT_SIGNATURES) if (b.indexOf(signature, from, to) >= 0) add(name)
            }
            for (range in pixels) {
                val start = (range ushr 32).toInt()
                if (start > from) gap(start)
                from = maxOf(from, range.toInt())
            }
            if (from < b.size) gap(b.size)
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
        "XMP" to "<?xpacket".encodeToByteArray(),
        "XMP" to "<x:xmpmeta".encodeToByteArray(),
        "XMP" to "http://ns.adobe.com/xap".encodeToByteArray(),
        "IPTC" to "Photoshop 3.0".encodeToByteArray(),
    )

    // Short ones (TIFF headers, Photoshop resources, JUMBF and C2PA boxes, a
    // video's box), looked for outside the image data only.
    private val SHORT_SIGNATURES = listOf(
        "TIFF" to byteArrayOf(0x4D, 0x4D, 0x00, 0x2A),
        "TIFF" to byteArrayOf(0x49, 0x49, 0x2A, 0x00),
        "Photoshop" to "8BIM".encodeToByteArray(),
        "JUMBF" to "jumb".encodeToByteArray(),
        "C2PA" to "c2pa".encodeToByteArray(),
        "video" to "ftyp".encodeToByteArray(),
    )
}

/** Records a dropped EXIF block and what it held; the first one's orientation counts. */
private fun exif(b: ByteArray, start: Int, end: Int, f: Findings) {
    readExif(b, start, end, f, orientation = !f.sawExif)
    f.sawExif = true
}

/** The cleaned version of a colour profile, noting in [f] when cleaning changed it or it had to go. */
private fun icc(profile: ByteArray, f: Findings): ByteArray? {
    val clean = cleanIcc(profile)
    if (clean == null) f.drop("colour profile") else if (!clean.contentEquals(profile)) f.other = true
    return clean
}

// JPEG: an allow-list of markers, each at its exact length: frames, tables,
// scans, restart intervals, the colour profile (APP2, cleaned) and Adobe's
// colour transform (APP14, needed for CMYK). Everything else goes: APPn
// (EXIF, XMP, JFIF, IPTC, MPF, C2PA …), comments, unknown markers. The
// entropy-coded data is copied byte for byte. Anything after EOI (a second
// picture, a motion photo's video, a gain map) goes too.

private sealed interface JpegPart {
    class Mark(val marker: Int) : JpegPart
    class Segment(val marker: Int, val payload: Int, val end: Int) : JpegPart
    class Entropy(val from: Int, val to: Int) : JpegPart
}

private fun readJpeg(b: ByteArray): Pair<List<JpegPart>, Int> {
    val parts = ArrayList<JpegPart>()
    var i = 2
    while (true) {
        if (i >= b.size) throw BadPicture("The JPEG ends early")
        if (b.u8(i) != 0xFF) throw BadPicture("The JPEG is damaged")
        while (i < b.size && b.u8(i) == 0xFF) i++
        if (i >= b.size) throw BadPicture("The JPEG ends early")
        val m = b.u8(i)
        i++
        when {
            m == 0xD9 -> {
                parts += JpegPart.Mark(m)
                return parts to i
            }
            m == 0x01 || m in 0xD0..0xD7 -> parts += JpegPart.Mark(m)
            m == 0xD8 || m == 0x00 -> throw BadPicture("The JPEG is damaged")
            else -> {
                if (i + 2 > b.size) throw BadPicture("The JPEG ends early")
                val len = b.be16(i)
                if (len < 2 || i + len > b.size) throw BadPicture("The JPEG is damaged")
                parts += JpegPart.Segment(m, i + 2, i + len)
                i += len
                if (m == 0xDA) {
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
                    parts += JpegPart.Entropy(i, j)
                    i = j
                }
            }
        }
    }
}

private fun stripJpeg(b: ByteArray, f: Findings): ByteArray {
    val (parts, after) = readJpeg(b)
    val out = Bytes(b.size)
    out.add(0xFF, 0xD8)
    // The colour profile, put together from its APP2 pieces in order; written where the first was.
    val pieces = parts.filterIsInstance<JpegPart.Segment>().filter { it.marker == 0xE2 && b.startsWithAt(it.payload, it.end, ICC) }
    var profileWritten = false
    var sawFrame = false
    var sawScan = false
    for (part in parts) {
        when (part) {
            is JpegPart.Mark -> when (part.marker) {
                0xD9 -> {
                    if (!sawScan) throw BadPicture("The JPEG has no picture in it")
                    out.add(0xFF, 0xD9)
                    if ((after until b.size).any { b[it] != 0.toByte() }) f.drop("data after the picture")
                }
                0x01 -> Unit // TEM: nothing in it
                else -> out.add(0xFF, part.marker)
            }
            is JpegPart.Entropy -> {
                out.add(b, part.from, part.to)
                f.pixels(part.from, part.to)
            }
            is JpegPart.Segment -> {
                val m = part.marker
                val p = part.payload
                val end = part.end
                val len = end - p + 2
                fun keep() {
                    out.add(0xFF, m)
                    out.add(b, p - 2, end)
                }
                when {
                    m in SOF_MARKERS -> {
                        if (sawFrame) { f.drop("a second frame"); continue }
                        if (len < 8 || b.u8(p + 5) == 0 || len != 8 + 3 * b.u8(p + 5)) throw BadPicture("The JPEG is damaged")
                        f.height = b.be16(p + 1)
                        f.width = b.be16(p + 3)
                        f.frames = 1
                        sawFrame = true
                        keep()
                    }
                    m == 0xC4 -> if (huffmanTablesFit(b, p, end)) keep() else throw BadPicture("The JPEG is damaged")
                    m == 0xDB -> if (quantizationTablesFit(b, p, end)) keep() else throw BadPicture("The JPEG is damaged")
                    m == 0xCC -> if (len >= 4 && len <= 18 && len % 2 == 0) keep() else f.drop("arithmetic tables")
                    m == 0xDD -> if (len == 4) keep() else throw BadPicture("The JPEG is damaged")
                    m == 0xDC -> {
                        if (len != 4) throw BadPicture("The JPEG is damaged")
                        // A height of 0 in the frame: this gives it.
                        if (f.height == 0) f.height = b.be16(p)
                        keep()
                    }
                    m == 0xDA -> {
                        if (!sawFrame) throw BadPicture("The JPEG is damaged")
                        val ns = b.u8(p)
                        if (ns !in 1..4 || len != 6 + 2 * ns) throw BadPicture("The JPEG is damaged")
                        sawScan = true
                        keep()
                    }
                    m == 0xE2 && b.startsWithAt(p, end, ICC) -> {
                        if (profileWritten) continue
                        profileWritten = true
                        val profile = iccFromPieces(b, pieces)?.let { icc(it, f) }
                        if (profile == null) {
                            if (pieces.isNotEmpty()) f.drop("colour profile")
                        } else {
                            writeIccSegments(out, profile)
                        }
                    }
                    m == 0xEE && b.startsWithAt(p, end, ADOBE) && len >= 14 -> {
                        // Its 12 bytes (name, version, flags, colour transform); anything after goes.
                        out.add(0xFF, 0xEE, 0, 14)
                        out.add(b, p, p + 12)
                        if (len > 14) f.drop("APP14 data")
                    }
                    m == 0xE0 && b.startsWithAt(p, end, JFIF) -> f.drop("JFIF", hidden = false)
                    m == 0xE1 && b.startsWithAt(p, end, EXIF) -> {
                        f.drop("Exif")
                        exif(b, p + 6, end, f)
                    }
                    m == 0xE1 && (b.startsWithAt(p, end, XMP) || b.startsWithAt(p, end, XMP_EXT)) -> f.drop("XMP")
                    m == 0xED -> f.drop("IPTC")
                    m in 0xE0..0xEF -> f.drop("APP${m - 0xE0}")
                    m == 0xFE -> f.drop("comment")
                    else -> f.drop("marker ${m.toString(16).uppercase()}")
                }
            }
        }
    }
    return out.toByteArray()
}

private val SOF_MARKERS = (0xC0..0xCF).toSet() - setOf(0xC4, 0xC8, 0xCC)
private val ICC = "ICC_PROFILE\u0000".encodeToByteArray()
private val ADOBE = "Adobe".encodeToByteArray()
private val JFIF = "JFIF\u0000".encodeToByteArray()
private val EXIF = "Exif\u0000\u0000".encodeToByteArray()
private val XMP = "http://ns.adobe.com/xap/1.0/\u0000".encodeToByteArray()
private val XMP_EXT = "http://ns.adobe.com/xmp/extension/\u0000".encodeToByteArray()

/** The most profile data in one APP2 segment: 65535, less the length, the name and the piece numbers. */
private const val ICC_PIECE = 65519

private fun huffmanTablesFit(b: ByteArray, from: Int, end: Int): Boolean {
    var q = from
    if (q >= end) return false
    while (q < end) {
        val id = b.u8(q)
        if (id shr 4 > 1 || id and 15 > 3 || q + 17 > end) return false
        var values = 0
        for (k in 1..16) values += b.u8(q + k)
        if (values > 256) return false
        q += 17 + values
    }
    return q == end
}

private fun quantizationTablesFit(b: ByteArray, from: Int, end: Int): Boolean {
    var q = from
    if (q >= end) return false
    while (q < end) {
        val id = b.u8(q)
        if (id shr 4 > 1 || id and 15 > 3) return false
        q += 1 + 64 * ((id shr 4) + 1)
    }
    return q == end
}

/** The profile from its numbered pieces; null unless they are 1 to n, each once. */
private fun iccFromPieces(b: ByteArray, pieces: List<JpegPart.Segment>): ByteArray? {
    if (pieces.isEmpty()) return null
    val count = pieces.first().let { if (it.end - it.payload >= 14) b.u8(it.payload + 13) else 0 }
    if (count == 0 || pieces.size != count) return null
    val bySeq = arrayOfNulls<JpegPart.Segment>(count)
    for (piece in pieces) {
        if (piece.end - piece.payload < 14 || b.u8(piece.payload + 13) != count) return null
        val seq = b.u8(piece.payload + 12)
        if (seq !in 1..count || bySeq[seq - 1] != null) return null
        bySeq[seq - 1] = piece
    }
    val out = Bytes(pieces.sumOf { it.end - it.payload })
    for (piece in bySeq) out.add(b, piece!!.payload + 14, piece.end)
    return out.toByteArray()
}

private fun writeIccSegments(out: Bytes, profile: ByteArray) {
    val count = (profile.size + ICC_PIECE - 1) / ICC_PIECE
    if (count > 255) return
    for (k in 0 until count) {
        val from = k * ICC_PIECE
        val to = minOf(profile.size, from + ICC_PIECE)
        out.add(0xFF, 0xE2)
        val len = 2 + ICC.size + 2 + (to - from)
        out.add(len shr 8, len and 0xFF)
        out.add(ICC, 0, ICC.size)
        out.add(k + 1, count)
        out.add(profile, from, to)
    }
}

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
// APNG's animation, each at the length its colour type gives it; nothing else
// (text, eXIf, tIME, unknown chunks). The compressed image data must be one
// whole zlib stream per image that inflates to exactly the image's size; the
// colour profile is cleaned and stored under a fixed name. Every CRC is
// written again.

private val PNG_SIGNATURE = byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)

/** The most image data inflated to check one picture: 1 GiB (16384 × 16384 RGBA). */
private const val MAX_INFLATED = 1L shl 30

/** Chunks with a fixed length. */
private val PNG_FIXED = mapOf("gAMA" to 4, "cHRM" to 32, "sRGB" to 1, "pHYs" to 9, "cICP" to 4, "mDCV" to 24, "cLLI" to 8, "acTL" to 8)
/** Chunks a picture has at most one of. */
private val PNG_ONCE = setOf("PLTE", "tRNS", "gAMA", "cHRM", "sRGB", "iCCP", "sBIT", "bKGD", "pHYs", "acTL", "cICP", "mDCV", "cLLI", "eXIf")

private class PngHeader(val width: Long, val height: Long, val depth: Int, val colour: Int, val interlaced: Boolean) {
    val channels = when (colour) { 0 -> 1; 2 -> 3; 3 -> 1; 4 -> 2; 6 -> 4; else -> 0 }

    /** The size of a [w] × [h] image's filtered scanlines, interlaced like the picture; Long.MAX_VALUE when huge. */
    fun rawSize(w: Long, h: Long): Long {
        val bits = channels.toLong() * depth
        fun plain(pw: Long, ph: Long): Long {
            if (pw <= 0 || ph <= 0) return 0
            val row = 1 + (pw * bits + 7) / 8
            return if (row > MAX_INFLATED / ph + 1) Long.MAX_VALUE / 8 else row * ph
        }
        if (!interlaced) return plain(w, h)
        var total = 0L
        for (pass in ADAM7) {
            val (x0, y0, dx, dy) = pass
            total += plain((w - x0 + dx - 1) / dx, (h - y0 + dy - 1) / dy)
        }
        return total
    }

    private companion object {
        val ADAM7 = listOf(listOf(0, 0, 8, 8), listOf(4, 0, 8, 8), listOf(0, 4, 4, 8), listOf(2, 0, 4, 4), listOf(0, 2, 2, 4), listOf(1, 0, 2, 2), listOf(0, 1, 1, 2))
            .map { p -> p.map { it.toLong() } }
    }
}

private fun stripPng(b: ByteArray, f: Findings): ByteArray {
    if (!b.startsWithAt(0, b.size, PNG_SIGNATURE)) throw BadPicture("The PNG is damaged")
    val out = Bytes(b.size)
    out.add(b, 0, 8)
    fun write(type: String, data: ByteArray, from: Int, to: Int) {
        out.addBe32((to - from).toLong())
        val start = out.size
        for (c in type) out.add(c.code)
        out.add(data, from, to)
        out.addBe32(out.crc32(start, out.size).toLong() and 0xFFFFFFFFL)
    }
    var header: PngHeader? = null
    var palette = 0
    val seen = HashSet<String>()
    val idat = ArrayList<Int>()
    var budget = MAX_INFLATED
    // The APNG frame being read: its size, and its fdAT data.
    var frameWidth = 0L
    var frameHeight = 0L
    val fdat = ArrayList<Int>()
    fun checkStream(parts: List<Int>, w: Long, h: Long) {
        val expected = header!!.rawSize(w, h)
        if (expected > budget) throw BadPicture("The picture is too big to check")
        budget -= expected
        val inflated = inflateZlib(b, parts.toIntArray(), expected, keep = false)
        if (inflated == null || inflated.size != expected) throw BadPicture("The PNG is damaged")
    }
    fun endFrame() {
        if (fdat.isNotEmpty()) checkStream(fdat, frameWidth, frameHeight)
        fdat.clear()
    }
    var i = 8
    while (true) {
        if (i + 12 > b.size) throw BadPicture("The PNG ends early")
        val len = b.be32(i)
        if (len > b.size - i - 12L) throw BadPicture("The PNG ends early")
        val type = b.ascii(i + 4, 4)
        if (!type.all { it in 'A'..'Z' || it in 'a'..'z' }) throw BadPicture("The PNG is damaged")
        val data = i + 8
        val size = len.toInt()
        val end = data + size
        i = end + 4
        val h = header
        if (h == null) {
            if (type != "IHDR" || size != 13) throw BadPicture("The PNG is damaged")
            val depth = b.u8(data + 8)
            val colour = b.u8(data + 9)
            val depthOk = when (colour) {
                0 -> depth in setOf(1, 2, 4, 8, 16)
                3 -> depth in setOf(1, 2, 4, 8)
                2, 4, 6 -> depth == 8 || depth == 16
                else -> false
            }
            val width = b.be32(data)
            val height = b.be32(data + 4)
            if (!depthOk || width !in 1..0x7FFFFFFF || height !in 1..0x7FFFFFFF ||
                b.u8(data + 10) != 0 || b.u8(data + 11) != 0 || b.u8(data + 12) > 1
            ) {
                throw BadPicture("The PNG is damaged")
            }
            header = PngHeader(width, height, depth, colour, b.u8(data + 12) == 1)
            f.width = width.toInt()
            f.height = height.toInt()
            f.frames = 1
            write(type, b, data, end)
            continue
        }
        if (type in PNG_ONCE && !seen.add(type)) {
            f.drop("a second $type")
            continue
        }
        when (type) {
            "IHDR" -> throw BadPicture("The PNG is damaged")
            "IDAT" -> {
                if (fdat.isNotEmpty()) throw BadPicture("The PNG is damaged")
                idat += data; idat += end
                f.pixels(data, end)
                write(type, b, data, end)
            }
            "fdAT" -> {
                if (frameWidth == 0L || size < 4) throw BadPicture("The PNG is damaged")
                fdat += data + 4; fdat += end
                f.pixels(data + 4, end)
                write(type, b, data, end)
            }
            "fcTL" -> {
                if (size != 26) throw BadPicture("The PNG is damaged")
                endFrame()
                frameWidth = b.be32(data + 4)
                frameHeight = b.be32(data + 8)
                if (frameWidth !in 1..h.width || frameHeight !in 1..h.height) throw BadPicture("The PNG is damaged")
                write(type, b, data, end)
            }
            "PLTE" -> {
                if (size % 3 != 0 || size !in 3..768 || h.colour == 0 || h.colour == 4) f.drop(type)
                else { palette = size / 3; write(type, b, data, end) }
            }
            "tRNS" -> {
                val fits = when (h.colour) {
                    0 -> size == 2
                    2 -> size == 6
                    3 -> size in 1..palette
                    else -> false
                }
                if (fits) write(type, b, data, end) else f.drop(type)
            }
            "sBIT" -> {
                val want = when (h.colour) { 0 -> 1; 2, 3 -> 3; 4 -> 2; else -> 4 }
                if (size == want) write(type, b, data, end) else f.drop(type)
            }
            "bKGD" -> {
                val want = when (h.colour) { 0, 4 -> 2; 2, 6 -> 6; else -> 1 }
                if (size == want) write(type, b, data, end) else f.drop(type)
            }
            "iCCP" -> {
                // A name, a zero, the compression method (0), then the zlib-compressed profile.
                var z = data
                while (z < end && z - data < 80 && b[z] != 0.toByte()) z++
                val raw = if (z in (data + 1) until end - 1 && b[z + 1] == 0.toByte()) {
                    inflateZlib(b, intArrayOf(z + 2, end), 64L shl 20, keep = true)?.bytes
                } else {
                    null
                }
                val profile = raw?.let { icc(it, f) }
                if (profile == null) {
                    if (raw == null) f.drop(type)
                } else {
                    val name = ICC_NAME
                    val chunk = name + byteArrayOf(0, 0) + zlibStored(profile)
                    // A name of its own (it can be anything) counts as removed.
                    if (z != data + name.size || !b.startsWithAt(data, end, name)) f.other = true
                    write(type, chunk, 0, chunk.size)
                }
            }
            "eXIf" -> {
                exif(b, data, end, f)
                f.drop(type)
            }
            "IEND" -> {
                if (idat.isEmpty()) throw BadPicture("The PNG has no picture in it")
                checkStream(idat, h.width, h.height)
                endFrame()
                write(type, b, data, end)
                if ((i until b.size).any { b[it] != 0.toByte() }) f.drop("data after the picture")
                return out.toByteArray()
            }
            else -> {
                val want = PNG_FIXED[type]
                if (want != null && size == want) {
                    if (type == "acTL") f.frames = maxOf(1, b.be32(data).coerceAtMost(Int.MAX_VALUE.toLong()).toInt())
                    write(type, b, data, end)
                } else {
                    f.drop(type)
                }
            }
        }
    }
}

private val ICC_NAME = "ICC Profile".encodeToByteArray()

// WebP: the RIFF chunks that draw the picture, its alpha, colour profile
// (cleaned) and animation. EXIF, XMP and unknown chunks go; VP8X keeps only
// the flags for what's left; each animation frame is rebuilt with only its
// alpha and bitstream. Extra bytes after a VP8 or VP8L bitstream inside its
// chunk can't be found without decoding it: an accepted risk.

private const val VP8X_ICC = 0x20
private const val VP8X_ALPHA = 0x10
private const val VP8X_ANIMATION = 0x02

private class RiffChunk(val type: String, val data: Int, val size: Int)

private fun riffChunks(b: ByteArray, from: Int, to: Int): List<RiffChunk> {
    val chunks = ArrayList<RiffChunk>()
    var i = from
    while (i < to) {
        if (i + 8 > to) throw BadPicture("The WebP is damaged")
        val len = b.le32(i + 4)
        val padded = len + (len and 1)
        if (len > to - i - 8L || padded > to - i - 8L && i + 8 + len != to.toLong()) throw BadPicture("The WebP is damaged")
        chunks += RiffChunk(b.ascii(i, 4), i + 8, len.toInt())
        i = minOf(to.toLong(), i + 8 + padded).toInt()
    }
    return chunks
}

/** Checks a bitstream chunk and reads its size into [f] when it has none yet. */
private fun bitstream(b: ByteArray, c: RiffChunk, f: Findings) {
    val data = c.data
    if (c.type == "VP8 ") {
        if (c.size < 10 || b.u8(data + 3) != 0x9D || b.u8(data + 4) != 0x01 || b.u8(data + 5) != 0x2A) throw BadPicture("The WebP is damaged")
        if (f.width == 0) { f.width = b.le16(data + 6) and 0x3FFF; f.height = b.le16(data + 8) and 0x3FFF }
    } else {
        if (c.size < 5 || b.u8(data) != 0x2F) throw BadPicture("The WebP is damaged")
        if (f.width == 0) {
            val bits = b.le32(data + 1)
            f.width = (bits and 0x3FFF).toInt() + 1
            f.height = ((bits shr 14) and 0x3FFF).toInt() + 1
        }
    }
}

private fun Bytes.addRiff(type: String, src: ByteArray, from: Int, to: Int) {
    for (c in type) add(c.code)
    addLe32((to - from).toLong())
    add(src, from, to)
    if ((to - from) % 2 == 1) add(0)
}

/** The kept alpha and bitstream of an image (a still picture or one frame), or null when it has no bitstream. */
private fun image(b: ByteArray, chunks: List<RiffChunk>, f: Findings, extended: Boolean): Pair<RiffChunk?, RiffChunk>? {
    var alpha: RiffChunk? = null
    var stream: RiffChunk? = null
    for (c in chunks) when (c.type) {
        "VP8 ", "VP8L" -> if (stream == null) { bitstream(b, c, f); stream = c } else f.drop("a second picture")
        "ALPH" -> if (extended && stream == null && alpha == null) alpha = c else f.drop("ALPH")
        else -> Unit
    }
    val s = stream ?: run {
        if (alpha != null) f.drop("ALPH")
        return null
    }
    // Alpha goes with a lossy picture only; a lossless one carries its own.
    if (alpha != null && s.type != "VP8 ") { f.drop("ALPH"); alpha = null }
    return alpha to s
}

private fun stripWebP(b: ByteArray, f: Findings): ByteArray {
    val riff = b.le32(4)
    if (riff < 4 || riff + 8 > b.size) throw BadPicture("The WebP ends early")
    val total = (riff + 8).toInt()
    if ((total until b.size).any { b[it] != 0.toByte() }) f.drop("data after the picture")
    val chunks = riffChunks(b, 12, total)
    val extended = chunks.firstOrNull()?.type == "VP8X"
    if (extended && chunks[0].size != 10) throw BadPicture("The WebP is damaged")
    var anim: RiffChunk? = null
    var profile: ByteArray? = null
    var sawProfile = false
    val frames = ArrayList<Pair<RiffChunk, Pair<RiffChunk?, RiffChunk>>>()
    for ((n, c) in chunks.withIndex()) {
        when (c.type) {
            "VP8X" -> if (n == 0) {
                f.width = b.le24(c.data + 4) + 1
                f.height = b.le24(c.data + 7) + 1
            } else {
                f.drop("VP8X")
            }
            "VP8 ", "VP8L", "ALPH" -> Unit
            "ANIM" -> if (extended && anim == null && c.size == 6) anim = c else f.drop("ANIM")
            "ANMF" -> {
                if (!extended || c.size < 16) { f.drop("ANMF"); continue }
                val inner = riffChunks(b, c.data + 16, c.data + c.size)
                for (x in inner) if (x.type != "VP8 " && x.type != "VP8L" && x.type != "ALPH") {
                    if (x.type == "EXIF") readExif(b, x.data, x.data + x.size, f, orientation = false)
                    f.drop(x.type.trim())
                }
                val img = image(b, inner, f, extended = true) ?: throw BadPicture("The WebP is damaged")
                frames += c to img
            }
            "ICCP" -> if (extended && !sawProfile) {
                sawProfile = true
                profile = icc(b.copyOfRange(c.data, c.data + c.size), f)
            } else {
                f.drop("ICCP")
            }
            "EXIF" -> {
                val exif = if (b.startsWithAt(c.data, c.data + c.size, EXIF)) c.data + 6 else c.data
                // Browsers don't turn a WebP by its EXIF: its orientation means nothing.
                readExif(b, exif, c.data + c.size, f, orientation = false)
                f.drop("EXIF")
            }
            else -> f.drop(c.type.trim().ifEmpty { "chunk" })
        }
    }
    val still = image(b, chunks, f, extended)
    if (still == null && frames.isEmpty()) throw BadPicture("The WebP has no picture in it")
    if (still != null && frames.isNotEmpty()) f.drop("a second picture")
    val out = Bytes(total)
    out.add(b, 0, 12)
    fun addImage(img: Pair<RiffChunk?, RiffChunk>) {
        for (c in listOfNotNull(img.first, img.second)) {
            out.addRiff(c.type, b, c.data, c.data + c.size)
            f.pixels(c.data, c.data + c.size)
        }
    }
    if (extended) {
        val x = chunks[0]
        var flags = b.u8(x.data) and (VP8X_ALPHA or VP8X_ANIMATION)
        if (profile != null) flags = flags or VP8X_ICC
        if (flags != b.u8(x.data) || (1..3).any { b[x.data + it] != 0.toByte() }) f.drop("VP8X flags", hidden = false)
        val vp8x = ByteArray(10)
        vp8x[0] = flags.toByte()
        b.copyInto(vp8x, 4, x.data + 4, x.data + 10)
        out.addRiff("VP8X", vp8x, 0, 10)
        profile?.let { out.addRiff("ICCP", it, 0, it.size) }
        anim?.let { out.addRiff("ANIM", b, it.data, it.data + 6) }
    }
    if (frames.isNotEmpty()) {
        for ((frame, img) in frames) {
            out.add('A'.code, 'N'.code, 'M'.code, 'F'.code)
            val sizeAt = out.size
            out.addLe32(0)
            val start = out.size
            out.add(b, frame.data, frame.data + 16)
            // The frame's flags: blending and disposal; the reserved bits zeroed.
            val flags = b.u8(frame.data + 15)
            if (flags and 0x03.inv() != 0) { out.set(start + 15, flags and 0x03); f.drop("ANMF flags", hidden = false) }
            addImage(img)
            out.setLe32(sizeAt, (out.size - start).toLong())
            f.frames++
        }
    } else {
        addImage(still!!)
    }
    if (f.frames == 0) f.frames = 1
    out.setLe32(4, (out.size - 8).toLong())
    return out.toByteArray()
}

// GIF: the screen, colour tables and frames; the graphic controls and the
// looping extension (NETSCAPE2.0 / ANIMEXTS1.0) rebuilt in their standard
// form. Comments, plain text and every other extension go. Bytes hidden
// inside a frame's LZW stream can't be found without decoding it: an
// accepted risk.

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
                if ((i until b.size).any { b[it] != 0.toByte() }) f.drop("data after the picture")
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
                f.pixels(code, end)
                f.frames++
                i = end
            }
            0x21 -> {
                if (i + 2 > b.size) throw BadPicture("The GIF ends early")
                val label = b.u8(i + 1)
                val end = subBlocks(i + 2)
                when (label) {
                    0xF9 -> if (b.u8(i + 2) == 4 && i + 8 <= end) {
                        out.add(0x21, 0xF9, 4)
                        out.add(b, i + 3, i + 7)
                        out.add(0)
                        if (end != i + 8) f.drop("GIF extension data")
                    } else {
                        f.drop("GIF graphic control")
                    }
                    0xFF -> {
                        val id = if (b.u8(i + 2) == 11) b.ascii(i + 3, 11) else ""
                        val loop = i + 14
                        if ((id == "NETSCAPE2.0" || id == "ANIMEXTS1.0") && loop + 5 <= end && b.u8(loop) == 3 && b.u8(loop + 1) == 1) {
                            out.add(0x21, 0xFF, 11)
                            out.add(b, i + 3, i + 14)
                            out.add(3, 1, b.u8(loop + 2), b.u8(loop + 3), 0)
                            if (end != loop + 5) f.drop("GIF extension data")
                        } else {
                            val n = b.u8(i + 2)
                            val name = if (i + 3 + n <= b.size) b.ascii(i + 3, minOf(n, 8)) else ""
                            f.drop("GIF ${name.ifEmpty { "application" }} extension")
                        }
                    }
                    0xFE -> f.drop("GIF comment")
                    0x01 -> f.drop("GIF text")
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
    if (i < 0 || n < 0 || i + n > size) "" else CharArray(n) { (this[i + it].toInt() and 0xFF).toChar() }.concatToString()

internal fun ByteArray.startsWithAt(at: Int, end: Int, p: ByteArray): Boolean {
    if (end - at < p.size || at < 0 || at + p.size > size) return false
    for (k in p.indices) if (this[at + k] != p[k]) return false
    return true
}

/** Where [p] first starts in this array between [from] and [to]; -1 when it doesn't. */
internal fun ByteArray.indexOf(p: ByteArray, from: Int = 0, to: Int = size): Int {
    if (p.isEmpty()) return from
    val first = p[0]
    var i = from
    val last = minOf(to, size) - p.size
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
internal class Bytes(capacity: Int) {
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

    fun addBe32(v: Long) = add((v shr 24).toInt() and 0xFF, (v shr 16).toInt() and 0xFF, (v shr 8).toInt() and 0xFF, v.toInt() and 0xFF)

    fun addLe32(v: Long) = add(v.toInt() and 0xFF, (v shr 8).toInt() and 0xFF, (v shr 16).toInt() and 0xFF, (v shr 24).toInt() and 0xFF)

    fun set(at: Int, v: Int) { buf[at] = v.toByte() }

    fun setBe32(at: Int, v: Long) {
        for (k in 0..3) buf[at + k] = (v shr (24 - 8 * k)).toByte()
    }

    fun setLe32(at: Int, v: Long) {
        for (k in 0..3) buf[at + k] = (v shr (8 * k)).toByte()
    }

    fun crc32(from: Int, to: Int): Int = crc32(buf, from, to)

    fun toByteArray(): ByteArray = buf.copyOf(size)
}
