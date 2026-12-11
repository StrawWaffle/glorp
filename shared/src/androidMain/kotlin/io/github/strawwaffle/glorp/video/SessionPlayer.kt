package io.github.strawwaffle.glorp.video

import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.ForwardingPlayer
import androidx.media3.common.ForwardingSimpleBasePlayer
import androidx.media3.exoplayer.source.ForwardingTimeline
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.common.Timeline
import androidx.media3.common.util.UnstableApi
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.launch

/**
 * The player as the media session sees it: the notification, the lock screen,
 * headset buttons and a car. It shows [NowPlaying]'s title, artist and picture
 * (a DGG Radio track as it changes, with the screen off too), and its next and
 * previous buttons switch streams ([NowPlaying.next]) rather than seek. The
 * stream itself is untouched: only what the session reads is changed.
 */
@OptIn(UnstableApi::class)
class SessionPlayer(player: Player) : ForwardingSimpleBasePlayer(NoWallClockUnlessLive(player)) {
    private val scope = MainScope()
    private var shown: NowPlayingInfo? = null
    private var canStep = false

    init {
        scope.launch {
            combine(NowPlaying.info, NowPlaying.canStep) { info, step -> info to step }.collect { (info, step) ->
                shown = info
                canStep = step
                invalidateState()
            }
        }
    }

    override fun getState(): State {
        val state = super.getState()
        val info = shown
        val commands = if (!canStep) state.availableCommands else state.availableCommands.buildUpon()
            .addAll(Player.COMMAND_SEEK_TO_NEXT, Player.COMMAND_SEEK_TO_PREVIOUS, Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM, Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM)
            .build()
        val builder = state.buildUpon().setAvailableCommands(commands)
        if (info != null) {
            val metadata = MediaMetadata.Builder()
                .setTitle(info.title)
                .setArtist(info.artist)
                .setAlbumTitle(info.album)
                .setArtworkUri(info.artworkUrl?.let(Uri::parse))
                .build()
            builder.setPlaylist(state.playlist.map { it.buildUpon().setMediaMetadata(metadata).build() })
        }
        return builder.build()
    }

    override fun handleSeek(mediaItemIndex: Int, positionMs: Long, seekCommand: Int): ListenableFuture<*> = when (seekCommand) {
        Player.COMMAND_SEEK_TO_NEXT, Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM -> { NowPlaying.next(); Futures.immediateVoidFuture() }
        Player.COMMAND_SEEK_TO_PREVIOUS, Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM -> { NowPlaying.previous(); Futures.immediateVoidFuture() }
        else -> super.handleSeek(mediaItemIndex, positionMs, seekCommand)
    }

    /** Stops following [NowPlaying]; the player itself is released by its owner. */
    fun close() = scope.cancel()
}

/**
 * The player with a timeline whose windows drop their wall-clock times
 * (`presentationStartTimeMs`, `windowStartTimeMs`, `elapsedRealtimeEpochOffsetMs`)
 * when they have no live configuration. A recording with
 * `EXT-X-PROGRAM-DATE-TIME` (a DGG DVR one) has those times but isn't live, and
 * Media3 1.11's `SimpleBasePlayer.MediaItemData` refuses them without a live
 * configuration, so [ForwardingSimpleBasePlayer] would throw on its state.
 */
@OptIn(UnstableApi::class)
private class NoWallClockUnlessLive(player: Player) : ForwardingPlayer(player) {
    override fun getCurrentTimeline(): Timeline {
        val timeline = super.getCurrentTimeline()
        return if (timeline.isEmpty) timeline else object : ForwardingTimeline(timeline) {
            override fun getWindow(windowIndex: Int, window: Window, defaultPositionProjectionUs: Long): Window {
                super.getWindow(windowIndex, window, defaultPositionProjectionUs)
                if (window.liveConfiguration == null) {
                    window.presentationStartTimeMs = C.TIME_UNSET
                    window.windowStartTimeMs = C.TIME_UNSET
                    window.elapsedRealtimeEpochOffsetMs = C.TIME_UNSET
                }
                return window
            }
        }
    }
}
