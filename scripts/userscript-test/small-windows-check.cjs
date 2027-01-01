// Glorp in small windows, on destiny.gg's own bigscreen and popped-out chat in Chrome, with the
// whole userscript in both frames. Chat's sockets, the players and what the script asks through
// its manager are answered here; nothing goes to chat and nobody signs in:
//   node scripts/userscript-test/small-windows-check.cjs <path to playwright> [screenshot folder]
// BROWSER=firefox runs it in Playwright's Firefox instead.
// 1. Left alone, chat is where the site puts it, sized as the site has it.
// 2. "under" and "beside" in windows the site lays out the other way; Auto and its slack.
// 3. The button above chat; the line between stream and chat: dragged, kept, put back.
// 4. Mentions and the rest over the stream with chat under it, never over chat; Transcript's rule.
// 5. Popped-out chat: every window as wide as chat, its tabs on one line.
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");
const pwPath = process.argv[2], shots = process.argv[3];
if (!pwPath) { console.error("usage: small-windows-check.cjs <playwright> [screenshot folder]"); process.exit(2); }
const pw = require(pwPath);
const root = path.join(__dirname, "..", "..");
const script = fs.readFileSync(path.join(root, "pages/userscript/glorp.user.js"), "utf8");
const card = (() => {
  for (let d = root; path.dirname(d) !== d; d = path.dirname(d)) {
    const f = path.join(d, "dgg-radio", "public", "card", "radio-card.js");
    if (fs.existsSync(f)) return fs.readFileSync(f, "utf8");
  }
  throw new Error("dgg-radio's card isn't beside this checkout");
})();
// One store for both frames, each hearing the other's changes, as the manager does it.
const GM = (local) => `(function () {
  var top = window.top, s = top.__gm = top.__gm || { store: { glorp: ${JSON.stringify(JSON.stringify({ settings: {}, local }))} }, heard: [] };
  window.GM = {
    getValue: function (k, d) { return Promise.resolve(k in s.store ? JSON.parse(s.store[k]) : d); },
    setValue: function (k, v) { s.store[k] = JSON.stringify(v); s.heard.forEach(function (h) { if (h.w !== window && h.k === k) setTimeout(function () { h.f(k, null, v, true); }, 0); }); return Promise.resolve(); },
    xmlHttpRequest: function (o) { setTimeout(function () { if (o.onload) o.onload({ status: 404, responseText: "", responseHeaders: "" }); }, 0); return { abort: function () {} }; },
  };
  window.GM_info = { script: { version: "9.99" } };
  window.GM_registerMenuCommand = function () {};
  window.GM_addValueChangeListener = function (k, f) { s.heard.push({ w: window, k: k, f: f }); };
})();`;
const only = "if (/destiny\\.gg$/.test(location.hostname)) {";
let failed = 0;

(async () => {
  const browser = await (process.env.BROWSER === "firefox" ? pw.firefox.launch() : pw.chromium.launch({ channel: "chrome" }));
  async function open(url, w, h, local) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } }), page = await ctx.newPage(), errors = [];
    page.on("pageerror", (e) => { if (/glorp/i.test(e.stack || "")) errors.push(String(e)); });
    page.setDefaultTimeout(8000);
    let chat = null, at = Date.now() - 3600000;
    await page.routeWebSocket(/^wss:/, (ws) => { ws.onMessage(() => {}); if (/\/\/chat\./.test(ws.url())) { chat = ws; ws.send('NAMES {"connectioncount":1,"users":[]}'); } });
    await ctx.route(/player\.(kick|twitch|angelthump)|youtube\.com\/embed|pls\.destiny|google|cloudflareinsights/, (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<body style='background:#036'>" }));
    await page.addInitScript({ content: only + GM(local || {}) + "}" });
    await page.addInitScript({ content: only + card + "\n" + script + "\n}" });
    await page.goto("https://www.destiny.gg" + url, { waitUntil: "domcontentloaded" });
    // Playwright's Firefox doesn't run init scripts in bigscreen's chat frame: put in by hand there.
    if (process.env.BROWSER === "firefox" && /bigscreen/.test(url)) {
      await page.waitForFunction(() => { const x = document.querySelector("#chat-wrap iframe"); return x && x.contentDocument && x.contentDocument.querySelectorAll("#chat-tools-wrap .chat-tools-group").length > 1; }, null, { timeout: 20000 });
      const x = page.frames().find((y) => /\/embed\/chat/.test(y.url()));
      if (await x.evaluate(() => typeof GM === "undefined")) await x.evaluate((code) => { (0, eval)(code); }, GM(local || {}) + card + "\n" + script);
    }
    let f = null;
    for (let i = 0; i < 80 && !f; i++) {
      for (const x of page.frames()) if (/\/embed\/chat/.test(x.url()) && await x.$("#chat-glorp-btn").catch(() => null)) f = x;
      if (!f) await page.waitForTimeout(250);
    }
    assert(f, "Glorp is in chat");
    if (/bigscreen/.test(url)) await page.waitForSelector("#glorp-chat-at", { state: "attached", timeout: 20000 });
    for (let i = 0; i < 40 && !chat; i++) await page.waitForTimeout(250);
    for (let i = 0; i < 30; i++) chat.send("MSG " + JSON.stringify({ id: i % 3 + 2, nick: ["Alpha", "LongerNickname", "Bob"][i % 3], features: [], createdDate: "2020-01-01T00:00:00Z", timestamp: ++at, data: "a message of some length, number " + i, watching: null }));
    await page.waitForTimeout(700);
    const wait = () => page.waitForTimeout(400);
    return { page, f, errors, wait, close: () => ctx.close(),
      click: async (id) => { await f.evaluate((i) => document.getElementById(i).click(), id); await wait(); },
      cinema: async () => { await page.click("#theater-mode"); await wait(); },
      size: async (a, b) => { await page.setViewportSize({ width: a, height: b }); await wait(); },
      shot: async (n) => { if (shots) await page.screenshot({ path: path.join(shots, n + ".png") }); },
      at: () => page.evaluate(() => {
        const q = (i) => { const r = document.getElementById(i).getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), b: Math.round(r.bottom), r: Math.round(r.right) }; };
        const s = document.getElementById("glorp-finder-stage");
        return { place: document.documentElement.getAttribute("data-glorp-chat"), stream: q("embed"), chat: q("chat-panel"), page: document.documentElement.scrollHeight, wide: document.documentElement.scrollWidth,
          stage: s && s.style.display !== "none" ? q("glorp-finder-stage") : null };
      }) };
  }
  async function test(name, f) {
    try { await f(); console.log("ok   " + name); } catch (e) { failed++; console.log("FAIL " + name + "\n     " + String(e.message).split("\n").slice(0, 5).join("\n     ")); }
  }
  const under = (p) => p.place === "under" && p.chat.y >= p.stream.b - 1 && p.chat.w > p.stream.x;
  const ratio = (s) => assert(Math.abs(s.w / s.h - 16 / 9) < 0.03, "the player is 16:9: " + s.w + "x" + s.h);

  const jobs = [
    async () => {
      const c = await open("/bigscreen", 960, 950);
      await test("left alone: as the site has it, both ways", async () => {
        let p = await c.at();
        assert.strictEqual(p.place, "beside"); assert.strictEqual(p.chat.w, 380); assert.strictEqual(p.chat.x, 580);
        await c.size(960, 1000); p = await c.at();
        assert(under(p)); assert.strictEqual(p.stream.w, 960); assert.strictEqual(p.chat.h, 336);
        await c.size(960, 950);
      });
      await test("the button: under, no page scroll; cinema; back beside", async () => {
        await c.page.click("#glorp-chat-at"); await c.wait();
        let p = await c.at(); await c.shot("under-960x950");
        assert(under(p), JSON.stringify(p)); ratio(p.stream);
        assert(p.page <= 950 && p.chat.b <= 950, "all in view: " + JSON.stringify(p));
        await c.cinema(); p = await c.at(); await c.shot("under-960x950-cinema");
        assert(under(p), JSON.stringify(p)); assert.strictEqual(p.stream.w, 960); assert.strictEqual(p.stream.y, 0); assert(p.page <= 950); ratio(p.stream);
      });
      await test("the line: drags the stream smaller, kept over a resize, put back", async () => {
        const a = await c.at();
        await c.page.mouse.move(300, a.chat.y); await c.page.mouse.down(); await c.page.mouse.move(300, a.chat.y - 100, { steps: 5 }); await c.page.mouse.move(300, a.chat.y - 200, { steps: 5 }); await c.page.mouse.up(); await c.wait();
        let p = await c.at(); await c.shot("under-dragged");
        assert(Math.abs(p.stream.h - (a.stream.h - 200)) < 4, a.stream.h + " to " + p.stream.h); ratio(p.stream);
        assert(Math.abs(p.stream.x - (960 - p.stream.r)) < 3, "in the middle"); assert(p.chat.b <= 950 && p.page <= 950);
        await c.size(960, 760); let q = await c.at();
        assert(Math.abs(q.stream.h / 760 - p.stream.h / 950) < 0.02, "the same share"); await c.size(960, 950);
        await c.page.mouse.dblclick(300, (await c.at()).chat.y); await c.wait();
        assert.strictEqual((await c.at()).stream.w, 960);
      });
      await test("Mentions over the stream, chat in view", async () => {
        await c.click("chat-glorp-mentions-btn"); const p = await c.at(); await c.shot("under-mentions");
        assert(p.stage && p.stage.b <= p.chat.y && p.stage.h > 400, JSON.stringify(p.stage));
        await c.page.mouse.move(300, p.chat.y); await c.page.mouse.down(); await c.page.mouse.move(300, p.chat.y - 120, { steps: 5 }); await c.page.mouse.up(); await c.wait();
        const q = await c.at(); assert(q.stage.b <= q.chat.y, "it follows the line: " + JSON.stringify(q));
        await c.page.click("#glorp-chat-at"); await c.wait(); const s = await c.at(); await c.shot("beside-again");
        assert.strictEqual(s.place, "beside"); assert(s.stage.r <= s.chat.x && s.chat.w === 380 && s.chat.h === 950, JSON.stringify(s));
      });
      await test("no errors (half a 1080p screen)", async () => assert.deepStrictEqual(c.errors, []));
      await c.close();
    },
    async () => {
      const c = await open("/bigscreen", 1280, 1310, { chatAt: "beside" });
      await test("beside in a tall window: chat's width, its edge, Swap", async () => {
        let p = await c.at(); await c.shot("beside-1280x1310");
        assert.strictEqual(p.place, "beside"); assert.deepStrictEqual([p.chat.x, p.chat.w, p.chat.h], [900, 380, 1310]); ratio(p.stream); assert(p.stream.r <= 900 && p.stream.w > 700, JSON.stringify(p.stream));
        await c.page.mouse.move(902, 600); await c.page.mouse.down(); await c.page.mouse.move(802, 600, { steps: 6 }); await c.page.mouse.up(); await c.wait();
        p = await c.at(); assert(Math.abs(p.chat.w - 480) < 8, "sized by its edge: " + p.chat.w);
        await c.page.click("#swap"); await c.wait(); assert.strictEqual((await c.at()).chat.x, 0); await c.page.click("#swap"); await c.wait();
        await c.cinema(); p = await c.at(); await c.shot("beside-1280x1310-cinema"); ratio(p.stream); assert(Math.abs(p.stream.w - p.chat.x) < 3, JSON.stringify(p));
      });
      await test("chat over the stream works there, floating too", async () => {
        await c.page.click("#glorp-overlay"); await c.wait(); let p = await c.at(); assert.strictEqual(p.stream.w, 1280);
        await c.page.hover("#chat-panel"); await c.page.click("#glorp-chat-float"); await c.wait(); p = await c.at(); assert.strictEqual(p.chat.w, 340);
        await c.page.hover("#chat-panel"); await c.page.click("#glorp-overlay"); await c.wait();
      });
      await test("a very narrow window: under all the same, no button", async () => {
        await c.size(600, 900); assert(under(await c.at())); assert(!(await c.page.isVisible("#glorp-chat-at")));
      });
      await test("no errors (half a 1440p screen)", async () => assert.deepStrictEqual(c.errors, []));
      await c.close();
    },
    async () => {
      const c = await open("/bigscreen", 1920, 950, { chatAt: "auto" });
      await test("Auto: beside when wide, under at half a screen, no flipping about the middle", async () => {
        assert.strictEqual((await c.at()).place, "beside");
        await c.size(960, 950); assert(under(await c.at()));
        await c.size(960, 1000); assert(under(await c.at()));
        await c.size(1280, 900); assert.strictEqual((await c.at()).place, "under", "near the middle it stays");
        await c.size(1920, 950); assert.strictEqual((await c.at()).place, "beside");
        await c.size(1280, 900); assert.strictEqual((await c.at()).place, "beside", "and the other way");
      });
      await test("Auto leaves chat over the stream alone", async () => {
        await c.cinema(); await c.page.click("#glorp-overlay"); await c.wait(); await c.size(960, 950);
        const p = await c.at(); assert.strictEqual(p.place, "beside"); assert.strictEqual(p.stream.w, 960);
      });
      await test("a low half screen outside cinema mode: the stream is bigger under than beside, no page scroll", async () => {
        await c.page.hover("#chat-panel"); await c.page.click("#theater-mode"); await c.wait(); await c.size(895, 790);
        const p = await c.at(); await c.shot("under-895x790");
        assert(under(p), JSON.stringify(p)); ratio(p.stream); assert(p.stream.w > 560 && p.page <= 790, JSON.stringify(p));
      });
      await test("the settings say where chat goes", async () => {
        await c.click("chat-glorp-btn"); await c.page.fill("#glorp-settings-search", "where chat goes"); await c.wait(); await c.shot("setting");
        await c.page.selectOption("#glorp-chat-at-pick", "under"); await c.wait(); assert(under(await c.at()));
      });
      await test("no errors (Auto)", async () => assert.deepStrictEqual(c.errors, []));
      await c.close();
    },
    async () => {
      const c = await open("/bigscreen#kick/destiny", 895, 790, { chatAt: "under" });
      await test("an embed with a long title and all its buttons: one low row, the stream keeps its size", async () => {
        await c.page.evaluate(() => { document.getElementById("control-title").textContent = "A LONG TITLE THAT WOULD TAKE THREE LINES OR MORE IN A WINDOW AS SMALL AS THIS ONE IS, AND THEN SOME"; });
        await c.wait(); const p = await c.at(); await c.shot("under-embed-895x790");
        assert(under(p) && p.stream.w > 560 && p.page <= 790 && p.wide <= 895, JSON.stringify(p)); ratio(p.stream);
      });
      await test("the same in a window taller than wide, where the site stacks by itself: header, whole stream and chat in view", async () => {
        await c.size(895, 998); const p = await c.at(); await c.shot("under-embed-895x998");
        assert(under(p) && p.stream.w >= 890 && p.stream.y > 50 && p.page <= 998 && p.chat.b <= 998, JSON.stringify(p)); ratio(p.stream);
        await c.size(600, 900); assert(!(await c.page.evaluate(() => document.getElementById("bigscreen-layout").classList.contains("glorp-under"))), "very narrow: the site's own");
      });
      await test("no errors (embed)", async () => assert.deepStrictEqual(c.errors, []));
      await c.close();
    },
    async () => {
      for (const [w, h] of [[320, 600], [420, 380], [900, 700]]) {
        const c = await open("/embed/chat", w, h);
        await test("popped out " + w + "x" + h + ": windows as wide as chat, tabs on one line", async () => {
          for (const [btn, id] of [["chat-glorp-mentions-btn", "glorp-mentions"], ["chat-glorp-links-btn", "glorp-links"], ["chat-glorp-schedule-btn", "glorp-schedule"]]) {
            await c.click(btn);
            const r = await c.f.evaluate((i) => {
              const p = document.getElementById(i), b = p.getBoundingClientRect(), t = p.querySelector(".toolbar .glorp-tabs"), on = t.querySelector("[aria-selected=true]").getBoundingClientRect(), tr = t.getBoundingClientRect(), x = p.querySelector(".chat-menu-close").getBoundingClientRect();
              return { w: Math.round(b.width), rows: new Set(Array.from(t.children, (n) => Math.round(n.getBoundingClientRect().top))).size, seen: on.left >= tr.left - 1 && on.right <= tr.right + 1.5, close: x.right <= b.right, at: [on.left, on.right, tr.left, tr.right, t.scrollLeft, t.scrollWidth] };
            }, id);
            await c.shot("pop-" + w + "-" + id);
            assert.deepStrictEqual([r.w, r.rows, r.seen, r.close], [w, 1, true, true], id + " " + JSON.stringify(r));
          }
        });
        await test("no errors (popped out " + w + ")", async () => assert.deepStrictEqual(c.errors, []));
        await c.close();
      }
    },
  ];
  await Promise.all(jobs.map((j) => j().catch((e) => { failed++; console.log("FAIL " + String(e.message).slice(0, 300)); })));
  await browser.close();
  if (failed) { console.log(failed + " failed"); process.exit(1); }
  console.log("all passed");
})();
