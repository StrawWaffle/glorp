// Which lines stay in chat, on the real thing: destiny.gg's own chat page and chat-gui in Chrome,
// with the whole userscript, and chat's sockets answered here with made-up people and messages
// (nothing goes to chat, and nobody signs in):
//   node scripts/userscript-test/chat-lines-check.cjs <path to playwright> [userscript file]
// 1. "Only their chat" on a small stream in a busy chat keeps that stream's lines (hidden lines
//    used to push them out: chat-gui trims by all its lines, shown or not).
// 2. The same for a stream's Hide, a hidden phrase and the eye's Hide step.
// 3. Undoing it shows the newest lines again, in order, and chat is back at chat-gui's own limit.
// 4. chat-gui's own list of messages stays in step with the lines on screen.
// 5. Scrolled up, chat stops growing at its limit and what's being read doesn't move.
// 6. Who's in an emote combo, over its emote.
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const pwPath = process.argv[2];
if (!pwPath) { console.error("usage: chat-lines-check.cjs <playwright> [userscript file] [screenshot folder]"); process.exit(2); }
const { chromium } = require(pwPath);
const root = path.join(__dirname, "..", "..");
const script = fs.readFileSync(process.argv[3] || path.join(root, "pages/userscript/glorp.user.js"), "utf8");

// DGG Radio's card, as the manager would @require it: ../dgg-radio beside the main checkout.
const card = (() => {
  for (let d = root; path.dirname(d) !== d; d = path.dirname(d)) {
    const f = path.join(d, "dgg-radio", "public", "card", "radio-card.js");
    if (fs.existsSync(f)) return fs.readFileSync(f, "utf8");
  }
  throw new Error("dgg-radio's card isn't beside this checkout");
})();

const GM_STUB = (seed) => `(function () {
  var store = { glorp: ${JSON.stringify(JSON.stringify(seed))} }, heard = [];
  window.GM = {
    getValue: function (k, d) { return Promise.resolve(k in store ? JSON.parse(store[k]) : d); },
    setValue: function (k, v) { store[k] = JSON.stringify(v); return Promise.resolve(); },
    xmlHttpRequest: function (o) { setTimeout(function () { if (o.onload) o.onload({ status: 404, responseText: "", responseHeaders: "" }); }, 5); return { abort: function () {} }; },
  };
  window.GM_info = { script: { version: "9.99" } };
  window.GM_registerMenuCommand = function () {};
  window.GM_addValueChangeListener = function (k, f) { heard.push(f); };
  // As a change made in another tab or in bigscreen's page.
  window.__setGlorp = function (key, v) {
    var s = JSON.parse(store.glorp); s.settings[key] = { v: v, t: Date.now() }; store.glorp = JSON.stringify(s);
    heard.forEach(function (f) { f("glorp", null, s, true); });
  };
})();`;

let tests = 0;
const failed = [];
async function test(name, fn) {
  try { await fn(); tests++; console.log("ok  " + name); } catch (e) { failed.push(name); console.log("FAIL " + name + "\n     " + String(e.message).split("\n").slice(0, 6).join("\n     ")); }
}

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  /** chat's page with [settings]; { page, say(nick, text, on), done() }. */
  async function open(settings) {
    const context = await browser.newContext({ viewport: { width: 420, height: 700 } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => { errors.push(String(e)); if (process.env.DEBUG) console.log(e.stack); });
    if (process.env.DEBUG) page.on("console", (m) => console.log(m.text().slice(0, 300)));
    let chat = null, id = 1, at = Date.now() - 3600000; // a new time each: chat-gui drops a message it has already
    await page.routeWebSocket(/^wss:/, (ws) => {
      ws.onMessage(() => {});
      if (/\/\/chat\./.test(ws.url())) { chat = ws; ws.send('NAMES {"connectioncount":1,"users":[]}'); }
    });
    const state = { settings: {}, local: { countSaid: true } };
    Object.keys(settings).forEach((k) => { state.settings[k] = { v: settings[k], t: 5 }; });
    await page.addInitScript({ content: "if (window.top === window) {" + GM_STUB(state) + "}" });
    await page.addInitScript({ content: card + "\n" + script });
    await page.goto("https://www.destiny.gg/embed/chat", { waitUntil: "load" });
    await page.waitForSelector("#glorp-stuck", { state: "attached", timeout: 8000 });
    await page.waitForTimeout(500);
    const ids = {};
    const frame = (nick, text, on) => {
      ids[nick] = ids[nick] || ++id;
      const p = on && on.split("/");
      return "MSG " + JSON.stringify({ id: ids[nick], nick, features: [], createdDate: "2020-01-01T00:00:00Z", timestamp: ++at, data: text,
        watching: p ? { platform: p[0], id: p[1] } : null });
    };
    return { page, errors, send: (f) => chat.send(f), say: (nick, text, on) => chat.send(frame(nick, text, on)),
      settle: () => page.waitForTimeout(500), close: () => context.close() };
  }
  /** What's shown: the texts of the lines on screen, oldest first, of those matching [re]. */
  const shown = (page) => page.evaluate(() => Array.prototype.filter.call(document.querySelectorAll("#chat-win-main .chat-lines > .msg-user"),
    (l) => getComputedStyle(l).display !== "none").map((l) => l.querySelector(".text").textContent.trim()));
  const total = (page) => page.evaluate(() => document.querySelector("#chat-win-main .chat-lines").children.length);
  /** [n] messages in a busy chat, every [every]th from the small stream; numbered. */
  async function busy(c, n, every, from) {
    for (let i = from || 0; i < (from || 0) + n; i++) {
      if (i % every === 0) c.say("Small" + (i / every % 3), "small " + i, "kick/small");
      else c.say("Big" + (i % 7), "big " + i, "kick/big");
      if (i % 50 === 49) await c.page.waitForTimeout(60);
    }
    await c.settle();
  }

  const jobs = [
    async () => {
      const c = await open({ streamRules: { "kick/small": "only" } });
      await busy(c, 2000, 20);
      await test("Only their chat: the small stream's lines stay (100 written, 1,900 others hidden)", async () => {
        const s = await shown(c.page), small = s.filter((t) => /^small/.test(t));
        assert(!s.some((t) => /^big/.test(t)), "nobody else shows");
        assert.strictEqual(small.length, 100, small.length + " of 100 lines left");
        assert(await total(c.page) <= 520, "and chat stays bounded: " + await total(c.page) + " lines");
      });
      await c.page.evaluate(() => window.__setGlorp("streamRules", {}));
      await c.settle();
      await busy(c, 100, 20, 2000);
      await test("Undone: the newest lines, in order, at chat's own limit", async () => {
        const s = await shown(c.page), n = s.filter((t) => /^(small|big) \d/.test(t)).map((t) => Number(t.split(" ")[1]));
        assert.deepStrictEqual(n, n.slice().sort((a, b) => a - b), "in order");
        assert.strictEqual(n[n.length - 1], 2099);
        assert(await total(c.page) <= 252, await total(c.page) + " lines");
        assert.deepStrictEqual(c.errors, []);
      });
      await c.close();
    },
    async () => {
      const c = await open({ streamRules: { "kick/big": "hide" } });
      await busy(c, 1000, 20);
      await test("Hide on the big stream: the others' lines stay", async () => {
        const small = (await shown(c.page)).filter((t) => /^small/.test(t));
        assert.strictEqual(small.length, 50, small.length + " of 50 lines left");
      });
      await c.close();
    },
    async () => {
      const c = await open({ hiddenPhrases: ["big"] });
      await busy(c, 1000, 20);
      await test("A hidden phrase: the other lines stay", async () => {
        const small = (await shown(c.page)).filter((t) => /^small/.test(t));
        assert.strictEqual(small.length, 50, small.length + " of 50 lines left");
      });
      await c.close();
    },
    async () => {
      const c = await open({ otherStreams: "Hide" });
      // You, watching the small stream (chat-gui marks lines "same stream" only then).
      c.send('ME {"id":999,"nick":"Me","features":[],"roles":["USER"],"createdDate":"2020-01-01T00:00:00Z","watching":{"platform":"kick","id":"small"}}');
      await c.settle();
      await c.page.evaluate(() => { if (!document.querySelector(".chat.watching-focus")) document.getElementById("chat-watching-focus-btn").click(); });
      await c.page.evaluate(() => window.__setGlorp("otherStreams", "Hide"));
      await c.settle();
      await busy(c, 1000, 20);
      await test("The eye's Hide step: the lines it shows stay", async () => {
        const s = await shown(c.page);
        assert(!s.some((t) => /^big/.test(t)), "the others are hidden");
        assert.strictEqual(s.filter((t) => /^small/.test(t)).length, 50);
      });
      await c.close();
    },
    async () => {
      const c = await open({});
      await busy(c, 400, 20);
      await test("Nothing hidden: chat's own limit, and its list in step with the screen", async () => {
        assert.strictEqual(await total(c.page), 250);
        const n = (await shown(c.page)).map((t) => Number(t.split(" ")[1]));
        assert.strictEqual(n[n.length - 1], 399);
        assert.strictEqual(n[0], 150);
      });
      // Scrolled up by hand, then a lot more chat.
      await c.page.mouse.move(200, 300);
      await c.page.mouse.wheel(0, -1500);
      await c.page.waitForTimeout(700);
      const spot = () => c.page.evaluate(() => {
        const v = document.querySelector("#chat-win-main .chat-lines"), top = v.getBoundingClientRect().top;
        const l = Array.prototype.find.call(v.children, (x) => x.getBoundingClientRect().bottom > top + 40);
        return { text: l.querySelector(".text") && l.querySelector(".text").textContent.trim(), y: Math.round(l.getBoundingClientRect().top) };
      });
      const before = await spot();
      await busy(c, 800, 20, 400);
      await test("Scrolled up: what's being read stays put while old lines go", async () => {
        assert.deepStrictEqual(await spot(), before);
        const t = await total(c.page);
        assert(t >= 1000 && t <= 1051, t + " lines");
      });
      await busy(c, 1500, 20, 1200);
      await test("Scrolled up for long: chat stops growing", async () => {
        const t = await total(c.page);
        assert(t >= 1000 && t <= 1051, t + " lines");
      });
      await c.page.click(".chat-scroll-notify");
      await c.settle();
      await busy(c, 5, 20, 2700);
      await test("Back at the bottom: the newest lines, at chat's own limit again", async () => {
        assert.strictEqual(await total(c.page), 250);
        const n = (await shown(c.page)).map((t) => Number(t.split(" ")[1]));
        assert.strictEqual(n[249], 2704);
        assert.deepStrictEqual(c.errors, []);
      });
      await c.close();
    },
    async () => {
      const c = await open({});
      ["Ann", "Bo", "Cy", "Bo", "Dee"].forEach((n) => c.say(n, "NODDERS", "kick/big"));
      await c.settle();
      const emote = c.page.locator("#chat-win-main .msg-emote .emote").last();
      const title = await emote.getAttribute("title");
      await emote.hover();
      await test("An emote combo: its names in a tooltip, which follows the combo", async () => {
        await c.page.waitForSelector("#glorp-tip", { timeout: 3000 });
        const tip = () => c.page.locator("#glorp-tip .tippy-content").textContent();
        assert.strictEqual(await tip(), "Ann, Bo \u00d72, Cy, Dee");
        if (process.argv[4]) await c.page.screenshot({ path: path.join(process.argv[4], "combo.png") });
        c.say("Eve", "NODDERS", "kick/big");
        await c.page.waitForTimeout(700);
        assert.strictEqual(await tip(), "Ann, Bo \u00d72, Cy, Dee, Eve");
        await c.page.mouse.move(5, 5);
        await c.page.waitForTimeout(100);
        assert.strictEqual(await c.page.locator("#glorp-tip").count(), 0);
        assert.strictEqual(await emote.getAttribute("title"), title, "the emote's own title is back");
        assert.deepStrictEqual(c.errors, []);
      });
      await c.close();
    },
  ];
  await Promise.all(jobs.map((j) => j().catch((e) => { failed.push(String(e)); console.log("FAIL " + e.stack); })));
  await browser.close();
  console.log(failed.length ? failed.length + " failed" : tests + " passed");
  process.exit(failed.length ? 1 : 0);
})();
