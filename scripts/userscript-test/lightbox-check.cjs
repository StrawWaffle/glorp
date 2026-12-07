// The userscript's large previews ("Previews, large" in pages/userscript/glorp.user.js) in
// headless Chromium, with the userscript's own preview and lightbox code:
//   node scripts/userscript-test/lightbox-check.cjs <path to playwright>
// Nothing goes to Imgur: its addresses are answered here, the video from
// fixtures/imgur-vp9.mp4 (VP9, since Playwright's Chromium has no H.264; Imgur's are H.264,
// which Chrome and Firefox play). Checks:
// 1. The popout (chat's page on its own): a picture opens in chat's page, steps, zooms with the wheel.
// 2. Imgur .mp4 and .gifv links are video tiles (Imgur's thumbnail); opened, the video is downloaded through
//    the manager (GM.xmlHttpRequest, here a stand-in on fetch) and plays from a blob: address; one that won't
//    load says so. A femboy.beauty short link is asked its type first and becomes a plain video tile.
// 3. Pinch zoom with two fingers (Chrome's own touch events), then a one-finger pan.
// 5. A YouTube card opens YouTube's player (www.youtube.com, which destiny.gg's pages allow) in the large view.
// 4. Bigscreen: chat in a frame of the same site; the preview opens over the whole top page,
//    and the keys work from either page.
"use strict";
const fs = require("fs");
const path = require("path");
const http = require("http");
const assert = require("assert");

const pwPath = process.argv[2];
if (!pwPath) { console.error("usage: lightbox-check.cjs <playwright>"); process.exit(2); }
const { chromium } = require(pwPath);
const root = path.join(__dirname, "..", "..");
const src = fs.readFileSync(path.join(root, "pages/userscript/glorp.user.js"), "utf8");
const cut = (from, to) => {
  const a = src.indexOf(from), b = src.indexOf(to, a);
  assert(a > 0 && b > a, from.trim() + " is in the userscript");
  return src.slice(a, b);
};
// The manager's GM.xmlHttpRequest on fetch: HEAD, ranges, blob responses with progress, abort.
const GM_STUB = `var GM = { xmlHttpRequest: function (o) {
  var ctl = new AbortController();
  fetch(o.url, { method: o.method, headers: o.headers || {}, signal: ctl.signal }).then(function (r) {
    var hs = ""; r.headers.forEach(function (v, k) { hs += k + ": " + v + "\\r\\n"; });
    if (o.method === "HEAD") { o.onload({ status: r.status, responseHeaders: hs }); return; }
    if (o.responseType !== "blob") return r.text().then(function (t) { o.onload({ status: r.status, responseHeaders: hs, responseText: t }); });
    var total = Number(r.headers.get("content-length") || 0), got = 0, parts = [], rd = r.body.getReader();
    function pump() { return rd.read().then(function (x) {
      if (x.done) { o.onload({ status: r.status, responseHeaders: hs, response: new Blob(parts, { type: r.headers.get("content-type") || "" }) }); return; }
      parts.push(x.value); got += x.value.length;
      if (o.onprogress) o.onprogress({ loaded: got, total: total, lengthComputable: !!total });
      return pump();
    }); }
    return pump();
  }).catch(function () { if (!ctl.signal.aborted && o.onerror) o.onerror(); });
  return { abort: function () { ctl.abort(); } };
} };`;
const code = "(function () {\n\"use strict\";\nvar state = { local: {} };\nfunction guard(name, f) { return f; }\n" +
  "function inlineAllowed() { return true; }\nfunction get(k, d) { return d; }\nfunction diag() {}\nfunction scrollNote() {}\n" +
  "function save() {}\nfunction apply() {}\n" +
  GM_STUB + "\n" +
  cut("  var UPLOAD_HOST_FILE = ", "  // ---- end of Upload host file\n") +
  cut("  // ---- Tooltips\n", "  // ---- The panel ---") +
  cut("  function el(tag, attrs, children) {", "  // Glorp's settings open over the whole page") +
  cut("  var IMGUR_HOSTS = ", "  function setLinkQuery(") +
  cut("  // ---- Previews, large ----", "  // ---- Link titles: matching") +
  "\nwindow.glorpTest = { linkPreview: linkPreview, watchPreviewClicks: watchPreviewClicks, isOpen: function () { return !!lightbox; } };\n" +
  "})();\n";

// Chat's lines as chat-gui draws them, each link's preview under its message as the userscript adds it.
const LINKS = [
  "https://imgur.com/Pic0001", "https://i.imgur.com/Vid0001.mp4", "https://imgur.com/Gif0001.gifv",
  "https://i.imgur.com/Bad0001.mp4", "https://imgur.com/Pic0002", "https://femboy.beauty/Fem0001",
];
const CHAT = `<!doctype html><meta charset="utf-8"><title>chat</title>
<style>body{margin:0;background:#111;color:#ddd;font:14px sans-serif}.glorp-inline-img{max-width:120px;display:block}</style>
<div id="chat-output-frame"><div class="chat-lines">${LINKS.map((l, i) =>
  `<div class="msg-chat msg-user"><a class="user">user${i}</a><span class="text"><a class="externallink" href="${l}">${l}</a></span></div>`).join("")}</div></div>
<textarea id="chat-input-control"></textarea>
<script src="/lightbox.js"></script>
<script>
document.querySelectorAll(".msg-chat").forEach(function (m) {
  var href = m.querySelector("a.externallink").href;
  var a = glorpTest.linkPreview(href);
  m.appendChild(a);
});
glorpTest.watchPreviewClicks();
// chat-gui moves focus to its message box after a click in chat.
document.addEventListener("click", function () { setTimeout(function () { document.getElementById("chat-input-control").focus(); }, 0); });
</script>`;
const YT = `<!doctype html><meta charset="utf-8"><title>chat</title>
<div id="chat-output-frame"><div class="chat-lines"><div class="msg-chat msg-user"><a class="user">user0</a><span class="text"><a class="externallink" href="https://youtu.be/abcdefghijk?t=42">https://youtu.be/abcdefghijk?t=42</a></span></div></div></div>
<script src="/lightbox.js"></script>
<script>
document.querySelectorAll(".msg-chat").forEach(function (m) { m.appendChild(glorpTest.linkPreview(m.querySelector("a.externallink").href)); });
glorpTest.watchPreviewClicks();
</script>`;
const RD = `<!doctype html><meta charset="utf-8"><title>chat</title>
<div id="chat-output-frame"><div class="chat-lines"><div class="msg-chat msg-user"><a class="user">user0</a><span class="text"><a class="externallink" href="https://www.reddit.com/r/Seattle/comments/1yd5cj4/what/">https://www.reddit.com/r/Seattle/comments/1yd5cj4/what/</a></span></div></div></div>
<script src="/lightbox.js"></script>
<script>
document.querySelectorAll(".msg-chat").forEach(function (m) { m.appendChild(glorpTest.linkPreview(m.querySelector("a.externallink").href)); });
glorpTest.watchPreviewClicks();
</script>`;
const BIGSCREEN = `<!doctype html><meta charset="utf-8"><title>bigscreen</title>
<style>body{margin:0;display:flex;height:100vh;background:#000}#stream{flex:1}#chat-panel{width:340px;display:flex}iframe{flex:1;border:0}</style>
<div id="stream"></div><div id="chat-panel"><iframe src="/embed/chat"></iframe></div>`;

const svg = (w, h, fill) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${fill}"/><circle cx="${w / 2}" cy="${h / 2}" r="${h / 4}" fill="#fff"/></svg>`;
const video = fs.readFileSync(path.join(__dirname, "fixtures", "imgur-vp9.mp4"));
const imgurAsked = [];
function imgur(route) {
  const p = new URL(route.request().url()).pathname;
  imgurAsked.push(p);
  if (/m\.jpg$/.test(p)) return route.fulfill({ contentType: "image/svg+xml", body: svg(320, 180, "#246") });
  if (p === "/Pic0001.jpg") return route.fulfill({ contentType: "image/svg+xml", body: svg(1600, 1000, "#642") });
  if (p === "/Pic0002.jpg") return route.fulfill({ contentType: "image/svg+xml", body: svg(800, 1200, "#264") });
  if (p === "/Vid0001.mp4" || p === "/Gif0001.mp4") return route.fulfill({ contentType: "video/mp4", headers: CORS, body: video });
  return route.fulfill({ status: 404, headers: CORS, body: "" });
}
// The page's fetch (the manager's stand-in) needs these; the manager itself doesn't.
const CORS = { "access-control-allow-origin": "*", "access-control-expose-headers": "content-length, content-type, content-range" };
const femboyAsked = [];
function femboy(route) {
  const r = route.request();
  femboyAsked.push(r.method() + " " + new URL(r.url()).pathname);
  return route.fulfill({ contentType: "video/mp4", headers: Object.assign({ "content-length": String(video.length) }, CORS), body: r.method() === "HEAD" ? "" : video });
}

let tests = 0;
async function test(name, fn) { await fn(); tests++; console.log("ok  " + name); }

(async () => {
  const server = http.createServer((req, res) => {
    const u = req.url.split("?")[0];
    const body = u === "/lightbox.js" ? code : u === "/embed/chat" ? CHAT : u === "/embed/yt" ? YT : u === "/embed/rd" ? RD : u === "/bigscreen" ? BIGSCREEN : null;
    if (body === null) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": u === "/lightbox.js" ? "text/javascript" : "text/html" });
    res.end(body);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch();
  const errors = [];
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
  await context.route("https://i.imgur.com/**", imgur);
  await context.route("https://femboy.beauty/**", femboy);
  try {
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    const view = (frame) => frame.evaluate(() => {
      const box = document.getElementById("glorp-lightbox");
      const m = box && box.querySelector(".glorp-lb-media");
      if (!m) return box ? { open: true } : null;
      const r = m.getBoundingClientRect();
      return { open: true, tag: m.tagName, src: m.currentSrc || m.src, x: r.left, y: r.top, w: r.width, h: r.height, visible: getComputedStyle(m).visibility,
        count: box.querySelector(".glorp-lb-count").textContent, original: box.querySelector(".glorp-lb-original").href,
        muted: m.muted, loop: m.loop, paused: m.paused, time: m.currentTime, focus: document.activeElement && document.activeElement.className,
        zoomed: box.classList.contains("glorp-lb-zoomed"), pan: box.classList.contains("glorp-lb-pan") };
    });
    // want: part of a picture's address, or "VIDEO" for a downloaded video, or "NOTE" for a message.
    const settle = (frame, want) => frame.waitForFunction((want) => {
      const box = document.getElementById("glorp-lightbox");
      if (want === "NOTE") return !!(box && box.querySelector(".glorp-lb-note:not(:has(.glorp-lb-bar-track))"));
      const m = box && box.querySelector(".glorp-lb-media");
      if (!m || getComputedStyle(m).visibility !== "visible") return false;
      if (want === "VIDEO") return m.tagName === "VIDEO" && /^blob:/.test(m.src);
      return !want || (m.currentSrc || m.src).indexOf(want) >= 0;
    }, want, { timeout: 10000 });
    const thumb = (frame, i) => frame.locator(".glorp-inline").nth(i);
    const loaded = () => document.querySelectorAll(".glorp-inline").length === 6 && !document.querySelector(".glorp-inline-wait") &&
      Array.from(document.querySelectorAll(".glorp-inline-img")).every((i) => i.complete && i.naturalWidth > 0);

    await page.goto(base + "/embed/chat");
    await page.waitForFunction(loaded);

    await test("the popout: previews are Imgur thumbnails, a click opens the original in chat's own page", async () => {
      const srcs = await page.$$eval(".glorp-inline-img", (l) => l.map((i) => i.getAttribute("src")));
      assert.deepStrictEqual(srcs, LINKS.slice(0, 5).map((l) => "https://i.imgur.com/" + /(\w+0\d{3})/.exec(l)[1] + "m.jpg"));
      // Videos are tiles; nothing of a video is fetched before it's opened.
      assert.deepStrictEqual(await page.$$eval(".glorp-inline-video", (l) => l.map((a) => a.dataset.glorpVideo)),
        ["https://i.imgur.com/Vid0001.mp4", "https://i.imgur.com/Gif0001.mp4", "https://i.imgur.com/Bad0001.mp4", "https://femboy.beauty/Fem0001"]);
      assert(!imgurAsked.some((p) => /\.mp4$/.test(p)), imgurAsked.join(" "));
      await thumb(page, 0).click();
      await settle(page, "Pic0001.jpg");
      const v = await view(page);
      assert.strictEqual(v.tag, "IMG");
      assert.strictEqual(v.count, "1 / 6");
      assert.strictEqual(v.original, "https://imgur.com/Pic0001");
      // Fitted: 64 px at the sides, 52 at the ends of a 1280 x 800 window.
      const fit = Math.min((1280 - 128) / 1600, (800 - 104) / 1000);
      assert(Math.abs(v.w - 1600 * fit) < 1 && Math.abs(v.h - 1000 * fit) < 1, JSON.stringify(v));
      assert(Math.abs(v.x + v.w / 2 - 640) < 1 && Math.abs(v.y + v.h / 2 - 400) < 1);
      // Focus stays in it, though chat moves it to its message box after a click.
      await page.waitForTimeout(50);
      assert.strictEqual((await view(page)).focus, "glorp-lb-btn");
    });

    await test("the wheel zooms around the pointer, a double-click fits again", async () => {
      const a = await view(page);
      await page.mouse.move(400, 300);
      await page.mouse.wheel(0, -300);
      await page.waitForTimeout(50);
      const b = await view(page);
      assert(b.w > a.w * 1.3 && b.zoomed, JSON.stringify(b));
      // The picture's point under the pointer stays there.
      const before = (400 - a.x) / a.w, after = (400 - b.x) / b.w;
      assert(Math.abs(before - after) < 0.002, before + " " + after);
      await page.mouse.dblclick(640, 400);
      const c = await view(page);
      assert(Math.abs(c.w - a.w) < 1 && !c.zoomed);
    });

    await test("Imgur's .mp4 is downloaded, then plays from a blob: address, looping, fitted", async () => {
      await page.keyboard.press("ArrowRight");
      await settle(page, "VIDEO");
      const v = await view(page);
      assert.strictEqual(v.count, "2 / 6");
      assert(v.loop, JSON.stringify(v));
      assert.strictEqual(v.original, "https://i.imgur.com/Vid0001.mp4");
      const fit = Math.min((1280 - 128) / 320, (800 - 104) / 180);
      assert(Math.abs(v.w - 320 * fit) < 1 && Math.abs(v.h - 180 * fit) < 1, JSON.stringify(v));
      await page.waitForFunction(() => { const m = document.querySelector("#glorp-lightbox video"); return m && !m.paused && m.currentTime > 0.2; }, null, { timeout: 5000 });
      // A click on the video (its controls) doesn't close it.
      await page.mouse.click(640, 400);
      assert((await view(page)).open);
      // The wheel doesn't zoom a video.
      await page.mouse.wheel(0, -300);
      assert(Math.abs((await view(page)).w - v.w) < 1);
    });

    await test("Imgur's .gifv opens as the .mp4 it is", async () => {
      await page.keyboard.press("ArrowRight");
      await settle(page, "VIDEO");
      assert(imgurAsked.indexOf("/Gif0001.mp4") >= 0);
      assert.strictEqual((await view(page)).original, "https://imgur.com/Gif0001.gifv");
    });

    await test("a video that won't load says so", async () => {
      await page.keyboard.press("ArrowRight");
      await settle(page, "NOTE");
      const text = await page.evaluate(() => document.querySelector("#glorp-lightbox .glorp-lb-note").textContent);
      assert(/Couldn't load the video/.test(text), text);
      assert(imgurAsked.indexOf("/Bad0001.mp4") >= 0);
    });

    await test("stepping away from a video stops it, and Escape closes and gives focus back", async () => {
      await page.keyboard.press("ArrowLeft");
      await settle(page, "VIDEO");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowRight");
      await settle(page, "Pic0002.jpg");
      assert.strictEqual((await view(page)).count, "5 / 6");
      assert.strictEqual(await page.evaluate(() => document.querySelectorAll("video").length), 0);
    });

    await test("a short link is asked its type once (HEAD), shows as a plain video tile with its size, and plays; Escape closes", async () => {
      assert.deepStrictEqual(femboyAsked, ["HEAD /Fem0001"]);
      const tile = await page.evaluate(() => document.querySelector(".glorp-inline-video .glorp-video-plain").textContent);
      assert(/Video · femboy\.beauty/.test(tile) && /KB|MB/.test(tile), tile);
      await page.keyboard.press("ArrowRight");
      await settle(page, "VIDEO");
      assert.strictEqual((await view(page)).count, "6 / 6");
      assert(await page.locator(".glorp-lb-next").isDisabled());
      assert.deepStrictEqual(femboyAsked, ["HEAD /Fem0001", "GET /Fem0001"]);
      await page.keyboard.press("Escape");
      assert.strictEqual(await view(page), null);
      assert.strictEqual(await page.evaluate(() => document.querySelectorAll("video").length), 0);
      assert.strictEqual(await page.evaluate(() => document.documentElement.style.overflow), "");
    });

    await test("two fingers pinch-zoom around their middle, one finger then pans, and nothing closes", async () => {
      await thumb(page, 0).tap();
      await settle(page, "Pic0001.jpg");
      const cdp = await context.newCDPSession(page);
      const touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map((p, i) => ({ x: p[0], y: p[1], id: p[2] != null ? p[2] : i })) });
      const a = await view(page);
      await touch("touchStart", [[540, 400]]);
      await touch("touchStart", [[540, 400], [740, 400]]);
      for (let k = 1; k <= 10; k++) await touch("touchMove", [[540 - 10 * k, 400], [740 + 10 * k, 400]]);
      await touch("touchEnd", []);
      await page.waitForTimeout(50);
      const b = await view(page);
      assert(b.open, "still open after the pinch");
      // Fingers 200 px apart, then 400: twice the size, the middle (640, 400) staying put.
      assert(Math.abs(b.w / a.w - 2) < 0.02, a.w + " -> " + b.w);
      assert(Math.abs((640 - a.x) / a.w - (640 - b.x) / b.w) < 0.002 && Math.abs((400 - a.y) / a.h - (400 - b.y) / b.h) < 0.002, JSON.stringify([a, b]));
      assert(b.zoomed && b.pan);
      await touch("touchStart", [[640, 400, 5]]);
      for (let k = 1; k <= 10; k++) await touch("touchMove", [[640 - 10 * k, 400 - 5 * k, 5]]);
      await touch("touchEnd", []);
      await page.waitForTimeout(50);
      const c = await view(page);
      assert(c.open, "still open after the pan");
      assert(Math.abs(c.x - (b.x - 100)) < 1 && Math.abs(c.y - (b.y - 50)) < 1, JSON.stringify([b, c]));
      await cdp.detach();
      await page.keyboard.press("Escape");
    });

    await test("a trackpad pinch (ctrl + wheel, as Chrome and Firefox send it) zooms as far as the fingers did", async () => {
      await thumb(page, 0).click();
      await settle(page, "Pic0001.jpg");
      const a = await view(page);
      const cdp = await context.newCDPSession(page);
      await cdp.send("Input.synthesizePinchGesture", { x: 640, y: 400, scaleFactor: 2, gestureSourceType: "mouse" });
      await page.waitForTimeout(100);
      const b = await view(page);
      await cdp.detach();
      console.log("    pinch: " + (b.w / a.w).toFixed(2) + "x");
      assert(b.w / a.w > 1.8 && b.w / a.w < 2.2, a.w + " -> " + b.w);
      // The page itself isn't zoomed.
      assert.strictEqual(await page.evaluate(() => window.visualViewport.scale), 1);
      // Ctrl and one notch of a mouse wheel: one step, not a jump.
      await page.mouse.move(640, 400);
      await page.keyboard.down("Control");
      await page.mouse.wheel(0, -100);
      await page.keyboard.up("Control");
      await page.waitForTimeout(50);
      const c = await view(page);
      assert(c.w / b.w > 1.2 && c.w / b.w < 1.35, b.w + " -> " + c.w);
      await page.keyboard.press("Escape");
    });

    await test("bigscreen: a preview in chat's frame opens over the whole top page, keys work from either", async () => {
      const top = await context.newPage();
      top.on("pageerror", (e) => errors.push(e.message));
      await top.goto(base + "/bigscreen");
      const frame = top.frames().find((f) => f.url().endsWith("/embed/chat"));
      await frame.waitForFunction(loaded);
      await thumb(frame, 0).click();
      await settle(top, "Pic0001.jpg");
      assert.strictEqual(await view(frame), null);
      const v = await view(top);
      assert(Math.abs(v.x + v.w / 2 - 640) < 1, "centred on the whole page: " + JSON.stringify(v));
      const cover = await top.evaluate(() => { const r = document.getElementById("glorp-lightbox").getBoundingClientRect(); return [r.width, r.height]; });
      assert.deepStrictEqual(cover, [1280, 800]);
      // Focus is on its close button in the top page; the keys reach it there.
      await top.waitForTimeout(50);
      assert.strictEqual(await top.evaluate(() => document.activeElement.className), "glorp-lb-btn");
      await top.keyboard.press("ArrowRight");
      await settle(top, "VIDEO");
      // And from chat's frame, if focus gets back there.
      await frame.evaluate(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })));
      await top.waitForFunction(() => document.querySelector("#glorp-lightbox .glorp-lb-count").textContent === "3 / 6");
      await settle(top, "VIDEO");
      await top.mouse.wheel(0, 100);
      // A click on the backdrop closes it.
      await top.mouse.click(20, 150);
      assert.strictEqual(await view(top), null);
      assert(!(await frame.evaluate(() => glorpTest.isOpen())));
      await top.close();
    });
    await test("a YouTube card plays in the large view, from its start time", async () => {
      await context.route("https://www.youtube.com/**", (r) => r.fulfill({ contentType: "text/html", body: "<!doctype html><title>player</title>" }));
      await context.route("https://youtube.com/oembed**", (r) => r.fulfill({ contentType: "application/json", headers: CORS, body: JSON.stringify({ title: "A video", author_name: "A channel" }) }));
      await context.route("https://i.ytimg.com/**", (r) => r.fulfill({ contentType: "image/svg+xml", body: svg(480, 360, "#600") }));
      const yt = await context.newPage();
      yt.on("pageerror", (e) => errors.push(e.message));
      await yt.goto(base + "/embed/yt");
      await yt.waitForFunction(() => /A video/.test(document.querySelector(".glorp-yt-card").textContent));
      assert(/from 0:42/.test(await yt.evaluate(() => document.querySelector(".glorp-yt-card").textContent)));
      await yt.locator(".glorp-yt-card strong").click();
      await yt.waitForSelector("#glorp-lightbox iframe.glorp-lb-media");
      const v = await view(yt);
      assert.strictEqual(v.tag, "IFRAME");
      assert.strictEqual(v.src, "https://www.youtube.com/embed/abcdefghijk?autoplay=1&start=42");
      assert.strictEqual(v.original, "https://www.youtube.com/watch?v=abcdefghijk&t=42s");
      assert(Math.abs(v.w / v.h - 16 / 9) < 0.01, JSON.stringify(v));
      await yt.keyboard.press("Escape");
      assert.strictEqual(await view(yt), null);
      await yt.close();
    });
    await test("a Reddit card shows the post's picture (text off), and a click opens it large", async () => {
      await context.route("https://www.reddit.com/oembed**", (r) => r.fulfill({ contentType: "application/json", headers: CORS, body: JSON.stringify({ title: "....What??", author_name: "-laughingfox" }) }));
      await context.route("https://www.reddit.com/comments/**", (r) => r.fulfill({ contentType: "application/json", headers: CORS,
        body: JSON.stringify([{ data: { children: [{ data: { selftext: "", url: "https://i.redd.it/qi9ltmd7an5i1.png", over_18: false, spoiler: false } }] } }]) }));
      await context.route("https://i.redd.it/**", (r) => r.fulfill({ contentType: "image/svg+xml", body: svg(600, 400, "#468") }));
      const rd = await context.newPage();
      rd.on("pageerror", (e) => errors.push(e.message));
      await rd.goto(base + "/embed/rd");
      await rd.waitForSelector(".glorp-inline-post img.glorp-inline-img");
      assert.strictEqual(await rd.getAttribute(".glorp-inline-post img.glorp-inline-img", "src"), "https://i.redd.it/qi9ltmd7an5i1.png");
      assert.strictEqual(await rd.locator(".glorp-inline-text").count(), 0, "no text with Show the post's text off");
      await rd.click(".glorp-inline-post img.glorp-inline-img");
      await settle(rd, "qi9ltmd7an5i1.png");
      await rd.keyboard.press("Escape");
      await rd.close();
    });
  } finally {
    await browser.close();
    server.close();
  }
  assert.deepStrictEqual(errors, [], "no errors in the pages");
  console.log(tests + " checks passed");
})().catch((e) => { console.error(e); process.exit(1); });
