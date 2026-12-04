package io.github.strawwaffle.glorp.diag

import kotlin.experimental.ExperimentalNativeApi
import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.cinterop.staticCFunction
import kotlin.time.Clock
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import okio.FileSystem
import okio.Path
import okio.Path.Companion.toPath
import platform.Foundation.NSApplicationSupportDirectory
import platform.Foundation.NSException
import platform.Foundation.NSSetUncaughtExceptionHandler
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
 * Kotlin exceptions are caught by Kotlin/Native's unhandled exception hook
 * (a throw nothing catches, on any thread or in a coroutine), and
 * Objective-C exceptions nothing catches (UIKit's, AVFoundation's) by
 * Foundation's uncaught exception handler, with their name, reason and call
 * stack. A crash that is neither (a signal, Swift's own traps) isn't saved:
 * that's a known gap.
 */
object Crashes {
    private var installed = false
    private var version = ""

    @OptIn(ExperimentalForeignApi::class)
    private val file: Path by lazy {
        val dir = (NSSearchPathForDirectoriesInDomains(NSApplicationSupportDirectory, NSUserDomainMask, true).firstOrNull() as? String)
            ?: NSTemporaryDirectory()
        NSFileManager.defaultManager.createDirectoryAtPath(dir, withIntermediateDirectories = true, attributes = null, error = null)
        "$dir/last-crash.txt".toPath()
    }

    @OptIn(ExperimentalNativeApi::class, ExperimentalForeignApi::class)
    fun install(version: String) {
        if (installed) return
        installed = true
        this.version = version
        val path = file
        NSSetUncaughtExceptionHandler(staticCFunction { e: NSException? -> saveNative(e) })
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

    /** An Objective-C exception, written as a Kotlin one is (see [crashText]). */
    private fun saveNative(e: NSException?) {
        val thread = if (NSThread.isMainThread) "main" else "background"
        val text = buildString {
            append("Exception: NSException ").append(e?.name ?: "?").append(": ")
                .append(redact(e?.reason.orEmpty()).take(300)).append('\n')
            append("Thread: ").append(thread).append(", Glorp ").append(version).append(", at ").append(Clock.System.now().toString()).append('\n')
            e?.callStackSymbols?.take(40)?.forEach { append("    at ").append(redact(it.toString())).append('\n') }
            val log = AppLog.lines()
            if (log.isNotEmpty()) {
                append("\nLog before it (UTC):\n")
                log.takeLast(60).forEach { append(it).append('\n') }
            }
        }
        runCatching { FileSystem.SYSTEM.write(file) { writeUtf8(text) } }
        println("Glorp crash: NSException ${e?.name}: ${e?.reason}")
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
