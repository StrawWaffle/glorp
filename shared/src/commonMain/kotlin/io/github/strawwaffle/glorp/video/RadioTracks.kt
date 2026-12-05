package io.github.strawwaffle.glorp.video

import io.github.strawwaffle.glorp.community.RadioItem
import io.github.strawwaffle.glorp.site.Embed
import kotlin.time.Clock

/**
 * DGG Radio's tracks as the player plays them: each track is an embed of its
 * own (`radio/<station>:<queue item>`), looked up here by the resolver.
 * Holds the tracks the radio has handed over (on air, and the next one), and
 * the next one's stream once found ahead, so it starts without a gap.
 */
object RadioTracks {
    const val PLATFORM = "radio"

    /** Sound only (the default): no picture, a fraction of the data. */
    @kotlin.concurrent.Volatile
    var audioOnly = true

    private class Entry(val item: RadioItem, val clockOffsetMs: Long)

    private val entries = LinkedHashMap<String, Entry>()
    private val ready = LinkedHashMap<String, Playable>()

    fun embed(slug: String, item: RadioItem) = Embed(PLATFORM, "$slug:${item.id}")

    fun itemOf(embed: Embed?): RadioItem? = embed?.takeIf { it.platform == PLATFORM }?.let { entries[it.id.substringAfter(':')]?.item }

    /** A track the radio knows of: on air (with its start) or next (without). */
    fun put(item: RadioItem, clockOffsetMs: Long) {
        entries.remove(item.id)
        entries[item.id] = Entry(item, clockOffsetMs)
        while (entries.size > 8) entries.remove(entries.keys.first())
    }

    internal fun item(id: String): RadioItem? = entries[id]?.item

    /** How far into the track the station is now, in seconds (0 before it starts). */
    internal fun elapsedSeconds(id: String): Int? {
        val entry = entries[id] ?: return null
        val started = entry.item.startedAt ?: return 0
        val now = Clock.System.now().toEpochMilliseconds() + entry.clockOffsetMs
        return ((now - started) / 1000).toInt().coerceIn(0, maxOf(0, entry.item.media.durationSeconds - 1))
    }

    internal fun ready(id: String): Playable? = ready[id]

    internal fun keep(id: String, playable: Playable) {
        ready.remove(id)
        ready[id] = playable
        while (ready.size > 3) ready.remove(ready.keys.first())
    }
}
