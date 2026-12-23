package io.github.strawwaffle.glorp.video

import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.cinterop.autoreleasepool
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Runnable
import platform.Foundation.NSCondition
import platform.Foundation.NSThread
import kotlin.coroutines.CoroutineContext

/**
 * A thread of its own with a 16 MB stack, as on Android. A plain
 * `newSingleThreadContext` gets iOS's 512 KB for secondary threads, while
 * the engine is told it has 8 MB (`maxStackSize` in PluginRuntime): the
 * plugin's deep calls would run off the real stack and crash the app rather
 * than end in a JavaScript error.
 *
 * Idle, the thread sleeps on a condition: no CPU. The stack is address
 * space; only the pages the plugin touches are memory.
 */
internal actual val jsThread: CoroutineDispatcher = StackThreadDispatcher("glorp-js", 16uL * 1024uL * 1024uL)

@OptIn(ExperimentalForeignApi::class, kotlinx.cinterop.BetaInteropApi::class)
private class StackThreadDispatcher(threadName: String, stackBytes: ULong) : CoroutineDispatcher() {
    private val lock = NSCondition()
    private val queue = ArrayDeque<Runnable>()

    init {
        NSThread {
            while (true) {
                lock.lock()
                while (queue.isEmpty()) lock.wait()
                val task = queue.removeFirst()
                lock.unlock()
                // Objective-C objects the HTTP client makes on this thread are let go after each task.
                autoreleasepool { task.run() }
            }
        }.apply {
            name = threadName
            stackSize = stackBytes
            start()
        }
    }

    override fun dispatch(context: CoroutineContext, block: Runnable) {
        lock.lock()
        queue.addLast(block)
        lock.signal()
        lock.unlock()
    }
}
