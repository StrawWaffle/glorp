package io.github.strawwaffle.glorp.grayjay

import io.ktor.http.URLBuilder
import io.ktor.http.Url
import io.ktor.http.encodedPath
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject

/**
 * FUTO's key, which signs its own plugins. Grayjay names it as the official
 * author's key, and won't update a plugin to one signed with another key.
 */
const val FUTO_PUBLIC_KEY =
    "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAsoFJU4AReDyUnSQI9A99UjLCwkY8OH+1o8cdtf2EjSb+fO2qmP8MGMTAvfvgmq5d2QBJE2XHRkRO" +
        "3JKcTlcc1j0WlOlU8P9W272DYCeX6oYaavpKNqGKoGEuodp9wtiyNwyH46++JfpU/uIUacZbZKkHv9gIGchmNvpKYZQjFd/8pUqXGpcXZP54tGSC9PLcY+5T" +
        "ozZThK7Oy1+3YEf1bZ44UinRYYATbLk/wNuAfsupvlt6nxZOcJhABhdo9V+gY0FE6Ayg5+1cd1noWhnRtLF+sPdEr3z8Nt15JEK5a/524t25FMhwz8yKxlG" +
        "W5qW3QLJHSUgLQncL6a1zlZ1s8QIDAQAB"

/**
 * Whether [script] is the one its publisher signed: the config's
 * `scriptSignature` (base64) over the script's UTF-8 bytes, checked with
 * `scriptPublicKey` (base64 X.509), SHA512withRSA, as Grayjay checks it.
 * The config's key must be [trustedKey], so a config can't vouch for itself
 * with a key of its own. An unsigned config is never trusted.
 */
fun verifyScript(config: String, script: String, trustedKey: String = FUTO_PUBLIC_KEY): Boolean {
    val o = Json.parseToJsonElement(config).jsonObject
    val signature = o.string("scriptSignature").orEmpty()
    val key = o.string("scriptPublicKey").orEmpty()
    if (signature.isEmpty() || key.isEmpty() || key != trustedKey) return false
    return verifySha512Rsa(script.encodeToByteArray(), signature, key)
}

/**
 * Where the config's script is: its `scriptUrl` (these days a name with the
 * script's hash in it, so each version has its own file), resolved against
 * the config's `sourceUrl` as Grayjay resolves it, or [configUrl] when the
 * config doesn't say.
 */
fun scriptUrl(config: String, configUrl: String): String {
    val o = Json.parseToJsonElement(config).jsonObject
    val script = o.string("scriptUrl")?.takeIf { it.isNotBlank() } ?: error("The plugin's config has no scriptUrl")
    if ("://" in script) return script
    val base = Url(o.string("sourceUrl")?.takeIf { it.isNotBlank() } ?: configUrl)
    val path = if (script.startsWith("/")) script
    else base.encodedPath.substringBeforeLast('/') + "/" + script.removePrefix("./")
    return URLBuilder(base).apply {
        encodedPath = path
        parameters.clear()
        fragment = ""
    }.buildString()
}

private fun JsonObject.string(name: String): String? = (this[name] as? JsonPrimitive)?.contentOrNull

/** Whether this platform checks plugins' signatures. Where it can't, none is fetched or run. */
expect val pluginSignaturesChecked: Boolean

internal expect fun verifySha512Rsa(data: ByteArray, signatureBase64: String, publicKeyBase64: String): Boolean
