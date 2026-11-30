package io.github.strawwaffle.glorp.diag

import kotlin.experimental.ExperimentalNativeApi
import kotlinx.cinterop.ExperimentalForeignApi
import kotlin.time.Clock
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import okio.FileSystem
import okio.Path
import okio.Path.Companion.toPath
import platform.Foundation.NSApplicationSupportDirectory
import platform.Foundation.NSFileManager
import platform.Foundation.NSProcessInfo
import platform.Foundation.NSSearchPathForDirectoriesInDomains
import platform.Foundation.NSTemporaryDirectory
import platform.Foundation.NSThread
import platform.Foundation.NSUserDomainMask

/**
 * Saves a Kotlin crash to the app's Application Support folder before the
 * app ends, as Android's `Crashes` does, so the next start can offer to
 * report it. Only the last one is kept, and nothing leaves the phone unless
 * the user sends it.
 *
 * Only Kotlin exceptions are caught (Kotlin/Native's unhandled exception hook:
 * a throw nothing catches, on any thread or in a coroutine). A crash in native
 * code (Objective-C, Swift, a signal) isn't saved: that's a known gap.
 */
object Crashes {
    private var installed = false

    @OptIn(ExperimentalForeignApi::class)
    private val file: Path by lazy {
        val dir = (NSSearchPathForDirectoriesInDomains(NSApplicationSupportDirectory, NSUserDomainMask, true).firstOrNull() as? String)
            ?: NSTemporaryDirectory()
        NSFileManager.defaultManager.createDirectoryAtPath(dir, withIntermediateDirectories = true, attributes = null, error = null)
        "$dir/last-crash.txt".toPath()
    }

    @OptIn(ExperimentalNativeApi::class)
    fun install(version: String) {
        if (installed) return
        installed = true
        val path = file
        var previous: ReportUnhandledExceptionHook? = null
        previous = setUnhandledExceptionHook { error ->
            val thread = if (NSThread.isMainThread) "main" else "background"
            runCatching {
                FileSystem.SYSTEM.write(path) {
                    writeUtf8(crashText(error, thread, version, Clock.System.now().toString(), AppLog.lines()))
                }
            }
            println("Glorp crash: ${error::class.qualifiedName}: ${error.message}")
            error.printStackTrace()
            previous?.invoke(error)
        }
    }

    fun read(): String? = runCatching {
        if (FileSystem.SYSTEM.exists(file)) FileSystem.SYSTEM.read(file) { readUtf8() } else null
    }.getOrNull()

    fun clear() {
        runCatching { FileSystem.SYSTEM.delete(file) }
    }

    /**
     * With `GLORP_CRASH_TEST` in the launch environment (the Actions workflow
     * sets it through `SIMCTL_CHILD_GLORP_CRASH_TEST`), crashes from a
     * coroutine a few seconds in, to try the crash report.
     */
    fun crashTestIfAsked() {
        if (NSProcessInfo.processInfo.environment["GLORP_CRASH_TEST"] == null) return
        AppLog.note("app", "crash test asked for")
        MainScope().launch {
            delay(4_000)
            error("Crash test (GLORP_CRASH_TEST)")
        }
    }
}
