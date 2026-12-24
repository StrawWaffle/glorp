// The userscript's audio cleaning ("Audio cleaning") and text files ("Text files") in
// pages/userscript/glorp.user.js, against small tagged sounds made with ffmpeg (fixtures/):
//   node scripts/userscript-test/audio.test.cjs
// With ffmpeg and ffprobe on PATH it also checks that each cleaned file decodes to the very
// same sound as before, and that ffprobe sees no tags.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");
const { spawnSync } = require("child_process");

const src = fs.readFileSync(path.join(__dirname, "..", "..", "pages/userscript/glorp.user.js"), "utf8");
const cut = (from, to) => {
  const a = src.indexOf(from), b = src.indexOf(to);
  assert(a > 0 && b > a, from.trim() + " is in the userscript");
  return src.slice(a, b);
};
const { cleanAudio, cleanVideo, audioFormat, textFormat, readText, asMarkdown, StripError } = new Function(
  cut("  // ---- Metadata stripping ---", "  // ---- end of metadata stripping\n") + cut("  // ---- Video cleaning\n", "  // ---- end of video cleaning\n") +
  cut("  // ---- Audio cleaning\n", "  // ---- end of Text files\n") +
  "\nreturn { cleanAudio, cleanVideo, audioFormat, textFormat, readText, asMarkdown, StripError };")();

const fixture = (name) => new Uint8Array(fs.readFileSync(path.join(__dirname, "fixtures", name)));
const has = (b, text) => Buffer.from(b).indexOf(Buffer.from(text, "latin1")) >= 0;
const tools = spawnSync("ffprobe", ["-version"]).status === 0 && spawnSync("ffmpeg", ["-version"]).status === 0;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "glorp-audio-"));
/** [bytes] decoded: its samples' MD5, and every tag and stream ffprobe sees. */
function heard(bytes, ext) {
  const file = path.join(dir, "sound." + ext);
  fs.writeFileSync(file, bytes);
  const md5 = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-map", "0:a", "-f", "md5", "-"], { encoding: "utf8" });
  assert.strictEqual(md5.status, 0, "decodes"); assert.strictEqual(md5.stderr.trim(), "", "decodes without errors");
  const j = JSON.parse(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format_tags:stream_tags:stream=codec_type", "-of", "json", file], { encoding: "utf8" }).stdout);
  return { md5: md5.stdout.trim(), streams: j.streams.map((s) => s.codec_type), tags: [j.format && j.format.tags || {}].concat(j.streams.map((s) => s.tags || {})).flatMap((t) => Object.keys(t).map((k) => k + "=" + t[k])) };
}

const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const SECRETS = ["My_secret_title", "Jane_Doe", "51.5074", "bext_secret"];

for (const [name, format] of [["tagged.mp3", "MP3"], ["tagged.wav", "WAV"], ["tagged.flac", "FLAC"], ["tagged.ogg", "OGG"], ["tagged.opus", "OGG"], ["tagged.m4a", "M4A"]]) {
  test(name + " loses its tags and keeps its sound", async () => {
    const before = fixture(name), ext = name.split(".")[1];
    assert(SECRETS.some((t) => has(before, t)), "the fixture has tags");
    const was = tools && heard(before, ext);
    const r = await (format === "M4A" ? cleanVideo : cleanAudio)(before.slice());
    assert.strictEqual(r.format, format);
    assert.strictEqual(r.audio, true); assert(!r.video);
    assert(r.removed.other || r.removed.location, "says something was removed");
    for (const t of SECRETS) assert(!has(r.bytes, t), t + " is gone");
    if (!tools) return;
    const now = heard(r.bytes, ext);
    assert.strictEqual(now.md5, was.md5, "the same sound");
    assert(!now.tags.some((t) => /title|artist|comment|date|description/i.test(t)), "ffprobe sees none: " + now.tags.join(", "));
  });
}
test("a clean file comes out as it went in, with nothing said to be removed", async () => {
  for (const n of ["tagged.mp3", "tagged.wav", "tagged.flac", "tagged.ogg", "tagged.opus"]) {
    const once = await cleanAudio(fixture(n)), twice = await cleanAudio(once.bytes.slice());
    assert(Buffer.from(once.bytes).equals(Buffer.from(twice.bytes)), n);
    assert.strictEqual(twice.removed.other, false, n);
  }
});
test("broken files are refused, never half cleaned", async () => {
  for (const n of ["tagged.wav", "tagged.flac", "tagged.ogg", "tagged.opus"]) {
    await assert.rejects(cleanAudio(fixture(n).slice(0, 60)), StripError, n);
  }
  await assert.rejects(cleanAudio(new Uint8Array(400).fill(7)), StripError);
  await assert.rejects(cleanAudio(Uint8Array.from(Buffer.concat([Buffer.from("ID3\x04\0\0\0\0\0\x05", "latin1"), Buffer.alloc(300)]))), StripError, "a tag and no sound");
  const two = Buffer.concat([Buffer.from(fixture("tagged.ogg")), Buffer.from(fixture("tagged.opus"))]);
  await assert.rejects(cleanAudio(new Uint8Array(two)), (e) => /one sound/.test(e.message));
});
test("sound is told from pictures, videos and text by its first bytes", () => {
  assert.strictEqual(audioFormat(Uint8Array.from([0xFF, 0xD8, 0xFF, 0xE0, 0, 16])), null, "a JPEG");
  assert.strictEqual(audioFormat(Uint8Array.from([0xFF, 0xFE, 0x41, 0])), null, "UTF-16 text");
  assert.strictEqual(audioFormat(Uint8Array.from(Buffer.from("RIFF\0\0\0\0WEBPVP8 ", "latin1"))), null, "a WebP");
  assert.strictEqual(audioFormat(new Uint8Array(0)), null);
});
test("text files: by name or type, UTF-8 only", () => {
  assert.strictEqual(textFormat("notes.TXT", ""), "TXT");
  assert.strictEqual(textFormat("a.log", "application/octet-stream"), "TXT");
  assert.strictEqual(textFormat("votes.csv", "application/vnd.ms-excel"), "CSV");
  assert.strictEqual(textFormat("README.md", ""), "MD");
  assert.strictEqual(textFormat("run.bat", "text/plain"), null, "not every file the system calls text");
  assert.strictEqual(textFormat("a.pdf", "application/pdf"), null);
  const enc = (t) => new TextEncoder().encode(t);
  assert.strictEqual(readText(enc("\ufeffhei på deg"), "TXT").text, "hei på deg", "no byte order mark");
  assert.throws(() => readText(Uint8Array.from([0x68, 0xE5, 0x69]), "TXT"), StripError);
  assert.throws(() => readText(enc("a\0b"), "TXT"), StripError);
  assert.throws(() => readText(enc(" \n"), "TXT"), StripError);
});
test("text on a Markdown page: as written, Markdown as Markdown", () => {
  assert.strictEqual(asMarkdown({ format: "TXT", text: "# not a title\r\n*a*\n" }), "```\n# not a title\n*a*\n```");
  assert.strictEqual(asMarkdown({ format: "TXT", text: "a ``` b" }), "````\na ``` b\n````");
  assert.strictEqual(asMarkdown({ format: "MD", text: "# Title" }), "# Title");
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); console.log("ok  " + name); } catch (e) { console.log("FAIL " + name); console.error(e); process.exitCode = 1; }
  }
  fs.rmSync(dir, { recursive: true, force: true });
  if (!process.exitCode) console.log(tests.length + " passed" + (tools ? "" : " (no ffmpeg: sound not compared)"));
})();
