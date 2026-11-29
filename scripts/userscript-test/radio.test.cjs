// The DGG Radio bar's requests and polling, on a fake clock:
//   node scripts/userscript-test/radio.test.cjs
// Runs the "DGG Radio: requests" block of pages/userscript/glorp.user.js on its own.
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

(async () => {
  for (const [name, fn] of queue) { tests++; await fn(); console.log("ok  " + name); }
  console.log(tests + " tests passed");
})().catch((e) => { console.error(e); process.exit(1); });
