package io.github.strawwaffle.glorp.ui

import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.snapshots.Snapshot
import coil3.ImageLoader
import coil3.decode.DecodeResult
import coil3.decode.Decoder
import coil3.decode.ImageSource
import coil3.fetch.SourceFetchResult
import coil3.request.Options
import io.github.strawwaffle.glorp.diag.AppLog
import kotlinx.cinterop.BetaInteropApi
import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.cinterop.UByteVar
import kotlinx.cinterop.addressOf
import kotlinx.cinterop.reinterpret
import kotlinx.cinterop.usePinned
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import okio.Buffer
import org.jetbrains.skia.ColorAlphaType
import org.jetbrains.skia.ColorType
import org.jetbrains.skia.ImageInfo
import platform.CoreFoundation.CFDataCreate
import platform.CoreFoundation.CFRelease
import platform.CoreGraphics.CGBitmapContextCreate
import platform.CoreGraphics.CGColorSpaceCreateDeviceRGB
import platform.CoreGraphics.CGColorSpaceRelease
import platform.CoreGraphics.CGContextDrawImage
import platform.CoreGraphics.CGContextRelease
import platform.CoreGraphics.CGImageAlphaInfo
import platform.CoreGraphics.CGImageGetHeight
import platform.CoreGraphics.CGImageGetWidth
import platform.CoreGraphics.CGImageRef
import platform.CoreGraphics.CGImageRelease
import platform.CoreGraphics.CGRectMake
import platform.CoreGraphics.kCGBitmapByteOrder32Big
import platform.Foundation.CFBridgingRelease
import platform.Foundation.NSDictionary
import platform.Foundation.NSNumber
import platform.ImageIO.CGImageSourceCopyPropertiesAtIndex
import platform.ImageIO.CGImageSourceCreateImageAtIndex
import platform.ImageIO.CGImageSourceCreateWithData
import platform.ImageIO.CGImageSourceGetCount
import kotlin.time.TimeSource

/**
 * Pictures that play by themselves (GIF, animated PNG, animated WebP) and
 * AVIF, which Skia can't read on iOS, through Apple's ImageIO: every frame
 * decoded whole (ImageIO composes animated PNG patches and GIF disposal
 * itself) and played by [FramesImage]. Only for emotes and badges, which
 * are small: a picture whose frames would take more than [MAX_BYTES] keeps
 * its first frame. Stills in other formats are left to Coil's own decoder.
 */
internal class ImageIoDecoder(private val source: ImageSource) : Decoder {
    override suspend fun decode(): DecodeResult? {
        val bytes = source.source().readByteArray()
        val (frames, loops) = decodeFrames(bytes) ?: return null
        return DecodeResult(FramesImage(frames, loops), isSampled = false)
    }

    class Factory : Decoder.Factory {
        override fun create(result: SourceFetchResult, options: Options, imageLoader: ImageLoader): Decoder? {
            val head = Buffer().also { result.source.source().peek().read(it, HEAD) }.readByteArray()
            return if (claims(head)) ImageIoDecoder(result.source) else null
        }
    }

    companion object {
        private const val HEAD = 4096L

        /** All of an animated picture's frames together, at most (an emote is far under). */
        const val MAX_BYTES = 8L * 1024 * 1024

        /** GIF, an animated PNG (its acTL chunk comes before the picture), WebP, AVIF. */
        fun claims(head: ByteArray): Boolean {
            fun at(i: Int, s: String) = head.size >= i + s.length && s.indices.all { head[i + it] == s[it].code.toByte() }
            return at(0, "GIF8") ||
                (at(1, "PNG") && head.indexOfSequence("acTL") >= 0) ||
                (at(0, "RIFF") && at(8, "WEBP")) ||
                (at(4, "ftypavi"))
        }

        private fun ByteArray.indexOfSequence(s: String): Int {
            val b = s.encodeToByteArray()
            for (i in 0..size - b.size) if (b.indices.all { this[i + it] == b[it] }) return i
            return -1
        }
    }
}

internal class Frame(val image: org.jetbrains.skia.Image, val ms: Int)

@OptIn(ExperimentalForeignApi::class, BetaInteropApi::class)
/** The frames, and how many times they play (0: for ever). */
private fun decodeFrames(bytes: ByteArray): Pair<List<Frame>, Int>? {
    if (bytes.isEmpty()) return null
    val data = bytes.usePinned { CFDataCreate(null, it.addressOf(0).reinterpret<UByteVar>(), bytes.size.toLong()) } ?: return null
    val source = CGImageSourceCreateWithData(data, null)
    CFRelease(data)
    source ?: return null
    try {
        val count = CGImageSourceGetCount(source).toInt()
        if (count < 1) return null
        val frames = ArrayList<Frame>(count)
        var total = 0L
        for (i in 0 until count) {
            val image = CGImageSourceCreateImageAtIndex(source, i.toULong(), null) ?: break
            val bitmap = try {
                val w = CGImageGetWidth(image).toLong()
                val h = CGImageGetHeight(image).toLong()
                total += w * h * 4
                if (i > 0 && total > ImageIoDecoder.MAX_BYTES) {
                    AppLog.note("images", "an animated picture of $count frames at ${w}x$h is too big to play; its first frame shows")
                    null
                } else toSkia(image)
            } finally {
                CGImageRelease(image)
            }
            bitmap ?: break
            frames += Frame(bitmap, frameMs(source, i))
        }
        return if (frames.isEmpty()) null else frames to loopCount(source)
    } finally {
        CFRelease(source)
    }
}

/** How many times the picture plays, as the file says (GIF's NETSCAPE block, APNG's acTL); 0 for ever, the default. */
@OptIn(ExperimentalForeignApi::class)
private fun loopCount(source: platform.ImageIO.CGImageSourceRef): Int {
    val props = CFBridgingRelease(platform.ImageIO.CGImageSourceCopyProperties(source, null)) as? NSDictionary ?: return 0
    for (kind in listOf("{GIF}", "{PNG}", "{WebP}", "{AVIS}", "{HEICS}")) {
        val dict = props.objectForKey(kind) as? NSDictionary ?: continue
        return (dict.objectForKey("LoopCount") as? NSNumber)?.intValue ?: continue
    }
    return 0
}

/** How long frame [i] shows, as browsers time it: 10 ms or less counts as 100 ms. */
@OptIn(ExperimentalForeignApi::class)
private fun frameMs(source: platform.ImageIO.CGImageSourceRef, i: Int): Int {
    val props = CFBridgingRelease(CGImageSourceCopyPropertiesAtIndex(source, i.toULong(), null)) as? NSDictionary ?: return 100
    for (kind in listOf("{GIF}", "{PNG}", "{WebP}", "{AVIS}", "{HEICS}")) {
        val dict = props.objectForKey(kind) as? NSDictionary ?: continue
        val seconds = (dict.objectForKey("UnclampedDelayTime") as? NSNumber)?.doubleValue?.takeIf { it > 0 }
            ?: (dict.objectForKey("DelayTime") as? NSNumber)?.doubleValue
            ?: continue
        val ms = kotlin.math.round(seconds * 1000).toInt()
        return if (ms <= 10) 100 else ms
    }
    return 100
}

/** The frame drawn into premultiplied RGBA pixels, as Skia takes them. */
@OptIn(ExperimentalForeignApi::class)
private fun toSkia(image: CGImageRef): org.jetbrains.skia.Image? {
    val w = CGImageGetWidth(image).toInt()
    val h = CGImageGetHeight(image).toInt()
    if (w <= 0 || h <= 0) return null
    val rowBytes = w * 4
    val pixels = ByteArray(rowBytes * h)
    val space = CGColorSpaceCreateDeviceRGB()
    try {
        pixels.usePinned { pinned ->
            val context = CGBitmapContextCreate(
                pinned.addressOf(0), w.toULong(), h.toULong(), 8u, rowBytes.toULong(), space,
                CGImageAlphaInfo.kCGImageAlphaPremultipliedLast.value or kCGBitmapByteOrder32Big,
            ) ?: return null
            CGContextDrawImage(context, CGRectMake(0.0, 0.0, w.toDouble(), h.toDouble()), image)
            CGContextRelease(context)
        }
    } finally {
        CGColorSpaceRelease(space)
    }
    val info = ImageInfo(w, h, ColorType.RGBA_8888, ColorAlphaType.PREMUL)
    return org.jetbrains.skia.Image.makeRaster(info, pixels, rowBytes)
}

/**
 * Frames that play on a clock shared by every line drawing them, while some
 * line draws them: nothing ticks for a picture that's off screen (see
 * [FrameTicker]). Coil's painter for it calls [draw] while drawing, so the
 * tick read there redraws the lines showing it. With the emote clock frozen
 * (dev builds' `emote-clock`) the first frame shows, as on Android.
 */
internal class FramesImage(private val frames: List<Frame>, private val loops: Int) : coil3.Image {
    private val totalMs = frames.sumOf { it.ms.toLong() }.coerceAtLeast(1)
    /** When it was first drawn: a picture that plays a set number of times counts them from then, as a browser does from loading it. */
    private var startedAt = -1L

    /** More than one frame: it plays. */
    val plays: Boolean get() = frames.size > 1

    override val width: Int get() = frames[0].image.width
    override val height: Int get() = frames[0].image.height
    override val size: Long get() = frames.size * width.toLong() * height * 4
    override val shareable: Boolean get() = true

    override fun draw(canvas: org.jetbrains.skia.Canvas) {
        val frame = if (!plays || ChatRendering.clockAt != null) frames[0] else {
            FrameTicker.read()
            val now = FrameTicker.nowMs()
            if (startedAt < 0) startedAt = now
            val played = now - startedAt
            if (loops > 0 && played >= loops * totalMs) return drawFrame(canvas, frames.last())
            var at = played % totalMs
            var shown = frames.last()
            var endsIn = 1L
            for (f in frames) {
                if (at < f.ms) { shown = f; endsIn = f.ms - at; break }
                at -= f.ms
            }
            FrameTicker.wakeAt(now + endsIn)
            shown
        }
        drawFrame(canvas, frame)
    }

    private fun drawFrame(canvas: org.jetbrains.skia.Canvas, frame: Frame) {
        // Smoothed, as Coil's own bitmaps are when chat scales an emote to its size.
        val whole = org.jetbrains.skia.Rect.makeWH(width.toFloat(), height.toFloat())
        canvas.drawImageRect(frame.image, whole, whole, org.jetbrains.skia.SamplingMode.LINEAR, null, true)
    }
}

/**
 * One clock for every playing picture: drawing one asks to be woken when its
 * frame changes; the earliest wake bumps [tick], which every picture drawn
 * since reads, so they draw again and ask again. Once none is drawn, no one
 * asks and it sleeps. Main thread only (drawing).
 */
internal object FrameTicker {
    private val start = TimeSource.Monotonic.markNow()
    private val tick = mutableIntStateOf(0)
    private var wakeAt = Long.MAX_VALUE
    private var job: Job? = null
    private val scope = MainScope()

    fun nowMs(): Long = start.elapsedNow().inWholeMilliseconds

    fun read() {
        tick.intValue
    }

    fun wakeAt(at: Long) {
        if (at >= wakeAt) return
        wakeAt = at
        job?.cancel()
        job = scope.launch(Dispatchers.Main) {
            delay((at - nowMs()).coerceAtLeast(1))
            wakeAt = Long.MAX_VALUE
            Snapshot.withMutableSnapshot { tick.intValue++ }
        }
    }
}
