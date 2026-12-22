# Battery tests (Android)

How to measure Glorp's battery use against destiny.gg in Chrome, so that runs
months apart can be compared. The scripts are in `scripts/battery/`.

## What is compared

Each **scenario** is one thing on screen, screen on, nothing else running:

| scenario | what runs |
|---|---|
| `base` | the home screen: the cost of the screen and the device alone |
| `glorp-chat` | Glorp, chat only (no stream picked; it shows the Play button) |
| `chrome-chat` | Chrome on `destiny.gg/embed/chat` |
| `glorp-kick`, `-yt`, `-twitch`, `-rumble` | Glorp playing that stream above chat (`--es embed`) |
| `chrome-kick`, `-yt`, `-twitch`, `-rumble` | Chrome on `destiny.gg/bigscreen#<platform>/<id>` |

Every platform gets its own pair, because the players differ: Glorp plays
Kick, Twitch, YouTube, Rumble and AngelThump in its own native player
(ExoPlayer), while Chrome plays each site's own embedded player.

The streams are 24/7 ones, the same for both apps, so a session never
depends on someone being live. Chosen 21 Dec 2026 (in `battery.conf.example`):

| platform | stream | why |
|---|---|---|
| YouTube | `4t4AQ15yj1M`, Lofi Girl's "lofi hip hop radio" | the steadiest 24/7 stream there is; also used in Nov |
| Twitch | `lofigirl` | the same Lofi Girl stream, so YouTube and Twitch show the same picture |
| Kick | `rewardstation`, "24H REWARD STATION" | Kick's live list had no music stream; this one ran unbroken since 18 Dec. Game footage, so more motion than lofi |
| Rumble | `v33aw1a`, RT News "Livestream 24/7" | Rumble's live list is mostly news; this one has run for years. Bigscreen takes Rumble's embed id, not the page's (`rumble.com/api/Media/oembed.json?url=<page>` gives it) |

When one ends, find another: Twitch's GQL `searchStreams` and Kick's
`/stream/livestreams/en` list live streams by title ("24/7", "lofi");
`run.sh streams` checks that each plays before a session.

## The method, and why

1. **A step is one percent.** Android reports battery in whole percent, so
   comparing levels before and after a fixed time is too coarse. Instead the
   runner works from the moments the level drops: each step is the time one
   percent took. Its rate is `3600 / seconds` percent per hour. On these
   devices one percent takes roughly 4 to 6 minutes.
2. **A visit is two steps; the second counts.** A scenario starts its app at
   a drop and keeps it for two drops. The first step ("warm") holds the app's
   start-up (Glorp's YouTube takes 60-90 s to start on the tablet) and the
   battery reading catching up with the scenario before; the second
   ("steady") is what the summary uses. Warm steps are kept and shown too.
3. **Scenarios take turns.** Visits go through the scenarios in order, so all
   of them see the same stretch of chat and the same time of day, instead of
   one scenario getting a quiet morning and another a live show.
4. **The same band of charge every time.** Each session charges both devices
   to full, rests, switches the charger off, and waits for the first drop
   (100 to 99) before step 0. It measures 22 steps (99 down to 77, one visit
   to each of the 11 scenarios), then charges again. Percent isn't equally
   wide across the whole battery, so staying in one band keeps steps
   comparable.
5. **The order turns between sessions.** Session n starts the list at
   scenario n and runs it backwards on odd sessions, so every scenario lands
   at different levels and after different neighbours. The two devices start
   at different places in the list too.
6. **Chat activity is recorded.** How busy chat is changes the cost of both
   apps. Afterwards each step is matched with the number of messages
   destiny.gg chat had during it, from our own archive (dgg-archive's
   `/chat/dvr` at `homeserver:8791`, the same counts as vyneer's log, checked
   21 Dec 2026), or from vyneer's `https://vyneer.me/tools/logs?from=&to=`
   when the archive's hot store hasn't caught up yet (it runs ~40 min behind).
7. **The device runs itself.** The runner (`device.sh`) runs on the device
   from `adb shell`, so the host's adb traffic stays small and the same for
   every scenario (on the tablet it's Wi-Fi). The host switches the charger,
   asks each device every 10 s whether a player needs pressing (one small
   `adb shell`), and every 5 minutes whether it's done.
8. **Chrome's YouTube and Rumble players are pressed, as a viewer would.**
   Bigscreen's addresses for those two don't ask for autoplay, so Chrome
   shows a Play button (Kick and Twitch start by themselves, muted). The
   runner leaves a `click` file; the host presses the middle of the player
   through Chrome's DevTools socket (`chrome.mjs play`), taking the spot from
   the page's own layout, and only if the player is what's on top there.
   Never by screen coordinates: on the tablet a blind tap opened X's login.
   It waits until the player stops moving (bigscreen shifts it when chat's
   list of streams loads), presses once, and logs what the frame's `<video>`
   reads; it never presses twice, since a second press on a playing player
   opens the stream's own site, and Rumble's playing video reads as paused.
   It doesn't press a player under 150 CSS px wide: Chrome on the Beam
   switches between two toolbar layouts from one start to the next, and with
   the bottom bar bigscreen's player is 112x63, where YouTube's embed is only
   a link to youtube.com. Such a step fails its check and is left out (both
   Beam chrome-yt steps of session 2, 21 Dec 2026). What sets the layout is the number
   of open tabs: the bottom bar until about five are open, the top bar from
   then on. So the clean-up between sessions keeps four tabs (`chrome.mjs
   tidy`), and the first visit opens the fifth. It presses in the bigscreen
   tab that's on screen (the kept tabs are old bigscreen tabs too), and it
   needs only the player's middle on screen: the page can sit scrolled with
   the player's top under Chrome's toolbar.
9. **Every step is checked.** 40 s into a step the runner counts the video
   decoders in use (`dumpsys media.resource_manager`; audio players don't show
   Chrome's muted ones, and Android 8 lists their history) and saves a
   screenshot. A stream scenario without a decoder, or a chat-only one with
   one, is left out of the summary.
10. **The tablet measures power directly.** Its `/sys/class/power_supply/battery`
   is readable from adb, so every second gives current and voltage. Its mean
   mW per step is a second, finer measure next to the percent timing, and
   shows whether a step's percent lagged behind the scenario before it.

## The devices

- **Galaxy Tab A 10.1** (SM-T585, Android 8.1, serial `<serial>`).
  Its charger is on the switch, so adb runs over Wi-Fi: once over USB,
  `adb -s <serial> tcpip 5555`, then `adb connect <its LAN address>:5555`.
  That is lost on reboot. Keep the address out of the repo (it goes in
  `battery.conf`, which isn't committed). Has current and voltage (sysfs);
  no charge counter.
- **XREAL Beam** (X4000, Android 14, serial `<serial>`). Two USB-C
  ports: its charger on one (on the switch), USB data to the PC on the other.
  The data port doesn't charge it (checked 21 Dec 2026). Only `dumpsys
  battery` is readable: level, voltage, temperature, charge counter. Its
  shown level holds at 100 % for the first 2-3 % after unplugging (40 min at
  100 in session 1, 21 Dec 2026), while the charge counter (mAh, in steps of
  43 = 1 % of its 4300 mAh) already falls; so on the Beam the runner takes
  its steps from the counter. (In Nov 2026 the counter didn't move.) The
  counter changes only every ~16 s, so a Beam step is good to about ±16 s
  (2-4 % of a step). Its draw is low: 6-13 min per percent, about 20 on the
  home screen, so a session takes ~4 hours on the Beam against ~2.3 on the
  tablet, which then waits. With the switch on it reports
  `AC powered` first and `USB powered` a few seconds later; both mean the
  charger, so the scripts take any "powered: true" as on the charger. Full
  on the charger, it reports status 4 (not charging) where the tablet says
  5 (full); the scripts take either. It can also stop charging short of
  full while it shows 100 %: before session 5 (21 Dec 2026) it sat at
  counter 4128 (96 %), status 4, only `USB powered` (the data port) and
  `Max charging current: 0`, with the switch on and the tablet charging.
  Unplugging its charger and plugging it in again started it charging.
  So before a session, check the Beam's counter is near 4300, not only
  its level.
- **The charger switch** powers both chargers, so both devices charge and
  discharge together. It's a webhook: POST `{"state":"on"}` or
  `{"state":"off"}` to the address in `~/.config/charger-switch/webhook-url`.
  The address works like a password: read it from the file when it's used,
  never print, log or commit it. It always answers 200 with nothing, so the
  scripts confirm every switch on the devices (within 16 s, one retry, then
  stop with the switch on). It usually switches within 3 s. Leave it on
  after every run.
- Use scrcpy's adb on port 5038 (see AGENTS.md, Building).

## Setup, once per device

1. Glorp: a **dev build pointed at the real site**, the same build on every
   device: `./gradlew :androidApp:assembleDev -Pglorp.devSite=https://www.destiny.gg`,
   then `adb install -r androidApp/build/outputs/apk/dev/androidApp-dev.apk`.
   A plain dev build talks to the test site, whose chat is nearly empty; a
   release build can't take `--es embed`. Write down the commit
   (`git describe --tags`).
2. In Glorp's settings, leave everything at its default; Player, "When
   Destiny is live or hosting" stays "Show it, I'll press play", so chat-only
   doesn't start a stream.
3. Chrome: get it through its first-run screens, don't sign in. Update it
   from the Play Store and note its version. Chrome 101 (the tablet's on
   21 Dec 2026) doesn't work for this: Kick's embed says "This embed seems to
   be misconfigured", and destiny.gg's sign-in dialog sits unseen over the
   page, so a press on the player lands on "Continue with X". `chrome.mjs
   play` refuses to press then.
   Google Play offers the tablet nothing past 101, though Chrome itself shows
   an update badge. Chrome 138 is the last release for Android 8 and 9 (139
   needs Android 10). On 21 Dec 2026 the tablet got 138.0.7204.179, the
   APKMirror variant "APK, armeabi-v7a, Android 8.0+, nodpi" (downloaded in a
   browser: its download page is behind a Cloudflare check). Before
   installing, `apksigner verify --print-certs` must show Google's
   certificate, SHA-256 `f0fd6c5b410f25cb25c3b53346c8972fae30f8ee7411df910480ad6b2d60db83`;
   `adb install -r` over the installed Chrome then also refuses any other
   signer.
   Chrome's DevTools socket (`chrome_devtools_remote`) needs only USB
   debugging; `run.sh` forwards it to local ports 9444, 9445 (9222 is often
   taken on the PC).
4. Nothing else: no other apps open, notifications quiet, battery saver off,
   auto-brightness off, both on the same Wi-Fi.
5. Copy `scripts/battery/battery.conf.example` to `battery.conf` and fill it in.
6. `scripts/battery/run.sh setup`: landscape with rotation locked,
   brightness fixed (manual, the same value on both), screen never times out,
   media volume 0, runner pushed. `run.sh session` locks landscape again
   before each session. The Beam has auto-rotate on by default: it ran
   session 5 (21-22 Dec 2026) in portrait after it was handled, where every
   page and app lays out differently. Its home screen stays portrait even when
   locked; apps turn.
7. `scripts/battery/run.sh streams`: each stream plays in Glorp on each device.

## Running

```bash
scripts/battery/run.sh status       # both reachable, levels
scripts/battery/run.sh streams      # the streams play
scripts/battery/run.sh charge off   # check the switch: both should stop charging
scripts/battery/run.sh charge on
scripts/battery/run.sh session 3    # three sessions in a row
scripts/battery/run.sh stop         # from another terminal, to end early
python scripts/battery/analyze.py   # steps.csv and summary.md in results/
```

A session takes about as long as 22 percent on the slower device (roughly
2 hours on the tablet) plus charging back from 77 percent. Leave the devices
alone while it runs: a touch or a notification is in the measurement. Each
session gives one steady step per scenario per device, so five sessions
(about half a day) give five.

Before each session, `run.sh streams`: a stream that ends mid-session fails
the playback check from then on.

While it charges between sessions, check now and then that both are taking
charge: the Beam once stopped at 96 % while showing 100 (above). The tablet
is on wireless adb; if the adb server restarts (another adb, the PC's tools
restarting), `run.sh` reconnects it before the next press. The runners on the
devices keep measuring without the PC either way; only the presses need it.

## Reading the results

- `results/steps.csv`: one row per step (scenario, warm or steady, level,
  seconds, %/h, the tablet's mA and mW, chat messages per minute,
  temperature, the check).
- `results/summary.md`: per device and scenario, over steady steps: the
  median %/h and its spread, the tablet's median mW, chat's median rate
  during those steps, and the warm steps' median for comparison. Steps in
  another orientation (read from each step's screenshot) get a table of
  their own.
- Look over the step screenshots (`results/<session>/<device>/stepN.png`)
  before trusting a session. They show live chat: don't commit them (they're
  ignored) or post them.
- Compare within one device. Brightness values aren't the same light on two
  screens, so the devices' numbers don't compare with each other.
- `glorp-x` minus `base` against `chrome-x` minus `base` is the app's own
  share; the screen is most of the total either way.
- Five steps or more per scenario per device before saying anything; the
  spread column says whether a difference is real.
- If one scenario's steps all fell in a busy stretch of chat, its chat/min
  will show it.

## Known differences between the two

- Chrome plays Kick's and Twitch's embeds muted (they autoplay only muted);
  YouTube and Rumble, pressed, play with sound. Glorp always plays with
  sound. Volume is 0 on the device throughout.
- Dev builds log the player's state once a second while a stream plays
  (`Playback.logLive`), a small cost releases don't have.
- Each visit starts its app cold (both apps are stopped between visits), so
  start-up is inside every warm step, for both.
- Chrome opens a new tab for each visit; the old ones stay unloaded in the
  background. `run.sh session` closes all but four before each session
  (fewer gives the Beam the small layout, above).
- Player size, on the Beam: in landscape Chrome's bigscreen gives the player
  194x109 CSS px above chat, where Glorp's player is larger. A bigger picture
  can cost more to draw, which may be why Glorp's streams came out a little
  higher there (below). Not measured yet.

## Earlier results

- 21-22 Dec 2026, five sessions, Glorp 0.1.84 (dev build, real site),
  Chrome 138 on the tablet (sideloaded) and on the Beam; streams as in the
  table above. Medians of the steady steps (`results/summary.md`):

  | scenario | tablet Glorp | tablet Chrome | Beam Glorp | Beam Chrome |
  |---|---|---|---|---|
  | home screen | 1962 mW | | 5.1 %/h | |
  | chat only | 2302 mW | 2588 mW | 6.3 %/h | 8.1 %/h |
  | Kick | 2759 | 3102 | 10.4 | 10.7 |
  | YouTube | 2609 | 2895 | 10.9 | 8.9 (2 steps) |
  | Twitch | 2749 | 3121 | 11.0 | 9.7 |
  | Rumble | 2522 | 3086 | 10.8 | 8.9 (3 steps) |

  Tablet: 5 steps each; Glorp drew 10-18 % less than Chrome in every
  scenario, and over the home screen about half Chrome's extra for chat only
  (340 against 626 mW) and 55-70 % of it with a stream. Beam (landscape,
  sessions 1-4, 4 steps unless said): Glorp lower for chat only, about equal
  on Kick, 1-2 %/h higher on YouTube, Twitch and Rumble, within the spread
  (IQR about 2 %/h). Its session 5 ran in portrait and is reported apart.
  Lost steps: the Beam's Chrome YouTube and Rumble presses failed in
  sessions 2, 3 and 5 (the small layout; in portrait, the page scrolled),
  all fixed since; Glorp's YouTube on the tablet takes 60-90 s to start, so
  its warm steps fail the 40 s check (its steady steps pass).

- 26 Nov 2026, Beam only, 0.1.53, alternating 12-35 min runs, CPU from
  `top`: Chrome 1.25 cores against Glorp 0.62 for chat, 1.49 against 0.92
  with a stream. Battery: chat only, Glorp lasted ~10-20 % longer per
  percent; with a stream about equal; the screen alone nearly as high. The
  raw data didn't survive (it was in a scratchpad); keep results in
  `scripts/battery/results/`.
