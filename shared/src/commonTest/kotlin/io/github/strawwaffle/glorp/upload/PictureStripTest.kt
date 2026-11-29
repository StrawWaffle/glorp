package io.github.strawwaffle.glorp.upload

import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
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

    private fun segment(marker: Int, payload: ByteArray) = cat(bytes(0xFF, marker), be16(payload.size + 2), payload)

    /** A little-endian TIFF block: orientation, make, model and a GPS directory, as phones write. */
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
            // One entry: GPSLatitudeRef "N".
            extra += cat(le16(1), entry(0x0001, 2, 2, bytes('N'.code, 0, 0, 0)), le32(0))
        }
        return cat(ascii("II"), le16(42), le32(8), le16(count), *entries.toTypedArray(), le32(0), *extra.toTypedArray())
    }

    private val jpegScan = bytes(0x12, 0x34, 0xFF, 0x00, 0x56, 0xFF, 0xD0, 0x78, 0x9A)
    private val icc = segment(0xE2, cat(ascii("ICC_PROFILE\u0000"), bytes(1, 1), ascii("colour profile")))
    private val adobe = segment(0xEE, cat(ascii("Adobe"), bytes(0, 100, 0, 0, 0, 0, 1)))
    private val tables = cat(
        segment(0xDB, ByteArray(65) { it.toByte() }),
        segment(0xC0, cat(bytes(8), be16(2), be16(4), bytes(1, 1, 0x11, 0))),
        segment(0xC4, ByteArray(20) { 1 }),
    )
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

    // JPEG.

    @Test
    fun jpegLosesItsMetadataAndKeepsItsPicture() {
        val s = PictureStrip.strip(jpeg())
        assertEquals(PictureFormat.Jpeg, s.format)
        assertEquals(4, s.width)
        assertEquals(2, s.height)
        assertContentEquals(cat(bytes(0xFF, 0xD8), icc, adobe, tables, scan, bytes(0xFF, 0xD9)), s.bytes)
        assertEquals(Removed(location = true, camera = true, other = true), s.removed)
        assertEquals("location, camera details", s.removed.describe())
        assertEquals(emptyList(), PictureStrip.leftovers(s.bytes))
    }

    @Test
    fun jpegOrientationIsRead() {
        assertEquals(6, PictureStrip.orientation(jpeg(orientation = 6)))
        assertEquals(3, PictureStrip.orientation(jpeg(orientation = 3)))
        assertEquals(1, PictureStrip.orientation(PictureStrip.strip(jpeg()).bytes))
    }

    @Test
    fun jpegScansBetweenProgressivePassesAreKeptAndCommentsGo() {
        val second = cat(segment(0xC4, ByteArray(8) { 2 }), segment(0xDA, bytes(1, 1, 0, 1, 5, 0)), bytes(0x44, 0xFF, 0x00, 0x55))
        val progressive = cat(bytes(0xFF, 0xD8), tables, scan, segment(0xFE, ascii("between")), second, bytes(0xFF, 0xD9))
        val s = PictureStrip.strip(progressive)
        assertContentEquals(cat(bytes(0xFF, 0xD8), tables, scan, second, bytes(0xFF, 0xD9)), s.bytes)
        assertEquals("hidden details", s.removed.describe())
    }

    @Test
    fun plainJpegHasNothingToRemove() {
        val plain = cat(bytes(0xFF, 0xD8), tables, scan, bytes(0xFF, 0xD9))
        val s = PictureStrip.strip(plain)
        assertContentEquals(plain, s.bytes)
        assertFalse(s.removed.any)
        assertNull(s.removed.describe())
    }

    @Test
    fun onlyTheLocationIsNamedWhenThereIsNoCamera() {
        assertEquals("location", PictureStrip.strip(jpeg(camera = false)).removed.describe())
        assertEquals("camera details", PictureStrip.strip(jpeg(gps = false)).removed.describe())
    }

    // PNG.

    private fun chunk(type: String, data: ByteArray) = cat(be32(data.size), ascii(type), data, bytes(0xDE, 0xAD, 0xBE, 0xEF))
    private val pngSignature = bytes(0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)
    private val ihdr = chunk("IHDR", cat(be32(3), be32(5), bytes(8, 6, 0, 0, 0)))
    private val iccp = chunk("iCCP", cat(ascii("sRGB\u0000"), bytes(0, 1, 2, 3)))
    private val phys = chunk("pHYs", ByteArray(9) { 1 })
    private val idat = chunk("IDAT", ByteArray(30) { (it * 7).toByte() })
    private val iend = chunk("IEND", ByteArray(0))

    @Test
    fun pngKeepsOnlyWhatDrawsThePicture() {
        val png = cat(
            pngSignature, ihdr,
            chunk("tEXt", ascii("Author\u0000Someone")),
            chunk("eXIf", tiff()),
            chunk("tIME", ByteArray(7)),
            iccp, phys,
            chunk("iTXt", ascii("XML:com.adobe.xmp\u0000\u0000\u0000\u0000\u0000<x:xmpmeta/>")),
            chunk("prVt", ascii("unknown")),
            idat,
            chunk("zTXt", ascii("Comment\u0000\u0000xx")),
            iend,
        )
        val s = PictureStrip.strip(png)
        assertContentEquals(cat(pngSignature, ihdr, iccp, phys, idat, iend), s.bytes)
        assertEquals(3, s.width)
        assertEquals(5, s.height)
        assertEquals("location, camera details", s.removed.describe())
        assertEquals(emptyList(), PictureStrip.leftovers(s.bytes))
    }

    @Test
    fun apngStaysAnimated() {
        val apng = cat(
            pngSignature, ihdr,
            chunk("acTL", cat(be32(2), be32(0))),
            chunk("fcTL", ByteArray(26) { 1 }), idat,
            chunk("tEXt", ascii("Software\u0000Editor")),
            chunk("fcTL", ByteArray(26) { 2 }), chunk("fdAT", ByteArray(12) { 3 }),
            iend,
        )
        val s = PictureStrip.strip(apng)
        assertEquals(2, s.frames)
        assertContentEquals(
            cat(pngSignature, ihdr, chunk("acTL", cat(be32(2), be32(0))), chunk("fcTL", ByteArray(26) { 1 }), idat,
                chunk("fcTL", ByteArray(26) { 2 }), chunk("fdAT", ByteArray(12) { 3 }), iend),
            s.bytes,
        )
    }

    // WebP.

    private fun riffChunk(type: String, data: ByteArray) = cat(ascii(type), le32(data.size), data, if (data.size % 2 == 1) bytes(0) else ByteArray(0))
    private fun riff(vararg chunks: ByteArray): ByteArray {
        val body = cat(ascii("WEBP"), *chunks)
        return cat(ascii("RIFF"), le32(body.size), body)
    }
    private val anim = riffChunk("ANIM", ByteArray(6))
    private fun frame(n: Int) = riffChunk("ANMF", cat(ByteArray(16) { n.toByte() }, riffChunk("VP8L", cat(bytes(0x2F), ByteArray(9) { n.toByte() }))))

    @Test
    fun animatedWebPLosesExifAndXmpAndItsFlags() {
        val vp8x = { flags: Int -> riffChunk("VP8X", cat(bytes(flags, 0, 0, 0), le24(9), le24(19))) }
        val webp = riff(
            vp8x(0x02 or 0x08 or 0x04 or 0x10),
            riffChunk("ICCP", ascii("profile")),
            anim, frame(1), frame(2),
            riffChunk("EXIF", cat(ascii("Exif\u0000\u0000"), tiff())),
            riffChunk("XMP ", ascii("<x:xmpmeta>secret</x:xmpmeta>")),
        )
        val s = PictureStrip.strip(webp)
        assertContentEquals(riff(vp8x(0x02 or 0x10), riffChunk("ICCP", ascii("profile")), anim, frame(1), frame(2)), s.bytes)
        assertEquals(10, s.width)
        assertEquals(20, s.height)
        assertEquals(2, s.frames)
        assertEquals("location, camera details", s.removed.describe())
        assertEquals(emptyList(), PictureStrip.leftovers(s.bytes))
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

    // Checking.

    @Test
    fun theCheckFindsWhatWasLeft() {
        assertTrue("Exif" in PictureStrip.leftovers(jpeg()))
        // EXIF hidden where the stripper keeps things (an ICC segment): clean refuses it.
        val sneaky = cat(
            bytes(0xFF, 0xD8),
            segment(0xE2, cat(ascii("ICC_PROFILE\u0000"), bytes(1, 1), ascii("Exif\u0000\u0000"), tiff())),
            tables, scan, bytes(0xFF, 0xD9),
        )
        assertFailsWith<BadPicture> { PictureStrip.clean(sneaky) }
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
            cat(pngSignature, ihdr, cat(be32(1000), ascii("IDAT"), ByteArray(4))),
            cat(pngSignature, ihdr, idat),
            cat(pngSignature, chunk("tEXt", ascii("x")), ihdr, idat, iend),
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
        assertContentEquals(cat(bytes(0xFF, 0xD8), tables, scan, bytes(0xFF, 0xD9)), prepared.picture.bytes)
        assertEquals("4×2 JPEG, 120 bytes".substringBefore(","), prepared.sizeLine.substringBefore(","))
    }

    @Test
    fun anUprightJpegIsNotReencoded() {
        val prepared = preparePicture(jpeg(orientation = 1), upright = { _, _ -> error("not wanted") }, convert = { null })
        assertEquals("Removed: location, camera details", prepared.removedLine)
    }

    @Test
    fun otherKindsAreConvertedOrRefused() {
        val plain = cat(bytes(0xFF, 0xD8), tables, scan, bytes(0xFF, 0xD9))
        val heic = cat(bytes(0, 0, 0, 0x18), ascii("ftypheic"), ByteArray(20))
        assertTrue(preparePicture(heic, upright = { _, _ -> null }, convert = { plain }).converted)
        assertFailsWith<BadPicture> { preparePicture(heic, upright = { _, _ -> null }, convert = { null }) }
        assertFailsWith<BadPicture> { preparePicture(heic, upright = { _, _ -> null }, convert = { ascii("still not a picture") }) }
        // Can't be turned upright: not uploaded sideways with its EXIF gone.
        assertFailsWith<BadPicture> { preparePicture(jpeg(orientation = 6), upright = { _, _ -> null }, convert = { null }) }
    }

    @Test
    fun plainPicturesSayNothingWasFound() {
        val plain = cat(bytes(0xFF, 0xD8), tables, scan, bytes(0xFF, 0xD9))
        assertEquals("No hidden details found", preparePicture(plain, upright = { _, _ -> null }, convert = { null }).removedLine)
    }
}
