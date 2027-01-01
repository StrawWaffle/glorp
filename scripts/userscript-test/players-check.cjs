// Glorp in Kick's and AngelThump's players ("Stream players" in pages/userscript/glorp.user.js),
// against the real players in Chrome (headless; Chrome, not Playwright's Chromium, which
// can't play Kick's H.264). The page part goes in as the page starts, as the userscript puts it.
//   node scripts/userscript-test/players-check.cjs <path to playwright> <live Kick channel> [live AngelThump channel]
// A live AngelThump channel is looked up when none is given. Checks:
// 1. Kick: Glorp's controls in place of Kick's, the title, hiding when the mouse stops, keys in fullscreen,
//    the delay, catching up, rewinding into the recording, faster, back to live, a pause that
//    plays on from where it was, quality.
// 2. Kick in a frame of a stand-in bigscreen page: typing after a click on the player goes to chat's
//    frame (watchPlayerKeys); a screenshot and a 30 s clip, saved and
//    sent to chat, whose frame (the userscript's watchPlayerFiles) offers them for upload or
//    copies the screenshot on a click in the player;
//    closing goes on from the pause.
// 3. Kick with Kickstiny's mark on the page: Glorp says so and stays out.
// 4. AngelThump: Glorp's controls in place of its own, a server picked by hand carries the
//    stream, Fastest picks one; saved while paused; rewinding with pictures on the timeline.
// 5. AngelThump with Edge Picker's mark: Glorp says so, stays out, and moves no request.
// 6. Linkers, on a stand-in stream (ffmpeg's, through the real embed page): Glorp's own player
//    instead of Linkers', saving while paused past what the playlist lists, back to live.
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const [pwPath, kickChannel, atArg] = process.argv.slice(2);
if (!pwPath || !kickChannel) { console.error("usage: players-check.cjs <playwright> <kick channel> [angelthump channel]"); process.exit(2); }
const { chromium } = require(pwPath);
const src = fs.readFileSync(path.join(__dirname, "..", "..", "pages/userscript/glorp.user.js"), "utf8");
const a = src.indexOf("  // ---- Stream players: page\n"), b = src.indexOf("  // ---- end of Stream players: page\n");
assert(a > 0 && b > a, "the Stream players: page block is in the userscript");
const page = new Function(src.slice(a, b) + "\nreturn [catchUpRate, parseKickTime, clockText, edgeOf, edgeRewrite, chapterColor, liveChapters, hlsVariants, hlsPieces, hlsNumbered, hlsDated, hlsFull, hlsMerged, clipRequests, glorpPlayerPage];")().map(String).join("\n");

const CONFIG = { kick: true, at: true, catchUp: 1.5, behind: 3.5 };
function init(kind, before, config) {
  return (before || "") + "\nwindow.__seen = []; document.addEventListener('glorp-player-seen', function (e) { window.__seen.push(JSON.parse(e.detail).other); });\n" +
    page + "\nglorpPlayerPage(" + JSON.stringify(kind) + ");\n" +
    "document.dispatchEvent(new CustomEvent('glorp-player-config', { detail: " + JSON.stringify(JSON.stringify(config || CONFIG)) + " }));\n";
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
async function check(name, fn) {
  // ONLY=<words>: just the checks whose name has them.
  if (process.env.ONLY && name.indexOf(process.env.ONLY) < 0) return;
  try { await fn(); console.log("ok   " + name); } catch (e) { failed++; console.log("FAIL " + name + "\n     " + e.message); }
}
async function until(fn, ms, what) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error("timed out: " + what);
    await sleep(250);
  }
}

(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
  const context = await browser.newContext({ viewport: { width: 960, height: 540 }, acceptDownloads: true });
  try {
    const kickUrl = "https://player.kick.com/" + kickChannel + "?autoplay=true&muted=true";

    const status = (p) => p.evaluate(() => document.querySelector("#glorp-player .gp-status").textContent);
    // Moves the mouse over the player, so the bars show.
    const wake = async (p) => { await p.mouse.move(300 + Math.random() * 50, 200); await p.mouse.move(320 + Math.random() * 50, 210); };

    await check("Kick: resized across 768 px it stays muted, and at the volume set, with Glorp's controls and without", async () => {
      for (const on of [true, false]) {
        const p = await context.newPage();
        await p.setViewportSize({ width: 960, height: 540 });
        if (!process.env.NO_GLORP) await p.addInitScript(init("kick", "", Object.assign({}, CONFIG, { kick: on })));
        await p.goto(kickUrl);
        await until(() => p.evaluate(() => { const v = document.querySelector("video"); return v && !v.paused && v.readyState > 2; }), 30000, "it plays");
        await sleep(2000);
        const sound = () => p.evaluate(() => { const v = document.querySelector("video"); return [v.muted, Math.round(v.volume * 100)]; });
        const resize = async () => { for (const w of [700, 960, 600, 900]) { await p.setViewportSize({ width: w, height: 480 }); await sleep(400); } };
        const before = await sound();
        assert.strictEqual(before[0], true, "it starts muted");
        await resize();
        assert.deepStrictEqual(await sound(), before, "muted");
        if (on && !process.env.NO_GLORP) {
          await p.evaluate(() => { const r = document.querySelector("#glorp-player .gp-vol"); r.value = "0.2"; r.dispatchEvent(new Event("input", { bubbles: true })); });
          await until(async () => (await sound())[1] === 20, 3000, "20%");
          await resize();
          assert.deepStrictEqual(await sound(), [false, 20], "at 20%");
        }
        await p.close();
      }
    });
    await check("Kick: Glorp's controls instead of Kick's, title, delay, catching up, rewind, faster, back to live", async () => {
      const p = await context.newPage();
      await p.addInitScript(init("kick"));
      await p.goto(kickUrl);
      await until(() => p.evaluate(() => window.__seen.length > 0), 30000, "Glorp decided");
      assert.deepStrictEqual(await p.evaluate(() => window.__seen), [null]);
      await until(() => p.evaluate(() => !!document.getElementById("glorp-player")), 5000, "the controls");
      assert.strictEqual(await p.evaluate(() => getComputedStyle(document.querySelector("main .z-controls")).display), "none", "Kick's own controls are hidden");
      await until(async () => /^Live\s+\u00b7\s+[\d.]+ s behind/.test(await status(p)), 20000, "the delay shows");
      await until(() => p.evaluate(() => document.querySelector("#glorp-player .gp-channel").textContent.length > 0 && document.querySelector("#glorp-player .gp-title").textContent.length > 0), 15000, "the channel and the stream's title");
      // Destiny's stream: DGG DVR's LWOD chapters colour the timeline, and the one playing is named.
      if (kickChannel === "destiny") {
        await until(() => p.evaluate(() => document.querySelectorAll("#glorp-player .gp-seg").length > 0 && !document.querySelector("#glorp-player .gp-chap").hidden), 40000, "LWOD chapters on the timeline");
        console.log("     chapters: " + await p.evaluate(() => document.querySelectorAll("#glorp-player .gp-seg").length) + ", now: " + await p.evaluate(() => document.querySelector("#glorp-player .gp-chap").textContent));
      }
      // The bars: shown by moving the mouse, gone 3 s after it stops.
      await wake(p);
      assert.strictEqual(await p.evaluate(() => document.getElementById("glorp-player").classList.contains("gp-hidden")), false, "shown while the mouse moves");
      await sleep(3600);
      assert.strictEqual(await p.evaluate(() => document.getElementById("glorp-player").classList.contains("gp-hidden")), true, "hidden once it stops");
      // Keys, only in fullscreen: M mutes and unmutes, Space pauses and plays, F leaves.
      await wake(p);
      await p.click("#glorp-player button[aria-label='Fullscreen']");
      await until(() => p.evaluate(() => !!document.fullscreenElement && !!document.querySelector("#glorp-player button[title='Leave fullscreen (F)']")), 3000, "fullscreen, its keys named");
      const muted = await p.evaluate(() => document.querySelector("video").muted);
      await p.keyboard.press("m");
      await until(() => p.evaluate((m) => document.querySelector("video").muted !== m, muted), 3000, "M");
      await p.keyboard.press("m");
      await p.keyboard.press(" ");
      await until(() => p.evaluate(() => document.querySelector("video").paused), 3000, "Space pauses");
      await p.keyboard.press(" ");
      await until(() => p.evaluate(() => !document.querySelector("video").paused), 5000, "Space plays");
      await p.keyboard.press("f");
      await until(() => p.evaluate(() => !document.fullscreenElement && !!document.querySelector("#glorp-player button[title='Fullscreen']")), 3000, "F leaves fullscreen, no keys named");
      // Fallen behind: half speed until Glorp takes over, which it does once the delay is
      // past the setting's (Kick's player takes a new speed a moment after it's set).
      await p.evaluate(() => { document.querySelector("video").playbackRate = 0.5; });
      await until(async () => /catching up/.test(await status(p)) && await p.evaluate(() => document.querySelector("video").playbackRate > 1), 30000, "catching up, faster");
      await until(async () => !/catching up/.test(await status(p)) && await p.evaluate(() => document.querySelector("video").playbackRate === 1), 30000, "caught up, normal speed");
      // The recording: its timeline shows once it's found. Pressed 3 minutes from its end.
      await until(() => p.evaluate(() => !document.querySelector("#glorp-player .gp-line").hidden), 30000, "the timeline shows");
      await wake(p);
      const box = await p.evaluate(() => {
        const r = document.querySelector("#glorp-player .gp-line").getBoundingClientRect();
        return { x: r.x, y: r.y + r.height / 2, w: r.width };
      });
      const end = await p.evaluate(() => {
        const t = /(\d+:\d\d(?::\d\d)?)$/.exec(document.querySelector("#glorp-player .gp-facts").textContent);
        return t ? t[1].split(":").reduce((a, b) => a * 60 + Number(b), 0) - 10 : 0;
      });
      assert(end > 300, "the broadcast is long enough to rewind 3 minutes");
      const x = box.x + box.w * (end - 180) / end;
      await p.mouse.move(x, box.y);
      await p.mouse.down();
      await p.mouse.up();
      await until(async () => /behind$/.test(await status(p)) && await p.evaluate(() => !document.querySelector("#glorp-player button[title='Back to live']").hidden), 20000, "rewound");
      const t1 = await status(p);
      assert(/\u00b7\s+(2|3):\d\d behind$/.test(t1), "about 3 minutes behind: " + t1);
      // Hovering the timeline shows Kick's frame of that minute.
      await wake(p);
      await p.mouse.move(box.x + box.w * 0.5, box.y);
      await until(() => p.evaluate(() => { const i = document.querySelector("#glorp-player .gp-bubble .gp-pic.gp-shown"); return !!i && i.naturalWidth > 0 && /\/media\/thumbnails\/thumb\d+\.jpg$/.test(i.src); }), 10000, "a frame in the hover");
      // Near either end the frame keeps its size: the bubble isn't squeezed by the room left.
      for (const at of [0.97, 0.03, 0.97]) {
        await p.mouse.move(box.x + box.w * at, box.y);
        await new Promise((r) => setTimeout(r, 50));
        const s = await p.evaluate(() => {
          const pic = document.querySelector("#glorp-player .gp-bubble .gp-pic"), b = document.querySelector("#glorp-player .gp-bubble").getBoundingClientRect();
          const l = document.querySelector("#glorp-player .gp-line").getBoundingClientRect();
          return { w: pic.getBoundingClientRect().width, left: b.left - l.left, right: l.right - b.right };
        });
        assert(Math.round(s.w) === 192 && s.left >= -1 && s.right >= -1, "the hover's frame at " + at + ": " + JSON.stringify(s));
      }
      if (kickChannel === "destiny") {
        // The chapters' own button lists them; a pick goes there.
        await wake(p);
        await p.click("#glorp-player button[aria-label='LWOD chapters']");
        const items = await p.evaluate(() => [...document.querySelectorAll("#glorp-player .gp-menu button")].map((b) => b.textContent));
        assert(items.length > 0 && items.every((t) => /^\d+:\d\d/.test(t)), "chapters with their times: " + items.slice(0, 3).join(" | "));
        await p.keyboard.press("Escape");
      }
      // Faster: the speed button's menu, "Play faster until live" at 1.5x.
      await wake(p);
      await p.click("#glorp-player .gp-speed");
      await p.evaluate(() => [...document.querySelectorAll("#glorp-player .gp-menu button")].find((b) => b.textContent === "1.5×").click());
      await p.keyboard.press("Escape");
      await until(() => p.evaluate(() => document.querySelector("video").playbackRate === 1.5), 10000, "rewound at 1.5x");
      assert(/1\.5\u00d7/.test(await p.evaluate(() => document.querySelector("#glorp-player .gp-chip").textContent)));
      await wake(p);
      await p.click("#glorp-player button[title='Back to live']");
      await until(async () => /^Live/.test(await status(p)) && await p.evaluate(() => document.querySelector("#glorp-player button[title='Back to live']").hidden), 15000, "back to live");
      await until(() => p.evaluate(() => { const v = document.querySelector("video"); return !v.paused && v.readyState >= 3; }), 15000, "playing live again");
      assert.strictEqual(p.url(), kickUrl, "no reload");
      // Paused while live for 25 s: play goes on from there in the recording, not from live.
      const playButton = async () => { await wake(p); await p.click("#glorp-player .gp-row > button:first-child"); };
      await playButton();
      await until(() => p.evaluate(() => document.querySelector("video").paused), 3000, "paused");
      await sleep(25000);
      const paused = await status(p);
      assert(/^Paused\s+·\s+0:(2\d|3\d) behind live$/.test(paused), "paused, about 25 s behind: " + paused);
      await playButton();
      await until(async () => /behind$/.test(await status(p)) && await p.evaluate(() => { const v = document.querySelector("video"); return !v.paused && v.readyState >= 3; }), 20000, "playing on from the pause");
      const resumed = await status(p);
      const behind = /·\s+(\d+):(\d\d) behind$/.exec(resumed);
      assert(behind && Number(behind[1]) * 60 + Number(behind[2]) >= 15 && Number(behind[1]) * 60 + Number(behind[2]) <= 50, "from where it was paused: " + resumed);
      // It catches up by itself (Glorp's catch-up speed, 1.5x here), the speed button lit, and
      // goes live at the recording's end with the last frame held over the switch.
      await until(() => p.evaluate(() => document.querySelector("video").playbackRate > 1), 10000, "catching up after the pause by itself");
      await until(() => p.evaluate(() => { const b = document.querySelector("#glorp-player .gp-speed"); return !b.hidden && b.classList.contains("gp-on") && /×$/.test(b.textContent); }), 5000, "the speed button lit");
      let held = false;
      await until(async () => {
        held = held || await p.evaluate(() => [...document.body.children].some((c) => c.tagName === "CANVAS" && c.style.zIndex === "2147482999"));
        return /^Live/.test(await status(p));
      }, 150000, "live again after catching up by itself");
      assert(held, "the last frame was held over the switch");
      await until(() => p.evaluate(() => ![...document.body.children].some((c) => c.tagName === "CANVAS" && c.style.zIndex === "2147482999")), 10000, "the held frame goes once live plays");
      // Quality: picked in the settings menu, and kept.
      await wake(p);
      // (Kick lists its qualities a moment after the live playlist loads again.)
      const q = await until(async () => {
        await wake(p);
        if (await p.evaluate(() => document.querySelector("#glorp-player .gp-menu").hidden)) await p.click("#glorp-player button[aria-label=Settings]");
        const found = await p.evaluate(() => [...document.querySelectorAll("#glorp-player .gp-menu button")].map((b) => b.textContent).filter((t) => /^\d+p/.test(t)).pop());
        if (!found) await p.keyboard.press("Escape");
        return found;
      }, 15000, "Kick's qualities in the menu");
      await p.click("#glorp-player .gp-menu .gp-opt:text-is('" + q + "')");
      assert.strictEqual(await p.evaluate(() => localStorage.getItem("glorp-kick-quality")), q);
      await p.evaluate(() => localStorage.removeItem("glorp-kick-quality"));
      // The stream ending (Kick's offline page has no video): Glorp's controls go, Kick's page stays.
      await p.evaluate(() => document.querySelector("video").remove());
      await until(() => p.evaluate(() => !document.getElementById("glorp-player")), 5000, "Glorp steps down when the video goes");
      await p.close();
    });

    await check("Kick: screenshot and clip, saved and posted to chat", async () => {
      // A stand-in for bigscreen's page on destiny.gg's address (answered here, never asked of
      // destiny.gg): Kick's player in one frame, chat in another of the same site running the
      // userscript's own watchPlayerFiles (the upload dialog stood in for), as on bigscreen,
      // where chat's frame listens on the top page and the bytes come from another frame.
      const STAND_IN = "https://www.destiny.gg/glorp-players-check", CHAT = STAND_IN + "-chat";
      const fa = src.indexOf("  var PLAYER_FILE_TYPES"), fb = src.indexOf("  function watchPlayers() {");
      assert(src.slice(fa, fb).indexOf("function watchPlayerKeys()") > 0, "watchPlayerKeys is in the userscript");
      assert(fa > 0 && fb > fa, "watchPlayerFiles is in the userscript");
      const chatCode = "(function () {\nvar state = { local: {} };\nfunction uploadsOn() { return true; }\nfunction openSettings() {}\nfunction diag() {}\n" +
        "function askToUpload(file, input) { file.slice(0, 12).arrayBuffer().then(function (b) { window.top.got.push({ name: file.name, type: file.type, size: file.size, head: Array.from(new Uint8Array(b)), input: input.id }); }); }\n" +
        src.slice(fa, fb) + "\nwatchPlayerFiles();\nwatchPlayerKeys();\n})();";
      await context.route(STAND_IN, (route) => route.fulfill({ contentType: "text/html", body:
        "<!doctype html><body style='margin:0;background:#000'><iframe src='" + kickUrl + "' allow='fullscreen; autoplay' style='border:0;width:960px;height:540px'></iframe>" +
        "<iframe src='" + CHAT + "' style='border:0;width:300px;height:100px'></iframe><script>window.got = [];</script></body>" }));
      await context.route(CHAT, (route) => route.fulfill({ contentType: "text/html", body:
        "<!doctype html><body><textarea id='chat-input-control'></textarea><script>" + chatCode.replace(/<\/script/g, "<\/script") + "</script></body>" }));
      await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: "https://www.destiny.gg" });
      const p = await context.newPage();
      await p.addInitScript("if (location.hostname === 'player.kick.com') {" + init("kick") + "}");
      await p.goto(STAND_IN);
      const f = await until(async () => p.frames().find((x) => /player\.kick\.com/.test(x.url())), 15000, "Kick's frame");
      await until(() => f.evaluate(() => !!document.getElementById("glorp-player")), 40000, "Glorp's controls in the frame");
      const click = (sel) => f.evaluate((s) => document.querySelector(s).click(), sel);
      const says = () => f.evaluate(() => { const s = document.querySelector("#glorp-player .gp-panel .gp-says"); return s ? s.textContent : ""; });
      // Typing after a click on the player goes to chat, not to the player (S isn't a screenshot).
      await until(() => f.evaluate(() => { const v = document.querySelector("video"); return v && v.videoWidth > 0; }), 20000, "a picture");
      await p.mouse.move(400, 200); await p.mouse.move(420, 210);
      await f.locator("#glorp-player .gp-status").click();
      await p.keyboard.type("so cool");
      const chatFrame = p.frames().find((x) => x.url() === CHAT);
      await until(() => chatFrame.evaluate(() => document.getElementById("chat-input-control").value === "so cool"), 5000, "typed into chat: " + await chatFrame.evaluate(() => document.getElementById("chat-input-control").value));
      assert.strictEqual(await f.evaluate(() => document.querySelector("#glorp-player .gp-panel").hidden), true, "no screenshot or clip from the letters");
      assert.strictEqual(await f.evaluate(() => document.querySelector("video").paused), false, "still playing");
      await chatFrame.evaluate(() => { document.getElementById("chat-input-control").value = ""; });
      // Screenshot: a PNG to save or post.
      await click("#glorp-player button[aria-label^='Screenshot']");
      await until(() => f.evaluate(() => !!document.querySelector("#glorp-player .gp-panel .gp-file-pic")), 10000, "the screenshot's panel");
      if (process.env.CLIP_OUT) await p.screenshot({ path: path.join(process.env.CLIP_OUT, "shot-panel.png"), clip: { x: 0, y: 300, width: 960, height: 240 } });
      const shotSave = p.waitForEvent("download");
      await f.evaluate(() => [...document.querySelectorAll("#glorp-player .gp-panel button")].find((b) => b.textContent === "Save").click());
      const shot = await shotSave;
      assert(/^kick-[\w-]+-\d{4}-\d\d-\d\d-[\d.]+\.png$/.test(shot.suggestedFilename()), "named: " + shot.suggestedFilename());
      await f.evaluate(() => [...document.querySelectorAll("#glorp-player .gp-panel button")].find((b) => b.textContent === "Upload…").click());
      await until(() => p.evaluate(() => window.got.length === 1), 10000, "the screenshot at bigscreen's page");
      const png = await p.evaluate(() => window.got[0]);
      assert.strictEqual(png.type, "image/png");
      assert.deepStrictEqual(png.head.slice(1, 4), [80, 78, 71], "a PNG");
      await until(async () => /upload is open on bigscreen/.test(await says()), 5000, "the player says the upload is open");
      // Copy: written by bigscreen's page (the player's frame may not), on a real click in the player.
      await f.locator("#glorp-player .gp-panel button:text-is('Copy')").click();
      await until(async () => /^Copied/.test(await says()) || /didn't|can't/.test(await says()), 10000, "copied");
      assert(/^Copied/.test(await says()), await says());
      const types = await p.evaluate(async () => { const items = await navigator.clipboard.read(); return items.map((i) => i.types.join(",")).join(";"); });
      assert(/image\/png/.test(types), "a picture on the clipboard: " + types);
      await f.evaluate(() => [...document.querySelectorAll("#glorp-player .gp-panel button")].find((b) => b.textContent === "Close").click());
      // Clip: pauses, marks the 30 s before, waits for the recording, makes an MP4.
      await click("#glorp-player button[aria-label^='Clip']");
      await until(() => f.evaluate(() => document.querySelector("video").paused), 5000, "paused for the clip");
      await until(async () => /Drag IN and OUT/.test(await says()), 75000, "the recording reaches the pause");
      assert(/\u00b7\s+30 s$/.test(await f.evaluate(() => document.querySelector("#glorp-player .gp-panel .gp-head span").textContent)), "30 s marked");
      await click("#glorp-player .gp-panel .gp-go");
      await until(async () => /^Clip ready/.test(await says()) || /Couldn't/.test(await says()), 120000, "the clip made");
      assert(/^Clip ready/.test(await says()), await says());
      const clipSave = p.waitForEvent("download");
      await f.evaluate(() => [...document.querySelectorAll("#glorp-player .gp-panel button")].find((b) => b.textContent === "Save").click());
      const saved = await clipSave;
      assert(/-30s\.mp4$/.test(saved.suggestedFilename()), "named: " + saved.suggestedFilename());
      const bytes = fs.readFileSync(await saved.path());
      // CLIP_OUT=<folder>: keep the clip and a picture of the clip maker there.
      if (process.env.CLIP_OUT) { fs.writeFileSync(path.join(process.env.CLIP_OUT, "clip.mp4"), bytes); await p.screenshot({ path: path.join(process.env.CLIP_OUT, "clip-panel.png") }); }
      assert.strictEqual(bytes.slice(4, 8).toString("latin1"), "ftyp", "an MP4");
      console.log("     clip: " + Math.round(bytes.length / 1024) + " KB, " + await says());
      await f.evaluate(() => [...document.querySelectorAll("#glorp-player .gp-panel button")].find((b) => b.textContent === "Upload…").click());
      await until(() => p.evaluate(() => window.got.length === 2), 15000, "the clip at bigscreen's page");
      assert.strictEqual(await p.evaluate(() => window.got[1].type), "video/mp4");
      // Close: carries on from the pause, in the recording.
      await f.evaluate(() => [...document.querySelectorAll("#glorp-player .gp-panel button")].find((b) => b.textContent === "Close").click());
      await until(() => f.evaluate(() => { const v = document.querySelector("video"); return !v.paused && v.readyState >= 3; }), 20000, "playing on from the pause");
      assert(/behind$/.test(await f.evaluate(() => document.querySelector("#glorp-player .gp-status").textContent)), "in the recording, behind live");
      await p.close();
    });

    await check("Kick with Kickstiny: Glorp stays out", async () => {
      const p = await context.newPage();
      // Kickstiny marks the page as it starts, once the page has loaded.
      await p.addInitScript(init("kick", "window.addEventListener('load', function () { window.__kickQualityExtensionInjected = true; });"));
      await p.goto(kickUrl);
      await until(() => p.evaluate(() => window.__seen.length > 0), 30000, "Glorp decided");
      assert.deepStrictEqual(await p.evaluate(() => window.__seen), ["kickstiny"]);
      await sleep(2000);
      assert.strictEqual(await p.evaluate(() => !!document.getElementById("glorp-player")), false);
      await p.close();
    });

    let at = atArg;
    if (!at) {
      const p = await context.newPage();
      await p.goto("https://player.angelthump.com/?channel=x");
      at = await p.evaluate(() => fetch("https://api.angelthump.com/v3/streams").then((r) => r.json()).then((l) => {
        const s = l.filter((x) => x.user && !x.user.password_protect && !x.user.nsfw).sort((x, y) => Number(y.viewer_count) - Number(x.viewer_count))[0];
        return s && s.user.username;
      }));
      await p.close();
    }
    if (!at) console.log("skip AngelThump: nobody is live");
    else {
      const atUrl = "https://player.angelthump.com/?channel=" + at;
      const servedFrom = (p) => p.evaluate(() => performance.getEntriesByType("resource").map((e) => e.name)
        .filter((n) => /\/hls\/.*\.(m4s|ts)(\?|$)/.test(n)).slice(-3).map((n) => new URL(n).hostname));

      await check("AngelThump (" + at + "): Glorp's controls, title, a server picked by hand, Fastest", async () => {
        const p = await context.newPage();
        await p.addInitScript(init("at"));
        await p.goto(atUrl);
        await until(() => p.evaluate(() => window.__seen.length > 0), 15000, "Glorp decided");
        assert.deepStrictEqual(await p.evaluate(() => window.__seen), [null]);
        await p.evaluate(() => { const v = document.querySelector("video"); if (v) { v.muted = true; v.play().catch(() => {}); } });
        await until(async () => / s behind\s+\u00b7\s+[A-Z0-9]+/.test(await status(p)), 30000, "the delay and server show");
        assert.strictEqual(await p.evaluate(() => getComputedStyle(document.querySelector("video~.MuiBox-root")).display), "none", "AngelThump's own controls are hidden");
        await until(() => p.evaluate(() => document.querySelector("#glorp-player .gp-channel").textContent.length > 0), 15000, "the channel");
        const site = (await servedFrom(p)).pop();
        const other = site === "nyc1.angelthump.com" ? "ams1.angelthump.com" : "nyc1.angelthump.com";
        const label = other.split(".")[0].toUpperCase();
        const pickServer = async (text) => {
          await wake(p);
          // The menu stays open after a pick.
          if (await p.evaluate(() => document.querySelector("#glorp-player .gp-menu").hidden)) await p.click("#glorp-player button[aria-label=Settings]");
          await p.click("#glorp-player .gp-menu .gp-opt:text-matches('^" + text + "')");
        };
        await pickServer(label);
        await until(async () => (await servedFrom(p)).slice(-2).every((h) => h === other), 20000, "pieces from " + other);
        await until(async () => (await status(p)).indexOf(label) >= 0, 5000, "the bar names " + label);
        await pickServer("Fastest");
        await until(async () => {
          await wake(p);
          const open = await p.evaluate(() => !document.querySelector("#glorp-player .gp-menu").hidden);
          if (!open) await p.click("#glorp-player button[aria-label=Settings]");
          const found = await p.evaluate(() => /Fastest \([A-Z0-9]+\)/.test([...document.querySelectorAll("#glorp-player .gp-menu button")].map((o) => o.textContent).join("|")));
          await p.keyboard.press("Escape");
          return found;
        }, 15000, "Fastest found one");
        await p.evaluate(() => localStorage.removeItem("glorp-at-server"));
        await p.close();
      });

      await check("AngelThump (" + at + "): the player's own menus: rewind, saving and its room, catching up", async () => {
        const p = await context.newPage();
        await p.addInitScript(init("at", "window.__set = []; document.addEventListener('glorp-player-set', function (e) { window.__set.push(JSON.parse(e.detail)); });", Object.assign({}, CONFIG, { saveAt: 0 })));
        await p.goto(atUrl);
        await until(() => p.evaluate(() => window.__seen.length > 0), 15000, "Glorp decided");
        await p.evaluate(() => { const v = document.querySelector("video"); if (v) { v.muted = true; v.play().catch(() => {}); } });
        await until(async () => / s behind/.test(await status(p)), 30000, "playing");
        // Headings, then each choice ("*" when picked), list or chips, as shown.
        const items = () => p.evaluate(() => [...document.querySelectorAll("#glorp-player .gp-menu :is(.gp-head, .gp-chiprow > span, [role=radio], .gp-hint)")]
          .map((n) => n.matches("[role=radio]") ? (n.getAttribute("aria-checked") === "true" ? "*" : "") + n.textContent : n.matches(".gp-head") ? n.firstChild.textContent : n.textContent));
        const pickItem = (text) => p.evaluate((t) => [...document.querySelectorAll("#glorp-player .gp-menu [role=radio]")].find((b) => b.textContent === t).click(), text);
        await wake(p);
        await p.click("#glorp-player button[aria-label=Settings]");
        let m = await items();
        for (const t of ["Rewind up to", "*As much as the browser keeps", "Save while paused", "*Off", "In memory", "On disk", "Server"]) assert(m.includes(t), "settings menu has " + t + ": " + m.join(" | "));
        assert(!m.includes("Room"), "no room while off");
        await pickItem("On disk");
        m = await items();
        assert(m.includes("*On disk") && m.includes("Room") && m.includes("*2 GB") && m.some((t) => /^2 GB holds about \d+ min of this stream\.$/.test(t)), "stays open, on disk with its room: " + m.join(" | "));
        // What a setting does, behind its "?".
        await p.hover("#glorp-player .gp-menu .gp-help");
        assert(await p.evaluate(() => { const t = document.querySelector("#glorp-player .gp-helptext"); return !t.hidden && /stays in the player/.test(t.textContent); }), "the ? explains");
        await pickItem("4 GB");
        await p.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + "/at-menu.png" : "/dev/null" }).catch(() => {});
        await pickItem("1 min");
        assert.deepStrictEqual(await p.evaluate(() => window.__set), [{ playerSaveAt: 2048, playerSaveDisk: true }, { playerSaveAt: 4096, playerSaveDisk: true }, { playerRewind: 60 }]);
        await p.keyboard.press("Escape");
        await wake(p);
        await p.click("#glorp-player .gp-speed");
        m = await items();
        assert(m.includes("Catch up to live, up to") && m.includes("*1.5×") && m.includes("Once behind") && m.includes("*3.5 s"), "speed menu: " + m.join(" | "));
        await pickItem("3×");
        assert.deepStrictEqual((await p.evaluate(() => window.__set)).slice(-1), [{ playerCatchUp: 3 }]);
        assert((await items()).includes("*3×"), "picked 3×");
        // One's own: 1.8x.
        await p.fill("#glorp-player .gp-other input", "1.8");
        await p.click("#glorp-player .gp-other button");
        assert.deepStrictEqual((await p.evaluate(() => window.__set)).slice(-1), [{ playerCatchUp: 1.8 }]);
        assert.strictEqual(await p.inputValue("#glorp-player .gp-other input"), "1.8", "the field keeps one's own speed");
        await p.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + "/at-speed.png" : "/dev/null" }).catch(() => {});
        await p.close();
      });

      await check("AngelThump (" + at + "): saved while paused, plays on from the pause in the same stream (what was kept before it stays) and catches up", async () => {
        const p = await context.newPage();
        await p.addInitScript(init("at", "", Object.assign({}, CONFIG, { saveAt: 512 })));
        await p.goto(atUrl);
        await until(() => p.evaluate(() => window.__seen.length > 0), 15000, "Glorp decided");
        await p.evaluate(() => { const v = document.querySelector("video"); if (v) { v.muted = true; v.play().catch(() => {}); } });
        await until(async () => / s behind/.test(await status(p)), 30000, "playing");
        await p.evaluate(() => { window.__video = document.querySelector("video"); });
        const playButton = async () => { await wake(p); await p.click("#glorp-player .gp-row > button:first-child"); };
        await sleep(10000);
        const kept = await p.evaluate(() => document.querySelector("video").buffered.start(0));
        await playButton();
        await sleep(25000);
        const paused = await status(p);
        assert(/^Paused\s+\u00b7\s+0:(2\d|3\d) saved\s+\u00b7\s+room for about \d+ min more$/.test(paused), "about 25 s saved, minutes left of 512 MB: " + paused);
        await playButton();
        // From the pause: well behind live, in the same video element, catching up.
        await until(async () => { const m = /^([\d.]+) s behind/.exec(await status(p)); return m && Number(m[1]) >= 18; }, 10000, "playing on from the pause");
        // The same stream goes on: what the player kept before the pause is still there to rewind into.
        assert(await p.evaluate((k) => { const b = document.querySelector("video").buffered; return b.length > 0 && b.start(0) <= k + 0.5; }, kept), "kept from before the pause");
        await until(() => p.evaluate(() => document.querySelector("video").playbackRate > 1), 10000, "catching up");
        await until(async () => { const m = /^([\d.]+) s behind/.exec(await status(p)); return m && Number(m[1]) < 12; }, 120000, "back near live");
        assert.strictEqual(await p.evaluate(() => window.__video === document.querySelector("video")), true, "the same video element");
        await p.close();
      });

      // The userscript's side of the shared count, as playerFrame keeps it in GM storage: here in
      // the player site's localStorage, with another player said to keep 900 MB.
      const bridge = "(function () { var K = 'test-save-use';" +
        " function map() { var m = {}; try { m = JSON.parse(localStorage.getItem(K)) || {}; } catch (e) {} m.other = { bytes: 900 * 1048576, at: Date.now() }; return m; }" +
        " function send(m) { document.dispatchEvent(new CustomEvent('glorp-player-room', { detail: JSON.stringify(m) })); }" +
        " document.addEventListener('glorp-player-use', function (e) { var u = JSON.parse(e.detail), m = map();" +
        " if (typeof u.bytes === 'number') m[u.id] = { bytes: u.bytes, at: Date.now() }; else delete m[u.id];" +
        " localStorage.setItem(K, JSON.stringify(m)); send(m); });" +
        " setTimeout(function () { send(map()); }, 0); })();";
      const diskKeys = (p) => p.evaluate(() => new Promise((ok) => {
        const q = indexedDB.open("glorp-saved", 1);
        q.onupgradeneeded = () => q.result.createObjectStore("pieces");
        q.onsuccess = () => { const g = q.result.transaction("pieces").objectStore("pieces").getAllKeys(); g.onsuccess = () => { ok(g.result.map(String)); q.result.close(); }; };
      }));

      await check("AngelThump (" + at + "): the room runs out while paused: it says so, plays on later and says why, all in the log", async () => {
        const p = await context.newPage();
        // 24 MB: about 25 s of this stream, and the pause is 50 s.
        await p.addInitScript(init("at", "window.__log = []; document.addEventListener('glorp-player-log', function (e) { window.__log.push(e.detail); });", Object.assign({}, CONFIG, { saveAt: 24 })));
        await p.goto(atUrl);
        await until(() => p.evaluate(() => window.__seen.length > 0), 15000, "Glorp decided");
        await p.evaluate(() => { const v = document.querySelector("video"); if (v) { v.muted = true; v.play().catch(() => {}); } });
        await until(async () => / s behind/.test(await status(p)), 30000, "playing");
        const playButton = async () => { await wake(p); await p.click("#glorp-player .gp-row > button:first-child"); };
        await playButton();
        await sleep(8000);
        assert(/room for about \d+ min more/.test(await status(p)), "how much more fits: " + await status(p));
        await sleep(42000);
        assert(/full: the oldest 0:\d\d went/.test(await status(p)), "says it's full: " + await status(p));
        await playButton();
        await until(() => p.evaluate(() => { const n = document.querySelector("#glorp-player .gp-note"); return !n.hidden && /didn't fit in the room/.test(n.textContent); }), 3000, "says why it goes on later");
        await until(async () => { const m = /^([\d.]+) s behind/.exec(await status(p)); return m && Number(m[1]) > 10 && Number(m[1]) < 40; }, 10000, "goes on from what was kept");
        await sleep(8000);
        const log = await p.evaluate(() => window.__log);
        for (const re of [/^paused: saving in memory from piece \d+, room 24 MB, stream [\d.]+ Mb\/s$/, /^room full at /, /^play after 0:5\d paused: .*dropped for room/])
          assert(log.some((l) => re.test(l)), "the log has " + re + ": " + log.join(" / "));
        assert(!log.some((l) => /jumped ahead/.test(l)), "no jump by itself: " + log.join(" / "));
        await p.close();
      });

      await check("AngelThump (" + at + "): nothing saved and paused past what it keeps: back at live, and it says so", async () => {
        const p = await context.newPage();
        await p.addInitScript(init("at", "window.__log = []; document.addEventListener('glorp-player-log', function (e) { window.__log.push(e.detail); });", Object.assign({}, CONFIG, { saveAt: 0 })));
        await p.goto(atUrl);
        await until(() => p.evaluate(() => window.__seen.length > 0), 15000, "Glorp decided");
        await p.evaluate(() => { const v = document.querySelector("video"); if (v) { v.muted = true; v.play().catch(() => {}); } });
        await until(async () => / s behind/.test(await status(p)), 30000, "playing");
        const playButton = async () => { await wake(p); await p.click("#glorp-player .gp-row > button:first-child"); };
        await playButton();
        await sleep(25000);
        await playButton();
        await until(() => p.evaluate(() => { const n = document.querySelector("#glorp-player .gp-note"); return !n.hidden && /back at live\. Save while paused/.test(n.textContent); }), 3000, "says it's back at live, and what keeps the place");
        await until(async () => { const m = /^([\d.]+) s behind/.exec(await status(p)); return m && Number(m[1]) < 10; }, 15000, "at live");
        const log = await p.evaluate(() => window.__log);
        assert(log.some((l) => /^play after 0:2\d paused with nothing saved: back to live$/.test(l)), "logged: " + log.join(" / "));
        await p.close();
      });

      await check("AngelThump (" + at + "): saved on disk while paused, room shared with other players, plays on from it, left pieces cleared", async () => {
        const config = Object.assign({}, CONFIG, { saveAt: 1024, saveDisk: true });
        const p = await context.newPage();
        await p.addInitScript(init("at", bridge, config));
        await p.goto(atUrl);
        await until(() => p.evaluate(() => window.__seen.length > 0), 15000, "Glorp decided");
        await p.evaluate(() => { const v = document.querySelector("video"); if (v) { v.muted = true; v.play().catch(() => {}); } });
        await until(async () => / s behind/.test(await status(p)), 30000, "playing");
        const playButton = async (q) => { await wake(q); await q.click("#glorp-player .gp-row > button:first-child"); };
        await playButton(p);
        await sleep(25000);
        const paused = await status(p);
        // 1 GB less the other player's 900 MB: 124 MB, a minute or two of this stream.
        assert(/^Paused\s+\u00b7\s+0:(2\d|3\d) saved\s+\u00b7\s+room for about [0-2] min more$/.test(paused), "about 25 s saved on disk, little room left: " + paused);
        const keys = await diskKeys(p);
        assert(keys.length >= 8 && new Set(keys.map((k) => k.split(":")[0])).size === 1, "the pieces on disk, one pause's: " + keys.length);
        await playButton(p);
        await until(async () => { const m = /^([\d.]+) s behind/.exec(await status(p)); return m && Number(m[1]) >= 18; }, 10000, "playing on from the pause");
        await sleep(6000);
        assert(/ s behind/.test(await status(p)), "still playing from disk: " + await status(p));
        // Closing clears its pieces; pieces a crashed player left (put here by hand) are
        // cleared by the next player to save.
        await p.close();
        const left = "crashed0.1";
        const q = await context.newPage();
        await q.addInitScript(init("at", bridge, config));
        await q.goto(atUrl);
        await q.evaluate((k) => new Promise((ok) => {
          const o = indexedDB.open("glorp-saved", 1);
          o.onupgradeneeded = () => o.result.createObjectStore("pieces");
          o.onsuccess = () => { const t = o.result.transaction("pieces", "readwrite"); t.objectStore("pieces").put(new ArrayBuffer(8), k + ":1"); t.oncomplete = () => { o.result.close(); ok(); }; };
        }), left);
        await until(() => q.evaluate(() => window.__seen.length > 0), 15000, "Glorp decided (2)");
        await q.evaluate(() => { const v = document.querySelector("video"); if (v) { v.muted = true; v.play().catch(() => {}); } });
        await until(async () => / s behind/.test(await status(q)), 30000, "playing (2)");
        await playButton(q);
        // Only the new pause's pieces are left (the closed page's, if its own clearing didn't
        // finish, go once it's 30 s unseen).
        await until(async () => { const ks = await diskKeys(q); return ks.length && new Set(ks.map((k) => k.split(".")[0])).size === 1 && ks[0].indexOf(left) < 0; }, 60000, "the left pieces cleared");
        await playButton(q);
        await q.close();
      });

      await check("AngelThump (" + at + "): rewinding, the hover's pictures, a pause's saved part, back to live", async () => {
        const p = await context.newPage();
        await p.addInitScript(init("at", "", Object.assign({}, CONFIG, { saveAt: 256 })));
        await p.goto(atUrl);
        await until(() => p.evaluate(() => window.__seen.length > 0), 15000, "Glorp decided");
        await p.evaluate(() => { const v = document.querySelector("video"); if (v) { v.muted = true; v.play().catch(() => {}); } });
        await until(async () => / s behind/.test(await status(p)), 30000, "playing");
        const behind = async () => { const m = /^(?:(\d+):)?([\d.]+)(?: s)? behind/.exec(await status(p)); return m ? (m[1] ? Number(m[1]) * 60 : 0) + Number(m[2]) : 0; };
        const line = async () => { await wake(p); return p.evaluate(() => { const l = document.querySelector("#glorp-player .gp-line"); if (l.hidden) return null; const r = l.getBoundingClientRect(); return { x: r.left, y: r.top + r.height / 2, w: r.width }; }); };
        const picture = async (ratio) => {
          const r = await line();
          await p.mouse.move(r.x + r.w * ratio, r.y);
          return until(() => p.evaluate(() => { const i = document.querySelector("#glorp-player .gp-bubble .gp-pic"); return i && i.classList.contains("gp-shown") && i.naturalWidth > 0 && /^blob:/.test(i.src); }), 5000, "a picture at " + ratio);
        };
        // The timeline grows with what the player keeps; its hover shows the moment.
        await until(line, 40000, "the timeline");
        await sleep(20000);
        await picture(0.3);
        let r = await line();
        await p.mouse.click(r.x + r.w * 0.3, r.y);
        await until(async () => (await behind()) > 12, 5000, "rewound");
        await sleep(6000);
        assert((await behind()) > 12, "rewound, Glorp doesn't catch up by itself");
        assert.strictEqual(await p.evaluate(() => document.querySelector("video").playbackRate), 1, "normal speed while rewound (status: " + await status(p) + ")");
        assert.strictEqual(await p.evaluate(() => document.querySelector("#glorp-player .gp-speed").textContent), "Catch up", "the speed button offers catching up");
        await wake(p);
        await p.click("#glorp-player button[title='Back to live']");
        await until(async () => (await behind()) < 8, 10000, "back to live");
        // Paused: what's saved since is on the timeline, with pictures drawn from the saved pieces.
        await wake(p);
        await p.click("#glorp-player .gp-row > button:first-child");
        await sleep(25000);
        await picture(0.95);
        r = await line();
        await p.mouse.click(r.x + r.w * 0.9, r.y);
        await sleep(1500);
        assert.strictEqual(await p.evaluate(() => document.querySelector("video").paused), true, "a seek keeps the pause");
        await wake(p);
        await p.click("#glorp-player .gp-row > button:first-child");
        await until(async () => { const b = await behind(); return b > 5 && b < 25; }, 10000, "playing from there");
        await p.close();
      });

      await check("AngelThump with Edge Picker: Glorp stays out and moves nothing", async () => {
        const p = await context.newPage();
        await p.addInitScript("localStorage.setItem('glorp-at-server', 'sgp1.angelthump.com');");
        await p.addInitScript(init("at", "window.__angelthumpEdgePicker = true;"));
        await p.goto(atUrl);
        await until(() => p.evaluate(() => window.__seen.length > 0), 15000, "Glorp decided");
        assert.deepStrictEqual(await p.evaluate(() => window.__seen), ["edgePicker"]);
        await p.evaluate(() => { const v = document.querySelector("video"); if (v) { v.muted = true; v.play().catch(() => {}); } });
        await until(async () => (await servedFrom(p)).length > 0, 20000, "the stream plays");
        // (Unless AngelThump itself picked Singapore for this machine.)
        assert(!(await servedFrom(p)).includes("sgp1.angelthump.com"), "not moved to the kept pick");
        assert.strictEqual(await p.evaluate(() => !!document.getElementById("glorp-player")), false);
        await p.evaluate(() => localStorage.removeItem("glorp-at-server"));
        await p.close();
      });
    }

    // Linkers: the real embed page from linkers.ooo, its bootstrap answering "live" for a
    // stand-in stream ffmpeg makes here (MPEG-TS in 4 s pieces without PROGRAM-DATE-TIME, as
    // Linkers' own; 24 s listed, deleted once off the list, so a short pause outlasts it).
    const vendor = fs.readFileSync(path.join(__dirname, "..", "..", "pages/userscript/vendor", /vendor\/(hls-[\d.]+\.js)/.exec(src)[1]), "utf8");
    const dir = fs.mkdtempSync(path.join(require("os").tmpdir(), "glorp-linkers-"));
    fs.mkdirSync(path.join(dir, "720p"));
    const ff = require("child_process").spawn(process.env.FFMPEG || "ffmpeg", ["-hide_banner", "-loglevel", "error", "-re",
      "-f", "lavfi", "-i", "testsrc2=size=640x360:rate=30", "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000",
      "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-g", "60", "-keyint_min", "60", "-sc_threshold", "0", "-b:v", "1500k",
      "-c:a", "aac", "-b:a", "96k", "-f", "hls", "-hls_segment_type", "mpegts", "-hls_time", "4", "-hls_list_size", "6",
      "-hls_flags", "delete_segments+independent_segments", "-master_pl_name", "master.m3u8", "-var_stream_map", "v:0,a:0,name:720p",
      "-hls_segment_filename", path.join(dir, "%v", "segment-%d.ts"), path.join(dir, "%v", "index.m3u8")], { stdio: "ignore" });
    ff.on("error", () => {});
    try {
      await until(() => fs.existsSync(path.join(dir, "720p", "index.m3u8")) && (fs.readFileSync(path.join(dir, "720p", "index.m3u8"), "utf8").match(/\.ts/g) || []).length >= 3, 40000, "the stand-in stream");
      const linkersPage = async (config, before) => {
        const p = await context.newPage();
        await p.route(/^https:\/\/linkers\.ooo\/streaming\/api\/v1\/bootstrap/, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
          channel: { id: "stand-in", name: "Stand-in", slug: "stand-in", title: "A stand-in stream", state: "live", revision: "1", viewerCount: 3,
            playback: { url: "https://live-r2.linkers.ooo/stand-in/master.m3u8", protocol: "hls", latencyMode: "standard" } }, me: null, features: { chat: true } }) }));
        await p.route(/^https:\/\/live-r2\.linkers\.ooo\/stand-in\//, (r) => {
          const file = path.join(dir, new URL(r.request().url()).pathname.replace("/stand-in/", ""));
          if (!fs.existsSync(file)) return r.fulfill({ status: 404, headers: { "access-control-allow-origin": "*" }, body: "" });
          r.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": file.endsWith(".ts") ? "video/mp2t" : "application/vnd.apple.mpegurl" }, body: fs.readFileSync(file) });
        });
        await p.addInitScript(vendor + "\nwindow.__log = []; document.addEventListener('glorp-player-log', function (e) { window.__log.push(e.detail); });\n" + (before || "") + init("linkers", "", config));
        await p.goto("https://linkers.ooo/streaming/embed/player/stand-in?autoplay=1&muted=1");
        return p;
      };
      const behindL = async (p) => { const m = /^(?:(\d+):)?([\d.]+)(?: s)? behind/.exec(await status(p)); return m ? (m[1] ? Number(m[1]) * 60 : 0) + Number(m[2]) : 0; };
      // Play or pause, and that it took (a click as the bar comes in can miss).
      const playL = async (p) => {
        const was = await p.evaluate(() => document.getElementById("glorp-linkers-video").paused);
        for (let i = 0; i < 3; i++) {
          await wake(p);
          await p.click("#glorp-player .gp-row > button:first-child");
          try { await until(() => p.evaluate((w) => document.getElementById("glorp-linkers-video").paused !== w, was), 2000, "toggled"); return; } catch (e) { /* again */ }
        }
        throw new Error("the play button didn't toggle");
      };

      await check("Linkers (stand-in): Glorp plays it in its own player, Linkers' own never starts; the channel and title", async () => {
        const p = await linkersPage(CONFIG);
        await until(() => p.evaluate(() => { const v = document.getElementById("glorp-linkers-video"); return v && !v.paused && v.currentTime > 1; }), 30000, "Glorp's video plays");
        assert.strictEqual(await p.evaluate(() => !!document.getElementById("stream-video")), false, "Linkers' player didn't start");
        await until(async () => /Stand-in/.test(await p.evaluate(() => document.querySelector("#glorp-player .gp-top").textContent)), 15000, "the channel");
        assert(/A stand-in stream/.test(await p.evaluate(() => document.querySelector("#glorp-player .gp-top").textContent)), "the title");
        await until(async () => / s behind|Live/.test(await status(p)), 10000, "the status");
        // The timeline, though the playlist has no times: shown, and a press on it goes back there.
        await until(() => p.evaluate(() => !document.querySelector("#glorp-player .gp-line").hidden), 15000, "the timeline shows");
        await sleep(6000);
        await wake(p);
        const before = await behindL(p), line = await p.evaluate(() => { const r = document.querySelector("#glorp-player .gp-line").getBoundingClientRect(); return { x: r.x, y: r.y + r.height / 2, w: r.width }; });
        await p.mouse.move(line.x + line.w * 0.9, line.y);
        await until(() => p.evaluate(() => [...document.querySelectorAll("#glorp-player img")].some((i) => i.src && i.complete && i.naturalWidth > 0)), 5000, "a picture on the timeline that the page's rules let in");
        await p.mouse.click(line.x + line.w * 0.15, line.y);
        await until(async () => (await behindL(p)) > before + 3, 5000, "rewound from " + before);
        await until(() => p.evaluate(() => { const v = document.getElementById("glorp-linkers-video"); return !v.paused && v.readyState >= 3; }), 5000, "plays on from there");
        assert(await p.evaluate(() => window.__log.some((l) => /^playing stand-in's stream$/.test(l))), "logged: " + (await p.evaluate(() => window.__log)).join(" / "));
        await wake(p);
        await p.click("#glorp-player button[aria-label=Settings]");
        const menu = await p.evaluate(() => [...document.querySelectorAll("#glorp-player .gp-menu .gp-head")].map((h) => h.firstChild.textContent));
        assert.deepStrictEqual(menu, ["Rewind up to", "Save while paused"], "Linkers' settings: no server");
        assert.strictEqual(await p.evaluate(() => document.getElementById("glorp-linkers-video").paused), false, "still playing: " + JSON.stringify(await p.evaluate(() => window.__log)));
        await until(() => p.evaluate(() => document.querySelector("#glorp-player .gp-row > button:first-child").getAttribute("aria-label") === "Pause"), 3000, "the button says Pause while it plays");
        await p.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + "/linkers.png" : "/dev/null" }).catch(() => {});
        await p.close();
      });
      await check("Linkers (stand-in): saved while paused past what it lists, plays on from the pause in the same stream and catches up", async () => {
        const p = await linkersPage(Object.assign({}, CONFIG, { saveAt: 256 }));
        await until(() => p.evaluate(() => { const v = document.getElementById("glorp-linkers-video"); return v && !v.paused && v.currentTime > 6; }), 40000, "playing");
        const kept = await p.evaluate(() => document.getElementById("glorp-linkers-video").buffered.start(0));
        await playL(p);
        await sleep(40000);
        const paused = await status(p);
        assert(/^Paused\s+\u00b7\s+0:(3\d|4\d) saved\s+\u00b7\s+room for about \d+ min more$/.test(paused), "about 40 s saved: " + paused);
        await playL(p);
        await until(async () => (await behindL(p)) >= 30, 15000, "playing on from the pause: " + await status(p));
        await until(() => p.evaluate(() => document.getElementById("glorp-linkers-video").playbackRate > 1), 10000, "catching up");
        assert(await p.evaluate((k) => { const b = document.getElementById("glorp-linkers-video").buffered; return b.length > 0 && b.start(0) <= k + 0.5; }, kept), "kept from before the pause");
        const log = await p.evaluate(() => window.__log);
        assert(!log.some((l) => /jumped ahead/.test(l)), "no jump by itself: " + log.join(" / "));
        await p.close();
      });
      await check("Linkers (stand-in): a pause shorter than what it lists, saved: back to its own playlist without an error", async () => {
        const p = await linkersPage(Object.assign({}, CONFIG, { saveAt: 256 }));
        await until(() => p.evaluate(() => { const v = document.getElementById("glorp-linkers-video"); return v && !v.paused && v.currentTime > 6; }), 40000, "playing");
        await playL(p);
        await sleep(7000);
        await playL(p);
        await until(() => p.evaluate(() => window.__log.some((l) => /what was saved is dropped/.test(l))), 20000, "saving ends");
        await sleep(9000);
        const log = await p.evaluate(() => window.__log);
        assert(!log.some((l) => /hls\.js stopped/.test(l)), "no error: " + log.join(" / "));
        assert(await p.evaluate(() => { const v = document.getElementById("glorp-linkers-video"); return !v.paused && v.readyState >= 3; }), "plays on");
        await p.close();
      });
      await check("Linkers (stand-in): nothing saved and paused past what it lists: back at live, and it says so", async () => {
        const p = await linkersPage(Object.assign({}, CONFIG, { saveAt: 0 }));
        await until(() => p.evaluate(() => { const v = document.getElementById("glorp-linkers-video"); return v && !v.paused && v.currentTime > 4; }), 40000, "playing");
        await playL(p);
        await sleep(35000);
        await playL(p);
        await until(() => p.evaluate(() => { const n = document.querySelector("#glorp-player .gp-note"); return !n.hidden && /Paused longer than Linkers keeps/.test(n.textContent); }), 3000, "says it's back at live");
        await until(async () => { const b = await behindL(p); return b > 0 && b < 16; }, 20000, "at live: " + await status(p));
        await p.close();
      });
    } finally {
      ff.kill();
    }
  } finally {
    await browser.close();
  }
  if (failed) { console.log(failed + " failed"); process.exit(1); }
})();
