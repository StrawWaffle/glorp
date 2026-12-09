// Glorp's part of the DGG Radio card: where it sits, what it says in chat, the tower, and
// how the userscript starts DGG Radio's card (DggRadioCard, from @require). The card
// itself is tested in DGG Radio's repo (src/card/).
//   node scripts/userscript-test/radio.test.cjs
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFileSync } = require("child_process");
const assert = require("assert");

const root = path.join(__dirname, "..", "..");
const src = fs.readFileSync(path.join(root, "pages/userscript/glorp.user.js"), "utf8");
function block(name) {
  const start = src.indexOf("  // ---- DGG Radio: " + name + "\n");
  const end = src.indexOf("  // ---- end of DGG Radio: " + name + "\n");
  assert(start > 0 && end > start, "the DGG Radio: " + name + " block is in the userscript");
  return src.slice(start, end);
}
const C = new Function(block("chat") + block("place") +
  "\nreturn { RADIO_NOTE_FRESH, radioNotices, radioNoticeParts, radioListening, radioFraction, radioSpot };")();
const between = (a, b) => { const i = src.indexOf(a); assert(i > 0, "found " + a); const j = src.indexOf(b, i); assert(j > i, "found " + b); return src.slice(i, j); };
const text = (parts) => parts.map((p) => typeof p === "string" ? p : p.b).join("");

let tests = 0;
const queue = [];
function test(name, fn) { queue.push([name, fn]); }

// ---- How the card gets here
// A copy of the card at one commit, served by DGG Radio's site and never changed
// (its public/card/v/), not a CDN: jsDelivr stopped serving new commits when
// GitHub hid the account.
const REQUIRE = /\n\/\/ @require +https:\/\/strawwaffle\.dev\/dgg-radio\/card\/v\/([0-9a-f]{40})\.js#sha256=([0-9a-f]{64})\n/;

test("the card is DGG Radio's, from one commit, pinned by its SHA-256", () => {
  const m = REQUIRE.exec(src);
  assert(m, "@require of the card copy at a full commit on strawwaffle.dev, with #sha256=");
  assert(/\n\/\/ @connect +radio-api\.strawwaffle\.dev\n/.test(src), "@connect radio-api.strawwaffle.dev, for the card's requests");
  // With DGG Radio checked out beside Glorp, the pinned file is the one at that commit.
  const radioRepo = path.join(root, "..", "dgg-radio");
  if (!fs.existsSync(path.join(radioRepo, ".git"))) { console.log("    (no ../dgg-radio checkout: the hash isn't compared)"); return; }
  let file;
  try { file = execFileSync("git", ["-C", radioRepo, "show", m[1] + ":public/card/radio-card.js"]); }
  catch (e) { assert.fail("../dgg-radio has no commit " + m[1] + " with public/card/radio-card.js (fetch it?)"); }
  assert.strictEqual(crypto.createHash("sha256").update(file).digest("hex"), m[2], "the hash is the file's at that commit");
  const copy = path.join(radioRepo, "public", "card", "v", m[1] + ".js");
  assert(fs.existsSync(copy), "../dgg-radio has the pinned copy public/card/v/" + m[1] + ".js (pushed?)");
  assert(fs.readFileSync(copy).equals(file), "the copy is the card at that commit, byte for byte");
});

test("the card's requests go through the manager, with the DGG Radio cookie", () => {
  assert(/function radioCall\(method, path, body\) \{ return DggRadioCard\.send\(GM\.xmlHttpRequest, method, path, body\); \}/.test(src));
});

test("started on the page around chat, with Glorp's log, guard, minimise, grip and settings", () => {
  const start = between("  function radioStart(slug, keep) {", "  function radioStop() {");
  assert(/DggRadioCard\.start\(\{/.test(start));
  assert(/request: radioCall/.test(start));
  assert(/doc: doc, win: win, docs: \[document\], wins: \[window\]/.test(start), "the top page on bigscreen, and chat's own frame");
  assert(/keep: keep/.test(start), "the radio tab survives a station switch");
  assert(/log: function \(text\) \{ diag\("radio", text\); \}/.test(start) && /logLines: function \(\) \{ return diagLog\.lines\("radio"\); \}/.test(start));
  assert(/minimise: radioMinimise/.test(start) && /grip: true/.test(start));
  assert(/popupSite: site/.test(start), "destiny.gg's own name when pop-ups are blocked");
  assert(/state\.local\.radioStation = s;/.test(start) && /save\(\);\s+apply\(\);/.test(start), "another station is kept in this browser and the card starts again");
  assert(/countSplit: "radioCountSplit"/.test(src), "the count's split kept as before");
  const apply = between("  function applyRadio() {", "  function radioStart(slug, keep) {");
  assert(/var keep = radio \? radio\.ui\.handOver\(\) : null;/.test(apply) && /radioStart\(radioSlug\(\), keep\)/.test(apply));
  // The page's style goes after the card's, so it places the card.
  assert(start.indexOf("DggRadioCard.start(") < start.indexOf("RADIO_PAGE_CSS"), "Glorp's page style after the card's");
  assert(/#dgr-card\{position:fixed;/.test(src));
});

test("the next line's setting: the card is drawn again when it changes, here or from another frame, and only then", () => {
  assert(/nextLine: "radioNextLine", queueTab: "radioQueueTab"/.test(src), "kept in this browser");
  const body = between("  function applyRadio() {", "  function radioStart(slug, keep) {");
  const run = new Function("state", "radio", "chatMounted", "radioSlug", "radioStop", "radioStart", body + "\n applyRadio();");
  let redraws = 0;
  const r = { slug: "main", nextLine: true, ui: { redraw: () => { redraws++; } } };
  const state = { local: { radio: true } };
  const go = () => run(state, r, true, () => "main", () => assert.fail("stopped"), () => assert.fail("started again"));
  go();
  assert.strictEqual(redraws, 0, "nothing changed");
  state.local.radioNextLine = false; go();
  assert.deepStrictEqual([redraws, r.nextLine], [1, false]);
  go();
  assert.strictEqual(redraws, 1, "once per change");
  delete state.local.radioNextLine; go();
  assert.deepStrictEqual([redraws, r.nextLine], [2, true], "on unless turned off");
});

test("DGG Radio's stream on bigscreen: as the main stream or a player beside it with sound, told to the card", () => {
  const multiKeyOf = new Function(between("  function multiKeyOf(src) {", "  /** The name the list shows for [key], else its id. */") + "\nreturn multiKeyOf;")();
  const on = new Function("multiKeyOf", "document", between("  function radioStreamOn(doc, key) {", "  /** The station's stream kept for bigscreen's page") + "\nreturn radioStreamOn;")(multiKeyOf, {});
  const page = (hash, main, players) => ({
    location: { hash },
    getElementById: (id) => (id === "stream-wrap" ? {} : null),
    querySelector: (q) => (q === "#embed iframe" && main ? { src: main } : null),
    querySelectorAll: () => players.map((src) => ({ src })),
  });
  const key = "kick/dggjams";
  assert.strictEqual(on(page("#kick/dggJams", null, []), key), true, "the main stream, by the hash in any case");
  assert.strictEqual(on(page("", "https://player.kick.com/dggjams?autoplay=true", []), key), true, "the site's own pick");
  assert.strictEqual(on(page("#kick/destiny", null, ["https://player.kick.com/dggJams?autoplay=true"]), key), true, "beside it, with sound");
  assert.strictEqual(on(page("#kick/destiny", null, ["https://player.kick.com/dggJams?autoplay=true&muted=true"]), key), false, "beside it, muted");
  assert.strictEqual(on(page("#kick/destiny", null, ["https://player.twitch.tv/?channel=dggjams&parent=x"]), key), false, "another platform's channel of that name");
  assert.strictEqual(on(page("#kick/destiny", null, []), key), false);
  assert.strictEqual(on(page("#kick/dggjams", null, []), null), false, "a station with no stream");
  // The card hears of it once per change, and the chat lines count it as listening.
  const check = between("  function radioStreamCheck() {", "  function radioWatchStream(r) {");
  assert(/if \(on === radio\.streamOn\) return;/.test(check) && /radio\.ui\.streamHere\(on\);/.test(check));
  assert(/if \(radio\.streamOn\) return true;/.test(between("  function radioListeningNow() {", "  /** One of the card's lines")));
  assert(/playStream: radioOnBigscreen\(doc\) \? \{/.test(src), "the card's Stream button on bigscreen only");
});

test("DGG Radio's stream beside the main one keeps its sound while only the main one has it, unless turned off", () => {
  const apply = between("  function applyMulti() {", "  function multiTile(key, src) {");
  assert(/var mute = one && k\.toLowerCase\(\) !== radioKey;/.test(apply) && /multiUrl\(p\.platform, p\.id, mute, parents\)/.test(apply));
  assert(/radioKey = multiRadioLoud\(\) \? radioStreamKey\(\) : null/.test(apply));
  const keyOf = new Function("state", between("  function radioStreamKey() {", "\n") + "\nreturn radioStreamKey;");
  assert.strictEqual(keyOf({ local: { radioStream: "kick/dggjams" } })(), "kick/dggjams");
  assert.strictEqual(keyOf({ local: { radioStream: "kick/<x>" } })(), null);
  assert.strictEqual(keyOf({ local: {} })(), null);
});

// ---- Where it sits
test("the card's place: a fraction of the window's room, kept on screen", () => {
  // A 340×120 card at (630, 380) in a 1000×600 window: the room is 660×480.
  const f = C.radioFraction(630, 380, 340, 120, 1000, 600);
  assert(Math.abs(f.x - 630 / 660) < 1e-9 && Math.abs(f.y - 380 / 480) < 1e-9);
  assert.deepStrictEqual(C.radioSpot(f, 340, 120, 1000, 600, null), { x: 630, y: 380 }, "back where it was");
  // The window grows: the same fraction of the new room, so a card in the corner stays in it.
  const corner = C.radioFraction(660, 480, 340, 120, 1000, 600);
  assert.deepStrictEqual(corner, { x: 1, y: 1 });
  assert.deepStrictEqual(C.radioSpot(corner, 340, 120, 1600, 900, null), { x: 1260, y: 780 });
  // Shrunk smaller than the card: pinned to the top left, never off screen.
  assert.deepStrictEqual(C.radioSpot(corner, 340, 120, 300, 100, null), { x: 0, y: 0 });
  // Nothing kept: the fallback (chat's corner), clamped into the window.
  assert.deepStrictEqual(C.radioSpot(undefined, 340, 120, 1000, 600, { x: 900, y: -40 }), { x: 660, y: 0 });
  assert.deepStrictEqual(C.radioSpot({ x: NaN, y: 0 }, 340, 120, 1000, 600, { x: 10, y: 20 }), { x: 10, y: 20 });
  assert.deepStrictEqual(C.radioFraction(-50, 9999, 340, 120, 1000, 600), { x: 0, y: 1 }, "dragged past the edge");
  assert.deepStrictEqual(C.radioFraction(0, 0, 340, 120, 300, 100), { x: 0, y: 0 }, "no room at all");
  const place = between("  function radioPlace() {", "  /** Dragged with a mouse");
  assert(/radio\.ui\.setBelow\(at\.y \+ h \/ 2 < H \/ 2\)/.test(place), "pickers open towards the middle of the window");
});

// ---- What it says in chat
// A snapshot with [cur] on air; the server's clock at T0.
const T0 = Date.parse("2026-11-30T12:00:00Z");
const item = (id, title, startAgo, len, by) => ({ id, media: { title, artist: "Paper Lanterns", durationSeconds: len }, startedAt: new Date(T0 - startAgo).toISOString(), requestedBy: by || null });
const snap = (cur, onAir = true) => ({ onAir, current: cur });
const PINE = { id: "u-pine", username: "Pinecone42" }, ME = { id: "u-me", username: "Kettle" };

test("notices: none for the track already playing when the card started, or for the same track", () => {
  const a = item("q1", "Snowfall", 30000, 200, PINE);
  assert.deepStrictEqual(C.radioNotices(null, snap(a), ME.id, T0, 0), [], "the first snapshot is the baseline");
  assert.deepStrictEqual(C.radioNotices(snap(a), snap(Object.assign({}, a, { upvotes: 3 })), ME.id, T0, 0), [], "same track, a vote");
});

test("notices: the next track, and who asked for it", () => {
  const a = item("q1", "Snowfall", 200000, 200, PINE), b = item("q2", "Morning Tram", 1000, 187, PINE);
  const n = C.radioNotices(snap(a), snap(b), ME.id, T0, 0);
  assert.deepStrictEqual(n, [{ kind: "now", title: "Morning Tram", artist: "Paper Lanterns", by: "Pinecone42" }], "a track that played out isn't a skip");
  assert.strictEqual(text(C.radioNoticeParts(n[0])), "♪ Now playing Morning Tram by Paper Lanterns · requested by Pinecone42");
  const hidden = C.radioNotices(snap(a), snap(item("q2", "Morning Tram", 1000, 187, null)), ME.id, T0, 0)[0];
  assert.strictEqual(text(C.radioNoticeParts(hidden)), "♪ Now playing Morning Tram by Paper Lanterns", "no requester when the station hides it");
});

test("notices: a skip as the station tells it, with who; your own request says so", () => {
  const a = item("q1", "Snowfall", 40000, 214, PINE), mine = item("q2", "Paper Boats", 0, 233, ME);
  const ended = (skip, endedBy = "skipped", id = "q1") => ({ id, title: "Snowfall", artist: "Paper Lanterns", finishedAt: new Date(T0 - 1000).toISOString(), endedBy, skip });
  const after = (previous, cur = mine) => Object.assign(snap(cur), { previous });
  const said = (previous, cur) => C.radioNotices(snap(a), after(previous, cur), ME.id, T0, 0).map((n) => text(C.radioNoticeParts(n)));
  assert.deepStrictEqual(said(ended({ kind: "requester", by: "Pinecone42" })), ["♪ Snowfall was skipped by its requester", "♪ Your request Paper Boats is playing"]);
  assert.deepStrictEqual(said(ended({ kind: "moderator", by: "SomeMod" }))[0], "♪ Snowfall was skipped by SomeMod");
  assert.deepStrictEqual(said(ended({ kind: "vote", by: null }))[0], "♪ Snowfall was voted off");
  assert.deepStrictEqual(said(ended({ kind: "rule", by: "SomeMod" }))[0], "♪ Snowfall was blocked by SomeMod");
  assert.deepStrictEqual(said(ended(null))[0], "♪ Snowfall was skipped", "a skip from before the station kept who");
  // Played out: no skip line, whatever its timing. Ended early but the station says finished: none either.
  assert.deepStrictEqual(said(ended(null, "finished")), ["♪ Your request Paper Boats is playing"]);
  // The station's last track isn't the one the card saw (it missed one): nothing about it.
  assert.deepStrictEqual(said(ended({ kind: "vote", by: null }, "skipped", "q0")), ["♪ Your request Paper Boats is playing"]);
  // Skipped and nothing after it.
  assert.deepStrictEqual(said(ended({ kind: "vote", by: null }), null), ["♪ Snowfall was voted off"]);
  // Learned of long after (the tab was hidden): not news.
  assert.deepStrictEqual(C.radioNotices(snap(a), after(ended({ kind: "vote", by: null }), null), ME.id, T0 + 5 * 60000, 0), []);
  // No previous in the snapshot (an older station): no skip line.
  assert.deepStrictEqual(C.radioNotices(snap(a), snap(mine), ME.id, T0, 0).map((x) => x.kind), ["mine"]);
});

test("notices: a track that started long before the card saw it isn't news (back from a hidden tab)", () => {
  const a = item("q1", "Snowfall", 900000, 214, PINE), b = item("q2", "Morning Tram", 120000, 187, PINE);
  assert.deepStrictEqual(C.radioNotices(snap(a), snap(b), ME.id, T0, 0), []);
  // The server's clock, not this one, says how long ago.
  const played = item("q2", "Morning Tram", 185000, 187, PINE), c = item("q3", "Lighthouse", 1000, 187, PINE);
  assert.deepStrictEqual(C.radioNotices(snap(played), snap(c), ME.id, T0 - 3 * 60000, 3 * 60000).map((x) => x.kind), ["now"]);
});

test("listening: the linked tab's word first (snoozed counts), else your name on the station's list", () => {
  const names = new Set(["moonpie", "kettle", "zebra"]);
  assert.strictEqual(C.radioListening({ state: "playing", snoozed: false }, null, "Kettle"), true);
  assert.strictEqual(C.radioListening({ state: "playing", snoozed: true }, null, "Kettle"), true);
  assert.strictEqual(C.radioListening({ state: "paused", snoozed: false }, names, "Kettle"), false, "a paused tab wins over the list");
  assert.strictEqual(C.radioListening(null, names, "KETTLE"), true);
  assert.strictEqual(C.radioListening(null, names, "Zebra"), true, "watching the stream counts as listening");
  assert.strictEqual(C.radioListening(null, names, "Acorn"), false);
  assert.strictEqual(C.radioListening(null, names, null), false, "signed out of DGG Radio");
  assert.strictEqual(C.radioListening(null, null, "Kettle"), false);
  const now = between("  function radioListeningNow() {", "  /** One of the card's lines");
  assert(/radioListening\(radio\.ui\.tabState\(\), l \? l\.set : null, me \? me\.username : null\)/.test(now), "the tab's state while live, the card's list and the listener");
});

test("chat: notices only while listening and as each switch says; marks a set lookup per line; the button by chat", () => {
  const said = between("  function radioSnapshot(before, snap) {", "  // ---- DGG Radio: the card's place");
  assert(/notes\.length && radioListeningNow\(\)/.test(said), "only while listening");
  assert(/radioNoteOn\(n\.kind\)/.test(said), "each kind can be turned off");
  assert(/radio\.ui\.offset\(\)/.test(said), "by the server's clock");
  assert(/onSnapshot: function \(before, snap\) \{ if \(radio === r\) radioSnapshot\(before, snap\); \}/.test(src), "every new snapshot");
  for (const key of ["radioNoteNow", "radioNoteSkip", "radioNoteMine"]) assert(src.includes('"' + key + '"'), "setting " + key);
  const mark = between("  function radioMark(msg) {", "  /** Every line in chat again, when the list changed");
  assert(/set\.has\(/.test(mark), "a set lookup");
  assert(!/querySelectorAll|radioCall/.test(mark), "nothing more per line");
  assert(/decorate\(n\); radioMark\(n\);/.test(src), "each new line is marked");
  assert(/"Listening to " \+ station \+ " on DGG Radio"/.test(mark), "the mark's title");
  assert(/msg\.insertBefore\(m, msg\.firstChild\)/.test(mark), "first in the line");
  assert(/\.glorp-radio-mark\{float:right;/.test(src), "floated to the right end of the first line");
  assert(/onListeners: function \(\) \{ if \(radio === r\) radioMarkAll\(\); \}/.test(src), "every line again when the list changes");
  const tell = between("  function radioTell(parts) {", "\n  }\n");
  assert(/msg-chat msg-info msg-highlight/.test(tell), "styled like Glorp's update line");
  assert(/lines\.appendChild/.test(tell), "at chat's bottom, where the follower keeps chat pinned");
  assert(/RADIO_NOTES_KEPT/.test(tell), "a fixed number kept");
  const button = between("  function radioMountButton() {", "  function radioRenderButton() {");
  assert(/getElementById\("chat-controls"\)/.test(button) && /chat-tools-group/.test(button), "bigscreen's bar, else chat's tools");
});

test("Keep my spot: the tower lights only while the card is minimised; no sound", () => {
  const button = between("  function radioRenderButton() {", "  // ---- DGG Radio: who's listening");
  assert(/var asking = radio\.min && !!radio\.ui\.stillHere\(\);/.test(button) && /classList\.toggle\("is-asking", asking\)/.test(button));
  assert(/#glorp-radio-btn\.is-asking\{/.test(src) && /#chat-glorp-radio-btn\.is-asking/.test(src), "both towers have the mark");
  assert(/onChange: function \(\) \{ if \(radio === r\) \{ radioRenderButton\(\); radioStreamCheck\(\); \} \}/.test(src), "drawn again as the card changes");
});

test("minimised and shown again: the card hears of it, so its display scrolls again", () => {
  const show = between("  function radioShowCard() {", "  // ---- DGG Radio: the button in chat");
  assert(/radio\.ui\.card\.hidden = radio\.min;/.test(show) && /radio\.ui\.shown\(\);/.test(show));
});

test("Glorp's icons are shown at whole multiples of their grids", () => {
  const sizes = src.match(/#glorp-radio-btn svg\{[^}]*\}|\.glorp-radio-mark svg\{[^}]*\}|#chat-glorp-radio-btn \.btn-icon\{width[^}]*\}/g) || [];
  assert(sizes.length >= 3, "icon sizes found: " + sizes.length);
  for (const css of sizes) for (const m of css.match(/(?:width|height):(\d+)px/g) || []) assert([12, 16, 20, 24].includes(+m.match(/\d+/)[0]), "whole-grid size: " + css);
  assert(!/glorp-radio-badge/.test(src), "no badge");
  assert(!/glorp-radio-mini(?!mise)/.test(src), "no floating launcher");
});

(async () => {
  for (const [name, fn] of queue) { tests++; await fn(); console.log("ok  " + name); }
  console.log(tests + " tests passed");
})().catch((e) => { console.error(e); process.exit(1); });
