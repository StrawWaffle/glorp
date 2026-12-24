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
      const loaded = [];
      await c.page.route(/imgur\.com|duckduckgo\.com/, (r) => { loaded.push(r.request().url()); return r.fulfill({ status: 200, contentType: "image/png", body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") }); });
      await test("Imgur through DuckDuckGo: pictures and pages, nothing from Imgur itself; off again, Imgur's own", async () => {
        c.say("Ann", "look https://i.imgur.com/abcdefg.png", null);
        c.say("Bo", "and https://imgur.com/hijklmn", null);
        await c.settle();
        assert.deepStrictEqual(loaded.sort(), ["abcdefg.png", "hijklmnm.jpg"].map((x) => "https://external-content.duckduckgo.com/iu/?u=https%3A%2F%2Fi.imgur.com%2F" + x));
        loaded.length = 0;
        await c.page.evaluate(() => window.__setGlorp("imgurProxy", false));
        await c.settle();
        assert.deepStrictEqual(loaded.sort(), ["https://i.imgur.com/abcdefg.png", "https://i.imgur.com/hijklmnm.jpg"]);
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
