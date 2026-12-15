// Glorp in Kick's and AngelThump's players (the "Stream players" blocks of the userscript):
//   node scripts/userscript-test/players.test.cjs
// The page part's helpers run on their own here; the page part itself is checked by
// players-check.cjs against stand-in players.
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const root = path.join(__dirname, "..", "..");
const src = fs.readFileSync(path.join(root, "pages/userscript/glorp.user.js"), "utf8");
const start = src.indexOf("  // ---- Stream players: page\n");
const end = src.indexOf("  // ---- end of Stream players: page\n");
assert(start > 0 && end > start, "the Stream players: page block is in the userscript");
const { catchUpRate, parseKickTime, clockText, edgeOf, edgeRewrite } = new Function(src.slice(start, end) +
  "\nreturn { catchUpRate, parseKickTime, clockText, edgeOf, edgeRewrite };")();
const cfgStart = src.indexOf("  var PLAYER_BEHIND = ");
const { playerConfig } = new Function(src.slice(cfgStart, src.indexOf("  // ---- Stream players: page\n")) + "\nreturn { playerConfig };")();

let failed = 0;
function test(name, fn) {
  try { fn(); console.log("ok   " + name); } catch (e) { failed++; console.log("FAIL " + name + "\n     " + e.message); }
}

test("the script runs in both players' pages", () => {
  assert(/@match\s+https:\/\/player\.kick\.com\/\*/.test(src));
  assert(/@match\s+https:\/\/player\.angelthump\.com\/\*/.test(src));
});

test("catching up: normal speed close to the target, the full speed from 5 s past it", () => {
  assert.strictEqual(catchUpRate(4, 3.5, 5, 1.5, 1), 1);
  assert.strictEqual(catchUpRate(4.3, 3.5, 5, 1.5, 1), 1.1);
  assert.strictEqual(catchUpRate(6, 3.5, 5, 1.5, 1), 1.25);
  assert.strictEqual(catchUpRate(8.5, 3.5, 5, 1.5, 1), 1.5);
  assert.strictEqual(catchUpRate(60, 3.5, 5, 2, 1), 2);
});

test("catching up: off at 1, and never ahead of the target", () => {
  assert.strictEqual(catchUpRate(30, 3.5, 5, 1, 1), 1);
  assert.strictEqual(catchUpRate(1, 3.5, 5, 2, 1), 1);
  assert.strictEqual(catchUpRate(NaN, 3.5, 5, 2, 1), 1);
});

test("catching up: only while enough is buffered, and a little less to go on than to start", () => {
  assert.strictEqual(catchUpRate(10, 3.5, 1.2, 1.5, 1), 1);
  assert.strictEqual(catchUpRate(10, 3.5, 1.2, 1.5, 1.3), 1.5);
  assert.strictEqual(catchUpRate(10, 3.5, 0.9, 1.5, 1.3), 1);
});

test("Kick's start time is UTC", () => {
  assert.strictEqual(parseKickTime("2026-12-15 21:30:03"), Date.parse("2026-12-15T21:30:03Z"));
  assert(Number.isNaN(parseKickTime("")));
  assert(Number.isNaN(parseKickTime(null)));
});

test("clock text", () => {
  assert.strictEqual(clockText(5), "0:05");
  assert.strictEqual(clockText(245), "4:05");
  assert.strictEqual(clockText(3723.9), "1:02:03");
  assert.strictEqual(clockText(-4), "0:00");
});

test("AngelThump: only stream servers' /hls/ requests are moved", () => {
  assert.strictEqual(edgeOf("https://fra1.angelthump.com/hls/abc_x/index.m3u8"), "fra1.angelthump.com");
  assert.strictEqual(edgeOf("https://FRA1.angelthump.com/hls/abc_x/1873.m4s"), "fra1.angelthump.com");
  assert.strictEqual(edgeOf("https://vigor.angelthump.com/hls/x.m3u8"), null);
  assert.strictEqual(edgeOf("https://api.angelthump.com/hls/x"), null);
  assert.strictEqual(edgeOf("https://fra1.angelthump.com/thumbnails/x.jpeg"), null);
  assert.strictEqual(edgeOf("https://fra1.angelthump.com.evil.example/hls/x"), null);
  assert.strictEqual(edgeRewrite("https://fra1.angelthump.com/hls/a/index.m3u8?t=1", "nyc1.angelthump.com"), "https://nyc1.angelthump.com/hls/a/index.m3u8?t=1");
});

test("settings: defaults, and nothing odd gets through", () => {
  assert.deepStrictEqual(playerConfig({}), { kick: true, at: true, catchUp: 1.5, behind: 3.5 });
  assert.deepStrictEqual(playerConfig({ playerKick: false, playerCatchUp: 2, playerDelay: "steadiest" }), { kick: false, at: true, catchUp: 2, behind: 15 });
  assert.strictEqual(playerConfig({ playerCatchUp: 9 }).catchUp, 1.5);
  assert.strictEqual(playerConfig({ playerDelay: "nope" }).behind, 3.5);
});

if (failed) { console.log(failed + " failed"); process.exit(1); }
