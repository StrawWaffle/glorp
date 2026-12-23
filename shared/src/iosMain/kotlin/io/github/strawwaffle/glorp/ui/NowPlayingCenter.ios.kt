package io.github.strawwaffle.glorp.ui

import io.github.strawwaffle.glorp.video.NowPlaying
import io.github.strawwaffle.glorp.video.NowPlayingInfo
import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import platform.AVFoundation.AVPlayer
import platform.AVFoundation.AVPlayerItem
import platform.AVFoundation.AVURLAsset
import platform.AVFoundation.replaceCurrentItemWithPlayerItem
import platform.AVFoundation.pause
import platform.AVFoundation.play
import platform.AVFoundation.rate
import platform.AVFoundation.seekToTime
import platform.Foundation.NSData
import platform.Foundation.NSNumber
import platform.Foundation.NSURL
import platform.Foundation.dataWithContentsOfURL
import platform.MediaPlayer.MPMediaItemArtwork
import platform.MediaPlayer.MPMediaItemPropertyAlbumTitle
import platform.MediaPlayer.MPMediaItemPropertyArtist
import platform.MediaPlayer.MPMediaItemPropertyArtwork
import platform.MediaPlayer.MPMediaItemPropertyTitle
import platform.MediaPlayer.MPNowPlayingInfoCenter
import platform.MediaPlayer.MPNowPlayingInfoPropertyIsLiveStream
import platform.MediaPlayer.MPRemoteCommand
import platform.MediaPlayer.MPRemoteCommandCenter
import platform.MediaPlayer.MPRemoteCommandHandlerStatusSuccess
import platform.UIKit.UIImage

/**
 * The lock screen, Control Center and a car (CarPlay, Bluetooth) for the
 * native player: [NowPlaying]'s title, artist and picture (a DGG Radio track
 * as it changes, with the screen off too), play and pause, and next and
 * previous switching streams. One player at a time: the one that [attach]ed
 * last.
 */
@OptIn(ExperimentalForeignApi::class)
internal object NowPlayingCenter {
    private var player: AVPlayer? = null
    private var scope: CoroutineScope? = null
    private val targets = ArrayList<Pair<MPRemoteCommand, Any>>()
    private var artworkUrl: String? = null
    private var artwork: MPMediaItemArtwork? = null

    /** Whether the attached native player is playing (with the app off screen, chat then stays connected). */
    val playing: Boolean get() = (player?.rate ?: 0f) > 0f

    fun attach(player: AVPlayer) {
        detach(this.player)
        this.player = player
        val center = MPRemoteCommandCenter.sharedCommandCenter()
        fun on(command: MPRemoteCommand, action: () -> Unit) {
            targets += command to command.addTargetWithHandler { _ ->
                action()
                MPRemoteCommandHandlerStatusSuccess
            }
        }
        on(center.playCommand) { player.play() }
        on(center.pauseCommand) { player.pause() }
        on(center.togglePlayPauseCommand) { if (player.rate > 0f) player.pause() else player.play() }
        on(center.nextTrackCommand) { NowPlaying.next() }
        on(center.previousTrackCommand) { NowPlaying.previous() }
        scope = MainScope().also { s ->
            s.launch {
                combine(NowPlaying.info, NowPlaying.canStep) { info, step -> info to step }.collect { (info, step) ->
                    center.nextTrackCommand.enabled = step
                    center.previousTrackCommand.enabled = step
                    show(info)
                }
            }
        }
    }

    /**
     * Next or previous with the app off screen (see playInBackground): the
     * attached player plays [playable] instead. Back on screen, the app's own
     * player takes over the new stream.
     */
    fun switchTo(playable: io.github.strawwaffle.glorp.video.Playable): Boolean {
        val player = player ?: return false
        if (playable.format !in nativeFormats) return false
        val url = NSURL.URLWithString(playable.hlsUrl) ?: return false
        val options: Map<Any?, Any?>? = playable.headers.takeIf { it.isNotEmpty() }?.let { mapOf("AVURLAssetHTTPHeaderFieldsKey" to it) }
        player.replaceCurrentItemWithPlayerItem(AVPlayerItem(asset = AVURLAsset(uRL = url, options = options)))
        // A DGG Radio track from where the station is in it, as the on-screen player starts it.
        playable.startSeconds?.takeIf { !playable.live && it > 0 }?.let {
            player.seekToTime(platform.CoreMedia.CMTimeMakeWithSeconds(it.toDouble(), 600))
        }
        player.play()
        io.github.strawwaffle.glorp.diag.AppLog.note("player", "switched in the background to ${playable.key ?: "a stream"}")
        return true
    }

    /** Lets go of [player], if it's the one attached. */
    fun detach(player: AVPlayer?) {
        if (player == null || player !== this.player) return
        this.player = null
        scope?.cancel()
        scope = null
        targets.forEach { (command, target) -> command.removeTarget(target) }
        targets.clear()
        MPNowPlayingInfoCenter.defaultCenter().nowPlayingInfo = null
    }

    private suspend fun show(info: NowPlayingInfo?) {
        val center = MPNowPlayingInfoCenter.defaultCenter()
        if (info == null) {
            center.nowPlayingInfo = null
            return
        }
        if (info.artworkUrl != artworkUrl) {
            artworkUrl = info.artworkUrl
            artwork = info.artworkUrl?.let { loadArtwork(it) }
        }
        val fields = HashMap<Any?, Any?>()
        fields[MPMediaItemPropertyTitle] = info.title
        fields[MPMediaItemPropertyArtist] = info.artist
        info.album?.let { fields[MPMediaItemPropertyAlbumTitle] = it }
        fields[MPNowPlayingInfoPropertyIsLiveStream] = NSNumber(bool = true)
        artwork?.let { fields[MPMediaItemPropertyArtwork] = it }
        center.nowPlayingInfo = fields
    }

    private suspend fun loadArtwork(url: String): MPMediaItemArtwork? = withContext(Dispatchers.Default) {
        val data = NSURL.URLWithString(url)?.let { NSData.dataWithContentsOfURL(it) } ?: return@withContext null
        val image = UIImage(data = data)
        MPMediaItemArtwork(boundsSize = image.size) { _ -> image }
    }
}
