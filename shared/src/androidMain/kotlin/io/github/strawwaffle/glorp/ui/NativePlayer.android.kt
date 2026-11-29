package io.github.strawwaffle.glorp.ui

import android.graphics.Color
import androidx.annotation.OptIn
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.delay
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.ui.PlayerView
import io.github.strawwaffle.glorp.video.ExoController
import io.github.strawwaffle.glorp.video.Playable
import io.github.strawwaffle.glorp.video.Playback

@OptIn(UnstableApi::class)
@Composable
internal actual fun NativePlayer(playable: Playable, modifier: Modifier, reload: () -> Unit) {
    val context = LocalContext.current
    val background by rememberUpdatedState(LocalBackgroundAudio.current)
    // The catch-up setting applies to the playing stream at once.
    val catchUp = LocalCatchUp.current
    SideEffect { Playback.catchUpMax = catchUp }
    val view = remember {
        // Only the video surface: the controls are Glorp's own, made for live.
        PlayerView(context).apply {
            setBackgroundColor(Color.BLACK)
            useController = false
            setShowBuffering(PlayerView.SHOW_BUFFERING_NEVER)
        }
    }
    var controller by remember { mutableStateOf<ExoController?>(null) }
    // Pinch zoom, for this stream only, and not in the floating window.
    val zoom = remember(playable.hlsUrl) { VideoZoom() }
    val pip = LocalPictureInPicture.current.active
    LaunchedEffect(pip) { if (pip) zoom.reset() }

    Box(modifier.clipToBounds().then(if (pip) Modifier else Modifier.videoZoom(zoom))) {
        // The update block runs again whenever the zoom it reads changes,
        // without the rest of the player being composed again.
        AndroidView(
            factory = { view },
            modifier = Modifier.fillMaxSize(),
            update = {
                it.scaleX = zoom.scale
                it.scaleY = zoom.scale
                it.translationX = zoom.pan.x
                it.translationY = zoom.pan.y
            },
        )
        controller?.let { PlayerControls(it, Modifier.fillMaxSize(), retry = { it.restart(); reload() }) }
        ZoomChip(zoom, Modifier.align(androidx.compose.ui.Alignment.TopCenter))
    }

    // Failed: start it again and look the stream up again (its address may
    // have expired), waiting longer each time it fails again, up to a minute
    // between tries, so a stream that's gone isn't asked for over and over.
    val failed = controller?.state?.collectAsStateWithLifecycle()?.value?.failed == true
    val playing = controller?.state?.collectAsStateWithLifecycle()?.value?.playing == true
    var failures by remember { mutableIntStateOf(0) }
    LaunchedEffect(playing) { if (playing) failures = 0 }
    LaunchedEffect(failed, controller) {
        val current = controller ?: return@LaunchedEffect
        if (!failed) return@LaunchedEffect
        delay(minOf(3_000L shl minOf(failures, 5), 60_000L))
        failures++
        current.restart()
        reload()
    }

    // On screen: attach to the player (the one already playing this stream,
    // picked up without buffering again, or a new one). Off screen: keep only
    // the sound going, if that's on and it was playing; otherwise release.
    // The setting as it is when the app is left, not as it was when the stream started.
    val keepPlaying by androidx.compose.runtime.rememberUpdatedState(background)
    // Turned on while a stream plays: the service that carries the sound
    // starts now, while the app is on screen and allowed to start it.
    LaunchedEffect(background) { if (background) Playback.backgroundTurnedOn(context) }
    LifecycleStartEffect(playable.hlsUrl) {
        val active = Playback.attach(context, playable, background)
        view.player = active.player
        view.keepScreenOn = active.player.isPlaying
        val screenOn = object : Player.Listener {
            override fun onIsPlayingChanged(isPlaying: Boolean) {
                view.keepScreenOn = isPlaying
            }
        }
        active.player.addListener(screenOn)
        controller = active.controller
        onStopOrDispose {
            active.player.removeListener(screenOn)
            controller = null
            view.player = null
            view.keepScreenOn = false
            Playback.detach(context, keepPlaying = keepPlaying)
        }
    }
    // A different stream, or the player hidden: nothing to keep.
    DisposableEffect(playable.hlsUrl) {
        onDispose { Playback.release(context) }
    }
}
