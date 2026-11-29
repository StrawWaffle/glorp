package io.github.strawwaffle.glorp.auth

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Seals text with an AES key that lives in the Android Keystore under [alias]
 * and never leaves it: the app can use the key but not read it, so the sealed
 * text is useless to anything else. Sealed text is base64 of the IV and the
 * ciphertext.
 */
internal class KeystoreBox(private val alias: String) {
    fun seal(text: String): String {
        val cipher = Cipher.getInstance(TRANSFORM)
        cipher.init(Cipher.ENCRYPT_MODE, key())
        return Base64.encodeToString(cipher.iv + cipher.doFinal(text.encodeToByteArray()), Base64.NO_WRAP)
    }

    /** Throws [javax.crypto.AEADBadTagException] and the like when it won't open (see [lostForGood]). */
    fun open(sealed: String): String {
        val bytes = Base64.decode(sealed, Base64.NO_WRAP)
        val cipher = Cipher.getInstance(TRANSFORM)
        cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, bytes, 0, IV_SIZE))
        return cipher.doFinal(bytes, IV_SIZE, bytes.size - IV_SIZE).decodeToString()
    }

    private fun key(): SecretKey {
        val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (keyStore.getKey(alias, null) as? SecretKey)?.let { return it }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(
            KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build(),
        )
        return generator.generateKey()
    }

    companion object {
        private const val TRANSFORM = "AES/GCM/NoPadding"
        private const val IV_SIZE = 12

        /** Unreadable for good (the key was replaced, or the data is damaged); anything else may pass. */
        fun lostForGood(e: Exception) = e is javax.crypto.AEADBadTagException || e is IllegalArgumentException ||
            e is android.security.keystore.KeyPermanentlyInvalidatedException
    }
}
