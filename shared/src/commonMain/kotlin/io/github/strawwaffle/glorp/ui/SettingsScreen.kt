package io.github.strawwaffle.glorp.ui

import kotlinx.coroutines.launch
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.foundation.gestures.animateScrollBy
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Checkbox
import coil3.compose.AsyncImage
import io.github.strawwaffle.glorp.chat.ChatSettings
import io.github.strawwaffle.glorp.chat.LocalOptions
import io.github.strawwaffle.glorp.chat.OtherStreams
import io.github.strawwaffle.glorp.notify.NotifyControls
import io.github.strawwaffle.glorp.notify.NotifyOptions
import io.github.strawwaffle.glorp.notify.BigscreenOptions
import io.github.strawwaffle.glorp.notify.Channel
import io.github.strawwaffle.glorp.notify.HostFilter
import io.github.strawwaffle.glorp.notify.Reach
import io.github.strawwaffle.glorp.notify.channelFromInput
import io.github.strawwaffle.glorp.site.Flairs
import io.github.strawwaffle.glorp.chat.highlightWords

/**
 * Settings, on their own screen and grouped, each a switch or a value, the
 * most used first (see docs/DESIGN.md).
 */
@Composable
fun SettingsScreen(
    settings: ChatSettings,
    /** Whether the chat settings are saved with the account (cookie sign-in). */
    synced: Boolean,
    backgroundAudio: Boolean,
    onBackgroundAudio: (Boolean) -> Unit,
    /** The catch-up speed; 1 is off. */
    catchUp: Float,
    catchUpSpeeds: List<Float>,
    onCatchUp: (Float) -> Unit,
    /** Glorp's own options (hidden phrases and flairs, alert words and the rest), which Settings → Sync syncs. */
    options: LocalOptions,
    flairs: Flairs,
    /** Notifications, where the platform has them. */
    notify: NotifyControls? = null,
    notifyOptions: NotifyOptions? = null,
    onNotifyChanged: () -> Unit = {},
    /** Signed in: mentions and whispers are read with the site's cookies. */
    signedInWithCookies: Boolean = false,
    /** The Glorp API's mentions are there: mentions work with any sign-in. */
    mentionsService: Boolean = false,
    warnings: Boolean,
    onWarnings: (Boolean) -> Unit,
    /** Whether test versions are offered; null in builds that don't update themselves. */
    colorTheme: ColorTheme = ColorTheme.Glorp,
    onColorTheme: (ColorTheme) -> Unit = {},
    /** Opens the list of tagged people. */
    onTags: () -> Unit = {},
    /** Where Destiny's stream plays when he's live on several platforms. */
    preferredPlatform: String = "kick",
    onPreferredPlatform: (String) -> Unit = {},
    /** What the player does when Destiny goes live or hosts. */
    autoPlay: io.github.strawwaffle.glorp.chat.AutoPlay = io.github.strawwaffle.glorp.chat.AutoPlay.Ask,
    onAutoPlay: (io.github.strawwaffle.glorp.chat.AutoPlay) -> Unit = {},
    /** How far behind live Kick and Twitch play. */
    liveDelay: LiveDelay = LiveDelay.Close,
    onLiveDelay: (LiveDelay) -> Unit = {},
    steadierOnMobile: Boolean = false,
    onSteadierOnMobile: (Boolean) -> Unit = {},
    /** DGG Radio, for its settings under Player. */
    radio: io.github.strawwaffle.glorp.community.Radio? = null,
    /** Whether Send has to be held. */
    holdToSend: Boolean = false,
    onHoldToSend: (Boolean) -> Unit = {},
    showSent: Boolean = true,
    onShowSent: (Boolean) -> Unit = {},
    appFont: AppFont = AppFont.Phone,
    onAppFont: (AppFont) -> Unit = {},
    textScale: Float = 1f,
    onTextScale: (Float) -> Unit = {},
    /** Whether Glorp checks for updates by itself; null in builds that don't update themselves. */
    updateCheck: Boolean? = null,
    /** Whether the update check counts the version (not on iOS, where it only reads SideStore's source). */
    updateCounts: Boolean = true,
    onUpdateCheck: (Boolean) -> Unit = {},
    testVersions: Boolean? = null,
    onTestVersions: (Boolean) -> Unit = {},
    /** Settings sync with other Glorps and the userscript; null where it isn't available. */
    sync: io.github.strawwaffle.glorp.chat.GlorpSync? = null,
    /** Opens Glorp sync's "Allow" page (the address GlorpSync.connect gave) in the app's sign-in view. */
    onSyncSignIn: (String) -> Unit = {},
    /** Uploading pictures; null where the platform has no photo picker. */
    uploads: io.github.strawwaffle.glorp.upload.UploadSettings? = null,
    /** Whether the platform can put Glorp in its share menu (not on iOS). */
    shareTarget: Boolean = true,
    /** The ControlC account, one of the upload hosts. */
    controlc: io.github.strawwaffle.glorp.upload.ControlC? = null,
    /** The last uploads on this phone. */
    recentUploads: io.github.strawwaffle.glorp.upload.RecentUploads? = null,
    /** Keys pasted in for upload hosts' accounts (catbox's userhash). */
    hostAccounts: io.github.strawwaffle.glorp.upload.UploadAccounts? = null,
    /** A page to open on: "uploads", from the picture button. */
    openAt: String? = null,
    /** Look profiles (theme and colours by profile); null keeps the theme as one setting. */
    looks: io.github.strawwaffle.glorp.chat.Looks? = null,
) {
    var choosingFlairs by remember { mutableStateOf(false) }
    // A list of categories, each its own page, as Android's settings are.
    var section by rememberSaveable { mutableStateOf(if (openAt == "uploads") SettingsSection.Uploads else null) }
    // The search on the list of sections, and the setting a result opened.
    var query by rememberSaveable { mutableStateOf("") }
    var found by remember { mutableStateOf<FoundSetting?>(null) }
    if (section != null) BackTo("Settings") { section = null; found = null }
    // With a search typed, Back clears it first.
    OnBack(enabled = section == null && query.isNotEmpty()) { query = "" }
    val sections = SettingsSection.entries.filter {
        when (it) {
            SettingsSection.Notifications -> notify != null && notifyOptions != null
            SettingsSection.Updates -> updateCheck != null || testVersions != null
            SettingsSection.Sync -> sync != null
            SettingsSection.Uploads -> uploads != null
            else -> true
        }
    }
    // Rows that show only on some devices or in some states, for the search.
    val present = buildSet {
        if (looks != null) add(Needs.Looks)
        if (radio != null) add(Needs.Radio)
        if (controlc != null && io.github.strawwaffle.glorp.upload.ControlC.OPEN) add(Needs.ControlC)
        if (sync?.connected == true) add(Needs.SyncConnected)
        if (updateCheck != null) add(Needs.UpdateCheck)
        if (testVersions != null) add(Needs.TestVersions)
        if (shareTarget) add(Needs.ShareTarget)
    }
    val results = if (section == null && query.isNotBlank()) {
        searchSettings(query).filter { it.section in sections && (it.needs == null || it.needs in present) }
    } else emptyList()
    val list = androidx.compose.foundation.lazy.rememberLazyListState()
    var listTop by remember { mutableStateOf(0f) }
    val density = androidx.compose.ui.platform.LocalDensity.current
    // Each page (the list, a section) starts at its top; a section a result opened scrolls below.
    LaunchedEffect(section) { if (found == null) list.scrollToItem(0) }
    // A result opened its section: page down until its row (or the row it shows under) is laid
    // out, bring it near the top and flash it. A section is a few screens at most.
    LaunchedEffect(found) {
        val target = found ?: return@LaunchedEffect
        list.scrollToItem(0)
        androidx.compose.runtime.withFrameNanos { }
        var pages = 0
        while (target.y == null && target.underY == null && list.canScrollForward && pages++ < 20) {
            list.scrollBy(list.layoutInfo.viewportSize.height * 0.8f)
            androidx.compose.runtime.withFrameNanos { }
        }
        androidx.compose.runtime.withFrameNanos { }
        val y = target.y ?: target.underY
        if (y != null) {
            list.animateScrollBy(y - listTop - with(density) { 56.dp.toPx() })
        }
        target.flash.snapTo(1f)
        target.flash.animateTo(0f, androidx.compose.animation.core.tween(1600))
    }
    androidx.compose.runtime.CompositionLocalProvider(LocalFoundSetting provides found) {
    LazyColumn(
        Modifier.fillMaxSize().background(Palette.Black)
            .onGloballyPositioned { listTop = it.positionInRoot().y },
        state = list,
    ) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(start = 4.dp, end = 16.dp, top = 8.dp, bottom = 8.dp)) {
                Text(
                    section?.title ?: "Settings",
                    color = Palette.White,
                    fontWeight = FontWeight.Bold,
                    fontSize = 20.sp,
                    modifier = Modifier.padding(start = 12.dp),
                )
            }
        }
        if (section == null) {
            item(key = "search") {
                SettingsSearchField(query) { query = it }
            }
        }
        if (section == null && query.isNotBlank()) {
            if (results.isEmpty()) {
                item(key = "nothing") {
                    Text(
                        "No setting matches \u201c${query.trim()}\u201d.",
                        color = Palette.TextDim,
                        fontSize = 14.sp,
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp),
                    )
                }
            }
            items(results, key = { "found:" + it.section.name + ":" + it.title }) { entry ->
                SearchResult(entry) {
                    section = entry.section
                    found = FoundSetting(entry.title, entry.under)
                }
            }
        }
        if (section == null && query.isBlank()) {
            items(sections, key = { it.name }) { s ->
                Row(
                    Modifier.fillMaxWidth().heightIn(min = 64.dp).clickable { section = s }.padding(horizontal = 16.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(Modifier.weight(1f)) {
                        Text(s.title, color = Palette.White, fontSize = 16.sp)
                        Text(s.summary, color = Palette.TextDim, fontSize = 13.sp)
                    }
                    Text("›", color = Palette.TextDim, fontSize = 22.sp)
                }
            }
        }
        if (section == SettingsSection.Sync && sync != null) {
            item { SyncSettings(sync, onSyncSignIn) }
        }
        if (section == SettingsSection.Look) {
        looks?.let { item { LookProfileSettings(it) } }
        item {
            Choices(
                "Theme",
                "The Aerith themes are stolen from Aerith's themes for the site",
                ColorTheme.entries,
                colorTheme,
                label = { it.label },
                onPick = onColorTheme,
            )
        }
        item {
            Choices(
                "Chat text size",
                "On top of your phone's text size, which Glorp follows everywhere",
                textScales,
                textScale,
                label = ::textScaleLabel,
                onPick = onTextScale,
            )
        }
        looks?.let { item { LookColours(it) } }
        item { Choices("Font", null, AppFont.entries, appFont, label = { it.label }, onPick = onAppFont) }
        item { SettingsHeading("With the phone sideways") }
        item {
            Choices(
                "Chat",
                "Drag the line between them to make chat wider or narrower; double-tap it to go back",
                listOf(false, true),
                options.chatOverVideo,
                label = { if (it) "Over the video" else "Beside the video" },
                onPick = options::putChatOverVideo,
            )
        }
        item { Choices("Chat's side", null, listOf(true, false), options.chatOnLeft, label = { if (it) "Left" else "Right" }, onPick = options::putChatOnLeft) }
        item {
            Choices(
                "Behind chat over the video",
                "Lines get a dark outline, so they stay readable on any background",
                overlayShades,
                overlayShades.minBy { kotlin.math.abs(it.second - options.overlayShade) },
                label = { it.first },
                onPick = { options.shadeOverlay(it.second) },
            )
        }

        }
        if (section == SettingsSection.Chat) {
        item {
            Text(
                if (synced) "Chat settings are saved with your destiny.gg account, as on the site."
                else "Chat settings are kept on this phone. Signed in with destiny.gg's login page, they follow your account.",
                color = Palette.TextDim,
                fontSize = 12.sp,
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp),
            )
        }
        item {
            SwitchRow("Show timestamps", "In the format /timestampformat sets, now ${settings.timestampFormat}", settings.showTime) {
                settings.setBool("showtime", it)
            }
        }
        item { SwitchRow("Show flair icons", null, !settings.hideFlairIcons) { settings.setBool("hideflairicons", !it) } }
        item {
            SwitchRow(
                "Hold to send",
                "Send sends once held for a moment, so a stray tap doesn't post a half-written message. " +
                    "The keyboard's own send key does nothing then. Kept on this phone",
                holdToSend,
                onHoldToSend,
            )
        }
        item {
            SwitchRow(
                "Show what you sent",
                "Your last messages above the message box while it's empty, to send one again. Kept on this phone",
                showSent,
                onShowSent,
            )
        }
        item {
            SwitchRow("Animate emotes and names", "When off, emotes and Tier 5 names stand still, like the site's Disable animations", !settings.disableAnimations) {
                settings.setBool("disableanimations", !it)
            }
        }
        item {
            SwitchRow(
                "Links show their title",
                "In place of the link, its title, for YouTube (with where it starts), Rumble, Kick videos, Reddit posts, X posts, " +
                    "SoundCloud, Spotify, Vimeo and TikTok. Hold one to copy or open its address. Only for messages on screen. " +
                    "Off unless you turn it on: turning it on asks those sites (api.fxtwitter.com for X) for the titles of links " +
                    "other people post, so they see your IP address",
                options.linkTitles,
                options::showLinkTitles,
            )
        }
        item {
            SwitchRow(
                "Show pictures and X posts in chat",
                "A small picture under a message that links one, and X posts as cards. Pictures come from imgur, catbox and the other sites " +
                    "destiny.gg chat previews, or any site with \"Preview pictures from any site\" below. Pictures from Glorp's other upload " +
                    "sites (img.fish and the like) wait for you to tap Load. Only for messages on screen; the picture's site, " +
                    "or api.fxtwitter.com for a post, sees your IP address. Kept on this phone. Spoilers stay hidden",
                options.inlinePictures,
                options::showInlinePictures,
            )
        }
        item {
            SwitchRow("Show NSFW", "Pictures in messages marked NSFW too", options.inlineNsfw, enabled = options.inlinePictures, sub = true, options::showInlineNsfw)
        }
        item {
            SwitchRow("Show NSFL", "Pictures in messages marked NSFL too", options.inlineNsfl, enabled = options.inlinePictures, sub = true, options::showInlineNsfl)
        }
        item {
            SwitchRow("Videos", "Imgur videos and .mp4 or .webm links as a tile; tap it to play it in Glorp's player (nothing is fetched before)",
                options.videos, enabled = options.inlinePictures, sub = true, options::showVideos)
        }
        item {
            SwitchRow("YouTube", "Its picture under the message; tap it to play it here, from where the link starts",
                options.youtubeCards, enabled = options.inlinePictures, sub = true, options::showYoutubeCards)
        }
        item {
            SwitchRow("Reddit posts", "A card with the subreddit, title and picture, asked of Reddit (which refuses some networks)",
                options.redditCards, enabled = options.inlinePictures, sub = true, options::showRedditCards)
        }
        item {
            SwitchRow("Show the post's text", "The first lines of a Reddit post on its card",
                options.redditText, enabled = options.inlinePictures && options.redditCards, sub = true, options::showRedditText)
        }
        item {
            SwitchRow(
                "Preview pictures from any site",
                "Tapping a picture's link shows it first, from any site rather than only imgur, catbox and the like, " +
                    "and pictures from Glorp's upload sites load without asking. The picture's site sees your IP address, as when you open it",
                settings.previewAllImages,
            ) { settings.setBool("previewallimages", it) }
        }
        item { AllowedPictureSites(options.allowedPictureHosts, options::forgetPictureHost) }
        item {
            Choices(
                "Messages kept",
                "How far back you can scroll in chat, now ${settings.maxLines}. The site calls it maxlines. More uses a little more memory",
                listOf(100, 250, 500, 1000),
                settings.maxLines,
                label = { "$it" },
                onPick = { settings.set("maxlines", kotlinx.serialization.json.JsonPrimitive(it)) },
            )
        }
        item {
            SwitchRow(
                "Warn about nukes and mutelinks",
                "Before a message would get you muted or banned. Glorp reads them from the chat bot's answers in chat, every 30 seconds while chat is open. While links are being muted, a note shows as soon as you put one in, and a link already posted in the last 10 minutes asks first if repeats are muted. Banned phrases can't be warned about: destiny.gg's chat tells only moderators about them",
                warnings,
                onWarnings,
            )
        }
        item {
            WordsSetting(
                "My alert words",
                "None. Words to be warned about before sending; synced by Settings → Sync",
                options.alertWords,
                options::alertOn,
            )
        }

        }
        if (section == SettingsSection.Hiding) {
        item {
            SwitchRow("Hide messages that mention people I ignore", null, settings.ignoreMentions) {
                settings.setBool("ignorementions", it)
            }
        }
        item {
            SwitchRow(
                "Censor messages from muted or banned users",
                "Their earlier messages show as <censored> until tapped, as on the site",
                settings.censorRemoved,
            ) { settings.set("showremoved", kotlinx.serialization.json.JsonPrimitive(if (it) 1 else 2)) }
        }
        item { SwitchRow("Hide messages marked NSFW", null, settings.hideNsfw) { settings.setBool("hidensfw", it) } }
        item { SwitchRow("Hide messages marked NSFL", null, settings.hideNsfl) { settings.setBool("hidensfl", it) } }
        item {
            Choices(
                "Chat from people watching another stream",
                "While something plays here. Dim is the site's eye button; mentions of you and your highlights always show. " +
                    "Also in the list of what chat is watching",
                OtherStreams.entries,
                options.otherStreams,
                label = { it.label },
                onPick = options::treatOtherStreams,
            )
        }
        item { StreamRulesSettings(options) }
        item {
            WordsSetting(
                "Hide messages with these words",
                "None. A word can be a /pattern/; synced by Settings → Sync",
                options.hiddenPhrases,
                options::hidePhrases,
            )
        }
        item {
            val hidden = options.hiddenFlairs.size
            Column(
                Modifier.found("Flair icons to hide").fillMaxWidth().heightIn(min = 56.dp).clickable { choosingFlairs = !choosingFlairs }
                    .padding(horizontal = 16.dp, vertical = 8.dp),
            ) {
                Text("Flair icons to hide", color = Palette.White, fontSize = 15.sp)
                Text(
                    (if (hidden == 0) "None hidden" else "$hidden hidden") + if (choosingFlairs) " · tap to close" else " · tap to choose",
                    color = Palette.TextDim,
                    fontSize = 12.sp,
                )
            }
        }
        if (choosingFlairs) {
            items(flairs.allBadges, key = { "flair:" + it.name }) { badge ->
                Row(
                    Modifier.fillMaxWidth().heightIn(min = 48.dp)
                        .toggleable(
                            value = badge.name in options.hiddenFlairs,
                            role = androidx.compose.ui.semantics.Role.Checkbox,
                            onValueChange = { options.setFlairHidden(badge.name, it) },
                        )
                        .padding(start = 32.dp, end = 16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    AsyncImage(badge.url, null, Modifier.size(badge.width.dp, badge.height.dp))
                    Text(badge.label, color = Palette.White, fontSize = 14.sp, modifier = Modifier.weight(1f).padding(start = 12.dp))
                    Checkbox(checked = badge.name in options.hiddenFlairs, onCheckedChange = null)
                }
            }
        }

        }
        if (section == SettingsSection.Highlights) {
        item { SwitchRow("Highlight messages that mention me", null, settings.highlightSelf) { settings.setBool("highlight", it) } }
        item {
            SwitchRow(
                "Keep my latest mention in view",
                "After it scrolls past, it stays at the top of chat until you close it. Synced by Settings → Sync",
                options.stickyMentions,
                options::keepMentions,
            )
        }
        item {
            WordsSetting(
                "Highlight words",
                "None. Messages with these words stand out",
                settings.list("customhighlight"),
            ) { settings.setList("customhighlight", it) }
        }
        item {
            Row(
                Modifier.found("Tagged people").fillMaxWidth().heightIn(min = 56.dp).clickable(onClick = onTags).padding(horizontal = 16.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(Modifier.weight(1f)) {
                    Text("Tagged people", color = Palette.White, fontSize = 15.sp)
                    Text("Tag colours, notes and Glorp's name icons, all in one list", color = Palette.TextDim, fontSize = 12.sp)
                }
                Text("›", color = Palette.TextDim, fontSize = 22.sp)
            }
        }
        item {
            SwitchRow(
                "Make tagged users stand out",
                "A lighter background as well as the colour bar. Tag someone from their name, or with /tag",
                settings.taggedVisibility,
            ) { settings.setBool("taggedvisibility", it) }
        }

        }
        if (section == SettingsSection.Notifications && notify != null && notifyOptions != null) {
            item { NotificationSettings(notify, notifyOptions, settings, signedInWithCookies, mentionsService, onNotifyChanged) }
            item { MentionSoundSettings(options) }
        }

        if (section == SettingsSection.Uploads && uploads != null) {
            item { UploadSettingsPage(uploads, controlc, recentUploads, hostAccounts, shareTarget) }
        }

        if (section == SettingsSection.Player) {
        if (radio != null) item { RadioSettings(radio) }
        item {
            Choices(
                "When Destiny is live or hosting",
                "What the player does with it when you haven't picked a stream. A stream you pick always plays",
                io.github.strawwaffle.glorp.chat.AutoPlay.entries,
                autoPlay,
                label = { it.label },
                onPick = onAutoPlay,
            )
        }
        item {
            Choices(
                "Destiny's stream on",
                "When he's live on several platforms. You can still pick another from the bar",
                listOf("kick", "youtube", "twitch", "rumble"),
                preferredPlatform,
                label = PlatformIcons::name,
                onPick = onPreferredPlatform,
            )
        }
        item {
            SwitchRow(
                "Keep playing with the screen off",
                "Streams and recordings played in Glorp's own player keep their sound when you lock the phone",
                backgroundAudio,
                onBackgroundAudio,
            )
        }
        item {
            Choices(
                "Delay on Kick and Twitch",
                "How far behind live they play. Further back keeps more buffered for a weak connection. From the next stream you open",
                LiveDelay.entries,
                liveDelay,
                label = { it.label },
                onPick = onLiveDelay,
            )
        }
        item {
            SwitchRow(
                "Steadiest on mobile data",
                "On mobile data, Kick and Twitch play about 15 s behind, to ride out dead spots. A stream already playing when Wi-Fi goes eases back over a few minutes, a touch slower, never skipping; back on Wi-Fi it catches up",
                steadierOnMobile,
                onSteadierOnMobile,
            )
        }
        item {
            Choices(
                "Catch-up speed",
                "How fast a live stream that fell behind plays until it's back",
                catchUpSpeeds,
                catchUp,
                label = { if (it <= 1f) "Off" else "${it.toString().removeSuffix(".0")}×" },
                onPick = onCatchUp,
            )
        }
        }
        if (section == SettingsSection.Updates && updateCheck != null) {
            item { SwitchRow("Check for updates", if (updateCounts) UPDATE_NOTE else UPDATE_NOTE_UNCOUNTED, updateCheck, onUpdateCheck) }
            if (updateCounts) item { StatsLink(Modifier.padding(start = 16.dp, end = 16.dp)) }
        }
        if (section == SettingsSection.Updates && testVersions != null) {
            item {
                SwitchRow(
                    "Get test versions",
                    "Try what's next before everyone else. Test versions show as Glorp Probe on your phone and may break; " +
                        "Menu → Report a problem tells us what did. Turned off, you're back on releases with the next one",
                    testVersions,
                    onTestVersions,
                )
            }
        }
        item { Spacer(Modifier.height(24.dp)) }
    }
    }
}

/** The search over every section's settings, at the top of the list of sections. */
@Composable
private fun SettingsSearchField(query: String, onQuery: (String) -> Unit) {
    val keyboard = androidx.compose.ui.platform.LocalSoftwareKeyboardController.current
    androidx.compose.material3.OutlinedTextField(
        query,
        onValueChange = onQuery,
        singleLine = true,
        placeholder = { Text("Search settings", color = Palette.TextDim, fontSize = 15.sp) },
        leadingIcon = { androidx.compose.material3.Icon(GlorpIcons.Search, contentDescription = null, tint = Palette.TextDim, modifier = Modifier.size(20.dp)) },
        trailingIcon = if (query.isEmpty()) null else {
            {
                androidx.compose.material3.IconButton(onClick = { onQuery("") }) {
                    androidx.compose.material3.Icon(GlorpIcons.X, contentDescription = "Clear the search", tint = Palette.TextDim, modifier = Modifier.size(20.dp))
                }
            }
        },
        textStyle = TextStyle(color = Palette.White, fontSize = 15.sp),
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
        keyboardActions = KeyboardActions(onSearch = { keyboard?.hide() }),
        shape = RoundedCornerShape(8.dp),
        colors = androidx.compose.material3.OutlinedTextFieldDefaults.colors(
            focusedTextColor = Palette.White,
            unfocusedTextColor = Palette.White,
            focusedBorderColor = Palette.Blue,
            unfocusedBorderColor = Palette.NavyLight,
            cursorColor = Palette.White,
            focusedContainerColor = Palette.Navy,
            unfocusedContainerColor = Palette.Navy,
        ),
        modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp),
    )
}

/** A setting the search found: its title, its section and what it does; a tap opens it. */
@Composable
private fun SearchResult(entry: Findable, onOpen: () -> Unit) {
    val keyboard = androidx.compose.ui.platform.LocalSoftwareKeyboardController.current
    Column(
        Modifier.fillMaxWidth().heightIn(min = 56.dp)
            .clickable(onClickLabel = "Open ${entry.title} in ${entry.section.title}") { keyboard?.hide(); onOpen() }
            .padding(horizontal = 16.dp, vertical = 8.dp),
    ) {
        Text(entry.title, color = Palette.White, fontSize = 15.sp)
        Text(entry.section.title, color = Palette.Blue, fontSize = 12.sp)
        entry.detail?.let {
            Text(it, color = Palette.TextDim, fontSize = 12.sp, maxLines = 2, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis)
        }
    }
}

/** The settings' categories, each a page of its own. */
internal enum class SettingsSection(val title: String, val summary: String) {
    Look("Look", "Theme, chat text size and font"),
    Chat("Chat", "Timestamps, link titles and previews, how much chat is kept, warnings"),
    Hiding("Hiding", "Hidden words, messages and flair icons, and chat from other streams"),
    Highlights("Highlights and tags", "Mentions, highlight words and tagged people"),
    Notifications("Notifications", "Destiny going live, mentions and whispers"),
    Player("Player", "Destiny's platform, sound with the screen off, delay, catching up"),
    Uploads("Uploading pictures", "Pictures from your phone, as a link in your message"),
    Updates("Updates", "Checking for updates, test versions"),
    Sync("Sync", "The same Glorp settings on your computer and other phones"),
}

@Composable
internal fun SettingsHeading(text: String) {
    Column {
        HorizontalDivider(Modifier.padding(top = 12.dp), color = Palette.Navy)
        Text(
            text,
            color = Palette.Blue,
            fontSize = 13.sp,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.padding(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 4.dp),
        )
    }
}

/** A setting that's on or off: the whole row toggles it. */
@Composable
internal fun SwitchRow(title: String, detail: String?, on: Boolean, onChange: (Boolean) -> Unit) =
    SwitchRow(title, detail, on, enabled = true, sub = false, onChange)

/**
 * A switch; [enabled] off greys it out and leaves it as it is (a setting under
 * another that's off), [sub] sets it in under the setting above it.
 */
@Composable
internal fun SwitchRow(title: String, detail: String?, on: Boolean, enabled: Boolean, sub: Boolean, onChange: (Boolean) -> Unit) {
    Row(
        // A switch to TalkBack, saying whether it's on.
        Modifier.found(title).fillMaxWidth().heightIn(min = 56.dp)
            .toggleable(value = on, enabled = enabled, role = androidx.compose.ui.semantics.Role.Switch, onValueChange = onChange)
            .padding(start = if (sub) 32.dp else 16.dp, end = 16.dp, top = 8.dp, bottom = 8.dp)
            .then(if (enabled) Modifier else Modifier.alpha(0.4f)),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f).padding(end = 12.dp)) {
            Text(title, color = Palette.White, fontSize = 15.sp)
            detail?.let { Text(it, color = Palette.TextDim, fontSize = 12.sp) }
        }
        Switch(
            checked = on,
            onCheckedChange = null,
            enabled = enabled,
            colors = SwitchDefaults.colors(checkedTrackColor = Palette.Blue, uncheckedTrackColor = Palette.Navy),
        )
    }
}

private val overlayShades = listOf("Clear" to 0f, "Light" to 0.2f, "Medium" to 0.35f, "Dark" to 0.55f, "Darker" to 0.75f)

/** One of a few values, all in view. */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
internal fun <T> Choices(title: String, detail: String?, values: List<T>, current: T, label: (T) -> String, onPick: (T) -> Unit) {
    Column(Modifier.found(title).fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)) {
        Text(title, color = Palette.White, fontSize = 15.sp)
        detail?.let { Text(it, color = Palette.TextDim, fontSize = 12.sp) }
        // Wraps onto a second line on a narrow phone or with large text.
        FlowRow(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            for (value in values) {
                val picked = value == current
                Text(
                    label(value),
                    color = if (picked) Palette.White else Palette.TextDim,
                    fontSize = 14.sp,
                    fontWeight = if (picked) FontWeight.SemiBold else FontWeight.Normal,
                    modifier = Modifier.heightIn(min = 40.dp)
                        .background(if (picked) Palette.NavyLight else Palette.Navy, RoundedCornerShape(8.dp))
                        .selectable(selected = picked, role = androidx.compose.ui.semantics.Role.RadioButton) { onPick(value) }
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                )
            }
        }
    }
}

/**
 * The upload sites the person said to always load pictures from ("Always from img.fish"
 * under a picture), each with a × to take it back. Kept on this phone.
 */
@Composable
private fun AllowedPictureSites(sites: Set<String>, onForget: (String) -> Unit) {
    Column(Modifier.found("Picture sites you allowed").fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 8.dp)) {
        Text("Picture sites you allowed", color = Palette.White, fontSize = 15.sp)
        Text(
            "destiny.gg chat doesn't load pictures from Glorp's other upload sites, since loading one shares your IP address with that site. " +
                "Glorp asks first, unless you tapped Always for the site. Kept on this phone",
            color = Palette.TextDim, fontSize = 12.sp,
        )
        if (sites.isEmpty()) {
            Text("None yet", color = Palette.TextDim, fontSize = 13.sp, modifier = Modifier.padding(top = 6.dp))
        } else {
            FlowRow(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                for (site in sites.sorted()) {
                    Text(
                        "$site  ×",
                        color = Palette.White,
                        fontSize = 14.sp,
                        modifier = Modifier.heightIn(min = 40.dp)
                            .background(Palette.NavyLight, RoundedCornerShape(8.dp))
                            .clickable(role = androidx.compose.ui.semantics.Role.Button, onClickLabel = "Stop always loading pictures from $site") { onForget(site) }
                            .padding(horizontal = 14.dp, vertical = 10.dp),
                    )
                }
            }
        }
    }
}

/** A list of words, written as the site's settings take them: between commas. */
@Composable
private fun WordsSetting(title: String, empty: String, words: List<String>, onSave: (List<String>) -> Unit) {
    var editing by remember { mutableStateOf<TextFieldValue?>(null) }
    val draft = editing
    if (draft == null) {
        Column(
            Modifier.found(title).fillMaxWidth().heightIn(min = 56.dp).clickable {
                val text = words.joinToString(", ")
                editing = TextFieldValue(text, TextRange(text.length))
            }.padding(horizontal = 16.dp, vertical = 8.dp),
        ) {
            Text(title, color = Palette.White, fontSize = 15.sp)
            Text(
                if (words.isEmpty()) empty else words.joinToString(", "),
                color = Palette.TextDim,
                fontSize = 12.sp,
            )
        }
        return
    }
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { focus.requestFocus() }
    fun save() {
        onSave(highlightWords(draft.text))
        editing = null
    }
    Column(Modifier.found(title).fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp)) {
        Text("$title, between commas", color = Palette.White, fontSize = 15.sp)
        BasicTextField(
            draft,
            onValueChange = { editing = it },
            textStyle = TextStyle(color = Palette.White, fontSize = 15.sp),
            cursorBrush = SolidColor(Palette.White),
            singleLine = true,
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
            keyboardActions = KeyboardActions(onDone = { save() }),
            modifier = Modifier.fillMaxWidth().padding(top = 8.dp).focusRequester(focus)
                .background(Palette.Navy, RoundedCornerShape(6.dp)).padding(10.dp),
        )
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
            TextButton(onClick = { editing = null }) { Text("Cancel", color = Palette.TextDim) }
            TextButton(onClick = ::save) { Text("Save", color = Palette.Blue) }
        }
    }
}

/**
 * Which notifications, how often Glorp looks, and Android's own settings for
 * each kind's sound. Glorp checks the site in the background; it doesn't
 * keep chat connected for this.
 */
@Composable
private fun NotificationSettings(
    notify: NotifyControls,
    options: NotifyOptions,
    settings: ChatSettings,
    cookies: Boolean,
    mentionsService: Boolean,
    onChanged: () -> Unit,
) {
    var live by remember { mutableStateOf(options.live) }
    var interval by remember { mutableStateOf(options.intervalMinutes) }
    var permitted by remember { mutableStateOf(notify.permitted) }
    // Turning one on asks Android's permission first, where it's needed.
    fun turn(on: Boolean, apply: () -> Unit) {
        if (on && !notify.permitted) {
            notify.ask { granted ->
                permitted = granted
                if (granted) { apply(); onChanged() }
            }
        } else {
            apply()
            onChanged()
        }
    }
    val signedOutNote = if (cookies) null else "Needs Sign in with destiny.gg, because the site only shows whispers to its own login"
    val bigscreen = options.bigscreen
    // The two lists are pages of their own; Back returns here.
    var page by remember { mutableStateOf<String?>(null) }
    if (page != null) BackTo("Notifications") { page = null }
    when (page) {
        "following" -> return FollowingPage(bigscreen) { turn(true) {} }
        "muted" -> return MutedPage(bigscreen) { onChanged() }
    }
    var hosts by remember { mutableStateOf(bigscreen.hosts) }
    var hostFilter by remember { mutableStateOf(bigscreen.hostFilter) }
    var pileOns by remember { mutableStateOf(bigscreen.pileOns) }
    var pileOnAt by remember { mutableStateOf(bigscreen.pileOnAt) }
    val movieNight = options.movieNight
    var votes by remember { mutableStateOf(movieNight.votes) }
    // iOS decides by itself when the background check runs, and has no foreground service.
    val ios = notify.platform == io.github.strawwaffle.glorp.notify.NotifyPlatform.Ios
    val system = if (ios) "iOS" else "Android"
    var reminders by remember { mutableStateOf(movieNight.reminders) }
    Column {
        Text(
            "In picture in picture, full screen, or playing with the screen off, whispers and mentions notify as they arrive. " +
                "With Glorp open, a whisper shows as a banner instead. " +
                if (ios) "When Glorp is closed, iOS lets it check the site now and then: iOS decides when, often hours apart, " +
                    "and not at all once Glorp is swiped away in the app switcher."
                else "When Glorp is closed, it checks the site as often as you choose below.",
            color = Palette.TextDim,
            fontSize = 12.sp,
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp),
        )
        SwitchRow("Destiny goes live", null, live) { on -> turn(on) { options.setLive(on); live = on } }
        SettingsHeading("Bigscreen")
        SwitchRow("Destiny hosts someone", null, hosts) { on -> turn(on) { bigscreen.setHosts(on); hosts = on } }
        if (hosts) {
            Choices(
                "Which hosts", null, HostFilter.entries, hostFilter,
                label = { if (it == HostFilter.AllButMuted) "Anyone but muted" else "Only channels I follow" },
            ) { bigscreen.setHostFilter(it); hostFilter = it }
        }
        LinkRow(
            "Channels I follow",
            "When chat puts them on its embeds list \u00b7 " + count(bigscreen.followed.size, "channel"),
        ) { page = "following" }
        SwitchRow("Chat piles onto something", "Anything on chat's embeds list, once this many in chat watch it", pileOns) { on ->
            turn(on) { bigscreen.setPileOns(on); pileOns = on }
        }
        if (pileOns) {
            Choices("Watching", null, BigscreenOptions.PILE_ON_STEPS, pileOnAt, label = { "$it+" }) { bigscreen.setPileOnAt(it); pileOnAt = it }
        }
        LinkRow("Muted", "Never notify for these \u00b7 " + count(bigscreen.muted.size, "channel")) { page = "muted" }
        Text(
            "Long-press anything in \u201cWhat chat is watching\u201d to follow or mute it. " +
                "Glorp looks at the site's live socket for a few seconds on each check below.",
            color = Palette.TextDim,
            fontSize = 12.sp,
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp),
        )
        SettingsHeading("Movie nights (dinkdonk.mov)")
        SwitchRow(
            "A poll or rating opens",
            if (ios) "They close after about 3 minutes. During a movie night, while Glorp is open or playing a stream, it keeps " +
                "a small connection to its server for them. With chat open, chat's announcement does it"
            else "They close after about 3 minutes. During a movie night Glorp keeps a small connection to its server " +
                "for them, and Android shows a notification while it listens. With chat open, chat's announcement does it",
            votes,
        ) { on -> turn(on) { movieNight.setVotes(on); votes = on } }
        SwitchRow(
            "A movie night is about to start",
            "A quarter of an hour before each session on dinkdonk.mov's schedule",
            reminders,
        ) { on -> turn(on) { movieNight.setReminders(on); reminders = on } }
        SettingsHeading("Chat")
        SwitchRow(
            "Someone mentions me",
            // From StrawWaffle's chat archive through Glorp's own service (polecat.me's logger as a backup); no sign-in needed.
            "Tapping it opens the chat around the message, even once it has left chat. Follows your account, as on the site",
            options.mentions,
        ) { on -> turn(on) { settings.setBool("notificationhighlight", on) } }
        SwitchRow(
            "Whispers",
            signedOutNote ?: "Tapping it opens the conversation. Follows your account, as on the site",
            options.whispers,
        ) { on -> turn(on) { settings.setBool("notificationwhisper", on) } }
        Choices(
            "Look every",
            if (ios) "The soonest Glorp asks iOS for the next look: one small request per kind turned on. iOS decides when, often much later"
            else "Sooner means more checks: one small request per kind turned on. Under 15 minutes, Android may wait longer while the phone sleeps",
            NotifyOptions.INTERVALS,
            interval,
            label = { if (it < 60) "$it min" else "${it / 60} h" },
        ) { options.setInterval(it); interval = it; onChanged() }
        Column(
            Modifier.found("Sound and vibration").fillMaxWidth().heightIn(min = 56.dp).clickable { notify.openSystemSettings() }.padding(horizontal = 16.dp, vertical = 8.dp),
        ) {
            Text("Sound and vibration", color = Palette.White, fontSize = 15.sp)
            Text(
                if (ios) "iOS's settings for Glorp's notifications: sounds, banners, or turn them off"
                else "Android's settings for each kind set its sound and vibration, or silence it or turn it off",
                color = Palette.TextDim, fontSize = 12.sp,
            )
        }
        if (options.any && !permitted) {
            Text(
                "$system is blocking Glorp's notifications. Tap to allow them.",
                color = Palette.Orange,
                fontSize = 13.sp,
                modifier = Modifier.fillMaxWidth().clickable { notify.ask { permitted = it; onChanged() } }.padding(horizontal = 16.dp, vertical = 10.dp),
            )
        }
    }
}

/**
 * Sync: connect with destiny.gg (its "Allow" page in the app's sign-in view,
 * signed in with the app's own login; the app waits for the server to hand
 * over this device's token), then pause, delete what's stored or disconnect.
 */
@Composable
private fun SyncSettings(sync: io.github.strawwaffle.glorp.chat.GlorpSync, onSyncSignIn: (String) -> Unit) {
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    var confirmDelete by remember { mutableStateOf(false) }
    val nick = sync.nick
    Column(Modifier.found("Sync with destiny.gg").padding(horizontal = 16.dp, vertical = 8.dp), verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(10.dp)) {
        Text(
            "Keeps Glorp's own settings the same in Glorp on your other phones and in the Glorp userscript on a computer: " +
                "your theme, name icons, hidden phrases and flairs, alert words, sticky mentions, link titles and other-stream setting. " +
                "They go through Glorp's server, tied to your destiny.gg account, and the server can read them.",
            color = Palette.TextDim, fontSize = 14.sp,
        )
        if (nick == null) {
            if (sync.claiming) {
                Text("Waiting for destiny.gg to say it's allowed.", color = Palette.White, fontSize = 15.sp)
                androidx.compose.material3.OutlinedButton(onClick = { sync.cancelConnect() }) { Text("Cancel", color = Palette.White) }
            } else {
                androidx.compose.material3.Button(
                    onClick = { sync.connect()?.let(onSyncSignIn) },
                    colors = androidx.compose.material3.ButtonDefaults.buttonColors(containerColor = Palette.Blue, contentColor = Palette.OnAction),
                ) { Text("Sync with destiny.gg") }
            }
            sync.status?.let { Text(it, color = Palette.Orange, fontSize = 14.sp) }
        } else {
            Text("Syncing as ${nick.ifEmpty { "your destiny.gg account" }}", color = Palette.White, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
            Text(if (sync.paused) "Paused on this device." else sync.status ?: "Syncing…", color = Palette.TextDim, fontSize = 14.sp)
        }
    }
    if (nick != null) {
        SwitchRow("Pause syncing", "Stops syncing on this device only; it stays connected", sync.paused) { sync.pause(it) }
        Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp), verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(10.dp)) {
            androidx.compose.material3.OutlinedButton(onClick = { scope.launch { sync.sync() } }, enabled = !sync.paused) { Text("Sync now", color = Palette.White) }
            androidx.compose.material3.OutlinedButton(onClick = { confirmDelete = true }) { Text("Delete my synced settings", color = Palette.Orange) }
            androidx.compose.material3.OutlinedButton(onClick = { scope.launch { sync.disconnect() } }) { Text("Disconnect this device", color = Palette.White) }
        }
    }
    if (confirmDelete) {
        androidx.compose.material3.AlertDialog(
            onDismissRequest = { confirmDelete = false },
            title = { Text("Delete your synced settings?") },
            text = {
                Text(
                    "They are removed from Glorp's server. This device keeps its own settings and stays connected, with syncing paused so " +
                        "they aren't sent straight back. Other devices that are still syncing will send theirs again; pause or disconnect them first.",
                )
            },
            confirmButton = {
                TextButton(onClick = { confirmDelete = false; scope.launch { sync.deleteRemote() } }) { Text("Delete", color = Palette.Orange) }
            },
            dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text("Keep them", color = Palette.White) } },
            containerColor = Palette.Navy,
            titleContentColor = Palette.White,
            textContentColor = Palette.TextDim,
        )
    }
}

private fun count(n: Int, what: String) = if (n == 1) "1 $what" else "$n ${what}s"

/** A row that opens a page of its own. */
@Composable
private fun LinkRow(title: String, detail: String?, onClick: () -> Unit) {
    Row(
        Modifier.found(title).fillMaxWidth().heightIn(min = 56.dp).clickable(onClick = onClick).padding(horizontal = 16.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(title, color = Palette.White, fontSize = 15.sp)
            detail?.let { Text(it, color = Palette.TextDim, fontSize = 12.sp) }
        }
        Text("\u203a", color = Palette.TextDim, fontSize = 20.sp)
    }
}

@Composable
private fun PageTop(title: String) {
    // Back is the screen's back row (BackTo, above).
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(start = 16.dp, top = 4.dp, bottom = 4.dp)) {
        Text(title, color = Palette.White, fontWeight = FontWeight.SemiBold, fontSize = 16.sp)
    }
}

/**
 * The channels followed on chat's embeds list, each with when it notifies,
 * and a field to add one by its link or name.
 */
@Composable
private fun FollowingPage(options: BigscreenOptions, onFollowed: () -> Unit) {
    var list by remember { mutableStateOf(options.followed) }
    var draft by remember { mutableStateOf("") }
    var problem by remember { mutableStateOf<String?>(null) }
    fun add() {
        val channel = channelFromInput(draft)
        if (channel == null) {
            problem = "That isn't a Kick or Twitch channel, or a YouTube @handle or channel link."
            return
        }
        options.follow(channel, options.followOf(channel.key)?.reach ?: Reach.Listed)
        list = options.followed
        draft = ""
        problem = null
        onFollowed()
    }
    Column {
        PageTop("Channels I follow")
        BasicTextField(
            draft,
            onValueChange = { draft = it; problem = null },
            textStyle = TextStyle(color = Palette.White, fontSize = 15.sp),
            cursorBrush = SolidColor(Palette.White),
            singleLine = true,
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
            keyboardActions = KeyboardActions(onDone = { add() }),
            decorationBox = { field ->
                if (draft.isEmpty()) Text("Add: kick.com/\u2026, twitch.tv/\u2026, youtube.com/@\u2026", color = Palette.TextDim, fontSize = 15.sp)
                field()
            },
            modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)
                .background(Palette.Navy, RoundedCornerShape(6.dp)).padding(10.dp),
        )
        problem?.let { Text(it, color = Palette.Orange, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 16.dp)) }
        if (draft.isNotBlank()) {
            Row(Modifier.fillMaxWidth().padding(end = 8.dp), horizontalArrangement = Arrangement.End) {
                TextButton(onClick = ::add) { Text("Follow", color = Palette.Blue) }
            }
        }
        if (list.isEmpty()) {
            Text(
                "Nobody yet. Long-press something in \u201cWhat chat is watching\u201d to follow it from there.",
                color = Palette.TextDim, fontSize = 13.sp, modifier = Modifier.padding(16.dp),
            )
        }
        for (followed in list) {
            Row(Modifier.fillMaxWidth().padding(start = 16.dp, top = 8.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                PlatformIcon(followed.key.substringBefore('/'), 20.dp, Modifier.padding(end = 12.dp))
                Text(followed.name, color = Palette.White, fontSize = 15.sp, modifier = Modifier.weight(1f))
                TextButton(onClick = { options.unfollow(followed.key); list = options.followed }) { Text("Remove", color = Palette.TextDim) }
            }
            ReachChips(followed.reach) { reach ->
                options.follow(Channel(followed.key, followed.name), reach)
                list = options.followed
            }
        }
    }
}

@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
private fun ReachChips(current: Reach, onPick: (Reach) -> Unit) {
    FlowRow(Modifier.padding(start = 48.dp, end = 16.dp, bottom = 8.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        for (reach in Reach.entries) {
            val picked = reach == current
            Text(
                reach.label,
                color = if (picked) Palette.White else Palette.TextDim,
                fontSize = 13.sp,
                fontWeight = if (picked) FontWeight.SemiBold else FontWeight.Normal,
                modifier = Modifier.heightIn(min = 36.dp)
                    .background(if (picked) Palette.NavyLight else Palette.Navy, RoundedCornerShape(8.dp))
                    .selectable(selected = picked, role = androidx.compose.ui.semantics.Role.RadioButton) { onPick(reach) }
                    .padding(horizontal = 12.dp, vertical = 8.dp),
            )
        }
    }
}

/** Channels that never notify, with a way back for each. */
@Composable
private fun MutedPage(options: BigscreenOptions, onChanged: () -> Unit) {
    var list by remember { mutableStateOf(options.muted) }
    Column {
        PageTop("Muted")
        if (list.isEmpty()) {
            Text(
                "Nothing muted. Mute something from its notification, or by long-pressing it in \u201cWhat chat is watching\u201d.",
                color = Palette.TextDim, fontSize = 13.sp, modifier = Modifier.padding(16.dp),
            )
        }
        for (channel in list) {
            Row(Modifier.fillMaxWidth().padding(start = 16.dp, top = 4.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                PlatformIcon(channel.key.substringBefore('/'), 20.dp, Modifier.padding(end = 12.dp))
                Text(channel.name, color = Palette.White, fontSize = 15.sp, modifier = Modifier.weight(1f))
                TextButton(onClick = { options.unmute(channel.key); list = options.muted; onChanged() }) { Text("Unmute", color = Palette.Blue) }
            }
        }
    }
}

/**
 * Connecting a ControlC account: a code to type on controlc.com, asked about every 3 s while
 * this is on screen (leaving it, or Cancel, withdraws the request). Nothing is asked otherwise.
 */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
private fun ControlCAccount(controlc: io.github.strawwaffle.glorp.upload.ControlC) {
    val uri = androidx.compose.ui.platform.LocalUriHandler.current
    val clipboard = androidx.compose.ui.platform.LocalClipboardManager.current
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    // Each tap on Connect starts one pairing; 0 is none. Leaving the page cancels it.
    var attempt by remember { mutableStateOf(0) }
    LaunchedEffect(attempt) { if (attempt > 0) { controlc.connect(); attempt = 0 } }
    Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)) {
        Text(
            "Glorp is an unofficial ControlC client. It connects the way ControlC's desktop app does, and ControlC can see and " +
                "disconnect it on its account page. Before each upload Glorp runs ControlC's own nudity check on the picture, on your phone; " +
                "ControlC doesn't take pictures it flags",
            color = Palette.TextDim, fontSize = 12.sp,
        )
        val pairing = controlc.pairing
        when {
            controlc.connected -> {
                Text(
                    "Connected to ControlC" + (controlc.email?.let { " as $it" } ?: ""),
                    color = Palette.White, fontSize = 15.sp, modifier = Modifier.padding(top = 10.dp),
                )
                TextButton(onClick = { scope.launch { controlc.disconnect() } }) { Text("Disconnect", color = Palette.Blue) }
            }
            pairing != null -> {
                Text("On controlc.com, type this code:", color = Palette.White, fontSize = 15.sp, modifier = Modifier.padding(top = 10.dp))
                androidx.compose.foundation.text.selection.SelectionContainer {
                    Text(
                        pairing.code,
                        color = Palette.White, fontSize = 34.sp, fontWeight = FontWeight.SemiBold,
                        fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace, letterSpacing = 2.sp,
                        modifier = Modifier.padding(vertical = 6.dp),
                    )
                }
                // For typing it in on another device: the code, or the whole page's link.
                androidx.compose.foundation.layout.FlowRow {
                    TextButton(onClick = { runCatching { uri.openUri(pairing.url) } }) { Text("Open ControlC", color = Palette.Glorp) }
                    TextButton(onClick = { clipboard.setText(androidx.compose.ui.text.AnnotatedString(pairing.code)) }) { Text("Copy code", color = Palette.Blue) }
                    TextButton(onClick = { clipboard.setText(androidx.compose.ui.text.AnnotatedString(pairing.url)) }) { Text("Copy link", color = Palette.Blue) }
                    TextButton(onClick = { attempt = 0 }) { Text("Cancel", color = Palette.TextDim) }
                }
                Text("Waiting for you to approve on controlc.com …", color = Palette.TextDim, fontSize = 13.sp)
            }
            else -> TextButton(onClick = { attempt++ }, enabled = attempt == 0) { Text("Connect your ControlC account", color = Palette.Blue) }
        }
        controlc.problem?.let { Text(it, color = Palette.Orange, fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp)) }
    }
}

/**
 * A host's optional account key (catbox's userhash): pasted in, checked
 * against the host's pattern, kept sealed on this phone ([UploadAccounts]) and
 * sent only to that host. Never shown again once kept, only removed.
 */
@Composable
private fun HostAccountKey(host: io.github.strawwaffle.glorp.upload.UploadHost, accounts: io.github.strawwaffle.glorp.upload.UploadAccounts) {
    val account = host.account ?: return
    val uri = androidx.compose.ui.platform.LocalUriHandler.current
    val kept = accounts.has(host.id)
    var typed by remember(host.id) { mutableStateOf("") }
    var wrong by remember(host.id) { mutableStateOf(false) }
    SettingsHeading("${host.label} account (optional)")
    Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp)) {
        Text(
            "With it, your ${host.label.substringBefore('.')} uploads belong to your account: kept for good, and you can delete them here. " +
                "It stays on this phone and goes only to ${host.label}.",
            color = Palette.TextDim, fontSize = 12.sp,
        )
        if (kept) {
            Text("Your ${account.keyLabel} is kept on this phone.", color = Palette.White, fontSize = 15.sp, modifier = Modifier.padding(top = 8.dp))
            TextButton(onClick = { accounts.remove(host.id) }) { Text("Remove", color = Palette.Orange) }
        } else {
            androidx.compose.material3.OutlinedTextField(
                typed,
                onValueChange = { typed = it.trim().take(128); wrong = false },
                singleLine = true,
                label = { Text("Paste your ${account.keyLabel}") },
                isError = wrong,
                // A key, not words: no suggestions or learning by the keyboard.
                keyboardOptions = KeyboardOptions(
                    autoCorrectEnabled = false,
                    keyboardType = androidx.compose.ui.text.input.KeyboardType.Password,
                    imeAction = ImeAction.Done,
                ),
                visualTransformation = androidx.compose.ui.text.input.PasswordVisualTransformation(),
                textStyle = TextStyle(color = Palette.White, fontSize = 15.sp),
                shape = RoundedCornerShape(8.dp),
                colors = androidx.compose.material3.OutlinedTextFieldDefaults.colors(
                    focusedTextColor = Palette.White,
                    unfocusedTextColor = Palette.White,
                    focusedBorderColor = Palette.Blue,
                    unfocusedBorderColor = Palette.NavyLight,
                    focusedLabelColor = Palette.Blue,
                    unfocusedLabelColor = Palette.TextDim,
                    cursorColor = Palette.White,
                    focusedContainerColor = Palette.Navy,
                    unfocusedContainerColor = Palette.Navy,
                ),
                modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
            )
            if (wrong) Text("That doesn't look like a ${account.keyLabel}.", color = Palette.Orange, fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp))
            TextButton(
                onClick = { if (accounts.set(host, typed)) typed = "" else wrong = true },
                enabled = typed.isNotEmpty(),
            ) { Text("Save", color = Palette.Blue) }
        }
        Text(
            "Your userhash is on ${host.label.substringBefore('.')}'s Manage page once you're signed in",
            color = Palette.Blue, fontSize = 14.sp,
            modifier = Modifier
                .clickable(role = androidx.compose.ui.semantics.Role.Button, onClickLabel = "Open ${host.label}'s Manage page") { runCatching { uri.openUri(account.page) } }
                .padding(vertical = 8.dp),
        )
        account.signup?.let { signup ->
            Text(
                "No account yet? Sign up on ${host.label}",
                color = Palette.Blue, fontSize = 14.sp,
                modifier = Modifier
                    .clickable(role = androidx.compose.ui.semantics.Role.Button, onClickLabel = "Open ${host.label}'s sign-up page") { runCatching { uri.openUri(signup) } }
                    .padding(vertical = 8.dp),
            )
        }
    }
}

/** Uploading pictures: off until turned on, explained the first time. */
@Composable
private fun UploadSettingsPage(
    uploads: io.github.strawwaffle.glorp.upload.UploadSettings,
    controlc: io.github.strawwaffle.glorp.upload.ControlC?,
    recent: io.github.strawwaffle.glorp.upload.RecentUploads?,
    accounts: io.github.strawwaffle.glorp.upload.UploadAccounts?,
    shareTarget: Boolean,
) {
    var explaining by remember { mutableStateOf(false) }
    if (explaining) {
        UploadExplanation(
            uploads.hosts,
            uploads.host,
            uploads.expiryFor(uploads.host),
            onTurnOn = { h, time ->
                explaining = false
                uploads.pickHost(h)
                time?.let { uploads.pickTime(it.code) }
                uploads.enable(true)
            },
            onDismiss = { explaining = false },
        )
    }
    Column {
        SwitchRow(
            "Upload pictures",
            "A button beside the message box uploads a picture from your phone and puts its link in your message. " +
                "Hidden details such as the location are removed first. You're asked every time, and nothing is sent until you send it",
            uploads.enabled,
        ) { on -> if (on && !uploads.explained) explaining = true else uploads.enable(on) }
        if (uploads.enabled) {
            val hosts = uploads.hosts.choices(controlc != null)
            Choices(
                "Upload to",
                // What each host is like, from the host file.
                hosts.joinToString("\n") { "${it.label}: ${io.github.strawwaffle.glorp.upload.hostTags(it, accounts?.has(it.id) == true).joinToString(" · ")}" },
                hosts,
                uploads.host,
                label = { it.label },
                onPick = uploads::pickHost,
            )
            if (!io.github.strawwaffle.glorp.upload.ControlC.OPEN) {
                Text(io.github.strawwaffle.glorp.upload.ControlC.CLOSED_NOTE, color = Palette.TextDim, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 16.dp))
            }
            // Hosts switched off, said once so nobody looks for them.
            for (off in uploads.hosts.all.filter { it.off }) {
                off.offNote?.let { Text(it, color = Palette.TextDim, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 16.dp, vertical = 2.dp)) }
            }
            // The picked host: what it means for who sees the picture, its site and terms in the browser.
            HostAbout(uploads.host, Modifier.padding(horizontal = 16.dp))
            val picked = uploads.host
            val time = uploads.expiryFor(picked)
            if (picked.expiries.isNotEmpty() && time != null) {
                Choices(
                    "Keep uploads for",
                    "How long ${picked.label} keeps them before deleting them",
                    picked.expiries,
                    time,
                    label = { it.label },
                    onPick = { uploads.pickTime(it.code) },
                )
            }
            if (uploads.host.flow == "controlc" && controlc != null) {
                Choices(
                    "ControlC keeps them for",
                    null,
                    io.github.strawwaffle.glorp.upload.ControlCTime.entries,
                    uploads.controlcTime,
                    label = { it.label },
                    onPick = uploads::pickControlCTime,
                )
                ControlCAccount(controlc)
            }
            // Hosts with an optional account (catbox): its key, kept on this phone only.
            if (accounts != null) for (h in hosts.filter { it.account != null }) HostAccountKey(h, accounts)
            // Not on iOS: it would need a share extension, which Glorp doesn't have.
            if (shareTarget) SwitchRow(
                "Upload pictures shared to Glorp",
                "Puts Glorp in your phone's share menu for pictures. A shared picture opens the same prompt",
                uploads.shareTarget,
                uploads::share,
            )
        }
        SwitchRow(
            "Show the picture button",
            if (uploads.enabled) "Beside the message box; it picks a picture to upload"
            else "Beside the message box; while uploading is off, it brings you here",
            !uploads.buttonHidden,
        ) { on -> uploads.hideButton(!on) }
        if (recent != null) RecentUploadsList(recent, uploads.hosts, accounts)
    }
}
