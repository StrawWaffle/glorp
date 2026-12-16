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
const { catchUpRate, parseKickTime, clockText, edgeOf, edgeRewrite, chapterColor, liveChapters, hlsVariants, hlsPieces, clipRequests } = new Function(src.slice(start, end) +
  "\nreturn { catchUpRate, parseKickTime, clockText, edgeOf, edgeRewrite, chapterColor, liveChapters, hlsVariants, hlsPieces, clipRequests };")();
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

test("LWOD chapters: DGG DVR's kind colours", () => {
  assert.strictEqual(chapterColor("Watching: H3 SLOP"), "#5f9ea0");
  assert.strictEqual(chapterColor("Clicking Links: Random links"), "#c8794a");
  assert.strictEqual(chapterColor("AFK: Intro screen"), "#4a4e55");
  assert.strictEqual(chapterColor("Debate: someone"), "#d9b44a");
  assert.strictEqual(chapterColor("Something new: x"), "#b0a57f");
  assert.strictEqual(chapterColor("no kind here"), "#2a3330");
  // The same colours as DGG DVR's own list, when its checkout is beside this one.
  const kinds = path.join(root, "..", "dgg-dvr", "src", "lib", "kinds.ts");
  if (fs.existsSync(kinds)) {
    const theirs = [...fs.readFileSync(kinds, "utf8").matchAll(/\["[^"]+", "(#[0-9a-f]{6})"/g)].map((m) => m[1]);
    const mine = [...src.slice(src.indexOf("function chapterColor"), src.indexOf("function liveChapters")).matchAll(/\["(#[0-9a-f]{6})"/g)].map((m) => m[1]);
    assert.deepStrictEqual(mine, theirs);
  }
});

test("LWOD chapters: moved from YouTube's clock to Kick's recording, for this broadcast only", () => {
  const now = { live: true, kick_start: 1000, youtube_start: 1010, chapters: [[70, "Watching: b"], [0, "AFK: a", "sheet/row"], ["x", "bad"]] };
  assert.deepStrictEqual(liveChapters(now, 1000).map((c) => [c.at, c.label]), [[10, "AFK: a"], [80, "Watching: b"]]);
  assert.deepStrictEqual(liveChapters(Object.assign({}, now, { kick_start: 9000 }), 1000), []);
  assert.deepStrictEqual(liveChapters(Object.assign({}, now, { live: false }), 1000), []);
  assert.deepStrictEqual(liveChapters(now, NaN), []);
});

test("clips: Kick's qualities and its byte-range pieces", () => {
  const master = "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1,RESOLUTION=1920x1080,VIDEO=\"1080p60\"\n1080p60/byte-range-variant.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=1,RESOLUTION=852x480\n480p30/v.m3u8\n";
  const base = "https://stream.kick.com/x/media/hls/byte-range-multivariant.m3u8?t=1";
  assert.deepStrictEqual(hlsVariants(master, base), [
    { name: "1080p60", height: 1080, url: "https://stream.kick.com/x/media/hls/1080p60/byte-range-variant.m3u8" },
    { name: "480p", height: 480, url: "https://stream.kick.com/x/media/hls/480p30/v.m3u8" }]);
  const media = "#EXTM3U\n#EXT-X-TARGETDURATION:12\n#EXTINF:2.000,\n#EXT-X-BYTERANGE:100@0\n0.ts\n#EXTINF:2.000,\n#EXT-X-BYTERANGE:50\n0.ts\n#EXTINF:1.5,\n#EXT-X-BYTERANGE:70@0\n1.ts\n#EXTINF:2,\n2.ts\n";
  const pieces = hlsPieces(media, "https://stream.kick.com/x/media/hls/720p60/v.m3u8");
  assert.deepStrictEqual(pieces.map((p) => [p.start, p.dur, p.url.slice(-4), p.off, p.len]), [
    [0, 2, "0.ts", 0, 100], [2, 2, "0.ts", 100, 50], [4, 1.5, "1.ts", 0, 70], [5.5, 2, "2.ts", null, null]]);
});

test("clips: the pieces a part needs, one before IN, ranges of a file together", () => {
  const pieces = [
    { start: 0, dur: 2, url: "a", off: 0, len: 100 }, { start: 2, dur: 2, url: "a", off: 100, len: 50 },
    { start: 4, dur: 2, url: "a", off: 150, len: 60 }, { start: 6, dur: 2, url: "b", off: 0, len: 70 }, { start: 8, dur: 2, url: "c", off: null, len: null }];
  assert.deepStrictEqual(clipRequests(pieces, 4.5, 7), { first: 2, requests: [{ url: "a", off: 100, len: 110 }, { url: "b", off: 0, len: 70 }] });
  assert.deepStrictEqual(clipRequests(pieces, 0.5, 1), { first: 0, requests: [{ url: "a", off: 0, len: 100 }] });
  assert.deepStrictEqual(clipRequests(pieces, 8, 9), { first: 6, requests: [{ url: "b", off: 0, len: 70 }, { url: "c", off: null, len: null }] });
  assert.strictEqual(clipRequests(pieces, 20, 30), null);
});

test("clips: the player loads the same pinned Mediabunny as the userscript's video editing", () => {
  const pins = [...src.matchAll(/var MEDIABUNNY = (\[[^\]]+\]);/g)].map((m) => m[1]);
  assert.strictEqual(pins.length, 2);
  assert.strictEqual(pins[0], pins[1]);
});

if (failed) { console.log(failed + " failed"); process.exit(1); }
