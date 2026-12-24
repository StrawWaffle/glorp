package io.github.strawwaffle.glorp.video

import io.github.strawwaffle.glorp.community.RadioItem
import io.github.strawwaffle.glorp.community.RadioMedia
import io.github.strawwaffle.glorp.community.RadioSearchResult
import io.github.strawwaffle.glorp.site.Embed
import io.ktor.http.encodeURLParameter
import kotlin.time.Clock

/**
 * DGG Radio's tracks as the player plays them: each track is an embed of its
 * own (`radio/<station>:<queue item>`), looked up here by the resolver.
 * Holds the tracks the radio has handed over (on air, and the next one), and
 * the next one's stream once found ahead, so it starts without a gap.
 */
object RadioTracks {
    const val PLATFORM = "radio"
    private const val PREVIEW = "preview-"

    /** Sound only (the default): no picture, a fraction of the data. */
    @kotlin.concurrent.Volatile
    var audioOnly = true

    private class Entry(val item: RadioItem, val clockOffsetMs: Long)

    private val entries = LinkedHashMap<String, Entry>()
    private val ready = LinkedHashMap<String, Playable>()

    fun embed(slug: String, item: RadioItem) = Embed(PLATFORM, "$slug:${item.id}")

    /** A search result to listen to before adding it: played from its start, as nobody's request. */
    fun preview(slug: String, result: RadioSearchResult): Embed {
        val media = RadioMedia(
            id = "", provider = result.provider, providerMediaId = result.youtubeId ?: "", url = result.url,
            title = result.title, artist = result.artist, durationSeconds = result.durationSeconds, thumbnailUrl = result.thumbnailUrl,
        )
        val item = RadioItem(PREVIEW + result.url, media, requestedBy = null, requestedById = null, startedAt = null, upvotes = 0, downvotes = 0, myVote = 0)
        put(item, 0)
        return embed(slug, item)
    }

    fun isPreview(embed: Embed?): Boolean = embed?.platform == PLATFORM && embed.id.substringAfter(':').startsWith(PREVIEW)

    /** The provider's own player for a preview the app can't play itself; null for a station's track. */
    fun previewUrl(embed: Embed): String? {
        val media = itemOf(embed)?.takeIf { isPreview(embed) }?.media ?: return null
        return when {
            media.provider == "soundcloud" -> "https://w.soundcloud.com/player/?url=${media.url.encodeURLParameter()}&auto_play=true&visual=false&hide_related=true&show_comments=false&show_reposts=false"
            media.providerMediaId.isNotEmpty() -> "https://www.youtube.com/embed/${media.providerMediaId.encodeURLParameter()}?autoplay=1&playsinline=1"
            else -> null
        }
    }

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
