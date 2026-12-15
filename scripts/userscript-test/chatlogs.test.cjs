// Mentions and Conversation: StrawWaffle's chat archive through the Glorp API first,
// polecat.me when it doesn't answer, and each list keeps the source that answered.
//   node scripts/userscript-test/chatlogs.test.cjs
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const root = path.join(__dirname, "..", "..");
const src = fs.readFileSync(path.join(root, "pages/userscript/glorp.user.js"), "utf8");
const between = (a, b) => { const i = src.indexOf(a); assert(i > 0, "found " + a); const j = src.indexOf(b, i); assert(j > i, "found " + b); return src.slice(i, j); };

// What the functions call: the Glorp API through request(), polecat.me through polecatGet().
function load(api, polecat) {
  const asked = [];
  const env = {
    API: "https://api.test",
    CONVO_PAGE: 200,
    request: (method, url) => { asked.push(url); return api(url); },
    polecatGet: (p) => { asked.push("polecat" + p); return polecat(p); },
    utcParam: (ms) => new Date(ms).toISOString(),
  };
  const body = between("  function polecatPage(", "  /** One request to polecat.me") +
    between("  /** A page of chat from [source]", "  /** The \"From") +
    between("  /** The cursor that carries on after [line]", "  function moreConvo(");
  const f = new Function(...Object.keys(env), body + "\nreturn { mentionsPage, fromSources, convoPage, convoAfter, fromArchive };")(...Object.values(env));
  f.asked = asked;
  return f;
}
const ok = (json) => Promise.resolve({ status: 200, text: JSON.stringify(json) });
const down = () => Promise.resolve({ status: 502, text: "{}" });

let tests = 0;
const queue = [];
function test(name, fn) { queue.push([name, fn]); }

test("archive lines take polecat's shape, which the drawing code reads", () => {
  const f = load(down, () => Promise.reject(new Error("unused")));
  assert.deepStrictEqual(f.fromArchive({ id: 5, nick: "a", text: "hi", at: 1000, flairs: ["subscriber", "flair13"] }),
    { id: 5, date: 1000, nick: "a", flairs: "subscriber,flair13", text: "hi" });
  assert.strictEqual(f.fromArchive({ id: 6, nick: "b", text: "x", at: 2 }).flairs, "");
});

test("mentions come from the archive, newest first, paging back from the oldest loaded", async () => {
  const f = load(() => ok({ mentions: [{ id: 1, nick: "a", text: "Glorp", at: 1000, flairs: [] }, { id: 2, nick: "b", text: "Glorp", at: 2000, flairs: [] }], windowFrom: 500 }),
    () => Promise.reject(new Error("not asked")));
  const m = { nick: "Glorp", lines: [] };
  const [source, page] = await f.fromSources(null, (s) => f.mentionsPage(s, m));
  assert.strictEqual(source, "archive");
  assert.deepStrictEqual(page.lines.map((l) => l.date), [2000, 1000]);
  assert.strictEqual(page.ended, true);
  assert.strictEqual(page.windowFrom, 500);
  assert(/^https:\/\/api\.test\/mentions\?nick=Glorp&before=\d+$/.test(f.asked[0]), f.asked[0]);
  m.lines = page.lines;
  await f.mentionsPage("archive", m);
  assert(f.asked[1].endsWith("&before=1000"), f.asked[1]);
});

test("polecat.me stands in when the archive doesn't answer, and stays for that list", async () => {
  const f = load(down, () => Promise.resolve([{ id: 9, date: 3000, nick: "c", flairs: "", text: "Glorp" }]));
  const m = { nick: "Glorp", lines: [] };
  const [source, page] = await f.fromSources(null, (s) => f.mentionsPage(s, m));
  assert.strictEqual(source, "polecat");
  assert.strictEqual(page.lines[0].id, 9);
  f.asked.length = 0;
  await f.fromSources("polecat", (s) => f.mentionsPage(s, m));
  assert.deepStrictEqual(f.asked, ["polecat/api/mentions/Glorp?size=50&offset=0"], "the archive isn't asked again for this list");
});

test("a conversation pages with each source's own cursor", async () => {
  const f = load(() => ok({ messages: [{ id: 100, nick: "a", text: "x", at: 1000, flairs: [] }], next: 1000 }),
    () => Promise.resolve({ messages: [{ id: 77, date: 1000, nick: "a", flairs: "", text: "x" }], next_after_id: 77 }));
  const a = await f.convoPage("archive", ["a", "b"], 500, null, 900);
  assert.strictEqual(f.asked[0], "https://api.test/convo?from=500&users=a,b&after=900");
  assert.strictEqual(a.next, 1000);
  assert.strictEqual(f.convoAfter("archive", a.lines[0]), 1000);
  const p = await f.convoPage("polecat", [], 500, 600, null);
  assert(f.asked[1].startsWith("polecat/api/convo_range?from="), f.asked[1]);
  assert.strictEqual(p.next, 77);
  assert.strictEqual(f.convoAfter("polecat", p.lines[0]), 77);
});

(async () => {
  for (const [name, fn] of queue) {
    try { await fn(); tests++; } catch (e) { console.error("FAIL " + name + "\n", e); process.exit(1); }
  }
  console.log(tests + " chat log tests passed");
})();
