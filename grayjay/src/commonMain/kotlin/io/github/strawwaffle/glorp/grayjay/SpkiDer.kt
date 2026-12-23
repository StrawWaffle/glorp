package io.github.strawwaffle.glorp.grayjay

/**
 * The PKCS#1 `RSAPublicKey` inside an X.509 `SubjectPublicKeyInfo` (DER), as
 * Security.framework's `SecKeyCreateWithData` wants an RSA key:
 *
 * ```
 * SubjectPublicKeyInfo ::= SEQUENCE {
 *     algorithm        SEQUENCE { OBJECT IDENTIFIER rsaEncryption, NULL (optional) },
 *     subjectPublicKey BIT STRING (no unused bits) holding
 *         RSAPublicKey ::= SEQUENCE { modulus INTEGER, publicExponent INTEGER } }
 * ```
 *
 * Read as DER, not cut at a fixed offset: null for anything else, another
 * algorithm (EC, DSA), parameters other than NULL, lengths that don't add up,
 * or bytes left over.
 */
internal fun rsaPublicKeyOfSpki(spki: ByteArray): ByteArray? {
    val top = Der(spki)
    val info = top.read(TAG_SEQUENCE) ?: return null
    if (!top.atEnd) return null

    val algorithm = info.read(TAG_SEQUENCE) ?: return null
    val oid = algorithm.read(TAG_OID) ?: return null
    if (!oid.rest().contentEquals(RSA_ENCRYPTION)) return null
    if (!algorithm.atEnd) {
        val params = algorithm.read(TAG_NULL) ?: return null
        if (!params.atEnd || !algorithm.atEnd) return null
    }

    val bits = info.read(TAG_BIT_STRING)?.rest() ?: return null
    if (!info.atEnd) return null
    if (bits.isEmpty() || bits[0] != 0.toByte()) return null
    val key = bits.copyOfRange(1, bits.size)

    // The key itself must be two positive integers and nothing more.
    val outer = Der(key)
    val rsa = outer.read(TAG_SEQUENCE) ?: return null
    if (!outer.atEnd) return null
    val modulus = rsa.read(TAG_INTEGER)?.rest() ?: return null
    val exponent = rsa.read(TAG_INTEGER)?.rest() ?: return null
    if (!rsa.atEnd) return null
    if (!positive(modulus) || !positive(exponent)) return null
    return key
}

/** A DER INTEGER's content is a positive number: not empty, no sign bit, no needless leading zero. */
private fun positive(n: ByteArray): Boolean = when {
    n.isEmpty() -> false
    n[0].toInt() and 0x80 != 0 -> false
    n.size > 1 && n[0] == 0.toByte() && n[1].toInt() and 0x80 == 0 -> false
    else -> n.any { it != 0.toByte() }
}

private const val TAG_INTEGER = 0x02
private const val TAG_BIT_STRING = 0x03
private const val TAG_NULL = 0x05
private const val TAG_OID = 0x06
private const val TAG_SEQUENCE = 0x30

/** 1.2.840.113549.1.1.1, rsaEncryption, as DER content bytes. */
private val RSA_ENCRYPTION = byteArrayOf(0x2A, 0x86.toByte(), 0x48, 0x86.toByte(), 0xF7.toByte(), 0x0D, 0x01, 0x01, 0x01)

/** Reads DER elements from [bytes] between [from] and [to]: single-byte tags, definite lengths only. */
private class Der(private val bytes: ByteArray, private var from: Int = 0, private val to: Int = bytes.size) {
    val atEnd: Boolean get() = from == to

    /** The next element if its tag is [tag], as a reader over its content; null on any other tag or a bad length. */
    fun read(tag: Int): Der? {
        if (to - from < 2) return null
        if (bytes[from].toInt() and 0xFF != tag) return null
        var at = from + 1
        val first = bytes[at++].toInt() and 0xFF
        val length: Int = when {
            first < 0x80 -> first
            // 0x80 is BER's indefinite length, which DER doesn't allow; more than 3 bytes is far past any key.
            first == 0x80 || first > 0x83 -> return null
            else -> {
                val count = first and 0x7F
                if (to - at < count) return null
                var n = 0
                repeat(count) { n = (n shl 8) or (bytes[at++].toInt() and 0xFF) }
                // DER uses the short form below 128, and no leading zero bytes.
                if (n < 0x80 || (count > 1 && bytes[at - count] == 0.toByte())) return null
                n
            }
        }
        if (length > to - at) return null
        from = at + length
        return Der(bytes, at, at + length)
    }

    /** What's left, as bytes. */
    fun rest(): ByteArray = bytes.copyOfRange(from, to)
}
