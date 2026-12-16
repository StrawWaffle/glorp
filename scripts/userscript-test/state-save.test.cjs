// The userscript's saves ("Stored state" in pages/userscript/glorp.user.js): two pages (bigscreen's
// and chat's frame inside it) each with their own copy, saving into one store, as a userscript
// manager keeps it. A save writes only that page's changes, so one page doesn't undo another's.
//   node scripts/userscript-test/state-save.test.cjs
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const src = fs.readFileSync(path.join(__dirname, "..", "..", "pages/userscript/glorp.user.js"), "utf8");
const a = src.indexOf("  var state = { settings: {}, local: {} };\n"), b = src.indexOf("  // A setting can be kept \"only on this device\"");
assert(a > 0 && b > a, "the Stored state block is in the userscript");

/** One store, as the userscript manager's (values copied in and out, as it does). */
function store() {
  let value = null;
  return { getValue: async () => (value == null ? null : JSON.parse(JSON.stringify(value))), setValue: async (k, v) => { value = JSON.parse(JSON.stringify(v)); } };
}
/** A page running the block against [GM]. */
function page(GM) {
  return new Function("GM", "diag", "diagError", "MOVED", "seedProfiles",
    src.slice(a, b) + "\nreturn { save: save, adopt: adoptState, get state() { return state; } };")(GM, () => {}, String, {}, () => false);
}

let tests = 0;
async function test(name, fn) { tests++; await fn(); console.log("ok  " + name); }

(async () => {
  await test("a page that hasn't heard of another's change doesn't undo it", async () => {
    const GM = store();
    await GM.setValue("glorp", { settings: {}, local: { multiEmbeds: ["kick/a"], theme: "dark" } });
    const top = page(GM), chat = page(GM);
    top.adopt(await GM.getValue("glorp"));
    chat.adopt(await GM.getValue("glorp"));
    // Chat's frame adds a stream; before bigscreen's page hears of it, it saves something else.
    chat.state.local.multiEmbeds = ["kick/a", "kick/b"];
    await chat.save();
    top.state.local.multiPos = { "kick/a": { x: 0.1, y: 0.2, w: 0.3 } };
    await top.save();
    const saved = await GM.getValue("glorp");
    assert.deepStrictEqual(saved.local.multiEmbeds, ["kick/a", "kick/b"], "the stream chat added stays");
    assert.deepStrictEqual(saved.local.multiPos, { "kick/a": { x: 0.1, y: 0.2, w: 0.3 } });
    assert.strictEqual(saved.local.theme, "dark");
  });

  await test("a stream closed on one page doesn't come back from the other's save", async () => {
    const GM = store();
    await GM.setValue("glorp", { settings: { s: { v: 1, t: 1 } }, local: { multiEmbeds: ["kick/a", "kick/b"] } });
    const top = page(GM), chat = page(GM);
    top.adopt(await GM.getValue("glorp"));
    chat.adopt(await GM.getValue("glorp"));
    top.state.local.multiEmbeds = ["kick/a"];
    await top.save();
    chat.state.settings.s = { v: 2, t: 2 };
    await chat.save();
    const saved = await GM.getValue("glorp");
    assert.deepStrictEqual(saved.local.multiEmbeds, ["kick/a"]);
    assert.deepStrictEqual(saved.settings.s, { v: 2, t: 2 });
  });

  await test("changes made in place, and keys deleted, are saved", async () => {
    const GM = store();
    await GM.setValue("glorp", { settings: {}, local: { multiPos: { "kick/a": { x: 0, y: 0, w: 1 } }, radioPos: { x: 1 } } });
    const one = page(GM);
    one.adopt(await GM.getValue("glorp"));
    one.state.local.multiPos["kick/a"].x = 0.5;
    delete one.state.local.radioPos;
    await one.save();
    const saved = await GM.getValue("glorp");
    assert.strictEqual(saved.local.multiPos["kick/a"].x, 0.5);
    assert(!("radioPos" in saved.local));
  });

  await test("saves in a row from one page land in order", async () => {
    const GM = store();
    const one = page(GM);
    one.adopt(null);
    one.state.local.n = 1; one.save();
    one.state.local.n = 2; one.save();
    one.state.local.n = 3; await one.save();
    assert.strictEqual((await GM.getValue("glorp")).local.n, 3);
  });

  console.log(tests + " tests passed");
})().catch((e) => { console.error(e); process.exit(1); });
