// The userscript's list of recent uploads against the app's cases (RecentUploadsTest in
// shared/src/commonTest), with the script manager's storage and requests stood in for:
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

/** The block with fake GM storage and requests; [answer] is what femboy.beauty's delete says. */
function load(answer) {
  const store = {};
  const requests = [];
  const GM = {
    getValue: async (k, d) => (k in store ? JSON.parse(JSON.stringify(store[k])) : d),
    setValue: async (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    xmlHttpRequest: (o) => {
      requests.push(o.method + " " + o.url + (o.anonymous ? " anonymous" : ""));
      setTimeout(() => (answer ? o.onload(answer) : o.onerror(new Error("offline"))), 0);
    },
  };
  const UPLOAD_HOSTS = { femboy: { label: "femboy.beauty" }, catbox: { label: "catbox.moe" }, litterbox: { label: "Litterbox" }, controlc: { label: "ControlC" } };
  const MIME = { JPEG: "image/jpeg" };
  // No canvas in node: no thumbnail, as a browser that can't draw the picture.
  const createImageBitmap = () => Promise.reject(new Error("no canvas"));
  const api = new Function("GM", "UPLOAD_HOSTS", "MIME", "createImageBitmap", "panel", "el",
    src.slice(start, end) + "\nreturn { femboyDeleteUrl, readDeleteAnswer, keptFor, recentFresh, loadRecent, addRecent, deleteRecent, recentProblem: function () { return recentProblem; }, RECENT_KEY };",
  )(GM, UPLOAD_HOSTS, MIME, createImageBitmap, null, null);
  return Object.assign(api, { store, requests });
}

let tests = 0;
const queue = [];
function test(name, fn) { queue.push([name, fn]); }
const settle = () => new Promise((r) => setTimeout(r, 10));

test("the delete link is femboy.beauty's own, read as its page reads it", () => {
  const { femboyDeleteUrl } = load();
  assert.strictEqual(femboyDeleteUrl("https://femboy.beauty/delete?k3yAbc"), "https://femboy.beauty/api/delete?key=k3yAbc");
  assert.strictEqual(femboyDeleteUrl("https://i.femboy.beauty/delete/?k3y"), "https://i.femboy.beauty/api/delete?key=k3y");
  assert.strictEqual(femboyDeleteUrl("https://evil.example/delete?k3y"), null);
  assert.strictEqual(femboyDeleteUrl("http://femboy.beauty/delete?k3y"), null);
  assert.strictEqual(femboyDeleteUrl("https://femboy.beauty/delete?"), null);
  assert.strictEqual(femboyDeleteUrl("https://femboy.beauty/delete?k3y&x=<b>"), null);
  assert.strictEqual(femboyDeleteUrl("https://femboy.beauty.evil.example/delete?k3y"), null);
  assert.strictEqual(femboyDeleteUrl(null), null);
});

test("delete answers read as the app reads them", () => {
  const { readDeleteAnswer } = load();
  assert.strictEqual(readDeleteAnswer(200, '{"success":true}'), null);
  assert.strictEqual(readDeleteAnswer(503, "<html>"), "femboy.beauty is down for maintenance. Try again later");
  assert.strictEqual(readDeleteAnswer(200, '{"success":false}'), "femboy.beauty didn't say it was deleted");
  assert.strictEqual(readDeleteAnswer(502, "<html>Bad Gateway</html>"), "femboy.beauty answered with an error (HTTP 502)");
  assert.strictEqual(readDeleteAnswer(400, '{"error":400,"message":"Invalid\\nkey"}'), "femboy.beauty didn't delete it: Invalid key (HTTP 400)");
  assert.strictEqual(readDeleteAnswer(404, '{"error":404,"message":"File not found"}'), "femboy.beauty didn't delete it: File not found (HTTP 404)");
});

test("how long a host keeps it", () => {
  const { keptFor } = load();
  assert.strictEqual(keptFor(3600000), "1 hour");
  assert.strictEqual(keptFor(72 * 3600000), "3 days");
  assert.strictEqual(keptFor(300000), "5 minutes");
  assert.strictEqual(keptFor(12 * 3600000), "12 hours");
});

test("the last twenty, newest first; expired rows drop off", async () => {
  const t = load();
  for (let i = 0; i < 25; i++) await t.addRecent("femboy", { link: "https://femboy.beauty/f" + i, del: "https://femboy.beauty/delete?key" + i }, null, {});
  let list = await t.loadRecent();
  assert.strictEqual(list.length, 20);
  assert.strictEqual(list[0].link, "https://femboy.beauty/f24");
  assert.strictEqual(list[19].link, "https://femboy.beauty/f5");
  assert.strictEqual(list[0].del, "https://femboy.beauty/delete?key24");
  // Delete links are kept for femboy.beauty's only.
  await t.addRecent("catbox", { link: "https://files.catbox.moe/a.png", del: "https://femboy.beauty/delete?x" }, null, {});
  await t.addRecent("litterbox", { link: "https://litter.catbox.moe/b.png" }, 3600000, {});
  list = await t.loadRecent();
  assert.strictEqual(list[1].del, undefined);
  assert(list[0].expires > Date.now() + 3590000 && list[0].expires <= Date.now() + 3600000);
  assert.strictEqual(t.requests.length, 0, "nothing goes out without a Delete");
  const later = t.recentFresh(t.store[t.RECENT_KEY], Date.now() + 3600001);
  assert.strictEqual(later.some((u) => u.host === "litterbox"), false);
  assert.strictEqual(later.length, 19);
});

test("Delete asks as femboy.beauty's page does and marks the row", async () => {
  const t = load({ status: 200, responseText: '{"success":true}' });
  await t.addRecent("femboy", { link: "https://femboy.beauty/abc123", del: "https://femboy.beauty/delete?k3yAbc" }, null, {});
  t.deleteRecent("https://femboy.beauty/abc123");
  await settle(); await settle();
  assert.deepStrictEqual(t.requests, ["GET https://femboy.beauty/api/delete?key=k3yAbc anonymous"]);
  const row = (await t.loadRecent())[0];
  assert.strictEqual(row.deleted, true);
  assert.strictEqual(row.del, undefined, "the delete link goes once it's used");
  assert.strictEqual(t.recentProblem()["https://femboy.beauty/abc123"], undefined);
});

test("a failed delete says why and keeps the row", async () => {
  const t = load({ status: 404, responseText: '{"error":404,"message":"File not found"}' });
  await t.addRecent("femboy", { link: "https://femboy.beauty/f1", del: "https://femboy.beauty/delete?key1" }, null, {});
  t.deleteRecent("https://femboy.beauty/f1");
  await settle(); await settle();
  assert.strictEqual(t.recentProblem()["https://femboy.beauty/f1"], "femboy.beauty didn't delete it: File not found (HTTP 404)");
  const row = (await t.loadRecent())[0];
  assert.strictEqual(row.deleted, undefined);
  assert.strictEqual(row.del, "https://femboy.beauty/delete?key1", "it can be tried again");
  const off = load(null);
  await off.addRecent("femboy", { link: "https://femboy.beauty/f1", del: "https://femboy.beauty/delete?key1" }, null, {});
  off.deleteRecent("https://femboy.beauty/f1");
  await settle(); await settle();
  assert.strictEqual(off.recentProblem()["https://femboy.beauty/f1"], "Couldn't reach femboy.beauty. Check your connection and try again");
});

(async () => {
  for (const [name, fn] of queue) { tests++; await fn(); console.log("ok  " + name); }
  console.log(tests + " tests passed");
})().catch((e) => { console.error(e); process.exit(1); });
