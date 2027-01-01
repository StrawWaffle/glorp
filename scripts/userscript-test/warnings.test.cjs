// The userscript's nuke and mutelinks warnings against the app's
// own cases (WarningsTest in shared/src/commonTest):
//   node scripts/userscript-test/warnings.test.cjs
// Runs the "Hiding: matching" block of pages/userscript/glorp.user.js on its own.
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const root = path.join(__dirname, "..", "..");
const src = fs.readFileSync(path.join(root, "pages/userscript/glorp.user.js"), "utf8");
const start = src.indexOf("  // ---- Hiding: matching\n");
const end = src.indexOf("  // ---- end of Hiding: matching\n");
assert(start > 0 && end > start, "the Hiding: matching block is in the userscript");
const { draftWarning, warningText, readStamps, readNukes, readMutelinks, readModstate, trapList, linkKeys, recentLinks } = new Function(src.slice(start, end) +
  "\nreturn { draftWarning, warningText, readStamps, readNukes, readMutelinks, readModstate, trapList, linkKeys, recentLinks };")();

let tests = 0;
function test(name, fn) { tests++; fn(); console.log("ok  " + name); }

// As vyneer.me answers, made up.
const nukes = readNukes({ data: [{ time: "2020-03-20T14:28:23", type: "mute", duration: "10m", word: "Glorp" }], updatedAt: 1 });
const on = { status: "on", by: "SomeMod", duration: "10m" };
const watch = (mutelinks) => ({ nukes, mutelinks });
const kind = (w) => w && w.kind;

test("links come before nukes", () => {
  assert.strictEqual(kind(draftWarning("glorp @SomeMod https://x.com/a", watch(on))), "links");
  assert.strictEqual(kind(draftWarning("GLORP", watch(on))), "nuke");
  assert.strictEqual(draftWarning("glorp", watch(null)).duration, "10m");
  assert.strictEqual(draftWarning("hello", watch(on)), null);
});

test("links only while mutelinks is on", () => {
  const w = (m) => ({ nukes: [], mutelinks: m });
  assert.strictEqual(draftWarning("somemod see example.com", w(on)).soft, false);
  assert.strictEqual(kind(draftWarning("see example.com", w({ status: "all", duration: "5m" }))), "links");
  assert.strictEqual(draftWarning("see example.com", w({ status: "off", by: null, duration: "10m" })), null);
  assert.strictEqual(draftWarning("no link here.", w(on)), null);
});

test("whispers and commands aren't checked; /me is", () => {
  assert.strictEqual(draftWarning("/w bob glorp", watch(on)), null);
  assert.strictEqual(draftWarning("/ignore glorp", watch(on)), null);
  assert.strictEqual(kind(draftWarning("/me says glorp", watch(on))), "nuke");
});

test("a nuke's /pattern/ keeps its case and matches ignoring it", () => {
  const n = readNukes({ data: [{ word: "/x\\Sy/", type: "mute", duration: "10m" }] });
  const w = { nukes: n, mutelinks: null };
  assert.strictEqual(kind(draftWarning("XAY", w)), "nuke");
  assert.strictEqual(draftWarning("x y", w), null);
});

test("alert words come last, and work with no lists", () => {
  const alerts = trapList(["glorp", "cat"]);
  assert.strictEqual(kind(draftWarning("glorp", watch(on), alerts)), "nuke");
  assert.strictEqual(draftWarning("a cat", watch(on), alerts).what, "cat");
  assert.strictEqual(draftWarning("a cat", null, alerts).kind, "alert");
  assert.strictEqual(draftWarning("glorp", null, []), null);
});

test("a nuke catches the whole word only, as the chat bot does", () => {
  const w = (word) => ({ nukes: readNukes({ data: [{ word, type: "mute", duration: "10m" }] }), mutelinks: null });
  assert.strictEqual(draftWarning("a category", w("cat")), null);
  assert.strictEqual(kind(draftWarning("a Cat.", w("cat"))), "nuke");
  assert.strictEqual(kind(draftWarning("caté", w("cat"))), "nuke"); // JavaScript's \b
  assert.strictEqual(kind(draftWarning("say a(b now", w("a(b"))), "nuke"); // not a pattern: plain text
});

test("mutelinks on: held back only when it names the moderator, else a note", () => {
  const w = { nukes, mutelinks: on };
  for (const t of ["SomeMod x.com/a", "x.com/a @somemod, look", "x.com/a somemod."]) assert.strictEqual(draftWarning(t, w).soft, false, t);
  for (const t of ["x.com/a", "x.com/a SomeModerator", "x.com/a somemod.exe"]) assert.strictEqual(draftWarning(t, w).soft, true, t);
  assert.strictEqual(kind(draftWarning("glorp x.com/a", w)), "nuke"); // a real one goes before a note
  assert.strictEqual(draftWarning("x.com/a", { nukes: [], mutelinks: { status: "on", by: null, duration: "1m" } }).soft, false);
});

test("links are told apart as the chat bot does", () => {
  assert.deepStrictEqual(linkKeys("https://Example.com"), ["example.com/"]);
  assert.deepStrictEqual(linkKeys("see https://x.com/a/status/1?s=20#m. and (kick.com/xqc), ok"), ["x.com/a/status/1", "kick.com/xqc"]);
  assert.deepStrictEqual(linkKeys("https://en.wikipedia.org/wiki/A_(b)"), ["en.wikipedia.org/wiki/A_(b)"]);
  assert.deepStrictEqual(linkKeys("https://www.youtube.com/watch?t=1&v=abc https://youtube.com/watch?v=abc"), ["youtube.com/watch?v=abc", "youtube.com/watch?v=abc"]);
  assert.deepStrictEqual(linkKeys("https://youtu.be/abc?t=1 https://www.youtube.com/@x"), ["youtu.be/abc", "www.youtube.com/@x"]);
  assert.deepStrictEqual(linkKeys("no link... here"), []);
});

test("mutelinks repeat: a link from the last 10 minutes is held back, another gets a note", () => {
  const links = recentLinks(), now = Date.now(), w = { nukes: [], mutelinks: { status: "repeat", by: null, duration: "10m" }, links };
  links.note("https://x.com/a?s=20", now - 60000, now);
  links.note("https://x.com/old", now - 600001, now);
  assert.strictEqual(warningText(draftWarning("look https://x.com/a", w)), "This link was posted in the last 10 minutes. Repeating it gets you a 10m mute.");
  const note = draftWarning("https://x.com/old", w);
  assert.strictEqual(note.soft, true);
  assert.strictEqual(warningText(note), "Repeated links get you a 10m mute right now. Glorp hasn't seen this one in the last 10 minutes.");
  links.note("https://x.com/old", now - 5000, now);
  links.note("https://x.com/old", now - 900000, now); // an older line read later changes nothing
  assert.strictEqual(draftWarning("https://x.com/old", w).soft, false);
  assert.strictEqual(draftWarning("no link", w), null);
  assert.strictEqual(draftWarning("https://x.com/a", { nukes: [], mutelinks: { status: "off" }, links }), null);
});

test("the links posted are kept over a refresh, for their 10 minutes", () => {
  const kept = {}, store = { getItem: (k) => (k in kept ? kept[k] : null), setItem: (k, v) => { kept[k] = v; }, removeItem: (k) => { delete kept[k]; } };
  const now = Date.now(), a = recentLinks(store);
  a.note("https://x.com/a", now - 60000, now);
  a.note("https://x.com/b", now - 599000, now);
  const b = recentLinks(store);
  assert(b.has("https://x.com/a?s=1", now) && b.has("https://x.com/b", now));
  assert(!b.has("https://x.com/b", now + 2000));
  b.note("https://x.com/c", now + 2000, now + 2000); // writing drops what's too old
  assert.deepStrictEqual(JSON.parse(Object.values(kept)[0]).map((p) => p[0]), ["x.com/a", "x.com/c"]);
  b.clear();
  assert.deepStrictEqual(kept, {});
  for (const bad of ["nope", "{}", "[null]"]) assert(!recentLinks({ ...store, getItem: () => bad }).has("https://x.com/a", now));
  const full = recentLinks({ getItem: () => null, setItem: () => { throw new Error("full"); }, removeItem: () => {} });
  full.note("https://x.com/a", now, now);
  assert(full.has("https://x.com/a", now));
});

test("the app's words", () => {
  assert.strictEqual(warningText(draftWarning("GLORP", watch(on))), "“Glorp” is nuked: a 10m mute.");
  assert.strictEqual(warningText(draftWarning("see example.com", watch({ status: "all", duration: "10m" }))), "Mutelinks is on. Posting a link gets you a 10m mute.");
  assert.strictEqual(warningText(draftWarning("see example.com", watch(on))), "Mutelinks is on. A link in a message that names SomeMod gets you a 10m mute.");
  assert.strictEqual(warningText({ kind: "alert", what: "cat" }), "“cat” is one of your alert words.");
  assert.strictEqual(warningText({ kind: "nuke", what: "x", type: "meganuke", duration: "" }), "“x” is nuked: a mute.");
});

test("reads vyneer.me as the app does", () => {
  assert.deepStrictEqual(readStamps({ mutelinks: 1794962546748, nukes: 1795144303307 }), { mutelinks: 1794962546748, nukes: 1795144303307 });
  assert.strictEqual(readStamps("nope"), null);
  const n = readNukes({ data: [{ time: "2020-03-20T14:28:23", type: "meganuke", duration: "10m", word: "test" }], updatedAt: 1 });
  assert.deepStrictEqual(n.map((x) => [x.word, x.type, x.duration]), [["test", "meganuke", "10m"]]);
  assert.deepStrictEqual(readMutelinks({ data: [{ duration: "10m", status: "off", time: "x", user: "SomeMod" }], updatedAt: 1 }), { status: "off", by: "SomeMod", duration: "10m" });
  assert.deepStrictEqual(readMutelinks({ data: [], updatedAt: 1 }), { status: "off", by: null, duration: "" });
  assert.strictEqual(readMutelinks(null), null);
  assert.strictEqual(readNukes({}), null);
});

test("reads the archive's /modstate as the app does", () => {
  const m = readModstate({ nukes: [{ word: "Glorp", type: "mute", duration: "10m", by: "SomeMod" }, { word: " " }], mutelinks: { status: "on", user: "SomeMod", duration: "1m" }, updatedAt: 1, stale: false });
  assert.deepStrictEqual(m.nukes.map((x) => [x.word, x.type, x.duration]), [["Glorp", "mute", "10m"]]);
  assert.deepStrictEqual(m.mutelinks, { status: "on", by: "SomeMod", duration: "1m" });
  assert.strictEqual(kind(draftWarning("glorp", { nukes: m.nukes, mutelinks: m.mutelinks })), "nuke");
  assert.strictEqual(kind(draftWarning("see https://x.com/a", { nukes: [], mutelinks: m.mutelinks })), "links");
  // Nothing said about mutelinks in a week: off. Stale or unreadable: null, so vyneer.me is asked.
  assert.deepStrictEqual(readModstate({ nukes: [], mutelinks: null, stale: false }).mutelinks, { status: "off", by: null, duration: "" });
  assert.strictEqual(readModstate({ nukes: [], mutelinks: null, stale: true }), null);
  assert.strictEqual(readModstate({ mutelinks: null }), null);
  assert.strictEqual(readModstate("nope"), null);
});

console.log(tests + " tests passed");
