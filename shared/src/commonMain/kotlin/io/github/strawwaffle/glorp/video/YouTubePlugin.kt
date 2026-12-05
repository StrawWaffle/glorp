package io.github.strawwaffle.glorp.video

import io.ktor.client.HttpClient
import kotlinx.coroutines.CoroutineScope

/** FUTO's YouTube plugin for Grayjay (see [GrayjayPlugin]). */
class YouTubePlugin(download: HttpClient, pluginHttp: () -> HttpClient, scope: CoroutineScope) {
    private val plugin = GrayjayPlugin(
        download, pluginHttp, scope, "YouTube", "https://plugins.grayjay.app/Youtube/YoutubeConfig.json",
        // The native UMP path needs a browser for attestation, which Glorp doesn't run.
        settings = mapOf("use_native_ump" to "false"),
    )

    /** What the plugin finds for a video: a live stream's playlist or a recording's files. */
    internal suspend fun details(videoId: String): YtDetails? = parseYtDetails(plugin.details("https://www.youtube.com/watch?v=$videoId"))

    fun close() = plugin.close()
}

/**
 * FUTO's SoundCloud plugin for Grayjay (see [GrayjayPlugin]), for DGG Radio's
 * SoundCloud tracks: a track's sound as an HLS playlist (AAC, 160 kbit/s).
 */
class SoundCloudPlugin(download: HttpClient, pluginHttp: () -> HttpClient, scope: CoroutineScope) {
    private val plugin = GrayjayPlugin(download, pluginHttp, scope, "SoundCloud", "https://plugins.grayjay.app/Soundcloud/SoundcloudConfig.json")

    /** The track at [url] (a soundcloud.com track page): its title and sound's HLS playlist, or null. */
    internal suspend fun audio(url: String): Pair<String?, String>? {
        val details = parseYtDetails(plugin.details(url))
        val hls = details.audio.firstOrNull { it.type == "HLSSource" && it.url != null }?.url ?: return null
        return details.name to hls
    }

    fun close() = plugin.close()
}
