package io.github.strawwaffle.glorp.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.UIKitViewController
import androidx.lifecycle.compose.LifecycleStartEffect
import io.github.strawwaffle.glorp.video.Playable
import kotlinx.cinterop.ExperimentalForeignApi
import platform.AVFAudio.AVAudioSession
import platform.AVFAudio.AVAudioSessionCategoryPlayback
import platform.AVFAudio.setActive
import platform.AVFoundation.AVPlayer
import platform.AVFoundation.AVPlayerItem
import platform.AVFoundation.AVURLAsset
import platform.AVFoundation.pause
import platform.AVFoundation.play
import platform.AVFoundation.seekToTime
import platform.AVKit.AVPlayerViewController
import platform.CoreMedia.CMTimeMakeWithSeconds
import platform.Foundation.NSURL

/** AVPlayer plays HLS and MP4; DASH (YouTube's recordings) goes to the web player. */
internal actual val nativeFormats: Set<Playable.Format> = setOf(Playable.Format.Hls, Playable.Format.Mp4)

/**
 * The stream in AVPlayer, with the system's controls (and its picture in
 * picture). It plays while the app is on screen and pauses when it leaves.
 */
@OptIn(ExperimentalForeignApi::class)
@Composable
internal actual fun NativePlayer(playable: Playable, modifier: Modifier, reload: () -> Unit) {
    val controller = remember(playable.hlsUrl) {
        AVPlayerViewController().apply {
            val url = NSURL.URLWithString(playable.hlsUrl)
            // The stream's own headers, where it needs them (AVURLAsset's documented-in-practice key).
            val options: Map<Any?, Any?>? = playable.headers.takeIf { it.isNotEmpty() }?.let { mapOf("AVURLAssetHTTPHeaderFieldsKey" to it) }
            player = url?.let { AVPlayer(playerItem = AVPlayerItem(asset = AVURLAsset(uRL = it, options = options))) }
            showsPlaybackControls = true
            allowsPictureInPicturePlayback = true
            canStartPictureInPictureAutomaticallyFromInline = true
        }
    }
    UIKitViewController(factory = { controller }, modifier = modifier, onRelease = { it.player?.pause() })
    LifecycleStartEffect(controller) {
        // Sound even with the ring switch on silent, as a video app plays.
        runCatching {
            AVAudioSession.sharedInstance().setCategory(AVAudioSessionCategoryPlayback, error = null)
            AVAudioSession.sharedInstance().setActive(true, error = null)
        }
        val player = controller.player
        playable.startSeconds?.takeIf { !playable.live && it > 0 }?.let {
            player?.seekToTime(CMTimeMakeWithSeconds(it.toDouble(), 600))
        }
        player?.play()
        onStopOrDispose { player?.pause() }
    }
}
