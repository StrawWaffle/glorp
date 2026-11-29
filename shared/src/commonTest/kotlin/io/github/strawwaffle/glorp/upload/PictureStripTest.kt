package io.github.strawwaffle.glorp.upload

import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Small hand-made pictures: the structure is real, the image data is filler. */
class PictureStripTest {
    // Helpers.

    private fun bytes(vararg v: Int) = ByteArray(v.size) { v[it].toByte() }
    private fun ascii(s: String) = s.encodeToByteArray()
    private fun cat(vararg parts: ByteArray): ByteArray = parts.fold(ByteArray(0)) { a, b -> a + b }
    private fun be16(v: Int) = bytes(v shr 8 and 0xFF, v and 0xFF)
    private fun be32(v: Int) = bytes(v ushr 24, v shr 16 and 0xFF, v shr 8 and 0xFF, v and 0xFF)
    private fun le16(v: Int) = bytes(v and 0xFF, v shr 8 and 0xFF)
    private fun le24(v: Int) = bytes(v and 0xFF, v shr 8 and 0xFF, v shr 16 and 0xFF)
    private fun le32(v: Int) = bytes(v and 0xFF, v shr 8 and 0xFF, v shr 16 and 0xFF, v ushr 24)
    private fun ByteArray.has(s: String) = indexOf(ascii(s)) >= 0

    private fun segment(marker: Int, payload: ByteArray) = cat(bytes(0xFF, marker), be16(payload.size + 2), payload)

    /** A TIFF block: orientation, make, model and a GPS directory, as phones write. */
    private fun tiff(orientation: Int = 6, camera: Boolean = true, gps: Boolean = true): ByteArray {
        val entries = mutableListOf<ByteArray>()
        val extra = mutableListOf<ByteArray>()
        val count = 1 + (if (camera) 2 else 0) + (if (gps) 1 else 0)
        var dataAt = 8 + 2 + count * 12 + 4
        fun entry(tag: Int, type: Int, n: Int, value: ByteArray) = cat(le16(tag), le16(type), le32(n), value)
        entries += entry(0x0112, 3, 1, cat(le16(orientation), le16(0)))
        if (camera) {
            val make = ascii("Acme\u0000")
            val model = ascii("Phone 9\u0000")
            entries += entry(0x010F, 2, make.size, le32(dataAt)); extra += make; dataAt += make.size
            entries += entry(0x0110, 2, model.size, le32(dataAt)); extra += model; dataAt += model.size
        }
        if (gps) {
            entries += entry(0x8825, 4, 1, le32(dataAt))
            extra += cat(le16(1), entry(0x0001, 2, 2, bytes('N'.code, 0, 0, 0)), le32(0))
        }
        return cat(ascii("II"), le16(42), le32(8), le16(count), *entries.toTypedArray(), le32(0), *extra.toTypedArray())
    }

    // ICC profiles.

    private val xyz = cat(ascii("XYZ "), ByteArray(4), be32(0xF6D6), be32(0x10000), be32(0xD32D))
    private val gamma = cat(ascii("curv"), ByteArray(4), be32(1), be16(0x0233))
    private fun text(s: String) = cat(ascii("text"), ByteArray(4), ascii(s), bytes(0))

    /**
     * A display profile as a Mac writes one: colour tags (the three curves
     * sharing their data), and the device's make and model, a description,
     * a copyright, a date and a creator.
     */
    private fun profile(version: Int = 2, tags: List<Pair<String, ByteArray>>? = null): ByteArray {
        val list = tags ?: listOf(
            "desc" to text("Studio Display, serial 1234"),
            "wtpt" to xyz, "rXYZ" to xyz, "gXYZ" to xyz, "bXYZ" to xyz,
            "rTRC" to gamma,
            "dmnd" to text("Acme Displays"), "mmod" to cat(ascii("mmod"), ByteArray(4), be32(0x0610), be32(0xA03C), be32(0x12345678)),
            "cprt" to text("Copyright Someone"),
        )
        val shared = listOf("gTRC", "bTRC") // point at rTRC's data
        val count = list.size + if (tags == null) shared.size else 0
        var at = 132 + 12 * count
        val table = mutableListOf<ByteArray>()
        val data = mutableListOf<ByteArray>()
        var trc = 0
        for ((sig, d) in list) {
            while (at % 4 != 0) { data += bytes(0); at++ }
            table += cat(ascii(sig), be32(at), be32(d.size))
            if (sig == "rTRC") trc = at
            data += d
            at += d.size
        }
        if (tags == null) for (sig in shared) table += cat(ascii(sig), be32(trc), be32(gamma.size))
        while (at % 4 != 0) { data += bytes(0); at++ }
        val header = cat(
            be32(at), ascii("appl"), bytes(version, 0x10, 0, 0), ascii("mntr"), ascii("RGB "), ascii("XYZ "),
            bytes(0x07, 0xE5, 0, 1, 0, 31, 0, 23, 0, 49, 0, 33), ascii("acsp"), ascii("APPL"), be32(0),
            ascii("APPL"), ascii("Disp"), ByteArray(8) { 1 }, be32(0), be32(0xF6D6), be32(0x10000), be32(0xD32D),
            ascii("appl"), ByteArray(16) { 7 }, ByteArray(28),
        )
        assertEquals(128, header.size)
        return cat(header, be32(count), *table.toTypedArray(), *data.toTypedArray())
    }

    private fun tagSigs(p: ByteArray) = (0 until p.be32(128).toInt()).map { p.ascii(132 + 12 * it, 4) }

    @Test
    fun aColourProfileKeepsOnlyItsColours() {
        val p = profile()
        val clean = assertNotNull(cleanIcc(p))
        assertEquals(clean.size.toLong(), clean.be32(0))
        assertEquals(0, clean.size % 4)
        assertEquals(listOf("wtpt", "rXYZ", "gXYZ", "bXYZ", "rTRC", "gTRC", "bTRC", "desc"), tagSigs(clean))
        // The header: version, class, colour spaces, intent and illuminant stay; the rest is zero.
        assertContentEquals(p.copyOfRange(8, 10), clean.copyOfRange(8, 10))
        assertContentEquals(p.copyOfRange(12, 24), clean.copyOfRange(12, 24))
        assertContentEquals(p.copyOfRange(36, 40), clean.copyOfRange(36, 40))
        assertContentEquals(p.copyOfRange(64, 80), clean.copyOfRange(64, 80))
        for (range in listOf(4..7, 24..35, 40..63, 80..127)) for (i in range) assertEquals(0, clean[i].toInt(), "header byte $i")
        // The curves still share one copy of their data.
        val offsets = (4..6).map { clean.be32(132 + 12 * it + 4) }
        assertEquals(1, offsets.distinct().size)
        // The device, the old description and the copyright are gone; a plain description is there.
        assertFalse(clean.has("Acme") || clean.has("serial") || clean.has("Someone") || clean.has("mmod"))
        assertTrue(clean.has("Colour profile"))
        assertTrue(clean.has("desc"))
        // Cleaning it again changes nothing.
        assertContentEquals(clean, cleanIcc(clean))
    }

    @Test
    fun aVersion4ProfileGetsAMultiLanguageDescription() {
        val clean = assertNotNull(cleanIcc(profile(version = 4)))
        val desc = clean.be32(132 + 12 * 7 + 4).toInt()
        assertEquals("mluc", clean.ascii(desc, 4))
        assertContentEquals(clean, cleanIcc(clean))
    }

    @Test
    fun tagsOfTheWrongTypeOrSizeAreLeftOut() {
        val long = cat(xyz, ascii("hidden!!"))
        val wrongType = cat(ascii("text"), ByteArray(4), ByteArray(12))
        val clean = assertNotNull(cleanIcc(profile(tags = listOf("wtpt" to long, "rXYZ" to wrongType, "gXYZ" to xyz, "kTRC" to cat(gamma, bytes(0, 0))))))
        assertEquals(listOf("gXYZ", "desc"), tagSigs(clean))
        assertFalse(clean.has("hidden"))
    }

    @Test
    fun unreadableProfilesAreRefused() {
        val p = profile()
        assertNull(cleanIcc(p.copyOf(p.size - 4)))
        assertNull(cleanIcc(p.copyOf().also { it[36] = 'x'.code.toByte() }))
        assertNull(cleanIcc(p.copyOf().also { it[131] = 100 }))
        assertNull(cleanIcc(ByteArray(100)))
    }

    // JPEG.

    private val jpegScan = bytes(0x12, 0x34, 0xFF, 0x00, 0x56, 0xFF, 0xD0, 0x78, 0x9A)
    private val iccPayload = profile()
    private val icc = segment(0xE2, cat(ascii("ICC_PROFILE\u0000"), bytes(1, 1), iccPayload))
    private val cleanIccSegment = segment(0xE2, cat(ascii("ICC_PROFILE\u0000"), bytes(1, 1), cleanIcc(iccPayload)!!))
    private val adobe = segment(0xEE, cat(ascii("Adobe"), bytes(0, 100, 0, 0, 0, 0, 1)))
    private fun dht(id: Int) = segment(0xC4, cat(bytes(id), bytes(2), ByteArray(15), bytes(4, 5)))
    private fun sof(height: Int = 2) = segment(0xC0, cat(bytes(8), be16(height), be16(4), bytes(1, 1, 0x11, 0)))
    private val tables = cat(segment(0xDB, ByteArray(65) { it.toByte() }), sof(), dht(0))
    private val scan = cat(segment(0xDA, bytes(1, 1, 0, 0, 63, 0)), jpegScan)

    private fun jpeg(orientation: Int = 6, camera: Boolean = true, gps: Boolean = true) = cat(
        bytes(0xFF, 0xD8),
        segment(0xE0, cat(ascii("JFIF\u0000"), bytes(1, 1, 0, 0, 1, 0, 1, 0, 0))),
        segment(0xE1, cat(ascii("Exif\u0000\u0000"), tiff(orientation, camera, gps))),
        segment(0xE1, cat(ascii("http://ns.adobe.com/xap/1.0/\u0000"), ascii("<x:xmpmeta>secret</x:xmpmeta>"))),
        icc,
        segment(0xED, cat(ascii("Photoshop 3.0\u0000"), ascii("8BIM caption"))),
        segment(0xFE, ascii("a comment")),
        adobe,
        tables,
        scan,
        bytes(0xFF, 0xD9),
        ascii("trailing video"),
    )

    private val plainJpeg = cat(bytes(0xFF, 0xD8), tables, scan, bytes(0xFF, 0xD9))

    @Test
    fun jpegLosesItsMetadataAndKeepsItsPicture() {
        val s = PictureStrip.strip(jpeg())
        assertEquals(PictureFormat.Jpeg, s.format)
        assertEquals(4, s.width)
        assertEquals(2, s.height)
        assertContentEquals(cat(bytes(0xFF, 0xD8), cleanIccSegment, adobe, tables, scan, bytes(0xFF, 0xD9)), s.bytes)
        assertEquals(Removed(location = true, camera = true, other = true), s.removed)
        assertEquals("location, camera details", s.removed.describe())
        assertEquals(emptyList(), PictureStrip.leftovers(s.bytes))
    }

    @Test
    fun jpegOrientationIsReadFromTheFirstExifOnly() {
        assertEquals(6, PictureStrip.orientation(jpeg(orientation = 6)))
        assertEquals(3, PictureStrip.strip(jpeg(orientation = 3)).orientation)
        assertEquals(1, PictureStrip.orientation(PictureStrip.strip(jpeg()).bytes))
        val two = cat(
            bytes(0xFF, 0xD8),
            segment(0xE1, cat(ascii("Exif\u0000\u0000"), tiff(1))),
            segment(0xE1, cat(ascii("Exif\u0000\u0000"), tiff(6))),
            tables, scan, bytes(0xFF, 0xD9),
        )
        assertEquals(1, PictureStrip.orientation(two))
    }

    @Test
    fun jpegScansBetweenProgressivePassesAreKeptAndCommentsGo() {
        val second = cat(dht(0x10), segment(0xDA, bytes(1, 1, 0, 1, 5, 0)), bytes(0x44, 0xFF, 0x00, 0x55))
        val progressive = cat(bytes(0xFF, 0xD8), tables, scan, segment(0xFE, ascii("between")), second, bytes(0xFF, 0xD9))
        val s = PictureStrip.strip(progressive)
        assertContentEquals(cat(bytes(0xFF, 0xD8), tables, scan, second, bytes(0xFF, 0xD9)), s.bytes)
        assertEquals("hidden details", s.removed.describe())
    }

    @Test
    fun plainJpegHasNothingToRemove() {
        val s = PictureStrip.strip(plainJpeg)
        assertContentEquals(plainJpeg, s.bytes)
        assertFalse(s.removed.any)
        assertNull(s.removed.describe())
    }

    @Test
    fun onlyTheLocationIsNamedWhenThereIsNoCamera() {
        assertEquals("location", PictureStrip.strip(jpeg(camera = false)).removed.describe())
        assertEquals("camera details", PictureStrip.strip(jpeg(gps = false)).removed.describe())
    }

    @Test
    fun jpegKeepsOnlyKnownMarkersAtTheirSizes() {
        val secret = ascii("SECRET")
        val crafted = cat(
            bytes(0xFF, 0xD8),
            segment(0xE0, cat(ascii("JFIF\u0000"), bytes(1, 1, 0, 0, 1, 0, 1, 0, 0), secret)),
            segment(0xEE, cat(ascii("Adobe"), bytes(0, 100, 0, 0, 0, 0, 1), secret)),
            segment(0xF1, secret),
            segment(0xC8, secret),
            tables,
            segment(0xC1, cat(bytes(8), be16(2), be16(4), bytes(1, 1, 0x11, 0))),
            scan,
            bytes(0xFF, 0xD9),
        )
        val s = PictureStrip.strip(crafted)
        // Adobe's segment is cut back to its 12 bytes; the rest goes.
        assertContentEquals(cat(bytes(0xFF, 0xD8), adobe, tables, scan, bytes(0xFF, 0xD9)), s.bytes)
        assertTrue(s.removed.other)
        // A table that doesn't fill its segment exactly: the picture can't be read.
        val badTable = cat(bytes(0xFF, 0xD8), segment(0xC4, cat(bytes(0), bytes(1), ByteArray(15), bytes(1), secret)), sof(), scan, bytes(0xFF, 0xD9))
        assertFailsWith<BadPicture> { PictureStrip.strip(badTable) }
    }

    @Test
    fun aHeightOfZeroIsTakenFromDnl() {
        val dnl = segment(0xDC, be16(2))
        val b = cat(bytes(0xFF, 0xD8), segment(0xDB, ByteArray(65)), sof(height = 0), dht(0), scan, dnl, bytes(0xFF, 0xD9))
        val s = PictureStrip.strip(b)
        assertEquals(2, s.height)
        assertContentEquals(b, s.bytes)
    }

    @Test
    fun aColourProfileInPiecesIsPutTogetherCleanedAndWrittenWhereItWas() {
        val half = iccPayload.size / 2
        fun piece(n: Int, of: Int, data: ByteArray) = segment(0xE2, cat(ascii("ICC_PROFILE\u0000"), bytes(n, of), data))
        val b = cat(
            bytes(0xFF, 0xD8),
            piece(2, 2, iccPayload.copyOfRange(half, iccPayload.size)),
            segment(0xFE, ascii("between")),
            piece(1, 2, iccPayload.copyOfRange(0, half)),
            tables, scan, bytes(0xFF, 0xD9),
        )
        assertContentEquals(cat(bytes(0xFF, 0xD8), cleanIccSegment, tables, scan, bytes(0xFF, 0xD9)), PictureStrip.clean(b).bytes)
        // A piece missing: the profile goes.
        val missing = cat(bytes(0xFF, 0xD8), piece(2, 2, iccPayload.copyOfRange(half, iccPayload.size)), tables, scan, bytes(0xFF, 0xD9))
        assertContentEquals(plainJpeg, PictureStrip.strip(missing).bytes)
    }

    // PNG.

    private fun chunk(type: String, data: ByteArray): ByteArray {
        val typed = cat(ascii(type), data)
        return cat(be32(data.size), typed, be32(crc32(typed)))
    }
    private fun badCrcChunk(type: String, data: ByteArray) = cat(be32(data.size), ascii(type), data, bytes(0xDE, 0xAD, 0xBE, 0xEF))
    private val pngSignature = bytes(0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)
    // 3 × 5, RGBA: five rows of a filter byte and 12 bytes.
    private val ihdr = chunk("IHDR", cat(be32(3), be32(5), bytes(8, 6, 0, 0, 0)))
    private val rows = ByteArray(5 * 13) { (it * 7).toByte() }
    private val idat = chunk("IDAT", zlibStored(rows))
    private val iend = chunk("IEND", ByteArray(0))
    private val phys = chunk("pHYs", ByteArray(9) { 1 })
    private val iccp = chunk("iCCP", cat(ascii("ICC Profile\u0000\u0000"), zlibStored(cleanIcc(iccPayload)!!)))

    @Test
    fun pngKeepsOnlyWhatDrawsThePicture() {
        val png = cat(
            pngSignature, ihdr,
            chunk("tEXt", ascii("Author\u0000Someone")),
            chunk("eXIf", tiff(orientation = 1)),
            chunk("tIME", ByteArray(7)),
            chunk("iCCP", cat(ascii("Someone's display\u0000\u0000"), zlibStored(iccPayload))),
            badCrcChunk("pHYs", ByteArray(9) { 1 }),
            chunk("iTXt", ascii("XML:com.adobe.xmp\u0000\u0000\u0000\u0000\u0000<x:xmpmeta/>")),
            chunk("prVt", ascii("unknown")),
            chunk("caBX", ascii("jumbc2pa")),
            idat,
            chunk("zTXt", ascii("Comment\u0000\u0000xx")),
            iend,
            ascii("after"),
        )
        val s = PictureStrip.strip(png)
        assertContentEquals(cat(pngSignature, ihdr, iccp, phys, idat, iend), s.bytes)
        assertEquals(3, s.width)
        assertEquals(5, s.height)
        assertEquals(1, s.orientation)
        assertEquals("location, camera details", s.removed.describe())
        assertEquals(emptyList(), PictureStrip.leftovers(s.bytes))
    }

    @Test
    fun pngChunksMustHaveTheirSizes() {
        val secret = ascii("SECRET")
        val png = cat(
            pngSignature, ihdr,
            chunk("pHYs", cat(ByteArray(9) { 1 }, secret)),
            chunk("bKGD", cat(bytes(0, 1, 0, 2, 0, 3), secret)),
            chunk("tRNS", bytes(0, 1)), // RGBA has no tRNS
            chunk("gAMA", be32(45455)),
            chunk("gAMA", be32(45455)),
            idat, iend,
        )
        assertContentEquals(cat(pngSignature, ihdr, chunk("gAMA", be32(45455)), idat, iend), PictureStrip.strip(png).bytes)
        assertFailsWith<BadPicture> { PictureStrip.strip(cat(pngSignature, chunk("IHDR", cat(be32(3), be32(5), bytes(8, 6, 0, 0, 0), secret)), idat, iend)) }
    }

    @Test
    fun pngImageDataMustBeOneWholeStreamOfTheRightSize() {
        val trailing = chunk("IDAT", cat(zlibStored(rows), ascii("SECRET")))
        val short = chunk("IDAT", zlibStored(rows.copyOf(rows.size - 1)))
        val split = zlibStored(rows)
        val inTwo = cat(chunk("IDAT", split.copyOf(10)), chunk("IDAT", split.copyOfRange(10, split.size)))
        assertFailsWith<BadPicture> { PictureStrip.strip(cat(pngSignature, ihdr, trailing, iend)) }
        assertFailsWith<BadPicture> { PictureStrip.strip(cat(pngSignature, ihdr, short, iend)) }
        assertTrue(PictureStrip.clean(cat(pngSignature, ihdr, inTwo, iend)).bytes.isNotEmpty())
        // Interlaced: a 3 × 5 picture's passes have 1, 0, 1, 2, 2, 3 and 6 pixels, in rows of 1, 1, 1, 2, 2 × 1, 3 × 1 and 2 × 3.
        val adam7 = chunk("IHDR", cat(be32(3), be32(5), bytes(8, 6, 0, 0, 1)))
        val passRows = 5 + 0 + 5 + 2 * 5 + 1 * 9 + 3 * 5 + 2 * 13
        assertTrue(PictureStrip.clean(cat(pngSignature, adam7, chunk("IDAT", zlibStored(ByteArray(passRows))), iend)).bytes.isNotEmpty())
        assertFailsWith<BadPicture> { PictureStrip.strip(cat(pngSignature, adam7, idat, iend)) }
    }

    @Test
    fun apngStaysAnimated() {
        fun fctl(seq: Int) = chunk("fcTL", cat(be32(seq), be32(3), be32(5), ByteArray(14)))
        val apng = cat(
            pngSignature, ihdr,
            chunk("acTL", cat(be32(2), be32(0))),
            fctl(0), idat,
            chunk("tEXt", ascii("Software\u0000Editor")),
            fctl(1), chunk("fdAT", cat(be32(2), zlibStored(rows))),
            iend,
        )
        val s = PictureStrip.strip(apng)
        assertEquals(2, s.frames)
        assertContentEquals(
            cat(pngSignature, ihdr, chunk("acTL", cat(be32(2), be32(0))), fctl(0), idat, fctl(1), chunk("fdAT", cat(be32(2), zlibStored(rows))), iend),
            s.bytes,
        )
        val badFrame = cat(pngSignature, ihdr, fctl(0), idat, fctl(1), chunk("fdAT", cat(be32(2), zlibStored(rows), ascii("x"))), iend)
        assertFailsWith<BadPicture> { PictureStrip.strip(badFrame) }
    }

    @Test
    fun aTurnedPngSaysSo() {
        val png = cat(pngSignature, ihdr, chunk("eXIf", tiff(orientation = 6)), idat, iend)
        assertEquals(6, PictureStrip.strip(png).orientation)
        assertEquals(6, PictureStrip.orientation(png))
    }

    // WebP.

    private fun riffChunk(type: String, data: ByteArray) = cat(ascii(type), le32(data.size), data, if (data.size % 2 == 1) bytes(0) else ByteArray(0))
    private fun riff(vararg chunks: ByteArray, after: ByteArray = ByteArray(0)): ByteArray {
        val body = cat(ascii("WEBP"), *chunks)
        return cat(ascii("RIFF"), le32(body.size), body, after)
    }
    private val anim = riffChunk("ANIM", ByteArray(6))
    private val vp8l = riffChunk("VP8L", cat(bytes(0x2F), ByteArray(9) { 3 }))
    private fun frame(n: Int, vararg extra: ByteArray) =
        riffChunk("ANMF", cat(ByteArray(15) { n.toByte() }, bytes(n and 3), riffChunk("VP8L", cat(bytes(0x2F), ByteArray(9) { n.toByte() })), *extra))
    private fun vp8x(flags: Int, reserved: Int = 0) = riffChunk("VP8X", cat(bytes(flags, reserved, 0, 0), le24(9), le24(19)))

    @Test
    fun animatedWebPLosesExifAndXmpAndItsFlags() {
        val webp = riff(
            vp8x(0x20 or 0x02 or 0x08 or 0x04 or 0x10, reserved = 7),
            riffChunk("ICCP", iccPayload),
            anim, frame(1, riffChunk("EXIF", tiff())), frame(2, riffChunk("XYZW", ascii("x"))),
            riffChunk("EXIF", cat(ascii("Exif\u0000\u0000"), tiff())),
            riffChunk("XMP ", ascii("<x:xmpmeta>secret</x:xmpmeta>")),
            riffChunk("XMP\u0000", ascii("secret")),
            riffChunk("C2PA", ascii("jumb")),
            after = ascii("after"),
        )
        val s = PictureStrip.strip(webp)
        assertContentEquals(riff(vp8x(0x20 or 0x02 or 0x10), riffChunk("ICCP", cleanIcc(iccPayload)!!), anim, frame(1), frame(2)), s.bytes)
        assertEquals(10, s.width)
        assertEquals(20, s.height)
        assertEquals(2, s.frames)
        assertEquals("location, camera details", s.removed.describe())
        // Browsers don't turn a WebP by its EXIF, so neither does Glorp.
        assertEquals(1, s.orientation)
        assertEquals(emptyList(), PictureStrip.leftovers(s.bytes))
    }

    @Test
    fun webPFramesWithoutAPictureAreRefused() {
        val empty = riffChunk("ANMF", cat(ByteArray(16), riffChunk("EXIF", tiff())))
        assertFailsWith<BadPicture> { PictureStrip.strip(riff(vp8x(0x02), anim, empty)) }
        assertFailsWith<BadPicture> { PictureStrip.strip(riff(riffChunk("VP8X", ByteArray(12)), vp8l)) }
    }

    @Test
    fun simpleWebPIsLeftAsItIs() {
        val vp8 = riffChunk("VP8 ", cat(bytes(0x10, 0x02, 0x00, 0x9D, 0x01, 0x2A), le16(640), le16(480), ByteArray(11) { 5 }))
        val webp = riff(vp8)
        val s = PictureStrip.strip(webp)
        assertContentEquals(webp, s.bytes)
        assertEquals(640, s.width)
        assertEquals(480, s.height)
        assertFalse(s.removed.any)
        // A profile without VP8X can't be announced: it goes.
        assertContentEquals(riff(vp8l), PictureStrip.strip(riff(riffChunk("ICCP", iccPayload), vp8l)).bytes)
    }

    // GIF.

    private val gifHead = cat(ascii("GIF89a"), le16(2), le16(2), bytes(0x80, 0, 0), ByteArray(6) { 9 })
    private val netscape = cat(bytes(0x21, 0xFF, 11), ascii("NETSCAPE2.0"), bytes(3, 1, 0, 0, 0))
    private fun gce(delay: Int) = bytes(0x21, 0xF9, 4, 0, delay, 0, 0, 0)
    private fun image(fill: Int) = cat(bytes(0x2C), le16(0), le16(0), le16(2), le16(2), bytes(0), bytes(2, 3, fill, fill, fill, 0))

    @Test
    fun gifLosesCommentsAndXmpAndStaysAnimated() {
        val gif = cat(
            gifHead, netscape,
            bytes(0x21, 0xFE, 5), ascii("hello"), bytes(0),
            bytes(0x21, 0xFF, 11), ascii("XMP DataXMP"), bytes(4), ascii("<x:>"), bytes(0),
            gce(10), image(1), gce(10), image(2),
            bytes(0x3B),
        )
        val s = PictureStrip.strip(gif)
        assertContentEquals(cat(gifHead, netscape, gce(10), image(1), gce(10), image(2), bytes(0x3B)), s.bytes)
        assertEquals(2, s.frames)
        assertEquals("hidden details", s.removed.describe())
        assertEquals(emptyList(), PictureStrip.leftovers(s.bytes))
    }

    @Test
    fun gifExtensionsAreRebuiltOrDropped() {
        val secret = cat(bytes(6), ascii("SECRET"))
        val gif = cat(
            gifHead,
            bytes(0x21, 0xFF, 11), ascii("NETSCAPE2.0"), bytes(3, 1, 5, 0), secret, bytes(0),
            bytes(0x21, 0xFF, 17), ascii("NETSCAPE2.0SECRET"), bytes(3, 1, 0, 0, 0),
            bytes(0x21, 0x01, 12), ByteArray(12), secret, bytes(0),
            bytes(0x21, 0x02), secret, bytes(0),
            bytes(0x21, 0xF9, 4, 0, 10, 0, 0), secret, bytes(0),
            image(1), bytes(0x3B),
        )
        val s = PictureStrip.strip(gif)
        assertContentEquals(cat(gifHead, bytes(0x21, 0xFF, 11), ascii("NETSCAPE2.0"), bytes(3, 1, 5, 0, 0), gce(10), image(1), bytes(0x3B)), s.bytes)
        assertTrue(s.removed.other)
    }

    // Checking.

    @Test
    fun theCheckFindsWhatWasLeft() {
        assertTrue("Exif" in PictureStrip.leftovers(jpeg()))
        // A short signature where the stripper keeps things (the palette): refused.
        val palette = cat(ascii("GIF89a"), le16(2), le16(2), bytes(0x80, 0, 0), ascii("8BIM"), ByteArray(2))
        assertFailsWith<BadPicture> { PictureStrip.clean(cat(palette, image(1), bytes(0x3B))) }
        // The same bytes inside the image data: chance, so fine.
        val inData = cat(bytes(0x2C), le16(0), le16(0), le16(2), le16(2), bytes(0), bytes(2, 4), ascii("8BIM"), bytes(0))
        assertTrue(PictureStrip.clean(cat(gifHead, inData, bytes(0x3B))).bytes.isNotEmpty())
        assertTrue(PictureStrip.clean(jpeg()).bytes.isNotEmpty())
    }

    @Test
    fun damagedPicturesAreRefused() {
        val good = jpeg()
        val broken = listOf(
            good.copyOf(40),
            cat(bytes(0xFF, 0xD8), tables, segment(0xDA, bytes(1, 1, 0, 0, 63, 0)), bytes(1, 2, 3)),
            cat(bytes(0xFF, 0xD8), bytes(0xFF, 0xE1, 0x7F, 0xFF), ascii("Exif")),
            cat(bytes(0xFF, 0xD8), tables, bytes(0xFF, 0xD9)),
            bytes(0xFF, 0xD8, 0xFF, 0xD9),
            cat(pngSignature, ihdr, cat(be32(1000), ascii("IDAT"), ByteArray(4))),
            cat(pngSignature, ihdr, idat),
            cat(pngSignature, chunk("tEXt", ascii("x")), ihdr, idat, iend),
            cat(pngSignature.copyOf(7), bytes(0), ihdr, idat, iend),
            cat(ascii("RIFF"), le32(1000), ascii("WEBP"), riffChunk("ICCP", ascii("x"))),
            riff(riffChunk("ICCP", ascii("only a profile"))),
            cat(gifHead, image(1)),
            cat(gifHead, bytes(0x99)),
            ascii("not a picture at all"),
        )
        for ((n, b) in broken.withIndex()) assertFailsWith<BadPicture>("case $n") { PictureStrip.strip(b) }
    }

    // Getting a picture ready.

    @Test
    fun aTurnedJpegIsMadeUprightThenStripped() {
        val upright = cat(bytes(0xFF, 0xD8), segment(0xE0, cat(ascii("JFIF\u0000"), ByteArray(9))), tables, scan, bytes(0xFF, 0xD9))
        var asked = 0
        val prepared = preparePicture(jpeg(orientation = 6), upright = { _, o -> asked = o; upright }, convert = { null })
        assertEquals(6, asked)
        assertEquals("Removed: location, camera details", prepared.removedLine)
        assertContentEquals(plainJpeg, prepared.picture.bytes)
        assertEquals("4×2 JPEG", prepared.sizeLine.substringBefore(","))
    }

    @Test
    fun aTurnedPngIsMadeUprightAsAPng() {
        val turned = cat(pngSignature, ihdr, chunk("eXIf", tiff(orientation = 8)), idat, iend)
        val upright = cat(pngSignature, ihdr, idat, iend)
        var asked = 0
        val prepared = preparePicture(turned, upright = { _, o -> asked = o; upright }, convert = { null })
        assertEquals(8, asked)
        assertEquals(PictureFormat.Png, prepared.picture.format)
        // Turned into another kind: refused.
        assertFailsWith<BadPicture> { preparePicture(turned, upright = { _, _ -> plainJpeg }, convert = { null }) }
    }

    @Test
    fun anUprightJpegIsNotReencoded() {
        val prepared = preparePicture(jpeg(orientation = 1), upright = { _, _ -> error("not wanted") }, convert = { null })
        assertEquals("Removed: location, camera details", prepared.removedLine)
    }

    @Test
    fun otherKindsAreConvertedOrRefused() {
        val heic = cat(bytes(0, 0, 0, 0x18), ascii("ftypheic"), ByteArray(20))
        assertTrue(preparePicture(heic, upright = { _, _ -> null }, convert = { plainJpeg }).converted)
        assertFailsWith<BadPicture> { preparePicture(heic, upright = { _, _ -> null }, convert = { null }) }
        assertFailsWith<BadPicture> { preparePicture(heic, upright = { _, _ -> null }, convert = { ascii("still not a picture") }) }
        // Can't be turned upright: not uploaded sideways with its EXIF gone.
        assertFailsWith<BadPicture> { preparePicture(jpeg(orientation = 6), upright = { _, _ -> null }, convert = { null }) }
    }

    @Test
    fun plainPicturesSayNothingWasFound() {
        assertEquals("No hidden details found", preparePicture(plainJpeg, upright = { _, _ -> null }, convert = { null }).removedLine)
    }

    // Zlib.

    @Test
    fun storedZlibInflatesBackAndCrcIsPngs() {
        val data = ByteArray(200_000) { (it % 251).toByte() }
        val z = zlibStored(data)
        val back = assertNotNull(inflateZlib(z, intArrayOf(0, z.size), Long.MAX_VALUE, keep = true))
        assertContentEquals(data, back.bytes)
        assertNull(inflateZlib(z, intArrayOf(0, z.size), 1000, keep = false))
        assertNull(inflateZlib(cat(z, bytes(1)), intArrayOf(0, z.size + 1), Long.MAX_VALUE, keep = false))
        assertNull(inflateZlib(z, intArrayOf(0, z.size - 1), Long.MAX_VALUE, keep = false))
        assertEquals(0xAE426082.toInt(), crc32(ascii("IEND")))
    }
}
