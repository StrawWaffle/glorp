// Per-stream rules on YouTube streams follow the channel to its next stream:
//   node scripts/userscript-test/youtube-rules.test.cjs
// Runs streamRules, embedName, ytRuleNames and carryYoutubeRules from
// pages/userscript/glorp.user.js against a list shaped like bigscreen's
// (a.embed-link[data-platform][data-id] > span.embed-link__text, as on 8 Dec 2026).
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const root = path.join(__dirname, "..", "..");
const src = fs.readFileSync(path.join(root, "pages/userscript/glorp.user.js"), "utf8");
function fn(name) {
  const start = src.indexOf("  function " + name + "(");
  assert(start > 0, name + " is in the userscript");
  // Up to the next function at the same depth.
  const end = src.indexOf("\n  function ", start + 10);
  return src.slice(start, end);
}
const code = ["streamRules", "embedName", "ytRuleNames", "carryYoutubeRules"].map(fn).join("\n");

function link(platform, id, name) {
  return {
    attrs: { "data-platform": platform, "data-id": id },
    getAttribute(k) { return this.attrs[k]; },
    querySelector(sel) { return sel === ".embed-link__text" ? { textContent: " " + name + " " } : null; },
    textContent: name,
  };
}
function world(rules, local, links) {
  const env = { settings: { streamRules: { v: rules } }, local, saves: 0, logs: [], timers: [] };
  env.embedList = { querySelectorAll(sel) {
    assert.strictEqual(sel, 'a.embed-link[data-platform="youtube"][data-id]');
    return links.filter((a) => a.attrs["data-platform"] === "youtube");
  } };
  const make = new Function("env", `
    var state = { settings: env.settings, local: env.local }, embedList = env.embedList;
    function get(k, f) { var s = state.settings[k]; return s ? s.v : f; }
    function set(k, v) { state.settings[k] = { v: v }; env.sets = (env.sets || 0) + 1; }
    function save() { env.saves++; }
    function diag(kind, text) { env.logs.push(kind + ": " + text); }
    function guard(name, f) { return f; }
    function setTimeout(f) { env.timers.push(f); }
    ${code}
    return { carry: carryYoutubeRules, state: state };`);
  const api = make(env);
  env.run = () => { api.carry(); env.timers.splice(0).forEach((f) => f()); };
  env.rules = () => api.state.settings.streamRules.v;
  return env;
}

let tests = 0;
function test(name, f) { tests++; f(); console.log("ok  " + name); }

test("a rule on a listed YouTube stream remembers the channel's name", () => {
  const w = world({ "youtube/QMLWFYYMPhA": "highlight:#a37cf0", "kick/drt0": "hide" }, {},
    [link("youtube", "QMLWFYYMPhA", "The Lesser Evil"), link("kick", "drt0", "drt0")]);
  w.run();
  assert.deepStrictEqual(w.local.ytRuleNames, { "youtube/QMLWFYYMPhA": "the lesser evil" });
  assert.strictEqual(w.saves, 1);
  assert.deepStrictEqual(w.rules(), { "youtube/QMLWFYYMPhA": "highlight:#a37cf0", "kick/drt0": "hide" });
  // Nothing new the second time: no save.
  w.run();
  assert.strictEqual(w.saves, 1);
});

test("the channel's next stream takes the rule once the old one is gone", () => {
  const w = world({ "youtube/QMLWFYYMPhA": "highlight:#a37cf0", "kick/drt0": "hide" },
    { ytRuleNames: { "youtube/QMLWFYYMPhA": "the lesser evil" } },
    [link("youtube", "newVideo123", "The Lesser Evil"), link("youtube", "wGgAEXMtamE", "NaysGarden")]);
  w.run();
  assert.deepStrictEqual(w.rules(), { "kick/drt0": "hide", "youtube/newVideo123": "highlight:#a37cf0" });
  assert.deepStrictEqual(w.local.ytRuleNames, { "youtube/newVideo123": "the lesser evil" });
  assert.strictEqual(w.sets, 1);
  assert.match(w.logs[0], /QMLWFYYMPhA → youtube\/newVideo123/);
});

test("nothing moves while the old stream is still listed, or to a stream with a rule of its own", () => {
  const both = world({ "youtube/old": "hide" }, { ytRuleNames: { "youtube/old": "chan" } },
    [link("youtube", "old", "Chan"), link("youtube", "new", "Chan")]);
  both.run();
  assert.deepStrictEqual(both.rules(), { "youtube/old": "hide" });
  const taken = world({ "youtube/old": "hide", "youtube/new": "only" }, { ytRuleNames: { "youtube/old": "chan" } },
    [link("youtube", "new", "Chan")]);
  taken.run();
  assert.deepStrictEqual(taken.rules(), { "youtube/old": "hide", "youtube/new": "only" });
  assert(!taken.sets);
});

test("a stream whose name hasn't come yet (the list shows its id) neither names nor takes a rule", () => {
  const w = world({ "youtube/old": "hide" }, { ytRuleNames: { "youtube/old": "chan" } }, [link("youtube", "new", "new")]);
  w.run();
  assert.deepStrictEqual(w.rules(), { "youtube/old": "hide" });
  const unnamed = world({ "youtube/vid": "hide" }, {}, [link("youtube", "vid", "vid")]);
  unnamed.run();
  assert.strictEqual(unnamed.local.ytRuleNames, undefined);
});

test("names of rules undone are forgotten", () => {
  const w = world({}, { ytRuleNames: { "youtube/old": "chan" } }, []);
  w.run();
  assert.deepStrictEqual(w.local.ytRuleNames, {});
  assert.strictEqual(w.saves, 1);
});

console.log(tests + " tests passed");
