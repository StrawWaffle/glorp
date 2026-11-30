// The userscript's daily version count (on the update check) and its problem reports:
//   node scripts/userscript-test/reports.test.cjs
// Runs the "Counting" block of pages/userscript/glorp.user.js on its own, with a fake
// API and fake GM storage.
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const root = path.join(__dirname, "..", "..");
const src = fs.readFileSync(path.join(root, "pages/userscript/glorp.user.js"), "utf8");
const start = src.indexOf("  // ---- Counting: the daily version count and problem reports\n");
const end = src.indexOf("  // ---- end of Counting\n");
assert(start > 0 && end > start, "the Counting block is in the userscript");
const { apiLatest, sendReport, reportBody, whisperLine, COUNTED_KEY } = new Function(src.slice(start, end) +
  "\nreturn { apiLatest, sendReport, reportBody, whisperLine, COUNTED_KEY };")();

const API = "https://glorp-api.strawwaffle.dev";
/** Fake API and GM storage. answer(method, url, body) → { status, text } or throws for a network error. */
function fakeIo(answer) {
  const io = { api: API, store: {}, asked: [], writes: [] };
  io.request = (method, url, body) => {
    io.asked.push({ method, url, body });
    try { return Promise.resolve(answer(method, url, body)); } catch (e) { return Promise.reject(e); }
  };
  io.getValue = (k, d) => Promise.resolve(k in io.store ? io.store[k] : d);
  io.setValue = (k, v) => { io.writes.push(k); io.store[k] = v; return Promise.resolve(); };
  return io;
}
const ok = (v) => () => ({ status: 200, text: JSON.stringify({ version: v }) });
const T = Date.parse("2026-11-30T10:00:00Z");
const HOUR = 3600e3;

const tests = [];
function test(name, fn) { tests.push([name, fn]); }

test("the first check of a UTC date counts, and the date is kept after the reply", async () => {
  const io = fakeIo(ok("3.25"));
  assert.strictEqual(await apiLatest(io, "3.24", true, T), "3.25");
  assert.strictEqual(io.asked[0].url, API + "/latest?app=userscript&version=3.24&count=1");
  assert.strictEqual(io.store[COUNTED_KEY], "2026-11-30");
});

test("later checks the same UTC day don't count; the next day's first does", async () => {
  const io = fakeIo(ok("3.25"));
  await apiLatest(io, "3.24", true, T);
  await apiLatest(io, "3.24", true, T + 12 * HOUR); // 22:00 UTC, the 12-hour recheck
  assert.strictEqual(io.asked[1].url, API + "/latest?app=userscript&version=3.24");
  await apiLatest(io, "3.24", true, T + 14 * HOUR); // 00:00 UTC the next day
  assert.strictEqual(io.asked[2].url, API + "/latest?app=userscript&version=3.24&count=1");
  assert.strictEqual(io.store[COUNTED_KEY], "2026-12-01");
  assert.deepStrictEqual(io.writes, [COUNTED_KEY, COUNTED_KEY], "the date is written only for counted checks");
});

test("the UTC date, not the local one", async () => {
  const io = fakeIo(ok("3.25"));
  io.store[COUNTED_KEY] = "2026-11-29";
  await apiLatest(io, "3.24", true, Date.parse("2026-11-30T00:30:00Z"));
  assert(io.asked[0].url.endsWith("&count=1"));
});

test("a failed counted check doesn't keep the date, so the next one counts", async () => {
  let up = false;
  const io = fakeIo((m, url) => {
    if (!up) throw new Error("network");
    return ok("3.25")(m, url);
  });
  await assert.rejects(apiLatest(io, "3.24", true, T));
  assert(!(COUNTED_KEY in io.store));
  const io502 = fakeIo(() => ({ status: 502, text: "" }));
  await assert.rejects(apiLatest(io502, "3.24", true, T));
  assert(!(COUNTED_KEY in io502.store), "a 502 isn't a counted reply");
  up = true;
  await apiLatest(io, "3.24", true, T + HOUR);
  assert(io.asked[1].url.endsWith("&count=1"));
  assert.strictEqual(io.store[COUNTED_KEY], "2026-11-30");
});

test("with the switch off (or a manual check while it's off): no count, no storage", async () => {
  const io = fakeIo(ok("3.25"));
  assert.strictEqual(await apiLatest(io, "3.24", false, T), "3.25");
  assert.strictEqual(io.asked[0].url, API + "/latest?app=userscript&version=3.24");
  assert.deepStrictEqual(io.writes, []);
});

test("a version the API wouldn't count isn't sent with count=1", async () => {
  for (const v of ["?", "abc", "1", "1.2.3.4.5", "1." + "1".repeat(40)]) {
    const io = fakeIo(ok("3.25"));
    await apiLatest(io, v, true, T);
    assert(!io.asked[0].url.includes("count=1"), v);
    assert.deepStrictEqual(io.writes, [], v);
  }
  const io = fakeIo(ok("3.25"));
  await apiLatest(io, "3.24-beta.1", true, T);
  assert(io.asked[0].url.endsWith("version=3.24-beta.1&count=1"));
});

test("a reply without a usable version is a failure (the caller falls back to the script's @version)", async () => {
  for (const text of ["", "nope", "{}", JSON.stringify({ version: 3 }), JSON.stringify({ version: "<b>" })]) {
    await assert.rejects(apiLatest(fakeIo(() => ({ status: 200, text })), "3.24", true, T), /no version/);
  }
});

const fields = { version: "3.24", device: "Mozilla/5.0 (test)", what: "chat stopped following", details: "Scroll log (1):\n[]", nick: null };

test("a report is one POST /report with the contract's fields", async () => {
  const io = fakeIo(() => ({ status: 200, text: JSON.stringify({ code: "GLORP-7Q4KX2" }) }));
  assert.strictEqual(await sendReport(io, fields), "GLORP-7Q4KX2");
  assert.strictEqual(io.asked.length, 1);
  assert.strictEqual(io.asked[0].method, "POST");
  assert.strictEqual(io.asked[0].url, API + "/report");
  assert.deepStrictEqual(JSON.parse(io.asked[0].body),
    { app: "userscript", version: "3.24", device: "Mozilla/5.0 (test)", what: "chat stopped following", details: "Scroll log (1):\n[]", nick: null });
  assert.strictEqual(JSON.parse(reportBody(Object.assign({}, fields, { nick: "Glorp" }))).nick, "Glorp");
});

test("a report keeps to the contract's limits", () => {
  const b = JSON.parse(reportBody({ version: "3.24", device: "d".repeat(500), what: "w".repeat(5000), details: "x".repeat(300000), nick: "n".repeat(60) }));
  assert.strictEqual(b.device.length, 200);
  assert.strictEqual(b.what.length, 4000);
  assert.strictEqual(b.details.length, 200000);
  assert.strictEqual(b.nick.length, 40);
  assert(Buffer.byteLength(JSON.stringify(b)) < 256 * 1024);
});

test("errors read plainly; a bad code isn't taken", async () => {
  const cases = [[413, /too long/], [429, /Too many reports/], [400, /didn't take/], [500, /\(500\)/], [200, /\(200\)/]];
  for (const [status, re] of cases) {
    const text = status === 200 ? JSON.stringify({ code: "GLORP-IIIIII" }) : JSON.stringify({ error: "x" });
    await assert.rejects(sendReport(fakeIo(() => ({ status, text })), fields), re);
  }
  await assert.rejects(sendReport(fakeIo(() => { throw new Error("network"); }), fields), /Couldn't reach/);
});

test("the whisper names the code", () => {
  assert.strictEqual(whisperLine("GLORP-7Q4KX2"), "/w StrawWaffle Problem report GLORP-7Q4KX2");
});

(async () => {
  for (const [name, fn] of tests) { await fn(); console.log("ok  " + name); }
  console.log(tests.length + " tests passed");
})().catch((e) => { console.error(e); process.exit(1); });
