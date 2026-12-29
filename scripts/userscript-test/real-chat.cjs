// destiny.gg's own chat page and chat-gui with the whole userscript, for the checks beside this
// file. Chat's sockets are answered here with made-up people and messages: nothing goes to
// chat, nobody signs in, and what the script asks through its manager is answered by [server]
// (404 without one), never sent.
"use strict";
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..", "..");
// DGG Radio's card, as the manager would @require it: ../dgg-radio beside the main checkout.
const card = (() => {
  for (let d = root; path.dirname(d) !== d; d = path.dirname(d)) {
    const f = path.join(d, "dgg-radio", "public", "card", "radio-card.js");
    if (fs.existsSync(f)) return fs.readFileSync(f, "utf8");
  }
  throw new Error("dgg-radio's card isn't beside this checkout");
})();

const GM_STUB = (seed) => `(function () {
  var store = { glorp: ${JSON.stringify(JSON.stringify(seed))} }, heard = [];
  window.GM = {
    getValue: function (k, d) { return Promise.resolve(k in store ? JSON.parse(store[k]) : d); },
    setValue: function (k, v) { store[k] = JSON.stringify(v); return Promise.resolve(); },
    xmlHttpRequest: function (o) {
      var form = o.data instanceof FormData ? Array.from(o.data, function (p) { return [p[0], typeof p[1] === "string" ? p[1] : p[1].name + " " + p[1].type + " " + p[1].size]; }) : null;
      window.__glorpServer({ method: o.method, url: o.url, form: form }).then(function (r) { if (o.onload) o.onload({ status: r[0], responseText: r[1], responseHeaders: r[2] || "" }); });
      return { abort: function () {} };
    },
  };
  window.GM_info = { script: { version: "9.99" } };
  window.GM_registerMenuCommand = function () {};
  window.GM_addValueChangeListener = function (k, f) { heard.push(f); };
  // As a change made in another tab or in bigscreen's page.
  window.__setGlorp = function (key, v) {
    var s = JSON.parse(store.glorp); s.settings[key] = { v: v, t: Date.now() }; store.glorp = JSON.stringify(s);
    heard.forEach(function (f) { f("glorp", null, s, true); });
  };
})();`;

/**
 * Chat with Glorp's [settings]; [file] is another build of the userscript. { page, errors, asked
 * (the manager's requests), sent (what chat sent), send(frame), say(nick, text, "platform/id"), settle(), close() }.
 */
module.exports = async function openChat(browser, settings, file, server) {
  const script = fs.readFileSync(file || path.join(root, "pages/userscript/glorp.user.js"), "utf8");
  const context = await browser.newContext({ viewport: { width: 420, height: 700 } });
  const page = await context.newPage();
  const errors = [], asked = [], sent = [], ids = {};
  page.on("pageerror", (e) => errors.push(String(e)));
  let chat = null, id = 1, at = Date.now() - 3600000; // a new time each: chat-gui drops a message it has already
  await page.routeWebSocket(/^wss:/, (ws) => {
    ws.onMessage((m) => { sent.push(String(m)); });
    if (/\/\/chat\./.test(ws.url())) { chat = ws; ws.send('NAMES {"connectioncount":1,"users":[]}'); }
  });
  await page.exposeFunction("__glorpServer", (r) => { asked.push(r); return (server && server(r)) || [404, ""]; });
  const state = { settings: {}, local: {} };
  Object.keys(settings).forEach((k) => { state.settings[k] = { v: settings[k], t: 5 }; });
  await page.addInitScript({ content: "if (window.top === window) {" + GM_STUB(state) + "}" });
  await page.addInitScript({ content: card + "\n" + script });
  await page.goto("https://www.destiny.gg/embed/chat", { waitUntil: "load" });
  await page.waitForSelector("#glorp-stuck", { state: "attached", timeout: 8000 });
  await page.waitForTimeout(500);
  return { page, errors, asked, sent, send: (f) => chat.send(f), settle: () => page.waitForTimeout(500), close: () => context.close(),
    say: (nick, text, on) => {
      ids[nick] = ids[nick] || ++id;
      const p = on && on.split("/");
      chat.send("MSG " + JSON.stringify({ id: ids[nick], nick, features: [], createdDate: "2020-01-01T00:00:00Z", timestamp: ++at, data: text,
        watching: p ? { platform: p[0], id: p[1] } : null }));
    } };
};
