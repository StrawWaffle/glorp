package io.github.strawwaffle.glorp

import io.github.strawwaffle.glorp.chat.AutoPlay
import androidx.compose.runtime.Composable
import kotlinx.coroutines.cancel
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.Stable
import androidx.compose.runtime.setValue
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import coil3.compose.setSingletonImageLoaderFactory
import io.github.strawwaffle.glorp.auth.SessionStore
import io.github.strawwaffle.glorp.chat.ChatPrefs
import io.github.strawwaffle.glorp.chat.ChatViewModel
import io.github.strawwaffle.glorp.chat.MemoryChatPrefs
import io.github.strawwaffle.glorp.site.Embed
import io.github.strawwaffle.glorp.chat.SocketState
import io.github.strawwaffle.glorp.ui.Bigscreen
import io.github.strawwaffle.glorp.ui.ChatScreen
import io.github.strawwaffle.glorp.ui.ScreenWithBack
import io.github.strawwaffle.glorp.ui.SidewaysChat
import io.github.strawwaffle.glorp.ui.ChatLook
import io.github.strawwaffle.glorp.ui.LocalChatLook
import io.github.strawwaffle.glorp.ui.LocalOpenLink
import io.github.strawwaffle.glorp.ui.LocalLinkTitles
import io.github.strawwaffle.glorp.ui.LocalLinkCard
import io.github.strawwaffle.glorp.ui.LocalEmoteTap
import io.github.strawwaffle.glorp.ui.LinkCard
import io.github.strawwaffle.glorp.site.LinkFlag
import io.github.strawwaffle.glorp.site.PreviewKind
import io.github.strawwaffle.glorp.site.linkFlag
import io.github.strawwaffle.glorp.site.loadLinkPreview
import io.github.strawwaffle.glorp.site.previewKind
import io.github.strawwaffle.glorp.notify.AlertCheck
import io.github.strawwaffle.glorp.notify.NotifyControls
import io.github.strawwaffle.glorp.notify.NotifyOptions
import io.github.strawwaffle.glorp.notify.OpenRequests
import io.github.strawwaffle.glorp.ui.BigscreenFollows
import io.github.strawwaffle.glorp.community.rustleLinkOf
import io.github.strawwaffle.glorp.ui.PlayerBar
import io.github.strawwaffle.glorp.ui.WhisperBanner
import io.github.strawwaffle.glorp.video.nativePlaybackPlaying
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import kotlinx.coroutines.delay
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.rememberUpdatedState
import io.github.strawwaffle.glorp.ui.SettingsScreen
import io.github.strawwaffle.glorp.ui.UserActions
import io.github.strawwaffle.glorp.ui.Fullscreen
import io.github.strawwaffle.glorp.ui.GlorpTheme
import io.github.strawwaffle.glorp.ui.AppFont
import io.github.strawwaffle.glorp.ui.ColorTheme
import io.github.strawwaffle.glorp.ui.Palette
import io.github.strawwaffle.glorp.ui.TagsScreen
import io.github.strawwaffle.glorp.ui.textScales
import io.github.strawwaffle.glorp.ui.LocalFullscreen
import io.github.strawwaffle.glorp.ui.SystemFullscreen
import io.github.strawwaffle.glorp.ui.LocalBackgroundAudio
import io.github.strawwaffle.glorp.ui.LocalCatchUp
import io.github.strawwaffle.glorp.ui.catchUpSpeeds
import androidx.compose.runtime.remember
import io.github.strawwaffle.glorp.community.CommunityEnv
import io.github.strawwaffle.glorp.community.DinkDonkScreen
import io.github.strawwaffle.glorp.community.PollArchiveScreen
import io.github.strawwaffle.glorp.ui.MainMenu
import io.github.strawwaffle.glorp.ui.OnBack
import io.github.strawwaffle.glorp.ui.PlayerLock
import io.github.strawwaffle.glorp.ui.LocalPlayerLock
import io.github.strawwaffle.glorp.ui.LockShield
import io.github.strawwaffle.glorp.ui.LocalPictureInPicture
import io.github.strawwaffle.glorp.ui.PictureInPicture
import io.github.strawwaffle.glorp.ui.SignInScreen
import io.github.strawwaffle.glorp.ui.SiteSignIn
import io.github.strawwaffle.glorp.ui.siteLoginAvailable
import io.github.strawwaffle.glorp.ui.SyncSignIn
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.ui.Modifier
import io.github.strawwaffle.glorp.ui.WhispersScreen
import io.github.strawwaffle.glorp.ui.glorpImageLoader
import io.github.strawwaffle.glorp.ui.ReportScreen
import io.github.strawwaffle.glorp.ui.CrashPrompt
import io.github.strawwaffle.glorp.diag.Diagnostics
import io.github.strawwaffle.glorp.ui.LocalAttachPicture
import io.github.strawwaffle.glorp.ui.UploadPrompt
import kotlinx.coroutines.flow.first

/**
 * The app's root. [origin] is the site to talk to: destiny.gg, or its test
 * site in dev builds. [sessions] keeps the login between launches.
 */
@Composable
fun GlorpApp(
    origin: String,
    sessions: SessionStore,
    prefs: ChatPrefs = MemoryChatPrefs(),
    initialEmbed: String? = null,
    /** Dev builds: frames played into chat once it connects (see `MainActivity.devFrames`). */
    devFrames: List<String> = emptyList(),
    /** Glorp's own updates; null in builds that don't update themselves. */
    updates: io.github.strawwaffle.glorp.update.Updates? = null,
    pictureInPicture: PictureInPicture = PictureInPicture(),
    /** Notifications for Destiny going live, mentions and whispers; null where there are none. */
    notify: NotifyControls? = null,
    /** Problem reports and the last crash; null where there are none. */
    diagnostics: Diagnostics? = null,
    /** The Glorp API (server/), for settings sync and problem reports; null where the build has none. */
    syncServer: String? = null,
    /** Where settings sync keeps this device's token (encrypted on Android). */
    syncTokens: io.github.strawwaffle.glorp.auth.SecretStore = io.github.strawwaffle.glorp.auth.MemorySecretStore(),
    /** DGG Radio's token for this app, sealed as the login is. */
    radioTokens: io.github.strawwaffle.glorp.auth.SecretStore = io.github.strawwaffle.glorp.auth.MemorySecretStore(),
    /** The photo picker and share sheet, for uploading pictures; null where there are none. */
    pictures: io.github.strawwaffle.glorp.upload.PicturePlatform? = null,
    /** Where the ControlC account's token is kept (encrypted on Android). */
    controlcTokens: io.github.strawwaffle.glorp.auth.SecretStore = io.github.strawwaffle.glorp.auth.MemorySecretStore(),
    /** Where femboy.beauty's delete links were kept (encrypted on Android); emptied, since it went offline. */
    uploadDeleteLinks: io.github.strawwaffle.glorp.auth.SecretStore = io.github.strawwaffle.glorp.auth.MemorySecretStore(),
    /** The keys pasted in for upload hosts' accounts (catbox's userhash), sealed as the login is; never in prefs or sync. */
    uploadAccounts: io.github.strawwaffle.glorp.auth.SecretStore = io.github.strawwaffle.glorp.auth.MemorySecretStore(),
    /** This build's version, for the User-Agent ControlC sees. */
    appVersion: String = "?",
) {
    setSingletonImageLoaderFactory { context -> glorpImageLoader(context) }
    // Keep a stream's sound going with the screen off: on unless turned off in the menu.
    var backgroundAudio by remember { mutableStateOf(prefs.get(BACKGROUND_AUDIO) != "false") }
    // Stored as the speed; older builds stored on ("true") or off ("false").
    var catchUp by remember {
        mutableStateOf(
            when (val saved = prefs.get(CATCH_UP)) {
                "false" -> 1f
                null, "true" -> 1.5f
                else -> saved.toFloatOrNull()?.takeIf { it in catchUpSpeeds } ?: 1.5f
            },
        )
    }
    var liveDelay by remember { mutableStateOf(io.github.strawwaffle.glorp.ui.LiveDelay.of(prefs.get(LIVE_DELAY))) }
    var steadierOnMobile by remember { mutableStateOf(prefs.get(STEADIER_ON_MOBILE) == "true") }
    var holdToSend by remember { mutableStateOf(prefs.get(HOLD_TO_SEND) == "true") }
    var showSent by remember { mutableStateOf(prefs.get(SHOW_SENT) != "false") }
    var colorTheme by remember {
        mutableStateOf((ColorTheme.entries.firstOrNull { it.name == prefs.get(COLOR_THEME) } ?: ColorTheme.Glorp).also { Palette.theme = it })
    }
    var appFont by remember { mutableStateOf(AppFont.entries.firstOrNull { it.name == prefs.get(APP_FONT) } ?: AppFont.Phone) }
    var textScale by remember { mutableStateOf(prefs.get(TEXT_SCALE)?.toFloatOrNull()?.takeIf { it in textScales } ?: 1f) }
    CompositionLocalProvider(
        LocalPictureInPicture provides pictureInPicture,
        LocalBackgroundAudio provides backgroundAudio,
        LocalCatchUp provides catchUp,
        io.github.strawwaffle.glorp.ui.LocalLiveDelay provides liveDelay,
        io.github.strawwaffle.glorp.ui.LocalSteadierOnMobile provides steadierOnMobile,
        io.github.strawwaffle.glorp.ui.LocalHoldToSend provides holdToSend,
        io.github.strawwaffle.glorp.ui.LocalShowSent provides showSent,
    ) { GlorpTheme(colorTheme, appFont) {
        // After a crash the replay that was showing isn't opened again: a replay
        // that crashes the player would otherwise crash every start, before the
        // crash could be reported.
        val chat = viewModel { ChatViewModel(origin, sessions, prefs, restoreReplay = diagnostics?.lastCrash() == null).also { vm ->
            vm.modApi = syncServer
            initialEmbed?.let(Embed::parse)?.let(vm::watch)
            if (devFrames.isNotEmpty()) vm.play(devFrames)
        } }
        // The socket is held only while the app is on screen. Leaving the app
        // closes it; coming back reconnects, and the backlog chat sends on
        // connect fills the gap.
        LifecycleStartEffect(chat) {
            chat.start()
            // A stream playing on with the screen off keeps chat connected,
            // so whispers and mentions still notify at once.
            onStopOrDispose { chat.stopWhenIdle { chat.canNotifyLive() && nativePlaybackPlaying() } }
        }
        // Glorp's own settings kept the same in every Glorp and the userscript (see GlorpSync):
        // on opening, a few seconds after a change, and every 5 minutes, only while Glorp is
        // on screen. The check is a comparison of a few settings every 3 s; nothing runs in
        // the background. While connecting, it asks every 2 s whether the browser's sign-in finished.
        val appTheme = { prefs.get(COLOR_THEME) ?: ColorTheme.Glorp.name }
        val applyTheme = { name: String ->
            ColorTheme.entries.firstOrNull { it.name == name }?.let { colorTheme = it; Palette.theme = it; prefs.put(COLOR_THEME, it.name) }
            Unit
        }
        // Look profiles (theme and colours), shared with the userscript; this device's pick stays here.
        val looks = remember(prefs) { io.github.strawwaffle.glorp.chat.Looks(prefs, appTheme, applyTheme) }
        // Uploading pictures: off until turned on in Settings. Asked before every
        // upload; the link only goes into the message box.
        val uploadSettings = remember(prefs) { io.github.strawwaffle.glorp.upload.UploadSettings(prefs) }
        val sync = remember(chat) {
            io.github.strawwaffle.glorp.chat.GlorpSync(
                prefs, chat.input.options,
                theme = appTheme,
                setTheme = applyTheme,
                client = io.github.strawwaffle.glorp.net.createHttpClient(),
                server = syncServer,
                tokens = syncTokens,
                looks = looks,
                extra = io.github.strawwaffle.glorp.chat.syncedSettings(chat.input.options, uploadSettings, { chat.warnings }, chat::warnAbout),
            )
        }
        val syncScope = androidx.compose.runtime.rememberCoroutineScope()
        LifecycleStartEffect(sync) {
            val job = syncScope.launch {
                while (true) {
                    if (sync.claiming) {
                        if (sync.claim()) sync.sync()
                        kotlinx.coroutines.delay(io.github.strawwaffle.glorp.chat.GlorpSync.CLAIM_EVERY_MS)
                        continue
                    }
                    if (sync.due()) sync.sync()
                    kotlinx.coroutines.delay(3_000)
                }
            }
            onStopOrDispose { job.cancel() }
        }
        // Not read here: only chat redraws when a message comes (see ChatScreen).
        val lines = chat.lines.collectAsStateWithLifecycle()
        val flairs by chat.flairs.collectAsStateWithLifecycle()
        val emotes by chat.emotes.collectAsStateWithLifecycle()
        val state by chat.socketState.collectAsStateWithLifecycle()
        val account by chat.account.collectAsStateWithLifecycle()
        val signingIn by chat.signingIn.collectAsStateWithLifecycle()
        val loginKeyCleared by chat.loginKeyCleared.collectAsStateWithLifecycle()
        // Chat, the menu, or a screen in chat's place. Back goes chat -> menu ->
        // out of the app; a screen goes back to where it was opened from (see Nav).
        val nav = rememberSaveable(saver = Nav.Saver) { Nav() }
        var screen by nav::screen
        var communityArg by rememberSaveable { mutableStateOf<String?>(null) }
        // A settings page to open straight to (the picture button's first tap).
        var settingsAt by rememberSaveable { mutableStateOf<String?>(null) }
        LaunchedEffect(screen) { if (screen != "settings") settingsAt = null }
        // The site's login page, over everything while it's open; the screen to show once signed in.
        var siteSignIn by rememberSaveable { mutableStateOf<String?>(null) }
        // Glorp sync's "Allow" page in the same kind of view, over everything; asked for on the sign-in screen or in Settings.
        var syncPage by rememberSaveable { mutableStateOf<String?>(null) }
        var syncAfterSignIn by rememberSaveable { mutableStateOf(false) }
        val live by chat.live.collectAsStateWithLifecycle()
        val picked by chat.picked.collectAsStateWithLifecycle()
        val poll by chat.poll.collectAsStateWithLifecycle()
        val pinned by chat.pinned.collectAsStateWithLifecycle()
        val inbox by chat.inbox.collectAsStateWithLifecycle()
        val update = updates?.state?.collectAsStateWithLifecycle()?.value
        LaunchedEffect(updates) { updates?.check() }
        var testVersions by remember(updates) { mutableStateOf(updates?.takeIf { it.hasTestVersions }?.testVersions) }
        var updateCheck by remember(updates) { mutableStateOf(updates?.checking) }
        // Once, until answered: what the update check sends, and the switch to stop it.
        var updateNote by remember(updates) { mutableStateOf(updates?.noteDue == true) }
        // Notices from strawwaffle.dev/glorp/notices.json: read at start, then every 6 hours while the app runs.
        val notices = remember { io.github.strawwaffle.glorp.notice.Notices(prefs, appVersion) }
        LaunchedEffect(notices) {
            while (true) {
                notices.refresh(chat.http)
                kotlinx.coroutines.delay(io.github.strawwaffle.glorp.notice.Notices.REFRESH_MS)
            }
        }
        LaunchedEffect(screen) { notices.recheck() }
        val opening by chat.opening.collectAsStateWithLifecycle()
        // `/open nick` shows that conversation.
        LaunchedEffect(opening) {
            opening?.let { communityArg = it; screen = "whispers"; chat.conversationShown() }
        }
        var playerShown by rememberSaveable { mutableStateOf(true) }
        // What bigscreen shows (Destiny live, else the host). Whether it plays by itself is the
        // player setting (chat.autoPlay); "Follow bigscreen" or a live notification follows it anyway.
        val auto = live.defaultEmbed(chat.preferredPlatform)
        var following by rememberSaveable { mutableStateOf(false) }
        val autoPlay = chat.autoPlay
        val embed = picked ?: auto?.takeIf { autoPlay == AutoPlay.Play || following }
        // Shown with a Play button instead of playing.
        val offered = auto?.takeIf { picked == null && embed == null && autoPlay == AutoPlay.Ask }
        // What bigscreen showed when the stream playing was picked; a later change is offered to switch to.
        var autoAtPick by rememberSaveable { mutableStateOf<String?>(null) }
        LaunchedEffect(picked) { if (picked != null) autoAtPick = auto?.key }
        val switchTo = auto?.takeIf { autoPlay != AutoPlay.Play && picked != null && it != picked && it.key != autoAtPick }
        // Sideways cinema mode: video and chat without the bottom row.
        var cinema by rememberSaveable { mutableStateOf(false) }
        // Leaving the app shrinks it to the video only while there is one (not sound only).
        val canShrink = playerShown && embed != null && !io.github.strawwaffle.glorp.ui.SoundOnly.playing
        LaunchedEffect(canShrink) { pictureInPicture.setAvailable(canShrink) }
        // The site hears what plays here (signed in with cookies), as bigscreen tells it.
        LaunchedEffect(chat, embed, playerShown) { chat.reportWatching(if (playerShown) embed else null) }
        // The media controls (notification, lock screen, a car): what plays, and next/previous
        // through the bar's "What chat is watching" list. DGG Radio's track while its stream plays.
        val radioScope = remember { kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.SupervisorJob() + kotlinx.coroutines.Dispatchers.Main) }
        DisposableEffect(radioScope) { onDispose { radioScope.cancel() } }
        val radio = remember(chat) { io.github.strawwaffle.glorp.community.DggRadio(chat.http, radioScope) }
        // DGG Radio itself: the line under the player, its view in chat's place, listening here.
        val radioApp = remember(chat) { io.github.strawwaffle.glorp.community.Radio(chat.http, radioScope, radioTokens, prefs) }
        var radioSigningIn by remember { mutableStateOf(false) }
        val restreamTrack by radio.track.collectAsState()
        LaunchedEffect(radio, embed, playerShown, liveDelay) { radio.follow(embed?.takeIf { playerShown }, liveDelay.targetMs) }
        val stepOrder = remember(live) { stepOrderOf(live) }
        val streamInfoFlow = remember { kotlinx.coroutines.flow.MutableStateFlow<io.github.strawwaffle.glorp.video.NowPlayingInfo?>(null) }
        // The stream's own line is made here, on screen; the radio's track joins it as it changes,
        // screen off too (nothing here recomposes then).
        val streamInfo = embed?.takeIf { playerShown }?.let { nowPlayingOf(it, live) }
        LaunchedEffect(streamInfo) { streamInfoFlow.value = streamInfo }
        LaunchedEffect(radio) {
            radioScope.launch {
                kotlinx.coroutines.flow.combine(streamInfoFlow, radio.track) { stream, track -> stream?.let { withRadio(it, track) } }
                    .collect { io.github.strawwaffle.glorp.video.NowPlaying.info.value = it }
            }
        }
        // Read as the button is pressed, not as last drawn: with the screen off nothing is drawn,
        // and each press steps on from the last.
        val lifecycleNow = LocalLifecycleOwner.current.lifecycle
        val autoNow by rememberUpdatedState(auto)
        val delayNow by rememberUpdatedState(liveDelay)
        val step: (Int) -> Unit = step@{ by ->
            val order = stepOrderOf(chat.live.value)
            if (order.isEmpty()) return@step
            val current = chat.picked.value ?: autoNow
            val here = order.indexOfFirst { it.key.equals(current?.key, ignoreCase = true) }
            fun at(k: Int) = order[((if (here < 0) -by else here) + by * k).mod(order.size)]
            if (lifecycleNow.currentState.isAtLeast(Lifecycle.State.STARTED)) {
                chat.watch(at(1))
                playerShown = true
            } else radioScope.launch {
                // Off screen: the first one after it that plays without a web player, swapped in place.
                for (k in 1..order.size) {
                    val next = at(k)
                    if (next.key.equals(current?.key, ignoreCase = true)) break
                    val playable = (chat.resolve(next) as? io.github.strawwaffle.glorp.video.Resolution.Native)?.playable ?: continue
                    if (!io.github.strawwaffle.glorp.video.playInBackground(playable)) break
                    chat.watch(next)
                    streamInfoFlow.value = nowPlayingOf(next, chat.live.value)
                    radio.follow(next, delayNow.targetMs)
                    break
                }
            }
        }
        // What a DGG Radio preview took the player from, and whether the player was shown.
        var beforePreview by remember { mutableStateOf<Pair<io.github.strawwaffle.glorp.site.Embed?, Boolean>>(null to true) }
        // DGG Radio's next track to the player: on screen as any pick, off screen swapped in place.
        androidx.compose.runtime.SideEffect {
            radioApp.onTrack = { next ->
                if (lifecycleNow.currentState.isAtLeast(Lifecycle.State.STARTED)) { chat.watch(next); playerShown = true }
                else radioScope.launch {
                    val playable = (chat.resolve(next) as? io.github.strawwaffle.glorp.video.Resolution.Native)?.playable
                    if (playable != null && io.github.strawwaffle.glorp.video.playInBackground(playable)) streamInfoFlow.value = nowPlayingOf(next, chat.live.value)
                    chat.watch(next)
                }
            }
            radioApp.prefetch = { chat.resolve(it) }
            radioApp.onPreview = { preview ->
                val now = chat.picked.value
                if (preview != null) {
                    // One preview to another keeps what was on before the first.
                    if (!io.github.strawwaffle.glorp.video.RadioTracks.isPreview(now)) beforePreview = now to playerShown
                    chat.watch(preview)
                    playerShown = true
                } else if (io.github.strawwaffle.glorp.video.RadioTracks.isPreview(now)) {
                    // A station's track nobody follows any more would only play its end again.
                    chat.watch(beforePreview.first?.takeIf { it.platform != io.github.strawwaffle.glorp.video.RadioTracks.PLATFORM || radioApp.listening })
                    if (!beforePreview.second) playerShown = false
                }
            }
            // Stop: the radio's track leaves the player, which goes back to what it would show with nothing picked.
            radioApp.onStop = { if (chat.picked.value?.platform == io.github.strawwaffle.glorp.video.RadioTracks.PLATFORM) { chat.watch(null) } }
            radioApp.mayPrefetch = { !(radioApp.dataSaver && io.github.strawwaffle.glorp.video.onMobileData()) }
        }
        // Something else picked, or the player hidden: the radio stops following the station.
        LaunchedEffect(embed?.platform, playerShown) {
            if (embed?.platform != io.github.strawwaffle.glorp.video.RadioTracks.PLATFORM || !playerShown) { radioApp.stoppedElsewhere(); radioApp.closePreview() }
        }
        // A preview belongs to the search it came from.
        LaunchedEffect(screen) { if (screen != "radio") radioApp.closePreview() }
        val radioLine = when (radioApp.line) {
            "always" -> true
            "off" -> false
            else -> radioApp.listening || restreamTrack != null
        }
        // Asked only while it shows (and the app is on screen), or while it plays.
        val appOnScreen by lifecycleNow.currentStateFlow.collectAsState()
        // The menu too, so the radio is there by the time it's opened from it.
        val radioWanted = (radioLine || screen == "radio" || screen == "menu") && appOnScreen.isAtLeast(Lifecycle.State.STARTED)
        LaunchedEffect(radioWanted) { radioApp.wanted = radioWanted; radioApp.update() }
        androidx.compose.runtime.SideEffect {
            io.github.strawwaffle.glorp.video.NowPlaying.next = { step(1) }
            io.github.strawwaffle.glorp.video.NowPlaying.previous = { step(-1) }
        }
        val canStep = stepOrder.size > 1 || (stepOrder.size == 1 && !stepOrder[0].key.equals(embed?.key, ignoreCase = true))
        LaunchedEffect(canStep) { io.github.strawwaffle.glorp.video.NowPlaying.canStep.value = canStep }
        if (screen == "signin" && account != null) screen = "menu"
        // A login key an older version stored was cleared at launch: sign in again.
        LaunchedEffect(Unit) { if (chat.loginKeyCleared.value) screen = "signin" }
        // Back: from a screen to chat or the menu, whichever it was opened from;
        // from the menu to chat (it closes like a drawer); from chat out of the app.
        // Leaving sign-in with Back dismisses the login-key note, as its close button does.
        // Tags opens from Settings and goes back there.
        val back = {
            if (screen == "signin") chat.loginKeyNoted()
            screen = when (screen) {
                "tags" -> "settings"
                "menu" -> "chat"
                else -> nav.from
            }
        }
        OnBack(enabled = screen != "chat", onBack = back)
        // Full screen while a player shows; Back leaves it first.
        var fullscreenWanted by rememberSaveable { mutableStateOf(false) }
        val fullscreen = fullscreenWanted && playerShown && embed != null
        OnBack(enabled = fullscreen) { fullscreenWanted = false }
        SystemFullscreen(fullscreen && !pictureInPicture.active)
        // The player's lock: for the stream it was locked on, while the player is open; never kept.
        val playerLock = remember { PlayerLock() }
        val lockedOn = embed?.key?.takeIf { playerShown && siteSignIn == null }
        LaunchedEffect(lockedOn) { playerLock.follow(lockedOn) }

        val settings = chat.settings
        // Notifications: the background check follows the options, wherever
        // they changed (here, or on the site for the synced ones).
        val notifyOptions = remember(chat) { NotifyOptions(prefs, settings) }
        var notifyVersion by remember { mutableStateOf(0) }
        val wantsNotifications = notifyOptions.mentions to notifyOptions.whispers
        LaunchedEffect(notify, wantsNotifications, notifyVersion) { notify?.changed() }
        // A tapped notification: the stream, a whisper conversation, or the chat around a mention.
        val openRequest by OpenRequests.pending.collectAsStateWithLifecycle()
        LaunchedEffect(openRequest) {
            val target = openRequest ?: return@LaunchedEffect
            OpenRequests.pending.value = null
            when {
                target == AlertCheck.OPEN_LIVE -> { chat.watch(null); following = true; playerShown = true; screen = "chat" }
                target == AlertCheck.OPEN_CHAT -> { fullscreenWanted = false; screen = "chat" }
                target.startsWith(AlertCheck.OPEN_EMBED) -> {
                    io.github.strawwaffle.glorp.site.Embed.parse(target.removePrefix(AlertCheck.OPEN_EMBED))?.let { chat.watch(it) }
                    playerShown = true
                    screen = "chat"
                }
                target.startsWith(AlertCheck.OPEN_WHISPER) -> { communityArg = target.removePrefix(AlertCheck.OPEN_WHISPER); screen = "whispers" }
                rustleLinkOf(target) != null -> { communityArg = target; screen = "rustle" }
                io.github.strawwaffle.glorp.community.polecatLinkOf(target) != null -> { communityArg = target; screen = "mentions" }
                io.github.strawwaffle.glorp.community.polecatConvoOf(target) != null -> { communityArg = target; screen = "convo" }
            }
        }
        val uploadScope = androidx.compose.runtime.rememberCoroutineScope()
        // ControlC: through an account, on the desktop app's API (see upload/ControlC.kt). No redirects followed, as that app.
        val controlc = remember(prefs) {
            io.github.strawwaffle.glorp.upload.ControlC(
                io.github.strawwaffle.glorp.net.uploadHttpClient().config { followRedirects = false },
                controlcTokens, prefs, appVersion,
            )
        }
        // The last uploads on this phone, for deleting one later; not synced.
        val recentUploads = remember(prefs) {
            io.github.strawwaffle.glorp.upload.RecentUploads(prefs, uploadDeleteLinks)
        }
        // Keys for hosts' accounts (catbox's userhash): on this phone only, sent only to that host.
        val hostAccounts = remember(uploadAccounts) { io.github.strawwaffle.glorp.upload.UploadAccounts(uploadAccounts) }
        val uploader = remember(chat) {
            io.github.strawwaffle.glorp.upload.PictureUploader(
                io.github.strawwaffle.glorp.net.uploadHttpClient(), uploadSettings, uploadScope, controlc, recent = recentUploads,
                accounts = hostAccounts,
            )
        }
        val uploading = pictures != null && uploadSettings.enabled
        // The input the picture's link goes into: chat's, or the whispers' when picked there.
        var uploadInto by remember(chat) { mutableStateOf(chat.input) }
        // In the share sheet only while uploads and sharing are both on (also put right on each start).
        val shareTarget = uploading && uploadSettings.shareTarget
        LaunchedEffect(pictures, shareTarget) { pictures?.setShareTarget(shareTarget) }
        // A picture shared from another app: to chat and the prompt, once signed in.
        LaunchedEffect(chat, uploader) {
            io.github.strawwaffle.glorp.upload.SharedPictures.pending.collect { shared ->
                if (shared == null) return@collect
                io.github.strawwaffle.glorp.upload.SharedPictures.pending.value = null
                screen = "chat"
                uploadInto = chat.input
                fullscreenWanted = false
                when {
                    !uploadSettings.enabled -> uploader.fail("Uploading pictures is off. Settings, Uploading pictures turns it on.")
                    // Just opened: the sign-in is still being checked.
                    kotlinx.coroutines.withTimeoutOrNull(10_000) { chat.account.first { it != null } } == null ->
                        uploader.fail("Sign in to upload pictures: the link goes into your message.")
                    else -> uploader.open(shared)
                }
            }
        }
        uploader.step?.let { step ->
            UploadPrompt(
                step = step,
                uploader = uploader,
                controlcConnected = controlc.connected,
                onUpload = {
                    uploader.upload(
                        refuse = {
                            when {
                                chat.account.value == null -> "Sign in to upload pictures: the link goes into your message."
                                uploadInto.draft.text.length + LINK_ROOM > io.github.strawwaffle.glorp.ui.MAX_MESSAGE ->
                                    "Your message has no room left for the link. Shorten it, then try again."
                                else -> null
                            }
                        },
                    ) { link ->
                        val into = uploadInto
                        if (into === chat.input) screen = "chat"
                        if (!into.insertLink(link)) uploader.fail("The link didn't fit in your message: $link")
                    }
                },
                onCancel = uploader::cancel,
            )
        }
        // Pictures and X posts under messages (Settings → Chat), and the one opened large.
        val platformContext = coil3.compose.LocalPlatformContext.current
        val inlinePictures = remember(chat) { io.github.strawwaffle.glorp.ui.InlinePictures(chat.http, platformContext) }
        val chatOptions = chat.input.options
        val inlineOptions = io.github.strawwaffle.glorp.site.InlineOptions(
            on = chatOptions.inlinePictures, nsfw = chatOptions.inlineNsfw, nsfl = chatOptions.inlineNsfl, anyHost = settings.previewAllImages || io.github.strawwaffle.glorp.chat.DevDemo.anyPictures,
            videos = chatOptions.videos, youtube = chatOptions.youtubeCards, reddit = chatOptions.redditCards, redditText = chatOptions.redditText,
        )
        androidx.compose.runtime.SideEffect {
            inlinePictures.options = inlineOptions
            inlinePictures.allowedHosts = chatOptions.allowedPictureHosts
            inlinePictures.allowHost = chatOptions::allowPictureHost
            chat.linkTitles.on = chatOptions.linkTitles
        }
        inlinePictures.viewing?.let { viewing ->
            io.github.strawwaffle.glorp.ui.PictureViewer(inlinePictures, viewing) { inlinePictures.viewing = null }
        }
        // A tapped link with a preview: its card, over whatever is open.
        var linkCard by remember { mutableStateOf<LinkCardRequest?>(null) }
        linkCard?.let { card ->
            val picture = (card.kind as? PreviewKind.Picture)?.url
            LinkCard(
                url = card.url,
                kind = card.kind,
                flag = card.flag,
                load = { loadLinkPreview(chat.http, chat.linkTitles, card.url, card.kind) },
                onWatch = { chat.watch(it); playerShown = true; screen = "chat" },
                onDismiss = { linkCard = null },
                // Asked here too, unless it was loaded under its message already.
                askHost = picture?.let { inlinePictures.askHost(it) },
                onAllow = { always ->
                    if (picture != null) {
                        if (always) inlinePictures.askHost(picture)?.let(chatOptions::allowPictureHost)
                        else inlinePictures.loadOnce(picture)
                    }
                },
            )
        }
        // After a crash, the next start offers to report it, once.
        var crashAsked by rememberSaveable { mutableStateOf(false) }
        val crashed = remember(diagnostics) { diagnostics?.lastCrash() != null }
        if (crashed && !crashAsked && diagnostics != null) {
            CrashPrompt(
                onReport = { crashAsked = true; screen = "report" },
                onDismiss = { crashAsked = true; diagnostics.clearCrash() },
            )
        }
        // Whispers and mentions heard live. In the app, a whisper shows as a
        // banner under the bar (nothing for the conversation already open; a
        // mention is already highlighted in chat). Anywhere else, picture in
        // picture, full screen or a stream playing with the screen off, it's
        // a notification, if that kind is turned on.
        val lifecycle = LocalLifecycleOwner.current.lifecycle
        var banner by remember { mutableStateOf<ChatViewModel.LiveAlert?>(null) }
        // Followed off screen too: the background check must speak up again once chat closes.
        DisposableEffect(chat, notify) {
            val job = CoroutineScope(Dispatchers.Main).launch {
                var was = false
                chat.socketState.collect {
                    val now = it == SocketState.Connected
                    if (now != was) {
                        val offScreen = !lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)
                        notify?.setLive(now, catchUp = now && offScreen)
                    }
                    was = now
                }
            }
            onDispose { job.cancel(); notify?.setLive(false) }
        }
        val fullscreenNow by rememberUpdatedState(fullscreen)
        LaunchedEffect(chat) {
            var lastChime = 0L
            chat.liveAlerts.collect { heard ->
                val inApp = lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED) && !fullscreenNow
                val whisper = heard.alert.kind == io.github.strawwaffle.glorp.notify.Alert.Kind.Whisper
                when {
                    inApp && whisper && screen == "whispers" && chat.inbox.value.open == heard.nick.lowercase() -> Unit
                    inApp && whisper -> banner = heard
                    // A mention while Glorp is on screen: the chime, if it's on (at most once a second).
                    inApp -> chat.input.options.let { o ->
                        val now = kotlin.time.Clock.System.now().toEpochMilliseconds()
                        if (heard.alert.kind == io.github.strawwaffle.glorp.notify.Alert.Kind.Mention && o.mentionSound && now - lastChime > 1_000) {
                            lastChime = now
                            io.github.strawwaffle.glorp.notify.playChime(o.mentionSoundVolume)
                        }
                    }
                    heard.notify -> notify?.show(heard.alert)
                }
            }
        }
        LaunchedEffect(banner) { if (banner != null) { delay(6_000); banner = null } }
        // Hosts, followed channels and pile-ons heard on the live socket: always a notification.
        LaunchedEffect(chat) { chat.bigscreenAlerts.collect { notify?.show(it) } }
        // A dinkdonk vote announced in chat: a notification unless chat is in view (the broadcast
        // shows there), and the night is on, so the listener takes over once the app is left.
        LaunchedEffect(chat) {
            val dinkdonk = io.github.strawwaffle.glorp.community.DinkDonkClient(chat.http)
            chat.votesHeard.collect { heard ->
                val options = notifyOptions.movieNight
                if (!options.votes) return@collect
                options.nightUntil = maxOf(options.nightUntil, heard.at + 3 * 60 * 60_000L)
                notify?.listenForVotes()
                if (!options.firstTime(heard)) return@collect
                val inApp = lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED) && !fullscreenNow
                if (inApp) return@collect
                val title = runCatching {
                    if (heard.kind == "poll") dinkdonk.pollResult(heard.id)?.title else dinkdonk.ratingResult(heard.id)?.title
                }.getOrNull()
                notify?.show(io.github.strawwaffle.glorp.notify.voteAlert(heard.copy(title = title)))
            }
        }
        CompositionLocalProvider(
            LocalFullscreen provides remember(fullscreen) { Fullscreen(fullscreen) { fullscreenWanted = it } },
            LocalPlayerLock provides playerLock,
            LocalLinkTitles provides chat.linkTitles.takeIf { chat.input.options.linkTitles },
            // A held link: its card, with the address to copy or open.
            io.github.strawwaffle.glorp.ui.LocalLinkHold provides { url, text ->
                linkCard = LinkCardRequest(url, previewKind(url, settings.previewAllImages) ?: PreviewKind.Link, linkFlag(text))
            },
            LocalEmoteTap provides chat.input::openEmote,
            // The picture button, until hidden: the photo picker once uploads are on,
            // their settings until then.
            LocalAttachPicture provides if (pictures != null && !uploadSettings.buttonHidden) {
                if (uploading) { { into -> uploadInto = into; pictures.pick { picked -> picked?.let(uploader::open) } } }
                else { { settingsAt = "uploads"; screen = "settings" } }
            } else null,
            io.github.strawwaffle.glorp.ui.LocalInlinePictures provides inlinePictures,
            LocalLinkCard provides { url, text ->
                val kind = previewKind(url, settings.previewAllImages)
                if (kind == null) false else { linkCard = LinkCardRequest(url, kind, linkFlag(text)); true }
            },
            // rustlesearch.dev links open the app's own log search on that query,
            // polecat.me mentions links its Mentions screen.
            LocalOpenLink provides { url ->
                when {
                    rustleLinkOf(url) != null -> { communityArg = url; screen = "rustle"; true }
                    io.github.strawwaffle.glorp.community.polecatLinkOf(url) != null -> { communityArg = url; screen = "mentions"; true }
                    io.github.strawwaffle.glorp.community.polecatConvoOf(url) != null -> { communityArg = url; screen = "convo"; true }
                    // kick.com channels and recordings play here, as from other apps (LinkActivity);
                    // so do DGG DVR's replays, at the moment linked.
                    else -> (io.github.strawwaffle.glorp.site.kickLinkEmbed(url) ?: io.github.strawwaffle.glorp.community.dvrLinkEmbed(url))
                        ?.let { chat.watch(it); playerShown = true; true } ?: false
                }
            },
            LocalChatLook provides ChatLook(
                settings.showTime, settings.timestampFormat, settings.hideFlairIcons,
                settings.highlightSelf, chat.input.tags.colors, settings.taggedVisibility,
                chat.input.options.hiddenFlairs, settings.censorRemoved,
                playing = embed?.key, otherStreams = chat.input.options.otherStreams, textScale = textScale,
                icons = chat.input.options.nameIcons, theme = colorTheme,
                animations = !settings.disableAnimations,
                mentionColor = io.github.strawwaffle.glorp.ui.hexColor(looks.mentionColor),
                greentextColor = io.github.strawwaffle.glorp.ui.hexColor(looks.greentextColor),
                streamRules = chat.input.options.streamRules.mapKeys { it.key.lowercase() },
                listening = if (radioApp.marks && radioLine) radioApp.listeners?.let { it.nicks + it.watching }.orEmpty() else emptySet(),
            ),
        ) {
        Box(Modifier.fillMaxSize()) {
        ChatScreen(
            { lines.value }, flairs, emotes, state, account,
            onSend = chat::send,
            input = chat.input,
            onEmbed = { chat.watch(it); playerShown = true },
            onSignIn = { screen = "signin" },
            onReading = { chat.readingBack = it },
            sideways = chat.input.options.let { o ->
                // Over the video only while there's one: not over "No signal".
                SidewaysChat(
                    o.sidewaysChatWidth, o.chatOverVideo && embed != null, o.chatOnLeft, o.overlayShade,
                    o::keepSidewaysChatWidth, o::putChatOverVideo, o::shadeOverlay,
                    // Only with something to watch; not kept past this run of the app.
                    cinema = cinema && embed != null, setCinema = { cinema = it },
                )
            },
            userActions = remember(chat) {
                UserActions(
                    lookUp = chat::lookUp,
                    known = chat::knownLookup,
                    profile = chat::lookUpProfile,
                    knownProfile = chat::knownProfile,
                    recent = { communityArg = it; screen = "rustle" },
                    mentions = { communityArg = it; screen = "mentions" },
                    ignore = { chat.ignore(listOf(it)) },
                    unignore = chat::unignore,
                    highlight = chat::highlight,
                    command = { chat.send(it) },
                    watch = { chat.watch(it); playerShown = true },
                )
            },
            poll = poll,
            onVote = chat::vote,
            onClosePoll = chat::dismissPoll,
            pinned = pinned,
            onShowPin = chat::showPin,
            // The login page takes the whole screen; the player stops meanwhile.
            // Set to show nothing until a stream is picked, there's no player area until then.
            player = if (!playerShown || siteSignIn != null || (embed == null && autoPlay == AutoPlay.Off)) null else {
                {
                    Bigscreen(
                        embed = embed,
                        playerUrl = embed?.let(chat::playerUrl),
                        origin = chat.playerOrigin,
                        live = live,
                        resolve = chat::resolve,
                        offered = offered,
                        switchTo = switchTo,
                        onPlay = { chat.watch(it) },
                    )
                }
            },
            bar = {
                // Locked, the bar under the video is covered with it: a palm on the edge mustn't hide the player.
                Box {
                    PlayerBar(
                        embed = embed,
                        live = live,
                        picked = picked != null,
                        playerShown = playerShown,
                        menuOpen = screen != "chat",
                        unreadWhispers = if (account != null) inbox.unread else null,
                        updateReady = update is io.github.strawwaffle.glorp.update.UpdateState.Available,
                        noticeUnread = notices.unread.isNotEmpty(),
                        onMenu = { screen = if (screen == "chat") "menu" else "chat" },
                        onPick = { chat.watch(it); if (it == null) following = true; playerShown = true },
                        onTogglePlayer = { playerShown = !playerShown },
                        onFullscreen = { fullscreenWanted = true },
                        // The envelope opens and closes Whispers: open, it goes back to chat.
                        onWhispers = {
                            if (screen == "whispers") screen = "chat"
                            else { communityArg = inbox.sorted.firstOrNull { it.unread > 0 }?.nick; screen = "whispers" }
                        },
                        otherStreams = chat.input.options.otherStreams,
                        onOtherStreams = chat.input.options::treatOtherStreams,
                        streamRules = chat.input.options.streamRules,
                        onStreamRule = chat.input.options::setStreamRule,
                        linkersFeatured = chat::linkersFeatured,
                        follows = BigscreenFollows(chat.bigscreen, chat.channels) {
                            // Following asks for Android's permission the first time, and wakes the background check.
                            if (notify != null && !notify.permitted) notify.ask { notifyVersion++ } else notifyVersion++
                        },
                    )
                    LockShield(playerLock, Modifier.matchParentSize(), control = false)
                }
                if (radioLine && screen != "radio") io.github.strawwaffle.glorp.ui.RadioLine(radioApp) { screen = "radio" }
                banner?.let { heard ->
                    WhisperBanner(heard.nick, heard.text, onOpen = { banner = null; communityArg = heard.nick; screen = "whispers" }, onClose = { banner = null })
                }
            },
            // Every screen with a back row on top (iOS has no Back of its own); the menu's goes to chat.
            instead = withBackRow(screen, backLabel(screen, nav.from), back, when (screen) {
                "radio" -> {
                    {
                        io.github.strawwaffle.glorp.ui.RadioView(
                            radioApp,
                            onWatch = { chat.watch(it); playerShown = true; screen = "chat" },
                            onSignIn = { radioSigningIn = true },
                        )
                    }
                }
                "menu" -> {
                    {
                        MainMenu(
                            host = chat.host,
                            state = state,
                            account = account,
                            onSignIn = { screen = "signin" },
                            onSignOut = chat::signOut,
                            onSettings = { screen = "settings" },
                            onCommunity = { communityArg = null; screen = it },
                            emotes = emotes,
                            unreadWhispers = inbox.unread,
                            onWhispers = { communityArg = null; screen = "whispers" },
                            version = updates?.currentVersion,
                            update = update,
                            onCheckUpdate = { updates?.check(force = true) },
                            onInstallUpdate = { updates?.install(it) },
                            updateOffer = { release -> updates?.offer(release) ?: ("Glorp ${release.version}" to "") },
                            onReport = diagnostics?.let { { screen = "report" } },
                            updateNote = updateNote,
                            onUpdateNote = { off ->
                                updates?.noteAnswered(off)
                                if (off) updateCheck = false
                                updateNote = false
                            },
                            notices = notices.unread,
                            onDismissNotice = notices::dismiss,
                        )
                    }
                }
                "settings" -> {
                    {
                        SettingsScreen(
                            settings = settings,
                            synced = account != null,
                            backgroundAudio = backgroundAudio,
                            onBackgroundAudio = {
                                backgroundAudio = it
                                prefs.put(BACKGROUND_AUDIO, it.toString())
                            },
                            catchUp = catchUp,
                            catchUpSpeeds = catchUpSpeeds,
                            onCatchUp = {
                                catchUp = it
                                prefs.put(CATCH_UP, it.toString())
                            },
                            options = chat.input.options,
                            flairs = flairs,
                            notify = notify,
                            notifyOptions = notifyOptions,
                            onNotifyChanged = { notifyVersion++ },
                            signedInWithCookies = account != null,
                            mentionsService = prefs.get(NotifyOptions.SERVER) != null,
                            warnings = chat.warnings,
                            onWarnings = chat::warnAbout,
                            colorTheme = colorTheme,
                            onColorTheme = { colorTheme = it; Palette.theme = it; prefs.put(COLOR_THEME, it.name) },
                            onTags = { screen = "tags" },
                            preferredPlatform = chat.preferredPlatform,
                            onPreferredPlatform = chat::preferPlatform,
                            autoPlay = chat.autoPlay,
                            onAutoPlay = chat::chooseAutoPlay,
                            liveDelay = liveDelay,
                            onLiveDelay = { liveDelay = it; prefs.put(LIVE_DELAY, it.key) },
                            steadierOnMobile = steadierOnMobile,
                            radio = radioApp,
                            onSteadierOnMobile = { steadierOnMobile = it; prefs.put(STEADIER_ON_MOBILE, it.toString()) },
                            holdToSend = holdToSend,
                            onHoldToSend = { holdToSend = it; prefs.put(HOLD_TO_SEND, it.toString()) },
                            showSent = showSent,
                            onShowSent = { showSent = it; prefs.put(SHOW_SENT, it.toString()) },
                            appFont = appFont,
                            onAppFont = { appFont = it; prefs.put(APP_FONT, it.name) },
                            textScale = textScale,
                            onTextScale = { textScale = it; prefs.put(TEXT_SCALE, it.toString()) },
                            updateCheck = updateCheck,
                            updateCounts = updates?.countsVersions != false,
                            onUpdateCheck = { on ->
                                updateCheck = on
                                updates?.checking = on
                                if (on) updates?.check()
                            },
                            testVersions = testVersions,
                            onTestVersions = { on -> testVersions = on; updates?.testVersions = on },
                            sync = sync.takeIf { it.available },
                            onSyncSignIn = { syncPage = it },
                            uploads = uploadSettings.takeIf { pictures != null },
                            shareTarget = pictures?.canShare == true,
                            controlc = controlc,
                            recentUploads = recentUploads,
                            hostAccounts = hostAccounts,
                            openAt = settingsAt,
                            looks = looks,
                        )
                    }
                }
                "report" -> diagnostics?.let { d ->
                    {
                        ReportScreen(
                            d,
                            server = syncServer,
                            client = chat.http,
                            nick = account?.nick,
                            // The whisper is written, not sent: the person sends it.
                            onWhisper = account?.let {
                                { text ->
                                    chat.openConversation(REPORTS_TO)
                                    chat.whisperInput.setDraft(text)
                                    communityArg = REPORTS_TO
                                    screen = "whispers"
                                }
                            },
                        )
                    }
                }
                "tags" -> {
                    { TagsScreen(chat.input.tags, chat.input.options, synced = account != null) }
                }
                "signin" -> {
                    {
                        SignInScreen(
                            host = chat.host,
                            busy = signingIn,
                            onSiteSignIn = if (siteLoginAvailable) {
                                { siteSignIn = "chat" }
                            } else null,
                            note = if (loginKeyCleared) "Glorp no longer signs in with login keys, so you've been signed out. Sign in again with ${chat.host}." else null,
                            syncAfter = syncAfterSignIn.takeIf { sync.available && !sync.connected },
                            onSyncAfter = { syncAfterSignIn = it },
                        )
                    }
                }
                "whispers" -> {
                    {
                        // Signed out (the login ran out): back to the menu.
                        val me = account
                        if (me == null) LaunchedEffect(Unit) { screen = "menu" }
                        else WhispersScreen(
                            inbox = inbox,
                            start = communityArg,
                            account = me,
                            connected = state == SocketState.Connected,
                            input = chat.whisperInput,
                            flairs = flairs,
                            emotes = emotes,
                            onOpen = chat::openConversation,
                            onClose = chat::closeConversation,
                            onRefresh = { chat.loadConversations() },
                            onSend = chat::whisper,
                            onEmbed = { chat.watch(it); playerShown = true },
                            backLabel = backLabel(screen, nav.from),
                            onBack = back,
                        )
                    }
                }
                "rustle", "polls", "dinkdonk", "mentions", "convo", "links", "dvr" -> {
                    {
                        // Made again only when what's in it changes: a new one on
                        // every chat message would redraw these screens each time.
                        val env = remember(emotes, flairs, account, communityArg) { CommunityEnv(
                            http = chat.http,
                            emotes = emotes,
                            flairs = flairs,
                            account = account,
                            onClose = back,
                            onWatch = { chat.watch(it); playerShown = true; screen = "chat" },
                            onOpen = { target, arg -> communityArg = arg; screen = target },
                            argument = communityArg,
                            titles = chat.linkTitles,
                            inChat = chat::inChat,
                            api = syncServer,
                        ) }
                        when (screen) {
                            // A new link or name starts the search afresh, even with the screen open.
                            // Mentions, Log search and Conversation: one window, three tabs.
                            "rustle", "mentions", "convo" -> key(communityArg) { io.github.strawwaffle.glorp.community.FinderScreen(env, screen) }
                            "polls" -> PollArchiveScreen(env)
                            "dvr" -> io.github.strawwaffle.glorp.community.DvrScreen(env)
                            "links" -> key(communityArg) { io.github.strawwaffle.glorp.community.LinksScreen(env) }
                            else -> DinkDonkScreen(env)
                        }
                    }
                }
                else -> null
            }),
        )
        siteSignIn?.let { next ->
            SiteSignIn(
                origin = origin,
                host = chat.host,
                busy = signingIn,
                onCookies = { session, result ->
                    chat.signIn(session) { error ->
                        result(error)
                        if (error == null) {
                            siteSignIn = null
                            screen = next
                            if (syncAfterSignIn && sync.available && !sync.connected) syncPage = sync.connect()
                        }
                    }
                },
                onClose = { siteSignIn = null },
            )
        }
        if (radioSigningIn) io.github.strawwaffle.glorp.ui.RadioSignIn(
            origin = origin,
            // The chat login, for the real site's sign-in (DGG Radio signs in with destiny.gg).
            plant = if (origin == "https://www.destiny.gg") (sessions.load() as? io.github.strawwaffle.glorp.auth.Session.Cookies)?.cookieHeader else null,
            onToken = { got -> got?.let { radioApp.connected(it.first, it.second) }; radioSigningIn = false },
            onClose = { radioSigningIn = false },
        )
        syncPage?.let { url ->
            SyncSignIn(
                url = url,
                origin = origin,
                // The chat login, for the same site: Allow shows signed in. Planted only in that view.
                plant = (sessions.load() as? io.github.strawwaffle.glorp.auth.Session.Cookies)?.cookieHeader,
                connected = sync.connected,
                onClose = {
                    if (!sync.connected) sync.cancelConnect()
                    syncPage = null
                },
            )
        }
        }
        }
    } }
}

private class LinkCardRequest(val url: String, val kind: PreviewKind, val flag: LinkFlag?)

/** Room kept in the draft for an uploaded picture's link (they're about 40 characters). */
private const val LINK_ROOM = 64

private const val BACKGROUND_AUDIO = "background-audio"
private const val CATCH_UP = "catch-up"
private const val LIVE_DELAY = "live-delay"
private const val STEADIER_ON_MOBILE = "steadier-on-mobile"
private const val HOLD_TO_SEND = "hold-to-send"
private const val SHOW_SENT = "show-sent"
private const val APP_FONT = "app-font"
private const val COLOR_THEME = "color-theme"
private const val TEXT_SCALE = "text-scale"

/** The streams next and previous step through: the bar's "What chat is watching" list, in its order. */
private fun stepOrderOf(live: io.github.strawwaffle.glorp.site.LiveState): List<io.github.strawwaffle.glorp.site.Embed> =
    (live.liveStreams.map { it.embed } + live.embeds.filter { !live.isBanned(it.embed) }.map { it.embed })
        .distinctBy { it.key.lowercase() }

/** What the media controls show for [embed]: Destiny's stream, or the embed as chat lists it. */
private fun nowPlayingOf(
    embed: io.github.strawwaffle.glorp.site.Embed,
    live: io.github.strawwaffle.glorp.site.LiveState,
): io.github.strawwaffle.glorp.video.NowPlayingInfo {
    io.github.strawwaffle.glorp.video.RadioTracks.itemOf(embed)?.let { item ->
        return io.github.strawwaffle.glorp.video.NowPlayingInfo(
            item.media.title,
            listOf(item.media.artist, if (io.github.strawwaffle.glorp.video.RadioTracks.isPreview(embed)) "Preview" else "DGG Radio").filter { it.isNotBlank() }.joinToString(" · "),
            album = item.requestedBy?.let { "Requested by $it" },
            artworkUrl = item.media.thumbnailUrl,
        )
    }
    val platform = io.github.strawwaffle.glorp.ui.PlatformIcons.name(embed.platform)
    live.streams.firstOrNull { it.embed.key.equals(embed.key, ignoreCase = true) }?.let { stream ->
        return io.github.strawwaffle.glorp.video.NowPlayingInfo(stream.title ?: "Destiny", "Destiny on $platform", artworkUrl = stream.preview)
    }
    val listing = live.embeds.firstOrNull { it.embed.key.equals(embed.key, ignoreCase = true) }
    val name = listing?.displayName ?: embed.id
    return io.github.strawwaffle.glorp.video.NowPlayingInfo(listing?.title ?: name, "$name on $platform", artworkUrl = listing?.preview)
}

/** DGG Radio's track in [stream]'s place while the stream carries the station. */
private fun withRadio(
    stream: io.github.strawwaffle.glorp.video.NowPlayingInfo,
    radio: io.github.strawwaffle.glorp.community.DggRadio.Track?,
): io.github.strawwaffle.glorp.video.NowPlayingInfo = if (radio == null) stream else io.github.strawwaffle.glorp.video.NowPlayingInfo(
    title = radio.title,
    artist = listOf(radio.artist, radio.station).filter { it.isNotBlank() }.joinToString(" · "),
    album = radio.requestedBy?.let { "Requested by $it" },
    artworkUrl = radio.artworkUrl ?: stream.artworkUrl,
)

/** Who a sent problem report's code can be whispered to. */
private const val REPORTS_TO = "StrawWaffle"

/**
 * Which screen shows, and where back goes from it: chat or the menu,
 * whichever it was opened from. A screen opened from another screen (a
 * report's whisper, a link in Rustle) goes back where that one would.
 */
@Stable
private class Nav(screen: String = "chat", from: String = "menu") {
    private var current by mutableStateOf(screen)
    var from by mutableStateOf(from)
        private set

    var screen: String
        get() = current
        set(value) {
            if (value == current) return
            if (current == "chat" || current == "menu") from = current
            current = value
        }

    companion object {
        val Saver = listSaver<Nav, String>(save = { listOf(it.screen, it.from) }, restore = { Nav(it[0], it[1]) })
    }
}

/** What the back row says on [screen]: where back goes. Tags opens from Settings; the menu closes to chat. */
private fun backLabel(screen: String, from: String) = when {
    screen == "tags" -> "Settings"
    screen == "menu" -> "Chat"
    from == "chat" -> "Chat"
    else -> "Menu"
}

/**
 * [body] (a screen in chat's place) with a back row on top saying [label]:
 * the menu's too ("‹ Chat"), so a menu opened sideways, beside the player,
 * shows a way back where the screen is.
 */
private fun withBackRow(screen: String, label: String, back: () -> Unit, body: (@Composable () -> Unit)?): (@Composable () -> Unit)? {
    if (body == null) return body
    // Keyed by screen, so a page's place (a settings section) isn't carried to the next screen.
    return { key(screen) { ScreenWithBack(label, back) { body() } } }
}
