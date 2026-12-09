// Chat over the stream with Alt held ("Chat over the stream" in pages/userscript/glorp.user.js),
// in headless Chromium on a stand-in bigscreen page: chat in a frame of the same site over a
// player from another origin, the userscript's own passthrough code in both pages.
//   node scripts/userscript-test/passthrough-check.cjs <path to playwright>
// Checks:
// 1. Alt pressed in chat's message box: chat dims and lets clicks through to the player.
// 2. Let go while chat still has the keys: chat takes the mouse again at once.
// 3. A click on the player through chat (the player takes the keys), Alt let go there: chat
//    takes the mouse back within a second.
// 4. Alt held while the player has the keys: the next move over chat lets it through again.
// 5. AltGr (Ctrl+Alt) and the overlay switched off don't.
"use strict";
const fs = require("fs");
const path = require("path");
const http = require("http");
const assert = require("assert");

const pwPath = process.argv[2];
if (!pwPath) { console.error("usage: passthrough-check.cjs <playwright>"); process.exit(2); }
const { chromium } = require(pwPath);
const src = fs.readFileSync(path.join(__dirname, "..", "..", "pages/userscript/glorp.user.js"), "utf8");
const cut = (from, to) => {
  const a = src.indexOf(from), b = src.indexOf(to, a);
  assert(a > 0 && b > a, from.trim() + " is in the userscript");
  return src.slice(a, b);
};
const code = "(function () {\n\"use strict\";\nvar state = { local: { overlay: !/off/.test(top.location.search) } };\n" +
  cut("  function cinemaOn(doc) {", "  var cinemaFollow") +
  cut("  // Chat over the stream, Alt held", "  // The event bar's tiles") + "})();\n";
// The overlay's rules for it, as applyOverlay writes them.
const css = cut('        "#bigscreen-layout>#chat-panel{transition:opacity .15s}"', '        "}" + button;')
  .split("\n").map((l) => (/"(.*)"/.exec(l) || [])[1] || "").join("");

const TOP = `<!doctype html><meta charset="utf-8"><style>body{margin:0}
#bigscreen-layout{position:relative;width:800px;height:450px}
#stream-panel,#stream-wrap,#embed,#embed iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
#bigscreen-layout>#chat-panel{position:absolute;top:0;bottom:0;right:0;width:300px;z-index:20}
#chat-panel iframe{width:100%;height:100%;border:0}${css}</style>
<div id="bigscreen-layout"><div id="stream-panel" class="stream-panel--theater"><div id="stream-wrap"><div id="embed">
<iframe id="player" src="http://127.0.0.1:PLAYER/player"></iframe></div></div></div>
<div id="chat-panel"><div id="chat-wrap"><iframe id="chat" src="/embed/chat?follow=%2Fbigscreen"></iframe></div></div></div>
<script src="/pass.js"></script>`;
const CHAT = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#222">
<textarea id="chat-input-control"></textarea><script src="/pass.js"></script>`;
const PLAYER = `<!doctype html><meta charset="utf-8"><body style="margin:0;height:100vh;background:#036">
<button id="b" style="position:absolute;right:100px;top:200px;width:80px;height:40px">play</button>
<script>window.clicks = 0; b.onclick = function () { window.clicks++; };</script>`;

function serve(routes) {
  return new Promise((ok) => {
    const s = http.createServer((q, r) => {
      const body = routes(q.url);
      if (body == null) { r.writeHead(404); r.end(); return; }
      r.writeHead(200, { "content-type": q.url.endsWith(".js") ? "text/javascript" : "text/html" });
      r.end(body);
    }).listen(0, "127.0.0.1", () => ok(s));
  });
}

(async () => {
  const player = await serve((u) => (u.startsWith("/player") ? PLAYER : null));
  const site = await serve((u) => u === "/pass.js" ? code : u.startsWith("/embed/chat") ? CHAT :
    u.startsWith("/bigscreen") ? TOP.replace("PLAYER", player.address().port) : null);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
  const base = "http://localhost:" + site.address().port;
  const passing = () => page.evaluate(() => document.documentElement.hasAttribute("data-glorp-pass"));
  const atChat = () => page.evaluate(() => document.elementFromPoint(640, 220).id);
  const playerFrame = () => page.frames().find((f) => f.url().includes("/player"));
  let failed = 0;
  const check = async (name, f) => {
    try { await f(); console.log("ok   " + name); } catch (e) { failed++; console.log("FAIL " + name + ": " + e.message); }
  };

  await page.goto(base + "/bigscreen");
  await page.waitForLoadState("load");
  const chat = page.frames().find((f) => f.url().includes("/embed/chat"));

  await check("Alt in the message box lets clicks through", async () => {
    await chat.focus("#chat-input-control");
    assert.strictEqual(await atChat(), "chat-panel");
    await page.keyboard.down("Alt");
    assert.strictEqual(await passing(), true, "marked");
    assert.strictEqual(await atChat(), "player", "the player is under the mouse");
    await page.waitForTimeout(300); // its fade
    assert.strictEqual(await page.evaluate(() => getComputedStyle(document.getElementById("chat-panel")).opacity), "0.35");
  });
  await check("let go with chat holding the keys: back at once", async () => {
    await page.keyboard.up("Alt");
    assert.strictEqual(await passing(), false);
    assert.strictEqual(await atChat(), "chat-panel");
  });
  await check("a click on the player through chat, Alt let go there: back within a second", async () => {
    await chat.focus("#chat-input-control");
    await page.keyboard.down("Alt");
    await page.mouse.click(640, 220);
    assert.strictEqual(await playerFrame().evaluate(() => window.clicks), 1, "the player got the click");
    await page.keyboard.up("Alt"); // heard by the player only
    await page.waitForTimeout(1000);
    assert.strictEqual(await passing(), false);
  });
  await check("Alt held while the player has the keys: the next move over chat lets it through", async () => {
    await page.keyboard.down("Alt"); // to the player
    await page.mouse.move(600, 100);
    await page.mouse.move(610, 110);
    assert.strictEqual(await passing(), true);
    await page.mouse.click(640, 220);
    assert.strictEqual(await playerFrame().evaluate(() => window.clicks), 2);
    await page.keyboard.up("Alt");
    await page.waitForTimeout(1000);
    assert.strictEqual(await passing(), false);
  });
  await check("AltGr (Ctrl+Alt) doesn't", async () => {
    await chat.focus("#chat-input-control");
    await page.keyboard.down("Control");
    await page.keyboard.down("Alt");
    assert.strictEqual(await passing(), false);
    await page.keyboard.up("Alt");
    await page.keyboard.up("Control");
  });
  await check("overlay off: Alt does nothing", async () => {
    await page.goto(base + "/bigscreen?off");
    await page.waitForLoadState("load");
    await page.frames().find((f) => f.url().includes("/embed/chat")).focus("#chat-input-control");
    await page.keyboard.down("Alt");
    assert.strictEqual(await passing(), false);
    await page.keyboard.up("Alt");
  });

  await browser.close();
  player.close(); site.close();
  console.log(failed ? failed + " failed" : "all passed");
  process.exit(failed ? 1 : 0);
})();
