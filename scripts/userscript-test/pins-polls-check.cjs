// What stays over the top of chat, on destiny.gg's own chat page (real-chat.cjs: made-up people
// and messages, nothing goes to chat):
//   node scripts/userscript-test/pins-polls-check.cjs <path to playwright> [userscript file] [screenshot folder]
// 1. A mention kept in view: its colour edge to edge, two lines at most, its close button free of
//    chat's pin button, a click goes to it.
// 2. Chat's polls in two columns when every option fits on one line, else as chat-gui has them;
//    a vote still goes to the option clicked, and chat stays at its newest line.
// 3. A film poll's options and results the same.
"use strict";
const path = require("path");
const assert = require("assert");
const pwPath = process.argv[2];
if (!pwPath) { console.error("usage: pins-polls-check.cjs <playwright> [userscript file] [screenshot folder]"); process.exit(2); }
const { chromium } = require(pwPath);
const openChat = require("./real-chat.cjs");
let tests = 0;
const failed = [];
async function test(name, fn) {
  try { await fn(); tests++; console.log("ok  " + name); } catch (e) { failed.push(name); console.log("FAIL " + name + "\n     " + String(e.message).split("\n").slice(0, 14).join("\n     ")); }
}
const TEN = ["Alien", "Heat", "Jaws", "Dune", "Fargo", "Se7en", "Up", "Akira", "Drive", "Tenet"];
const LONG = ["The Lord of the Rings: The Return of the King", "Alien", "The Assassination of Jesse James by the Coward Robert Ford", "Heat", "Dune", "Jaws", "Up", "Akira", "Drive"];
// As chat's own polls have been: a sentence among short ones, all of them sentences, an address.
const REAL = {
  mixed: ["yes", "no", "ACKSHUALLY i think all art is derivative, no art is truly original ACKSHUALLY", "idk guh"],
  middling: ["yes, but i understand they cant", "yes, and they could be doing more (direct action, etc.)", "no, i think they are doing well", "idk"],
  classes: ["ranged (pistols, rifles, bows)", "mage/scholar (magic, intellect)", "melee/knight (unarmed, swords)", "diplomat (speech, intimidation)", "rogue (thief, stealth)"],
  two: ["the first one, because it has more to say about how people really behave when nobody is looking at them", "https://example.com/a/very/long/address/with/no/spaces/in/it/that/goes/on/and/on/and/on/for/more/than/a/line"],
};
const poll = (options, hidden) => {
  const now = new Date().toISOString(), totals = options.map((_, i) => (i * 7 + 3) % 17);
  return "POLLSTART " + JSON.stringify({ canvote: true, myvote: 0, weighted: false, hidden: !!hidden, start: now, now, time: 300000, question: "What tonight?", options, totals, totalvotes: totals.reduce((a, b) => a + b, 0), nick: "Bing" });
};
const server = (r) => {
  const now = Date.now(), counts = TEN.map((_, i) => 40 - i * 3);
  const body = /\/votes$/.test(r.url) ? { open: [{ kind: "poll", id: "OPEN1", at: now - 30000 }, { kind: "poll", id: "NONE1", at: now - 40000 }], nightUntil: 0 }
    : /\/votes\/poll\/OPEN1/.test(r.url) ? { kind: "poll", id: "OPEN1", title: "Film poll", pick: "multi", hidden: true, ends: now + 134000, options: TEN.map((title) => ({ title })) }
      : /\/votes\/poll\/DONE1/.test(r.url) ? { kind: "poll", id: "DONE1", title: "Film poll", pick: "multi", voters: 74, ends: now - 9000, ended: now - 9000, options: TEN.map((title, i) => ({ title, votes: counts[i], share: counts[i] / 3 })) } : null;
  return body && [200, JSON.stringify(body)];
};

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  const shot = (c, n) => process.argv[4] ? c.page.screenshot({ path: path.join(process.argv[4], n + ".png") }) : null;
  const open = async (width, answers) => { const c = await openChat(browser, {}, process.argv[3], answers); await c.page.setViewportSize({ width, height: 700 }); return c; };
  const fill = async (c, n) => { for (let i = 0; i < n; i++) c.say("Someone" + i % 9, "chat line " + i); await c.settle(); };
  const pollNow = (c) => c.page.evaluate(() => {
    const f = document.getElementById("chat-poll-frame"), l = document.querySelector("#chat-win-main > .chat-lines"), o = [...f.querySelectorAll(".opt")].filter((x) => x.offsetHeight);
    return { shown: o.length, columns: new Set(o.map((x) => Math.round(x.getBoundingClientRect().left))).size, folded: f.classList.contains("poll-collapsed"), fromEnd: l.scrollHeight - l.scrollTop - l.clientHeight };
  });
  const jobs = [
    async () => {
      const c = await open(420);
      c.send('ME {"id":77,"nick":"Kettle","roles":["USER"],"features":[],"createdDate":"2020-01-01T00:00:00Z"}');
      await c.settle();
      c.say("Pinecone", "Kettle did you see this one? https://example.com/a/very/long/link/that/goes/on it's a longer message that wraps a few times over, to see how much of chat it covers while it stays, and then some more words");
      await fill(c, 45);
      await shot(c, "mention");
      await test("A kept mention: its colour from edge to edge, two lines", async () => {
        const m = await c.page.evaluate(() => {
          const s = document.getElementById("glorp-stuck"), l = s.querySelector(".msg-chat"), r = s.getBoundingClientRect(), k = l.getBoundingClientRect();
          return { gap: r.width - k.width, height: k.height, line: parseFloat(getComputedStyle(l).lineHeight), color: getComputedStyle(l).backgroundColor };
        });
        assert(Math.abs(m.gap) < 1, JSON.stringify(m));
        assert(m.height < 3 * m.line && m.height > 2 * m.line - 2, JSON.stringify(m));
        assert.notStrictEqual(m.color, "rgba(0, 0, 0, 0)");
      });
      await test("Its close button and chat's pin button don't cover each other", async () => {
        c.send("PIN " + JSON.stringify({ nick: "Bing", data: "a pinned message", uuid: "u1", timestamp: Date.now() }));
        await c.page.click("#close-pin-btn");
        await c.settle();
        const [a, b] = await c.page.evaluate(() => ["glorp-stuck-close", "chat-pinned-show-btn"].map((k) => (document.getElementById(k) || document.querySelector("." + k)).getBoundingClientRect().toJSON()));
        assert(b.width > 0 && a.right <= b.left + 1, JSON.stringify([a, b]));
      });
      await test("A click goes to the mention, which then needs no bar", async () => {
        const r = await c.page.locator("#glorp-stuck").boundingBox();
        await c.page.mouse.click(r.x + 180, r.y + 14); // on its words, past the name
        await c.page.waitForFunction(() => document.getElementById("glorp-stuck").hidden, null, { timeout: 3000 });
        assert(await c.page.evaluate(() => { const r = document.querySelector("#chat-win-main .msg-highlight").getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; }));
      });
      assert.deepStrictEqual(c.errors, []);
      await c.close();
    },
    async () => {
      const c = await open(420);
      await fill(c, 45);
      await test("Ten short options: two columns, open, chat at its newest", async () => {
        c.send(poll(TEN)); await c.settle(); await shot(c, "poll-ten");
        const p = await pollNow(c);
        assert.deepStrictEqual([p.shown, p.columns, p.folded], [10, 2, false]);
        assert(p.fromEnd < 5, "from the end: " + p.fromEnd);
      });
      await test("A click on the fourth option votes for it", async () => {
        await c.page.locator("#chat-poll-frame .opt").nth(3).click();
        await c.page.waitForTimeout(200);
        assert(c.sent.some((m) => /^CASTVOTE .*"4"/.test(m)), c.sent.join(" | "));
      });
      await test("In a window too narrow for two: folded, as chat-gui does", async () => {
        await c.page.setViewportSize({ width: 250, height: 500 }); await c.settle();
        const p = await pollNow(c);
        assert.deepStrictEqual([p.shown, p.folded], [0, true]);
        await c.page.setViewportSize({ width: 420, height: 700 }); await c.settle();
        assert.strictEqual((await pollNow(c)).columns, 2, "two again");
      });
      await test("The arrow folds a poll that fits, through a change of size, and a click opens it", async () => {
        await c.page.click("#chat-poll-frame .poll-toggle"); await c.settle(); await shot(c, "poll-folded");
        let p = await pollNow(c);
        assert.deepStrictEqual([p.shown, p.folded], [0, true]);
        assert(p.fromEnd < 5, "from the end: " + p.fromEnd);
        await c.page.setViewportSize({ width: 440, height: 680 }); await c.settle();
        assert.strictEqual((await pollNow(c)).folded, true, "still folded");
        for (let i = 1; i < 4; i++) {
          const before = await c.page.locator("#chat-poll-frame .poll-votes").textContent();
          c.send("VOTECAST " + JSON.stringify({ vote: String(i), quantity: 1 }));
          await c.page.waitForFunction((t) => document.querySelector("#chat-poll-frame .poll-votes").textContent !== t, before, { timeout: 3000 });
          await c.settle();
          p = await pollNow(c);
          assert.deepStrictEqual([p.shown, p.folded], [0, true], "still folded after a vote");
          assert(p.fromEnd < 5, "from the end after a vote: " + p.fromEnd);
        }
        await c.page.setViewportSize({ width: 420, height: 700 }); await c.settle();
        const votes = c.sent.filter((m) => /^CASTVOTE/.test(m)).length;
        await c.page.click("#chat-poll-frame .poll-show-all"); await c.settle();
        p = await pollNow(c);
        assert.deepStrictEqual([p.shown, p.columns, p.folded], [10, 2, false]);
        assert.strictEqual(c.sent.filter((m) => /^CASTVOTE/.test(m)).length, votes, "no vote by folding");
      });
      await test("Its end: the results stay in two columns, the winner marked", async () => {
        c.send("POLLSTOP {}"); await c.settle(); await shot(c, "poll-over");
        const p = await pollNow(c);
        assert.deepStrictEqual([p.shown, p.columns], [10, 2]);
        assert.strictEqual(await c.page.locator("#chat-poll-frame .opt-winner").count(), 1);
      });
      await test("Options too long for half the width: one column, folded; opened by a click", async () => {
        c.send(poll(LONG)); await c.settle();
        let p = await pollNow(c);
        assert.deepStrictEqual([p.shown, p.folded], [0, true]);
        await c.page.click(".poll-show-all"); await c.settle(); await shot(c, "poll-long");
        p = await pollNow(c);
        assert.deepStrictEqual([p.shown, p.columns, p.folded], [9, 1, false]);
        await c.page.click("#chat-poll-frame .poll-toggle"); await c.settle();
        assert.strictEqual((await pollNow(c)).folded, true, "folded again");
      });
      await test("Two options: one column", async () => {
        c.send(poll(["Yes", "No"])); await c.settle();
        const p = await pollNow(c);
        assert.deepStrictEqual([p.shown, p.columns, p.folded], [2, 1, false], "a new poll opens by itself");
      });
      await test("A hidden poll: names only, side by side; its votes at the end", async () => {
        const bars = () => c.page.evaluate(() => [...document.querySelectorAll("#chat-poll-frame .opt-bar, #chat-poll-frame .opt-bar-value")].filter((x) => x.offsetHeight).length);
        const tall = () => c.page.evaluate(() => document.getElementById("chat-poll-frame").offsetHeight);
        c.send(poll(["Yes", "No"], true)); await c.settle(); await shot(c, "hidden-two");
        assert.deepStrictEqual([(await pollNow(c)).columns, await bars()], [2, 0]);
        c.send(poll(TEN, true)); await c.settle(); await shot(c, "hidden-ten");
        let p = await pollNow(c);
        assert.deepStrictEqual([p.shown, p.columns, p.folded, await bars()], [10, 4, false, 0]);
        const before = await tall();
        await c.page.locator("#chat-poll-frame .opt").nth(6).click();
        await c.page.waitForTimeout(200);
        assert(c.sent.some((m) => /^CASTVOTE .*"7"/.test(m)), c.sent.join(" | "));
        c.send("POLLSTOP " + JSON.stringify({ totals: TEN.map((_, i) => i), totalvotes: 45 })); await c.settle(); await shot(c, "hidden-over");
        p = await pollNow(c);
        assert.deepStrictEqual([p.shown, p.columns, await bars()], [10, 2, 20]);
        assert(before < 200 && await tall() > before, before + " px hidden");
      });
      await test("Long options: no name wider than its place, bars of one length, hidden ones packed", async () => {
        const look = () => c.page.evaluate(() => {
          const o = [...document.querySelectorAll("#chat-poll-frame .opt")].filter((x) => x.offsetHeight), w = (x) => Math.round(x.getBoundingClientRect().width);
          return { rows: new Set(o.map((x) => Math.round(x.getBoundingClientRect().top))).size, over: o.filter((x) => x.scrollWidth > x.clientWidth + 1).length,
            bars: new Set(o.map((x) => w(x.querySelector(".opt-bar"))).map((x) => Math.round(x / 12))).size, tall: document.getElementById("chat-poll-frame").offsetHeight };
        });
        for (const [k, o] of Object.entries(REAL)) for (const hidden of [false, true]) {
          c.send(poll(o, hidden)); await c.settle();
          if ((await pollNow(c)).folded) { await c.page.click("#chat-poll-frame .poll-show-all"); await c.settle(); }
          await shot(c, "real-" + k + (hidden ? "-hidden" : ""));
          const l = await look();
          assert.strictEqual(l.over, 0, k + " " + JSON.stringify(l));
          if (!hidden) assert.strictEqual(l.bars, 1, k + " " + JSON.stringify(l));
          if (hidden && k === "mixed") assert.strictEqual(l.rows, 3, JSON.stringify(l));
        }
      });
      await test("Chat's setting to fold every poll is kept", async () => {
        await c.page.evaluate(() => localStorage.setItem("chat.settings", JSON.stringify([["collapsepolls", true]])));
        await c.page.reload({ waitUntil: "load" });
        await c.page.waitForSelector("#glorp-stuck", { state: "attached" });
        await c.settle();
        c.send(poll(TEN)); await c.settle();
        assert.strictEqual((await pollNow(c)).folded, true);
      });
      assert.deepStrictEqual(c.errors, []);
      await c.close();
    },
    async () => {
      const c = await open(420, server);
      await test("A film poll: all its options, then its results, in two columns", async () => {
        await c.page.click("#glorp-vote .glorp-vote-more", { timeout: 5000 });
        const columns = () => c.page.evaluate(() => { const o = [...document.querySelectorAll("#glorp-vote .glorp-vote-opt")]; return [o.length, new Set(o.map((x) => Math.round(x.getBoundingClientRect().left))).size]; });
        assert.deepStrictEqual(await columns(), [10, 4]); await shot(c, "films-open");
        await c.page.evaluate(() => { const l = document.createElement("div"); l.className = "msg-chat msg-broadcast"; l.textContent = "https://dinkdonk.mov/poll/DONE1"; document.querySelector("#chat-win-main > .chat-lines").appendChild(l); });
        await c.page.waitForFunction(() => /74 voted/.test(document.getElementById("glorp-vote").textContent), null, { timeout: 5000 });
        await c.page.locator("#glorp-vote .glorp-vote-one", { hasText: "74 voted" }).locator(".glorp-vote-more").click();
        await shot(c, "films-over");
        const done = await c.page.evaluate(() => { const o = [...[...document.querySelectorAll("#glorp-vote .glorp-vote-one")].find((x) => /74 voted/.test(x.textContent)).querySelectorAll(".glorp-vote-opt")]; return [o.length, new Set(o.map((x) => Math.round(x.getBoundingClientRect().left))).size]; });
        assert.deepStrictEqual(done, [10, 2]);
        const over = c.page.locator("#glorp-vote .glorp-vote-one", { hasText: "74 voted" });
        await over.locator(".glorp-vote-fold").click();
        assert.strictEqual(await over.locator(".glorp-vote-opt").count(), 0, "folded to its line");
        await shot(c, "films-folded");
        await over.locator(".glorp-vote-fold").click();
        assert.strictEqual(await over.locator(".glorp-vote-opt").count(), 10);
      });
      assert.deepStrictEqual(c.errors, []);
      await c.close();
    },
  ];
  await Promise.all(jobs.map((j) => j().catch((e) => { failed.push(String(e)); console.log("FAIL " + e.stack); })));
  await browser.close();
  console.log(failed.length ? failed.length + " failed" : tests + " passed");
  process.exit(failed.length ? 1 : 0);
})();
