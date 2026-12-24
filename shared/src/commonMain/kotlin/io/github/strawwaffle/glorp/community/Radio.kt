package io.github.strawwaffle.glorp.community

import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import io.github.strawwaffle.glorp.auth.SecretStore
import io.github.strawwaffle.glorp.chat.ChatPrefs
import io.github.strawwaffle.glorp.diag.AppLog
import io.github.strawwaffle.glorp.site.Embed
import io.github.strawwaffle.glorp.video.RadioTracks
import io.ktor.client.HttpClient
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlin.time.Clock

/**
 * DGG Radio in the app: the line under the player, the view in chat's place,
 * listening track by track, and (signed in) votes, saving and the Queue.
 *
 * Asks DGG Radio only while it's wanted: the line or view on screen, or the
 * radio playing. Then the station's revision every [POLL_MS] (one indexed
 * read there, as its docs ask), the station itself only when that moves,
 * who's listening only when their tag moves. While playing, it looks again
 * just after a track should end, so the next starts without waiting a poll.
 */
@Stable
class Radio(
    http: HttpClient,
    private val scope: CoroutineScope,
    private val tokens: SecretStore,
    private val prefs: ChatPrefs,
    /** The data saver to the player (tests have none). */
    private val savesData: (Boolean) -> Unit = { io.github.strawwaffle.glorp.video.dataSaverOnMobile(it) },
) {
    private val api = RadioApi(http)

    var stations by mutableStateOf<List<RadioStationInfo>>(emptyList())
        private set
    var slug by mutableStateOf(prefs.get(SLUG_KEY) ?: "main")
        private set
    var snapshot by mutableStateOf<RadioSnapshot?>(null)
        private set
    var listeners by mutableStateOf<RadioListeners?>(null)
        private set
    var playlists by mutableStateOf<RadioPlaylists?>(null)
        private set
    /** The name signed in to DGG Radio with, or null signed out. */
    var signedIn by mutableStateOf<String?>(null)
        private set
    /** Something to say: a refused request, a station's message. */
    var message by mutableStateOf<String?>(null)
    var searching by mutableStateOf(false)
        private set
    /** DGG Radio hasn't answered twice in a row. */
    var unreachable by mutableStateOf(false)
        private set
    /** What played before, newest first, a page at a time (while the view is open). */
    var history by mutableStateOf<List<RadioItem>>(emptyList())
        private set
    var historyMore by mutableStateOf(false)
        private set
    private var historyPage = 0
    private var historyFor: String? = null
    var results by mutableStateOf<List<RadioSearchResult>>(emptyList())
        private set
    var searchNote by mutableStateOf<String?>(null)
        private set

    /** The search result being previewed (its address), or null. The station's next track waits while one is. */
    var previewing by mutableStateOf<String?>(null)
        private set

    /** Playing the station here, track by track. */
    var listening by mutableStateOf(false)
        private set
    /** On screen (the line or the view): kept up to date while true. */
    var wanted by mutableStateOf(false)

    /** Hands a new track to the player (the app decides how, on screen or off). */
    var onTrack: (Embed) -> Unit = {}
    /** Plays a search result's preview in the player; null: the preview is over, back to what played before it. */
    var onPreview: (Embed?) -> Unit = {}
    /** Stop pressed: the player lets go of the radio's track. */
    var onStop: () -> Unit = {}
    /** Looks a track up ahead (the player's resolver), so it starts without a gap. */
    var prefetch: suspend (Embed) -> Unit = {}
    /** Whether finding the next track ahead is all right now (not on mobile data with the setting on). */
    var mayPrefetch: () -> Boolean = { true }

    // ---- Settings, this phone's own

    /** Listen plays each track's sound only (the default), or with its picture. */
    var soundOnly by mutableStateOf(prefs.get(SOUND_ONLY_KEY) != "false")
        private set
    /** When the line under the player shows: "auto" (the radio or its stream playing), "always" or "off". */
    var line by mutableStateOf(prefs.get(LINE_KEY) ?: "auto")
        private set
    /** A ♪ after the names of people listening, in chat. */
    var marks by mutableStateOf(prefs.get(MARKS_KEY) != "false")
        private set
    /** On mobile data: streams in standard definition, and the next track isn't found ahead. */
    var dataSaver by mutableStateOf(prefs.get(DATA_SAVER_KEY) == "true")
        private set

    fun soundOnly(on: Boolean) { soundOnly = on; prefs.put(SOUND_ONLY_KEY, on.toString()); RadioTracks.audioOnly = on }
    fun line(mode: String) { line = mode; prefs.put(LINE_KEY, mode) }
    fun marks(on: Boolean) { marks = on; prefs.put(MARKS_KEY, on.toString()) }
    fun dataSaver(on: Boolean) { dataSaver = on; prefs.put(DATA_SAVER_KEY, on.toString()); savesData(on) }

    private var loop: Job? = null
    private var presenceJob: Job? = null
    private var lastRevision: Long? = null
    private var lastTag: String? = null
    private var handedOver: String? = null
    private var fetchedAhead: String? = null
    private var playlistsFor: String? = null

    init {
        RadioTracks.audioOnly = soundOnly
        savesData(dataSaver)
        tokens.load()?.let { saved ->
            val (token, name) = saved.split('\n', limit = 2).let { it[0] to it.getOrNull(1) }
            if (token.isNotBlank()) { api.token = token; signedIn = name?.takeIf { it.isNotBlank() } ?: "you" }
        }
    }

    /** Starts or stops asking, as [wanted] and [listening] say. Call after changing either. */
    fun update() {
        val need = wanted || listening
        if (need && loop?.isActive != true) loop = scope.launch { run() }
        if (!need) { loop?.cancel(); loop = null }
        presence()
    }

    fun pick(station: String) {
        if (station == slug) return
        val was = slug
        if (listening) scope.launch { if (signedIn != null) api.presence(was, false) }
        slug = station
        prefs.put(SLUG_KEY, station)
        snapshot = null
        listeners = null
        history = emptyList()
        historyFor = null
        lastRevision = null
        lastTag = null
        handedOver = null
        loop?.cancel(); loop = null
        update()
    }

    fun loadStations() {
        scope.launch { api.stations()?.let { stations = it } }
    }

    /** Plays the station here (the track on air, from where it is), or stops. */
    fun listen(on: Boolean) {
        listening = on
        if (!on) handedOver = null else previewing = null
        update()
        if (on) scope.launch {
            if (snapshot == null) refresh()
            handOver()
        }
    }

    /** Stop: no more tracks, and the one playing stops too. */
    fun stop() {
        if (!listening) return
        listen(false)
        previewing = null
        onStop()
    }

    /** The player moved to something else: stop following the station (what plays now stays). */
    fun stoppedElsewhere() {
        if (listening) listen(false)
    }

    private suspend fun run() {
        // The station first, at once: the view has something to show straight away.
        if (snapshot?.slug != slug) {
            val started = Clock.System.now().toEpochMilliseconds()
            refresh()
            AppLog.note("radio", "${slug} read in ${Clock.System.now().toEpochMilliseconds() - started} ms" + if (snapshot == null) " (no answer)" else "")
        }
        if (stations.isEmpty()) scope.launch { api.stations()?.let { stations = it } }
        var misses = 0
        while (scope.isActive) {
            val rev = api.revision(slug)
            if (rev == null) {
                // No answer (a network waking up, a blip): soon again, not a whole poll later.
                unreachable = ++misses >= 2
                delay(if (misses < 4) 2_000 else POLL_MS)
                continue
            }
            misses = 0
            unreachable = false
            if (rev.first != lastRevision || snapshot == null) refresh()
            if (rev.second != lastTag) {
                lastTag = rev.second
                api.listeners(slug)?.let { listeners = it }
            }
            delay(nextLook())
        }
    }

    /** Next look: the usual poll, or just after the track on air should end while it plays here. */
    private fun nextLook(): Long {
        val s = snapshot ?: return 2_000
        // Between tracks: the next one starts within seconds.
        if (s.onAir && s.current == null) return 4_000
        if (!listening) return POLL_MS
        val current = s.current ?: return POLL_MS
        val started = current.startedAt ?: return POLL_MS
        val now = Clock.System.now().toEpochMilliseconds() + s.clockOffsetMs
        val left = started + current.media.durationSeconds * 1000L - now
        // The next track found ahead, half a minute before it's needed.
        if (left < AHEAD_MS) ahead(s)
        return when {
            left > POLL_MS -> POLL_MS
            left > 0 -> left + 1_500
            else -> 3_000 // over, and the station hasn't moved on yet
        }
    }

    private fun ahead(s: RadioSnapshot) {
        val next = s.queue.firstOrNull { !it.away } ?: return
        if (next.id == fetchedAhead || !mayPrefetch()) return
        fetchedAhead = next.id
        RadioTracks.put(next, s.clockOffsetMs)
        scope.launch {
            runCatching { prefetch(RadioTracks.embed(s.slug, next)) }
                .onFailure { AppLog.note("radio", "couldn't find the next track ahead", it) }
        }
    }

    /** The station again, now (after a change of ours, or when its revision moved). */
    suspend fun refresh() {
        val s = api.snapshot(slug) ?: return
        if (s.slug != slug) return
        lastRevision = s.revision
        snapshot = s
        // Dev builds' made-up station says who's signed in (DevDemo.answers).
        if (io.github.strawwaffle.glorp.chat.DevDemo.answers.isNotEmpty()) signedIn = s.me
        s.queueNotice?.let { message = it }
        s.current?.let { RadioTracks.put(it, s.clockOffsetMs) }
        if (listening) handOver()
        if (signedIn != null) s.current?.media?.id?.let { media ->
            if (media != playlistsFor) { playlistsFor = media; playlists = api.playlists(media) }
        }
    }

    /** The track on air to the player, once per track. */
    private fun handOver() {
        val s = snapshot ?: return
        val current = s.current ?: return
        if (current.id == handedOver || previewing != null) return
        handedOver = current.id
        // Again: a few previews since would have pushed it out.
        RadioTracks.put(current, s.clockOffsetMs)
        onTrack(RadioTracks.embed(s.slug, current))
    }

    /** Counted as listening on DGG Radio while playing here, signed in (every 60 s, as its docs ask). */
    private fun presence() {
        val on = listening && signedIn != null
        if (on && presenceJob?.isActive != true) {
            presenceJob = scope.launch {
                val station = slug
                try {
                    while (isActive) { api.presence(station, true); delay(60_000) }
                } finally {
                    if (signedIn != null) kotlinx.coroutines.withContext(kotlinx.coroutines.NonCancellable) { api.presence(station, false) }
                }
            }
        }
        if (!on) { presenceJob?.cancel(); presenceJob = null }
    }

    // ---- Signed in

    /** The token from DGG Radio's "connected" page. */
    fun connected(token: String, name: String?) {
        api.token = token
        signedIn = name ?: "you"
        tokens.save(token + "\n" + (name ?: ""))
        playlistsFor = null
        scope.launch { refresh() }
        presence()
    }

    fun signOut() {
        val was = api.token
        presenceJob?.cancel(); presenceJob = null
        scope.launch { if (was != null) api.signOut() }
        api.token = null
        signedIn = null
        playlists = null
        tokens.save(null)
        scope.launch { refresh() }
    }

    private fun act(what: suspend () -> RadioReply) {
        scope.launch {
            when (val reply = what()) {
                is RadioReply.Failed -> {
                    message = reply.message
                    // The token was ended (disconnected on the profile, or expired).
                    if (reply.status == 401) { api.token = null; signedIn = null; tokens.save(null) }
                }
                is RadioReply.Ok -> {}
            }
            refresh()
        }
    }

    fun vote(value: Int) {
        val current = snapshot?.current ?: return
        act { api.vote(current.id, if (current.myVote == value) 0 else value) }
    }

    /** The heart: the track in or out of Liked. */
    fun like() {
        val media = snapshot?.current?.media ?: return
        val liked = playlists?.likedId ?: return
        val on = liked !in (playlists?.memberships ?: emptySet())
        scope.launch {
            val reply = api.save(liked, media.id, on)
            if (reply is RadioReply.Failed) message = reply.message
            playlists = api.playlists(media.id)
        }
    }

    /** The track on air into playlist [playlistId], or out of it (the picker the heart's chevron opens). */
    fun saveIn(playlistId: String) {
        val media = snapshot?.current?.media ?: return
        val on = playlistId !in (playlists?.memberships ?: emptySet())
        scope.launch {
            val reply = api.save(playlistId, media.id, on)
            if (reply is RadioReply.Failed) message = reply.message
            playlists = api.playlists(media.id)
        }
    }

    /** A new playlist, with the track on air saved in it. */
    fun newPlaylist(name: String) {
        val media = snapshot?.current?.media ?: return
        val clean = name.trim().take(80).ifEmpty { return }
        scope.launch {
            when (val reply = api.createPlaylist(clean)) {
                is RadioReply.Failed -> message = if (reply.code == "PLAYLIST_NAME_TAKEN") "You already have a playlist called $clean." else reply.message
                is RadioReply.Ok -> reply.body.radioText("id")?.let { api.save(it, media.id, true) }
            }
            playlists = api.playlists(media.id)
        }
    }

    fun search(words: String, provider: String) {
        if (words.trim().length < 2) return
        closePreview()
        searching = true
        scope.launch {
            val (found, note) = api.search(words.trim(), provider)
            results = found
            searchNote = note
            searching = false
        }
    }

    /** Plays [result] here before it's added, in place of what's on; again, it closes. Nothing goes to the station. */
    fun preview(result: RadioSearchResult) {
        if (previewing == result.url) return closePreview()
        previewing = result.url
        onPreview(RadioTracks.preview(slug, result))
    }

    /** The preview over: the station again, where it is now, if it was playing here; else what played before. */
    fun closePreview() {
        if (previewing == null) return
        previewing = null
        handedOver = null
        if (listening && snapshot?.current != null) handOver() else onPreview(null)
    }

    /** Puts the search results away. */
    fun clearResults() {
        closePreview()
        results = emptyList()
        searchNote = null
    }

    /** The first page of what played before (again when the track on air changes), or the next page. */
    fun loadHistory(more: Boolean = false) {
        val station = slug
        val page = if (more) historyPage + 1 else 1
        if (!more) {
            val key = station + "/" + snapshot?.current?.id
            if (key == historyFor) return
            historyFor = key
        }
        scope.launch {
            // No answer: asked again next time the view looks, not only at the next track.
            val (items, total) = api.history(station, page) ?: run { if (!more) historyFor = null; return@launch }
            if (station != slug) return@launch
            history = if (more) history + items.filter { i -> history.none { it.id == i.id } } else items
            historyPage = page
            historyMore = history.size < total
        }
    }

    fun add(url: String) = act { api.add(slug, url) }
    fun seat(take: Boolean) = act { api.seat(slug, take) }
    fun stillHere() = act { api.stillHere(slug) }
    fun withdraw(itemId: String) = act { api.withdraw(itemId) }
    /** One of your tracks to the top of your queue, as the site's ArrowUpToLine. */
    fun toTop(itemId: String) = act { api.move(itemId, 0) }
    fun dismiss(itemId: String) = act { api.dismissNotice(itemId) }

    /** Whether [nick] (lower case) is listening on DGG Radio or watching its stream. */
    fun listensTo(nick: String): Boolean = listeners?.let { nick in it.nicks || nick in it.watching } == true

    companion object {
        const val POLL_MS = 15_000L
        const val AHEAD_MS = 30_000L
        private const val SLUG_KEY = "radio.station"
        private const val SOUND_ONLY_KEY = "radio.sound-only"
        private const val LINE_KEY = "radio.line"
        private const val MARKS_KEY = "radio.marks"
        private const val DATA_SAVER_KEY = "data-saver-on-mobile"
    }
}
