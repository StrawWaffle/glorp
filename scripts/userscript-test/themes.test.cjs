// The userscript's theme colours for text: a light theme's dim, faint, link and green
// text read as body text (WCAG AA) on its page and menus, a dark theme's are left alone,
// and chat-gui's own rules that colour chat without the site's stylesheet name real roles.
//   node scripts/userscript-test/themes.test.cjs
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const root = path.join(__dirname, "..", "..");
const src = fs.readFileSync(path.join(root, "pages/userscript/glorp.user.js"), "utf8");
/** The text of `function name(...) {...}` at two spaces' indent, or of `var name = ...;`. */
function grab(name) {
  let i = src.indexOf("  function " + name + "(");
  if (i >= 0) return src.slice(i, src.indexOf("\n  }\n", i) + 4);
  i = src.indexOf("  var " + name + " = ");
  assert(i >= 0, name + " is in the userscript");
  const close = src[src.indexOf(" = ", i) + 3] === "[" ? "\n  ];\n" : "\n  };\n";
  return src.slice(i, src.indexOf(close, i) + 5);
}
const { THEMES, CHAT_RULES, colour, ink, contrast } = new Function(
  ["THEMES", "CHAT_RULES", "colour", "ink", "hexRgb", "contrast", "mixHex"].map(grab).join("\n") +
  "\nreturn { THEMES, CHAT_RULES, colour, ink, contrast };")();

let tests = 0;
function test(name, fn) { tests++; fn(); console.log("ok  " + name); }
const TEXT_ROLES = ["text", "dim", "faint", "action", "green"];
const light = Object.keys(THEMES).filter((n) => THEMES[n].light);
const dark = Object.keys(THEMES).filter((n) => !THEMES[n].light);

test("the light themes are Glorp light and Aerith light", () => {
  assert.deepStrictEqual(light.sort(), ["AerithLight", "GlorpLight"]);
});

test("a light theme's text reads at 4.5:1 or more on its page and its menus", () => {
  for (const n of light) {
    const t = THEMES[n];
    for (const role of TEXT_ROLES) {
      for (const under of ["bg", "surface"]) {
        const r = contrast(ink(t, role), t[under]);
        assert(r >= 4.5, `${n} ${role} ${ink(t, role)} on ${under} ${t[under]}: ${r.toFixed(2)}`);
      }
    }
  }
});

test("a light theme's text keeps its colour where it already read", () => {
  for (const n of light) {
    const t = THEMES[n];
    for (const role of TEXT_ROLES) if (contrast(colour(t, role), t.surface) >= 4.5) assert.strictEqual(ink(t, role), colour(t, role), n + " " + role);
  }
});

test("only text roles are darkened: backgrounds and colours for dark bars stay", () => {
  for (const n of light) for (const role of ["bg", "surface", "raised", "mention", "onBar", "actionFill"]) assert.strictEqual(ink(THEMES[n], role), colour(THEMES[n], role), n + " " + role);
});

test("dark themes keep every colour as it was", () => {
  for (const n of dark) for (const role of Object.keys(THEMES[n]).concat(["page", "card", "hover"])) assert.strictEqual(ink(THEMES[n], role), colour(THEMES[n], role), n + " " + role);
});

test("chat-gui's own rules name roles every theme has, for colour properties", () => {
  const props = ["color", "background-color", "border-color"];
  assert(CHAT_RULES.length > 10);
  for (const [sel, prop, role] of CHAT_RULES) {
    assert(typeof sel === "string" && sel.trim(), "a selector");
    assert(props.includes(prop), sel + " " + prop);
    for (const n of Object.keys(THEMES)) assert(/^#[0-9a-f]{6}$/i.test(colour(THEMES[n], role)), n + " " + role);
  }
  for (const sel of [".msg-chat", ".msg-chat .user", ".msg-chat .time", ".msg-chat .greentext", "#chat-input-control::placeholder", ".msg-own", ".msg-highlight"]) {
    assert(CHAT_RULES.some((r) => r[0] === sel), sel + " is covered");
  }
});

test("chat over the stream keeps a name inside greentext green, ahead of the name rule", () => {
  const overlayThemeCss = new Function("OUTLINE", "hexRgb", ["seeThrough", "overlayThemeCss"].map(grab).join("\n") + "\nreturn overlayThemeCss;")("", () => [0, 0, 0]);
  for (const n of Object.keys(THEMES)) {
    const css = overlayThemeCss(THEMES[n]);
    const green = THEMES[n].light ? "#a8e070" : THEMES[n].green;
    const L = "#chat #chat-win-main";
    assert(css.includes(L + " .msg-chat .greentext .chat-user{color:" + green + " !important}"), n);
    // Two ids and three classes beat the name rule's two ids and two classes, both !important.
    assert(css.includes(L + " .msg-chat :is(.text,.ctrl,.chat-user,"), n);
  }
});

console.log(tests + " tests passed");
