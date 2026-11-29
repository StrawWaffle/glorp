// ControlC's nudity check in a real browser, on safe pictures drawn here (a landscape, as
// PNG, JPEG and a 3-frame GIF). Nothing goes to ControlC; the model and nsfwjs come from the
// app's bundled copies (androidApp/src/main/assets/controlc), served from localhost.
//   node scripts/userscript-test/nudity-check.cjs <path to playwright> [<ControlC Desktop's app folder>]
// 1. The userscript's way: its ControlC block runs in a page sent destiny.gg's own CSP, fetches
//    the three files through a stand-in GM.xmlHttpRequest (checking their SHA-256), and runs the
//    check in a blob: worker.
// 2. The app's way: scan.html as the hidden web view loads it.
// 3. With the desktop app's extracted folder (resources/app.asar), its own worker on the same
//    pictures, to compare the scores (and its checksum with Glorp's MD5). Run locally only.
"use strict";
const fs = require("fs");
const path = require("path");
const http = require("http");
const assert = require("assert");

const [pwPath, desktopDir] = process.argv.slice(2);
if (!pwPath) { console.error("usage: nudity-check.cjs <playwright> [<desktop app folder>]"); process.exit(2); }
const { chromium } = require(pwPath);
const root = path.join(__dirname, "..", "..");
const assets = path.join(root, "androidApp/src/main/assets/controlc");
const script = fs.readFileSync(path.join(root, "pages/userscript/glorp.user.js"), "utf8");
const block = script.slice(script.indexOf("  // ---- ControlC ----"), script.indexOf("  // ---- end of ControlC\n"));
const CSP = "default-src *; script-src 'wasm-unsafe-eval' 'unsafe-inline' *.destiny.gg; object-src 'none'; connect-src 'self'; worker-src blob:";
const CDN = {
  "https://cdn.jsdelivr.net/npm/nsfwjs@2.4.2/dist/nsfwjs.min.js": "nsfwjs.min.js",
  "https://cdn.jsdelivr.net/gh/infinitered/nsfwjs@4.4.0/models/mobilenet_v2/model.json": "model/model.json",
  "https://cdn.jsdelivr.net/gh/infinitered/nsfwjs@4.4.0/models/mobilenet_v2/group1-shard1of1": "model/group1-shard1of1",
};

// Safe test pictures: sky, sun, hills and a house. Each GIF frame moves the sun.
const DRAW = `
function scene(c, w, h, sun) {
  var g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#4a90d9"); g.addColorStop(1, "#cde7ff");
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = "#ffd23f"; c.beginPath(); c.arc(w * sun, h * 0.25, h * 0.1, 0, 7); c.fill();
  c.fillStyle = "#3c8d2f"; c.beginPath(); c.ellipse(w * 0.3, h, w * 0.5, h * 0.35, 0, 0, 7); c.fill();
  c.fillStyle = "#2f7a25"; c.beginPath(); c.ellipse(w * 0.8, h, w * 0.45, h * 0.28, 0, 0, 7); c.fill();
  c.fillStyle = "#b5523b"; c.fillRect(w * 0.55, h * 0.55, w * 0.16, h * 0.16);
  c.fillStyle = "#6b2b1f"; c.beginPath(); c.moveTo(w * 0.53, h * 0.56); c.lineTo(w * 0.63, h * 0.45); c.lineTo(w * 0.73, h * 0.56); c.fill();
}
function still(type, w, h) {
  var cv = document.createElement("canvas"); cv.width = w; cv.height = h; scene(cv.getContext("2d"), w, h, 0.75);
  return new Promise(function (r) { cv.toBlob(function (b) { b.arrayBuffer().then(function (a) { r(new Uint8Array(a)); }); }, type, 0.92); });
}
// A plain GIF encoder: a 216-colour palette and LZW codes kept at 9 bits by clearing often.
function gif(w, h, frames, delay) {
  var out = [], put = function () { for (var i = 0; i < arguments.length; i++) out.push(arguments[i]); };
  var u16 = function (n) { put(n & 255, n >> 8); };
  "GIF89a".split("").forEach(function (ch) { put(ch.charCodeAt(0)); });
  u16(w); u16(h); put(0xf7, 0, 0);
  for (var i = 0; i < 256; i++) { var k = Math.min(i, 215); put(Math.floor(k / 36) * 51, Math.floor(k / 6) % 6 * 51, k % 6 * 51); }
  put(0x21, 0xff, 11); "NETSCAPE2.0".split("").forEach(function (ch) { put(ch.charCodeAt(0)); }); put(3, 1, 0, 0, 0);
  frames.forEach(function (sun) {
    var cv = document.createElement("canvas"); cv.width = w; cv.height = h; var c = cv.getContext("2d"); scene(c, w, h, sun);
    var px = c.getImageData(0, 0, w, h).data;
    put(0x21, 0xf9, 4, 0); u16(delay); put(0, 0);
    put(0x2c); u16(0); u16(0); u16(w); u16(h); put(0); put(8);
    var bytes = [], acc = 0, bits = 0, code = function (v) { acc |= v << bits; bits += 9; while (bits >= 8) { bytes.push(acc & 255); acc >>= 8; bits -= 8; } };
    code(256);
    for (var p = 0, n = 0; p < px.length; p += 4, n++) {
      if (n && n % 250 === 0) code(256);
      code(Math.round(px[p] / 51) * 36 + Math.round(px[p + 1] / 51) * 6 + Math.round(px[p + 2] / 51));
    }
    code(257); if (bits) bytes.push(acc & 255);
    for (var o = 0; o < bytes.length; o += 255) { var part = bytes.slice(o, o + 255); put(part.length); part.forEach(function (b) { put(b); }); }
    put(0);
  });
  put(0x3b);
  return new Uint8Array(out);
}
async function pictures() {
  return { PNG: await still("image/png", 800, 600), JPEG: await still("image/jpeg", 1200, 900), GIF: gif(160, 120, [0.2, 0.5, 0.8], 50) };
}
`;

const usPage = `<!doctype html><meta charset="utf-8"><body><script>
${DRAW}
var state = { settings: {}, local: { controlc: { token: "t" } } }, panel = null;
function save() {} function el() { return {}; }
var MIME = { JPEG: "image/jpeg", PNG: "image/png", WebP: "image/webp", GIF: "image/gif" };
var EXT = { JPEG: "jpg", PNG: "png", WebP: "webp", GIF: "gif" };
function toHex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); }
var GM_info = { script: { version: "test" } };
var GM = { xmlHttpRequest: function (o) {
  if (o.url.indexOf("https://controlc.com") === 0) throw new Error("no requests to ControlC here");
  window.__file(o.url).then(function (b64) {
    if (!b64) return o.onload({ status: 404, response: null });
    var s = atob(b64), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    o.onload({ status: 200, response: a.buffer });
  });
} };
${block}
window.check = function (pic) { return controlcRun(pic, function () {}); };
window.pictures = pictures;
// Asked as the page loads: code Playwright evaluates may run eval regardless of the CSP.
var evalWasBlocked = (function () { try { new Function("return 1")(); return false; } catch (e) { return true; } })();
window.evalBlocked = function () { return evalWasBlocked; };
</script>`;

const appPage = fs.readFileSync(path.join(assets, "scan.html"), "utf8");
let served = null; // the picture /scan/picture gives the app's page

function serve(dir, extra) {
  return http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (extra && extra(url, res)) return;
    const file = path.join(dir, decodeURIComponent(url.pathname));
    if (!file.startsWith(dir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
    const type = file.endsWith(".js") ? "text/javascript" : file.endsWith(".json") ? "application/json" : file.endsWith(".html") ? "text/html" : "application/octet-stream";
    res.writeHead(200, { "content-type": type });
    fs.createReadStream(file).pipe(res);
  });
}
const listen = (server) => new Promise((r) => server.listen(0, "127.0.0.1", () => r(server.address().port)));
const total = (c) => Object.values(c).reduce((a, b) => a + b, 0);
const show = (r) => Object.entries(r.classes).map(([k, v]) => k + " " + v.toFixed(4)).join(", ") + "  score " + (r.classes.Porn + r.classes.Hentai).toFixed(4) + (r.frames ? "  frames " + r.frames : "");

(async () => {
  const us = serve(assets, (url, res) => {
    if (url.pathname === "/us.html") { res.writeHead(200, { "content-type": "text/html", "content-security-policy": CSP }); res.end(usPage); return true; }
    if (url.pathname === "/scan/picture") { res.writeHead(200, { "content-type": served.type }); res.end(Buffer.from(served.bytes)); return true; }
    if (url.pathname.startsWith("/assets/controlc/")) {
      const f = path.join(assets, url.pathname.slice("/assets/controlc/".length));
      const type = f.endsWith(".js") ? "text/javascript" : f.endsWith(".json") ? "application/json" : f.endsWith(".html") ? "text/html" : "application/octet-stream";
      res.writeHead(200, { "content-type": type }); res.end(fs.readFileSync(f)); return true;
    }
    return false;
  });
  const port = await listen(us);
  const browser = await chromium.launch();
  const results = {};
  try {
    const page = await browser.newPage();
    page.on("pageerror", (e) => console.error("page error:", e.message));
    page.on("console", (m) => { if (m.type() === "error") console.error("console:", m.text()); });
    await page.exposeFunction("__file", (url) => (CDN[url] ? fs.readFileSync(path.join(assets, CDN[url])).toString("base64") : null));
    await page.goto(`http://localhost:${port}/us.html`);
    assert.strictEqual(await page.evaluate(() => window.evalBlocked()), true, "the test page has destiny.gg's CSP (no eval)");
    const pics = await page.evaluate(async () => {
      const p = await window.pictures();
      const out = {};
      for (const k in p) out[k] = Array.from(p[k]);
      return out;
    });
    const dims = { PNG: [800, 600], JPEG: [1200, 900], GIF: [160, 120] };
    console.log("1. userscript: blob worker under destiny.gg's CSP");
    for (const format of ["PNG", "JPEG", "GIF"]) {
      const r = await page.evaluate(([bytes, format, w, h]) => window.check({ bytes: new Uint8Array(bytes), format: format, width: w, height: h }), [pics[format], format, ...dims[format]]);
      assert.deepStrictEqual(Object.keys(r.classes).sort(), ["Drawing", "Hentai", "Neutral", "Porn", "Sexy"]);
      assert(Math.abs(total(r.classes) - 1) < 1e-3, "the five classes add up to 1");
      assert(r.classes.Porn + r.classes.Hentai < 0.6, format + " passes");
      if (format === "GIF") assert.strictEqual(r.frames, 2, "a 1.5 s GIF is checked at 0 s and 1 s");
      results["us " + format] = r;
      console.log("   " + format.padEnd(4) + " " + show(r));
    }

    console.log("2. app: scan.html, as the hidden web view loads it");
    for (const format of ["PNG", "JPEG", "GIF"]) {
      served = { bytes: pics[format], type: { PNG: "image/png", JPEG: "image/jpeg", GIF: "image/gif" }[format] };
      const app = await browser.newPage();
      const got = new Promise((resolve) => app.exposeFunction("__done", resolve));
      await app.addInitScript(() => { window.GlorpScan = { done: (j) => window.__done(j) }; });
      await app.goto(`http://localhost:${port}/assets/controlc/scan.html`);
      const r = JSON.parse(await got);
      await app.close();
      assert(!r.error, r.error);
      assert(r.classes.Porn + r.classes.Hentai < 0.6, format + " passes");
      results["app " + format] = r;
      console.log("   " + format.padEnd(4) + " " + show(r));
      for (const k in r.classes) assert(Math.abs(r.classes[k] - results["us " + format].classes[k]) < 1e-4, "the app and the userscript agree on " + format);
    }

    if (desktopDir) {
      console.log("3. ControlC Desktop's own worker (scanner/js/nsfw-worker.js), on the same pictures");
      const desk = serve(path.join(desktopDir, "scanner"));
      const dport = await listen(desk);
      const dp = await browser.newPage();
      await dp.goto(`http://localhost:${dport}/js/nsfw-worker.js`);
      for (const format of ["PNG", "JPEG", "GIF"]) {
        const type = { PNG: "image/png", JPEG: "image/jpeg", GIF: "image/gif" }[format];
        // As scan-client.js asks it: prepare (its own metadata stripping), then classify.
        const r = await dp.evaluate(async ([bytes, type]) => {
          const w = new Worker("/js/nsfw-worker.js");
          const ask = (m, t) => new Promise((res) => { w.onmessage = (e) => res(e.data); w.postMessage(m, t || []); });
          const prepared = await ask({ type: "prepare", id: 1, file: new Blob([new Uint8Array(bytes)], { type }) });
          if (prepared.error) return prepared;
          const file = prepared.file;
          const out = file.type === "image/gif" ? await ask({ type: "classify", id: 2, file })
            : await (async () => { const bitmap = await createImageBitmap(file); return ask({ type: "classify", id: 2, file, bitmap }, [bitmap]); })();
          w.terminate();
          return out;
        }, [pics[format], type]);
        assert(!r.error, r.error);
        // A canvas PNG carries nothing to strip, so the desktop app checks and sums the same bytes.
        if (format === "PNG") {
          const sum = require("crypto").createHash("md5").update(Buffer.concat([Buffer.from("hash:"), Buffer.from(pics.PNG)])).digest("hex");
          assert.strictEqual(r.checksum, sum, "the desktop app's checksum is MD5 of hash: and the bytes");
        }
        const ours = results["us " + format].classes;
        const mine = ours.Porn + ours.Hentai;
        console.log("   " + format.padEnd(4) + " desktop score " + r.score.toFixed(4) + ", Glorp's " + mine.toFixed(4) + ", difference " + Math.abs(r.score - mine).toExponential(2) +
          (r.checksum ? ", checksum " + r.checksum : ""));
      }
      desk.close();
    }
    console.log("all passed");
  } finally {
    await browser.close();
    us.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
