# Glorp on iPhone (early test builds)

The iPhone version lives on the `ios` branch. It is the same app as on
Android (the shared Kotlin and Compose code); only a thin iOS shell is new.
Glorp is an unofficial community app, not affiliated with destiny.gg or
Destiny.

What works so far: chat (reading, emotes, the menu, settings, which are kept
between launches), Menu → Report a problem, and signing in: the site's login
page opens inside the app, as on Android, and the login is kept in the
iPhone's Keychain. Not yet: video, picture uploads, update checks. A crash in Glorp's Kotlin code is saved and
offered for a report on the next start; a crash deeper down (in iOS itself or
Swift) isn't, so if the app closes and nothing is offered, say what you did.

## Getting the .ipa

There's no Mac involved: GitHub Actions builds it (`.github/workflows/ios.yml`)
on every push to `ios`, or by hand (Actions → iOS → Run workflow).

1. Open https://github.com/StrawWaffle/glorp/actions/workflows/ios.yml and
   pick the newest green run.
2. Under **Artifacts**, download `Glorp-<version>-b<run>-unsigned-ipa`
   (you need to be signed in to GitHub). It's a zip holding
   `Glorp-<version>-unsigned.ipa`; unzip it.

The .ipa is unsigned: an iPhone won't install it as it is. SideStore (or
AltStore) signs it with your own Apple ID when it installs it.

## Installing it with SideStore

SideStore installs apps with a free Apple ID; nothing is paid and no jailbreak
is needed. Its own guide is at https://docs.sidestore.io (the first setup
needs a computer once, to pair the phone). Then:

1. Get the .ipa onto the phone (AirDrop, iCloud Drive, or download the
   artifact in Safari and unzip it in Files).
2. In SideStore: **My Apps** → **+** → pick `Glorp-…-unsigned.ipa`.
3. The first time, iOS may ask you to trust the developer profile and to turn
   on Developer Mode (Settings → Privacy & Security → Developer Mode, then
   restart).

What a free Apple ID means:

- **7 days.** Apps signed with a free account stop opening after 7 days.
  SideStore refreshes them over Wi-Fi before then (open SideStore and tap
  **Refresh All** now and then, or let its background refresh do it).
- **3 apps.** A free account can have at most 3 sideloaded apps at once, and
  SideStore itself is one of them, so there's room for 2 more.
- **New builds**: install the newer .ipa the same way; it replaces the old
  one and keeps its settings (the bundle id, `io.github.strawwaffle.glorp`,
  stays the same).

AltStore (https://altstore.io) works the same way with AltServer on a
computer.

## Reporting a problem

In Glorp: **Menu → Report a problem**. Say what happened, keep "Include the app's
recent log" on, and press **Send to Glorp**. You get a code like `GLORP-7Q4KX2`.
Whisper that code to **StrawWaffle** in destiny.gg chat if you'd like a
reply. The report has the version,
the iPhone model and iOS version, the app's recent log (no messages, names or
logins) and the last crash, if there was one; nothing else.

If Glorp's server can't be reached, the same screen can open a GitHub issue or
copies the report so you can send it another way.

## For developers

- `iosApp/` is the Xcode project: a SwiftUI app (`iOSApp.swift`) hosting the
  Compose `MainViewController()` from `shared/src/iosMain`. Its build phase
  runs `./gradlew :shared:embedAndSignAppleFrameworkForXcode`, which builds
  the static `Shared` framework and copies Compose's resources. The bundle id,
  name and version are in `iosApp/Configuration/Config.xcconfig`; set
  `TEAM_ID` there to run it on a phone from Xcode.
- The workflow sets the version from `glorp.version` and the build number
  from the run number; the app reports itself as `<version>-b<run>`, app `ios`.
- iOS code: `shared/src/iosMain` (`MainViewController.kt`; `diag/` for the
  device, version and crash file; `net/` for the Darwin HTTP client, whose
  requests name Glorp in the User-Agent).
- The workflow also runs the shared tests on the simulator
  (`:shared:iosSimulatorArm64Test`), launches the app, screenshots it, makes
  it crash once (`GLORP_CRASH_TEST` in the launch environment) and checks the
  crash was saved and offered on the next start. Screenshots and logs are a
  separate artifact, kept 14 days.
