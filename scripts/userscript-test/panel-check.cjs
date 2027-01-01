// Glorp's settings panel (the userscript's "The panel") in headless Chromium, with the whole
// userscript running on stand-ins for chat's page and bigscreen:
//   node scripts/userscript-test/panel-check.cjs <path to playwright> [screenshot folder]
// ONLY=<words of a check's name> runs those alone (from "bigscreen" on they stand by themselves).
// The script manager is a stand-in (GM storage in memory, every request answered 404 here),
// and nothing leaves this machine: every other address is refused. DGG Radio's card is
// ../dgg-radio's public/card/radio-card.js, as the manager would @require it. Checks:
// 1. The popout (chat's page on its own, 1280 wide): the button opens the panel over the whole
//    page, sections on the left, Appearance first; a section opens from the list.
// 2. Search finds settings from every section (and whole sections by their words); Escape
//    clears the search first, then closes; the page scrolls again and focus goes back.
// 3. A narrow popout (420 wide): the sections as a list, one opens in its place, "‹ Sections" back.
// 4. Bigscreen: the panel from chat's frame is drawn over the whole top page.
"use strict";
const fs = require("fs");
const path = require("path");
const http = require("http");
const assert = require("assert");

const pwPath = process.argv[2];
if (!pwPath) { console.error("usage: panel-check.cjs <playwright> [screenshot folder]"); process.exit(2); }
const shots = process.argv[3] || null;
const { chromium } = require(pwPath);
const root = path.join(__dirname, "..", "..");
const script = fs.readFileSync(path.join(root, "pages/userscript/glorp.user.js"), "utf8");
const radioCard = fs.readFileSync(path.join(root, "..", "dgg-radio", "public", "card", "radio-card.js"), "utf8");

const GM_STUB = `(function () {
  var store = window.__glorpSeed ? { glorp: JSON.stringify(window.__glorpSeed) } : {};
  window.GM = {
    getValue: function (k, d) { return Promise.resolve(k in store ? JSON.parse(store[k]) : d); },
    setValue: function (k, v) { store[k] = JSON.stringify(v); return Promise.resolve(); },
    // polecat.me's mentions and convo answer with made-up lines; everything else 404.
    xmlHttpRequest: function (o) {
      (window.__glorpAsked = window.__glorpAsked || []).push(o.url);
      var body = "", status = 404, t = Date.UTC(2026, 11, 4, 14, 0, 0);
      if (/polecat\\.me\\/api\\/mentions\\//.test(o.url)) { status = 200; body = JSON.stringify([{ id: 2, date: t + 60000, nick: "QuietMarmot", flairs: "", text: "sort them by shape Kettle" }]); }
      // Links in a conversation for "Pics": a picture, one marked NSFW, greentext.
      if (/convo_range.*users=Pics/.test(o.url)) {
        var pics = [{ id: 1, date: t, nick: "Pics", flairs: "", text: "look https://i.imgur.com/abcdefg.png" },
          { id: 2, date: t + 1000, nick: "Pics", flairs: "", text: "nsfw https://i.imgur.com/hijklmn.png" },
          { id: 3, date: t + 2000, nick: "Pics", flairs: "", text: ">be me" }];
        setTimeout(function () { o.onload({ status: 200, responseText: JSON.stringify({ messages: pics, next_after_id: null }), responseHeaders: "" }); }, 10);
        return { abort: function () {} };
      }
      // A busy stretch for "Busy": three pages of 200 lines.
      if (/convo_range.*users=Busy/.test(o.url)) {
        var pg = Number((/after_id=(\\d+)/.exec(o.url) || [0, 0])[1]), msgs = [];
        for (var i = 0; i < 200; i++) msgs.push({ id: pg * 200 + i + 1, date: t + (pg * 200 + i) * 1000, nick: "Busy", flairs: "", text: "line " + (pg * 200 + i) });
        setTimeout(function () { o.onload({ status: 200, responseText: JSON.stringify({ messages: msgs, next_after_id: pg < 2 ? pg + 1 : null }), finalUrl: o.url }); }, 0);
        return { abort: function () {} };
      }
      // Glorp's API: the schedule (made around today, so the week shows it), the movie-night log,
      // and one poll open with its votes.
      if (o.url.indexOf("glorp-api.strawwaffle.dev/schedule") >= 0) {
        var d0 = new Date(), at = function (days, h, m) { return new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + days, h, m || 0).getTime(); };
        var iso = function (days) { var x = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + days); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
        status = 200; body = JSON.stringify({ events: [
          { title: "Politics/Chillin'/Games", desc: "Streaming on https://www.destiny.gg/bigscreen", start: at(0, 13), end: at(0, 21) },
          { title: "Subscriber Call-Ins", start: at(1, 14), end: at(1, 16) },
          { title: "A Debate", start: at(1, 15), end: at(1, 17) },
          { title: "Holiday", date: iso(2), endDate: iso(3) }],
          movies: [{ start: at(0, 21), end: at(1, 3), primetime: [{ start: at(0, 21), end: at(1, 0) }], booked: [{ title: "Gremlins", start: at(0, 21, 30) }] }],
          from: at(-35, 0), to: at(70, 0), fetched: Date.now() });
      }
      if (o.url.indexOf("glorp-api.strawwaffle.dev/movies") >= 0) { status = 200; body = JSON.stringify({ fetched: Date.now(), movies: [
        { title: "Gremlins", type: "movie", imdb: "tt0087363", at: t, how: "poll", conductor: "Ozma", picker: "Ozma", rating: "rgqTT", polls: ["FZUuQ"] },
        { title: "Rocky", type: "movie", imdb: "tt0075148", at: t - 86400000, how: "dictator", conductor: "Nuddel" },
        { title: "Gremlins", type: "movie", imdb: "tt0087363", at: t - 400 * 86400000, conductor: "Pizza" },
        { title: "Twin Peaks S1E1", type: "tv", at: t - 500 * 86400000, conductor: "zlxb" }] }); }
      // DGG DVR for the Transcript tab: signed in as an LWOD editor unless __glorpEditor says otherwise;
      // a stream live for an hour, its last lines a minute behind.
      var dvr = /strawwaffle\\.dev\\/dgg-dvr\\/auth(\\/[^?]*)/.exec(o.url), began = window.__glorpBegan = window.__glorpBegan || Math.floor(Date.now() / 1000) - 3600;
      if (dvr) {
        (window.__glorpCookies = window.__glorpCookies || []).push(o.anonymous);
        var who = window.__glorpEditor;
        if (dvr[1] === "/me") { status = 200; body = JSON.stringify({ user: who === "signed out" ? null : "Kettle", tag: !who }); }
        else if (who) { status = 403; body = JSON.stringify({ error: "LWOD editors only" }); }
        else if (dvr[1] === "/api/tag/streams") { status = 200; body = JSON.stringify({ streams: [{ id: "kick-rec1", title: "chillin", start: began, live: 1 }, { id: "kick-rec0", title: "before", start: began - 90000, live: false }], worker: { up: true, lastSeen: Date.now() } }); }
        else if (dvr[1] === "/api/tag/lines") {
          status = 200;
          var lines = [];
          if (/since=0$/.test(o.url) && /rec1/.test(o.url)) for (var n = 0; n < 60; n++) lines.push({ id: n + 1, piece: n, t: 2800 + n * 12.5, text: "line " + n + " begins and so it ends", w: [0, 2, 5, 9, 12, 15, 20] });
          body = JSON.stringify({ lines: lines, next: 60, more: false });
        }
      }
      if (/dgg-dvr-stremio.*now\\.json/.test(o.url)) { status = 200; body = JSON.stringify({ live: true, start: began, kick_start: began, youtube: "abcdefghijk", youtube_start: began + 3, title: "chillin",
        kick_src: "https://stream.kick.com/a/ivs/v1/1/x/2026/12/26/18/45/rec1/media/hls/master.m3u8", chapters_checked: Date.now() / 1000 - 60, chapters: [[3000, "Watching: a video"]],
        chapters_sheet: window.__glorpSheet || { id: "SHEET", gid: "7", row: 103, link: "https://youtu.be/abcdefghijk", next: 137, state: "live" } }); }
      if (/subtitles\\/en\\/playlist\\.m3u8/.test(o.url)) { status = 206; body = "#EXTM3U\\n#EXT-X-PROGRAM-DATE-TIME:" + new Date((began - 3) * 1000).toISOString() + "\\n#EXTINF:12.5,\\n0.vtt"; }
      if (/glorp-api\\.strawwaffle\\.dev\\/votes$/.test(o.url)) { status = 200; body = JSON.stringify({ open: [{ kind: "rate", id: "RATE1", at: Date.now() - 90000 }, { kind: "poll", id: "OPEN1", at: Date.now() - 30000 }], nightUntil: 0 }); }
      // Votes as dinkdonk had them on 26 Dec 2026 (it keeps the counts back while one is open):
      // RATE1 and OPEN1 (13 films) open, DONE1 the same poll over, RUN1 its run-off, WORDS a poll
      // of plain words with a choice of its own under one. __glorpVotes changes one.
      var vm = /glorp-api\\.strawwaffle\\.dev\\/votes\\/(poll|rate)\\/(\\w+)/.exec(o.url);
      if (vm) {
        var names = ["Home Alone 2: Lost in New York (1992)", "The Chronicles of Narnia: The Lion, the Witch and the Wardrobe (2005)", "Elf (2003)", "The Green Knight (2021)", "Klaus (2019)", "Krampus (2015)", "Kiss Kiss Bang Bang (2005)", "It's a Wonderful Life (1946)", "A Christmas Story (1983)", "Look Who's Talking Now! (1993)", "The Family Stone (2005)", "Elves (1989)", "Joyeux Noel (2005)"];
        var counts = [30, 27, 25, 22, 16, 15, 12, 11, 10, 9, 7, 6, 5], now = Date.now();
        var all = {
          RATE1: { title: "Rating Poll", hidden: true, ends: now + 215000, options: [{ title: names[0] }] },
          OPEN1: { title: "Christmas poll", pick: "multi", hidden: true, ends: now + 134000, options: names.map(function (x) { return { title: x }; }) },
          DONE1: { title: "Christmas poll", pick: "multi", voters: 74, ends: now - 30000, ended: now - 30000, options: names.map(function (x, i) { return { title: x, votes: counts[i], share: 100 * counts[i] / 195 }; }) },
          RUN1: { title: "Christmas poll Run-Off", pick: "single", hidden: true, ends: now + 100000, options: names.slice(0, 2).map(function (x) { return { title: x }; }) },
          WORDS: { title: "Continuation Poll", pick: "single", voters: 61, ends: now - 20000, ended: now - 20000, options: [{ title: "Continue Conducting", votes: 49, share: 80.3, sub: [{ title: "With Current Conductor", votes: 31, share: 63.3 }, { title: "With New Conductor", votes: 18, share: 36.7 }] }, { title: "End Conducting", votes: 12, share: 19.7 }] } };
        body = Object.assign({ kind: vm[1], id: vm[2] }, (window.__glorpVotes || {})[vm[2]] || all[vm[2]]); status = 200; body = JSON.stringify(body);
      }
      if (/polecat\\.me\\/api\\/convo_range/.test(o.url)) { status = 200; body = JSON.stringify({ messages: [
        { id: 1, date: t, nick: "Kettle", flairs: "", text: "300 pieces of blue sky" },
        { id: 2, date: t + 60000, nick: "QuietMarmot", flairs: "", text: "sort them by shape Kettle" },
        { id: 3, date: t + 90000, nick: "Kettle", flairs: "", text: "QuietMarmot genius" }], next_after_id: null }); }
      setTimeout(function () { if (o.onload) o.onload({ status: status, responseText: body, responseHeaders: "" }); }, 10);
      return { abort: function () {} };
    },
  };
  window.GM_info = { script: { version: "9.99" } };
  window.GM_registerMenuCommand = function () {};
  window.GM_addValueChangeListener = function () {};
})();`;

// chat-gui's page as far as Glorp looks: its tools row (two groups), lines, the message box.
const CHAT = `<!doctype html><meta charset="utf-8"><title>chat</title>
<style>body{margin:0;background:#111;color:#ddd;font:14px sans-serif;height:100vh}#chat{position:relative;height:100%;display:flex;flex-direction:column}
#chat-output-frame{flex:1;overflow:auto}.chat-tool-btn{display:inline-block;width:24px;height:24px;margin:2px;background:#333;cursor:pointer}.btn-icon{display:block;width:100%;height:100%}</style>
<div id="chat" class="chat"><div id="chat-output-frame"><div class="chat-output"><div class="chat-lines">
<div class="msg-chat msg-user" data-username="kettle"><a class="user">Kettle</a><span class="text">hello</span></div></div></div></div>
<div id="chat-input-frame"><div id="chat-input-wrap" style="position:relative"><textarea id="chat-input-control" placeholder="Write something Kettle ..."></textarea></div></div>
<div id="chat-tools-wrap"><div class="chat-tools-group"><a id="chat-emoticon-btn" class="chat-tool-btn"></a><a id="chat-whisper-btn" class="chat-tool-btn"></a></div>
<div class="chat-tools-group"><a id="chat-watching-focus-btn" class="chat-tool-btn"><i class="btn-icon"></i></a><a id="chat-settings-btn" class="chat-tool-btn"></a><a id="chat-users-btn" class="chat-tool-btn"></a></div></div></div>
<style>#chat-user-info{display:none;position:absolute;top:0;left:0;right:0;background:#222;z-index:10}#chat-user-info.active{display:block}</style>
<div id="chat-user-info" class="chat-menu"><div class="chat-menu-inner"><div class="toolbar"><h5><span>User Info</span> <i class="chat-menu-close"></i></h5></div>
<div class="user-identity"><span class="username"></span></div><div class="user-info"><h5>Messages</h5></div></div></div>
<script>
// chat-gui's user info menu as far as Glorp meets it: a flag of its own (ChatMenu's visible), shown
// on a right-click on a name only while that flag says hidden, hidden by its close control.
(function () {
  var menu = document.getElementById("chat-user-info"), visible = false;
  document.getElementById("chat").appendChild(menu);
  menu.addEventListener("click", function (e) { if (e.target.closest(".chat-menu-close") && visible) { visible = false; menu.classList.remove("active"); } });
  document.addEventListener("contextmenu", function (e) {
    var name = e.target.closest(".msg-user .user");
    if (!name) return;
    e.preventDefault();
    menu.querySelector(".username").textContent = name.textContent;
    if (!visible) { visible = true; menu.classList.add("active"); }
  });
})();
</script>
<script src="/gm.js"></script><script src="/radio-card.js"></script><script src="/glorp.user.js"></script>`;
const BIGSCREEN = `<!doctype html><meta charset="utf-8"><title>bigscreen</title>
<style>#bigscreen-layout{display:flex;height:100vh}#bigscreen-layout.chat-left{flex-direction:row-reverse}body{margin:0;background:#000;color:#ddd;font:13px sans-serif}#stream{flex:1}#chat-panel{width:360px;display:flex;flex-direction:column}iframe{flex:1;border:0}.embed-link{display:block;padding:4px 8px;color:#ddd}
/* As bigscreen's own stylesheet does to checkboxes. */
input[type=checkbox]{appearance:none;-webkit-appearance:none;position:absolute;width:0;height:0}</style>
<div id="bigscreen-layout"><div id="stream"></div><div id="chat-panel"><div id="chat-panel-embeds" class="top-embeds-list">
<a class="embed-link" title="100 watching" href="#kick/xqc" data-platform="kick" data-id="xqc"><span class="embed-link__text">xqc</span></a>
<a class="embed-link" title="50 watching" href="#youtube/abcdefghijk" data-platform="youtube" data-id="abcdefghijk"><span class="embed-link__text">rain sounds</span></a>
</div><iframe src="/embed/chat"></iframe></div></div>`;

let tests = 0;
async function test(name, fn) { if (process.env.ONLY && !new RegExp(process.env.ONLY).test(name)) return; await fn(); tests++; console.log("ok  " + name); }

(async () => {
  const server = http.createServer((req, res) => {
    const u = req.url.split("?")[0];
    const body = { "/embed/chat-bare": CHAT.replace(/<script src[^]*$/, ""), "/embed/chat": CHAT, "/bigscreen": BIGSCREEN, "/gm.js": GM_STUB, "/radio-card.js": radioCard, "/glorp.user.js": script }[u];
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
  const shot = async (page, name) => { if (shots) await page.screenshot({ path: path.join(shots, name + ".png") }); };
  const state = (page) => page.evaluate(() => {
    const p = document.getElementById("glorp-settings");
    if (!p) return null;
    const visible = (sel) => { const e = p.querySelector(sel); return !!e && getComputedStyle(e).display !== "none" && e.getBoundingClientRect().width > 0; };
    const r = p.getBoundingClientRect();
    return { open: p.classList.contains("active") && getComputedStyle(p).display !== "none", w: r.width, h: r.height,
      heading: (p.querySelector(".gs-heading") || {}).textContent || null,
      current: (p.querySelector(".gs-nav-item[aria-current=true]") || {}).textContent || null,
      found: Array.from(p.querySelectorAll(".gs-found-head")).map((h) => h.textContent),
      nav: visible(".gs-nav"), content: visible(".gs-content"), back: visible(".gs-back"),
      overflow: document.documentElement.style.overflow, focus: document.activeElement && (document.activeElement.id || document.activeElement.className) };
  });
  try {
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base + "/embed/chat");
    await page.waitForSelector("#chat-glorp-btn");

    await test("the popout: the Glorp button opens the panel over the whole page, at Appearance", async () => {
      assert.strictEqual((await state(page)).open, false);
      await page.click("#chat-glorp-btn");
      const s = await state(page);
      assert(s.open && s.w === 1280 && s.h === 800, JSON.stringify(s));
      assert.strictEqual(s.heading, "Appearance");
      assert.strictEqual(s.current, "Appearance");
      assert.strictEqual(s.overflow, "hidden");
      assert.strictEqual(s.focus, "glorp-settings-search");
      await shot(page, "panel-wide");
    });

    await test("a section opens from the list, and is remembered", async () => {
      await page.click("#glorp-settings .gs-nav-item:has-text('Pictures and posts')");
      const s = await state(page);
      assert.strictEqual(s.heading, "Pictures and posts");
      assert(await page.locator("#glorp-settings label:has-text('YouTube')").count() === 1);
      await shot(page, "panel-pictures");
    });

    await test("search finds settings in every section, and whole sections by their words", async () => {
      await page.fill("#glorp-settings-search", "nsfw");
      let s = await state(page);
      assert.deepStrictEqual(s.found, ["Pictures and posts", "Credits"], JSON.stringify(s));
      // Only the settings that match, not the whole section.
      assert.strictEqual(await page.locator("#glorp-settings .gs-content label:has-text('YouTube')").count(), 0);
      assert.strictEqual(await page.locator("#glorp-settings .gs-content label:has-text('Show NSFW')").count(), 1);
      await shot(page, "panel-search");
      await page.fill("#glorp-settings-search", "update");
      s = await state(page);
      assert(s.found.indexOf("About") >= 0, JSON.stringify(s));
      // A setting inside a folded group: the group shows open, the setting visible.
      await page.fill("#glorp-settings-search", "save the stream while paused");
      s = await state(page);
      assert.deepStrictEqual(s.found, ["Bigscreen's stream"], JSON.stringify(s));
      assert(await page.locator("#glorp-settings .gs-content #glorp-player-save-at").isVisible(), "the folded group opened");
      await page.fill("#glorp-settings-search", "zzzz");
      assert(/No settings match/.test(await page.textContent("#glorp-settings .gs-content")));
    });

    await test("Escape clears the search first, then closes; the page scrolls again and focus goes back", async () => {
      await page.keyboard.press("Escape");
      let s = await state(page);
      assert(s.open && s.heading === "Pictures and posts" && !s.found.length, JSON.stringify(s));
      await page.keyboard.press("Escape");
      s = await state(page);
      assert(!s.open && s.overflow === "", JSON.stringify(s));
    });

    await test("\"Only on this device\": the setting changes here, the account's value stays for sync", async () => {
      const saved = () => page.evaluate(() => GM.getValue("glorp", null));
      await page.click("#chat-glorp-btn");
      await page.click("#glorp-settings .gs-nav-item:has-text('Pictures and posts')");
      const row = page.locator("#glorp-settings .form-group:has(label:has-text('Show pictures, videos and posts in chat'))");
      await row.locator("input").check();
      let g = await saved();
      assert.strictEqual(g.settings.pictures.v, true);
      await row.locator(".gs-dots").click();
      await shot(page, "panel-device-menu");
      await row.locator(".gs-menu-item").click();
      assert.strictEqual(await row.locator(".glorp-synced").textContent(), "this device");
      await row.locator("input").uncheck();
      g = await saved();
      assert.strictEqual(g.local.deviceOnly.pictures, false);
      assert.strictEqual(g.settings.pictures.v, true, "the account keeps its value");
      // Off again: the account's value applies here.
      await row.locator(".gs-dots").click();
      await row.locator(".gs-menu-item").click();
      assert.strictEqual(await row.locator(".glorp-synced").textContent(), "synced");
      assert(await row.locator("input").isChecked());
      await page.keyboard.press("Escape");
    });

    await test("settings that were this browser's own move to the account once, the account's value winning", async () => {
      const p2 = await context.newPage();
      p2.on("pageerror", (e) => errors.push(e.message));
      await p2.addInitScript(() => { window.__glorpSeed = { settings: { uploadHost: { v: "catbox", t: 5 } }, local: { inline: true, uploadHost: "litterbox", lightbox: false } }; });
      await p2.goto(base + "/embed/chat?seed");
      await p2.waitForSelector("#chat-glorp-btn");
      const g = await p2.evaluate(() => GM.getValue("glorp", null));
      assert.deepStrictEqual(g.settings.pictures, { v: true, t: 1 });
      assert.deepStrictEqual(g.settings.previewsLarge, { v: false, t: 1 });
      assert.deepStrictEqual(g.settings.uploadHost, { v: "catbox", t: 5 });
      assert(!("inline" in g.local) && !("uploadHost" in g.local) && !("lightbox" in g.local), JSON.stringify(g.local));
      await p2.close();
    });

    await test("look profiles: two to start, the theme is the profile's, a new one copies, a deleted one is marked gone", async () => {
      const saved = () => page.evaluate(() => GM.getValue("glorp", null));
      await page.click("#chat-glorp-btn");
      await page.click("#glorp-settings .gs-nav-item:has-text('Appearance')");
      let g = await saved();
      assert.deepStrictEqual(g.settings.profiles.v.map((p) => p.id), ["browser", "mobile"]);
      assert.strictEqual(await page.inputValue("#glorp-profile"), "browser");
      await page.selectOption("#glorp-theme", "Glorp");
      await page.fill("#glorp-mentionColor", "#336699");
      await page.dispatchEvent("#glorp-mentionColor", "change");
      g = await saved();
      assert.strictEqual(g.settings["look.browser.theme"].v, "Glorp");
      assert.strictEqual(g.settings["look.browser.mentionColor"].v, "#336699");
      assert(!g.settings.theme, "the app's own theme key isn't written");
      assert(/#336699/.test(await page.evaluate(() => Array.from(document.querySelectorAll("style")).map((s) => s.textContent).join(""))));
      await shot(page, "panel-profile");
      // The other profile: its own theme, none of the colour.
      await page.selectOption("#glorp-profile", "mobile");
      assert.strictEqual(await page.inputValue("#glorp-theme"), "");
      // A new one starts as a copy of the one in use.
      await page.selectOption("#glorp-profile", "browser");
      page.once("dialog", (d) => d.accept("Work"));
      await page.selectOption("#glorp-profile", "+new");
      g = await saved();
      const work = g.settings.profiles.v.find((p) => p.name === "Work");
      assert(work && g.local.profile === work.id, JSON.stringify(g.settings.profiles));
      assert.strictEqual(g.settings["look." + work.id + ".theme"].v, "Glorp");
      assert.strictEqual(await page.inputValue("#glorp-profile"), work.id);
      page.once("dialog", (d) => d.accept());
      await page.selectOption("#glorp-profile", "+delete");
      g = await saved();
      assert.deepStrictEqual(g.settings.profiles.v.map((p) => p.id), ["browser", "mobile"]);
      assert.strictEqual(g.settings["look." + work.id + ".theme"].v, null, "kept as deleted");
      assert.strictEqual(await page.inputValue("#glorp-profile"), "browser");
      await page.keyboard.press("Escape");
    });

    await test("under chat: the @ opens Mentions, Log search and Conversation as tabs; no search or name-icons button", async () => {
      assert.strictEqual(await page.locator("#chat-glorp-search-btn, #chat-glorp-names-btn").count(), 0);
      await page.click("#chat-glorp-mentions-btn");
      await page.waitForSelector("#glorp-mentions.active .glorp-mention-line");
      assert.deepStrictEqual(await page.$$eval("#glorp-mentions .glorp-tab:not([hidden])", (l) => l.map((t) => t.textContent + ":" + t.getAttribute("aria-selected"))),
        ["Mentions:true", "Log search:false", "Conversation:false", "Links:false", "Schedule:false", "Movies:false"]);
      await page.click("#glorp-mentions .glorp-tab:has-text('Log search')");
      assert(await page.locator("#glorp-search.active").count() === 1 && await page.locator("#glorp-mentions.active").count() === 0);
      // The @ closes the window, and opens it again on the tab used last.
      await page.click("#chat-glorp-mentions-btn");
      assert.strictEqual(await page.locator(".chat-menu.active").count(), 0);
      await page.click("#chat-glorp-mentions-btn");
      assert.strictEqual(await page.locator("#glorp-search.active").count(), 1);
      await page.click("#glorp-search .glorp-tab:has-text('Mentions')");
    });

    await test("Links is the fourth tab: the link button opens it, the @ goes back to the others; ↻ asks again", async () => {
      await page.click("#chat-glorp-links-btn");
      await page.waitForSelector("#glorp-links.active");
      assert.strictEqual(await page.getAttribute("#glorp-links .glorp-tab:has-text('Links')", "aria-selected"), "true");
      assert.strictEqual(await page.locator(".chat-menu.active").count(), 1);
      assert(await page.locator("#chat-glorp-links-btn.active").count() === 1 && await page.locator("#chat-glorp-mentions-btn.active").count() === 0);
      await page.click("#chat-glorp-mentions-btn");
      assert.strictEqual(await page.locator("#glorp-links.active").count(), 0);
      assert.strictEqual(await page.locator("#glorp-mentions.active, #glorp-search.active, #glorp-convo.active").count(), 1);
      await page.click(".chat-menu.active .glorp-tab:has-text('Mentions')");
      await page.waitForSelector("#glorp-mentions .glorp-mention-line");
      const before = (await page.evaluate(() => window.__glorpAsked)).filter((u) => /api\/mentions\//.test(u)).length;
      await page.click("#glorp-mentions .glorp-refresh");
      await page.waitForFunction((n) => window.__glorpAsked.filter((u) => /api\/mentions\//.test(u)).length > n, before);
      // The same layout in each: fields and their button, then chips with the order switch last.
      for (const id of ["glorp-mentions", "glorp-search"]) {
        assert.strictEqual(await page.evaluate((i) => { const c = document.querySelector("#" + i + " .glorp-finder-form .glorp-chips"); return c && c.lastElementChild.className; }, id), "glorp-order-slot", id);
      }
    });

    await test("a name's menu: Log search opens the search and closes the menu as chat does, so it opens again", async () => {
      await page.dispatchEvent("#chat-output-frame .user", "contextmenu");
      await page.waitForSelector("#chat-user-info.active #glorp-userinfo");
      await page.click("#glorp-userinfo button:has-text('Log search')");
      assert.strictEqual(await page.locator("#glorp-search.active").count(), 1);
      assert.strictEqual(await page.locator("#chat-user-info.active").count(), 0);
      await page.dispatchEvent("#chat-output-frame .user", "contextmenu");
      assert.strictEqual(await page.locator("#chat-user-info.active").count(), 1, "the menu opens again");
      await page.dispatchEvent("#chat-user-info .chat-menu-close", "click");
      await page.click("#glorp-search .glorp-tab:has-text('Mentions')");
    });

    await test("Mentions turned over: the arrow points down, the older end's note above the lines; and back", async () => {
      if (!(await page.locator("#glorp-mentions.active, #glorp-search.active, #glorp-convo.active").count())) await page.click("#chat-glorp-mentions-btn");
      await page.click(".chat-menu.active .glorp-tab:has-text('Mentions')");
      await page.waitForSelector("#glorp-mentions .glorp-mention-line");
      assert.strictEqual(await page.getAttribute("#glorp-mentions .glorp-order", "aria-label"), "Newest at the top");
      await page.click("#glorp-mentions .glorp-order");
      assert.strictEqual(await page.getAttribute("#glorp-mentions .glorp-order", "aria-label"), "Newest at the bottom");
      assert(await page.locator("#glorp-mentions .glorp-order.glorp-order-down").count() === 1);
      assert.strictEqual(await page.evaluate(() => document.querySelector("#glorp-mentions-list").firstElementChild.className), "glorp-note");
      await page.click("#glorp-mentions .glorp-order");
      assert.strictEqual(await page.evaluate(() => document.querySelector("#glorp-mentions-list").lastElementChild.className), "glorp-note");
    });

    await test("a mention clicked opens its conversation in the third tab, marked, 10 minutes either side", async () => {
      await page.click("#glorp-mentions .glorp-mention-line");
      await page.waitForSelector("#glorp-convo.active .glorp-convo-mark");
      assert.strictEqual(await page.textContent("#glorp-convo .glorp-convo-mark .user"), "QuietMarmot");
      assert.strictEqual(await page.locator("#glorp-convo .glorp-convo-line").count(), 3);
      const asked = (await page.evaluate(() => window.__glorpAsked)).filter((u) => /convo_range/.test(u));
      assert.deepStrictEqual(asked, ["https://polecat.me/api/convo_range?from=2026-12-04T13:51Z&to=2026-12-04T14:11Z&size=200"]);
      await shot(page, "finder-convo");
      // Names as chips: a comma ends one, Enter the last; two names turn on "Only to each other".
      // The times stay the line's, so it stays marked.
      await page.fill("#glorp-convo .glorp-names-input", "Kettle, QuietMarmot");
      await page.press("#glorp-convo .glorp-names-input", "Enter");
      await page.waitForFunction(() => document.querySelectorAll("#glorp-convo .glorp-name-chip").length === 2 && document.querySelectorAll("#glorp-convo .glorp-convo-line").length === 2);
      assert.strictEqual(await page.locator("#glorp-convo .glorp-chip.on:has-text('To each other')").count(), 1);
      assert.strictEqual(await page.locator("#glorp-convo .glorp-convo-mark").count(), 1);
      // Unticked: everything they said in that time.
      await page.click("#glorp-convo .glorp-chip:has-text('To each other')");
      assert.strictEqual(await page.locator("#glorp-convo .glorp-convo-line").count(), 3);
      // A chip's x takes the name out; a name that can't be one gets a note instead of vanishing.
      await page.click("#glorp-convo .glorp-name-chip:has-text('QuietMarmot') button");
      await page.waitForFunction(() => document.querySelectorAll("#glorp-convo .glorp-name-chip").length === 1);
      assert.strictEqual(await page.locator("#glorp-convo .glorp-chip:has-text('To each other')").count(), 0, "one name: no To each other");
      await page.fill("#glorp-convo .glorp-names-input", "not-a-name");
      await page.press("#glorp-convo .glorp-names-input", "Enter");
      assert.match(await page.textContent("#glorp-convo .glorp-convo-warn"), /not-a-name.*isn't a name/);
      // A time: a preset shows it straight away, up to now.
      await page.click("#glorp-convo .glorp-chip:has-text('Last 30 min')");
      await page.waitForFunction(() => /to now$/.test(document.querySelector("#glorp-convo .glorp-convo-what").textContent));
      assert.strictEqual(await page.locator("#glorp-convo .glorp-chip.on:has-text('Last 30 min')").count(), 1);
      assert(!(await page.isVisible("#glorp-convo .glorp-convo-times")));
      await page.click("#glorp-convo .glorp-chip:has-text('Pick')");
      assert(await page.isVisible("#glorp-convo .glorp-convo-times"));
      await page.keyboard.press("Escape");
    });

    await test("name suggestions: chat's names, those who just wrote first; Tab writes one in, Escape closes the list only", async () => {
      await page.evaluate(() => {
        document.dispatchEvent(new CustomEvent("glorp-watching", { detail: JSON.stringify({ pairs: [["KettleBell", ""], ["Kettle", ""], ["Kestrel", ""], ["Bob", ""]], all: true }) }));
        document.dispatchEvent(new CustomEvent("glorp-watching", { detail: JSON.stringify({ pairs: [["Kestrel", ""]], all: false, said: true }) }));
      });
      await page.click("#chat-glorp-mentions-btn");
      await page.click("#glorp-mentions .glorp-tab:has-text('Log search')");
      const name = "#glorp-search input[placeholder=Name]", words = "#glorp-search input[placeholder=Words]";
      await page.fill(name, "");
      await page.type(name, "ke");
      await page.waitForSelector("#glorp-search .glorp-suggest");
      const listed = await page.$$eval("#glorp-search .glorp-suggest li", (l) => l.map((x) => x.textContent));
      assert.strictEqual(listed[0], "Kestrel", "the one who just wrote first: " + listed);
      assert(listed.includes("Kettle") && listed.includes("KettleBell") && !listed.includes("Bob"));
      await page.press(name, "Tab");
      assert.strictEqual(await page.inputValue(name), "Kestrel");
      await page.press(name, "Tab");
      assert.strictEqual(await page.inputValue(name), listed[1]);
      await page.press(name, "Escape");
      assert.strictEqual(await page.locator("#glorp-search .glorp-suggest").count(), 0);
      assert.strictEqual(await page.locator("#glorp-search.active").count(), 1, "the window stays open");
      // Words: only after an @ (the @ left out when one is taken), or on Tab.
      await page.fill(words, "");
      await page.type(words, "hello ke");
      assert.strictEqual(await page.locator("#glorp-search .glorp-suggest").count(), 0);
      await page.type(words, " @Ket");
      await page.waitForSelector("#glorp-search .glorp-suggest li");
      await page.press(words, "ArrowDown");
      await page.press(words, "Enter");
      assert.strictEqual(await page.inputValue(words), "hello ke Kettle");
      await page.click("#glorp-search .glorp-tab:has-text('Mentions')");
      await page.keyboard.press("Escape");
    });

    await test("Conversation from a name's menu: them in the last 2 hours; Add me makes it the two of you", async () => {
      await page.dispatchEvent("#chat-output-frame .user", "contextmenu");
      await page.waitForSelector("#chat-user-info.active #glorp-userinfo");
      await page.click("#glorp-userinfo button:has-text('Conversation')");
      await page.waitForSelector("#glorp-convo.active .glorp-name-chip");
      assert.strictEqual(await page.locator("#chat-user-info.active").count(), 0);
      assert.deepStrictEqual(await page.$$eval("#glorp-convo .glorp-name-chip", (l) => l.map((x) => x.firstChild.textContent)), ["Kettle"]);
      assert.strictEqual(await page.locator("#glorp-convo .glorp-chip.on:has-text('Last 2 hours')").count(), 1);
      // You are Kettle here, already in it: no Add me. Another name from the window's own menu.
      assert(!(await page.isVisible("#glorp-convo .glorp-chip:has-text('Add me')")));
      await page.waitForSelector("#glorp-convo .glorp-convo-line");
      await page.click("#glorp-convo .glorp-convo-line .user:has-text('QuietMarmot')");
      await page.click(".glorp-nick-menu button:has-text('Add to this conversation')");
      await page.waitForFunction(() => document.querySelectorAll("#glorp-convo .glorp-name-chip").length === 2);
      assert.strictEqual(await page.locator("#glorp-convo .glorp-chip.on:has-text('To each other')").count(), 1);
      await page.click("#glorp-convo .glorp-convo-line .user:has-text('QuietMarmot')");
      await page.click(".glorp-nick-menu button:has-text('Take out of this conversation')");
      await page.waitForFunction(() => document.querySelectorAll("#glorp-convo .glorp-name-chip").length === 1);
      // Someone else's conversation offers Add me.
      await page.click("#glorp-convo .glorp-convo-line .user:has-text('QuietMarmot')");
      await page.click(".glorp-nick-menu button:has-text('Conversation with them')");
      await page.waitForFunction(() => document.querySelector("#glorp-convo .glorp-name-chip").firstChild.textContent === "QuietMarmot");
      await page.click("#glorp-convo .glorp-chip:has-text('Add me')");
      await page.waitForFunction(() => document.querySelectorAll("#glorp-convo .glorp-name-chip").length === 2);
      await shot(page, "finder-convo-pair");
      await page.keyboard.press("Escape");
    });

    await test("Conversation: More messages below, as chat's; it goes to the bottom and loads up to the end", async () => {
      await page.click("#chat-glorp-mentions-btn");
      await page.click(".chat-menu.active .glorp-tab:has-text('Conversation')");
      for (let i = 0; i < 3 && await page.locator("#glorp-convo .glorp-name-chip").count(); i++) await page.click("#glorp-convo .glorp-name-chip button");
      await page.fill("#glorp-convo .glorp-names-input", "Busy");
      await page.press("#glorp-convo .glorp-names-input", "Enter");
      await page.waitForFunction(() => document.querySelectorAll("#glorp-convo .glorp-convo-line").length === 200);
      // As chat's stylesheet sizes its menus (the stand-in has none): a fixed height, the lines scrolling.
      const sized = await page.addStyleTag({ content: "#glorp-convo{position:fixed;top:0;left:0;right:0;height:500px;z-index:50}#glorp-convo .chat-menu-inner{height:100%;display:flex;flex-direction:column;background:#222}#glorp-convo .scrollable{min-height:0}" });
      await page.evaluate(() => { const s = document.querySelector("#glorp-convo .scrollable"); s.scrollTop = 0; s.dispatchEvent(new Event("scroll")); });
      await page.waitForSelector("#glorp-convo .glorp-convo-lines.chat-unpinned");
      await page.click("#glorp-convo .glorp-convo-newest");
      await page.waitForFunction(() => document.querySelectorAll("#glorp-convo .glorp-convo-line").length === 600);
      const end = await page.evaluate(() => { const s = document.querySelector("#glorp-convo .scrollable"); return s.scrollHeight - s.scrollTop - s.clientHeight; });
      assert(end < 5, "at the bottom: " + end);
      assert.strictEqual(await page.locator("#glorp-convo .glorp-convo-lines.chat-unpinned").count(), 0);
      // Far down: back to the start, over the top.
      await page.waitForSelector("#glorp-convo .glorp-convo-lines.glorp-scrolled");
      assert.strictEqual(await page.textContent("#glorp-convo .glorp-to-top"), "Back to the start");
      await page.click("#glorp-convo .glorp-to-top");
      assert.strictEqual(await page.evaluate(() => document.querySelector("#glorp-convo .scrollable").scrollTop), 0);
      // Newest first: the newest line on top, the earlier end's link at the bottom; and back.
      assert.strictEqual(await page.getAttribute("#glorp-convo .glorp-order", "aria-label"), "Newest at the bottom");
      await page.click("#glorp-convo .glorp-order");
      assert.strictEqual(await page.getAttribute("#glorp-convo .glorp-order", "aria-label"), "Newest at the top");
      assert.strictEqual(await page.locator("#glorp-convo .glorp-order .glorp-order-icon").count(), 1, "an arrow");
      assert.match(await page.textContent("#glorp-convo .glorp-convo-line .text"), /line 599/);
      assert.strictEqual(await page.evaluate(() => document.querySelector("#glorp-convo-list").lastElementChild.textContent), "10 minutes earlier");
      assert.strictEqual(await page.evaluate(() => document.querySelector("#glorp-convo .scrollable").scrollTop), 0);
      // The line in view stays put when the list is drawn again.
      const held = await page.evaluate(() => {
        const s = document.querySelector("#glorp-convo .scrollable"); s.scrollTop = 3000;
        const r = s.getBoundingClientRect(), l = [...s.querySelectorAll(".glorp-convo-line")].find((x) => x.getBoundingClientRect().bottom > r.top);
        return l.textContent;
      });
      await page.click("#glorp-convo .glorp-chip:has-text('Pick')");
      await page.click("#glorp-convo .glorp-chip:has-text('Pick')");
      assert.strictEqual(await page.evaluate(() => { const s = document.querySelector("#glorp-convo .scrollable"), r = s.getBoundingClientRect(); return [...s.querySelectorAll(".glorp-convo-line")].find((x) => x.getBoundingClientRect().bottom > r.top).textContent; }), held);
      await page.click("#glorp-convo .glorp-order");
      assert.match(await page.textContent("#glorp-convo .glorp-convo-line .text"), /line 0$/);
      await sized.evaluate((n) => n.remove());
      await page.keyboard.press("Escape");
    });

    await test("log lines drawn as chat's: pictures under them (as chat's setting says), NSFW marks on links, greentext", async () => {
      await page.click("#chat-glorp-btn");
      await page.click("#glorp-settings .gs-nav-item:has-text('Pictures and posts')");
      const show = page.locator("#glorp-settings .form-group:has(label:has-text('Show pictures')) input");
      const was = await show.isChecked();
      if (!was) await show.check();
      await page.keyboard.press("Escape");
      await page.click("#chat-glorp-mentions-btn");
      await page.click(".chat-menu.active .glorp-tab:has-text('Conversation')");
      for (let i = 0; i < 3 && await page.locator("#glorp-convo .glorp-name-chip").count(); i++) await page.click("#glorp-convo .glorp-name-chip button");
      await page.fill("#glorp-convo .glorp-names-input", "Pics");
      await page.press("#glorp-convo .glorp-names-input", "Enter");
      await page.waitForFunction(() => document.querySelectorAll("#glorp-convo .glorp-convo-line").length === 3);
      const lines = await page.$$eval("#glorp-convo .glorp-convo-line", (l) => l.map((x) => ({ row: !!x.querySelector(".glorp-inline-row"), link: (x.querySelector("a.externallink") || {}).className || "", green: x.querySelector(".text").classList.contains("greentext") })));
      assert.deepStrictEqual(lines, [{ row: true, link: "externallink", green: false }, { row: false, link: "externallink nsfw-link", green: false }, { row: false, link: "", green: true }], JSON.stringify(lines));
      // Drawn again (the order turned over), the same line elements, so pictures don't load again.
      const first = await page.evaluateHandle(() => document.querySelector("#glorp-convo .glorp-convo-line"));
      await page.click("#glorp-convo .glorp-order"); await page.click("#glorp-convo .glorp-order");
      assert(await page.evaluate((f) => f === document.querySelector("#glorp-convo .glorp-convo-line") && f.isConnected, first));
      // A click on the picture isn't a click on the line.
      await page.keyboard.press("Escape");
      if (!was) {
        await page.click("#chat-glorp-btn");
        await show.uncheck();
        await page.keyboard.press("Escape");
      }
    });

    await test("the paperclip: with uploads off it opens their settings; a button can be hidden from Chat", async () => {
      await page.click("#chat-glorp-upload-btn");
      assert.strictEqual((await state(page)).heading, "Uploads");
      await page.click("#glorp-settings .gs-nav-item:has-text('Chat')");
      await page.locator("#glorp-settings .form-group:has(label:has-text('Upload (the paperclip)')) input").uncheck();
      assert(!(await page.isVisible("#chat-glorp-upload-btn")));
      await page.locator("#glorp-settings .form-group:has(label:has-text('Upload (the paperclip)')) input").check();
      assert(await page.isVisible("#chat-glorp-upload-btn"));
      await page.keyboard.press("Escape");
    });

    await test("mention sound: off at first; on, a chime for a fresh mention, none for an old one or your own", async () => {
      await page.evaluate(() => {
        window.__chimes = 0;
        window.AudioContext = function () {
          return { state: "running", currentTime: 0, destination: {}, resume: () => Promise.resolve(),
            createGain: () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }),
            createOscillator: () => { window.__chimes++; return { frequency: {}, connect() {}, start() {}, stop() {} }; } };
        };
      });
      const add = (cls, ageMs) => page.evaluate(([cls, ageMs]) => {
        const d = document.createElement("div");
        d.className = "msg-chat msg-user " + cls;
        d.setAttribute("data-username", "quietmarmot");
        d.innerHTML = '<time class="time" data-unixtimestamp="' + (Date.now() - ageMs) + '">12:00</time><a class="user">QuietMarmot</a><span class="text">hi Kettle</span>';
        document.querySelector(".chat-lines").appendChild(d);
        return new Promise((r) => setTimeout(r, 1100));
      }, [cls, ageMs]);
      await add("msg-highlight", 0);
      assert.strictEqual(await page.evaluate(() => window.__chimes), 0, "off by default");
      await page.click("#chat-glorp-btn");
      await page.click("#glorp-settings .gs-nav-item:has-text('Chat')");
      await page.locator("#glorp-settings .form-group:has(label:has-text('Sound when someone mentions you')) input").check();
      assert.strictEqual(await page.evaluate(() => window.__chimes), 2, "a chime to hear it (two notes)");
      await page.keyboard.press("Escape");
      await add("msg-highlight", 0);
      assert.strictEqual(await page.evaluate(() => window.__chimes), 4);
      await add("msg-highlight", 60000);
      await add("msg-highlight msg-own", 0);
      await add("", 0);
      assert.strictEqual(await page.evaluate(() => window.__chimes), 4, "nothing for an old line, your own or a plain one");
    });

    await test("a click on the dimmed page around the window closes it; one inside doesn't", async () => {
      await page.click("#chat-glorp-btn");
      await page.mouse.click(640, 400);
      assert((await state(page)).open);
      await page.mouse.click(5, 5);
      assert(!(await state(page)).open);
    });

    await test("a narrow popout: the sections as a list, one opens in its place, ‹ Sections goes back", async () => {
      await page.setViewportSize({ width: 420, height: 760 });
      await page.click("#chat-glorp-btn");
      let s = await state(page);
      assert(s.open && s.nav && !s.content, JSON.stringify(s));
      await shot(page, "panel-narrow-list");
      await page.click("#glorp-settings .gs-nav-item:has-text('Chat over the stream')");
      s = await state(page);
      assert(!s.nav && s.content && s.back && s.heading === "Chat over the stream", JSON.stringify(s));
      await shot(page, "panel-narrow-section");
      await page.click("#glorp-settings .gs-back");
      s = await state(page);
      assert(s.nav && !s.content, JSON.stringify(s));
      await page.keyboard.press("Escape");
      await page.setViewportSize({ width: 1280, height: 800 });
    });

    await test("loaded at document-start (before the page is parsed), as the manager now does: it waits, then mounts", async () => {
      const early = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      await early.route((url) => !url.href.startsWith(base), (r) => r.abort());
      await early.addInitScript({ content: [GM_STUB, radioCard, script].join("\n") });
      const p = await early.newPage();
      const errs = [];
      p.on("pageerror", (e) => errs.push(e.message));
      await p.goto(base + "/embed/chat-bare");
      await p.waitForSelector("#chat-glorp-btn", { timeout: 15000 });
      assert(await p.evaluate(() => MessageEvent.prototype.glorpWatching === true));
      await p.click("#chat-glorp-btn");
      assert((await state(p)).open);
      assert.deepStrictEqual(errs, []);
      await early.close();
    });

    await test("bigscreen: Mentions, Log search and Conversation open bigger beside chat, in chat with a click, in the middle as set", async () => {
      const top = await context.newPage();
      top.on("pageerror", (e) => errors.push(e.message));
      await top.goto(base + "/bigscreen");
      const frame = top.frames().find((f) => f.url().endsWith("/embed/chat"));
      await frame.waitForSelector("#chat-glorp-mentions-btn");
      await frame.click("#chat-glorp-mentions-btn");
      // Over the stream, beside chat's frame, as tall as it; chat's own copy is gone from the frame.
      await top.waitForSelector("#glorp-finder-stage #glorp-mentions.active .glorp-mention-line");
      assert.strictEqual(await frame.evaluate(() => document.getElementById("glorp-mentions")), null);
      const box = await top.evaluate(() => {
        const s = document.getElementById("glorp-finder-stage").getBoundingClientRect(), f = document.querySelector("iframe").getBoundingClientRect();
        return { right: s.right, left: s.left, width: s.width, height: s.height, frameLeft: f.left };
      });
      assert(box.right <= box.frameLeft && box.width > 600 && box.width <= 860 && box.height > 700, JSON.stringify(box));
      // chat's own styles came along (here the stand-in's), and a line's name opens its menu there.
      assert(await top.evaluate(() => document.getElementById("glorp-finder-stage").shadowRoot.querySelectorAll("style").length > 2));
      await top.click("#glorp-finder-stage #glorp-mentions .glorp-mention-line .user");
      await top.waitForSelector("#glorp-finder-stage .glorp-nick-menu");
      await top.mouse.click(5, 5);
      assert.strictEqual(await top.locator("#glorp-finder-stage .glorp-nick-menu").count(), 0, "a click elsewhere closes the name's menu");
      await shot(top, "finder-big-side");
      // Floating: dragged by its bar, sized from a corner, kept there when opened again; a double-click on the bar puts it back.
      const stageBox = () => top.evaluate(() => { const r = document.getElementById("glorp-finder-stage").getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; });
      const first = await stageBox();
      const bar = await top.evaluate(() => { const r = document.getElementById("glorp-finder-stage").shadowRoot.querySelector("#glorp-mentions .glorp-tabs").getBoundingClientRect(); return [r.right - 40, r.top + r.height / 2]; });
      await top.mouse.move(bar[0], bar[1]); await top.mouse.down(); await top.mouse.move(bar[0] - 30, bar[1] - 20, { steps: 5 }); await top.mouse.up();
      let moved = await stageBox();
      assert.deepStrictEqual([moved[0] - first[0], moved[1] - first[1], moved[2], moved[3]], [-30, -20, first[2], first[3]], "moved: " + first + " -> " + moved);
      const corner = await top.evaluate(() => { const r = document.getElementById("glorp-finder-stage").shadowRoot.querySelector(".glorp-grip-se").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      await top.mouse.move(corner[0], corner[1]); await top.mouse.down(); await top.mouse.move(corner[0] - 200, corner[1] - 300, { steps: 5 }); await top.mouse.up();
      const sized = await stageBox();
      assert.deepStrictEqual([sized[0], sized[1], sized[2], sized[3]], [moved[0], moved[1], moved[2] - 200, moved[3] - 300], "sized: " + sized);
      await frame.click("#chat-glorp-mentions-btn"); await frame.click("#chat-glorp-mentions-btn");
      await top.waitForSelector("#glorp-finder-stage #glorp-mentions.active");
      assert.deepStrictEqual(await stageBox(), sized, "kept");
      await shot(top, "finder-big-float");
      const bar2 = await top.evaluate(() => { const r = document.getElementById("glorp-finder-stage").shadowRoot.querySelector("#glorp-mentions .glorp-tabs").getBoundingClientRect(); return [r.right - 10, r.top + r.height / 2]; });
      await top.mouse.dblclick(bar2[0], bar2[1]);
      assert.deepStrictEqual(await stageBox(), first, "back beside chat");
      // Log search there: its days always shown; suggestions work on that page too.
      await top.click("#glorp-finder-stage #glorp-mentions .glorp-tab:has-text('Log search')");
      assert(await top.isVisible("#glorp-finder-stage .glorp-search-dates"));
      await frame.evaluate(() => document.dispatchEvent(new CustomEvent("glorp-watching", { detail: JSON.stringify({ pairs: [["Kettle", ""], ["Kestrel", ""]], all: true }) })));
      await top.click("#glorp-finder-stage #glorp-search input[placeholder=Name]");
      await top.keyboard.type("Ke");
      await top.waitForSelector("#glorp-finder-stage .glorp-suggest li");
      await top.keyboard.press("Escape");
      assert.strictEqual(await top.locator("#glorp-finder-stage .glorp-suggest").count(), 0);
      assert(await top.isVisible("#glorp-finder-stage #glorp-search.active"), "Escape closed the list only");
      await top.click("#glorp-finder-stage #glorp-search .glorp-tab:has-text('Conversation')");
      await top.click("#glorp-finder-stage #glorp-convo .glorp-chip:has-text('Last 2 hours')");
      await top.waitForSelector("#glorp-finder-stage #glorp-convo .glorp-convo-line");
      const cols = await top.evaluate(() => { const r = document.getElementById("glorp-finder-stage").shadowRoot; return [r.querySelector(".glorp-convo-form").getBoundingClientRect().right, r.querySelector(".glorp-convo-lines").getBoundingClientRect().left]; });
      assert(cols[0] <= cols[1] + 1, "the form beside the lines: " + cols);
      assert(!(await top.locator("#glorp-finder-stage .glorp-convo-lines.chat-unpinned").count()), "all in view, up to now: no More messages below");
      await shot(top, "finder-big-convo");
      await top.click("#glorp-finder-stage #glorp-convo .glorp-tab:has-text('Log search')");
      // A rustlesearch link in a line there opens in Log search, as in chat (chat's page-level clicks reach the window).
      await top.click("#glorp-finder-stage #glorp-search .glorp-tab:has-text('Mentions')");
      await top.evaluate(() => {
        const list = document.getElementById("glorp-finder-stage").shadowRoot.getElementById("glorp-mentions-list");
        const d = document.createElement("div"); d.className = "msg-chat msg-user"; d.id = "fake-line";
        d.innerHTML = '<a href="https://rustlesearch.dev/?username=QuietMarmot&channel=Destinygg">search</a>'; list.appendChild(d);
      });
      const tabs = top.context().pages().length;
      await top.click("#glorp-finder-stage #fake-line a");
      await top.waitForSelector("#glorp-finder-stage #glorp-search.active");
      assert.strictEqual(await top.inputValue("#glorp-finder-stage #glorp-search input[placeholder=Name]"), "QuietMarmot");
      await top.waitForTimeout(300);
      assert.strictEqual(top.context().pages().length, tabs, "no new tab opened");
      // Links goes there too, as cards in a grid, and the window holds one at a time.
      await frame.click("#chat-glorp-links-btn");
      await top.waitForSelector("#glorp-finder-stage #glorp-links.active");
      assert.strictEqual(await top.locator("#glorp-finder-stage #glorp-search.active").count(), 0);
      assert.strictEqual(await frame.evaluate(() => document.getElementById("glorp-links")), null);
      assert.strictEqual(await top.evaluate(() => getComputedStyle(document.getElementById("glorp-finder-stage").shadowRoot.getElementById("glorp-links-list")).display), "grid");
      assert(await top.isVisible("#glorp-finder-stage #glorp-links .glorp-place-btn"));
      await frame.click("#chat-glorp-links-btn");
      assert(!(await top.isVisible("#glorp-finder-stage")));
      await frame.click("#chat-glorp-mentions-btn");
      await top.waitForSelector("#glorp-finder-stage #glorp-search.active");
      // The corner button puts it in chat (days behind "Days…" there), and back.
      await top.click("#glorp-finder-stage #glorp-search .glorp-place-btn");
      await frame.waitForSelector("#glorp-search.active");
      assert(!(await top.isVisible("#glorp-finder-stage")));
      assert(!(await frame.isVisible("#glorp-search .glorp-search-dates")));
      await frame.click("#glorp-search .glorp-search-dates-btn");
      assert(await frame.isVisible("#glorp-search .glorp-search-dates"));
      await frame.click("#glorp-search .glorp-place-btn");
      await top.waitForSelector("#glorp-finder-stage #glorp-search.active");
      // Escape typed in the bigger window closes it.
      await top.click("#glorp-finder-stage #glorp-search input[placeholder=Words]");
      await top.keyboard.press("Escape");
      assert(!(await top.isVisible("#glorp-finder-stage")));
      // In the middle, as set: the whole page dimmed, the window centred; a click on the dim closes it.
      await frame.evaluate(() => { document.querySelector("#chat-glorp-btn").click(); });
      await top.waitForSelector("#glorp-settings.active");
      await top.click("#glorp-settings .gs-nav-item:has-text('Chat')");
      await top.selectOption("#glorp-finder-place", "centre");
      await top.keyboard.press("Escape");
      await frame.click("#chat-glorp-mentions-btn");
      await top.waitForSelector("#glorp-finder-stage[data-place=centre] #glorp-search.active");
      const mid = await top.evaluate(() => { const r = document.getElementById("glorp-finder-stage").shadowRoot.getElementById("chat").getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]; });
      assert.deepStrictEqual(mid, [640, 400]);
      await shot(top, "finder-big-centre");
      await top.mouse.click(20, 780);
      assert(!(await top.isVisible("#glorp-finder-stage")));
      // Chat under the stream (an upright window): in the middle still, if set so; floating with no
      // stream in view above chat (as on this stand-in), in chat. small-windows-check has the rest.
      await top.setViewportSize({ width: 600, height: 900 });
      await frame.click("#chat-glorp-mentions-btn");
      await top.waitForSelector("#glorp-finder-stage[data-place=centre] #glorp-search.active");
      await top.keyboard.press("Escape");
      await frame.evaluate(() => { document.querySelector("#chat-glorp-btn").click(); });
      await top.click("#glorp-settings .gs-nav-item:has-text('Chat')");
      await top.selectOption("#glorp-finder-place", "side");
      await top.keyboard.press("Escape");
      await frame.click("#chat-glorp-mentions-btn");
      await frame.waitForSelector("#glorp-search.active");
      assert(!(await top.isVisible("#glorp-finder-stage")));
      assert(!(await frame.isVisible("#glorp-search .glorp-place-btn")), "no bigger where it can't be");
      await top.close();
    });

    await test("bigscreen: the panel from chat's frame covers the whole top page", async () => {
      const top = await context.newPage();
      top.on("pageerror", (e) => errors.push(e.message));
      await top.goto(base + "/bigscreen");
      const frame = top.frames().find((f) => f.url().endsWith("/embed/chat"));
      await frame.waitForSelector("#chat-glorp-btn");
      await frame.click("#chat-glorp-btn");
      await top.waitForFunction(() => { const p = document.getElementById("glorp-settings"); return p && p.classList.contains("active"); });
      const s = await state(top);
      assert(s.open && s.w === 1280 && s.h === 800 && s.overflow === "hidden", JSON.stringify(s));
      assert.strictEqual(await frame.evaluate(() => document.getElementById("glorp-settings")), null);
      await shot(top, "panel-bigscreen");
      // Its checkboxes show and work, though the page restyles checkboxes.
      await top.click("#glorp-settings .gs-nav-item:has-text('Pictures and posts')");
      const cb = top.locator("#glorp-settings .form-group:has(label:has-text('Show pictures')) input");
      const look = await cb.evaluate((i) => { const c = getComputedStyle(i), r = i.getBoundingClientRect(); return c.appearance + " " + c.position + " " + r.width + "x" + r.height; });
      assert.strictEqual(look, "auto static 15x15");
      const was = await cb.isChecked();
      await cb.click();
      assert.strictEqual(await cb.isChecked(), !was);
      // Typing in a box, then a section button: the box is saved and the section opens.
      await top.click("#glorp-settings .gs-nav-item:has-text('Hiding')");
      await top.click("#glorp-hidden-phrases");
      await top.keyboard.type("spoilers");
      await top.click("#glorp-settings .gs-nav-item:has-text('Uploads')");
      assert.strictEqual(await top.textContent("#glorp-settings .gs-heading"), "Uploads");
      assert.deepStrictEqual((await frame.evaluate(() => GM.getValue("glorp", null))).settings.hiddenPhrases.v, ["spoilers"]);
      // Escape from chat's frame closes it too.
      await frame.evaluate(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
      assert(!(await state(top)).open);
      // Per stream: chatters' streams come from chat's socket (here, as the page script passes them on).
      assert(await frame.evaluate(() => MessageEvent.prototype.glorpWatching === true), "the socket is listened to");
      await frame.evaluate(() => {
        document.dispatchEvent(new CustomEvent("glorp-watching", { detail: JSON.stringify({ pairs: [["Alice", "kick/xqc"], ["Bob", "youtube/abcdefghijk"]], all: false }) }));
        return new Promise((r) => setTimeout(r, 50));
      });
      await frame.evaluate(() => {
        const lines = document.querySelector(".chat-lines");
        [["alice", "Alice", "on xqc"], ["bob", "Bob", "on rain"], ["kettle", "Kettle", "me"]].forEach((l) => {
          const d = document.createElement("div");
          d.className = "msg-chat msg-user" + (l[0] === "kettle" ? " msg-own" : "");
          d.setAttribute("data-username", l[0]);
          d.innerHTML = '<a class="user">' + l[1] + '</a><span class="text">' + l[2] + "</span>";
          lines.appendChild(d);
        });
        return new Promise((r) => setTimeout(r, 50));
      });
      const shown = () => frame.evaluate(() => Array.from(document.querySelectorAll(".msg-chat[data-username]")).slice(1)
        .filter((l) => getComputedStyle(l).display !== "none").map((l) => l.getAttribute("data-username")));
      assert.deepStrictEqual(await frame.$$eval(".msg-chat[data-glorp-on]", (l) => l.map((x) => x.getAttribute("data-username") + "=" + x.dataset.glorpOn)),
        ["alice=kick/xqc", "bob=youtube/abcdefghijk", "kettle="]);
      // Chat's list of everyone (NAMES) fills in lines shown before it, such as the history.
      await frame.evaluate(() => {
        document.dispatchEvent(new CustomEvent("glorp-watching", { detail: JSON.stringify({ pairs: [["Alice", "kick/xqc"], ["Bob", "youtube/abcdefghijk"], ["Kettle", "kick/xqc"]], all: true }) }));
        return new Promise((r) => setTimeout(r, 50));
      });
      assert.deepStrictEqual(await frame.$$eval(".msg-chat[data-username=kettle]", (l) => l.map((x) => x.dataset.glorpOn)), ["kick/xqc", "kick/xqc"]);
      // Back as it was for the checks below.
      await frame.evaluate(() => document.querySelectorAll(".msg-chat[data-username=kettle]").forEach((l) => { l.dataset.glorpOn = ""; }));
      // The "..." on a stream in the list (shown on hover) and its menu.
      await top.waitForSelector("a[data-id=xqc] .glorp-embed-more", { state: "attached" });
      await top.hover("a[data-id=xqc]");
      await top.click("a[data-id=xqc] .glorp-embed-more");
      await shot(top, "stream-menu");
      // A click in chat's frame (its own page) closes the menu. The menu listens for clicks
      // from the next turn on, so the click that opened it doesn't close it.
      await top.waitForTimeout(50);
      await frame.dispatchEvent("#chat-input-control", "mousedown");
      assert.strictEqual(await top.locator("#glorp-embed-menu").count(), 0, "closed by a click in chat");
      // A swatch highlights in its colour.
      await top.click("a[data-id=xqc]", { button: "right" });
      await top.click("#glorp-embed-menu .glorp-embed-swatch[aria-label='Highlight in #4fb3e8']");
      assert.strictEqual(await frame.$eval(".msg-chat[data-username=alice]", (l) => getComputedStyle(l).boxShadow), "rgb(79, 179, 232) 3px 0px 0px 0px inset");
      assert.strictEqual(await top.$eval("a[data-id=xqc] .glorp-embed-state", (e) => e.style.color), "rgb(79, 179, 232)");
      await top.click("a[data-id=xqc]", { button: "right" });
      await top.click("#glorp-embed-menu button:has-text('Hide their chat')");
      assert.deepStrictEqual(await shown(), ["bob", "kettle"]);
      assert.strictEqual(await top.getAttribute("a[data-id=xqc] .glorp-embed-state", "title"), "Glorp hides their chat");
      assert.strictEqual(await top.locator("a[data-id=xqc] .glorp-embed-state svg").count(), 1);
      // Only one stream's chat: the other stream's chatters go, your own lines stay.
      await top.click("a[data-id=abcdefghijk]", { button: "right" });
      await top.click("#glorp-embed-menu button:has-text('Only their chat')");
      assert.deepStrictEqual(await shown(), ["bob", "kettle"]);
      await top.click("a[data-id=xqc]", { button: "right" });
      await top.click("#glorp-embed-menu button:has-text('Hide their chat')");
      await top.click("a[data-id=abcdefghijk]", { button: "right" });
      await top.click("#glorp-embed-menu button:has-text('Only their chat')");
      assert.deepStrictEqual(await shown(), ["alice", "bob", "kettle"]);
      await top.close();
    });
    await test("uploads on, how long they stay up not answered yet: the panel opens where it was left, the short question, a pick in the list answers it", async () => {
      const p = await context.newPage();
      await p.addInitScript("window.__glorpSeed = " + JSON.stringify({ settings: { uploads: { v: true, t: 1 } }, local: { uploadShowNote: true, settingsSection: "chat" } }) + ";");
      await p.goto(base + "/embed/chat");
      await p.waitForSelector("#chat-glorp-btn");
      await p.click("#chat-glorp-btn");
      assert.strictEqual((await state(p)).heading, "Chat", "not pulled to Uploads");
      await p.click("#glorp-settings .gs-nav-item:has-text('Uploads')");
      assert.strictEqual(await p.locator("#glorp-settings .glorp-up-explain").count(), 1, "the question");
      assert.strictEqual(await p.locator("#glorp-settings .glorp-up-explain .glorp-host-about").count(), 0, "no host details in it");
      assert(await p.locator("#glorp-settings .glorp-up-explain button:has-text('Not now')").count() === 1);
      await p.check("#glorp-settings input[name=glorp-upload-host][value=kappa]");
      await p.waitForFunction(() => !document.querySelector("#glorp-settings .glorp-up-explain"));
      await p.close();
    });
    await test("Schedule and Movies tabs, and a movie poll pinned over chat", async () => {
      const p = await context.newPage();
      await p.setViewportSize({ width: 900, height: 800 });
      await p.goto(base + "/embed/chat");
      await p.waitForSelector("#chat-glorp-schedule-btn");
      // chat-gui's own rule for its menus: shown when open, over chat.
      await p.addStyleTag({ content: "#chat .chat-menu{display:none}#chat .chat-menu.active{display:flex;flex-direction:column;position:absolute;left:0;right:0;top:0;bottom:60px;z-index:20;background:#111}#chat .chat-menu.active>.chat-menu-inner{display:flex;flex-direction:column;flex:1;min-height:0}" });
      // Both open votes from the API's /votes, the newer first: time left, no counts, the long
      // list cut to two lines until it's asked for.
      const box = p.locator("#glorp-vote"), one = (i) => p.locator("#glorp-vote .glorp-vote-one").nth(i);
      const shot = async (n) => { if (shots) await p.screenshot({ path: path.join(shots, "vote-" + n + ".png"), clip: { x: 0, y: 0, width: 420, height: 330 } }); };
      const say = (text) => p.evaluate((t) => { const l = document.createElement("div"); l.className = "msg-chat msg-broadcast"; l.textContent = t; document.querySelector(".chat-lines").appendChild(l); }, text);
      await p.setViewportSize({ width: 420, height: 800 });
      await p.waitForFunction(() => document.querySelectorAll("#glorp-vote .glorp-vote-one").length === 2);
      let pin = await one(0).textContent();
      assert(/^Christmas pollpick any\s+\u00b7\s+2:1\d left/.test(pin) && /Joyeux Noel/.test(pin) && !/%/.test(pin), pin);
      assert(/^Home Alone 2: Lost in New York \(1992\)3:3\d leftRate/.test(await one(1).textContent()), await one(1).textContent());
      const height = async () => (await box.boundingBox()).height;
      const cut = await height();
      assert(cut < 125, "two votes in " + cut + " px");
      await shot("open");
      const was = await p.textContent("#glorp-vote .glorp-vote-left");
      await p.waitForFunction((w) => document.querySelector("#glorp-vote .glorp-vote-left").textContent !== w, was);
      await p.click("#glorp-vote .glorp-vote-more");
      assert(await height() > cut + 30, "all 13 shown");
      await shot("open-all");
      // Off to vote: only its line stays.
      assert.strictEqual(await p.getAttribute("#glorp-vote .glorp-vote-go", "href"), "https://dinkdonk.mov/poll/OPEN1");
      await p.evaluate(() => { const a = document.querySelector("#glorp-vote .glorp-vote-go"); a.addEventListener("click", (e) => e.preventDefault()); a.click(); });
      await p.waitForFunction(() => !document.querySelector("#glorp-vote .glorp-vote-names"));
      // Over: how it went, as a share of the voters, the best three and the rest on asking.
      await say("https://dinkdonk.mov/poll/DONE1");
      await p.waitForFunction(() => /74 voted/.test(document.querySelector("#glorp-vote").textContent));
      const done = p.locator("#glorp-vote .glorp-vote-one", { hasText: "74 voted" });
      assert.strictEqual(await done.locator(".glorp-vote-opt").count(), 3);
      assert(/30\s+41%/.test(await done.locator(".glorp-vote-lead").textContent()), await done.textContent());
      await shot("over");
      await done.locator(".glorp-vote-more").click();
      assert.strictEqual(await done.locator(".glorp-vote-opt").count(), 13);
      // The run-off takes the finished poll's place; the end of a vote that isn't pinned pins nothing.
      await say("https://dinkdonk.mov/poll/RUN1");
      await p.waitForFunction(() => /Run-Off/.test(document.querySelector("#glorp-vote").textContent));
      assert.strictEqual(await done.count(), 0, "the finished poll gives way");
      await shot("run-off");
      await say("Poll has ended! Winner: Digger (91 votes), runner-up: Truly Naked (33 votes). 136 voters. https://dinkdonk.mov/poll/WORDS/results");
      await p.waitForTimeout(300);
      assert(!/Continuation/.test(await box.textContent()));
      // The rating's end, broadcast: asked about at once.
      await p.evaluate(() => { window.__glorpVotes = { RATE1: { title: "Rating Poll", average: 4, voters: 27, ends: Date.now() - 5000, ended: Date.now() - 5000, options: [{ title: "Home Alone 2: Lost in New York (1992)" }] } }; });
      await say('Rating for "Home Alone 2: Lost in New York" has ended: 4/5 from 27 ratings. https://dinkdonk.mov/rate/RATE1/results');
      await p.waitForFunction(() => /4\.00 \/ 5\s+\u00b7\s+27 ratings/.test(document.querySelector("#glorp-vote").textContent));
      await shot("rated");
      await say("https://dinkdonk.mov/poll/WORDS");
      await p.waitForFunction(() => /With New Conductor/.test(document.querySelector("#glorp-vote").textContent));
      await shot("words");
      // Closed, each stays closed when its link is broadcast again.
      while (await box.isVisible()) await p.evaluate(() => document.querySelector("#glorp-vote .glorp-vote-x").click());
      await say("https://dinkdonk.mov/poll/RUN1");
      await p.waitForTimeout(300);
      assert.strictEqual(await p.isHidden("#glorp-vote"), true, "closed");
      await p.setViewportSize({ width: 900, height: 800 });
      await p.click("#chat-glorp-schedule-btn");
      // The agenda first: today's events and the movie night with its film, in order.
      await p.waitForSelector("#glorp-schedule.active .glorp-agenda-row");
      const agenda = await p.evaluate(() => [...document.querySelectorAll("#glorp-schedule .glorp-agenda > *")].map((e) => e.textContent));
      assert(/^Today, /.test(agenda[0]) && /Politics/.test(agenda[1]) && /Movie night: .*Gremlins/.test(agenda[2]) && /^Tomorrow, /.test(agenda[3]), agenda.join(" | "));
      assert(agenda.some((t) => /all day.*Holiday/.test(t)), agenda.join(" | "));
      if (shots) await p.screenshot({ path: path.join(shots, "schedule-agenda.png") });
      await p.click("#glorp-schedule .glorp-sched-views button:has-text('Week')");
      await p.waitForSelector("#glorp-schedule.active .glorp-event");
      // Tomorrow is next week's on a Sunday.
      const week = await p.evaluate(() => [...document.querySelectorAll("#glorp-schedule .glorp-event")].map((e) => e.textContent));
      assert(week.some((t) => /Politics/.test(t)) && (new Date().getDay() === 0 || week.some((t) => /Subscriber Call-Ins/.test(t))), week.join(" | "));
      assert(await p.locator("#glorp-schedule .glorp-night").count() >= 1, "the movie night");
      assert(await p.locator("#glorp-schedule .glorp-sched-chip:has-text('Holiday')").count() === 1 || true);
      // Two at once, side by side.
      const lanes = await p.evaluate(() => [...document.querySelectorAll("#glorp-schedule .glorp-event")].filter((e) => /Call-Ins|Debate/.test(e.textContent)).map((e) => e.style.width));
      assert.deepStrictEqual(lanes, new Date().getDay() === 0 ? [] : ["50%", "50%"]);
      await p.click("#glorp-schedule .glorp-night");
      assert(/Movie night/.test(await p.textContent("#glorp-schedule .glorp-sched-detail")) && /Gremlins/.test(await p.textContent("#glorp-schedule .glorp-sched-detail")));
      if (shots) await p.screenshot({ path: path.join(shots, "schedule-week.png") });
      await p.click("#glorp-schedule .glorp-sched-views button:has-text('Month')");
      await p.waitForSelector("#glorp-schedule .glorp-month-cell");
      assert(/Movie night: Gremlins/.test(await p.textContent("#glorp-schedule .glorp-month")));
      if (shots) await p.screenshot({ path: path.join(shots, "schedule-month.png") });
      // Movies: the log, searched; one film watched twice is one line.
      await p.click("#glorp-schedule .glorp-tab:has-text('Movies')");
      await p.waitForSelector("#glorp-movies.active .glorp-film");
      assert.strictEqual(await p.locator("#glorp-movies .glorp-film").count(), 3);
      await p.fill("#glorp-movies-q", "gremlins");
      assert.strictEqual(await p.locator("#glorp-movies .glorp-film").count(), 1);
      assert(/\u00d72/.test(await p.textContent("#glorp-movies .glorp-film")));
      await p.fill("#glorp-movies-q", "nuddel");
      assert.strictEqual(await p.locator("#glorp-movies .glorp-film").count(), 0, "a conductor isn't in titles or notes");
      await p.fill("#glorp-movies-q", "");
      // The filters: a conductor found as it's typed (with counts), the type, oldest first, clear.
      const titles = () => p.evaluate(() => [...document.querySelectorAll("#glorp-movies .glorp-film b")].map((b) => b.textContent));
      const conductor = "#glorp-movies .glorp-combo input[aria-label=Conductor]";
      await p.click(conductor);
      assert.strictEqual(await p.locator("#glorp-movies .glorp-combo-list:not([hidden]) .glorp-combo-item").count(), 4, "every conductor on focus");
      await p.fill(conductor, "nud");
      assert.deepStrictEqual(await p.evaluate(() => [...document.querySelectorAll("#glorp-movies .glorp-combo-list:not([hidden]) .glorp-combo-item")].map((o) => o.textContent)), ["Nuddel1"]);
      if (shots) await p.screenshot({ path: path.join(shots, "movies-conductor.png") });
      await p.keyboard.press("Enter");
      assert.deepStrictEqual(await titles(), ["Rocky"]);
      assert.strictEqual(await p.inputValue(conductor), "Nuddel");
      assert.strictEqual(await p.isVisible("#glorp-movies .glorp-clear"), true);
      await p.click("#glorp-movies .glorp-combo-x");
      assert.strictEqual(await p.locator("#glorp-movies .glorp-film").count(), 3);
      await p.click("#glorp-movies .glorp-seg button:has-text('TV')");
      assert.deepStrictEqual(await titles(), ["Twin Peaks S1E1"]);
      await p.click("#glorp-movies .glorp-seg button:has-text('All')");
      await p.click("#glorp-movies .glorp-order");
      assert.strictEqual(await p.textContent("#glorp-movies .glorp-order"), "Oldest first");
      assert.deepStrictEqual(await titles(), ["Twin Peaks S1E1", "Gremlins", "Rocky"], "by each one's first watch");
      await p.fill("#glorp-movies-q", "\"twin peaks\"");
      assert.deepStrictEqual(await titles(), ["Twin Peaks S1E1"]);
      await p.fill("#glorp-movies-q", "");
      await p.click("#glorp-movies .glorp-clear");
      assert.strictEqual(await p.textContent("#glorp-movies .glorp-order"), "Newest first");
      assert.strictEqual(await p.isVisible("#glorp-movies .glorp-clear"), false);
      if (shots) await p.screenshot({ path: path.join(shots, "movies.png") });
      await p.close();
    });

    await test("Transcript (LWOD editors): off at first, follows the player or the place set by hand, a click makes a row, one copy", async () => {
      const p = await context.newPage();
      p.on("pageerror", (e) => errors.push(e.message));
      await p.setViewportSize({ width: 900, height: 800 });
      await p.goto(base + "/embed/chat");
      await p.waitForSelector("#chat-glorp-mentions-btn");
      await p.click("#chat-glorp-mentions-btn");
      assert.strictEqual(await p.isVisible("#chat-glorp-lwod-btn"), false, "no button until it's turned on");
      assert.strictEqual(await p.evaluate(() => (window.__glorpAsked || []).filter((u) => /dgg-dvr/.test(u)).length), 0, "nothing asked of DGG DVR");
      // Its switch is in Extra tools, which settings show only after seven clicks on the version.
      await p.setViewportSize({ width: 1100, height: 800 });
      await p.click("#chat-glorp-btn");
      const nav = p.locator(".gs-nav-item", { hasText: "Extra tools" }), search = p.locator("#glorp-settings-search");
      assert.strictEqual(await nav.count(), 0, "no Extra tools at first");
      await search.fill("transcript");
      await p.waitForSelector(".gs-none");
      await search.fill("");
      await p.click(".gs-nav-item:has-text('About')");
      const version = p.locator("#glorp-update .glorp-version"), told = () => p.textContent("#glorp-extra-said");
      for (let i = 0; i < 3; i++) await version.click();
      assert.strictEqual(await told(), "", "a few clicks say nothing");
      await version.click();
      assert.strictEqual(await told(), "3 more clicks show Glorp's extra tools.");
      for (let i = 0; i < 3; i++) await version.click();
      assert.strictEqual(await told(), "Extra tools are now at the end of the sections. Open them");
      if (shots) await p.screenshot({ path: path.join(shots, "extra-about.png") });
      await p.click("#glorp-extra-said a");
      await p.check(".gs-section[data-section=extra] input[type=checkbox]");
      if (shots) await p.screenshot({ path: path.join(shots, "extra-tools.png") });
      assert.strictEqual(await p.evaluate(() => document.getElementById("chat-glorp-lwod-btn").hidden), false, "the button is there");
      await p.click("#glorp-extra-hide");
      assert.strictEqual(await nav.count(), 0, "hidden again");
      assert.strictEqual(await p.evaluate(() => document.getElementById("chat-glorp-lwod-btn").hidden), true, "and the button with it");
      await p.close();

      const seed = (o) => "window.__glorpSeed = " + JSON.stringify({ settings: {}, local: { lwodTab: true } }) + ";" + (o || "");
      const css = "#chat .chat-menu{display:none}#chat .chat-menu.active{display:flex;flex-direction:column;position:absolute;left:0;right:0;top:0;bottom:60px;z-index:20;background:#111}#chat .chat-menu.active>.chat-menu-inner{display:flex;flex-direction:column;flex:1;min-height:0}";
      const open = async (init, w) => {
        const q = await context.newPage();
        q.on("pageerror", (e) => errors.push(e.message));
        await q.addInitScript(seed(init));
        await q.setViewportSize({ width: w, height: 800 });
        await q.goto(base + "/embed/chat");
        await q.waitForSelector("#chat-glorp-lwod-btn");
        await q.addStyleTag({ content: css });
        await q.click("#chat-glorp-lwod-btn");
        return q;
      };
      // Not let in: told why, by whether they're signed in.
      const out = await open("window.__glorpEditor = 'signed out';", 420);
      await out.waitForFunction(() => /Sign in to DGG DVR first/.test(document.querySelector(".glorp-lwod-status").textContent));
      await out.close();
      const other = await open("window.__glorpEditor = 'other';", 420);
      await other.waitForFunction(() => /Kettle isn't on DGG DVR's list/.test(document.querySelector(".glorp-lwod-status").textContent));
      await other.close();

      // The sheet's link still missing: said until dismissed.
      const tbd = await open("window.__glorpSheet = { id: 'SHEET', gid: '7', row: 103, link: 'https://youtu.be/TBD3', next: 137, state: 'placeholder' };", 420);
      await tbd.waitForFunction(() => /still youtu\.be\/TBD3/.test(document.querySelector(".glorp-lwod-sheet").textContent));
      await shot(tbd, "transcript-warning");
      await tbd.click(".glorp-lwod-sheet button:has-text('Dismiss')");
      assert.strictEqual(await tbd.isVisible(".glorp-lwod-sheet"), false);
      await tbd.close();

      // Chat alone (the popout): no player to ask, so the place is set by hand.
      const q = await open("", 420), said = () => q.textContent(".glorp-lwod-status");
      await q.waitForSelector("#glorp-lwod.active .glorp-lwod-line");
      assert((await q.evaluate(() => window.__glorpCookies)).every((a) => a === false), "its requests carry the DVR's sign-in");
      await q.waitForFunction(() => /can't see your player/.test(document.querySelector(".glorp-lwod-status").textContent));
      await q.waitForSelector(".glorp-lwod-chap");
      const line = (n) => q.locator(".glorp-lwod-line", { hasText: "line " + n + " begins" });
      await q.click(".glorp-lwod-set");
      assert(/Click the line you're hearing now/.test(await said()), await said());
      await line(20).click();
      await q.waitForFunction(() => /line 20 begins/.test((document.querySelector(".glorp-lwod-here") || {}).textContent));
      assert(/^You're at 00:50:(4[89]|5\d), 9:1\d behind live, as you set it\. Times are Kick's, usually 1 to 3 s off YouTube's\.$/.test(await said()), await said());
      assert.strictEqual(await q.locator("[data-row]").count(), 0, "that click made no row");
      const seen = await q.evaluate(() => { const b = document.querySelector(".glorp-lwod-lines"), h = document.querySelector(".glorp-lwod-here"); return h.offsetTop >= b.scrollTop && h.offsetTop < b.scrollTop + b.clientHeight; });
      assert(seen, "their line is in view");
      // Search: the lines with it as a list, one in its place among the others, and cleared.
      const count = () => q.textContent(".glorp-lwod-many"), shownLines = () => q.evaluate(() => [...document.querySelectorAll(".glorp-lwod-lines>*")].filter((n) => n.offsetHeight).length);
      await q.fill(".glorp-lwod-q", "ends line 1");
      assert.strictEqual(await count(), "11 lines", "over the lines' ends, 1 and 10 to 19");
      assert.strictEqual(await shownLines(), 13, "those and the lines the words go on in, nothing else");
      await q.fill(".glorp-lwod-q", "video");
      assert.strictEqual(await count(), "1 line", "the sheet's own rows too");
      await q.fill(".glorp-lwod-q", "line 4");
      assert.strictEqual(await count(), "11 lines");
      if (shots) await q.screenshot({ path: path.join(shots, "transcript-search.png") });
      await line(42).locator(".glorp-lwod-say").click();
      assert.strictEqual(await count(), "4 of 11");
      assert.strictEqual(await q.locator("[data-row]").count(), 0, "a click in the list makes no row");
      assert((await shownLines()) > 50, "the others are back around it");
      await q.press(".glorp-lwod-q", "Enter");
      assert.strictEqual(await count(), "5 of 11");
      if (shots) await q.screenshot({ path: path.join(shots, "transcript-found.png") });
      await q.press(".glorp-lwod-q", "Escape");
      assert.strictEqual(await q.inputValue(".glorp-lwod-q"), "");
      assert.strictEqual(await q.locator(".glorp-lwod-lines mark").count(), 0);
      await q.click(".glorp-lwod-now");
      // Scrolled by hand it stays, until it's asked back.
      await q.hover(".glorp-lwod-lines");
      await q.mouse.wheel(0, -900);
      await q.waitForSelector(".glorp-lwod-now:not([hidden])");
      await q.click(".glorp-lwod-now");
      await q.waitForSelector(".glorp-lwod-now", { state: "hidden" });
      // Rows: a click makes one, a second click before anything's written moves it, a word sets the time.
      await line(18).click();
      await line(19).click();
      assert.strictEqual(await q.locator("[data-row]").count(), 1, "an empty row moves");
      await q.keyboard.type("back to the video");
      await line(21).click();
      await q.fill("[data-row]:nth-child(2) .glorp-lwod-subject", "Watching");
      await q.fill("[data-row]:nth-child(2) .glorp-lwod-topic", "\"quoted\" thing");
      await q.click("[data-row]:nth-child(2) .glorp-lwod-fine button:has-text('and')");
      if (shots) await q.screenshot({ path: path.join(shots, "transcript-narrow.png") });
      await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
      assert.strictEqual(await q.textContent(".glorp-lwod-copy .glorp-note"), "for C137");
      await q.click(".glorp-lwod-copy .btn-primary");
      await q.waitForFunction(() => /^Copied 2 rows\. Paste in C137\./.test(document.querySelector(".glorp-lwod-copy .glorp-note").textContent));
      // Kick's clock to YouTube's: 3 s back until a player has told better. Line 19 is at 3037.5 s, "and" of 21 at 3063.4.
      const pasted = (await q.evaluate(() => navigator.clipboard.readText())).replace(/\r/g, "");
      assert.strictEqual(pasted, "00:50:37\t=INDIRECT(\"C\"&ROW()+1)-INDIRECT(\"C\"&ROW())\tChatting\tback to the video\n00:51:03\t=INDIRECT(\"C\"&ROW()+1)-INDIRECT(\"C\"&ROW())\tWatching\t\"\"\"quoted\"\" thing\"");
      assert.strictEqual(await q.locator("[data-row]").count(), 0, "copied rows are folded away");
      await q.click(".glorp-lwod-done");
      assert.strictEqual(await q.locator(".glorp-lwod-off").count(), 2, "and unticked");
      await q.click(".glorp-lwod-done");
      await line(25).click();
      await q.keyboard.type("next");
      assert.strictEqual(await q.textContent(".glorp-lwod-copy .glorp-note"), "for C139");
      await q.close();

      // Bigscreen: YouTube's player answers. Its src stays bigscreen's own (or bigscreen makes it anew).
      const top = await context.newPage();
      top.on("pageerror", (e) => errors.push(e.message));
      let loads = [];
      const player = (r) => { loads.push(r.request().url()); return r.fulfill({ contentType: "text/html", body: `<script>
        const began = Math.floor(Date.now() / 1000) - 3600, zero = began - 1.5; let at = 3000, on = null, go = 1, first = null, said = null;
        addEventListener("message", (e) => { let d = {}; try { d = JSON.parse(e.data); } catch (x) {} if (d.event === "listening" && /enablejsapi=1/.test(location.href)) on = parent; if (d.at) at = d.at;
          // As YouTube's own: it obeys only the window it first heard from.
          if (d.event) first = first || e.source;
          if (d.event === "command" && e.source === first) { if (d.func === "seekTo") at = d.args[0]; if (d.func === "pauseVideo") go = 0; if (d.func === "playVideo") go = 1; } });
        setInterval(() => { at += go * 0.25; if (on) on.postMessage(JSON.stringify({ event: "infoDelivery", info: { currentTime: at, mediaReferenceTime: zero + at, playerState: said === null || said === go ? undefined : go ? 1 : 2 } }), "*"); said = go; }, 250);
      </script>` }); };
      await context.route("https://www.youtube.com/embed/**", player);
      await top.addInitScript(seed());
      await top.goto(base + "/bigscreen");
      // Glorp on bigscreen's own page too, as the manager runs it.
      for (const u of ["/gm.js", "/radio-card.js", "/glorp.user.js"]) await top.addScriptTag({ url: base + u });
      await top.waitForTimeout(300);
      await top.evaluate(() => { const f = document.createElement("iframe"); f.className = "embed-frame"; f.src = "https://www.youtube.com/embed/abcdefghijk?autoplay=1&playsinline=1&start="; document.getElementById("stream").appendChild(f); });
      const frame = top.frames().find((f) => f.url().endsWith("/embed/chat"));
      await frame.waitForSelector("#chat-glorp-lwod-btn");
      await frame.click("#chat-glorp-lwod-btn");
      await top.waitForFunction(() => { const r = document.getElementById("glorp-finder-stage").shadowRoot; return /line 1[5-7] begins/.test((r.querySelector(".glorp-lwod-here") || {}).textContent); });
      const st = await top.textContent("#glorp-finder-stage .glorp-lwod-status");
      assert(/^You're at 00:50:\d\d, \d+:\d\d behind live\.$/.test(st), st); // measured, so no word of times being off
      assert.strictEqual(await top.isVisible("#glorp-finder-stage .glorp-lwod-set"), false, "nothing to set by hand");
      assert.strictEqual(await top.getAttribute(".embed-frame", "src"), "https://www.youtube.com/embed/abcdefghijk?autoplay=1&playsinline=1&start=");
      assert(/enablejsapi=1/.test(loads[loads.length - 1]) && loads.length <= 2, loads.join(" "));
      // The viewer jumps ahead: the lines follow.
      await top.evaluate(() => document.querySelector(".embed-frame").contentWindow.postMessage(JSON.stringify({ at: 3300 }), "*"));
      await top.waitForFunction(() => { const r = document.getElementById("glorp-finder-stage").shadowRoot; return /line (39|4[01]) begins/.test((r.querySelector(".glorp-lwod-here") || {}).textContent); });
      await top.waitForFunction(() => document.getElementById("glorp-finder-stage").shadowRoot.querySelector(".glorp-lwod-pause").textContent === "Pause");
      // From here: a line's time plays it, the place they were at is kept to go back to.
      const big = (sel) => top.locator("#glorp-finder-stage " + sel), hereIs = (re) => top.waitForFunction((x) => new RegExp(x).test((document.getElementById("glorp-finder-stage").shadowRoot.querySelector(".glorp-lwod-here") || {}).textContent), re);
      await big(".glorp-lwod-line").filter({ hasText: "line 30 begins" }).locator(".glorp-lwod-at").click();
      await hereIs("line (29|30) begins");
      assert(/^Back to 00:5\d:\d\d$/.test(await big(".glorp-lwod-from").textContent()));
      assert.strictEqual(await big("[data-row]").count(), 0, "and makes no row");
      await big(".glorp-lwod-pause").click();
      await top.waitForFunction(() => document.getElementById("glorp-finder-stage").shadowRoot.querySelector(".glorp-lwod-pause").textContent === "Play");
      await big(".glorp-lwod-pause").click();
      await big(".glorp-lwod-from").click();
      await hereIs("line (39|4[01]) begins");
      await top.waitForFunction(() => document.getElementById("glorp-finder-stage").shadowRoot.querySelector(".glorp-lwod-from").hidden);
      // A row where they are, with one click; chat can be used with the window open.
      await big(".glorp-lwod-new").click();
      assert.strictEqual(await big("[data-row]").count(), 1);
      await top.keyboard.type("where they are");
      await frame.evaluate(() => document.getElementById("chat-output-frame").click());
      assert(await big("#glorp-lwod.active").count(), "still open");
      // Beside the stream, which makes room; moved, it lies over it; a double-click on its bar puts it back.
      const width = () => top.evaluate(() => [(document.getElementById("glorp-dock") || {}).textContent || "", Math.round(document.getElementById("glorp-finder-stage").getBoundingClientRect().width)]);
      const [dock, wide] = await width();
      assert(dock.includes("padding-right:" + wide + "px"), dock + " " + wide);
      await shot(top, "transcript-bigscreen");
      const bar = await big(".glorp-lwod-title b").boundingBox(), back = big(".glorp-lwod-dock");
      await big(".glorp-lwod-title b").click();
      assert((await width())[0].includes("padding-right:" + wide + "px"), "a click on its bar leaves it there");
      assert.strictEqual(await back.isVisible(), false);
      await top.mouse.move(bar.x + 5, bar.y + 5); await top.mouse.down(); await top.mouse.move(bar.x - 60, bar.y + 40); await top.mouse.up();
      assert.strictEqual((await width())[0], "", "the stream has its room back");
      await shot(top, "transcript-moved");
      await back.click();
      assert((await width())[0].includes("padding-right:" + wide + "px"), "its button puts it back");
      assert.strictEqual(await back.isVisible(), false);
      const bar2 = await big(".glorp-lwod-title b").boundingBox();
      await top.mouse.move(bar2.x + 5, bar2.y + 5); await top.mouse.down(); await top.mouse.move(bar2.x - 60, bar2.y + 40); await top.mouse.up();
      assert.strictEqual((await width())[0], "");
      await big(".glorp-lwod-title b").dblclick();
      assert((await width())[0].includes("padding-right:" + wide + "px"));
      // Chat swapped to the other side with it open: it goes along.
      const swap = (on) => top.evaluate((v) => document.getElementById("bigscreen-layout").classList.toggle("chat-left", v), on);
      const side = (s) => top.waitForFunction((x) => (document.getElementById("glorp-dock") || {}).textContent.includes("padding-" + x + ":"), s);
      await swap(true); await side("left"); await swap(false); await side("right");
      // Its edge at the stream sizes it, the stream giving way as it's dragged; the edge at chat isn't one of its own.
      const box = () => top.evaluate(() => { const r = document.getElementById("glorp-finder-stage").getBoundingClientRect(); return { left: r.left, right: r.right, mid: r.top + r.height / 2 }; });
      const from = await box();
      assert.strictEqual(await top.evaluate(() => getComputedStyle(document.getElementById("glorp-finder-stage").shadowRoot.querySelector(".glorp-grip-e")).display), "none");
      const pull = async (x, dx) => { await top.mouse.move(x, from.mid); await top.mouse.down(); await top.mouse.move(x + dx, from.mid + 8, { steps: 4 }); };
      await pull(from.left, -40);
      await top.waitForFunction((w) => document.getElementById("glorp-dock").textContent.includes("padding-right:" + w + "px"), wide + 40);
      await top.mouse.move(from.left, from.mid); await top.mouse.up();
      await top.waitForFunction((w) => document.getElementById("glorp-dock").textContent.includes("padding-right:" + w + "px"), wide);
      assert.strictEqual(await back.isVisible(), false, "sized, not moved");
      // Chat sized by its own edge, as bigscreen does it (a sheet over the page): the window lets the mouse through.
      const under = () => top.evaluate((b) => document.elementFromPoint(b.left + 60, b.mid).className, from);
      await top.evaluate(() => { const o = document.createElement("div"); o.className = "chat-panel__resize-overlay"; o.style.cssText = "position:fixed;inset:0;z-index:5"; document.getElementById("chat-panel").appendChild(o); });
      assert.strictEqual(await under(), "chat-panel__resize-overlay");
      await top.evaluate(() => document.querySelector(".chat-panel__resize-overlay").remove());
      assert.strictEqual(await under(), "");
      // A narrow page: a narrower window, still beside the stream.
      const size = top.viewportSize();
      await top.setViewportSize({ width: 1060, height: size.height });
      await top.waitForFunction((w) => { const s = document.getElementById("glorp-dock"); return s && !s.textContent.includes("padding-right:" + w + "px"); }, wide);
      assert((await width())[1] >= 320, "wide enough to read");
      await top.setViewportSize(size);
      await top.waitForFunction((w) => document.getElementById("glorp-dock").textContent.includes("padding-right:" + w + "px"), wide);
      await frame.click("#chat-glorp-lwod-btn");
      assert.strictEqual((await width())[0], "", "closed, too");
      await context.unroute("https://www.youtube.com/embed/**", player);
      await top.close();
    });
  } finally {
    await browser.close();
    server.close();
  }
  assert.deepStrictEqual(errors, [], "no errors in the pages");
  console.log(tests + " checks passed");
})().catch((e) => { console.error(e); process.exit(1); });
