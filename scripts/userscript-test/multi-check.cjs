// Several streams at once and floating chat ("Several streams at once (bigscreen)" and
// "Floating chat" in pages/userscript/glorp.user.js), in headless Chromium on a stand-in
// bigscreen page with the site's cinema-mode layout rules. Players are answered here: every
// player address gets a page that shows its own address, so nothing goes to Twitch, Kick or
// YouTube.
//   node scripts/userscript-test/multi-check.cjs <path to playwright>
// Checks:
// 1. Two streams added: two players, muted by their addresses, Twitch's told bigscreen's hosts.
// 2. "strip": the main player across the top, the others in a row under it.
// 2b. "strip": the line between the main one and the row sizes the row, kept; a double-click puts it back.
// 2c. "side": the others in a column to the main one's right; the line sizes the column.
// 3. "grid": all four the same size; its lines size the columns and rows, kept, put back by a double-click.
// 3b. "grid" with three: the first across the top, no empty corner.
// 3c. A player dragged by its bar onto another, the main one too: they swap places, none loads again; kept.
// 4. "float": over the main one, moved by the bar and sized from the corner, kept.
// 5. The main stream picked from the list: its own player beside it goes (no double).
// 6. The speaker on one: it becomes the main stream, the old main takes its place.
// 7. Sound from every stream: the players are made again, unmuted.
// 8. A narrow window: the players are taken out, and come back.
// 9. The main stream on the list too (picked from it): it isn't counted among the 3 beside it.
// 10. The speaker with no stream in the hash (the site's own pick): what its player plays takes
//     the speaker's place, the third stays.
// 4b. "float": the size button goes small, medium, large; let go near the window's edge, it goes to it.
// 11. The bar above chat: the layout button goes round the four, the floating chat button
//     turns it on and off, the slider sets the background behind chat; each shows only where
//     it means something. Floating players' own sliders: how see-through each is, kept.
// 12. Alt held: the players' bars step aside, floating ones let clicks through to the main one.
// 13. A stream picked in bigscreen's list: the main one goes beside it; with no room, it closes.
// 14. The speaker with the main stream on a player that can't start muted (Linkers): it keeps
//     its place beside, without a player, until "Load it anyway" (kept over a reload).
//     Linkers' player read back from its address.
// 15. Floating chat: moved by its bar, not by its buttons; sized from every edge and corner;
//     kept; no Swap button.
"use strict";
const fs = require("fs");
const path = require("path");
const http = require("http");
const assert = require("assert");

const pwPath = process.argv[2];
if (!pwPath) { console.error("usage: multi-check.cjs <playwright>"); process.exit(2); }
const { chromium } = require(pwPath);
const src = fs.readFileSync(path.join(__dirname, "..", "..", "pages/userscript/glorp.user.js"), "utf8");
const cut = (from, to) => {
  const a = src.indexOf(from), b = src.indexOf(to, a);
  assert(a > 0 && b > a, from.trim() + " is in the userscript");
  return src.slice(a, b);
};
const strings = (text) => text.split("\n").map((l) => (/"(.*)"/.exec(l) || [])[1] || "").join("").replace(/\\'/g, "'");
const code = "(function () {\n\"use strict\";\n" +
  "var state = { settings: {}, local: JSON.parse(localStorage.getItem('test-local') || '{}') };\n" +
  "function save() { localStorage.setItem('test-local', JSON.stringify(state.local)); }\n" +
  "function guard(n, f) { return f; }\nfunction diag() {}\nfunction shadeText(v) { return String(v); }\nfunction setTip(n, t) { n.title = t; return n; }\n" +
  "function headerBottom() { return 0; }\nfunction placeGlow() {}\nfunction applyOverlay() { markOverlayButton(); }\n" +
  "var SIDE_BY_SIDE_QUERY = '(orientation: landscape) and (min-width: 40.0625rem)';\n" +
  "function apply() { applyOverlay(); applyMulti(); placeFloatChat(); }\n" +
  cut("  // Chat beside the stream or under it.", "  // When chat's message area fades:") +
  cut("  // Lucide's picture-in-picture-2", "  var cinemaFollow") +
  cut("  // Chat over the stream, Alt held", "  // The event bar's tiles") +
  cut("  function el(tag, attrs, children) {", "  // Glorp's settings open over the whole page") +
  cut("  function radioFraction(", "  // ---- end of DGG Radio: place") +
  cut("  // ---- Floating chat", "  /** #rrggbb as rgba()") +
  cut("  // ---- Several streams at once", "  // ---- Bigscreen's stream: Destiny on Kick") +
  "window.glorpTest = { setMulti: setMulti, applyMulti: applyMulti, multiMain: multiMain, multiUrl: multiUrl, state: function () { return state; } };\n" +
  // The floating rules apply only while chat floats, as the userscript writes them only then.
  "if (state.local.overlayFloat) { document.getElementById('test-float').media = 'all'; mountFloatChat(document.getElementById('bigscreen-layout')); placeFloatChat(); }\n" +
  "mountOverlayButton();\napplyMulti();\n})();\n";
const floatCss = strings(cut('          // Floating: where it was put', '          "#bigscreen-layout>#chat-panel{position:absolute;top:"'));
const movingCss = strings(cut('      // Something being moved or sized', '      "#chat-controls{container-type'));
// The rules always on bigscreen's page, after the overlay's (the grips hidden unless chat floats).
const baseCss = (/"(#glorp-overlay\.glorp-overlay-off[^"]*)"/.exec(src) || [])[1];
assert(baseCss, "the overlay button's rules are in the userscript");

// Bigscreen in cinema mode, as its stylesheet lays it out (the rules that place the player).
const TOP = `<!doctype html><meta charset="utf-8"><style>
html,body{margin:0;height:100%}body{display:flex;flex-direction:column}
.bigscreen-layout{display:flex;flex:1;overflow:hidden;position:relative}
.stream-panel{display:flex;position:relative;flex:1;flex-direction:column;contain:layout}
.stream-panel__wrap{display:flex;flex:1;flex-direction:column;justify-content:center;align-items:center;padding:2rem}
.stream-panel__embed{position:relative;z-index:3;aspect-ratio:16/9;height:100%}
.stream-panel__embed .embed-frame{width:100%;height:100%;border:0;display:block}
.stream-panel--theater .stream-panel__wrap{position:absolute;z-index:2;width:100%;height:100%;padding:0}
.stream-panel--theater .stream-panel__embed{position:absolute;margin:auto;inset:0;aspect-ratio:16/9;width:unset;max-width:100%;height:unset;max-height:100%}
#chat-panel{display:flex;flex-direction:column;width:300px;position:relative}
.header{z-index:1;height:60px;background:#222}.navbar-root{position:relative;z-index:2;height:100%}
#chat-panel-embeds{z-index:6;min-height:33px;background:#333}
#chat-controls{height:32px;display:flex;gap:4px;background:#111}#chat-controls button{width:32px}
:is(#glorp-overlay,#glorp-chat-float,#glorp-multi-layout-btn)[hidden]{display:none}#chat-wrap{flex:1;display:flex}#chat-wrap iframe{flex:1;border:0}
</style><style id="test-float" media="not all">${floatCss}</style><style>${baseCss}${movingCss}</style>
<div class="streams-metadata" data-twitch-parents='["www.destiny.gg","stage.destiny.gg"]'></div>
<div id="bigscreen-layout" class="bigscreen-layout"><div id="stream-panel" class="stream-panel stream-panel--theater">
<header class="header"><div class="navbar-root"></div></header>
<div id="stream-wrap" class="stream-panel__wrap"><div id="embed" class="stream-panel__embed"><iframe class="embed-frame" src="https://player.kick.com/destiny?autoplay=true"></iframe></div></div></div>
<div id="chat-panel"><div id="chat-controls"><button id="popout">P</button><button id="swap">S</button><span style="flex:1"></span></div>
<div id="chat-panel-embeds">
<a class="embed-link" href="#twitch/somebody" data-platform="twitch" data-id="somebody"><span class="embed-link__text">Somebody</span></a>
<a class="embed-link" href="#angelthump/nuddel" data-platform="angelthump" data-id="nuddel"><span class="embed-link__text">nuddel</span></a>
<a class="embed-link" href="#kick/fresh" data-platform="kick" data-id="fresh"><span class="embed-link__text">Fresh</span></a>
<a class="embed-link" data-platform="kick" data-id="another"><span class="embed-link__text">Another</span></a>
<a class="embed-link" data-platform="youtube" data-id="AAAAAAAAAAA"><span class="embed-link__text">A Channel</span></a>
</div><div id="chat-wrap"><iframe src="/chat"></iframe></div></div></div>
<script src="/multi.js"></script>`;
const PLAYER = `<!doctype html><body style="margin:0;background:#036;color:#fff;font:10px sans-serif"><script>document.body.textContent = location.href</script>`;

(async () => {
  const site = await new Promise((ok) => {
    const s = http.createServer((q, r) => {
      const body = q.url === "/multi.js" ? code : q.url === "/chat" ? "<body style='background:#222'>" : q.url.startsWith("/bigscreen") ? TOP : null;
      if (body == null) { r.writeHead(404); r.end(); return; }
      r.writeHead(200, { "content-type": q.url.endsWith(".js") ? "text/javascript" : "text/html" });
      r.end(body);
    }).listen(0, "127.0.0.1", () => ok(s));
  });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route(/^https:\/\//, (route) => route.fulfill({ status: 200, contentType: "text/html", body: PLAYER }));
  const page = await ctx.newPage();
  const base = "http://127.0.0.1:" + site.address().port + "/bigscreen";
  let failed = 0;
  const check = async (name, f) => {
    try { await f(); console.log("ok   " + name); } catch (e) { failed++; console.log("FAIL " + name + ": " + e.message); }
  };
  const tiles = () => page.evaluate(() => Array.from(document.querySelectorAll("#stream-wrap>.glorp-tile")).map((t) => {
    const r = t.getBoundingClientRect();
    return { key: t.dataset.key, src: (t.querySelector("iframe") || {}).src || "", x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) };
  }));
  const main = () => page.evaluate(() => { const r = document.getElementById("embed").getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; });
  const local = (o) => page.evaluate((o) => { const s = glorpTest.state(); Object.assign(s.local, o); localStorage.setItem("test-local", JSON.stringify(s.local)); glorpTest.applyMulti(); }, o);

  await page.goto(base);
  await page.evaluate(() => localStorage.clear());

  await check("two streams added: muted players, Twitch told bigscreen's hosts", async () => {
    await page.evaluate(() => { glorpTest.setMulti("twitch/somebody", true); glorpTest.setMulti("kick/another", true); });
    const t = await tiles();
    assert.deepStrictEqual(t.map((x) => x.key), ["twitch/somebody", "kick/another"]);
    assert.strictEqual(t[0].src, "https://player.twitch.tv/?channel=somebody&parent=www.destiny.gg&parent=stage.destiny.gg&muted=true");
    assert.strictEqual(t[1].src, "https://player.kick.com/another?autoplay=true&muted=true");
    assert.strictEqual(await page.evaluate(() => document.querySelector(".glorp-tile .glorp-tile-name").textContent), "Somebody");
  });
  await check("DGG Radio's stream beside the main one: with its sound while only the main one has it, unless turned off", async () => {
    const src = (k) => page.evaluate((k) => document.querySelector('.glorp-tile[data-key="' + k + '"] iframe').src, k);
    await local({ radioStream: "kick/another" });
    assert(!/muted/.test(await src("kick/another")), "the station's stream: " + await src("kick/another"));
    assert(/muted=true/.test(await src("twitch/somebody")), "the others muted");
    await local({ multiRadioLoud: false });
    assert(/muted=true/.test(await src("kick/another")), "turned off: muted like the others");
    await local({ multiRadioLoud: true, radioStream: null });
    assert(/muted=true/.test(await src("kick/another")));
  });
  await check("strip: the main one across the top, the others in a row under it", async () => {
    const m = await main(), t = await tiles();
    assert(m.w > 900 && m.y < 5, "main wide at the top: " + JSON.stringify(m));
    t.forEach((x) => assert(x.y >= m.y + m.h, "under the main one: " + JSON.stringify(x)));
    assert(Math.abs(t[0].y - t[1].y) < 2 && t[1].x > t[0].x, "side by side");
  });
  await check("strip: the line between them sizes the row, kept; a double-click puts it back", async () => {
    const before = (await tiles())[0];
    const line = await page.evaluate(() => { const r = document.querySelector("#stream-wrap>.glorp-split").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    assert(Math.abs(line.y - (before.y - 2)) < 4, "the line between them: " + JSON.stringify([line, before]));
    await page.mouse.move(line.x, line.y);
    await page.mouse.down(); await page.mouse.move(line.x, line.y - 100, { steps: 5 }); await page.mouse.up();
    const after = (await tiles())[0];
    assert(Math.abs(after.h - (before.h + 100)) < 4 && Math.abs(after.y - (before.y - 100)) < 4, "the row taller: " + JSON.stringify([before, after]));
    await page.reload();
    assert(Math.abs((await tiles())[0].h - after.h) < 3, "kept");
    const again = await page.evaluate(() => { const r = document.querySelector("#stream-wrap>.glorp-split").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await page.mouse.dblclick(again.x, again.y);
    assert(Math.abs((await tiles())[0].h - before.h) < 3, "put back");
  });
  await check("side: the main one big, the others in a column to its right; the line sizes the column", async () => {
    await local({ multiLayout: "side" });
    const m = await main(), t = await tiles();
    t.forEach((x) => assert(x.x >= m.x + m.w, "right of the main one: " + JSON.stringify([m, x])));
    assert(t[1].y > t[0].y && Math.abs(t[0].x - t[1].x) < 2, "one above the other");
    assert(m.w > t[0].w * 2.5, "the main one big");
    const line = await page.evaluate(() => { const r = document.querySelector("#stream-wrap>.glorp-split").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    assert(Math.abs(line.x - (t[0].x - 2)) < 4, "the line between them");
    await page.mouse.move(line.x, line.y);
    await page.mouse.down(); await page.mouse.move(line.x - 100, line.y, { steps: 5 }); await page.mouse.up();
    const after = (await tiles())[0];
    assert(Math.abs(after.w - (t[0].w + 100)) < 4, "the column wider: " + JSON.stringify([t[0], after]));
    assert(await page.evaluate(() => glorpTest.state().local.multiSplit.side > 0.24));
    await local({ multiLayout: "strip", multiSplit: {} });
  });
  await check("grid: all the same size", async () => {
    await page.evaluate(() => glorpTest.setMulti("youtube/AAAAAAAAAAA", true));
    await local({ multiLayout: "grid" });
    const m = await main(), t = await tiles();
    assert.strictEqual(t.length, 3);
    t.forEach((x) => { assert(Math.abs(x.w - m.w) < 2 && Math.abs(x.h - m.h) < 2, "same size: " + JSON.stringify([m, x])); });
    assert(t[0].x > m.x && Math.abs(t[0].y - m.y) < 2 && t[1].y > m.y, "two across, then the next row");
    assert(t[2].src.endsWith("/embed/AAAAAAAAAAA?autoplay=1&playsinline=1&mute=1"), t[2].src);
  });
  const lineAt = (axis, at) => page.evaluate(([a, n]) => { const l = document.querySelector('#stream-wrap>.glorp-split[data-axis="' + a + '"][data-at="' + n + '"]'); if (!l) return null; const r = l.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; }, [axis, at]);
  const dragTo = async (from, x, y) => { await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(x, y, { steps: 6 }); await page.mouse.up(); };
  // Marks every player's document, so one that loads again is seen.
  const mark = () => Promise.all(page.frames().slice(1).map((f) => f.evaluate(() => { window.stayed = true; }).catch(() => {})));
  const stayed = async () => (await Promise.all(page.frames().slice(1).map((f) => f.evaluate(() => window.stayed === true).catch(() => null)))).filter((x) => x !== null);
  await check("grid: its lines size the columns and rows, kept; a double-click puts them back", async () => {
    const m = await main(), t = await tiles(), col = await lineAt("col", 1), row = await lineAt("row", 1);
    assert(col && row && Math.abs(col.x - (m.x + m.w + 2)) < 3 && Math.abs(row.y - (m.y + m.h + 2)) < 3, "in the gaps: " + JSON.stringify([m, col, row]));
    await dragTo({ x: col.x, y: m.y + 40 }, col.x + 120, m.y + 40);
    let now = await main();
    assert(Math.abs(now.w - (m.w + 120)) < 4, "wider: " + JSON.stringify([m, now]));
    assert(Math.abs((await tiles())[1].w - now.w) < 2, "the one under it too");
    await dragTo({ x: m.x + 40, y: row.y }, m.x + 40, row.y - 80);
    now = await main();
    assert(Math.abs(now.h - (m.h - 80)) < 4, "lower: " + JSON.stringify([m, now]));
    await dragTo(await lineAt("col", 1), 5000, row.y);
    assert((await tiles())[0].w > 60, "never dragged shut");
    await page.reload();
    await tiles();
    assert(Math.abs((await main()).h - now.h) < 3, "kept over a reload");
    const l = await lineAt("row", 1);
    await page.mouse.dblclick(l.x, l.y);
    now = await main();
    assert(Math.abs(now.w - m.w) < 3 && Math.abs(now.h - m.h) < 3, "put back");
    assert.strictEqual(t.length, 3);
  });
  await check("a player dragged onto another swaps places with it, the main one too; none loads again", async () => {
    const m = await main(), t = await tiles();
    await mark();
    const bar = (x) => ({ x: x.x + 40, y: x.y + 8 });
    await dragTo(bar(t[2]), t[0].x + t[0].w / 2, t[0].y + t[0].h / 2);
    let now = await tiles();
    assert(Math.abs(now[2].x - t[0].x) < 2 && Math.abs(now[2].y - t[0].y) < 2 && Math.abs(now[0].x - t[2].x) < 2 && Math.abs(now[0].y - t[2].y) < 2, "the two swapped: " + JSON.stringify([t, now]));
    await dragTo(bar(now[1]), m.x + m.w / 2, m.y + m.h / 2);
    const m2 = await main(), n2 = (await tiles())[1];
    assert(Math.abs(n2.x - m.x) < 2 && Math.abs(n2.y - m.y) < 2, "one in the main one's place");
    assert(Math.abs(m2.x - now[1].x) < 2 && Math.abs(m2.y - now[1].y) < 2, "and the main one in its");
    const s = await stayed();
    assert(s.length >= 3 && s.every(Boolean), "no player loaded again: " + JSON.stringify(s));
    assert.strictEqual(await page.evaluate(() => document.getElementById("glorp-swap")), null);
    // The same places in the other layouts: the first is the big one.
    await local({ multiLayout: "side" });
    assert((await tiles())[1].w > (await main()).w * 2, "the one in the first place is big beside the others");
    const line = await lineAt("col", 1), before = (await main()).w;
    await dragTo(line, line.x - 60, line.y);
    assert(Math.abs((await main()).w - before - 60) < 4, "and the line still sizes the small ones");
    await page.reload();
    await tiles();
    assert((await tiles())[1].w > (await main()).w * 2, "kept over a reload");
    // Let go over nothing: nothing changes.
    const order = await page.evaluate(() => JSON.stringify(glorpTest.state().local.multiOrder));
    const small = (await tiles())[0];
    await dragTo(bar(small), 1200, 600); // over chat
    assert.strictEqual(await page.evaluate(() => JSON.stringify(glorpTest.state().local.multiOrder)), order);
    await page.evaluate(() => { delete glorpTest.state().local.multiOrder; });
    await local({ multiLayout: "grid", multiSplit: {} });
  });
  await check("grid with three: the first across the top, the others under it, no empty corner", async () => {
    await page.evaluate(() => glorpTest.setMulti("youtube/AAAAAAAAAAA", false));
    const m = await main(), t = await tiles(), room = await page.evaluate(() => document.getElementById("stream-wrap").getBoundingClientRect().width);
    assert.strictEqual(t.length, 2);
    assert(Math.abs(m.w - room) < 2, "across: " + JSON.stringify([m, room]));
    assert(Math.abs(t[0].y - t[1].y) < 2 && t[0].y >= m.y + m.h && Math.abs(t[0].w + t[1].w + 4 - room) < 3, "two under it: " + JSON.stringify(t));
    const col = await lineAt("col", 1);
    assert(col.y > m.y + m.h && Math.abs(col.x - (t[1].x - 2)) < 3, "the line between those two only");
    await page.evaluate(() => glorpTest.setMulti("youtube/AAAAAAAAAAA", true));
  });
  await check("float: over the main one, moved by the bar, sized from the corner, kept", async () => {
    await local({ multiLayout: "float" });
    let t = await tiles();
    const m = await main();
    assert(t.every((x) => Math.abs(x.h - x.w * 9 / 16) < 2), "16:9");
    assert(t[0].x >= 0 && t[0].y + t[0].h <= 720, "on screen");
    await page.mouse.move(t[0].x + t[0].w / 2, t[0].y + t[0].h / 2); // the bar shows on hover
    await page.mouse.move(t[0].x + 40, t[0].y + 8);
    await page.mouse.down(); await page.mouse.move(t[0].x + 140, t[0].y - 92, { steps: 5 }); await page.mouse.up();
    let after = (await tiles())[0];
    assert(Math.abs(after.x - (t[0].x + 100)) < 3 && Math.abs(after.y - (t[0].y - 100)) < 3, "moved: " + JSON.stringify([t[0], after]));
    await page.mouse.move(after.x + after.w - 5, after.y + after.h - 5);
    await page.mouse.down(); await page.mouse.move(after.x + after.w + 95, after.y + after.h + 50, { steps: 5 }); await page.mouse.up();
    const sized = (await tiles())[0];
    assert(Math.abs(sized.w - (after.w + 100)) < 3 && Math.abs(sized.h - sized.w * 9 / 16) < 2, "sized: " + JSON.stringify([after, sized]));
    const room = await page.evaluate(() => document.getElementById("stream-wrap").getBoundingClientRect().width);
    assert(Math.abs(m.w - room) < 2, "the main one keeps the stream's whole width: " + JSON.stringify([m, room]));
    await page.reload();
    const back = (await tiles())[0];
    assert(Math.abs(back.x - sized.x) < 3 && Math.abs(back.y - sized.y) < 3 && Math.abs(back.w - sized.w) < 3, "kept: " + JSON.stringify([sized, back]));
    // Over the docked chat, as the radio card goes: on top of it there, and kept. bigscreen's
    // stream panel has contain:layout, which on the real page put a fixed player a chat's
    // width off (chat on the left) and under chat; it's dropped while players float.
    assert.strictEqual(await page.evaluate(() => getComputedStyle(document.getElementById("stream-panel")).contain), "none", "the stream panel holds nothing in");
    const chatX = await page.evaluate(() => document.getElementById("chat-panel").getBoundingClientRect().left);
    await page.evaluate(() => { document.querySelector('.glorp-tile[data-key="twitch/somebody"]').style.zIndex = "99"; });
    await page.mouse.move(back.x + back.w / 2, back.y + back.h / 2);
    await page.mouse.move(back.x + 40, back.y + 8);
    await page.mouse.down(); await page.mouse.move(chatX - 100 + 40, back.y + 8, { steps: 8 }); await page.mouse.up();
    const over = (await tiles())[0];
    assert(Math.abs(over.x - (chatX - 100)) < 3, "over the chat: " + JSON.stringify([chatX, over]));
    const onTop = await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y).closest(".glorp-tile"), [chatX + 80, over.y + over.h / 2]);
    assert(onTop, "on top of chat there");
    await page.reload();
    const still = (await tiles())[0];
    // Every player over the strip at the top of chat (6) from the start, and after one is moved.
    const zs = () => page.evaluate(() => [...document.querySelectorAll(".glorp-tile")].map((t) => +getComputedStyle(t).zIndex).sort());
    assert((await zs()).every((z) => z > 6 && z < 20), "over chat's strip, under chat over the stream: " + await zs());
    assert(Math.abs(still.x - over.x) < 3 && Math.abs(still.y - over.y) < 3, "kept over the chat: " + JSON.stringify([over, still]));
    // Over the strip of open streams at the top of chat (#chat-panel-embeds, a flex item at
    // z-index 6, as on the real page) and the site's header (its own layer at 1).
    await page.evaluate(() => { document.querySelector('.glorp-tile[data-key="twitch/somebody"]').style.zIndex = "9"; });
    await page.mouse.move(still.x + still.w / 2, still.y + still.h / 2);
    await page.mouse.move(still.x + 40, still.y + 8);
    await page.mouse.down(); await page.mouse.move(still.x + 40 + (chatX - 200 - still.x), 18, { steps: 8 }); await page.mouse.up();
    const up = (await tiles())[0];
    assert.deepStrictEqual(await zs(), [7, 8, 9], "the one moved on top, all over chat's strip");
    const strip = await page.evaluate(() => { const r = document.getElementById("chat-panel-embeds").getBoundingClientRect(); return { x: r.left, y: r.top + r.height / 2 }; });
    assert(up.y < 20 && up.x < strip.x + 20 && up.x + up.w > strip.x + 60, "over the strip: " + JSON.stringify([up, strip]));
    const at = (x, y) => page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e.closest(".glorp-tile") ? "player" : e.closest("#chat-panel-embeds") ? "strip" : e.closest(".header") ? "header" : e.tagName; }, [x, y]);
    assert.strictEqual(await at(strip.x + 40, strip.y), "player", "over the strip of open streams");
    assert.strictEqual(await at(up.x + 30, 45), "player", "over the header");
    // Back where they start, off chat's buttons, for the checks after this one.
    await local({ multiPos: {} });
  });
  await check("float: the size button goes small, medium, large; let go near an edge, it goes to it", async () => {
    const one = '.glorp-tile[data-key="twitch/somebody"]';
    const size = () => page.evaluate((s) => { const b = document.querySelector(s + " .glorp-tile-size"); return { text: b.textContent, shown: getComputedStyle(b).display !== "none" }; }, one);
    const width = async () => (await tiles()).find((x) => x.key === "twitch/somebody").w;
    assert((await size()).shown, "the size button, floating");
    const seen = [];
    for (let i = 0; i < 3; i++) {
      await page.evaluate((s) => document.querySelector(s + " .glorp-tile-size").click(), one);
      seen.push((await size()).text + " " + await width());
    }
    const w = seen.map((x) => Number(x.split(" ")[1]));
    assert.deepStrictEqual(seen.map((x) => x[0]), ["L", "S", "M"], seen.join());
    assert(Math.abs(w[0] - 1280 * 0.45) < 3 && Math.abs(w[1] - 1280 * 0.2) < 3 && Math.abs(w[2] - 1280 * 0.3) < 3, seen.join());
    const t = (await tiles()).find((x) => x.key === "twitch/somebody");
    await page.mouse.move(t.x + t.w / 2, t.y + t.h / 2);
    await page.mouse.move(t.x + 40, t.y + 8);
    await page.mouse.down(); await page.mouse.move(40 + 15, 8 + 12, { steps: 6 }); await page.mouse.up();
    const snapped = (await tiles()).find((x) => x.key === "twitch/somebody");
    assert(snapped.x === 0 && snapped.y === 0, "in the corner: " + JSON.stringify(snapped));
  });
  await check("the main stream picked from the list: no second player of it", async () => {
    await page.evaluate(() => { location.hash = "kick/another"; });
    await page.waitForTimeout(100);
    assert.deepStrictEqual((await tiles()).map((x) => x.key), ["twitch/somebody", "youtube/AAAAAAAAAAA"]);
    await page.evaluate(() => { history.replaceState(null, "", location.pathname); glorpTest.applyMulti(); });
    assert.strictEqual((await tiles()).length, 3);
  });
  await check("the speaker on one: it becomes the main one, the old main takes its place", async () => {
    await page.evaluate(() => { location.hash = "kick/another"; });
    await page.waitForTimeout(100);
    await page.evaluate(() => document.querySelector('.glorp-tile[data-key="twitch/somebody"] .glorp-tile-swap').click());
    await page.waitForTimeout(100);
    assert.strictEqual(await page.evaluate(() => location.hash), "#twitch/somebody");
    // They change places on the list; the new main one stays on it, to come back beside.
    assert.deepStrictEqual(await page.evaluate(() => glorpTest.state().local.multiEmbeds), ["kick/another", "twitch/somebody", "youtube/AAAAAAAAAAA"]);
    assert.deepStrictEqual((await tiles()).map((x) => x.key).sort(), ["kick/another", "youtube/AAAAAAAAAAA"]);
  });
  await check("the main stream on the list isn't counted among the 3 beside it", async () => {
    await page.evaluate(() => glorpTest.setMulti("kick/third", true));
    assert.deepStrictEqual((await tiles()).map((x) => x.key).sort(), ["kick/another", "kick/third", "youtube/AAAAAAAAAAA"]);
    await page.evaluate(() => glorpTest.setMulti("kick/fourth", true));
    assert.strictEqual((await tiles()).length, 3, "no fourth beside it");
    await page.evaluate(() => glorpTest.setMulti("kick/third", false));
    assert.deepStrictEqual(await page.evaluate(() => glorpTest.state().local.multiEmbeds), ["kick/another", "twitch/somebody", "youtube/AAAAAAAAAAA"]);
  });
  await check("the speaker with the site's own pick: its stream takes the speaker's place, the third stays", async () => {
    await page.evaluate(() => { glorpTest.setMulti("twitch/somebody", false); history.replaceState(null, "", location.pathname); glorpTest.applyMulti(); });
    assert.deepStrictEqual((await tiles()).map((x) => x.key).sort(), ["kick/another", "youtube/AAAAAAAAAAA"]);
    await page.evaluate(() => document.querySelector('.glorp-tile[data-key="kick/another"] .glorp-tile-swap').click());
    await page.waitForTimeout(100);
    assert.strictEqual(await page.evaluate(() => location.hash), "#kick/another");
    assert.deepStrictEqual(await page.evaluate(() => glorpTest.state().local.multiEmbeds), ["kick/destiny", "youtube/AAAAAAAAAAA", "kick/another"]);
    assert.deepStrictEqual((await tiles()).map((x) => x.key).sort(), ["kick/destiny", "youtube/AAAAAAAAAAA"]);
  });
  await check("the bar above chat: layout goes round, floating chat on and off", async () => {
    const shown = (id) => page.evaluate((id) => !document.getElementById(id).hidden, id);
    assert.strictEqual(await shown("glorp-multi-layout-btn"), true, "layout: shown with streams beside the main one");
    assert.strictEqual(await shown("glorp-chat-float"), false, "floating chat: hidden while chat isn't over the stream");
    const layouts = [];
    for (let i = 0; i < 4; i++) {
      await page.click("#glorp-multi-layout-btn");
      layouts.push(await page.evaluate(() => glorpTest.state().local.multiLayout + " " + ["strip", "side", "grid", "float"].filter((c) => document.getElementById("stream-wrap").classList.contains("glorp-multi-" + c)).join()));
    }
    assert.deepStrictEqual(layouts, ["strip strip", "side side", "grid grid", "float float"]);
    await page.evaluate(() => { glorpTest.state().local.overlay = true; glorpTest.applyMulti(); });
    assert.strictEqual(await shown("glorp-chat-float"), true);
    await page.click("#glorp-chat-float");
    assert.strictEqual(await page.evaluate(() => glorpTest.state().local.overlayFloat), true);
    await page.click("#glorp-chat-float");
    assert.strictEqual(await page.evaluate(() => glorpTest.state().local.overlayFloat), false);
    assert.strictEqual(await shown("glorp-shade-quick"), true, "the background slider, with chat over the stream");
    await page.fill("#glorp-shade-quick", "50");
    assert.strictEqual(await page.evaluate(() => glorpTest.state().local.overlayShade), 0.5);
    // A floating player's own slider: how see-through it is, kept; none in the other layouts.
    const fadeShown = () => page.evaluate(() => getComputedStyle(document.querySelector(".glorp-tile-fade")).display !== "none");
    assert.strictEqual(await fadeShown(), true, "floating: the slider");
    const T = '.glorp-tile[data-key="youtube/AAAAAAAAAAA"]';
    await page.evaluate((T) => { const f = document.querySelector(T + " .glorp-tile-fade"); f.value = "40"; f.dispatchEvent(new Event("input", { bubbles: true })); }, T);
    await page.waitForTimeout(250);
    assert.strictEqual(await page.evaluate((T) => getComputedStyle(document.querySelector(T)).opacity, T), "0.4");
    await page.reload();
    await page.waitForTimeout(250);
    assert.strictEqual(await page.evaluate((T) => getComputedStyle(document.querySelector(T)).opacity, T), "0.4", "kept");
    assert.strictEqual(await page.evaluate((T) => document.querySelector(T + " .glorp-tile-fade").value, T), "40");
    await local({ multiLayout: "grid" });
    assert.strictEqual(await fadeShown(), false, "grid: no slider");
    assert.strictEqual(await page.evaluate((T) => getComputedStyle(document.querySelector(T)).opacity, T), "1");
    await local({ multiLayout: "float", multiOpacity: {} });
    await page.evaluate(() => { glorpTest.state().local.overlay = true; glorpTest.applyMulti(); });
    await page.evaluate(() => { glorpTest.state().local.overlay = false; glorpTest.state().local.multiEmbeds = []; glorpTest.applyMulti(); });
    assert.strictEqual(await shown("glorp-multi-layout-btn"), false, "layout: hidden with none beside the main one");
    await page.evaluate(() => { glorpTest.setMulti("twitch/somebody", true); glorpTest.setMulti("youtube/AAAAAAAAAAA", true); });
  });
  await check("Alt held: bars step aside, floating players let clicks through to the main one", async () => {
    const t = (await tiles())[0];
    const under = () => page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e.closest(".glorp-tile") ? "tile" : e.closest("#embed") ? "main" : e.tagName; }, [t.x + t.w / 2, t.y + t.h / 2]);
    assert.strictEqual(await under(), "tile");
    await page.mouse.move(t.x + t.w / 2, t.y + 8);
    await page.keyboard.down("Alt");
    await page.mouse.move(t.x + t.w / 2 + 2, t.y + 9);
    assert.strictEqual(await page.evaluate(() => document.documentElement.hasAttribute("data-glorp-pass")), true);
    assert.strictEqual(await page.evaluate(() => getComputedStyle(document.querySelector(".glorp-tile-bar")).display), "none");
    assert.strictEqual(await under(), "main");
    await page.keyboard.up("Alt");
    assert.strictEqual(await under(), "tile");
  });
  await check("sound from every stream: players made again, unmuted", async () => {
    await local({ multiSound: "all" });
    const t = await tiles();
    assert(t.every((x) => !/mute/.test(x.src)), JSON.stringify(t.map((x) => x.src)));
  });
  await check("a narrow window: players out, then back", async () => {
    await page.setViewportSize({ width: 500, height: 800 });
    await page.waitForTimeout(100);
    assert.strictEqual((await tiles()).length, 0);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.waitForTimeout(100);
    assert.strictEqual((await tiles()).length, 2);
  });
  await check("a stream picked in bigscreen's list: the main one goes beside it", async () => {
    assert.strictEqual(await page.evaluate(() => location.hash), "#kick/another");
    await page.click('a.embed-link[data-id="nuddel"]');
    await page.waitForTimeout(100);
    assert.strictEqual(await page.evaluate(() => location.hash), "#angelthump/nuddel");
    assert.deepStrictEqual(await page.evaluate(() => glorpTest.state().local.multiEmbeds), ["twitch/somebody", "youtube/AAAAAAAAAAA", "kick/another", "angelthump/nuddel"]);
    assert.deepStrictEqual((await tiles()).map((x) => x.key), ["twitch/somebody", "youtube/AAAAAAAAAAA", "kick/another"]);
  });
  await check("the speaker with a main stream that can't start muted: its place kept, without a player", async () => {
    await local({ multiSound: "one" });
    await page.evaluate(() => document.querySelector('.glorp-tile[data-key="twitch/somebody"] .glorp-tile-swap').click());
    await page.waitForTimeout(100);
    assert.strictEqual(await page.evaluate(() => location.hash), "#twitch/somebody");
    assert.deepStrictEqual((await tiles()).map((x) => x.key).sort(), ["angelthump/nuddel", "kick/another", "youtube/AAAAAAAAAAA"]);
    assert.strictEqual(await page.evaluate(() => document.querySelector('.glorp-tile[data-key="angelthump/nuddel"]').style.order), "1", "in the speaker's place");
    const wait = await page.evaluate(() => { const t = document.querySelector('.glorp-tile[data-key="angelthump/nuddel"]'); return [!!t.querySelector("iframe"), t.textContent]; });
    assert.strictEqual(wait[0], false, "no player");
    assert(/Glorp can.t tell AngelThump.s player to start muted, so it waits here/.test(wait[1]), wait[1]);
    await page.mouse.move(10, 10);
    await page.click('.glorp-tile[data-key="angelthump/nuddel"] .glorp-tile-wait button');
    const played = () => tiles().then((t) => t.find((x) => x.key === "angelthump/nuddel").src);
    assert.strictEqual(await played(), "https://player.angelthump.com/?channel=nuddel");
    await page.reload();
    assert.strictEqual(await played(), "https://player.angelthump.com/?channel=nuddel", "kept over a reload");
    await page.evaluate(() => { history.replaceState(null, "", location.pathname); document.querySelector("#embed iframe").src = "https://player.angelthump.com/?channel=nuddel"; });
    assert.strictEqual(await page.evaluate(() => glorpTest.multiMain()), "angelthump/nuddel");
    await page.evaluate(() => { document.querySelector("#embed iframe").src = "https://player.kick.com/destiny?autoplay=true"; location.hash = "twitch/somebody"; });
    await page.waitForTimeout(100);
  });
  await check("Linkers starts muted by its address beside the main stream, with sound as the main one", async () => {
    assert.strictEqual(await page.evaluate(() => glorpTest.multiUrl("linkers", "nuddel", true)), "https://linkers.ooo/streaming/embed/player/nuddel?autoplay=1&muted=1");
    assert.strictEqual(await page.evaluate(() => glorpTest.multiUrl("linkers", "nuddel", false)), "https://linkers.ooo/streaming/embed/player/nuddel?autoplay=1&muted=0");
    assert.strictEqual(await page.evaluate(() => glorpTest.multiUrl("angelthump", "nuddel", true)), null, "AngelThump still can't");
  });
  await check("a stream picked in the list with 3 beside: the main one closes", async () => {
    await page.click('a.embed-link[data-id="fresh"]');
    await page.waitForTimeout(100);
    assert.strictEqual(await page.evaluate(() => location.hash), "#kick/fresh");
    assert.deepStrictEqual(await page.evaluate(() => glorpTest.state().local.multiEmbeds), ["angelthump/nuddel", "youtube/AAAAAAAAAAA", "kick/another"]);
    assert.strictEqual((await tiles()).length, 3);
  });
  await check("floating chat: moved by its bar (not its buttons), sized from every edge and corner, kept", async () => {
    await page.evaluate(() => { const s = glorpTest.state(); s.local.overlayFloat = true; s.local.multiEmbeds = []; localStorage.setItem("test-local", JSON.stringify(s.local)); });
    await page.reload();
    const box = () => page.evaluate(() => { const r = document.getElementById("chat-panel").getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; });
    const a = await box();
    assert(a.w === 340 && Math.abs(a.h - 504) < 2 && a.x === 1280 - 340 - 16 && a.y === 16, "where it starts: " + JSON.stringify(a));
    assert((await main()).w > 1200, "the stream takes the whole width");
    await page.mouse.move(a.x + a.w - 20, a.y + 16);
    await page.mouse.down(); await page.mouse.move(a.x + a.w - 520, a.y + 116, { steps: 5 }); await page.mouse.up();
    const b = await box();
    assert(Math.abs(b.x - (a.x - 500)) < 3 && Math.abs(b.y - (a.y + 100)) < 3, "moved: " + JSON.stringify([a, b]));
    await page.mouse.move(b.x + 10, b.y + 16); // on the Popout button
    await page.mouse.down(); await page.mouse.move(b.x + 200, b.y + 200, { steps: 5 }); await page.mouse.up();
    assert.deepStrictEqual(await box(), b, "not moved by a button");
    await page.mouse.move(b.x + b.w / 2, b.y + b.h / 2);
    await page.mouse.move(b.x + b.w, b.y + b.h);
    await page.mouse.down(); await page.mouse.move(b.x + b.w + 60, b.y + b.h - 100, { steps: 5 }); await page.mouse.up();
    const c = await box();
    assert(Math.abs(c.w - (b.w + 60)) < 3 && Math.abs(c.h - (b.h - 100)) < 3 && c.x === b.x, "sized: " + JSON.stringify([b, c]));
    await page.mouse.move(c.x, c.y + c.h);
    await page.mouse.down(); await page.mouse.move(c.x - 50, c.y + c.h, { steps: 5 }); await page.mouse.up();
    const d = await box();
    assert(Math.abs(d.x - (c.x - 50)) < 3 && Math.abs(d.w - (c.w + 50)) < 3, "sized from the left corner: " + JSON.stringify([c, d]));
    await page.mouse.move(d.x + d.w, d.y + d.h / 2);
    await page.mouse.down(); await page.mouse.move(d.x + d.w + 40, d.y + d.h / 2 + 30, { steps: 5 }); await page.mouse.up();
    const e1 = await box();
    assert(Math.abs(e1.w - (d.w + 40)) < 3 && e1.h === d.h && e1.x === d.x, "sized from the right edge, width only: " + JSON.stringify([d, e1]));
    await page.mouse.move(e1.x + e1.w / 2, e1.y);
    await page.mouse.down(); await page.mouse.move(e1.x + e1.w / 2 + 20, e1.y - 30, { steps: 5 }); await page.mouse.up();
    const e2 = await box();
    assert(Math.abs(e2.y - (e1.y - 30)) < 3 && Math.abs(e2.h - (e1.h + 30)) < 3 && e2.w === e1.w && e2.x === e1.x, "sized from the top edge: " + JSON.stringify([e1, e2]));
    assert.strictEqual(await page.evaluate(() => getComputedStyle(document.getElementById("swap")).display), "none", "no Swap button");
    await page.reload();
    const e = await box();
    assert(Math.abs(e.x - e2.x) < 3 && Math.abs(e.y - e2.y) < 3 && Math.abs(e.w - e2.w) < 3 && Math.abs(e.h - e2.h) < 3, "kept: " + JSON.stringify([e2, e]));
  });

  await browser.close();
  site.close();
  console.log(failed ? failed + " failed" : "all passed");
  process.exit(failed ? 1 : 0);
})();
