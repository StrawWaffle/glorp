// What the pin says of a movie-night vote:
//   node scripts/userscript-test/votes.test.cjs
// Runs the start of the "Votes pinned over chat" block of pages/userscript/glorp.user.js on
// its own. Broadcasts and numbers as DinkDonkBot and dinkdonk.mov had them, 25 and 26 Dec 2026.
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const src = fs.readFileSync(path.join(__dirname, "..", "..", "pages/userscript/glorp.user.js"), "utf8");
const start = src.indexOf("  // ---- Votes pinned over chat.\n");
const end = src.indexOf("  // ---- end of what a vote says\n");
assert(start > 0 && end > start, "the votes block is in the userscript");
const { voteLink, voteAskAt, voteDone, votesShown, voteRows, voteLeft } = new Function("state", src.slice(start, end) +
  "\nreturn { voteLink, voteAskAt, voteDone, votesShown, voteRows, voteLeft };")({ local: {} });

const NOW = Date.UTC(2026, 11, 26, 7, 26), MIN = 60000;
const open = (o) => Object.assign({ kind: "poll", id: "a", seen: NOW, failures: 0, result: { hidden: true, ends: NOW + 2 * MIN, options: [] } }, o);
const over = (o, ago) => open(Object.assign({ result: { ends: NOW - ago, ended: NOW - ago, options: [] } }, o));
let failed = 0;
function test(name, fn) {
  try { fn(); console.log("ok   " + name); } catch (e) { failed++; console.log("FAIL " + name + "\n     " + e.message); }
}

test("a vote opening and a vote's end are told apart", () => {
  assert.deepStrictEqual(voteLink("https://dinkdonk.mov/poll/lqUNI"), { kind: "poll", id: "lqUNI", over: false });
  assert.deepStrictEqual(voteLink("https://dinkdonk.mov/rate/wSQyO rate the movie"), { kind: "rate", id: "wSQyO", over: false });
  assert.deepStrictEqual(voteLink('Rating for "Club Kid" has ended: 3.88/5 from 88 ratings. https://dinkdonk.mov/rate/QaB6E/results'), { kind: "rate", id: "QaB6E", over: true });
  assert.strictEqual(voteLink("the schedule: https://dinkdonk.mov/schedule"), null);
});

test("asked about when it closes, and no more once the votes are in", () => {
  assert.strictEqual(voteAskAt(open(), NOW), NOW + 30000);
  assert.strictEqual(voteAskAt(open({ result: { hidden: true, ends: NOW + 10000, options: [] } }), NOW), NOW + 12000);
  assert.strictEqual(voteAskAt(open({ result: { hidden: true, ends: NOW - 1, options: [] } }), NOW), NOW + 3000);
  assert.strictEqual(voteAskAt(open({ result: { hidden: true, ends: NOW - 1, ended: NOW - 1, options: [] } }), NOW), NOW + 10000);
  assert.strictEqual(voteAskAt(over({}, 1000), NOW), 0);
  assert.strictEqual(voteAskAt(open({ result: null, failures: 1 }), NOW), NOW + 10000);
});

test("pinned until 3 minutes after the end; a planned end isn't one", () => {
  assert(!voteDone(open({ result: { hidden: true, ended: NOW + 3 * MIN, options: [] } }), NOW), "4.32's API said ended with the time to come");
  assert(!voteDone(over({}, 2 * MIN), NOW));
  assert(voteDone(over({}, 4 * MIN), NOW));
  assert(!voteDone(open({ seen: NOW - 20 * MIN }), NOW), "a long poll stays while it's open");
  assert(voteDone(open({ seen: NOW - 20 * MIN, result: null }), NOW));
  assert(voteDone(open({ failures: 6 }), NOW));
});

test("a rating and a poll together; a run-off takes the finished poll's place", () => {
  const ids = (l) => votesShown(l, NOW).map((v) => v.id);
  const rating = open({ kind: "rate", id: "r" }), poll = over({ id: "p" }, MIN), runoff = open({ id: "q" });
  assert.deepStrictEqual(ids([rating, open({ id: "p" })]), ["p", "r"]);
  assert.deepStrictEqual(ids([rating, poll]), ["r", "p"], "open ones first");
  assert.deepStrictEqual(ids([rating, poll, runoff]), ["q", "r"]);
  assert.deepStrictEqual(ids([poll, open({ id: "q", result: null })]), ["p"], "not before the run-off has loaded");
  assert.deepStrictEqual(ids([over({ kind: "rate", id: "r" }, MIN), runoff]), ["q", "r"]);
});

test("picking any number: a share of the voters, not of the picks", () => {
  const rows = voteRows({ pick: "multi", voters: 74, options: [{ title: "Elf", votes: 25, share: 12.8 }, { title: "Home Alone 2", votes: 30, share: 15.4 }] });
  assert.deepStrictEqual(rows.map((r) => [r.title, r.says, r.lead]), [["Home Alone 2", "30  41%", true], ["Elf", "25  34%", false]]);
});

test("one pick, a tie, points, and a choice under a choice", () => {
  const tie = voteRows({ pick: "single", voters: 54, options: [{ title: "Ebenezer", votes: 27, share: 50 }, { title: "The Mean One", votes: 27, share: 50 }] });
  assert.deepStrictEqual(tie.map((r) => [r.says, r.lead]), [["27  50%", true], ["27  50%", true]]);
  assert.strictEqual(voteRows({ pick: "ranked", voters: 54, options: [{ title: "Ebenezer", votes: 94, share: 29 }] })[0].says, "94 pts");
  const words = voteRows({ pick: "single", voters: 61, options: [{ title: "Continue", votes: 49, share: 80.3, sub: [{ title: "Same", votes: 31, share: 63.3 }, { title: "New", votes: 18, share: 36.7 }] }] });
  assert.deepStrictEqual(words[0].sub.map((r) => r.says), ["31  63%", "18  37%"]);
  assert(!voteRows({ options: [{ title: "Nobody voted", votes: 0, share: 0 }] })[0].lead);
});

test("the time left", () => {
  assert.strictEqual(voteLeft(134000), "2:14 left");
  assert.strictEqual(voteLeft(9000), "0:09 left");
  assert.strictEqual(voteLeft(3725000), "1:02:05 left");
  assert.strictEqual(voteLeft(0), "closing");
});

if (failed) { console.log(failed + " failed"); process.exit(1); }
console.log("all passed");
