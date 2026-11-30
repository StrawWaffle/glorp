package io.github.strawwaffle.glorp.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.currentStateAsState
import coil3.ComponentRegistry
import coil3.ImageLoader
import coil3.PlatformContext
import coil3.compose.LocalPlatformContext
import coil3.compose.asPainter
import coil3.disk.DiskCache
import coil3.memory.MemoryCache
import coil3.network.ktor3.KtorNetworkFetcherFactory
import coil3.request.CachePolicy
import coil3.request.ImageRequest
import coil3.request.SuccessResult
import coil3.size.Precision
import coil3.size.Scale
import io.github.strawwaffle.glorp.chat.ChatSocket
import io.github.strawwaffle.glorp.site.InlineOptions
import io.github.strawwaffle.glorp.site.InlinePreview
import io.github.strawwaffle.glorp.site.LinkPreview
import io.github.strawwaffle.glorp.site.loadXPost
import io.ktor.client.HttpClient
import io.ktor.client.plugins.HttpSend
import io.ktor.client.plugins.plugin
import io.ktor.client.request.header
import io.ktor.http.HttpHeaders
import kotlinx.coroutines.cancel
import okio.FileSystem

/**
 * Pictures and X posts under the messages that link them (Settings → Chat,
 * "Show pictures and X posts in chat"; see [io.github.strawwaffle.glorp.site.inlinePreviews]
 * for which links). What it costs, and only while it's on:
 *
 * - A picture is asked for only once its message is placed on screen and the
 *   app is in front; scrolled-past and prefetched rows ask nothing, and a load
 *   under way stops when the app goes to the background.
 * - Each is downloaded whole once (pictures over [MAX_PICTURE_BYTES] by their
 *   Content-Length are refused), kept in a disk cache of its own of
 *   [DISK_BYTES], and decoded sampled down to its box ([PICTURE_HEIGHT] tall,
 *   at most [PICTURE_WIDTH] wide), never at full size: about 1.4 MB for the
 *   biggest box on a 3x screen.
 * - Decoded pictures are held in a memory cache of their own, [MEMORY_BYTES]
 *   (half that on a device with little memory, and emptied when the system
 *   asks the app to give memory back), apart from the emotes'. A row that leaves the screen (scrolled away, or
 *   dropped from the fixed-size chat log) lets go of its picture; only the
 *   cache keeps it, and evicts the oldest first.
 * - A GIF plays (decoded at its box's size by the platform) only while drawn:
 *   off screen or in the background it stops within a second.
 * - An X post is one request to api.fxtwitter.com, as chat-gui's own preview
 *   asks it, remembered for the last [POSTS] posts.
 *
 * Opened large ([PictureViewer]), a picture is decoded to the screen's size
 * from the disk cache, not downloaded again, and not kept once closed.
 */
@Stable
class InlinePictures(private val http: HttpClient, private val context: PlatformContext) {
    /** What the settings allow now; nothing shows while [InlineOptions.on] is off. */
    var options by mutableStateOf(InlineOptions())

    /** The picture open large, if any. */
    var viewing by mutableStateOf<Viewing?>(null)

    class Viewing(val url: String, val link: String)

    /** Made on first use: nothing is set up while the setting is off. */
    internal val loader: ImageLoader by lazy { chatPictureLoader(context, http) }

    private val posts = LinkedHashMap<String, LinkPreview.Post>()

    internal fun cachedPost(id: String): LinkPreview.Post? = posts[id]

    internal suspend fun post(id: String): LinkPreview.Post? {
        posts[id]?.let { return it }
        val post = loadXPost(http, id) ?: return null
        posts[id] = post
        while (posts.size > POSTS) posts.remove(posts.keys.first())
        return post
    }

    companion object {
        val PICTURE_HEIGHT = 120.dp
        val PICTURE_WIDTH = 320.dp
        val CARD_HEIGHT = 96.dp
        const val MEMORY_BYTES = 16L * 1024 * 1024
        const val DISK_BYTES = 32L * 1024 * 1024
        const val MAX_PICTURE_BYTES = 10L * 1024 * 1024
        const val POSTS = 100
    }
}

/** Chat's pictures under messages; null where there are none (the setting off, or no chat around). */
val LocalInlinePictures = staticCompositionLocalOf<InlinePictures?> { null }

/** A picture too big to fetch, by what its server says it is. */
private class PictureTooBig : Exception("picture too big")

private fun chatPictureLoader(context: PlatformContext, http: HttpClient): ImageLoader {
    // The chat's own client and connections, refusing pictures over the limit
    // before their body is read.
    val client = http.config {}.also { c ->
        c.plugin(HttpSend).intercept { request ->
            request.header(HttpHeaders.UserAgent, ChatSocket.USER_AGENT)
            val call = execute(request)
            val length = call.response.headers[HttpHeaders.ContentLength]?.toLongOrNull()
            if (length != null && length > InlinePictures.MAX_PICTURE_BYTES) {
                call.response.cancel()
                throw PictureTooBig()
            }
            call
        }
    }
    return ImageLoader.Builder(context)
        .components {
            add(KtorNetworkFetcherFactory(httpClient = { client }))
            addSampledAnimatedDecoder()
        }
        .memoryCache {
            val bytes = if (io.github.strawwaffle.glorp.diag.Memory.small) InlinePictures.MEMORY_BYTES / 2 else InlinePictures.MEMORY_BYTES
            MemoryCache.Builder().maxSizeBytes(bytes).build()
        }
        .diskCache {
            DiskCache.Builder()
                .directory(FileSystem.SYSTEM_TEMPORARY_DIRECTORY / "glorp-chat-pictures")
                .maxSizeBytes(InlinePictures.DISK_BYTES)
                .build()
        }
        .build()
}

/**
 * GIF (and animated WebP) decoding that honours the size asked for, where the
 * platform has it; elsewhere a GIF shows its first frame. Not the emotes'
 * animated PNG and AVIF decoders, which decode at the picture's own size.
 */
internal expect fun ComponentRegistry.Builder.addSampledAnimatedDecoder()

internal sealed interface Loaded {
    data object Waiting : Loaded
    class Picture(val painter: Painter, val width: Int, val height: Int) : Loaded
    data object Failed : Loaded
}

/**
 * Whether this element is placed on screen with the app in front: only then
 * is anything fetched or decoded for it. A row the list composes ahead of
 * the screen isn't placed until it shows.
 */
@Composable
internal fun rememberOnScreen(): Pair<Boolean, Modifier> {
    var placed by remember { mutableStateOf(false) }
    val state by LocalLifecycleOwner.current.lifecycle.currentStateAsState()
    return (placed && state.isAtLeast(Lifecycle.State.STARTED)) to Modifier.onPlaced { if (!placed) placed = true }
}

/** [url] decoded to fit [width] by [height], once [ready]; again each time [attempt] changes after a failure. */
@Composable
private fun rememberPicture(inline: InlinePictures, url: String, width: Dp, height: Dp, ready: Boolean, attempt: Int, keep: Boolean = true): Loaded {
    val context = LocalPlatformContext.current
    val density = LocalDensity.current
    var loaded by remember(url) { mutableStateOf<Loaded>(Loaded.Waiting) }
    // A layout pass can measure the box at zero width; Coil refuses a 0 px size, so wait for a real one.
    val widthPx = with(density) { width.roundToPx() }
    val heightPx = with(density) { height.roundToPx() }
    val sized = widthPx > 0 && heightPx > 0
    LaunchedEffect(url, ready, attempt, sized) {
        if (!ready || !sized || loaded is Loaded.Picture) return@LaunchedEffect
        loaded = Loaded.Waiting
        val request = ImageRequest.Builder(context).data(url)
            .size(widthPx, heightPx)
            .scale(Scale.FIT).precision(Precision.INEXACT)
            .apply { if (!keep) memoryCachePolicy(CachePolicy.DISABLED) }
            .build()
        val result = runCatching { inline.loader.execute(request) }.getOrNull()
        loaded = if (result is SuccessResult) {
            Loaded.Picture(playingPainter(result.image, context) ?: result.image.asPainter(context), result.image.width, result.image.height)
        } else Loaded.Failed
    }
    return loaded
}

/** The previews of one message, under its text. */
@Composable
internal fun InlinePreviewRow(previews: List<InlinePreview>, inline: InlinePictures) {
    Column(Modifier.fillMaxWidth().padding(top = 4.dp, bottom = 2.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        for (preview in previews) when (preview) {
            is InlinePreview.Picture -> InlinePicture(preview.url, preview.full, preview.link, inline)
            is InlinePreview.Post -> InlinePost(preview, inline)
        }
    }
}

/**
 * A picture in a box of fixed height, reserved before it loads, so a line
 * never grows when its picture arrives: chat pinned to the newest line stays
 * there, and lines being read don't move.
 */
@Composable
private fun InlinePicture(url: String, full: String, link: String, inline: InlinePictures) {
    val (onScreen, watch) = rememberOnScreen()
    var attempt by remember(url) { mutableIntStateOf(0) }
    BoxWithConstraints(watch.fillMaxWidth()) {
        val maxWidth = minOf(maxWidth, InlinePictures.PICTURE_WIDTH)
        val height = InlinePictures.PICTURE_HEIGHT
        when (val loaded = rememberPicture(inline, url, maxWidth, height, onScreen, attempt)) {
            is Loaded.Picture -> {
                val shape = loaded.width.toFloat() / loaded.height.coerceAtLeast(1)
                val width = (height * shape).coerceIn(48.dp, maxWidth)
                Image(
                    loaded.painter,
                    contentDescription = "Picture from the message; tap to open it large",
                    contentScale = ContentScale.Fit,
                    alignment = Alignment.TopStart,
                    modifier = Modifier.height(height).width(width).clip(RoundedCornerShape(6.dp))
                        .clickable { inline.viewing = InlinePictures.Viewing(full, link) },
                )
            }
            Loaded.Waiting -> Box(
                Modifier.height(height).width(minOf(160.dp, maxWidth)).background(Palette.Navy, RoundedCornerShape(6.dp)),
                contentAlignment = Alignment.Center,
            ) {
                if (onScreen) CircularProgressIndicator(color = Palette.TextDim, strokeWidth = 2.dp, modifier = Modifier.size(18.dp))
            }
            Loaded.Failed -> Failed("Couldn't load the picture. Tap to try again") { attempt++ }
        }
    }
}

/** A line in place of a preview that couldn't be had: tapping it tries again. */
@Composable
private fun Failed(text: String, retry: () -> Unit) {
    Text(
        text,
        color = Palette.TextDim,
        fontSize = 12.sp,
        modifier = Modifier.clip(RoundedCornerShape(6.dp)).clickable(onClick = retry)
            .background(Palette.Navy).padding(horizontal = 8.dp, vertical = 5.dp),
    )
}

/**
 * An X post as a small card of fixed height: author, the start of its text
 * and its first picture (a video's still). Tapping it opens the post; tapping
 * the picture opens that large.
 */
@Composable
internal fun InlinePost(preview: InlinePreview.Post, inline: InlinePictures) {
    val (onScreen, watch) = rememberOnScreen()
    val uri = LocalUriHandler.current
    var post by remember(preview.id) { mutableStateOf(inline.cachedPost(preview.id)) }
    var failed by remember(preview.id) { mutableStateOf(false) }
    var attempt by remember(preview.id) { mutableIntStateOf(0) }
    LaunchedEffect(preview.id, onScreen, attempt) {
        if (!onScreen || post != null) return@LaunchedEffect
        failed = false
        post = inline.post(preview.id)
        failed = post == null
    }
    if (failed) {
        Failed("Couldn't load the X post. Tap to try again") { attempt++ }
        return
    }
    Row(
        watch.height(InlinePictures.CARD_HEIGHT).widthIn(max = 360.dp).fillMaxWidth()
            .clip(RoundedCornerShape(6.dp)).background(Palette.Navy)
            .clickable(onClickLabel = "Open the post") { runCatching { uri.openUri(preview.link) } }
            .padding(8.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        val p = post
        Column(Modifier.weight(1f)) {
            if (p == null) {
                Text("X post", color = Palette.TextDim, fontSize = 12.sp)
            } else {
                Row {
                    Text(p.name, color = Palette.White, fontWeight = FontWeight.Bold, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                    Text(" @${p.handle}", color = Palette.TextDim, fontSize = 13.sp, maxLines = 1)
                }
                if (p.text.isNotBlank()) Text(p.text, color = Palette.White, fontSize = 13.sp, lineHeight = 17.sp, maxLines = 3, overflow = TextOverflow.Ellipsis)
            }
        }
        val image = p?.image
        if (image != null) {
            val side = InlinePictures.CARD_HEIGHT - 16.dp
            val loaded = rememberPicture(inline, image, side * 2, side, onScreen, 0)
            Box(Modifier.size(side).clip(RoundedCornerShape(4.dp)).background(Palette.Black)) {
                if (loaded is Loaded.Picture) {
                    Image(
                        loaded.painter, contentDescription = "The post's picture; tap to open it large", contentScale = ContentScale.Crop,
                        modifier = Modifier.size(side).clickable { inline.viewing = InlinePictures.Viewing(image, preview.link) },
                    )
                }
            }
        }
    }
}

/** The picture asked for, decoded to the screen's size and not kept once closed, for [PictureViewer]. */
@Composable
internal fun rememberViewerPicture(inline: InlinePictures, url: String, width: Dp, height: Dp): Loaded =
    rememberPicture(inline, url, width, height, ready = true, attempt = 0, keep = false)
