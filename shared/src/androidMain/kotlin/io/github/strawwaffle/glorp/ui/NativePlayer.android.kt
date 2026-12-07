package io.github.strawwaffle.glorp.ui

import android.graphics.Color
import androidx.annotation.OptIn
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.snapshotFlow
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.ui.layout.onGloballyPositioned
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

/** Media3 plays all three. */
internal actual val nativeFormats: Set<Playable.Format> = Playable.Format.entries.toSet()

@OptIn(UnstableApi::class)
@Composable
internal actual fun NativePlayer(playable: Playable, modifier: Modifier, reload: () -> Unit) {
    val context = LocalContext.current
    // Sound only (the headphones button) keeps the sound going off screen, whatever the setting says.
    val soundOnly = SoundOnly.wanted
    val background by rememberUpdatedState(LocalBackgroundAudio.current || soundOnly)
    DisposableEffect(soundOnly) {
        Playback.setSoundOnlyOnScreen(soundOnly)
        SoundOnly.playing = soundOnly
        onDispose { SoundOnly.playing = false }
    }
    DisposableEffect(Unit) {
        SoundOnly.offered = true
        onDispose { SoundOnly.offered = false }
    }
    // The catch-up setting applies to the playing stream at once.
    val catchUp = LocalCatchUp.current
    SideEffect { Playback.catchUpMax = catchUp }
    // The delay applies to the next stream opened. Set as it opens: effects that start
    // a stream run before SideEffects do.
    val delay by rememberUpdatedState(LocalLiveDelay.current)
    val steadierOnMobile by rememberUpdatedState(LocalSteadierOnMobile.current)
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
    // Sideways, the space around the picture takes pinches too (LocalZoomArea);
    // elsewhere the picture is its own area.
    val outer = LocalZoomArea.current
    val own = remember { ZoomArea() }
    val area = outer ?: own
    // Locked, no pinch or pan either: the lock's cover can't stop the area
    // around the picture, which sees touches before anything over it.
    val lock = LocalPlayerLock.current
    val locked = lock?.locked == true
    DisposableEffect(lock) {
        lock?.ownControls = true
        onDispose { lock?.ownControls = false }
    }
    DisposableEffect(area, zoom, pip, locked) {
        area.zoom = zoom.takeUnless { pip || locked }
        onDispose { if (area.zoom === zoom) area.zoom = null }
    }

    // The zoom goes onto the video's own SurfaceView whenever it changes.
    // Not from AndroidView's update block: that stops being watched when the
    // view is detached and attached again, which happens each time the player
    // moves between layouts (picture in picture, turning sideways), and the
    // label then said zoomed over a picture that wasn't.
    LaunchedEffect(zoom, view) {
        snapshotFlow { zoom.scale to zoom.pan }.collect { (scale, pan) ->
            val surface = view.videoSurfaceView ?: view
            surface.scaleX = scale
            surface.scaleY = scale
            surface.translationX = pan.x
            surface.translationY = pan.y
        }
    }

    Box(
        modifier.clipToBounds()
            .onGloballyPositioned { area.video = it.boundsInWindow() }
            .then(if (outer == null && !pip) Modifier.zoomArea(area) else Modifier),
    ) {
        AndroidView(factory = { view }, modifier = Modifier.fillMaxSize())
        if (soundOnly) SoundOnlyCover(Modifier.fillMaxSize())
        controller?.let { PlayerControls(it, Modifier.fillMaxSize(), retry = { it.restart(); reload() }, offerSoundOnly = true) }
        ZoomChip(zoom, Modifier.align(androidx.compose.ui.Alignment.TopCenter))
    }

    // A replay's place, kept every few seconds and when the player goes, so
    // Glorp can open on it again if Android closes it (see DvrReplays).
    val replayKey = playable.key?.takeIf { it.startsWith(io.github.strawwaffle.glorp.community.DvrReplays.PLATFORM + "/") }
    if (replayKey != null) {
        val current = controller
        LaunchedEffect(current, replayKey) {
            while (current != null) {
                io.github.strawwaffle.glorp.community.DvrReplays.savePlace(replayKey, current.state.value.positionMs)
                delay(10_000)
            }
        }
        DisposableEffect(current, replayKey) {
            val replays = io.github.strawwaffle.glorp.community.DvrReplays
            // The bar's chapters seek this player, and its timeline marks them.
            val mine = current?.let { replayKey to it }
            if (mine != null) replays.player = mine
            onDispose {
                current?.let { replays.savePlace(replayKey, it.state.value.positionMs) }
                if (replays.player === mine) replays.player = null
            }
        }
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

    // A broadcast recorded as it goes (Kick): look for the recording once
    // playback is under way, so the timeline can reach back to the start. A
    // new broadcast's recording can take a while to appear: tried again after
    // a minute, then less and less often, up to every 15 minutes.
    LaunchedEffect(controller, playable.hlsUrl) {
        val current = controller ?: return@LaunchedEffect
        val find = playable.recording ?: return@LaunchedEffect
        if (current.hasRecording) return@LaunchedEffect
        var wait = 60_000L
        while (true) {
            val found = try {
                find()
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (e: Exception) {
                io.github.strawwaffle.glorp.diag.AppLog.note("player", "couldn't look for the broadcast's recording", e)
                null
            }
            if (found != null) return@LaunchedEffect current.offerRecording(found)
            delay(wait)
            wait = minOf(wait * 2, 15 * 60_000L)
        }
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
        Playback.liveDelayMs = delay.targetMs
        Playback.mobileDelayMs = if (steadierOnMobile) LiveDelay.Steadiest.targetMs else null
        val active = Playback.attach(context, playable, background)
        view.player = active.player
        view.keepScreenOn = active.player.isPlaying
        SoundOnly.playerPlaying = active.player.playWhenReady
        val screenOn = object : Player.Listener {
            override fun onIsPlayingChanged(isPlaying: Boolean) {
                view.keepScreenOn = isPlaying
            }

            // Meant to play, not playing this moment: a stall doesn't flip the window's button.
            override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) {
                SoundOnly.playerPlaying = playWhenReady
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

/** In the picture's place while sound only: the last frame would otherwise stay up, frozen. */
@Composable
private fun SoundOnlyCover(modifier: Modifier) {
    androidx.compose.foundation.layout.Column(
        modifier.background(androidx.compose.ui.graphics.Color.Black),
        verticalArrangement = androidx.compose.foundation.layout.Arrangement.Center,
        horizontalAlignment = androidx.compose.ui.Alignment.CenterHorizontally,
    ) {
        androidx.compose.material3.Icon(
            GlorpIcons.Headphones,
            contentDescription = null,
            tint = Palette.TextDim,
            modifier = Modifier.size(32.dp),
        )
        androidx.compose.material3.Text(
            "Sound only",
            color = Palette.TextDim,
            fontSize = 13.sp,
            modifier = Modifier.padding(top = 6.dp),
        )
    }
}
