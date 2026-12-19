# Glorp

<img src="art/glorp-icon-plain.png" alt="Glorp, a green furry alien with antennae" width="96" align="right">

Glorp is an unofficial destiny.gg app for Android. It does what the site's
chat does, plays bigscreen's streams in Android's own video player, and adds a
few things the site doesn't have. Chat only stays connected while the app is
on screen, and only the rows you can see get drawn, so it's light on battery
and memory.

**[strawwaffle.dev/glorp](https://strawwaffle.dev/glorp/)** ·
**[Download the latest release](https://strawwaffle.dev/glorp/releases/)**

Glorp is a community project. Neither destiny.gg nor Destiny makes it or is
affiliated with it.

<p>
<img src="pages/img/stream-phone.webp" alt="A video playing above chat" width="200">
<img src="pages/img/titles-app-on.webp" alt="Chat with links shown as their titles" width="200">
<img src="pages/img/link-card.webp" alt="A YouTube link's preview card" width="200">
<img src="pages/img/theme-app-aerith-light.webp" alt="Chat in Aerith's light theme" width="200">
<img src="pages/img/icons-app.webp" alt="Someone's card: mention, whisper, tags and an icon for their name" width="200">
</p>

## What it does

### Chat, as on the site

Glorp follows chat-gui, destiny.gg's own chat code, so chat looks and behaves
the way it does in a browser.

- Emotes move the way they do on the site, with their colour changes, glows
  and the extras drawn over them, like BibleThump's tears and GSN's dolphins.
  Glorp reads the site's own emote stylesheet, and a test compares its frames
  with the site's in a browser. Combos count up and end with C-C-C-COMBO,
  over the splat from 10 hits. Flairs colour names, and Tier 5 names get the
  moving rainbow.
- Mentions, highlight words, tags with notes, the ignore list and timestamps
  all work.
- Whispers have their own conversations, with history.
- You can vote in polls. The pinned message and spotlighted messages show.
- Subscriptions, gifted subs, donations, deaths, posts from X and the
  Vestaboard show up in chat.
- Messages from muted and banned users get censored, NSFW and NSFL messages
  can be hidden, and mod notices show.
- The site's commands work, `/stalk`, `/mentions`, `/tag` and `/maxlines`
  included. The input suggests emotes, names and commands as you type.
- Tapping a name, the sender's or one in a message, focuses chat on that
  person, as on the site: everything not from them or naming them fades until
  you tap it again. Holding a name opens their menu: mention, whisper, their
  recent messages, highlight, tags, and at the bottom their membership card
  from their profile page (photo, team, tier, standing and biography, and on
  the back their signature).
- Tapping a link shows its preview. Tapping an emote shows who made it and
  lets you favourite it. Hold the emote there to see what it does when
  pointed at on the site. The eye button's same-stream dimming is there too.
- Signed in, your chat settings follow your account and the site sees what
  you're watching.

### Better on a phone

- Kick, Twitch, YouTube, Rumble and AngelThump play in Android's own player, live and
  recorded. It has a quality menu, picture in picture and sound with the
  screen off. On Kick it sits about 4 seconds behind live. Other platforms use
  their web player.
- A link in chat to a stream on linkers.ooo's Linkers Streaming or on Picarto
  shows whether it's live, and Watch plays it in the same player. The streams
  list offers the one Linkers features while it's live.
- AngelThump starts on its fastest server and moves on when one keeps
  stalling, as the Edge Picker userscript does. The player's menu lets you
  pick a server, and it sticks.
- Sideways, or on a tablet: drag the line between chat and the stream to
  resize chat, put chat on either side, or lay it over the stream with
  outlined lines and a background from clear to dark. Cinema mode hides the
  bar and the message box. Pinch to zoom the stream.
- Post a picture, if you turn it on: the picture button or Android's share
  menu, to Litterbox (the default), catbox.moe or your ControlC account.
  Location, camera details and other metadata are removed on the phone first
  (a picture with any left isn't uploaded), a prompt shows what goes where,
  and the link goes into your message for you to send. Glorp is an unofficial
  ControlC client: it connects the way ControlC's desktop app does and runs
  that app's nudity check on the phone first, and ControlC can see and
  disconnect it on its account page.
- Notifications tell you when Destiny goes live, when someone mentions you,
  and when you get a whisper, without chat open. Mentions come from
  polecat.me's chat logs, so ones made while Glorp was closed reach you too.
  Glorp checks as often as every 5 minutes.
- If you want them, notifications for bigscreen (Destiny hosting someone, a
  channel you follow on chat's embeds list, chat piling onto something) and
  for dinkdonk.mov's movie-night votes.
- Before you send, Glorp warns you if the message would hit a nuke or
  mutelinks. While one is on, a warning triangle sits at the top left of
  chat; tap it to see what. Glorp reads them from the chat bot's answers in
  chat, with vyneer.me as the fallback. Banned phrases aren't covered:
  destiny.gg's chat tells only moderators about them.
- Chat log search from rustlesearch.dev, every message that ever mentioned
  you from polecat.me, the poll archive and movie nights are built in.
  So are the links and pictures posted in chat, from linkers.ooo: newest or
  most reacted to, with the replies and emotes each got. YouTube and Rumble
  links show their titles.
- Busy chat stays smooth. Glorp prepares new messages away from the screen's
  own work and lets a flood in a few rows at a time.
- Glorp updates itself from its releases. Menu → Report a problem opens a
  GitHub issue with the version, phone and log already filled in.

### Glorp's own

Six themes: Glorp's green in dark and light, destiny.gg's own today and from a
few years back, and Aerith's
light and dark with her round buttons and glowing input. Emoji name icons that
only you see. Chat from other streams dimmed or hidden. Your choice of text
size and font. Your latest mention stays at the top until you close it, and
your own alert words warn you before sending. You pick which platform plays
Destiny when he's live on several. Settings → Sync keeps all of this, and
link titles, the same on your other phones. Test versions, which install as *Glorp Probe*, are there
for anyone who wants to try what's next.

### On a computer, if you want it

Glorp is a phone app, and the app is where to start. If you also use
destiny.gg's chat in a browser, the
[Glorp userscript](https://strawwaffle.dev/glorp/userscript/glorp.user.js)
brings a few of Glorp's own things there: pasting a picture, or dropping a
picture or WebM/MP4 video on chat, to upload it (metadata removed first, a
video cut to a part or its sound taken out if you like, the link put in your message), pictures and X posts shown in
chat (optional; NSFW and NSFL only when turned on; click one to see it large), YouTube links shown as
their title, linkers.ooo's links (YouTube plays in the list), the
themes, name icons, hiding
other streams' chat, your latest mention kept in view, polecat.me's mentions,
rustlesearch.dev's log search, your icon and chat's tag in each name's
menu, and chat over the stream on bigscreen, outlined as in the app. It does
much less than the
app and needs Violentmonkey. Hidden phrases, hidden flairs and alert words
came to Glorp from the d.gg utilities userscript, so on a computer that
script does them.

Settings → Sync keeps Glorp's own settings the same in the app, on other
phones and in the userscript, tied to your destiny.gg account: "Sync with
destiny.gg" signs in on destiny.gg in the browser (Glorp only learns your
nick and user ID). The settings are kept on Glorp's server as plain JSON,
which the server can read; "Delete my synced settings" removes them. What
it keeps is in [server/README.md](server/README.md).

What's still to come is in [docs/PLAN.md](docs/PLAN.md).

## Install

Download the APK from the [releases page](https://strawwaffle.dev/glorp/releases/)
and open it. The first time, Android asks you to let your browser install
apps. After that, Glorp offers new releases at the top of its menu (from
0.1.75 on; older versions looked on GitHub and need 0.1.75 installed by hand
once). Releases are published on strawwaffle.dev ([docs/RELEASES.md](docs/RELEASES.md));
the GitHub releases Obtainium reads are an extra copy that may lag behind.

It needs Android 8 or newer.

## Signing in

In Glorp, open the menu and choose **Sign in**. destiny.gg's own login page
opens inside the app; pick your login provider (Twitch, Google, Kick, Reddit,
Discord or X) and sign in as on the site. Passkeys don't work inside apps, so
use your password or an authenticator code.

Glorp never stores your password. What it keeps is the session destiny.gg
hands out after you log in (its `sid` and `rememberme` cookies), on the phone
only, encrypted with an AES key in Android's Keystore. Glorp can use that key
but can't read it out, so the stored session is unreadable to other apps, to a
copy of Glorp's files and to backups (which are off for Glorp anyway). It's
sent only to destiny.gg, and signing out in Glorp deletes it.

## Problems and ideas

In Glorp, Menu → Report a problem writes a GitHub issue with the details
filled in, or [open one here](https://github.com/StrawWaffle/glorp/issues/new/choose).
No GitHub account? Whisper StrawWaffle in destiny.gg chat.

## Thanks

- [rustlesearch.dev](https://rustlesearch.dev/), and Mitch's
  [mitchdev.net](https://mitchdev.net/dgg/) and
  [dinkdonk.mov](https://dinkdonk.mov/), whose data the community screens
  show. vyneer.me, whose lists the warnings use. polecat.me, whose chat logs
  the mentions come from. Pizza's [linkers.ooo](https://linkers.ooo/), whose
  log of posted links the Links screen shows.
- The "AngelThump Edge Picker" userscript. Glorp picks between AngelThump's
  servers the way it does.
- [FUTO's Grayjay](https://grayjay.app/). YouTube plays through Grayjay's
  YouTube plugin, run by code adapted from Grayjay.
- Aerith, whose themes for the site the Aerith themes copy.
- [Last Week on Destiny](https://wiki.destiny.gg/Last_Week_on_Destiny), kept by
  Valdebich with mif, hhhapz and other volunteers, whose sheet the chapters on
  Destiny's stream come from.

## Licence

Glorp's own code is under [PolyForm Noncommercial 1.0.0](LICENSE.md). You can
use, change and share it for anything non-commercial. The `grayjay/` module
holds code adapted from Grayjay, under FUTO's
[Source First License 1.1](grayjay/LICENSE.md). The app's font, Roboto, is
under Apache 2.0. The website's fonts, Nunito and Gaegu, are under the SIL
Open Font License.

## In this repository

- `androidApp/`, `shared/` and `grayjay/` hold the app, in Kotlin
  Multiplatform.
- `pages/` holds the website.
  `.github/workflows/pages.yml` publishes it to GitHub Pages.
- `server/` and `compose.yaml` run the Glorp API service: it watches
  destiny.gg chat, so the app can notify mentions and movie-night votes
  without the site's login, and keeps synced settings. See
  [server/README.md](server/README.md) and `.env.example`.
