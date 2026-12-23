@file:OptIn(kotlinx.cinterop.ExperimentalForeignApi::class, kotlinx.cinterop.BetaInteropApi::class)

package io.github.strawwaffle.glorp.upload

import kotlinx.cinterop.BetaInteropApi
import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.cinterop.LongVar
import kotlinx.cinterop.addressOf
import kotlinx.cinterop.alloc
import kotlinx.cinterop.autoreleasepool
import kotlinx.cinterop.memScoped
import kotlinx.cinterop.ptr
import kotlinx.cinterop.reinterpret
import kotlinx.cinterop.useContents
import kotlinx.cinterop.usePinned
import kotlinx.cinterop.value
import platform.CoreFoundation.CFBooleanGetValue
import platform.CoreFoundation.CFDataCreate
import platform.CoreFoundation.CFDictionaryAddValue
import platform.CoreFoundation.CFDictionaryCreateMutable
import platform.CoreFoundation.CFDictionaryGetValue
import platform.CoreFoundation.CFDictionaryRef
import platform.CoreFoundation.CFNumberCreate
import platform.CoreFoundation.CFNumberGetValue
import platform.CoreFoundation.CFRelease
import platform.CoreFoundation.CFStringRef
import platform.CoreFoundation.kCFBooleanFalse
import platform.CoreFoundation.kCFBooleanTrue
import platform.CoreFoundation.kCFNumberLongLongType
import platform.CoreFoundation.kCFTypeDictionaryKeyCallBacks
import platform.CoreFoundation.kCFTypeDictionaryValueCallBacks
import platform.CoreGraphics.CGImageRef
import platform.CoreGraphics.CGImageRelease
import platform.CoreGraphics.CGRectMake
import platform.CoreGraphics.CGSizeMake
import platform.Foundation.NSData
import platform.ImageIO.CGImageSourceCopyPropertiesAtIndex
import platform.ImageIO.CGImageSourceCreateThumbnailAtIndex
import platform.ImageIO.CGImageSourceCreateWithData
import platform.ImageIO.CGImageSourceGetCount
import platform.ImageIO.kCGImagePropertyHasAlpha
import platform.ImageIO.kCGImagePropertyPixelHeight
import platform.ImageIO.kCGImagePropertyPixelWidth
import platform.ImageIO.kCGImageSourceCreateThumbnailFromImageAlways
import platform.ImageIO.kCGImageSourceCreateThumbnailWithTransform
import platform.ImageIO.kCGImageSourceShouldCacheImmediately
import platform.ImageIO.kCGImageSourceThumbnailMaxPixelSize
import platform.UIKit.UIColor
import platform.UIKit.UIGraphicsImageRenderer
import platform.UIKit.UIGraphicsImageRendererFormat
import platform.UIKit.UIGraphicsImageRendererFormatRangeStandard
import platform.UIKit.UIImage
import platform.UIKit.UIImageJPEGRepresentation
import platform.UIKit.UIImageOrientation
import platform.UIKit.UIImagePNGRepresentation
import platform.posix.memcpy
import kotlin.math.max
import kotlin.math.sqrt

/*
 * ImageIO decodes (HEIC and AVIF too, and downsamples while decoding, so a
 * 48 MP photo is never held whole); UIKit draws and encodes. All of it is
 * safe off the main thread, where preparePicture and the thumbnail run.
 * What comes out carries no more than UIKit writes (a colour profile, the
 * size); the common code strips it as any picture.
 */

/** The most pixels decoded for turning or converting a picture, as on Android: 16 MP is 64 MB as a bitmap. */
private const val MAX_PIXELS = 16_000_000.0

actual fun uprightPicture(picture: ByteArray, orientation: Int): ByteArray? = runCatching {
    val png = when (pictureFormat(picture)) {
        PictureFormat.Jpeg -> false
        PictureFormat.Png -> true
        else -> return null
    }
    autoreleasepool {
        // The stored pixels (no transform: the orientation asked for is the one PictureStrip read), drawn turned.
        val stored = decode(picture, transform = false) ?: return@autoreleasepool null
        val turned = try {
            UIImage.imageWithCGImage(stored.image, 1.0, uiOrientation(orientation))
        } finally {
            CGImageRelease(stored.image)
        }
        val upright = draw(turned, opaque = !png, background = null)
        encode(upright, png, 0.92)
    }
}.getOrNull()

actual fun convertPicture(bytes: ByteArray): ByteArray? = runCatching {
    autoreleasepool {
        // Turned upright by its own orientation while decoded, as Android's ImageDecoder does.
        val decoded = decode(bytes, transform = true) ?: return@autoreleasepool null
        val image = try {
            UIImage.imageWithCGImage(decoded.image)
        } finally {
            CGImageRelease(decoded.image)
        }
        encode(image, png = decoded.alpha, quality = 0.92)
    }
}.getOrNull()

actual fun thumbnail(picture: ByteArray): ByteArray? = runCatching {
    autoreleasepool {
        val decoded = decode(picture, transform = true, maxSide = THUMB_SIZE.toLong()) ?: return@autoreleasepool null
        val image = try {
            UIImage.imageWithCGImage(decoded.image)
        } finally {
            CGImageRelease(decoded.image)
        }
        // On grey, so a transparent picture doesn't turn black as a JPEG.
        val small = draw(image, opaque = true, background = UIColor(red = 0x3A / 255.0, green = 0x3A / 255.0, blue = 0x44 / 255.0, alpha = 1.0))
        UIImageJPEGRepresentation(small, 0.7)?.toByteArray()
    }
}.getOrNull()

private class Decoded(val image: CGImageRef, val alpha: Boolean)

/**
 * The first picture in [bytes], at most [maxSide] px a side, or else no more
 * than [MAX_PIXELS]; [transform] applies the file's own orientation. The
 * caller releases the image.
 */
@OptIn(ExperimentalForeignApi::class)
private fun decode(bytes: ByteArray, transform: Boolean, maxSide: Long? = null): Decoded? {
    if (bytes.isEmpty()) return null
    val data = bytes.usePinned { CFDataCreate(null, it.addressOf(0).reinterpret(), bytes.size.toLong()) } ?: return null
    try {
        val source = CGImageSourceCreateWithData(data, null) ?: return null
        try {
            if (CGImageSourceGetCount(source) < 1u) return null
            val props = CGImageSourceCopyPropertiesAtIndex(source, 0u, null) ?: return null
            val width: Long
            val height: Long
            val alpha: Boolean
            try {
                width = props.number(kCGImagePropertyPixelWidth) ?: return null
                height = props.number(kCGImagePropertyPixelHeight) ?: return null
                alpha = CFDictionaryGetValue(props, kCGImagePropertyHasAlpha)?.let { CFBooleanGetValue(it.reinterpret()) } == true
            } finally {
                CFRelease(props)
            }
            if (width <= 0 || height <= 0) return null
            val longest = max(width, height)
            val pixels = width.toDouble() * height.toDouble()
            val side = maxSide ?: if (pixels > MAX_PIXELS) (longest * sqrt(MAX_PIXELS / pixels)).toLong() else longest
            val options = thumbnailOptions(side.coerceAtLeast(1), transform)
            val image = try {
                CGImageSourceCreateThumbnailAtIndex(source, 0u, options)
            } finally {
                CFRelease(options)
            } ?: return null
            return Decoded(image, alpha)
        } finally {
            CFRelease(source)
        }
    } finally {
        CFRelease(data)
    }
}

/** ImageIO's options for a decode of at most [maxSide] px a side ("thumbnail" of any size: it never scales up). */
@OptIn(ExperimentalForeignApi::class)
private fun thumbnailOptions(maxSide: Long, transform: Boolean): CFDictionaryRef? {
    val dict = CFDictionaryCreateMutable(null, 4, kCFTypeDictionaryKeyCallBacks.ptr, kCFTypeDictionaryValueCallBacks.ptr)
    CFDictionaryAddValue(dict, kCGImageSourceCreateThumbnailFromImageAlways, kCFBooleanTrue)
    CFDictionaryAddValue(dict, kCGImageSourceCreateThumbnailWithTransform, if (transform) kCFBooleanTrue else kCFBooleanFalse)
    CFDictionaryAddValue(dict, kCGImageSourceShouldCacheImmediately, kCFBooleanTrue)
    memScoped {
        val n = alloc<LongVar>()
        n.value = maxSide
        val number = CFNumberCreate(null, kCFNumberLongLongType, n.ptr)
        CFDictionaryAddValue(dict, kCGImageSourceThumbnailMaxPixelSize, number)
        CFRelease(number)
    }
    return dict
}

@OptIn(ExperimentalForeignApi::class)
private fun CFDictionaryRef.number(key: CFStringRef?): Long? = memScoped {
    val value = CFDictionaryGetValue(this@number, key) ?: return null
    val out = alloc<LongVar>()
    if (CFNumberGetValue(value.reinterpret(), kCFNumberLongLongType, out.ptr)) out.value else null
}

/** EXIF's orientation (1 to 8) as UIKit's. */
private fun uiOrientation(exif: Int): UIImageOrientation = when (exif) {
    2 -> UIImageOrientation.UIImageOrientationUpMirrored
    3 -> UIImageOrientation.UIImageOrientationDown
    4 -> UIImageOrientation.UIImageOrientationDownMirrored
    5 -> UIImageOrientation.UIImageOrientationLeftMirrored
    6 -> UIImageOrientation.UIImageOrientationRight
    7 -> UIImageOrientation.UIImageOrientationRightMirrored
    8 -> UIImageOrientation.UIImageOrientationLeft
    else -> UIImageOrientation.UIImageOrientationUp
}

/**
 * [image] drawn into new pixels at its own size in points (its orientation
 * applied), 1 px a point, 8 bits a channel; on [background] when given.
 */
@OptIn(ExperimentalForeignApi::class)
private fun draw(image: UIImage, opaque: Boolean, background: UIColor?): UIImage {
    val (w, h) = image.size.useContents { width to height }
    val format = UIGraphicsImageRendererFormat.preferredFormat().apply {
        scale = 1.0
        this.opaque = opaque
        // 8 bits a channel: an extended-range canvas would take twice the memory.
        preferredRange = UIGraphicsImageRendererFormatRangeStandard
    }
    val renderer = UIGraphicsImageRenderer(size = CGSizeMake(w, h), format = format)
    return renderer.imageWithActions { context ->
        val rect = CGRectMake(0.0, 0.0, w, h)
        if (background != null) {
            background.setFill()
            context?.fillRect(rect)
        }
        image.drawInRect(rect)
    }
}

private fun encode(image: UIImage, png: Boolean, quality: Double): ByteArray? =
    (if (png) UIImagePNGRepresentation(image) else UIImageJPEGRepresentation(image, quality))?.toByteArray()

@OptIn(ExperimentalForeignApi::class, BetaInteropApi::class)
internal fun NSData.toByteArray(): ByteArray {
    val size = length.toInt()
    val out = ByteArray(size)
    if (size > 0) out.usePinned { memcpy(it.addressOf(0), bytes, length) }
    return out
}
