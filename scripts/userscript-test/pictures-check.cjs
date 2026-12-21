// Pictures from sites off chat's own list, and what the upload flow says about each host, with
// the whole userscript in headless Chromium on stand-ins for chat's page and bigscreen:
//   node scripts/userscript-test/pictures-check.cjs <path to playwright> [screenshot folder]
// The script manager is a stand-in as in panel-check.cjs; img.fish and files.catbox.moe are
// answered here (and every request to them recorded), every other address is refused. Checks:
// 1. An img.fish picture is a placeholder and nothing is asked of img.fish; a catbox one loads;
//    an img.fish video tile names the site and the IP note.
// 2. Load loads that one picture only; "Always from img.fish" loads the rest, is kept in
//    state.local (not synced) and listed in Pictures settings, whose × takes it off.
// 3. Chat's own "Preview images from any site" on: no placeholder.
// 4. Uploads settings: each host's line and links; the upload dialog's line follows the host picked.
// 5. Glorp's light theme, and bigscreen (chat in a frame): the placeholder drawn there.
"use strict";
const fs = require("fs");
const path = require("path");
const http = require("http");
const assert = require("assert");

const pwPath = process.argv[2];
if (!pwPath) { console.error("usage: pictures-check.cjs <playwright> [screenshot folder]"); process.exit(2); }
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
    xmlHttpRequest: function (o) {
      (window.__glorpAsked = window.__glorpAsked || []).push(o.url);
      setTimeout(function () { if (o.onload) o.onload({ status: 404, responseText: "", responseHeaders: "" }); }, 10);
      return { abort: function () {} };
    },
  };
  window.GM_info = { script: { version: "9.99" } };
  window.GM_registerMenuCommand = function () {};
  window.GM_addValueChangeListener = function () {};
})();`;

const LINES = [
  ["Kettle", "https://img.fish/Abc123.png"],
  ["QuietMarmot", "https://files.catbox.moe/abc123.png"],
  ["Kettle", "https://img.fish/Def456.png"],
  ["Lumen", "https://img.fish/Vid789.mp4"],
  // The same video twice in one message (as a clip's title link and its address): one card.
  ["Pebble", ["https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3345s", "https://youtu.be/dQw4w9WgXcQ"]],
];
const lines = LINES.map(([n, l]) => `<div class="msg-chat msg-user" data-username="${n.toLowerCase()}"><a class="user">${n}</a><span class="text">${[].concat(l).map((u) => `<a class="externallink" href="${u}" target="_blank">${u}</a>`).join(" ")}</span></div>`).join("");
const CHAT = `<!doctype html><meta charset="utf-8"><title>chat</title>
<style>body{margin:0;background:#111;color:#ddd;font:14px sans-serif}#chat{position:relative;display:flex;flex-direction:column}
#chat-output-frame{flex:none;overflow:auto}.msg-chat{padding:2px 8px}.user{font-weight:600;margin-right:6px}.chat-tool-btn{display:inline-block;width:24px;height:24px;margin:2px;background:#333;cursor:pointer}.btn-icon{display:block;width:100%;height:100%}</style>
<div id="chat" class="chat"><div id="chat-output-frame"><div class="chat-output"><div class="chat-lines">${lines}</div></div></div>
<div id="chat-input-frame"><div id="chat-input-wrap" style="position:relative"><textarea id="chat-input-control" placeholder="Write something ..."></textarea></div></div>
<div id="chat-tools-wrap"><div class="chat-tools-group"><a id="chat-emoticon-btn" class="chat-tool-btn"></a><a id="chat-whisper-btn" class="chat-tool-btn"></a></div>
<div class="chat-tools-group"><a id="chat-watching-focus-btn" class="chat-tool-btn"><i class="btn-icon"></i></a><a id="chat-settings-btn" class="chat-tool-btn"></a><a id="chat-users-btn" class="chat-tool-btn"></a></div></div></div>
<script src="/gm.js"></script><script src="/radio-card.js"></script><script src="/glorp.user.js"></script>`;
const BIGSCREEN = `<!doctype html><meta charset="utf-8"><title>bigscreen</title>
<style>body{margin:0;display:flex;height:100vh;background:#000;color:#ddd;font:13px sans-serif}#stream{flex:1}#chat-panel{width:360px;display:flex;flex-direction:column}iframe{flex:1;border:0}</style>
<div id="stream"></div><div id="chat-panel"><iframe src="/embed/chat"></iframe></div>`;

const svg = (fill) => `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="${fill}"/></svg>`;
const SEED = { settings: { pictures: { v: true, t: 1 }, uploads: { v: true, t: 1 } }, local: { uploadExplained: true, counted: true } };

let tests = 0;
async function test(name, fn) { await fn(); tests++; console.log("ok  " + name); }

(async () => {
  const server = http.createServer((req, res) => {
    const u = req.url.split("?")[0];
    const body = { "/embed/chat": CHAT, "/bigscreen": BIGSCREEN, "/gm.js": GM_STUB, "/radio-card.js": radioCard, "/glorp.user.js": script }[u];
    if (body == null) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": /\.js$/.test(u) ? "text/javascript" : "text/html" });
    res.end(body);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch();
  const errors = [];
  const asked = [];
  const context = await browser.newContext({ viewport: { width: 420, height: 1600 } });
  await context.route((url) => !url.href.startsWith(base), (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === "img.fish" || u.hostname === "files.catbox.moe") { asked.push(u.hostname + u.pathname); return r.fulfill({ contentType: "image/svg+xml", body: svg(u.hostname === "img.fish" ? "#246" : "#642") }); }
    return r.abort();
  });
  const shot = async (page, name, opts) => { if (shots) await page.screenshot(Object.assign({ path: path.join(shots, name + ".png") }, opts)); };
  const open = async (seed, chat) => {
    const p = await context.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    await p.addInitScript(([s, c]) => {
      window.__glorpSeed = s;
      localStorage.setItem("chat.settings", JSON.stringify(Object.entries(c || {})));
    }, [seed, chat || null]);
    await p.goto(base + "/embed/chat");
    await p.waitForSelector("#chat-glorp-btn");
    await p.waitForSelector(".glorp-inline-row");
    return p;
  };
  const shotOf = async (loc, name) => { if (shots) await loc.screenshot({ path: path.join(shots, name + ".png") }); };
  const saved = (p) => p.evaluate(() => GM.getValue("glorp", null));
  try {
    let page;
    await test("an img.fish picture waits, with nothing asked of img.fish; catbox loads; the video tile says who sees the address", async () => {
      asked.length = 0;
      page = await open(SEED);
      await page.waitForFunction(() => document.querySelectorAll(".glorp-inline-row").length === 5);
      assert.strictEqual(await page.locator('.msg-chat[data-username="pebble"] .glorp-inline-row > *').count(), 1, "one card for one video linked twice");
      await page.waitForFunction(() => { const i = document.querySelector("img.glorp-inline-img"); return i && i.complete && i.naturalWidth > 0; });
      const asks = await page.$$eval(".glorp-inline-ask", (l) => l.map((b) => b.textContent));
      assert.deepStrictEqual(asks, Array(2).fill("Picture from img.fishLoading it shares your IP address with img.fishLoadAlways from img.fish"));
      assert.deepStrictEqual(await page.$$eval("img.glorp-inline-img", (l) => l.map((i) => i.getAttribute("src"))), ["https://files.catbox.moe/abc123.png"]);
      const tile = await page.textContent(".glorp-inline-video");
      assert(/Video · img\.fish/.test(tile) && /shares your IP address with img\.fish/.test(tile), tile);
      assert.deepStrictEqual(asked, ["files.catbox.moe/abc123.png"]);
      await shotOf(page.locator("#chat-output-frame"), "pictures-ask");
    });

    await test("Load loads that one only; a click on the placeholder opens nothing", async () => {
      await page.click(".glorp-inline-ask >> nth=0 >> .glorp-ask-text");
      assert.strictEqual(await page.$("#glorp-lightbox"), null);
      await page.click(".glorp-inline-ask >> nth=0 >> button.glorp-ask-btn >> nth=0");
      await page.waitForFunction(() => Array.from(document.querySelectorAll("img.glorp-inline-img")).filter((i) => i.complete && i.naturalWidth).length === 2);
      assert.strictEqual(await page.locator(".glorp-inline-ask").count(), 1);
      assert.deepStrictEqual(asked, ["files.catbox.moe/abc123.png", "img.fish/Abc123.png"]);
      assert.strictEqual(((await saved(page)).local.pictureSites || []).length, 0, "nothing remembered");
    });

    await test("\"Always from img.fish\" loads the rest, stays in this browser, and Pictures settings can take it off", async () => {
      await page.click(".glorp-inline-ask >> button:has-text(\"Always from img.fish\")");
      await page.waitForFunction(() => !document.querySelector(".glorp-inline-ask"));
      await page.waitForFunction(() => Array.from(document.querySelectorAll("img.glorp-inline-img")).filter((i) => i.complete && i.naturalWidth).length === 3);
      assert(asked.includes("img.fish/Def456.png"));
      let g = await saved(page);
      assert.deepStrictEqual(g.local.pictureSites, ["img.fish"]);
      assert(!("pictureSites" in g.settings), "not synced");
      // The video tile drawn from now on no longer warns.
      await page.click("#chat-glorp-btn");
      await page.click("#glorp-settings .gs-nav-item:has-text('Pictures and posts')");
      const box = page.locator("#glorp-settings .form-group:has(label:has-text('Picture sites you allowed'))");
      assert.strictEqual(await box.locator(".gs-site").textContent(), "img.fish×");
      await shot(page, "pictures-settings-allowed");
      await box.locator(".gs-site-x").click();
      g = await saved(page);
      assert.deepStrictEqual(g.local.pictureSites, []);
      assert.strictEqual(await page.locator("#glorp-settings label:has-text('Picture sites you allowed')").count(), 0);
      await page.keyboard.press("Escape");
      await page.close();
    });

    await test("in the large view, the arrows reach the img.fish video, which asks before downloading", async () => {
      const p = await open(SEED);
      await p.waitForFunction(() => { const i = document.querySelector("img.glorp-inline-img"); return i && i.complete && i.naturalWidth > 0; });
      await p.click("img.glorp-inline-img");
      await p.waitForSelector("#glorp-lightbox");
      await p.keyboard.press("ArrowRight");
      await p.waitForSelector("#glorp-lightbox .glorp-lb-ask");
      assert(/Video from img\.fish/.test(await p.textContent("#glorp-lightbox .glorp-lb-note")));
      const vids = () => p.evaluate(() => (window.__glorpAsked || []).filter((u) => /Vid789/.test(u)).length);
      assert.strictEqual(await vids(), 0, "nothing downloaded before the choice");
      await shot(p, "lightbox-ask");
      await p.click("#glorp-lightbox .glorp-lb-ask button >> nth=0");
      await p.waitForFunction(() => (window.__glorpAsked || []).some((u) => /Vid789/.test(u)));
      await p.keyboard.press("Escape");
      await p.close();
    });

    await test("chat's own \"Preview images from any site\": no placeholder", async () => {
      asked.length = 0;
      const p = await open(SEED, { previewallimages: true });
      await p.waitForFunction(() => document.querySelectorAll("img.glorp-inline-img").length === 3);
      assert.strictEqual(await p.locator(".glorp-inline-ask").count(), 0);
      await p.close();
    });

    await test("Uploads settings: each host's line and links to its site and terms", async () => {
      const p = await open(SEED);
      await p.setViewportSize({ width: 1100, height: 900 });
      await p.click("#chat-glorp-btn");
      await p.click("#glorp-settings .gs-nav-item:has-text('Uploads')");
      // One line per host; only the picked one's says who sees what, with its site and terms.
      const abouts = () => p.$$eval("#glorp-settings .glorp-host .glorp-host-about", (l) => l.map((a) => a.textContent));
      let got = await abouts();
      assert.strictEqual(got.length, 1, got.join("\n"));
      assert(/^Not previewed in destiny\.gg chat for most people; they see a link\. Glorp users who load it share their IP address with img\.fish\. img\.fish · Terms$/.test(got[0]), got[0]);
      const links = await p.$$eval("#glorp-settings .glorp-host:first-of-type .glorp-host-about a", (l) => l.map((a) => [a.href, a.target]));
      assert.deepStrictEqual(links, [["https://img.fish/", "_blank"], ["https://img.fish/tos", "_blank"]]);
      await p.check("#glorp-settings input[name=glorp-upload-host][value=catbox]");
      await p.waitForFunction(() => [...document.querySelectorAll("#glorp-settings .glorp-host .glorp-host-about")].some((a) => /catbox\.moe/.test(a.textContent)));
      got = await abouts();
      assert(got.length === 1 && /^Previewed in destiny\.gg chat; everyone who sees it loads it from catbox\.moe/.test(got[0]), got.join("\n"));
      assert.strictEqual(await p.locator("#glorp-settings label:has-text('catbox.moe account (optional)')").count(), 1, "catbox's account box with catbox picked");
      await p.check("#glorp-settings input[name=glorp-upload-host][value=imgfish]");
      await p.waitForFunction(() => [...document.querySelectorAll("#glorp-settings .glorp-host .glorp-host-about")].some((a) => /img\.fish/.test(a.textContent)));
      assert.strictEqual(await p.locator("#glorp-settings label:has-text('catbox.moe account (optional)')").count(), 0, "no account box for img.fish");
      await p.locator("#glorp-settings .glorp-hosts[role=radiogroup]").scrollIntoViewIfNeeded();
      await shot(p, "uploads-settings-hosts");
      await p.keyboard.press("Escape");

      // The upload dialog, from a pasted picture: the line follows the host picked.
      await p.evaluate(async () => {
        const c = document.createElement("canvas"); c.width = 64; c.height = 48;
        const x = c.getContext("2d"); x.fillStyle = "#5a8"; x.fillRect(0, 0, 64, 48);
        const blob = await new Promise((r) => c.toBlob(r, "image/png"));
        const dt = new DataTransfer(); dt.items.add(new File([blob], "a.png", { type: "image/png" }));
        document.getElementById("chat-input-control").dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
      });
      await p.waitForSelector("#glorp-upload .glorp-up-host .glorp-host-about");
      const line = () => p.textContent("#glorp-upload .glorp-up-host .glorp-host-about");
      assert(/share their IP address with img\.fish/.test(await line()));
      await p.click("#glorp-upload .glorp-up-line");
      await p.selectOption("#glorp-upload select[data-k=host]", "catbox");
      assert(/^Previewed in destiny\.gg chat; everyone who sees it loads it from catbox\.moe/.test(await line()), await line());
      await shot(p, "upload-dialog-catbox");
      await p.selectOption("#glorp-upload select[data-k=host]", "puticu");
      assert(/share their IP address with put\.icu\. put\.icu$/.test(await line()), await line());
      await shot(p, "upload-dialog-puticu");
      await p.close();
    });

    await test("Glorp's light theme and bigscreen draw the placeholder", async () => {
      const light = JSON.parse(JSON.stringify(SEED));
      light.settings["look.browser.theme"] = { v: "GlorpLight", t: 1 };
      const p = await open(light);
      await p.waitForFunction(() => document.querySelectorAll(".glorp-inline-ask").length === 2);
      const look = await p.$eval(".glorp-inline-ask", (b) => ({ color: getComputedStyle(b).color, h: b.getBoundingClientRect().height, w: b.getBoundingClientRect().width }));
      assert(look.h < 90 && look.w <= 420, JSON.stringify(look));
      await shotOf(p.locator("#chat-output-frame"), "pictures-ask-light");
      await p.close();
      const big = await context.newPage();
      big.on("pageerror", (e) => errors.push(e.message));
      await big.addInitScript((s) => { window.__glorpSeed = s; }, SEED);
      await big.setViewportSize({ width: 1100, height: 640 });
      await big.goto(base + "/bigscreen");
      const frame = big.frames().find((f) => /\/embed\/chat/.test(f.url())) || (await (await big.waitForSelector("iframe")).contentFrame());
      await frame.waitForSelector(".glorp-inline-ask");
      await shot(big, "pictures-ask-bigscreen");
      await big.close();
    });
  } finally {
    await browser.close();
    server.close();
  }
  assert.deepStrictEqual(errors, [], "no errors in the pages");
  console.log(tests + " checks passed");
})().catch((e) => { console.error(e); process.exit(1); });
