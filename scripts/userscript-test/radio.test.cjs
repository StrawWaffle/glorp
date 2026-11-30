// The DGG Radio bar's requests and polling, on a fake clock, and its control of the station's tab:
//   node scripts/userscript-test/radio.test.cjs
// Runs the "DGG Radio: requests" and "DGG Radio: remote" blocks of pages/userscript/glorp.user.js on their own.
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
  " radioAnswer, radioErrorText, radioSend, radioSearchWait, radioLink, radioPoller, radioProgress, radioFraction, radioSpot };")();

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

(async () => {
  for (const [name, fn] of queue) { tests++; await fn(); console.log("ok  " + name); }
  console.log(tests + " tests passed");
})().catch((e) => { console.error(e); process.exit(1); });
