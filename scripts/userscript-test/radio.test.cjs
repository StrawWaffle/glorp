// The DGG Radio card's requests and polling, on a fake clock, its control of the station's tab, its look and what it says in chat:
//   node scripts/userscript-test/radio.test.cjs
// Runs the "DGG Radio: requests", "remote", "display" and "chat" blocks of pages/userscript/glorp.user.js on their own.
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const root = path.join(__dirname, "..", "..");
const src = fs.readFileSync(path.join(root, "pages/userscript/glorp.user.js"), "utf8");
const start = src.indexOf("  // ---- DGG Radio: requests\n");
const end = src.indexOf("  // ---- end of DGG Radio: requests\n");
assert(start > 0 && end > start, "the DGG Radio: requests block is in the userscript");
const R = new Function(src.slice(start, end) +
  "\nreturn { RADIO_API, RADIO_EVERY, RADIO_JITTER, RADIO_MAX_WAIT, RADIO_WAKE_GAP, RADIO_SEARCHES, radioStationUrl, radioRetryAfter," +
  " radioAnswer, radioErrorText, radioSend, radioSearchWait, radioLink, radioPoller, radioProgress, radioFraction, radioSpot, radioStillHere, radioKeepSpot };")();

let tests = 0;
const queue = [];
function test(name, fn) { queue.push([name, fn]); }

test("the API is the one the header may reach", () => {
  assert.strictEqual(R.RADIO_API, "https://radio-api.strawwaffle.dev");
  assert(/\n\/\/ @connect +radio-api\.strawwaffle\.dev\n/.test(src), "@connect radio-api.strawwaffle.dev");
});

test("station links: main at the site's root, others under /s/", () => {
  assert.strictEqual(R.radioStationUrl("main"), "https://strawwaffle.dev/dgg-radio/");
  assert.strictEqual(R.radioStationUrl("lofi-den"), "https://strawwaffle.dev/dgg-radio/s/lofi-den");
});

test("answers: success, a refusal, Zod's body, a 429 and something that isn't JSON", () => {
  const okay = R.radioAnswer(200, '{"revision":7}', "");
  assert.deepStrictEqual([okay.body.revision, okay.error, okay.wait], [7, null, 0]);
  const refused = R.radioAnswer(409, '{"error":{"code":"QUEUED_ELSEWHERE","message":"Your tracks are waiting in Lofi Den."}}', "");
  assert.deepStrictEqual(refused.error, { code: "QUEUED_ELSEWHERE", message: "Your tracks are waiting in Lofi Den." });
  assert.strictEqual(R.radioErrorText(refused), "Your tracks are waiting in Lofi Den.");
  const zod = R.radioAnswer(400, '{"success":false,"error":{"name":"ZodError","message":"[{\\"code\\":\\"invalid_type\\"}]"}}', "");
  assert.deepStrictEqual(zod.error, { code: "HTTP_400", message: null });
  assert.strictEqual(R.radioErrorText(zod), "That didn't work.");
  const limited = R.radioAnswer(429, '{"error":{"code":"RATE_LIMITED","message":"Too many requests."}}', "content-type: application/json\r\nRetry-After: 12\r\n");
  assert.strictEqual(limited.wait, 12000);
  assert.strictEqual(R.radioErrorText(limited), "Too fast for DGG Radio. Try again in 12 s.");
  assert.strictEqual(R.radioAnswer(429, "", "").wait, 60000, "no Retry-After: a minute");
  const html = R.radioAnswer(502, "<html>Bad gateway</html>", "");
  assert.deepStrictEqual([html.body, html.error.code], [null, "HTTP_502"]);
  assert.strictEqual(R.radioErrorText(html), "DGG Radio couldn't do that just now.");
  assert.strictEqual(R.radioErrorText(R.radioAnswer(401, '{"error":{"code":"AUTH_REQUIRED","message":"Sign in."}}', "")), "Signed out of DGG Radio.");
  assert.strictEqual(R.radioErrorText(null), "Couldn't reach DGG Radio.");
  const long = R.radioAnswer(400, JSON.stringify({ error: { code: "X", message: "a".repeat(300) } }), "");
  assert(long.error.message.length <= 140, "long messages are cut short");
});

test("Retry-After: seconds, any case, capped at an hour", () => {
  assert.strictEqual(R.radioRetryAfter("retry-after: 3"), 3000);
  assert.strictEqual(R.radioRetryAfter("x-a: 1\r\nRETRY-AFTER: 9\r\n"), 9000);
  assert.strictEqual(R.radioRetryAfter("x-retry-after-ish: 9"), 0);
  assert.strictEqual(R.radioRetryAfter("retry-after: 99999"), 3600000);
  assert.strictEqual(R.radioRetryAfter(undefined), 0);
});

test("requests: with the session cookie (anonymous false), writes as JSON", async () => {
  const sent = [];
  const xhr = (o) => { sent.push(o); setTimeout(() => o.onload({ status: 200, responseText: '{"ok":true}', responseHeaders: "" }), 0); };
  const got = await R.radioSend(xhr, "GET", "/api/stations/main/revision");
  assert.strictEqual(got.status, 200);
  await R.radioSend(xhr, "POST", "/api/queue/q1/vote", { value: 1 });
  await R.radioSend(xhr, "PUT", "/api/stations/main/queue/seat");
  const [get, post, put] = sent;
  assert.strictEqual(get.url, "https://radio-api.strawwaffle.dev/api/stations/main/revision");
  assert(sent.every((o) => o.anonymous === false), "every request carries the cookie");
  assert.strictEqual(get.headers["content-type"], undefined);
  assert.strictEqual(get.data, undefined);
  assert.strictEqual(post.headers["content-type"], "application/json");
  assert.strictEqual(post.data, '{"value":1}');
  assert.strictEqual(put.headers["content-type"], "application/json", "every write says JSON");
  assert.strictEqual(put.data, undefined);
  assert.strictEqual(await R.radioSend((o) => o.onerror(), "GET", "/x"), null);
  assert.strictEqual(await R.radioSend((o) => o.ontimeout(), "GET", "/x"), null);
  const limited = await R.radioSend((o) => o.onload({ status: 429, responseText: "", responseHeaders: "retry-after: 4\r\n" }), "GET", "/x");
  assert.strictEqual(limited.wait, 4000);
});

test("search allowance: ten a minute", () => {
  assert.strictEqual(R.RADIO_SEARCHES, 10);
  const now = 1000000;
  const nine = Array.from({ length: 9 }, (_, i) => now - 50000 + i * 1000);
  assert.strictEqual(R.radioSearchWait(nine, now), 0);
  const ten = nine.concat(now - 1000);
  assert.strictEqual(R.radioSearchWait(ten, now), 10000, "until the oldest of the ten is a minute old");
  const old = [now - 120000, now - 90000].concat(nine);
  assert.strictEqual(R.radioSearchWait(old, now), 0, "older than a minute doesn't count");
});

test("links to add, words to search", () => {
  assert.strictEqual(R.radioLink("https://www.youtube.com/watch?v=abc"), "https://www.youtube.com/watch?v=abc");
  assert.strictEqual(R.radioLink("  youtu.be/abc "), "https://youtu.be/abc");
  assert.strictEqual(R.radioLink("soundcloud.com/someone/a-track"), "https://soundcloud.com/someone/a-track");
  assert.strictEqual(R.radioLink("music.youtube.com/watch?v=x"), "https://music.youtube.com/watch?v=x");
  assert.strictEqual(R.radioLink("lofi beats"), null);
  assert.strictEqual(R.radioLink("https://example.com/a b"), null);
});

test("progress: from the start time and length, corrected by the server's clock", () => {
  const cur = { startedAt: "2026-11-29T12:00:00.000Z", media: { durationSeconds: 200 } };
  const start = Date.parse(cur.startedAt);
  // This clock is 30 s behind the server's: 40 s here since the start is 70 s there.
  assert.deepStrictEqual(R.radioProgress(cur, 30000, start + 40000), { elapsed: 70, total: 200 });
  assert.deepStrictEqual(R.radioProgress(cur, 0, start - 5000), { elapsed: 0, total: 200 }, "never before the start");
  assert.deepStrictEqual(R.radioProgress(cur, 0, start + 999999), { elapsed: 200, total: 200 }, "never past the end");
  assert.strictEqual(R.radioProgress(null, 0, start), null, "nothing on air");
  assert.strictEqual(R.radioProgress({ startedAt: null, media: { durationSeconds: 200 } }, 0, start), null, "not started");
  assert.strictEqual(R.radioProgress({ startedAt: cur.startedAt, media: { durationSeconds: 0 } }, 0, start), null, "no length");
  assert.strictEqual(R.radioProgress({ startedAt: "soon", media: { durationSeconds: 9 } }, 0, start), null);
});

test("the card's place: a fraction of the window's room, kept on screen", () => {
  // A 340×120 card at (630, 380) in a 1000×600 window: the room is 660×480.
  const f = R.radioFraction(630, 380, 340, 120, 1000, 600);
  assert(Math.abs(f.x - 630 / 660) < 1e-9 && Math.abs(f.y - 380 / 480) < 1e-9);
  assert.deepStrictEqual(R.radioSpot(f, 340, 120, 1000, 600, null), { x: 630, y: 380 }, "back where it was");
  // The window grows: the same fraction of the new room, so a card in the corner stays in it.
  const corner = R.radioFraction(660, 480, 340, 120, 1000, 600);
  assert.deepStrictEqual(corner, { x: 1, y: 1 });
  assert.deepStrictEqual(R.radioSpot(corner, 340, 120, 1600, 900, null), { x: 1260, y: 780 });
  // Shrunk smaller than the card: pinned to the top left, never off screen.
  assert.deepStrictEqual(R.radioSpot(corner, 340, 120, 300, 100, null), { x: 0, y: 0 });
  // Nothing kept: the fallback (chat's corner), clamped into the window.
  assert.deepStrictEqual(R.radioSpot(undefined, 340, 120, 1000, 600, { x: 900, y: -40 }), { x: 660, y: 0 });
  assert.deepStrictEqual(R.radioSpot({ x: NaN, y: 0 }, 340, 120, 1000, 600, { x: 10, y: 20 }), { x: 10, y: 20 });
  assert.deepStrictEqual(R.radioFraction(-50, 9999, 340, 120, 1000, 600), { x: 0, y: 1 }, "dragged past the edge");
  assert.deepStrictEqual(R.radioFraction(0, 0, 340, 120, 300, 100), { x: 0, y: 0 }, "no room at all");
});

// ---- The poller, on a fake clock.
function clock() {
  let now = 0;
  let timers = [];
  let seq = 0;
  const c = {
    now: () => now,
    later: (fn, ms) => { const t = { id: ++seq, at: now + ms, fn }; timers.push(t); return t.id; },
    cancel: (id) => { timers = timers.filter((t) => t.id !== id); },
    pending: () => timers.map((t) => t.at - now),
    async run(ms) {
      const until = now + ms;
      for (;;) {
        await flush();
        timers.sort((a, b) => a.at - b.at || a.id - b.id);
        const t = timers[0];
        if (!t || t.at > until) break;
        timers.shift();
        now = t.at;
        t.fn();
      }
      now = until;
      await flush();
    },
  };
  return c;
}
async function flush() { for (let i = 0; i < 10; i++) await Promise.resolve(); }

/** A poller on the fake clock, against a station whose revision is [server.revision]. */
function rig(opts = {}) {
  const c = clock();
  const server = { revision: 5, visible: true, eager: false, asked: [], snapshots: 0, troubles: [], answers: [] };
  const answer = (kind) => {
    server.asked.push({ kind, at: c.now() });
    const forced = server.answers.shift();
    if (forced !== undefined) return Promise.resolve(forced);
    return Promise.resolve({ status: 200, body: { revision: server.revision }, error: null, wait: 0 });
  };
  const p = R.radioPoller({
    revision: () => answer("revision"),
    snapshot: () => answer("snapshot"),
    visible: () => server.visible,
    eager: () => server.eager,
    onSnapshot: () => { server.snapshots++; },
    onTrouble: (a) => { server.troubles.push(a); },
    now: c.now, later: c.later, cancel: c.cancel,
    every: opts.every || (() => R.RADIO_EVERY + Math.random() * R.RADIO_JITTER),
  });
  const kinds = (from) => server.asked.filter((a) => a.at >= (from || 0)).map((a) => a.kind);
  return { c, server, p, kinds };
}

test("polls the revision every 15 to 20 s, and the station only when it moves", async () => {
  const { c, server, p, kinds } = rig();
  assert(R.RADIO_EVERY === 15000 && R.RADIO_EVERY + R.RADIO_JITTER === 20000);
  p.start();
  await c.run(0);
  assert.deepStrictEqual(kinds(), ["snapshot"], "the station first");
  const gaps = [];
  for (let i = 0; i < 20; i++) {
    const before = c.pending();
    assert.strictEqual(before.length, 1, "one step waits");
    gaps.push(before[0]);
    await c.run(before[0]);
  }
  assert(gaps.every((g) => g >= 15000 && g <= 20000), "15 to 20 s apart: " + gaps.join());
  assert.strictEqual(kinds().filter((k) => k === "snapshot").length, 1, "no more snapshots while the revision stays");
  const t = c.now();
  server.revision = 6;
  await c.run(20000);
  assert.deepStrictEqual(kinds(t + 1), ["revision", "snapshot"]);
  await c.run(40000);
  assert.strictEqual(kinds(t + 1).filter((k) => k === "snapshot").length, 1, "one snapshot per change");
  assert.strictEqual(server.snapshots, 2);
});

test("hidden: stops asking; shown again: asks at once, but not twice in five seconds", async () => {
  const { c, server, p, kinds } = rig({ every: () => 15000 });
  p.start();
  await c.run(15000);
  server.visible = false;
  const t = c.now();
  await c.run(120000);
  assert.deepStrictEqual(kinds(t + 1), [], "nothing while hidden");
  assert.deepStrictEqual(c.pending(), [], "no timer left running");
  server.visible = true;
  p.wake();
  await c.run(0);
  assert.deepStrictEqual(kinds(t + 1), ["revision"], "at once");
  p.wake();
  await c.run(0);
  assert.strictEqual(kinds(t + 1).length, 1, "a second wake straight after waits");
  assert.deepStrictEqual(c.pending(), [R.RADIO_WAKE_GAP]);
  await c.run(R.RADIO_WAKE_GAP);
  assert.strictEqual(kinds(t + 1).length, 2);
});

test("a 429 waits as long as Retry-After says; errors back off, doubling, then reset", async () => {
  const { c, server, p, kinds } = rig({ every: () => 15000 });
  p.start();
  await c.run(0);
  server.answers.push({ status: 429, body: null, error: { code: "RATE_LIMITED", message: null }, wait: 90000 });
  await c.run(15000);
  assert.deepStrictEqual(c.pending(), [90000], "Retry-After: 90 s");
  p.wake();
  p.refresh();
  await c.run(89000);
  assert.strictEqual(server.asked.filter((a) => a.at > 15000).length, 0, "nothing sooner, wake and refresh included");
  await c.run(1000);
  assert.deepStrictEqual(kinds(15001), ["snapshot"], "then the refresh asked for");
  // Errors: 30 s, 60 s, 120 s, 240 s, then at most five minutes.
  for (let i = 0; i < 6; i++) server.answers.push(null);
  const waits = [];
  await c.run(15000);
  for (let i = 0; i < 6; i++) { waits.push(c.pending()[0]); await c.run(c.pending()[0]); }
  assert.deepStrictEqual(waits, [30000, 60000, 120000, 240000, R.RADIO_MAX_WAIT, R.RADIO_MAX_WAIT]);
  assert.deepStrictEqual(c.pending(), [15000], "an answer: back to the usual step");
  assert.strictEqual(server.troubles.length, 7);
});

test("refresh: the station at once, or straight after the step under way", async () => {
  const { c, server, p, kinds } = rig({ every: () => 15000 });
  p.start();
  await c.run(0);
  await c.run(3000);
  p.refresh();
  await c.run(0);
  assert.deepStrictEqual(kinds(1), ["snapshot"]);
  assert.deepStrictEqual(c.pending(), [15000], "then the usual step");
  // A refresh while a step is out: the snapshot follows as soon as it's back.
  let release;
  server.answers.push(new Promise((r) => { release = r; }).then(() => ({ status: 200, body: { revision: 5 }, error: null, wait: 0 })));
  await c.run(15000);
  p.refresh();
  release();
  await c.run(0);
  assert.deepStrictEqual(kinds(c.now()), ["revision", "snapshot"], "the snapshot straight after the revision, at the same moment");
});

test("eager (after the sign-in link): the station every step; stop: nothing more", async () => {
  const { c, server, p, kinds } = rig({ every: () => 15000 });
  server.eager = true;
  p.start();
  await c.run(45000);
  assert.deepStrictEqual(kinds(), ["snapshot", "snapshot", "snapshot", "snapshot"]);
  server.eager = false;
  await c.run(15000);
  assert.deepStrictEqual(kinds().slice(-1), ["revision"]);
  p.stop();
  const n = server.asked.length;
  await c.run(600000);
  assert.strictEqual(server.asked.length, n);
  assert.deepStrictEqual(c.pending(), []);
});

// ---- The station's tab, controlled by postMessage ("DGG Radio: remote")
const rStart = src.indexOf("  // ---- DGG Radio: remote\n");
const rEnd = src.indexOf("  // ---- end of DGG Radio: remote\n");
assert(rStart > 0 && rEnd > rStart, "the DGG Radio: remote block is in the userscript");
const M = new Function(src.slice(rStart, rEnd) +
  "\nreturn { RADIO_ORIGIN, RADIO_WINDOW, RADIO_REMOTE_LIVE, RADIO_REMOTE_PING, RADIO_VOLUME_EVERY, radioRemoteRead, radioRemote," +
  " radioRemoteOpen, radioRemoteGone, radioRemoteLive, radioRemoteTake, radioRemoteSend, radioThrottle, radioRemoteOurs, radioRemoteWhy };")();

const SITE = "https://strawwaffle.dev";
const goodState = () => ({ type: "dgg-radio:state", version: 1, state: "playing", station: { slug: "main", name: "DGG Radio" },
  track: { title: "Song", artist: "Band", provider: "youtube", mine: true }, volume: 0.4, muted: false, snoozed: false, canSkip: true, error: null });
function tab() { const sent = []; return { closed: false, sent, postMessage(m, o) { sent.push([m, o]); } }; }

test("remote: the station's own site and tab name; a minute to stay connected, asked every 20 s", () => {
  assert.strictEqual(M.RADIO_ORIGIN, "https://strawwaffle.dev");
  assert.strictEqual(M.RADIO_WINDOW, "dgg-radio");
  assert.strictEqual(M.RADIO_REMOTE_LIVE, 60000);
  assert(M.RADIO_REMOTE_PING < M.RADIO_REMOTE_LIVE / 2, "two asks fit in the minute");
  assert.strictEqual(M.RADIO_VOLUME_EVERY, 100);
});

test("remote: reads a state, a hello and a skip result from the station's site", () => {
  assert.deepStrictEqual(M.radioRemoteRead(goodState(), SITE), { type: "state", state: "playing", station: { slug: "main", name: "DGG Radio" },
    track: { title: "Song", artist: "Band", provider: "youtube", mine: true }, volume: 0.4, muted: false, snoozed: false, canSkip: true, error: null });
  assert.deepStrictEqual(M.radioRemoteRead(Object.assign(goodState(), { state: "idle", track: null, station: null }), SITE).track, null);
  assert.strictEqual(M.radioRemoteRead(Object.assign(goodState(), { state: "error", error: "Can't play." }), SITE).error, "Can't play.");
  assert.deepStrictEqual(M.radioRemoteRead({ type: "dgg-radio:hello", version: 1 }, SITE), { type: "hello" });
  assert.deepStrictEqual(M.radioRemoteRead({ type: "dgg-radio:skip-result", version: 1, ok: true, error: null }, SITE), { type: "skip", ok: true, error: null });
  assert.deepStrictEqual(M.radioRemoteRead({ type: "dgg-radio:skip-result", version: 1, ok: false, error: "Not yours." }, SITE), { type: "skip", ok: false, error: "Not yours." });
  assert.strictEqual(M.radioRemoteRead({ type: "dgg-radio:skip-result", version: 1, ok: false, error: null }, SITE).error, "The skip didn't work.");
  const long = M.radioRemoteRead(Object.assign(goodState(), { track: { title: "t".repeat(1000), artist: "", provider: "soundcloud", mine: false } }), SITE);
  assert.strictEqual(long.track.title.length, 300, "long titles are cut short");
});

test("remote: ignores other sites, other versions and anything malformed", () => {
  const bad = (change, origin) => M.radioRemoteRead(Object.assign(goodState(), change), origin || SITE);
  assert.strictEqual(bad({}, "https://www.destiny.gg"), null);
  assert.strictEqual(bad({}, "https://evil.example"), null);
  assert.strictEqual(bad({}, "http://strawwaffle.dev"), null);
  assert.strictEqual(bad({}, "https://strawwaffle.dev.evil.example"), null);
  assert.strictEqual(bad({ version: 2 }), null);
  assert.strictEqual(bad({ version: "1" }), null);
  assert.strictEqual(bad({ type: "dgg-radio:ready" }), null);
  assert.strictEqual(bad({ state: "dancing" }), null);
  assert.strictEqual(bad({ volume: 1.5 }), null);
  assert.strictEqual(bad({ volume: NaN }), null);
  assert.strictEqual(bad({ volume: "0.4" }), null);
  assert.strictEqual(bad({ muted: 0 }), null);
  assert.strictEqual(bad({ snoozed: undefined }), null);
  assert.strictEqual(bad({ canSkip: "yes" }), null);
  assert.strictEqual(bad({ error: 5 }), null);
  assert.strictEqual(bad({ track: { title: "x", artist: "y", provider: "vimeo", mine: false } }), null);
  assert.strictEqual(bad({ track: { title: "x", artist: "y", provider: "youtube" } }), null);
  assert.strictEqual(bad({ track: "Song" }), null);
  assert.strictEqual(bad({ station: { slug: 1, name: "x" } }), null);
  assert.strictEqual(M.radioRemoteRead(null, SITE), null);
  assert.strictEqual(M.radioRemoteRead("dgg-radio:hello", SITE), null);
  assert.strictEqual(M.radioRemoteRead({ type: "dgg-radio:hello" }, SITE), null);
  assert.strictEqual(M.radioRemoteRead({ type: "dgg-radio:skip-result", version: 1, ok: "true" }, SITE), null);
});

test("remote: only the tab the card opened counts, and it's live for a minute after it last spoke", () => {
  const rem = M.radioRemote(), mine = tab(), other = tab();
  M.radioRemoteOpen(rem, mine);
  assert.strictEqual(M.radioRemoteLive(rem, 1000), false, "opened but silent: not yet");
  const state = M.radioRemoteRead(goodState(), SITE);
  assert.strictEqual(M.radioRemoteTake(rem, other, state, 1000), null, "another window's state");
  assert.strictEqual(M.radioRemoteTake(rem, mine, M.radioRemoteRead({ type: "dgg-radio:hello", version: 1 }, SITE), 1000), "hello");
  assert.strictEqual(M.radioRemoteLive(rem, 1000), true);
  assert.strictEqual(M.radioRemoteTake(rem, mine, state, 5000), "state");
  assert.strictEqual(rem.state, state);
  assert.strictEqual(M.radioRemoteLive(rem, 5000 + 59999), true);
  assert.strictEqual(M.radioRemoteLive(rem, 5000 + 60000), false, "a minute without a word");
  assert.strictEqual(M.radioRemoteTake(rem, mine, null, 9000), null, "a message that didn't read");
  M.radioRemoteTake(rem, mine, state, 70000);
  mine.closed = true;
  assert.strictEqual(M.radioRemoteLive(rem, 70000), false, "a closed tab");
  assert.strictEqual(M.radioRemoteGone(rem), true);
});

test("remote: a hello takes the tab back after this page reloaded, but never steals a live one", () => {
  const rem = M.radioRemote(), radioTab = tab(), second = tab();
  const hello = M.radioRemoteRead({ type: "dgg-radio:hello", version: 1 }, SITE);
  const state = M.radioRemoteRead(goodState(), SITE);
  assert.strictEqual(M.radioRemoteTake(rem, radioTab, state, 1000), null, "a state alone doesn't adopt a tab");
  assert.strictEqual(M.radioRemoteTake(rem, radioTab, hello, 1000), "hello");
  assert.strictEqual(rem.handle, radioTab);
  assert.strictEqual(M.radioRemoteTake(rem, second, hello, 2000), null, "a second tab while the first is live");
  assert.strictEqual(rem.handle, radioTab);
  assert.strictEqual(M.radioRemoteTake(rem, second, hello, 1000 + 60000), "hello", "the first went quiet");
  assert.strictEqual(rem.handle, second);
  assert.strictEqual(rem.state, null, "a new tab's state is unknown until it says");
  assert.strictEqual(M.radioRemoteTake(rem, null, hello, 70000), null, "no source");
});

test("remote: commands go to the tab, addressed to the station's site only", () => {
  const rem = M.radioRemote(), radioTab = tab();
  assert.strictEqual(M.radioRemoteSend(rem, "play"), false, "no tab yet");
  M.radioRemoteOpen(rem, radioTab);
  assert.strictEqual(M.radioRemoteSend(rem, "play"), true);
  M.radioRemoteSend(rem, "set-volume", { volume: 0.25 });
  M.radioRemoteSend(rem, "get-state");
  assert.deepStrictEqual(radioTab.sent, [
    [{ type: "dgg-radio:play", version: 1 }, SITE],
    [{ type: "dgg-radio:set-volume", version: 1, volume: 0.25 }, SITE],
    [{ type: "dgg-radio:get-state", version: 1 }, SITE],
  ]);
  radioTab.closed = true;
  assert.strictEqual(M.radioRemoteSend(rem, "pause"), false, "a closed tab");
  const throwing = M.radioRemote();
  M.radioRemoteOpen(throwing, { closed: false, postMessage() { throw new Error("gone"); } });
  assert.strictEqual(M.radioRemoteSend(throwing, "pause"), false);
});

test("remote: the slider's volume goes at most ten times a second, and the last value always goes", () => {
  let now = 0;
  const timers = [];
  const sent = [];
  const send = M.radioThrottle((v) => sent.push([now, v]), 100, () => now,
    (fn, ms) => { const t = { at: now + ms, fn }; timers.push(t); return t; }, () => {});
  const advance = (ms) => {
    const until = now + ms;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      const t = timers[0];
      if (!t || t.at > until) break;
      timers.shift(); now = t.at; t.fn();
    }
    now = until;
  };
  // A drag: a value every 16 ms for half a second.
  for (let i = 0; i <= 30; i++) { send(i / 100); advance(16); }
  advance(500);
  assert.deepStrictEqual(sent[0], [0, 0], "the first at once");
  assert.strictEqual(sent.at(-1)[1], 0.3, "the last value");
  assert(sent.length <= 7 && sent.length >= 5, "about ten a second: " + sent.length);
  for (let i = 1; i < sent.length; i++) assert(sent[i][0] - sent[i - 1][0] >= 100, "at least 100 ms apart");
  advance(1000);
  send(0.9);
  assert.deepStrictEqual(sent.at(-1), [now, 0.9], "after a pause, at once again");
});

test("remote: the card opens the station by name and empty first, and answers a hello with get-state", () => {
  assert(/r\.win\.open\("", RADIO_WINDOW\)/.test(src), "opened by name from the card's window (the top page on bigscreen)");
  assert(/if \(fresh\) w\.location\.href = radioStationUrl\(r\.slug\)/.test(src), "a new tab is pointed at the station");
  assert(/if \(got === "hello"\) radioRemoteSend\(r\.remote, "get-state"\)/.test(src));
  assert(/wins\.forEach\(function \(w\) \{ on\(w, "message"/.test(src), "listens on the card's page (the tab's opener) and on chat's own window");
  assert(!/postMessage\([^)]*"\*"\)/.test(src.slice(rStart)), "never posts to any origin");
});

test("remote: says why a message was turned away, and leaves other messages alone", () => {
  assert.strictEqual(M.radioRemoteOurs({ event: "infoDelivery" }, "https://www.youtube.com"), false, "a player's own messages");
  assert.strictEqual(M.radioRemoteOurs("x", "https://www.destiny.gg"), false);
  assert.strictEqual(M.radioRemoteOurs({ type: "dgg-radio:state" }, "https://evil.example"), true, "a DGG Radio type from anywhere");
  assert.strictEqual(M.radioRemoteOurs("anything", SITE), true, "anything from the station's site");
  assert.strictEqual(M.radioRemoteWhy(goodState(), SITE), null);
  assert.strictEqual(M.radioRemoteWhy({ type: "dgg-radio:hello", version: 1 }, SITE), null);
  assert.strictEqual(M.radioRemoteWhy(goodState(), "https://evil.example"), "from another site");
  assert.strictEqual(M.radioRemoteWhy({ event: "x" }, SITE), "not a DGG Radio message");
  assert.strictEqual(M.radioRemoteWhy(Object.assign(goodState(), { version: 2 }), SITE), "another version");
  assert.strictEqual(M.radioRemoteWhy(Object.assign(goodState(), { volume: 7 }), SITE), "unknown or malformed");
  assert.strictEqual(M.radioRemoteWhy({ type: "dgg-radio:nope", version: 1 }, SITE), "unknown or malformed");
});

test("remote: the card writes its connection to Glorp's log, types and origins only", () => {
  const ui = src.slice(src.indexOf("  // ---- DGG Radio: the station's tab\n"), src.indexOf("  // ---- end of DGG Radio: the station's tab\n"));
  for (const line of ["open: new tab", "open: found the tab by name", "open: blocked by the browser", "heard hello", "heard state: ", "the tab was closed", "rejected "])
    assert(ui.includes(line), "logs " + line);
  const calls = ui.match(/diag\("radio", [^;]*\);/g) || [];
  assert(calls.length >= 8, "radio lines: " + calls.length);
  for (const c of calls) assert(!/e\.data\b|\.title|\.artist|\.track|nick|token/.test(c), "no message contents in " + c);
  assert(/diagLog\.lines\("radio"\)\.slice\(-30\)/.test(ui), "Connection details shows the radio's last 30 lines");
});

test("the revision's body goes to onRevision, which carries who's listening", async () => {
  const c = clock();
  const seen = [];
  const p = R.radioPoller({
    revision: () => Promise.resolve({ status: 200, body: { revision: 5, listeners: { count: 2, tag: "ab12cd34" } }, error: null, wait: 0 }),
    snapshot: () => Promise.resolve({ status: 200, body: { revision: 5 }, error: null, wait: 0 }),
    visible: () => true, eager: () => false, onSnapshot: () => {}, onTrouble: () => {},
    onRevision: (body) => seen.push(body.listeners),
    now: c.now, later: c.later, cancel: c.cancel, every: () => 15000,
  });
  p.start();
  await c.run(15000);
  assert.deepStrictEqual(seen, [{ count: 2, tag: "ab12cd34" }]);
  p.stop();
});

// ---- The card's look and what it says in chat: the "DGG Radio: display" and "DGG Radio: chat" blocks.
const dStart = src.indexOf("  // ---- DGG Radio: display\n");
const dEnd = src.indexOf("  // ---- end of DGG Radio: chat\n");
assert(dStart > 0 && dEnd > dStart, "the display and chat blocks are in the userscript");
const D = new Function(src.slice(dStart, dEnd) +
  "\nreturn { RADIO_PIXELS, RADIO_FONT, RADIO_GLYPH_MISSING, RADIO_DOT, RADIO_STEP, RADIO_NOTE_FRESH, radioPixelPath, radioPixelSvg," +
  " radioDisplayText, radioDisplayLine, radioGlyph, radioStrip, radioWindow, radioTruncate, radioLamp, radioNotices, radioNoticeParts, radioListening, radioListeners, radioListenersSummary };")();
const text = (parts) => parts.map((p) => typeof p === "string" ? p : p.b).join("");

test("pixel icons: whole grids of lit squares, crisp, in the text's colour", () => {
  const want = ["up", "upFull", "down", "downFull", "heart", "heartFull", "chevron", "play", "pause", "silent", "minus", "queue", "tower", "open", "plus", "x", "grip"];
  for (const name of want) {
    const rows = D.RADIO_PIXELS[name];
    assert(rows, "icon " + name);
    assert.strictEqual(rows.length, 12, name + " is 12 rows");
    assert(rows.every((r) => r.length === 12 && /^[.#]+$/.test(r)), name + " is 12 wide, lit or not");
    assert(rows.some((r) => r.includes("#")), name + " draws something");
  }
  assert(D.RADIO_PIXELS.tower16.length === 16 && D.RADIO_PIXELS.tower16.every((r) => r.length === 16), "the bar's tower is 16x16");
  assert(D.RADIO_PIXELS.tower10.length === 10 && D.RADIO_PIXELS.tower10.every((r) => r.length === 10), "the tools row tower is 10x10, shown at 20 px");
  // The thumbs down is the thumbs up turned half way round.
  assert.deepStrictEqual(D.RADIO_PIXELS.down, D.RADIO_PIXELS.up.slice().reverse().map((r) => r.split("").reverse().join("")));
  // Filled versions cover their outlines.
  for (const [a, b] of [["up", "upFull"], ["heart", "heartFull"]]) {
    D.RADIO_PIXELS[a].forEach((row, y) => [...row].forEach((ch, x) => { if (ch === "#") assert.strictEqual(D.RADIO_PIXELS[b][y][x], "#", b + " covers " + a + " at " + x + "," + y); }));
  }
  assert.strictEqual(D.radioPixelPath([".##.", "#..#"]), "M1 0h2v1h-2zM0 1h1v1h-1zM3 1h1v1h-1z", "a run is one rectangle");
  const svg = D.radioPixelSvg(D.RADIO_PIXELS.tower);
  assert(/viewBox="0 0 12 12"/.test(svg) && /shape-rendering="crispEdges"/.test(svg) && /fill="currentColor"/.test(svg));
  assert(!/stroke|gradient|filter/.test(svg), "flat: no strokes, gradients or filters");
  // Shown only at whole multiples of the grid.
  const sizes = src.match(/\.glorp-radio svg\{[^}]*\}|#glorp-radio-btn svg\{[^}]*\}|\.glorp-radio-mark svg\{[^}]*\}|#chat-glorp-radio-btn \.btn-icon\{width[^}]*\}/g) || [];
  assert(sizes.length >= 4, "icon sizes found: " + sizes.length);
  for (const css of sizes) for (const m of css.match(/(?:width|height):(\d+)px/g) || []) assert([12, 16, 20, 24].includes(+m.match(/\d+/)[0]), "whole-grid size: " + css);
});

test("display font: 5x7 capitals, digits and punctuation; accents dropped; a box for anything else", () => {
  for (const [ch, g] of Object.entries(D.RADIO_FONT)) assert(/^[01]{35}$/.test(g), "glyph " + ch);
  for (const ch of "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .,!?:;'\"()[]{}<>&/\\+=_#@%*$~|^`-·") assert(D.RADIO_FONT[ch], "has " + JSON.stringify(ch));
  assert.strictEqual(D.radioDisplayText("Beyoncé – Halo…"), "BEYONCE - HALO...");
  assert.strictEqual(D.radioDisplayText("Straße  ‘x’"), "STRASSE 'X'");
  assert.strictEqual(D.radioGlyph("漢"), D.RADIO_GLYPH_MISSING);
  assert.notStrictEqual(D.radioGlyph("O"), D.RADIO_GLYPH_MISSING);
});

test("display strip: five columns and a gap per letter, going round only when it's wider than the display", () => {
  const strip = D.radioStrip("I-");
  assert.strictEqual(strip.length, 12);
  assert.deepStrictEqual(strip.slice(0, 6), [0, 0b1000001, 0b1111111, 0b1000001, 0, 0], "an I, top row first");
  assert.deepStrictEqual(strip.slice(6), [8, 8, 8, 8, 8, 0], "a dash across the middle row");
  assert.deepStrictEqual(D.radioWindow([1, 2, 3], 5, 0), [1, 2, 3, 0, 0], "fits: dark after it");
  assert.deepStrictEqual(D.radioWindow([1, 2, 3, 4, 5, 6], 4, 4), [5, 6, 1, 2], "wider: comes round");
  assert.strictEqual(D.radioTruncate("Short", 40), "SHORT");
  assert.strictEqual(D.radioTruncate("A much longer title", 47), "A MUCH..", "eight letters fit: six and two dots");
  assert(D.RADIO_DOT >= 2 && D.RADIO_STEP >= 60, "a dot pitch and a calm scroll");
});

test("display: still with reduced motion, and only scrolling while the card and the tab show", () => {
  const ui = src.slice(src.indexOf("  function radioDisplay(canvas, box, r) {"), src.indexOf("  /** The card, drawn again from what's known"));
  assert(/prefers-reduced-motion: reduce/.test(ui), "asks for reduced motion");
  assert(/radioTruncate\(d\.text, d\.cols\)/.test(ui), "cut short instead of scrolling");
  assert(/!r\.card\.hidden && radioVisible\(\)/.test(ui), "only while the card and the tab show");
  assert(/clearInterval\(d\.timer\)/.test(ui), "stops its timer");
});

test("the display says silent until the next track in place of the title, and the title again after", () => {
  const playing = { state: "playing", snoozed: false }, silent = { state: "playing", snoozed: true };
  assert.strictEqual(D.radioDisplayLine("SNOWFALL \u00b7 PAPER LANTERNS", true, silent), "Silent until next track");
  assert.strictEqual(D.radioDisplayLine("SNOWFALL \u00b7 PAPER LANTERNS", true, playing), "SNOWFALL \u00b7 PAPER LANTERNS");
  assert.strictEqual(D.radioDisplayLine("SNOWFALL", false, silent), "SNOWFALL", "no live tab: the title");
  assert.strictEqual(D.radioDisplayLine(null, true, silent), null, "nothing on air: the card's own line");
});

test("the lamp: green while the tab plays, amber while it's linked but gone quiet, grey with no tab", () => {
  assert.strictEqual(D.radioLamp(true, { state: "playing", snoozed: false }), "live");
  assert.strictEqual(D.radioLamp(true, { state: "playing", snoozed: true }), "live", "silent until the next track is still linked and playing");
  assert.strictEqual(D.radioLamp(true, { state: "paused", snoozed: false }), "quiet");
  assert.strictEqual(D.radioLamp(true, { state: "error", snoozed: false }), "quiet");
  assert.strictEqual(D.radioLamp(false, { state: "playing", snoozed: false }), "off");
  assert.strictEqual(D.radioLamp(true, null), "off");
});

// A snapshot with [cur] on air; the server's clock at T0.
const T0 = Date.parse("2026-11-30T12:00:00Z");
const item = (id, title, startAgo, len, by) => ({ id, media: { title, artist: "Paper Lanterns", durationSeconds: len }, startedAt: new Date(T0 - startAgo).toISOString(), requestedBy: by || null });
const snap = (cur, onAir = true) => ({ onAir, current: cur });
const PINE = { id: "u-pine", username: "Pinecone42" }, ME = { id: "u-me", username: "Kettle" };

test("notices: none for the track already playing when the card started, or for the same track", () => {
  const a = item("q1", "Snowfall", 30000, 200, PINE);
  assert.deepStrictEqual(D.radioNotices(null, snap(a), ME.id, T0, 0), [], "the first snapshot is the baseline");
  assert.deepStrictEqual(D.radioNotices(snap(a), snap(Object.assign({}, a, { upvotes: 3 })), ME.id, T0, 0), [], "same track, a vote");
});

test("notices: the next track, and who asked for it", () => {
  const a = item("q1", "Snowfall", 200000, 200, PINE), b = item("q2", "Morning Tram", 1000, 187, PINE);
  const n = D.radioNotices(snap(a), snap(b), ME.id, T0, 0);
  assert.deepStrictEqual(n, [{ kind: "now", title: "Morning Tram", artist: "Paper Lanterns", by: "Pinecone42" }], "a track that played out isn't a skip");
  assert.strictEqual(text(D.radioNoticeParts(n[0])), "♪ Now playing Morning Tram by Paper Lanterns · requested by Pinecone42");
  const hidden = D.radioNotices(snap(a), snap(item("q2", "Morning Tram", 1000, 187, null)), ME.id, T0, 0)[0];
  assert.strictEqual(text(D.radioNoticeParts(hidden)), "♪ Now playing Morning Tram by Paper Lanterns", "no requester when the station hides it");
});

test("notices: a skip as the station tells it, with who; your own request says so", () => {
  const a = item("q1", "Snowfall", 40000, 214, PINE), mine = item("q2", "Paper Boats", 0, 233, ME);
  const ended = (skip, endedBy = "skipped", id = "q1") => ({ id, title: "Snowfall", artist: "Paper Lanterns", finishedAt: new Date(T0 - 1000).toISOString(), endedBy, skip });
  const after = (previous, cur = mine) => Object.assign(snap(cur), { previous });
  const said = (previous, cur) => D.radioNotices(snap(a), after(previous, cur), ME.id, T0, 0).map((n) => text(D.radioNoticeParts(n)));
  assert.deepStrictEqual(said(ended({ kind: "requester", by: "Pinecone42" })), ["\u266a Snowfall was skipped by its requester", "\u266a Your request Paper Boats is playing"]);
  assert.deepStrictEqual(said(ended({ kind: "moderator", by: "SomeMod" }))[0], "\u266a Snowfall was skipped by SomeMod");
  assert.deepStrictEqual(said(ended({ kind: "vote", by: null }))[0], "\u266a Snowfall was voted off");
  assert.deepStrictEqual(said(ended({ kind: "rule", by: "SomeMod" }))[0], "\u266a Snowfall was blocked by SomeMod");
  assert.deepStrictEqual(said(ended(null))[0], "\u266a Snowfall was skipped", "a skip from before the station kept who");
  // Played out: no skip line, whatever its timing. Ended early but the station says finished: none either.
  assert.deepStrictEqual(said(ended(null, "finished")), ["\u266a Your request Paper Boats is playing"]);
  // The station's last track isn't the one the card saw (it missed one): nothing about it.
  assert.deepStrictEqual(said(ended({ kind: "vote", by: null }, "skipped", "q0")), ["\u266a Your request Paper Boats is playing"]);
  // Skipped and nothing after it.
  assert.deepStrictEqual(said(ended({ kind: "vote", by: null }), null), ["\u266a Snowfall was voted off"]);
  // Learned of long after (the tab was hidden): not news.
  assert.deepStrictEqual(D.radioNotices(snap(a), after(ended({ kind: "vote", by: null }), null), ME.id, T0 + 5 * 60000, 0), []);
  // No previous in the snapshot (an older station): no skip line.
  assert.deepStrictEqual(D.radioNotices(snap(a), snap(mine), ME.id, T0, 0).map((x) => x.kind), ["mine"]);
});

test("notices: a track that started long before the card saw it isn't news (back from a hidden tab)", () => {
  const a = item("q1", "Snowfall", 900000, 214, PINE), b = item("q2", "Morning Tram", 120000, 187, PINE);
  assert.deepStrictEqual(D.radioNotices(snap(a), snap(b), ME.id, T0, 0), []);
  // The server's clock, not this one, says how long ago.
  const played = item("q2", "Morning Tram", 185000, 187, PINE), c = item("q3", "Lighthouse", 1000, 187, PINE);
  assert.deepStrictEqual(D.radioNotices(snap(played), snap(c), ME.id, T0 - 3 * 60000, 3 * 60000).map((x) => x.kind), ["now"]);
});

test("listening: the linked tab's word first (snoozed counts), else your name on the station's list", () => {
  const names = D.radioListeners({ count: 2, nicks: ["MoonPie", "Kettle"] });
  assert.deepStrictEqual(names.names, ["MoonPie", "Kettle"]);
  assert(names.set.has("kettle") && names.set.has("moonpie"));
  assert.strictEqual(D.radioListening({ state: "playing", snoozed: false }, null, "Kettle"), true);
  assert.strictEqual(D.radioListening({ state: "playing", snoozed: true }, null, "Kettle"), true);
  assert.strictEqual(D.radioListening({ state: "paused", snoozed: false }, names.set, "Kettle"), false, "a paused tab wins over the list");
  assert.strictEqual(D.radioListening(null, names.set, "KETTLE"), true);
  assert.strictEqual(D.radioListening(null, names.set, "Acorn"), false);
  assert.strictEqual(D.radioListening(null, names.set, null), false, "signed out of DGG Radio");
  assert.strictEqual(D.radioListening(null, null, "Kettle"), false);
  assert.strictEqual(D.radioListeners({ nicks: "x" }), null);
  assert.deepStrictEqual(D.radioListeners({ nicks: ["a", 3, "", "b".repeat(65), "c"] }).names, ["a", "c"], "names only");
  // A station that follows a stream adds the chatters watching it: counted, marked, told apart.
  const both = D.radioListeners({ count: 3, nicks: ["MoonPie"], watching: ["Zebra", 7, "Acorn"] });
  assert.deepStrictEqual(both.names, ["MoonPie", "Zebra", "Acorn"]);
  assert(both.set.has("zebra") && both.set.has("moonpie"));
  assert(both.watching.has("acorn") && !both.watching.has("moonpie"));
  assert.strictEqual(D.radioListening(null, both.set, "Zebra"), true, "watching the stream counts as listening");
  assert.strictEqual(both.count, 3, "the API's count");
});

test("the count: each person once, the site and the stream apart, everything in the tooltip", () => {
  const l = D.radioListeners({ count: 7, site: 5, stream: 2, nicks: ["MoonPie", "Kettle"], watching: ["Acorn", "Zebra", "Pine"] });
  assert.deepStrictEqual([l.count, l.site, l.stream], [7, 5, 2]);
  assert.strictEqual(D.radioListenersSummary(l, "DGG Radio"), [
    "7 with DGG Radio",
    "5 on the site: MoonPie and Kettle, and 3 not named (signed out, paused, or not shown as listening)",
    "2 watching its stream in destiny.gg chat: Acorn, Zebra and Pine (1 of them also on the site, counted once)",
  ].join("\n"));
  const old = D.radioListeners({ nicks: ["MoonPie"], watching: ["Acorn"] });
  assert.deepStrictEqual([old.count, old.site, old.stream], [2, 1, 1], "without the counts, the names");
  assert.strictEqual(D.radioListenersSummary(D.radioListeners({ count: 1, site: 1, stream: 0, nicks: [], watching: [] }), "X"),
    "1 with X\n1 on the site: 1 not named (signed out, paused, or not shown as listening)\nNobody watching its stream in destiny.gg chat");
});

test("chat: notices only while listening and as each switch says; marks a set lookup per line; the button by chat", () => {
  const take = src.slice(src.indexOf("  function radioTake(snap) {"), src.indexOf("  function radioSignedOut()"));
  assert(/notes\.length && radioListeningNow\(\)/.test(take), "only while listening");
  assert(/radioNoteOn\(n\.kind\)/.test(take), "each kind can be turned off");
  for (const key of ["radioNoteNow", "radioNoteSkip", "radioNoteMine"]) assert(src.includes('"' + key + '"'), "setting " + key);
  const mark = src.slice(src.indexOf("  function radioMark(msg) {"), src.indexOf("  /** Every line in chat again, when the list changed"));
  assert(/set\.has\(/.test(mark), "a set lookup");
  assert(!/querySelectorAll|radioCall/.test(mark), "nothing more per line");
  assert(/decorate\(n\); radioMark\(n\);/.test(src), "each new line is marked");
  assert(/Listening to " \+ radioStationName\(\) \+ " on DGG Radio/.test(mark), "the mark's title");
  assert(/msg\.insertBefore\(m, msg\.firstChild\)/.test(mark), "first in the line");
  assert(/\.glorp-radio-mark\{float:right;/.test(src), "floated to the right end of the first line");
  const at = src.indexOf("  function radioTell(parts) {");
  const tell = src.slice(at, src.indexOf("\n  }\n", at));
  assert(/msg-chat msg-info msg-highlight/.test(tell), "styled like Glorp's update line");
  assert(/lines\.appendChild/.test(tell), "at chat's bottom, where the follower keeps chat pinned");
  assert(/RADIO_NOTES_KEPT/.test(tell), "a fixed number kept");
  const button = src.slice(src.indexOf("  function radioMountButton() {"), src.indexOf("  function radioRenderButton() {"));
  assert(/getElementById\("chat-controls"\)/.test(button) && /chat-tools-group/.test(button), "bigscreen's bar, else chat's tools");
  assert(!/glorp-radio-mini(?!mise)/.test(src), "no floating launcher any more");
});

test("station selector: on the card, tells the linked tab to follow, and keeps the tab through the switch", () => {
  const sw = src.slice(src.indexOf("  function radioSwitch(slug) {"), src.indexOf("  function radioStart(slug, keep) {"));
  assert(/radioRemoteLive\(radio\.remote, Date\.now\(\)\)\) radioCommand\("set-station", \{ slug: slug \}\)/.test(sw), "set-station to a live tab");
  assert(/state\.local\.radioStation = slug/.test(sw), "kept in this browser");
  const apply = src.slice(src.indexOf("  function applyRadio() {"), src.indexOf("  function radioSwitch(slug) {"));
  assert(/keep = radio \? \{ remote: radio\.remote/.test(apply) && /radioStart\(radioSlug\(\), keep\)/.test(apply), "the held tab survives the restart");
  assert(/remote: keep \? keep\.remote : radioRemote\(\)/.test(src), "and is taken up again");
  const picker = src.slice(src.indexOf("  function radioStationPicker() {"), src.indexOf("  function radioStationList() {"));
  assert(/list\.length < 2\) return el\("span"/.test(picker), "one station: its name, no list");
  assert(/radioIcon\("chevron"\)/.test(picker), "a pixel chevron");
  assert(!/id: "glorp-radio-station"/.test(src), "the settings' dropdown is gone");
  assert(/actions\.appendChild\(radioStationPicker\(\)\);\s+radio\.button = /.test(src), "between the save control and QUEUE");
});

test("display: scrolls again after the card is minimised and shown, after the tab comes back, and for the silent line", () => {
  const fnStart = src.indexOf("  function radioDisplay(canvas, box, r) {");
  const fnEnd = src.indexOf("  /** The card, drawn again from what's known");
  const timers = new Map();
  let next = 1, shown = true;
  const make = new Function("guard", "radioVisible", "setInterval", "clearInterval",
    src.slice(dStart, dEnd) + src.slice(fnStart, fnEnd) + "\nvar radio; return function (c, b, r) { radio = r; return radioDisplay(c, b, r); };")(
    (_, f) => f, () => shown, (f) => { const id = next++; timers.set(id, f); return id; }, (id) => timers.delete(id));
  const canvas = { width: 0, height: 0, style: {}, getContext: () => null, parentNode: { parentNode: {} } };
  const r = { card: { hidden: false }, win: { matchMedia: () => ({ matches: false }), devicePixelRatio: 2 } };
  const d = make(canvas, { clientWidth: 300 }, r);
  const tick = () => [...timers.values()].forEach((f) => f());
  d.resize();
  d.set("A title much too long to fit on the card's display at once");
  assert.strictEqual(timers.size, 1, "scrolls");

  // Minimised: the next step finds the card hidden and stops.
  r.card.hidden = true;
  tick();
  assert.strictEqual(timers.size, 0, "stops while minimised");
  // Shown again: the card's show runs resize (same width) and wake.
  r.card.hidden = false;
  d.resize();
  assert.strictEqual(timers.size, 1, "resize at the same width starts it again");
  const show = src.slice(src.indexOf("  function radioShowCard() {"), src.indexOf("  // ---- DGG Radio: the button in chat"));
  assert(/radio\.display\.wake\(\)/.test(show), "showing the card wakes the display");

  // The tab hidden, then shown: the visibility handler wakes it.
  shown = false;
  tick();
  assert.strictEqual(timers.size, 0, "stops while the tab is hidden");
  shown = true;
  d.wake();
  assert.strictEqual(timers.size, 1, "the tab shown again");
  assert(/visibilitychange", function \(\) \{ r\.poller\.wake\(\); radioTick\(\); r\.display\.wake\(\); \}/.test(src), "the visibility handler wakes the display");

  // Silent until the next track, set while minimised, scrolls once shown.
  r.card.hidden = true;
  tick();
  d.set("Silent until next track and then some more words to scroll");
  assert.strictEqual(timers.size, 0, "nothing runs while minimised");
  r.card.hidden = false;
  d.resize();
  assert.strictEqual(timers.size, 1, "the silent line scrolls when shown");

  // A line that fits stands still.
  d.set("Short");
  assert.strictEqual(timers.size, 0, "a line that fits doesn't scroll");
});

test("Keep my spot: open with the seconds left by the server's clock, then passed over, only in the listener's own snapshot", () => {
  const now = Date.parse("2026-11-30T20:00:00Z");
  const me = { id: "u1", username: "Kettle" };
  const snap = (expiresAt) => ({ me, stillHere: expiresAt === null ? null : { expiresAt } });
  const open = R.radioStillHere(snap("2026-11-30T20:01:35Z"), 0, now);
  assert.deepStrictEqual([open.open, open.seconds], [true, 95]);
  assert.strictEqual(open.text, "It's almost your turn. Want to keep your spot?");
  // The server is 5 s ahead of this computer: 5 s fewer.
  assert.strictEqual(R.radioStillHere(snap("2026-11-30T20:01:35Z"), 5000, now).seconds, 90);
  const passed = R.radioStillHere(snap("2026-11-30T19:59:59Z"), 0, now);
  assert.deepStrictEqual([passed.open, passed.seconds], [false, 0]);
  assert.strictEqual(passed.text, "You seemed away, so your turn is being passed over. Want to keep your spot?");
  assert.strictEqual(R.radioStillHere(snap(null), 0, now), null);
  assert.strictEqual(R.radioStillHere({ me: null, stillHere: { expiresAt: "2026-11-30T20:01:35Z" } }, 0, now), null, "signed out: nothing");
  assert.strictEqual(R.radioStillHere(snap("soon"), 0, now), null);
  assert.strictEqual(R.radioStillHere(null, 0, now), null);
});

test("Keep my spot: answered with a POST through the card's writes, with the cookie", async () => {
  const calls = [];
  await R.radioKeepSpot((method, path, body) => { calls.push([method, path, body]); return Promise.resolve(null); }, "lofi den");
  assert.deepStrictEqual(calls, [["POST", "/api/stations/lofi%20den/queue/still-here", undefined]]);
  const sent = [];
  const xhr = (o) => { sent.push(o); setTimeout(() => o.onload({ status: 200, responseText: '{"ok":true}', responseHeaders: "" }), 0); };
  const got = await R.radioKeepSpot((method, path, body) => R.radioSend(xhr, method, path, body), "main");
  assert.strictEqual(got.status, 200);
  assert.strictEqual(sent[0].method, "POST");
  assert.strictEqual(sent[0].url, "https://radio-api.strawwaffle.dev/api/stations/main/queue/still-here");
  assert.strictEqual(sent[0].anonymous, false, "the radio cookie goes along");
  assert.strictEqual(sent[0].data, undefined);
  // The card shows it after its notices, answers through radioWrite (which asks the station
  // again, so the question closes), and lights the tower while minimised.
  const render = src.slice(src.indexOf("  function renderRadio() {"), src.indexOf("  // ---- DGG Radio: the station's tab"));
  assert(/radioKeepSpot\(radioWrite, radio\.slug\)/.test(render), "answered through radioWrite");
  assert(/text: "KEEP MY SPOT"/.test(render) && /"glorp-radio-still", role: "status"/.test(render), "the prompt and its button");
  const button = src.slice(src.indexOf("  function radioRenderButton() {"), src.indexOf("  /** How many listen, on the display's second line"));
  assert(/var asking = radio\.min && !!radioStillHere\(/.test(button) && /classList\.toggle\("is-asking", asking\)/.test(button), "the tower is marked only while minimised");
  assert(/#glorp-radio-btn\.is-asking\{/.test(src) && /#chat-glorp-radio-btn\.is-asking/.test(src), "both towers have the mark");
  assert(!/still[\s\S]{0,200}(new Audio|\.play\(\)|AudioContext)/.test(render), "no sound");
});

test("the listener count is on the display's second line, not on the tower button", () => {
  assert(!/glorp-radio-badge/.test(src), "no badge");
  const build = src.slice(src.indexOf("  function buildRadioCard() {"), src.indexOf("  function radioDisplay(canvas, box, r) {"));
  assert(/\[req, clock, count, lamp\]/.test(build), "between the time and the lamp");
  const count = src.slice(src.indexOf("  function radioRenderCount() {"), src.indexOf("  // ---- DGG Radio: who's listening"));
  assert(/c\.hidden = n === 0/.test(count), "hidden at none or unknown");
  assert(/radioListenersSummary\(l, radioStationName\(\)\)/.test(count), "its title, in full");
  assert(/state\.local\.radioCountSplit/.test(src.slice(src.indexOf("  function radioToggleCount() {"))), "a click shows them apart or together");
  assert(D.RADIO_PIXELS.listeners.length === 12 && D.RADIO_PIXELS.listeners.every((row) => row.length === 12), "a 12x12 mark");
  const short = new Function(src.slice(src.indexOf("  function radioShortNick(nick) {"), src.indexOf("  function radioNoteOn(kind) {")) + "return radioShortNick;")();
  assert.strictEqual(short("Pinecone42"), "Pinecone42");
  assert.strictEqual(short("AVeryLongNicknameIndeed"), "AVeryLongN..");
});

(async () => {
  for (const [name, fn] of queue) { tests++; await fn(); console.log("ok  " + name); }
  console.log(tests + " tests passed");
})().catch((e) => { console.error(e); process.exit(1); });
