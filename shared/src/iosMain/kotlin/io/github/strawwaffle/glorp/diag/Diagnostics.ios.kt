package io.github.strawwaffle.glorp.diag

import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.cinterop.alloc
import kotlinx.cinterop.memScoped
import kotlinx.cinterop.ptr
import kotlinx.cinterop.toKString
import platform.Foundation.NSBundle
import platform.Foundation.NSProcessInfo
import platform.UIKit.UIDevice
import platform.posix.uname
import platform.posix.utsname

/**
 * Problem reports on iOS: the version from the app's bundle, the model and
 * system (such as "iPhone15,2, iOS 18.1"), and the last crash [Crashes] saved.
 * First used on the main thread (UIDevice wants it).
 */
object IosDiagnostics : Diagnostics {
    override val app = "ios"

    /**
     * CFBundleShortVersionString (Glorp's version, `glorp.version`), with the
     * build number when it differs: "0.1.67-b12" for the 12th Actions build.
     */
    override val version: String = run {
        val info = NSBundle.mainBundle.infoDictionary
        val short = (info?.get("CFBundleShortVersionString") as? String)?.takeIf { it.isNotBlank() } ?: "0.0"
        val build = info?.get("CFBundleVersion") as? String
        if (build.isNullOrBlank() || build == short || !build.all(Char::isDigit)) short else "$short-b$build"
    }

    override val device: String = run {
        val simulated = NSProcessInfo.processInfo.environment["SIMULATOR_MODEL_IDENTIFIER"] as? String
        val model = simulated?.let { "$it (simulator)" } ?: machine()
        val system = UIDevice.currentDevice
        "$model, ${system.systemName} ${system.systemVersion}"
    }

    override fun lastCrash(): String? = Crashes.read()

    override fun clearCrash() = Crashes.clear()
}

/** The hardware model, such as "iPhone15,2". */
@OptIn(ExperimentalForeignApi::class)
private fun machine(): String = memScoped {
    val name = alloc<utsname>()
    if (uname(name.ptr) == 0) name.machine.toKString().ifBlank { "iPhone" } else "iPhone"
}
