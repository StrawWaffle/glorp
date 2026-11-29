package io.github.strawwaffle.glorp.auth

import android.content.Context

/**
 * Keeps the sign-in session (the site's cookies, never a password)
 * encrypted with an AES key that lives in the Android Keystore and
 * never leaves it ([KeystoreBox]). It sits in the app's private
 * preferences. If the key is gone (a restored backup, a wiped keystore) the
 * session is simply forgotten.
 */
class KeystoreSessionStore(context: Context) : SessionStore {
    private val prefs = context.getSharedPreferences("session", Context.MODE_PRIVATE)
    private val box = KeystoreBox(ALIAS)

    override fun load(): Session? {
        val blob = prefs.getString(KEY, null) ?: return null
        return try {
            val text = box.open(blob)
            if (Session.isLoginKey(text)) {
                // Glorp signs in with the site's cookies only now: clear the
                // key, and remember to tell the user (whoever loads first).
                io.github.strawwaffle.glorp.diag.AppLog.note("signin", "cleared a stored login key")
                prefs.edit().remove(KEY).putBoolean(CLEARED_KEY, true).apply()
                return null
            }
            Session.decode(text)
        } catch (e: Exception) {
            // Unreadable for good: forget it. Anything else may pass; keep the login.
            if (KeystoreBox.lostForGood(e)) prefs.edit().remove(KEY).apply()
            null
        }
    }

    override fun save(session: Session?) {
        if (session == null) {
            prefs.edit().remove(KEY).apply()
            return
        }
        // A keystore that won't seal it shouldn't crash signing in: the login
        // then lasts until the app closes.
        runCatching { prefs.edit().putString(KEY, box.seal(Session.encode(session))).apply() }
            .onFailure { io.github.strawwaffle.glorp.diag.AppLog.note("signin", "couldn't save the login", it) }
    }

    override fun takeClearedLoginKey(): Boolean {
        val cleared = prefs.getBoolean(CLEARED_KEY, false)
        if (cleared) prefs.edit().remove(CLEARED_KEY).apply()
        return cleared
    }

    private companion object {
        const val ALIAS = "glorp-session"
        const val KEY = "login-v2"
        const val CLEARED_KEY = "login-key-cleared"
    }
}

/** A token kept between launches (settings sync's, ControlC's), sealed as the login is, under a key of its own. */
class KeystoreSecretStore(context: Context, private val name: String) : SecretStore {
    private val prefs = context.getSharedPreferences("secrets", Context.MODE_PRIVATE)
    private val box = KeystoreBox("glorp-$name")
    // Read once: sync asks for it on every run.
    private var cached: String? = null
    private var loaded = false

    override fun load(): String? {
        if (loaded) return cached
        val blob = prefs.getString(name, null)
        cached = blob?.let {
            try {
                box.open(it)
            } catch (e: Exception) {
                if (KeystoreBox.lostForGood(e)) prefs.edit().remove(name).apply()
                null
            }
        }
        loaded = true
        return cached
    }

    override fun save(value: String?) {
        cached = value
        loaded = true
        if (value == null) {
            prefs.edit().remove(name).apply()
            return
        }
        runCatching { prefs.edit().putString(name, box.seal(value)).apply() }
            .onFailure { io.github.strawwaffle.glorp.diag.AppLog.note("secrets", "couldn't save the $name", it) }
    }
}
