package io.github.strawwaffle.glorp.ui

import io.github.strawwaffle.glorp.diag.AppLog
import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.cinterop.useContents
import platform.Foundation.NSNotification
import platform.Foundation.NSNotificationCenter
import platform.Foundation.NSOperationQueue
import platform.Foundation.NSValue
import platform.UIKit.CGRectValue
import platform.UIKit.UIKeyboardDidHideNotification
import platform.UIKit.UIKeyboardDidShowNotification
import platform.UIKit.UIKeyboardFrameEndUserInfoKey
import platform.UIKit.UIScreen

/**
 * The keyboard's comings and goings in the app's log, with its frame and the
 * screen's size, for problem reports about layouts left wrong after it
 * (turning the phone with it up). Two notifications per keyboard shown; no
 * text, nothing typed.
 */
internal object KeyboardLog {
    private var installed = false

    fun install() {
        if (installed) return
        installed = true
        val center = NSNotificationCenter.defaultCenter
        center.addObserverForName(UIKeyboardDidShowNotification, null, NSOperationQueue.mainQueue) { note(it, "up") }
        center.addObserverForName(UIKeyboardDidHideNotification, null, NSOperationQueue.mainQueue) { note(it, "down") }
    }

    @OptIn(ExperimentalForeignApi::class)
    private fun note(notification: NSNotification?, what: String) {
        val frame = (notification?.userInfo?.get(UIKeyboardFrameEndUserInfoKey) as? NSValue)?.CGRectValue()
            ?.useContents { "${origin.y.toInt()}+${size.height.toInt()}" } ?: "?"
        val screen = UIScreen.mainScreen.bounds.useContents { "${size.width.toInt()}x${size.height.toInt()}" }
        AppLog.note("keyboard", "$what at $frame on $screen")
    }
}
