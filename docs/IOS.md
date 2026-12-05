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
Kick and Twitch (HLS) and MP4 in AVPlayer, with full screen, picture in
picture and sound in the background; everything else, YouTube included, in
the platform's web player (WKWebView). Not yet: notifications, picture
uploads, update checks inside the app (SideStore does that), YouTube through
the Grayjay plugin (iOS doesn't check plugin signatures yet, so none is
fetched).

A crash in Glorp's Kotlin code, or an Objective-C exception nothing catches,
is saved and offered for a report on the next start. A crash deeper down
(a signal, Swift's own traps) isn't, so if the app closes and nothing is
offered, say what you did.

## Getting it

### With SideStore or AltStore (the usual way)

Test builds are published by hand to the rolling pre-release `ios-latest`:
`Glorp.ipa` and a SideStore/AltStore source. Add the source once, in
SideStore under **Sources → +**:

    https://github.com/StrawWaffle/glorp/releases/download/ios-latest/source.json

then install Glorp from it. A newer test build shows up in SideStore as an
update (the source lists the newest only; it's newer when the version or the
build number is). `ios-latest` is replaced on each publish, so the address
never changes. It's a pre-release without an APK, so Android's update check
never takes it.

### A build from Actions

Every run of the workflow also keeps its .ipa as an artifact:

1. Open https://github.com/StrawWaffle/glorp/actions/workflows/ios.yml and
   pick a green run.
2. Under **Artifacts**, download `Glorp-<version>-b<run>-unsigned-ipa` (you
   need to be signed in to GitHub). It's a zip holding
   `Glorp-<version>-unsigned.ipa`.
3. Get it onto the phone (AirDrop, iCloud Drive, or Safari and Files) and
   in SideStore: **My Apps → +** → pick it.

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
  links get no tile (AVPlayer can't play WebM). DGG Radio has no Listen yet:
  its tracks play through the Grayjay plugins, which iOS doesn't run.
- Upright, the message box's background goes on under the home indicator;
  its content stays above it.
- iOS code: `shared/src/iosMain` (`MainViewController.kt`; `diag/` for the
  device, version and crash file; `net/` for the Darwin HTTP client, whose
  requests name Glorp in the User-Agent; `ui/` for the players, full screen,
  sign-in). On Windows, `:shared:testAndroidHostTest` compiles the iOS
  metadata, which catches most mistakes; only a Mac links it.
- The workflow (`.github/workflows/ios.yml`) runs on `main` for pushes that
  change `iosApp/`, `shared/src/iosMain/` or the workflow itself, and by hand
  (Actions → iOS → Run workflow, on any branch). It sets the version from
  `glorp.version` and the build number from the run number; the app reports
  itself as `<version>-b<run>`, app `ios`.
- **Publishing** a test build: run it by hand with **publish** ticked. The
  `publish` job replaces the `ios-latest` pre-release with the new
  `Glorp.ipa` and `source.json` (`scripts/ios-source.py`). Nothing else
  publishes; pushes only build.
- Two jobs, because of GitHub's runners. The .ipa cross-compiles on an Intel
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
