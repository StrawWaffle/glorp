package io.github.strawwaffle.glorp.chat

import io.github.strawwaffle.glorp.net.createHttpClient
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import java.net.ServerSocket
import java.security.MessageDigest
import java.util.Base64
import java.util.concurrent.atomic.AtomicInteger
import kotlin.concurrent.thread
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * A socket that went dead without being closed (a phone that changed networks): a server
 * that accepts the connection and then never sends anything again, PONG included.
 */
class SilentSocketTest {
    private fun silentServer(connections: AtomicInteger): ServerSocket {
        val server = ServerSocket(0)
        thread(isDaemon = true) {
            while (!server.isClosed) {
                val client = runCatching { server.accept() }.getOrNull() ?: break
                connections.incrementAndGet()
                thread(isDaemon = true) {
                    val input = client.getInputStream().bufferedReader(Charsets.ISO_8859_1)
                    val key = generateSequence { input.readLine() }.takeWhile { it.isNotEmpty() }
                        .firstOrNull { it.startsWith("Sec-WebSocket-Key:", ignoreCase = true) }
                        ?.substringAfter(':')?.trim().orEmpty()
                    val accept = Base64.getEncoder().encodeToString(
                        MessageDigest.getInstance("SHA-1").digest((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").toByteArray()),
                    )
                    client.getOutputStream().write(
                        "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: $accept\r\n\r\n".toByteArray(),
                    )
                    // Then nothing: whatever comes is read and never answered.
                    runCatching { while (client.getInputStream().read() >= 0) Unit }
                }
            }
        }
        return server
    }

    @Test
    fun aSilentSocketIsDroppedWhenChatComesBack() = runBlocking {
        val connections = AtomicInteger()
        val server = silentServer(connections)
        val socket = ChatSocket(createHttpClient(), "ws://127.0.0.1:${server.localPort}/ws", null)
        val running = launch(Dispatchers.IO) { socket.run { } }
        withTimeout(5_000) { socket.state.first { it == SocketState.Connected } }
        delay(3_100) // quiet for longer than the check waits for
        val started = System.nanoTime()
        socket.checkNow()
        // Dropped and connected again (chat-gui's first retry can come at once).
        withTimeout(30_000) { while (connections.get() < 2) delay(50) }
        val seconds = (System.nanoTime() - started) / 1e9
        assertTrue(seconds < 15, "connected again after $seconds s, not the watchdog's minute")
        withTimeout(5_000) { socket.state.first { it == SocketState.Connected } }
        running.cancelAndJoin()
        server.close()
    }

    @Test
    fun aSocketThatJustSpokeIsLeftAlone() = runBlocking {
        val connections = AtomicInteger()
        val server = silentServer(connections)
        val socket = ChatSocket(createHttpClient(), "ws://127.0.0.1:${server.localPort}/ws", null)
        val running = launch(Dispatchers.IO) { socket.run { } }
        withTimeout(5_000) { socket.state.first { it == SocketState.Connected } }
        // A frame a moment ago: nothing to ask.
        socket.lastHeardMs = System.currentTimeMillis()
        socket.checkNow()
        assertEquals(SocketState.Connected, socket.state.value)
        running.cancelAndJoin()
        server.close()
    }
}
