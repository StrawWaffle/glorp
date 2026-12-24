// The userscript's list of recent uploads, with the script manager's storage and requests
// stood in for, and the hosts as pages/upload-hosts.json has them:
//   node scripts/userscript-test/uploads.test.cjs
// Runs the "Recent uploads" block of pages/userscript/glorp.user.js on its own; nothing
// reaches a real host.
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const root = path.join(__dirname, "..", "..");
const src = fs.readFileSync(path.join(root, "pages/userscript/glorp.user.js"), "utf8");
const start = src.indexOf("  // ---- Recent uploads ---");
const end = src.indexOf("  // ---- end of Recent uploads\n");
assert(start > 0 && end > start, "the Recent uploads block is in the userscript");

/** The block with fake GM storage, and the host file's hosts as the script reads them. */
function load() {
  const store = {};
  const requests = [];
  const GM = {
    getValue: async (k, d) => (k in store ? JSON.parse(JSON.stringify(store[k])) : d),
    setValue: async (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    xmlHttpRequest: (o) => { requests.push(o.method + " " + o.url); },
  };
  const hosts = JSON.parse(fs.readFileSync(path.join(root, "pages/upload-hosts.json"), "utf8")).hosts;
  const uploadHost = (id) => hosts.filter((h) => h.id === id)[0] || null;
  const hostOffNote = (h) => h.offNote || h.label + " is switched off for now.";
  const MIME = { JPEG: "image/jpeg" };
  // No canvas in node: no thumbnail, as a browser that can't draw the picture.
  const createImageBitmap = () => Promise.reject(new Error("no canvas"));
  const api = new Function("GM", "uploadHost", "hostOffNote", "MIME", "createImageBitmap", "panel", "el", "uploadKind",
    src.slice(start, end) + "\nreturn { keptFor, recentFresh, recentFate, recentCanDelete, loadRecent, addRecent, markDeleted, RECENT_KEY };",
  )(GM, uploadHost, hostOffNote, MIME, createImageBitmap, null, null, () => "picture");
  return Object.assign(api, { store, requests, uploadHost });
}

let tests = 0;
const queue = [];
function test(name, fn) { queue.push([name, fn]); }

test("how long a host keeps it", () => {
  const { keptFor } = load();
  assert.strictEqual(keptFor(3600000), "1 hour");
  assert.strictEqual(keptFor(72 * 3600000), "3 days");
  assert.strictEqual(keptFor(300000), "5 minutes");
  assert.strictEqual(keptFor(12 * 3600000), "12 hours");
});

test("the last twenty, newest first; expired rows drop off", async () => {
  const t = load();
  for (let i = 0; i < 25; i++) await t.addRecent("catbox", { link: "https://files.catbox.moe/f" + i + ".png" }, null, {});
  let list = await t.loadRecent();
  assert.strictEqual(list.length, 20);
  assert.strictEqual(list[0].link, "https://files.catbox.moe/f24.png");
  assert.strictEqual(list[19].link, "https://files.catbox.moe/f5.png");
  await t.addRecent("litterbox", { link: "https://litter.catbox.moe/b.png" }, 3600000, {});
  list = await t.loadRecent();
  assert(list[0].expires > Date.now() + 3590000 && list[0].expires <= Date.now() + 3600000);
  assert.strictEqual(list[0].del, undefined, "no delete links are kept");
  assert.strictEqual(t.requests.length, 0, "nothing goes on the network");
  const later = t.recentFresh(t.store[t.RECENT_KEY], Date.now() + 3600001);
  assert.strictEqual(later.some((u) => u.host === "litterbox"), false);
  assert.strictEqual(later.length, 19);
});

test("rows from a host that's off stay, and say its links are dead", async () => {
  const t = load();
  const now = Date.now();
  // As femboy.beauty's were kept before it went offline, delete link and all.
  t.store[t.RECENT_KEY] = [
    { host: "femboy", link: "https://femboy.beauty/abc123", at: now - 1000, expires: null, del: "https://femboy.beauty/delete?k3y" },
    { host: "imgur", link: "https://i.imgur.com/x.png", at: now - 2000, expires: null },
    { host: "catbox", link: "https://files.catbox.moe/a.png", at: now - 3000, expires: null },
  ];
  const list = await t.loadRecent();
  assert.deepStrictEqual(list.map((u) => u.host), ["femboy", "catbox"], "hosts the file doesn't know drop off");
  assert(/offline/.test(t.recentFate(list[0], t.uploadHost("femboy"), now)));
  assert.strictEqual(t.recentFate(list[1], t.uploadHost("catbox"), now), "Can't be deleted. " + t.uploadHost("catbox").keepsNote);
  const lb = { host: "litterbox", link: "https://litter.catbox.moe/b.png", at: now, expires: now + 3600000 };
  assert(/^Can't be deleted sooner: Litterbox deletes it after 1 hour, at /.test(t.recentFate(lb, t.uploadHost("litterbox"), now)));
  const off = Object.assign({}, t.uploadHost("litterbox"), { off: true, offNote: "Litterbox is down." });
  assert.strictEqual(t.recentFate(lb, off, now), "Litterbox is down.");
});

test("uploads made with the catbox.moe account: a flag on the row, never the key", async () => {
  const t = load();
  await t.addRecent("catbox", { link: "https://files.catbox.moe/acc.png", account: true }, null, {});
  await t.addRecent("catbox", { link: "https://files.catbox.moe/anon.png" }, null, {});
  await t.addRecent("litterbox", { link: "https://litter.catbox.moe/q.png" }, 3 * 24 * 3600000, {});
  const raw = t.store[t.RECENT_KEY];
  assert.deepStrictEqual(raw.map((u) => [u.host, u.account]), [["litterbox", undefined], ["catbox", undefined], ["catbox", true]]);
  assert(raw.every((u) => !("userhash" in u) && !("key" in u)));
  const cb = t.uploadHost("catbox"), now = Date.now();
  assert.strictEqual(t.recentFate(raw[2], cb, now), "With your catbox.moe account: kept for good");
  assert(/^Can't be deleted\. Anonymous uploads/.test(t.recentFate(raw[1], cb, now)));
  assert(/^Can't be deleted sooner: Litterbox deletes it after 3 days, at /.test(t.recentFate(raw[0], t.uploadHost("litterbox"), now)));
  await t.markDeleted("https://files.catbox.moe/acc.png");
  const after = t.store[t.RECENT_KEY];
  assert.strictEqual(after.length, 3);
  assert.strictEqual(after[2].deleted, true);
  assert.strictEqual(after[1].deleted, undefined);
  assert.strictEqual(t.recentFate(after[2], cb, now), "Deleted from catbox.moe");
  assert.strictEqual(t.requests.length, 0, "the list itself asks nothing of the host");
});

test("img.fish's delete link and put.icu's key: kept with the row, in GM storage only, forgotten once deleted", async () => {
  const t = load();
  const DESTROY = "https://img.fish/destroy/abc";
  await t.addRecent("imgfish", { link: "https://img.fish/a.png", deleteSecret: DESTROY }, null, {});
  await t.addRecent("puticu", { link: "https://put.icu/s/b.png", deleteSecret: "k3y", deleteAt: "https://put.icu/b.png" }, 3600000, {});
  await t.addRecent("imgfish", { link: "https://img.fish/c.png" }, null, {});
  await t.addRecent("nuuls", { link: "https://i.nuuls.com/d.png", deleteAt: "https://i.nuuls.com/x" }, null, {});
  const raw = t.store[t.RECENT_KEY];
  assert.deepStrictEqual(raw.map((u) => [u.host, u.del, u.delAt]), [["nuuls", undefined, undefined], ["imgfish", undefined, undefined],
    ["puticu", "k3y", "https://put.icu/b.png"], ["imgfish", DESTROY, undefined]]);
  assert.strictEqual(t.requests.length, 0, "nothing goes on the network");
  const now = Date.now(), fish = t.uploadHost("imgfish"), put = t.uploadHost("puticu"), nu = t.uploadHost("nuuls");
  assert.strictEqual(t.recentCanDelete(raw[3], fish), true);
  assert.strictEqual(t.recentCanDelete(raw[2], put), true);
  assert.strictEqual(t.recentCanDelete(raw[1], fish), false, "no delete link came back");
  assert.strictEqual(t.recentCanDelete(raw[0], nu), false, "i.nuuls.com has no delete");
  assert.strictEqual(t.recentCanDelete(raw[3], Object.assign({}, fish, { off: true })), false, "a host switched off: nothing to delete");
  assert.strictEqual(t.recentFate(raw[3], fish, now), "Kept for an unknown time. " + fish.keepsNote);
  assert(/^Deleted after 1 hour, at /.test(t.recentFate(raw[2], put, now)), "put.icu can be deleted sooner");
  assert.strictEqual(t.recentFate(raw[1], fish, now), "Can't be deleted from here: no delete key was kept for it. " + fish.keepsNote);
  assert.strictEqual(t.recentFate(raw[0], nu, now), "Can't be deleted. " + nu.keepsNote);
  await t.markDeleted("https://put.icu/s/b.png");
  const after = t.store[t.RECENT_KEY];
  assert.strictEqual(after[2].deleted, true);
  assert.strictEqual("del" in after[2] || "delAt" in after[2], false, "the key is forgotten");
  assert.strictEqual(after[3].del, DESTROY, "the others keep theirs");
  assert.strictEqual(t.recentFate(after[2], put, now), "Deleted from put.icu");
  assert.strictEqual(t.recentCanDelete(after[2], put), false);
});

test("Delete is offered on account rows and rows with a kept secret, and asks first", () => {
  const block = src.slice(start, end);
  assert(/function deleteRecent\(u, h, say\)[\s\S]*?if \(!confirm\(/.test(block), "asks before deleting");
  assert(/account \? deleteUpload\(h, u\.link, key\) : deleteWithSecret\(h, u\)/.test(block));
  assert(/if \(recentCanDelete\(u, h\)\) \{\s*var said/.test(block), "only rows it can delete get Delete");
  assert(!/diag\(/.test(block), "the list logs nothing");
  assert(!/localStorage|sessionStorage/.test(block), "never the page's storage");
});

(async () => {
  for (const [name, fn] of queue) { tests++; await fn(); console.log("ok  " + name); }
  console.log(tests + " tests passed");
})().catch((e) => { console.error(e); process.exit(1); });
