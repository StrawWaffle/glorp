package io.github.strawwaffle.glorp.notify

import io.github.strawwaffle.glorp.auth.Session
import io.github.strawwaffle.glorp.chat.ChatPrefs
import io.github.strawwaffle.glorp.chat.ChatSettings
import io.github.strawwaffle.glorp.community.DinkDonkClient
import io.github.strawwaffle.glorp.diag.AppLog
import io.github.strawwaffle.glorp.site.LiveSocket
import io.github.strawwaffle.glorp.site.Site
import io.ktor.client.HttpClient

/** What a background check needs from the platform it runs on (Android's job, iOS's app refresh). */
interface CheckPlatform {
    /** Posts [alert] as a notification, if notifications are allowed. */
    fun post(alert: Alert)

    /** Whether chat is connected right now: then it has already told of whispers and mentions. */
    val liveChat: Boolean

    /** Starts listening for a movie night's votes; false where that can't start from here (then it's offered once). */
    fun listenForVotes(): Boolean

    /** Books a reminder before the session that starts at [start] (ms). */
    fun remindAt(start: Long)
}

/**
 * One background look, the same on every platform: what [AlertCheck] finds
 * (posted as it's found, so a check cut short still posts what it had), then
 * the movie-night part. The platform makes the client and reads the login;
 * the running app leaves the site's address and the signed-in name in [prefs].
 * Returns the number of alerts found, or null when nothing was asked.
 */
suspend fun backgroundCheck(client: HttpClient, prefs: ChatPrefs, cookies: Session.Cookies?, platform: CheckPlatform): Int? {
    val options = NotifyOptions(prefs, ChatSettings(prefs))
    if (!options.any) return null
    val origin = prefs.get(NotifyOptions.ORIGIN) ?: return null
    val site = Site.guess(origin)
    val alerts = AlertCheck(
        client, site, prefs, options, cookies, prefs.get(NotifyOptions.NICK), prefs.get(NotifyOptions.SERVER),
        // Bigscreen: a few seconds on the site's live socket, signed out.
        liveSnapshot = { LiveSocket(client, site).snapshot() },
    ).run { found ->
        // While chat is connected it has already told of whispers and mentions; going live
        // and bigscreen it never does (bigscreen's memory is shared, so nothing repeats).
        found.filter { !platform.liveChat || it.kind == Alert.Kind.Live || it.kind == Alert.Kind.Bigscreen }.forEach(platform::post)
    }
    AppLog.note("notify", "background check: ${alerts.size} new")
    runCatching { movieNightCheck(client, prefs, options.movieNight, platform) }.onFailure { AppLog.note("movienight", "check failed", it) }
    return alerts.size
}

/**
 * The movie-night part of the background check: asks the server whether a
 * night is on (telling any vote that's open right now), and starts the
 * listener, or offers it where the platform won't let it start on its own.
 * Once or twice a day, it also reads dinkdonk.mov's schedule and books a
 * reminder before each session in the next day and a half.
 */
internal suspend fun movieNightCheck(
    client: HttpClient,
    prefs: ChatPrefs,
    options: MovieNightOptions,
    platform: CheckPlatform,
    now: Long = kotlin.time.Clock.System.now().toEpochMilliseconds(),
) {
    val server = prefs.get(MovieNightOptions.SERVER)
    if (options.votes && server != null) {
        askMovieNight(client, server)?.let { state ->
            options.nightUntil = state.nightUntil
            state.open.filter { options.firstTime(it) }.forEach { platform.post(voteAlert(it)) }
            if (state.nightUntil > now && !platform.listenForVotes()) {
                // Offered once per night.
                if (prefs.get(OFFERED) != state.nightUntil.toString()) {
                    prefs.put(OFFERED, state.nightUntil.toString())
                    platform.post(movieNightOn())
                }
            }
        }
    }
    if (options.reminders && now - (prefs.get(SCHEDULE_READ)?.toLongOrNull() ?: 0) > 12 * 60 * 60_000L) {
        val schedule = runCatching { DinkDonkClient(client).schedule() }.getOrNull() ?: return
        prefs.put(SCHEDULE_READ, now.toString())
        val starts = (listOfNotNull(schedule.banner) + schedule.sessions).map { it.start * 1000 }
            .filter { it > now + 60_000 && it < now + 36 * 60 * 60_000L }.distinct()
        starts.forEach(platform::remindAt)
        AppLog.note("movienight", "schedule read: ${starts.size} sessions coming")
    }
}

private const val OFFERED = "movienight.offered"
private const val SCHEDULE_READ = "movienight.scheduleRead"
