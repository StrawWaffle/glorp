# Project instructions

## Identity

- Published as **StrawWaffle**. Commit only with this repo's local
  `user.name`/`user.email`, and add no co-author or attribution lines; the
  hooks in `.git/hooks` reject them.
- Use only StrawWaffle's credentials for GitHub. Don't use the `gh` CLI here
  unless it is logged in as StrawWaffle.
- No links to, or mentions of, the owner's projects or accounts outside
  StrawWaffle. That includes where the palette came from. StrawWaffle's own
  projects (DGG Radio, strawwaffle.dev) may be named and linked.
- Glorp is an unofficial community app. Every place that describes it (README,
  About screen, release notes) says it is not affiliated with destiny.gg or
  Destiny. Don't use destiny.gg's logo, or emote art, in the icon or the UI
  chrome.

## Engineering

- Android first, built so an iOS app can follow: shared Kotlin Multiplatform
  code (`shared/`), with platform code behind small `expect`/`actual` seams.
  The iOS half can only be built on a Mac; keep `iosMain` compiling in
  principle and don't let Android-only APIs leak into `commonMain`.
- Memory and battery are features. Before adding anything that runs
  continuously, say what it costs:
  - chat keeps a fixed number of lines (`ChatLog`), nothing grows with time;
  - frames are applied in batches, so the list redraws a few times a second;
  - events the app doesn't use are skipped before their JSON is decoded;
  - one socket, held only while the app is on screen (later: or in PiP);
  - no polling where the server pushes.
- Grow in layers. Each change should leave a working app.
- Remove obsolete paths instead of keeping compatibility layers.
- Be gentle with destiny.gg: one chat connection, chat-gui's backoff on
  reconnect, a User-Agent that names the app.
- The chat server never answers websocket pings, so don't turn on OkHttp's
  `pingInterval` (it would call every healthy connection dead). `ChatSocket`
  sends the protocol's own `PING` event after 30 s of silence instead, and
  answers the server's `PING` events with `PONG` as chat-gui does.
- Dev builds (`debug`, package `…glorp.dev`) talk to destiny.gg's test site
  `https://www.omniliberal.dev`; release builds to `https://www.destiny.gg`.
  Try anything that writes (sending messages, settings) on the test site first.
  `-Pglorp.devSite=https://www.destiny.gg` points a dev build at the real site,
  for testing sign-in providers. Anything it writes then hits the real site, so
  use it with care. Only `https://` origins are accepted.
- The Glorp API service (`server/`, `compose.yaml`; `glorp.apiUrl` in
  `gradle.properties`) serves mentions and conversations (from StrawWaffle's
  chat archive, dgg-archive), movie-night votes, settings sync,
  the daily update check (`GET /latest`, GitHub's JSON (read only by app
  versions before 0.1.75) or the userscript's version, cached 15 minutes; with `count=1` it counts the version per UTC
  day, public at `GET /stats`) and problem reports (`POST /report`, a
  `GLORP-XXXXXX` code back, kept 90 days, read on HomeServer with
  `docker compose exec glorp-api /glorp-api reports list|show|delete`).
  Every build uses it for votes and sync (sync signs in with destiny.gg's
  OAuth even in dev builds); only releases use its mentions. It sits
  directly behind the Cloudflare tunnel: the caller is `CF-Connecting-IP`,
  used in memory for rate limits only, never stored or logged; nothing
  else that names a caller (no ID, no address) is kept. A push to `main`
  rebuilds and deploys it on HomeServer, so test `server/` first
  (server/README.md). Its OAuth app's ID and secret come from the stack's
  `.env`, never the repo.
- Settings sync (`chat/GlorpSync.kt`, the userscript's Sync section): Glorp's
  own settings as plain JSON on the API, tied to a destiny.gg account; each
  setting carries the time it changed and the newer wins. The device token is
  kept like the login (`KeystoreSecretStore`) and in the userscript's GM
  storage, never the page's. It runs only while Glorp is on screen: on start,
  a few seconds after a change and every 5 minutes.
  Every version shares one account's settings (dev builds, releases, the
  userscript), so a synced key keeps its meaning and format for good: a
  setting that needs a new shape gets a new key. Keys a version doesn't know
  are kept as they came, and values it can't read are ignored, so a newer
  build never loses settings to an older one.
- ControlC uploads (`upload/ControlC.kt`, the userscript's "ControlC" block) use
  the API of ControlC's desktop app (1.2.3), which has no public one. Best
  behaviour, always: every request sends `User-Agent: Glorp/<version>
  (unofficial ControlC client; +https://strawwaffle.dev/glorp)` and
  `X-Client: Glorp/<version>`, it pairs as `glorp`, requests go only on a tap
  and in the pairing poll while the connect screen is open, parts one at a
  time, and a 401, 403 or 429 stops it with no retry. The desktop app's
  nudity check (nsfwjs 2.4.2's quantized MobileNetV2; Porn + Hentai at 0.60
  or more refused) runs before every upload, and `scanChecksum` is made only
  from a picture that passed; never send one otherwise. The app bundles the
  model (`androidApp/src/main/assets/controlc`); the userscript fetches the
  same files, pinned by SHA-256. The check's code is the same text in both
  (`scripts/userscript-test/controlc.test.cjs` checks it, with the userscript's
  ControlC code; `nudity-check.cjs` runs the check in Chromium). Never test
  against controlc.com without the owner.
- The userscript's DGG Radio card is DGG Radio's own: `public/card/radio-card.js`
  in the dgg-radio repo (`DggRadioCard`, its `docs/player-card.md`), loaded with
  `@require` from `https://strawwaffle.dev/dgg-radio/card/v/<commit>.js` (a copy
  of the card at that commit that never changes; jsDelivr stopped serving new
  commits when GitHub hid the account) and pinned by its SHA-256. Changes to the
  card itself (its look, the Queue panel, controlling the station tab, its
  requests) go there and are tested there; Glorp then moves the pin to the new
  commit and hash (`radio.test.cjs` compares the hash and the copy with
  `../dgg-radio` at that commit). Push dgg-radio, with the copy, and check the
  address serves it before a userscript that pins a new commit is published. The card controls the station's tab by postMessage, never through a
  server (DGG Radio's `docs/listen-embed.md`, "Window mode"); it's started on the
  top page on bigscreen, so a reload of bigscreen keeps the tab's opener.
  Glorp's part (the "DGG Radio" block of the userscript): the card's requests
  through the manager (`radioCall`; these and Transcript's `lwodCall` are
  the only Glorp requests that send cookies),
  where it sits (`radioPlace`, dragged, kept as `state.local.radioPos`), the
  radio tower button that shows and hides it (just the tower, in bigscreen's
  bar above chat, `#chat-controls`, after Glorp's overlay button, else in chat's
  tools; its 16×16 and 10×10 pixel towers shown at 16 and 20 px), the station
  kept in this browser (`state.local.radioStation`; a switch starts the card
  again with `handOver()`, keeping the tab), the card's own prefs in this
  browser (`RADIO_PREFS`: the count split, the room's next track under the
  display, `radioNextLine`, on unless false and redrawn with
  `radio.ui.redraw()` when it changes, and the Queue's tab last picked), Glorp's
  log, and chat. Who's
  listening comes from the card (`radio.ui.listeners()`, DGG Radio's `GET
  /api/stations/:slug/listeners`): its `nicks` listen on the site, its
  `watching` watch the stream the station follows in chat; both are marked
  after their names and count as listening, with their own tooltip. Marks
  after names are one set lookup per new line, and every line again only when
  the list changes. Chat lines about the track (now playing, skipped and by
  whom, as the snapshot's `previous` says, your request) show only while the
  listener listens (the linked tab plays or is snoozed, the station's stream
  plays on bigscreen, or without either their name is on the list), and each
  kind can be turned off.
  The station's stream (its `streamChannel`, `kick/dggjams` for the main one;
  `radio.ui.stream()`) is kept as `state.local.radioStream` by chat's frame,
  for bigscreen's page: beside the main stream it plays with sound even with
  sound from the main stream only (`multiRadioLoud`, on unless turned off), as
  music under another stream. Chat's frame watches bigscreen's hash and
  `#stream-wrap` (`radioStreamOn`: the main stream, or a player of Glorp's
  beside it whose address doesn't mute it) and tells the card
  (`radio.ui.streamHere`): it counts the listener with the station (`POST
  presence`, as the app; destiny.gg chat reports only the main stream as
  watched, so one beside it wasn't counted), lights its lamp as STREAM, and
  offers to pause a radio tab playing too. The card's Stream button (on
  bigscreen) adds the stream beside the main one (`radioPlayStream`).
- The userscript runs at `document-start` only so that a few lines of page
  script (CSP allows inline) can read chat's frames: they wrap
  `MessageEvent.prototype.data`'s getter, handle each chat frame once as
  chat-gui reads it (MSG, JOIN, NAMES, UPDATEUSER) and hand
  `[nick, "platform/id"]` pairs to the userscript as JSON text in a
  `glorp-watching` CustomEvent on the document, with a MSG's words that have a dot inside
  (`dotted`, for the links "!mutelinks repeat" mutes) and no other message text. The event says
  whether the frame was a MSG (`said`), so `chatNames` keeps each name as
  written and when it last wrote: the name suggestions in Mentions, Log
  search and Conversation (`suggestNames`, chat-gui's own can't be reached)
  put recent writers first. Not the
  WebSocket constructor: Violentmonkey can start the script after chat has
  connected. Each step marks `<html data-glorp-ws>` (hooked, frames) and
  Glorp's log says what was heard 30 s in. Each chat line gets its sender's
  stream as `data-glorp-on`; everything else waits for DOMContentLoaded.
  Per-stream rules (`streamRules`, synced: `hide`, `only`, `highlight:#hex`)
  are CSS on that attribute, set from the "…" Glorp adds to each stream in
  bigscreen's embed list (top page, `a.embed-link[data-platform][data-id]`).
  Chat names YouTube watchers by video id, so a YouTube rule stays
  `youtube/<video>` (the app reads that shape) and keeps the channel's name as
  the list shows it (`.embed-link__text`, the site's `metadata.displayName`,
  YouTube's channel name) in `state.local.ytRuleNames`; once the channel's new
  video is listed and the old one isn't, the rule moves to it
  (`carryYoutubeRules`, `youtube-rules.test.cjs`).
  The same page script also reads bigscreen's live socket (`wss://live.<host>`):
  `dggApi:streamInfo` (the platforms Destiny is live on) and `dggApi:hosting`
  only, as a `glorp-live` event. "Bigscreen's stream" uses it, on the top page
  only: "Destiny on Kick" (`state.local.preferKick`) writes `kick` into the
  site's localStorage `savedPlatform` (its default is YouTube), and streams that
  open by themselves (`state.local.autoOpen`: `platform/id`, or `youtube~name`
  matched by the list's shown name) are opened by setting the hash and closed
  with the site's `#close-embed-btn`, while Destiny isn't live and no embed was
  picked. Both are this browser's only, not synced.
- Several streams at once on bigscreen (the userscript's "Several streams at
  once" block, top page only, this browser only): "Watch alongside" in a
  stream's ⋯ menu plays it in a player of Glorp's own in `#stream-wrap` beside
  the site's `#embed`, its address made as bigscreen's own `getEmbedUrl` makes
  it (`multiUrl`; Twitch's parents from `.streams-metadata`). Up to 3 beside
  the main one (`state.local.multiEmbeds`, which may also hold the main stream,
  so it goes back beside when another is picked), kept across reloads, taken
  out (not hidden) while the page is stacked. Layouts `strip`, `grid`, `float`
  (`multiLayout`) are CSS on `#stream-wrap`; a player is never moved in the
  page once made (that reloads it), only made again when its address changes.
  Sound (`multiSound`): `one`, the others muted by their address (Twitch,
  Kick, YouTube, Vimeo, Linkers: its embed starts muted, `muted=0` asks for
  sound); one whose player can't be told to start muted
  (Rumble, AngelThump) waits without a player until "Load it anyway"
  (`multiLoud`); or `all`. A player's speaker, or a pick in bigscreen's list
  while others are beside, makes it the main stream by the hash, and the old
  main takes its place (`multiMainChanges`; the main stream is read from the
  hash, else from the site's player address, `multiKeyOf`). Floating players
  are fixed to the window and go anywhere in it, over the docked chat too, as
  the radio card does (`multiPos` as shares of the window's room, and
  `multiOpacity`); bigscreen's `#stream-panel` has `contain: layout`, which
  holds fixed children inside it and under chat, so it's set to `none` while
  any float. `#stream-wrap` (z-index 2) stops being a layer of its own then,
  or the strip of open streams at the top of chat (`#chat-panel-embeds`, a
  flex item at z-index 6) would cover them; what's in it keeps its order
  (the main player 3, its controls 3 after it), and the floating players go
  to 7-9 (`multiRaise`, the one touched last on top), under chat lying over
  the stream (20) and bigscreen's dialogs (50 and up). The site's
  `.navbar-root` is inside `<header>`, its own layer at 1, so it's under
  them anyway. The page's z-indexes were read live; a flex item's z-index
  counts without a position, so look at every element, not only positioned
  ones. In `multi-check.cjs` the stand-in's
  floating-chat rules apply only while chat floats, so chat is docked in the
  other checks. Buttons after the overlay button in
  `#chat-controls`: the layout, floating chat, and a slider for the background
  behind chat (`overlayShade`).
- Places in the strip, side and grid layouts: each player, bigscreen's `#embed` too, has a
  `--glorp-area` (`multiPlaces`), so dragging one by its bar onto another swaps them
  (`multiOrder`, this browser) without loading either again. `multiGrid` picks the grid's
  columns for the biggest pictures and puts the first of three across the top; its lines
  size columns and rows (`state.local.multiGrid`, dropped when the number of players changes).
- Glorp in the stream players (the userscript's "Stream players" blocks): it
  also matches `player.kick.com` and `player.angelthump.com`, the frames
  bigscreen plays Kick and AngelThump in, and there returns early after
  putting page script in (the players' objects aren't reachable from the
  userscript's world; neither page had a CSP on 15 Dec). And Linkers' embed,
  `linkers.ooo/streaming/embed/player/*` (`playerLinkers`): its CSP lets in
  no script or `<style>` but its own, so the page part runs in the
  userscript's world and styles through a constructed stylesheet
  (`adoptedStyleSheets`), and Glorp plays the stream itself with hls.js 1.7.4
  (`@require` of `pages/userscript/vendor/hls-1.7.4.js`, pinned by SHA-256,
  wrapped so other pages only parse it; `glorpHls()`). Glorp's listener
  stops the embed's `linkers:streaming-channel` event, so Linkers' player
  never starts, and asks Linkers' bootstrap every 10 s for the stream
  (`channel.playback.url`, live or not; the same address whatever its query,
  and two answers in a row before it stops) and the title and viewers; its video
  (`#glorp-linkers-video`) goes in `#player-mount`, muted unless the address
  has `muted=0`, playing unless `autoplay=0`, as Linkers' embed does. AngelThump
  and Linkers share one block (`hlsSite(kind)`): the timeline, saving while
  paused, pictures and menus below are both's; AngelThump alone has the
  server pick and Edge Picker. Linkers' pieces are 4 to 5 s MPEG-TS (no start
  piece, so no `EXT-X-MAP` in the merged playlist) and come unevenly, so it
  aims no closer to live than three of them, as Linkers' own player
  (`liveSyncDurationCount`). Its playlists have no PROGRAM-DATE-TIME (25 Dec):
  Glorp's loader puts one on each piece, counted by piece number
  (`hlsDated`), and writes full addresses (`hlsFull`), which the merged
  playlist has too: hls.js stops with "media sequence mismatch" when they
  change. Its page lets in `data:` pictures, not `blob:` (`pictureUrl`).
  Firefox (Violentmonkey; Tampermonkey runs it differently) lets a userscript
  read but not change the page's objects, and what a worker or IndexedDB gives
  back is the page's: hls.js runs without its worker there and saved pieces are
  copied through a `Response`. Run `firefox-check.cjs` with both managers
  after changing this player; the Chrome checks see none of it. `players-check.cjs` checks it on the real
  embed page with a stand-in stream ffmpeg makes (the bootstrap answered
  "live", the CDN's addresses served from ffmpeg's folder). Settings come from
  `state.local` (`playerKick`, `playerAt`, `playerLinkers`, `playerCatchUp`
  1 (off), 1.25/1.5/2/3 or one's own 1.05-4 by 0.05, `playerDelay` as the
  app's live delays, `playerRewind`, `playerSaveAt`, `playerSaveDisk`), this browser only, in a
  `glorp-player-config` event; picks made in a player (Kick's quality,
  AngelThump's server) stay in that site's localStorage. Catching up is the
  app's rule (`catchUpRate`). Both players get Glorp's own controls
  (`shell`) in place of theirs, which are hidden by CSS: the channel, the
  stream's title, viewers and uptime along the top (asked of Kick's channel
  info and AngelThump's streams API once a minute), play, sound, status,
  catch-up speed, a settings menu and fullscreen along the bottom, with
  Kick's timeline above them. They show on mouse moves that change the
  pointer's place (the browser also sends moves when the page changes under a
  still mouse) and hide 3 s after, or at once when it leaves. Kick: IVS found through React as Kickstiny
  finds it. Kick's page unmutes its player and sets 60% whenever it gets 768 px wide or less;
  `keepSoundOnResize` keeps that listener from it, Glorp's controls on or off. The delay from `getLiveLatency`, speed by `setPlaybackRate`;
  rewinding loads the broadcast's recording (`web.kick.com/api/v1/stream/<vod_id>/playback`,
  as `Resolver.kt`) into the same player with Kick's `Ended` listeners held,
  and going live loads the live playlist again, no reload. Pausing while live
  keeps the spot (`livePause`) and play goes on from it in the recording (a
  pause under about 10 s, shorter than the recording trails live, goes back
  to live). On Destiny's stream the timeline shows the LWOD chapters written
  so far, from DGG DVR's `/now.json` on dgg-dvr-stremio.strawwaffle.dev every
  2 minutes (`liveChapters`: YouTube's clock moved to Kick's recording;
  `chapterColor` is DGG DVR's `src/lib/kinds.ts`, which `players.test.cjs`
  compares when `../dgg-dvr` is there), listed by their own button. The
  timeline's hover shows Kick's frame of that minute (`media/thumbnails/thumb<N>.jpg`
  beside the recording's playlist while live, one a minute, full size; asked
  for once the mouse rests 120 ms). Screenshots (S) and clips (C), Kick only:
  a screenshot is the playing picture as a PNG; Clip pauses (live: as a pause
  does), marks the 30 s before and opens a strip of the minutes around it
  (IN/OUT dragged, or I/O at the playing moment, Preview plays the part from
  the recording); Make clip fetches only the recording's pieces that cover
  it (`hlsVariants`, `hlsPieces`, `clipRequests`: Kick's live recording is
  byte ranges of larger .ts files) and Mediabunny (the userscript's own pin,
  `players.test.cjs` checks they match) copies them into an MP4 in a blob:
  worker, encoding only if a copy can't be made. The newest ~10 s wait until
  the recording has them (up to a minute). Close goes on from the pause.
  Save downloads it; Copy (pictures) and Upload... send it by postMessage
  (`intent` copy or upload) to bigscreen's page
  (`https://www.destiny.gg` or the test site), where chat's frame
  (`watchPlayerFiles`, listening on the top page, origin player.kick.com
  only, PNG and MP4 up to 300 MB) opens Glorp's upload with it, or for Copy
  writes the picture to the clipboard through the top page (the player's
  frame has no clipboard-write on bigscreen; the click's activation reaches
  the top page, checked in Chrome), and answers `glorpFileAck`. AngelThump:
  hls.js from the Settings button's props, as Edge Picker finds it; the
  server pick rewrites `/hls/` requests (XHR and fetch, wrapped as the page
  starts) to `<server>.angelthump.com`, a failing one is left for a minute.
  Its timeline runs on the stream's clock (PROGRAM-DATE-TIME): back through
  what its hls.js keeps (backBufferLength Infinity, a few minutes in Chrome)
  and, with "save the stream while paused" on, the pieces saved since a pause.
  While Glorp saves, a wrapped loader hands AngelThump's hls.js its own live
  playlist with the saved pieces kept in front at their own addresses
  (`hlsMerged` with no base) and answers those pieces from what's saved, so
  play goes on from the pause in the same stream: no new source, what it kept
  stays. Paused, its loading is held (`stopLoad`; otherwise, once the pause is
  older than its ~12 s playlist, it fetches stray pieces near live that push
  out what can be rewound) and started again on play or a seek. Played saved
  pieces go as it plays; once it plays what the live playlist still lists,
  or 5 s back on time, the rest go. Saving's timer runs in a small worker
  (`steadyTimer`): Chrome slows a hidden tab's own timers to once a minute,
  which would miss pieces and let other tabs think the page gone. The
  wrapped loader fills the stats object hls.js already holds, so its
  bandwidth estimate counts served pieces. Rewound by hand, Glorp doesn't catch up by itself and lifts hls.js's
  buffer limit so no live piece is missed. Hover pictures: a 192x108 JPEG of
  the playing moment every 2 s, and for saved pieces never played, one drawn
  by a hidden second hls.js on them, made on the first hover.
  Saving while paused keeps pieces in memory (up to 1 GB) or on disk
  (`playerSaveDisk`, up to 4 GB): the player site's IndexedDB `glorp-saved`,
  keys `<page id>.<pause>:<sn>`, only the list in memory, deleted as pieces
  are dropped and on pagehide. The room is one total for every player saving
  in the browser, in every tab: each page reports its bytes
  (`glorp-player-use`, every 10 s while saving) and the frame's userscript
  side keeps GM `glorp-save-use` (`{ id: { bytes, at } }`, entries unseen for
  30 s dropped) and hands it back (`glorp-player-room`). A page that starts
  saving on disk clears pieces of pages not in that list (a closed tab).
  The room is reckoned at the bitrate measured from the pieces loaded
  (AngelThump's playlist says 6 Mb/s and sends about 8). Paused, the status
  says the minutes left, or that it's full and how much of the start went;
  play after a full room goes on from the oldest piece kept (the player
  otherwise sat in the hole or loaded near live) and says why. Nothing saved
  and paused longer than its playlist (~12 s): play goes to live once the
  playlist is fresh, and says so (and that saving keeps the place). Saving's
  events, hls.js errors (not stalls) and leaps forward the player made by
  itself go to Glorp's log as "player" lines (`glorp-player-log`, written by
  the frame's userscript side; About, Glorp's log).
  The players' own menus carry these settings too, drawn as the menu of the
  Linkers player PR (linkers.ooo#599, not taken): headings with a "?" whose
  box shows on hover or stays on click, ticked lists, chips for sizes, an
  "Other" field, hints from the stream's bitrate; they stay open after a pick.
  The speed button opens catching up (a speed for now while rewound, the limit
  Off/1.25-3x or one's own 1.05-4x by 0.05, "Once behind" 3.5/8/15 s) on Kick
  and AngelThump; AngelThump's Settings has Rewind up to (`playerRewind`,
  30 s/1/2 min, one's own 30 s-10 min by 15 s, or 0 for as much as the
  browser keeps; hls.js's backBufferLength), Save while paused (off, in
  memory, on disk) with its Room, and the server. A pick goes to the userscript as `glorp-player-set`
  (only the players' keys, each checked), which writes `state.local` in GM
  storage and sends every player the new settings.
  Kickstiny (`window.__kickQualityExtensionInjected`, `#kickstiny`, looked
  for 1.5 s after load and on every tick) and AngelThump Edge Picker
  (`window.__angelthumpEdgePicker`, looked for at DOMContentLoaded) win:
  Glorp leaves that player alone and writes GM `glorp-players-seen`, and
  chat says so once per page until "Don't show again"
  (`state.local.playerWarnHidden`). `players.test.cjs` checks the helpers;
  `players-check.cjs` runs the page part on live players in headless Chrome.
- Transcript (the userscript's "Transcript, for the people" block), for the editors
  of the Last Week on Destiny sheet: DGG DVR's tagging page (dgg-dvr
  `auth/src/tag.ts`) as a window with its own button (`chat-glorp-lwod-btn`).
  On bigscreen it sits between the stream and chat, and the stream makes room
  (`lwodDock`, `dockStream`: a padding on `#stream-panel`; bigscreen sizes its
  player itself, with no reload); dragged, it floats (`lwodFloat`, until "Put beside stream").
  A click on the bar is no drag (4.34 took it for one). Its edge at the stream
  sizes it; the one at chat is bigscreen's own handle for chat, which follows the
  mouse on a sheet over the page (`glorp-stage-pass` lets it through). Off unless
  `state.local.lwodTab`, whose switch is in Extra tools: a settings section
  (`fillExtra`) shown only after seven clicks on the version in About, kept in
  this browser (`state.local.extraTools`). It keeps niche tools out of
  everyone's way and guards nothing. While it's off nothing is asked of DGG
  DVR. `lwodCall` sends the browser's DGG DVR sign-in (`dvr_session`, SameSite=Lax; both managers
  send it in Firefox, tried 27 Dec 2026), and the server answers only its LWOD
  editors. Lines are cut as the page cuts them (`lwodLines`, its `phrases`).
  The place the viewer is at comes from the player: Glorp's own on Kick answers
  `{ glorpWhere: 1 }`; YouTube's answers when loaded with `enablejsapi=1`, which
  `lwodOpenPlayers` does by replacing the frame's location, never its `src`:
  bigscreen compares `src` with its own address several times a minute and
  makes the player anew when it differs. A player elsewhere (youtube.com, chat
  popped out): set by hand, a click on the line being said. A click on a line's
  time plays from there (`lwodGo`), one on its words makes a row. YouTube's
  player obeys only the window that greeted it first ("listening"), so all that's
  said to it goes through Glorp on bigscreen's own page (`lwodTube`); it lands
  within a second (tried 27 Dec 2026 on real YouTube and Kick players). Search:
  `lwodFind`, one run of words over the lines' ends. Clocks: YouTube's
  isn't a fixed step from Kick's (5 s lost on 26 Dec 2026), so the step is
  measured where the viewer is, from the player's `mediaReferenceTime` and the
  start time in Kick's caption list; within 0.1 s against the sound of both.
  Until YouTube's player has said it (Kick open, or no player), times are Kick's
  own and the status line says they can be off (`lwodGuess`): the sites' "started
  at" times were 7 s wrong on 27 Dec 2026, the recordings 1 s apart.
  Rows are kept in GM `glorp-lwod` (five streams'), copied for one paste from
  the Timestamp column (Length gets the sheet's formula, written to be right
  in any row: `LWOD_LENGTH`, `LENGTH` in the DVR's tag-lib.js). Checked by `transcript.test.cjs` and `panel-check.cjs`.
- Schedule and movie nights (the userscript's "Schedule and movie nights"
  block): the finder window's Schedule and Movies tabs (the calendar button
  under chat, `chat-glorp-schedule-btn`; the tab last used in
  `state.local.scheduleTab`) and dinkdonk.mov votes pinned over chat
  (`#glorp-vote`, above a kept mention; `state.local.pinVotes`, on unless
  false). All from the Glorp API (`server/schedule.go`): `/schedule` when the
  tab opens and again after 15 minutes (Destiny's Google Calendar with its
  repeats worked out, five weeks back and ten ahead, and dinkdonk's movie
  nights with Primetime and booked films), drawn as an agenda (the default:
  two weeks as a list, your time with ET beside it), a week (hours down, days
  across, events side by side where they overlap, the nights as a band) or a
  month (`state.local.scheduleView`); `/movies` (dinkdonk's watch log) kept
  in GM `glorp-movies` for 6 hours and searched here with dinkdonk's own
  history filters (title or notes, "quoted" words together; type as All /
  Movies / TV; how picked; conductor and picker as fields that find a name as
  it's typed, `nameFilter`, from the log by count, arrows, Enter, Escape;
  newest or oldest; Clear filters), a film watched
  again one line. Votes ("Votes pinned over chat"): DinkDonkBot broadcasts a
  vote's bare link when it opens, often the same link again partway through,
  and at the end a line with the outcome and `/results`, which opens nothing
  (server, userscript and app all check). A rating and a poll are often open
  together, so the pin holds several (open first, newest first), and a finished
  poll gives way to its run-off. While a vote is open dinkdonk keeps the counts
  back ("TBA") but already writes "Ended on" with the planned end, for polls
  sometimes with decimals: the API gives that as `ends`, and `ended` only once
  it has passed. Options can be plain words, with a choice of their own under
  them (`sub`). Up to 20 options: an open poll's are cut to two lines, a
  finished one shows its best three, both open up. In a "pick any" poll the
  percentage is of the voters, not of the picks as on dinkdonk. Asked every 30 s
  and just after the end; pinned 3 minutes more. Checked by `votes.test.cjs`
  and `panel-check.cjs`.
- Chat over the stream can float (`state.local.overlayFloat`, cinema mode
  only): moved by `#chat-controls`, sized from every edge and corner, kept as
  `chatFloatPos` (shares of the room below the header); the site's Swap button
  is hidden then. Holding Alt (`data-glorp-pass` on bigscreen's page) lets
  clicks and the wheel through chat, and through floating players, to the
  player under them; Glorp's bars on players step aside. Heard as a key from
  either page, or from the mouse once a player has the keys. Checked headless
  by `multi-check.cjs` and `passthrough-check.cjs` (Playwright, stand-in pages).
- Userscript settings (`buildPanel`): drawn over the whole page, on
  bigscreen's top page like the lightbox, with a stylesheet of its own whose
  rules are all `!important` (Glorp themes and bigscreen's own checkbox styles
  reach it otherwise). It redraws on a change, but not while a mouse button
  is down in it. Long sections fold into groups (`group`: a folding h5
  whose heading says what's set now, open state kept per browser in
  `state.local.sections`); a search shows a group with a match open.
  Uploads lists one line per host, with the picked host's details (how long
  it keeps uploads, who sees what, its pages) and account box under it, and
  hosts that can't be used folded under "Not available now". With uploads on
  and how long they stay up not answered yet (`uploadShowNote`), Uploads opens
  with a one-time setup box (one row of choices and "Not now"); a pick in
  the list below answers it too. The panel opens at the section last left,
  not pulled to Uploads. Synced settings carry a "…" with "Only on this device"
  (`state.local.deviceOnly`: read and set here, the account's value passes
  through sync untouched). Look profiles: `profiles` and
  `look.<id>.theme|mentionColor|greentextColor`, this device's pick local
  (userscript `browser`, apps `mobile`); deleted profiles' values stay null;
  the userscript no longer writes `theme`. The app's side is `chat/Looks.kt`,
  which keeps `theme` level with the `mobile` profile for older versions.
- Mentions, Log search, Conversation and Links on bigscreen (`homeFinder`, `stage`):
  they move out of chat's frame into a shadow
  root on bigscreen's page (`#glorp-finder-stage`), beside chat over the stream
  or in the middle (`state.local.finderPlace`: side, centre, chat; this browser
  only). Side floats: dragged by its bar, sized from its edges (`dragStage`,
  pointer capture so a player underneath doesn't take the moves), kept in
  `state.local.finderBox`; a double-click on its bar forgets that. Links is the
  fourth tab of the same window. The shadow root holds copies of chat's stylesheets (cloned from chat's
  `<head>`, again when it changes), so lines, emotes and flairs look as in chat
  and nothing reaches bigscreen. Code there must not assume chat's `document`:
  use the node's `ownerDocument` / `getRootNode()`; a click chat's page handles
  for its lines goes through `pageClick`, which listens on the window too. Chat under the stream:
  over the stream above it (moved, kept apart as `finderBoxUnder`), in chat when under 260 px of it
  shows; Transcript then always in chat. A player in fullscreen: in chat.
- Chat beside the stream or under it (`placeChat`, "Chat beside the stream or under it" in the
  userscript): the site decides by a media query alone; `state.local.chatAt` (auto, beside, under;
  none is the site's own, the default) overrides it on bigscreen with classes on
  `#bigscreen-layout` (`PLACE_CSS` repeats the site's stacked rules and puts back its plain ones:
  look at them again if the site changes its bigscreen CSS). Bigscreen's page says where chat is
  as `data-glorp-chat` on `<html>`; ask `chatBeside(window)`, or `parentSideBySide()` in chat's
  frame, never the query. The line over chat under the stream sizes the stream (`underShare`).
  `scripts/userscript-test/small-windows-check.cjs` checks it on the real pages, in Chrome and
  with BROWSER=firefox.
- Warnings before sending (the app's `chat/Warnings.kt`, the userscript's `draftWarning`; the same cases in
  `WarningsTest` and `warnings.test.cjs`) follow destinygg/chat-bot's own rules: a plain nuke is the
  whole word; mutelinks "on" catches links in messages that name the moderator, "all" any, "repeat"
  links posted in the last 10 minutes (`RecentLinks`/`recentLinks`, from every message seen, ignored people's
  too; the app keeps them in memory, the userscript in localStorage `glorp-recent-links`, so a refresh keeps them). A link that isn't caught gets a note that holds nothing back (`soft`).
  `scripts/userscript-test/warnings-check.cjs` checks it on the real page.
- Userscript test builds: `pages/userscript/test/glorp.user.js`, the branch's
  script with `@version 3.45-test.N` and the test address as its update URL
  (same name, so installing it replaces Glorp and keeps its settings). Published
  only by adding that file to `main`; the real script stays as it is.
- Which lines chat keeps (the page script in the userscript's "Runs" block, `trim`): chat-gui
  trims main chat to `maxlines` by all its lines, hidden ones too, so Glorp's hiding used to
  push out the few lines left showing; scrolled up it didn't trim at all. Glorp replaces the
  main window's `cleanupThrottle`: the newest `maxlines` lines shown and as many hidden ones,
  or, scrolled up, four times that (1000 at least) with the view held still. Each message
  leaves chat-gui's list with its line. Everything Glorp hides goes through
  `hidingSelectors()`, one list for the CSS and (as `data-glorp-hides` on `<html>`) the trim:
  a new way of hiding lines belongs there. The names in an emote combo come from the same
  list, asked for on hover (`glorp-combo`).
- What's kept over chat (the app's `KeptLine`: the pinned message, a mention; the userscript's
  `#glorp-stuck`) is the chat line itself, its colour from edge to edge, the close button over
  it. Polls take whichever layout is shortest: as chat-gui has them, the name over its
  bar, or (from four options) two columns if no name needs more than two lines. All bars in a
  poll are one length, so votes can be compared. A hidden poll shows names only until it ends:
  up to four columns (three in the app), a long name among short ones on a row of its own.
  The arrow folds any poll. The app's `pollLayout`, the userscript's `inColumns` (chat-gui's poll through
  `layPoll`, which also judges its folding again; movie votes through `layVotes`).
- Checks on destiny.gg's own chat page and chat-gui, with chat's sockets answered in the test
  (`scripts/userscript-test/real-chat.cjs`; nothing goes to chat): `chat-lines-check.cjs`,
  `pins-polls-check.cjs` and `upload-kinds-check.cjs`, in the installed Chrome (they play MP3). The other checks
  need Playwright's own Chromium: in full Chrome `multi-check` and `passthrough-check` fail
  now and then without anything being wrong.
- Uploads also take sound files ("Audio cleaning": MP3, WAV, FLAC, Ogg and Opus put together
  anew from the parts that play, M4A through the MP4 cleaning; `audio.test.cjs`) and text
  files ("Text files", UTF-8, told by name). A host's `kinds` says what it takes; one that
  takes a single kind (Rentry, text) is picked by itself in the dialog when the usual host
  doesn't take the file, and is never the usual host. Rentry's API is its own, documented at
  github.com/radude/rentry; text goes in a code block so its Markdown leaves it as written.
  Vocaroo (flow `vocaroo`, sound) has no public API: Glorp uploads as its own page does, in
  pieces of 100 KB, one after another, and stops at the first refusal; its about and privacy
  pages said nothing against it on 24 Dec. If it ever objects, `off` in the host file turns it
  off everywhere. Pastebin wants a developer key per person, so it isn't a host.
- "Get Imgur another way" (`imgurProxy`, off unless turned on; `imgurMirror`): Imgur's
  pictures through DuckDuckGo's proxy (up to ~10 MB), its videos from a rimgo mirror, in
  previews and for links opened from chat (`imgurElsewhere`, `watchImgurLinks`: the link's
  address is changed only for the click). Only mirrors that hand out video files without a
  browser check are listed; never get around one's check. Albums stay Imgur's.
- A 7tv.app link shows its emote's picture (`sevenTv`). 7TV emotes in chat's text: no (owner).
- Userscript uploads take pictures by paste and pictures or videos (WebM,
  MP4) by paste or by a drop on chat. Videos are never encoded again: the
  "Video cleaning" block blanks the blocks holding location, make, model,
  dates, titles and tags in place, refuses QuickTime and tracks other than
  picture, sound and subtitles, and a second pass must find nothing left
  (`scripts/userscript-test/videos.test.cjs`, fixtures made with ffmpeg).
  Firefox on Linux pastes a file copied in a file manager as its location
  only, which a page can't open; the userscript then says to drag it in.
  The dialog (and the drop cover) goes on bigscreen's own page, as the
  lightbox does. Its video part ("Video editing") cuts and mutes with
  Mediabunny 1.66.0 (MPL-2.0, unchanged, from jsDelivr pinned by SHA-256,
  loaded on the first cut and run in a blob: worker since destiny.gg's CSP
  has no 'unsafe-eval'): by default a copy, never encoded again, cut from
  the key frame before or after the chosen start, as picked in the dialog
  (so the file starts at 0), ending exactly where chosen; or, when the start
  falls between key frames, an exact cut that encodes the picture again
  (same container, the first codec the browser can encode: avc/vp9/av1 for
  MP4, vp9/vp8/av1 for WebM, QUALITY_HIGH; sound copied when it can be),
  the default for a part up to 60 s (`EXACT_CUT_AUTO`) until picked; sound
  dropped as a whole track, and the result goes through the cleaning again.
  Videos up to 300 MB open in it, so one can be cut down to 50 MB.
- Release builds are signed with the key in the owner's secrets folder,
  `%USERPROFILE%\.secrets\glorp\release.jks`, described by `release.properties`
  there. Every release must use it, or installed copies can't update; it is
  not in the repo and must never be. Losing it means a new package name.
- Releasing: set `glorp.version` in `gradle.properties`, commit, then
  `scripts/release.sh notes.md`. It builds the release APK, checks it is
  signed with the release key, writes its SHA-256, tags `v<version>`, pushes
  the tag to each of origin's push addresses, and publishes
  `glorp-<version>.apk` and its mapping file at
  https://strawwaffle.dev/dl/glorp/ with `releases.json` (docs/RELEASES.md;
  only the newest 3 releases are kept, file names never reused). A GitHub
  release is an optional extra copy, skipped with a message when GitHub
  doesn't answer. Safe to run again after a failure. Release builds look for
  a newer release once a day and offer it in the menu; the download must
  match the checksum before Android's installer gets it. Releases are listed
  at https://strawwaffle.dev/glorp/releases/ (`pages/releases/`).
- The update check and problem reports (`update/Updates.kt`, `diag/Report.kt`;
  the userscript's "Counting" block): the app reads
  `https://strawwaffle.dev/dl/glorp/releases.json` (never GitHub), and counts
  with a request of its own to the API's `/latest?…&count=1` (answer not
  read); the userscript asks `/latest` for its version. Counting happens
  at most once per UTC day (the app keeps the day number in
  prefs, the userscript the date in GM key `glorp-counted`), and only after
  the note on counting has shown (the app's menu card, the userscript's
  one-time chat line). "Check for updates" (app Settings → Updates,
  userscript About, not synced) off means no check and no count; a manual
  check still runs, uncounted. Counts are public at
  https://strawwaffle.dev/glorp/stats/ (`pages/stats/`). Report a problem
  sends to `POST /report` only when "Send to Glorp" is pressed; GitHub and
  Copy stay as the other ways. Never add an ID or anything else to these
  requests: the wording people were shown says there's nothing else.
  iPhone builds read only the SideStore source (`update/SideStoreSource.kt`)
  and count nothing (the API counts only `android` and `userscript`), so they
  show no note on counting; counting them would need the server, `/stats` and
  `pages/stats/` first.
- Notices (`notice/Notices.kt`, `ui/NoticeCard.kt`, the userscript's "Notices"
  block; docs/NOTICES.md): announcements in `pages/notices.json`, read from
  https://strawwaffle.dev/glorp/notices.json with a plain GET (nothing sent) at
  start and every 6 hours, each for the platforms it names (`android`, `ios`,
  `userscript`) and a version and date range. The app shows them as cards at
  the top of the menu with a dot on the menu button; the userscript as a chat
  line, at the top of About and a dot on its button. Dismissed ids stay on the
  device, never synced. `notices.test.cjs` and `NoticesTest` check both readers.
- Put **dev** builds on phones (`./gradlew :androidApp:assembleDev`): optimised
  like a release, signed with the debug key, named "Glorp (dev)", talking to the
  test site. Debug builds are for the debugger only: Compose runs several times
  slower in them, so they say nothing about performance.
- A test-site login for dev and debug builds: write it to the app's external
  files folder, `/sdcard/Android/data/io.github.strawwaffle.glorp.dev/files/dev-session`
  (adb can write there), as `c`, `sid` and `rememberme`, one per line, piped
  from the owner's secrets folder. The next launch moves it into the
  encrypted store and deletes the file. Never put the values in the repo or
  on the host's command line.
- Emotes are drawn from the site's own `emotes.css`. After changing how
  (site/Emotes.kt, Motion.kt, Filter.kt, ui/ChatText.kt), run
  `scripts/emote-compare/compare.sh` with a dev build on a phone or tablet
  (any screen, either way round; `ANDROID_SERIAL` picks it, the `adb` on PATH
  talks to it): it renders every animated emote with the real stylesheet in
  headless Chrome next to the app's frames at the same moments, and lists what
  Glorp doesn't read yet. Pictures that play by themselves (GIF, animated
  PNG or AVIF) are held at their first frame on both sides.
- Chat events the test account can't cause (polls, pins): write frames to
  `files/dev-frames` next to `dev-session`, one per line, as the server sends
  them (`POLLSTART {...}`); `sleep N` waits N ms and `$NOW` becomes the time.
  Dev builds play them into chat once it connects, then delete the file.
- Signing in: the site's own login page runs in a sign-in web view of its own
  (`ui/SiteLogin*.kt`, `auth/WebSignIn.kt`): every provider's page loads
  there. Once the login lands on `/profile` the app takes `sid` and
  `rememberme` from the web view's cookies, checks them like any cookie login
  and wipes the web views' cookies and storage. All six providers (Twitch,
  Google, Kick, Reddit, Discord, X) sign in there on the real site. It is the
  only way in; where there's no sign-in web view (`siteLoginAvailable`
  false) the sign-in screen says signing in isn't available yet, and chat
  works signed out. On iOS it is a WKWebView with a
  non-persistent website data store of its own (`SiteLogin.ios.kt`), and the
  login and tokens are kept in the Keychain (`auth/Keychain.kt`, this device
  only, after first unlock). `pages/signin/` itself only redirects to
  the home page, and `pages/index.html` uses its `style.css`. Sign-in steps are logged as
  `signin:` lines (method, provider, hosts and paths without queries, errors,
  cookies present yes/no, the result), never values.
  Passkeys can't work there: WebView's WebAuthn (`setWebAuthenticationSupport`)
  serves only sites whose `assetlinks.json` names the app (`FOR_APP`), or any
  site for browsers Google Password Manager has approved (`FOR_BROWSER`); the
  sign-in screen says to use a password or an authenticator code instead.
  The player's web view is no place to try logins: its `WebViewClient`
  sends navigations where a web view with no client would
  (`navigateAsWithoutClient` in `ui/WebViewDefaults.kt`, after Chromium's
  `sendBrowsingIntent`: one without a user gesture that isn't a redirect is
  dropped, others go to the browser or the platform's app), and, left to
  wrap its content, it gives pages a zero-height `vh`, which blanks Twitch's.
  Every web view the app makes (player, sign-in, the nudity check) handles
  `onRenderProcessGone`: they share one renderer, and a web view that doesn't
  handle its death takes the whole app with it, with no crash log. The player
  then starts a new web view on the same embed, or after a second death
  within a minute shows "Player stopped, tap to reload"; sign-in starts over;
  the check says the web view stopped. Try it with Chrome's debugging
  protocol: `Page.crash` on the page.
  Login keys (developer page, Create Login Key) aren't taken any more: one
  an older version stored is cleared at the next launch
  (`KeystoreSessionStore`), and the sign-in screen opens with a note to sign
  in again.

## Licence

Glorp's own code is under the PolyForm Noncommercial License 1.0.0
(`LICENSE.md`, with its `Required Notice:` line).

Video playback will build on Grayjay's plugin engine, which is under FUTO's
Source First License 1.1: free, non-commercial, FUTO's notices kept, a
"modified" notice, and that licence shipped with the app. Code taken from
Grayjay goes in its own module with its own LICENSE and notices intact, and
the About screen names it. Each Grayjay plugin bundled or loaded keeps its own
licence; check it before using one.

## Building

- JDK: Android Studio's bundled runtime, not the system Java 25:
  `export JAVA_HOME="/c/Program Files/Android/Android Studio/jbr"`.
- `./gradlew :shared:testAndroidHostTest :androidApp:assembleDebug`
- `:shared:testAndroidHostTest` first compiles the common and iOS metadata
  (`:shared:compileCommonMainKotlinMetadata`, `:shared:compileIosMainKotlinMetadata`),
  which fail on JVM- or Android-only APIs in `commonMain` (`@Volatile` from
  kotlin.jvm, `java.*`, `RegexOption.DOT_MATCHES_ALL`, okio's `FileSystem.SYSTEM`,
  `WindowInsets.isImeVisible`). That is the iOS check on Windows: use the common
  equivalent (`kotlin.concurrent.Volatile`, `(?s)` in the pattern) or an
  `expect`/`actual` seam.
- Don't start an emulator: the owner needs this PC's resources. Try builds
  on the USB devices plugged into it (the folder's AGENTS.md lists them).
- adb: use scrcpy's adb (see the folder's AGENTS.md) on its own server port,
  `ANDROID_ADB_SERVER_PORT=5038`. Another, older adb on this machine keeps
  restarting the default server and drops connections and port forwards.
- Players: dev builds take `am start -n io.github.strawwaffle.glorp.dev/io.github.strawwaffle.glorp.MainActivity --es embed kick/destiny`
  to open an embed, and their web views can be inspected over Chrome's
  debugging protocol (`adb forward tcp:9333 localabstract:webview_devtools_remote_<pid>`).

## Layout

- `shared/src/commonMain/.../chat`: the chat socket, frame parsing, the line
  log, the view model.
- `shared/src/commonMain/.../site`: where a copy of the site lives (read from
  its `/embed/chat` page: `data-ws-url`, `data-cdn`) and its flairs.
- `shared/src/commonMain/.../ui`: Compose screens and the theme.
- `shared/src/{android,ios}Main`: the HTTP client per platform, the iOS entry.
- `androidApp/`: the Android shell (activity, manifest, build types).
- `docs/PLAN.md`: the architecture and the layers still to come.
- `grayjay/`: runs FUTO's Grayjay source plugins (YouTube so far) on QuickJS.
  Under FUTO's licence (`grayjay/LICENSE.md`, `grayjay/NOTICE.md`), kept apart
  from the rest. Plugins are downloaded from plugins.grayjay.app at run time
  and must match their signatures; never bundle one. Try the YouTube plugin
  on this PC with `./gradlew :grayjay:jvmTest -Pglorp.probe=<youtube watch url>`.
- `art/`: the icon art. `glorp-icon.png` is the original; `glorp-icon-plain.png`
  is the alien cut out onto plain navy, which the launcher icon is made from
  (`androidApp/src/main/res/mipmap-*`, an adaptive icon with a monochrome layer
  for themed icons).

## Screenshots

Live chat always has something unfit for a README in it. When taking
screenshots, leave such lines out and check every name and message in the
picture.
