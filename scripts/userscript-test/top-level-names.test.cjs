// The userscript is one function: two of its functions with the same name at its top level
// don't fail, the later one silently replaces the earlier everywhere. That broke chat over the
// stream (18 Dec: the finder window's fitBox(b, w) replaced the overlay's fitBox(layout)).
//   node scripts/userscript-test/top-level-names.test.cjs
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const src = fs.readFileSync(path.join(__dirname, "..", "..", "pages/userscript/glorp.user.js"), "utf8");
// Its top level is indented two spaces.
const seen = new Map(), twice = [];
src.split("\n").forEach((line, i) => {
  const m = /^  function ([A-Za-z0-9_$]+)\s*\(/.exec(line);
  if (!m) return;
  if (seen.has(m[1])) twice.push(`${m[1]} (lines ${seen.get(m[1])} and ${i + 1})`);
  else seen.set(m[1], i + 1);
});
assert(seen.size > 100, "found the script's top-level functions");
assert.deepStrictEqual(twice, [], "a name is declared twice at the top level: " + twice.join(", "));
console.log(`top-level-names: ${seen.size} functions, each name once`);

// The same inside the stream players' blocks, whose functions are many and share one scope
// each (21 Dec: a second settle() in AngelThump's replaced the one that starts Glorp there).
const blocks = [["glorpPlayerPage", "  function glorpPlayerPage(kind) {"], ["kick", "    function kick() {"], ["angelthump", "    function angelthump() {"]];
blocks.forEach(([name, start]) => {
  const at = src.indexOf(start);
  assert(at > 0, name + " is in the userscript");
  const indent = start.length - start.trimStart().length;
  const body = src.slice(at, src.indexOf("\n" + " ".repeat(indent) + "}\n", at));
  const names = [...body.matchAll(new RegExp("\\n" + " ".repeat(indent + 2) + "function ([A-Za-z0-9_$]+)\\s*\\(", "g"))].map((m) => m[1]);
  const again = names.filter((n, i) => names.indexOf(n) !== i);
  assert(names.length > 20, "found " + name + "'s functions");
  assert.deepStrictEqual(again, [], "declared twice in " + name + ": " + again.join(", "));
});
console.log("top-level-names: the players' blocks, each name once");
