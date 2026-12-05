package io.github.strawwaffle.glorp.chat

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlin.random.Random

/** One look profile: its id (`browser`, `mobile`, or 8 random letters and digits) and the name people gave it. */
data class LookProfile(val id: String, val name: String)

/**
 * Look profiles, shared with the userscript through sync: the theme and two
 * colours come in named profiles, and each device picks one (kept here; the
 * apps start on "Phone and tablet", the userscript on "Browser").
 *
 * In sync: `profiles` lists them ([LookProfile]s, the only truth about which
 * exist) and each value is `look.<id>.<name>` ([LOOK_KEYS]). A deleted
 * profile's values are set to null and kept, so a device that missed the
 * delete can't write them back. Values for ids not in `profiles` are ignored.
 *
 * The profile in use: its theme is the app's own theme setting ([appTheme],
 * [applyTheme]), so whatever sets the theme sets the profile's. The others'
 * values are kept here as they came.
 */
class Looks(
    private val prefs: ChatPrefs,
    private val appTheme: () -> String,
    private val applyTheme: (String) -> Unit,
) {
    /** The profiles as synced; null until there are any (then [DEFAULTS] stand in). */
    private var stored: List<LookProfile>? = readProfiles(prefs.get(PROFILES))
    /** Every `look.<id>.<name>` value known here (null for deleted ones), by key. */
    private var lookValues: Map<String, JsonElement> = readValues(prefs.get(VALUES))

    var profiles by mutableStateOf(stored ?: DEFAULTS)
        private set
    var profileId by mutableStateOf(pick(prefs.get(PROFILE)))
        private set
    /** The profile in use's colours, `#rrggbb`, or null for the theme's own. */
    var mentionColor by mutableStateOf(colour("mentionColor"))
        private set
    var greentextColor by mutableStateOf(colour("greentextColor"))
        private set

    val profile: LookProfile get() = profiles.first { it.id == profileId }

    private fun pick(id: String?): String = when {
        id != null && profiles.any { it.id == id } -> id
        profiles.any { it.id == DEFAULT_ID } -> DEFAULT_ID
        else -> profiles.first().id
    }

    private fun key(id: String, name: String) = "look.$id.$name"
    private fun value(id: String, name: String) = lookValues[key(id, name)]?.let { (it as? JsonPrimitive)?.contentOrNull }
    private fun colour(name: String) = value(profileId, name)?.takeIf { HEX.matches(it) }

    /** What sync sends: `profiles` (once there are any) and every look value, the profile in use's theme read from the app. */
    fun synced(): Map<String, JsonElement> = buildMap {
        stored?.let { put(PROFILES_KEY, JsonArray(it.map { p -> buildJsonObject { put("id", p.id); put("name", p.name) } })) }
        putAll(lookValues)
        put(key(profileId, "theme"), JsonPrimitive(appTheme()))
    }

    /** Takes a synced `profiles` or `look.*` value; false for any other key. */
    fun take(key: String, value: JsonElement): Boolean {
        when {
            key == PROFILES_KEY -> {
                val list = (value as? JsonArray)?.let { readProfiles(it.toString()) } ?: return true
                stored = list
                prefs.put(PROFILES, value.toString())
                refresh(keepTheme = false)
            }
            key.startsWith("look.") -> {
                lookValues = lookValues + (key to value)
                saveValues()
                if (key == key(profileId, "theme")) (value as? JsonPrimitive)?.contentOrNull?.takeIf { it.isNotEmpty() }?.let(applyTheme)
                refresh(keepTheme = true)
            }
            else -> return false
        }
        return true
    }

    /** Uses profile [id] on this device: its theme and colours take over. */
    fun choose(id: String) {
        if (profiles.none { it.id == id } || id == profileId) return
        keepTheme()
        profileId = id
        prefs.put(PROFILE, id)
        value(id, "theme")?.takeIf { it.isNotEmpty() }?.let(applyTheme)
        refresh(keepTheme = true)
    }

    /** A new profile, a copy of the one in use, which this device then uses; null when there are [MAX] already or [name] is blank. */
    fun add(name: String): LookProfile? {
        val clean = name.trim().take(MAX_NAME).ifEmpty { return null }
        if (profiles.size >= MAX) return null
        keepTheme()
        val id = (1..8).map { ID_CHARS[Random.nextInt(ID_CHARS.length)] }.joinToString("")
        val copy = LOOK_KEYS.mapNotNull { n -> lookValues[key(profileId, n)]?.takeIf { it !is JsonNull }?.let { key(id, n) to it } }
        lookValues = lookValues + copy
        saveValues()
        val made = LookProfile(id, clean)
        keepProfiles(profiles + made)
        profileId = id
        prefs.put(PROFILE, id)
        refresh(keepTheme = true)
        return made
    }

    fun rename(id: String, name: String) {
        val clean = name.trim().take(MAX_NAME).ifEmpty { return }
        keepProfiles(profiles.map { if (it.id == id) it.copy(name = clean) else it })
    }

    /** Deletes [id] (not the last one): its values become null, kept so that it stays deleted. */
    fun delete(id: String) {
        if (profiles.size < 2 || profiles.none { it.id == id }) return
        if (id == profileId) keepTheme()
        lookValues = lookValues + LOOK_KEYS.map { key(id, it) to JsonNull }
        saveValues()
        keepProfiles(profiles.filter { it.id != id })
        if (id == profileId) {
            profileId = pick(null)
            prefs.put(PROFILE, profileId)
            value(profileId, "theme")?.takeIf { it.isNotEmpty() }?.let(applyTheme)
        }
        refresh(keepTheme = true)
    }

    /** Sets the profile in use's colour [name] (`mentionColor`, `greentextColor`) to `#rrggbb`, or back to the theme's own with null. */
    fun setColour(name: String, hex: String?) {
        val v = hex?.lowercase()?.takeIf { HEX.matches(it) }
        lookValues = lookValues + (key(profileId, name) to (v?.let(::JsonPrimitive) ?: JsonPrimitive("")))
        saveValues()
        refresh(keepTheme = true)
    }

    private fun keepProfiles(list: List<LookProfile>) {
        stored = list
        prefs.put(PROFILES, JsonArray(list.map { p -> buildJsonObject { put("id", p.id); put("name", p.name) } }).toString())
        profiles = list
    }

    /** The theme now shown, kept as the profile in use's before it changes. */
    private fun keepTheme() {
        lookValues = lookValues + (key(profileId, "theme") to JsonPrimitive(appTheme()))
        saveValues()
    }

    private fun refresh(keepTheme: Boolean) {
        profiles = stored ?: DEFAULTS
        val before = profileId
        profileId = pick(profileId)
        if (!keepTheme && before != profileId) value(profileId, "theme")?.takeIf { it.isNotEmpty() }?.let(applyTheme)
        mentionColor = colour("mentionColor")
        greentextColor = colour("greentextColor")
    }

    private fun saveValues() = prefs.put(VALUES, JsonObject(lookValues).toString())

    companion object {
        const val MAX = 10
        const val MAX_NAME = 30
        const val DEFAULT_ID = "mobile"
        const val PROFILES_KEY = "profiles"
        val LOOK_KEYS = listOf("theme", "mentionColor", "greentextColor")
        val DEFAULTS = listOf(LookProfile("browser", "Browser"), LookProfile("mobile", "Phone and tablet"))
        private val HEX = Regex("^#[0-9a-fA-F]{6}$")
        private val ID = Regex("^[a-z0-9]{1,16}$")
        private const val ID_CHARS = "abcdefghijklmnopqrstuvwxyz0123456789"
        private const val PROFILES = "looks.profiles"
        private const val VALUES = "looks.values"
        private const val PROFILE = "looks.profile"

        fun readProfiles(json: String?): List<LookProfile>? = runCatching {
            (chatJson.parseToJsonElement(json ?: return null) as JsonArray).mapNotNull { e ->
                val o = e as? JsonObject ?: return@mapNotNull null
                val id = o["id"]?.jsonPrimitive?.contentOrNull?.takeIf { ID.matches(it) } ?: return@mapNotNull null
                val name = o["name"]?.jsonPrimitive?.contentOrNull ?: return@mapNotNull null
                LookProfile(id, name.take(MAX_NAME))
            }.take(MAX).ifEmpty { null }
        }.getOrNull()

        private fun readValues(json: String?): Map<String, JsonElement> = runCatching {
            chatJson.parseToJsonElement(json ?: return emptyMap()).jsonObject.filterKeys { it.startsWith("look.") }
        }.getOrDefault(emptyMap())
    }
}
