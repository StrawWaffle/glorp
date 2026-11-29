package io.github.strawwaffle.glorp.upload

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.graphics.Matrix
import android.os.Build
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer

/**
 * The most pixels decoded for turning or converting a picture: 16 MP is
 * 64 MB as a bitmap, and turning it needs a second one. Larger pictures are
 * halved until they fit.
 */
private const val MAX_PIXELS = 16_000_000L

private fun sampleFor(width: Int, height: Int): Int {
    var sample = 1
    while (width.toLong() / sample * (height.toLong() / sample) > MAX_PIXELS) sample *= 2
    return sample
}

actual fun uprightPicture(picture: ByteArray, orientation: Int): ByteArray? = runCatching {
    val format = when (pictureFormat(picture)) {
        PictureFormat.Jpeg -> Bitmap.CompressFormat.JPEG
        PictureFormat.Png -> Bitmap.CompressFormat.PNG
        else -> return null
    }
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(picture, 0, picture.size, bounds)
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
    val options = BitmapFactory.Options().apply { inSampleSize = sampleFor(bounds.outWidth, bounds.outHeight) }
    // BitmapFactory ignores EXIF orientation (a JPEG's, a PNG's eXIf): the bitmap is the stored pixels.
    val stored = BitmapFactory.decodeByteArray(picture, 0, picture.size, options) ?: return null
    val matrix = Matrix().apply {
        when (orientation) {
            2 -> postScale(-1f, 1f)
            3 -> setRotate(180f)
            4 -> postScale(1f, -1f)
            5 -> { setRotate(90f); postScale(-1f, 1f) }
            6 -> setRotate(90f)
            7 -> { setRotate(-90f); postScale(-1f, 1f) }
            8 -> setRotate(-90f)
        }
    }
    val upright = Bitmap.createBitmap(stored, 0, 0, stored.width, stored.height, matrix, true)
    if (upright !== stored) stored.recycle()
    encode(upright, format).also { upright.recycle() }
}.getOrNull()

actual fun convertPicture(bytes: ByteArray): ByteArray? = runCatching {
    val bitmap = if (Build.VERSION.SDK_INT >= 28) {
        // ImageDecoder reads HEIC (Android 9+) and AVIF (12+), and turns the picture upright itself.
        ImageDecoder.decodeBitmap(ImageDecoder.createSource(ByteBuffer.wrap(bytes))) { decoder, info, _ ->
            decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
            decoder.setTargetSampleSize(sampleFor(info.size.width, info.size.height))
        }
    } else {
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
    } ?: return null
    val format = if (bitmap.hasAlpha()) Bitmap.CompressFormat.PNG else Bitmap.CompressFormat.JPEG
    encode(bitmap, format).also { bitmap.recycle() }
}.getOrNull()

private fun encode(bitmap: Bitmap, format: Bitmap.CompressFormat): ByteArray? {
    val out = ByteArrayOutputStream()
    return if (bitmap.compress(format, 92, out)) out.toByteArray() else null
}
