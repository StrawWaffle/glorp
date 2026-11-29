package io.github.strawwaffle.glorp.upload

/** Not on iOS yet: it would need a WKWebView of its own. Until then nothing goes to ControlC from here. */
actual fun nudityCheck(): NudityCheck = object : NudityCheck {
    override suspend fun check(bytes: ByteArray, mime: String): NudityResult =
        NudityResult.Unavailable("it isn't in Glorp for iOS yet, so ControlC uploads aren't either")
}

// The desktop app sends "" for a platform it doesn't know.
actual val controlcPlatform: String = ""
