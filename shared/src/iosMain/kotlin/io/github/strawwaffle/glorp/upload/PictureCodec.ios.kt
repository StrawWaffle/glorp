package io.github.strawwaffle.glorp.upload

// Not yet on iOS (no photo picker there yet either); UIImage can do both later.

actual fun uprightJpeg(jpeg: ByteArray, orientation: Int): ByteArray? = null

actual fun convertPicture(bytes: ByteArray): ByteArray? = null
