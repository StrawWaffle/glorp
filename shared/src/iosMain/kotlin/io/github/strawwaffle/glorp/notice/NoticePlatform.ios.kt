package io.github.strawwaffle.glorp.notice

import platform.Foundation.NSBundle

actual val noticePlatform: String = "ios"

/** The `GlorpSource` Info.plist key (the GLORP_SOURCE build setting); null when empty. */
actual val noticeSource: String? =
    (NSBundle.mainBundle.objectForInfoDictionaryKey("GlorpSource") as? String)?.trim()?.takeIf { it.isNotEmpty() }
