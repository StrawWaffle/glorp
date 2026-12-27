// The Transcript tab's arithmetic: clocks, lines, what's pasted.
//   node scripts/userscript-test/transcript.test.cjs
// Runs the start of "The Transcript tab" block of pages/userscript/glorp.user.js on its own.
// The clocks are Destiny's stream of 26 Dec 2026, as YouTube's player and Kick's list gave them.
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const src = fs.readFileSync(path.join(__dirname, "..", "..", "pages/userscript/glorp.user.js"), "utf8");
const start = src.indexOf("  // ---- Transcript, for the people");
const end = src.indexOf("  // ---- end of the transcript's arithmetic\n");
assert(start > 0 && end > start, "the transcript block is in the userscript");
const T = new Function("state", src.slice(start, end) +
  "\nreturn { lwodClock, lwodSeconds, lwodLines, lwodPaste, lwodBegan, lwodShift, lwodGuess, lwodAt, lwodMissing, lwodFind };")({ local: {} });
let failed = 0;
function test(name, fn) {
  try { fn(); console.log("ok   " + name); } catch (e) { failed++; console.log("FAIL " + name + "\n     " + e.message); }
}

test("times as the sheet writes them, and read back", () => {
  assert.strictEqual(T.lwodClock(15761.9), "04:22:41");
  assert.strictEqual(T.lwodClock(-3), "00:00:00");
  assert.strictEqual(T.lwodSeconds("4:22:41"), 15761);
  assert.strictEqual(T.lwodSeconds("22:41"), 1361);
  assert.strictEqual(T.lwodSeconds("4h"), null);
  assert.strictEqual(T.lwodSeconds("1:2:3:4"), null);
});

test("one paste: time, Length's formula, subject, topic", () => {
  assert.strictEqual(T.lwodPaste([{ at: 9799, subject: "Watching", topic: " back to\tthe  video " }, { at: 10106, subject: "\"Gaming\"", topic: "" }]),
    "02:43:19\t=INDIRECT(\"C\"&ROW()+1)-INDIRECT(\"C\"&ROW())\tWatching\tback to the video\n02:48:26\t=INDIRECT(\"C\"&ROW()+1)-INDIRECT(\"C\"&ROW())\t\"\"\"Gaming\"\"\"\t");
});

test("words cut into lines at pauses; a piece without word times stays whole", () => {
  const l = T.lwodLines([{ t: 10, text: "so anyway chat hello", w: [0, 4, 34, 37] }, { t: 22.5, text: "an old piece", w: null }]);
  assert.deepStrictEqual(l.map((x) => [x.t, x.text, x.rough]), [[10, "so anyway", false], [13.4, "chat hello", false], [22.5, "an old piece", true]]);
});

test("search: a run of words over the lines' ends, from a word's start, and the sheet's rows", () => {
  const items = ["so OpenAI has", "massively overhauled it's sandbox", "open the sandbox"].map((text, i) => ({ t: i, text })).concat({ t: 3, label: "Watching: sandbox clip" });
  assert.deepStrictEqual(T.lwodFind(items, "open"), { lines: [0, 2], marks: { 0: [1], 2: [0] } });
  assert.deepStrictEqual(T.lwodFind(items, "has  Massively"), { lines: [0], marks: { 0: [2], 1: [0] } });
  assert.deepStrictEqual(T.lwodFind(items, "its sand"), { lines: [1], marks: { 1: [2, 3] } });
  assert.deepStrictEqual(T.lwodFind(items, "sandbox").lines, [1, 2, 3]);
  assert.deepStrictEqual(T.lwodFind(items, "hauled"), { lines: [1], marks: { 1: [1] } }, "inside a word, when nowhere at a start");
  assert.deepStrictEqual(T.lwodFind(items, "s"), { lines: [], marks: {} });
  assert.deepStrictEqual(T.lwodFind(items, "debate").lines, []);
});

test("YouTube's clock from the player's, as the sound of both had it", () => {
  const began = T.lwodBegan("#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:0\n#EXT-X-PROGRAM-DATE-TIME:2026-12-26T18:45:49.768Z\n#EXTINF:11.584,\n0.vtt\n#EXT-X-PROGRAM-DATE-TIME:2026-12-26T18:46:01.335Z\n");
  assert.strictEqual(began, 1798310749.768);
  assert.strictEqual(T.lwodBegan("#EXTM3U\n"), null);
  // [currentTime, mediaReferenceTime] at two places, with 5 s lost on YouTube between them.
  const seen = {};
  [[3004.708416, 1798313751.2696073], [15004.437168, 1798325755.9789755]].forEach(([cur, ref]) => { const t = ref - began; seen[Math.floor(t / 60)] = cur - t; });
  // The same sound: at 2995.084 on Kick and 2998.253 on YouTube, at 15000.102 and 14998.280.
  assert(Math.abs(2995.084 + T.lwodShift(seen, 2995.084, -3) - 2998.253) < 0.1);
  assert(Math.abs(15000.102 + T.lwodShift(seen, 15000.102, -3) - 14998.28) < 0.1);
  assert.strictEqual(T.lwodShift({}, 100, -3), -3);
  // 27 Dec 2026: the sites' starts said -6, the sound of both +1.1. Kick's own clock is nearer.
  assert.strictEqual(T.lwodGuess(1798410560, 1798410566), 0);
  assert.strictEqual(T.lwodGuess(1000, 1600), -600); // YouTube came on ten minutes later
});

test("the line being said at a time", () => {
  const items = [{ t: 10 }, { t: 13 }, { t: 22.5 }];
  assert.deepStrictEqual([9, 10, 12.9, 13, 100].map((t) => T.lwodAt(items, t)), [-1, 0, 0, 1, 2]);
  assert.strictEqual(T.lwodAt([], 5), -1);
});

test("what the sheet lacks", () => {
  const now = { live: true, youtube: "eTjqwW2H9ck", chapters_checked: 1, chapters_sheet: { id: "x", gid: "1", row: 103, link: "https://youtu.be/TBD3", next: 104, state: "placeholder" } };
  assert.strictEqual(T.lwodMissing(now).cell, "G103");
  assert(/youtu\.be\/TBD3/.test(T.lwodMissing(now).text));
  assert(/isn't in the sheet yet/.test(T.lwodMissing(Object.assign({}, now, { chapters_sheet: null })).text));
  assert.strictEqual(T.lwodMissing(Object.assign({}, now, { chapters_sheet: { state: "live" } })), null);
  assert.strictEqual(T.lwodMissing(null), null);
});

process.exit(failed ? 1 : 0);
