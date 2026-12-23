package io.github.strawwaffle.glorp.update

import io.github.strawwaffle.glorp.chat.ChatPrefs
import io.github.strawwaffle.glorp.chat.ChatSocket
import io.github.strawwaffle.glorp.chat.chatJson
import io.ktor.client.HttpClient
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.encodeURLParameter
import io.ktor.http.isSuccess
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import kotlin.time.Clock

/** A release with an APK to install, from Glorp's list of releases (docs/RELEASES.md), or an iPhone build. */
data class Release(
    val version: String,
    val apkUrl: String,
    /** The APK's SHA-256 as hex, from the list of releases. */
    val sha256: String?,
    val page: String,
    /** The build number (iPhone builds, CFBundleVersion); null on Android. */
    val build: Int? = null,
)

/** Where an update is at, for the menu to show. */
sealed interface UpdateState {
    data object Idle : UpdateState
    data object Checking : UpdateState
    data object UpToDate : UpdateState
    data class Available(val release: Release) : UpdateState
    data class Downloading(val release: Release, val percent: Int) : UpdateState

    /** Android's installer has it; it asks the user to confirm. */
    data class Installing(val release: Release) : UpdateState

    /** Android needs the user to let Glorp install apps first, in the settings page just opened. */
    data class NeedsPermission(val release: Release) : UpdateState
    data class Failed(val release: Release?, val why: String) : UpdateState
}

/** What only the platform can do: download, check and hand an APK to the system installer. */
interface Installer {
    /** Downloads [release], checks its SHA-256 and starts the install, reporting progress in percent. */
    suspend fun install(release: Release, progress: (Int) -> Unit): UpdateState

    /** Whether [install] downloads (and so shows progress); not where another app installs it. */
    val downloads: Boolean get() = true

    /** What the menu says of [release] while it's on offer: a title, and a line under it. */
    fun offer(release: Release): Pair<String, String> =
        "Update to Glorp ${release.version}" to "Downloads from strawwaffle.dev and asks Android to install it"
}

/**
 * Where a platform's builds are listed, and how to read the list: Android's
 * releases.json ([AndroidReleases]), or the iPhone builds' SideStore source
 * ([SideStoreSource]).
 */
interface ReleaseFeed {
    val url: String

    /** Whether this platform's check counts its version on the API (the API counts only Android's and the userscript's). */
    val counted: Boolean

    /** Whether the list has test versions to offer (Settings → Updates, "Get test versions"). */
    val hasTestVersions: Boolean

    /** The newest release in [json]; test versions only when [tests]. Throws on a list it can't read. */
    fun newest(json: String, tests: Boolean): Release?

    /** Whether [release] is later than what runs, [current]. */
    fun isNewer(release: Release, current: String): Boolean = isNewer(release.version, current)
}

/** Android's releases: strawwaffle.dev's releases.json with an APK and its SHA-256 (docs/RELEASES.md). */
object AndroidReleases : ReleaseFeed {
    override val url = Updates.RELEASES_URL
    override val counted = true
    override val hasTestVersions = true
    override fun newest(json: String, tests: Boolean) = newestRelease(json, url, tests)
}

/**
 * Glorp's own updates, from the list of releases on strawwaffle.dev
 * ([RELEASES_URL], docs/RELEASES.md): a check at most once a day (or when
 * asked), and an install through [installer], which checks the download
 * against the list's SHA-256. Phones refuse an APK that isn't signed with
 * the same key, so a release can only come from whoever holds it.
 *
 * Counting is a request of its own to the Glorp API ([apiUrl]),
 * `/latest?…&count=1`, which adds one to today's count for this version;
 * this device sends it at most once per UTC day, and only when [counts].
 * Its answer isn't read.
 */
class Updates(
    private val client: HttpClient,
    private val prefs: ChatPrefs,
    val currentVersion: String,
    private val installer: Installer,
    private val scope: CoroutineScope,
    /** The Glorp API's base address, for counting; null counts nothing. */
    private val apiUrl: String? = null,
    /** Whether the check counts this version (releases; not the dev demo, which pretends to be 0.0.1). */
    private val counts: Boolean = false,
    /** Today's UTC day, as days since 1970-01-01; for tests. */
    private val today: () -> Long = { utcDay(Clock.System.now().toEpochMilliseconds()) },
    /** Where this platform's builds are listed. */
    private val feed: ReleaseFeed = AndroidReleases,
) {
    private val _state = MutableStateFlow<UpdateState>(UpdateState.Idle)
    val state: StateFlow<UpdateState> = _state.asStateFlow()

    /**
     * Whether test versions (pre-releases, `0.1.23-test.1`) are offered too,
     * for people who want to try what's next and report what breaks.
     */
    var testVersions: Boolean
        get() = prefs.get(TEST_VERSIONS) == "true"
        set(value) {
            prefs.put(TEST_VERSIONS, value.toString())
            // What the last check found may not fit any more.
            prefs.put(CHECKED, null)
            prefs.put(FOUND, null)
            _state.value = UpdateState.Idle
            if (checking) check(force = true)
        }

    /**
     * Whether Glorp checks for updates by itself (on unless turned off). Off,
     * there's no check and so no count; a check asked for in the menu still
     * runs, uncounted.
     */
    var checking: Boolean
        get() = prefs.get(CHECKING) != "false"
        set(value) {
            prefs.put(CHECKING, value.toString())
            if (!value) {
                prefs.put(FOUND, null)
                if (_state.value is UpdateState.Available) _state.value = UpdateState.Idle
            }
        }

    /** Whether the check counts this platform's version; where it never does, there's no note on counting. */
    val countsVersions: Boolean get() = feed.counted

    /** Whether there are test versions to offer. */
    val hasTestVersions: Boolean get() = feed.hasTestVersions

    /** The menu's words for [release] on offer. */
    fun offer(release: Release): Pair<String, String> = installer.offer(release)

    /** Whether the note on what the check sends is still to be shown (once, until answered). */
    val noteDue: Boolean get() = feed.counted && prefs.get(NOTE_SEEN) == null

    /** The note was answered: OK, or [off] for "Turn off". */
    fun noteAnswered(off: Boolean) {
        prefs.put(NOTE_SEEN, "1")
        if (off) checking = false
    }

    /**
     * Checks unless one was done in the last day; [force] (the menu's
     * "Check for updates") checks anyway, even with [checking] off.
     */
    fun check(force: Boolean = false) {
        if (!force && !checking) return
        val now = Clock.System.now().toEpochMilliseconds()
        val last = prefs.get(CHECKED)?.toLongOrNull() ?: 0
        if (!force && now - last < DAY_MS) {
            // Still offer what the last check found, without asking again.
            prefs.get(FOUND)?.let { found ->
                runCatching { chatJson.decodeFromString<Saved>(found) }.getOrNull()
                    ?.let { Release(it.version, it.apkUrl, it.sha256, it.page, it.build) }
                    ?.takeIf { feed.isNewer(it, currentVersion) }
                    ?.let { _state.value = UpdateState.Available(it) }
            }
            return
        }
        if (_state.value is UpdateState.Checking || _state.value is UpdateState.Downloading) return
        _state.value = UpdateState.Checking
        scope.launch {
            // Nothing is counted until the note saying so has been seen and answered.
            val list = releaseList(count = counts && feed.counted && checking && !noteDue)
            val read = list?.let { runCatching { feed.newest(it, tests = testVersions && feed.hasTestVersions) } }
            if (read == null || read.isFailure) {
                _state.value = if (force) UpdateState.Failed(null, "Couldn't reach strawwaffle.dev. Try again later.") else UpdateState.Idle
                return@launch
            }
            val release = read.getOrNull()
            prefs.put(CHECKED, now.toString())
            if (release != null && feed.isNewer(release, currentVersion)) {
                prefs.put(FOUND, chatJson.encodeToString(Saved.serializer(), Saved(release.version, release.apkUrl, release.sha256, release.page, release.build)))
                _state.value = UpdateState.Available(release)
            } else {
                prefs.put(FOUND, null)
                _state.value = if (force) UpdateState.UpToDate else UpdateState.Idle
            }
        }
    }

    fun install(release: Release) {
        if (_state.value is UpdateState.Downloading) return
        if (installer.downloads) _state.value = UpdateState.Downloading(release, 0)
        scope.launch {
            _state.value = installer.install(release) { _state.value = UpdateState.Downloading(release, it) }
        }
    }

    /**
     * Counts this version on the API, once per UTC day. The API counts before
     * it looks for the latest version, so a 502 (it couldn't) was counted too.
     */
    private suspend fun countVersion() {
        val base = apiUrl?.trimEnd('/')?.takeIf { it.isNotEmpty() } ?: return
        val day = today()
        if (!shouldCount(prefs.get(COUNTED)?.toLongOrNull(), day)) return
        try {
            val response = client.get(countUrl(base, currentVersion)) {
                header(HttpHeaders.UserAgent, ChatSocket.USER_AGENT)
            }
            if (response.status.isSuccess() || response.status == HttpStatusCode.BadGateway) prefs.put(COUNTED, day.toString())
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (_: Exception) {
            // Not counted today; the next check tries again.
        }
    }

    /** releases.json as text, after counting when [count]; null if it can't be read. */
    private suspend fun releaseList(count: Boolean): String? {
        if (count) countVersion()
        return try {
            val response = client.get(feed.url) { header(HttpHeaders.UserAgent, ChatSocket.USER_AGENT) }
            if (response.status.isSuccess()) response.bodyAsText() else null
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (_: Exception) {
            null
        }
    }

    @Serializable
    private class Saved(val version: String, val apkUrl: String, val sha256: String?, val page: String, val build: Int? = null)

    companion object {
        /** The list of releases; the APKs are beside it (docs/RELEASES.md). */
        const val RELEASES_URL = "https://strawwaffle.dev/dl/glorp/releases.json"

        /** Where people read about Glorp and download it by hand. */
        const val HOME_PAGE = "https://strawwaffle.dev/glorp/releases/"

        private const val CHECKED = "update-checked"
        private const val FOUND = "update-found"
        private const val TEST_VERSIONS = "update-test-versions"
        private const val CHECKING = "update-checking"
        private const val NOTE_SEEN = "update-count-note-seen"

        /** The UTC day (days since 1970-01-01) this device last counted its version on. */
        internal const val COUNTED = "update-counted-day"
        private const val DAY_MS = 24 * 60 * 60 * 1000L
    }
}

/** The UTC day of [ms], as days since 1970-01-01. */
internal fun utcDay(ms: Long): Long = ms.floorDiv(24 * 60 * 60 * 1000L)

/** Whether a check on [today] counts the version: not if this device already counted on that UTC day. */
internal fun shouldCount(lastCounted: Long?, today: Long): Boolean = lastCounted != today

/** The API's count of this version: `/latest?app=android&version=…&count=1`. */
internal fun countUrl(base: String, version: String): String =
    "$base/latest?app=android&version=" + version.encodeURLParameter() + "&count=1"

/** releases.json (docs/RELEASES.md); only what the app reads. */
@Serializable
private class ReleaseIndex(val releases: List<IndexEntry> = emptyList(), val page: String? = null)

@Serializable
private class IndexEntry(
    val version: String = "",
    val prerelease: Boolean = false,
    val page: String? = null,
    val android: AndroidFiles? = null,
)

@Serializable
private class AndroidFiles(val apk: String = "", val sha256: String = "")

/**
 * The newest release in releases.json ([json], read from [indexUrl]) that has
 * an APK and its SHA-256; test versions (`"prerelease": true`) only when
 * [tests]. An APK named without an address is next to releases.json.
 */
internal fun newestRelease(json: String, indexUrl: String, tests: Boolean): Release? {
    val index = chatJson.decodeFromString<ReleaseIndex>(json)
    val folder = indexUrl.substringBeforeLast('/') + "/"
    return index.releases
        .filter { it.version.isNotEmpty() && (tests || !it.prerelease) }
        .mapNotNull { entry ->
            val apk = entry.android ?: return@mapNotNull null
            val sha = apk.sha256.lowercase().takeIf { it.length == 64 && it.all { c -> c in '0'..'9' || c in 'a'..'f' } }
                ?: return@mapNotNull null
            val url = when {
                apk.apk.startsWith("https://") -> apk.apk
                apk.apk.isNotEmpty() && '/' !in apk.apk && ':' !in apk.apk -> folder + apk.apk
                else -> return@mapNotNull null
            }
            Release(entry.version, url, sha, entry.page ?: index.page ?: Updates.HOME_PAGE)
        }
        .reduceOrNull { a, b -> if (isNewer(b.version, a.version)) b else a }
}

/**
 * Whether [candidate] (`1.2.0`) is later than [current]. A test version
 * (`1.2.0-test.3`) comes before its release and after the test versions
 * numbered lower; another suffix (`-dev`) is ignored.
 */
fun isNewer(candidate: String, current: String): Boolean {
    fun parts(v: String): List<Int> {
        val numbers = v.substringBefore('-').split('.').map { it.toIntOrNull() ?: 0 }
        val test = v.substringAfter("-test.", "").toIntOrNull()
        return List(3) { numbers.getOrElse(it) { 0 } } + numbers.drop(3) + (test ?: Int.MAX_VALUE)
    }
    val a = parts(candidate)
    val b = parts(current)
    for (i in 0 until maxOf(a.size, b.size)) {
        val x = a.getOrElse(i) { 0 }
        val y = b.getOrElse(i) { 0 }
        if (x != y) return x > y
    }
    return false
}
