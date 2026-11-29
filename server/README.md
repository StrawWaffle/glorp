# Glorp API service

The server behind Glorp's mention notifications, movie-night votes and
settings sync. It runs at `https://glorp-api.strawwaffle.dev`.

## Mentions

One anonymous connection to destiny.gg chat, the last two hours of messages
in memory, and an endpoint saying who mentioned a name since a given time.
Glorp asks it in the background for mention notifications, so phones need
no chat connection and no site login for them. Nothing about who asks is
kept, in memory or on disk.

    GET /mentions?nick=<name>&since=<ms>   {"mentions":[{"nick":"…","text":"…","at":1795400612944}]}
    GET /health                            {"connected":true,"messages":161,"since":1795404963119}

A mention is the name as a word (as chat highlights it) in someone else's
message; at most the newest 50 after `since` (default: the last hour). Each
caller may ask 60 times a minute. `/health` answers 503 while chat isn't
connected, which is also Docker's health check.

## Movie-night votes

It also watches chat's broadcasts for dinkdonk.mov's movie-night votes
(every poll and rating opens with a broadcast that is just its link, and
closes after three to five minutes) and tells phones at once:

    GET /votes        {"open":[{"kind":"poll","id":"…","url":"…","title":"…","at":ms}],"nightUntil":ms}
    GET /votes/live   websocket: {"type":"state",…} on connecting, then {"type":"vote","vote":{…}}

`nightUntil` is three hours after the last vote (0 when no night is on).
The live socket carries nothing else, pinged every 30 s; Glorp holds it only
during a movie night. Each vote's title (the poll's question, the rated film)
is read once from its results page on dinkdonk.mov. At most 4 sockets per
caller and 2000 in all; nothing about who listens is kept.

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
The caller IP is Cloudflare's `CF-Connecting-IP` header, which this trusts:
the port must be reachable through the Cloudflare tunnel only, or anyone
could set the header and pick their own limit.

## Running it

From the repo root (`compose.yaml` there builds this folder):

    docker compose up -d --build

- **Port:** host port `8087` (set `GLORP_API_PORT` to change it), plain
  HTTP to the container's 8080, for the Cloudflare tunnel. The app only
  talks to it over HTTPS.
- **Settings:** environment variables, from `.env` next to `compose.yaml`;
  see `.env.example` (`GLORP_API_PORT`, `KEEP`, `CHAT_URL`,
  `GLORP_DGG_CLIENT_ID`, `GLORP_DGG_CLIENT_SECRET`, `GLORP_PUBLIC_URL`).
  The two destiny.gg values are the only secrets; `.env` is ignored by git.
- **Data:** the named volume `glorp-api-data` on `/data` (sync's files, see
  above). The container's own file system is read-only; the image makes
  `/data` owned by distroless's nonroot user, so a new volume is writable.
  Mentions and votes keep nothing: a restart starts with chat's backlog.
- **Nothing to do by hand.** It shuts down cleanly on SIGTERM.
- **Resources:** about 11 MB of memory (limited to 128 MB); the build is a
  small Go program on `golang:1.27-alpine`, and the image is distroless.

A deploy that rebuilds on every push to `main` rebuilds this too; Docker's
cache keeps that cheap when `server/` hasn't changed.

## Testing

    docker run --rm -v "$PWD:/src" -w /src golang:1.27-alpine go test ./...

(the Dockerfile runs the tests on every build too). Sync's tests run
against a fake destiny.gg that checks the PKCE challenge as the site does.
