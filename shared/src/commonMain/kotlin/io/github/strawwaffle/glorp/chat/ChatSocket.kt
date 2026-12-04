package io.github.strawwaffle.glorp.chat

import io.github.strawwaffle.glorp.diag.AppLog
import io.ktor.client.HttpClient
import io.ktor.client.plugins.websocket.DefaultClientWebSocketSession
import io.ktor.client.plugins.websocket.webSocket
import io.ktor.client.request.header
import io.ktor.http.HttpHeaders
import io.ktor.websocket.Frame
import io.ktor.websocket.close
import io.ktor.websocket.readText
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.async
import kotlinx.coroutines.supervisorScope
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlin.random.Random
import kotlin.time.Duration.Companion.seconds
import kotlin.time.TimeSource

enum class SocketState { Connecting, Connected, Waiting, Stopped }

/**
 * One reconnecting connection to the chat socket. It holds the connection
 * only while [run] is running; the caller runs it while the app is on screen
 * (or playing in picture-in-picture) and cancels it otherwise.
 *
 * No Origin header is sent. destiny.gg answers 403 to any origin but its own,
 * and a native client has none to send. Signed in, the login cookies go with
 * the handshake, as the browser sends them for chat-gui.
 */
class ChatSocket(
    private val client: HttpClient,
    private val url: String,
    private val cookieHeader: String?,
) {
    private val _state = MutableStateFlow(SocketState.Connecting)
    val state: StateFlow<SocketState> = _state.asStateFlow()

    // Read on the socket's thread, set from the app's.
    @kotlin.concurrent.Volatile
    private var current: DefaultClientWebSocketSession? = null

    /**
     * When the last frame came, by the phone's clock (0 before any). A socket
     * that died quietly is noticed only a minute later; what was sent in
     * between was never heard, so "heard until" means until this.
     */
    @kotlin.concurrent.Volatile
    var lastHeardMs = 0L
        internal set
    @kotlin.concurrent.Volatile
    private var halted = false

    /**
     * Ends the open connection at once. Not a close: that sends the close frame and waits for
     * the server's (OkHttp up to a minute), which a dead connection never sends.
     */
    @kotlin.concurrent.Volatile
    private var cut: (() -> Unit)? = null

    suspend fun run(onFrame: suspend (String) -> Unit) {
        var attempts = 0
        while (currentCoroutineContext().isActive && !halted) {
            attempts++
            _state.value = SocketState.Connecting
            var opened: TimeSource.Monotonic.ValueTimeMark? = null
            try {
                // Each connection runs as a job of its own, so a dead one can be cut off
                // (see cutOff) without a close, which waits for an answer that never comes.
                supervisorScope {
                val connection = async {
                client.webSocket(urlString = url, request = {
                    header(HttpHeaders.UserAgent, USER_AGENT)
                    if (cookieHeader != null) header(HttpHeaders.Cookie, cookieHeader)
                }) {
                    current = this
                    opened = TimeSource.Monotonic.markNow()
                    _state.value = SocketState.Connected
                    AppLog.note("chat", "connected")
                    var lastFrame = TimeSource.Monotonic.markNow()
                    // The server doesn't answer websocket pings, but it does
                    // answer a PING event. Only a connection quiet for half a
                    // minute is asked, and one that stays quiet is dropped:
                    // a phone that changed networks leaves a socket that
                    // looks open and never delivers again.
                    val watchdog = launch {
                        while (true) {
                            delay(heartbeatCheck)
                            val idle = lastFrame.elapsedNow()
                            if (idle >= deadAfter) {
                                AppLog.note("chat", "nothing heard for a minute; connecting again")
                                cut?.invoke()
                                break
                            }
                            if (idle >= quietAfter) {
                                runCatching { send(Frame.Text("PING {\"timestamp\":${kotlin.time.Clock.System.now().toEpochMilliseconds()}}")) }
                            }
                        }
                    }
                    try {
                        for (frame in incoming) {
                            lastFrame = TimeSource.Monotonic.markNow()
                            lastHeardMs = kotlin.time.Clock.System.now().toEpochMilliseconds()
                            if (frame !is Frame.Text) continue
                            val text = frame.readText()
                            // chat-gui answers the server's PING events the same way.
                            if (text.startsWith("PING ")) send(Frame.Text("PONG " + text.removePrefix("PING ")))
                            else onFrame(text)
                        }
                    } finally {
                        watchdog.cancel()
                        current = null
                    }
                }
                }
                cut = { connection.cancel() }
                try { connection.await() } finally { cut = null }
                }
            } catch (e: CancellationException) {
                // Chat closing stops here; a connection cut off (see checkNow) only ends this connection.
                if (!currentCoroutineContext().isActive) throw e
                AppLog.note("chat", "connection cut off")
            } catch (e: Exception) {
                AppLog.note("chat", "connection ended", e)
            }
            if (halted) break
            // The server completes the handshake before it checks the login,
            // so only a connection that stayed up resets the backoff, or a
            // rejected client would retry at the shortest delay forever.
            val stable = opened?.let { it.elapsedNow() >= stableAfter } ?: false
            if (stable) attempts = 0
            AppLog.note("chat", "reconnecting, attempt ${attempts + 1}")
            _state.value = SocketState.Waiting
            delay(retryDelay(attempts, Random::nextDouble))
        }
        _state.value = SocketState.Stopped
    }

    /** Stops for good, as chat-gui does after a ban or too many connections. */
    suspend fun halt() {
        halted = true
        current?.close()
    }

    /**
     * Back on screen after chat stayed connected: a socket quiet for a few seconds is asked
     * with a `PING` event, and one that doesn't answer within [answerWithin] is dropped,
     * so [run] connects again (the backlog on connect fills the gap) instead of chat sitting
     * still until the watchdog's minute is up.
     */
    suspend fun checkNow() {
        val session = current ?: return
        val heard = lastHeardMs
        if (kotlin.time.Clock.System.now().toEpochMilliseconds() - heard < quietOnReturn.inWholeMilliseconds) return
        runCatching { session.send(Frame.Text("PING {\"timestamp\":${kotlin.time.Clock.System.now().toEpochMilliseconds()}}")) }
        delay(answerWithin)
        if (current === session && lastHeardMs == heard) {
            AppLog.note("chat", "no answer after coming back; connecting again")
            cut?.invoke()
        }
    }

    /** Sends a chat message. False when not connected. */
    suspend fun sendMessage(text: String): Boolean =
        send("MSG", JsonObject(mapOf("data" to JsonPrimitive(text))))

    /** Sends a whisper. False when not connected. */
    suspend fun sendWhisper(nick: String, text: String): Boolean =
        send("PRIVMSG", JsonObject(mapOf("nick" to JsonPrimitive(nick), "data" to JsonPrimitive(text))))

    /** Sends any other event, such as a moderator's `MUTE` or `BAN`. False when not connected. */
    suspend fun sendEvent(event: String, payload: JsonObject): Boolean = send(event, payload)

    private suspend fun send(event: String, payload: JsonObject): Boolean {
        val session = current ?: return false
        return try {
            session.send(Frame.Text("$event $payload"))
            true
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            false
        }
    }

    companion object {
        const val USER_AGENT = "Glorp (+https://github.com/StrawWaffle/glorp)"
        private val stableAfter = 5.seconds
        private val heartbeatCheck = 10.seconds
        private val quietAfter = 30.seconds
        private val deadAfter = 60.seconds
        private val quietOnReturn = 3.seconds
        private val answerWithin = 5.seconds
    }
}
