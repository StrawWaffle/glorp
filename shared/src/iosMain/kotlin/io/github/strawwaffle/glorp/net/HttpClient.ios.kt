package io.github.strawwaffle.glorp.net

import io.github.strawwaffle.glorp.chat.ChatSocket
import io.ktor.client.HttpClient
import io.ktor.client.HttpClientConfig
import io.ktor.client.engine.darwin.Darwin
import io.ktor.client.plugins.defaultRequest
import io.ktor.client.plugins.websocket.WebSockets
import io.ktor.client.request.header
import io.ktor.http.HttpHeaders

/**
 * Names Glorp in the User-Agent of every request that doesn't set its own;
 * iOS would otherwise send "Glorp/<build> CFNetwork/… Darwin/…".
 */
private fun HttpClientConfig<*>.glorpUserAgent() = defaultRequest { header(HttpHeaders.UserAgent, ChatSocket.USER_AGENT) }

actual fun createCachingHttpClient(): HttpClient = createHttpClient()

actual fun createHttpClient(): HttpClient = HttpClient(Darwin) {
    glorpUserAgent()
    // No websocket pings: the chat server never answers them (see ChatSocket).
    install(WebSockets)
}

private val uploadClient by lazy { HttpClient(Darwin) { glorpUserAgent() } }

actual fun uploadHttpClient(): HttpClient = uploadClient

// The plugins send their own User-Agent (that of the client they stand in for).
actual fun createPluginHttpClient(): HttpClient = HttpClient(Darwin) {
    install(io.ktor.client.plugins.cookies.HttpCookies)
    install(io.ktor.client.plugins.HttpTimeout) { requestTimeoutMillis = 30_000 }
}
