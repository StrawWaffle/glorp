// Glorp's diagnostics log: the ring, its storage across reloads and pages, and what it keeps out:
//   node scripts/userscript-test/diag.test.cjs
// Runs the "Diagnostics log" block of pages/userscript/glorp.user.js on its own, with a fake
// clock and fake GM storage.
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const root = path.join(__dirname, "..", "..");
const src = fs.readFileSync(path.join(root, "pages/userscript/glorp.user.js"), "utf8");
const start = src.indexOf("  // ---- Diagnostics log\n");
const end = src.indexOf("  // ---- end of Diagnostics log\n");
assert(start > 0 && end > start, "the Diagnostics log block is in the userscript");
const D = new Function(src.slice(start, end) +
  "\nreturn { DIAG_KEY, DIAG_MAX, DIAG_SAVE_EVERY, diagStamp, diagClean, diagArea, diagRing };")();

/** Fake GM storage (shared between "pages" when given the same store) and a fake clock. */
function rig(store) {
  const io = { store: store || {}, sets: 0, timers: [], t: new Date(2026, 10, 30, 9, 5, 7, 250).getTime() };
  io.getValue = (k, d) => Promise.resolve(k in io.store ? JSON.parse(JSON.stringify(io.store[k])) : d);
  io.setValue = (k, v) => { io.sets++; io.store[k] = JSON.parse(JSON.stringify(v)); return Promise.resolve(); };
  io.now = () => io.t;
  io.later = (fn, ms) => { io.timers.push({ at: io.t + ms, fn }); return io.timers.length; };
  io.run = async (ms) => {
    io.t += ms;
    for (;;) {
      io.timers.sort((a, b) => a.at - b.at);
      if (!io.timers.length || io.timers[0].at > io.t) break;
      io.timers.shift().fn();
      await new Promise((r) => setImmediate(r));
    }
    await new Promise((r) => setImmediate(r));
  };
  return io;
}

const tests = [];
function test(name, fn) { tests.push([name, fn]); }

test("lines read HH:MM:SS.s area: text", () => {
  const io = rig();
  assert.strictEqual(D.diagStamp(io.t), "09:05:07.2");
  const ring = D.diagRing(io);
  ring.add("radio", "open: new tab");
  assert.deepStrictEqual(ring.lines(), ["09:05:07.2 radio: open: new tab"]);
  assert.strictEqual(D.diagArea(ring.lines()[0]), "radio");
});

test("keeps the last 300 lines", () => {
  const ring = D.diagRing(rig());
  for (let i = 0; i < 350; i++) ring.add("sync", "step " + i);
  const lines = ring.lines();
  assert.strictEqual(D.DIAG_MAX, 300);
  assert.strictEqual(lines.length, 300);
  assert(lines[0].endsWith("sync: step 50") && lines[299].endsWith("sync: step 349"));
});

test("addresses lose their queries; lines stay one line and short", () => {
  assert.strictEqual(D.diagClean("GET https://a.example/x/y?token=secret#frag done"), "GET https://a.example/x/y?\u2026 done");
  assert.strictEqual(D.diagClean("wss://s.example/ws?key=1"), "wss://s.example/ws?\u2026");
  assert.strictEqual(D.diagClean("https://strawwaffle.dev/dgg-radio/"), "https://strawwaffle.dev/dgg-radio/", "no query, kept");
  assert.strictEqual(D.diagClean("two\nlines\there"), "two lines here");
  assert(D.diagClean("x".repeat(1000)).length <= 240);
});

test("the same line twice in a row is counted, not repeated", () => {
  const io = rig();
  const ring = D.diagRing(io);
  ring.add("radio", "sent get-state");
  io.t += 1000;
  ring.add("radio", "sent get-state");
  ring.add("radio", "sent get-state");
  ring.add("radio", "heard state: playing");
  assert.deepStrictEqual(ring.lines(), ["09:05:08.2 radio: sent get-state (x3)", "09:05:08.2 radio: heard state: playing"]);
});

test("filters by area, for the card's Connection details", () => {
  const ring = D.diagRing(rig());
  ring.add("radio", "a"); ring.add("sync", "b"); ring.add("radio", "c"); ring.add("error", "radio ping: TypeError: x");
  assert.deepStrictEqual(ring.lines("radio").map((l) => l.slice(11)), ["radio: a", "radio: c"]);
  assert.deepStrictEqual(ring.lines("error").length, 1);
});

test("saves at most every 5 s, and on flush (pagehide)", async () => {
  const io = rig();
  const ring = D.diagRing(io);
  await ring.load();
  for (let i = 0; i < 20; i++) ring.add("radio", "line " + i);
  assert.strictEqual(io.sets, 0, "nothing written at once");
  await io.run(D.DIAG_SAVE_EVERY - 1);
  assert.strictEqual(io.sets, 0);
  await io.run(1);
  assert.strictEqual(io.sets, 1, "one write for the burst");
  assert.strictEqual(io.store[D.DIAG_KEY].length, 20);
  ring.add("sync", "ok");
  await ring.flush();
  assert.strictEqual(io.sets, 2);
  await ring.flush();
  assert.strictEqual(io.sets, 2, "nothing new, nothing written");
});

test("survives a reload: stored lines come first, new ones after", async () => {
  const store = {};
  const before = D.diagRing(rig(store));
  before.add("update", "checked");
  await before.flush();
  const after = D.diagRing(rig(store));
  after.add("start", "Glorp 3.25 on /embed/chat (in a frame)"); // written before the stored lines loaded
  await after.load();
  assert.deepStrictEqual(after.lines().map((l) => l.slice(11)), ["update: checked", "start: Glorp 3.25 on /embed/chat (in a frame)"]);
});

test("two pages saving the same log keep each other's lines", async () => {
  const store = {};
  const top = D.diagRing(rig(store)), chat = D.diagRing(rig(store));
  await top.load(); await chat.load();
  top.add("start", "top page");
  chat.add("radio", "open: new tab");
  await top.flush();
  await chat.flush();
  assert.deepStrictEqual(store[D.DIAG_KEY].map((l) => l.slice(11)), ["start: top page", "radio: open: new tab"]);
});

test("clear empties it here and in storage; a report takes the newest lines that fit", async () => {
  const io = rig();
  const ring = D.diagRing(io);
  for (let i = 0; i < 10; i++) ring.add("sync", "line " + i);
  const text = ring.text(80);
  assert(text.length <= 80);
  assert(text.endsWith("sync: line 9"), "newest last");
  assert(!text.includes("line 0"), "the oldest are cut");
  await ring.clear();
  assert.deepStrictEqual(ring.lines(), []);
  assert.deepStrictEqual(io.store[D.DIAG_KEY], []);
  assert.strictEqual(ring.text(1000), "");
});

test("a broken store is read as empty, and the log never throws", async () => {
  const io = rig({ "glorp-diag": "not a list" });
  const ring = D.diagRing(io);
  await ring.load();
  assert.deepStrictEqual(ring.lines(), []);
  const failing = rig();
  failing.setValue = () => Promise.reject(new Error("quota"));
  const r2 = D.diagRing(failing);
  r2.add("radio", "x");
  await r2.flush();
  assert.strictEqual(r2.lines().length, 1, "kept in this page's view");
});

test("the script logs from its areas and guards its own handlers", () => {
  for (const area of ["radio", "sync", "update", "upload", "error", "start"])
    assert(new RegExp('diag\\("' + area + '"').test(src) || (area === "error" && /diag\("error"/.test(src)), "logs " + area);
  assert(/addEventListener\(k\.slice\(2\), guard\(/.test(src), "handlers made through el() are guarded");
  assert(/"Copy log"/.test(src) && /"Clear log"/.test(src), "About -> Diagnostics has Copy and Clear");
  assert(/Glorp's log \(/.test(src), "reports include the log");
  // Uploads write the host and a size bucket, never a file name or link.
  const ups = src.match(/diag\("upload", [^;]*\);/g) || [];
  assert(ups.length >= 3);
  for (const u of ups) assert(!/name|link|url/i.test(u), "no file names or links in " + u);
});

(async () => {
  for (const [name, fn] of tests) { await fn(); console.log("ok  " + name); }
  console.log(tests.length + " tests passed");
})().catch((e) => { console.error(e); process.exit(1); });
