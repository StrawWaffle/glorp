package io.github.strawwaffle.glorp.diag

import android.app.ActivityManager
import android.content.ComponentCallbacks2
import android.content.Context
import android.content.res.Configuration

private var installed = false

/**
 * Tells [Memory] how much memory the device has and passes the system's
 * `onTrimMemory` and `onLowMemory` on, for the whole process (a stream may
 * play on in the background with no activity). Once per process.
 */
fun installMemoryHooks(context: Context) {
    if (installed) return
    installed = true
    val app = context.applicationContext
    val manager = app.getSystemService(ActivityManager::class.java)
    val info = ActivityManager.MemoryInfo().also { manager?.getMemoryInfo(it) }
    Memory.small = manager?.isLowRamDevice == true || info.totalMem in 1 until Memory.SMALL_BYTES
    app.registerComponentCallbacks(object : ComponentCallbacks2 {
        @Suppress("DEPRECATION")
        override fun onTrimMemory(level: Int) {
            when {
                level >= ComponentCallbacks2.TRIM_MEMORY_BACKGROUND -> Memory.trim(Memory.Trim.Background)
                level >= ComponentCallbacks2.TRIM_MEMORY_UI_HIDDEN -> Memory.trim(Memory.Trim.Hidden)
                level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW -> Memory.trim(Memory.Trim.RunningLow)
            }
        }

        override fun onLowMemory() = Memory.trim(Memory.Trim.Background)

        override fun onConfigurationChanged(newConfig: Configuration) {}
    })
}
