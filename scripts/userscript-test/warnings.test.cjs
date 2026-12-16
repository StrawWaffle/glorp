// The userscript's nuke, mutelinks and banned phrase warnings against the app's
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
const { draftWarning, warningText, readStamps, readNukes, readPhrases, readMutelinks, readModstate, trapList } = new Function(src.slice(start, end) +
  "\nreturn { draftWarning, warningText, readStamps, readNukes, readPhrases, readMutelinks, readModstate, trapList };")();

let tests = 0;
function test(name, fn) { tests++; fn(); console.log("ok  " + name); }

// As vyneer.me answers, made up.
const phrases = readPhrases({ data: [
  { time: "x", username: "SomeMod", phrase: "yky pepe", duration: "10m", type: "mute" },
  { time: "x", username: "SomeMod", phrase: "/f[o0]+bar/", duration: "1d", type: "ban" },
], updatedAt: 1 });
const nukes = readNukes({ data: [{ time: "2020-03-20T14:28:23", type: "mute", duration: "10m", word: "Glorp" }], updatedAt: 1 });
const on = { status: "on", by: "SomeMod", duration: "10m" };
const watch = (mutelinks) => ({ phrases, nukes, mutelinks });
const kind = (w) => w && w.kind;

test("phrases come first, then links, then nukes", () => {
  assert.strictEqual(kind(draftWarning("yky pepe glorp", watch(on))), "phrase");
  assert.strictEqual(kind(draftWarning("glorp https://x.com/a", watch(on))), "links");
  assert.strictEqual(kind(draftWarning("GLORP", watch(on))), "nuke");
  assert.strictEqual(draftWarning("foobar", watch(null)).duration, "1d");
  assert.strictEqual(draftWarning("hello", watch(on)), null);
});

test("links only while mutelinks is on", () => {
  const w = (m) => ({ phrases: [], nukes: [], mutelinks: m });
  assert.strictEqual(kind(draftWarning("see example.com", w(on))), "links");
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
  const w = { phrases: [], nukes: n, mutelinks: null };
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

test("the app's words", () => {
  assert.strictEqual(warningText(draftWarning("GLORP", watch(on))), "“Glorp” is nuked: a 10m mute.");
  assert.strictEqual(warningText(draftWarning("foobar", watch(on))), "“/f[o0]+bar/” is a banned phrase: a 1d ban.");
  assert.strictEqual(warningText(draftWarning("see example.com", watch(on))), "Mutelinks is on. Posting a link gets you a 10m mute.");
  assert.strictEqual(warningText({ kind: "alert", what: "cat" }), "“cat” is one of your alert words.");
  assert.strictEqual(warningText({ kind: "nuke", what: "x", type: "meganuke", duration: "" }), "“x” is nuked: a mute.");
});

test("reads vyneer.me as the app does", () => {
  assert.deepStrictEqual(readStamps({ mutelinks: 1794962546748, nukes: 1795144303307 }), { mutelinks: 1794962546748, nukes: 1795144303307 });
  assert.strictEqual(readStamps("nope"), null);
  const n = readNukes({ data: [{ time: "2020-03-20T14:28:23", type: "meganuke", duration: "10m", word: "test" }], updatedAt: 1 });
  assert.deepStrictEqual(n.map((x) => [x.word, x.type, x.duration]), [["test", "meganuke", "10m"]]);
  const p = readPhrases({ data: [{ time: "x", username: "SomeMod", phrase: "yky pepe", duration: "10m", type: "mute" }, { phrase: " " }], updatedAt: 1 });
  assert.deepStrictEqual(p.map((x) => [x.phrase, x.type, x.duration]), [["yky pepe", "mute", "10m"]]);
  assert.deepStrictEqual(readMutelinks({ data: [{ duration: "10m", status: "off", time: "x", user: "SomeMod" }], updatedAt: 1 }), { status: "off", by: "SomeMod", duration: "10m" });
  assert.deepStrictEqual(readMutelinks({ data: [], updatedAt: 1 }), { status: "off", by: null, duration: "" });
  assert.strictEqual(readMutelinks(null), null);
  assert.strictEqual(readNukes({}), null);
});

test("reads the archive's /modstate as the app does", () => {
  const m = readModstate({ nukes: [{ word: "Glorp", type: "mute", duration: "10m", by: "SomeMod" }, { word: " " }], mutelinks: { status: "on", user: "SomeMod", duration: "1m" }, updatedAt: 1, stale: false });
  assert.deepStrictEqual(m.nukes.map((x) => [x.word, x.type, x.duration]), [["Glorp", "mute", "10m"]]);
  assert.deepStrictEqual(m.mutelinks, { status: "on", by: "SomeMod", duration: "1m" });
  assert.strictEqual(kind(draftWarning("glorp", { phrases: [], nukes: m.nukes, mutelinks: m.mutelinks })), "nuke");
  assert.strictEqual(kind(draftWarning("see https://x.com/a", { phrases: [], nukes: [], mutelinks: m.mutelinks })), "links");
  // Nothing said about mutelinks in a week: off. Stale or unreadable: null, so vyneer.me is asked.
  assert.deepStrictEqual(readModstate({ nukes: [], mutelinks: null, stale: false }).mutelinks, { status: "off", by: null, duration: "" });
  assert.strictEqual(readModstate({ nukes: [], mutelinks: null, stale: true }), null);
  assert.strictEqual(readModstate({ mutelinks: null }), null);
  assert.strictEqual(readModstate("nope"), null);
});

console.log(tests + " tests passed");
