package io.github.strawwaffle.glorp.grayjay

import okio.ByteString.Companion.decodeBase64
import okio.ByteString.Companion.toByteString
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * The signature check on every platform: run on the JVM here and on the iOS
 * simulator (`:grayjay:iosSimulatorArm64Test`), where it goes through
 * Security.framework. The fixture is a key of our own made with openssl
 * (`openssl dgst -sha512 -sign`), never a FUTO plugin.
 */
class SignatureCommonTest {
    private fun bytes(base64: String) = base64.decodeBase64()!!.toByteArray()

    @Test
    fun readsFutosKeyAsRsa() {
        val key = assertNotNull(rsaPublicKeyOfSpki(bytes(FUTO_PUBLIC_KEY)))
        // SEQUENCE (long form, 0x010A long) { INTEGER 257 bytes (a leading 0 and 2048 bits), INTEGER 65537 }
        assertEquals(0x30, key[0].toInt() and 0xFF)
        assertEquals(270, key.size)
        assertEquals("02820101", key.copyOfRange(4, 8).toByteString().hex())
        assertEquals("0203010001", key.copyOfRange(key.size - 5, key.size).toByteString().hex())
        // The SPKI is the algorithm's header and a BIT STRING around exactly this.
        val spki = bytes(FUTO_PUBLIC_KEY)
        assertContentEquals(key, spki.copyOfRange(spki.size - key.size, spki.size))
    }

    @Test
    fun refusesKeysThatArentRsa() {
        assertNull(rsaPublicKeyOfSpki(bytes(Fixture.EC_P256_KEY)))
    }

    @Test
    fun refusesBrokenDer() {
        val spki = bytes(FUTO_PUBLIC_KEY)
        assertNull(rsaPublicKeyOfSpki(ByteArray(0)))
        assertNull(rsaPublicKeyOfSpki(spki.copyOf(spki.size - 1)), "cut short")
        assertNull(rsaPublicKeyOfSpki(spki + 0), "a byte left over")
        // rsaEncryption's last arc changed to 11 (sha256WithRSAEncryption, not a key's algorithm).
        val otherOid = spki.copyOf().also { check(it[16] == 1.toByte()); it[16] = 11 }
        assertNull(rsaPublicKeyOfSpki(otherOid), "another algorithm")
        // The BIT STRING's unused-bits byte must be 0.
        val unused = spki.copyOf().also { check(it[23] == 0.toByte()); it[23] = 1 }
        assertNull(rsaPublicKeyOfSpki(unused), "unused bits")
        // The outer length in BER's indefinite form.
        val indefinite = spki.copyOf().also { it[1] = 0x80.toByte() }
        assertNull(rsaPublicKeyOfSpki(indefinite), "indefinite length")
    }

    @Test
    fun acceptsTheSignedText() {
        assertTrue(pluginSignaturesChecked)
        assertTrue(verifySha512Rsa(Fixture.TEXT.encodeToByteArray(), Fixture.SIGNATURE, Fixture.KEY))
    }

    @Test
    fun refusesChangedTextAnotherKeyAndGarbage() {
        assertFalse(verifySha512Rsa((Fixture.TEXT + " ").encodeToByteArray(), Fixture.SIGNATURE, Fixture.KEY))
        assertFalse(verifySha512Rsa(Fixture.TEXT.replace("\r\n", "\n").encodeToByteArray(), Fixture.SIGNATURE, Fixture.KEY))
        assertFalse(verifySha512Rsa(Fixture.TEXT.encodeToByteArray(), Fixture.SIGNATURE, Fixture.OTHER_KEY))
        assertFalse(verifySha512Rsa(Fixture.TEXT.encodeToByteArray(), Fixture.SIGNATURE, FUTO_PUBLIC_KEY))
        assertFalse(verifySha512Rsa(Fixture.TEXT.encodeToByteArray(), Fixture.SIGNATURE, Fixture.EC_P256_KEY))
        assertFalse(verifySha512Rsa(Fixture.TEXT.encodeToByteArray(), "not base64 at all!", Fixture.KEY))
        assertFalse(verifySha512Rsa(Fixture.TEXT.encodeToByteArray(), Fixture.SIGNATURE, "AAAA"))
        val flipped = bytes(Fixture.SIGNATURE).also { it[10] = (it[10].toInt() xor 1).toByte() }.toByteString().base64()
        assertFalse(verifySha512Rsa(Fixture.TEXT.encodeToByteArray(), flipped, Fixture.KEY))
    }

    @Test
    fun verifiesAConfigAsTheAppDoes() {
        val config = """{"scriptSignature":"${Fixture.SIGNATURE}","scriptPublicKey":"${Fixture.KEY}"}"""
        assertTrue(verifyScript(config, Fixture.TEXT, trustedKey = Fixture.KEY))
        // Signed correctly, but not by FUTO.
        assertFalse(verifyScript(config, Fixture.TEXT))
    }
}

private object Fixture {
    /** CRLF and non-ASCII text, as FUTO's scripts have. */
    const val TEXT = "const URL_BASE = \"https://www.youtube.com\";\r\nconst t = \"Ünïcödé — ✓\";\r\n"

    const val KEY =
        "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAu5LNRe8hNKNAJNnknXws84ntB536KHX4qpMP+il+b1dyHg5Ui0pJvxOjWZ4PIReQI7oPhwyUFxkY" +
            "bKn6AVT50UeruL8eQZrJtOn/1rXBB+BlsBY1V6wzXwy+QzPReCAPIGv4wNG8879L3JAkQnOpzKkGPZtQSzhxNOsPPY45HGEJvLZZEijH6N615vClJBHgByLQ" +
            "ulviA5mfFFrV51yXimSmXmx/3TtJQ2+OBTPr8I/FCrEHGrQq5sce+Wh53c4r21w0xJA3OERbd6dEka8qQwsJ6v6YRBJ1S9Zq6Yys85ofFLA2+kCDABNWLeq2" +
            "s8CgEbavlgKZkbPSxAeD6TTa1QIDAQAB"

    /** `openssl dgst -sha512 -sign` of [TEXT]'s UTF-8 bytes with [KEY]'s private half (thrown away). */
    const val SIGNATURE =
        "E4ZG5uKdMSHMAENYfIlZMgJis9uALxEMrFatLUK70PMfk818MCpMsV4eN+X3g+vs0NOtmOFWHS1RWASMlV7sQAzfxljFeZYQvRmzyXjXoBG4mTXlGcxSJP6J" +
            "jUH9SugA9PwBMlPFNIiGygKS7b7nzP2vQdVq5RlCjKQeHUCoB5HsgR+dOPKthAi/V81d+LUTwpunyDiRYsPx8hKesTYX186n3lilOXLiYmjpWgObEm7zBPgE" +
            "BU+bysm43wIuYHkiN/M8J1+BOmUzhGmhv6TAkMKpFvwwtF6eU1bByrW+GCngC5Wn4pYkLGVyEOQA5XjlJHf6EJh+thdfA9nb2LHQeA=="

    const val OTHER_KEY =
        "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAshN7xVo6fg13DycTlSs59gxV7n/LTAG8bTr4p84iFPYtPGair2gj4esiSEZ0HHjEgmLWVWMxfHya" +
            "KU9pyMgHwV0UhtCEXmkLqkzilmM/QRg58qc6r5+SbKUKr2GSLo8C9KMG1TMc+HRNqIBT2L8G75PC+kv4i27HvnlGy3i3IZd3i/cuZwHairMmR8+OAZYEPxZL" +
            "ifLX4WMWiczmO/yYBWLFTbwnivToeAb3g8FZyzgM8hKmSkYYa1xTAkk7CIdx2omYbuP92jpy2phxyuIbVkwmFDoImCQd+A4O6DpSEXKJJBeJjUSarign+wEP" +
            "HsviWIPchPv2J4xR2upVIhQ0LQIDAQAB"

    const val EC_P256_KEY =
        "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEKhDga0z+6vJEwL5mntNL0AxIpf6zMS20uWehRZ8u1S9ZoScZgG7Xkt7nPlRrhTgKG0hwqycfZKvaoOVT4Ygo0g=="
}
