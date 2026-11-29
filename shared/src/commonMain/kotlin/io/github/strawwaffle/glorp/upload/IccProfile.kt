package io.github.strawwaffle.glorp.upload

/**
 * Cleans an ICC colour profile: what's kept is only what turns the
 * picture's numbers into colours. A profile can name the display or camera
 * it was made for (a Mac's display profile carries the panel's make, model
 * and measurements), when and by what it was made, and free text; all of
 * that goes. The profile is rebuilt rather than edited, so nothing that sat
 * between its tags survives:
 *
 * - the header, with everything but its version, class, colour spaces,
 *   rendering intent and illuminant zeroed;
 * - the colour tags (white and black point, primaries, tone curves,
 *   chromatic adaptation, chromaticities, and the lookup tables of CMYK
 *   profiles), each only in a type that suits it and at its exact size;
 * - a new description, "Colour profile".
 *
 * Null when the profile can't be read; it is then dropped.
 */
internal fun cleanIcc(p: ByteArray): ByteArray? {
    if (p.size < 132 || p.be32(0) != p.size.toLong() || p.ascii(36, 4) != "acsp") return null
    val major = p.u8(8)
    if (major !in 2..4) return null
    val count = p.be32(128)
    if (count > 1000 || 132 + 12 * count > p.size) return null
    class Tag(val sig: String, val offset: Int, val size: Int)
    val kept = mutableListOf<Tag>()
    val seen = HashSet<String>()
    for (k in 0 until count.toInt()) {
        val at = 132 + 12 * k
        val sig = p.ascii(at, 4)
        val offset = p.be32(at + 4)
        val size = p.be32(at + 8)
        if (offset < 132 + 12 * count || size < 8 || offset + size > p.size) return null
        if (!seen.add(sig)) continue
        val allowed = ICC_TAG_TYPES[sig] ?: continue
        val type = p.ascii(offset.toInt(), 4)
        if (type !in allowed || !iccTagFits(p, offset.toInt(), size.toInt(), type)) continue
        kept += Tag(sig, offset.toInt(), size.toInt())
    }
    val desc = if (major >= 4) iccMluc(ICC_DESCRIPTION) else iccTextDescription(ICC_DESCRIPTION)
    // The new tag table, then each tag's data once (tags that shared data still do).
    val tableEnd = 132 + 12 * (kept.size + 1)
    val out = Bytes(tableEnd + kept.sumOf { it.size + 3 } + desc.size + 3)
    out.add(p, 0, 128)
    for (range in ICC_HEADER_ZEROED) for (i in range) out.set(i, 0)
    if (p.be32(64) > 3) for (i in 64..67) out.set(i, 0)
    out.addBe32((kept.size + 1).toLong())
    repeat(kept.size + 1) { out.addBe32(0); out.addBe32(0); out.addBe32(0) }
    val placed = HashMap<Long, Int>()
    fun place(entry: Int, sig: String, offset: Int, size: Int, data: () -> Unit) {
        val key = (offset.toLong() shl 32) or size.toLong()
        val at = placed[key] ?: run {
            while (out.size % 4 != 0) out.add(0)
            val start = out.size
            data()
            placed[key] = start
            start
        }
        val e = 132 + 12 * entry
        for ((k, c) in sig.withIndex()) out.set(e + k, c.code)
        out.setBe32(e + 4, at.toLong())
        out.setBe32(e + 8, size.toLong())
    }
    for ((n, t) in kept.withIndex()) place(n, t.sig, t.offset, t.size) {
        val start = out.size
        out.add(p, t.offset, t.offset + t.size)
        // The reserved bytes of the tag's type, zeroed.
        for (i in 4..7) out.set(start + i, 0)
        when (p.ascii(t.offset, 4)) {
            "para" -> { out.set(start + 10, 0); out.set(start + 11, 0) }
            "mft1", "mft2" -> out.set(start + 11, 0)
        }
    }
    place(kept.size, "desc", -1, desc.size) { out.add(desc, 0, desc.size) }
    while (out.size % 4 != 0) out.add(0)
    out.setBe32(0, out.size.toLong())
    return out.toByteArray()
}

private const val ICC_DESCRIPTION = "Colour profile"

/**
 * Zeroed in the header: preferred CMM, date, platform, flags, device
 * manufacturer and model, attributes, creator, profile ID, reserved bytes,
 * and the version's unused bytes.
 */
private val ICC_HEADER_ZEROED = listOf(4..7, 10..11, 24..35, 40..63, 80..127)

private val XYZ = setOf("XYZ ")
private val CURVE = setOf("curv", "para")
private val LUT = setOf("mft1", "mft2", "mAB ", "mBA ")

/** The tags kept, and the types each may have. */
private val ICC_TAG_TYPES = mapOf(
    "wtpt" to XYZ, "bkpt" to XYZ, "rXYZ" to XYZ, "gXYZ" to XYZ, "bXYZ" to XYZ,
    "rTRC" to CURVE, "gTRC" to CURVE, "bTRC" to CURVE, "kTRC" to CURVE,
    "chad" to setOf("sf32"), "chrm" to setOf("chrm"),
    "A2B0" to LUT, "A2B1" to LUT, "A2B2" to LUT, "B2A0" to LUT, "B2A1" to LUT, "B2A2" to LUT, "gamt" to LUT,
)

/** Whether a tag of [type] at [at] is exactly [size] bytes long, where its type says how long it is. */
private fun iccTagFits(p: ByteArray, at: Int, size: Int, type: String): Boolean {
    return when (type) {
        "XYZ " -> size > 8 && (size - 8) % 12 == 0
        "sf32" -> size > 8 && (size - 8) % 4 == 0
        "curv" -> size >= 12 && size.toLong() == 12 + 2 * p.be32(at + 8)
        "para" -> {
            if (size < 12) return false
            val params = when (p.be16(at + 8)) { 0 -> 1; 1 -> 3; 2 -> 4; 3 -> 5; 4 -> 7; else -> return false }
            size == 12 + 4 * params
        }
        "chrm" -> size >= 12 && size.toLong() == 12 + 8L * p.be16(at + 8)
        "mft1", "mft2" -> {
            if (size < 48) return false
            val inputs = p.u8(at + 8)
            val outputs = p.u8(at + 9)
            val grid = p.u8(at + 10)
            if (inputs !in 1..15 || outputs !in 1..15) return false
            var points = 1L
            repeat(inputs) { points *= grid; if (points > 1L shl 30) return false }
            val expected = if (type == "mft1") {
                48 + 256L * inputs + points * outputs + 256L * outputs
            } else {
                if (size < 52) return false
                val inEntries = p.be16(at + 48)
                val outEntries = p.be16(at + 50)
                if (inEntries !in 2..4096 || outEntries !in 2..4096) return false
                52 + 2L * inputs * inEntries + 2L * points * outputs + 2L * outputs * outEntries
            }
            size.toLong() == expected
        }
        "mAB ", "mBA " -> size >= 32
        else -> false
    }
}

/** A version 2 description (textDescriptionType): ASCII only, the Unicode and Mac parts empty. */
private fun iccTextDescription(text: String): ByteArray {
    val ascii = text.encodeToByteArray()
    val out = Bytes(12 + ascii.size + 1 + 8 + 3 + 67)
    out.add('d'.code, 'e'.code, 's'.code, 'c'.code, 0, 0, 0, 0)
    out.addBe32((ascii.size + 1).toLong())
    out.add(ascii, 0, ascii.size)
    out.add(0)
    out.addBe32(0) // Unicode language
    out.addBe32(0) // Unicode count
    out.add(0, 0, 0) // ScriptCode code and count
    out.add(ByteArray(67), 0, 67)
    return out.toByteArray()
}

/** A version 4 description (multiLocalizedUnicodeType), in English. */
private fun iccMluc(text: String): ByteArray {
    val out = Bytes(28 + 2 * text.length)
    out.add('m'.code, 'l'.code, 'u'.code, 'c'.code, 0, 0, 0, 0)
    out.addBe32(1)
    out.addBe32(12)
    out.add('e'.code, 'n'.code, 'U'.code, 'S'.code)
    out.addBe32(2L * text.length)
    out.addBe32(28)
    for (c in text) out.add(c.code shr 8, c.code and 0xFF)
    return out.toByteArray()
}
