// The userscript's notices (pages/notices.json, docs/NOTICES.md):
//   node scripts/userscript-test/notices.test.cjs
// Runs the "Notices" block of pages/userscript/glorp.user.js on its own, and reads
// the published file as it is in the repo.
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const root = path.join(__dirname, "..", "..");
const src = fs.readFileSync(path.join(root, "pages/userscript/glorp.user.js"), "utf8");
const start = src.indexOf("  // ---- Notices: announcements from strawwaffle.dev/glorp/notices.json");
const end = src.indexOf("  // ---- end of Notices\n");
assert(start > 0 && end > start, "the Notices block is in the userscript");
const { readNotices, noticeApplies, unreadNotices, NOTICES_URL } = new Function(src.slice(start, end) +
  "\nreturn { readNotices, noticeApplies, unreadNotices, NOTICES_URL };")();

const NOON = Date.parse("2026-12-12T12:00:00Z");
const n = (o) => Object.assign({ id: "n", title: "T", text: "x", platforms: ["userscript"] }, o);
let failed = 0;
function test(name, fn) {
  try { fn(); console.log("ok   " + name); } catch (e) { failed++; console.log("FAIL " + name + "\n     " + e.message); }
}

test("the file in the repo reads, and is the address the app reads too", () => {
  const text = fs.readFileSync(path.join(root, "pages/notices.json"), "utf8");
  assert(Array.isArray(readNotices(text)));
  assert.strictEqual(NOTICES_URL, "https://strawwaffle.dev/glorp/notices.json");
  const kt = fs.readFileSync(path.join(root, "shared/src/commonMain/kotlin/io/github/strawwaffle/glorp/notice/Notices.kt"), "utf8");
  assert(kt.includes('"' + NOTICES_URL + '"'));
});

test("a file that isn't one is null; bad notices are left out", () => {
  assert.strictEqual(readNotices("nope"), null);
  assert.strictEqual(readNotices('{"schema":2,"notices":[]}'), null);
  const read = readNotices(JSON.stringify({ schema: 1, notices: [
    n({ id: "a" }), { title: "no id", text: "", platforms: [] }, n({ id: "c", link: "javascript:alert(1)" }), n({ id: "d", link: "https://strawwaffle.dev/" }),
  ] }));
  assert.deepStrictEqual(read.map((x) => x.id), ["a", "d"]);
});

test("only notices naming the userscript", () => {
  assert(noticeApplies(n(), "4.13", NOON));
  assert(!noticeApplies(n({ platforms: ["android", "ios"] }), "4.13", NOON));
  // `sources` marks app builds only; the userscript never has one.
  assert(!noticeApplies(n({ sources: ["github"] }), "4.13", NOON));
});

test("versions are inclusive; unknown versions skip version-limited notices", () => {
  const v = n({ minVersion: "4.5", maxVersion: "4.12" });
  assert(noticeApplies(v, "4.5", NOON));
  assert(noticeApplies(v, "4.12", NOON));
  assert(noticeApplies(v, "4.12-test.3", NOON));
  assert(!noticeApplies(v, "4.4", NOON));
  assert(!noticeApplies(v, "4.13", NOON));
  assert(!noticeApplies(v, "?", NOON));
});

test("a date is the whole day; times are exact; unreadable dates hide the notice", () => {
  assert(noticeApplies(n({ start: "2026-12-12", end: "2026-12-12" }), "4.13", NOON));
  assert(!noticeApplies(n({ start: "2026-12-13" }), "4.13", NOON));
  assert(!noticeApplies(n({ end: "2026-12-11" }), "4.13", NOON));
  assert(!noticeApplies(n({ end: "2026-12-12T12:00:00Z" }), "4.13", NOON));
  assert(!noticeApplies(n({ start: "soon" }), "4.13", NOON));
});

test("dismissed ids aren't shown", () => {
  assert.deepStrictEqual(unreadNotices([n({ id: "a" }), n({ id: "b" })], ["a"], "4.13", NOON).map((x) => x.id), ["b"]);
});

if (failed) { console.log(failed + " failed"); process.exit(1); }
console.log("all passed");
