package io.github.strawwaffle.glorp.chat

import io.github.strawwaffle.glorp.upload.UploadSettings
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonPrimitive

/**
 * The settings that sync besides [GlorpSync]'s own few, with the userscript's
 * keys and value spellings (its "Settings that follow the account"): what
 * each is here, and how a value from the account is taken. A value this app
 * can't read is ignored.
 */
fun syncedSettings(options: LocalOptions, uploads: UploadSettings, warnings: () -> Boolean, warnAbout: (Boolean) -> Unit): List<SyncedSetting> {
    fun flag(key: String, get: () -> Boolean, set: (Boolean) -> Unit) =
        SyncedSetting(key, { JsonPrimitive(get()) }, { v -> v.jsonPrimitive.booleanOrNull?.let(set) })
    return listOf(
        flag("pictures", { options.inlinePictures }, options::showInlinePictures),
        flag("picturesNsfw", { options.inlineNsfw }, options::showInlineNsfw),
        flag("picturesNsfl", { options.inlineNsfl }, options::showInlineNsfl),
        flag("videos", { options.videos }, options::showVideos),
        flag("youtubeCards", { options.youtubeCards }, options::showYoutubeCards),
        flag("redditCards", { options.redditCards }, options::showRedditCards),
        flag("redditText", { options.redditText }, options::showRedditText),
        flag("warnings", warnings, warnAbout),
        flag("uploads", { uploads.enabled }, uploads::enable),
        flag("mentionSound", { options.mentionSound }, options::soundOnMention),
        SyncedSetting("mentionSoundVolume", { JsonPrimitive(options.mentionSoundVolume) },
            { v -> v.jsonPrimitive.intOrNull?.let(options::soundVolumeAt) }),
        // The host file's ids are the userscript's names; one switched off here becomes the default.
        SyncedSetting("uploadHost", { JsonPrimitive(uploads.host.id) },
            { v -> v.jsonPrimitive.contentOrNull?.let(uploads::takeSyncedHost) }),
        SyncedSetting("uploadExpiry", { uploads.expiry?.let { JsonPrimitive(it.code) } },
            { v -> v.jsonPrimitive.contentOrNull?.let(uploads::pickTime) }),
        SyncedSetting("streamRules", { JsonObject(options.streamRules.mapValues { JsonPrimitive(it.value) }) },
            { v -> (v as? JsonObject)?.let { o -> options.replaceStreamRules(o.mapNotNull { (k, e) -> (e as? JsonPrimitive)?.contentOrNull?.let { k to it } }.toMap()) } }),
    )
}
