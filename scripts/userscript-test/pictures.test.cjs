// Which pictures in chat load by themselves, and what the upload flow says about each host:
//   node scripts/userscript-test/pictures.test.cjs
// Runs the userscript's "Picture sites" (with the picture link reader before it) and its
// "Upload hosts" block with the page's storage and the script manager stood in for:
// - pictures from chat-gui's own list load as before; from the upload sites Glorp adds
//   (img.fish, put.icu, i.nuuls.com, litter.catbox.moe) they wait to be asked for;
// - "Always from" remembers a site in state.local (this browser only), and it can be taken off;
// - chat's own "Preview images from any site" (previewallimages) asks nothing;
// - each host's line on who sees whose IP address, and links to its site and terms.
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const root = path.join(__dirname, "..", "..");
const src = fs.readFileSync(path.join(root, "pages/userscript/glorp.user.js"), "utf8");
const cut = (from, to) => {
  const a = src.indexOf(from), b = src.indexOf(to, a);
  assert(a > 0 && b > a, from.trim() + " is in the userscript");
  return src.slice(a, b);
};
const hostsBlock = cut("  // ---- Upload hosts\n", "  // ---- end of Upload hosts\n");
const picturesBlock = cut("  var IMGUR_HOSTS = ", "  // ---- end of Picture sites\n");

/** A fresh copy of both blocks; [chat]: chat-gui's settings as it stores them in localStorage. */
function load(opts = {}) {
  const state = { settings: {}, local: JSON.parse(JSON.stringify(opts.local || {})) };
  let saves = 0, applies = 0;
  const chat = new Map(Object.entries(opts.chat || {}));
  const localStorage = { getItem: (k) => (k === "chat.settings" ? JSON.stringify(Array.from(chat)) : null) };
  const api = new Function("state", "save", "apply", "localStorage", "get", "CONTROLC_OPEN", "UPLOAD_MAX", "sizeText", "scrollNote",
    hostsBlock + picturesBlock +
      "\nreturn { pictureSites, pictureAsks, setPictureSite, picturePlan, ipNote, CHAT_IMAGE_HOSTS, KNOWN_IMAGE_HOSTS, uploadHost, uploadHosts, hostPrivacy, hostPages, hostSite };",
  )(state, () => { saves++; }, () => { applies++; }, localStorage, (k, d) => d, false, 300 * 1048576, (n) => n + " B", () => {});
  return Object.assign(api, { state, chat, saves: () => saves, applies: () => applies });
}

const tests = [];
function test(name, fn) { tests.push([name, fn]); }

test("chat-gui's own hosts load by themselves; the upload sites Glorp adds wait to be asked for", () => {
  const s = load();
  for (const h of ["imgur.com", "i.imgur.com", "catbox.moe", "files.catbox.moe", "pbs.twimg.com"]) assert.strictEqual(s.pictureAsks(h), false, h);
  for (const h of ["img.fish", "put.icu", "i.nuuls.com", "litter.catbox.moe"]) {
    assert.strictEqual(s.pictureAsks(h), true, h);
    assert(s.KNOWN_IMAGE_HOSTS.includes(h), h + " is still previewed (once asked)");
    assert(!s.CHAT_IMAGE_HOSTS.includes(h), h + " isn't on chat's own list");
  }
  // Case doesn't matter; a gone host (femboy.beauty) is on chat's own list anyway.
  assert.strictEqual(s.pictureAsks("IMG.FISH"), true);
  assert.strictEqual(s.pictureAsks("femboy.beauty"), false);
});

test("picturePlan: which links become a picture, and which of those ask first", () => {
  const s = load();
  assert.deepStrictEqual(s.picturePlan("https://img.fish/abc.png"), { src: "https://img.fish/abc.png", ask: "img.fish" });
  assert.deepStrictEqual(s.picturePlan("https://put.icu/s/abc.webp"), { src: "https://put.icu/s/abc.webp", ask: "put.icu" });
  assert.deepStrictEqual(s.picturePlan("https://files.catbox.moe/abc.jpg"), { src: "https://files.catbox.moe/abc.jpg", ask: null });
  assert.deepStrictEqual(s.picturePlan("https://imgur.com/abcdefg"), { src: "https://i.imgur.com/abcdefgm.jpg", ask: null });
  // Not a picture, not https, or a site Glorp doesn't preview at all: nothing.
  assert.strictEqual(s.picturePlan("https://img.fish/abc.mp4"), null);
  assert.strictEqual(s.picturePlan("http://img.fish/abc.png"), null);
  assert.strictEqual(s.picturePlan("https://example.com/abc.png"), null);
});

test("\"Always from\" remembers a site in this browser only, and it can be taken off", () => {
  const s = load();
  s.setPictureSite("img.fish", true);
  assert.deepStrictEqual(s.state.local.pictureSites, ["img.fish"]);
  assert.deepStrictEqual(s.state.settings, {}, "nothing synced");
  assert.strictEqual(s.pictureAsks("img.fish"), false);
  assert.strictEqual(s.picturePlan("https://img.fish/a.png").ask, null);
  assert.strictEqual(s.pictureAsks("put.icu"), true, "only that site");
  s.setPictureSite("IMG.FISH", true); // twice, another case: still once
  s.setPictureSite("put.icu", true);
  assert.deepStrictEqual(s.pictureSites(), ["img.fish", "put.icu"]);
  assert(s.saves() === 3 && s.applies() === 3, "saved and drawn again each time");
  s.setPictureSite("img.fish", false);
  assert.deepStrictEqual(s.pictureSites(), ["put.icu"]);
  assert.strictEqual(s.pictureAsks("img.fish"), true, "asks again once taken off");
  // What an older or broken store left is read safely.
  assert.deepStrictEqual(load({ local: { pictureSites: "img.fish" } }).pictureSites(), []);
  assert.deepStrictEqual(load({ local: { pictureSites: ["img.fish", 3, null, ""] } }).pictureSites(), ["img.fish"]);
  assert.strictEqual(load({ local: { pictureSites: ["img.fish"] } }).pictureAsks("img.fish"), false);
});

test("chat's own \"Preview images from any site\" asks nothing", () => {
  const s = load({ chat: { previewallimages: true } });
  for (const h of ["img.fish", "put.icu", "i.nuuls.com", "litter.catbox.moe", "example.com"]) assert.strictEqual(s.pictureAsks(h), false, h);
  assert.deepStrictEqual(s.picturePlan("https://img.fish/abc.png"), { src: "https://img.fish/abc.png", ask: null });
  assert.deepStrictEqual(s.picturePlan("https://example.com/abc.png"), { src: "https://example.com/abc.png", ask: null });
  // Off again: asks again.
  s.chat.set("previewallimages", false);
  assert.strictEqual(s.pictureAsks("img.fish"), true);
});

test("each host says who sees whose IP address, and links to its site and terms", () => {
  const s = load();
  assert.strictEqual(s.hostPrivacy(s.uploadHost("imgfish")),
    "Not previewed in destiny.gg chat for most people; they see a link. Glorp users who load it share their IP address with img.fish.");
  assert.strictEqual(s.hostPrivacy(s.uploadHost("catbox")),
    "Previewed in destiny.gg chat; everyone who sees it loads it from catbox.moe, which sees their IP address.");
  assert.match(s.hostPrivacy(s.uploadHost("litterbox")), /share their IP address with litter\.catbox\.moe\.$/);
  assert.match(s.hostPrivacy(s.uploadHost("controlc")), /^Not previewed in destiny\.gg chat; .*controlc\.com/);
  assert.deepStrictEqual(s.hostPages(s.uploadHost("imgfish")).map((l) => [l.href, l.text]),
    [["https://img.fish/", "img.fish"], ["https://img.fish/tos", "Terms"]]);
  // A host whose terms are its home page: one link.
  assert.deepStrictEqual(s.hostPages(s.uploadHost("puticu")).map((l) => l.href), ["https://put.icu/"]);
  // Every host offered has a line and at least one link, and the line names the site that
  // the picture placeholder in chat names.
  for (const h of s.uploadHosts()) {
    assert(s.hostPrivacy(h).includes(s.hostSite(h)), h.id);
    assert(s.hostPages(h).length >= 1, h.id);
    for (const d of h.linkHosts || []) if (!h.chatPreviews && h.flow !== "gone") assert.strictEqual(s.pictureAsks(d), true, d);
  }
});

let failed = 0;
for (const [name, fn] of tests) {
  try { fn(); console.log("ok  " + name); } catch (e) { failed++; console.log("FAIL " + name + "\n  " + (e.stack || e).toString().split("\n").slice(0, 4).join("\n  ")); }
}
console.log(tests.length - failed + "/" + tests.length + " passed");
process.exit(failed ? 1 : 0);
