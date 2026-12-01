// The userscript's video cleaning ("Video cleaning" in pages/userscript/glorp.user.js)
// against small videos made with ffmpeg (fixtures/), run on its own:
//   node scripts/userscript-test/videos.test.cjs
// With ffprobe on PATH it also checks each cleaned video still decodes and has
// no tags left that ffprobe can see.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");
const { spawnSync } = require("child_process");

const root = path.join(__dirname, "..", "..");
const src = fs.readFileSync(path.join(root, "pages/userscript/glorp.user.js"), "utf8");
const cut = (from, to) => {
  const a = src.indexOf(from), b = src.indexOf(to);
  assert(a > 0 && b > a, from.trim() + " is in the userscript");
  return src.slice(a, b);
};
const strip = cut("  // ---- Metadata stripping ---", "  // ---- end of metadata stripping\n");
const video = cut("  // ---- Video cleaning\n", "  // ---- end of video cleaning\n");
const { cleanVideo, videoFormat, StripError } = new Function(strip + video + "\nreturn { cleanVideo, videoFormat, StripError };")();

const fixture = (name) => new Uint8Array(fs.readFileSync(path.join(__dirname, "fixtures", name)));
const hasBytes = (b, text) => Buffer.from(b).indexOf(Buffer.from(text, "latin1")) >= 0;
const probe = spawnSync("ffprobe", ["-version"]).status === 0;

/** Decodes [bytes] with ffmpeg and lists the tags ffprobe still sees (only with ffprobe on PATH). */
function checkPlays(bytes, ext) {
  if (!probe) return [];
  const file = path.join(os.tmpdir(), "glorp-video-test." + ext);
  fs.writeFileSync(file, bytes);
  const decode = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-f", "null", "-"], { encoding: "utf8" });
  assert.strictEqual(decode.status, 0, "decodes");
  assert.strictEqual(decode.stderr.trim(), "", "decodes without errors");
  const tags = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format_tags:stream_tags", "-of", "json", file], { encoding: "utf8" });
  const j = JSON.parse(tags.stdout);
  fs.unlinkSync(file);
  return [j.format && j.format.tags || {}].concat((j.streams || []).map((s) => s.tags || {}))
    .flatMap((t) => Object.keys(t).map((k) => k.toLowerCase() + "=" + t[k]));
}

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test("an MP4 with ffmpeg's tags loses location, make, model, title and dates", async () => {
  const before = fixture("phone-tags.mp4");
  const size = before.length;
  assert(hasBytes(before, "+51.5074") && hasBytes(before, "TestCam"));
  const r = await cleanVideo(before);
  assert.strictEqual(r.format, "MP4");
  assert.strictEqual(r.bytes.length, size, "same size: nothing moved");
  assert.deepStrictEqual(r.removed, { location: true, camera: false, other: true });
  for (const t of ["+51.5074", "TestCam", "Phone 9", "My secret title"]) assert(!hasBytes(r.bytes, t), t + " is gone");
  const left = checkPlays(r.bytes, "mp4");
  assert(!left.some((t) => /location|make|model|title|creation_time/.test(t)), "ffprobe sees none: " + left.join(", "));
});

test("an MP4's binary location (loci) counts as location", async () => {
  const r = await cleanVideo(fixture("loci.mp4"));
  assert.strictEqual(r.removed.location, true);
  const left = checkPlays(r.bytes, "mp4");
  assert(!left.some((t) => /location|creation_time/.test(t)), left.join(", "));
});

test("a WebM loses its title, date, tags and track names", async () => {
  const r = await cleanVideo(fixture("tagged.webm"));
  assert.strictEqual(r.format, "WebM");
  assert.strictEqual(r.removed.other, true);
  for (const t of ["My secret title", "2026-11-30", "Cam track"]) assert(!hasBytes(r.bytes, t), t + " is gone");
  const left = checkPlays(r.bytes, "webm");
  assert(!left.some((t) => /title|date/.test(t)), left.join(", "));
});

test("a WebM written as a stream (sizes unknown) is cleaned too", async () => {
  const before = fixture("live.webm");
  assert(hasBytes(before, "Live title"));
  const r = await cleanVideo(before);
  assert(!hasBytes(r.bytes, "Live title"));
  checkPlays(r.bytes, "webm");
});

test("cleaning a cleaned video finds nothing more", async () => {
  const once = await cleanVideo(fixture("tagged.webm"));
  const twice = await cleanVideo(Uint8Array.from(once.bytes));
  assert.deepStrictEqual(twice.removed, { location: false, camera: false, other: false });
  assert(Buffer.from(twice.bytes).equals(Buffer.from(once.bytes)));
});

test("QuickTime, other files and damaged videos are refused", async () => {
  assert.strictEqual(videoFormat(fixture("plain.mov")), "MOV");
  await assert.rejects(cleanVideo(fixture("plain.mov")), (e) => e instanceof StripError && /WebM and MP4/.test(e.message));
  await assert.rejects(cleanVideo(new Uint8Array([1, 2, 3, 4, 5])), StripError);
  const cutShort = fixture("phone-tags.mp4").slice(0, 3000);
  await assert.rejects(cleanVideo(cutShort), (e) => e instanceof StripError && /damaged/.test(e.message));
});

test("a track that isn't picture, sound or subtitles is refused", async () => {
  const b = fixture("loci.mp4");
  // The handler type, 8 bytes into the mdia's hdlr box (after its version, flags and pre_defined).
  const at = Buffer.from(b).indexOf(Buffer.from("hdlr", "latin1")) + 12;
  assert.strictEqual(Buffer.from(b.slice(at, at + 4)).toString("latin1"), "vide");
  b.set(Buffer.from("gpmd", "latin1"), at);
  await assert.rejects(cleanVideo(b), (e) => e instanceof StripError && /data track \(gpmd\)/.test(e.message));
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); console.log("ok   " + name); } catch (e) { console.log("FAIL " + name); console.log(e); process.exitCode = 1; }
  }
  if (!probe) console.log("(ffprobe not found: playback not checked)");
})();
