package io.github.strawwaffle.glorp.update

import io.github.strawwaffle.glorp.chat.chatJson
import kotlinx.serialization.Serializable

/**
 * iPhone test builds: the SideStore/AltStore source at [SOURCE_URL]
 * (scripts/ios-source.py, docs/IOS.md), which lists the newest build. It's
 * newer when its build number is higher than this one's ([currentBuild],
 * Info.plist's CFBundleVersion: 100 + Codemagic's build number, so it only
 * grows), as SideStore itself decides. There's nothing to install from the
 * app (SideStore signs it with the user's own Apple ID), and the API counts no
 * iPhone versions, so this check reads the source and sends nothing else.
 */
class SideStoreSource(private val currentBuild: Int?) : ReleaseFeed {
    override val url = SOURCE_URL
    override val counted = false
    override val hasTestVersions = false

    override fun newest(json: String, tests: Boolean): Release? = newestIosBuild(json)

    override fun isNewer(release: Release, current: String): Boolean {
        val build = release.build
        return if (build != null && currentBuild != null) build > currentBuild else isNewer(release.version, current)
    }

    companion object {
        const val SOURCE_URL = "https://strawwaffle.dev/dl/glorp-ios/source.json"

        /** The iPhone page, what's new and how to install. */
        const val PAGE = "https://strawwaffle.dev/glorp/ios/"

        const val BUNDLE_ID = "io.github.strawwaffle.glorp"
    }
}

@Serializable
private class Source(val apps: List<SourceApp> = emptyList())

@Serializable
private class SourceApp(val bundleIdentifier: String = "", val versions: List<SourceVersion> = emptyList())

@Serializable
private class SourceVersion(val version: String = "", val buildVersion: String = "", val downloadURL: String = "")

/** Glorp's newest build in a SideStore source: its version and build number (the highest build). */
internal fun newestIosBuild(json: String): Release? =
    chatJson.decodeFromString<Source>(json).apps
        .filter { it.bundleIdentifier == SideStoreSource.BUNDLE_ID }
        .flatMap { it.versions }
        .filter { it.version.isNotEmpty() }
        .maxByOrNull { it.buildVersion.toIntOrNull() ?: -1 }
        ?.let { Release(it.version, it.downloadURL, null, SideStoreSource.PAGE, it.buildVersion.toIntOrNull()) }
