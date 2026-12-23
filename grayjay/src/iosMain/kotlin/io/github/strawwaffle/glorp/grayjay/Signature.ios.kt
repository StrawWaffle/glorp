package io.github.strawwaffle.glorp.grayjay

import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.cinterop.addressOf
import kotlinx.cinterop.convert
import kotlinx.cinterop.ptr
import kotlinx.cinterop.reinterpret
import kotlinx.cinterop.usePinned
import okio.ByteString.Companion.decodeBase64
import platform.CoreFoundation.CFDataCreate
import platform.CoreFoundation.CFDataRef
import platform.CoreFoundation.CFDictionaryCreateMutable
import platform.CoreFoundation.CFDictionarySetValue
import platform.CoreFoundation.CFRelease
import platform.CoreFoundation.kCFTypeDictionaryKeyCallBacks
import platform.CoreFoundation.kCFTypeDictionaryValueCallBacks
import platform.Security.SecKeyCreateWithData
import platform.Security.SecKeyVerifySignature
import platform.Security.kSecAttrKeyClass
import platform.Security.kSecAttrKeyClassPublic
import platform.Security.kSecAttrKeyType
import platform.Security.kSecAttrKeyTypeRSA
import platform.Security.kSecKeyAlgorithmRSASignatureMessagePKCS1v15SHA512

actual val pluginSignaturesChecked: Boolean = true

/**
 * SHA512withRSA (PKCS#1 v1.5) through Security.framework, as Java's
 * `Signature` checks it on Android. `SecKeyCreateWithData` takes an RSA key
 * as PKCS#1 `RSAPublicKey`, so the X.509 key is unwrapped first
 * ([rsaPublicKeyOfSpki], which refuses anything but rsaEncryption).
 */
@OptIn(ExperimentalForeignApi::class)
internal actual fun verifySha512Rsa(data: ByteArray, signatureBase64: String, publicKeyBase64: String): Boolean {
    val spki = publicKeyBase64.decodeBase64()?.toByteArray() ?: return false
    val pkcs1 = rsaPublicKeyOfSpki(spki) ?: return false
    val signature = signatureBase64.decodeBase64()?.toByteArray()?.takeIf { it.isNotEmpty() } ?: return false

    val keyData = cfData(pkcs1) ?: return false
    val attributes = CFDictionaryCreateMutable(null, 2, kCFTypeDictionaryKeyCallBacks.ptr, kCFTypeDictionaryValueCallBacks.ptr)
    val signedData = cfData(data)
    val signatureData = cfData(signature)
    try {
        if (attributes == null || signedData == null || signatureData == null) return false
        CFDictionarySetValue(attributes, kSecAttrKeyType, kSecAttrKeyTypeRSA)
        CFDictionarySetValue(attributes, kSecAttrKeyClass, kSecAttrKeyClassPublic)
        val key = SecKeyCreateWithData(keyData, attributes, null) ?: return false
        try {
            return SecKeyVerifySignature(key, kSecKeyAlgorithmRSASignatureMessagePKCS1v15SHA512, signedData, signatureData, null)
        } finally {
            CFRelease(key)
        }
    } finally {
        CFRelease(keyData)
        attributes?.let(::CFRelease)
        signedData?.let(::CFRelease)
        signatureData?.let(::CFRelease)
    }
}

@OptIn(ExperimentalForeignApi::class)
private fun cfData(bytes: ByteArray): CFDataRef? =
    if (bytes.isEmpty()) CFDataCreate(null, null, 0)
    else bytes.usePinned { CFDataCreate(null, it.addressOf(0).reinterpret(), bytes.size.convert()) }
