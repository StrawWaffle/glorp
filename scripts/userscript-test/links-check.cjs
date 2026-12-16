// The Links panel and the draft warnings with Glorp's chat archive in headless Chromium, the
// whole userscript running on a stand-in for chat's page:
//   node scripts/userscript-test/links-check.cjs <path to playwright>
// DGG Radio's card is ../dgg-radio's public/card/radio-card.js. The script manager is a stand-in: glorp-api, linkers.ooo and vyneer.me answer with made-up
// data (or not at all, per window.__down), nothing leaves this machine. Checks:
// 1. Links ask the archive first; replies come from the archive; the line under the list
//    credits only linkers.ooo's pictures.
// 2. With the archive down, the list comes from linkers.ooo, replies too, credited as before.
// 3. A nuke from /modstate warns on a draft; vyneer.me is asked for banned phrases only.
// 4. With /modstate stale, nukes come from vyneer.me.
"use strict";
const fs = require("fs");
const path = require("path");
const http = require("http");
const assert = require("assert");

const pwPath = process.argv[2];
if (!pwPath) { console.error("usage: links-check.cjs <playwright>"); process.exit(2); }
const { chromium } = require(pwPath);
const root = path.join(__dirname, "..", "..");
const script = fs.readFileSync(path.join(root, "pages/userscript/glorp.user.js"), "utf8");
const radioCard = fs.readFileSync(path.join(root, "..", "dgg-radio", "public", "card", "radio-card.js"), "utf8");

const GM_STUB = `(function () {
  var store = {};
  var t = "2026-12-15T20:16:13.126Z";
  function link(id, user, url) {
    return { id: id, timestamp: t, user: user, user_flairs: [], message: url + " look", url: url, mediaType: "youtube", previewUrl: null, nsfw: false,
      reactions: { "@": { count: 2, users: ["Kettle", "QuietMarmot"] } } };
  }
  window.GM = {
    getValue: function (k, d) { return Promise.resolve(k in store ? JSON.parse(store[k]) : d); },
    setValue: function (k, v) { store[k] = JSON.stringify(v); return Promise.resolve(); },
    xmlHttpRequest: function (o) {
      (window.__glorpAsked = window.__glorpAsked || []).push(o.url);
      var down = window.__down || {}, body = "", status = 404, u = o.url;
      if (/glorp-api\\.strawwaffle\\.dev\\/links\\?/.test(u) && !down.archive) { status = 200; body = JSON.stringify({ links: [link(29971, "Destiny", "https://youtu.be/abcdefghijk")], offset: 1, limit: 20, hasMore: false }); }
      if (/glorp-api\\.strawwaffle\\.dev\\/links\\/29971\\/reactions/.test(u)) { status = 200; body = JSON.stringify({ messages: [{ timestamp: t, user: "Kettle", user_flairs: [], message: "Destiny wow" }] }); }
      if (/linkers\\.ooo\\/api\\/media-links\\?/.test(u)) { status = 200; body = JSON.stringify({ links: [link(555, "Pizza", "https://youtu.be/bcdefghijkl")], offset: 1, limit: 20, hasMore: false }); }
      if (/linkers\\.ooo\\/api\\/media-links\\/555\\/reaction-messages/.test(u)) { status = 200; body = JSON.stringify({ messages: [{ timestamp: t, user: "QuietMarmot", user_flairs: [], message: "Pizza nice" }] }); }
      if (/glorp-api\\.strawwaffle\\.dev\\/modstate/.test(u) && !down.archive) { status = 200; body = JSON.stringify({ nukes: [{ word: "Glorp", type: "mute", duration: "10m" }], mutelinks: null, updatedAt: 1, stale: !!window.__stale }); }
      if (/vyneer\\.me\\/tools\\/nmptimestamps/.test(u)) { status = 200; body = JSON.stringify({ nukes: 1, mutelinks: 1, phrases: 1 }); }
      if (/vyneer\\.me\\/tools\\/nukes/.test(u)) { status = 200; body = JSON.stringify({ data: [{ word: "Kettle", type: "mute", duration: "5m" }] }); }
      if (/vyneer\\.me\\/tools\\/mutelinks/.test(u)) { status = 200; body = JSON.stringify({ data: [] }); }
      if (/vyneer\\.me\\/tools\\/phrases/.test(u)) { status = 200; body = JSON.stringify({ data: [{ phrase: "yky pepe", type: "mute", duration: "10m" }] }); }
      if (/emotes\\.json/.test(u)) { status = 200; body = "[]"; }
      setTimeout(function () { if (o.onload) o.onload({ status: status, responseText: body, responseHeaders: "" }); }, 10);
      return { abort: function () {} };
    },
  };
  window.GM_info = { script: { version: "9.99" } };
  window.GM_registerMenuCommand = function () {};
  window.GM_addValueChangeListener = function () {};
})();`;

const CHAT = (pre) => `<!doctype html><meta charset="utf-8"><title>chat</title>
<style>body{margin:0;background:#111;color:#ddd;font:14px sans-serif;height:100vh}#chat{position:relative;height:100%;display:flex;flex-direction:column}
#chat-output-frame{flex:1;overflow:auto}.chat-tool-btn{display:inline-block;width:24px;height:24px;margin:2px;background:#333;cursor:pointer}.btn-icon{display:block;width:100%;height:100%}</style>
<div id="chat" class="chat"><div id="chat-output-frame"><div class="chat-output"><div class="chat-lines"></div></div></div>
<div id="chat-input-frame"><div id="chat-input-wrap" style="position:relative"><textarea id="chat-input-control" placeholder="Write something Kettle ..."></textarea></div></div>
<div id="chat-tools-wrap"><div class="chat-tools-group"><a id="chat-emoticon-btn" class="chat-tool-btn"></a><a id="chat-whisper-btn" class="chat-tool-btn"></a></div>
<div class="chat-tools-group"><a id="chat-watching-focus-btn" class="chat-tool-btn"><i class="btn-icon"></i></a><a id="chat-settings-btn" class="chat-tool-btn"></a><a id="chat-users-btn" class="chat-tool-btn"></a></div></div></div>
<script>${pre}</script><script src="/gm.js"></script><script src="/radio-card.js"></script><script src="/glorp.user.js"></script>`;

let tests = 0;
async function test(name, fn) { await fn(); tests++; console.log("ok  " + name); }

(async () => {
  const server = http.createServer((req, res) => {
    const [u, q] = req.url.split("?");
    const modes = { archive: "", down: "window.__down={archive:true}", stale: "window.__stale=true" };
    const body = u === "/embed/chat" ? CHAT(modes[q] || "") : { "/gm.js": GM_STUB, "/radio-card.js": radioCard, "/glorp.user.js": script }[u];
    if (body == null) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": /\.js$/.test(u) ? "text/javascript" : "text/html" });
    res.end(body);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch();
  const errors = [];
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await context.route((url) => !url.href.startsWith(base), (r) => r.abort());
  const open = async (where) => {
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base + "/embed/chat?" + where.slice(1));
    await page.waitForSelector("#chat-glorp-links-btn", { state: "attached" });
    return page;
  };
  const asked = (page) => page.evaluate(() => window.__glorpAsked || []);
  const links = async (page) => {
    await page.evaluate(() => document.getElementById("chat-glorp-links-btn").click());
    await page.waitForSelector("#glorp-links-list .glorp-link-post");
    await page.evaluate(() => document.querySelector("#glorp-links-list .glorp-reaction").click());
    await page.waitForSelector("#glorp-links-list .glorp-replies .glorp-link-post, #glorp-links-list .glorp-replies > *:not(.glorp-note)");
    return page.evaluate(() => ({
      posts: Array.from(document.querySelectorAll("#glorp-links-list > .glorp-link-post")).map((p) => p.querySelector(".user").textContent),
      replies: document.querySelector("#glorp-links-list .glorp-replies").textContent,
      credit: document.querySelector("#glorp-links .glorp-credit").textContent,
    }));
  };
  try {
    await test("Links come from the archive, replies too; only linkers.ooo's pictures are credited", async () => {
      const page = await open("/archive");
      const s = await links(page);
      assert.deepStrictEqual(s.posts, ["Destiny"], JSON.stringify(s));
      assert(/Destiny wow/.test(s.replies), s.replies);
      assert.strictEqual(s.credit, "The last 35 days. Pictures from Pizza's linkers.ooo · Open on site");
      const a = await asked(page);
      assert(!a.some((u) => /linkers\.ooo\/api\/media-links/.test(u)), "linkers.ooo's list wasn't asked");
      await page.close();
    });
    await test("with the archive down, the list and replies come from linkers.ooo, credited as before", async () => {
      const page = await open("/down");
      const s = await links(page);
      assert.deepStrictEqual(s.posts, ["Pizza"], JSON.stringify(s));
      assert(/Pizza nice/.test(s.replies), s.replies);
      assert.strictEqual(s.credit, "From Pizza's linkers.ooo · Open on site");
      await page.close();
    });
    const warn = async (page, text) => {
      await page.waitForFunction(() => (window.__glorpAsked || []).some((u) => /vyneer\.me\/tools\/phrases/.test(u)), null, { timeout: 15000 });
      await page.fill("#chat-input-control", text);
      await page.dispatchEvent("#chat-input-control", "input");
      return page.evaluate(() => { const b = document.getElementById("glorp-alert"); return b && !b.hidden ? b.textContent : null; });
    };
    await test("a nuke from the archive warns; vyneer.me is asked for banned phrases only", async () => {
      const page = await open("/archive");
      assert(/“Glorp” is nuked: a 10m mute/.test(await warn(page, "glorp")), "nuke warning");
      assert(/banned phrase/.test(await warn(page, "yky pepe")), "phrase warning");
      const a = await asked(page);
      assert(!a.some((u) => /vyneer\.me\/tools\/(nukes|mutelinks)/.test(u)), JSON.stringify(a));
      await page.close();
    });
    await test("with /modstate stale, nukes come from vyneer.me", async () => {
      const page = await open("/stale");
      assert(/“Kettle” is nuked: a 5m mute/.test(await warn(page, "kettle")), "vyneer nuke warning");
      assert.strictEqual(await warn(page, "glorp"), null);
      await page.close();
    });
    assert.deepStrictEqual(errors, []);
    console.log(tests + " checks passed");
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser.close();
    server.close();
  }
})();
