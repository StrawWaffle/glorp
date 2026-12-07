package io.github.strawwaffle.glorp

import io.github.strawwaffle.glorp.diag.Crashes
import io.github.strawwaffle.glorp.diag.AppLog
import android.app.PictureInPictureParams
import android.os.Build
import android.os.Bundle
import android.util.Rational
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.geometry.Rect
import androidx.core.app.PictureInPictureModeChangedInfo
import androidx.core.util.Consumer
import io.github.strawwaffle.glorp.auth.KeystoreSessionStore
import io.github.strawwaffle.glorp.auth.Session
import io.github.strawwaffle.glorp.chat.SharedChatPrefs
import io.github.strawwaffle.glorp.ui.PictureInPicture
import io.github.strawwaffle.glorp.update.androidUpdates
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch
import android.Manifest
import android.content.Intent
import androidx.activity.result.contract.ActivityResultContracts
import io.github.strawwaffle.glorp.notify.Alert
import io.github.strawwaffle.glorp.notify.AlertCheck
import io.github.strawwaffle.glorp.notify.Notifier
import io.github.strawwaffle.glorp.notify.NotifyControls
import io.github.strawwaffle.glorp.notify.NotifyOptions
import io.github.strawwaffle.glorp.notify.OpenRequests

class MainActivity : ComponentActivity() {
    private var inPip by mutableStateOf(false)
    private var videoShowing = false
    private var videoBounds: android.graphics.Rect? = null

    private val pipListener = Consumer<PictureInPictureModeChangedInfo> {
        inPip = it.isInPictureInPictureMode
        // Out of picture in picture while stopped: the window was swiped away,
        // which means stop, sound included. A screensaver or the lock screen
        // stops the app too, but leaves the window as it was, sound playing.
        // Checked a moment later: Android doesn't promise whether this comes
        // before or after the app is stopped, or started again when the
        // window is opened up from the lock screen.
        window.decorView.removeCallbacks(pipClosed)
        if (!it.isInPictureInPictureMode) window.decorView.postDelayed(pipClosed, 500)
    }
    private val pipClosed = Runnable {
        if (!isInPictureInPictureMode && !lifecycle.currentState.isAtLeast(androidx.lifecycle.Lifecycle.State.STARTED)) {
            AppLog.note("player", "picture in picture closed")
            io.github.strawwaffle.glorp.video.Playback.release(this)
        }
    }

    // Android 13+ asks the user before an app may notify.
    private var onPermission: ((Boolean) -> Unit)? = null
    private val askPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        onPermission?.invoke(granted)
        onPermission = null
    }

    // Android's photo picker: pictures only, and no storage permission.
    private var onPicture: ((io.github.strawwaffle.glorp.upload.PickedPicture?) -> Unit)? = null
    private val pickPicture = registerForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        val done = onPicture ?: return@registerForActivityResult
        onPicture = null
        if (uri == null) return@registerForActivityResult done(null)
        lifecycleScope.launch {
            val picked = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) { readPicture(applicationContext, uri) }
            done(picked)
        }
    }

    private val pictures = object : io.github.strawwaffle.glorp.upload.PicturePlatform {
        override fun pick(onPicked: (io.github.strawwaffle.glorp.upload.PickedPicture?) -> Unit) {
            onPicture = onPicked
            pickPicture.launch(androidx.activity.result.PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
        }
        override fun setShareTarget(on: Boolean) = ShareActivity.setShareTarget(applicationContext, on)
    }

    private val notify = object : NotifyControls {
        override val permitted: Boolean get() = Notifier.permitted(applicationContext)
        override fun ask(onResult: (Boolean) -> Unit) {
            if (permitted || Build.VERSION.SDK_INT < 33) return onResult(permitted)
            onPermission = onResult
            askPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
        override fun changed() = Notifier.schedule(applicationContext)
        override fun openSystemSettings() = Notifier.openSystemSettings(this@MainActivity)
        override fun show(alert: Alert) {
            if (permitted) Notifier.post(applicationContext, alert)
        }
        override fun listenForVotes() {
            io.github.strawwaffle.glorp.notify.VoteListener.start(applicationContext)
        }
        override fun setLive(connected: Boolean, catchUp: Boolean) {
            if (Notifier.liveChat != connected) AppLog.note("notify", if (connected) "chat live: the background check stays quiet" else "chat closed: the background check notifies")
            if (!connected || !catchUp) {
                Notifier.liveChat = connected
                return
            }
            // Back after a drop with the app off screen: look for what came meanwhile, then go quiet.
            lifecycleScope.launch(kotlinx.coroutines.Dispatchers.IO) {
                runCatching { Notifier.check(applicationContext) }
                Notifier.liveChat = true
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Crashes.install(applicationContext, if (BuildConfig.DEV_IMPORT) "${BuildConfig.VERSION_NAME} (dev)" else BuildConfig.VERSION_NAME)
        // Before anything sizes a cache by it.
        io.github.strawwaffle.glorp.diag.installMemoryHooks(applicationContext)
        AppLog.note("app", "started" + if (savedInstanceState != null) " again (restored)" else "")
        enableEdgeToEdge()
        val sessions = KeystoreSessionStore(applicationContext)
        // Settings sync's device token, encrypted as the login is.
        val syncTokens = io.github.strawwaffle.glorp.auth.KeystoreSecretStore(applicationContext, "sync-token")
        // DGG Radio's token for the app, the same way.
        val radioTokens = io.github.strawwaffle.glorp.auth.KeystoreSecretStore(applicationContext, "radio-token")
        // The ControlC account's token, the same way; and the context its nudity check's web view needs.
        val controlcTokens = io.github.strawwaffle.glorp.auth.KeystoreSecretStore(applicationContext, "controlc-token")
        // femboy.beauty's delete links for the recent uploads: each deletes a picture, so sealed the same way.
        val uploadDeleteLinks = io.github.strawwaffle.glorp.auth.KeystoreSecretStore(applicationContext, "upload-delete-links")
        // Keys pasted in for upload hosts' accounts (catbox's userhash), sealed the same way.
        val uploadAccounts = io.github.strawwaffle.glorp.auth.KeystoreSecretStore(applicationContext, "upload-accounts")
        io.github.strawwaffle.glorp.upload.WebViewNudityCheck.context = applicationContext
        if (BuildConfig.DEV_IMPORT) {
            importDevSession(sessions)
            io.github.strawwaffle.glorp.video.Playback.logLive = true
            // Lets the player's pages be inspected from desktop Chrome.
            android.webkit.WebView.setWebContentsDebuggingEnabled(true)
        }
        // Dev builds: `am start … --es embed kick/destiny` opens an embed, for
        // trying players without posting links in chat.
        val embed = if (BuildConfig.DEV_IMPORT) intent?.getStringExtra("embed") else null
        val frames = if (BuildConfig.DEV_IMPORT) devFrames() else emptyList()
        // Dev builds: `--es notify-test mention|whisper|live|vote|movienight` posts a sample notification, to try where tapping it goes.
        if (BuildConfig.DEV_IMPORT) intent?.getStringExtra("notify-test")?.let(::postTestNotification)
        // Dev builds: `--es expire-test 30`: the first player's address "expires" after 30 s.
        if (BuildConfig.DEV_IMPORT) intent?.getStringExtra("expire-test")?.toLongOrNull()?.let {
            io.github.strawwaffle.glorp.video.Playback.expireTestMs = it * 1000
        }
        // Dev builds: `--es chattext 0` draws chat the old way (a component per picture), to compare.
        if (BuildConfig.DEV_IMPORT && intent?.getStringExtra("chattext") == "0") {
            io.github.strawwaffle.glorp.ui.ChatRendering.singleNode = false
        }
        if (BuildConfig.DEV_IMPORT) intent?.getStringExtra("emote-cdn")?.let { io.github.strawwaffle.glorp.ui.ChatRendering.emoteCdn = it }
        if (BuildConfig.DEV_IMPORT) intent?.getStringExtra("emote-clock")?.toLongOrNull()?.let { io.github.strawwaffle.glorp.ui.ChatRendering.clockAt = it }
        // Dev builds: `--es upload-list-demo 1` fills the recent uploads with made-up rows, for screenshots (nothing is uploaded).
        if (BuildConfig.DEV_IMPORT) intent?.getStringExtra("upload-list-demo")?.let {
            io.github.strawwaffle.glorp.upload.fillUploadListDemo(applicationContext, uploadDeleteLinks, it)
        }
        // Dev builds: made-up chat, warnings and sync for screenshots (see DevDemo).
        if (BuildConfig.DEV_IMPORT) intent?.let { i ->
            val demo = io.github.strawwaffle.glorp.chat.DevDemo
            demo.framesOnly = i.getStringExtra("chat-demo") == "1"
            demo.nukes = i.getStringExtra("demo-nuke")?.let { listOf(io.github.strawwaffle.glorp.chat.Nuke(it, "mute", "10m")) }
            demo.mutelinks = i.getStringExtra("demo-mutelinks")?.let { io.github.strawwaffle.glorp.chat.Mutelinks("on", null, it) }
            demo.syncNick = i.getStringExtra("sync-demo")
            // Made-up DGG Radio and polecat.me answers, for screenshots (kept, unlike dev-frames).
            getExternalFilesDir(null)?.resolve("dev-answers.json")?.takeIf { it.exists() }?.let { demo.loadAnswers(it.readText()) }
        }
        // Dev builds: `--es crash-test 1` crashes a few seconds in, to try the crash report.
        if (BuildConfig.DEV_IMPORT && intent?.getStringExtra("crash-test") != null) {
            android.os.Handler(mainLooper).postDelayed({ error("Crash test from a dev build") }, 4_000)
        }
        // Releases check for a newer one in strawwaffle.dev's releases.json (and count the version
        // on the Glorp API once a day); dev builds come over adb. `--es update-demo 1` makes a dev build
        // think it is 0.0.1, to see an update offered and the note on counting (it counts
        // nothing; installing fails: a release is signed with another key).
        val apiUrl = BuildConfig.API_URL.ifBlank { null }
        val updates = if (BuildConfig.SELF_UPDATE) androidUpdates(this, SharedChatPrefs(applicationContext), BuildConfig.VERSION_NAME, lifecycleScope, apiUrl, counts = true)
        else if (BuildConfig.DEV_IMPORT && intent?.getStringExtra("update-demo") != null) androidUpdates(this, SharedChatPrefs(applicationContext), "0.0.1", lifecycleScope, apiUrl, counts = false)
        else null
        addOnPictureInPictureModeChangedListener(pipListener)
        inPip = isInPictureInPictureMode
        takeOpenRequest(intent)
        // Where the background check asks for mentions (see Notifier).
        SharedChatPrefs(applicationContext).put(NotifyOptions.SERVER, BuildConfig.MENTIONS_API_URL.ifBlank { null })
        SharedChatPrefs(applicationContext).put(io.github.strawwaffle.glorp.notify.MovieNightOptions.SERVER, BuildConfig.API_URL.ifBlank { null })
        setContent {
            GlorpApp(
                origin = BuildConfig.SITE_ORIGIN,
                sessions = sessions,
                prefs = SharedChatPrefs(applicationContext),
                initialEmbed = embed,
                devFrames = frames,
                updates = updates,
                pictureInPicture = PictureInPicture(
                    active = inPip,
                    setAvailable = { showing -> videoShowing = showing; updatePipParams() },
                    setVideoBounds = ::onVideoBounds,
                ),
                notify = notify,
                diagnostics = Crashes.diagnostics(applicationContext, BuildConfig.VERSION_NAME, dev = BuildConfig.DEV_IMPORT),
                syncServer = BuildConfig.API_URL.ifBlank { null },
                syncTokens = syncTokens,
                radioTokens = radioTokens,
                pictures = pictures,
                controlcTokens = controlcTokens,
                uploadDeleteLinks = uploadDeleteLinks,
                uploadAccounts = uploadAccounts,
                appVersion = BuildConfig.VERSION_NAME,
            )
        }
    }

    private fun postTestNotification(kind: String) {
        val alert = when (kind) {
            "live" -> Alert(Alert.Kind.Live, "Destiny is live on Kick", "chillin like a villain", AlertCheck.OPEN_LIVE)
            "whisper" -> Alert(Alert.Kind.Whisper, "Whisper from StrawWaffle", "you there?", AlertCheck.OPEN_WHISPER + "StrawWaffle")
            "vote" -> io.github.strawwaffle.glorp.notify.voteAlert(io.github.strawwaffle.glorp.notify.MovieVote("poll", "90Ypt", "SEEN MOVIES ALLOWED", 0))
            "movienight" -> io.github.strawwaffle.glorp.notify.movieNightOn()
            else -> Alert(
                Alert.Kind.Mention, "mrmouton mentioned you", "YeeLaugh",
                // As the site's mentions give it: to the second.
                "https://rustlesearch.dev/surrounds?channel=Destinygg&date=2026-11-23T02%3A23%3A32Z&username=mrmouton",
            )
        }
        Notifier.post(applicationContext, alert)
    }

    /** A tapped notification says where to go (see Notifier). */
    private fun takeOpenRequest(intent: Intent?) {
        intent?.getStringExtra(Notifier.EXTRA_OPEN)?.let { OpenRequests.pending.value = it }
        intent?.removeExtra(Notifier.EXTRA_OPEN)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        takeOpenRequest(intent)
    }

    override fun onDestroy() {
        // Not for this activity to decide once it's gone (a new one may have the player).
        window.decorView.removeCallbacks(pipClosed)
        removeOnPictureInPictureModeChangedListener(pipListener)
        super.onDestroy()
    }

    private fun onVideoBounds(bounds: Rect) {
        // Telling the system is a call into another process: only when the
        // video really moved, and not while the window is changing mode.
        if (isInPictureInPictureMode) return
        val rect = android.graphics.Rect(bounds.left.toInt(), bounds.top.toInt(), bounds.right.toInt(), bounds.bottom.toInt())
        val old = videoBounds
        if (rect.isEmpty) return
        if (old != null && kotlin.math.abs(old.top - rect.top) < 4 && kotlin.math.abs(old.bottom - rect.bottom) < 4 &&
            kotlin.math.abs(old.left - rect.left) < 4 && kotlin.math.abs(old.right - rect.right) < 4
        ) return
        videoBounds = rect
        updatePipParams()
    }

    /**
     * Android 12 and later shrink the app to the video by themselves when it's
     * left while a video shows; the bounds let the window animate from where
     * the video was.
     */
    private fun pipParams(): PictureInPictureParams =
        PictureInPictureParams.Builder()
            .setAspectRatio(Rational(16, 9))
            .apply { videoBounds?.let(::setSourceRectHint) }
            .apply { if (Build.VERSION.SDK_INT >= 31) setAutoEnterEnabled(videoShowing).setSeamlessResizeEnabled(true) }
            .build()

    private fun updatePipParams() {
        setPictureInPictureParams(pipParams())
    }

    // Before Android 12 the app has to ask when the user leaves it.
    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        if (Build.VERSION.SDK_INT < 31 && videoShowing && !isInPictureInPictureMode) {
            enterPictureInPictureMode(pipParams())
        }
    }

    /**
     * Dev and debug builds only: a test-site login in the app's external files
     * folder (`Android/data/<package>/files/dev-session`, which adb can write)
     * is moved into the encrypted store and the file deleted. The file holds
     * `c`, `sid` and `rememberme`, one per line (the stored form, [Session.decode]).
     * Release builds never look for it.
     */
    /**
     * Dev and debug builds only: chat frames to play as if the server sent
     * them, from `files/dev-frames` (deleted once read), for trying what the
     * test account can't start, such as polls. One frame per line; `sleep N`
     * waits N ms, and `${'$'}NOW` is the time in milliseconds when it's played.
     */
    private fun devFrames(): List<String> {
        val file = getExternalFilesDir(null)?.resolve("dev-frames") ?: return emptyList()
        if (!file.exists()) return emptyList()
        val lines = file.readLines().map { it.trim() }.filter { it.isNotEmpty() }
        file.delete()
        return lines
    }

    private fun importDevSession(sessions: KeystoreSessionStore) {
        val file = getExternalFilesDir(null)?.resolve("dev-session") ?: return
        if (!file.exists()) return
        val text = file.readText()
        file.delete()
        val session = Session.decode(text.trim().replace("\r", ""))
        io.github.strawwaffle.glorp.diag.AppLog.note(
            "signin",
            "dev-session imported: " + when (session) {
                is Session.Cookies -> "cookies"
                null -> "unreadable, ignored"
            },
        )
        session?.let(sessions::save)
    }
}
