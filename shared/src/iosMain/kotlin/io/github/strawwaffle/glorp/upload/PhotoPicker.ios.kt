package io.github.strawwaffle.glorp.upload

import io.github.strawwaffle.glorp.diag.AppLog
import platform.Foundation.NSItemProvider
import platform.PhotosUI.PHPickerConfiguration
import platform.PhotosUI.PHPickerConfigurationAssetRepresentationModeCurrent
import platform.PhotosUI.PHPickerFilter
import platform.PhotosUI.PHPickerResult
import platform.PhotosUI.PHPickerViewController
import platform.PhotosUI.PHPickerViewControllerDelegateProtocol
import platform.UIKit.UIApplication
import platform.UIKit.UIViewController
import platform.UIKit.UIWindow
import platform.UIKit.UIWindowScene
import platform.darwin.NSObject
import platform.darwin.dispatch_async
import platform.darwin.dispatch_get_main_queue

/**
 * Uploads' platform part on iOS: the system's photo picker (PHPicker, which
 * runs outside the app, so no photo library permission is asked), pictures
 * only, one at a time, presented over whatever is on top of the app's window.
 * The picked picture's own bytes come back (JPEG, PNG, GIF, WebP as they are;
 * HEIC and the rest too, which `convertPicture` makes a JPEG or PNG), and the
 * common code strips them as on Android.
 *
 * Not a share target: iOS puts an app in the share sheet only through a share
 * extension, a second Xcode target with an app group to hand the picture
 * over, which Glorp doesn't have; Settings doesn't offer it here ([canShare]).
 */
object IosPictures : PicturePlatform {
    /** PHPicker holds its delegate weakly: kept here until the picker answers (or the next pick). */
    private var delegate: PickerDelegate? = null

    override val canShare: Boolean get() = false

    override fun pick(onPicked: (PickedPicture?) -> Unit) {
        val top = topController()
        if (top == null) {
            onPicked(PickedPicture(null, "The photo picker couldn't open"))
            return
        }
        val config = PHPickerConfiguration().apply {
            filter = PHPickerFilter.imagesFilter
            selectionLimit = 1
            // The file as it's kept (HEIC stays HEIC), not one the system made more compatible.
            preferredAssetRepresentationMode = PHPickerConfigurationAssetRepresentationModeCurrent
        }
        val picker = PHPickerViewController(configuration = config)
        val d = PickerDelegate { picked ->
            delegate = null
            onPicked(picked)
        }
        delegate = d
        picker.delegate = d
        top.presentViewController(picker, animated = true, completion = null)
    }

    /** No share extension on iOS (see above), so there's nothing to turn on or off. */
    override fun setShareTarget(on: Boolean) = Unit

    private fun topController(): UIViewController? {
        val scenes = UIApplication.sharedApplication.connectedScenes.filterIsInstance<UIWindowScene>()
        val window = scenes.firstNotNullOfOrNull { it.keyWindow } ?: scenes.firstNotNullOfOrNull { it.windows.firstOrNull() as? UIWindow }
        var top = window?.rootViewController ?: return null
        while (true) {
            val next = top.presentedViewController ?: break
            if (next.isBeingDismissed()) break
            top = next
        }
        return top
    }
}

private class PickerDelegate(private val done: (PickedPicture?) -> Unit) : NSObject(), PHPickerViewControllerDelegateProtocol {
    /** Answers once, on the main thread. */
    private var answered = false

    private fun answer(picked: PickedPicture?) {
        dispatch_async(dispatch_get_main_queue()) {
            if (answered) return@dispatch_async
            answered = true
            done(picked)
        }
    }

    override fun picker(picker: PHPickerViewController, didFinishPicking: List<*>) {
        picker.dismissViewControllerAnimated(true, completion = null)
        val result = didFinishPicking.firstOrNull() as? PHPickerResult
        if (result == null) return answer(null)
        read(result.itemProvider)
    }

    private fun read(provider: NSItemProvider) {
        val types = provider.registeredTypeIdentifiers.filterIsInstance<String>()
        // The kinds Glorp takes as they are first, else the file as kept (HEIC …), else any picture.
        val type = types.firstOrNull { it in AS_THEY_ARE }
            ?: types.firstOrNull { it in OTHER_PICTURES }
            ?: "public.image".takeIf { provider.hasItemConformingToTypeIdentifier(it) }
        if (type == null) {
            AppLog.note("upload", "picked item has no picture (${types.joinToString()})")
            return answer(PickedPicture(null, "That isn't a picture Glorp can read"))
        }
        // The completion runs on a queue of its own: the copy is made there, the answer goes to the main thread.
        provider.loadDataRepresentationForTypeIdentifier(type) { data, error ->
            val picked = when {
                data == null -> {
                    AppLog.note("upload", "couldn't read the picture ($type): ${error?.localizedDescription}")
                    PickedPicture(null, "The picture couldn't be opened")
                }
                data.length.toLong() > MAX_UPLOAD -> PickedPicture(null, "The picture is over 50 MB; Glorp uploads pictures up to 50 MB")
                else -> runCatching { PickedPicture(data.toByteArray()) }.getOrElse { PickedPicture(null, "The picture couldn't be opened") }
            }
            answer(picked)
        }
    }

}

// Top level: a Kotlin subclass of an Objective-C class can't have a companion with fields.
/** JPEG, PNG, GIF, WebP: read by the common code as they are. */
private val AS_THEY_ARE = listOf("public.jpeg", "public.png", "com.compuserve.gif", "org.webmproject.webp")

/** What the camera and other apps keep, made a JPEG or PNG by convertPicture (ImageIO). */
private val OTHER_PICTURES = listOf("public.heic", "public.heif", "public.avif", "public.tiff", "com.microsoft.bmp")
