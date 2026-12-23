package io.github.strawwaffle.glorp.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.UIKitViewController
import androidx.lifecycle.compose.LifecycleStartEffect
import io.github.strawwaffle.glorp.diag.AppLog
import io.github.strawwaffle.glorp.video.Playable
import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.cinterop.ObjCSignatureOverride
import platform.AVFAudio.AVAudioSession
import platform.AVFAudio.AVAudioSessionCategoryPlayback
import platform.AVFAudio.setActive
import platform.AVFoundation.AVPlayer
import platform.AVFoundation.AVPlayerItem
import platform.AVFoundation.AVURLAsset
import platform.AVFoundation.pause
import platform.AVFoundation.play
import platform.AVFoundation.rate
import platform.AVFoundation.seekToTime
import platform.AVKit.AVPlayerViewController
import platform.AVKit.AVPlayerViewControllerDelegateProtocol
import platform.CoreMedia.CMTimeMakeWithSeconds
import platform.Foundation.NSError
import platform.Foundation.NSURL
import platform.darwin.NSObject

/** AVPlayer plays HLS and MP4; DASH (YouTube's recordings) goes to the web player, and DGG Radio's YouTube tracks come as their AAC file. */
internal actual val nativeFormats: Set<Playable.Format> = setOf(Playable.Format.Hls, Playable.Format.Mp4)

/**
 * The stream in AVPlayer, with the system's controls, including picture in
 * picture: from its button, or by itself when the app is left while it
 * plays. Leaving the app otherwise pauses it, unless "sound in the
 * background" is on: then the sound goes on (the screen off too) and the
 * picture comes back with the app.
 */
@OptIn(ExperimentalForeignApi::class)
@Composable
internal actual fun NativePlayer(playable: Playable, modifier: Modifier, reload: () -> Unit) {
    // A DGG Radio track is sound only: it plays on with the app left, as on Android.
    val radio = playable.key?.startsWith(io.github.strawwaffle.glorp.video.RadioTracks.PLATFORM + "/") == true
    val background by rememberUpdatedState(LocalBackgroundAudio.current || radio)
    val pip = remember { PipWatch() }
    val controller = remember(playable.hlsUrl) {
        AVPlayerViewController().apply {
            val url = NSURL.URLWithString(playable.hlsUrl)
            // The stream's own headers, where it needs them (AVURLAsset's documented-in-practice key).
            val options: Map<Any?, Any?>? = playable.headers.takeIf { it.isNotEmpty() }?.let { mapOf("AVURLAssetHTTPHeaderFieldsKey" to it) }
            player = url?.let { AVPlayer(playerItem = AVPlayerItem(asset = AVURLAsset(uRL = it, options = options))) }
            showsPlaybackControls = true
            allowsPictureInPicturePlayback = true
            canStartPictureInPictureAutomaticallyFromInline = true
            // The lock screen shows what the app says (NowPlayingCenter), not the stream's address.
            updatesNowPlayingInfoCenter = false
            delegate = pip
        }
    }
    // The player itself, kept while the view has it lent out (see below).
    val player = remember(controller) { controller.player }
    DisposableEffect(player) {
        player?.let(NowPlayingCenter::attach)
        onDispose { NowPlayingCenter.detach(player) }
    }
    UIKitViewController(factory = { controller }, modifier = modifier, onRelease = {
        it.delegate = null
        player?.pause()
    })
    LifecycleStartEffect(controller) {
        // Sound even with the ring switch on silent, as a video app plays.
        runCatching {
            AVAudioSession.sharedInstance().setCategory(AVAudioSessionCategoryPlayback, error = null)
            AVAudioSession.sharedInstance().setActive(true, error = null)
        }
        // Back from the sound only: the picture again.
        if (controller.player == null) controller.player = player
        playable.startSeconds?.takeIf { !playable.live && it > 0 }?.let {
            player?.seekToTime(CMTimeMakeWithSeconds(it.toDouble(), 600))
        }
        player?.play()
        onStopOrDispose {
            when {
                // The floating window plays on; it started as the app went (before this).
                pip.active -> {}
                // iOS pauses a player whose picture is on screen when the app goes;
                // taken off the view, its sound carries on.
                background && player != null && player.rate > 0f -> controller.player = null
                else -> player?.pause()
            }
        }
    }
}

/** Whether picture in picture is on, and the way back from it into the app. */
@OptIn(ExperimentalForeignApi::class)
private class PipWatch : NSObject(), AVPlayerViewControllerDelegateProtocol {
    var active = false
        private set

    override fun playerViewControllerWillStartPictureInPicture(playerViewController: AVPlayerViewController) {
        active = true
        AppLog.note("player", "picture in picture")
    }

    override fun playerViewControllerDidStopPictureInPicture(playerViewController: AVPlayerViewController) {
        active = false
    }

    @ObjCSignatureOverride
    override fun playerViewController(
        playerViewController: AVPlayerViewController,
        failedToStartPictureInPictureWithError: NSError,
    ) {
        active = false
        AppLog.note("player", "picture in picture failed: ${failedToStartPictureInPictureWithError.localizedDescription}")
    }

    // The window's "back to the app" button: the player is still in its place in the app.
    @ObjCSignatureOverride
    override fun playerViewController(
        playerViewController: AVPlayerViewController,
        restoreUserInterfaceForPictureInPictureStopWithCompletionHandler: (Boolean) -> Unit,
    ) {
        restoreUserInterfaceForPictureInPictureStopWithCompletionHandler(true)
    }
}
