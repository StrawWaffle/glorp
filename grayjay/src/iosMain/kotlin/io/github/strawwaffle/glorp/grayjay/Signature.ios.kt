package io.github.strawwaffle.glorp.grayjay

// Not yet on iOS (Security.framework's SecKeyVerifySignature would do it):
// nothing is trusted, so no unchecked plugin runs, and the app doesn't fetch
// one it would only throw away (see pluginSignaturesChecked's use).
actual val pluginSignaturesChecked: Boolean = false

internal actual fun verifySha512Rsa(data: ByteArray, signatureBase64: String, publicKeyBase64: String): Boolean = false
