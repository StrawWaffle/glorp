// Nuke and mutelinks warnings on destiny.gg's own chat page, with chat's sockets and Glorp's
// server answered here (real-chat.cjs; nothing goes to chat):
//   node scripts/userscript-test/warnings-check.cjs <path to playwright> [userscript file] [screenshot folder]
"use strict";
const path = require("path");
const assert = require("assert");
const pwPath = process.argv[2];
if (!pwPath) { console.error("usage: warnings-check.cjs <playwright> [userscript file] [screenshot folder]"); process.exit(2); }
const { chromium } = require(pwPath);
const openChat = require("./real-chat.cjs");
let failed = 0;
async function test(name, fn) { try { await fn(); console.log("ok  " + name); } catch (e) { failed++; console.log("FAIL " + name + "\n     " + e.message); } }

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  /** Chat as someone signed in sees it, with mutelinks as [mutelinks]. */
  async function open(mutelinks, settings) {
    const c = await openChat(browser, settings || {}, process.argv[3] || undefined, (r) => /\/modstate$/.test(r.url) ?
      [200, JSON.stringify({ nukes: [{ word: "cat", type: "mute", duration: "10m" }], mutelinks, stale: false })] : null);
    c.write = (text) => c.page.evaluate((t) => {
      const i = document.getElementById("chat-input-control"); i.value = t; i.dispatchEvent(new Event("input", { bubbles: true }));
      const b = document.getElementById("glorp-alert");
      return b && !b.hidden ? { text: b.textContent, soft: b.classList.contains("glorp-soft") } : null;
    }, text);
    /** Whether Enter is held back. */
    c.enter = () => c.page.evaluate(() => {
      const i = document.getElementById("chat-input-control"), v = i.value;
      // Stopped before chat's own handler either way, so nothing is tried to be sent.
      const stop = (e) => { e.stopImmediatePropagation(); }; i.addEventListener("keypress", stop, true);
      const e = new KeyboardEvent("keypress", { key: "Enter", keyCode: 13, bubbles: true, cancelable: true });
      i.dispatchEvent(e); i.removeEventListener("keypress", stop, true); i.value = v;
      return e.defaultPrevented;
    });
    /** Signed in, and the nukes and mutelinks read. */
    c.ready = async () => {
      await c.page.evaluate(() => { document.getElementById("chat-input-control").placeholder = "Write something Me ..."; });
      for (let n = 0; n < 40 && !(await c.write("a cat")); n++) await c.page.waitForTimeout(250);
    };
    await c.ready();
    return c;
  }
  const repeat = { status: "repeat", user: "SomeMod", duration: "10m" };
  await Promise.all([
    (async () => {
      const c = await open(repeat);
      await test("repeat: a link nobody posted gets a note, and Enter goes through", async () => {
        const w = await c.write("look https://x.com/a/status/1");
        assert(w && w.soft && /Repeated links get you a 10m mute right now/.test(w.text), JSON.stringify(w));
        assert.strictEqual(await c.enter(), false);
      });
      await test("repeat: someone posts it while it's in the box: it turns into a warning, and the first Enter only asks", async () => {
        c.say("Viewer", "wow https://x.com/a/status/1?s=46 !");
        await c.settle();
        const b = await c.page.evaluate(() => { const e = document.getElementById("glorp-alert"); return [e.textContent, e.className]; });
        assert(/posted in the last 10 minutes/.test(b[0]) && !/soft/.test(b[1]), b.join(" | "));
        if (process.argv[4]) await c.page.screenshot({ path: path.join(process.argv[4], "repeat.png") });
        assert.strictEqual(await c.enter(), true);
        assert.strictEqual(await c.enter(), false);
      });
      await test("repeat: no note without a link, and the box is clean again", async () => {
        assert.strictEqual(await c.write("hello"), null);
        const w = await c.write("https://x.com/b"); assert(w.soft);
        if (process.argv[4]) await c.page.screenshot({ path: path.join(process.argv[4], "note.png") });
      });
      await test("repeat: a refresh keeps the links posted; turning the warnings off drops them", async () => {
        await c.page.reload({ waitUntil: "load" });
        await c.page.waitForSelector("#glorp-stuck", { state: "attached", timeout: 8000 });
        assert.strictEqual(await c.page.evaluate(() => document.querySelectorAll("#chat-win-main .msg-user").length), 0, "chat's lines are gone");
        await c.ready();
        assert.strictEqual((await c.write("https://x.com/a/status/1")).soft, false);
        await c.page.evaluate(() => window.__setGlorp("warnings", false));
        await c.settle();
        assert.strictEqual(await c.page.evaluate(() => localStorage.getItem("glorp-recent-links")), null);
        await c.page.evaluate(() => window.__setGlorp("warnings", true));
        await c.ready();
      });
      await test("a nuke catches the word, not a longer one", async () => {
        assert.strictEqual(await c.write("a category"), null);
        assert(/is nuked/.test((await c.write("a cat")).text));
        assert.deepStrictEqual(c.errors, []);
      });
      await c.close();
    })(),
    (async () => {
      const c = await open(repeat, { ignored: [] });
      await test("repeat: links from the backlog chat loads on connecting count too", async () => {
        const line = (text, ago) => "MSG " + JSON.stringify({ id: 9, nick: "Early", features: [], createdDate: "2020-01-01T00:00:00Z", timestamp: Date.now() - ago, data: text, watching: null });
        c.send("HISTORY " + JSON.stringify([line("https://x.com/old", 660000), line("https://x.com/recent", 300000)]));
        c.send('NAMES {"connectioncount":1,"users":[{"id":9,"nick":"Early","features":[]}]}');
        await c.page.waitForTimeout(1600);
        assert.strictEqual((await c.write("https://x.com/recent")).soft, false);
        assert.strictEqual((await c.write("https://x.com/old")).soft, true);
      });
      await c.close();
    })(),
    (async () => {
      const c = await open({ status: "on", user: "SomeMod", duration: "5m" });
      await test("on: held back only when the message names the moderator", async () => {
        assert.strictEqual((await c.write("https://x.com/a")).soft, true);
        assert.strictEqual((await c.write("@SomeMod https://x.com/a")).soft, false);
      });
      await c.close();
    })(),
    (async () => {
      const c = await open({ status: "off", user: "SomeMod", duration: "5m" });
      await test("off: links are left alone", async () => { c.say("Viewer", "https://x.com/a"); await c.settle(); assert.strictEqual(await c.write("https://x.com/a"), null); });
      await c.close();
    })(),
  ]);
  await browser.close();
  console.log(failed ? failed + " failed" : "all passed");
  process.exitCode = failed ? 1 : 0;
})();
