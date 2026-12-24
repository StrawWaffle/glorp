// Sound and text files in the upload dialog, and Imgur through DuckDuckGo, on destiny.gg's own
// chat page (real-chat.cjs); the hosts' answers are made up here, nothing is uploaded:
//   node scripts/userscript-test/upload-kinds-check.cjs <path to playwright> [screenshot folder]
"use strict";
const path = require("path");
const assert = require("assert");
if (!process.argv[2]) { console.error("usage: upload-kinds-check.cjs <playwright> [screenshot folder]"); process.exit(2); }
const { chromium } = require(process.argv[2]);
const openChat = require("./real-chat.cjs");
const shots = process.argv[3] || null;
const fixture = (n) => path.join(__dirname, "fixtures", n);

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log("ok  " + name); } catch (e) { failed++; console.log("FAIL " + name + "\n     " + String(e.message).slice(0, 500)); }
}
const server = (r) => {
  if (r.url === "https://rentry.co/api/new") return [200, JSON.stringify({ status: "200", content: "OK", url: "https://rentry.co/ab12cd", edit_code: "Xy9z" })];
  if (r.url === "https://img.fish/up") return [200, JSON.stringify({ link: "https://img.fish/snd1.mp3", destroy: "https://img.fish/destroy/k1" })];
  return null;
};

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  const pick = async (c, file) => { await c.page.setInputFiles("#chat-input-wrap input[type=file]", file); await c.page.waitForSelector("#glorp-upload .glorp-up-go", { timeout: 5000 }); await c.page.waitForTimeout(300); };
  const words = (c) => c.page.locator("#glorp-upload").innerText();
  const jobs = [
    async () => {
      const c = await openChat(browser, { uploads: true }, null, server);
      await test("A sound file: played in the dialog, cleaned, to the usual host", async () => {
        await pick(c, fixture("tagged.mp3"));
        const t = await words(c);
        assert(/Upload this sound file\?/.test(t), t);
        assert(/To img\.fish/.test(t) && /Removed: hidden details/.test(t), t);
        assert(await c.page.evaluate(() => document.querySelector("#glorp-upload audio").duration > 0.9), "it plays here (the page's CSP lets it)");
        if (shots) await c.page.screenshot({ path: path.join(shots, "sound.png") });
        await c.page.click("#glorp-upload .glorp-up-go");
        await c.page.waitForFunction(() => /img\.fish\/snd1\.mp3/.test(document.getElementById("chat-input-control").value));
        const up = c.asked.find((r) => r.url === "https://img.fish/up");
        assert(/^audio\.mp3 audio\/mpeg \d+$/.test(up.form[0][1]), up.form[0][1]);
        assert.deepStrictEqual(c.errors, []);
      });
      await c.close();
    },
    async () => {
      const c = await openChat(browser, { uploads: true }, null, server);
      await test("A text file: shown, to Rentry when the usual host takes none, exactly as written", async () => {
        await pick(c, { name: "my private name.txt", mimeType: "text/plain", buffer: Buffer.from("# list\n* one <b>two</b>\n") });
        const t = await words(c);
        assert(/Upload this text\?/.test(t) && /img\.fish doesn't take text files, so this one goes to Rentry\./.test(t), t);
        assert(/# list\n\* one <b>two<\/b>/.test(t), "the text, as text");
        if (shots) await c.page.screenshot({ path: path.join(shots, "text.png") });
        await c.page.click("#glorp-upload .glorp-up-go");
        await c.page.waitForFunction(() => /rentry\.co\/ab12cd/.test(document.getElementById("chat-input-control").value));
        const up = c.asked.find((r) => r.url === "https://rentry.co/api/new");
        assert.deepStrictEqual(up.form, [["text", "```\n# list\n* one <b>two</b>\n```"]]);
        assert.deepStrictEqual(c.errors, []);
      });
      await c.close();
    },
    async () => {
      const c = await openChat(browser, { uploads: true }, null, server);
      await test("Something else is refused, and says what can be uploaded", async () => {
        await c.page.setInputFiles("#chat-input-wrap input[type=file]", { name: "a.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7 not a sound or a text file") });
        await c.page.waitForTimeout(400);
        assert(/Only pictures .* videos .* sound .* text /.test(await words(c)), await words(c));
      });
      await c.close();
    },
    async () => {
      const c = await openChat(browser, { pictures: true, imgurProxy: true });
      const loaded = [], opened = [];
      const png = { status: 200, contentType: "image/png", body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") };
      await c.page.route(/imgur\.com|duckduckgo\.com|7tv\.app/, (r) => { loaded.push(r.request().url()); return r.fulfill(png); });
      await c.page.context().route(/rmgur\.com|imgur\.com\/a\/|duckduckgo\.com/, (r) => { return r.request().isNavigationRequest() ? r.fulfill({ status: 200, contentType: "text/html", body: "ok" }) : r.fallback(); });
      const ddg = (x) => "https://external-content.duckduckgo.com/iu/?u=https%3A%2F%2Fi.imgur.com%2F" + x;
      await test("Imgur another way: previews load nothing from Imgur itself", async () => {
        c.say("Ann", "look https://i.imgur.com/abcdefg.png", null);
        c.say("Bo", "and https://imgur.com/hijklmn", null);
        c.say("Cy", "vid https://i.imgur.com/opqrstu.gifv", null);
        c.say("Dee", "album https://imgur.com/a/OvMZa", null);
        await c.settle();
        assert.deepStrictEqual(loaded.sort(), [ddg("abcdefg.png"), ddg("hijklmnm.jpg"), ddg("opqrstum.jpg")]);
        assert.strictEqual(await c.page.getAttribute(".glorp-inline-video", "data-glorp-video"), "https://rmgur.com/opqrstu.mp4");
      });
      await test("Links opened from chat go the same way; albums to Imgur; the link itself is untouched", async () => {
        const links = c.page.locator("#chat-win-main .msg-user .text a.externallink");
        const was = await links.evaluateAll((l) => l.map((a) => a.getAttribute("href")));
        for (const [i, button] of [[0, "left"], [1, "middle"], [2, "left"], [3, "left"]]) {
          const tab = c.page.context().waitForEvent("page", { timeout: 5000 });
          await links.nth(i).click({ button });
          const p = await tab;
          await p.waitForLoadState();
          opened.push(p.url());
          await p.close();
          await c.page.bringToFront();
        }
        assert.deepStrictEqual(opened, [ddg("abcdefg.png"), ddg("hijklmn.png"), "https://rmgur.com/opqrstu.mp4", "https://imgur.com/a/OvMZa"]);
        assert.deepStrictEqual(await links.evaluateAll((l) => l.map((a) => a.getAttribute("href"))), was);
      });
      await test("Off again, Imgur's own", async () => {
        await c.page.evaluate(() => window.__setGlorp("imgurProxy", false));
        await c.settle();
        // By address: destiny.gg's own preview on hover has loaded them already, so they may come from the cache.
        assert.deepStrictEqual(await c.page.locator(".glorp-inline-img").evaluateAll((l) => l.map((i) => i.src)), ["https://i.imgur.com/abcdefg.png", "https://i.imgur.com/hijklmnm.jpg", "https://i.imgur.com/opqrstum.jpg"]);
      });
      await test("A 7TV link shows its emote; the word itself stays a word", async () => {
        loaded.length = 0;
        c.say("Eve", "this one https://7tv.app/emotes/01F6MZGCNG000255K4X1K7NTHR", null);
        c.say("Eve", "https://7tv.app/emotes/global", null);
        await c.settle();
        assert.deepStrictEqual(loaded, ["https://cdn.7tv.app/emote/01F6MZGCNG000255K4X1K7NTHR/2x.webp"]);
        await c.page.evaluate(() => window.__setGlorp("sevenTv", false));
        await c.settle();
        assert.strictEqual(await c.page.locator('.glorp-inline-img[src*="7tv"]').count(), 0);
        assert.deepStrictEqual(c.errors, []);
      });
      await c.close();
    },
  ];
  await Promise.all(jobs.map((j) => j().catch((e) => { failed++; console.log("FAIL " + e.stack); })));
  await browser.close();
  console.log(failed ? failed + " failed" : passed + " passed");
  process.exit(failed ? 1 : 0);
})();
