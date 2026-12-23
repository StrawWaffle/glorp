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
   one, is left out of the summary. Only decoders of a live process count:
   the list keeps one from a player force-stopped mid-stream (on the Beam a
   dead Chrome's decoder failed two home-screen steps, 22 Dec 2026).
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
  Unplugging its charger and plugging it in again started it charging;
  so did switching the charger off for 15 s and on (before session 7). So
  `run.sh` counts a device with a charge counter as full only at
  `FULL_COUNTER` (4300), and if it stops charging short of that for 3
  minutes, it switches the charger off and on.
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
   before each session, and the runner at the start of every visit. The
   Beam has auto-rotate on by default: it ran session 5 (21-22 Dec 2026) in
   portrait after it was handled, where every page and app lays out
   differently. And in session 7, locked, its lock came back as portrait at a
   home-screen visit, cause unknown. Its home screen stays portrait even
   when locked; apps turn.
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

While it charges between sessions, `run.sh` handles the Beam stopping short
of full (above); the log says when it cycled the switch. The tablet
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
- Player size: Glorp's player is bigger than Chrome's on bigscreen, some
  four times the area on the Beam and 1.6 times on the tablet. The size run
  (below) found that this explains little of the difference.

## The player-size run

`size.conf` runs each app at its own player size and at the other's, on
Twitch and Rumble, 9 visits of 2 steps per session (results in
`results-size/`):

- `glorp-small-*`: Glorp with chat so wide its player is Chrome's size. Dev
  builds take `--es chat-width <dp|default>` and `--es chat-over 1|0` (chat
  over the video or beside it, beside being the default); the runner passes
  both on every Glorp launch, so a setting left on the device doesn't carry.
- `chrome-big-*`: Chrome's player made Glorp's size by `chrome.mjs big WxH`
  (fixed at the left, over the page; its parents lifted so the header and
  chat don't cover it).

Sizes, measured on the devices (screen px): Beam, Glorp 1344x765, made
small 576x324, Chrome 585x330, made big 1344x756; tablet, Glorp 1290x735,
made small 1011x570, Chrome 1010x568, made big 1290x726. On the Beam chat
can take at most 70 % of the screen, which is what leaves 576 px.

22-23 Dec 2026, four sessions, 4 steady steps each (the Beam's home screen
3), medians:

| scenario | tablet mW | Beam %/h |
|---|---|---|
| home screen | 2091 | 5.7 |
| Glorp, Twitch | 2769 | 10.4 |
| Glorp made small, Twitch | 2737 | 11.1 |
| Chrome, Twitch | 3163 | 10.0 |
| Chrome made big, Twitch | 3225 | 11.1 |
| Glorp, Rumble | 2651 | 10.8 |
| Glorp made small, Rumble | 2619 | 11.0 |
| Chrome, Rumble | 3403 | 10.3 |
| Chrome made big, Rumble | 3164 | 10.1 |

- Tablet: size changes little. Glorp small drew 30 mW less than Glorp at its
  own size; Chrome big 60 mW more on Twitch and 240 less on Rumble (noise
  at this count). At the same size Glorp drew 400-800 mW less than Chrome:
  Glorp small against Chrome, 13-23 % less; Glorp against Chrome big, 14-16 %
  less.
- Beam: all eight stream scenarios lie within 1.2 %/h of each other, about
  their own spread (IQR around 1 %/h), and shrinking Glorp's player didn't
  lower it. With chat beside the video (the default; the main run's Beam had
  chat over it), Glorp came out 0.5 %/h above Chrome on both streams, half
  the main run's gap. Percent steps can't separate the two apps there.
- So picture size doesn't explain the Beam's result; the Beam's timing is
  too coarse to tell Glorp and Chrome apart with a stream, and the tablet,
  which measures power, shows Glorp cheaper at either size.
- The tablet's %/h here run higher than in the main run (its home screen
  12.4 against 10.0), though its mW are about the same: 18 steps from full
  cover only 99-82 %, and the percent scale isn't even. Compare %/h within
  a run.

## Earlier results

- 21-22 Dec 2026, seven sessions, Glorp 0.1.84 (dev build, real site),
  Chrome 138 on the tablet (sideloaded) and on the Beam; streams as in the
  table above. Medians of the steady steps (`results/summary.md`):

  | scenario | tablet Glorp | tablet Chrome | Beam Glorp | Beam Chrome |
  |---|---|---|---|---|
  | home screen | 2021 mW | | 5.3 %/h | |
  | chat only | 2266 mW | 2619 mW | 6.6 %/h | 7.6 %/h |
  | Kick | 2759 | 3062 | 10.7 | 10.7 |
  | YouTube | 2632 | 3070 | 11.2 | 9.7 (4 steps) |
  | Twitch | 2749 | 3118 | 11.0 | 9.9 |
  | Rumble | 2529 | 3229 | 10.8 | 9.3 (4 steps) |

  Tablet: 7 steps each; Glorp drew 10-22 % less than Chrome in every
  scenario. Over the home screen, Glorp's extra was 41 % of Chrome's for
  chat only (245 against 598 mW) and 42-71 % with a stream (Rumble lowest,
  Kick highest). Beam (landscape, 6 steps unless said): Glorp lower for chat
  only, equal on Kick, 1.1-1.5 %/h higher on YouTube, Twitch and Rumble; the
  spreads (IQR) overlap for YouTube and Twitch, not for Rumble. Its portrait
  steps (session 5, part of 7) are reported apart. The Beam's Glorp had
  "chat over the video" on (not the default) throughout this run; the
  picture is the same size either way (1368x774 against 1344x765). The tablet's numbers are
  the firmer: it measures power, and percent steps on the Beam are coarse.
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
