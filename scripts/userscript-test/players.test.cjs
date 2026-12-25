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
const { catchUpRate, parseKickTime, clockText, edgeOf, edgeRewrite, chapterColor, liveChapters, hlsVariants, hlsPieces, hlsNumbered, hlsDated, hlsFull, hlsMerged, clipRequests } = new Function(src.slice(start, end) +
  "\nreturn { catchUpRate, parseKickTime, clockText, edgeOf, edgeRewrite, chapterColor, liveChapters, hlsVariants, hlsPieces, hlsNumbered, hlsDated, hlsFull, hlsMerged, clipRequests };")();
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
  assert.deepStrictEqual(playerConfig({}), { kick: true, at: true, linkers: true, catchUp: 1.5, behind: 3.5, saveAt: 0, saveDisk: false, rewind: 0 });
  assert.deepStrictEqual(playerConfig({ playerKick: false, playerCatchUp: 2, playerDelay: "steadiest", playerSaveAt: 512 }), { kick: false, at: true, linkers: true, catchUp: 2, behind: 15, saveAt: 512, saveDisk: false, rewind: 0 });
  assert.strictEqual(playerConfig({ playerSaveAt: 300 }).saveAt, 0);
  // Over 1 GB only on disk; on disk with nothing to save is off.
  assert.strictEqual(playerConfig({ playerSaveAt: 4096 }).saveAt, 1024);
  assert.deepStrictEqual([playerConfig({ playerSaveAt: 4096, playerSaveDisk: true }).saveAt, playerConfig({ playerSaveAt: 4096, playerSaveDisk: true }).saveDisk], [4096, true]);
  assert.strictEqual(playerConfig({ playerSaveAt: 0, playerSaveDisk: true }).saveDisk, false);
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

test("AngelThump: a live playlist by number (fMP4, absolute addresses)", () => {
  const base = "https://fra1.angelthump.com/hls/abc_yodime/index.m3u8";
  const pl = hlsNumbered("#EXTM3U\n#EXT-X-VERSION:7\n#EXT-X-TARGETDURATION:2\n#EXT-X-MEDIA-SEQUENCE:4676\n#EXT-X-MAP:URI=\"init.mp4\"\n" +
    "#EXT-X-PROGRAM-DATE-TIME:2026-12-20T00:27:21.529Z\n#EXTINF:2.00000,\nhttps://fra1.angelthump.com/hls/abc_yodime/4676.m4s\n" +
    "#EXT-X-PROGRAM-DATE-TIME:2026-12-20T00:27:23.529Z\n#EXTINF:2.00000,\nhttps://fra1.angelthump.com/hls/abc_yodime/4677.m4s\n", base);
  assert.strictEqual(pl.seq, 4676);
  assert.strictEqual(pl.target, 2);
  assert.strictEqual(pl.map, "https://fra1.angelthump.com/hls/abc_yodime/init.mp4");
  assert.strictEqual(pl.path, "https://fra1.angelthump.com/hls/abc_yodime/");
  assert.deepStrictEqual(pl.pieces.map((p) => [p.sn, p.dur, p.url.slice(-8), p.pdt]),
    [[4676, 2, "4676.m4s", "2026-12-20T00:27:21.529Z"], [4677, 2, "4677.m4s", "2026-12-20T00:27:23.529Z"]]);
});

test("AngelThump: saved pieces then live ones, one address each, a gap where one is missing", () => {
  const base = "https://glorp-saved.invalid/at/";
  const saved = [{ sn: 10, dur: 2, pdt: "a" }, { sn: 11, dur: 2, pdt: "b" }];
  const live = [{ sn: 11, dur: 2, url: "x/11", pdt: "b" }, { sn: 13, dur: 2.1, url: "x/13", pdt: "d" }];
  const text = hlsMerged(saved, live, base, 2, base + "init.mp4");
  assert.match(text, /#EXT-X-MEDIA-SEQUENCE:10\n/);
  assert.match(text, /#EXT-X-MAP:URI="https:\/\/glorp-saved.invalid\/at\/init.mp4"/);
  const uris = text.split("\n").filter((l) => l && l[0] !== "#");
  assert.deepStrictEqual(uris, [10, 11, 12, 13].map((n) => base + n + ".m4s"));
  assert.match(text, /#EXT-X-GAP\n#EXTINF:2.00000,\nhttps:\/\/glorp-saved.invalid\/at\/12.m4s/);
  assert.match(text, /#EXTINF:2.10000,\nhttps:\/\/glorp-saved.invalid\/at\/13.m4s/);
  assert.doesNotMatch(text, /ENDLIST/);
  assert.strictEqual(hlsMerged([], [], base, 2), null);
});

test("AngelThump: the live playlist with the saved pieces in front, each at its own address", () => {
  const d = "https://fra1.angelthump.com/hls/abc_yodime/";
  const saved = [{ sn: 10, dur: 2, pdt: "a", url: d + "10.m4s" }, { sn: 11, dur: 2, pdt: "b", url: d + "11.m4s" }];
  const live = [{ sn: 11, dur: 2, url: d + "11.m4s", pdt: "b" }, { sn: 13, dur: 2, url: d + "13.m4s", pdt: "d" }];
  const text = hlsMerged(saved, live, null, 2, d + "init.mp4");
  assert.match(text, /#EXT-X-MEDIA-SEQUENCE:10\n/);
  assert.match(text, /#EXT-X-MAP:URI="https:\/\/fra1.angelthump.com\/hls\/abc_yodime\/init.mp4"/);
  const uris = text.split("\n").filter((l) => l && l[0] !== "#");
  assert.deepStrictEqual(uris, [10, 11, 12, 13].map((n) => d + n + ".m4s"));
  assert.match(text, /#EXT-X-GAP\n#EXTINF:2.00000,\nhttps:\/\/fra1.angelthump.com\/hls\/abc_yodime\/12.m4s/);
});

test("the script runs in Linkers' embed player, with hls.js pinned to the vendored copy", () => {
  assert(/@match\s+https:\/\/linkers\.ooo\/streaming\/embed\/player\/\*/.test(src));
  const m = /@require\s+https:\/\/strawwaffle\.dev\/glorp\/userscript\/vendor\/(hls-[\d.]+\.js)#sha256=([0-9a-f]{64})/.exec(src);
  assert(m, "the hls.js @require");
  const file = fs.readFileSync(path.join(root, "pages/userscript/vendor", m[1]));
  assert.strictEqual(require("crypto").createHash("sha256").update(file).digest("hex"), m[2], "the pin is the vendored file's hash");
  // It only runs when called: glorpHls() gives Hls and leaves no global behind.
  const vm = require("vm"), ctx = {};
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(file.toString("utf8") + ";this.kind = typeof glorpHls; this.before = typeof this.Hls; this.got = typeof glorpHls().isSupported; this.after = typeof this.Hls;", ctx);
  assert.deepStrictEqual([ctx.kind, ctx.before, ctx.got, ctx.after], ["function", "undefined", "function", "undefined"]);
});

test("MPEG-TS (Linkers): the merged playlist has no start piece line", () => {
  const d = "https://live-r2.linkers.ooo/g/720p/";
  const text = hlsMerged([{ sn: 5, dur: 6, pdt: "a", url: d + "segment-5.ts" }], [{ sn: 6, dur: 6, pdt: "b", url: d + "segment-6.ts" }], null, 6, null);
  assert.doesNotMatch(text, /EXT-X-MAP/);
  assert.deepStrictEqual(text.split("\n").filter((l) => l && l[0] !== "#"), [d + "segment-5.ts", d + "segment-6.ts"]);
});

test("Linkers: a playlist without times gets them, the same on every copy, and on across a gap", () => {
  const list = (seq, durs) => "#EXTM3U\n#EXT-X-TARGETDURATION:5\n#EXT-X-MEDIA-SEQUENCE:" + seq + "\n" + durs.map((d, i) => "#EXTINF:" + d.toFixed(6) + ",\nsegment-" + (seq + i) + ".ts").join("\n") + "\n";
  const times = (text) => Object.fromEntries(hlsNumbered(text, "https://x.invalid/a/").pieces.map((p) => [p.sn, Date.parse(p.pdt)]));
  const now = Date.parse("2026-12-25T23:00:00Z"), clock = {};
  // The first one ends now.
  assert.deepStrictEqual(times(hlsDated(list(10, [4, 5, 3]), clock, now)), { 10: now - 12000, 11: now - 8000, 12: now - 3000 });
  // Later ones go on from it, whatever the time is by then.
  assert.deepStrictEqual(times(hlsDated(list(12, [3, 4]), clock, now + 9000)), { 12: now - 3000, 13: now });
  // An older copy that comes late says the same.
  assert.deepStrictEqual(times(hlsDated(list(9, [2, 4, 5]), clock, now + 9000)), { 9: now - 14000, 10: now - 12000, 11: now - 8000 });
  // Two pieces never seen (14, 15) count as long as the listed ones are on average.
  assert.deepStrictEqual(times(hlsDated(list(16, [3, 5]), clock, now + 99000)), { 16: now + 4000 + 8000, 17: now + 4000 + 8000 + 3000 });
  // Left alone: times of its own, and a master playlist.
  const own = "#EXTM3U\n#EXT-X-PROGRAM-DATE-TIME:2026-12-20T00:00:00Z\n#EXTINF:4,\na.ts\n", master = "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\nhigh/index.m3u8\n";
  assert.strictEqual(hlsDated(own, {}, now), own);
  assert.strictEqual(hlsDated(master, {}, now), master);
});

test("Linkers: pieces by their full address, as saving's playlist has them; a master playlist as it is", () => {
  const base = "https://live-r2.linkers.ooo/g/high/index.m3u8?x=1";
  assert.strictEqual(hlsFull("#EXTM3U\r\n#EXTINF:4,\r\nsegment-1.ts\r\n#EXTINF:4,\nhttps://live-r2.linkers.ooo/g/high/segment-2.ts\n", base),
    "#EXTM3U\r\n#EXTINF:4,\r\nhttps://live-r2.linkers.ooo/g/high/segment-1.ts\r\n#EXTINF:4,\nhttps://live-r2.linkers.ooo/g/high/segment-2.ts\n");
  const master = "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\nhigh/index.m3u8\n";
  assert.strictEqual(hlsFull(master, base), master);
});

if (failed) { console.log(failed + " failed"); process.exit(1); }
