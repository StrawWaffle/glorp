package io.github.strawwaffle.glorp.chat

/** What the player does with what bigscreen shows (Destiny live, or a host) when nothing was picked. */
enum class AutoPlay(val key: String, val label: String) {
    Play("play", "Play it"),
    Ask("ask", "Show it, I'll press play"),
    Off("off", "Nothing until I pick a stream");

    companion object {
        fun of(key: String?): AutoPlay = entries.firstOrNull { it.key == key } ?: Ask
    }
}
