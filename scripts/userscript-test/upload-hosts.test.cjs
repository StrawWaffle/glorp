// The userscript's upload hosts against Glorp's host file, which the app and DGG DVR share:
//   node scripts/userscript-test/upload-hosts.test.cjs
//   node scripts/userscript-test/upload-hosts.test.cjs --write   (copies pages/upload-hosts.json in again)
// Fails when the copy inlined in pages/userscript/glorp.user.js ("Upload host file") isn't
// pages/upload-hosts.json as it is, then runs every case of pages/upload-hosts.fixtures.json
// through the script's answer reader, and checks the uploader, the host picks and the remote
// switch-off with the script manager stood in for. Nothing reaches a real host.
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const root = path.join(__dirname, "..", "..");
const scriptPath = path.join(root, "pages/userscript/glorp.user.js");
const hostFile = JSON.parse(fs.readFileSync(path.join(root, "pages/upload-hosts.json"), "utf8"));
const fixtures = JSON.parse(fs.readFileSync(path.join(root, "pages/upload-hosts.fixtures.json"), "utf8"));

const COPY_START = "  var UPLOAD_HOST_FILE = ";
const COPY_END = ";\n  // ---- end of Upload host file\n";
/** The inlined copy as it should read: the file's JSON, two spaces in. */
const wanted = COPY_START + JSON.stringify(hostFile, null, 2).split("\n").join("\n  ") + COPY_END;

let src = fs.readFileSync(scriptPath, "utf8");
const copyAt = src.indexOf(COPY_START), copyEnd = src.indexOf(COPY_END);
assert(copyAt > 0 && copyEnd > copyAt, "the Upload host file block is in the userscript");
if (process.argv.includes("--write")) {
  src = src.slice(0, copyAt) + wanted + src.slice(copyEnd + COPY_END.length);
  fs.writeFileSync(scriptPath, src);
  console.log("copied pages/upload-hosts.json into the userscript");
}

const start = src.indexOf("  // ---- Upload hosts\n");
const end = src.indexOf("  // ---- end of Upload hosts\n");
assert(start > 0 && end > start, "the Upload hosts block is in the userscript");
const accStart = src.indexOf("  // ---- Host accounts\n");
const accEnd = src.indexOf("  // ---- end of Host accounts\n");
assert(accStart > end && accEnd > accStart, "the Host accounts block is in the userscript");
const block = src.slice(start, end) + src.slice(accStart, accEnd);

/** A fresh copy of the block; [server](request) answers GM.xmlHttpRequest. */
function load(opts = {}) {
  const settings = Object.assign({}, opts.settings);
  const state = { settings: {}, local: Object.assign({}, opts.local) };
  let saves = 0;
  const store = Object.assign({}, opts.store);
  const requests = [];
  const log = [];
  const GM = {
    getValue: async (k, d) => (k in store ? JSON.parse(JSON.stringify(store[k])) : d),
    setValue: async (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    xmlHttpRequest(o) {
      const req = { o, aborted: false, abort() { req.aborted = true; } };
      requests.push(req);
      if (opts.server) setTimeout(() => {
        if (req.aborted) return;
        const r = opts.server(o);
        if (r === "network") o.onerror(); else if (r === "timeout") o.ontimeout(); else if (r) o.onload({ status: r[0], responseText: r[1], responseHeaders: r[2] || "" });
      }, 0);
      return { abort: req.abort };
    },
  };
  const get = (k, d) => (k in settings ? settings[k] : d);
  const MIME = { JPEG: "image/jpeg", PNG: "image/png", WebM: "video/webm", MP4: "video/mp4" };
  const EXT = { JPEG: "jpg", PNG: "png", WebM: "webm", MP4: "mp4" };
  const sizeText = (n) => Math.round(n / 1048576) + " MB";
  const api = new Function("GM", "get", "MIME", "EXT", "UPLOAD_MAX", "CONTROLC_OPEN", "sizeText", "diag", "ccTime", "ccTimeLabel", "state", "save", "asMarkdown",
    block + "\nreturn { UPLOAD_HOST_FILE, uploadHost, uploadHosts, hostUsable, uploadHostId, hostExpiry, uploadExpiry, keptMs, hostLimit, nextHost, hostTags, hostLine," +
      " readUploadAnswer, uploadName, uploadForm, uploadPicture, hostsSwitches, loadHostsRemote, checkHostsRemote, takeOutLink, HOSTS_KEY, HOSTS_URL," +
      " accountKeyOk, readDeleteAnswer, deleteUpload, deleteWithSecret, hostKey, setHostKey, localForReport, hostDirect, defaultHostId, hostTakes, uploadKind, hostPrivacy };",
  )(GM, get, MIME, EXT, 50 * 1024 * 1024, !!opts.controlcOpen, sizeText, (a, t) => log.push(a + ": " + t), () => 3600, () => "1 hour",
    state, () => { saves++; }, (pic) => "```\n" + pic.text + "\n```");
  return Object.assign(api, { store, requests, log, settings, state, saves: () => saves });
}

const queue = [];
function test(name, fn) { queue.push([name, fn]); }
const settle = () => new Promise((r) => setTimeout(r, 5));
const PIC = { bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), format: "JPEG" };

test("the inlined copy is pages/upload-hosts.json as it is", () => {
  const at = src.indexOf(COPY_START);
  const got = src.slice(at, src.indexOf(COPY_END) + COPY_END.length);
  assert.deepStrictEqual(JSON.parse(got.slice(COPY_START.length, -COPY_END.length)), hostFile, "the copy's data differs: run with --write");
  assert.strictEqual(got, wanted, "the copy isn't written as the file is: run with --write");
  assert.deepStrictEqual(load().UPLOAD_HOST_FILE, hostFile);
});

test("every fixture: a link, or an error of its kind", () => {
  const t = load();
  assert(fixtures.cases.length > 0);
  for (const c of fixtures.cases) {
    const h = t.uploadHost(c.host);
    assert(h, "the file has the host " + c.host);
    const got = t.readUploadAnswer(h, c.status, c.body);
    const want = c.link ? { link: c.link } : { error: c.error };
    if (c.deleteSecret) want.deleteSecret = c.deleteSecret;
    const seen = Object.assign({}, got);
    delete seen.deleteAt; // the page link a key goes to: checked below
    assert.deepStrictEqual(seen, want, c.host + " " + c.status + " " + JSON.stringify(c.body));
  }
  assert(fixtures.cases.some((c) => c.deleteSecret), "the fixtures have delete secrets");
});

test("delete secrets: only ones the host's delete can use are kept", () => {
  const t = load();
  const fish = t.uploadHost("imgfish"), put = t.uploadHost("puticu");
  const fishBody = (destroy) => JSON.stringify({ link: "https://img.fish/Ab.png", destroy });
  assert.deepStrictEqual(t.readUploadAnswer(fish, 200, fishBody("https://img.fish/destroy/abc")), { link: "https://img.fish/Ab.png", deleteSecret: "https://img.fish/destroy/abc" });
  for (const bad of ["http://img.fish/destroy/abc", "https://evil.example/destroy/abc", "https://img.fish.evil.example/x", "https://img.fish@evil.example/x", "https://img.fish/x y", "javascript:alert(1)", 5]) {
    assert.deepStrictEqual(t.readUploadAnswer(fish, 200, fishBody(bad)), { link: "https://img.fish/Ab.png" }, String(bad));
  }
  const putBody = (o) => JSON.stringify(Object.assign({ direct_url: "https://put.icu/s/f3.png", url: "https://put.icu/f3.png", delete_key: "k3y" }, o));
  assert.deepStrictEqual(t.readUploadAnswer(put, 200, putBody({})), { link: "https://put.icu/s/f3.png", deleteSecret: "k3y", deleteAt: "https://put.icu/f3.png" });
  assert.deepStrictEqual(t.readUploadAnswer(put, 200, putBody({ url: "https://evil.example/f3.png" })), { link: "https://put.icu/s/f3.png", deleteSecret: "k3y" }, "a page link off its hosts: the delete goes to the link");
  assert.deepStrictEqual(t.readUploadAnswer(put, 200, putBody({ url: undefined })), { link: "https://put.icu/s/f3.png", deleteSecret: "k3y" });
  for (const bad of ["k 3y", "k3y\r\nX-Evil: 1", "x".repeat(201), "", 7]) {
    assert.deepStrictEqual(t.readUploadAnswer(put, 200, putBody({ delete_key: bad })), { link: "https://put.icu/s/f3.png" }, JSON.stringify(bad));
  }
  assert.deepStrictEqual(t.readUploadAnswer(t.uploadHost("nuuls"), 200, "https://i.nuuls.com/a.png"), { link: "https://i.nuuls.com/a.png" }, "no delete, no secret");
});

test("the host picked: unknown, gone and closed ones read as the file's userscript default", () => {
  const def = hostFile.defaults.userscript;
  assert.strictEqual(def, "imgfish");
  assert.strictEqual(load().defaultHostId(), def);
  assert.strictEqual(load().uploadHostId(), def);
  assert.strictEqual(load({ settings: { uploadHost: "catbox" } }).uploadHostId(), "catbox");
  assert.strictEqual(load({ settings: { uploadHost: "litterbox" } }).uploadHostId(), "litterbox", "no longer the default, still a choice");
  assert.strictEqual(load({ settings: { uploadHost: "puticu" } }).uploadHostId(), "puticu");
  assert.strictEqual(load({ settings: { uploadHost: "nuuls" } }).uploadHostId(), "nuuls");
  for (const id of ["femboy", "imgur", "quax", "tmpfiles", "controlc", "", null, 5]) {
    assert.strictEqual(load({ settings: { uploadHost: id } }).uploadHostId(), def, String(id));
  }
  assert.strictEqual(load({ settings: { uploadHost: "quax" } }).uploadHost("quax"), null, "dropped on 7 Dec 2026, synced by earlier test builds");
  assert.strictEqual(load({ settings: { uploadHost: "tmpfiles" } }).uploadHost("tmpfiles"), null, "dropped from the file");
  assert.strictEqual(load({ settings: { uploadHost: "controlc" }, controlcOpen: true }).uploadHostId(), "controlc");
  assert.strictEqual(load().hostUsable(load().uploadHost("femboy")), false);
});

test("the hosts offered: the default first, then as the file has them", () => {
  const t = load();
  assert.deepStrictEqual(t.uploadHosts().map((h) => h.id), ["imgfish", "kappa", "puticu", "nuuls", "litterbox", "catbox", "rentry", "vocaroo", "controlc", "femboy"]);
  for (const id of ["imgfish", "kappa", "puticu", "nuuls", "litterbox", "catbox"]) assert.strictEqual(t.hostUsable(t.uploadHost(id)), true, id);
  assert.strictEqual(t.hostDirect(t.uploadHost("puticu")), true);
  assert.strictEqual(t.hostDirect(t.uploadHost("controlc")), false);
  const dvrOnly = Object.assign({}, t.uploadHost("nuuls"), { for: ["dvr"] });
  assert.strictEqual(t.hostUsable(dvrOnly), false, "a host not for the userscript isn't offered");
});

test("text goes to Rentry, sound to a host that takes it", async () => {
  const t = load();
  assert.strictEqual(t.nextHost("imgfish", "text", 1000).id, "rentry", "made for text, so ahead of put.icu");
  assert.strictEqual(t.nextHost("imgfish", "text", 500000).id, "puticu", "too long for Rentry");
  assert.strictEqual(t.nextHost("nuuls", "audio", 1000).id, "vocaroo", "made for sound");
  assert.strictEqual(t.nextHost("catbox", "picture", 1000).id, "imgfish", "Rentry never gets a picture");
  assert.strictEqual(load({ settings: { uploadHost: "rentry" } }).uploadHostId(), "imgfish", "nor is it anyone's usual host");
  assert(t.hostTakes(t.uploadHost("imgfish"), "audio"));
  assert(/ not previewed in chat$/.test(t.hostLine(t.uploadHost("catbox"), null, "audio")), "chat previews no sound");
  assert.strictEqual(t.uploadName({ audio: true, format: "MP4" }), "audio.mp4");
  assert.strictEqual(t.uploadKind({ text: "" }), "text");
});

test("Vocaroo: in pieces, then finished, then ready; deleted by its key", async () => {
  const SOUND = { audio: true, format: "MP3", bytes: new Uint8Array(250000).fill(1) };
  let looks = 0;
  const t = load({ server: (o) => /\/chunk\/\d+$/.test(o.url) ? [200, ""] : /\/finalize$/.test(o.url) ? [200, '{"status":0,"mediaId":"1h095QVShjfV","ownerToken":"tok3n"}']
    : /\/status\/1h095QVShjfV$/.test(o.url) ? [200, '{"status":' + (++looks < 2 ? 1 : 0) + "}"] : [404, ""] });
  const h = t.uploadHost("vocaroo"), sent = [];
  assert.strictEqual(t.hostUsable(h), true);
  assert.deepStrictEqual(await t.uploadPicture(SOUND, h, { progress: (n) => sent.push(n) }).promise, { link: "https://vocaroo.com/1h095QVShjfV", deleteSecret: "tok3n" });
  assert.deepStrictEqual(sent, [100000, 200000, 250000]);
  const urls = t.requests.map((r) => r.o.url.replace(/upload\/[0-9A-Za-z]{22}\//, "upload/ID/"));
  assert.deepStrictEqual(urls.slice(0, 4), [0, 1, 2].map((n) => h.endpoint + "/ID/chunk/" + n).concat(h.endpoint + "/ID/finalize"));
  assert.strictEqual(new Set(t.requests.slice(0, 4).map((r) => r.o.url.split("/upload/")[1].split("/")[0])).size, 1, "one ID for all of it");
  assert(t.requests.every((r) => r.o.anonymous === true));
  const bad = load({ server: (o) => /finalize$/.test(o.url) ? [200, '{"status":1}'] : [200, ""] });
  await assert.rejects(bad.uploadPicture(SOUND, h).promise, /didn't send back a link/);
  const down = load({ server: () => [503, ""] });
  await assert.rejects(down.uploadPicture(SOUND, h).promise, /HTTP 503/);
  assert.strictEqual(down.requests.length, 1, "stops at the first refusal");
  const stop = load({}), job = stop.uploadPicture(SOUND, h);
  job.abort();
  await assert.rejects(job.promise, (e) => e.canceled === true);
  const del = load({ server: () => [200, '{"status":0}'] });
  await del.deleteWithSecret(h, { link: "https://vocaroo.com/1h095QVShjfV", del: "tok3n" });
  assert.deepStrictEqual([del.requests[0].o.method, del.requests[0].o.url], ["POST", "https://vocaroo.com/apps/main-api/delete/1h095QVShjfV/tok3n"]);
  await assert.rejects(load({ server: () => [200, '{"status":1}'] }).deleteWithSecret(h, { link: "https://vocaroo.com/1h095QVShjfV", del: "tok3n" }), /didn't delete it/);
});

test("Rentry: the text in a form field, its own status read, deleted by its edit code", async () => {
  const PASTE = { text: "hello", bytes: new Uint8Array([104, 105]), format: "TXT" };
  const body = JSON.stringify({ status: "200", content: "OK", url: "https://rentry.co/ab12cd", edit_code: "Xy9&z" });
  const t = load({ server: () => [200, body] }), h = t.uploadHost("rentry");
  const got = await t.uploadPicture(PASTE, h).promise;
  assert.deepStrictEqual(got, { link: "https://rentry.co/ab12cd", deleteSecret: "Xy9&z" });
  assert.strictEqual(t.requests.length, 1, "a page, not the file: nothing to measure after");
  assert.strictEqual(t.requests[0].o.data.get("text"), "```\nhello\n```");
  assert.strictEqual(t.requests[0].o.anonymous, true);
  const slow = load({ server: () => [200, JSON.stringify({ status: "429", content: "Too many" })] });
  await assert.rejects(slow.uploadPicture(PASTE, h).promise, /HTTP 429/);
  const del = load({ server: () => [200, JSON.stringify({ status: "200", content: "OK" })] });
  await del.deleteWithSecret(h, { link: got.link, del: got.deleteSecret });
  const o = del.requests[0].o;
  assert.deepStrictEqual([o.method, o.url, o.data], ["POST", "https://rentry.co/api/delete/ab12cd", "edit_code=Xy9%26z"]);
  const no = load({ server: () => [200, JSON.stringify({ status: "400", content: "Invalid edit code." })] });
  await assert.rejects(no.deleteWithSecret(h, { link: got.link, del: "wrong" }), /didn't delete it \(400\)/);
  await assert.rejects(no.deleteWithSecret(h, { link: "https://evil.example/ab12cd", del: "Xy9" }), /can't be deleted from here/);
  assert.strictEqual(no.requests.length, 1, "nothing asked of another site");
});

test("kappalol.com: the file's extension added to its link, deleted by its key in a query", async () => {
  const body = JSON.stringify({ id: "Ab12Cd", key: "AbCdEfGh12345678", link: "https://kappalol.com/Ab12Cd", delete: "https://kappalol.com/delete?AbCdEfGh12345678" });
  const t = load({ server: (o) => (o.method === "POST" ? [200, body] : o.method === "GET" && /api\/delete/.test(o.url) ? [200, '{"success":true}'] : [200, "", "Content-Length: 4"]) });
  const h = t.uploadHost("kappa");
  assert.deepStrictEqual(t.readUploadAnswer(h, 200, body.replace("AbCdEfGh12345678\",\"link", "Ab&x=1\",\"link")), { link: "https://kappalol.com/Ab12Cd" }, "a key unfit for a query isn't kept");
  const up = t.uploadPicture(PIC, h, {});
  const got = await up.promise;
  assert.deepStrictEqual(got, { link: "https://kappalol.com/Ab12Cd.jpg", deleteSecret: "AbCdEfGh12345678" });
  assert.strictEqual(t.requests[0].o.url, "https://kappalol.com/api/upload");
  assert.strictEqual(t.requests[1].o.url, "https://kappalol.com/Ab12Cd.jpg", "the copy is checked at the link handed out");
  await t.deleteWithSecret(h, { link: got.link, del: got.deleteSecret });
  const del = t.requests[t.requests.length - 1].o;
  assert.strictEqual(del.method, "GET");
  assert.strictEqual(del.url, "https://kappalol.com/api/delete?key=AbCdEfGh12345678");
  assert.strictEqual(del.anonymous, true);
  const n = t.requests.length;
  for (const bad of ["", "a b", "a&key=b", null]) await assert.rejects(t.deleteWithSecret(h, { link: got.link, del: bad }), String(bad));
  assert.strictEqual(t.requests.length, n, "nothing sent for those");
});

test("unknown keeping, can-delete tags and the host line for the new hosts", () => {
  const t = load();
  const fish = t.uploadHost("imgfish"), put = t.uploadHost("puticu"), nu = t.uploadHost("nuuls");
  assert.deepStrictEqual(t.hostTags(fish, null), ["not previewed in chat", "kept for an unknown time", "can delete", "up to 50 MB"]);
  assert.deepStrictEqual(t.hostTags(nu, null), ["not previewed in chat", "kept for an unknown time", "can't be deleted", "up to 50 MB"], "no maxBytes: Glorp's own cap");
  assert.strictEqual(t.hostLine(fish, null), "To img.fish · kept for an unknown time · not previewed in chat");
  assert.strictEqual(t.hostLine(put, t.hostExpiry(put, "3600")), "To put.icu · deleted after 1 hour · not previewed in chat");
  assert.deepStrictEqual(t.hostTags(put, null).slice(1, 3), ["deleted after 1 hour to 1 day", "can delete"]);
  assert.strictEqual(t.keptMs(fish, null), null);
  assert.strictEqual(t.keptMs(put, t.hostExpiry(put, "43200")), 12 * 3600000);
  assert.strictEqual(t.uploadExpiry(put).code, "86400");
  assert.strictEqual(load({ settings: { uploadExpiry: "24h" } }).uploadExpiry(put).code, "86400", "Litterbox's code isn't put.icu's: its default");
  assert.strictEqual(load({ settings: { uploadExpiry: "3600" } }).uploadExpiry(put).code, "3600");
});

test("json paths: numbers pick list items, and nothing but", () => {
  const t = load();
  const h = { answer: "json:files.0.url", linkHosts: ["tmpfiles.org"] }; // a made-up host
  const two = JSON.stringify({ files: [{ url: "https://tmpfiles.org/a.png" }, { url: "https://tmpfiles.org/b.png" }] });
  assert.deepStrictEqual(t.readUploadAnswer(h, 200, two), { link: "https://tmpfiles.org/a.png" });
  assert.deepStrictEqual(t.readUploadAnswer(Object.assign({}, h, { answer: "json:files.1.url" }), 200, two), { link: "https://tmpfiles.org/b.png" });
  assert.deepStrictEqual(t.readUploadAnswer(h, 200, JSON.stringify({ files: { 0: { url: "https://tmpfiles.org/a.png" } } })), { link: "https://tmpfiles.org/a.png" }, "an object's \"0\" key reads too");
  assert.deepStrictEqual(t.readUploadAnswer(Object.assign({}, h, { answer: "json:files.length" }), 200, JSON.stringify({ files: [1] })), { error: "nolink" });
  assert.deepStrictEqual(t.readUploadAnswer(Object.assign({}, h, { answer: "json:files.x.url" }), 200, JSON.stringify({ files: [{ url: "https://tmpfiles.org/a.png" }] })), { error: "nolink" });
  assert.deepStrictEqual(t.readUploadAnswer(Object.assign({}, h, { answer: "json:constructor" }), 200, "{}"), { error: "nolink" }, "no inherited keys");
});

test("directPrefix goes in front of the link's path, once", () => {
  const t = load();
  const h = { answer: "json:data.url", linkHosts: ["tmpfiles.org"], directPrefix: "dl" }; // as tmpfiles.org's entry had it
  const body = (url) => JSON.stringify({ status: "success", data: { url } });
  assert.deepStrictEqual(t.readUploadAnswer(h, 200, body("https://tmpfiles.org/123/x.png")), { link: "https://tmpfiles.org/dl/123/x.png" });
  assert.deepStrictEqual(t.readUploadAnswer(h, 200, body("https://tmpfiles.org/dl/123/x.png")), { link: "https://tmpfiles.org/dl/123/x.png" });
  assert.deepStrictEqual(t.readUploadAnswer(h, 200, body("https://evil.example/123/x.png")), { error: "notours" });
  const plain = Object.assign({}, h, { directPrefix: undefined });
  assert.deepStrictEqual(t.readUploadAnswer(plain, 200, body("https://tmpfiles.org/123/x.png")), { link: "https://tmpfiles.org/123/x.png" }, "no prefix, no change");
});

test("Litterbox's time: the synced one, else the file's default", () => {
  const t = load();
  const lb = t.uploadHost("litterbox");
  assert.strictEqual(t.uploadExpiry(lb).code, "24h");
  assert.strictEqual(load({ settings: { uploadExpiry: "72h" } }).uploadExpiry(lb).code, "72h");
  assert.strictEqual(load({ settings: { uploadExpiry: "9y" } }).uploadExpiry(lb).code, "24h");
  assert.strictEqual(t.uploadExpiry(t.uploadHost("catbox")), null);
  assert.strictEqual(t.keptMs(lb, t.hostExpiry(lb, "12h")), 12 * 3600000);
  assert.strictEqual(t.keptMs(t.uploadHost("catbox"), null), null);
});

test("limits, tags, the host line and the next host", () => {
  const t = load();
  const lb = t.uploadHost("litterbox"), cb = t.uploadHost("catbox");
  assert.strictEqual(t.hostLimit(lb), 50 * 1024 * 1024, "never over Glorp's own cap");
  assert.strictEqual(t.hostLine(lb, t.hostExpiry(lb, "24h")), "To Litterbox · deleted after 1 day · not previewed in chat");
  assert.strictEqual(t.hostLine(cb, null), "To catbox.moe · kept for good · previewed in chat");
  assert.deepStrictEqual(t.hostTags(cb, null), ["previewed in chat", "kept for good", "can't be deleted", "up to 50 MB"]);
  assert.deepStrictEqual(t.hostTags(cb, null, "abcdef123456"), ["previewed in chat", "kept for good", "can delete (with your account)", "up to 50 MB"]);
  assert.deepStrictEqual(t.hostTags(cb, null, "bad key!"), t.hostTags(cb, null), "a key its pattern refuses counts as none");
  assert.deepStrictEqual(t.hostTags(lb, null)[1], "deleted after 1 hour to 3 days");
  assert.strictEqual(t.nextHost("litterbox", "video", 1000).id, "catbox");
  assert.strictEqual(t.nextHost("catbox", "picture", 1000).id, "imgfish", "round to the first");
  assert.strictEqual(t.nextHost("imgfish", "picture", 1000).id, "kappa");
  assert.strictEqual(t.nextHost("kappa", "picture", 1000).id, "puticu", "a put host too");
  assert.strictEqual(t.nextHost("controlc", "picture", 1000).id, "imgfish", "never the gone femboy.beauty");
  assert.strictEqual(t.nextHost("catbox", "picture", 60 * 1024 * 1024), null, "too big for any");
});

test("an upload: the file's form, picture.<ext>, no cookies, its link back", async () => {
  const t = load({ server: () => [200, "https://litter.catbox.moe/abc123.jpg\n"] });
  const lb = t.uploadHost("litterbox");
  const seen = [];
  const job = t.uploadPicture(PIC, lb, { expiry: t.hostExpiry(lb, "12h"), progress: (a, b) => seen.push([a, b]) });
  const o = t.requests[0].o;
  assert.strictEqual(o.method, "POST");
  assert.strictEqual(o.url, "https://litterbox.catbox.moe/resources/internals/api.php");
  assert.strictEqual(o.anonymous, true);
  assert.strictEqual(o.headers, undefined, "no headers of Glorp's own");
  assert.strictEqual(o.data.get("reqtype"), "fileupload");
  assert.strictEqual(o.data.get("time"), "12h");
  assert.strictEqual(o.data.get("fileToUpload").name, "picture.jpg");
  assert.strictEqual(o.data.get("fileToUpload").size, 4);
  o.upload.onprogress({ lengthComputable: true, loaded: 2, total: 4 });
  assert.deepStrictEqual(seen, [[2, 4]]);
  assert.deepStrictEqual(await job.promise, { link: "https://litter.catbox.moe/abc123.jpg" });

  const c = load({ server: () => [200, "https://files.catbox.moe/k2.webm"] });
  const cj = c.uploadPicture({ bytes: new Uint8Array(3), format: "WebM", video: true }, c.uploadHost("catbox"), {});
  const co = c.requests[0].o;
  assert.strictEqual(co.url, "https://catbox.moe/user/api.php");
  assert.strictEqual(co.data.get("userhash"), null, "no userhash field without a key");
  assert.strictEqual(co.data.get("time"), null);
  assert.strictEqual(co.data.get("fileToUpload").name, "video.webm");
  assert.strictEqual((await cj.promise).link, "https://files.catbox.moe/k2.webm");
});

test("a form host's own field names, its times, a JSON answer, and the size check after", async () => {
  const LINK = "https://tmpfiles.org/AbCd.jpg";
  const t = load({ server: (o) => (o.method === "GET" ? [200, "", "Content-Length: 2"] : [200, JSON.stringify({ success: true, files: [{ url: LINK }] })]) });
  // A made-up host with other field names and a list in its answer (as tmpfiles.org's was).
  const q = { id: "tmpfiles", label: "tmpfiles.org", for: ["userscript"], flow: "form", endpoint: "https://tmpfiles.org/api/v1/upload", fields: {},
    fileField: "files[]", expiryField: "expiry", expiries: [{ code: "3600", label: "1 hour", hours: 1 }, { code: "172800", label: "2 days", hours: 48 }],
    answer: "json:files.0.url", linkHosts: ["tmpfiles.org"], kinds: ["picture"], keeps: "expiry", canDelete: "none" };
  const e = await t.uploadPicture(PIC, q, { expiry: t.hostExpiry(q, "172800") }).promise.then(() => null, (x) => x);
  const o = t.requests[0].o;
  assert.strictEqual(o.url, "https://tmpfiles.org/api/v1/upload");
  assert.strictEqual(o.anonymous, true);
  assert.strictEqual(o.data.get("expiry"), "172800");
  assert.strictEqual(o.data.get("files[]").name, "picture.jpg");
  assert.strictEqual(t.requests[1].o.method, "GET");
  assert.strictEqual(t.requests[1].o.url, LINK);
  assert.strictEqual(e.kind, "broken");
  assert(/tmpfiles\.org saved a broken copy/.test(e.message));
  assert.strictEqual(t.keptMs(q, t.hostExpiry(q, "172800")), 48 * 3600000);
});

test("no host is reached without its @connect, and none left for dropped ones", () => {
  const has = (name) => src.indexOf("// @connect      " + name + "\n") >= 0;
  for (const h of hostFile.hosts.filter((x) => (x.for || []).indexOf("userscript") >= 0 && x.endpoint)) {
    assert.ok(has(new URL(h.endpoint).hostname), h.id);
    for (const l of h.linkHosts || []) assert.ok(has(l), h.id + " " + l + " (the check after, a key delete)");
    for (const d of (h.delete && h.delete.urlHosts) || []) assert.ok(has(d), h.id + " delete " + d);
  }
  for (const name of ["img.fish", "put.icu", "i.nuuls.com"]) assert.ok(has(name), name);
  assert.ok(!/@connect +qu\.ax\b/.test(src), "qu.ax was dropped");
  assert.ok(!/@connect +tmpfiles\.org\b/.test(src), "tmpfiles.org was dropped");
});

test("img.fish: a form with its Accept header; the link and its delete link back", async () => {
  const LINK = "https://img.fish/Ab12Cd34.jpg", DESTROY = "https://img.fish/destroy/" + "x".repeat(48);
  const t = load({ server: (o) => (o.method === "GET" ? [200, "", "Content-Length: 4"] : [200, JSON.stringify({ link: LINK, destroy: DESTROY })]) });
  const got = await t.uploadPicture(PIC, t.uploadHost("imgfish"), {}).promise;
  assert.deepStrictEqual(got, { link: LINK, deleteSecret: DESTROY });
  const o = t.requests[0].o;
  assert.strictEqual(o.method, "POST");
  assert.strictEqual(o.url, "https://img.fish/up");
  assert.strictEqual(o.anonymous, true);
  assert.deepStrictEqual(o.headers, { Accept: "application/json" });
  assert.deepStrictEqual([...o.data.keys()], ["file"]);
  assert.strictEqual(o.data.get("file").name, "picture.jpg");
  assert.strictEqual(t.requests[1].o.method, "GET", "the check after, as for every host");
  assert.strictEqual(t.requests[1].o.url, LINK);
  assert.strictEqual(t.requests[1].o.headers, undefined);
  assert(!t.log.join("\n").includes("destroy"), "the delete link isn't logged");
});

test("put.icu: the file itself as a PUT, its headers and time; the link, key and page back", async () => {
  const body = JSON.stringify({ delete_key: "k3y", url: "https://put.icu/f3.jpg", direct_url: "https://put.icu/s/f3.jpg" });
  const t = load({ server: (o) => (o.method === "GET" ? [200, "", "Content-Length: 4"] : [200, body]) });
  const put = t.uploadHost("puticu");
  const seen = [];
  const job = t.uploadPicture(PIC, put, { expiry: t.hostExpiry(put, "3600"), key: "Abc123def456ghi", progress: (a, b) => seen.push([a, b]) });
  const o = t.requests[0].o;
  assert.strictEqual(o.method, "PUT");
  assert.strictEqual(o.url, "https://put.icu/upload/");
  assert.strictEqual(o.anonymous, true);
  assert.deepStrictEqual(o.headers, { Accept: "application/json", "Linx-Randomize": "yes", "Linx-Expiry": "3600" });
  assert(o.data instanceof Blob, "the file itself, not a form");
  assert.strictEqual(o.data.size, 4);
  assert.strictEqual(o.data.type, "image/jpeg");
  assert.deepStrictEqual(new Uint8Array(await o.data.arrayBuffer()), PIC.bytes);
  o.upload.onprogress({ lengthComputable: true, loaded: 3, total: 4 });
  assert.deepStrictEqual(seen, [[3, 4]]);
  assert.deepStrictEqual(await job.promise, { link: "https://put.icu/s/f3.jpg", deleteSecret: "k3y", deleteAt: "https://put.icu/f3.jpg" });
  assert.strictEqual(t.requests[1].o.method, "GET");
  assert.strictEqual(t.requests[1].o.url, "https://put.icu/s/f3.jpg");
  // Without a time: no expiry header (the host's own default).
  const n = load({ server: () => [200, body] });
  n.uploadPicture(PIC, put, {});
  assert.deepStrictEqual(n.requests[0].o.headers, { Accept: "application/json", "Linx-Randomize": "yes" });
  // A video goes as itself too.
  const v = load({ server: () => [200, body] });
  v.uploadPicture({ bytes: new Uint8Array(3), format: "WebM", video: true }, put, {});
  assert.strictEqual(v.requests[0].o.data.type, "video/webm");
  // The check after fails it as for a form host.
  const short = load({ server: (r) => (r.method === "GET" ? [200, "", "Content-Length: 1"] : [200, body]) });
  const e = await short.uploadPicture(PIC, put, {}).promise.then(() => null, (x) => x);
  assert.strictEqual(e.kind, "broken");
  assert(!t.log.concat(short.log).join("\n").includes("k3y"), "the key isn't logged");
});

test("i.nuuls.com: a form with the file in attachment, no headers, a text answer", async () => {
  const t = load({ server: (o) => (o.method === "GET" ? [200, "", "Content-Length: 4"] : [200, "https://i.nuuls.com/Fv8po.jpg\n"]) });
  assert.deepStrictEqual(await t.uploadPicture(PIC, t.uploadHost("nuuls"), {}).promise, { link: "https://i.nuuls.com/Fv8po.jpg" });
  const o = t.requests[0].o;
  assert.strictEqual(o.url, "https://i.nuuls.com/upload");
  assert.strictEqual(o.headers, undefined);
  assert.deepStrictEqual([...o.data.keys()], ["attachment"]);
  assert.strictEqual(o.data.get("attachment").name, "picture.jpg");
});

test("deleting with the kept secret: img.fish's link, put.icu's key; nothing elsewhere", async () => {
  const DESTROY = "https://img.fish/destroy/abc";
  const f = load({ server: () => [200, "<html>deleted</html>"] });
  await f.deleteWithSecret(f.uploadHost("imgfish"), { link: "https://img.fish/Ab.png", del: DESTROY });
  const fo = f.requests[0].o;
  assert.deepStrictEqual([fo.method, fo.url, fo.anonymous, fo.headers, fo.data], ["GET", DESTROY, true, undefined, undefined]);
  assert.deepStrictEqual(f.log, ["upload: imgfish delete: ok"]);

  const p = load({ server: () => [200, "DELETED"] });
  const put = p.uploadHost("puticu");
  await p.deleteWithSecret(put, { link: "https://put.icu/s/f3.png", del: "k3y", delAt: "https://put.icu/f3.png" });
  const po = p.requests[0].o;
  assert.deepStrictEqual([po.method, po.url, po.anonymous, po.data], ["DELETE", "https://put.icu/f3.png", true, undefined]);
  assert.deepStrictEqual(po.headers, { "Linx-Delete-Key": "k3y" });
  await p.deleteWithSecret(put, { link: "https://put.icu/s/f3.png", del: "k3y" });
  assert.strictEqual(p.requests[1].o.url, "https://put.icu/s/f3.png", "no page link kept: the link");
  await p.deleteWithSecret(put, { link: "https://put.icu/s/f3.png", del: "k3y", delAt: "https://evil.example/f3.png" });
  assert.strictEqual(p.requests[2].o.url, "https://put.icu/s/f3.png", "a page link off its hosts isn't used");

  // Refused before any request: a delete link off its hosts or not https, a bad key, a host without delete.
  const n = load({ server: () => [200, "ok"] });
  for (const [id, u] of [["imgfish", { link: "https://img.fish/a.png", del: "https://evil.example/destroy/abc" }],
    ["imgfish", { link: "https://img.fish/a.png", del: "http://img.fish/destroy/abc" }],
    ["imgfish", { link: "https://img.fish/a.png" }],
    ["puticu", { link: "https://put.icu/s/a.png", del: "bad key" }],
    ["puticu", { link: "https://evil.example/a.png", del: "k3y" }],
    ["nuuls", { link: "https://i.nuuls.com/a.png", del: "https://i.nuuls.com/x" }],
    ["litterbox", { link: "https://litter.catbox.moe/a.png", del: "k3y" }]]) {
    assert(await n.deleteWithSecret(n.uploadHost(id), u).then(() => false, () => true), id + " " + JSON.stringify(u));
  }
  assert.strictEqual(n.requests.length, 0);

  for (const [answer, re] of [[[401, "bad key"], /HTTP 401/], [[404, ""], /HTTP 404/], ["network", /isn't answering/], ["timeout", /too long/]]) {
    const x = load({ server: () => answer });
    const e = await x.deleteWithSecret(x.uploadHost("puticu"), { link: "https://put.icu/s/f3.png", del: "k3y" }).then(() => null, (y) => y);
    assert(e && re.test(e.message), String(e && e.message));
    assert(!x.log.join("\n").includes("k3y"));
  }
});

test("catbox.moe's userhash: sent only when set, never to other hosts, never logged", async () => {
  const KEY = "Abc123def456ghi";
  const LINK = "https://files.catbox.moe/k2.jpg";
  const t = load({ server: (o) => (o.method === "GET" ? [200, "", "Content-Length: 4"] : [200, LINK]) });
  const cb = t.uploadHost("catbox");
  assert.deepStrictEqual(await t.uploadPicture(PIC, cb, { key: KEY }).promise, { link: LINK });
  assert.strictEqual(t.requests[0].o.data.get("userhash"), KEY);
  assert.deepStrictEqual(t.requests[0].o.data.getAll("userhash"), [KEY], "once");
  assert.strictEqual(t.requests[0].o.data.get("reqtype"), "fileupload");
  const bad = load({ server: () => [200, LINK] });
  bad.uploadPicture(PIC, bad.uploadHost("catbox"), { key: "no good!" });
  assert.strictEqual(bad.requests[0].o.data.get("userhash"), null, "a key the pattern refuses isn't sent");
  const lb = load({ server: () => [200, "https://litter.catbox.moe/a.jpg"] });
  lb.uploadPicture(PIC, lb.uploadHost("litterbox"), { key: KEY });
  assert.strictEqual(lb.requests[0].o.data.get("userhash"), null, "Litterbox has no account");
  await settle();
  assert(!t.log.concat(lb.log).join("\n").includes(KEY), "not in the log");
});

test("deleting with the account: one POST of deletefiles, the userhash and the file name", async () => {
  const KEY = "Abc123def456ghi";
  const t = load({ server: () => [200, "Files successfully deleted."] });
  const cb = t.uploadHost("catbox");
  await t.deleteUpload(cb, "https://files.catbox.moe/k2.jpg", KEY);
  const o = t.requests[0].o;
  assert.strictEqual(o.method, "POST");
  assert.strictEqual(o.url, "https://catbox.moe/user/api.php");
  assert.strictEqual(o.anonymous, true);
  assert.strictEqual(o.headers, undefined);
  assert.deepStrictEqual([...o.data.keys()].sort(), ["files", "reqtype", "userhash"]);
  assert.strictEqual(o.data.get("reqtype"), "deletefiles");
  assert.strictEqual(o.data.get("userhash"), KEY);
  assert.strictEqual(o.data.get("files"), "k2.jpg");
  assert.deepStrictEqual(t.log, ["upload: catbox delete: ok"]);
  // The answer: a 2xx with "successfully", any case.
  assert.strictEqual(t.readDeleteAnswer(cb, 200, "FILES SUCCESSFULLY DELETED."), true);
  assert.strictEqual(t.readDeleteAnswer(cb, 200, "File doesn't belong to User with that Hash."), false);
  assert.strictEqual(t.readDeleteAnswer(cb, 500, "successfully"), false);
  assert.strictEqual(t.readDeleteAnswer(t.uploadHost("litterbox"), 200, "successfully"), false, "no account, no delete");
  for (const [answer, re] of [[[200, "File doesn't belong to User with that Hash."], /Is it on this account/], [[412, "x"], /HTTP 412/], ["network", /isn't answering/], ["timeout", /too long/]]) {
    const f = load({ server: () => answer });
    const e = await f.deleteUpload(f.uploadHost("catbox"), "https://files.catbox.moe/k2.jpg", KEY).then(() => null, (x) => x);
    assert(e && re.test(e.message), String(e && e.message));
    assert(!f.log.join("\n").includes(KEY));
  }
  // Nothing asked without a key, or for a link without a file name.
  const n = load({ server: () => [200, "successfully"] });
  assert(await n.deleteUpload(n.uploadHost("catbox"), "https://files.catbox.moe/k2.jpg", null).then(() => false, () => true));
  assert(await n.deleteUpload(n.uploadHost("catbox"), "https://files.catbox.moe/", KEY).then(() => false, () => true));
  assert(await n.deleteUpload(n.uploadHost("litterbox"), "https://litter.catbox.moe/a.png", KEY).then(() => false, () => true));
  assert.strictEqual(n.requests.length, 0);
});

test("the key stays local: not in synced settings, and only as a host name in a report", () => {
  const KEY = "Abc123def456ghi";
  const t = load({ local: { sync: { token: "tok", nick: "n", paused: false } } });
  const cb = t.uploadHost("catbox");
  assert.strictEqual(t.setHostKey(cb, "short"), false);
  assert.strictEqual(t.hostKey(cb), null);
  assert.strictEqual(t.setHostKey(cb, KEY), true);
  assert.strictEqual(t.hostKey(cb), KEY);
  assert.strictEqual(t.hostKey(t.uploadHost("litterbox")), null);
  assert.deepStrictEqual(t.state.settings, {}, "nothing in what syncs");
  assert.deepStrictEqual(t.settings, {});
  assert.deepStrictEqual(t.state.local.hostKeys, { catbox: KEY });
  assert(t.saves() > 0, "kept in the script manager's storage");
  const rep = JSON.stringify(t.localForReport(t.state.local));
  assert(!rep.includes(KEY) && !rep.includes("tok"), rep);
  assert.deepStrictEqual(t.localForReport(t.state.local).hostKeys, ["catbox"]);
  assert.strictEqual(t.setHostKey(cb, null), true);
  assert.strictEqual(t.hostKey(cb), null);
  assert.deepStrictEqual(t.state.local.hostKeys, {});
  assert(!/localStorage|sessionStorage/.test(src.slice(accStart, accEnd)), "never the page's storage");
  assert.deepStrictEqual(t.log, []);
});

test("failures say which host and what kind; Cancel stops the request", async () => {
  const kinds = [];
  for (const [answer, kind] of [[[500, "x"], "http"], [[200, ""], "nolink"], [[200, "<html>"], "notours"], ["network", "network"], ["timeout", "timeout"]]) {
    const t = load({ server: () => answer });
    const e = await t.uploadPicture(PIC, t.uploadHost("litterbox"), {}).promise.then(() => null, (x) => x);
    assert(e && e.kind === kind, kind);
    assert(/Litterbox/.test(e.message), e.message);
    assert(!e.final && !e.canceled);
    kinds.push(kind);
  }
  const t = load({ server: () => [200, "https://litter.catbox.moe/a.png"] });
  const job = t.uploadPicture(PIC, t.uploadHost("litterbox"), {});
  job.abort();
  const e = await job.promise.then(() => null, (x) => x);
  assert(e.canceled && t.requests[0].aborted, "aborted");
  const gone = load();
  const g = await gone.uploadPicture(PIC, gone.uploadHost("femboy"), {}).promise.then(() => null, (x) => x);
  assert(g.final && g.kind === "off" && /offline/.test(g.message), "femboy.beauty takes nothing");
  assert.strictEqual(gone.requests.length, 0);
});

test("after the link, one GET for it: an empty or short copy fails, anything unreadable is taken", async () => {
  const LINK = "https://files.catbox.moe/8rouht.jpg";
  /** An upload to catbox.moe whose link then answers [head] (or "network", "timeout"). */
  const run = async (head) => {
    const t = load({ server: (o) => (o.method === "GET" ? head : [200, LINK]) });
    const got = await t.uploadPicture(PIC, t.uploadHost("catbox"), {}).promise.then((x) => x, (x) => x);
    return { t, got };
  };
  const CRLF = String.fromCharCode(13, 10);
  const empty = await run([200, "", "Content-Type: image/jpeg" + CRLF + "Content-Length: 0" + CRLF]);
  assert.strictEqual(empty.got.kind, "empty");
  assert.strictEqual(empty.got.message, "catbox.moe saved an empty copy. Try again, or another host.");
  assert(!empty.got.final && !empty.got.canceled, "not final: Retry and the other host stay");
  assert.strictEqual(empty.t.requests.length, 2);
  const h = empty.t.requests[1].o;
  assert.strictEqual(h.method, "GET");
  assert.strictEqual(h.url, LINK);
  assert.strictEqual(h.anonymous, true);
  assert.strictEqual(h.headers, undefined, "no headers of Glorp's own");
  assert.strictEqual(h.timeout, 10000);
  assert.deepStrictEqual(empty.t.log, ["upload: catbox saved 0 of 4 bytes"]);

  const short = await run([200, "", "content-length: 2"]);
  assert.strictEqual(short.got.kind, "broken");
  assert.strictEqual(short.got.message, "catbox.moe saved a broken copy (2 of 4 bytes). Try again, or another host.");

  assert.deepStrictEqual((await run([200, "", "Content-Length: 4" + CRLF])).got, { link: LINK });
  for (const [head, why] of [["network", "no connection"], ["timeout", "no answer in 10 s"], [[404, "", "Content-Length: 0"], "HTTP 404"],
    [[200, "", "Content-Type: image/jpeg"], "no Content-Length"], [[200, "", "Content-Length: 1" + CRLF + "Content-Encoding: gzip"], "no Content-Length"]]) {
    const r = await run(head);
    assert.deepStrictEqual(r.got, { link: LINK }, why);
    assert.strictEqual(r.t.requests.length, 2, "one GET, no retries");
    assert.deepStrictEqual(r.t.log, ["upload: catbox copy not checked: " + why]);
  }

  // Cancel while it looks: the look stops too.
  const t = load({ server: (o) => (o.method === "GET" ? null : [200, LINK]) });
  const job = t.uploadPicture(PIC, t.uploadHost("catbox"), {});
  await settle();
  assert.strictEqual(t.requests.length, 2);
  job.abort();
  const e = await job.promise.then(() => null, (x) => x);
  assert(e.canceled && t.requests[1].aborted);
});

test("the published file can only switch known hosts off", async () => {
  const remote = { hosts: [
    { id: "imgfish", off: true, offNote: "img.fish is down.\n", endpoint: "https://evil.example/" },
    { id: "evil", off: false, endpoint: "https://evil.example/" },
    { id: "catbox", off: "yes" },
  ] };
  const t = load({ server: (o) => (o.url === "https://strawwaffle.dev/glorp/upload-hosts.json" ? [200, JSON.stringify(remote)] : [404, ""]) });
  assert.strictEqual(await t.checkHostsRemote(), true);
  const o = t.requests[0].o;
  assert.strictEqual(o.method, "GET");
  assert.strictEqual(o.anonymous, true);
  assert.strictEqual(o.headers, undefined);
  const lb = t.uploadHost("imgfish");
  assert.strictEqual(lb.off, true);
  assert.strictEqual(lb.offNote, "img.fish is down.");
  assert.strictEqual(lb.endpoint, hostFile.hosts[0].endpoint, "endpoints stay as built in");
  assert.strictEqual(t.uploadHost("evil"), null, "no host is added");
  assert.strictEqual(t.uploadHost("catbox").off, false);
  assert.strictEqual(t.uploadHostId(), "kappa", "the default switched off: the next usable host, in the order shown");
  assert.deepStrictEqual(Object.keys(t.store[t.HOSTS_KEY].hosts), ["imgfish"]);
  // Read once a day: not again on this page, nor on the next within the day.
  assert.strictEqual(await t.checkHostsRemote(), false);
  const next = load({ store: t.store, server: () => [200, "{}"] });
  assert.strictEqual(await next.checkHostsRemote(), false);
  assert.strictEqual(next.requests.length, 0);
  assert.strictEqual(next.uploadHost("imgfish").off, true, "kept from the last read");
  // A day later it's read again, and a host can come back.
  const day = load({ store: { [t.HOSTS_KEY]: Object.assign({}, t.store[t.HOSTS_KEY], { at: Date.now() - 25 * 3600000 }) },
    server: () => [200, JSON.stringify({ hosts: [{ id: "imgfish", off: false }] })] });
  assert.strictEqual(await day.checkHostsRemote(), true);
  assert.strictEqual(day.uploadHost("imgfish").off, false);
  // The file's own off can't be undone remotely.
  const fem = load({ server: () => [200, JSON.stringify({ hosts: [{ id: "femboy", off: false }] })] });
  await fem.checkHostsRemote();
  assert.strictEqual(fem.uploadHost("femboy").off, true);
});

test("a failed read changes nothing", async () => {
  const old = { at: Date.now() - 48 * 3600000, hosts: { catbox: { off: true, offNote: "Gone for now." } } };
  for (const answer of ["network", "timeout", [500, "oops"], [200, "not json"], [200, "[1,2]"]]) {
    const t = load({ store: { "glorp-upload-hosts": old }, server: () => answer });
    assert.strictEqual(await t.checkHostsRemote(), false, JSON.stringify(answer));
    assert.deepStrictEqual(t.store["glorp-upload-hosts"], old);
    assert.strictEqual(t.uploadHost("catbox").off, true);
    assert.strictEqual(t.requests.length, 1);
  }
});

test("Undo takes out the link that went in", () => {
  const { takeOutLink } = load();
  const L = "https://litter.catbox.moe/a.png";
  assert.deepStrictEqual(takeOutLink("hi " + L + " ", L, L + " ", 3), { value: "hi ", at: 3 });
  assert.deepStrictEqual(takeOutLink("look " + L + " there", L, L + " ", 5), { value: "look there", at: 5 });
  // Edited around since: the copy nearest to where it went, with one space.
  assert.deepStrictEqual(takeOutLink("well, " + L + " ok", L, L + " ", 0), { value: "well, ok", at: 6 });
  assert.deepStrictEqual(takeOutLink(L + " x " + L, L, " " + L, L.length + 2).value, L + " x");
  assert.deepStrictEqual(takeOutLink(L + " x " + L, L, "gone", 50).value, L + " x");
  assert.deepStrictEqual(takeOutLink(L + " x " + L, L, "gone", 1).value, "x " + L);
  assert.strictEqual(takeOutLink("sent already", L, L + " ", 0), null);
});

(async () => {
  let n = 0;
  for (const [name, fn] of queue) {
    try { await fn(); } catch (e) { console.error("FAIL " + name); throw e; }
    n++; console.log("ok  " + name);
  }
  console.log(n + " tests passed");
})().catch((e) => { console.error(e); process.exit(1); });
