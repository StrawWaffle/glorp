package io.github.strawwaffle.glorp.net

import io.ktor.client.HttpClient

/** The platform's HTTP client with websockets: OkHttp on Android, NSURLSession on iOS. */
expect fun createHttpClient(): HttpClient

/**
 * A client with a small disk cache, for the site's emote files: asked for
 * with `no-cache`, they're revalidated (304 Not Modified) rather than
 * downloaded in full on every launch. Only for requests that want that.
 */
expect fun createCachingHttpClient(): HttpClient

/**
 * A client for a source plugin's own requests: its own cookie jar (YouTube
 * hands out visitor cookies the plugin expects back) and timeouts so a stuck
 * request can't hold the plugin forever.
 */
expect fun createPluginHttpClient(): HttpClient

/**
 * A client for picture uploads: no cookies, and time enough to send a big
 * picture over a slow connection (the usual client gives up after 10 s
 * without progress). One for the app, made when first asked for.
 */
expect fun uploadHttpClient(): HttpClient
