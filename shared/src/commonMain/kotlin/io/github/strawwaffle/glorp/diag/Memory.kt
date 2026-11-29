package io.github.strawwaffle.glorp.diag

/**
 * How much memory the device has, and the system asking for some back.
 *
 * The platform fills in [small] at start and calls [trim] when the system is
 * short of memory (Android's `onTrimMemory` and `onLowMemory`; see
 * `installMemoryHooks`). Whatever holds memory it can get back cheaply
 * registers with [onTrim]: the idle YouTube plugin, the emote pictures chat
 * holds on to. Coil's own caches trim themselves.
 */
object Memory {
    /**
     * A device with little memory: Android's low-RAM flag, or less than
     * [SMALL_BYTES] in all. Caches are kept smaller there.
     */
    var small: Boolean = false

    /** How short memory is, from mild to severe. */
    enum class Trim {
        /** The app is in front and the system is running low. */
        RunningLow,

        /** The app has left the screen: let go of what's cheap to make again. */
        Hidden,

        /** In the background, or about to be killed: let go of everything that can be. */
        Background,
    }

    private val trimmers = ArrayList<(Trim) -> Unit>()

    /** Calls [trim] each time memory is short, until the returned function is called. */
    fun onTrim(trim: (Trim) -> Unit): () -> Unit {
        trimmers += trim
        return { trimmers -= trim }
    }

    /** Called by the platform, on the main thread. */
    fun trim(level: Trim) {
        AppLog.note("memory", "asked to trim: $level")
        trimmers.toList().forEach { it(level) }
    }

    const val SMALL_BYTES = 3L * 1024 * 1024 * 1024
}
