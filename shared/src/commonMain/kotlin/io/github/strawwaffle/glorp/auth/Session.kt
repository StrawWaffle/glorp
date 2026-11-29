package io.github.strawwaffle.glorp.auth

/**
 * A login on the site: its own cookies, which chat and the site's pages both
 * accept.
 *
 * Values are never printed: [toString] hides them, so a log line or a crash
 * report can't carry one.
 */
sealed interface Session {
    /** What goes in the `Cookie` header of the chat handshake. */
    val cookieHeader: String

    /**
     * The browser's own login cookies: `sid` is the session; `rememberme`
     * (there when "Remember Me" was ticked) lets the site issue a new `sid`
     * when the old one runs out.
     */
    class Cookies(val sid: String, val rememberMe: String?) : Session {
        override val cookieHeader
            get() = if (rememberMe.isNullOrEmpty()) "sid=$sid" else "sid=$sid; rememberme=$rememberMe"

        fun withSid(newSid: String) = Cookies(newSid, rememberMe)
        override fun toString() = "Cookies(sid=…, rememberme=${if (rememberMe == null) "none" else "…"})"
        override fun equals(other: Any?) = other is Cookies && other.sid == sid && other.rememberMe == rememberMe
        override fun hashCode() = sid.hashCode() * 31 + (rememberMe?.hashCode() ?: 0)
    }

    companion object {
        /** The cookies' values, forgiving `sid=` prefixes and stray spaces; null if they don't look like cookies. */
        fun cookies(sid: String, rememberMe: String): Cookies? {
            val s = sid.trim().removePrefix("sid=").trim()
            val r = rememberMe.trim().removePrefix("rememberme=").trim()
            if (s.isEmpty() || s.any { it.isWhitespace() || it == ';' }) return null
            if (r.any { it.isWhitespace() || it == ';' }) return null
            return Cookies(s, r.ifEmpty { null })
        }

        /** The stored form: a kind letter, then the values on their own lines. */
        fun encode(session: Session): String = when (session) {
            is Cookies -> "c\n${session.sid}\n${session.rememberMe.orEmpty()}"
        }

        fun decode(text: String): Session? {
            val parts = text.split('\n')
            return when (parts.firstOrNull()) {
                "c" -> cookies(parts.getOrElse(1) { "" }, parts.getOrElse(2) { "" })
                else -> null
            }
        }

        /**
         * A login key (`k`, then the key) stored by a version that still
         * signed in with them. Chat took those, the site's pages didn't; the
         * store clears one and says so once ([SessionStore.takeClearedLoginKey]).
         */
        fun isLoginKey(stored: String) = stored.substringBefore('\n') == "k"
    }
}

/** Where the login is kept between launches. Android encrypts it with a Keystore key. */
interface SessionStore {
    fun load(): Session?
    fun save(session: Session?)

    /** True once after [load] cleared a stored login key (see [Session.isLoginKey]), then false. */
    fun takeClearedLoginKey(): Boolean = false
}

/** Keeps the login only while the app runs. */
class MemorySessionStore : SessionStore {
    private var session: Session? = null
    override fun load() = session
    override fun save(session: Session?) {
        this.session = session
    }
}
