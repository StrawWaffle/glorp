# Glorp API service

The server behind Glorp's mentions and conversations, movie-night votes,
settings sync, update checks (with public version counts) and problem
reports. It runs at `https://glorp-api.strawwaffle.dev`.

## Mentions and conversations

Both come from StrawWaffle's chat archive (dgg-archive), reached on the
Docker network `dgg-archive-chat` (`ARCHIVE_URL`, default
`http://dgg-archive:8000`). The archive keeps every message since 2013;
mentions cover its last ~35 days, conversations any time. Glorp asks for
mentions in the background for its notifications, so phones need no chat
connection and no site login for them. Nothing about who asks is kept, in
memory or on disk.

    GET /mentions?nick=<name>&since=<ms>    {"mentions":[{"id":1,"nick":"…","text":"…","at":1795400612944,"flairs":["subscriber"]}],"windowFrom":ms}
    GET /mentions?nick=<name>&before=<ms>   the same, paging back
    GET /convo?from=<ms>[&to=<ms>][&users=a,b][&after=<ms>]   {"messages":[…as mentions],"next":ms|null}
    GET /health                             {"connected":true}

A mention is the name as a word (as chat highlights it) in someone else's
message; at most 50, oldest first: the newest after `since` (default: the
last hour), or with `before` the newest before it. `windowFrom` is how far
back mentions go.

A conversation is chat from `from` to `to` (default now), everyone's or up
to 10 users', oldest first, 200 lines a page. Ask again with `after=<next>`
until `next` is null. A page never splits a millisecond, so `id` (the time
and the line's place within that millisecond) is unique across pages. Over
a quiet stretch a page can be short or empty with a `next`: keep asking.

Each caller may ask 60 times a minute, across all endpoints. `/health`
answers 503 while chat isn't connected (it's needed for votes), which is
also Docker's health check.

## Polls, links, nukes and mutelinks

    GET /polls?before|after=<id>&search=&startedBy=&sort=asc   mitchdev.net's /dgg/polls shape, 50 a page
    GET /poll/<id>          {"data":{…poll}}
    GET /polls/makers       [{"name":"…","count":n}]
    GET /polls/yeevpepe     {"totalYee":n,"totalPepe":n,"points":[…]}
    GET /links?sort=&timeframe=&types=&nsfw=&user=&offset=&limit=   linkers.ooo's /api/media-links shape
    GET /links/<id>/reactions   {"messages":[{"timestamp","user","message","user_flairs"}]}
    GET /modstate           {"nukes":[{"word","type","duration","by","at","until"}],"mutelinks":{"status","duration","user","at"}|null,"updatedAt":ms,"stale":false}

Passed through from the chat archive (`ARCHIVE_URL`) and its relay
(`MODSTATE_URL`, http://dgg-archive-relay:8000/modstate), and kept 30 s to
10 min (5 s for `/modstate`). Polls are every chat poll since 2026-11-09 and,
before that, a copy of mitchdev.net's archive; a poll's id is the second it
stopped, as at mitchdev.net, so the app can fall back to mitchdev.net midway
through a list. Nukes and mutelinks are read from the chat bot's own answers,
in place of vyneer.me. Banned phrases aren't served: destiny.gg's chat sends
them only to moderators, so the apps no longer warn about them. Links cover
the archive's hot store (the last ~35 days); a reaction is a reply naming the
poster in the 90 s after, as at linkers.ooo. No pictures are copied: the app
still shows linkers.ooo's saved copy when there is one.

## Movie-night votes

It also watches chat's broadcasts for dinkdonk.mov's movie-night votes
(every poll and rating opens with a broadcast that is just its link, and
closes after three to five minutes) and tells phones at once. Chat comes from
the chat archive's relay (`CHAT_URL`, ws://dgg-archive-relay:8000/ws, about a
second behind chat), so StrawWaffle's services share one destiny.gg
connection; when the relay refuses or drops, destiny.gg's own socket
(`CHAT_FALLBACK_URL`) takes over and the relay is tried again after 5 minutes.

    GET /votes        {"open":[{"kind":"poll","id":"…","url":"…","title":"…","at":ms}],"nightUntil":ms}
    GET /votes/live   websocket: {"type":"state",…} on connecting, then {"type":"vote","vote":{…}}

`nightUntil` is three hours after the last vote (0 when no night is on).
The live socket carries nothing else, pinged every 30 s; Glorp holds it only
during a movie night. Each vote's title (the poll's question, the rated film)
is read once from its results page on dinkdonk.mov. At most 4 sockets per
caller and 2000 in all; nothing about who listens is kept.

## Destiny's schedule, movie nights and the watch log

For the userscript's Schedule and Movies tabs and its pinned votes (`schedule.go`, `ics.go`):

    GET /schedule          {"events":[{"title","desc","start":ms,"end":ms} | {"title","date":"2026-12-25","endDate":"2026-12-27"}],
                            "movies":[{"start":ms,"end":ms,"primetime":[{"start","end"}],"booked":[{"title","start","poster"}]}],
                            "from":ms,"to":ms,"fetched":ms}
    GET /movies            {"movies":[{"title","type","imdb","at":ms,"how","conductor","picker","rating","polls":[…],"notes"}],"fetched":ms}
    GET /votes/{kind}/{id} {"kind":"poll"|"rate","id","url","title","about","pick":"single"|"multi"|"ranked","ends":ms,"ended":ms,"voters","options":[{"title","link","poster","votes","share","sub":[…]}],"average","skipped"}

`events` is destiny.gg's schedule, a public Google Calendar read from its iCal
feed, five weeks back and ten ahead, with its repeats worked out (weekly on
chosen days, daily, monthly on a day; dates taken out, moved or cancelled);
an all-day event has dates (`endDate` not included). `movies` is dinkdonk's
TV guide (`/schedule`): its sessions, their Primetime parts and what's booked
in them, from New York time. Read every 15 minutes at most; a source that
doesn't answer keeps its last good read. `/movies` is dinkdonk's watch log
(`/history/export.csv`, about 4,000 films and episodes, newest first), every 6
hours at most. `/votes/{kind}/{id}` reads a poll's or rating's results page:
each option's votes and share, or a rating's average out of 5, votes and
"didn't watch"; every 5 s at most per vote. While a vote is open dinkdonk
keeps its counts back: the options come without `votes`/`share` (no
`average`) and `"hidden":true`. `ends` is when it closes or closed, `ended` the
same once that has passed. An option without a `link` is plain words ("Continue
Conducting"), and one with a choice under it has those in `sub`. In a "multi"
poll `share` is of all the picks, in a "ranked" one `votes` are points. Nothing about who asks is kept.

## Settings sync

Keeps Glorp's own settings (theme, name icons, hidden phrases and flairs,
alert words, sticky mentions, link titles, other streams) the same in the
app and the userscript, tied to a destiny.gg account. Signing in goes
through destiny.gg's OAuth (the app "Glorp sync", scope `identify`):

1. The device makes a random secret and opens
   `GET /sync/login?claim=<SHA-256 of the secret, hex>` in the browser. The
   server makes a PKCE verifier and a state, keeps them with the claim hash
   in memory for 10 minutes, and sends the browser to destiny.gg.
2. destiny.gg sends it back to `GET /sync/callback?code&state`. The server
   checks the state (once only), trades the code for destiny.gg's tokens,
   asks `/api/userinfo` who signed in, and lets those tokens go. It makes a
   device token (32 random bytes, base64url) and shows "Glorp now syncs
   with <nick>'s settings".
3. Meanwhile the device polls `POST /sync/claim {"claim":"<secret hex>"}`
   every 2 s: `202` while the sign-in is under way, then `200
   {"token","nick"}` once, then `404` (also for an expired or unknown one).

The device then uses its token as `Authorization: Bearer <token>`:

    GET    /sync          {"data":{...},"version":n,"nick":"…"}   ({} and 0 before anything is stored)
    PUT    /sync          {"data":{...},"version":n} → {"version":n+1}
                          or 409 with the current data, version and nick
    DELETE /sync/data     the account's settings removed → {"version":n}
    POST   /sync/logout   this device's token removed

`data` is any JSON object up to 64 KB; Glorp sends each setting as
`{"v":value,"t":ms changed}` and merges by those times, newest wins. A PUT
is stored only if `version` is the one stored, so two devices can't write
over each other unseen. Without `GLORP_DGG_CLIENT_ID` and
`GLORP_DGG_CLIENT_SECRET`, or without a writable data folder, every `/sync`
endpoint answers 503 and the rest runs as usual.

**What it keeps.** On disk, in the data folder (`DATA_DIR`, the volume
`glorp-api-data` in compose):

- `tokens.json`: per device, the SHA-256 of its token (never the token),
  the destiny.gg user ID and nick it signed in as, when it was made and when
  it was last used (updated at most once an hour). A token unused for 180
  days is deleted. Logging out deletes it at once.
- `settings/<user ID>.json`: the account's synced settings as plain JSON,
  and a version number. **The server can read them**: they are not
  encrypted. They stay until "Delete my synced settings", which removes
  them and keeps only the version number.

In memory only, for 10 minutes at most: sign-ins under way (state, PKCE
verifier, claim hash) and device tokens waiting to be claimed, at most 1000
of each. Nothing of destiny.gg's tokens is kept. The logs hold counts and
errors only: never tokens, codes, claims, nicks or settings.

**Rate limits**, in memory, per caller IP: 10 logins and 20 callbacks per
10 minutes, 60 claims a minute (a poll every 2 s fits twice over), 120
requests a minute to the token endpoints; and 30 a minute per device token.

## Update checks and version counts

The app and the userscript ask here once a day whether there is a newer
version, and that check counts which version they are on:

    GET /latest?app=android&version=0.1.67[&tests=1][&count=1]   GitHub's own JSON, unchanged
    GET /latest?app=userscript&version=3.24[&count=1]            {"version":"3.25"}
    GET /stats      {"days":[{"date":"2026-11-30","android":{"0.1.66":3},"userscript":{"3.24":5}}, ...]}

- `app=android` passes on the body of GitHub's
  `repos/StrawWaffle/glorp/releases/latest` (with `tests=1`:
  `releases?per_page=20`), and `app=userscript` reads the `@version` of
  `https://strawwaffle.dev/glorp/userscript/glorp.user.js`. Each of the
  three is cached 15 minutes, so GitHub's 60 an hour for unsigned callers is
  never reached; when the source can't be read the last answer is served,
  and with none yet, 502. Any other `app` is 400. 30 requests a minute per
  caller.
- **Counting**, only with `count=1`, `app` `android` or `userscript`, and a
  `version` like `0.1.67`, `3.24` or `0.1.67-dev`
  (`^[0-9]+(\.[0-9]+){1,3}(-[0-9A-Za-z.]+)?$`, 32 characters at most): one
  more for (UTC date, app, version). Clients send `count=1` once per UTC day
  (they remember the date; there is no ID). The server ignores more than 3
  counts per address per app per day (in memory only, cleared when the UTC
  day changes; at most 100,000 addresses a day, past which nothing more is
  counted that day) and more than 100 versions per app per day. Days older
  than 400 days are dropped.
- `/stats` is the last 180 days that have counts, oldest first, both apps
  in every day (`{}` when none). `Access-Control-Allow-Origin: *` and
  `Cache-Control: public, max-age=300`, for the stats page on
  strawwaffle.dev. 60 requests a minute per caller.

**What it keeps:** `counts.json` in the data folder, the counts per day,
app and version and nothing else, replaced whole on each count. Without a
writable data folder nothing is counted and `/stats` answers 503.

## Problem reports

    POST /report   {"app":"android"|"ios"|"userscript","version":"…","device":"…","what":"…","details":"…","nick":"…"|null}
                   → {"code":"GLORP-7Q4KX2"}

- `Content-Type: application/json`, the body 256 KB at most. `what` up to
  4,000 characters, `details` (crash and log) 200,000, `device` 200, `nick`
  40 (only when the person chose to add it; `""` counts as none). `what` or
  `details` must say something.
- 400 for a body that isn't that (also another content type, an unknown
  `app` or a version not shaped as above), 413 for a body or a field over
  its limit, 429 `{"error":"…"}` past 5 reports per caller per hour or 300
  a day from everyone (both in memory), 503 without a writable data folder.
- The code is `GLORP-` and 6 characters of Crockford's base32 (no I, L, O
  or U), for the person to whisper to StrawWaffle.
- The log gets one line per report, `report GLORP-XXXXXX: android 0.1.67,
  12345 bytes`: no address and nothing the person wrote.

**What it keeps:** `reports/<code>.json` in the data folder: the code, when
it came (ms) and the fields as sent. Deleted 90 days after it came (checked
hourly, and whenever the reports are listed). No address. Not readable over
HTTP; read them on HomeServer with the binary's own subcommand (the image is
distroless, so there is no shell: run the binary directly). From the folder
with `compose.yaml`:

    docker compose exec glorp-api /glorp-api reports list          one line each, newest first (times UTC)
    docker compose exec glorp-api /glorp-api reports show GLORP-7Q4KX2
    docker compose exec glorp-api /glorp-api reports delete GLORP-7Q4KX2

or `docker exec <container> /glorp-api reports list|show CODE|delete CODE`
with the name `docker compose ps` gives. The code can be given without
`GLORP-` and in lower case. Text from the report is printed with control
characters replaced, so a report can't send escape sequences to the
terminal.

## Who is asking

Every rate limit above keys on the caller's address, in memory only: never
stored, never logged. The service sits directly behind the Cloudflare
tunnel, so that is Cloudflare's `CF-Connecting-IP` header (which Cloudflare
sets itself, over any a caller sends), or the connection's address without
it. `X-Real-IP` and `X-Forwarded-For` are ignored: a caller can send those
through the tunnel. This trusts that the port is reachable through the
tunnel only, or anyone could set the header and pick their own limit.

## Running it

From the repo root (`compose.yaml` there builds this folder):

    docker compose up -d --build

- **Port:** host port `8087` (set `GLORP_API_PORT` to change it), plain
  HTTP to the container's 8080, for the Cloudflare tunnel. The app only
  talks to it over HTTPS.
- **Settings:** environment variables, from `.env` next to `compose.yaml`;
  see `.env.example` (`GLORP_API_PORT`, `ARCHIVE_URL`, `CHAT_URL`, `CHAT_FALLBACK_URL`,
  `GLORP_DGG_CLIENT_ID`, `GLORP_DGG_CLIENT_SECRET`, `GLORP_PUBLIC_URL`).
  The two destiny.gg values are the only secrets; `.env` is ignored by git.
- **Data:** the named volume `glorp-api-data` on `/data` (sync's files,
  `counts.json` and `reports/`, see above). The container's own file system is read-only; the image makes
  `/data` owned by distroless's nonroot user, so a new volume is writable.
  Mentions, conversations and votes keep nothing: a restart starts with chat's backlog.
- **Nothing to do by hand.** It shuts down cleanly on SIGTERM.
- **Resources:** about 11 MB of memory (limited to 128 MB); the build is a
  small Go program on `golang:1.27-alpine`, and the image is distroless.

A deploy that rebuilds on every push to `main` rebuilds this too; Docker's
cache keeps that cheap when `server/` hasn't changed.

## Testing

    docker run --rm -v "$PWD:/src" -w /src golang:1.27-alpine go test ./...

and `go vet ./...` the same way (the Dockerfile runs the tests on every
build too). Sync's tests run against a fake destiny.gg that checks the PKCE
challenge as the site does; the update check's against a fake GitHub and
userscript, never the real ones.
