// The userscript's matching for hidden phrases and alert words against the app's own
// cases (WarningsTest, HidingTest, TagsTest in shared/src/commonTest):
//   node scripts/userscript-test/hiding.test.cjs
// Runs the "Hiding: matching" block of pages/userscript/glorp.user.js on its own.
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const root = path.join(__dirname, "..", "..");
const src = fs.readFileSync(path.join(root, "pages/userscript/glorp.user.js"), "utf8");
const start = src.indexOf("  // ---- Hiding: matching\n");
const end = src.indexOf("  // ---- end of Hiding: matching\n");
assert(start > 0 && end > start, "the Hiding: matching block is in the userscript");
const { splitWords, trap, alertIn, trapList } = new Function(src.slice(start, end) + "\nreturn { splitWords, trap, alertIn, trapList };")();

let tests = 0;
function test(name, fn) { tests++; fn(); console.log("ok  " + name); }

test("a list typed between commas reads as the app reads it (TagsTest)", () => {
  assert.deepStrictEqual(splitWords(" cats, big dogs,, cats ,"), ["cats", "big dogs"]);
  assert.deepStrictEqual(splitWords(""), []);
  // Kept as typed: the app neither lower-cases nor sorts them.
  assert.deepStrictEqual(splitWords("Glorp, /sp[o0]+ns/"), ["Glorp", "/sp[o0]+ns/"]);
});

test("words match as the app's Trap does (WarningsTest)", () => {
  assert(trap("YKY pepe")("lol yky PEPE"));
  assert(trap("/f[o0]+bar/")("F00BAR"));
  assert(!trap("/f[o0]+bar/")("fbar"));
  // Text anywhere, not only whole words.
  assert(trap("glorp")("glorpy"));
  // A broken pattern is plain text.
  assert(trap("/a(b/")("x /a(b/ y"));
  // A pattern keeps its case: \S is "not a space", not \s.
  assert(trap("/x\\Sy/")("XAY"));
  assert(!trap("/x\\Sy/")("x y"));
  assert(trap("/^\\D+$/")("glorp"));
  assert(!trap("/\\W/")("glorp"));
  assert(!trap("  ")("anything"));
});

test("hidden phrases (HidingTest)", () => {
  const traps = trapList(["spoiler", "/sp[o0]+ns/", " "]);
  const hides = (text) => traps.some((t) => t.catches(text));
  assert.strictEqual(traps.length, 2, "blank words are left out");
  assert(hides("big SPOILER ahead"));
  assert(hides("sp00ns"));
  assert(!hides("nothing here"));
  // \S is "not a space"; lower-cased it would be \s and hide "big spoiler".
  const kept = trapList(["/big\\Sspoiler/"]);
  assert(kept[0].catches("BIG_SPOILER"));
  assert(!kept[0].catches("big spoiler"));
});

test("alert words: chat only, whispers and commands aren't checked (WarningsTest, HidingTest)", () => {
  const words = trapList(["secret", "Glorp"]);
  assert.strictEqual(alertIn("my secret plan", words), "secret");
  assert.strictEqual(alertIn("  GLORP  ", words), "Glorp");
  assert.strictEqual(alertIn("/me says glorp", words), "Glorp");
  assert.strictEqual(alertIn("/w bob glorp", words), null);
  assert.strictEqual(alertIn("/ignore glorp", words), null);
  assert.strictEqual(alertIn("hello", words), null);
  assert.strictEqual(alertIn("   ", words), null);
  assert.strictEqual(alertIn("secret", []), null);
});

test("whisper conversations: their windows' lines are watched like main chat's, and never hidden", () => {
  const hides = src.slice(src.indexOf("  function hidesLine(msg) {"), src.indexOf("  function markRunHead(msg) {"));
  assert(/closest\(".chat-output-whisper"\)\) return false/.test(hides), "a conversation's lines aren't hidden");
  const watch = src.slice(src.indexOf("    function watchWindow(out) {"), src.indexOf("    watchLines();"));
  assert(/observe\(frame, \{ childList: true \}\)/.test(watch), "windows are noticed as chat-gui adds them");
  assert(/seen\.observe\(lines, \{ childList: true \}\)/.test(watch), "and each one's lines watched");
});

test("a run's next shown line gets its name back, whatever hid the line before it", () => {
  const block = src.slice(src.indexOf("  function nickOf(msg) {"), src.indexOf("  function hidesLine(msg) {")) +
    src.slice(src.indexOf("  function markRunHead(msg) {"), src.indexOf("  function hideLine(msg) {"));
  // Lines as chat-gui draws them: who wrote it, whether it continues a run, and whether CSS hides it.
  function lines(spec) {
    const out = spec.map(([nick, cont, hidden]) => {
      const cls = new Set(["msg-chat", "msg-user"].concat(cont ? ["msg-continue"] : []));
      return {
        hidden,
        classList: { contains: (c) => cls.has(c), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) },
        querySelector: () => ({ textContent: nick }),
      };
    });
    out.forEach((l, i) => { l.previousElementSibling = out[i - 1] || null; });
    return out;
  }
  const runStats = { namesBack: { hidden: 0, chat: 0 } };
  const markRunHead = new Function("getComputedStyle", "runStats", block + "\nreturn markRunHead;")((l) => ({ display: l.hidden ? "none" : "block" }), runStats);
  const head = (l) => { markRunHead(l); return l.classList.contains("glorp-run-head"); };
  // anpan, then Doppo's line a stream rule hides, then Doppo's next line, which chat-gui ran on from it.
  const [, , next] = lines([["anpan", false, false], ["Doppo", false, true], ["Doppo", true, false]]);
  assert(head(next), "the name shows again after a line CSS hides");
  assert.strictEqual(runStats.namesBack.hidden, 1, "and Glorp's log counts it");
  // A run with nothing hidden keeps chat-gui's look.
  const [, kept] = lines([["Doppo", false, false], ["Doppo", true, false]]);
  assert(!head(kept));
  // A hidden line between two of the same person's shown lines: still one run.
  const [, , same] = lines([["Doppo", false, false], ["Doppo", true, true], ["Doppo", true, false]]);
  assert(!head(same));
  // The first line in chat continuing a run whose start was hidden.
  const [, first] = lines([["Doppo", false, true], ["Doppo", true, false]]);
  assert(head(first));
});

console.log(tests + " tests passed");
