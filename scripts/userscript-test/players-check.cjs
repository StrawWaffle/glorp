// Glorp in Kick's and AngelThump's players ("Stream players" in pages/userscript/glorp.user.js),
// against the real players in Chrome (headless; Chrome, not Playwright's Chromium, which
// can't play Kick's H.264). The page part goes in as the page starts, as the userscript puts it.
//   node scripts/userscript-test/players-check.cjs <path to playwright> <live Kick channel> [live AngelThump channel]
// A live AngelThump channel is looked up when none is given. Checks:
// 1. Kick: Glorp's bar, the delay, catching up, rewinding into the recording, faster, back to live.
// 2. Kick with Kickstiny's mark on the page: Glorp says so and stays out.
// 3. AngelThump: the bar, a server picked by hand carries the stream, Fastest picks one.
// 4. AngelThump with Edge Picker's mark: Glorp says so, stays out, and moves no request.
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
const page = new Function(src.slice(a, b) + "\nreturn [catchUpRate, parseKickTime, clockText, edgeOf, edgeRewrite, glorpPlayerPage];")().map(String).join("\n");

const CONFIG = { kick: true, at: true, catchUp: 1.5, behind: 3.5 };
function init(kind, before, config) {
  return (before || "") + "\nwindow.__seen = []; document.addEventListener('glorp-player-seen', function (e) { window.__seen.push(JSON.parse(e.detail).other); });\n" +
    page + "\nglorpPlayerPage(" + JSON.stringify(kind) + ");\n" +
    "document.dispatchEvent(new CustomEvent('glorp-player-config', { detail: " + JSON.stringify(JSON.stringify(config || CONFIG)) + " }));\n";
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
async function check(name, fn) {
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
  const context = await browser.newContext({ viewport: { width: 960, height: 540 } });
  try {
    const kickUrl = "https://player.kick.com/" + kickChannel + "?autoplay=true&muted=true";

    await check("Kick: bar, delay, catching up, rewind, faster, back to live", async () => {
      const p = await context.newPage();
      await p.addInitScript(init("kick"));
      await p.goto(kickUrl);
      await until(() => p.evaluate(() => window.__seen.length > 0), 30000, "Glorp decided");
      assert.deepStrictEqual(await p.evaluate(() => window.__seen), [null]);
      await until(() => p.evaluate(() => /^Live/.test(document.querySelector("#glorp-pbar .g-text").textContent) && /s behind/.test(document.querySelector("#glorp-pbar .g-text").textContent)), 20000, "the delay shows");
      // Fallen behind: half speed for 12 s, about 6 s more delay, all of it buffered.
      await p.evaluate(() => { document.querySelector("video").playbackRate = 0.5; });
      await sleep(12000);
      await p.evaluate(() => { document.querySelector("video").playbackRate = 1; });
      // Kick's player takes a new speed a moment after it's set.
      await until(() => p.evaluate(() => /catching up/.test(document.querySelector("#glorp-pbar .g-text").textContent) && document.querySelector("video").playbackRate > 1), 20000, "catching up, faster");
      await until(() => p.evaluate(() => !/catching up/.test(document.querySelector("#glorp-pbar .g-text").textContent) && document.querySelector("video").playbackRate === 1), 30000, "caught up, normal speed");
      // The recording: its timeline shows once it's found.
      await until(() => p.evaluate(() => !document.querySelector("#glorp-pbar input[type=range]").hidden), 30000, "the timeline shows");
      const before = await p.evaluate(() => {
        const r = document.querySelector("#glorp-pbar input[type=range]");
        r.value = String(Number(r.max) - 180);
        r.dispatchEvent(new Event("change"));
        return Number(r.max);
      });
      await until(() => p.evaluate(() => /behind$/.test(document.querySelector("#glorp-pbar .g-text").textContent) && !document.querySelector("#glorp-pbar button[title='Back to live']").hidden), 20000, "rewound");
      const t1 = await p.evaluate(() => document.querySelector("#glorp-pbar .g-text").textContent);
      assert(/^−(2|3):\d\d behind$/.test(t1), "about 3 minutes behind: " + t1 + " (timeline " + before + " s)");
      // Faster: Catch up goes to 1.25x, then 1.5x.
      await p.evaluate(() => { const s = [...document.querySelectorAll("#glorp-pbar button")].find((x) => /Catch up/.test(x.textContent)); s.click(); s.click(); });
      await until(() => p.evaluate(() => document.querySelector("video").playbackRate === 1.5), 10000, "rewound at 1.5x");
      assert(/1\.5×/.test(await p.evaluate(() => document.getElementById("glorp-pchip").textContent)));
      await p.evaluate(() => document.querySelector("#glorp-pbar button[title='Back to live']").click());
      await until(() => p.evaluate(() => /^Live/.test(document.querySelector("#glorp-pbar .g-text").textContent) && document.querySelector("#glorp-pbar button[title='Back to live']").hidden), 15000, "back to live");
      await until(() => p.evaluate(() => { const v = document.querySelector("video"); return !v.paused && v.readyState >= 3; }), 15000, "playing live again");
      assert.strictEqual(p.url(), kickUrl, "no reload");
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
      assert.strictEqual(await p.evaluate(() => !!document.getElementById("glorp-pbar")), false);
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

      await check("AngelThump (" + at + "): bar, a server picked by hand, Fastest", async () => {
        const p = await context.newPage();
        await p.addInitScript(init("at"));
        await p.goto(atUrl);
        await until(() => p.evaluate(() => window.__seen.length > 0), 15000, "Glorp decided");
        assert.deepStrictEqual(await p.evaluate(() => window.__seen), [null]);
        await p.evaluate(() => { const v = document.querySelector("video"); if (v) { v.muted = true; v.play().catch(() => {}); } });
        await until(() => p.evaluate(() => / s behind · [A-Z0-9]+/.test(document.querySelector("#glorp-pbar .g-text").textContent)), 30000, "the delay and server show");
        const site = (await servedFrom(p)).pop();
        const other = site === "nyc1.angelthump.com" ? "ams1.angelthump.com" : "nyc1.angelthump.com";
        await p.selectOption("#glorp-pbar select", other);
        await until(async () => (await servedFrom(p)).slice(-2).every((h) => h === other), 20000, "pieces from " + other);
        const label = other.split(".")[0].toUpperCase();
        await until(() => p.evaluate((l) => document.querySelector("#glorp-pbar .g-text").textContent.indexOf(l) >= 0, label), 5000, "the bar names " + label);
        await p.selectOption("#glorp-pbar select", "fastest");
        await until(() => p.evaluate(() => /Fastest \([A-Z0-9]+\)/.test([...document.querySelectorAll("#glorp-pbar option")].map((o) => o.textContent).join("|"))), 15000, "Fastest found one");
        await p.evaluate(() => localStorage.removeItem("glorp-at-server"));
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
        assert.strictEqual(await p.evaluate(() => !!document.getElementById("glorp-pbar")), false);
        await p.evaluate(() => localStorage.removeItem("glorp-at-server"));
        await p.close();
      });
    }
  } finally {
    await browser.close();
  }
  if (failed) { console.log(failed + " failed"); process.exit(1); }
})();
