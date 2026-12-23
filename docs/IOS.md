# Glorp on iPhone (early test builds)

The iPhone and iPad version is the same app as on Android: the shared Kotlin
and Compose code on `main`, with a thin iOS shell (`iosApp/`) and the iOS
parts in `shared/src/iosMain`. Glorp is an unofficial community app, not
affiliated with destiny.gg or Destiny.

The page for testers is https://strawwaffle.dev/glorp/ios/ (`pages/ios/`):
why SideStore, installing, what to test.

What works so far: chat (reading, emotes, the menu, settings, kept between
launches), signing in (the site's login page inside the app, as on Android;
the login kept in the Keychain), sync, Menu → Report a problem, and streams:
Kick and Twitch (HLS), YouTube live streams (HLS, through FUTO's Grayjay
plugin) and MP4 in AVPlayer, with full screen, picture in picture and sound
in the background; everything else in the platform's web player (WKWebView),
YouTube's recordings included: YouTube sends their picture and sound as
separate files, which ExoPlayer puts together on Android and AVPlayer can't.
A YouTube link with a start time, or a video the plugin has already called a
recording, opens the web player straight away; any other YouTube video waits
for the plugin first (a few seconds the first time, while it's fetched and
started). DGG Radio's Listen plays here too (see For developers), pictures
upload from the photo picker, notifications are local ones (see below), and
the app looks daily for a newer test build. Not yet: sharing a picture to
Glorp from another app (the share sheet).

A crash in Glorp's Kotlin code, or an Objective-C exception nothing catches,
is saved and offered for a report on the next start. A crash deeper down
(a signal, Swift's own traps) isn't, so if the app closes and nothing is
offered, say what you did.

## Getting it

### With SideStore or AltStore (the usual way)

Test builds are built on Codemagic and published by hand to
https://strawwaffle.dev/dl/glorp-ios/: the .ipa and a SideStore/AltStore
source. Add the source once, in SideStore under **Sources → +**:

    https://strawwaffle.dev/dl/glorp-ios/source.json

then install Glorp from it. A newer test build shows up in SideStore as an
update (the source lists the newest only; it's newer when the version or the
build number is). The source's address never changes.

(Until December 2026 the builds were on GitHub, at
`github.com/StrawWaffle/glorp/releases/download/ios-latest/source.json`;
that source is gone while GitHub hides the account.)

### The .ipa itself

The newest two builds are listed in
https://strawwaffle.dev/dl/glorp-ios/releases.json (docs/RELEASES.md,
"iPhone builds"), each at `https://strawwaffle.dev/dl/glorp-ios/<ipa>`,
for example `Glorp-0.1.78-b101.ipa`, with its SHA-256. The iPhone page shows
the newest. Get it onto the phone (AirDrop, iCloud Drive, or Safari and
Files) and in SideStore: **My Apps → +** → pick it. Every Codemagic build
also keeps its .ipa, logs and screenshots as artifacts in Codemagic.

### What SideStore's free signing means

The .ipa is unsigned; SideStore signs it with your own Apple ID when it
installs it (https://docs.sidestore.io; the first setup needs a computer
once, to pair the phone).

- **7 days.** Apps signed with a free account stop opening after 7 days.
  SideStore refreshes them over Wi-Fi before then (open it and tap
  **Refresh All** now and then, or let its background refresh do it).
- **3 apps.** A free account can have at most 3 such apps at once, SideStore
  itself one of them.
- **Developer Mode.** iOS asks for it the first time (Settings → Privacy &
  Security → Developer Mode, then restart).
- **New builds** replace the old one and keep its settings and login (the
  bundle id, `io.github.strawwaffle.glorp`, stays the same).

AltStore (https://altstore.io) works the same way with AltServer on a
computer.

## Notifications

SideStore's free signing has no push notifications (Apple's push service
needs the paid developer program), so every notification is a local one the
app posts itself (`notify/IosNotifications.kt`), with the same settings as on
Android (Settings → Notifications):

- **While chat is connected** (on screen, in picture in picture, or with a
  stream playing in the background): whispers and mentions notify as they
  arrive, and so do bigscreen's hosts and pile-ons and movie-night votes heard
  in chat. With a stream playing (AVPlayer) chat stays connected off screen,
  as on Android; otherwise iOS suspends the app soon after it leaves the
  screen and chat closes.
- **With Glorp closed**: the same background check as Android's
  (`notify/BackgroundCheck.kt`, shared), as a BGAppRefreshTask
  (`io.github.strawwaffle.glorp.check`, in Info.plist's
  `BGTaskSchedulerPermittedIdentifiers`, with the `fetch` background mode).
  "Look every" is only the soonest Glorp asks for: iOS decides when it runs,
  from how often the app is used, often hours apart; never once the app is
  swiped away in the app switcher, nor with Background App Refresh off. Each
  look is one small request per kind turned on and nothing runs between looks.
- **Movie nights**: votes are listened for (the server's quiet socket) only
  while Glorp runs, on screen or playing a stream; there's no foreground
  service. A background check that finds a night on posts "Movie night is on"
  once; tapping it opens Glorp, which then listens. Reminders before booked
  sessions are booked with iOS ahead of time, so they come on time.
- Tapping a notification opens what Android opens (the stream, the
  whisper, the chat around a mention); a vote opens dinkdonk.mov. A reminder
  or "Movie night is on" (Android's "Listen for votes" button) opens Glorp,
  which then listens.
  With Glorp on screen a notification still shows as a banner, as Android's
  does. Sound and banners are set in iOS's settings for Glorp (one set for
  every kind; iOS has no channels).
- `iosApp/`'s `AppDelegate` calls `IosNotifications.launch()` in
  `didFinishLaunching`: iOS refuses a background task's handler registered
  later, and a tap that launched the app goes to the delegate set by then.

## Update checks

Once a day (Settings → Updates, "Check for updates") the app reads the
SideStore source, https://strawwaffle.dev/dl/glorp-ios/source.json
(`update/SideStoreSource.kt`), and offers a build whose number is higher than
its own CFBundleVersion at the top of the menu. Tapping it opens SideStore
(`sidestore://`, the URL scheme in SideStore's own Info.plist), where the
update is under My Apps; only SideStore can sign the new build. Without
SideStore (AltStore) it says to update there by hand. Nothing is counted: the
API's `/latest` and `/stats` know only `android` and `userscript`, so the
check sends no count and the note on counting doesn't show; the source is a
plain download. There are no test versions to switch to.

## Reporting a problem

In Glorp: **Menu → Report a problem**. Say what happened, keep "Include the
app's recent log" on, and press **Send to Glorp**. You get a code like
`GLORP-7Q4KX2`. Whisper that code to **StrawWaffle** in destiny.gg chat if
you'd like a reply. The report has the version, the iPhone model and iOS
version, the app's recent log (no messages, names or logins) and the last
crash, if there was one; nothing else.

If Glorp's server can't be reached, the same screen can open a GitHub issue
or copy the report so you can send it another way.

## For developers

- `iosApp/` is the Xcode project: a SwiftUI app (`iOSApp.swift`) hosting the
  Compose `MainViewController()` from `shared/src/iosMain` in `ComposeHost`,
  which tells Kotlin when the window starts and ends a turn (`ScreenTurns`):
  the keyboard's room comes from UIKit's keyboard notifications
  (`IosKeyboard`, `ui/Keyboard.ios.kt`), not Compose's keyboard inset, which
  stayed up after a turn, and a turn with no word from the keyboard takes it
  away. It also hides the
  status bar and the home indicator and allows only landscape while the video
  has the whole screen (`SystemChrome`, `ui/Fullscreen.ios.kt`). Its build
  phase runs `./gradlew :shared:embedAndSignAppleFrameworkForXcode`, which
  builds the static `Shared` framework and copies Compose's resources. The
  bundle id, name and version are in `iosApp/Configuration/Config.xcconfig`;
  set `TEAM_ID` there to run it on a phone from Xcode.
- Sideways, iOS reports the same safe area on both sides; Glorp keeps the
  whole of it only on the Dynamic Island's side and 20 pt (the rounded
  corners) on the other (`ui/Insets.ios.kt`, from the window scene's
  interface orientation, read again after each turn). The bar's and the
  message box's backgrounds go on to the screen's edges and bottom
  (`SidewaysLayout`, the same on Android). The video goes on to the screen's
  edge on its side, under the Dynamic Island when it's there, and its
  picture sits against that edge (`LocalVideoAlign`), so turning the phone
  the other way round doesn't move it (a tester's own app does the same);
  chat and the bar's buttons keep clear of the island. An iPad's sides keep off nothing,
  upright or sideways: iPadOS reports 20 pt there with no cutout to keep off
  (a tester's iPad mini 5, full screen). The window's size and the safe area
  UIKit reports go to the app log at start and after each turn (`screen:`).
- Emotes and badges that play by themselves (GIF, animated PNG, WebP) and
  AVIF go through ImageIO (`ui/ImageIoDecoder.kt`; Coil has no animated
  decoder on iOS): every frame decoded whole, played on one shared clock
  (`FrameTicker`) that runs only while one is drawn, delays of 10 ms or
  less counted as 100 ms and the file's loop count kept, as browsers do.
  At most 8 MB of frames a picture, else its first frame. Pictures under
  messages still show their first frame.
- The lock screen, Control Center and a car show what the native player plays
  (`ui/NowPlayingCenter.ios.kt`, from `NowPlaying` in shared code: the
  stream's title and channel, or DGG Radio's track while a station's channel
  plays), with play, pause, and next and previous stepping through the bar's
  "What chat is watching" list. With the app off screen, next and previous
  swap the stream in the same AVPlayer (`playInBackground`), skipping ones
  only a web player can play.
- Glorp sync's "Allow" opens in the same kind of web view as the chat
  sign-in (`SyncSignIn` in `ui/SiteLogin.kt`), the same on Android, with the
  chat login put in for the site so it opens signed in; it closes once the
  server has the sign-in. The sign-in screen can carry straight on to it
  ("Also connect Glorp sync", off until switched on).
- iOS has no Back: every screen from the menu has a back row on top
  (`ScreenWithBack`, `ui/BackBar.kt`; inside a page it goes to that page's
  parent, `BackTo`), and the swipe in from the left edge goes back too
  (`OnBack` is Compose's `BackHandler`), but not from chat itself. A screen
  goes back to where it was opened from: "‹ Chat" from chat (the bar's
  envelope, a whisper banner, a link), "‹ Menu" from the menu (`Nav` in
  `GlorpApp.kt`). The envelope closes Whispers when they're open. The menu
  has a "‹ Chat" row too, and Back (Android's, the iOS swipe) on the menu
  closes it to chat; Back on chat leaves the app on Android.
- Mentions' sound (`notify/Chime.ios.kt`): the chime's samples as a WAV in the
  temporary folder, played as a system sound, so it mixes with the stream and
  keeps quiet on silent. Video links: .mp4 and Imgur play in AVPlayer; .webm
  links get no tile (AVPlayer can't play WebM). DGG Radio's Listen plays each
  track in AVPlayer through the Grayjay plugins, sound only: SoundCloud's as
  HLS (AAC), YouTube's as its AAC file (`audio/mp4`, itag 140; never Opus in
  WebM, which AVPlayer can't play), with the track's artwork in the player
  and on the lock screen. It plays on with the app left, whatever "sound in
  the background" says, and the next track is swapped into the same player
  off screen. There's no "sound only" setting: without DASH a YouTube track
  can't have its picture. A track with no AAC file plays the station's page
  in the web player instead.
- Picture uploads (`upload/PhotoPicker.ios.kt`, `IosPictures`): the picture
  button opens the system's photo picker (PHPicker: pictures only, one at a
  time, no photo library permission, since it runs outside the app), shown
  over whatever is on top of the window. It hands back the file as kept
  (`preferredAssetRepresentationMode` current): JPEG, PNG, GIF and WebP go to
  the common code as they are; HEIC (the camera's) and other kinds are made a
  JPEG, or PNG with transparency, by `convertPicture`. Decoding is ImageIO's,
  downsampled while decoding to at most 16 MP, as on Android; turning a
  picture upright by its EXIF and the recent uploads' thumbnails are drawn
  with UIKit (`upload/PictureCodec.ios.kt`). The common code then strips
  every picture as on Android. Not in the share sheet: that needs a share
  extension (a second target with an app group), so the "Upload pictures
  shared to Glorp" setting isn't shown on iOS (`PicturePlatform.canShare`).
  ControlC's nudity check (`upload/NudityCheck.ios.kt`) runs Android's page
  and model (androidApp's `assets/controlc`, bundled as the app's `controlc`
  folder by a folder reference in the Xcode project) in a WKWebView made for
  each check, served from the app's own `glorp-scan://` scheme; a GIF needs
  WebKit's ImageDecoder, and without it the check refuses. ControlC itself
  is still closed to Glorp (`ControlC.OPEN`), on every platform.
- The plugins (`grayjay/`) run on iOS as on Android: FUTO's YouTube and
  SoundCloud plugins, downloaded at run time and checked against their
  signatures (SHA512withRSA with Security.framework, `Signature.ios.kt`; the
  X.509 key is read as DER into the PKCS#1 key `SecKeyCreateWithData` takes,
  `SpkiDer.kt`, `:grayjay:iosSimulatorArm64Test` checks it with a key of our
  own). QuickJS runs on a thread with a 16 MB stack (`video/JsThread.ios.kt`):
  iOS gives other threads 512 KB, too little for the plugins. The engine
  (about 50 MB) is loaded on the first lookup and let go after 3 idle minutes,
  or at once on iOS's memory warning.
- Upright, the message box's background goes on under the home indicator;
  its content stays above it.
- iOS code: `shared/src/iosMain` (`MainViewController.kt`; `diag/` for the
  device, version and crash file; `net/` for the Darwin HTTP client, whose
  requests name Glorp in the User-Agent; `ui/` for the players, full screen,
  sign-in). On Windows, `:shared:testAndroidHostTest` compiles the iOS
  metadata, which catches most mistakes; only a Mac links it.
- **Builds run on Codemagic** (`codemagic.yaml`, workflow `ios`, app
  `6b193ac212baf1cf16bbfa1d`, a Mac mini M2 with Xcode 26.6 and JDK 21),
  from the public GitLab mirror (https://gitlab.com/StrawWaffle/glorp), so
  push to `origin` first. Only by hand: `scripts/ios-build.sh` starts a build of
  `main` (`scripts/ios-build.sh [--no-publish] [branch]`; it reads the API
  token from `~/.secrets/glorp/codemagic_api_token`) and prints its address.
  The free plan has 500 Mac minutes a month and one build at a time, so
  don't loop reruns. One build: the unsigned .ipa (Release, `iphoneos`, packed
  as `Payload/Glorp.app` the way SideStore takes it), the shared tests on the
  simulator (`:shared:iosSimulatorArm64Test`), the app on a simulator with a
  screenshot, a crash test (`GLORP_CRASH_TEST`) and the check that the next
  start offers it, then publishing. The sideways tap test (idb) is only in
  the GitHub workflow. The version comes from `glorp.version`, the build
  number is 100 + Codemagic's build number (past GitHub's run numbers, so
  SideStore sees an update); the app reports itself as `<version>-b<build>`,
  app `ios`. Gradle's and Kotlin/Native's downloads are cached between builds.
- **Publishing** (`scripts/ios-publish.sh`, the last step, skipped with
  `--no-publish`): `put`s `Glorp-<version>-b<build>.ipa`, writes `source.json`
  (`scripts/ios-source.py`), lists the newest 2 builds in `releases.json`,
  checks the served .ipa's SHA-256 and `prune`s the rest. The upload key is
  Codemagic's secure group `glorp_ios_upload` (`GLORP_IOS_DEPLOY_KEY_B64`,
  and the server's host key in `GLORP_IOS_KNOWN_HOSTS`); it can only use the
  `glorp-ios` folder. A build that fails a test publishes nothing.
- The GitHub workflow (`.github/workflows/ios.yml`) is unused while GitHub
  hides the account. It runs on `main` for pushes that change `iosApp/`,
  `shared/src/iosMain/` or the workflow itself, and by hand (Actions → iOS →
  Run workflow), with the build number from the run number. Its **publish**
  option replaced the `ios-latest` pre-release on GitHub with `Glorp.ipa` and
  `source.json`.
- Two jobs there, because of GitHub's runners. The .ipa cross-compiles on an Intel
  Mac (`macos-15-intel`). The simulator job needs an arm64 Mac (Compose has
  no Intel simulator target): it runs the shared tests on the simulator
  (`:shared:iosSimulatorArm64Test`), launches the app and screenshots it,
  makes it crash once (`GLORP_CRASH_TEST`) and checks the crash is offered on
  the next start, then starts it upright, turns it sideways
  (`GLORP_TEST_LANDSCAPE`) and taps the bar under the video with idb (the
  0.1.70 landscape crash). Screenshots and logs are an artifact, kept 14
  days. arm64 runners have mostly not been available (jobs cancelled after
  waiting, 30 Nov and 4 Dec; `macos-14` is retired): pick another runner in
  the run's `simulator_runner` input, but don't loop reruns.
