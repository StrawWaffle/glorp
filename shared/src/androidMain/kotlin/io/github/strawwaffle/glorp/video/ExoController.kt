package io.github.strawwaffle.glorp.video

import io.github.strawwaffle.glorp.diag.AppLog
import androidx.annotation.OptIn
import android.os.Handler
import android.os.Looper
import androidx.media3.common.C
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.TrackSelectionOverride
import androidx.media3.common.Tracks
import androidx.media3.common.VideoSize
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.HttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.MediaSource
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlin.math.roundToInt

/**
 * A live stream's two sources, for a stream whose broadcast is recorded as it
 * goes (Kick): its live playlist, which reaches back half a minute, and the
 * recording, which reaches back to the start.
 */
@OptIn(UnstableApi::class)
class RewindSources(val live: () -> MediaSource, val recording: (LiveRecording) -> MediaSource)

/** [VideoController] over an ExoPlayer. Call [release] instead of releasing the player. */
@OptIn(UnstableApi::class)
class ExoController(
    private val player: ExoPlayer,
    private val edges: EdgeChoice? = null,
    private val sources: RewindSources? = null,
) : VideoController {
    private val _state = MutableStateFlow(VideoState().withServer())

    /** AngelThump's servers and the one in use, when the stream comes from them. */
    private fun VideoState.withServer(): VideoState {
        val current = edges?.current ?: return this
        return copy(servers = AngelThumpEdges.all, server = current, serverPicked = edges.manual)
    }

    override fun chooseServer(edge: String?) {
        val choice = edges ?: return
        if (edge == null) {
            choice.manual = false
        } else if (AngelThumpEdges.isEdge(edge)) {
            choice.current = edge
            choice.manual = true
        }
        AngelThumpEdges.prefer(edge)
        _state.update { it.withServer() }
    }
    override val state: StateFlow<VideoState> = _state.asStateFlow()

    private val listener = object : Player.Listener {
        override fun onIsPlayingChanged(isPlaying: Boolean) {
            _state.update { it.copy(playing = isPlaying) }
        }

        override fun onPlaybackStateChanged(playbackState: Int) {
            _state.update { it.copy(buffering = playbackState == Player.STATE_BUFFERING || playbackState == Player.STATE_IDLE) }
            if (playbackState == Player.STATE_READY) {
                // Retries count again only once it has played a while: a stream
                // that keeps failing right after starting gives up in the end.
                handler.removeCallbacks(steady)
                handler.postDelayed(steady, 30_000)
                _state.update { it.copy(failed = false) }
            } else {
                handler.removeCallbacks(steady)
            }
            // The recording played to its end (the broadcast ended, or it
            // caught up): live again, which says offline if it is.
            if (playbackState == Player.STATE_ENDED && onRecording) backToLive()
            // A live stream that ended (its playlist closed): as good as gone,
            // so it's looked up again and shows as offline.
            else if (playbackState == Player.STATE_ENDED && wasLive) fail()
            watchLoading()
        }

        override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) = watchLoading()

        override fun onPlayerError(error: PlaybackException) {
            handler.removeCallbacks(retry)
            AppLog.note("player", "${error.errorCodeName}, retries $retries", error)
            // A live stream fallen too far behind: jump back to live.
            if (error.errorCode == PlaybackException.ERROR_CODE_BEHIND_LIVE_WINDOW) {
                player.seekToDefaultPosition()
                player.prepare()
                return
            }
            // A dropped connection may come straight back: try the same
            // address a couple of times. Refused outright (an expired
            // address, a stream that ended), or still failing, it needs
            // looking up again, which the screen does.
            val refused = (error.cause as? HttpDataSource.InvalidResponseCodeException)?.responseCode in 400..499
            if (!refused && retries < IN_PLACE_RETRIES) {
                retries++
                retrying = true
                handler.postDelayed(retry, 2_000L * retries)
            } else if (onRecording) {
                // The recording failed: back to live, rewinding only as far as its playlist reaches.
                AppLog.note("player", "the recording failed; back to live")
                recording = null
                backToLive()
            } else {
                fail()
            }
        }

        override fun onTracksChanged(tracks: Tracks) {
            val found = qualities(tracks)
            _state.update { it.copy(qualities = found, live = player.isCurrentMediaItemLive) }
            // Switched between live and the recording: the quality picked by hand, if the other has it.
            val wanted = rechoose ?: return
            if (found.isEmpty()) return
            rechoose = null
            choose(found.firstOrNull { it.label == wanted.label })
        }

        override fun onVideoSizeChanged(videoSize: VideoSize) {
            _state.update { it.copy(current = playingQuality()) }
        }

        override fun onTimelineChanged(timeline: androidx.media3.common.Timeline, reason: Int) {
            if (player.isCurrentMediaItemLive) wasLive = true
            handOffAt?.let { wall ->
                if (onRecording || timeline.isEmpty) return@let
                timeline.getWindow(player.currentMediaItemIndex, window)
                // The first timeline is a stand-in, without the playlist's times yet.
                if (window.isPlaceholder) return@let
                handOffAt = null
                val start = window.windowStartTimeMs
                if (start == C.TIME_UNSET) return@let
                // Where the recording was; if the live playlist no longer
                // holds that, its oldest moment (a second in, as the window moves on).
                val at = (wall - start).coerceIn(1_000, window.defaultPositionMs)
                player.seekTo(at)
                AppLog.note("player", "back on the live playlist ${(wall - start - at) / 1000.0} s from where the recording was")
            }
            _state.update { it.copy(live = player.isCurrentMediaItemLive) }
        }
    }

    init {
        player.addListener(listener)
    }

    private val handler = Handler(Looper.getMainLooper())
    private var retries = 0

    // Was live: it no longer says so once its playlist has closed.
    private var wasLive = false

    /** Between a dropped connection and trying it again: not playing, but meaning to. */
    var retrying = false
        private set

    private val steady = Runnable { retries = 0 }

    private val retry = Runnable {
        retrying = false
        if (player.playbackState == Player.STATE_IDLE) player.prepare()
    }

    /** Loading for too long while meant to be playing: as good as failed. */
    private val stuck = Runnable { fail() }

    private fun watchLoading() {
        handler.removeCallbacks(stuck)
        if (player.playbackState == Player.STATE_BUFFERING && player.playWhenReady) {
            handler.postDelayed(stuck, STUCK_AFTER_MS)
        }
    }

    private fun fail() {
        handler.removeCallbacks(stuck)
        handler.removeCallbacks(retry)
        retrying = false
        // Nothing more to fetch until the screen decides what to do.
        player.stop()
        _state.update { it.copy(failed = true, playing = false) }
    }

    override fun restart() {
        handler.removeCallbacks(retry)
        retrying = false
        retries = 0
        stopCatchUp()
        _state.update { it.copy(failed = false) }
        if (onRecording) {
            backToLive()
            player.playWhenReady = true
            return
        }
        player.stop()
        if (player.isCurrentMediaItemLive || player.isCurrentMediaItemDynamic) player.seekToDefaultPosition()
        player.playWhenReady = true
        player.prepare()
    }

    override fun play() {
        // Resuming a live stream picks up where it paused; the LIVE mark shows
        // how far behind that is, and one tap goes back.
        if (_state.value.failed) return restart()
        if (player.playbackState == Player.STATE_IDLE) player.prepare()
        player.play()
    }

    override fun pause() = player.pause()

    override fun goLive() {
        stopCatchUp()
        if (onRecording) backToLive() else player.seekToDefaultPosition()
        player.play()
        refresh()
    }

    // ---- Rewinding a live stream, and catching up ----

    /** The broadcast's recording, once found. */
    private var recording: LiveRecording? = null

    val hasRecording: Boolean get() = recording != null

    /** Playing the recording rather than the live playlist. */
    private var onRecording = false

    /** A quality picked by hand, to pick again once the other source's tracks are known. */
    private var rechoose: Quality? = null

    /** The broadcast's recording is there: the timeline reaches back to its start. */
    fun offerRecording(found: LiveRecording) {
        if (sources == null || recording?.url == found.url) return
        recording = found
        AppLog.note("player", "the broadcast's recording is there; rewinding reaches its start")
        refresh()
    }

    /** How much of the broadcast the recording holds by now, by the clock. */
    private fun recordedMs(found: LiveRecording): Long =
        (System.currentTimeMillis() - found.startedAtMs - RECORDING_LAG_MS).coerceAtLeast(0)

    private fun switchToRecording(atMs: Long) {
        val found = recording ?: return
        val made = sources ?: return
        AppLog.note("player", "rewinding into the recording, ${atMs / 1000} s from the start")
        rechoose = _state.value.chosen
        handOffAt = null
        onRecording = true
        // The recording's start is sought just after 0: some players take 0 in a growing playlist as its end.
        player.setMediaSource(made.recording(found), atMs.coerceAtLeast(100))
        player.prepare()
        watchCatchUp()
    }

    /**
     * The wall-clock moment the recording was at when it handed over to the
     * live playlist, for that playlist to start from once it's loaded.
     */
    private var handOffAt: Long? = null

    /**
     * Where the recording plays, by the wall clock both playlists stamp
     * their segments with (`#EXT-X-PROGRAM-DATE-TIME`); null without it.
     */
    private fun recordingWallMs(): Long? {
        if (!onRecording || player.currentTimeline.isEmpty) return null
        player.currentTimeline.getWindow(player.currentMediaItemIndex, window)
        if (window.windowStartTimeMs == C.TIME_UNSET) return null
        return window.windowStartTimeMs + player.currentPosition
    }

    /**
     * Catching up on the recording, it hands over to the live playlist while
     * that still holds the same moment, and carries on catching up there: no
     * jump to the live point.
     */
    private fun handOff(wallMs: Long) {
        val made = sources ?: return
        AppLog.note("player", "catching up: handing over to the live playlist ${(System.currentTimeMillis() - wallMs) / 1000} s behind")
        onRecording = false
        handOffAt = wallMs
        rechoose = _state.value.chosen
        player.setMediaSource(made.live())
        player.prepare()
        player.play()
        watchCatchUp()
    }

    private fun backToLive() {
        val made = sources ?: return
        stopCatchUp()
        handOffAt = null
        onRecording = false
        rechoose = _state.value.chosen
        player.setMediaSource(made.live())
        player.prepare()
    }

    override fun catchUp(speed: Float) {
        if (speed <= 1f) return stopCatchUp()
        val s = speed.coerceAtMost(MAX_CATCH_UP)
        // A speed of its own turns off Media3's live speed control until it's back to 1.
        player.setPlaybackSpeed(s)
        _state.update { it.copy(catchUpSpeed = s) }
        watchCatchUp()
    }

    override fun setSpeed(speed: Float) {
        if (_state.value.live) return
        val s = speed.coerceIn(MIN_SPEED, MAX_CATCH_UP)
        // Held, letting go comes back to the new speed.
        if (heldFrom != null) heldFrom = s else player.setPlaybackSpeed(s)
        _state.update { it.copy(speed = s) }
    }

    private val sleepNow = Runnable { fallAsleep() }
    private var sleepMessage: androidx.media3.exoplayer.PlayerMessage? = null

    override fun sleep(ms: Long?, positionMs: Long?) {
        handler.removeCallbacks(sleepNow)
        sleepMessage?.cancel()
        sleepMessage = null
        if (ms != null) handler.postDelayed(sleepNow, ms)
        // Delivered on the main thread as playback reaches the place; a seek past it skips it.
        if (positionMs != null) sleepMessage = player.createMessage { _, _ -> fallAsleep() }
            .setLooper(Looper.getMainLooper())
            .setPosition(positionMs)
            .setDeleteAfterDelivery(true)
            .send()
        _state.update { it.copy(sleepAtMs = ms?.let { System.currentTimeMillis() + it }, sleepAtPositionMs = positionMs) }
    }

    private fun fallAsleep() {
        AppLog.note("player", "sleep timer: paused")
        sleep()
        player.pause()
    }

    /** The speed before a finger started holding the player. */
    private var heldFrom: Float? = null

    override fun holdSpeed(speed: Float?) {
        val live = _state.value.live
        if (speed == null) {
            val back = heldFrom ?: return
            heldFrom = null
            if (live) catchUp(back) else player.setPlaybackSpeed(back)
            return
        }
        if (heldFrom == null) heldFrom = if (live) _state.value.catchUpSpeed else player.playbackParameters.speed
        if (live) catchUp(speed) else player.setPlaybackSpeed(speed.coerceAtMost(MAX_CATCH_UP))
    }

    private fun stopCatchUp() {
        handler.removeCallbacks(catchUpTick)
        // A recording goes back to the speed picked for it, a live stream to normal.
        val normal = if (_state.value.live) 1f else _state.value.speed
        if (player.playbackParameters.speed != normal) player.setPlaybackSpeed(normal)
        _state.update { it.copy(catchUpSpeed = 1f) }
    }

    private fun watchCatchUp() {
        handler.removeCallbacks(catchUpTick)
        handler.postDelayed(catchUpTick, 1_000)
    }

    /**
     * Once a second, only while catching up or on the recording: arrived at
     * live? Then normal speed, and the live playlist again. On the recording
     * that's a few seconds from its end, which trails live by ten or more.
     */
    private val catchUpTick = object : Runnable {
        override fun run() {
            if (_state.value.catchUpSpeed <= 1f && !onRecording) return
            val wall = recordingWallMs()
            if (wall != null) {
                // Close enough for the live playlist to hold this moment, or
                // at the recording's very end (stalled there, perhaps): carry
                // on there. The live playlist reaches only a few seconds further back.
                val near = player.isPlaying && _state.value.catchUpSpeed > 1f && System.currentTimeMillis() - wall <= HAND_OFF_MS
                val end = player.playWhenReady && player.duration != C.TIME_UNSET && player.currentPosition >= player.duration - 1_500
                if (near || end) return handOff(wall)
            } else if (player.isPlaying && caughtUp()) return goLive()
            handler.postDelayed(this, 1_000)
        }
    }

    private fun caughtUp(): Boolean {
        if (onRecording) {
            val end = player.duration.takeIf { it != C.TIME_UNSET } ?: return false
            return player.currentPosition >= end - RECORDING_END_MS
        }
        if (!player.isCurrentMediaItemLive || player.currentTimeline.isEmpty) return true
        player.currentTimeline.getWindow(player.currentMediaItemIndex, window)
        return player.currentPosition >= window.defaultPositionMs - CAUGHT_UP_MS
    }

    override fun choose(quality: Quality?) {
        val builder = player.trackSelectionParameters.buildUpon().clearOverridesOfType(C.TRACK_TYPE_VIDEO)
        if (quality != null) {
            val (group, track) = quality.id.split(':').map(String::toInt)
            val tracks = player.currentTracks.groups.getOrNull(group) ?: return
            builder.setOverrideForType(TrackSelectionOverride(tracks.mediaTrackGroup, track))
        }
        player.trackSelectionParameters = builder.build()
        _state.update { it.copy(chosen = quality) }
    }

    override fun seekTo(positionMs: Long) {
        val found = recording
        when {
            found == null || sources == null -> player.seekTo(positionMs)
            onRecording -> {
                val end = player.duration.takeIf { it != C.TIME_UNSET } ?: recordedMs(found)
                if (positionMs >= end - RECORDING_END_MS) goLive() else player.seekTo(positionMs.coerceAtLeast(100))
            }
            else -> {
                // On the live playlist: as far back as it reaches, stay on it; further, the recording.
                val back = recordedMs(found) - positionMs
                val reach = if (player.currentTimeline.isEmpty) 0
                else player.currentTimeline.getWindow(player.currentMediaItemIndex, window).defaultPositionMs
                when {
                    back <= LIVE_EDGE_MS -> goLive()
                    back < reach - LIVE_EDGE_MS -> player.seekTo(reach - back)
                    else -> switchToRecording(positionMs)
                }
            }
        }
        refresh()
    }

    override fun refresh() {
        // How far the playhead is behind where the player joins a live stream,
        // measured in the stream's own time. (`currentLiveOffset` compares the
        // stream's timestamps with the phone's clock, and is off by however
        // much the clock is.)
        val live = player.isCurrentMediaItemLive || onRecording
        var atEdge = true
        // For a live stream this is how far back its playlist reaches; for a
        // recording, its length.
        var duration = player.duration.takeIf { it != C.TIME_UNSET && player.isCurrentMediaItemSeekable } ?: 0
        var position = player.currentPosition
        val found = recording
        if (onRecording && found != null) {
            // The broadcast so far, of which the recording holds all but the last few seconds.
            atEdge = false
            duration = maxOf(recordedMs(found), duration)
        } else if (live && !player.currentTimeline.isEmpty) {
            player.currentTimeline.getWindow(player.currentMediaItemIndex, window)
            atEdge = player.currentPosition >= window.defaultPositionMs - LIVE_EDGE_MS
            if (found != null) {
                // The whole broadcast, with the live playlist's half minute at its end.
                val behind = (window.defaultPositionMs - player.currentPosition).coerceAtLeast(0)
                duration = recordedMs(found)
                position = (duration - behind).coerceAtLeast(0)
            }
        }
        _state.update { it.copy(atLiveEdge = atEdge, live = live, positionMs = position, durationMs = duration, catchingUp = catchingUp(live)).withServer() }
    }

    private val window = androidx.media3.common.Timeline.Window()

    private var lastOffsetMs = C.TIME_UNSET
    private var lastOffsetAt = 0L

    /**
     * Whether the live offset is shrinking faster than time passes: Media3
     * speeds a live stream up without reporting it as the player's speed,
     * so it's read off the offset between two refreshes.
     */
    private fun catchingUp(live: Boolean): Boolean {
        val offset = if (live && player.isPlaying) player.currentLiveOffset else C.TIME_UNSET
        val now = android.os.SystemClock.elapsedRealtime()
        val previous = lastOffsetMs
        val since = now - lastOffsetAt
        lastOffsetMs = offset
        lastOffsetAt = now
        if (offset == C.TIME_UNSET || previous == C.TIME_UNSET || since !in 500..3_000) return false
        // Gaining more than a tenth of a second each second on live.
        return (previous - offset) * 10 > since
    }

    fun release() {
        handler.removeCallbacksAndMessages(null)
        sleepMessage?.cancel()
        player.removeListener(listener)
        player.release()
    }

    private fun qualities(tracks: Tracks): List<Quality> =
        tracks.groups.withIndex()
            .filter { (_, group) -> group.type == C.TRACK_TYPE_VIDEO }
            .flatMap { (g, group) ->
                (0 until group.length).filter(group::isTrackSupported).mapNotNull { t ->
                    val format = group.getTrackFormat(t)
                    if (format.height <= 0) null
                    else Quality("$g:$t", format.height, format.frameRate.takeIf { it > 0 }?.roundToInt())
                }
            }
            .distinctBy { it.label }
            .sortedWith(compareByDescending<Quality> { it.height }.thenByDescending { it.fps ?: 0 })

    private fun playingQuality(): Quality? {
        val format = player.videoFormat ?: return null
        if (format.height <= 0) return null
        return Quality("", format.height, format.frameRate.takeIf { it > 0 }?.roundToInt())
    }

    private companion object {
        // A few seconds of slack: buffering stalls put a stream a little behind
        // without it being worth a "go live".
        const val LIVE_EDGE_MS = 8_000L

        /** How far a recording's end trails the broadcast (kickstiny measured 0-13 s on Kick). */
        const val RECORDING_LAG_MS = 10_000L

        /** This close to the recording's end counts as caught up. */
        const val RECORDING_END_MS = 6_000L

        /**
         * Catching up on the recording, this close to live (by the wall clock)
         * it moves to the live playlist, which holds about the last half
         * minute. Kick's recording, as played, ends about 25 s behind.
         */
        const val HAND_OFF_MS = 26_000L

        /** This close to the live edge, catching up stops. */
        const val CAUGHT_UP_MS = 2_000L

        /** The fastest catch-up offered, and the fastest a held finger plays. */
        const val MAX_CATCH_UP = 3f
        const val MIN_SPEED = 0.5f

        /** Tries of the same address after an error, before looking the stream up again. */
        const val IN_PLACE_RETRIES = 2

        /** Loading this long without playing counts as failed. */
        const val STUCK_AFTER_MS = 25_000L
    }
}
