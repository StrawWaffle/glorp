// The userscript's "whose scroll it was" logic, which decides when chat stops
// following the newest line:
//   node scripts/userscript-test/follow.test.cjs
// Runs the "Following: whose scroll it was" block of pages/userscript/glorp.user.js on its own.
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const root = path.join(__dirname, "..", "..");
const src = fs.readFileSync(path.join(root, "pages/userscript/glorp.user.js"), "utf8");
const start = src.indexOf("  // ---- Following: whose scroll it was\n");
const end = src.indexOf("  // ---- end of Following: whose scroll it was\n");
assert(start > 0 && end > start, "the Following block is in the userscript");
const { followState, scrollKey, INPUT_QUIET, FOLLOW_SLACK } = new Function(src.slice(start, end) + "\nreturn { followState, scrollKey, INPUT_QUIET, FOLLOW_SLACK };")();

let tests = 0;
function test(name, fn) { tests++; fn(); console.log("ok  " + name); }

test("chat-gui's numbers: 30 px, and 400 ms for a scroll to still be yours", () => {
  assert.strictEqual(FOLLOW_SLACK, 30);
  assert.strictEqual(INPUT_QUIET, 400);
});

// Chat as numbers: [top] is scrollTop, the distance to the bottom follows from the
// lines' height and chat's. scroll() reports a scroll to the state, as the listener does.
function chat(following = true) {
  const c = { f: followState(following), height: 5000, view: 600, top: 4400 };
  c.dist = () => c.height - c.view - c.top;
  c.scroll = (now, top = c.top) => { c.top = top; return c.f.scrolled(now, c.top, c.dist()); };
  c.scroll(0);
  return c;
}

test("nothing but you stops it following: growth and the scrolls it causes", () => {
  const c = chat();
  // A combo's counter, a picture, a title: the lines grow, scrollTop stays.
  c.height += 32; assert(c.scroll(1000), "the logged combo case: d=32");
  c.height += 220; assert(c.scroll(1100));
  // Chat's area shorter (the message box): the bottom moves away again.
  c.view -= 65; assert(c.scroll(1200));
  // chat-gui drops an old line: scrollTop moves up by its height, the gap stays.
  c.height -= 40; c.top -= 40; assert(c.scroll(1300));
  assert(c.f.following() && c.dist() > 300);
});

test("growth during your own input still isn't you: only a move up is", () => {
  const c = chat();
  c.f.input(1000);
  c.height += 180; assert(c.scroll(1100), "a picture loading just after a wheel turn or click");
  c.height -= 40; c.top -= 40; assert(c.scroll(1200), "old lines dropped");
  // But both at once (a line dropped, one grown) does look like a move up: only your input lets it count.
  c.height += 40; c.height -= 40; c.top -= 40;
  assert(c.scroll(5000), "without input it's still following");
});

test("a wheel turn up stops it once it's past 30 px; a few px only doesn't", () => {
  const c = chat();
  c.top = c.height - c.view; c.scroll(900);
  c.f.input(1000);
  assert(c.f.yours(1000) && c.f.yours(1399) && !c.f.yours(1400));
  const bottom = c.top;
  assert(c.scroll(1010, bottom - 2));
  assert(c.scroll(1050, bottom - 8));
  assert(c.scroll(1090, bottom - 19));
  assert(!c.scroll(1130, bottom - 33), "the logged wheel-up: d=2, 8, 19, 33");
  // Stopped, it stays stopped while lines arrive and grow.
  c.height += 300; assert(!c.scroll(3000));
  c.height += 50; c.top -= 50; c.height -= 50; assert(!c.scroll(3100));
  assert(!c.f.following());
});

test("back at the bottom, by you or by \"more messages\", it follows again", () => {
  const c = chat();
  c.f.input(1000); c.scroll(1050, c.top - 300);
  assert(!c.f.following());
  // Your wheel back down.
  c.f.input(5000); assert(c.scroll(5050, c.height - c.view - 12));
  c.f.input(6000); c.scroll(6050, c.top - 300);
  assert(!c.f.following());
  // Or chat-gui's own scroll to the bottom later (the notice, Escape): nobody's input.
  assert(c.scroll(9000, c.height - c.view));
});

test("a flick carries on after the finger lifts: still yours while it moves up", () => {
  const c = chat();
  c.f.hold(true);
  assert(c.f.yours(5000), "held, however long");
  assert(c.scroll(1100, c.top - 10));
  c.f.hold(false); c.f.input(1200);
  assert(c.f.yours(1500) && !c.f.yours(1600));
  // Momentum: each scroll further up within the window keeps it yours, past the 400 ms.
  assert(c.scroll(1500, c.top - 15));
  assert(!c.scroll(1800, c.top - 100));
  assert(!c.scroll(2100, c.top - 280));
  assert(c.f.yours(2400));
  // Settled: from then on nothing but reaching the bottom changes it.
  assert(!c.f.yours(2600));
  c.height += 100; assert(!c.scroll(2700));
});

test("a button let go leaves nothing behind: a click isn't a scroll", () => {
  const c = chat();
  c.f.hold(true); assert(c.f.yours(1000));
  c.f.hold(false); assert(!c.f.yours(1001));
});

test("keys that scroll: Page keys always, arrows Home End Space outside text boxes", () => {
  const box = { tagName: "TEXTAREA" }, lines = { tagName: "DIV" };
  assert(scrollKey({ key: "PageUp", target: box }));
  assert(scrollKey({ key: "PageDown", target: box }));
  assert(!scrollKey({ key: "ArrowUp", target: box }), "the message box's history");
  assert(!scrollKey({ key: "Home", target: box }));
  assert(scrollKey({ key: "ArrowUp", target: lines }));
  assert(scrollKey({ key: " ", target: lines }));
  assert(!scrollKey({ key: "a", target: lines }));
  assert(!scrollKey({ key: "End", target: { tagName: "DIV", isContentEditable: true } }));
});

console.log(tests + " passed");
