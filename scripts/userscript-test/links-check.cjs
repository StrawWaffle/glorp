// The Links panel and the draft warnings with Glorp's chat archive in headless Chromium, the
// whole userscript running on a stand-in for chat's page:
//   node scripts/userscript-test/links-check.cjs <path to playwright>
// DGG Radio's card is ../dgg-radio's public/card/radio-card.js. The script manager is a stand-in: glorp-api, linkers.ooo and vyneer.me answer with made-up
// data (or not at all, per window.__down), nothing leaves this machine. Checks:
// 1. Links ask the archive first; replies come from the archive; the line under the list
//    credits only linkers.ooo's pictures.
// 2. With the archive down, the list comes from linkers.ooo, replies too, credited as before.
// 3. A nuke from /modstate warns on a draft; vyneer.me isn't asked at all.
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
      // Three pages of 20, newest first, for Bottom up.
      if (window.__many && /glorp-api\\.strawwaffle\\.dev\\/links\\?/.test(u)) {
        var off = Number((/offset=(\\d+)/.exec(u) || [0, 0])[1]), many = [];
        for (var i = 0; i < 20; i++) { var n = off + i, l = link(1000 - n, "Poster" + n, "https://youtu.be/" + String(n).padStart(11, "x")); l.timestamp = new Date(Date.parse(t) - n * 60000).toISOString(); many.push(l); }
        setTimeout(function () { o.onload({ status: 200, responseText: JSON.stringify({ links: many, offset: off + 20, limit: 20, hasMore: off < 40 }), responseHeaders: "" }); }, 10);
        return { abort: function () {} };
      }
      if (/glorp-api\\.strawwaffle\\.dev\\/links\\?/.test(u) && !down.archive) { status = 200; body = JSON.stringify({ links: [link(29971, "Destiny", "https://youtu.be/abcdefghijk")], offset: 1, limit: 20, hasMore: false }); }
      if (/glorp-api\\.strawwaffle\\.dev\\/links\\/29971\\/reactions/.test(u)) { status = 200; body = JSON.stringify({ messages: [{ timestamp: t, user: "Kettle", user_flairs: [], message: "Destiny wow" }] }); }
      if (/linkers\\.ooo\\/api\\/media-links\\?/.test(u)) { status = 200; body = JSON.stringify({ links: [link(555, "Pizza", "https://youtu.be/bcdefghijkl")], offset: 1, limit: 20, hasMore: false }); }
      if (/linkers\\.ooo\\/api\\/media-links\\/555\\/reaction-messages/.test(u)) { status = 200; body = JSON.stringify({ messages: [{ timestamp: t, user: "QuietMarmot", user_flairs: [], message: "Pizza nice" }] }); }
      if (/glorp-api\\.strawwaffle\\.dev\\/modstate/.test(u) && !down.archive) { status = 200; body = JSON.stringify({ nukes: [{ word: "Glorp", type: "mute", duration: "10m" }], mutelinks: null, updatedAt: 1, stale: !!window.__stale }); }
      if (/vyneer\\.me\\/tools\\/nmptimestamps/.test(u)) { status = 200; body = JSON.stringify({ nukes: 1, mutelinks: 1, phrases: 1 }); }
      if (/vyneer\\.me\\/tools\\/nukes/.test(u)) { status = 200; body = JSON.stringify({ data: [{ word: "Kettle", type: "mute", duration: "5m" }] }); }
      if (/vyneer\\.me\\/tools\\/mutelinks/.test(u)) { status = 200; body = JSON.stringify({ data: [] }); }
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
    const modes = { archive: "", down: "window.__down={archive:true}", stale: "window.__stale=true", many: "window.__many=true" };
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
    await test("Bottom up: the newest at the bottom, older links loading above as you scroll up, the place kept", async () => {
      const page = await open("/many");
      // As chat's stylesheet sizes its menus (the stand-in has none): a fixed height, the list scrolling.
      await page.addStyleTag({ content: "#glorp-links{position:fixed;top:0;left:0;right:0;height:600px;z-index:50}#glorp-links .chat-menu-inner{height:100%;display:flex;flex-direction:column;background:#222}#glorp-links .scrollable{min-height:0}" });
      await page.evaluate(() => document.getElementById("chat-glorp-links-btn").click());
      await page.waitForSelector("#glorp-links-list > .glorp-link-post");
      await page.click("#glorp-links .glorp-order");
      const names = () => page.$$eval("#glorp-links-list > .glorp-link-post .user", (l) => l.map((x) => x.textContent));
      const end = () => page.evaluate(() => { const s = document.querySelector("#glorp-links .scrollable"); return s.scrollHeight - s.scrollTop - s.clientHeight; });
      let n = await names();
      assert.strictEqual(n[n.length - 1], "Poster0", "the newest last: " + n.slice(-3));
      assert(await end() < 30, "at the bottom");
      // Up to the top: the next page goes above, and the post that was on top stays where it was.
      const was = await page.evaluate(() => { const s = document.querySelector("#glorp-links .scrollable"); s.scrollTop = 0; s.dispatchEvent(new Event("scroll"));
        const p = document.querySelector("#glorp-links-list > .glorp-link-post"); return [p.querySelector(".user").textContent, p.getBoundingClientRect().top]; });
      await page.waitForFunction(() => document.querySelectorAll("#glorp-links-list > .glorp-link-post").length === 40);
      n = await names();
      assert.strictEqual(n[0], "Poster39");
      const now = await page.evaluate((who) => [...document.querySelectorAll("#glorp-links-list > .glorp-link-post")].find((p) => p.querySelector(".user").textContent === who).getBoundingClientRect().top, was[0]);
      assert(Math.abs(now - was[1]) < 2, "kept in place: " + was[1] + " -> " + now);
      // Off again: the newest on top.
      await page.click("#glorp-links .glorp-order");
      assert.strictEqual((await names())[0], "Poster0");
      await page.close();
    });
    await test("a name in Links opens the same menu as elsewhere, with Only their links; a post opens the chat around it", async () => {
      const page = await open("/archive");
      await page.evaluate(() => document.getElementById("chat-glorp-links-btn").click());
      await page.waitForSelector("#glorp-links-list > .glorp-link-post");
      assert.strictEqual(await page.textContent("#glorp-links .glorp-chip.on"), "Recent");
      await page.click("#glorp-links-list > .glorp-link-post > .user");
      await page.waitForSelector(".glorp-nick-menu");
      assert.deepStrictEqual(await page.$$eval(".glorp-nick-menu button", (l) => l.map((b) => b.textContent)),
        ["Their messages (Log search)", "Mentions of them", "Conversation with them", "Only their links"]);
      await page.click(".glorp-nick-menu button:has-text('Only their links')");
      await page.waitForSelector("#glorp-links .glorp-chip:has-text('Only Destiny')");
      assert(/user=Destiny/.test((await asked(page)).filter((u) => /\/links\?/.test(u)).pop()));
      assert.strictEqual(await page.getAttribute("#glorp-links-list > .glorp-link-post", "title"), "Show the conversation around this");
      await page.close();
    });
    // Once the list the page needs has been asked for: the archive's, or vyneer.me's nukes.
    const warn = async (page, text, from = "glorp-api\\.strawwaffle\\.dev/modstate") => {
      await page.waitForFunction((f) => (window.__glorpAsked || []).some((u) => new RegExp(f).test(u)), from, { timeout: 15000 });
      await page.waitForTimeout(100);
      await page.fill("#chat-input-control", text);
      await page.dispatchEvent("#chat-input-control", "input");
      return page.evaluate(() => { const b = document.getElementById("glorp-alert"); return b && !b.hidden ? b.textContent : null; });
    };
    await test("a nuke from the archive warns; vyneer.me isn't asked", async () => {
      const page = await open("/archive");
      assert(/“Glorp” is nuked: a 10m mute/.test(await warn(page, "glorp")), "nuke warning");
      const a = await asked(page);
      assert(!a.some((u) => /vyneer\.me/.test(u)), JSON.stringify(a));
      await page.close();
    });
    await test("with /modstate stale, nukes come from vyneer.me", async () => {
      const page = await open("/stale");
      assert(/“Kettle” is nuked: a 5m mute/.test(await warn(page, "kettle", "vyneer\\.me/tools/nukes")), "vyneer nuke warning");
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
