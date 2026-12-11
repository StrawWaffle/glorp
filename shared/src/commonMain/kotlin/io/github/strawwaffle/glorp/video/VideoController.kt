package io.github.strawwaffle.glorp.video

import kotlinx.coroutines.flow.StateFlow

/** One quality a stream offers. */
data class Quality(
    /** The player's own handle for it, opaque to the controls. */
    val id: String,
    val height: Int,
    val fps: Int?,
) {
    /** As streaming sites write it: "1080p60", "480p". */
    val label: String get() = "${height}p" + (fps?.takeIf { it > 30 }?.toString() ?: "")
}

/** What the controls show. */
data class VideoState(
    val playing: Boolean = false,
    val buffering: Boolean = true,
    val live: Boolean = false,
    /** Live and close to the newest part of the stream. */
    val atLiveEdge: Boolean = true,
    /** Highest first. */
    val qualities: List<Quality> = emptyList(),
    /** The one picked by hand; null lets the player choose. */
    val chosen: Quality? = null,
    /** What is playing right now. */
    val current: Quality? = null,
    /**
     * For recordings: where it is and how long it is, in milliseconds. For a
     * live stream, how far back it can go (its playlist, or the broadcast's
     * recording when there is one) and where in that it is; at the live edge
     * the position is the end.
     */
    val positionMs: Long = 0,
    val durationMs: Long = 0,
    /** A live stream that fell behind is playing faster to get back. */
    val catchingUp: Boolean = false,
    /**
     * Rewound on a live stream: the speed picked to get back to live, which
     * drops to normal on arriving there. 1 is normal speed.
     */
    val catchUpSpeed: Float = 1f,
    /** A recording's speed, as picked ([VideoController.setSpeed]); 1 is normal. */
    val speed: Float = 1f,
    /** The sleep timer: when it pauses, by the phone's clock (epoch ms), or null. */
    val sleepAtMs: Long? = null,
    /** The sleep timer: the place it pauses at (the end of a chapter), or null. */
    val sleepAtPositionMs: Long? = null,
    /**
     * Stopped by an error, or stuck loading, and not coming back by itself:
     * the stream needs looking up again (its address may have expired, or
     * the stream ended).
     */
    val failed: Boolean = false,
    /** AngelThump's servers, when the stream comes from them; empty otherwise. */
    val servers: List<String> = emptyList(),
    /** The server it's coming from now. */
    val server: String? = null,
    /** Whether [server] was picked by hand rather than found fastest. */
    val serverPicked: Boolean = false,
)

/** The controls' view of a player, so one set of controls serves every platform's player. */
interface VideoController {
    val state: StateFlow<VideoState>
    fun play()
    fun pause()
    fun goLive()
    /** Null goes back to choosing automatically. */
    fun choose(quality: Quality?)
    /** Jump to a point: in a recording, or back in a live stream that can be rewound (see [VideoState.durationMs]). */
    fun seekTo(positionMs: Long)
    /** Rewound on a live stream: play at [speed] until back at live, then at normal speed. 1 stops. */
    fun catchUp(speed: Float) {}
    /** A recording only: play at [speed] from now on (1 is normal). */
    fun setSpeed(speed: Float) {}
    /**
     * The sleep timer: pause after [ms] by the clock, or on reaching
     * [positionMs] in the video; null for both turns it off. Kept by the
     * player, so it works with the screen off too.
     */
    fun sleep(ms: Long? = null, positionMs: Long? = null) {}
    /**
     * A speed only while a finger holds the player; null lets go, back to the
     * speed before. On a live stream it catches up as [catchUp] does.
     */
    fun holdSpeed(speed: Float?) {}
    /** Reads the position and how far behind live the player is. Called only while the controls are on screen. */
    fun refresh()
    /** Starts the same stream again, from live, after it [VideoState.failed]. */
    fun restart()
    /** AngelThump only: the server to use; null goes back to the fastest and failing over by itself. */
    fun chooseServer(edge: String?) {}
}
