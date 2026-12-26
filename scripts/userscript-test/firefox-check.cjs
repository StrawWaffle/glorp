// Glorp in Linkers' player on the real bigscreen, in a real Firefox with a real userscript
// manager (Chrome shows nothing of Firefox's walls between a userscript and the page).
//   node scripts/userscript-test/firefox-check.cjs <manager.xpi> <live Linkers channel>
// Managers: https://addons.mozilla.org/firefox/downloads/latest/violentmonkey/latest.xpi and
// .../tampermonkey/latest.xpi. Run both: on 26 Dec 2026 4.31 played in Tampermonkey and not in
// Violentmonkey. FIREFOX=<path> for another Firefox, SCRIPT=<path> for another script. Firefox
// runs headless on a new profile of its own, removed after; Glorp's API is kept out, so the run
// isn't counted; nothing is signed in and nothing goes to chat.
"use strict";
const fs = require("fs"), os = require("os"), net = require("net"), path = require("path"), http = require("http");
const { spawn } = require("child_process");
const [xpi, channel] = process.argv.slice(2);
if (!xpi || !channel) { console.error("usage: firefox-check.cjs <manager.xpi> <live linkers channel>"); process.exit(2); }
const script = process.env.SCRIPT || path.join(__dirname, "..", "..", "pages/userscript/glorp.user.js");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Firefox driven over Marionette, its own remote control: no driver to install.
async function firefox() {
  const port = 20000 + Math.floor(Math.random() * 20000), profile = fs.mkdtempSync(path.join(os.tmpdir(), "glorp-firefox-"));
  const prefs = { "marionette.port": port, "browser.shell.checkDefaultBrowser": false, "app.update.enabled": false, "browser.aboutwelcome.enabled": false,
    "datareporting.policy.dataSubmissionEnabled": false, "extensions.autoDisableScopes": 0, "network.dns.localDomains": "glorp-api.strawwaffle.dev" };
  fs.writeFileSync(path.join(profile, "user.js"), Object.keys(prefs).map((k) => "user_pref(" + JSON.stringify(k) + ", " + JSON.stringify(prefs[k]) + ");").join("\n"));
  const child = spawn(process.env.FIREFOX || "C:/Program Files/Mozilla Firefox/firefox.exe", ["-headless", "-no-remote", "-marionette", "-remote-allow-system-access", "-profile", profile],
    { stdio: "ignore", env: Object.assign({}, process.env, { MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: "1" }) });
  let socket = null;
  for (let i = 0; i < 60 && !socket; i++) {
    socket = await new Promise((ok) => { const c = net.connect(port, "127.0.0.1", () => ok(c)); c.on("error", () => ok(null)); });
    if (!socket) await sleep(500);
  }
  if (!socket) { child.kill(); throw new Error("Firefox didn't answer"); }
  let buf = Buffer.alloc(0), id = 0;
  const waiting = {};
  socket.on("error", () => {});
  socket.on("data", (d) => {
    buf = Buffer.concat([buf, d]);
    for (;;) {
      const colon = buf.indexOf(58), size = Number(buf.slice(0, Math.max(0, colon)));
      if (colon < 0 || buf.length < colon + 1 + size) return;
      const m = JSON.parse(buf.slice(colon + 1, colon + 1 + size));
      buf = buf.slice(colon + 1 + size);
      const w = Array.isArray(m) && waiting[m[1]];
      if (w) { delete waiting[m[1]]; if (m[2]) w.no(new Error(m[2].error + ": " + m[2].message)); else w.ok(m[3]); }
    }
  });
  const cmd = (name, params) => new Promise((ok, no) => { const m = JSON.stringify([0, ++id, name, params || {}]); waiting[id] = { ok, no }; socket.write(Buffer.byteLength(m) + ":" + m); });
  const js = async (fn, ...args) => (await cmd("WebDriver:ExecuteScript", { script: "return (" + fn + ").apply(null, arguments)", args, sandbox: null })).value;
  await cmd("WebDriver:NewSession", { capabilities: { alwaysMatch: { pageLoadStrategy: "none" } } });
  return {
    cmd, js,
    // In the browser's own window: the only way to a manager's pages.
    browser: async (fn, ...args) => { await cmd("Marionette:SetContext", { value: "chrome" }); try { return await js(fn, ...args); } finally { await cmd("Marionette:SetContext", { value: "content" }); } },
    quit: async () => {
      await Promise.race([cmd("Marionette:Quit", { flags: ["eForceQuit"] }).catch(() => {}), sleep(4000)]);
      socket.destroy(); child.kill(); await sleep(1500);
      try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* still closing: left in the temp folder */ }
    },
  };
}

(async () => {
  const server = http.createServer((q, r) => { r.writeHead(200, { "content-type": "text/javascript; charset=utf-8" }); r.end(fs.readFileSync(script)); });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const f = await firefox();
  let good = false;
  try {
    await f.cmd("Addon:Install", { path: path.resolve(xpi), temporary: false });
    await sleep(4000);
    await f.browser((u) => { gBrowser.selectedTab = gBrowser.addTab(u, { triggeringPrincipal: Services.scriptSecurityManager.createContentPrincipal(Services.io.newURI(u), {}) }); },
      "http://127.0.0.1:" + server.address().port + "/glorp.user.js");
    let installed = false;
    for (let i = 0; i < 14 && !installed; i++) {
      await sleep(1500);
      installed = await f.browser(() => {
        const code = `(function () { var b = [...content.document.querySelectorAll("button,input[type=button],input[type=submit]")].filter((x) => /^\\W*install/i.test((x.value || x.textContent).trim()) && !x.disabled)[0];
          if (b) { b.click(); sendAsyncMessage("glorp:installed"); } })()`;
        for (const t of gBrowser.tabs) {
          const b = t.linkedBrowser;
          if (!/^moz-extension:.*(confirm|ask)/.test(b.currentURI.spec)) continue;
          b.messageManager.addMessageListener("glorp:installed", () => { window.glorpInstalled = true; });
          b.messageManager.loadFrameScript("data:," + encodeURIComponent(code), false);
        }
        return !!window.glorpInstalled;
      });
    }
    if (!installed) throw new Error("the manager's Install button wasn't found");
    await sleep(3000);
    await f.cmd("WebDriver:SwitchToWindow", { handle: (await f.cmd("WebDriver:NewWindow", { type: "tab", focus: true })).handle });
    await f.cmd("WebDriver:Navigate", { url: "https://www.destiny.gg/bigscreen#linkers/" + encodeURIComponent(channel) });
    let last = null;
    for (let i = 0; i < 10 && !good; i++) {
      await sleep(3000);
      await f.cmd("WebDriver:SwitchToFrame", { id: null });
      const el = await f.cmd("WebDriver:FindElement", { using: "css selector", value: "iframe[src*='linkers.ooo']" }).catch(() => null);
      if (!el) continue;
      await f.cmd("WebDriver:SwitchToFrame", { element: Object.values(el.value)[0] });
      last = await f.js(() => {
        const v = document.getElementById("glorp-linkers-video"), line = document.querySelector("#glorp-player .gp-line"), st = document.querySelector("#glorp-player .gp-status");
        return v && { t: v.currentTime, ready: v.readyState, paused: v.paused, timeline: !!line && !line.hidden, status: st && st.textContent };
      });
      good = !!last && last.t > 1 && last.ready >= 3 && !last.paused && last.timeline;
    }
    console.log((good ? "ok   " : "FAIL ") + path.basename(xpi) + ": " + channel + "'s stream plays in Glorp's player on bigscreen, with its timeline\n     " + JSON.stringify(last));
  } finally {
    server.close();
    await f.quit();
  }
  process.exit(good ? 0 : 1);
})().catch((e) => { console.log("FAIL " + e.message); process.exit(1); });
