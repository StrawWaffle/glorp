// Which links in chat read as their title, and how, for the userscript's
// "Links show their title":
//   node scripts/userscript-test/link-titles.test.cjs
// Runs the "Link titles: matching" block of pages/userscript/glorp.user.js on its
// own, with answers shaped like each source's (made up; nothing is asked).
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const root = path.join(__dirname, "..", "..");
const src = fs.readFileSync(path.join(root, "pages/userscript/glorp.user.js"), "utf8");
const start = src.indexOf("  // ---- Link titles: matching\n");
const end = src.indexOf("  // ---- end of Link titles: matching\n");
assert(start > 0 && end > start, "the Link titles: matching block is in the userscript");
const { linkMedia, titleParts, shorten, titleText } = new Function(src.slice(start, end) + "\nreturn { linkMedia, titleParts, shorten, titleText };")();

let tests = 0;
function test(name, fn) { tests++; fn(); console.log("ok  " + name); }
const platform = (url) => { const m = linkMedia(url); return m ? m.platform : null; };
const text = (parts) => parts && parts.map((p) => p.text).join("");

test("YouTube links, as before", () => {
  for (const u of ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "https://youtu.be/dQw4w9WgXcQ?t=42", "https://youtube.com/shorts/dQw4w9WgXcQ", "https://www.youtube.com/live/dQw4w9WgXcQ"]) {
    assert.strictEqual(linkMedia(u).key, "yt:dQw4w9WgXcQ", u);
  }
  assert.strictEqual(platform("https://www.destiny.gg/bigscreen#youtube/dQw4w9WgXcQ"), null);
  assert.strictEqual(platform("https://www.youtube.com/@someone"), null);
  assert(linkMedia("https://youtu.be/dQw4w9WgXcQ").page, "asked with the page's own fetch, as before");
});

test("Reddit posts", () => {
  const m = linkMedia("https://old.reddit.com/r/AskReddit/comments/AbC123/some_title/?share=1");
  assert.strictEqual(m.platform, "reddit");
  assert.strictEqual(m.key, "rd:abc123");
  assert.strictEqual(m.sub, "AskReddit");
  assert.strictEqual(m.api, "https://www.reddit.com/oembed?url=" + encodeURIComponent("https://www.reddit.com/r/AskReddit/comments/abc123/"));
  assert.strictEqual(linkMedia("https://www.reddit.com/r/AskReddit/comments/abc123/x/comment/def456/").key, "rd:abc123");
  assert.strictEqual(platform("https://www.reddit.com/comments/abc123/"), "reddit");
  assert.strictEqual(platform("https://www.reddit.com/r/AskReddit/"), null);
  assert.strictEqual(platform("https://www.reddit.com/user/someone/"), null);
  assert.strictEqual(platform("https://notreddit.com/r/a/comments/abc123/"), null);
});

test("X posts", () => {
  for (const u of ["https://x.com/someone/status/1234567890", "https://twitter.com/someone/status/1234567890?s=20", "https://mobile.x.com/someone/status/1234567890/photo/1"]) {
    const m = linkMedia(u);
    assert.strictEqual(m.key, "x:1234567890", u);
    assert.strictEqual(m.api, "https://api.fxtwitter.com/status/1234567890");
  }
  assert.strictEqual(platform("https://x.com/someone"), null);
  assert.strictEqual(platform("https://fixupx.com/someone/status/1234567890"), null);
});

test("SoundCloud tracks and sets, not people or SoundCloud's own pages", () => {
  const m = linkMedia("https://soundcloud.com/forss/flickermood?in=x");
  assert.strictEqual(m.key, "sc:forss/flickermood");
  assert.strictEqual(m.api, "https://soundcloud.com/oembed?format=json&url=" + encodeURIComponent("https://soundcloud.com/forss/flickermood"));
  assert.strictEqual(platform("https://m.soundcloud.com/forss/sets/soulhack"), "soundcloud");
  for (const u of ["https://soundcloud.com/forss", "https://soundcloud.com/forss/likes", "https://soundcloud.com/forss/sets", "https://soundcloud.com/discover/sets/new",
    "https://soundcloud.com/search/sounds", "https://soundcloud.com/forss/flickermood/comments"]) assert.strictEqual(platform(u), null, u);
});

test("Spotify tracks, albums, playlists and episodes", () => {
  for (const kind of ["track", "album", "playlist", "episode"]) {
    const m = linkMedia("https://open.spotify.com/" + kind + "/4cOdK2wGLETKBW3PvgPWqT?si=abc");
    assert.strictEqual(m.key, "sp:" + kind + "/4cOdK2wGLETKBW3PvgPWqT");
    assert.strictEqual(m.api, "https://open.spotify.com/oembed?url=" + encodeURIComponent("https://open.spotify.com/" + kind + "/4cOdK2wGLETKBW3PvgPWqT"));
  }
  assert.strictEqual(linkMedia("https://open.spotify.com/intl-de/track/4cOdK2wGLETKBW3PvgPWqT").key, "sp:track/4cOdK2wGLETKBW3PvgPWqT");
  assert.strictEqual(platform("https://open.spotify.com/artist/4cOdK2wGLETKBW3PvgPWqT"), null);
  assert.strictEqual(platform("https://open.spotify.com/track/short"), null);
});

test("Vimeo videos", () => {
  assert.strictEqual(linkMedia("https://vimeo.com/76979871").key, "vm:76979871");
  assert.strictEqual(linkMedia("https://vimeo.com/channels/staffpicks/76979871").key, "vm:76979871");
  assert.strictEqual(linkMedia("https://player.vimeo.com/video/76979871?h=ABCDEF1234").key, "vm:76979871/abcdef1234");
  assert.strictEqual(linkMedia("https://vimeo.com/76979871/abcdef1234").api, "https://vimeo.com/api/oembed.json?url=" + encodeURIComponent("https://vimeo.com/76979871/abcdef1234"));
  assert.strictEqual(platform("https://vimeo.com/staff"), null);
  assert.strictEqual(platform("https://vimeo.com/76979871/collections"), null);
});

test("TikTok videos", () => {
  const m = linkMedia("https://www.tiktok.com/@scout2015/video/6718335390845095173?lang=en");
  assert.strictEqual(m.key, "tt:6718335390845095173");
  assert.strictEqual(m.api, "https://www.tiktok.com/oembed?url=" + encodeURIComponent("https://www.tiktok.com/@scout2015/video/6718335390845095173"));
  assert.strictEqual(platform("https://www.tiktok.com/@scout2015"), null);
  assert.strictEqual(platform("https://vm.tiktok.com/ZMabc/"), null);
});

test("Rumble videos, as the app matches them", () => {
  const m = linkMedia("https://rumble.com/v2v5pki-diablo-iv.html?e9s=src");
  assert.strictEqual(m.key, "rumble:v2v5pki-diablo-iv.html");
  assert.strictEqual(m.api, "https://rumble.com/api/Media/oembed.json?url=" + encodeURIComponent("https://rumble.com/v2v5pki-diablo-iv.html"));
  assert.strictEqual(platform("https://rumble.com/c/Destiny"), null);
});

test("Kick VODs, not channels or clips; Twitch not at all", () => {
  const id = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
  const m = linkMedia("https://kick.com/destiny/videos/" + id);
  assert.strictEqual(m.key, "kick:" + id);
  assert.strictEqual(m.api, "https://kick.com/api/v1/video/" + id);
  assert.strictEqual(m.channel, "destiny");
  assert.strictEqual(platform("https://kick.com/video/" + id), "kick");
  assert.strictEqual(platform("https://kick.com/destiny"), null);
  assert.strictEqual(platform("https://kick.com/destiny/clips/clip_01ABC"), null);
  assert.strictEqual(platform("https://www.twitch.tv/destiny"), null);
  assert.strictEqual(platform("https://clips.twitch.tv/SomeClipSlug"), null);
  assert.strictEqual(platform("https://www.twitch.tv/videos/123456789"), null);
});

test("other links aren't titled", () => {
  for (const u of ["https://files.catbox.moe/a1b2c3.png", "https://example.com/watch?v=dQw4w9WgXcQ", "not a link", "javascript:alert(1)"]) assert.strictEqual(platform(u), null, u);
});

test("how each reads", () => {
  const yt = linkMedia("https://youtu.be/dQw4w9WgXcQ");
  assert.strictEqual(text(titleParts(yt, { title: "A Song", author_name: "A Channel" })), "A Song · A Channel");
  const rd = linkMedia("https://www.reddit.com/r/glorp/comments/abc123/x/");
  assert.strictEqual(text(titleParts(rd, { title: "Cats &amp; dogs", author_name: "someone" })), "r/glorp: Cats & dogs");
  const rd2 = linkMedia("https://www.reddit.com/comments/abc123/");
  assert.strictEqual(text(titleParts(rd2, { title: "T", html: "<a href=\"https://www.reddit.com/r/pics/comments/abc123/\">" })), "r/pics: T");
  const x = linkMedia("https://x.com/someone/status/1234567890");
  const long = "word ".repeat(40).trim();
  const said = text(titleParts(x, { tweet: { text: long, author: { screen_name: "someone", name: "Some One" } } }));
  assert(said.startsWith("@someone: word word"));
  assert(said.endsWith("…") && Array.from(said).length <= "@someone: ".length + 80, said);
  assert.strictEqual(text(titleParts(x, { tweet: { text: "", author: { screen_name: "someone" } } })), "@someone: post");
  assert.strictEqual(titleParts(x, { code: 404, message: "NOT_FOUND" }), null);
  const sc = linkMedia("https://soundcloud.com/forss/flickermood");
  assert.strictEqual(text(titleParts(sc, { title: "Flickermood by Forss", author_name: "Forss" })), "Flickermood · Forss");
  const sp = linkMedia("https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT");
  assert.strictEqual(text(titleParts(sp, { title: "A Track", provider_name: "Spotify" })), "A Track");
  const vm = linkMedia("https://vimeo.com/76979871");
  assert.strictEqual(text(titleParts(vm, { title: "A Video", author_name: "Someone" })), "A Video · Someone");
  const tt = linkMedia("https://www.tiktok.com/@scout2015/video/6718335390845095173");
  assert.strictEqual(text(titleParts(tt, { title: "a caption  #tag", author_name: "Scout" })), "Scout: a caption #tag");
  assert.strictEqual(text(titleParts(tt, { author_unique_id: "scout2015" })), "scout2015: video");
  // TikTok's own documentation example answers with neither: the link stays.
  assert.strictEqual(titleParts(tt, { version: "1.0", type: "video", provider_name: "TikTok" }), null);
  const ru = linkMedia("https://rumble.com/v2v5pki-diablo-iv.html");
  assert.strictEqual(text(titleParts(ru, { title: "Diablo IV", author_name: "A Channel" })), "Diablo IV · A Channel");
  const kick = linkMedia("https://kick.com/destiny/videos/0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d");
  assert.strictEqual(text(titleParts(kick, { livestream: { session_title: "A stream", channel: { slug: "destiny", user: { username: "Destiny" } } } })), "A stream · Destiny");
  assert.strictEqual(text(titleParts(kick, { livestream: { session_title: "A stream" } })), "A stream · destiny");
  assert.strictEqual(titleParts(kick, { message: "Not found" }), null);
  // No title, no answer, or not an object: the plain link.
  assert.strictEqual(titleParts(vm, { author_name: "x" }), null);
  assert.strictEqual(titleParts(vm, null), null);
  assert.strictEqual(titleParts(vm, "<html>"), null);
});

test("titles are text: entities read, markup kept as typed", () => {
  assert.strictEqual(titleText("a &lt;b&gt; &#39;c&#x27; &amp;amp;", true), "a <b> 'c' &amp;");
  assert.strictEqual(titleText("<img src=x onerror=alert(1)>", true), "<img src=x onerror=alert(1)>");
  assert.strictEqual(titleText(" two\n lines "), "two lines");
  assert.strictEqual(titleText(42), "");
  assert.strictEqual(shorten("short", 80), "short");
  assert.strictEqual(Array.from(shorten("😀".repeat(100), 80)).length, 80);
});

test("the blocks' names aren't declared twice in the userscript (a later one would win)", () => {
  const blocks = [["  // ---- Hiding: matching\n", "  // ---- end of Hiding: matching\n"], ["  // ---- Link titles: matching\n", "  // ---- end of Link titles: matching\n"]];
  for (const [a, b] of blocks) {
    const names = [...src.slice(src.indexOf(a), src.indexOf(b)).matchAll(/^  (?:function|var) ([A-Za-z_][\w]*)/gm)].map((m) => m[1]);
    assert(names.length > 3);
    for (const n of names) {
      const count = [...src.matchAll(new RegExp("^  (?:function|var) " + n + "\\b", "gm"))].length;
      assert.strictEqual(count, 1, n + " is declared " + count + " times");
    }
  }
});

test("off until turned on; a stored true (an older version's default, synced) stays on", () => {
  const line = src.split("\n").find((l) => l.trim().startsWith("function titlesOn()"));
  assert(line, "titlesOn is in the userscript");
  const titlesOn = (stored) => new Function("get", line + "\nreturn titlesOn();")(
    (key, fallback) => (key === "linkTitles" && stored !== undefined ? stored : fallback));
  assert.strictEqual(titlesOn(undefined), false);
  assert.strictEqual(titlesOn(true), true);
  assert.strictEqual(titlesOn(false), false);
});

console.log(tests + " tests passed");
