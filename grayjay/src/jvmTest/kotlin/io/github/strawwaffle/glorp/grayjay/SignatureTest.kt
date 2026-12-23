package io.github.strawwaffle.glorp.grayjay

import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import java.security.KeyPair
import java.security.KeyPairGenerator
import java.security.Signature
import java.util.Base64
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/**
 * The plugin check, with a test key signing as Grayjay's SignatureProvider
 * signs (SHA512withRSA over the script's UTF-8 bytes, base64 signature,
 * base64 X.509 key). FUTO's plugin is AGPL and isn't copied in here.
 */
class SignatureTest {
    private val keys: KeyPair = KeyPairGenerator.getInstance("RSA").apply { initialize(2048) }.generateKeyPair()
    private val publicKey = Base64.getEncoder().encodeToString(keys.public.encoded)

    // CRLF line endings and non-ASCII text, as FUTO's script has.
    private val script = "const URL_BASE = \"https://www.youtube.com\";\r\nconst t = \"Ünïcödé — ✓\";\r\n"

    private fun sign(text: String, with: KeyPair = keys): String = Signature.getInstance("SHA512withRSA").run {
        initSign(with.private)
        update(text.toByteArray())
        Base64.getEncoder().encodeToString(sign())
    }

    private fun config(signature: String?, key: String?, scriptUrl: String = "./YoutubeScript.abc.js") = buildJsonObject {
        put("sourceUrl", JsonPrimitive("https://plugins.grayjay.app/Youtube/YoutubeConfig.json"))
        put("scriptUrl", JsonPrimitive(scriptUrl))
        signature?.let { put("scriptSignature", JsonPrimitive(it)) }
        key?.let { put("scriptPublicKey", JsonPrimitive(it)) }
    }.toString()

    @Test
    fun acceptsTheSignedScript() {
        assertTrue(verifyScript(config(sign(script), publicKey), script, trustedKey = publicKey))
    }

    @Test
    fun refusesAChangedScript() {
        val signature = sign(script)
        assertFalse(verifyScript(config(signature, publicKey), script + " ", trustedKey = publicKey))
        assertFalse(verifyScript(config(signature, publicKey), script.replace("\r\n", "\n"), trustedKey = publicKey))
    }

    @Test
    fun refusesAnotherKeysSignature() {
        val other = KeyPairGenerator.getInstance("RSA").apply { initialize(2048) }.generateKeyPair()
        assertFalse(verifyScript(config(sign(script, other), publicKey), script, trustedKey = publicKey))
    }

    @Test
    fun refusesAConfigThatVouchesForItselfWithAnUntrustedKey() {
        // Correctly signed, but not with the trusted key.
        assertFalse(verifyScript(config(sign(script), publicKey), script))
    }

    @Test
    fun refusesAnUnsignedConfig() {
        assertFalse(verifyScript(config(null, publicKey), script, trustedKey = publicKey))
        assertFalse(verifyScript(config(sign(script), null), script, trustedKey = publicKey))
    }

    /** The DER reader iOS hands to Security.framework, against Java's own reading of FUTO's key and fresh ones. */
    @Test
    fun theRsaPublicKeyIsJavasModulusAndExponent() {
        for (spki in listOf(Base64.getDecoder().decode(FUTO_PUBLIC_KEY), keys.public.encoded)) {
            val java = java.security.KeyFactory.getInstance("RSA")
                .generatePublic(java.security.spec.X509EncodedKeySpec(spki)) as java.security.interfaces.RSAPublicKey
            val pkcs1 = rsaPublicKeyOfSpki(spki) ?: error("not read")
            // RSAPublicKey ::= SEQUENCE { INTEGER n, INTEGER e }, written out again from Java's numbers.
            fun der(tag: Int, body: ByteArray): ByteArray {
                val n = body.size
                val len = if (n < 0x80) byteArrayOf(n.toByte()) else byteArrayOf(0x82.toByte(), (n shr 8).toByte(), n.toByte())
                return byteArrayOf(tag.toByte()) + len + body
            }
            val expected = der(0x30, der(0x02, java.modulus.toByteArray()) + der(0x02, java.publicExponent.toByteArray()))
            assertEquals(expected.toList(), pkcs1.toList())
        }
        val ec = KeyPairGenerator.getInstance("EC").apply { initialize(256) }.generateKeyPair()
        assertEquals(null, rsaPublicKeyOfSpki(ec.public.encoded))
    }

    @Test
    fun resolvesTheScriptUrlAgainstTheSourceUrl() {
        val configUrl = "https://plugins.grayjay.app/Youtube/YoutubeConfig.json"
        assertEquals(
            "https://plugins.grayjay.app/Youtube/YoutubeScript.797ed3364fc9de901a3415e2dc598e49e022307647bcd21135d8fa8ab45c09de.js",
            scriptUrl(config(null, null, "./YoutubeScript.797ed3364fc9de901a3415e2dc598e49e022307647bcd21135d8fa8ab45c09de.js"), configUrl),
        )
        assertEquals("https://plugins.grayjay.app/Youtube/YoutubeScript.js", scriptUrl(config(null, null, "YoutubeScript.js"), configUrl))
        assertEquals("https://plugins.grayjay.app/other/s.js", scriptUrl(config(null, null, "/other/s.js"), configUrl))
        assertEquals("https://example.com/s.js", scriptUrl(config(null, null, "https://example.com/s.js"), configUrl))
    }
}
