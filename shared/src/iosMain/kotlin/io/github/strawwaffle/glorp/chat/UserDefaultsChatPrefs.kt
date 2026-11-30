package io.github.strawwaffle.glorp.chat

import platform.Foundation.NSUserDefaults

/** [ChatPrefs] in the app's own user defaults, under "chat.", as Android keeps them in its private preferences. */
class UserDefaultsChatPrefs : ChatPrefs {
    private val defaults = NSUserDefaults.standardUserDefaults

    override fun get(key: String): String? = defaults.stringForKey("chat.$key")

    override fun put(key: String, value: String?) {
        if (value == null) defaults.removeObjectForKey("chat.$key") else defaults.setObject(value, forKey = "chat.$key")
    }
}
