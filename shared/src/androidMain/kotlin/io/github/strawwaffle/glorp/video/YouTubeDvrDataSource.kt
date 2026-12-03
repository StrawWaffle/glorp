package io.github.strawwaffle.glorp.video

import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.ByteArrayDataSource
import androidx.media3.datasource.DataSource
import androidx.media3.datasource.DataSpec
import androidx.media3.datasource.TransferListener
import kotlinx.coroutines.runBlocking
import java.io.IOException

/**
 * The player's side of [YouTubeDvr]: `glorp-ytdvr://<id>/manifest.mpd` is the
 * stream's manifest as it stands, and `glorp-ytdvr://<id>/sq/<itag>/<n>` is
 * piece n of that format at its real address, asked for as the visionOS
 * client asks. Anything else passes straight through.
 */
@OptIn(UnstableApi::class)
class YouTubeDvrDataSource(private val upstream: DataSource) : DataSource {
    private var current: DataSource? = null

    override fun addTransferListener(transferListener: TransferListener) = upstream.addTransferListener(transferListener)

    override fun open(dataSpec: DataSpec): Long {
        val uri = dataSpec.uri
        if (uri.scheme != YouTubeDvr.SCHEME) return upstream.also { current = it }.open(dataSpec)
        val stream = uri.host?.let(YouTubeDvr::stream) ?: throw IOException("no YouTube recording for $uri")
        val parts = uri.pathSegments
        return when {
            parts == listOf("manifest.mpd") -> {
                // On the manifest loader's own thread, so waiting here holds up nothing else.
                val bytes = runBlocking { stream.manifest() }.encodeToByteArray()
                ByteArrayDataSource(bytes).also { current = it }.open(dataSpec.buildUpon().setUri(uri).build())
            }
            parts.size == 3 && parts[0] == "sq" -> {
                val url = parts[1].toIntOrNull()?.let { itag -> parts[2].toLongOrNull()?.let { stream.pieceUrl(itag, it) } }
                    ?: throw IOException("no such piece: $uri")
                val spec = dataSpec.buildUpon()
                    .setUri(Uri.parse(url))
                    .setHttpRequestHeaders(dataSpec.httpRequestHeaders + ("User-Agent" to stream.userAgent))
                    .build()
                upstream.also { current = it }.open(spec)
            }
            else -> throw IOException("unknown address $uri")
        }
    }

    override fun read(buffer: ByteArray, offset: Int, length: Int): Int =
        (current ?: throw IOException("not open")).read(buffer, offset, length)

    override fun getUri(): Uri? = current?.uri

    override fun getResponseHeaders(): Map<String, List<String>> = current?.responseHeaders ?: emptyMap()

    override fun close() {
        val open = current
        current = null
        open?.close()
    }

    class Factory(private val upstream: DataSource.Factory) : DataSource.Factory {
        override fun createDataSource(): DataSource = YouTubeDvrDataSource(upstream.createDataSource())
    }
}
