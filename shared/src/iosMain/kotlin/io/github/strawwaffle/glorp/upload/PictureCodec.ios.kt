package io.github.strawwaffle.glorp.upload

// Not yet on iOS (no photo picker there yet either); UIImage can do both later.

actual fun uprightPicture(picture: ByteArray, orientation: Int): ByteArray? = null

actual fun convertPicture(bytes: ByteArray): ByteArray? = null

actual fun thumbnail(picture: ByteArray): ByteArray? = null
