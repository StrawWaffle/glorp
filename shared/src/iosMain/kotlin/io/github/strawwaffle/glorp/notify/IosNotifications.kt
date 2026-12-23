package io.github.strawwaffle.glorp.notify

import io.github.strawwaffle.glorp.auth.KeychainSessionStore
import io.github.strawwaffle.glorp.auth.Session
import io.github.strawwaffle.glorp.chat.ChatPrefs
import io.github.strawwaffle.glorp.chat.ChatSettings
import io.github.strawwaffle.glorp.chat.UserDefaultsChatPrefs
import io.github.strawwaffle.glorp.diag.AppLog
import io.github.strawwaffle.glorp.net.createHttpClient
import io.github.strawwaffle.glorp.ui.NowPlayingCenter
import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.coroutines.Job
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import platform.BackgroundTasks.BGAppRefreshTaskRequest
import platform.BackgroundTasks.BGTask
import platform.BackgroundTasks.BGTaskScheduler
import platform.Foundation.NSDate
import platform.Foundation.NSNotificationCenter
import platform.Foundation.NSOperationQueue
import platform.Foundation.NSURL
import platform.Foundation.dateWithTimeIntervalSinceNow
import platform.UIKit.UIApplication
import platform.UIKit.UIApplicationDidBecomeActiveNotification
import platform.UIKit.UIApplicationOpenNotificationSettingsURLString
import platform.UIKit.UIApplicationState
import platform.UserNotifications.UNAuthorizationOptionAlert
import platform.UserNotifications.UNAuthorizationOptionSound
import platform.UserNotifications.UNAuthorizationStatusAuthorized
import platform.UserNotifications.UNAuthorizationStatusDenied
import platform.UserNotifications.UNAuthorizationStatusEphemeral
import platform.UserNotifications.UNAuthorizationStatusProvisional
import platform.UserNotifications.UNMutableNotificationContent
import platform.UserNotifications.UNNotification
import platform.UserNotifications.UNNotificationPresentationOptionBanner
import platform.UserNotifications.UNNotificationPresentationOptionList
import platform.UserNotifications.UNNotificationPresentationOptionSound
import platform.UserNotifications.UNNotificationPresentationOptions
import platform.UserNotifications.UNNotificationRequest
import platform.UserNotifications.UNNotificationResponse
import platform.UserNotifications.UNNotificationSound
import platform.UserNotifications.UNNotificationTrigger
import platform.UserNotifications.UNTimeIntervalNotificationTrigger
import platform.UserNotifications.UNUserNotificationCenter
import platform.UserNotifications.UNUserNotificationCenterDelegateProtocol
import platform.darwin.NSObject
import kotlin.concurrent.Volatile

/**
 * Notifications on iOS, all local (UNUserNotificationCenter): the app is
 * signed with a free Apple ID through SideStore, and push needs Apple's paid
 * program. So, as on Android without chat: a background look at the site
 * ([backgroundCheck]), here as a BGAppRefreshTask. iOS decides when that runs,
 * from how the app is used, often hours apart, and never after the app is
 * swiped away; [NotifyOptions.intervalMinutes] is only the soonest it may.
 * A look costs one small request per kind turned on, and nothing runs between
 * looks. With a stream playing in the background, chat stays connected and
 * notifies at once (see `nativePlaybackPlaying`).
 *
 * [launch] must run from the app delegate's didFinishLaunching (iosApp/'s
 * AppDelegate): iOS refuses a background task's handler registered later,
 * and a tap on a notification that launched the app goes to the delegate set
 * by then.
 */
@OptIn(ExperimentalForeignApi::class)
object IosNotifications {
    /** The background check's task, also in Info.plist's BGTaskSchedulerPermittedIdentifiers. */
    const val REFRESH_TASK = "io.github.strawwaffle.glorp.check"

    private const val OPEN = "open"
    private const val KIND = "kind"
    private const val LISTEN = "listen"
    private const val REMINDER = "movienight-"
    private const val NIGHT_MS = 3 * 60 * 60_000L
    private const val BEFORE = 15 * 60_000L

    private val scope = MainScope()
    private val center get() = UNUserNotificationCenter.currentNotificationCenter()

    // Strong: the center holds its delegate weakly.
    private val delegate = Delegate()
    private var registered = false

    /** Whether iOS lets Glorp notify, as last read (it's only asked asynchronously). */
    @Volatile
    private var authorized = false

    /** True while chat is connected: it notifies as things arrive, so the background check stays quiet. */
    @Volatile
    private var liveChat = false

    private var votes: Job? = null

    /** From the app delegate's didFinishLaunching (see the class's note). Once. */
    fun launch() {
        if (registered) return
        center.delegate = delegate
        registered = BGTaskScheduler.sharedScheduler.registerForTaskWithIdentifier(REFRESH_TASK, usingQueue = null) { task ->
            // On a background queue: the check itself runs on the main thread.
            scope.launch { task?.let(::runTask) }
        }
        if (!registered) AppLog.note("notify", "iOS refused the background check's task")
        readPermission()
        // Turned on or off in iOS's settings while away.
        NSNotificationCenter.defaultCenter.addObserverForName(UIApplicationDidBecomeActiveNotification, null, NSOperationQueue.mainQueue) { _ ->
            readPermission()
        }
    }

    val controls: NotifyControls = object : NotifyControls {
        override val platform = NotifyPlatform.Ios
        override val permitted: Boolean get() = authorized

        override fun ask(onResult: (Boolean) -> Unit) {
            center.getNotificationSettingsWithCompletionHandler { settings ->
                val status = settings?.authorizationStatus
                scope.launch {
                    when {
                        status != null && allowed(status) -> { authorized = true; onResult(true) }
                        // Asked before and refused: iOS won't ask again, only its settings can allow it.
                        status == UNAuthorizationStatusDenied -> { openSystemSettings(); onResult(false) }
                        else -> center.requestAuthorizationWithOptions(UNAuthorizationOptionAlert or UNAuthorizationOptionSound) { granted, _ ->
                            scope.launch { authorized = granted; onResult(granted) }
                        }
                    }
                }
            }
        }

        override fun changed() = schedule()

        override fun openSystemSettings() {
            val url = NSURL.URLWithString(UIApplicationOpenNotificationSettingsURLString) ?: return
            UIApplication.sharedApplication.openURL(url, options = emptyMap<Any?, Any?>(), completionHandler = null)
        }

        override fun show(alert: Alert) = post(alert)

        override fun setLive(connected: Boolean, catchUp: Boolean) {
            if (liveChat != connected) AppLog.note("notify", if (connected) "chat live: the background check stays quiet" else "chat closed: the background check notifies")
            if (!connected || !catchUp) {
                liveChat = connected
                return
            }
            // Back after a drop with the app off screen: look for what came meanwhile, then go quiet.
            scope.launch {
                check()
                liveChat = true
            }
        }

        override fun listenForVotes() {
            startListening()
        }
    }

    private fun allowed(status: Long) =
        status == UNAuthorizationStatusAuthorized || status == UNAuthorizationStatusProvisional || status == UNAuthorizationStatusEphemeral

    private fun readPermission() {
        center.getNotificationSettingsWithCompletionHandler { settings ->
            authorized = settings?.authorizationStatus?.let(::allowed) == true
        }
    }

    private suspend fun permittedNow(): Boolean = suspendCancellableCoroutine { done ->
        center.getNotificationSettingsWithCompletionHandler { settings ->
            authorized = settings?.authorizationStatus?.let(::allowed) == true
            done.resumeWith(Result.success(authorized))
        }
    }

    /** Asks iOS for the next look, no sooner than the interval chosen, or cancels it when nothing is wanted. */
    private fun schedule() {
        val prefs = UserDefaultsChatPrefs()
        val options = NotifyOptions(prefs, ChatSettings(prefs))
        if (!options.movieNight.reminders) cancelReminders()
        if (!registered) return
        val scheduler = BGTaskScheduler.sharedScheduler
        if (!options.any) {
            scheduler.cancelTaskRequestWithIdentifier(REFRESH_TASK)
            return
        }
        val request = BGAppRefreshTaskRequest(identifier = REFRESH_TASK)
        request.earliestBeginDate = NSDate.dateWithTimeIntervalSinceNow(options.intervalMinutes * 60.0)
        // Replaces the one asked for before. Refused on the simulator, and when Background App Refresh is off.
        if (!scheduler.submitTaskRequest(request, error = null)) AppLog.note("notify", "iOS refused to book the background check")
    }

    private fun runTask(task: BGTask) {
        // The next one first, as Apple asks: this one may be cut short.
        schedule()
        val job = scope.launch { check() }
        task.expirationHandler = { job.cancel() }
        job.invokeOnCompletion { cause -> task.setTaskCompletedWithSuccess(cause == null) }
    }

    /** One background look ([backgroundCheck]); never throws. */
    private suspend fun check() {
        try {
            val prefs = UserDefaultsChatPrefs()
            if (!NotifyOptions(prefs, ChatSettings(prefs)).any) return
            // Notifications turned off in iOS: don't ask the site, and leave what's unseen for when they're back.
            if (!permittedNow()) return
            if (prefs.get(NotifyOptions.ORIGIN) == null) return
            val cookies = KeychainSessionStore().load() as? Session.Cookies
            val client = createHttpClient()
            try {
                backgroundCheck(client, prefs, cookies, platform(prefs))
            } finally {
                client.close()
            }
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (e: Exception) {
            AppLog.note("notify", "background check failed", e)
        }
    }

    private fun platform(prefs: ChatPrefs) = object : CheckPlatform {
        override fun post(alert: Alert) = IosNotifications.post(alert)
        override val liveChat: Boolean get() = IosNotifications.liveChat
        override fun listenForVotes(): Boolean = startListening()
        override fun remindAt(start: Long) = remind(start)
    }

    /** A local notification, now or after [after] seconds. */
    private fun post(alert: Alert, id: String = alert.open, after: Double = 0.0) {
        if (!authorized) return
        val content = UNMutableNotificationContent()
        content.setTitle(alert.title)
        content.setBody(alert.text)
        content.setSound(UNNotificationSound.defaultSound())
        // Grouped by kind in Notification Center.
        content.setThreadIdentifier(alert.kind.name)
        val listen = alert.actions.any { it.command == LISTEN_COMMAND }
        content.setUserInfo(mapOf<Any?, Any?>(OPEN to alert.open, KIND to alert.kind.name, LISTEN to listen.toString()))
        val trigger: UNNotificationTrigger? = if (after > 0) UNTimeIntervalNotificationTrigger.triggerWithTimeInterval(after, repeats = false) else null
        // The same target again replaces the one shown, as on Android.
        val request = UNNotificationRequest.requestWithIdentifier(id, content, trigger)
        center.addNotificationRequest(request) { error -> error?.let { AppLog.note("notify", "iOS refused a notification: ${it.localizedDescription}") } }
    }

    /** A movie night's reminder, booked with iOS a quarter of an hour before [start]; booking it again replaces it. */
    private fun remind(start: Long) {
        val now = kotlin.time.Clock.System.now().toEpochMilliseconds()
        val at = maxOf(start - BEFORE, now + 5_000)
        post(movieNightReminder(start, at), id = REMINDER + start / 60_000, after = (at - now) / 1000.0)
    }

    private fun cancelReminders() {
        center.getPendingNotificationRequestsWithCompletionHandler { pending ->
            val ids = pending.orEmpty().mapNotNull { (it as? UNNotificationRequest)?.identifier?.takeIf { id -> id.startsWith(REMINDER) } }
            if (ids.isNotEmpty()) center.removePendingNotificationRequestsWithIdentifiers(ids)
        }
    }

    /**
     * During a movie night: the votes socket ([holdVoteSocket]) for as long as
     * iOS keeps Glorp running, on screen or playing a stream in the background.
     * Suspended, it stops with the app and reconnects when it runs again. No
     * use starting it from a background check (iOS gives that half a minute):
     * false then, and the check offers it instead, a tap on the offer starting it.
     */
    private fun startListening(): Boolean {
        if (votes?.isActive == true) return true
        val background = UIApplication.sharedApplication.applicationState == UIApplicationState.UIApplicationStateBackground
        if (background && !NowPlayingCenter.playing) return false
        val prefs = UserDefaultsChatPrefs()
        val options = NotifyOptions(prefs, ChatSettings(prefs)).movieNight
        val server = prefs.get(MovieNightOptions.SERVER) ?: return false
        if (!options.votes) return false
        val now = kotlin.time.Clock.System.now().toEpochMilliseconds()
        // A night just found to be on may not have its end yet: give it the usual three hours.
        if (options.nightUntil < now) options.nightUntil = now + NIGHT_MS
        AppLog.note("movienight", "listening until ${options.nightUntil}")
        votes = scope.launch {
            val client = createHttpClient()
            try {
                holdVoteSocket(client, server, options) { vote -> if (options.votes && options.firstTime(vote)) post(voteAlert(vote)) }
                AppLog.note("movienight", "the night is over")
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (e: Exception) {
                AppLog.note("movienight", "listening failed", e)
            } finally {
                client.close()
            }
        }
        return true
    }

    /** Where a tap goes: into the app ([OpenRequests]), a vote on dinkdonk.mov, or listening for votes. */
    private fun tapped(userInfo: Map<Any?, *>) {
        val open = userInfo[OPEN] as? String ?: return
        val kind = userInfo[KIND] as? String
        when {
            // "Listen for votes" (Android's button): the tap opens Glorp, which then listens.
            userInfo[LISTEN] == "true" -> startListening()
            kind == Alert.Kind.Vote.name || kind == Alert.Kind.MovieNight.name ->
                NSURL.URLWithString(open)?.let { UIApplication.sharedApplication.openURL(it, options = emptyMap<Any?, Any?>(), completionHandler = null) }
            else -> OpenRequests.pending.value = open
        }
    }

    private class Delegate : NSObject(), UNUserNotificationCenterDelegateProtocol {
        // With Glorp on screen: shown all the same, as Android does (the app only posts what it doesn't show itself).
        override fun userNotificationCenter(
            center: UNUserNotificationCenter,
            willPresentNotification: UNNotification,
            withCompletionHandler: (UNNotificationPresentationOptions) -> Unit,
        ) {
            withCompletionHandler(UNNotificationPresentationOptionBanner or UNNotificationPresentationOptionList or UNNotificationPresentationOptionSound)
        }

        override fun userNotificationCenter(
            center: UNUserNotificationCenter,
            didReceiveNotificationResponse: UNNotificationResponse,
            withCompletionHandler: () -> Unit,
        ) {
            tapped(didReceiveNotificationResponse.notification.request.content.userInfo)
            withCompletionHandler()
        }
    }
}
