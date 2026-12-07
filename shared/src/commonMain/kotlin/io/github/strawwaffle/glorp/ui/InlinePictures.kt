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
import androidx.compose.foundation.layout.heightIn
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

    /** Sites the person said to always load pictures from (kept in [io.github.strawwaffle.glorp.chat.LocalOptions]). */
    var allowedHosts by mutableStateOf(emptySet<String>())

    /** Remembers a site for good ("Always from img.fish"). */
    var allowHost: (String) -> Unit = {}

    // Pictures loaded with "Load" during this run of the app, so they don't ask again
    // when scrolled back to or tapped; only the newest few, since each took a tap.
    private val loadedOnce = androidx.compose.runtime.mutableStateListOf<String>()

    /**
     * The site to ask about before loading the picture at [url], or null to
     * load it (see [io.github.strawwaffle.glorp.site.pictureAskHost]).
     */
    fun askHost(url: String): String? =
        io.github.strawwaffle.glorp.site.pictureAskHost(url, options.anyHost, allowedHosts)?.takeIf { url !in loadedOnce }

    /** "Load": this picture only. */
    fun loadOnce(url: String) {
        if (url in loadedOnce) return
        loadedOnce += url
        while (loadedOnce.size > POSTS) loadedOnce.removeAt(0)
    }

    /** The picture open large, if any. */
    var viewing by mutableStateOf<Viewing?>(null)

    class Viewing(val url: String, val link: String)

    /** Made on first use: nothing is set up while the setting is off. */
    internal val loader: ImageLoader by lazy { chatPictureLoader(context, http) }

    private val posts = LinkedHashMap<String, LinkPreview.Post>()
    private val reddits = LinkedHashMap<String, io.github.strawwaffle.glorp.site.RedditPost?>()

    internal fun cachedReddit(id: String): io.github.strawwaffle.glorp.site.RedditPost? = reddits[id]

    /** Whether Reddit was asked for [id] already (and maybe didn't answer). */
    internal fun redditAsked(id: String): Boolean = reddits.containsKey(id)

    /** A Reddit post, asked once (a failed answer too, so Reddit isn't asked again for it). */
    internal suspend fun reddit(id: String): io.github.strawwaffle.glorp.site.RedditPost? {
        if (reddits.containsKey(id)) return reddits[id]
        val post = io.github.strawwaffle.glorp.site.loadRedditPost(http, id)
        reddits[id] = post
        while (reddits.size > POSTS) reddits.remove(reddits.keys.first())
        return post
    }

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
internal fun InlinePreviewRow(previews: List<InlinePreview>, inline: InlinePictures, onWatch: (io.github.strawwaffle.glorp.site.Embed) -> Unit) {
    Column(Modifier.fillMaxWidth().padding(top = 4.dp, bottom = 2.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        for (preview in previews) when (preview) {
            is InlinePreview.Picture -> InlinePicture(preview.url, preview.full, preview.link, inline)
            is InlinePreview.Post -> InlinePost(preview, inline)
            is InlinePreview.Video -> InlineVideo(preview, inline) { onWatch(io.github.strawwaffle.glorp.site.Embed(io.github.strawwaffle.glorp.video.FILE_PLATFORM, preview.url)) }
            is InlinePreview.Youtube -> InlineYoutube(preview, inline) { onWatch(preview.embed) }
            is InlinePreview.Reddit -> InlineReddit(preview, inline)
        }
    }
}

/** A play mark over a picture. */
@Composable
private fun PlayMark(size: Dp) {
    Box(Modifier.size(size).clip(androidx.compose.foundation.shape.CircleShape).background(androidx.compose.ui.graphics.Color.Black.copy(alpha = 0.65f)), contentAlignment = Alignment.Center) {
        Text("\u25B6", color = Palette.White, fontSize = (size.value * 0.42f).sp)
    }
}

/**
 * A video under its message: Imgur's thumbnail with a play mark, or a plain
 * tile with its host. Nothing of the video is fetched until it's tapped; then
 * it plays in Glorp's own player.
 */
@Composable
private fun InlineVideo(preview: InlinePreview.Video, inline: InlinePictures, onPlay: () -> Unit) {
    val (onScreen, watch) = rememberOnScreen()
    val thumb = preview.thumb
    if (thumb != null) {
        val height = InlinePictures.PICTURE_HEIGHT
        val loaded = rememberPicture(inline, thumb, InlinePictures.PICTURE_WIDTH, height, onScreen, 0)
        Box(watch.height(height).width(if (loaded is Loaded.Picture) (height * (loaded.width.toFloat() / loaded.height.coerceAtLeast(1))).coerceIn(96.dp, InlinePictures.PICTURE_WIDTH) else 160.dp)
            .clip(RoundedCornerShape(6.dp)).background(Palette.Navy).clickable(onClickLabel = "Play the video", onClick = onPlay),
            contentAlignment = Alignment.Center) {
            if (loaded is Loaded.Picture) Image(loaded.painter, contentDescription = "A video from ${preview.host}; tap to play it", contentScale = ContentScale.Crop, modifier = Modifier.matchParentSize())
            PlayMark(40.dp)
        }
    } else {
        Row(watch.widthIn(max = 280.dp).clip(RoundedCornerShape(6.dp)).background(Palette.Navy)
            .clickable(onClickLabel = "Play the video", onClick = onPlay).padding(horizontal = 10.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            PlayMark(28.dp)
            Column {
                Text("Video \u00b7 ${preview.host}", color = Palette.White, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                Text("Tap to play it here. That shares your IP address with ${preview.host}", color = Palette.TextDim, fontSize = 12.sp)
            }
        }
    }
}

/** A YouTube video as its picture with a play mark; it plays in Glorp's player from where the link starts. */
@Composable
private fun InlineYoutube(preview: InlinePreview.Youtube, inline: InlinePictures, onPlay: () -> Unit) {
    val (onScreen, watch) = rememberOnScreen()
    val height = InlinePictures.PICTURE_HEIGHT
    val loaded = rememberPicture(inline, "https://i.ytimg.com/vi/${preview.embed.id}/hqdefault.jpg", InlinePictures.PICTURE_WIDTH, height, onScreen, 0)
    Box(watch.height(height).width(minOf(InlinePictures.PICTURE_WIDTH, height * 16 / 9)).clip(RoundedCornerShape(6.dp)).background(Palette.Black)
        .clickable(onClickLabel = "Play it here", onClick = onPlay), contentAlignment = Alignment.Center) {
        if (loaded is Loaded.Picture) Image(loaded.painter, contentDescription = "A YouTube video; tap to play it here", contentScale = ContentScale.Crop, modifier = Modifier.matchParentSize())
        PlayMark(40.dp)
        preview.embed.startSeconds?.takeIf { it > 0 }?.let { s ->
            Text("from ${s / 60}:${(s % 60).toString().padStart(2, '0')}", color = Palette.White, fontSize = 11.sp,
                modifier = Modifier.align(Alignment.BottomStart).padding(6.dp).background(androidx.compose.ui.graphics.Color.Black.copy(alpha = 0.7f), RoundedCornerShape(3.dp)).padding(horizontal = 4.dp))
        }
    }
}

/**
 * A Reddit post as a card: subreddit, title, who posted it and its picture
 * (tap it to open large), its text with "Show the post's text". Tapping the
 * card opens the post. One request to Reddit when the line is on screen.
 */
@Composable
private fun InlineReddit(preview: InlinePreview.Reddit, inline: InlinePictures) {
    val (onScreen, watch) = rememberOnScreen()
    val uri = LocalUriHandler.current
    var post by remember(preview.id) { mutableStateOf(inline.cachedReddit(preview.id)) }
    var asked by remember(preview.id) { mutableStateOf(inline.redditAsked(preview.id)) }
    LaunchedEffect(preview.id, onScreen) { if (onScreen && !asked) { post = inline.reddit(preview.id); asked = true } }
    // Reddit refuses anonymous requests from some networks: then no card (the message shows the post's title already).
    if (asked && post == null) return
    Row(
        watch.widthIn(max = 360.dp).fillMaxWidth().clip(RoundedCornerShape(6.dp)).background(Palette.Navy)
            .clickable(onClickLabel = "Open the post") { runCatching { uri.openUri(preview.link) } }.padding(8.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        val p = post
        Column(Modifier.weight(1f)) {
            Text(if (p != null && p.subreddit.isNotEmpty()) "r/${p.subreddit}" else "Reddit", color = Palette.TextDim, fontSize = 12.sp)
            if (p != null) {
                Text(p.title, color = Palette.White, fontWeight = FontWeight.Bold, fontSize = 13.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                p.author?.let { Text("by u/$it", color = Palette.TextDim, fontSize = 12.sp) }
                if (preview.text && p.text.isNotBlank()) Text(p.text, color = Palette.White, fontSize = 13.sp, lineHeight = 17.sp, maxLines = 4, overflow = TextOverflow.Ellipsis)
            }
        }
        val image = p?.picture
        if (image != null) {
            val side = InlinePictures.CARD_HEIGHT - 16.dp
            val loaded = rememberPicture(inline, image, side * 2, side, onScreen, 0)
            Box(Modifier.size(side).clip(RoundedCornerShape(4.dp)).background(Palette.Black)) {
                if (loaded is Loaded.Picture) Image(loaded.painter, contentDescription = "The post's picture; tap to open it large", contentScale = ContentScale.Crop,
                    modifier = Modifier.size(side).clickable { inline.viewing = InlinePictures.Viewing(image, preview.link) })
            }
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
    inline.askHost(url)?.let { site ->
        AskPicture(site, onLoad = { inline.loadOnce(url) }, onAlways = { inline.allowHost(site) })
        return
    }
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

/**
 * In place of a picture from one of Glorp's upload sites that chat-gui doesn't
 * load from: nothing is asked of [site] until Load (this one) or Always
 * (every picture from it, remembered on this device).
 */
@Composable
private fun AskPicture(site: String, onLoad: () -> Unit, onAlways: () -> Unit) {
    Column(
        Modifier.widthIn(max = 320.dp).clip(RoundedCornerShape(6.dp)).background(Palette.Navy)
            .padding(start = 10.dp, end = 10.dp, top = 8.dp, bottom = 2.dp),
    ) {
        Text("Picture from $site", color = Palette.White, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
        Text("Loading it shares your IP address with $site", color = Palette.TextDim, fontSize = 12.sp)
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            AskButton("Load", "Load this picture", onLoad)
            AskButton("Always from $site", "Always load pictures from $site", onAlways)
        }
    }
}

@Composable
private fun AskButton(text: String, label: String, onClick: () -> Unit) {
    Text(
        text,
        color = Palette.Blue,
        fontSize = 13.sp,
        fontWeight = FontWeight.SemiBold,
        modifier = Modifier.heightIn(min = 40.dp).clip(RoundedCornerShape(6.dp))
            .clickable(role = androidx.compose.ui.semantics.Role.Button, onClickLabel = label, onClick = onClick)
            .padding(horizontal = 6.dp, vertical = 11.dp),
    )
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
