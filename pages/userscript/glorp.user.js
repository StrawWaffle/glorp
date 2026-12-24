// ==UserScript==
// @name         Glorp
// @namespace    https://strawwaffle.github.io/glorp/
// @version      4.29
// @description  Glorp's own chat features in destiny.gg's chat on a computer: themes, name icons, hiding other streams' chat, sticky mentions, and settings synced with the Glorp app. In bigscreen's Kick, AngelThump and Linkers players: catching up with live, rewinding, saving the stream while paused, quality and server picks.
// @match        https://www.destiny.gg/*
// @match        https://www.omniliberal.dev/*
// @match        https://player.kick.com/*
// @match        https://player.angelthump.com/*
// @match        https://linkers.ooo/streaming/embed/player/*
// @grant        GM.getValue
// @grant        GM.setValue
// @grant        GM.xmlHttpRequest
// @grant        GM_registerMenuCommand
// @grant        GM_addValueChangeListener
// @require      https://strawwaffle.dev/glorp/userscript/vendor/hls-1.7.4.js#sha256=af260167fc80bf2ae91f408e041733b3ea569cf0455e459fb6e077a509011a1d
// @require      https://strawwaffle.dev/dgg-radio/card/v/81e2c6247861713043a9bb62fc1144bc50df45da.js#sha256=6c6e0bcc34d6422c377b3450d85326d7938d3438b4f9fb4445561c3c4d71e9a4
// @connect      glorp-api.strawwaffle.dev
// @connect      radio-api.strawwaffle.dev
// @connect      strawwaffle.dev
// @connect      polecat.me
// @connect      rustlesearch.dev
// @connect      cdn.destiny.gg
// @connect      cdn.omniliberal.dev
// @connect      linkers.ooo
// @connect      www.reddit.com
// @connect      femboy.beauty
// @connect      catbox.moe
// @connect      litterbox.catbox.moe
// @connect      files.catbox.moe
// @connect      litter.catbox.moe
// @connect      img.fish
// @connect      put.icu
// @connect      i.nuuls.com
// @connect      kappalol.com
// @connect      kappa.gay
// @connect      kappa.soy
// @connect      failed.gay
// @connect      agraelus.gay
// @connect      gachi.gay
// @connect      imgur.com
// @connect      controlc.com
// @connect      rentry.co
// @connect      cdn.jsdelivr.net
// @connect      vyneer.me
// @connect      soundcloud.com
// @connect      open.spotify.com
// @connect      vimeo.com
// @connect      www.tiktok.com
// @connect      rumble.com
// @connect      kick.com
// @icon         https://strawwaffle.dev/glorp/userscript/glorp-icon.png
// @homepageURL  https://github.com/StrawWaffle/glorp/tree/main/pages/userscript
// @downloadURL  https://strawwaffle.dev/glorp/userscript/glorp.user.js
// @updateURL    https://strawwaffle.dev/glorp/userscript/glorp.meta.js
// @run-at       document-start
// ==/UserScript==
// The namespace keeps the old github.io address on purpose: script managers tell
// scripts apart by namespace and name, so changing it would install a second copy.

// What Glorp the app does that destiny.gg's chat doesn't, in the site's chat:
// a Glorp button among the chat's own (next to the eye) opens its settings.
// Hidden phrases, hidden flairs and alert words (the app's, which it took from
// the d.gg utilities userscript) work here as in the app and sync with it.
(function () {
  "use strict";

  var site = location.hostname.replace(/^www\./, "");
  var ICON = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAuCAYAAABu3ppsAAAG+UlEQVR42uWaW4xdZRXH/2ufM1NahqG0tAak0SJQaCBgjVbB2wsqpF5eCgQbfDAgJMqLKbxoDGoID16IaaIkig8MmjQxGhs0YuUBL8glQCgXEyvXdqS0ZbAtnXbmnP3zwf+XfGz2nLPPOVNj4k6+7Nl7f99a31rfuvzXOiP9P15A/K/QjSEYtCR1vbaQ1I0IRtx4y3+WpklElIutnWKxT6TXul78Bj4BoIiIEjhb0vWSzpE0L+kRSXdFxCwQg5xEPh/YIulTkk6W9KKkeyLi8cR3UTQPXArs4e3XH4DJQU8CKIBx4Kc1NN8ENo/sb0B4rAZ2m/jTwE3A7cBhv/ux57UGsXngq17fBX4EfAn4s98dAs4dxJx6MdpsogeAtdn3rWb+CrAmCdxQ+0uBR4ES2JZ9Wwk8Z35b/a69EK2ioY+c7ggxHREvABMW7remUUhaYpuOBrZfet6kX//OQk1GxEFJu83vzLRsWAHSwn967jrgQxFxJCK6kq4woyOSZqz9no6cOfpx05WkTRFRRsQh4CxJ681v76IkF2AJ8IiPdRr4LjBl8wG4sxLPm5rmjZnj7gC+B7zk5yPAeSP5QB4FgIsy20xXacanNLX/TCkFMGbn7VTo7gc2jbz5GiFWArvMsAPsBc4YhlFGswX8yafZAV4E1jel2SzbReCkclDSHsOJlqTlktZ4MzGkYlbYWRNMeV3SSzYzFkUAC1Ga4WG/6khaJumCYXDVf0gGktZ6pIzbNRbqNiFSDJH6j/rVMd83+n1pu255FB6R2XwLaFu7SeCN1vTxLDrNNd1XMQRy/Zfvuy3E54DT0ilFRNej9MAjfetYu9jGrzHt50x3NiI6TQNCewgBXvf9jwZ075d0ZUTc67B3gU1iuaRTbWbHJc047k87vj8haYOki22WD0l6n0+ysTm2BwB0Y0Ap6c3sJH5iAe4AvijpImftftespF3OxCdLulfSY/72hoPGWPKHkQQAWj7yY35eZYdbagGuk3SppLPM8HFJz0s66NHxJiclrZS0RtL5kj5gFgckfdsnIUkTwFhEzOdQfmgBIqLr9P5pb/a99p1p2+oWSTdJelnSTkl7IuJID4VMOHRukHSJpF9GxN+Ad3nKJyQ9CeyQNBURTyeTalxv5FkVuNloM79+AZzWp6JKEaedRZ5ec1vAHRU+bwC3DFz5ZUXMtzJiT7kOeHeNsG8Lm33qi7eE28qcdcAXgPsy3j+wEopBNn8eMO8U//0UKk90Z6LC45YMMH62rjbo5QOrsu/PRMQMsCQlmVE7EX3gxZhD9D+yXHVG30SWig1LeatDWClp3oQ7KTGdKK2bdsePM1mGvhY4KSI6TXD65Zn9fa0OGVactDUMGq2hETWmfB0w573cWjWjhUxoXVaRnWLCRQa4VAe2zLTvCWWxvRdgS8FgWWp2OVG+pcRsL1BCPmjIsELSGmfGMgE6YKmkKyVdKGnCEHtnRDwzQI/pdEkfdVIL2/vOiDiQx31go2H2vKSppqXeFcBx92c+ksfqLDdUr2PAbe71FHVRKjOLq4CXa2jck3Ut0tzz3Q0pgRt6lq5Z8rrbBH+VEYzsfglw0HPmsnALcPtCPuP7x62YtHYuE+DzlblJiG3+/vvkKz3DOPCYF3zFk9s1WtwIPFijxaOGHvncJHy7Zk3p/tDmGhSQEuTHrKDngXfktNvVgsVYZZX94VCy/2plFhEPA5dL+rBh8ApJ464TZswg0j3rPn9H0l9t0/uNSh+KiKN1/VXz6zi0rjYo3NdL+2OWFGOg9QuYRLHICazVo5HwpPczC7yn9gSyU5gH7pL0DUPktZKerda8WY1cV9AjaZMRZ0qGz0raURM6WaAGTk2y5VndPSVpz4INtGSr/vsvtru73ceMAVolE8CrNf6xoenpZcDvNvvJXmC8Lw7LvDzvmn2yaectU8CXMyfFbfSlTRpgGY1zHRTy7l/Rt6i3I836cZ+kF/o1WSumVUTENklbXQdPSboxImYbAkEs5GtZqXm4rxVUTOjXlvzrozgtcOYwEDyFbtcGuHsXfUtKa7CVhdK/p7lAKrKbotEiIqYzZ6eBEJF16Tquq+VaekzSXM+fs7Js+3NLfj+wYtRfeYZcuwzY7n38pu4UowfYukzSA05OuyT9TNKj7jjsdyKKVC9k9NrZeySVyS8qPldmVpBC7ZhPfq2R5xZJH/S8qyNie7VLEX0Q42ck3WmCypz6QLY+tVzwBhL0nfe30mPc3yP7LptKEmBZ1uxN16uSvhkRP6xrsUQD2Lta0lWSLjNkONtMT+S1V9JTku6XtD35UZ3dR8PCIz1P2pneKekkO1lpgcat/Vam+fzqVk5lide0XGcnU9wn6RVJM4n3SL8XV9Go/rv/k9HqFwD+DYPx3wQbEJJ3AAAAAElFTkSuQmCC";
  var SCRIPT_URL = "https://strawwaffle.dev/glorp/userscript/glorp.user.js";

  // ---- Diagnostics log
  // One log for the whole script, like the app's AppLog: "HH:MM:SS.s area: text", the last
  // 300 lines, kept in GM storage across reloads (written at most every 5 s, and on pagehide).
  // Shown in About -> Diagnostics and added to problem reports. Never message contents, nicks,
  // tokens or addresses with their queries: callers write kinds, counts, statuses and origins.
  var DIAG_KEY = "glorp-diag";
  var DIAG_MAX = 300;
  var DIAG_SAVE_EVERY = 5000;
  var DIAG_LINE_MAX = 240;
  function diagStamp(t) {
    var d = new Date(t);
    function two(n) { return ("0" + n).slice(-2); }
    return two(d.getHours()) + ":" + two(d.getMinutes()) + ":" + two(d.getSeconds()) + "." + Math.floor(d.getMilliseconds() / 100);
  }
  /** One line, cut short; an address keeps its path but loses its query and fragment. */
  function diagClean(text) {
    return String(text).replace(/\s+/g, " ").replace(/\b((?:https?|wss?):\/\/[^\s?#]*)[?#]\S*/gi, "$1?\u2026").slice(0, DIAG_LINE_MAX);
  }
  function diagArea(line) { var m = /^[\d:.]+ ([\w-]+): /.exec(line); return m ? m[1] : null; }
  /**
   * The ring. io: getValue(key, fallback) and setValue(key, value), both promises; now();
   * later(fn, ms). Lines written before the stored ones loaded come after them. A save reads
   * what's stored and adds this page's new lines, so pages saving the same log (bigscreen and
   * its chat frame, other tabs) don't wipe each other's. The same line twice in a row is
   * counted ("x3") rather than repeated.
   */
  function diagRing(io) {
    var saved = [], fresh = [], timer = null, loaded = null, saving = Promise.resolve(), last = null, repeats = 0;
    function trim(a) { return a.length > DIAG_MAX ? a.slice(a.length - DIAG_MAX) : a; }
    function strings(v) { return Array.isArray(v) ? v.filter(function (x) { return typeof x === "string"; }) : []; }
    var ring = {
      add: function (area, text) {
        var body = area + ": " + diagClean(text);
        if (body === last && fresh.length) {
          repeats++;
          fresh[fresh.length - 1] = diagStamp(io.now()) + " " + body + " (x" + repeats + ")";
        } else {
          last = body; repeats = 1;
          fresh.push(diagStamp(io.now()) + " " + body);
          if (fresh.length > DIAG_MAX) fresh = trim(fresh);
        }
        if (timer === null) timer = io.later(function () { timer = null; ring.flush(); }, DIAG_SAVE_EVERY);
      },
      load: function () {
        loaded = loaded || io.getValue(DIAG_KEY, []).then(function (v) { saved = trim(strings(v)); }, function () { saved = []; });
        return loaded;
      },
      flush: function () {
        saving = saving.then(function () {
          if (!fresh.length) return;
          var mine = fresh;
          fresh = []; last = null;
          return io.getValue(DIAG_KEY, []).then(function (v) {
            saved = trim(strings(v).concat(mine));
            return io.setValue(DIAG_KEY, saved);
          });
        }).catch(function () { /* not kept this time; the lines stay in this page's view */ });
        return saving;
      },
      /** Oldest first; only [area]'s when given. */
      lines: function (area) {
        var all = trim(saved.concat(fresh));
        return area ? all.filter(function (l) { return diagArea(l) === area; }) : all;
      },
      /** The newest lines that fit in [max] characters, oldest first. */
      text: function (max, area) {
        var all = ring.lines(area), out = [], size = 0;
        for (var i = all.length - 1; i >= 0; i--) {
          if (size + all[i].length + 1 > max) break;
          out.unshift(all[i]);
          size += all[i].length + 1;
        }
        return out.join("\n");
      },
      clear: function () { saved = []; fresh = []; last = null; return io.setValue(DIAG_KEY, []); },
    };
    return ring;
  }
  // ---- end of Diagnostics log
  var diagLog = diagRing({
    getValue: function (k, d) { return GM.getValue(k, d); }, setValue: function (k, v) { return GM.setValue(k, v); },
    now: function () { return Date.now(); }, later: function (fn, ms) { return setTimeout(fn, ms); },
  });
  diagLog.load();
  window.addEventListener("pagehide", function () { diagLog.flush(); });
  /** Writes a line to the log; never throws. */
  function diag(area, text) { try { diagLog.add(area, text); } catch (e) { /* the log never breaks anything */ } }
  /** An error's kind and the start of its message, for the log. */
  function diagError(e) { return ((e && e.name) || "Error") + ": " + String((e && e.message) || e).slice(0, 100); }
  /** [fn], with an exception it throws written to the log as an "error" line (and thrown on). */
  function guard(where, fn) {
    return function () {
      try { return fn.apply(this, arguments); } catch (e) { diag("error", where + ": " + diagError(e)); throw e; }
    };
  }

  // ---- Stored state -------------------------------------------------------
  // settings: what syncs, each as { v: value, t: when it was last changed }.
  // local: this browser only (settings sync's token and nick in local.sync).
  var state = { settings: {}, local: {} };
  // Every page of the site, and chat's frame inside bigscreen's, has its own copy of the state.
  // A save writes only what this page changed since it last read or wrote it (`savedBase`), on
  // top of what's stored now, so a page that hasn't heard of another's change yet doesn't undo
  // it (Watch alongside's streams went missing, or came back, that way).
  var savedBase = { settings: {}, local: {} }, saving = Promise.resolve();
  function stateCopy(s) { return JSON.parse(JSON.stringify({ settings: (s && s.settings) || {}, local: (s && s.local) || {} })); }
  /** What [now] has that [base] hadn't, per setting and local key: { settings: {k: v}, local: {k: v} }, undefined for a key gone. */
  function stateChanges(base, now) {
    var out = { settings: {}, local: {} };
    ["settings", "local"].forEach(function (part) {
      var b = base[part] || {}, n = now[part] || {};
      Object.keys(b).concat(Object.keys(n)).forEach(function (k) {
        if (k in out[part]) return;
        var was = JSON.stringify(b[k]), is = JSON.stringify(n[k]);
        if (was !== is) out[part][k] = n[k] === undefined ? undefined : JSON.parse(is);
      });
    });
    return out;
  }
  /** [stored] with [changes] written over it. */
  function stateWith(stored, changes) {
    var out = { settings: Object.assign({}, stored && stored.settings), local: Object.assign({}, stored && stored.local) };
    ["settings", "local"].forEach(function (part) {
      Object.keys(changes[part]).forEach(function (k) {
        if (changes[part][k] === undefined) delete out[part][k]; else out[part][k] = changes[part][k];
      });
    });
    return out;
  }
  /** [saved] (read from storage) as this page's state. */
  function adoptState(saved) {
    state = { settings: (saved && saved.settings) || {}, local: (saved && saved.local) || {} };
    savedBase = stateCopy(state);
  }

  function load() {
    return GM.getValue("glorp", null).then(function (saved) {
      if (saved && typeof saved === "object") adoptState(saved);
      // Left by older versions: the sync code and its server, and the YouTube titles switch (now the synced linkTitles).
      delete state.local.code; delete state.local.server; delete state.local.ytTitles;
      // Settings that were this browser's only and now follow the account. Moved once, with
      // the oldest time there is, so a value the account already has (another browser's) wins.
      var moved = false;
      Object.keys(MOVED).forEach(function (k) {
        if (!(k in state.local)) return;
        if (!state.settings[MOVED[k]] && state.local[k] != null) state.settings[MOVED[k]] = { v: state.local[k], t: 1 };
        delete state.local[k];
        moved = true;
      });
      if (seedProfiles()) moved = true;
      if (moved) return save();
    });
  }
  var MOVED = { inline: "pictures", inlineNsfw: "picturesNsfw", inlineNsfl: "picturesNsfl", lightbox: "previewsLarge", warnings: "warnings",
    upload: "uploads", uploadHost: "uploadHost", uploadExpiry: "uploadExpiry" };
  function save() {
    var changes = stateChanges(savedBase, state);
    savedBase = stateCopy(state);
    if (!Object.keys(changes.settings).length && !Object.keys(changes.local).length) return saving;
    saving = saving.then(function () { return GM.getValue("glorp", null); }).then(function (stored) {
      return GM.setValue("glorp", stateWith(stored && typeof stored === "object" ? stored : null, changes));
    }).catch(function (e) { diag("error", "save: " + diagError(e)); });
    return saving;
  }

  // A setting can be kept "only on this device" (state.local.deviceOnly): read and changed
  // here, while the account's value passes through sync untouched for the other devices.
  function deviceOnly(key) { return !!state.local.deviceOnly && Object.prototype.hasOwnProperty.call(state.local.deviceOnly, key); }
  function keepOnDevice(key, on, current) {
    var d = Object.assign({}, state.local.deviceOnly);
    if (on) d[key] = current; else delete d[key];
    state.local.deviceOnly = d;
    save();
    apply();
  }
  function get(key, fallback) {
    if (deviceOnly(key)) return state.local.deviceOnly[key];
    var s = state.settings[key];
    return s ? s.v : fallback;
  }
  function set(key, value) {
    if (deviceOnly(key)) { state.local.deviceOnly = Object.assign({}, state.local.deviceOnly); state.local.deviceOnly[key] = value; save(); apply(); return; }
    state.settings[key] = { v: value, t: Date.now() };
    save();
    apply();
    syncSoon();
  }

  // ---- Stream players: Glorp inside Kick's and AngelThump's own players
  // Bigscreen plays Kick and AngelThump in frames of their own sites (player.kick.com,
  // player.angelthump.com), and the script runs there too. Kick: catching up with live, rewinding
  // to the broadcast's start and a quality that stays picked. AngelThump: catching up, how far
  // behind live it is, and which of its servers the stream comes from. Both are page script
  // (the players' objects aren't reachable from a userscript's own world; neither page has a
  // CSP), handed the settings by a `glorp-player-config` event.
  // Kickstiny (Kick) and AngelThump Edge Picker do the same jobs; when either is installed,
  // Glorp leaves that player to it entirely and says so in chat (`glorp-players-seen`).
  var PLAYER_SEEN_KEY = "glorp-players-seen";
  // How far behind live a stream may fall before catching up, in seconds (the app's live delays).
  var PLAYER_BEHIND = { close: 3.5, steadier: 8, steadiest: 15 };
  // AngelThump, rewinding (playerRewind): seconds of what was watched its player keeps (0: as
  // much as the browser keeps, about 150 MB of a video).
  // Saving while paused: room in MB (0: off), one total for every player saving in this
  // browser. In memory (up to 1 GB, gone with the player) or on disk (playerSaveDisk).
  var PLAYER_SAVE_MB = [0, 256, 512, 1024, 2048, 4096];
  // GM key: who's saving now and how much, { <page id>: { bytes, at } }.
  var SAVE_USE_KEY = "glorp-save-use";
  // The presets, or one's own: catching up 1.05x to 4x in steps of 0.05, rewind 30 s to 10 min.
  function playerCatchUpOk(v) { return typeof v === "number" && (v === 1 || (v >= 1.05 && v <= 4 && Math.abs(v * 20 - Math.round(v * 20)) < 1e-6)); }
  function playerRewindOk(v) { return v === 0 || (typeof v === "number" && v >= 30 && v <= 600 && v % 15 === 0); }
  /** The players' settings, from this browser's local settings. */
  function playerConfig(local) {
    local = local || {};
    var cap = playerCatchUpOk(local.playerCatchUp) ? local.playerCatchUp : 1.5;
    var disk = local.playerSaveDisk === true;
    var saveAt = PLAYER_SAVE_MB.indexOf(local.playerSaveAt) >= 0 ? local.playerSaveAt : 0;
    if (!disk) saveAt = Math.min(saveAt, 1024);
    return { kick: local.playerKick !== false, at: local.playerAt !== false, linkers: local.playerLinkers !== false, catchUp: cap, behind: PLAYER_BEHIND[local.playerDelay] || PLAYER_BEHIND.close,
      saveAt: saveAt, saveDisk: disk && saveAt > 0, rewind: playerRewindOk(local.playerRewind) ? local.playerRewind : 0 };
  }

  // ---- Stream players: page
  // These functions are copied into the player's page as text, so they use nothing outside
  // themselves but each other.
  /**
   * The speed to play a live stream at: [latency] seconds behind live, [target] the most it
   * may be, [ahead] seconds buffered, [cap] the fastest (1: off), [current] the speed now.
   * As the app's player: the full speed from 5 s past the target, less as the gap closes,
   * normal within 0.75 s of it. It only speeds up while enough is buffered (1.5 s to
   * start, 1 s to go on), so it doesn't run the buffer dry chasing the newest piece.
   * Rounded to 0.05, so it isn't set again for every small change.
   */
  function catchUpRate(latency, target, ahead, cap, current) {
    if (!(cap > 1) || !isFinite(latency) || !isFinite(ahead) || !isFinite(target)) return 1;
    var past = latency - target;
    if (past < 0.75) return 1;
    if (ahead < (current > 1 ? 1 : 1.5)) return 1;
    var speed = 1 + (cap - 1) * Math.min(1, past / 5);
    return Math.max(1.05, Math.min(cap, Math.round(speed * 20) / 20));
  }
  /** Kick's "2026-12-15 21:30:03" (UTC) in ms, or NaN. */
  function parseKickTime(text) {
    var m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/.exec(String(text || ""));
    return m ? Date.parse(m[1] + "T" + m[2] + "Z") : NaN;
  }
  /** Seconds as "1:02:03" or "4:05". */
  function clockText(seconds) {
    var s = Math.max(0, Math.floor(seconds)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
    var two = function (n) { return (n < 10 ? "0" : "") + n; };
    return (h ? h + ":" + two(m) : m) + ":" + two(s % 60);
  }
  /** The AngelThump server [url] goes to ("fra1.angelthump.com"), for its stream pieces only (/hls/); null otherwise. */
  function edgeOf(url) {
    var m = /^https:\/\/([a-z0-9][a-z0-9-]{0,61}[a-z0-9])\.angelthump\.com(?::\d+)?\/hls\//i.exec(String(url));
    if (!m) return null;
    // vigor sends the player on to a server; the others aren't stream servers.
    var name = m[1].toLowerCase();
    return /^(vigor|player|api|www|static|uws|ingest|sso|auth|thumbnail)$/.test(name) ? null : name + ".angelthump.com";
  }
  /** [url] on server [host] instead. */
  function edgeRewrite(url, host) {
    return String(url).replace(/^https:\/\/[^/]+/i, "https://" + host);
  }
  /**
   * An LWOD chapter's colour by its kind, the label before its colon ("Watching: ..."),
   * as DGG DVR colours them (its src/lib/kinds.ts).
   */
  function chapterColor(label) {
    var m = /^([^:]{1,30}):/.exec(String(label || "")), k = m ? m[1].trim() : "";
    if (!k) return "#2a3330";
    var kinds = [["#5f9ea0", /^(watching|ipad|meme|media)/i], ["#c8794a", /^(clicking links|links|r\/lsf|reddit)/i],
      ["#6fbf8e", /^(talking w|convo w|call-ins|call ins)/i], ["#d9b44a", /^(events?|debate)/i], ["#8fb34a", /^"?gaming/i],
      ["#9a86c8", /^(research|reading)/i], ["#c46a8c", /slop/i], ["#8a9098", /^(chatting|tangent|\?\?\?)/i], ["#4a4e55", /^afk/i], ["#b0a57f", /./]];
    for (var i = 0; i < kinds.length; i++) if (kinds[i][1].test(k)) return kinds[i][0];
    return "#2a3330";
  }
  /**
   * DGG DVR's live chapters (its /now.json: seconds on the YouTube stream's clock) on the
   * clock of Kick's recording, which starts at [kickStart] (Unix seconds); [] when they're
   * for another broadcast. Sorted, each { at, label, color }.
   */
  function liveChapters(now, kickStart) {
    if (!now || !now.live || !Array.isArray(now.chapters) || !isFinite(kickStart)) return [];
    if (isFinite(now.kick_start) && Math.abs(now.kick_start - kickStart) > 900) return [];
    var ytStart = isFinite(now.youtube_start) ? now.youtube_start : isFinite(now.start) ? now.start : kickStart;
    return now.chapters.filter(function (c) { return Array.isArray(c) && isFinite(c[0]) && typeof c[1] === "string"; })
      .map(function (c) { return { at: Math.max(0, c[0] + ytStart - kickStart), label: c[1], color: chapterColor(c[1]) }; })
      .sort(function (a, b) { return a.at - b.at; });
  }
  /**
   * The qualities in an HLS multivariant playlist [text] at [base]: [{ name, height, url }],
   * as listed (Kick's: highest first). The name is Kick's VIDEO="720p60", else the height.
   */
  function hlsVariants(text, base) {
    var out = [], lines = String(text).split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
      var m = /^#EXT-X-STREAM-INF:(.*)$/.exec(lines[i]), url = lines[i + 1];
      if (!m || !url || url.charAt(0) === "#") continue;
      var name = (/VIDEO="([^"]+)"/.exec(m[1]) || [])[1], h = Number((/RESOLUTION=\d+x(\d+)/.exec(m[1]) || [])[1]) || 0;
      out.push({ name: name || (h ? h + "p" : "?"), height: h, url: new URL(url, base).href });
    }
    return out;
  }
  /**
   * The pieces of an HLS media playlist [text] at [base]: [{ start, dur, url, off, len }], start
   * from the playlist's beginning. off and len are the byte range (EXT-X-BYTERANGE, its offset
   * following the last range of the same file when it's left out); null for whole files.
   */
  function hlsPieces(text, base) {
    var out = [], t = 0, dur = null, range = null, ends = {}, lines = String(text).split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim(), m;
      if ((m = /^#EXTINF:([\d.]+)/.exec(line))) { dur = parseFloat(m[1]); continue; }
      if ((m = /^#EXT-X-BYTERANGE:(\d+)(?:@(\d+))?/.exec(line))) { range = { len: Number(m[1]), off: m[2] != null ? Number(m[2]) : null }; continue; }
      if (!line || line.charAt(0) === "#" || dur === null) continue;
      var url = new URL(line, base).href, off = null, len = null;
      if (range) { len = range.len; off = range.off != null ? range.off : ends[url] || 0; ends[url] = off + len; }
      out.push({ start: t, dur: dur, url: url, off: off, len: len });
      t += dur; dur = null; range = null;
    }
    return out;
  }
  /**
   * A live media playlist's pieces by number: { seq, target, map (the init segment's address or
   * null), path (where the pieces live, which changes when the stream starts over), pieces:
   * [{ sn, dur, url, pdt }] }.
   */
  function hlsNumbered(text, base) {
    var out = { seq: 0, target: 2, map: null, path: null, pieces: [] }, dur = null, pdt = null, sn = null, lines = String(text).split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim(), m;
      if ((m = /^#EXT-X-MEDIA-SEQUENCE:(\d+)/.exec(line))) { out.seq = Number(m[1]); continue; }
      if ((m = /^#EXT-X-TARGETDURATION:([\d.]+)/.exec(line))) { out.target = Number(m[1]); continue; }
      if ((m = /^#EXT-X-MAP:.*URI="([^"]+)"/.exec(line))) { out.map = new URL(m[1], base).href; continue; }
      if ((m = /^#EXT-X-PROGRAM-DATE-TIME:(\S+)/.exec(line))) { pdt = m[1]; continue; }
      if ((m = /^#EXTINF:([\d.]+)/.exec(line))) { dur = parseFloat(m[1]); continue; }
      if (!line || line.charAt(0) === "#" || dur === null) continue;
      if (sn === null) sn = out.seq;
      var url = new URL(line, base).href;
      out.pieces.push({ sn: sn, dur: dur, url: url, pdt: pdt });
      out.path = url.replace(/[^/]*$/, "");
      sn++; dur = null; pdt = null;
    }
    return out;
  }
  /**
   * One live playlist for playing on from a pause: the [saved] pieces ({ sn, dur, pdt, url }, by
   * number), then the [live] playlist's newer ones, each at one address whichever it comes from
   * (hls.js refuses a piece whose address changes): under [base], or with [base] null at the
   * piece's own address. [map]: the start piece's address (fMP4), none for MPEG-TS. A number
   * missing from both (not saved in time) is a gap the player steps over.
   */
  function hlsMerged(saved, live, base, target, map) {
    var by = {}, first = Infinity, last = -Infinity;
    saved.concat(live).forEach(function (p) {
      if (!by[p.sn]) by[p.sn] = p;
      first = Math.min(first, p.sn); last = Math.max(last, p.sn);
    });
    if (!isFinite(first)) return null;
    var t = Math.max(1, Math.ceil(target || 2));
    var dir = base;
    var lines = ["#EXTM3U", "#EXT-X-VERSION:7", "#EXT-X-TARGETDURATION:" + t, "#EXT-X-MEDIA-SEQUENCE:" + first];
    if (map) lines.push('#EXT-X-MAP:URI="' + map + '"');
    for (var sn = first; sn <= last; sn++) {
      var p = by[sn];
      if (p && base == null) dir = p.url.replace(/[^/]*$/, "");
      if (!p) { lines.push("#EXT-X-GAP", "#EXTINF:" + t.toFixed(5) + ",", dir + sn + ".m4s"); continue; }
      if (p.pdt) lines.push("#EXT-X-PROGRAM-DATE-TIME:" + p.pdt);
      lines.push("#EXTINF:" + p.dur.toFixed(5) + ",", base == null ? p.url : base + sn + ".m4s");
    }
    return lines.join("\n") + "\n";
  }
  /**
   * The pieces a clip from [inT] to [outT] needs, one more before IN (a copy starts at the key
   * frame before it), fetched as few requests as can be: ranges of one file that follow each
   * other go together. Returns { first, requests: [{ url, off, len }] } or null.
   */
  function clipRequests(pieces, inT, outT) {
    var at = -1, to = -1;
    for (var i = 0; i < pieces.length; i++) {
      var pc = pieces[i];
      if (pc.start + pc.dur > inT && pc.start < outT) { if (at < 0) at = i; to = i; }
    }
    if (at < 0) return null;
    if (at > 0) at--;
    var reqs = [];
    for (var j = at; j <= to; j++) {
      var q = pieces[j], last = reqs[reqs.length - 1];
      if (last && last.url === q.url && q.off != null && last.off != null && last.off + last.len === q.off) last.len += q.len;
      else reqs.push({ url: q.url, off: q.off, len: q.len });
    }
    return { first: pieces[at].start, requests: reqs };
  }
  /** Glorp's part of the player page; [kind] is "kick" or "at". */
  function glorpPlayerPage(kind) {
    if (window.__glorpPlayer) return;
    window.__glorpPlayer = true;
    var CFG_KEY = "glorp-player-config";
    var cfg = { kick: true, at: true, linkers: true, catchUp: 1.5, behind: 3.5, saveAt: 0, saveDisk: false, rewind: 0 };
    try { var kept = JSON.parse(localStorage.getItem(CFG_KEY)); if (kept && typeof kept === "object") cfg = kept; } catch (e) { /* the defaults */ }
    var changed = function () {};
    document.addEventListener("glorp-player-config", function (e) {
      try { cfg = JSON.parse(e.detail); localStorage.setItem(CFG_KEY, e.detail); } catch (x) { return; }
      changed();
    });
    // A setting picked in a player's own menu: kept in Glorp's settings for this browser by
    // the userscript (glorp-player-set), which sends every player the new settings. [patch]
    // changes this page's copy at once so the menu shows the pick.
    function setLocal(changes, patch) {
      Object.assign(cfg, patch);
      document.dispatchEvent(new CustomEvent("glorp-player-set", { detail: JSON.stringify(changes) }));
    }
    var SPEEDS = [1, 1.25, 1.5, 2, 3], BEHIND = [[3.5, "close", "About 3.5 s"], [8, "steadier", "About 8 s"], [15, "steadiest", "About 15 s"]];
    // The speed button's menu: [now] ({ rate, pick(v) }) while rewound, then catching up.
    function speedSections(now) {
      var out = [];
      if (now) out.push({ title: "Play faster until live", help: "Rewound, the player stays where you put it: pick a speed to get back, or Live to jump there.",
        value: now.rate, options: SPEEDS.map(function (v) { return [v, v === 1 ? "Normal" : v + "×"]; }), pick: now.pick });
      out.push({ title: "Catch up to live, up to", help: "When the stream falls behind (a stall, a pause), it plays faster until it's back on time: faster the further behind, easing off as it gets close. This is the fastest it may go.",
        value: cfg.catchUp, options: SPEEDS.map(function (v) { return [v, v === 1 ? "Off" : v + "×"]; }),
        pick: function (v) { setLocal({ playerCatchUp: v }, { catchUp: v }); },
        other: { min: 1.05, max: 4, step: 0.05, unit: "×", value: SPEEDS.indexOf(cfg.catchUp) < 0 ? cfg.catchUp : null,
          set: function (v) { v = Math.round(v * 20) / 20; setLocal({ playerCatchUp: v }, { catchUp: v }); } } });
      out.push({ joined: true, chips: true, label: "Once behind", value: cfg.behind, options: BEHIND.map(function (b) { return [b[0], b[0] + " s"]; }),
        pick: function (v) { var b = BEHIND.filter(function (x) { return x[0] === v; })[0]; if (b) setLocal({ playerDelay: b[1] }, { behind: v }); } });
      return out;
    }
    // The speed button between times: the catch-up limit, unlit.
    function speedIdle() {
      return { label: cfg.catchUp > 1 ? cfg.catchUp + "×" : "1×", title: cfg.catchUp > 1 ? "Catches up with live at up to " + cfg.catchUp + "×" : "Catching up with live is off", on: false };
    }
    // A line for Glorp's log (the userscript writes it, glorp-player-log): what the player
    // did that a viewer may ask about later. Events only, never on every tick.
    function plog(text) {
      document.dispatchEvent(new CustomEvent("glorp-player-log", { detail: String(text).slice(0, 300) }));
    }
    function tell(other) {
      document.dispatchEvent(new CustomEvent("glorp-player-seen", { detail: JSON.stringify({ other: other }) }));
    }
    function store(key, value) { try { if (value == null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch (e) { /* not kept */ } }
    function stored(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
    // Saving while paused, for any player here: one room for every player saving in this
    // browser, in any tab, counted in the userscript's storage (SAVE_USE_KEY, through
    // glorp-player-use and glorp-player-room events: this page can't reach it). Pieces are
    // kept in memory, or on disk in this site's IndexedDB with only their list in memory.
    var saveUse = { id: Math.random().toString(36).slice(2, 10), bytes: -1, sent: 0, map: null, n: 0 };
    document.addEventListener("glorp-player-room", function (e) {
      try { var m = JSON.parse(e.detail); if (m && typeof m === "object") saveUse.map = m; } catch (x) { /* kept as it was */ }
    });
    // The players saving now (seen within 30 s), this page's own included.
    function savingNow() {
      var m = saveUse.map || {}, out = {}, now = Date.now();
      for (var id in m) if (m[id] && now - m[id].at < 30000) out[id] = m[id].bytes || 0;
      return out;
    }
    // This page's use: [bytes], or null once it saves nothing. Sent when it changes, and
    // every 10 s while saving so the others know it's still there.
    function reportUse(bytes) {
      if (bytes === saveUse.bytes && (bytes === null || Date.now() - saveUse.sent < 10000)) return;
      saveUse.bytes = bytes;
      saveUse.sent = Date.now();
      document.dispatchEvent(new CustomEvent("glorp-player-use", { detail: JSON.stringify({ id: saveUse.id, bytes: bytes }) }));
    }
    // Room left for this page, in bytes: the setting's total less what the others keep.
    function saveRoom() {
      var others = 0, now = savingNow();
      for (var id in now) if (id !== saveUse.id) others += now[id];
      return Math.max(0, (cfg.saveAt || 0) * 1048576 - others);
    }
    function sizeMb(b) { return b >= 1073741824 ? (b / 1073741824).toFixed(1) + " GB" : Math.round(b / 1048576) + " MB"; }
    // A new name for one pause's pieces on disk: this page's id, then a count.
    function saveSession() { return saveUse.id + "." + (++saveUse.n); }
    var savedDb = null;
    function diskDo(mode, fn) {
      if (!savedDb) savedDb = new Promise(function (ok, no) {
        var q = indexedDB.open("glorp-saved", 1);
        q.onupgradeneeded = function () { q.result.createObjectStore("pieces"); };
        q.onsuccess = function () { ok(q.result); };
        q.onerror = function () { savedDb = null; no(q.error); };
      });
      return savedDb.then(function (db) {
        return new Promise(function (ok, no) {
          var t = db.transaction("pieces", mode), q = fn(t.objectStore("pieces"));
          t.oncomplete = function () { ok(q && q.result); };
          t.onerror = t.onabort = function () { no(t.error); };
        });
      });
    }
    function diskPut(key, buf) { return diskDo("readwrite", function (s) { s.put(buf, key); }); }
    function diskGet(key) { return diskDo("readonly", function (s) { return s.get(key); }); }
    function diskDrop(key) { return diskDo("readwrite", function (s) { s.delete(key); }).catch(function () {}); }
    function diskDropAll(session) { return diskDrop(IDBKeyRange.bound(session + ":", session + ":\uffff")); }
    // Pieces left by players that stopped without clearing up (a closed tab): gone. Only
    // once the list of who's saving has come, and never this page's own.
    function diskSweep() {
      if (!saveUse.map) return;
      var now = savingNow();
      diskDo("readonly", function (s) { return s.getAllKeys(); }).then(function (keys) {
        var gone = {};
        (keys || []).forEach(function (k) {
          var session = String(k).split(":")[0], page = session.split(".")[0];
          if (page !== saveUse.id && !(page in now)) gone[session] = true;
        });
        Object.keys(gone).forEach(diskDropAll);
      }).catch(function () {});
    }
    function fiberOf(node) {
      for (var k in node) if (k.indexOf("__reactFiber$") === 0) return node[k];
      return null;
    }
    function make(tag, attrs, text) {
      var n = document.createElement(tag);
      for (var a in attrs || {}) { if (a.indexOf("on") === 0) n.addEventListener(a.slice(2), attrs[a]); else n.setAttribute(a, attrs[a]); }
      if (text != null) n.textContent = text;
      return n;
    }
    function count(n) { return n >= 10000 ? Math.round(n / 1000) + "K" : n >= 1000 ? (Math.round(n / 100) / 10) + "K" : String(n); }

    // ---- The player's controls, Glorp's in place of its own. The channel and the
    // stream's title along the top, the controls along the bottom; both while the mouse
    // moves over the player, gone 3 s after it stops or at once when it leaves.
    var ICONS = {
      play: "M7 4.5v15l12.5-7.5z",
      pause: "M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z",
      sound: "M4 9h3.5L12 5v14l-4.5-4H4zM15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12",
      muted: "M4 9h3.5L12 5v14l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5",
      gear: "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM12 2.5l1.6 2.6 3-.5.6 3 2.6 1.6-1.3 2.8 1.3 2.8-2.6 1.6-.6 3-3-.5L12 21.5l-1.6-2.6-3 .5-.6-3-2.6-1.6 1.3-2.8-1.3-2.8 2.6-1.6.6-3 3 .5z",
      full: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5",
      unfull: "M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5",
      chapters: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
      shot: "M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z",
      clip: "M8.5 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM8.5 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM8 8.5l12 8.5M8 15.5l12-8.5",
    };
    function icon(name) {
      var ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg"), path = document.createElementNS(ns, "path");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("aria-hidden", "true");
      path.setAttribute("d", ICONS[name]);
      svg.appendChild(path);
      return svg;
    }
    function setIcon(button, name) {
      if (button.dataset.icon === name) return;
      button.dataset.icon = name;
      button.textContent = "";
      button.appendChild(icon(name));
    }
    var CSS = "html.glorp-player-idle,html.glorp-player-idle *{cursor:none!important}" +
      "#glorp-player{position:fixed;inset:0;z-index:2147483000;pointer-events:none;color:#fff;font:500 13px/1.35 system-ui,-apple-system,'Segoe UI',sans-serif;font-variant-numeric:tabular-nums;-webkit-user-select:none;user-select:none}" +
      "#glorp-player .gp-hit{position:absolute;inset:0;pointer-events:auto}" +
      "#glorp-player .gp-top,#glorp-player .gp-bottom{position:absolute;left:0;right:0;pointer-events:auto;background:rgba(14,14,16,.86);transition:opacity .12s}" +
      "#glorp-player.gp-hidden .gp-top,#glorp-player.gp-hidden .gp-bottom,#glorp-player.gp-hidden .gp-menu{opacity:0;pointer-events:none}" +
      "#glorp-player.gp-hidden .gp-top *,#glorp-player.gp-hidden .gp-bottom *{pointer-events:none}" +
      "#glorp-player .gp-top{top:0;display:flex;align-items:center;gap:10px;padding:7px 12px;border-bottom:1px solid rgba(255,255,255,.08)}" +
      "#glorp-player .gp-channel{font-weight:700;flex:none}#glorp-player .gp-title{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#d8d8d8}" +
      "#glorp-player .gp-facts{flex:none;color:#aaa;display:flex;gap:10px}" +
      "#glorp-player .gp-bottom{bottom:0;padding:4px 8px 6px;border-top:1px solid rgba(255,255,255,.08)}" +
      "#glorp-player .gp-line{position:relative;height:20px;margin:0 4px;cursor:pointer;touch-action:none}" +
      "#glorp-player .gp-track{position:absolute;left:0;right:0;top:7px;height:6px;border-radius:2px;background:rgba(255,255,255,.22)}" +
      "#glorp-player .gp-line:hover .gp-track,#glorp-player .gp-line.gp-drag .gp-track{top:6px;height:8px}" +
      "#glorp-player .gp-fill{position:absolute;left:0;top:0;bottom:0;border-radius:2px;background:#b7fa44}" +
      "#glorp-player .gp-segs{position:absolute;inset:0;border-radius:2px;overflow:hidden}#glorp-player .gp-seg{position:absolute;top:0;bottom:0;border-left:2px solid rgba(14,14,16,.9)}" +
      "#glorp-player .gp-shade{position:absolute;top:0;bottom:0;right:0;background:rgba(14,14,16,.6)}" +
      "#glorp-player .gp-chap{flex:0 1 auto;max-width:40%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#ddd}" +
      "#glorp-player .gp-chap i,#glorp-player .gp-bubble i{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:6px;vertical-align:0}" +
      "#glorp-player .gp-thumb{position:absolute;top:50%;width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50%;background:#b7fa44}" +
      "#glorp-player .gp-bubble{position:absolute;bottom:22px;transform:translateX(-50%);width:max-content;padding:2px 6px;border-radius:3px;background:#000;white-space:nowrap;pointer-events:none}" +
      "#glorp-player .gp-row{display:flex;align-items:center;gap:4px;height:36px}" +
      "#glorp-player button{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:32px;min-width:32px;padding:0 6px;border:0;border-radius:3px;background:none;color:inherit;font:inherit;cursor:pointer}" +
      "#glorp-player button:hover{background:rgba(255,255,255,.12)}#glorp-player button:focus-visible{outline:2px solid #b7fa44;outline-offset:-2px}" +
      "#glorp-player svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linejoin:round;stroke-linecap:round}" +
      "#glorp-player button[data-icon=play] svg,#glorp-player button[data-icon=pause] svg{fill:currentColor;stroke:none}" +
      "#glorp-player .gp-vol{width:70px;accent-color:#fff;cursor:pointer}" +
      "#glorp-player .gp-status{padding:0 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}" +
      "#glorp-player .gp-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#e5484d;margin-right:6px;vertical-align:1px}" +
      "#glorp-player .gp-dot.gp-behind{background:#888}" +
      "#glorp-player .gp-gap{flex:1}#glorp-player .gp-speed.gp-on{color:#b7fa44}#glorp-player [hidden]{display:none!important}" +
      // The menus, as the Linkers player's: headings with a "?" for what a setting does, a
      // list with a tick for the main choice, chips for sizes, a field for a value of one's own.
      "#glorp-player .gp-menu{position:absolute;right:8px;bottom:52px;z-index:3;width:250px;max-height:min(460px,70vh);overflow-y:auto;pointer-events:auto;padding:4px 0;border:1px solid rgba(255,255,255,.14);border-radius:4px;background:rgba(14,15,19,.96);box-shadow:0 2px 8px rgba(0,0,0,.3);color:#fff;font-size:12px}" +
      "#glorp-player .gp-menu.gp-for-speed{width:240px}#glorp-player .gp-menu.gp-for-chapters{width:auto;min-width:180px;max-width:min(420px,90vw)}" +
      "#glorp-player .gp-sec{position:relative;padding:2px 0 6px}#glorp-player .gp-sep{height:1px;margin:4px 0;background:rgba(255,255,255,.12)}" +
      "#glorp-player .gp-head{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:24px;padding:0 8px 0 12px;color:rgba(255,255,255,.6);font-size:11px;font-weight:600}" +
      "#glorp-player .gp-menu button.gp-option{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;height:auto;min-height:28px;padding:0 12px;border-radius:0;font-variant-numeric:tabular-nums;text-align:left;white-space:nowrap}" +
      "#glorp-player .gp-menu button.gp-option[aria-checked=true]::after{content:'\\2713';color:#fff}" +
      "#glorp-player .gp-menu button.gp-option:focus-visible{outline:2px solid #fff;outline-offset:-2px}" +
      "#glorp-player .gp-chiprow{display:grid;grid-template-columns:auto 1fr;align-items:center;gap:6px;margin-top:4px;padding:0 12px;color:rgba(255,255,255,.7)}" +
      "#glorp-player .gp-chips{display:flex;flex-wrap:wrap;gap:4px}" +
      "#glorp-player .gp-menu button.gp-choice{height:auto;min-height:26px;min-width:0;padding:3px 7px;border:1px solid rgba(255,255,255,.2);border-radius:3px;background:transparent;font-variant-numeric:tabular-nums}" +
      "#glorp-player .gp-menu button.gp-choice:hover{background:rgba(255,255,255,.1)}#glorp-player .gp-menu button.gp-choice[aria-checked=true]{border-color:#fff;background:#fff;color:#0e0f13}" +
      "#glorp-player .gp-menu button.gp-help{flex-shrink:0;width:18px;min-width:18px;height:18px;padding:0;border:1px solid rgba(255,255,255,.35);border-radius:50%;color:rgba(255,255,255,.8);font-size:11px;font-weight:600;line-height:1;cursor:help}" +
      "#glorp-player .gp-menu button.gp-help:hover,#glorp-player .gp-menu button.gp-help[aria-expanded=true]{border-color:#fff;background:#fff;color:#0e0f13}" +
      "#glorp-player .gp-menu :is(.gp-choice,.gp-help):focus-visible{outline:2px solid #fff;outline-offset:1px}" +
      "#glorp-player .gp-helptext{position:absolute;z-index:2;left:6px;right:6px;top:26px;padding:8px 10px;border:1px solid rgba(255,255,255,.22);border-radius:4px;background:#1c1e24;box-shadow:0 2px 8px rgba(0,0,0,.35);color:rgba(255,255,255,.9);font-weight:400;line-height:1.45;white-space:normal;pointer-events:none}" +
      "#glorp-player .gp-helptext.gp-above{top:auto;bottom:calc(100% + 2px)}" +
      "#glorp-player .gp-hint{margin:4px 12px 0;color:rgba(255,255,255,.6);font-size:11px;line-height:1.35;white-space:normal}" +
      "#glorp-player .gp-other{display:flex;align-items:center;gap:6px;margin-top:4px;padding:0 12px;color:rgba(255,255,255,.7)}" +
      "#glorp-player .gp-other input{width:64px;min-height:28px;padding:2px 6px;border:1px solid rgba(255,255,255,.2);border-radius:4px;background:rgba(255,255,255,.06);color:#fff;font:inherit;font-variant-numeric:tabular-nums}" +
      "#glorp-player .gp-other input:focus{outline:none;border-color:#fff}" +
      "#glorp-player .gp-opt{min-width:0;overflow:hidden;text-overflow:ellipsis}#glorp-player .gp-opt b{font-weight:500;color:#999;margin-right:8px}" +
      "#glorp-player .gp-opt i{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:8px;vertical-align:0}" +
      "#glorp-player .gp-pic{display:block;width:192px;max-width:none;height:108px;margin:2px auto 4px;border-radius:2px;background:#222;object-fit:cover;visibility:hidden}#glorp-player .gp-pic.gp-shown{visibility:visible}" +
      "#glorp-player .gp-bubble{text-align:center}" +
      // With a picture the bubble is the picture's width, and a long chapter name wraps above it;
      // without one, a name wraps past 260 px.
      "#glorp-player .gp-bubble-chap{white-space:normal;max-width:260px;margin:2px 0 4px;line-height:1.3}" +
      "#glorp-player .gp-bubble.gp-with-pic{box-sizing:border-box;width:204px}#glorp-player .gp-bubble.gp-with-pic .gp-bubble-chap{max-width:none}" +
      "#glorp-player .gp-panel{position:absolute;left:0;right:0;pointer-events:auto;padding:8px 12px;background:rgba(14,14,16,.95);border-top:1px solid rgba(255,255,255,.1)}" +
      "#glorp-player .gp-panel button{border:1px solid rgba(255,255,255,.22)}#glorp-player .gp-panel button:disabled{opacity:.45;cursor:default}" +
      "#glorp-player .gp-panel .gp-go{background:#2a74c6;border-color:#2a74c6}#glorp-player .gp-panel .gp-go:hover{background:#3a84d6}" +
      "#glorp-player .gp-panel select{font:inherit;color:#fff;background:#1d1d1d;border:1px solid #555;border-radius:3px;height:32px;padding:0 4px}" +
      "#glorp-player .gp-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap}#glorp-player .gp-head b{font-weight:700}" +
      "#glorp-player .gp-says{color:#aaa;flex:1;min-width:10em}#glorp-player .gp-says.gp-bad{color:#ff8f8f}" +
      "#glorp-player .gp-buttons{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:6px}" +
      "#glorp-player .gp-cstrip{position:relative;height:30px;margin:10px 5px 2px;border-radius:3px;background:rgba(255,255,255,.12);cursor:pointer;touch-action:none}" +
      "#glorp-player .gp-cwin{position:absolute;top:0;bottom:0;box-sizing:border-box;border:2px solid #b7fa44;border-radius:3px;background:rgba(183,250,68,.25);cursor:grab}" +
      "#glorp-player .gp-chandle{position:absolute;top:-4px;bottom:-4px;width:10px;margin-left:-5px;border-radius:2px;background:#b7fa44;cursor:ew-resize}" +
      "#glorp-player .gp-cnow{position:absolute;top:-4px;bottom:-4px;width:2px;margin-left:-1px;background:#fff;pointer-events:none}" +
      "#glorp-player .gp-cpause{position:absolute;bottom:-9px;margin-left:-5px;border:5px solid transparent;border-bottom-color:#e5484d;pointer-events:none}" +
      "#glorp-player .gp-cends{display:flex;justify-content:space-between;margin:4px 5px 0;color:#888;font-size:11px}" +
      "#glorp-player .gp-file{display:flex;align-items:center;gap:12px;margin-top:6px}#glorp-player .gp-file-pic{width:160px;height:90px;object-fit:contain;border-radius:3px;background:#000}" +
      "#glorp-player .gp-file-text{display:flex;flex-direction:column;gap:2px;flex:1;min-width:0}#glorp-player .gp-file-text span{color:#aaa}" +
      "#glorp-player .gp-note{position:absolute;left:50%;top:22%;transform:translateX(-50%);padding:6px 12px;border-radius:4px;background:rgba(0,0,0,.75);font-weight:600;pointer-events:none}" +
      "#glorp-player .gp-chip{position:absolute;left:8px;top:8px;padding:2px 7px;border-radius:3px;background:rgba(0,0,0,.7);color:#b7fa44;font-weight:600;pointer-events:none}" +
      "#glorp-player:not(.gp-hidden) .gp-chip{display:none}" +
      // In one of Watch alongside's players (its frame named glorp-tile): no title bar (the tile's
      // own bar names it, over where it would be), the bar clear of the tile's resize corner.
      "#glorp-player.gp-tile .gp-top{display:none!important}#glorp-player.gp-tile .gp-bottom{padding-right:20px}#glorp-player.gp-tile .gp-chip{top:30px}" +
      // Small players (those tiles, a narrow window): the timeline, play, sound, how far behind
      // and fullscreen; volume, speed, the tools, chapters and settings only with room for them.
      "@media (max-width:479px){#glorp-player :is(.gp-vol,.gp-tool,.gp-gear,.gp-chaps,.gp-speed){display:none!important}" +
      "#glorp-player .gp-row{height:30px;gap:2px}#glorp-player .gp-row button{height:28px;min-width:28px;padding:0 4px}#glorp-player .gp-bottom{padding:2px 4px 3px}" +
      "#glorp-player.gp-tile .gp-bottom{padding-right:18px}#glorp-player .gp-status{padding:0 4px}#glorp-player svg{width:18px;height:18px}}";

    /**
     * Draws the controls for [p], which says what the player has:
     * video() (the <video>), paused(), toggle(), volume() 0-1, setVolume(v), muted(),
     * setMuted(m), info() ({ channel, title, viewers, startedAt } or null),
     * timeline() (null, or { end, position, rewound } in seconds) with seek(t),
     * status() ({ live, text }), live() (whether a Live button shows) and goLive(),
     * chapters() ([{ at, label, color }] on the timeline's clock, or []),
     * tools() ([{ id, icon, label, shown(), run() }]), panelKey(key) (whether the open
     * panel took a key), chapterMenu() (a section for the chapters' own button, or null), frameAt(t) (a
     * picture's address for the timeline's hover, or null),
     * speed() (null, or { label, title, on }) with speedClick() or speedMenu() (sections, as
     * menu's), menu() (sections: { title, help, value, options: [[value, label]], pick(v),
     * chips (a row of chips, with label), joined (no line above), other ({ min, max, step,
     * unit, value, set(v) }: a field for a value of one's own), hint }; the settings and speed
     * menus stay open after a pick, drawn again), and native (CSS that
     * hides the player's own controls). Returns { render, refreshMenu, destroy, ... }.
     */
    function shell(p) {
      // A constructed stylesheet where it can be: Linkers' page lets in no <style> but its own.
      var style = null, sheet = null;
      try {
        sheet = new CSSStyleSheet();
        sheet.replaceSync(CSS + p.native);
        document.adoptedStyleSheets = document.adoptedStyleSheets.concat([sheet]);
      } catch (e) {
        sheet = null;
        style = make("style", {}, CSS + p.native);
        document.head.appendChild(style);
      }
      var root = make("div", { id: "glorp-player", "class": "gp-hidden" + (window.name === "glorp-tile" ? " gp-tile" : "") });
      var hit = make("div", { "class": "gp-hit" });
      var top = make("div", { "class": "gp-top" });
      var channel = make("span", { "class": "gp-channel" }), title = make("span", { "class": "gp-title" }), facts = make("span", { "class": "gp-facts" });
      var chap = make("span", { "class": "gp-chap", hidden: "" });
      top.append(channel, title, chap, facts);
      var bottom = make("div", { "class": "gp-bottom" });
      var line = make("div", { "class": "gp-line", role: "slider", tabindex: "0", "aria-label": "Rewind the broadcast" });
      var track = make("div", { "class": "gp-track" }), fill = make("div", { "class": "gp-fill" }), thumb = make("div", { "class": "gp-thumb" }), bubble = make("div", { "class": "gp-bubble", hidden: "" });
      var segs = make("div", { "class": "gp-segs" }), shade = make("div", { "class": "gp-shade", hidden: "" });
      track.append(segs, fill, shade);
      line.append(track, thumb, bubble);
      var row = make("div", { "class": "gp-row" });
      var play = make("button", { type: "button" });
      var mute = make("button", { type: "button" });
      var vol = make("input", { type: "range", "class": "gp-vol", min: "0", max: "1", step: "0.02", "aria-label": "Volume" });
      var status = make("span", { "class": "gp-status" });
      var live = make("button", { type: "button", hidden: "", title: "Back to live" }, "Live");
      var gap = make("span", { "class": "gp-gap" });
      var speed = make("button", { type: "button", "class": "gp-speed", hidden: "" });
      var chapBtn = make("button", { type: "button", "class": "gp-chaps", "aria-label": "LWOD chapters", title: "LWOD chapters", "aria-haspopup": "true", hidden: "" });
      setIcon(chapBtn, "chapters");
      var gear = make("button", { type: "button", "class": "gp-gear", "aria-label": "Settings", title: "Settings", "aria-haspopup": "true" });
      var full = make("button", { type: "button" });
      setIcon(gear, "gear");
      var tools = {};
      row.append(play, mute, vol, status, live, gap, speed);
      p.tools().forEach(function (t) {
        var b = make("button", { type: "button", "class": "gp-tool", "aria-label": t.label, title: t.label });
        setIcon(b, t.icon);
        b.addEventListener("click", function (e) { e.stopPropagation(); closeMenu(); t.run(); });
        tools[t.id] = { button: b, tool: t };
        row.appendChild(b);
      });
      row.append(chapBtn, gear, full);
      bottom.append(line, row);
      var menu = make("div", { "class": "gp-menu", hidden: "", role: "menu" });
      var note = make("div", { "class": "gp-note", hidden: "" }), chip = make("div", { "class": "gp-chip", hidden: "" });
      // Tool buttons (Kick's screenshot and clip), and a panel above the bar for what they open.
      var panel = make("div", { "class": "gp-panel", hidden: "" });
      root.append(hit, top, bottom, menu, panel, note, chip);
      document.body.appendChild(root);

      // Shown while the mouse moves, kept while it's on the controls or the menu is
      // open, hidden 3 s after it stops or at once when it leaves the player. The
      // browser also sends moves when what's under a still mouse changes; only a move
      // to another spot counts.
      var idleTimer = null, over = false, inside = false, lastX = -1, lastY = -1, noteTimer = null, dragging = null;
      function show() {
        root.classList.remove("gp-hidden");
        document.documentElement.classList.remove("glorp-player-idle");
        clearTimeout(idleTimer);
        idleTimer = setTimeout(hide, 3000);
      }
      function hide() {
        clearTimeout(idleTimer);
        if (over || !menu.hidden || !panel.hidden || dragging || (document.activeElement && root.contains(document.activeElement) && document.activeElement.matches(":focus-visible"))) {
          idleTimer = setTimeout(hide, 3000);
          return;
        }
        root.classList.add("gp-hidden");
        document.documentElement.classList.toggle("glorp-player-idle", inside);
      }
      function moved(e) {
        if (e.clientX === lastX && e.clientY === lastY) return;
        lastX = e.clientX; lastY = e.clientY;
        inside = true;
        show();
      }
      document.addEventListener("pointermove", moved, { passive: true });
      document.documentElement.addEventListener("pointerleave", function () {
        inside = false; over = false; lastX = lastY = -1;
        if (menu.hidden && !dragging) { root.classList.add("gp-hidden"); document.documentElement.classList.remove("glorp-player-idle"); }
      });
      [top, bottom, menu].forEach(function (n) {
        n.addEventListener("pointerenter", function () { over = true; show(); });
        n.addEventListener("pointerleave", function () { over = false; show(); });
      });
      var noteUntil = 0;
      function say(text, ms) {
        // A short note (the volume, Play) doesn't cover a longer one still showing.
        if (!ms && Date.now() < noteUntil) return;
        noteUntil = ms ? Date.now() + ms : 0;
        note.textContent = text;
        note.hidden = false;
        clearTimeout(noteTimer);
        noteTimer = setTimeout(function () { note.hidden = true; }, ms || 900);
      }

      function toggleFull() {
        if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
        else document.documentElement.requestFullscreen().catch(function () {});
      }
      function togglePlay() { var was = p.paused(); p.toggle(); say(was ? "Play" : "Paused"); render(); }
      function toggleMute() { p.setMuted(!p.muted()); say(p.muted() ? "Muted" : "Sound on"); render(); }
      function seekBy(d) {
        var t = p.timeline();
        if (!t) return false;
        p.seek(Math.max(0, t.position + d));
        say((d < 0 ? "−" : "+") + Math.abs(d) + " s");
        render();
        return true;
      }
      // A click on the picture plays or pauses, after a moment, so a double-click
      // (fullscreen) doesn't do both.
      var clickTimer = null;
      hit.addEventListener("click", function () {
        if (!menu.hidden) { closeMenu(); return; }
        clearTimeout(clickTimer);
        clickTimer = setTimeout(togglePlay, 220);
      });
      hit.addEventListener("dblclick", function () { clearTimeout(clickTimer); toggleFull(); });
      play.addEventListener("click", togglePlay);
      mute.addEventListener("click", toggleMute);
      vol.addEventListener("input", function () { p.setVolume(Number(vol.value)); if (p.muted() && Number(vol.value) > 0) p.setMuted(false); render(); });
      // The wheel over the volume turns it up or down.
      [mute, vol].forEach(function (n) {
        n.addEventListener("wheel", function (e) {
          e.preventDefault();
          p.setVolume(Math.max(0, Math.min(1, p.volume() + (e.deltaY < 0 ? 0.05 : -0.05))));
          if (p.muted()) p.setMuted(false);
          say(Math.round(p.volume() * 100) + "%");
          render();
        }, { passive: false });
      });
      live.addEventListener("click", function () { p.goLive(); render(); });
      speed.addEventListener("click", function (e) {
        if (p.speedMenu) { e.stopPropagation(); openMenu("speed", speed, p.speedMenu); return; }
        p.speedClick();
        render();
      });
      full.addEventListener("click", toggleFull);
      document.addEventListener("fullscreenchange", function () { render(); });

      // One panel above the bar, for the settings (gear) or the chapters (their own button).
      // An option is [value, label] or [value, label, colour, time].
      var menuFor = null, menuSource = null;
      function closeMenu() {
        menu.hidden = true;
        menuFor = menuSource = null;
        [gear, chapBtn, speed].forEach(function (b) { b.setAttribute("aria-expanded", "false"); });
      }
      function drawMenu(sections) {
        menu.textContent = "";
        menu.className = "gp-menu gp-for-" + menuFor;
        var after = function () { if (menuFor === "chapters" || !menuSource) closeMenu(); else drawMenu(menuSource()); render(); };
        sections.forEach(function (s, n) {
          if (n && !s.joined) menu.appendChild(make("div", { "class": "gp-sep", role: "separator" }));
          var sec = make("div", { "class": "gp-sec" });
          if (s.title) {
            var head = make("div", { "class": "gp-head" }, s.title);
            if (s.help) {
              var help = make("button", { type: "button", "class": "gp-help", "aria-label": "What's this?", "aria-expanded": "false" }, "?");
              var text = make("div", { "class": "gp-helptext", hidden: "" }, s.help);
              var showHelp = function (on) {
                text.hidden = !on;
                help.setAttribute("aria-expanded", String(on));
                text.classList.remove("gp-above");
                if (on && text.getBoundingClientRect().bottom > menu.getBoundingClientRect().bottom - 4) text.classList.add("gp-above");
              };
              help.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse" && !help.dataset.pinned) showHelp(true); });
              help.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse" && !help.dataset.pinned) showHelp(false); });
              help.addEventListener("click", function (e) { e.stopPropagation(); help.dataset.pinned = help.dataset.pinned ? "" : "1"; showHelp(!!help.dataset.pinned); });
              head.appendChild(help);
              sec.append(head, text);
            } else sec.appendChild(head);
          }
          var choose = function (b, o) {
            b.addEventListener("click", function (e) { e.stopPropagation(); s.pick(o[0]); after(); });
          };
          if (s.chips) {
            var row = make("div", { "class": "gp-chiprow" }), chips = make("div", { "class": "gp-chips", role: "radiogroup", "aria-label": s.label || s.title || "" });
            if (s.label) row.appendChild(make("span", {}, s.label));
            s.options.forEach(function (o) {
              var c = make("button", { type: "button", role: "radio", "class": "gp-choice", "aria-checked": String(o[0] === s.value) }, o[1]);
              choose(c, o);
              chips.appendChild(c);
            });
            row.appendChild(chips);
            sec.appendChild(row);
          } else {
            var list = make("div", { role: "radiogroup", "aria-label": s.title || "" });
            s.options.forEach(function (o) {
              var b = make("button", { type: "button", role: "radio", "class": "gp-option", "aria-checked": String(o[0] === s.value) });
              var label = make("span", { "class": "gp-opt" });
              if (o[2]) { var dot = make("i"); dot.style.background = o[2]; label.appendChild(dot); }
              if (o[3]) label.appendChild(make("b", {}, o[3]));
              label.appendChild(document.createTextNode(o[1]));
              b.appendChild(label);
              choose(b, o);
              list.appendChild(b);
            });
            sec.appendChild(list);
          }
          if (s.other) {
            var form = make("form", { "class": "gp-other" }), field = make("input", { type: "number", min: String(s.other.min), max: String(s.other.max), step: String(s.other.step), inputmode: "decimal", "aria-label": (s.title || "") + ", other" });
            if (s.other.value != null) field.value = String(s.other.value);
            form.append(make("label", {}, "Other"), field, make("span", { "aria-hidden": "true" }, s.other.unit), make("button", { type: "submit", "class": "gp-choice" }, "Set"));
            form.addEventListener("submit", function (e) {
              e.preventDefault();
              e.stopPropagation();
              var v = Number(field.value);
              if (!field.value || !(v >= s.other.min && v <= s.other.max)) { field.select(); return; }
              s.other.set(v);
              after();
            });
            sec.appendChild(form);
          }
          if (s.hint) sec.appendChild(make("div", { "class": "gp-hint" }, s.hint));
          menu.appendChild(sec);
        });
        if (menuFor === "chapters") {
          var picked = menu.querySelector("[aria-checked=true]");
          if (picked) picked.scrollIntoView({ block: "nearest" });
        }
      }
      function openMenu(which, button, source) {
        if (!menu.hidden && menuFor === which) { closeMenu(); return; }
        closeMenu();
        menuFor = which;
        menuSource = source;
        drawMenu(source());
        menu.hidden = false;
        button.setAttribute("aria-expanded", "true");
        show();
      }
      gear.addEventListener("click", function (e) { e.stopPropagation(); openMenu("settings", gear, p.menu); });
      chapBtn.addEventListener("click", function (e) { e.stopPropagation(); var c = p.chapterMenu(); if (c) openMenu("chapters", chapBtn, function () { return [c]; }); });
      document.addEventListener("pointerdown", function (e) {
        if (!menu.hidden && !menu.contains(e.target) && !gear.contains(e.target) && !chapBtn.contains(e.target) && !speed.contains(e.target)) closeMenu();
      }, true);

      // The timeline: dragging shows the time it would go to, letting go goes there;
      // hovering shows the time under the mouse.
      function at(e) {
        var t = p.timeline(), r = line.getBoundingClientRect();
        if (!t || r.width <= 0) return null;
        var ratio = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), from = t.start || 0;
        return { time: from + ratio * (t.end - from), x: ratio * r.width, end: t.end, clock: t.clock !== false };
      }
      // The frame of the moment under the mouse, where the player has them (Kick: one a
      // minute, a full-size picture each), asked for once the mouse rests a moment there.
      var pic = make("img", { "class": "gp-pic", alt: "" }), picTimer = null, lastPt = null;
      pic.addEventListener("load", function () { pic.classList.add("gp-shown"); });
      pic.addEventListener("error", function () { pic.classList.remove("gp-shown"); });
      function bubbleAt(pt) {
        lastPt = pt;
        if (!pt) { bubble.hidden = true; clearTimeout(picTimer); return; }
        bubble.hidden = false;
        bubble.textContent = "";
        var url = p.frameAt(pt.time);
        // The chapter's name above the picture, wrapped to its width: the bubble grows upward
        // from the bar, so the picture and the time under it stay where they are.
        var c = chapterAt(pt.time);
        if (c) { var dot = make("i"), name = make("div", { "class": "gp-bubble-chap" }); dot.style.background = c.color; name.append(dot, c.label); bubble.appendChild(name); }
        bubble.classList.toggle("gp-with-pic", !!url);
        if (url) {
          bubble.appendChild(pic);
          if (pic.dataset.want !== url) {
            pic.dataset.want = url;
            clearTimeout(picTimer);
            picTimer = setTimeout(function () { if (pic.getAttribute("src") !== url) { pic.classList.remove("gp-shown"); pic.src = url; } }, 120);
          }
        }
        bubble.appendChild(document.createTextNode(pt.end - pt.time < 3 ? "Live" : (pt.clock ? clockText(pt.time) + "  " : "") + "−" + clockText(pt.end - pt.time)));
        var half = bubble.offsetWidth / 2, w = line.getBoundingClientRect().width;
        bubble.style.left = Math.max(half, Math.min(w - half, pt.x)) + "px";
      }
      line.addEventListener("pointermove", function (e) {
        var pt = at(e);
        if (dragging) dragging = pt || dragging;
        bubbleAt(pt);
        if (dragging) render();
      });
      line.addEventListener("pointerleave", function () { if (!dragging) bubble.hidden = true; });
      line.addEventListener("pointerdown", function (e) {
        if (e.button !== 0) return;
        dragging = at(e);
        if (!dragging) return;
        line.setPointerCapture(e.pointerId);
        line.classList.add("gp-drag");
        bubbleAt(dragging);
        render();
      });
      function endDrag(go) {
        if (!dragging) return;
        var d = dragging;
        dragging = null;
        line.classList.remove("gp-drag");
        bubble.hidden = true;
        if (go) p.seek(d.time);
        render();
      }
      line.addEventListener("pointerup", function () { endDrag(true); });
      line.addEventListener("pointercancel", function () { endDrag(false); });
      line.addEventListener("keydown", function (e) {
        var d = { ArrowLeft: -5, ArrowRight: 5, PageDown: -60, PageUp: 60 }[e.key];
        if (d == null) return;
        e.preventDefault();
        e.stopPropagation();
        seekBy(e.shiftKey ? d * 6 : d);
      });

      // Keys. The player is a frame beside chat, and a click on it keeps the keys there with
      // nothing to show it, so outside fullscreen it has no keys of its own: what's typed goes
      // to chat (Glorp's chat frame on bigscreen takes it, `watchPlayerKeys`), and its controls
      // work as any page's do (Tab, Enter, the arrows on the timeline). In fullscreen, with no
      // chat to type into: Space or K, M, F, the arrows back or on 5 s (Shift: 30 s), and up or
      // down for the volume. An open panel's own keys (the clip maker's I, O and Esc) and Esc
      // for the menu work either way, since they were opened on purpose.
      var sentKeys = false;
      function toChat(message) {
        ["https://www.destiny.gg", "https://www.omniliberal.dev"].forEach(function (origin) {
          try { window.top.postMessage(message, origin); } catch (x) { /* not that site */ }
        });
      }
      // Chat took the keys: it may put what was typed there since after what came from here.
      function keysGone() { if (sentKeys) { sentKeys = false; toChat({ glorpKeysDone: 1 }); } }
      window.addEventListener("blur", keysGone);
      // Whether the focus came by Tab (a click's focus turns :focus-visible after any key).
      var viaTab = false;
      function pointed() { viaTab = false; }
      document.addEventListener("pointerdown", pointed, true);
      function onKey(e) {
        if (e.key === "Tab") viaTab = true;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        var tag = e.target && e.target.tagName;
        if (tag === "INPUT" && e.target !== vol || tag === "TEXTAREA" || tag === "SELECT") return;
        var k = e.key.toLowerCase();
        if (!panel.hidden && !e.repeat && p.panelKey(k)) { e.preventDefault(); show(); return; }
        if (k === "escape" && !menu.hidden) { closeMenu(); show(); return; }
        // A control reached by Tab keeps its own keys (Space and Enter press it); one that was
        // clicked lets go, or the Space's release would press it.
        var tabbed = tag === "BUTTON" && viaTab;
        if (tag === "BUTTON" && !tabbed && e.key.length <= 2) e.target.blur();
        if (!document.fullscreenElement) {
          if (e.key.length > 2 || tabbed || window.top === window) return;
          e.preventDefault();
          e.stopPropagation();
          toChat({ glorpKey: 1, text: e.key });
          sentKeys = true;
          return;
        }
        var arrows = { arrowleft: -5, arrowright: 5 }, steps = { arrowup: 0.05, arrowdown: -0.05 };
        if (e.repeat && !(k in arrows) && !(k in steps)) { if (k === " " || k === "k" || k === "m" || k === "f") e.preventDefault(); return; }
        if (k === " " || k === "k") { if (tabbed && k === " ") return; togglePlay(); }
        else if (k === "m") toggleMute();
        else if (k === "f") toggleFull();
        else if (k in arrows && e.target !== vol) { if (!seekBy(arrows[k] * (e.shiftKey ? 6 : 1))) return; }
        else if (k in steps) {
          p.setVolume(Math.max(0, Math.min(1, p.volume() + steps[k])));
          if (p.muted()) p.setMuted(false);
          say(Math.round(p.volume() * 100) + "%");
          render();
        } else return;
        e.preventDefault();
        e.stopPropagation();
        show();
      }
      document.addEventListener("keydown", onKey, true);

      /** The chapter playing at [time] on the timeline, or null. */
      function chapterAt(time) {
        var list = p.chapters(), found = null;
        for (var i = 0; i < list.length && list[i].at <= time + 0.5; i++) found = list[i];
        return found;
      }
      /** A button's name, read out and shown on hover; keys are named only where they work (fullscreen). */
      function label(button, text) {
        if (button.getAttribute("aria-label") === text) return;
        button.setAttribute("aria-label", text);
        button.title = text;
      }
      function render() {
        if (!root.isConnected) return;
        var info = p.info() || {};
        channel.textContent = info.channel || "";
        title.textContent = info.title || "";
        title.title = info.title || "";
        var f = [];
        if (info.viewers != null) f.push(count(info.viewers) + " watching");
        if (info.startedAt) f.push(clockText((Date.now() - info.startedAt) / 1000));
        facts.textContent = f.join("  ·  ");
        top.hidden = !info.channel && !info.title;

        var t = p.timeline();
        var from = t && t.start || 0;
        line.hidden = !t || !(t.end - from > 5);
        if (t && !line.hidden) {
          var pos = dragging ? dragging.time : t.rewound ? t.position : t.end;
          var ratio = Math.max(0, Math.min(1, (pos - from) / (t.end - from)));
          fill.style.width = ratio * 100 + "%";
          thumb.style.left = ratio * 100 + "%";
          // LWOD chapters: the timeline in their kinds' colours, what's ahead shaded.
          var list = p.chapters(), sig = list.length ? list.length + ":" + list[list.length - 1].at + ":" + Math.round(t.end / 10) : "";
          if (segs.dataset.sig !== sig) {
            segs.dataset.sig = sig;
            segs.textContent = "";
            list.forEach(function (c, i) {
              var to = i + 1 < list.length ? list[i + 1].at : t.end;
              if (c.at >= t.end) return;
              var seg = make("div", { "class": "gp-seg" });
              seg.style.left = c.at / t.end * 100 + "%";
              seg.style.width = Math.max(0, Math.min(to, t.end) - c.at) / t.end * 100 + "%";
              seg.style.background = c.color;
              segs.appendChild(seg);
            });
          }
          fill.hidden = !!list.length;
          shade.hidden = !list.length;
          shade.style.left = ratio * 100 + "%";
          line.setAttribute("aria-valuetext", !t.rewound ? "Live" : t.clock === false ? clockText(t.end - t.position) + " behind" : clockText(t.position) + " of " + clockText(t.end));
        }
        // The chapter playing now, after the title.
        var cur = t && !line.hidden ? chapterAt(t.rewound ? t.position : t.end) : null;
        chap.hidden = !cur;
        if (cur && chap.dataset.label !== cur.label + cur.color) {
          chap.dataset.label = cur.label + cur.color;
          chap.textContent = "";
          var ci = make("i");
          ci.style.background = cur.color;
          chap.append(ci, cur.label);
          chap.title = "LWOD chapter, from the Last Week on Destiny sheet (still being written)";
        }
        var paused = p.paused();
        setIcon(play, paused ? "play" : "pause");
        var fs = !!document.fullscreenElement;
        label(play, (paused ? "Play" : "Pause") + (fs ? " (Space)" : ""));
        var m = p.muted();
        setIcon(mute, m ? "muted" : "sound");
        label(mute, (m ? "Sound on" : "Mute") + (fs ? " (M)" : ""));
        if (document.activeElement !== vol) vol.value = String(m ? 0 : p.volume());
        var s = p.status();
        status.textContent = "";
        status.appendChild(make("span", { "class": "gp-dot" + (s.live ? "" : " gp-behind") }));
        status.appendChild(document.createTextNode(s.text));
        live.hidden = !p.live();
        var sp = p.speed();
        speed.hidden = !sp;
        if (sp) { speed.textContent = sp.label; speed.title = sp.title; speed.classList.toggle("gp-on", !!sp.on); }
        for (var id in tools) tools[id].button.hidden = !tools[id].tool.shown();
        if (!panel.hidden) panel.style.bottom = bottom.offsetHeight + "px";
        setIcon(full, fs ? "unfull" : "full");
        label(full, fs ? "Leave fullscreen (F)" : "Fullscreen");
        gear.hidden = !p.menu().length;
        chapBtn.hidden = !p.chapterMenu();
        chip.hidden = !s.chip;
        if (s.chip) chip.textContent = s.chip;
      }
      render();
      return {
        render: render,
        say: say,
        /** The hover's picture came in after the mouse stopped: shows it. */
        rebubble: function () { if (!bubble.hidden && lastPt && !dragging) bubbleAt(lastPt); },
        /** [text] over the video for [ms] (a short note by default). */
        say: function (text, ms) { say(text, ms); show(); },
        /** The open settings or speed menu drawn again (a setting changed elsewhere). */
        refreshMenu: function () { if (!menu.hidden && menuSource && menuFor !== "chapters") drawMenu(menuSource()); },
        /** Shows [node] in the panel above the bar (null closes it); the bars stay while it's open. */
        panel: function (node) {
          panel.textContent = "";
          panel.hidden = !node;
          if (node) { panel.appendChild(node); show(); }
          render();
        },
        destroy: function () {
          document.removeEventListener("pointermove", moved);
          document.removeEventListener("keydown", onKey, true);
          window.removeEventListener("blur", keysGone);
          document.removeEventListener("pointerdown", pointed, true);
          clearTimeout(idleTimer);
          document.documentElement.classList.remove("glorp-player-idle");
          root.remove();
          if (style) style.remove();
          if (sheet) document.adoptedStyleSheets = document.adoptedStyleSheets.filter(function (x) { return x !== sheet; });
        },
      };
    }

    if (kind === "kick") kick();
    else if (kind === "at" || kind === "linkers") hlsSite(kind);

    // ---- Kick: its player is Amazon IVS, found as Kickstiny finds it.
    function kick() {
      var slug = (location.pathname.split("/")[1] || "").toLowerCase();
      if (!/^[\w-]{1,40}$/.test(slug)) return;
      var loadedAt = 0, tries = 0, core = null, other = null, running = false, timer = null, ui = null;
      window.addEventListener("load", function () { loadedAt = Date.now(); });
      if (document.readyState === "complete") loadedAt = Date.now();
      // Kick's player, looked for every quarter second for the first 40 s, then every 3 s for
      // as long as the page is open: a channel that goes live later gets its player then (an
      // offline channel's page has none), and one whose stream ends loses it (see tick).
      function find() {
        // Kickstiny starts once the page has loaded and marks itself straight away, so look
        // a moment after that: Glorp decides only once it could have seen it.
        var later = ++tries > 160 ? 3000 : 250;
        if (!loadedAt || Date.now() - loadedAt < 1500) return setTimeout(find, later);
        core = core || findCore();
        if (!core) return setTimeout(find, later);
        other = kickstiny() ? "kickstiny" : null;
        tell(other);
        changed = function () { decide(); if (ui) { ui.refreshMenu(); ui.render(); } };
        decide();
      }
      find();
      function kickstiny() { return !!(window.__kickQualityExtensionInjected || document.getElementById("kickstiny")); }
      function findCore() {
        var video = document.querySelector("video"), f = video && fiberOf(video);
        for (var i = 0; f && i < 300; i++, f = f.return) {
          if (f.tag !== 0 && f.tag !== 1) continue;
          for (var h = f.memoizedState; h; h = h.next) {
            var ref = h.memoizedState && typeof h.memoizedState === "object" && "current" in h.memoizedState ? h.memoizedState.current : null;
            if (!ref || typeof ref !== "object") continue;
            var t = ref.core && typeof ref.core === "object" ? ref.core : ref;
            if (["setQuality", "setAutoQualityMode", "getLiveLatency", "getBufferDuration", "setPlaybackRate", "getState", "play", "pause", "isPaused", "setVolume", "getVolume", "setMuted", "isMuted"].every(function (n) { return typeof t[n] === "function"; })) return t;
          }
        }
        return null;
      }
      function decide() {
        var on = cfg.kick !== false && !other;
        if (on && !running) start();
        else if (!on && running) stop();
      }

      var emitter = null, canRewind = false;
      var info = null, rec = null, recAt = 0, infoTimer = null;
      var rewound = false, livePath = null, held = [], pending = null, rewindRate = 1;
      // Paused while live: where in the broadcast (seconds from its start, as the recording
      // counts) and since when, so play carries on from there in the recording.
      var livePause = null;
      // Playing on from a pause: the recording catches up by itself, at Glorp's catch-up speed,
      // until the Catch up button picks a speed. A seek on the timeline plays at 1×.
      var autoCatch = false;
      // The last frame, held over the switch from the recording to live until live plays.
      var hold = null;
      var liveRate = 1, extra = 0, buffering = false;
      var VOLUME_KEY = "glorp-kick-volume", QUALITY_KEY = "glorp-kick-quality";
      var chapters = [], chapterTimer = null, chapterNow = null;
      // Destiny's stream: the LWOD chapters written so far in the Last Week on Destiny sheet, through DGG DVR (it reads the sheet
      // every 5 minutes while he's live), asked every 2 minutes.
      function loadChapters() {
        clearTimeout(chapterTimer);
        if (slug !== "destiny") return;
        fetch("https://dgg-dvr-stremio.strawwaffle.dev/now.json", { cache: "no-store", credentials: "omit" }).then(function (r) {
          return r.ok ? r.json() : null;
        }).then(function (j) { if (j) chapterNow = j; placeChapters(); }, function () { /* again in 2 minutes */ }).then(function () {
          if (running) chapterTimer = setTimeout(loadChapters, 120000);
        });
      }
      function placeChapters() {
        var start = rec ? rec.start / 1000 : info && info.startedAt ? info.startedAt / 1000 : NaN;
        chapters = liveChapters(chapterNow, start);
        if (ui) ui.render();
      }
      function start() {
        running = true;
        emitter = core.emitter && core.emitter.emitter;
        canRewind = ["load", "seekTo", "getPosition", "getDuration", "getPath", "addEventListener", "removeEventListener"].every(function (n) { return typeof core[n] === "function"; }) &&
          !!emitter && ["rawListeners", "on", "removeListener"].every(function (n) { return typeof emitter[n] === "function"; });
        // The volume last set here; whether it starts muted stays the page's (bigscreen asks).
        var v = Number(stored(VOLUME_KEY));
        if (stored(VOLUME_KEY) != null && v >= 0 && v <= 1) core.setVolume(v);
        ui = shell({
          native: "main .z-controls,main div.absolute.top-0.right-0.left-0{display:none!important}",
          paused: function () { return core.isPaused(); },
          toggle: function () { if (core.isPaused()) resume(); else pauseHere(); },
          volume: function () { return core.getVolume(); },
          setVolume: function (x) { core.setVolume(x); store(VOLUME_KEY, String(x)); },
          muted: function () { return core.isMuted(); },
          setMuted: function (m) { core.setMuted(m); },
          info: function () { return info; },
          timeline: function () {
            if (!rec || !canRewind) return null;
            var end = timelineEnd();
            return end > 5 ? { end: end, position: livePause && !rewound ? Math.min(livePause.at, end) : position(), rewound: rewound || !!livePause } : null;
          },
          seek: seek,
          chapters: function () { return chapters; },
          status: function () {
            var end = timelineEnd(), pos = position();
            if (livePause && !rewound) {
              var back = rec ? (Date.now() - rec.start) / 1000 - livePause.at : (Date.now() - livePause.since) / 1000;
              return { live: false, text: "Paused  ·  " + clockText(back) + " behind live", chip: "Paused · −" + clockText(back) };
            }
            if (rewound) return { live: false, text: clockText(pos) + " / " + clockText(end) + "  ·  " + clockText(end - pos) + " behind", chip: "−" + clockText(end - pos) + (rewindRate > 1 ? " · " + rewindRate + "×" : "") };
            var lat = core.getLiveLatency();
            return { live: true, text: "Live" + (isFinite(lat) && lat > 0 ? "  ·  " + lat.toFixed(1) + " s behind" : "") + (liveRate > 1 ? "  ·  catching up" : ""), chip: liveRate > 1 ? "Catching up " + liveRate + "×" : "" };
          },
          live: function () { return rewound || !!livePause; },
          goLive: goLive,
          speed: function () {
            if (rewound && autoCatch && rewindRate > 1) return { label: rewindRate + "×", title: "Catching up with live after the pause, at up to " + cfg.catchUp + "×; click for a speed of your own", on: true };
            if (rewound) return { label: rewindRate > 1 ? rewindRate + "×" : "Catch up", title: rewindRate > 1 ? "Playing at " + rewindRate + "× until it reaches live" : "Play faster until it reaches live", on: rewindRate > 1 };
            return liveRate > 1 ? { label: liveRate + "×", title: "Catching up with live", on: true } : speedIdle();
          },
          speedMenu: function () {
            return speedSections(rewound ? { rate: autoCatch ? 1 : rewindRate, pick: function (v) { autoCatch = false; rewindRate = v; core.setPlaybackRate(v); } } : null);
          },
          menu: function () {
            var list = qualities(), cur = core.getQuality(), want = stored(QUALITY_KEY) || "auto";
            var sections = [];
            if (list.length) sections.push({ title: "Quality", value: want, pick: pickQuality,
              options: [["auto", "Auto" + (core.isAutoQualityMode() && cur ? " (" + cur.name + ")" : "")], ["best", "Best (" + list[0].name + ")"]].concat(list.map(function (q) { return [q.name, q.name]; })) });
            return sections;
          },
          tools: function () {
            return [{ id: "shot", icon: "shot", label: "Screenshot", shown: function () { return true; }, run: screenshot },
              { id: "clip", icon: "clip", label: "Clip", shown: function () { return !!rec && canRewind; }, run: startClip }];
          },
          panelKey: function (k) {
            if (!clip) return false;
            if (k === "i") { markClip("in"); return true; }
            if (k === "o") { markClip("out"); return true; }
            if (k === "escape") { closeClip(); return true; }
            return false;
          },
          // Kick keeps a frame of the recording a minute (thumb<N>.jpg beside its playlist
          // while live; DGG DVR reads the sheets it makes of them later).
          frameAt: function (t) {
            if (!rec || !/\/media\/hls\//.test(rec.source)) return null;
            var n = Math.min(Math.floor(t / 60), Math.floor(timelineEnd() / 60) - 1);
            return n >= 0 ? rec.source.replace(/\/media\/hls\/.*$/, "/media/thumbnails/thumb" + n + ".jpg") : null;
          },
          // LWOD chapters from DGG DVR, in order; a pick goes there.
          chapterMenu: function () {
            if (!chapters.length || !rec || !canRewind) return null;
            var end = timelineEnd(), at = livePause && !rewound ? livePause.at : position(), here = -1, opts = [];
            chapters.forEach(function (c, i) {
              if (c.at >= end) return;
              if (c.at <= at + 0.5) here = i;
              opts.push(["c" + i, c.label, c.color, clockText(c.at)]);
            });
            return opts.length ? { title: "LWOD chapters (from the Last Week on Destiny sheet, still being written)", value: "c" + here, options: opts,
              pick: function (v) { var c = chapters[Number(v.slice(1))]; if (c) seek(c.at); } } : null;
          },
        });
        refresh();
        loadChapters();
        timer = setInterval(tick, 500);
        tick();
      }
      function stop() {
        running = false;
        dropHold();
        clearTimeout(chapterTimer);
        clearTimeout(clipTimer);
        clip = null;
        clipUi = null;
        if (rewound) goLive();
        clearInterval(timer);
        clearTimeout(infoTimer);
        if (liveRate !== 1) { liveRate = 1; try { core.setPlaybackRate(1); } catch (e) { /* gone */ } }
        if (ui) ui.destroy();
        ui = null;
      }

      // The channel's broadcast (title, viewers, start) every minute, and its recording as
      // Kick's own site asks for it: the broadcast names its vod_id, and the playback API
      // answers with its "dvr" playlist. Asked again for a new broadcast, or after 15 minutes.
      function refresh() {
        clearTimeout(infoTimer);
        fetch("https://kick.com/api/v2/channels/" + encodeURIComponent(slug) + "/info", { cache: "no-store" }).then(function (r) {
          return r.ok ? r.json() : null;
        }).then(function (j) {
          if (!running || !j) return;
          var ls = j.livestream;
          info = {
            channel: (j.user && j.user.username) || slug,
            title: ls && ls.session_title || "",
            viewers: ls && typeof ls.viewer_count === "number" ? ls.viewer_count : null,
            startedAt: ls ? parseKickTime(ls.start_time) || null : null,
          };
          if (!canRewind || !ls || !ls.vod_id || rewound) return;
          if (rec && rec.id === ls.id && Date.now() - recAt < 15 * 60000) return;
          return fetch("https://web.kick.com/api/v1/stream/" + encodeURIComponent(ls.vod_id) + "/playback", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ video_player: { player: {} }, video_session: {}, user_session: {} }),
          }).then(function (r) { return r.ok ? r.json() : null; }).then(function (pb) {
            var dvr = pb && pb.playback_url && pb.playback_url.dvr, startedAt = parseKickTime(ls.start_time);
            if (dvr && isFinite(startedAt) && !rewound) { rec = { source: dvr, start: startedAt, id: ls.id }; recAt = Date.now(); }
          });
        }).catch(function () { /* again in a minute */ }).then(function () {
          if (!running) return;
          infoTimer = setTimeout(refresh, 60000);
          if (chapterNow) placeChapters();
          if (ui) ui.render();
        });
      }
      // A recording reports a huge length while it isn't known yet.
      function recDuration() {
        var d = core.getDuration();
        return typeof d === "number" && isFinite(d) && d > 0 && d < Math.pow(2, 30) ? d : null;
      }
      // The recording ends about 10 s short of the time since the broadcast started.
      function timelineEnd() {
        var d = rewound ? recDuration() : null;
        return d != null ? d : rec ? Math.max(0, (Date.now() - rec.start) / 1000 - 10) : 0;
      }
      function position() {
        var end = timelineEnd();
        return rewound ? Math.min(core.getPosition(), end) : end;
      }
      // Kick takes the recording's end as the channel going offline, so its Ended listeners
      // wait while the recording plays.
      function holdEnded() {
        emitter.rawListeners("Ended").forEach(function (l) {
          if (l === goLive) return;
          emitter.removeListener("Ended", l);
          if (held.indexOf(l) < 0) held.push(l);
        });
      }
      function recError() { goLive(); }
      // Pausing while live keeps the spot (Kick's player would go back to live on play);
      // play then goes on from it in the recording. The recording trails live by about
      // 10 s, so after a shorter pause it goes on from live instead.
      function pauseHere() {
        if (!rewound && rec && canRewind) {
          var lat = core.getLiveLatency();
          livePause = { at: Math.max(0, (Date.now() - rec.start) / 1000 - (isFinite(lat) && lat > 0 ? lat : 0)), since: Date.now() };
        }
        core.pause();
      }
      function resume() {
        var lp = livePause;
        livePause = null;
        if (lp && !rewound && lp.at < timelineEnd() - 2) { seek(lp.at); autoCatch = true; }
        else core.play();
      }
      function seek(t) {
        livePause = null;
        autoCatch = false;
        if (!rec || !canRewind) return;
        var d = rewound ? recDuration() : null, end = timelineEnd(), last = d != null ? d : end;
        t = Math.max(0.1, Math.min(t, last));
        if (!isFinite(t)) return;
        // To the end is back to live.
        if (t >= last - 2) { if (rewound) goLive(); return; }
        if (!rewound) {
          livePath = core.getPath();
          holdEnded();
          emitter.on("Ended", goLive);
          core.addEventListener("PlayerError", recError);
          rewound = true;
          liveRate = 1;
          core.setPlaybackRate(1);
          core.load(rec.source);
          d = null;
        }
        // Picked before the recording's length was known: checked again once it is.
        pending = d == null ? t : null;
        core.seekTo(t);
        core.play();
      }
      // Back to live: the live playlist again in the same player, no reload (the page is
      // loaded again only if that fails).
      function goLive() {
        if (livePause && !rewound) { livePause = null; core.play(); return; }
        if (!rewound) return;
        holdFrame();
        rewound = false;
        autoCatch = false;
        pending = null;
        rewindRate = 1;
        try { core.setPlaybackRate(1); } catch (e) { /* as below */ }
        emitter.removeListener("Ended", goLive);
        core.removeEventListener("PlayerError", recError);
        var now = emitter.rawListeners("Ended");
        held.forEach(function (l) { if (now.indexOf(l) < 0) emitter.on("Ended", l); });
        held = [];
        var path = livePath;
        livePath = null;
        if (!path) { location.reload(); return; }
        var failed = function () { location.reload(); };
        core.addEventListener("PlayerError", failed);
        setTimeout(function () { core.removeEventListener("PlayerError", failed); }, 15000);
        core.load(path);
        core.play();
        refresh();
      }

      // The picture as it was, over the player while it loads live (a moment of black or a
      // spinner otherwise), until live plays or 8 s pass.
      function holdFrame() {
        dropHold();
        var v = document.querySelector("video");
        if (!v || !v.videoWidth) return;
        try {
          var c = document.createElement("canvas");
          c.width = v.videoWidth; c.height = v.videoHeight;
          c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
          var r = v.getBoundingClientRect();
          c.style.cssText = "position:fixed;left:" + r.left + "px;top:" + r.top + "px;width:" + r.width + "px;height:" + r.height + "px;object-fit:contain;background:#000;z-index:2147482999;pointer-events:none";
          document.body.appendChild(c);
          hold = { canvas: c, at: Date.now(), from: null };
        } catch (e) { hold = null; }
      }
      function dropHold() {
        if (hold && hold.canvas.parentNode) hold.canvas.remove();
        hold = null;
      }

      // ---- Screenshots and clips. Kick's pieces on stream.kick.com may be read by any site, and
      // its player's picture by the page. A screenshot is the picture as it plays. A clip: Clip
      // pauses (live: where it was, as a pause does), marks the 30 s before, and opens a strip
      // of the minutes around it with IN and OUT to drag (or I and O at the playing moment);
      // Preview plays the part from the recording. Make clip fetches just the pieces of the
      // recording that cover it and Mediabunny (pinned, as the userscript's video editing loads
      // it) copies them into an MP4, never encoded again. Close carries on from the pause, and
      // Catch up gets back to live. The newest ~10 s aren't in the recording yet: a clip marked
      // up to the pause waits (up to a minute) until they are.
      var MEDIABUNNY = ["https://cdn.jsdelivr.net/npm/mediabunny@1.66.0/dist/bundles/mediabunny.min.cjs", "515308bfb924787acc9247f3f9da759ec78cce93b67a5037ed08f9ae46849ea1"];
      var CLIP_MAX = 600, CLIP_QUALITY_KEY = "glorp-kick-clip-quality", mbCode = null;
      var clip = null, clipTimer = null, clipUi = null;
      function sizeText(n) { return n < 1048576 ? Math.max(1, Math.round(n / 1024)) + " KB" : (n / 1048576).toFixed(1) + " MB"; }
      function day() { var d = new Date(), two = function (n) { return (n < 10 ? "0" : "") + n; }; return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()); }
      function nameAt(t) { return "kick-" + slug + "-" + day() + "-" + clockText(t).replace(/:/g, "."); }
      function playingAt() { return livePause && !rewound ? livePause.at : position(); }

      // Save; Copy (a picture: the player's frame may not write the clipboard on bigscreen, so
      // bigscreen's page does it, asked from here, within the same click); Upload..., which opens
      // Glorp's upload on bigscreen with it: there the host is picked and the upload confirmed,
      // and the link goes into the message box to send or not. Nothing is sent from here.
      var UPLOAD_NOTE = "Upload\u2026 opens Glorp's upload on bigscreen: nothing is sent until you confirm there, and the link goes into your message box for you to send.";
      function fileActions(blob, name) {
        var url = URL.createObjectURL(blob), says = make("span", { "class": "gp-says" });
        var framed = window.top !== window, picture = /^image\//.test(blob.type);
        function tellUser(ok, text) { says.textContent = text; says.classList.toggle("gp-bad", !ok); }
        var save = make("button", { type: "button", title: "Download it as " + name }, "Save");
        save.addEventListener("click", function () {
          var a = make("a", { href: url, download: name });
          document.body.appendChild(a); a.click(); a.remove();
          tellUser(true, "Saved as " + name);
        });
        var copy = make("button", { type: "button", title: "Copy the picture, to paste anywhere" }, "Copy");
        copy.hidden = !picture;
        copy.addEventListener("click", function () {
          tellUser(true, "Copying\u2026");
          var done = function (ok, why) { tellUser(ok, ok ? "Copied: paste it anywhere." : why); };
          if (!framed) {
            navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]).then(function () { done(true); }, function (e) { done(false, "Couldn't copy: " + ((e && e.message) || e)); });
            return;
          }
          sendToChat(blob, name, "copy", done);
        });
        var post = make("button", { type: "button", "class": "gp-go", title: UPLOAD_NOTE }, "Upload\u2026");
        post.hidden = !framed;
        post.addEventListener("click", function () {
          tellUser(true, "Opening Glorp's upload\u2026");
          sendToChat(blob, name, "upload", function (ok, why) { tellUser(ok, ok ? "Glorp's upload is open on bigscreen: pick where it goes and confirm there; the link then goes into your message box." : why); });
        });
        if (framed) tellUser(true, UPLOAD_NOTE);
        var box = make("div", { "class": "gp-buttons" });
        box.append(save, copy, post, says);
        box.release = function () { URL.revokeObjectURL(url); };
        return box;
      }
      // To Glorp's chat on bigscreen's page, by postMessage: [intent] "upload" or "copy".
      function sendToChat(blob, name, intent, done) {
        var settled = false, timer = null;
        function onAck(e) {
          // The answer comes from chat's frame (it sends it), not bigscreen's page: told by the site.
          if ((e.origin !== "https://www.destiny.gg" && e.origin !== "https://www.omniliberal.dev") || !e.data || e.data.glorpFileAck !== 1) return;
          settled = true;
          clearTimeout(timer);
          window.removeEventListener("message", onAck);
          done(!!e.data.ok, String(e.data.why || "Glorp's chat didn't take it."));
        }
        window.addEventListener("message", onAck);
        timer = setTimeout(function () {
          if (settled) return;
          window.removeEventListener("message", onAck);
          done(false, "No Glorp chat on this page: this works on destiny.gg's bigscreen with the Glorp userscript. Save it instead.");
        }, 4000);
        blob.arrayBuffer().then(function (bytes) {
          ["https://www.destiny.gg", "https://www.omniliberal.dev"].forEach(function (origin) {
            try { window.top.postMessage({ glorpFile: 1, intent: intent, name: name, type: blob.type, bytes: bytes }, origin); } catch (e) { /* not that site */ }
          });
        });
      }

      function screenshot() {
        var v = document.querySelector("video");
        if (!v || !v.videoWidth) { ui.say("No picture yet"); return; }
        var c = document.createElement("canvas");
        c.width = v.videoWidth; c.height = v.videoHeight;
        try { c.getContext("2d").drawImage(v, 0, 0); } catch (e) { ui.say("Kick's player won't give its picture"); return; }
        var name = nameAt(rec ? playingAt() : 0) + ".png";
        c.toBlob(function (blob) {
          if (!blob) { ui.say("Screenshot failed"); return; }
          ui.say("Screenshot");
          // The clip maker has the panel: the screenshot goes where its clip would.
          if (clip) { if (clip.result) clip.result.release(); clip.result = fileActions(blob, name); clipSay("Screenshot ready (" + c.width + "×" + c.height + ")."); return; }
          var box = make("div"), head = make("div", { "class": "gp-head" }), file = make("div", { "class": "gp-file" }), pic = make("img", { "class": "gp-file-pic", alt: "" });
          var actions = fileActions(blob, name), text = make("div", { "class": "gp-file-text" }), close = make("button", { type: "button" }, "Close");
          pic.src = URL.createObjectURL(blob);
          text.append(make("b", {}, "Screenshot"), make("span", {}, c.width + "×" + c.height + " (the quality playing) · " + sizeText(blob.size)), actions);
          close.addEventListener("click", function () { actions.release(); URL.revokeObjectURL(pic.src); ui.panel(null); });
          actions.appendChild(close);
          file.append(pic, text);
          head.appendChild(file);
          box.appendChild(head);
          ui.panel(box);
        }, "image/png");
      }

      function startClip() {
        if (clip || !rec || !canRewind) return;
        if (!core.isPaused()) pauseHere();
        var at = playingAt();
        clip = { p: at, inT: Math.max(0, at - 30), outT: at, variants: [], quality: stored(CLIP_QUALITY_KEY) || "720p60", pieces: null, end: 0,
          waitUntil: Date.now() + 60000, waiting: false, previewing: false, busy: false, says: "Reading Kick's recording…", bad: false, result: null, win: null };
        buildClip();
        loadClipList();
      }
      function clipSay(text, bad) { if (!clip) return; clip.says = text; clip.bad = !!bad; drawClip(); }
      function loadClipList() {
        fetch(rec.source, { cache: "no-store" }).then(function (r) {
          if (!r.ok) throw new Error("Kick didn't give the recording (" + r.status + ")");
          return r.text();
        }).then(function (text) {
          if (!clip) return;
          clip.variants = hlsVariants(text, rec.source);
          if (!clip.variants.length) throw new Error("No qualities in Kick's recording");
          return loadClipPieces();
        }).catch(function (e) { clipSay(String(e.message || e), true); });
      }
      function clipVariant() {
        var v = clip.variants.filter(function (x) { return x.name === clip.quality; })[0];
        return v || clip.variants.filter(function (x) { return x.height && x.height <= 720; })[0] || clip.variants[clip.variants.length - 1];
      }
      function loadClipPieces() {
        clearTimeout(clipTimer);
        var v = clipVariant();
        return fetch(v.url, { cache: "no-store" }).then(function (r) {
          if (!r.ok) throw new Error("Kick didn't give the " + v.name + " pieces (" + r.status + ")");
          return r.text();
        }).then(function (text) {
          if (!clip) return;
          clip.pieces = hlsPieces(text, v.url);
          var last = clip.pieces[clip.pieces.length - 1];
          clip.end = last ? last.start + last.dur : 0;
          // The recording hasn't reached the pause yet: asked again every 4 s, for up to a minute.
          clip.waiting = clip.end < clip.p - 0.5 && Date.now() < clip.waitUntil;
          if (clip.waiting) clipTimer = setTimeout(function () { loadClipPieces().catch(function (e) { clipSay(String(e.message || e), true); }); }, 4000);
          if (!clip.waiting && clip.outT > clip.end) { clip.outT = clip.end; clip.inT = Math.min(clip.inT, Math.max(0, clip.end - 1)); }
          clipSay(clip.waiting ? "Waiting for Kick's recording to reach the pause (" + Math.ceil(clip.p - clip.end) + " s to go)…" : "Drag IN and OUT, or press I and O at the moment playing.");
        });
      }
      function markClip(which) {
        if (!clip || clip.busy) return;
        var t = Math.round((rewound ? core.getPosition() : playingAt()) * 2) / 2;
        if (which === "in") { clip.inT = Math.max(0, t); if (clip.outT - clip.inT < 1 || clip.outT - clip.inT > CLIP_MAX) clip.outT = Math.min(clipLast(), clip.inT + 30); }
        else { clip.outT = Math.min(clipLast(), t); if (clip.outT - clip.inT < 1 || clip.outT - clip.inT > CLIP_MAX) clip.inT = Math.max(0, clip.outT - 30); }
        clip.result = null;
        clip.win = null;
        drawClip();
      }
      // The furthest OUT can go: the recording's end, or the pause while waiting for it.
      function clipLast() { return Math.max(clip.end, clip.waiting ? clip.p : 0) || clip.p; }
      function previewClip() {
        if (!clip || clip.busy) return;
        clip.previewing = true;
        seek(clip.inT);
        drawClip();
      }
      function closeClip() {
        if (!clip) return;
        clearTimeout(clipTimer);
        if (clip.result) clip.result.release();
        var at = clip.p;
        clip = null;
        clipUi = null;
        ui.panel(null);
        // Back to where it was paused, playing; Catch up (or Live) gets back to live.
        if (at < timelineEnd() - 2) seek(at);
        else if (rewound) goLive();
        else { livePause = null; core.play(); }
      }
      function mediabunny() {
        if (!mbCode) {
          mbCode = fetch(MEDIABUNNY[0]).then(function (r) {
            if (!r.ok) throw new Error("the video tools didn't download");
            return r.arrayBuffer();
          }).then(function (buf) {
            return crypto.subtle.digest("SHA-256", buf).then(function (h) {
              var hex = Array.prototype.map.call(new Uint8Array(h), function (b) { return (b < 16 ? "0" : "") + b.toString(16); }).join("");
              if (hex !== MEDIABUNNY[1]) throw new Error("the video tools didn't match their checksum");
              return new TextDecoder().decode(buf);
            });
          }).catch(function (e) { mbCode = null; throw e; });
        }
        return mbCode;
      }
      // The worker's part, after Mediabunny's own code in a blob: worker (DGG DVR's clip worker).
      function clipWorker() {
        var M = self.Mediabunny;
        self.onmessage = function (e) {
          var m = e.data;
          (async function () {
            var input = new M.Input({ source: new M.BlobSource(m.file), formats: M.ALL_FORMATS });
            var v = await input.getPrimaryVideoTrack();
            if (!v) throw new Error("no picture in it");
            var first = await v.getFirstTimestamp();
            var output = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: "in-memory" }), target: new M.BufferTarget() });
            var video = {};
            if (m.encode) {
              var codec = await M.getFirstEncodableVideoCodec(["avc", "vp9", "av1"], { width: v.displayWidth, height: v.displayHeight, quality: M.QUALITY_HIGH });
              if (!codec) throw new Error("this browser can't encode video");
              video = { codec: codec, quality: M.QUALITY_HIGH, forceTranscode: true };
            }
            var opts = { input: input, output: output, tracks: "primary", trim: { start: first + m.start, end: first + m.end }, video: video };
            // Copy: keep the key frame before IN and what follows; the edit list hides them.
            if (!m.encode) opts.copy = { mode: "forced", boundaryPolicy: "expand" };
            var c = await M.Conversion.init(opts);
            if (!c.isValid || c.discardedTracks.length) throw new Error(m.encode ? "this browser can't convert it" : "COPY");
            c.onProgress = function (p) { self.postMessage({ progress: p }); };
            await c.execute();
            var bytes = output.target.buffer;
            self.postMessage({ bytes: bytes }, [bytes]);
          })().catch(function (err) { self.postMessage({ error: String((err && err.message) || err) }); });
        };
      }
      function cutClip(file, start, end, encode, progress) {
        return mediabunny().then(function (code) {
          var url = URL.createObjectURL(new Blob([code, "\n;(", String(clipWorker), ")();"], { type: "text/javascript" }));
          var w = new Worker(url);
          return new Promise(function (ok, fail) {
            w.onerror = function (e) { if (e.preventDefault) e.preventDefault(); fail(new Error("the video tools stopped" + (e.message ? ": " + e.message : ""))); };
            w.onmessage = function (e) {
              var r = e.data;
              if (typeof r.progress === "number") progress(r.progress);
              else if (r.error) fail(new Error(r.error));
              else ok(r.bytes);
            };
            w.postMessage({ file: file, start: start, end: end, encode: encode });
          }).then(function (b) { w.terminate(); URL.revokeObjectURL(url); return b; }, function (e) { w.terminate(); URL.revokeObjectURL(url); throw e; });
        });
      }
      function makeClip() {
        if (!clip || clip.busy || !clip.pieces || clip.waiting) return;
        var inT = clip.inT, outT = Math.min(clip.outT, clip.end), want = clipRequests(clip.pieces, inT, outT);
        if (outT - inT < 1 || !want) { clipSay("Mark at least a second of the recording.", true); return; }
        var c = clip, total = want.requests.reduce(function (a, r) { return a + (r.len || 0); }, 0), got = 0, blobs = [];
        if (clip.result) { clip.result.release(); clip.result = null; }
        c.busy = true;
        clipSay("Fetching the pieces…");
        var chain = Promise.resolve();
        want.requests.forEach(function (r) {
          chain = chain.then(function () {
            if (clip !== c) throw new Error("closed");
            var headers = r.off != null ? { Range: "bytes=" + r.off + "-" + (r.off + r.len - 1) } : {};
            return fetch(r.url, { headers: headers }).then(function (res) {
              if (!res.ok) throw new Error("Kick didn't give a piece (" + res.status + ")");
              return res.blob().then(function (b) {
                // A whole file back for a range (no 206): just the range of it.
                if (r.off != null && res.status === 200) b = b.slice(r.off, r.off + r.len);
                blobs.push(b);
                got += b.size;
                if (clip === c) clipSay("Fetching the pieces: " + (total ? Math.round(got / total * 100) + " %" : sizeText(got)));
              });
            });
          });
        });
        chain.then(function () {
          var file = new Blob(blobs, { type: "video/mp2t" });
          var progress = function (p) { if (clip === c) clipSay("Making the clip: " + Math.round(p * 100) + " %"); };
          return cutClip(file, inT - want.first, outT - want.first, false, progress).catch(function (e) {
            if (String(e.message) !== "COPY") throw e;
            return cutClip(file, inT - want.first, outT - want.first, true, progress);
          });
        }).then(function (bytes) {
          if (clip !== c) return;
          c.busy = false;
          var blob = new Blob([bytes], { type: "video/mp4" }), len = Math.round(outT - inT);
          var name = nameAt(inT) + "-" + len + "s.mp4";
          c.result = fileActions(blob, name);
          clipSay("Clip ready: " + clipVariant().name + ", " + len + " s, " + sizeText(blob.size) + ".");
        }).catch(function (e) {
          if (clip !== c) return;
          c.busy = false;
          if (String(e.message) !== "closed") clipSay("Couldn't make the clip: " + String(e.message || e), true);
        });
      }

      // The clip maker's panel: a strip of the minutes around the marks.
      function buildClip() {
        var box = make("div"), head = make("div", { "class": "gp-head" }), title = make("b", {}, "Clip"), marks = make("span"), quality = make("select", { "aria-label": "Clip quality" });
        var says = make("span", { "class": "gp-says" }), strip = make("div", { "class": "gp-cstrip" }), win = make("div", { "class": "gp-cwin" });
        var hin = make("div", { "class": "gp-chandle", title: "IN (I)" }), hout = make("div", { "class": "gp-chandle", title: "OUT (O)" }), now = make("div", { "class": "gp-cnow" }), paused = make("div", { "class": "gp-cpause", title: "Where you paused" });
        var ends = make("div", { "class": "gp-cends" }), from = make("span"), to = make("span");
        var buttons = make("div", { "class": "gp-buttons" });
        var setIn = make("button", { type: "button", title: "IN at the moment playing (I)" }, "IN here"), setOut = make("button", { type: "button", title: "OUT at the moment playing (O)" }, "OUT here");
        var preview = make("button", { type: "button" }, "Preview"), go = make("button", { type: "button", "class": "gp-go" }, "Make clip"), close = make("button", { type: "button", title: "Back to where you paused (Esc)" }, "Close");
        var result = make("div");
        quality.addEventListener("change", function () {
          clip.quality = quality.value;
          store(CLIP_QUALITY_KEY, quality.value);
          clip.result = null;
          clipSay("Reading Kick's recording…");
          loadClipPieces().catch(function (e) { clipSay(String(e.message || e), true); });
        });
        setIn.addEventListener("click", function () { markClip("in"); });
        setOut.addEventListener("click", function () { markClip("out"); });
        preview.addEventListener("click", previewClip);
        go.addEventListener("click", makeClip);
        close.addEventListener("click", closeClip);
        head.append(title, marks, quality, says);
        strip.append(win, hin, hout, now, paused);
        ends.append(from, to);
        buttons.append(setIn, setOut, preview, go, close);
        box.append(head, strip, ends, buttons, result);
        // Dragging: a handle moves its mark, the marked part moves both, elsewhere the nearer mark goes there.
        var drag = null;
        function timeAt(e) {
          var r = strip.getBoundingClientRect(), w = clip.win;
          return w[0] + Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (w[1] - w[0]);
        }
        strip.addEventListener("pointerdown", function (e) {
          if (!clip || clip.busy || e.button !== 0) return;
          var t = timeAt(e);
          drag = e.target === hin ? { what: "in" } : e.target === hout ? { what: "out" } : e.target === win ? { what: "both", from: t, inT: clip.inT, outT: clip.outT } :
            { what: Math.abs(t - clip.inT) < Math.abs(t - clip.outT) ? "in" : "out" };
          strip.setPointerCapture(e.pointerId);
          move(e);
        });
        function move(e) {
          if (!drag || !clip) return;
          var t = Math.round(timeAt(e) * 2) / 2, last = clipLast();
          if (drag.what === "in") clip.inT = Math.max(0, Math.min(t, clip.outT - 1, last - 1));
          else if (drag.what === "out") clip.outT = Math.min(last, Math.max(t, clip.inT + 1));
          else {
            var d = Math.round((t - drag.from) * 2) / 2, len = drag.outT - drag.inT;
            clip.inT = Math.max(0, Math.min(drag.inT + d, last - len));
            clip.outT = clip.inT + len;
          }
          if (clip.outT - clip.inT > CLIP_MAX) { if (drag.what === "in") clip.outT = clip.inT + CLIP_MAX; else clip.inT = clip.outT - CLIP_MAX; }
          clip.result = null;
          drawClip();
        }
        strip.addEventListener("pointermove", move);
        strip.addEventListener("pointerup", function () { drag = null; clip && (clip.win = null); drawClip(); });
        strip.addEventListener("pointercancel", function () { drag = null; });
        clipUi = { box: box, marks: marks, quality: quality, says: says, win: win, hin: hin, hout: hout, now: now, paused: paused, from: from, to: to,
          setIn: setIn, setOut: setOut, preview: preview, go: go, result: result, dragging: function () { return !!drag; } };
        ui.panel(box);
        drawClip();
      }
      function drawClip() {
        if (!clip || !clipUi) return;
        var u = clipUi, last = clipLast();
        // The strip: three minutes, from a little before IN to a little after OUT or the pause,
        // kept still while a mark is dragged.
        if (!clip.win || !u.dragging()) {
          var w1 = Math.min(last, Math.max(clip.outT, clip.p) + 20), w0 = Math.max(0, Math.min(clip.inT - 20, w1 - 180));
          if (!clip.win || clip.inT < clip.win[0] || clip.outT > clip.win[1] || !u.dragging()) clip.win = [w0, Math.max(w1, w0 + 10)];
        }
        var w = clip.win, span = w[1] - w[0], pct = function (t) { return Math.max(0, Math.min(100, (t - w[0]) / span * 100)) + "%"; };
        u.win.style.left = pct(clip.inT);
        u.win.style.width = Math.max(0, (Math.min(clip.outT, w[1]) - Math.max(clip.inT, w[0])) / span * 100) + "%";
        u.hin.style.left = pct(clip.inT);
        u.hout.style.left = pct(clip.outT);
        u.paused.style.left = pct(clip.p);
        var playing = rewound ? core.getPosition() : playingAt();
        u.now.hidden = !(playing >= w[0] && playing <= w[1]);
        u.now.style.left = pct(playing);
        u.from.textContent = clockText(w[0]);
        u.to.textContent = clockText(w[1]);
        u.marks.textContent = clockText(clip.inT) + " → " + clockText(clip.outT) + "  ·  " + Math.round(clip.outT - clip.inT) + " s";
        var names = clip.variants.map(function (v) { return v.name; }).join("|");
        if (u.quality.dataset.names !== names) {
          u.quality.dataset.names = names;
          u.quality.textContent = "";
          clip.variants.forEach(function (v) { u.quality.appendChild(make("option", { value: v.name }, v.name)); });
        }
        if (clip.variants.length) u.quality.value = clipVariant().name;
        u.quality.hidden = !clip.variants.length;
        u.says.textContent = clip.says;
        u.says.classList.toggle("gp-bad", clip.bad);
        u.setIn.disabled = u.setOut.disabled = u.preview.disabled = clip.busy;
        u.go.disabled = clip.busy || !clip.pieces || clip.waiting;
        if (clip.result && clip.result.parentNode !== u.result) { u.result.textContent = ""; u.result.appendChild(clip.result); }
        if (!clip.result) u.result.textContent = "";
      }

      function qualities() { try { return (core.getQualities() || []).slice().sort(function (a, b) { return b.bitrate - a.bitrate; }); } catch (e) { return []; } }
      function pickQuality(name) {
        store(QUALITY_KEY, name === "auto" ? null : name);
        applyQuality(true);
      }
      // Kick's player drops back to automatic now and then; the picked one is set again.
      function applyQuality(now) {
        var want = stored(QUALITY_KEY);
        if (!want) { if (now && !core.isAutoQualityMode()) core.setAutoQualityMode(true); return; }
        var list = qualities(), q = want === "best" ? list[0] : list.filter(function (x) { return x.name === want; })[0];
        if (!q) return;
        var cur = core.getQuality();
        if (!now && !core.isAutoQualityMode() && cur && cur.name === q.name) return;
        core.setAutoQualityMode(false);
        core.setQuality(q);
      }

      function tick() {
        if (!running) return;
        // Kickstiny installed after all (it can start late): it has the player.
        if (kickstiny()) { other = "kickstiny"; tell(other); stop(); return; }
        // The player's video gone (the stream ended: Kick shows its offline page): Glorp steps
        // down and looks for a player again, for when the channel is back.
        var v = document.querySelector("video");
        if (!v || (typeof core.getHTMLVideoElement === "function" && core.getHTMLVideoElement() !== v)) {
          rewound = false; livePause = null; held = []; rec = null; info = null; chapters = [];
          stop();
          core = null;
          changed = function () {};
          setTimeout(find, 3000);
          return;
        }
        var state = core.getState();
        if (hold) {
          var p = core.getPosition();
          if (rewound || Date.now() - hold.at > 8000) dropHold();
          else if (state === "Playing") { if (hold.from == null) hold.from = p; else if (p > hold.from + 0.2) dropHold(); }
        }
        // Played by something else (Kick's player itself): live it is.
        if (livePause && !rewound && !core.isPaused()) livePause = null;
        if (rewound) {
          holdEnded();
          var d = recDuration();
          if (pending != null && d != null) {
            var t = pending;
            pending = null;
            // The estimate ran past the recording: step back from its end.
            if (t >= d - 2) core.seekTo(Math.max(0.1, d - 5));
          }
          // After a pause: faster the further behind the recording's end, easing off near it.
          if (autoCatch && state === "Playing" && d != null) rewindRate = catchUpRate(d - core.getPosition(), 2, core.getBufferDuration(), cfg.catchUp, rewindRate);
          if (state === "Playing" && core.getPlaybackRate() !== rewindRate) core.setPlaybackRate(rewindRate);
          // Caught up with the end of the recording: live from here.
          // The clip maker's preview stops at OUT.
          if (clip && clip.previewing && core.getPosition() >= clip.outT) { core.pause(); clip.previewing = false; }
          if (state === "Playing" && d != null && core.getPosition() >= d - 2 && !clip) goLive();
        } else {
          // Each stall while catching up holds it 2 s further back (up to 8 s more), rather
          // than racing to the same spot to stall again.
          if (state === "Buffering" && !buffering && liveRate > 1) extra = Math.min(8, extra + 2);
          buffering = state === "Buffering";
          var want = state === "Playing" && !core.isPaused() ? catchUpRate(core.getLiveLatency(), cfg.behind + extra, core.getBufferDuration(), cfg.catchUp, liveRate) : 1;
          if (want !== liveRate) { liveRate = want; core.setPlaybackRate(want); }
          applyQuality(false);
        }
        if (clip) drawClip();
        if (ui) ui.render();
      }
    }

    // ---- AngelThump: hls.js, given to its controls (found as Edge Picker finds it).
    // AngelThump's player ("at") and Linkers' embed ("linkers"): HLS played by hls.js, with
    // the same timeline, saving while paused, pictures and menus. On AngelThump, Glorp works
    // the page's own hls.js (found through React) and can pick its server; on Linkers, whose
    // page lets no script of Glorp's reach its player, Glorp plays the stream itself.
    function hlsSite(kind) {
      var AT = kind === "at", SITE = AT ? "AngelThump" : "Linkers";
      var params = new URL(location.href).searchParams;
      // Not ?linkers=: that page shows a linkers.ooo stream.
      if (AT && params.has("linkers")) return;
      var channelName = AT ? params.get("channel") || "" : decodeURIComponent((/\/embed\/player\/([^/?#]+)/.exec(location.pathname) || [])[1] || "");
      var SERVERS = ["nyc1", "sfo1", "ams1", "fra1", "sgp1"];
      var SERVER_KEY = "glorp-at-server", VOLUME_KEY = AT ? "glorp-at-volume" : "glorp-linkers-volume";
      var other = null, decided = false, running = false, timer = null, infoTimer = null, ui = null, info = null;
      var pick = stored(SERVER_KEY) || "site";
      var fastest = null, probing = false, bad = {}, playlist = null, siteServer = null, serving = null;
      var stalls = [], liveRate = 1, extra = 0, video = null, waitingAt = 0, hls = null, hlsButton = null;
      // Saving while paused. rec: { url (the live media playlist), path, fromSn, offset (into
      // that piece), init, pieces: { sn: { bytes or on disk, size, dur, pdt, url } }, byPath,
      // order, bytes, pausedAt, timer }. While there is one, AngelThump's own hls.js gets its
      // live playlist with the saved pieces kept in front (each at its own address, answered
      // from what's saved), so play goes on from the pause in the same stream: nothing is
      // loaded again and what it kept to rewind into stays. SAVED: the preview's addresses.
      var SAVED = "https://glorp-saved.invalid/" + kind + "/";
      var rec = null, wrapped = null, baseLoader = null, ownPlay = false;
      // Paused, AngelThump's hls.js would go on loading: once the pause is older than its
      // playlist (~12 s), stray pieces near live every few seconds, which fill the browser's
      // room for the video and push out what can be rewound. Held while paused (once what's
      // just ahead is in), and loading again on play or a seek.
      var held = null, pendingSeek = null;
      function holdLoad() {
        var h = findHls();
        if (held || pendingSeek || !h || !video || !video.paused || video.seeking || video.readyState < 3) return;
        h.stopLoad();
        held = h;
      }
      function releaseLoad() {
        var h = held;
        held = null;
        if (h && h === findHls() && video) h.startLoad(video.currentTime);
      }
      // Closing: what's on disk goes now (or, if the page goes first, at the next save anywhere).
      window.addEventListener("pagehide", function () { stopSaving(); });
      function edgePicker() { return AT && !!window.__angelthumpEdgePicker; }
      function on() { return AT ? cfg.at !== false && !other && !edgePicker() : cfg.linkers !== false && !!own.Hls; }
      // How far behind live it aims to be: the setting, but on Linkers (6 s pieces) no closer
      // than a piece and a half, which is as close as a whole piece in hand allows.
      function aim() {
        if (AT) return cfg.behind;
        var d = details();
        return Math.max(cfg.behind, ((d && d.targetduration) || 6) * 1.5);
      }

      // ---- Linkers: Glorp's own player. The embed's channel event never reaches Linkers'
      // player while Glorp has it (Glorp's listener comes first and stops it), and Glorp plays
      // the stream with its hls.js (the @require) in a video of its own in #player-mount.
      // Linkers' embed starts muted unless its address has muted=0, and plays unless autoplay=0.
      var own = { Hls: !AT && typeof glorpHls === "function" ? glorpHls() : null, hls: null, video: null, url: null, retry: null, notLive: 0 };
      if (!AT) document.addEventListener("linkers:streaming-channel", function (e) { if (on()) e.stopImmediatePropagation(); }, true);
      function streamKey(u) { try { var x = new URL(u); return x.origin + x.pathname; } catch (e) { return String(u); } }
      function ownAttach(url) {
        if (own.hls && own.url && streamKey(own.url) === streamKey(url)) return;
        ownDetach();
        var Hls = own.Hls, mount = document.getElementById("player-mount") || document.body;
        if (!Hls || !Hls.isSupported()) { plog("hls.js can't play here"); return; }
        if (!own.video) {
          own.video = make("video", { id: "glorp-linkers-video", playsinline: "" });
          own.video.muted = params.get("muted") !== "0";
        }
        var v = own.video;
        if (!v.parentNode) mount.appendChild(v);
        var h = own.hls = new Hls({ lowLatencyMode: false, liveSyncDuration: 9, maxBufferLength: 30, backBufferLength: cfg.rewind > 0 ? cfg.rewind : Infinity });
        own.url = url;
        wrapLoader(h);
        h.on(Hls.Events.ERROR, function (ev, d) {
          if (!d || !d.fatal || own.hls !== h) return;
          plog("hls.js stopped (" + d.type + " " + d.details + "): trying again in 3 s");
          clearTimeout(own.retry);
          own.retry = setTimeout(function () { if (own.hls === h) { own.url = null; ownAttach(url); } }, 3000);
        });
        h.on(Hls.Events.MANIFEST_PARSED, function () {
          if (own.hls !== h || params.get("autoplay") === "0") return;
          ownPlay = true;
          v.play().catch(function () {
            ownPlay = false;
            // Refused with sound: muted, as Linkers' own player does.
            if (!v.muted) { v.muted = true; ownPlay = true; v.play().catch(function () { ownPlay = false; }); }
          });
        });
        h.loadSource(url);
        h.attachMedia(v);
        plog("playing " + channelName + "'s stream");
      }
      function ownDetach() {
        clearTimeout(own.retry);
        if (own.hls) { stopSaving(); held = null; unwrapLoader(); own.hls.destroy(); own.hls = null; }
        own.url = null;
        if (own.video && own.video.parentNode) own.video.remove();
      }
      // The server picked, while Glorp has the player; null for AngelThump's own choice.
      function wanted() {
        if (!on() || pick === "site") return null;
        var h = pick === "fastest" ? fastest : pick;
        return h && !(bad[h] > Date.now()) ? h : null;
      }
      // Requests for stream pieces go to the picked server. Installed at once, before the
      // player asks for anything, but doing nothing while Edge Picker has the player.
      function route(url) {
        var host = edgeOf(url);
        if (!host) return null;
        var to = wanted();
        if (/\.m3u8(\?|$)/.test(url)) { playlist = url; if (!to) siteServer = host; }
        serving = to || host;
        return to && to !== host ? { url: edgeRewrite(url, to), to: to } : null;
      }
      function failed(host) {
        bad[host] = Date.now() + 60000;
        if (fastest === host) fastest = null;
      }
      var open = XMLHttpRequest.prototype.open, pageFetch = window.fetch;
      if (AT) XMLHttpRequest.prototype.open = function (method, url) {
        var args = arguments, r = null;
        try { r = route(String(url)); } catch (e) { r = null; }
        if (r) {
          args = Array.prototype.slice.call(arguments);
          args[1] = r.url;
          var xhr = this;
          // A failed answer or no answer; not an abort, which the player does on its own.
          this.addEventListener("load", function () { if (xhr.status >= 400) failed(r.to); });
          this.addEventListener("error", function () { failed(r.to); });
          this.addEventListener("timeout", function () { failed(r.to); });
        }
        return open.apply(this, args);
      };
      if (AT) window.fetch = function (input, init) {
        var url = input instanceof Request ? input.url : String(input), r = null;
        try { r = route(url); } catch (e) { r = null; }
        if (!r) return pageFetch.apply(this, arguments);
        var req = input instanceof Request ? new Request(r.url, input) : r.url;
        return pageFetch.call(this, req, init).then(function (res) { if (!res.ok) failed(r.to); return res; }, function (e) { if (!(e && e.name === "AbortError")) failed(r.to); throw e; });
      };

      // The fastest server: each one's copy of the playlist, asked for once, the quickest
      // full answer wins. Asked again after 3 stalls in a minute, or when it fails.
      function probe() {
        if (probing || !playlist) return;
        probing = true;
        Promise.all(SERVERS.map(function (s) {
          var host = s + ".angelthump.com", t0 = performance.now(), ctl = new AbortController();
          var stopper = setTimeout(function () { ctl.abort(); }, 4000);
          return pageFetch.call(window, edgeRewrite(playlist, host), { cache: "no-store", credentials: "omit", signal: ctl.signal }).then(function (r) {
            return r.ok ? r.text() : "";
          }).then(function (text) {
            clearTimeout(stopper);
            return text.indexOf("#EXTM3U") === 0 && !/#EXT-X-ENDLIST/.test(text) && !(bad[host] > Date.now()) ? { host: host, ms: performance.now() - t0 } : null;
          }, function () { clearTimeout(stopper); return null; });
        })).then(function (all) {
          probing = false;
          var best = all.filter(Boolean).sort(function (a, b) { return a.ms - b.ms; })[0];
          fastest = best ? best.host : null;
          if (ui) ui.render();
        });
      }
      function setPick(v) {
        pick = v;
        store(SERVER_KEY, v === "site" ? null : v);
        fastest = null;
        if (v === "fastest") probe();
      }
      function findHls() {
        if (!AT) return own.hls;
        var button = document.querySelector('button[aria-label="Settings"]');
        if (hls && button === hlsButton && hls.media && hls.media === video) return hls;
        var f = button && fiberOf(button);
        for (var i = 0; f && i < 40; i++, f = f.return) {
          var h = f.memoizedProps && f.memoizedProps.hls;
          if (h && typeof h === "object" && "latency" in h) { hls = h; hlsButton = button; return h; }
        }
        return null;
      }
      function ahead(v) {
        for (var i = 0; v && i < v.buffered.length; i++) {
          if (v.buffered.start(i) <= v.currentTime + 0.1 && v.buffered.end(i) >= v.currentTime) return v.buffered.end(i) - v.currentTime;
        }
        return 0;
      }
      function latency() { var h = findHls(); return h ? h.latency : NaN; }
      function decide() {
        if (!decided) return;
        var want = on();
        if (want && !running) start();
        else if (!want && running) stop();
      }
      changed = function () {
        decide();
        keepRewind();
        // Saving turned off while paused: what was saved goes now (while playing it, it goes
        // as it plays).
        if (rec && !(cfg.saveAt > 0) && video && video.paused) { plog("saving turned off: what was saved is dropped"); stopSaving(); }
        if (ui) { ui.refreshMenu(); ui.render(); }
      };
      // How much of what was watched the player keeps (the Rewind setting).
      function keepRewind() {
        var h = findHls();
        if (!h || !running) return;
        h.config.backBufferLength = cfg.rewind > 0 ? cfg.rewind : Infinity;
        if (h.__glorpLog) return;
        h.__glorpLog = true;
        var said = {};
        h.on("hlsError", function (ev, d) {
          if (!d || d.details === "bufferStalledError" || d.details === "bufferNudgeOnStall") return;
          if (Date.now() - (said[d.details] || 0) < 10000) return;
          said[d.details] = Date.now();
          plog("hls.js: " + d.type + " " + d.details + (d.fatal ? " (fatal)" : "") + (rec ? " while saving" : ""));
        });
      }
      // Play that leaps forward by itself (not a seek of Glorp's or the viewer's): logged.
      var jump = null, seekedAt = 0;
      // The longest the playlist has listed (it can be short just after a reload).
      var listed = 0;
      function watchJumps() {
        var dl = details();
        if (dl && dl.totalduration > listed) listed = dl.totalduration;
        if (!video || video.paused || video.seeking) { jump = null; return; }
        var now = Date.now(), t = video.currentTime;
        if (jump && Date.now() - seekedAt > 2000) {
          var ahead = (t - jump.t) - (now - jump.at) / 1000 * video.playbackRate;
          if (ahead > 3) plog("jumped ahead " + ahead.toFixed(1) + " s by itself" + (rec ? " while playing what was saved" : "") + ", " + (latency() || 0).toFixed(1) + " s behind now");
        }
        jump = { t: t, at: now };
      }
      // The stream's bitrate (AngelThump's playlist doesn't say it), from the pieces in its
      // playlist that were loaded, or else from what's saved.
      function bitrate() {
        var d = details(), bytes = 0, secs = 0;
        (d ? d.fragments : []).forEach(function (f) { var b = f.stats && (f.stats.total || f.stats.loaded); if (b > 0 && f.duration > 0.5) { bytes += b; secs += f.duration; } });
        if (!secs && rec && rec.order.length) rec.order.forEach(function (sn) { bytes += rec.pieces[sn].size; secs += rec.pieces[sn].dur; });
        if (secs) return bytes * 8 / secs;
        // What the playlist says, which can be well under what comes (6 Mb/s said, 8 sent).
        var h = findHls(), lv = h && h.levels && h.levels[Math.max(0, h.currentLevel)];
        return (lv && lv.bitrate) || 0;
      }
      // Edge Picker marks itself as the page starts, before the page's own scripts; by the
      // time the page has its document, it would have.
      function settle() {
        other = edgePicker() ? "edgePicker" : null;
        decided = true;
        tell(other);
        decide();
      }
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", settle, { once: true });
      else settle();

      // ---- Saving while paused. AngelThump's playlist holds about 12 s, so a longer pause
      // would lose its place: while paused, the pieces keep coming into memory (the room in
      // Glorp's settings; the oldest go first), and play goes on from the pause through one
      // playlist of the saved pieces and then the live ones, in the same hls.js, catching up.
      //
      // Rewinding: AngelThump's player keeps what it played (backBufferLength Infinity, as much
      // as the browser lets it: about 150 MB of video in Chrome, 3 minutes at 6 Mbps), and what
      // was saved while paused adds to it. The timeline runs on the stream's own clock (each
      // piece's PROGRAM-DATE-TIME), whichever playlist is loaded. back: rewound by hand, so Glorp
      // doesn't catch up by itself (the speed button does, or Live); meanwhile hls.js keeps
      // loading every new piece (its buffer limit lifted), or the live pieces would be gone from
      // the playlist by the time play reached them. Pictures for the hover: a small one of the
      // playing moment every 2 s (snaps), and for what was saved but never played, one drawn by
      // a hidden second hls.js on the saved pieces, made when first needed (preview).
      var back = false, backRate = 1, bufOrig = null, snaps = [], snapAt = 0, snapCanvas = null, preview = null;
      function levelUrl(h) {
        var l = h && h.levels && h.levels[Math.max(0, h.currentLevel)], u = l && (l.url || l.uri);
        return Array.isArray(u) ? u[0] : u;
      }
      function details() {
        var h = findHls(), lv = h && h.levels && h.levels[Math.max(0, h.currentLevel)];
        return (lv && lv.details) || null;
      }
      // The loaded playlist's media time against the stream's clock, from a piece that has both.
      function anchor() {
        var d = details(), fs = (d && d.fragments) || [];
        for (var i = 0; i < fs.length; i++) if (fs[i].programDateTime) return { pdt: fs[i].programDateTime, start: fs[i].start };
        return null;
      }
      function pieceMs(pc) { if (pc.ms == null) pc.ms = pc.pdt ? Date.parse(pc.pdt) : NaN; return pc.ms; }
      // The saved piece at [ms] on the stream's clock: { sn, off (seconds into it) }, or null.
      function savedPiece(ms) {
        var r = rec;
        for (var i = 0; r && i < r.order.length; i++) {
          var pc = r.pieces[r.order[i]], at = pieceMs(pc);
          if (at <= ms && ms < at + pc.dur * 1000) return { sn: pc.sn, off: (ms - at) / 1000 };
        }
        return null;
      }
      function bufferedRange(t) {
        for (var i = 0; video && i < video.buffered.length; i++) {
          var a = video.buffered.start(i), b = video.buffered.end(i);
          if (a <= t + 0.5 && t <= b + 0.5) return [a, b];
        }
        return null;
      }
      // What the timeline shows, on the stream's clock (ms): { left, right (live), pos }.
      function model() {
        var h = findHls(), a = anchor();
        if (!video || !h || !a) return null;
        var ms = function (t) { return a.pdt + (t - a.start) * 1000; };
        // From the oldest the player keeps, past holes it skipped after a stall.
        var pos = ms(video.currentTime), d = details();
        var left = video.buffered.length ? Math.min(pos, ms(video.buffered.start(0))) : pos;
        if (d && d.fragments.length) left = Math.min(left, ms(d.fragments[0].start));
        var sync = h.liveSyncPosition, right = isFinite(sync) && sync > 0 ? ms(sync) : pos;
        if (rec && rec.order.length) {
          var first = rec.pieces[rec.order[0]], last = rec.pieces[rec.order[rec.order.length - 1]];
          if (isFinite(pieceMs(first))) left = Math.min(left, pieceMs(first));
          if (isFinite(pieceMs(last))) right = Math.max(right, pieceMs(last) + (last.dur - aim()) * 1000);
        }
        return { left: left, right: Math.max(right, pos), pos: pos, anchor: a };
      }
      // The timeline's 0: the stream's start, when AngelThump says it; else its left end.
      function zero(m) { return info && info.startedAt && info.startedAt <= m.left ? info.startedAt : null; }
      function timeline() {
        var m = model();
        if (!m || m.right - m.left < 5000) return null;
        var o = zero(m), z = o == null ? m.left : o;
        return { start: (m.left - z) / 1000, end: (m.right - z) / 1000, position: (m.pos - z) / 1000, clock: o != null,
          rewound: video.paused || m.right - m.pos > (aim() + 3) * 1000 };
      }
      function holdBack() {
        var h = findHls();
        back = true;
        backRate = 1;
        if (h && !bufOrig) {
          bufOrig = { h: h, a: h.config.maxBufferLength, b: h.config.maxMaxBufferLength };
          h.config.maxBufferLength = h.config.maxMaxBufferLength = 1e6;
        }
      }
      function letGo() {
        back = false;
        backRate = 1;
        if (bufOrig) { bufOrig.h.config.maxBufferLength = bufOrig.a; bufOrig.h.config.maxMaxBufferLength = bufOrig.b; }
        bufOrig = null;
      }
      function goLive() {
        letGo();
        var m = model();
        stopSaving();
        if (!video) return;
        var wasHeld = !!held;
        releaseLoad();
        seekedAt = Date.now();
        if (wasHeld) {
          // Its playlist is from the pause: live once a fresh one is in (seekLater).
          var dh = details();
          pendingSeek = { live: true, edge: dh ? dh.edge : 0, until: Date.now() + 10000 };
        } else {
          var h = findHls(), t = m ? m.anchor.start + (m.right - m.anchor.pdt) / 1000 : h && h.liveSyncPosition;
          if (isFinite(t)) video.currentTime = t;
        }
        if (video.paused) { ownPlay = true; video.play().catch(function () { ownPlay = false; }); }
      }
      // [time] on the timeline: in what the player has (played, in its playlist, or saved
      // since a pause, which is in its playlist too) it goes there; at the end, live. A pause
      // stays a pause.
      function seekTo(time) {
        var m = model();
        if (!m) return;
        var o = zero(m), ms = (o == null ? m.left : o) + time * 1000;
        if (ms >= m.right - 1500) { goLive(); return; }
        ms = Math.max(ms, m.left);
        var t = m.anchor.start + (ms - m.anchor.pdt) / 1000, d = details();
        var there = bufferedRange(t) || (d && d.fragments.length && t >= d.fragments[0].start && t <= d.edge) || savedPiece(ms);
        if (!there) {
          // In a hole the player skipped and no longer lists: on from the end of it.
          for (var i = 0; i < video.buffered.length; i++) if (video.buffered.start(i) > t) { t = video.buffered.start(i) + 0.1; there = true; break; }
        }
        if (!there) return;
        holdBack();
        // Past the end of the playlist the player has (it was held while paused): the browser
        // won't seek further than that, so the seek waits until the playlist has it (seekLater).
        var dd = details();
        if (held && dd && t > dd.edge - 0.5) { pendingSeek = { t: t, until: Date.now() + 10000 }; releaseLoad(); return; }
        pendingSeek = null;
        seekedAt = Date.now();
        video.currentTime = t;
        releaseLoad();
      }
      function seekLater() {
        var w = pendingSeek, d = details();
        if (!w || !video) return;
        if (Date.now() > w.until) { pendingSeek = null; return; }
        if (w.live) {
          var h = findHls(), t = h && h.liveSyncPosition;
          if (!d || !(d.edge > w.edge + 1) || !isFinite(t)) return;
          pendingSeek = null;
          if (video.currentTime < t - 3) { seekedAt = Date.now(); video.currentTime = t; }
          return;
        }
        if (d && d.edge >= w.t + 0.5) { pendingSeek = null; seekedAt = Date.now(); video.currentTime = w.t; }
      }
      function savedSeconds(r) {
        var s = 0;
        r.order.forEach(function (sn) { s += r.pieces[sn].dur; });
        return Math.max(0, s - r.offset);
      }
      // A timer that keeps time in a tab out of sight: Chrome slows a page's own to once a
      // minute there after 5 minutes (a paused player makes no sound), and saving needs every
      // piece. A worker's isn't slowed so; a page's own if a worker can't be made.
      function steadyTimer(fn, ms) {
        try {
          var url = URL.createObjectURL(new Blob(["setInterval(function () { postMessage(0); }, " + ms + ");"], { type: "text/javascript" }));
          var w = new Worker(url);
          w.onmessage = function () { fn(); };
          return { stop: function () { w.terminate(); URL.revokeObjectURL(url); } };
        } catch (e) {
          var id = setInterval(fn, ms);
          return { stop: function () { clearInterval(id); } };
        }
      }
      // Paused (or paused again while still catching up): saving from the piece playing.
      function startSaving() {
        if (!(cfg.saveAt > 0) || !video) return;
        if (rec) { rec.pausedAt = Date.now(); if (!rec.timer) { rec.timer = steadyTimer(recordTick, 2000); recordTick(); } return; }
        var h = findHls(), d = details();
        if (!d || d.live === false) return;
        var t = video.currentTime, frag = d.fragments.filter(function (f) { return f.start <= t + 0.05 && t < f.start + f.duration; })[0];
        var url = levelUrl(h);
        if (!frag || !url || typeof frag.sn !== "number") return;
        wrapLoader(h);
        rec = { url: url, path: null, fromSn: frag.sn, offset: Math.max(0, t - frag.start), init: null, pieces: {}, byPath: {}, order: [], bytes: 0, busy: {},
          thumbs: {}, target: 2, map: null, pausedAt: Date.now(), timer: null, caughtAt: 0, disk: !!cfg.saveDisk, session: saveSession(),
          lost: 0, logAt: Date.now(), fails: 0, diskErr: false };
        reportUse(0);
        var others = cfg.saveAt * 1048576 - saveRoom();
        plog("paused: saving " + (rec.disk ? "on disk" : "in memory") + " from piece " + frag.sn + ", room " + sizeMb(saveRoom()) +
          (others > 1048576 ? " (" + sizeMb(others) + " of " + sizeMb(cfg.saveAt * 1048576) + " used by other players)" : "") + ", stream " + (bitrate() / 1e6).toFixed(1) + " Mb/s");
        if (rec.disk) setTimeout(diskSweep, 5000);
        var initUrl = frag.initSegment && frag.initSegment.url, r = rec;
        r.needsInit = !!initUrl;
        if (initUrl) fetch(initUrl).then(function (res) { return res.ok ? res.arrayBuffer() : null; }).then(function (b) { if (b) r.init = b; }, function () {});
        r.timer = steadyTimer(recordTick, 2000);
        recordTick();
      }
      function stopSaving() {
        var r = rec;
        if (!r) return;
        if (r.timer) r.timer.stop();
        for (var sn in r.thumbs) URL.revokeObjectURL(r.thumbs[sn]);
        endPreview();
        rec = null;
        if (r.disk) diskDropAll(r.session);
        reportUse(null);
      }
      // A saved piece's bytes, as the loaders want them: { data } now or later, or null.
      function pieceData(r, sn) {
        var pc = r.pieces[sn];
        if (!pc) return null;
        if (!r.disk) return { data: pc.bytes.slice(0) };
        return diskGet(r.session + ":" + sn).then(function (b) { return b ? { data: b } : null; }, function () { return null; });
      }
      function recordTick() {
        var r = rec;
        if (!r) return;
        reportUse(r.bytes);
        if (video && video.paused && Date.now() - r.logAt > 30000) {
          r.logAt = Date.now();
          plog("paused " + clockText((Date.now() - r.pausedAt) / 1000) + ": " + clockText(savedSeconds(r)) + " saved, " + sizeMb(r.bytes) + ", room " + sizeMb(saveRoom()) +
            (r.lost ? ", the oldest " + clockText(r.lost) + " dropped" : "") + (r.fails ? ", " + r.fails + " pieces failed to load" : ""));
        }
        fetch(r.url, { cache: "no-store" }).then(function (res) { return res.ok ? res.text() : ""; }).then(function (text) {
          if (rec !== r || !text) return;
          var pl = hlsNumbered(text, r.url);
          // The stream started over (new pieces elsewhere): what was saved doesn't go on into it.
          if (r.path && pl.path && pl.path !== r.path) { stopSaving(); return; }
          r.map = pl.map || r.map;
          if (pl.pieces.length) r.liveFirst = pl.pieces[0].sn;
          r.path = pl.path || r.path;
          r.target = pl.target || r.target;
          if (!r.init && pl.map) fetch(pl.map).then(function (res) { return res.ok ? res.arrayBuffer() : null; }).then(function (b) { if (b && !r.init) r.init = b; }, function () {});
          pl.pieces.forEach(function (pc) {
            if (pc.sn < r.fromSn || r.pieces[pc.sn] || r.busy[pc.sn]) return;
            r.busy[pc.sn] = true;
            var size = 0;
            fetch(pc.url).then(function (res) { return res.ok ? res.arrayBuffer() : null; }).then(function (buf) {
              if (rec !== r || !buf || r.pieces[pc.sn]) return null;
              size = buf.byteLength;
              // On disk, the piece counts once it's written; one that can't be (the
              // browser's room for this site is full) is left out.
              return r.disk ? diskPut(r.session + ":" + pc.sn, buf).then(function () { return null; }, function (e) {
                if (!r.diskErr) plog("couldn't write a piece to disk (" + ((e && e.name) || "error") + "): pieces that don't fit are left out");
                r.diskErr = true;
                size = 0;
                return null;
              }) : buf;
            }).then(function (buf) {
              delete r.busy[pc.sn];
              if (!size || r.pieces[pc.sn]) return;
              if (rec !== r) { if (r.disk) diskDrop(r.session + ":" + pc.sn); return; }
              r.pieces[pc.sn] = { sn: pc.sn, bytes: buf, size: size, dur: pc.dur, pdt: pc.pdt, url: pc.url };
              r.byPath[pathOf(pc.url)] = pc.sn;
              r.order.push(pc.sn);
              r.order.sort(function (a, b) { return a - b; });
              r.bytes += size;
              // Full: the oldest go (paused, the pause point moves on with them).
              var playing = video && video.paused ? Infinity : currentSn(), room = saveRoom();
              while (r.bytes > room && r.order.length > 1 && r.order[0] < playing) dropPiece(r, true);
              reportUse(r.bytes);
            }, function () { delete r.busy[pc.sn]; r.fails++; });
          });
        }).catch(function () {});
      }
      function pathOf(u) { try { return new URL(u, location.href).pathname; } catch (e) { return String(u); } }
      // The oldest saved piece goes (played, or no room).
      // The oldest saved piece goes: played, or ([full]) no room for it.
      function dropPiece(r, full) {
        var old = r.order.shift(), pc = r.pieces[old];
        if (full) {
          if (!r.lost) plog("room full at " + sizeMb(r.bytes) + " (" + clockText(savedSeconds(r)) + " saved): the oldest go, so play will go on later than the pause");
          r.lost += pc.dur;
        }
        r.bytes -= pc.size;
        delete r.pieces[old];
        delete r.byPath[pathOf(pc.url)];
        if (r.disk) diskDrop(r.session + ":" + old);
        if (r.thumbs[old]) { URL.revokeObjectURL(r.thumbs[old]); delete r.thumbs[old]; }
        if (old >= r.fromSn) { r.fromSn = r.order.length ? r.order[0] : old + 1; r.offset = 0; }
      }
      function currentSn() {
        var d = details(), t = video ? video.currentTime : 0;
        var f = d && d.fragments.filter(function (x) { return x.start <= t + 0.05 && t < x.start + x.duration; })[0];
        return f && typeof f.sn === "number" ? f.sn : -Infinity;
      }
      // Play after a pause: says (and logs) where it goes on, and if the room ran out, that it
      // goes on later than the pause.
      var pauseAt = 0;
      function playedOn() {
        var r = rec, since = pauseAt ? Date.now() - pauseAt : 0;
        pauseAt = 0;
        // Nothing saved, and paused longer than AngelThump keeps (its playlist, ~12 s): the
        // player can only go back to live. Says so, and how to keep the place next time.
        var d = details(), keeps = Math.max(listed, d ? d.totalduration || 0 : 0) || 12;
        if ((!r || !r.order.length) && since > (keeps + 2) * 1000) {
          plog("play after " + clockText(since / 1000) + " paused with nothing saved: back to live");
          seekedAt = Date.now();
          if (ui) ui.say("Paused longer than " + SITE + " keeps (about " + Math.round(keeps) + " s), so it's back at live" +
            (cfg.saveAt > 0 ? "" : ". Save while paused (Settings) goes on from the pause instead"), 6000);
          if (r) stopSaving();
          // Once the playlist is fresh, at live (the player may not go there by itself).
          pendingSeek = { live: true, edge: d ? d.edge : 0, until: Date.now() + 10000 };
          return;
        }
        if (!r || !r.pausedAt) return;
        plog("play after " + clockText((Date.now() - r.pausedAt) / 1000) + " paused: " + clockText(savedSeconds(r)) + " saved, " + sizeMb(r.bytes) +
          (r.lost ? "; the first " + clockText(r.lost) + " dropped for room, so it goes on that much later" : "; goes on from the pause"));
        if (r.lost && ui) ui.say("The first " + clockText(r.lost) + " of the pause didn't fit in the room for saving (Settings), so it goes on " + clockText(r.lost) + " later", 6000);
        // Not saved from where it was paused (no room): on from the oldest piece kept, once the
        // playlist has it (the player would sit in the hole, or load near live).
        var m = model(), first = r.order.length && r.pieces[r.order[0]], at = first && pieceMs(first);
        if (m && isFinite(at) && m.pos < at - 500) {
          pendingSeek = { t: m.anchor.start + (at - m.anchor.pdt) / 1000 + 0.1, until: Date.now() + 10000 };
          seekedAt = Date.now();
        }
        r.lost = 0;
        r.pausedAt = 0;
      }
      function resume() {
        if (!video) return;
        playedOn();
        releaseLoad();
        ownPlay = true;
        video.play().catch(function () { ownPlay = false; });
      }
      // A loader class for hls.js answering from [serve](url), which gives { data } (now or
      // later), { url } (fetched there instead), null (not there) or undefined (not Glorp's:
      // the player's own loader fetches it as asked).
      function servingLoader(Base, serve) {
        function Loader(config) { this.inner = new Base(config); this.own = null; this.gone = false; }
        Object.defineProperty(Loader.prototype, "stats", { get: function () { return this.own || this.inner.stats; } });
        Object.defineProperty(Loader.prototype, "context", { get: function () { return this.ctx || this.inner.context; } });
        Loader.prototype.getCacheAge = function () { return this.own ? null : this.inner.getCacheAge ? this.inner.getCacheAge() : null; };
        Loader.prototype.getResponseHeader = function (n) { return this.own ? null : this.inner.getResponseHeader ? this.inner.getResponseHeader(n) : null; };
        Loader.prototype.abort = function () { this.gone = true; if (this.own) this.own.aborted = true; this.inner.abort(); };
        Loader.prototype.destroy = function () { this.gone = true; this.inner.destroy(); };
        Loader.prototype.load = function (context, config, callbacks) {
          var self = this, got = serve(String(context.url));
          this.ctx = context;
          if (got === undefined) { this.own = null; return this.inner.load(context, config, callbacks); }
          // The stats hls.js already holds (it took the loader's before calling load): filled in
          // place, or what it reads for this piece stays empty and its bandwidth guess sinks.
          var st = this.inner.stats && typeof this.inner.stats === "object" ? this.inner.stats : {};
          st.aborted = false; st.loaded = 0; st.total = 0; st.chunkCount = 0; st.bwEstimate = 0; st.retry = st.retry || 0;
          st.loading = { start: performance.now(), first: 0, end: 0 }; st.parsing = { start: 0, end: 0 }; st.buffering = { start: 0, first: 0, end: 0 };
          this.own = st;
          var fail = function (code) { if (!self.gone) callbacks.onError({ code: code || 404, text: "Not saved" }, context, null, st); };
          Promise.resolve(got).then(function (got) {
            if (self.gone) return;
            if (got && got.url) { self.own = null; return self.inner.load(Object.assign({}, context, { url: got.url }), config, callbacks); }
            if (!got || got.data == null) return fail(got && got.code);
            st.loading.first = st.loading.end = performance.now();
            st.loaded = st.total = typeof got.data === "string" ? got.data.length : got.data.byteLength;
            callbacks.onSuccess({ url: context.url, data: got.data }, st, context, null);
          }, function () { fail(503); });
        };
        return Loader;
      }
      // While saving: the live playlist with the saved pieces in front, and the saved pieces
      // themselves; everything else (and everything when not saving) as AngelThump asks.
      function serveLive(url) {
        var r = rec;
        if (!r) return undefined;
        var path = pathOf(url);
        if (path === pathOf(r.url)) {
          return fetch(url, { cache: "no-store" }).then(function (res) { return res.ok ? res.text() : ""; }).then(function (text) {
            if (!text) return { code: 503 };
            var pl = hlsNumbered(text, url);
            if (rec !== r || !r.order.length || (r.path && pl.path && pl.path !== r.path)) return { data: text };
            return { data: hlsMerged(r.order.map(function (sn) { return r.pieces[sn]; }), pl.pieces, null, pl.target || 2, pl.map || r.map) };
          });
        }
        var sn = r.byPath[path];
        return sn != null && r.pieces[sn] ? pieceData(r, sn) : undefined;
      }
      // hls.js makes its loaders from its config as it needs them, so wrapping the config's
      // loader answers from here.
      function wrapLoader(h) {
        if (wrapped === h) return;
        unwrapLoader();
        wrapped = h;
        baseLoader = h.config.loader;
        h.config.loader = servingLoader(baseLoader, serveLive);
        // Its own loaders for playlists and pieces would bypass this one.
        h.config.pLoader = h.config.fLoader = undefined;
      }
      function unwrapLoader() {
        if (wrapped && baseLoader) wrapped.config.loader = baseLoader;
        wrapped = null;
      }
      // Playing: the saved pieces played go (they're in the player now), and once it's been
      // back on time for 5 s the rest go too and the playlist is AngelThump's own again.
      function settleSaved(lat) {
        var r = rec;
        if (!r || !video || video.paused) { if (r) r.caughtAt = 0; return; }
        var cur = currentSn();
        while (r.order.length && r.order[0] < cur - 1) dropPiece(r);
        reportUse(r.bytes);
        // Playing what the live playlist still lists: nothing saved is needed any more (also
        // with catching up off, or rewound, when it may never be back on time).
        if (r.liveFirst != null && cur >= r.liveFirst + 1) { plog("back within the live playlist: what was saved is dropped"); stopSaving(); return; }
        if (back || !(isFinite(lat) && lat <= aim() + 1.5)) { r.caughtAt = 0; return; }
        if (!r.caughtAt) r.caughtAt = Date.now();
        else if (Date.now() - r.caughtAt > 5000) { plog("back on time: what was saved is dropped"); stopSaving(); }
      }

      // ---- Pictures for the timeline's hover.
      function snapshot() {
        if (!video || video.paused || video.seeking || video.readyState < 2 || Date.now() - snapAt < 2000) return;
        var m = model();
        if (!m) return;
        snapAt = Date.now();
        var c = snapCanvas || (snapCanvas = document.createElement("canvas"));
        c.width = 192;
        c.height = 108;
        try { c.getContext("2d").drawImage(video, 0, 0, 192, 108); } catch (e) { return; }
        var at = m.pos;
        c.toBlob(function (b) {
          if (!b) return;
          snaps.push({ ms: at, url: URL.createObjectURL(b) });
          snaps.sort(function (x, y) { return x.ms - y.ms; });
          // Only for what the timeline still reaches.
          var now = model(), keep = (now || m).left - 4000;
          while (snaps.length && (snaps[0].ms < keep || snaps.length > 1500)) URL.revokeObjectURL(snaps.shift().url);
        }, "image/jpeg", 0.7);
      }
      function frameAt(time) {
        var m = model();
        if (!m) return null;
        var o = zero(m), ms = (o == null ? m.left : o) + time * 1000, best = null;
        snaps.forEach(function (s) { if (!best || Math.abs(s.ms - ms) < Math.abs(best.ms - ms)) best = s; });
        if (best && Math.abs(best.ms - ms) < 3000) return best.url;
        var at = savedPiece(ms);
        if (!at) return null;
        if (rec.thumbs[at.sn]) return rec.thumbs[at.sn];
        previewFrame(at.sn);
        return null;
      }
      function previewFrame(sn) {
        var r = rec, h = findHls();
        if (!r || !h || (r.needsInit && !r.init)) return;
        if (!preview || preview.rec !== r || preview.last < sn) startPreview(h, r);
        if (!preview) return;
        preview.want = sn;
        preview.tries = 0;
        if (!preview.busy) previewNext();
      }
      function startPreview(h, r) {
        endPreview();
        var Hls = h.constructor, PRE = SAVED + "preview/";
        if (typeof Hls !== "function" || !r.order.length) return;
        // What's saved now, as a recording (pieces saved later start it again).
        var list = hlsMerged(r.order.map(function (sn) { return r.pieces[sn]; }), [], PRE, r.target || 2, r.init ? PRE + "init.mp4" : null) + "#EXT-X-ENDLIST\n";
        var Loader = servingLoader(wrapped === h ? baseLoader : h.config.loader, function (url) {
          if (url.indexOf(PRE) !== 0) return undefined;
          var path = url.slice(PRE.length);
          if (rec !== r) return null;
          if (path === "index.m3u8") return { data: list };
          if (path === "init.mp4") return r.init ? { data: r.init.slice(0) } : null;
          return pieceData(r, Number(path.replace(/\.m4s$/, "")));
        });
        var v = document.createElement("video");
        v.muted = true;
        v.preload = "auto";
        var p;
        try {
          p = new Hls({ loader: Loader, startPosition: 0, maxBufferLength: 2, maxMaxBufferLength: 4, backBufferLength: 0, lowLatencyMode: false });
        } catch (e) { return; }
        p.loadSource(PRE + "index.m3u8");
        p.attachMedia(v);
        preview = { hls: p, video: v, rec: r, last: r.order[r.order.length - 1], busy: false, want: null, tries: 0, timer: null };
      }
      function endPreview() {
        var p = preview;
        if (!p) return;
        preview = null;
        clearTimeout(p.timer);
        try { p.hls.destroy(); } catch (e) { /* gone */ }
        p.video.removeAttribute("src");
      }
      function previewNext() {
        var p = preview;
        if (!p || p.want == null || p.rec !== rec) return;
        var sn = p.want, lv = p.hls.levels && p.hls.levels[0], d = lv && lv.details;
        var f = d && d.fragments.filter(function (x) { return x.sn === sn; })[0];
        if (!f || p.video.readyState < 1) {
          // Its playlist or first picture isn't in yet.
          if (++p.tries < 25) p.timer = setTimeout(function () { if (preview === p && !p.busy) previewNext(); }, 200);
          return;
        }
        p.want = null;
        p.busy = true;
        var drawn = false;
        var draw = function () {
          if (drawn || preview !== p) return;
          drawn = true;
          var c = document.createElement("canvas");
          c.width = 192;
          c.height = 108;
          try { c.getContext("2d").drawImage(p.video, 0, 0, 192, 108); } catch (e) { /* not drawable yet */ }
          c.toBlob(function (b) {
            p.busy = false;
            if (b && rec === p.rec && rec.pieces[sn] && !rec.thumbs[sn]) { rec.thumbs[sn] = URL.createObjectURL(b); if (ui) ui.rebubble(); }
            if (preview === p && p.want != null) previewNext();
          }, "image/jpeg", 0.7);
        };
        // A video that isn't on the page may never call back for a new frame: a timer draws too.
        p.video.addEventListener("seeked", function () {
          if (p.video.requestVideoFrameCallback) p.video.requestVideoFrameCallback(draw);
          setTimeout(draw, 80);
        }, { once: true });
        // A seek that never lands frees it.
        setTimeout(function () { if (preview === p && p.busy && !drawn) { p.busy = false; if (p.want != null) previewNext(); } }, 1500);
        p.video.currentTime = f.start + 0.05;
      }

      function server(h) { return h ? h.split(".")[0].toUpperCase() : ""; }
      function start() {
        running = true;
        ui = shell({
          // AngelThump's logo and controls share one box beside the video. Linkers: Glorp's video
          // fills the embed's stage.
          native: AT ? "video~.MuiBox-root{display:none!important}" :
            "#glorp-linkers-video{position:absolute;inset:0;width:100%;height:100%;background:#000;object-fit:contain}#player-mount{position:absolute;inset:0}",
          paused: function () { return !video || video.paused; },
          toggle: function () { if (!video) return; if (video.paused) resume(); else { video.pause(); startSaving(); } },
          volume: function () { return video ? video.volume : 1; },
          setVolume: function (x) { if (video) video.volume = x; store(VOLUME_KEY, String(x)); },
          muted: function () { return !video || video.muted; },
          setMuted: function (m) { if (video) video.muted = m; },
          info: function () { return info; },
          timeline: timeline,
          chapters: function () { return []; },
          chapterMenu: function () { return null; },
          frameAt: frameAt,
          tools: function () { return []; },
          panelKey: function () { return false; },
          seek: seekTo,
          status: function () {
            if (video && video.paused && rec) {
              var held = savedSeconds(rec);
              var rate = bitrate(), left = rate ? (saveRoom() - rec.bytes) * 8 / rate : NaN;
              var room = rec.lost ? "full: the oldest " + clockText(rec.lost) + " went" : isFinite(left) ? "room for about " + Math.max(0, Math.floor(left / 60)) + " min more" : "";
              return { live: false, text: "Paused  ·  " + clockText(held) + " saved" + (room ? "  ·  " + room : ""), chip: "Paused · " + clockText(held) + " saved" + (rec.lost ? " · full" : "") };
            }
            var lat = latency(), behind = isFinite(lat) && lat > 0;
            if (behind && (lat >= 60 || back)) return { live: false, text: (lat >= 60 ? clockText(lat) : lat.toFixed(1) + " s") + " behind" + (liveRate > 1 ? "  ·  catching up " + liveRate + "×" : ""), chip: "−" + clockText(lat) + (liveRate > 1 ? " · " + liveRate + "×" : "") };
            return { live: !behind || lat <= aim() + 3, text: (behind ? lat.toFixed(1) + " s behind" : "Live") + (AT && serving ? "  ·  " + server(serving) : "") + (liveRate > 1 ? "  ·  catching up" : ""),
              chip: liveRate > 1 ? "Catching up " + liveRate + "×" : "" };
          },
          live: function () { var lat = latency(); return isFinite(lat) && lat > aim() + 3; },
          goLive: goLive,
          speed: function () {
            if (back) return { label: backRate > 1 ? backRate + "×" : "Catch up", title: backRate > 1 ? "Playing at " + backRate + "× until it reaches live" : "Play faster until it reaches live", on: backRate > 1 };
            return liveRate > 1 ? { label: liveRate + "×", title: "Catching up with live", on: true } : speedIdle();
          },
          speedMenu: function () {
            return speedSections(back ? { rate: backRate, pick: function (v) { backRate = v; } } : null);
          },
          menu: function () {
            var mode = !(cfg.saveAt > 0) ? "off" : cfg.saveDisk ? "disk" : "memory", out = [];
            var h = findHls(), lv = h && h.levels && h.levels[Math.max(0, h.currentLevel)], rate = bitrate(), BROWSER = 150e6;
            var rewind = cfg.rewind || 0, keeps = rewind ? rewind * rate / 8 : 0, presets = [30, 60, 120, 0];
            out.push({ title: "Rewind up to", help: "What you've just watched stays in the player, in memory, not on disk, so you can drag the timeline back into it and catch up from there. Gone when the player closes. Browsers keep about 150 MB of a video and drop the oldest past that.",
              value: rewind, options: [[30, "30 s"], [60, "1 min"], [120, "2 min"], [0, "As much as the browser keeps"]],
              pick: function (v) { setLocal({ playerRewind: v }, { rewind: v }); keepRewind(); },
              other: { min: 0.5, max: 10, step: 0.5, unit: "min", value: presets.indexOf(rewind) < 0 ? rewind / 60 : null,
                set: function (v) { var sec = Math.round(v * 4) * 15; setLocal({ playerRewind: sec }, { rewind: sec }); keepRewind(); } },
              hint: !rate ? null : !rewind ? "About " + clockText(BROWSER * 8 / rate) + " of this stream." :
                "About " + Math.round(keeps / 1e6) + " MB of memory at this stream's quality." + (keeps > BROWSER ? " More than browsers usually keep: expect about " + clockText(BROWSER * 8 / rate) + "." : "") });
            out.push({ title: "Save while paused", help: "While paused, the stream keeps downloading into this browser, and play goes on from the pause. In memory: nothing is written, and it's gone when the player closes. On disk: room for longer pauses. Either way it's deleted as it plays and once back at live. The room is one total for every player saving in this browser, in every tab.",
              value: mode, options: [["off", "Off"], ["memory", "In memory"], ["disk", "On disk"]],
              pick: function (v) {
                var mb = v === "off" ? 0 : v === "disk" ? (mode === "disk" ? cfg.saveAt : 2048) : (mode === "memory" ? cfg.saveAt : 512);
                setLocal({ playerSaveAt: mb, playerSaveDisk: v === "disk" }, { saveAt: mb, saveDisk: v === "disk" });
              } });
            if (mode !== "off") {
              var others = cfg.saveAt * 1048576 - saveRoom(), room = sizeMb(cfg.saveAt * 1048576).replace(".0 GB", " GB");
              out.push({ joined: true, chips: true, label: "Room", value: cfg.saveAt,
                options: (mode === "disk" ? [1024, 2048, 4096] : [256, 512, 1024]).map(function (mb) { return [mb, sizeMb(mb * 1048576).replace(".0 GB", " GB")]; }),
                pick: function (v) { setLocal({ playerSaveAt: v, playerSaveDisk: mode === "disk" }, { saveAt: v }); },
                hint: (rate ? room + " holds about " + Math.floor(cfg.saveAt * 1048576 * 8 / rate / 60) + " min of this stream." : "") +
                  (others > 1048576 ? (rate ? " " : "") + "Other players have " + sizeMb(others) + " of it now." : "") || null });
            }
            if (!AT) return out;
            return out.concat([{ title: "Server", value: pick, pick: setPick,
              options: [["site", "AngelThump's pick" + (siteServer ? " (" + server(siteServer) + ")" : "")],
                ["fastest", "Fastest" + (fastest ? " (" + server(fastest) + ")" : probing ? " (testing…)" : "")]]
                .concat(SERVERS.map(function (s) { var h = s + ".angelthump.com"; return [h, s.toUpperCase() + (bad[h] > Date.now() ? " (failing)" : "")]; })) }]);
          },
        });
        if (AT && pick === "fastest") probe();
        refresh();
        timer = setInterval(tick, 500);
        tick();
      }
      function stop() {
        running = false;
        stopSaving();
        releaseLoad();
        unwrapLoader();
        letGo();
        snaps.forEach(function (x) { URL.revokeObjectURL(x.url); });
        snaps = [];
        clearInterval(timer);
        clearTimeout(infoTimer);
        if (video && liveRate !== 1) video.playbackRate = 1;
        liveRate = 1;
        if (ui) ui.destroy();
        ui = null;
        // Linkers' own player never got the channel: it gets the page back.
        if (!AT && own.hls) location.reload();
      }
      // The stream's title, viewers and start, every minute; on Linkers, every 10 s with the
      // stream itself (Linkers' bootstrap, as its embed asks: live with an address, or not).
      function refresh() {
        clearTimeout(infoTimer);
        if (!channelName) return;
        if (!AT) {
          fetch(location.origin + "/streaming/api/v1/bootstrap?channel=" + encodeURIComponent(channelName), { credentials: "omit", cache: "no-store", headers: { Accept: "application/json" } }).then(function (r) {
            return r.ok ? r.json() : null;
          }).then(function (b) {
            var c = b && b.channel, pb = c && c.state === "live" && c.playback;
            if (c) info = { channel: c.name || channelName, title: c.title || "", viewers: c.viewerCount != null && isFinite(Number(c.viewerCount)) ? Number(c.viewerCount) : null,
              startedAt: (pb && Date.parse(pb.startedAt || "")) || null };
            if (!running || !b) return;
            // One answer that isn't live may be a hiccup: the second in a row ends it.
            if (pb && pb.url) { own.notLive = 0; ownAttach(pb.url); }
            else if (++own.notLive >= 2) ownDetach();
          }).catch(function () {}).then(function () {
            if (!running) return;
            infoTimer = setTimeout(refresh, 10000);
            if (ui) ui.render();
          });
          return;
        }
        fetch("https://api.angelthump.com/v3/streams?username=" + encodeURIComponent(channelName), { cache: "no-store" }).then(function (r) {
          return r.ok ? r.json() : null;
        }).then(function (list) {
          var s = Array.isArray(list) ? list[0] : null, u = s && s.user;
          info = { channel: (u && (u.display_name || u.username)) || channelName, title: (u && u.title) || "",
            viewers: s && s.viewer_count != null && isFinite(Number(s.viewer_count)) ? Number(s.viewer_count) : null,
            startedAt: s && Date.parse(s.createdAt) || null };
        }).catch(function () {}).then(function () {
          if (!running) return;
          infoTimer = setTimeout(refresh, 60000);
          if (ui) ui.render();
        });
      }
      function onWaiting() {
        if (!video || video.seeking || video.paused) return;
        var now = Date.now();
        if (now - waitingAt < 2000) return;
        waitingAt = now;
        if (liveRate > 1) extra = Math.min(8, extra + 2);
        stalls = stalls.filter(function (t) { return now - t < 60000; }).concat([now]);
        if (AT && stalls.length >= 3 && pick === "fastest") { stalls = []; fastest = null; probe(); }
      }
      function tick() {
        if (!running) return;
        var v = AT ? document.querySelector("video") : own.video && own.video.parentNode ? own.video : null;
        if (v !== video) {
          if (video) video.removeEventListener("waiting", onWaiting);
          video = v;
          liveRate = 1;
          if (video) video.addEventListener("waiting", onWaiting);
          // Once per video (Linkers' comes back after a reattach).
          if (video && !video.__glorpWired) {
            video.__glorpWired = true;
            // Paused or played from outside Glorp's buttons (picture in picture, media keys);
            // not the pause of a video taken off the page.
            video.addEventListener("pause", function (e) { if (e.currentTarget === video && !video.ended && video.isConnected) { pauseAt = Date.now(); startSaving(); } });
            video.addEventListener("play", function (e) {
              if (e.currentTarget !== video) return;
              if (ownPlay) { ownPlay = false; return; }
              playedOn();
              releaseLoad();
            });
            var vol = Number(stored(VOLUME_KEY));
            if (stored(VOLUME_KEY) != null && vol >= 0 && vol <= 1) video.volume = vol;
          }
        }
        if (AT && pick === "fastest" && !fastest) probe();
        var h = findHls(), lat = h ? h.latency : NaN;
        settleSaved(lat);
        keepRewind();
        seekLater();
        watchJumps();
        // Rewound and back at live (sped up, or dragged near it): Glorp keeps it there again.
        if (back && video && !video.paused && isFinite(lat) && lat <= aim() + (backRate > 1 ? 1.5 : 0.5)) letGo();
        snapshot();
        if (video && video.paused) holdLoad();
        if (video && h && h.latestLevelDetails && h.latestLevelDetails.live !== false) {
          var want = video.paused || video.seeking ? 1 : back ? backRate : catchUpRate(lat, aim() + extra, ahead(video), cfg.catchUp, liveRate);
          if (want !== liveRate || (want > 1 && video.playbackRate !== want)) { liveRate = want; video.playbackRate = want; }
        }
        if (ui) ui.render();
      }
    }
  }
  // ---- end of Stream players: page
  var PLAYER_PAGE = [catchUpRate, parseKickTime, clockText, edgeOf, edgeRewrite, chapterColor, liveChapters, hlsVariants, hlsPieces, hlsNumbered, hlsMerged, clipRequests, glorpPlayerPage];

  /** In a player's frame: puts the page part in, hands it the settings, and keeps what it found. */
  function playerFrame(kind) {
    var local = {}, name = { kick: "Kick", at: "AngelThump", linkers: "Linkers" }[kind];
    document.addEventListener("glorp-player-seen", function (e) {
      var other;
      try { other = JSON.parse(e.detail).other || null; } catch (x) { return; }
      diag("player", name + "'s player: " + (other ? "left to " + other : "Glorp's"));
      // Only Kick and AngelThump have another script Glorp steps aside for.
      if (kind === "linkers") return;
      var key = kind === "kick" ? "kickstiny" : "edgePicker";
      Promise.resolve(GM.getValue(PLAYER_SEEN_KEY, {})).then(function (seen) {
        seen = seen && typeof seen === "object" ? Object.assign({}, seen) : {};
        if (seen[key] === !!other) return;
        seen[key] = !!other;
        return GM.setValue(PLAYER_SEEN_KEY, seen);
      }).catch(function () {});
    });
    document.addEventListener("glorp-player-log", function (e) {
      if (typeof e.detail === "string") diag("player", name + ": " + e.detail.slice(0, 300));
    });
    // Saving while paused: the page's use into the shared count, and the count back to it.
    function sendUse(map) {
      document.dispatchEvent(new CustomEvent("glorp-player-room", { detail: JSON.stringify(map && typeof map === "object" ? map : {}) }));
    }
    var using = Promise.resolve();
    document.addEventListener("glorp-player-use", function (e) {
      var u;
      try { u = JSON.parse(e.detail); } catch (x) { return; }
      if (!u || typeof u.id !== "string") return;
      using = using.then(function () { return GM.getValue(SAVE_USE_KEY, {}); }).then(function (map) {
        var now = Date.now(), next = {};
        map = map && typeof map === "object" ? map : {};
        for (var id in map) if (map[id] && now - map[id].at < 30000) next[id] = map[id];
        if (typeof u.bytes === "number") next[u.id] = { bytes: u.bytes, at: now };
        else delete next[u.id];
        sendUse(next);
        return GM.setValue(SAVE_USE_KEY, next);
      }).catch(function () {});
    });
    Promise.resolve(GM.getValue(SAVE_USE_KEY, {})).then(sendUse).catch(function () {});
    // A setting picked in the player's own menu: into Glorp's settings for this browser (only
    // the players' own keys, each checked), then to every player.
    var setting = Promise.resolve();
    var SETTABLE = {
      playerCatchUp: playerCatchUpOk,
      playerDelay: function (v) { return Object.prototype.hasOwnProperty.call(PLAYER_BEHIND, v); },
      playerSaveAt: function (v) { return PLAYER_SAVE_MB.indexOf(v) >= 0; },
      playerSaveDisk: function (v) { return typeof v === "boolean"; },
      playerRewind: playerRewindOk
    };
    document.addEventListener("glorp-player-set", function (e) {
      var asked, changes = {};
      try { asked = JSON.parse(e.detail); } catch (x) { return; }
      Object.keys(asked || {}).forEach(function (k) { if (SETTABLE[k] && SETTABLE[k](asked[k])) changes[k] = asked[k]; });
      if (!Object.keys(changes).length) return;
      local = Object.assign({}, local, changes);
      send();
      setting = setting.then(function () { return GM.getValue("glorp", null); }).then(function (stored) {
        return GM.setValue("glorp", stateWith(stored && typeof stored === "object" ? stored : null, { settings: {}, local: changes }));
      }).catch(function () {});
    });
    if (typeof GM_addValueChangeListener !== "undefined") GM_addValueChangeListener(SAVE_USE_KEY, function (name, before, after) { sendUse(after); });
    // Linkers' page lets no inline script in, and Glorp plays its stream with hls.js of its own
    // (the @require): the page part runs here, in the userscript's world.
    if (kind === "linkers") glorpPlayerPage(kind);
    else {
      var script = document.createElement("script");
      script.textContent = PLAYER_PAGE.map(String).join("\n") + "\nglorpPlayerPage(" + JSON.stringify(kind) + ");";
      (document.head || document.documentElement).appendChild(script);
      script.remove();
    }
    function send() {
      document.dispatchEvent(new CustomEvent("glorp-player-config", { detail: JSON.stringify(playerConfig(local)) }));
    }
    Promise.resolve(GM.getValue("glorp", null)).then(function (saved) {
      local = (saved && saved.local) || {};
      send();
    }).catch(function () {});
    if (typeof GM_addValueChangeListener !== "undefined") {
      GM_addValueChangeListener("glorp", function (name, before, after) {
        local = (after && after.local) || {};
        send();
      });
    }
  }
  var PLAYER_KIND = { "player.kick.com": "kick", "player.angelthump.com": "at" }[location.hostname] ||
    (location.hostname === "linkers.ooo" && location.pathname.indexOf("/streaming/embed/player/") === 0 ? "linkers" : null);
  if (PLAYER_KIND) { playerFrame(PLAYER_KIND); return; }

  // ---- Sync ---------------------------------------------------------------
  // Settings sync through the Glorp API (server/README.md), tied to a destiny.gg
  // account, as in the app. "Sync with destiny.gg" opens destiny.gg's sign-in in
  // a new tab with the hash of a secret made here, then asks the server every 2 s
  // for this browser's token. The token is kept in the script's own storage
  // (state.local.sync, GM storage), never in the page's. The settings go as plain
  // JSON over HTTPS; the server can read them.
  var API = "https://glorp-api.strawwaffle.dev";
  var SYNC_EVERY = 5 * 60000;
  var CLAIM_EVERY = 2000;
  var CLAIM_FOR = 10 * 60000;
  var DISCONNECTED = "this browser was disconnected; sync with destiny.gg to connect it again";
  var syncTimer = null;
  var lastSync = null; // what the last step did: { ok, at, error, deleted }
  var lastSyncRun = 0;
  var nextLogin = null; // { secret, url }, made ahead so the click opens the tab at once
  var claiming = null; // { secret, until, started }
  function syncInfo() { return state.local.sync && state.local.sync.token ? state.local.sync : null; }
  function toHex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); }
  function request(method, url, body, token) {
    var headers = {};
    if (body) headers["content-type"] = "application/json";
    if (token) headers.authorization = "Bearer " + token;
    return new Promise(function (resolve, reject) {
      // No cookies: Glorp's API signs in with its own token, and nothing else asked here needs one.
      GM.xmlHttpRequest({
        method: method, url: url, data: body, headers: headers, anonymous: true,
        onload: function (r) { resolve({ status: r.status, text: r.responseText }); },
        onerror: function () { reject(new Error("network")); },
        ontimeout: function () { reject(new Error("timeout")); },
        timeout: 15000,
      });
    });
  }
  /** Each setting the newer of the two. */
  function merge(mine, theirs) {
    var out = {};
    Object.keys(mine).forEach(function (k) { out[k] = mine[k]; });
    Object.keys(theirs || {}).forEach(function (k) { if (!out[k] || (theirs[k].t || 0) > (out[k].t || 0)) out[k] = theirs[k]; });
    return out;
  }
  /** The same settings read the same, whatever order their keys came in. */
  function canon(x) {
    if (Array.isArray(x)) return "[" + x.map(canon).join(",") + "]";
    if (x && typeof x === "object") return "{" + Object.keys(x).sort().map(function (k) { return JSON.stringify(k) + ":" + canon(x[k]); }).join(",") + "}";
    return JSON.stringify(x);
  }
  function prepareLogin() {
    if (nextLogin) return Promise.resolve(nextLogin);
    var secret = toHex(crypto.getRandomValues(new Uint8Array(32)));
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret)).then(function (d) {
      nextLogin = nextLogin || { secret: secret, url: API + "/sync/login?claim=" + toHex(d) };
      return nextLogin;
    });
  }
  /** On the button's click, so the browser lets the tab open. */
  function startLogin() {
    if (!nextLogin) return false;
    var login = nextLogin;
    nextLogin = null;
    window.open(login.url, "_blank");
    diag("sync", "sign-in started");
    claiming = { secret: login.secret, until: Date.now() + CLAIM_FOR, started: false };
    lastSync = null;
    renderSync();
    setTimeout(pollClaim, CLAIM_EVERY);
    return true;
  }
  function cancelLogin() { claiming = null; renderSync(); }
  function pollClaim() {
    var c = claiming;
    if (!c) return Promise.resolve();
    var stop = function (why) { diag("sync", "sign-in failed: " + why); claiming = null; lastSync = { ok: false, at: Date.now(), error: why }; renderSync(); };
    if (Date.now() > c.until) { stop("the sign-in took too long; try again"); return Promise.resolve(); }
    return request("POST", API + "/sync/claim", JSON.stringify({ claim: c.secret })).then(function (r) {
      if (claiming !== c) return;
      if (r.status === 200) {
        var got = JSON.parse(r.text);
        claiming = null;
        // Connecting: what's there wins over this browser's settings, which were never synced.
        Object.keys(state.settings).forEach(function (k) { state.settings[k] = { v: state.settings[k].v, t: 0 }; });
        state.local.sync = { token: got.token, nick: got.nick || "", paused: false };
        diag("sync", "connected");
        save();
        renderSync();
        return syncNow();
      }
      if (r.status === 202) c.started = true;
      // Before the tab reached the server there is nothing yet; after, the sign-in ended without a token.
      else if (r.status === 404 && c.started) return stop("the sign-in didn't finish; try again");
      setTimeout(pollClaim, CLAIM_EVERY);
    }, function () { if (claiming === c) setTimeout(pollClaim, CLAIM_EVERY); });
  }
  function forgetSync(why) {
    state.local.sync = null;
    save();
    lastSync = why ? { ok: false, at: Date.now(), error: why } : null;
    renderSync();
  }
  function syncSoon() {
    var s = syncInfo();
    if (!s || s.paused) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(syncNow, 1500);
  }
  /** Fetches, keeps the newer of each setting, and sends the result back if it differs; once more after a 409. */
  function syncNow() {
    var s = syncInfo();
    if (!s || s.paused) return Promise.resolve();
    lastSyncRun = Date.now();
    diag("sync", "start");
    var gone = new Error("disconnected");
    var settle = function (got, attempt) {
      var theirs = (got && got.data) || {};
      var merged = merge(state.settings, theirs);
      state.settings = merged;
      save();
      apply();
      if (canon(merged) === canon(theirs)) return Promise.resolve();
      return request("PUT", API + "/sync", JSON.stringify({ data: merged, version: got.version || 0 }), s.token).then(function (r) {
        if (r.status === 409 && attempt === 0) { diag("sync", "conflict (409), merging again"); return settle(JSON.parse(r.text), 1); }
        if (r.status === 409) throw new Error("another device was saving at the same time; trying again soon");
        if (r.status === 401) throw gone;
        if (r.status !== 200) throw new Error("server " + r.status);
      });
    };
    return request("GET", API + "/sync", null, s.token).then(function (r) {
      if (r.status === 401) throw gone;
      if (r.status !== 200) throw new Error("server " + r.status);
      return settle(JSON.parse(r.text), 0);
    }).then(function () {
      diag("sync", "ok");
      lastSync = { ok: true, at: Date.now() };
      renderSync();
    }).catch(function (e) {
      diag("sync", "failed: " + (e === gone ? "disconnected (401)" : String(e.message || e).slice(0, 100)));
      if (e === gone) return forgetSync(DISCONNECTED);
      lastSync = { ok: false, at: Date.now(), error: String(e.message || e) };
      // Again in a minute rather than in five.
      lastSyncRun = Date.now() - SYNC_EVERY + 60000;
      renderSync();
    });
  }
  /** Pausing stops syncing in this browser only; it stays connected. */
  function pauseSync(on) {
    var s = syncInfo();
    if (!s) return Promise.resolve();
    s.paused = on;
    save();
    renderSync();
    return on ? Promise.resolve() : syncNow();
  }
  /** Deletes the account's settings on the server, and pauses here so they aren't sent straight back. */
  function deleteSynced() {
    var s = syncInfo();
    if (!s) return Promise.resolve();
    return request("DELETE", API + "/sync/data", null, s.token).then(function (r) {
      if (r.status === 401) return forgetSync(DISCONNECTED);
      if (r.status !== 200) throw new Error("server " + r.status);
      var now = syncInfo();
      if (now) { now.paused = true; save(); }
      lastSync = { ok: true, at: Date.now(), deleted: true };
      renderSync();
    }).catch(function (e) {
      lastSync = { ok: false, at: Date.now(), error: "couldn't delete them (" + (e.message || e) + ")" };
      renderSync();
    });
  }
  /** The server forgets this browser's token; the settings here stay as they are. */
  function disconnectSync() {
    var s = syncInfo();
    if (!s) return Promise.resolve();
    forgetSync(null);
    // Offline, the token is forgotten here anyway, and the server drops it after 180 days unused.
    return request("POST", API + "/sync/logout", null, s.token).then(function () {}, function () {});
  }
  /** While the tab shows: a pull every 5 minutes, and on coming back to it after longer. Nothing while hidden. */
  function keepSyncing() {
    var due = guard("sync timer", function () { if (!document.hidden && Date.now() - lastSyncRun >= SYNC_EVERY) syncNow(); });
    setInterval(due, 30000);
    document.addEventListener("visibilitychange", due);
  }

  // ---- Themes ---------------------------------------------------------------
  // The app's colours by role (Theme.kt). The site's stylesheet uses a handful
  // of colours for each role; every rule using one gets the theme's colour instead.
  var THEMES = {
    // Glorp's own, from its homepage: near-black green and lime, or pale green.
    Glorp: { bg: "#0a0f08", surface: "#131b10", raised: "#1b2716", action: "#b7fa44", text: "#eef6e4", dim: "#9eb38c", green: "#8bd450", mention: "#1f2b0f", tagged: "#1b2716", faint: "#5d7249", mentionBar: "#b7fa44", page: "#0a0f08", card: "#131b10", bar: "#131b10", onBar: "#eef6e4", actionBg: "#263a10", actionFill: "#3d6b14" },
    GlorpLight: { light: true, bg: "#fbfef5", surface: "#eef6e2", raised: "#d3e5bb", action: "#3f7d12", text: "#1c2a12", dim: "#5d7249", green: "#4e8f1a", mention: "#eaf7d0", tagged: "#eef6e2", faint: "#9eb38c", mentionBar: "#78b52a", page: "#eef6e2", card: "#fbfef5", bar: "#4e8f1a", onBar: "#ffffff", actionBg: "#e3f5c4", actionFill: "#3f7d12" },
    // destiny.gg around 2022: near-black chat, the old header's blue-grey, cyan links, subscriber blue.
    // On bigscreen, as the site had it until 2024: the page #282828, the header's blue-grey gradient,
    // the stream on near-black, and with nothing playing a sign-off written across it (barGradient,
    // stream, backdropText: see bigscreenExtras).
    DestinyClassic: { bg: "#111111", surface: "#181818", raised: "#2b2b2b", action: "#12a0cb", text: "#dbdbdb", dim: "#8c8c8c", green: "#6ca528", mention: "#1c2733", tagged: "#181818", faint: "#555555", mentionBar: "#839cb3", field: "#181818", fieldBorder: "#2b2b2b", page: "#282828", card: "#3c4754", bar: "#607286", onBar: "#ffffff", actionBg: "#16323d", actionFill: "#12a0cb",
      barGradient: "linear-gradient(90deg,#849eb5,#30394a)", stream: "#030303",
      backdropText: "Ripperino Cappuccino Poppuccino Hoppuccino Moppuccino Dappuccino Kappaccino Appuccino Al Pacino, My Duderinos" },
    // Aerith's: cream and brown or slate, a sky-blue bar, teal for mentions, buttons on round tiles.
    AerithLight: { light: true, bg: "#faf8e8", surface: "#efecd8", raised: "#dcd6b8", action: "#308fd6", text: "#5a4a38", dim: "#918168", green: "#55a637", mention: "#e4f6f0", tagged: "#efe9d2", faint: "#b3a68a", mentionBar: "#6de1c1", tile: "#efecd8", field: "#ffffff", fieldBorder: "#b3a68a", dash: "#dcd6b8", page: "#efe9d2", card: "#faf8e8", bar: "#6fb4ec", onBar: "#ffffff", actionBg: "#e2f0fb", actionFill: "#308fd6" },
    AerithDark: { bg: "#2b3444", surface: "#1f2a3c", raised: "#3b444e", action: "#7bc3e9", text: "#f1ecda", dim: "#b6ae98", green: "#85d28b", mention: "#27463f", tagged: "#243040", faint: "#717888", mentionBar: "#6de1c1", tile: "#243040", field: "#1a2332", fieldBorder: "#6fb4ec", dash: "#3b4658", page: "#1f2a3c", card: "#2b3444", bar: "#3f6f9e", onBar: "#f3eedc", actionBg: "#2c4a66", actionFill: "#3f6f9e" },
  };
  // "Destiny" (destiny.gg) is the site as it is: picking it here syncs it to the app.
  var THEME_LABELS = [["", "Leave the site as it is"], ["Glorp", "Glorp dark"], ["GlorpLight", "Glorp light"], ["Destiny", "destiny.gg"], ["DestinyClassic", "destiny.gg (classic)"], ["AerithLight", "Aerith light"], ["AerithDark", "Aerith dark"]];
  // chat-gui's colours (abstracts/_vars.scss) and the role each plays.
  var ROLES = {
    "rgb(8, 8, 8)": "bg", "rgb(3, 3, 3)": "bg", "rgb(17, 17, 17)": "bg", "rgb(0, 0, 0)": "bg",
    "rgb(21, 21, 21)": "surface", "rgb(34, 34, 34)": "surface", "rgb(51, 51, 51)": "raised", "rgb(35, 35, 35)": "tagged",
    "rgb(222, 222, 222)": "text", "rgb(185, 185, 185)": "text", "rgb(255, 247, 249)": "text", "rgb(220, 220, 220)": "text",
    "rgb(153, 153, 153)": "dim", "rgb(131, 131, 131)": "dim", "rgb(102, 102, 102)": "dim",
    "rgb(6, 38, 62)": "mention", "rgb(2, 194, 255)": "action", "rgb(74, 142, 204)": "action", "rgb(79, 177, 244)": "action",
    "rgb(108, 165, 40)": "green",
    // The rest of the site (web.css): Radix's grey and blue scales.
    "rgb(17, 17, 19)": "page", "rgb(24, 25, 27)": "card", "rgb(33, 34, 37)": "hover",
    "rgb(39, 42, 45)": "raised", "rgb(46, 49, 53)": "raised", "rgb(54, 58, 63)": "raised", "rgb(67, 72, 78)": "faint",
    "rgb(90, 97, 105)": "dim", "rgb(105, 110, 119)": "dim", "rgb(119, 123, 132)": "dim", "rgb(175, 179, 186)": "dim",
    "rgb(237, 238, 240)": "text", "rgb(0, 144, 255)": "action", "rgb(112, 184, 255)": "action", "rgb(59, 158, 255)": "action",
    "rgb(13, 40, 71)": "actionBg", "rgb(0, 51, 98)": "actionBg", "rgb(17, 25, 39)": "actionBg", "rgb(64, 64, 64)": "faint", "rgb(65, 65, 65)": "faint",
  };
  var COLOUR_PROPS = ["color", "background-color", "border-color", "border-top-color", "border-bottom-color", "border-left-color", "border-right-color", "outline-color", "fill"];
  var themeRules = null; // [selector, prop, role][], read once from the site's stylesheets
  // chat-gui's own rules (chat.css) for chat's lines, menus and message box, so a theme
  // colours chat's text even when the site's stylesheet can't be read. The read rules
  // come after these, so where they're read these change nothing.
  var CHAT_RULES = [
    [".msg-chat", "color", "text"], [".msg-chat .user", "color", "text"], [".msg-chat .time", "color", "faint"],
    [".msg-chat .greentext", "color", "green"], [".msg-command,.msg-error,.msg-info,.msg-status", "color", "text"],
    [".chat-combo", "color", "text"], [".chat-combo .combo", "color", "dim"], [".chat-combo .hit", "color", "text"], [".msg-continue .text:before", "color", "faint"],
    [".msg-highlight", "color", "text"], [".msg-highlight", "background-color", "mention"],
    [".msg-own", "color", "text"], [".msg-own", "background-color", "surface"],
    [".chat-output:not(.chat-win-main) .msg-historical", "color", "text"], [".chat-output:not(.chat-win-main) .msg-historical", "background-color", "surface"],
    ["#chat-input-control", "color", "text"], ["#chat-input-control", "background-color", "bg"], ["#chat-input-control", "border-color", "surface"],
    ["#chat-input-control::placeholder", "color", "faint"],
    [".form-control", "color", "text"], [".form-control", "background-color", "bg"], [".form-control:focus", "color", "text"],
    [".form-control[disabled],.form-control[readonly],.form-control::placeholder", "color", "faint"],
    [".chat-menu .chat-menu-inner", "background-color", "surface"], [".toolbar h5", "color", "dim"],
    ["#chat-whisper-users .empty", "color", "dim"], [".conversation .conversation__user", "color", "text"],
    [".conversation .conversation__time", "color", "dim"], [".conversation .conversation__preview", "color", "dim"],
    ["#chat-whisper-unread-indicator", "color", "text"], ["#chat", "color", "dim"], ["a", "color", "action"], ["a:hover,a:focus", "color", "action"],
  ];
  var themeReads = 0;

  function readThemeRules() {
    if (themeRules) return Promise.resolve(themeRules);
    var out = [], failed = false;
    themeReads++;
    function walk(rules) {
      Array.prototype.forEach.call(rules, function (r) {
        if (r.cssRules && !r.selectorText) { walk(r.cssRules); return; }
        if (!r.style || !r.selectorText) return;
        COLOUR_PROPS.forEach(function (p) {
          var v = r.style.getPropertyValue(p);
          var role = v && ROLES[v.trim()];
          if (role) out.push([r.selectorText, p, role]);
        });
      });
    }
    var pending = [];
    Array.prototype.forEach.call(document.styleSheets, function (sheet) {
      try { walk(sheet.cssRules); } catch (e) {
        // A stylesheet from another origin: read again through a sheet of our own.
        if (sheet.href) pending.push(request("GET", sheet.href).then(function (r) {
          if (r.status < 200 || r.status >= 300) throw new Error("status " + r.status);
          walkText(r.text, walk);
        }).catch(function () { failed = true; }));
      }
    });
    return Promise.all(pending).then(function () {
      var rules = (/^\/(embed\/)?chat/.test(location.pathname) ? CHAT_RULES : []).concat(out);
      // Nothing read where a sheet couldn't be: asked for again on the next try (applyTheme).
      if (out.length || !failed) themeRules = rules;
      return rules;
    });
  }
  /** Walks the rules of the stylesheet [text] with [walk]. */
  function walkText(text, walk) {
    try {
      var own = new CSSStyleSheet(); own.replaceSync(text); walk(own.cssRules);
    } catch (e) {
      // A script manager's sandbox that can't build a sheet: a style element that applies to nothing.
      var s = document.createElement("style");
      s.media = "not all"; s.textContent = text;
      (document.head || document.documentElement).appendChild(s);
      try { walk(s.sheet.cssRules); } finally { s.remove(); }
    }
  }

  // ---- Chat over the stream (bigscreen) ----------------------------------------
  // As the app does it sideways: the stream the whole width, chat over its
  // side (the site's own side and width), the lines outlined so they read on
  // any picture, and a background from clear to dark. Only where bigscreen
  // puts chat beside the stream; stacked (narrow or upright) it's left alone.
  // This browser only (state.local), like the app, where it doesn't sync either.
  var overlayStyle = document.createElement("style");
  var SIDE_BY_SIDE_QUERY = "(orientation: landscape) and (min-width: 40.0625rem)";
  var SIDE_BY_SIDE = "@media " + SIDE_BY_SIDE_QUERY;
  // The chat frame's own media queries measure the frame (a narrow column), so it
  // asks bigscreen's page, which is the same site, and follows it as it's resized.
  var sideBySide = null;
  function parentSideBySide() {
    if (sideBySide) return sideBySide.matches;
    try {
      sideBySide = window.parent.matchMedia(SIDE_BY_SIDE_QUERY);
      sideBySide.addEventListener("change", applyOverlay);
      return sideBySide.matches;
    } catch (e) { return false; }
  }
  // When chat's message area fades: the mouse is elsewhere, nothing is typed, no menu is open.
  var FADED = "html:not(:hover):not(:has(#chat-input-control:not(:placeholder-shown))):not(:has(.chat-menu.active))";
  // The OBS chat overlay's "strong outline": four 1px shadows and a soft glow.
  var OUTLINE = "-1px -1px 0 #000,1px -1px 0 #000,-1px 1px 0 #000,1px 1px 0 #000,0 0 4px #000";
  // How far down the stream's side the site's header reaches, followed as it changes
  // size. In the site's cinema mode the stream covers the header, so chat starts at the top.
  var headerWatch = null;
  var cinemaWatch = null;
  function headerBottom(layout) {
    var panel = layout.querySelector("#stream-panel");
    if (panel && !cinemaWatch && typeof MutationObserver !== "undefined") {
      var wasCinema = panel.classList.contains("stream-panel--theater");
      cinemaWatch = new MutationObserver(function () {
        var now = panel.classList.contains("stream-panel--theater");
        if (now !== wasCinema) { wasCinema = now; applyOverlay(); }
      });
      cinemaWatch.observe(panel, { attributes: true, attributeFilter: ["class"] });
    }
    if (panel && panel.classList.contains("stream-panel--theater")) return 0;
    var head = layout.querySelector("#stream-panel .header, #stream-panel header");
    if (!head) return 0;
    if (!headerWatch && typeof ResizeObserver !== "undefined") {
      var last = -1;
      headerWatch = new ResizeObserver(function () {
        var now = head.offsetHeight;
        if (now !== last) { last = now; applyOverlay(); }
      });
      headerWatch.observe(head);
    }
    return Math.max(0, Math.round(head.getBoundingClientRect().bottom - layout.getBoundingClientRect().top));
  }

  // Lucide's picture-in-picture-2 (ISC), drawn as the bar's own icons are.
  var OVERLAY_ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide"><path d="M21 9V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v10c0 1.1.9 2 2 2h4"></path><rect width="10" height="7" x="12" y="13" rx="2"></rect></svg>';
  var overlayButton = null;
  function mountOverlayButton() {
    if (window.top !== window) return true;
    if (overlayButton) return true;
    var popout = document.querySelector("#chat-controls #popout");
    if (!popout) return !document.getElementById("bigscreen-layout");
    overlayButton = el("button", { type: "button", id: "glorp-overlay", onclick: function () {
      if (!cinemaOn(document)) return; // the overlay is for the site's cinema mode only
      state.local.overlay = state.local.overlay !== true;
      save();
      apply();
    } });
    overlayButton.innerHTML = OVERLAY_ICON;
    popout.parentNode.insertBefore(overlayButton, popout.nextSibling);
    // Beside it: floating chat on and off (only while chat is over the stream), and the
    // layout of several streams (only while there are some).
    floatButton = el("button", { type: "button", id: "glorp-chat-float", onclick: function () {
      state.local.overlayFloat = state.local.overlayFloat !== true;
      save();
      apply();
    } });
    floatButton.innerHTML = FLOAT_ICON;
    overlayButton.parentNode.insertBefore(floatButton, overlayButton.nextSibling);
    layoutButton = el("button", { type: "button", id: "glorp-multi-layout-btn", onclick: function () {
      state.local.multiLayout = LAYOUT_ORDER[(LAYOUT_ORDER.indexOf(multiLayout()) + 1) % LAYOUT_ORDER.length];
      save();
      diag("multi", "layout " + state.local.multiLayout);
      apply();
    } });
    floatButton.parentNode.insertBefore(layoutButton, floatButton.nextSibling);
    // The background behind chat over the stream, at hand (the same as in Glorp's settings).
    shadeInput = el("input", { type: "range", id: "glorp-shade-quick", min: "0", max: "85", step: "5", "aria-label": "Background behind chat",
      oninput: function () {
        state.local.overlayShade = Number(shadeInput.value) / 100;
        shadeInput.title = "Background behind chat: " + shadeText(state.local.overlayShade);
        save();
      } });
    layoutButton.parentNode.insertBefore(shadeInput, layoutButton.nextSibling);
    markOverlayButton();
    return true;
  }
  // Lucide's move (ISC); and the three layouts, drawn the same way (Lucide's layout-panel-top
  // and layout-grid, and a small picture over a large one).
  var LUCIDE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide">';
  var FLOAT_ICON = LUCIDE_SVG + '<path d="M12 2v20"/><path d="m15 19-3 3-3-3"/><path d="m19 9 3 3-3 3"/><path d="M2 12h20"/><path d="m5 9-3 3 3 3"/><path d="m9 5 3-3 3 3"/></svg>';
  var LAYOUT_ICONS = {
    strip: LUCIDE_SVG + '<rect width="18" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/></svg>',
    side: LUCIDE_SVG + '<rect width="12" height="18" x="3" y="3" rx="1"/><rect width="5" height="8" x="16" y="3" rx="1"/><rect width="5" height="8" x="16" y="13" rx="1"/></svg>',
    grid: LUCIDE_SVG + '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/></svg>',
    float: LUCIDE_SVG + '<rect width="20" height="14" x="2" y="5" rx="2"/><rect width="8" height="5" x="12" y="12" rx="1"/></svg>',
  };
  var LAYOUT_NAMES = { strip: "the main stream big, the others under it", side: "the main stream big, the others beside it", grid: "all the same size", float: "floating over the main stream" };
  var LAYOUT_ORDER = ["strip", "side", "grid", "float"];
  var floatButton = null, layoutButton = null, shadeInput = null;
  function markOverlayButton() {
    if (!overlayButton) return;
    var cinema = cinemaOn(document);
    var on = state.local.overlay === true;
    overlayButton.classList.toggle("control--highlight", on && cinema);
    overlayButton.classList.toggle("glorp-overlay-off", !cinema);
    overlayButton.setAttribute("aria-pressed", String(on && cinema));
    overlayButton.setAttribute("aria-disabled", String(!cinema));
    overlayButton.title = !cinema ? "Chat over the stream (in cinema mode)" : on ? "Chat beside the stream" : "Chat over the stream";
    if (floatButton) {
      var floating = state.local.overlayFloat === true;
      floatButton.hidden = !(on && cinema);
      floatButton.classList.toggle("control--highlight", floating);
      floatButton.setAttribute("aria-pressed", String(floating));
      floatButton.title = floating ? "Chat along the stream's side" : "Floating chat: move it by this bar, size it from its edges";
    }
    if (layoutButton) {
      var wrap = document.getElementById("stream-wrap"), now = multiLayout(), next = LAYOUT_ORDER[(LAYOUT_ORDER.indexOf(now) + 1) % LAYOUT_ORDER.length];
      layoutButton.hidden = !(wrap && wrap.querySelector(":scope>.glorp-tile"));
      if (layoutButton.dataset.layout !== now) { layoutButton.dataset.layout = now; layoutButton.innerHTML = LAYOUT_ICONS[now]; }
      layoutButton.title = "Streams: " + LAYOUT_NAMES[now] + ". Click for " + LAYOUT_NAMES[next];
    }
    if (shadeInput) {
      var shade = typeof state.local.overlayShade === "number" ? state.local.overlayShade : 0;
      shadeInput.hidden = !(on && cinema);
      if (document.activeElement !== shadeInput) shadeInput.value = String(Math.round(shade * 100));
      shadeInput.title = "Background behind chat: " + shadeText(shade);
    }
  }
  // Chat over the stream only makes sense with the stream filling the page: the
  // site's cinema mode. [doc] is bigscreen's page (the parent's, from chat's frame).
  function cinemaOn(doc) {
    var panel = doc.getElementById("stream-panel");
    return !!panel && panel.classList.contains("stream-panel--theater");
  }
  var cinemaFollow = null;
  function followCinema(doc) {
    if (cinemaFollow || typeof MutationObserver === "undefined") return;
    var panel = doc.getElementById("stream-panel");
    if (!panel) return;
    var was = cinemaOn(doc);
    cinemaFollow = new MutationObserver(function () { var now = cinemaOn(doc); if (now !== was) { was = now; applyOverlay(); } });
    cinemaFollow.observe(panel, { attributes: true, attributeFilter: ["class"] });
  }


  // ---- Around the stream (bigscreen, chat over the stream) --------------------------
  // Black around the player by default, so the video's own letterbox meets the
  // same black. As experiments: a glow of the stream's colours around the player,
  // or the stream's picture blurred behind it, made from the platform's preview
  // picture (another site's player can't be read), refreshed every few minutes
  // and faded from one picture to the next. A blurred still picture is drawn once,
  // and the fade only changes its opacity, so it costs nothing while watching.
  var AMBIENT_REFRESH = 5 * 60 * 1000;
  var ambient = null; // { layer, faces: [a, b], shown, src, timer, watch }
  function streamPreview() {
    var frame = document.querySelector("#embed iframe");
    var src = frame && frame.src;
    if (!src) return Promise.resolve(null);
    var bucket = Math.floor(Date.now() / AMBIENT_REFRESH); // the picture's own refresh, without asking again in between
    var m = /youtube(?:-nocookie)?\.com\/embed\/([A-Za-z0-9_-]{11})/.exec(src);
    if (m) return Promise.resolve(["https://i.ytimg.com/vi/" + m[1] + "/hqdefault_live.jpg?g=" + bucket, "https://i.ytimg.com/vi/" + m[1] + "/hqdefault.jpg"]);
    m = /player\.twitch\.tv\/.*[?&]channel=([\w]+)/.exec(src);
    if (m) return Promise.resolve(["https://static-cdn.jtvnw.net/previews-ttv/live_user_" + m[1].toLowerCase() + "-640x360.jpg?g=" + bucket]);
    m = /player\.kick\.com\/([\w-]+)/.exec(src);
    if (m) {
      return fetch("https://kick.com/api/v2/channels/" + m[1], { headers: { Accept: "application/json" } }).then(function (r) { return r.json(); }).then(function (c) {
        var t = c && c.livestream && c.livestream.thumbnail;
        var url = t && (typeof t === "string" ? t : t.url || t.src);
        return url ? [url] : null;
      }).catch(function () { return null; });
    }
    return Promise.resolve(null);
  }
  function ambientMode() {
    var m = state.local.ambient;
    return state.local.overlay === true && cinemaOn(document) && (m === "glow" || m === "blur") ? m : null;
  }
  function stopAmbient() {
    if (!ambient) return;
    clearInterval(ambient.timer);
    if (ambient.watch) ambient.watch.disconnect();
    ambient.layer.remove();
    ambient = null;
  }
  function showPicture(urls) {
    if (!ambient) return;
    if (!urls) { ambient.faces.forEach(function (f) { f.style.opacity = "0"; }); ambient.src = null; return; }
    if (urls[0] === ambient.src) return;
    var img = new Image();
    var i = 0;
    img.onload = function () {
      if (!ambient) return;
      ambient.src = urls[0];
      var next = ambient.faces[ambient.shown ^ 1];
      next.style.backgroundImage = "url(\"" + img.src + "\")";
      next.style.opacity = "1";
      ambient.faces[ambient.shown].style.opacity = "0";
      ambient.shown ^= 1;
    };
    img.onerror = function () { if (++i < urls.length) img.src = urls[i]; };
    img.referrerPolicy = "no-referrer";
    img.src = urls[0];
  }
  function refreshAmbient() {
    if (!ambient || document.hidden) return;
    streamPreview().then(showPicture);
  }
  function applyAmbient() {
    var mode = window.top === window ? ambientMode() : null;
    var wrap = document.getElementById("stream-wrap");
    if (!mode || !wrap) { stopAmbient(); return; }
    if (ambient && ambient.mode !== mode) stopAmbient();
    if (ambient) return;
    var faces = [el("div", { "class": "glorp-ambient-face" }), el("div", { "class": "glorp-ambient-face" })];
    var layer = el("div", { id: "glorp-ambient", "class": "glorp-ambient-" + mode, "aria-hidden": "true" }, faces);
    var embed = document.getElementById("embed");
    wrap.insertBefore(layer, embed || wrap.firstChild);
    ambient = { mode: mode, layer: layer, faces: faces, shown: 0, src: null, timer: setInterval(refreshAmbient, 60 * 1000) };
    // A new stream picked: its picture at once.
    if (embed && typeof MutationObserver !== "undefined") {
      ambient.watch = new MutationObserver(function () { refreshAmbient(); placeGlow(); });
      ambient.watch.observe(embed, { subtree: true, childList: true, attributes: true, attributeFilter: ["src"] });
    }
    placeGlow();
    refreshAmbient();
  }
  // The glow sits just behind the player, a little larger than it.
  function placeGlow() {
    if (!ambient || ambient.mode !== "glow") return;
    var embed = document.getElementById("embed"), wrap = document.getElementById("stream-wrap");
    if (!embed || !wrap) return;
    var e = embed.getBoundingClientRect(), w = wrap.getBoundingClientRect();
    var s = ambient.layer.style;
    s.left = (e.left - w.left) + "px"; s.top = (e.top - w.top) + "px"; s.width = e.width + "px"; s.height = e.height + "px";
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden) refreshAmbient(); });

  // Chat meeting the stream: chat stays on the picture, its outer side on the
  // player's side rather than the window's, and its top and bottom within the
  // player's where the player doesn't fill the height. { side, top, bottom } in
  // px from the layout's edges, or null.
  function fitBox(layout) {
    if (state.local.overlayFit !== true || state.local.overlayFloat === true || multiAround()) return null;
    var embed = document.getElementById("embed");
    if (!embed) return null;
    var e = embed.getBoundingClientRect(), l = layout.getBoundingClientRect();
    if (e.width < 2 || e.height < 2) return null;
    var left = layout.classList.contains("chat-left");
    return {
      side: Math.max(0, Math.round(left ? e.left - l.left : l.right - e.right)),
      top: Math.max(0, Math.round(e.top - l.top)),
      bottom: Math.max(0, Math.round(l.bottom - e.bottom)),
    };
  }
  var sizeWatch = null;
  function watchSizes(layout) {
    if (sizeWatch || typeof ResizeObserver === "undefined") return;
    var last = "";
    sizeWatch = new ResizeObserver(function () {
      var embed = document.getElementById("embed");
      var key = embed ? Math.round(embed.getBoundingClientRect().width) + "x" + Math.round(embed.getBoundingClientRect().left) : "";
      placeGlow();
      placeFloatChat();
      if (key !== last) { last = key; if (state.local.overlayFit === true) applyOverlay(); }
    });
    sizeWatch.observe(layout);
    var embed = document.getElementById("embed");
    if (embed) sizeWatch.observe(embed);
    // Chat moved to the other side: the player moves too.
    if (typeof MutationObserver !== "undefined") {
      var wasLeft = layout.classList.contains("chat-left");
      new MutationObserver(function () {
        var now = layout.classList.contains("chat-left");
        if (now !== wasLeft) { wasLeft = now; if (state.local.overlayFit === true) applyOverlay(); }
      }).observe(layout, { attributes: true, attributeFilter: ["class"] });
    }
  }

  // In bigscreen's chat frame: how tall the message box is, with the space above it
  // (#chat-input-frame less the tools row), as --glorp-box on the page, followed as
  // the box grows with what's typed. A ResizeObserver on the box only: nothing runs
  // until its size changes.
  var boxWatch = null;
  function watchMessageBox() {
    if (boxWatch) return;
    var frame = document.getElementById("chat-input-frame"), tools = document.getElementById("chat-tools-wrap");
    if (!frame || !tools || typeof ResizeObserver === "undefined") return;
    var last = -1;
    boxWatch = new ResizeObserver(function () {
      var h = Math.max(0, frame.offsetHeight - tools.offsetHeight);
      if (h !== last) { last = h; document.documentElement.style.setProperty("--glorp-box", h + "px"); }
    });
    boxWatch.observe(frame);
  }

  // In bigscreen's chat frame: how far down chat the page's bar and embed list reach.
  var barsWatch = null;
  function barsBelow() {
    try {
      var d = window.parent.document;
      var panel = d.getElementById("chat-panel"), bar = d.getElementById("chat-controls"), list = d.getElementById("chat-panel-embeds");
      if (!panel || !bar) return 0;
      if (!barsWatch && typeof ResizeObserver !== "undefined") {
        var last = -1;
        barsWatch = new ResizeObserver(function () { var h = list ? list.offsetHeight : 0; if (h !== last) { last = h; applyOverlay(); } });
        barsWatch.observe(bar);
        if (list) barsWatch.observe(list);
      }
      var bottom = bar.getBoundingClientRect().bottom;
      if (list && getComputedStyle(list).display !== "none") bottom = Math.max(bottom, list.getBoundingClientRect().bottom);
      return Math.max(0, Math.round(bottom - panel.getBoundingClientRect().top));
    } catch (e) { return 0; }
  }

  // Chat over the stream, Alt held: clicks and the wheel go through chat to the
  // player under it, and chat dims. The same for players of Glorp's own beside the main one
  // ("Several streams at once"): their bars step aside, floating ones let clicks through. Marked on bigscreen's page (<html data-glorp-pass>),
  // which both it and chat's frame can reach; the CSS that acts on it is the overlay's.
  // Alt is heard as a key while one of the two has focus, and from the mouse otherwise
  // (a mouse event says whether Alt is down): once the player has taken focus, its keys
  // aren't ours, so a moment after it does chat takes the mouse again, and Alt still
  // held lets it through again at the next move. Alt with Ctrl (AltGr on Windows) and
  // Alt with another key (a shortcut) aren't it. Nothing runs between events.
  var pass = { used: false, timer: null };
  function passDoc() { try { return window.top.document; } catch (e) { return null; } }
  function passAllowed() {
    var d = passDoc();
    if (!d || !d.getElementById("bigscreen-layout")) return false;
    // Chat over the stream, or players of Glorp's own beside the main one.
    return (state.local.overlay === true && cinemaOn(d)) || !!d.querySelector("#stream-wrap>.glorp-tile");
  }
  function passOn() { var d = passDoc(); return !!d && d.documentElement.hasAttribute("data-glorp-pass"); }
  /** Alt's release can't reach us: the player (or another window) has the keys. */
  function keysElsewhere() {
    var d = passDoc();
    if (!d || !d.hasFocus()) return true;
    var f = d.activeElement;
    return !!f && f.tagName === "IFRAME" && !f.closest("#chat-panel");
  }
  function setPass(on) {
    clearTimeout(pass.timer); pass.timer = null;
    if (on && !passAllowed()) on = false;
    var d = passDoc();
    if (d && on !== passOn()) d.documentElement.toggleAttribute("data-glorp-pass", on);
    // Heard only from the mouse: chat takes it back in a moment, to look again.
    if (on && keysElsewhere()) pass.timer = setTimeout(function () { setPass(false); }, 800);
  }
  function watchPassthrough() {
    if (window.top !== window && !/^\/embed\/chat/.test(location.pathname)) return;
    document.addEventListener("keydown", function (e) {
      if (e.key === "Alt" && !e.ctrlKey && !e.metaKey) { if (!passOn() && passAllowed()) { pass.used = true; setPass(true); } }
      else if (passOn()) setPass(false);
    }, true);
    document.addEventListener("keyup", function (e) {
      if (e.key !== "Alt") return;
      // Alt alone would open Firefox's menu bar as it's let go.
      if (pass.used) { e.preventDefault(); pass.used = false; }
      setPass(false);
    }, true);
    document.addEventListener("mousemove", function (e) {
      var want = e.altKey && !e.ctrlKey && !e.metaKey;
      if (want !== passOn()) setPass(want);
    }, true);
    window.addEventListener("blur", function () {
      if (passOn() && !pass.timer) pass.timer = setTimeout(function () { setPass(false); }, 800);
    });
  }
  watchPassthrough();

  // The event bar's tiles (subscriptions, donations) are painted by chat as a
  // gradient that shows how long each has left, set on the tile itself and redrawn
  // as time passes: in the overlay its two greys become see-through, as they're drawn.
  // A rainbow-bordered tile keeps its own, its rainbow lying under it.
  var eventGlass = null;
  function glassTile(t) {
    var st = t.getAttribute("style") || "";
    if (!/rgb\((40, 40, 40|21, 21, 21)\)|#282828|#151515/i.test(st) || t.closest(".rainbow-border")) return;
    t.setAttribute("style", st.replace(/rgb\(40, 40, 40\)|#282828/gi, "rgba(70, 70, 70, 0.6)").replace(/rgb\(21, 21, 21\)|#151515/gi, "rgba(0, 0, 0, 0.5)"));
  }
  function glassEvents() {
    var bar = document.getElementById("chat-event-bar");
    if (!bar || eventGlass || typeof MutationObserver === "undefined") return;
    var each = function () { if (overlayStyle.textContent.indexOf("#chat-event-bar{background:transparent") >= 0) bar.querySelectorAll(".event-contents").forEach(glassTile); };
    eventGlass = new MutationObserver(each);
    eventGlass.observe(bar, { subtree: true, childList: true, attributes: true, attributeFilter: ["style"] });
    each();
  }
  function applyOverlay() {
    var on = state.local.overlay === true;
    var shade = typeof state.local.overlayShade === "number" ? state.local.overlayShade : 0;
    var inFrame = window.top !== window;
    var bigscreenFrame = inFrame && /^\/embed\/chat/.test(location.pathname) && /[?&]follow=%2Fbigscreen|[?&]follow=\/bigscreen/.test(location.search);
    var cinema = false;
    try { followCinema(inFrame ? window.parent.document : document); cinema = cinemaOn(inFrame ? window.parent.document : document); } catch (e) { cinema = false; }
    markOverlayButton();
    // The button only where the overlay can be: chat beside the stream. Outside
    // cinema mode it's there but greyed out.
    // The site's "Cinema Mode" button holds its label as bare text in a bar 2rem high, and
    // with chat narrow (with Glorp's buttons in the bar too) it wrapped onto a second line
    // that spilled out of the bar. It stays on one line; in a bar under 320px only its
    // icon shows (its title still says what it is), and if even that is too wide it's
    // cut off rather than pushing the bar's other buttons out.
    var button = inFrame ? "" : ":is(#glorp-overlay,#glorp-chat-float,#glorp-multi-layout-btn){display:none}" +
      SIDE_BY_SIDE + "{:is(#glorp-overlay,#glorp-chat-float,#glorp-multi-layout-btn):not([hidden]){display:flex}}" +
      "#glorp-shade-quick{display:none;flex:none;width:72px;margin:0 6px;cursor:pointer}" + SIDE_BY_SIDE + "{#glorp-shade-quick:not([hidden]){display:block}}" +
      "#glorp-overlay.glorp-overlay-off{opacity:.35;cursor:default}:where(.glorp-chat-grip){display:none}" +
      // Something being moved or sized: the pointer isn't lost over a player or chat.
      "html.glorp-moving iframe{pointer-events:none !important}html.glorp-moving{cursor:grabbing}" +
      "#chat-controls{container-type:inline-size}#chat-controls #theater-mode{white-space:nowrap;min-width:0;overflow:hidden}" +
      "@container (max-width: 320px){#chat-controls #theater-mode{font-size:0}#chat-controls #theater-mode svg{margin-inline-end:0}}";
    if (!inFrame) applyAmbient();
    if (!on || !cinema) { overlayStyle.textContent = button; return; }
    var layout = document.getElementById("bigscreen-layout");
    if (!inFrame && layout) {
      watchSizes(layout);
      var fit = fitBox(layout);
      var top = headerBottom(layout);
      var floating = state.local.overlayFloat === true;
      if (floating) mountFloatChat(layout);
      // Bigscreen's page: chat lifts out of the row and lies over the stream's side,
      // below the site's header so its buttons stay reachable.
      overlayStyle.textContent = SIDE_BY_SIDE + "{" +
        "#bigscreen-layout{position:relative}" +
        (floating ?
          // Floating: where it was put, any size, moved by its bar and sized from its bottom corners.
          "#bigscreen-layout>#chat-panel{position:absolute;left:var(--glorp-cx);top:var(--glorp-cy);width:var(--glorp-cw) !important;height:var(--glorp-ch);right:auto;bottom:auto;min-width:0;z-index:20;background:transparent !important}" +
          "#bigscreen-layout>#chat-panel:hover{outline:1px solid rgba(255,255,255,.25)}" +
          "#chat-panel>#chat-panel-resize-bar{display:none}" +
          "#chat-panel>#chat-controls{cursor:move}#chat-panel>#chat-controls :is(button,a){cursor:pointer}" +
          // Chat's sides don't matter while it floats: no swapping them.
          "#chat-controls>#swap{display:none !important}" +
          // Sized from every edge and corner, as a window is; the bottom corners marked while the mouse is on chat.
          ".glorp-chat-grip{display:block;position:absolute;z-index:6;touch-action:none}" +
          ".glorp-chat-grip:is([data-edge=n],[data-edge=s]){left:8px;right:8px;height:8px;cursor:ns-resize}" +
          ".glorp-chat-grip:is([data-edge=e],[data-edge=w]){top:8px;bottom:8px;width:8px;cursor:ew-resize}" +
          ".glorp-chat-grip[data-edge=n]{top:-4px}.glorp-chat-grip[data-edge=s]{bottom:-4px}.glorp-chat-grip[data-edge=e]{right:-4px}.glorp-chat-grip[data-edge=w]{left:-4px}" +
          ".glorp-chat-grip[data-edge$=e]:not([data-edge=e]),.glorp-chat-grip[data-edge$=w]:not([data-edge=w]){width:14px;height:14px}" +
          ".glorp-chat-grip:is([data-edge=ne],[data-edge=nw]){top:-7px}.glorp-chat-grip:is([data-edge=se],[data-edge=sw]){bottom:-7px}" +
          ".glorp-chat-grip:is([data-edge=ne],[data-edge=se]){right:-7px}.glorp-chat-grip:is([data-edge=nw],[data-edge=sw]){left:-7px}" +
          ".glorp-chat-grip:is([data-edge=nw],[data-edge=se]){cursor:nwse-resize}.glorp-chat-grip:is([data-edge=ne],[data-edge=sw]){cursor:nesw-resize}" +
          ".glorp-chat-grip:is([data-edge=se],[data-edge=sw])::after{content:'';position:absolute;inset:3px;border:0 solid rgba(255,255,255,.7);border-bottom-width:2px;opacity:0;transition:opacity .2s}" +
          ".glorp-chat-grip[data-edge=se]::after{border-right-width:2px}.glorp-chat-grip[data-edge=sw]::after{border-left-width:2px}" +
          "#chat-panel:hover>.glorp-chat-grip::after,html.glorp-moving .glorp-chat-grip::after{opacity:1}" :
          "#bigscreen-layout>#chat-panel{position:absolute;top:" + (fit ? Math.max(top, fit.top) : top) + "px;bottom:" + (fit ? fit.bottom : 0) + "px;right:" + (fit ? fit.side : 0) + "px;z-index:20;background:transparent !important}" +
          "#bigscreen-layout.chat-left>#chat-panel{right:auto;left:" + (fit ? fit.side : 0) + "px}") +
        // Black around the player, the same black as the video's own letterbox.
        "#stream-panel,#stream-wrap,#stream-panel .stream-panel__backdrop{background-color:#000 !important}" +
        "#stream-panel:not(.stream-panel--theater) #stream-wrap{position:relative}" +
        "#glorp-ambient{position:absolute;inset:0;z-index:2;pointer-events:none;overflow:hidden}" +
        "#glorp-ambient.glorp-ambient-glow{inset:auto;overflow:visible}" +
        "#glorp-ambient .glorp-ambient-face{position:absolute;inset:0;background:center/cover no-repeat;opacity:0;transition:opacity 4s ease;will-change:opacity}" +
        "#glorp-ambient.glorp-ambient-blur .glorp-ambient-face{transform:scale(1.15);filter:blur(48px) brightness(.5) saturate(1.3)}" +
        "#glorp-ambient.glorp-ambient-glow .glorp-ambient-face{transform:scale(1.3);filter:blur(70px) brightness(.9) saturate(1.6)}" +
        "#chat-wrap,#chat-wrap iframe{background:transparent !important}" +
        // The bar over chat, and the embed list under it, lie over
        // chat's top (its lines run up behind them) and show only while the mouse is on chat.
        "#chat-panel>#chat-controls{position:absolute;top:0;left:0;right:0;z-index:5;background-color:rgba(0,0,0,.8) !important;border-bottom-color:transparent !important;transition:opacity .2s}" +
        "#chat-panel>#chat-panel-embeds{position:absolute;top:2rem;left:0;right:0;z-index:5;transition:opacity .2s}" +
        "#chat-panel:not(:hover)>:is(#chat-controls,#chat-panel-embeds){opacity:0}" +
        "#chat-panel-embeds{background-color:rgba(0,0,0,.8) !important}" +
        // Alt held: everything goes through chat to the player.
        "#bigscreen-layout>#chat-panel{transition:opacity .15s}" +
        "html[data-glorp-pass] #bigscreen-layout>#chat-panel{opacity:.35}" +
        "html[data-glorp-pass] #bigscreen-layout>#chat-panel,html[data-glorp-pass] #bigscreen-layout>#chat-panel *{pointer-events:none !important}" +
        "}" + button;
      placeGlow(); // the player may have moved
      placeFloatChat();
    } else if (bigscreenFrame && parentSideBySide()) {
      glassEvents();
      watchMessageBox();
      var picked = pickedTheme();
      // Bigscreen's chat frame: see-through, its lines outlined. Rainbow names are a
      // gradient clipped to the letters, which a text shadow would paint over: they
      // get a drop shadow on the finished name instead.
      overlayStyle.textContent =
        // Chat's menus (emotes, whispers, settings, Glorp's) start below the bar and
        // embed list that lie over chat's top, so their own tops stay reachable.
        ".chat-menu{top:" + barsBelow() + "px !important}" +
        // An open whisper's tabs (shown only then) sit at chat's top too, and so does
        // the bar of subscriptions and donations: see-through, its tiles dimmed glass.
        "#chat-windows-select,#chat-event-bar{margin-top:" + barsBelow() + "px}" +
        // A poll, and the pinned message with its close and show buttons, come next:
        // whichever is topmost starts below the bar too (whisper tabs are hidden by
        // an inline display:none, the event bar is hidden while empty).
        "#chat:not(:has(>#chat-windows-select:not([style*=none]):not(:empty),>#chat-event-bar:not(:empty)))>#chat-poll-frame{margin-top:" + barsBelow() + "px}" +
        "#chat:not(:has(>#chat-windows-select:not([style*=none]):not(:empty),>#chat-event-bar:not(:empty),>#chat-poll-frame.active)) #chat-pinned-message{top:" + barsBelow() + "px}" +
        "#chat-event-bar{background:transparent !important}" +
        ".event-bar-event:not(.rainbow-border) .event-contents{background-color:rgba(0,0,0,.5)}" +
        ".event-bar-event .user,.event-bar-event .event-info{text-shadow:" + OUTLINE + "}" +
        "html,body,#chat,.chat-lines,.chat-output,.chat-output-frame,#chat-output-frame{background:transparent !important}" +
        "body{background:rgba(0,0,0," + shade + ") !important}" +
        // A whisper conversation stays solid: chat-gui gives some of its lines a background
        // and leaves others bare (your own old messages), so over the stream it would be
        // half see-through. Its window (any but the main one, #chat-win-main: chat-gui's
        // ".chat-win-main" class is never set) on chat's own colour, or the theme's.
        ".chat-output:not(#chat-win-main),.chat-output:not(#chat-win-main) .chat-lines{background:" + (picked ? picked.bg : "#080808") + " !important}" +
        "#chat-win-main .msg-chat,#chat-win-main .msg-chat *{text-shadow:" + OUTLINE + "}" +
        "#chat-win-main .msg-chat .user:is(.flair42,.flair33){text-shadow:none;filter:drop-shadow(0 0 2px #000) drop-shadow(0 1px 1px #000)}" +
        // The message box fades out of the picture unless the mouse is on chat, there's
        // something typed, or one of chat's menus (emotes, whispers) is open. Not on focus:
        // the site moves focus into it at a click anywhere in chat. It keeps its space, so
        // the lines above don't jump when it comes back.
        // No scrollbar while chat is at the newest line (chat-gui's own "pinned"); scrolled up, it's back.
        ".chat-output:not(.chat-unpinned) .os-scrollbar-vertical{visibility:hidden !important}" +
        // Its parts fade, not the box around them, so the whispers button can stay
        // while it has an unread count (chat-gui writes the count and shows it only
        // then; it's empty before the count is known).
        "#chat-input-wrap,#chat-tools-wrap .chat-tool-btn{transition:opacity .25s}" +
        // Chat's lines run down behind the message box, as they run up behind the bars, to
        // just above the tools row, which stays theirs alone (the whispers count shows there
        // when the rest fades). The box lies over the lines' bottom; while it shows, the lines
        // move up by its height, so it never covers the newest. A transform, not a change of
        // size: chat's scrolling doesn't notice, and stays pinned to the newest line.
        "#chat-input-frame{position:relative;z-index:2;margin-top:calc(-1 * var(--glorp-box, 0px))}" +
        "#chat-output-frame>.chat-output{transition:transform .25s;transform:translateY(calc(-1 * var(--glorp-box, 0px)))}" +
        FADED + " #chat-output-frame>.chat-output{transform:none}" +
        FADED + " :is(#chat-input-wrap,#chat-tools-wrap .chat-tool-btn){opacity:0;pointer-events:none}" +
        FADED + " #chat-whisper-btn:has(#chat-whisper-unread-indicator:not(:empty):not([style*=none])){opacity:1;pointer-events:auto}" +
        overlayThemeCss(picked);
    } else {
      overlayStyle.textContent = button;
    }
  }

  // ---- Floating chat (chat over the stream, put anywhere) ----
  // Chat over the stream as a box of its own: moved by its bar (#chat-controls, never its
  // buttons), sized from any edge or corner, kept as state.local.chatFloatPos { x, y } (where
  // in the room left over, 0-1, as the radio card's) and { w, h } (of the room, 0-1), so it
  // stays on screen as the window changes. The room is bigscreen's layout below its header.
  // Set as CSS variables on #chat-panel; nothing runs unless it's moved or the window changes.
  var CHAT_FLOAT_MIN = { w: 260, h: 220 };
  function floatRoom(layout) {
    var top = headerBottom(layout), r = layout.getBoundingClientRect();
    return { top: top, W: r.width, H: Math.max(0, r.height - top) };
  }
  /** Chat's box in the layout, in px: { x, y, w, h }, y from the room's top. */
  function floatChatBox(room) {
    var p = state.local.chatFloatPos || {};
    var w = typeof p.w === "number" && p.w > 0 ? p.w * room.W : 340;
    var h = typeof p.h === "number" && p.h > 0 ? p.h * room.H : room.H * 0.7;
    w = Math.round(Math.max(Math.min(CHAT_FLOAT_MIN.w, room.W), Math.min(w, room.W)));
    h = Math.round(Math.max(Math.min(CHAT_FLOAT_MIN.h, room.H), Math.min(h, room.H)));
    var at = radioSpot(p, w, h, room.W, room.H, { x: room.W - w - 16, y: 16 });
    return { x: at.x, y: at.y, w: w, h: h };
  }
  function setFloatVars(panel, room, b) {
    panel.style.setProperty("--glorp-cx", b.x + "px");
    panel.style.setProperty("--glorp-cy", (room.top + b.y) + "px");
    panel.style.setProperty("--glorp-cw", b.w + "px");
    panel.style.setProperty("--glorp-ch", b.h + "px");
  }
  function placeFloatChat() {
    if (window.top !== window || state.local.overlayFloat !== true) return;
    var layout = document.getElementById("bigscreen-layout"), panel = document.getElementById("chat-panel");
    if (!layout || !panel || layout.classList.contains("glorp-moving-chat")) return;
    var room = floatRoom(layout);
    setFloatVars(panel, room, floatChatBox(room));
  }
  /**
   * Moved or sized with a mouse, a pen or a finger from [handle]: [start] gives what to keep
   * from the pointer going down, [move] gets how far it went (dx, dy), [end] how far in all
   * (null if it never really moved). While it moves, frames (players, chat) let the pointer
   * through, so it isn't lost over them.
   */
  function dragFrom(handle, skip, start, move, end) {
    handle.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (skip && e.target.closest && e.target.closest(skip)) return;
      var sx = e.clientX, sy = e.clientY, id = e.pointerId, moved = false, root = handle.ownerDocument.documentElement;
      if (start() === false) return;
      function mv(ev) {
        if (ev.pointerId !== id) return;
        if (!moved && Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 4) return;
        if (!moved) { moved = true; root.classList.add("glorp-moving"); }
        move(ev.clientX - sx, ev.clientY - sy);
        ev.preventDefault();
      }
      function up(ev) {
        if (ev.pointerId !== id) return;
        handle.removeEventListener("pointermove", mv); handle.removeEventListener("pointerup", up); handle.removeEventListener("pointercancel", up);
        root.classList.remove("glorp-moving");
        end(moved ? { dx: ev.clientX - sx, dy: ev.clientY - sy } : null);
      }
      e.preventDefault();
      try { handle.setPointerCapture(id); } catch (err) { /* the pointer is already gone */ }
      handle.addEventListener("pointermove", mv); handle.addEventListener("pointerup", up); handle.addEventListener("pointercancel", up);
    });
  }
  var floatMounted = false;
  /** Once, on bigscreen's page: the bar moves chat, the grips size it. */
  function mountFloatChat(layout) {
    var panel = document.getElementById("chat-panel"), bar = document.getElementById("chat-controls");
    if (floatMounted || !panel || !bar) return;
    floatMounted = true;
    var from = null, room = null;
    var begin = function () {
      if (state.local.overlayFloat !== true) return false;
      room = floatRoom(layout); from = floatChatBox(room);
      layout.classList.add("glorp-moving-chat");
    };
    var done = function (gone) {
      layout.classList.remove("glorp-moving-chat");
      if (!gone) { placeFloatChat(); return; }
      var b = {
        x: parseFloat(panel.style.getPropertyValue("--glorp-cx")), y: parseFloat(panel.style.getPropertyValue("--glorp-cy")) - room.top,
        w: parseFloat(panel.style.getPropertyValue("--glorp-cw")), h: parseFloat(panel.style.getPropertyValue("--glorp-ch")),
      };
      var at = radioFraction(b.x, b.y, b.w, b.h, room.W, room.H);
      state.local.chatFloatPos = { x: at.x, y: at.y, w: Math.min(1, b.w / room.W), h: Math.min(1, b.h / room.H) };
      save();
      placeFloatChat();
    };
    var clamp = function (v, lo, hi) { return Math.round(Math.min(Math.max(v, lo), Math.max(lo, hi))); };
    dragFrom(bar, "button,a,input,select,[role=button]", begin, function (dx, dy) {
      setFloatVars(panel, room, { x: clamp(from.x + dx, 0, room.W - from.w), y: clamp(from.y + dy, 0, room.H - from.h), w: from.w, h: from.h });
    }, done);
    ["n", "s", "e", "w", "ne", "nw", "se", "sw"].forEach(function (edge) {
      var grip = el("div", { "class": "glorp-chat-grip", "data-edge": edge, "aria-hidden": "true" });
      panel.appendChild(grip);
      dragFrom(grip, null, begin, function (dx, dy) {
        var minW = Math.min(CHAT_FLOAT_MIN.w, room.W), minH = Math.min(CHAT_FLOAT_MIN.h, room.H);
        var b = { x: from.x, y: from.y, w: from.w, h: from.h };
        if (edge.indexOf("e") >= 0) b.w = clamp(from.w + dx, minW, room.W - from.x);
        if (edge.indexOf("w") >= 0) { b.w = clamp(from.w - dx, minW, from.x + from.w); b.x = from.x + from.w - b.w; }
        if (edge.indexOf("s") >= 0) b.h = clamp(from.h + dy, minH, room.H - from.y);
        if (edge.indexOf("n") >= 0) { b.h = clamp(from.h - dy, minH, from.y + from.h); b.y = from.y + from.h - b.h; }
        setFloatVars(panel, room, b);
      }, done);
    });
  }

  /** #rrggbb as rgba() at alpha [a]. */
  function seeThrough(hex, a) {
    var m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || "");
    return m ? "rgba(" + parseInt(m[1], 16) + "," + parseInt(m[2], 16) + "," + parseInt(m[3], 16) + "," + a + ")" : "rgba(255,255,255," + a + ")";
  }
  /**
   * Chat over the stream with a Glorp theme [t]: its lines read on video whatever the
   * theme. A light theme's dark text, its darkened names and icons, and every theme's
   * solid line backgrounds don't, so here, and only here, the lines take light text
   * (a dark theme's own), names their flair colours, links a light blue, and mentions,
   * your own lines and tagged lines a faint tint over the picture instead of a box,
   * keeping a theme's bar down their left. Whisper windows stay solid (applyOverlay).
   * Two ids beat the theme's rules, which are the site's selectors.
   */
  function overlayThemeCss(t) {
    if (!t) return "";
    var L = "#chat #chat-win-main";
    var text = t.light ? "#eeeeee" : t.text, dim = t.light ? "#c4c4c4" : t.dim;
    var link = "#8ecbff", green = t.light ? "#a8e070" : t.green;
    var css = L + " .msg-chat," + L + " .msg-chat :is(.text,.ctrl,.chat-user,.user[class=\"user\"])," + L + " .chat-combo :is(.hit,.combo,.count,.x){color:" + text + " !important}" +
      L + " .msg-chat .time{color:" + dim + " !important}" +
      // A name inside greentext keeps the green, as it does in plain chat.
      L + " .msg-chat .greentext," + L + " .msg-chat .greentext .chat-user{color:" + green + " !important}" +
      L + " .msg-chat a.externallink{color:" + link + " !important}" +
      L + " .chat-combo :is(.hit,.combo,.count,.x){text-shadow:" + OUTLINE + " !important}" +
      L + " .msg-chat:is(.msg-highlight,.msg-own,.msg-historical,.msg-tagged){background-color:transparent !important}" +
      L + " .msg-chat.msg-highlight{background-color:" + seeThrough(t.mentionBar || t.action, 0.18) + " !important}" +
      L + " .msg-chat:is(.msg-own,.msg-historical,.msg-tagged):not(.msg-highlight){background-color:rgba(255,255,255,.07) !important}";
    if (t.light) {
      // Flair colours are made for a dark page, which the picture is: not darkened here.
      css += L + " .msg-chat .user:not(.flair42):not(.flair33),#chat-event-bar .user{filter:none}" +
        // The tools row's icons lie on the picture: light again.
        "#chat-tools-wrap .btn-icon,#chat-input-wrap .btn-icon{filter:none}";
    }
    // Aerith's round tiles under the tools: dark glass, so the light icons read.
    if (t.tile) css += "#chat #chat-tools-wrap .chat-tool-btn{background:rgba(0,0,0,.45)}";
    return css;
  }

  var themeStyle = document.createElement("style");
  var lookStyle = document.createElement("style");

  // ---- Look profiles
  // Looks (theme, mention and greentext colours) come in named profiles that sync:
  // `profiles` lists them ([{ id, name }], the only truth about which exist), each
  // value is `look.<id>.<name>`. Which profile this browser uses stays here
  // (state.local.profile): "browser" by default, the apps' "mobile". A deleted
  // profile's values are set to null and kept, so a device that missed the delete
  // can't write them back. `theme` (the app's own, before profiles) isn't written here.
  var PROFILE_MAX = 10, PROFILE_NAME_MAX = 30, LOOK_KEYS = ["theme", "mentionColor", "greentextColor"];
  var DEFAULT_PROFILES = [{ id: "browser", name: "Browser" }, { id: "mobile", name: "Phone and tablet" }];
  function profiles() {
    var list = get("profiles", null);
    list = Array.isArray(list) ? list.filter(function (p) { return p && typeof p.id === "string" && /^[a-z0-9]{1,16}$/.test(p.id) && typeof p.name === "string"; }).slice(0, PROFILE_MAX) : [];
    return list.length ? list : DEFAULT_PROFILES;
  }
  function profileId() {
    var list = profiles(), want = state.local.profile || "browser";
    if (list.some(function (p) { return p.id === want; })) return want;
    return list.some(function (p) { return p.id === "browser"; }) ? "browser" : list[0].id;
  }
  function lookGet(name, fallback) { var v = get("look." + profileId() + "." + name, null); return v == null ? fallback : v; }
  function lookSet(name, value) { set("look." + profileId() + "." + name, value); }
  /** The first time with profiles: both defaults, from the theme this browser showed and the app's. */
  function seedProfiles() {
    if (state.settings.profiles) return false;
    var mine = state.local.siteTheme === false ? get("theme", "") : "";
    state.settings.profiles = { v: DEFAULT_PROFILES, t: 1 };
    if (!state.settings["look.browser.theme"]) state.settings["look.browser.theme"] = { v: mine, t: 1 };
    if (!state.settings["look.mobile.theme"]) state.settings["look.mobile.theme"] = { v: get("theme", ""), t: 1 };
    delete state.local.siteTheme;
    return true;
  }
  function newProfileId() { return Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(8)), function (b) { return "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]; }).join(""); }
  function profileName(text) { var n = String(text == null ? "" : text).trim().slice(0, PROFILE_NAME_MAX); return n || null; }
  function addProfile() {
    var list = profiles();
    if (list.length >= PROFILE_MAX) { alert("There can be " + PROFILE_MAX + " profiles at most."); return; }
    var name = profileName(prompt("Name of the new profile (it starts as a copy of \u201c" + currentProfile().name + "\u201d):", ""));
    if (!name) return;
    var id = newProfileId(), from = profileId();
    LOOK_KEYS.forEach(function (k) { var v = get("look." + from + "." + k, null); if (v != null) state.settings["look." + id + "." + k] = { v: v, t: Date.now() }; });
    state.local.profile = id;
    set("profiles", list.concat([{ id: id, name: name }]));
  }
  function currentProfile() { var id = profileId(); return profiles().filter(function (p) { return p.id === id; })[0]; }
  function renameProfile() {
    var p = currentProfile();
    var name = profileName(prompt("New name for \u201c" + p.name + "\u201d:", p.name));
    if (!name || name === p.name) return;
    set("profiles", profiles().map(function (x) { return x.id === p.id ? { id: x.id, name: name } : x; }));
  }
  function deleteProfile() {
    var p = currentProfile(), list = profiles();
    if (list.length < 2) return;
    if (!confirm("Delete the look profile \u201c" + p.name + "\u201d?\n\nDevices using it go back to their default one.")) return;
    var now = Date.now();
    LOOK_KEYS.forEach(function (k) { state.settings["look." + p.id + "." + k] = { v: null, t: now }; });
    delete state.local.profile;
    set("profiles", list.filter(function (x) { return x.id !== p.id; }));
  }

  /** The Glorp theme shown here, or nothing for the site's own look. */
  function pickedTheme() {
    return THEMES[lookGet("theme", "")];
  }
  var HEX = /^#[0-9a-f]{6}$/i;
  /** The profile's own colours, over the theme's (or the site's). */
  function applyLook() {
    var m = lookGet("mentionColor", ""), g = lookGet("greentextColor", ""), css = "";
    if (HEX.test(m)) css += ".msg-chat.msg-highlight,.msg-chat.msg-highlight:before{background-color:" + m + " !important}\n";
    if (HEX.test(g)) css += ".msg-chat .greentext{color:" + g + " !important}\n";
    // Tier 5's rainbow names: the site's animation never ends, and while one runs anywhere in
    // chat (even scrolled far off) Chrome repaints all of chat every frame. Twice, then held.
    if (get("rainbowOnce", false) === true) css += ".msg-chat .user.flair42,.msg-chat .user.flair33{animation-iteration-count:2 !important}\n";
    if (lookStyle.textContent !== css) lookStyle.textContent = css;
  }
  function applyTheme() {
    applyLook();
    var t = pickedTheme();
    placeBackdrop(t);
    if (!t) { themeStyle.textContent = ""; return; }
    readThemeRules().then(function (rules) {
      // The site's stylesheet couldn't be read: asked for again a little later, a few times.
      if (!themeRules && themeReads < 3) setTimeout(applyTheme, 15000 * themeReads);
      // A button filled with the action colour takes the deeper shade, which white text reads on.
      var css = rules.map(function (r) {
        var role = r[2] === "action" && r[1] === "background-color" ? "actionFill" : r[2];
        // A name's colour is its flair's (flairs.css): the theme only recolours names with no flair.
        var selector = r[1] === "color" ? nameSafe(r[0]) : r[0];
        return selector + "{" + r[1] + ":" + (r[1] === "color" ? ink(t, role) : colour(t, role)) + " !important}";
      }).join("\n");
      // Glorp's own menus scroll as chat does: a thin see-through handle, no track.
      css += "\n#glorp-mentions .scrollable,#glorp-search .scrollable,#glorp-names .scrollable{scrollbar-width:thin;scrollbar-color:" + (t.light ? "rgba(0,0,0,.3)" : "rgba(255,255,255,.4)") + " transparent}";
      // Bigscreen's page around chat: its header on the theme's bar, chat's own top bar on chat's colour.
      css += "\nheader.header,.navbar{background-color:" + colour(t, "bar") + " !important;color:" + colour(t, "onBar") + " !important" + (t.tile ? ";border-radius:0 0 12px 12px" : "") + "}" +
        "\n#chat-controls,#chat-panel-embeds{background-color:" + t.bg + " !important}";
      css += "\n" + (/^\/embed\/chat/.test(location.pathname) ? "body," : "") + "#chat,.chat-lines{background-color:" + t.bg + " !important}" +
        "\n.msg-chat a.externallink{color:" + ink(t, "action") + " !important}";
      // The site's icons are light shapes for a dark page: on a light theme, darkened.
      if (t.light) {
        css += "\n.btn-icon,.chat-menu-close{filter:invert(1) brightness(.45)}" +
          // Flair colours are made for a black page: darker here, so yellow and pale names still read.
          "\n.user:not([class=\"user\"]){filter:brightness(.72) saturate(1.2)}" +
          // Combos' black outline turns to a smudge on a light page.
          "\n.chat-combo .hit,.chat-combo .combo,.chat-combo .count,.chat-combo .x{text-shadow:none !important}" +
          // The site's sign-in (or account) button: a dark glass meant for a dark bar.
          "\n.navbar__user{background-color:" + colour(t, "card") + " !important;color:" + t.text + " !important}" +
          "\n.navbar__user:hover{background-color:" + t.surface + " !important}" +
          // Glorp's filter chips: the theme's text, the chosen one on its grey.
          "\n.glorp-menu .glorp-chip{color:" + t.text + "}";
      }
      // What the site leaves grey whatever the theme: the pinned message's frame, Glorp's own headings and notes.
      css += "\n.msg-pinned{border-color:" + t.faint + " !important}.msg-pinned:hover{border-color:" + t.dim + " !important}" +
        "\n.glorp-menu .glorp-synced{color:" + ink(t, "dim") + " !important}.glorp-menu .glorp-note{color:" + ink(t, "dim") + " !important}" +
        "\n.glorp-menu input[type=checkbox]{accent-color:" + colour(t, "actionFill") + "}" +
        "\n#glorp-stuck{border-bottom-color:" + t.faint + " !important}" +
        // Lists in Glorp's menus sit on the menu, not on chat's own colour.
        "\n#glorp-mentions .chat-lines,#glorp-search .chat-lines{background-color:transparent !important}";
      // A bar down the left of lines that mention you, where the theme has one.
      if (t.mentionBar) css += "\n.msg-chat.msg-highlight{box-shadow:inset .3em 0 0 " + t.mentionBar + "}";
      if (t.tile) css += aerithShapes(t);
      else css += "\n#chat-input-control,.glorp-menu input.form-control,.glorp-menu select{border:1px solid " + t.faint + " !important}";
      css += bigscreenExtras(t);
      themeStyle.textContent = css;
    });
  }

  /**
   * Bigscreen as destiny.gg had it before its 2024 redesign, for a theme that says how:
   * the header on a gradient (2023's #header), the stream on its own colour (#stream-wrap,
   * 2013-2023), and a line written across that area, rotated 30° at a tenth of its opacity
   * (2023-24's #offline-text). It sits behind the player, so it shows round the video and
   * fills the box when nothing plays (the site's sleeping picture is hidden for it).
   */
  function bigscreenExtras(t) {
    var css = "";
    if (t.barGradient) css += "\nheader.header{background:" + t.barGradient + " !important}.navbar{background:transparent !important}" +
      // The page you're on: white, as the old header's was, on a darker patch of the gradient.
      "\n.navbar__item--active,.navbar__item--active:hover{color:#fff !important;background-color:rgba(0,0,0,.25) !important}";
    if (t.stream) css += "\n.stream-panel__wrap{background-color:" + t.stream + " !important}" +
      // The stream's badges fade out at their ends into the site's own page colour: into this one instead.
      "\n.control-badges::before{background:linear-gradient(to left,transparent," + t.stream + ") !important}" +
      "\n.control-badges::after{background:linear-gradient(to right,transparent," + t.stream + ") !important}";
    if (t.backdropText) css += "\n.stream-panel__wrap{position:relative}" +
      "\n.stream-panel__embed .offline-image{display:none !important}" +
      // One still layer, kept to itself (contain): drawn again only when the panel changes size.
      "\n#glorp-backdrop{position:absolute;inset:0;z-index:1;overflow:hidden;pointer-events:none;contain:strict}" +
      "\n#glorp-backdrop::before{position:absolute;top:calc(-2160px + 50%);left:calc(-3840px + 50%);width:7680px;height:4320px;content:attr(data-text);white-space:pre;transform:rotate(30deg);opacity:.1;color:#fff;font-size:1.25rem;line-height:1.8}" +
      "\n@media (min-width:72rem){#glorp-backdrop::before{font-size:1.5rem}}";
    return css;
  }

  /** The element bigscreenExtras writes the theme's line on, in bigscreen's stream area; gone with another theme. */
  function placeBackdrop(t) {
    var wrap = document.querySelector(".stream-panel__wrap");
    var el = document.getElementById("glorp-backdrop");
    var text = t && t.backdropText;
    if (!text || !wrap) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement("div"); el.id = "glorp-backdrop"; el.setAttribute("aria-hidden", "true"); }
    if (el.parentNode !== wrap) wrap.insertBefore(el, wrap.firstChild);
    // The line over and over, a row at a time, each row starting a little over a third further
    // into it than the one above, so the rows never line up. 90 rows of 6 cover a 4K panel.
    var unit = text + " • ", rows = [];
    for (var i = 0; i < 90; i++) {
      var k = Math.round(i * unit.length * 0.37) % unit.length;
      rows.push(unit.repeat(7).slice(k, k + unit.length * 6));
    }
    var full = rows.join("\n");
    if (el.getAttribute("data-text") !== full) el.setAttribute("data-text", full);
  }

  /**
   * A colour rule's selector kept off flaired names, whose colour is their
   * flair's (flairs.css): `.user` only where the name has no flair, and links
   * (names are links) never names.
   */
  function nameSafe(selector) {
    return selector.split(",").map(function (part) {
      part = part.trim().replace(/\.user$/, '.user[class="user"]');
      return /(^|[\s>+~])a([:.\[][^\s>+~]*)?$/.test(part) ? part + ":not(.user)" : part;
    }).join(",");
  }

  /** A role's colour in theme [t], with the site-only roles falling back on the chat's. */
  function colour(t, role) {
    if (t[role]) return t[role];
    return { page: t.surface, card: t.bg, hover: t.tile || t.surface, actionBg: t.mention, actionFill: t.action, bar: t.surface, onBar: t.text }[role] || t.text;
  }

  /**
   * A role's colour for text in theme [t]. A light theme's dim, faint, link and green
   * text are darkened, keeping their hue, until they read as body text (WCAG AA, 4.5:1)
   * on its surface colour (menus, own lines), the darker of its two; dark themes keep theirs.
   */
  function ink(t, role) {
    var c = colour(t, role);
    if (!t.light || ["text", "dim", "faint", "action", "green"].indexOf(role) < 0) return c;
    for (var i = 0; i < 30 && contrast(c, t.surface) < 4.5; i++) c = mixHex(c, "#000000", 0.05);
    return c;
  }
  function hexRgb(hex) { return [1, 3, 5].map(function (i) { return parseInt(hex.substr(i, 2), 16); }); }
  function contrast(a, b) {
    function lum(hex) {
      var v = hexRgb(hex).map(function (x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
      return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
    }
    var x = lum(a), y = lum(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }
  /** #rrggbb [a] moved [k] of the way to [b]. */
  function mixHex(a, b, k) {
    var p = hexRgb(a), q = hexRgb(b);
    return "#" + p.map(function (x, i) { return ("0" + Math.round(x + (q[i] - x) * k).toString(16)).slice(-2); }).join("");
  }

  /** Aerith's shapes: buttons on round tiles, a round glowing input, rounded rows and menus, dashed lines. */
  function aerithShapes(t) {
    return "\n#chat-tools-wrap .chat-tool-btn{background:" + t.tile + ";border-radius:10px;margin:0 .15em}" +
      "\n#chat-tools-wrap .chat-tool-btn .btn-icon{opacity:.75}" +
      "\n#chat-input-control{background:" + t.field + " !important;color:" + t.text + " !important;border:2px solid " + t.fieldBorder + " !important;border-radius:12px !important}" +
      "\n#chat-input-control:focus{box-shadow:0 0 6px " + t.fieldBorder + " !important}" +
      "\n#chat-input-control::placeholder{color:" + ink(t, "dim") + " !important}" +
      "\n.msg-chat.msg-highlight,.msg-chat.msg-tagged{border-radius:0 8px 8px 0}" +
      "\n.chat-menu .chat-menu-inner{border-radius:12px !important}" +
      "\n#chat-user-info .floating-window{border-radius:12px}" +
      "\n#chat-user-info .user-identity,#chat-user-info .user-info h5,.chat-menu .toolbar{border-bottom:1px dashed " + t.dash + " !important}" +
      "\n#chat-user-info .chat-tool-btn{background:" + t.tile + ";border-radius:10px;margin:.15em}" +
      "\n#chat-user-info button:not(.glorp-choice),.chat-menu .btn{border-radius:9999px !important;background:" + t.raised + " !important;border-color:" + t.raised + " !important;color:" + t.text + " !important}" +
      "\n.chat-menu input.form-control,.chat-menu select{border-radius:9999px !important;background:" + t.field + " !important}";
  }

  // ---- Name icons -------------------------------------------------------------
  function icons() { return get("nameIcons", {}) || {}; }
  function decorate(msg) {
    var user = msg.querySelector(":scope > .user");
    if (!user) return;
    var old = msg.querySelector(":scope > .glorp-icon");
    var icon = icons()[(user.textContent || "").trim().toLowerCase()];
    if (!icon) { if (old) old.remove(); return; }
    if (old) { old.textContent = icon; return; }
    var span = document.createElement("span");
    span.className = "glorp-icon";
    span.textContent = icon;
    user.parentNode.insertBefore(span, user);
  }
  function decorateAll() { document.querySelectorAll(".msg-chat.msg-user").forEach(decorate); }

  // ---- What each chatter watches
  // chat-gui knows what each sender was watching (its MSG, JOIN, NAMES and UPDATEUSER
  // frames say), but puts only "same stream as you" on a line. So a few lines of page
  // script read chat's frames as chat-gui does and pass on just [nick, "platform/id"]
  // pairs (no text) to this script. Each new line then
  // carries its sender's stream as it was when they wrote it (data-glorp-on), for the
  // per-stream rules below. Frames of other kinds aren't read; one JSON parse each.
  var watchingOf = new Map(); // nick (lower case) -> "platform/id" or ""
  // The same names as written, and when each last wrote in chat (0: not since Glorp started), for the
  // name suggestions in Mentions, Log search and Conversation. Nobody is dropped on a new list of
  // everyone: someone who left can still be looked up.
  var chatNames = new Map(); // nick (lower case) -> { nick, spoke }
  function heardName(nick, spoke) {
    var key = nick.toLowerCase(), had = chatNames.get(key);
    if (had) { had.nick = nick; if (spoke) had.spoke = spoke; }
    else chatNames.set(key, { nick: nick, spoke: spoke || 0 });
  }
  // How much the page script has passed on, for Glorp's log and the Hiding section.
  var heard = { frames: 0, since: Date.now() };
  function listenToChatSocket() {
    // The page script hands over each frame's pairs as text in an event on the document:
    // events and strings cross between the page and a manager's sandbox in every manager.
    document.addEventListener("glorp-watching", function (e) {
      var msg; try { msg = JSON.parse(String(e.detail)); } catch (x) { return; }
      var d = msg && msg.pairs;
      if (!Array.isArray(d)) return;
      if (!heard.frames) diag("streams", "hearing chat's connection");
      heard.frames++;
      if (msg.all) { watchingOf.clear(); heard.names = true; }
      d.forEach(function (p) {
        if (!Array.isArray(p) || typeof p[0] !== "string") return;
        watchingOf.set(p[0].toLowerCase(), typeof p[1] === "string" ? p[1] : "");
        if (/^\w{1,30}$/.test(p[0])) heardName(p[0], msg.said ? Date.now() : 0);
      });
      // Someone's stream heard: their lines still without one (shown before Glorp heard, as when it
      // started after chat) take it. One lookup per frame, by name.
      if (!msg.all) d.forEach(function (p) {
        if (!Array.isArray(p) || !p[1] || !/^[\w-]+$/.test(String(p[0]))) return;
        document.querySelectorAll('#chat-output-frame .msg-chat.msg-user[data-username="' + String(p[0]).toLowerCase() + '"]:is(:not([data-glorp-on]),[data-glorp-on=""])')
          .forEach(function (l) { l.dataset.glorpOn = p[1]; markRunsSoon(); });
      });
      // chat's list of everyone: lines shown before it (the history chat loads first) get their sender's stream now.
      if (msg.all) document.querySelectorAll('#chat-output-frame .msg-chat.msg-user:is(:not([data-glorp-on]),[data-glorp-on=""])').forEach(function (l) {
        var on = watchingOf.get(String(l.getAttribute("data-username")).toLowerCase());
        if (on) { l.dataset.glorpOn = on; markRunsSoon(); }
      });
    });
    // The page script: chat-gui reads every frame through MessageEvent's `data`, so that
    // getter is wrapped to see chat's frames as they're read. It works however late the
    // manager starts this script (Violentmonkey can start it after chat has connected),
    // and nothing about chat's own connection changes. chat-gui reads `data` twice a
    // frame: each event is handled once.
    var code = "(" + function () {
      var proto = window.MessageEvent && MessageEvent.prototype, root = document.documentElement;
      var desc = proto && Object.getOwnPropertyDescriptor(proto, "data");
      if (!desc || !desc.get || proto.glorpWatching) return;
      var W = window.WebSocket, seen = new WeakSet();
      var KINDS = { MSG: 1, JOIN: 1, NAMES: 1, UPDATEUSER: 1 };
      function mark(step) { if (root && root.getAttribute("data-glorp-ws") !== step) root.setAttribute("data-glorp-ws", step); }
      function on(u) { return u && u.watching && u.watching.platform ? u.watching.platform + "/" + u.watching.id : ""; }
      function handle(d) {
        var sp = d.indexOf(" "), kind = d.slice(0, sp);
        if (!KINDS[kind]) return;
        var o; try { o = JSON.parse(d.slice(sp + 1)); } catch (x) { return; }
        var out = [];
        if (kind === "NAMES") (o.users || []).forEach(function (u) { if (u && u.nick) out.push([u.nick, on(u)]); });
        else if (o && o.nick) out.push([o.nick, on(o)]);
        if (!out.length) return;
        mark("frames");
        document.dispatchEvent(new CustomEvent("glorp-watching", { detail: JSON.stringify({ pairs: out, all: kind === "NAMES", said: kind === "MSG" }) }));
      }
      // Bigscreen's live socket (wss://live.<host>): where Destiny is live and what's hosted,
      // for Glorp's streams that open by themselves. Only those two kinds, reduced to that.
      function live(d) {
        if (d.indexOf('"dggApi:streamInfo"') < 0 && d.indexOf('"dggApi:hosting"') < 0) return;
        var o; try { o = JSON.parse(d); } catch (x) { return; }
        var out = { type: o && o.type };
        if (out.type === "dggApi:streamInfo") {
          var s = (o.data && o.data.streams) || {};
          out.live = Object.keys(s).filter(function (k) { return s[k] && s[k].live; });
        } else if (out.type === "dggApi:hosting") out.hosting = o.data && o.data.id ? o.data.platform + "/" + o.data.id : "";
        else return;
        document.dispatchEvent(new CustomEvent("glorp-live", { detail: JSON.stringify(out) }));
      }
      Object.defineProperty(proto, "data", { configurable: true, enumerable: desc.enumerable, get: function () {
        var d = desc.get.call(this);
        try {
          if (typeof d === "string" && !seen.has(this)) {
            var t = this.target;
            if (W && t instanceof W && /^wss?:\/\/chat\./.test(t.url)) { seen.add(this); handle(d); }
            else if (W && t instanceof W && /^wss?:\/\/live\./.test(t.url)) { seen.add(this); live(d); }
          }
        } catch (x) { /* chat reads its frame as before */ }
        return d;
      } });
      Object.defineProperty(proto, "glorpWatching", { value: true });
      mark("hooked");
    } + ")();";
    function inject() {
      var root = document.head || document.documentElement;
      if (!root) return false;
      try {
        var s = document.createElement("script");
        s.textContent = code;
        root.appendChild(s);
        s.remove();
      } catch (e) { /* no page script: per-stream rules see no streams */ }
      return true;
    }
    // A little after start, in chat's page: what was heard, in Glorp's log.
    setTimeout(function () {
      if (!document.getElementById("chat-input-control")) return;
      var known = 0; watchingOf.forEach(function (v) { if (v) known++; });
      var step = document.documentElement.getAttribute("data-glorp-ws");
      diag("streams", heard.frames ? "chat's connection: " + heard.frames + " frames, " + watchingOf.size + " people, " + known + " watching a stream" +
          (heard.names ? "" : "; started after chat connected, so lines from before keep no stream until their senders write again") :
        "heard nothing from chat's connection: " + (!step ? "the page script didn't run (blocked)" : step === "hooked" ? "no chat frame was read yet" : "frames were passed on but didn't reach Glorp") +
          " [" + (step || "none") + "]");
    }, 30000);
    // At document-start the page may not have its root element yet: added as soon as it
    // does, still before chat-gui's own script connects.
    if (!inject()) {
      var wait = new MutationObserver(function () { if (inject()) wait.disconnect(); });
      wait.observe(document, { childList: true });
    }
  }
  function markWatching(line) {
    // Whispers aren't chat from a stream's watchers: never marked, so no stream rule touches them.
    if (line.classList.contains("msg-whisper") || line.closest(".chat-output-whisper")) return;
    var nick = line.getAttribute("data-username");
    if (!nick || line.dataset.glorpOn != null) return;
    line.dataset.glorpOn = watchingOf.get(nick.toLowerCase()) || "";
    // The page script's word on this very frame comes a moment after chat drew the line: then again.
    setTimeout(function () { var on = watchingOf.get(nick.toLowerCase()); if (on != null && on !== line.dataset.glorpOn) { line.dataset.glorpOn = on; markRunsSoon(); } }, 0);
  }

  // ---- Rules per stream: hide, highlight or only one stream's chatters
  // streamRules (synced): { "kick/xqc": "hide" | "highlight:#rrggbb" | "only" }, at most
  // one "only". Set from the "..." on each stream in bigscreen's embed list, undone
  // there or in Settings, Hiding. A line goes by what its sender watched when they wrote
  // it, so switching streams changes nothing here. Your own lines, mentions of you and
  // highlighted lines always show.
  var STREAM_COLOURS = ["#a37cf0", "#4fb3e8", "#f0a35e", "#e85f8a", "#6fd18f", "#e8d14f"];
  function streamRules() {
    var r = get("streamRules", {});
    var out = {};
    if (r && typeof r === "object") Object.keys(r).forEach(function (k) {
      if (/^[a-z]+\/[\w.:-]{1,80}$/i.test(k) && /^(?:hide|only|highlight:#[0-9a-f]{6})$/i.test(String(r[k]))) out[k] = String(r[k]);
    });
    return out;
  }
  function setStreamRule(key, rule) {
    var r = streamRules();
    if (rule === "only") Object.keys(r).forEach(function (k) { if (r[k] === "only") delete r[k]; });
    if (rule) r[key] = rule; else delete r[key];
    set("streamRules", r);
    var lines = document.querySelectorAll("#chat-output-frame .msg-chat.msg-user"), on = 0, known = 0;
    lines.forEach(function (l) { if (l.dataset.glorpOn === key) on++; if (l.dataset.glorpOn) known++; });
    diag("streams", (rule ? rule.replace(/:.*/, "") : "undo") + " " + key + ": " + on + " of " + lines.length + " lines are from its chatters (" + known + " with a stream; heard " + heard.frames + " frames)");
  }
  function streamColour(key) {
    var h = 0;
    for (var i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
    return STREAM_COLOURS[h % STREAM_COLOURS.length];
  }
  function cssValue(v) { return '"' + String(v).replace(/["\\]/g, "\\$&") + '"'; }
  var MAIN_CHAT = ".chat-output:not(.chat-output-whisper) ";
  function streamRulesCss() {
    // Main chat's lines only: never whispers, in main chat or in a conversation's window.
    // A line that mentions you keeps chat's mention colour over a stream's highlight, as in the app.
    var r = streamRules(), css = "";
    Object.keys(r).forEach(function (k) {
      if (r[k].indexOf("highlight:") === 0) css += MAIN_CHAT + ".msg-chat.msg-user[data-glorp-on=" + cssValue(k) + "]:not(.msg-highlight){box-shadow:inset 3px 0 " + r[k].slice(10) + "!important;background-color:" + r[k].slice(10) + "2e!important}\n";
    });
    return css;
  }
  /**
   * The selectors of every line in main chat that Glorp hides now: hidden phrases, streams'
   * Hide and Only, and the eye's Hide step. One list for the CSS that hides them and for the
   * trim of chat's lines (the page script in watchRuns), which counts them apart.
   */
  function hidingSelectors() {
    var r = streamRules(), out = [], keep = ":not(.msg-own):not(.msg-highlight):not(.msg-whisper)";
    if (wordList("hiddenPhrases").length) out.push(".msg-chat.glorp-hidden");
    Object.keys(r).forEach(function (k) {
      if (r[k] === "hide") out.push(MAIN_CHAT + ".msg-chat.msg-user[data-glorp-on=" + cssValue(k) + "]" + keep);
      else if (r[k] === "only") out.push(MAIN_CHAT + ".msg-chat.msg-user[data-glorp-on]:not([data-glorp-on=" + cssValue(k) + "])" + keep);
    });
    // Hide, rather than dim, what the eye button dims: messages from people watching
    // another stream. The same messages chat-gui dims (its user, emote and death
    // lines), and not while chat is focused on one person, which lifts its dimming.
    if (get("otherStreams", "Show") === "Hide") out.push(".watching-focus:not(.focus) " + MAIN_CHAT + ":is(.msg-user,.msg-emote,.msg-death):not(.watching-same)" + keep);
    return out;
  }
  // Marks after a stream's name in the list: hidden (an eye struck through), highlighted (a dot in its colour), only (a funnel).
  var STREAM_ICONS = {
    hide: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.7 5.1A10 10 0 0 1 12 5c7 0 10 7 10 7a13 13 0 0 1-1.7 2.7M6.6 6.6A13 13 0 0 0 2 12s3 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="m2 2 20 20"/></svg>',
    highlight: '<svg viewBox="0 0 24 24" width="11" height="11"><circle cx="12" cy="12" r="9" fill="currentColor"/></svg>',
    only: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M3 4h18l-7 8.5V19l-4 2v-8.5z"/></svg>',
  };
  // The "..." on each stream in bigscreen's list of what chat is watching (the top page).
  var STREAM_MENU_CSS =
    "#chat-panel-embeds .embed-link{position:relative}" +
    ".glorp-embed-more{position:absolute;right:2px;top:50%;transform:translateY(-50%);display:none;width:20px;height:20px;padding:0;border:0;border-radius:4px;background:rgba(0,0,0,.6);color:#ddd;font:14px/20px system-ui,sans-serif;cursor:pointer}" +
    "#chat-panel-embeds .embed-link:hover .glorp-embed-more,.glorp-embed-more.open{display:block}" +
    ".glorp-embed-more:hover{background:#333;color:#fff}" +
    ".glorp-embed-state{display:inline-flex;align-items:center;margin-left:5px;vertical-align:middle;opacity:.9}.glorp-embed-state svg{display:block}" +
    "#glorp-embed-menu{position:fixed;z-index:2147483400;min-width:210px;padding:4px 0;border:1px solid #3a3a3a;border-radius:6px;background:#252525;color:#ddd;box-shadow:0 2px 8px rgba(0,0,0,.4);font:13px/1.4 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}" +
    "#glorp-embed-menu button{display:block;width:100%;padding:6px 12px;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}" +
    "#glorp-embed-menu button:disabled{opacity:.45;cursor:default;background:none}" +
    "#glorp-embed-menu button:hover{background:#2f2f2f}#glorp-embed-menu button[aria-checked=true]::before{content:'\\2713  ';color:#b7fa44}" +
    ".glorp-embed-swatches{display:flex;align-items:center;gap:6px;padding:2px 12px 8px 28px}" +
    "#glorp-embed-menu .glorp-embed-swatch{display:inline-block;flex:none;width:18px;height:18px;padding:0;border:2px solid transparent;border-radius:50%;cursor:pointer}" +
    "#glorp-embed-menu .glorp-embed-swatch:hover,#glorp-embed-menu .glorp-embed-swatch[aria-pressed=true]{border-color:#fff}" +
    "#glorp-embed-menu .glorp-embed-pick{flex:none;width:24px;height:20px;padding:0;border:1px solid #555;border-radius:4px;background:none;cursor:pointer}" +
    "#glorp-embed-menu .glorp-embed-note{padding:2px 12px 6px;color:#8a8a8a;font-size:12px}#glorp-embed-menu hr{margin:4px 0;border:0;border-top:1px solid #3a3a3a}";
  var embedList = null, embedWatch = null;
  function topDoc() {
    try { if (window.top !== window && window.top.document.body && window.top.location.hostname === location.hostname) return window.top.document; } catch (e) { /* another site */ }
    return null;
  }
  function watchEmbedList() {
    var doc = topDoc();
    var list = doc && doc.getElementById("chat-panel-embeds");
    if (!list) return false;
    if (!doc.getElementById("glorp-embed-style")) {
      var st = doc.createElement("style"); st.id = "glorp-embed-style"; st.textContent = STREAM_MENU_CSS; doc.head.appendChild(st);
    }
    embedList = list;
    markEmbeds();
    // The site draws the list again now and then: the marks are put back.
    embedWatch = new MutationObserver(function () { markEmbeds(); });
    embedWatch.observe(list, { childList: true });
    list.addEventListener("contextmenu", function (e) {
      var a = e.target.closest && e.target.closest("a.embed-link[data-platform][data-id]");
      if (!a) return;
      e.preventDefault();
      openStreamMenu(a, e.clientX, e.clientY);
    });
    return true;
  }
  // YouTube's ids are videos, and a channel's next stream comes as a new one, so a rule on
  // a YouTube stream would end with the stream. Each one keeps the channel's name as the
  // list shows it (state.local.ytRuleNames, this browser only), and moves to the channel's
  // new video once that is in the list and the old one isn't. The synced rule stays
  // "youtube/<video>", the shape the app reads.
  function embedName(a) { return (a.querySelector(".embed-link__text") || a).textContent.trim(); }
  function ytRuleNames() { var n = state.local.ytRuleNames; return n && typeof n === "object" && !Array.isArray(n) ? Object.assign({}, n) : {}; }
  function carryYoutubeRules() {
    var r = streamRules(), names = ytRuleNames(), listed = {}, byName = {}, changed = false, moved = [];
    embedList.querySelectorAll('a.embed-link[data-platform="youtube"][data-id]').forEach(function (a) {
      var id = a.getAttribute("data-id"), key = "youtube/" + id, name = embedName(a);
      // Before its name has come, the list shows the video's id: no name to go by yet.
      if (!name || name === id) return;
      name = name.toLowerCase();
      listed[key.toLowerCase()] = name;
      if (!byName[name]) byName[name] = key;
    });
    Object.keys(r).forEach(function (k) {
      if (k.toLowerCase().indexOf("youtube/") !== 0) return;
      var now = listed[k.toLowerCase()];
      if (now) { if (names[k] !== now) { names[k] = now; changed = true; } return; }
      var to = names[k] && byName[names[k]];
      if (!to || r[to] || Object.keys(r).some(function (o) { return o.toLowerCase() === to.toLowerCase(); })) return;
      r[to] = r[k]; delete r[k];
      names[to] = names[k]; delete names[k];
      changed = true; moved.push(k + " → " + to);
    });
    // Names of rules undone (here or on another device) are forgotten.
    Object.keys(names).forEach(function (k) { if (!r[k]) { delete names[k]; changed = true; } });
    if (!changed) return;
    state.local.ytRuleNames = names;
    if (!moved.length) { save(); return; }
    diag("streams", "YouTube rule moved to the channel's new stream: " + moved.join(", "));
    // set() applies everything again, which marks this list again: not from inside it.
    setTimeout(guard("youtube rules", function () { set("streamRules", r); }), 0);
  }
  function markEmbeds() {
    if (!embedList) return;
    carryYoutubeRules();
    var r = streamRules(), doc = embedList.ownerDocument;
    embedList.querySelectorAll("a.embed-link[data-platform][data-id]").forEach(function (a) {
      var key = a.getAttribute("data-platform") + "/" + a.getAttribute("data-id");
      var more = a.querySelector(".glorp-embed-more");
      if (!more) {
        more = doc.createElement("button");
        more.type = "button"; more.className = "glorp-embed-more"; more.textContent = "\u22ef"; more.title = "Glorp: this stream";
        more.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); var b = more.getBoundingClientRect(); openStreamMenu(a, b.left, b.bottom + 2); });
        a.appendChild(more);
      }
      var state = a.querySelector(".glorp-embed-state"), rule = r[key];
      var kind = !rule ? "" : rule === "hide" ? "hide" : rule === "only" ? "only" : "highlight";
      if (!kind) { if (state) state.remove(); return; }
      if (!state) { state = doc.createElement("span"); state.className = "glorp-embed-state"; state.setAttribute("role", "img"); a.insertBefore(state, more); }
      if (state.dataset.kind !== kind + rule) {
        state.dataset.kind = kind + rule;
        state.innerHTML = STREAM_ICONS[kind];
        var tip = kind === "hide" ? "Glorp hides their chat" : kind === "only" ? "Glorp shows only their chat" : "Glorp highlights their chat";
        state.title = tip;
        state.setAttribute("aria-label", tip);
      }
      state.style.color = kind === "highlight" ? rule.slice(10) : "";
    });
  }
  function closeStreamMenu() {
    var doc = embedList && embedList.ownerDocument, m = doc && doc.getElementById("glorp-embed-menu");
    if (m) { if (m._off) m._off(); m.remove(); }
  }
  function openStreamMenu(a, x, y) {
    closeStreamMenu();
    var doc = a.ownerDocument, key = a.getAttribute("data-platform") + "/" + a.getAttribute("data-id"), rule = streamRules()[key] || "";
    var name = (a.querySelector(".embed-link__text") || a).textContent.trim();
    var menu = doc.createElement("div");
    menu.id = "glorp-embed-menu"; menu.setAttribute("role", "menu");
    function item(text, value, checked) {
      var b = doc.createElement("button");
      b.type = "button"; b.setAttribute("role", "menuitemcheckbox"); b.setAttribute("aria-checked", String(checked)); b.textContent = text;
      b.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); setStreamRule(key, checked ? "" : value); closeStreamMenu(); });
      menu.appendChild(b);
    }
    var head = doc.createElement("div"); head.className = "glorp-embed-note"; head.textContent = "Chat from people watching " + name; menu.appendChild(head);
    var lit = rule.indexOf("highlight:") === 0 ? rule.slice(10) : null;
    item("Hide their chat", "hide", rule === "hide");
    item("Highlight their chat", "highlight:" + (lit || streamColour(key)), !!lit);
    // The highlight's colour: a click on one highlights in it (or recolours the highlight).
    var swatches = doc.createElement("div");
    swatches.className = "glorp-embed-swatches";
    STREAM_COLOURS.forEach(function (c) {
      var sw = doc.createElement("button");
      sw.type = "button"; sw.className = "glorp-embed-swatch"; sw.setAttribute("aria-label", "Highlight in " + c); setTip(sw, "Highlight in this colour");
      sw.style.background = c;
      if (lit && lit.toLowerCase() === c) sw.setAttribute("aria-pressed", "true");
      sw.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); setStreamRule(key, "highlight:" + c); closeStreamMenu(); });
      swatches.appendChild(sw);
    });
    var pick = doc.createElement("input");
    pick.type = "color"; pick.className = "glorp-embed-pick"; setTip(pick, "Another colour"); pick.value = lit || streamColour(key);
    pick.addEventListener("change", function () { setStreamRule(key, "highlight:" + pick.value.toLowerCase()); closeStreamMenu(); });
    swatches.appendChild(pick);
    menu.appendChild(swatches);
    item("Only their chat", "only", rule === "only");
    var note = doc.createElement("div"); note.className = "glorp-embed-note"; note.textContent = (a.getAttribute("data-platform") === "youtube" ? "Kept until you undo it, and moves to the channel's next stream." : "Kept until you undo it.") + " Your own lines and mentions of you always show."; menu.appendChild(note);
    menu.appendChild(doc.createElement("hr"));
    var openKey = autoOpenKey(a), opens = autoOpenList().indexOf(openKey) >= 0;
    var auto = doc.createElement("button");
    auto.type = "button"; auto.setAttribute("role", "menuitemcheckbox"); auto.setAttribute("aria-checked", String(opens)); auto.textContent = "Open by itself when it's here";
    auto.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); setAutoOpen(openKey, !opens); closeStreamMenu(); });
    menu.appendChild(auto);
    var autoNote = doc.createElement("div"); autoNote.className = "glorp-embed-note";
    autoNote.textContent = a.getAttribute("data-platform") === "youtube" ? "While Destiny is offline. YouTube streams are matched by the channel name shown." : "While Destiny is offline, ahead of what the site hosts.";
    menu.appendChild(autoNote);
    // Several streams at once: on bigscreen's page, beside its own player.
    var multiKey = multiNorm(a.getAttribute("data-platform") + "/" + a.getAttribute("data-id"));
    if (multiUrl(a.getAttribute("data-platform"), a.getAttribute("data-id"), multiOneSound(), [])) {
      var inMulti = multiList().indexOf(multiKey) >= 0, full = !inMulti && multiBeside().length >= MULTI_MAX;
      menu.appendChild(doc.createElement("hr"));
      var along = doc.createElement("button");
      along.type = "button"; along.setAttribute("role", "menuitemcheckbox"); along.setAttribute("aria-checked", String(inMulti));
      along.textContent = "Watch alongside"; along.disabled = full;
      along.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); setMulti(multiKey, !inMulti); closeStreamMenu(); });
      menu.appendChild(along);
      var alongNote = doc.createElement("div"); alongNote.className = "glorp-embed-note";
      alongNote.textContent = full ? "Already " + MULTI_MAX + " beside the main stream; close one first." :
        multiOneSound() ? "Its own player beside the main one, muted until you pick it to listen." : "Its own player beside the main one, with its sound.";
      menu.appendChild(alongNote);
    }
    doc.body.appendChild(menu);
    var w = doc.defaultView, r = menu.getBoundingClientRect();
    menu.style.left = Math.max(4, Math.min(x, w.innerWidth - r.width - 4)) + "px";
    menu.style.top = Math.max(4, Math.min(y, w.innerHeight - r.height - 4)) + "px";
    // Closed by a click anywhere else: on this page, in chat's frame (a page of its own, whose
    // clicks never reach this one), or in the player (the top page loses focus to its frame).
    var away = function (e) { if (!menu.contains(e.target)) closeStreamMenu(); };
    var inChat = function () { closeStreamMenu(); };
    var key2 = function (e) { if (e.key === "Escape") closeStreamMenu(); };
    var blur = function () { setTimeout(function () { if (doc.activeElement && doc.activeElement.tagName === "IFRAME") closeStreamMenu(); }, 0); };
    setTimeout(function () {
      doc.addEventListener("mousedown", away, true); doc.addEventListener("keydown", key2, true); w.addEventListener("blur", blur);
      if (document !== doc) { document.addEventListener("mousedown", inChat, true); document.addEventListener("keydown", key2, true); }
    }, 0);
    menu._off = function () {
      doc.removeEventListener("mousedown", away, true); doc.removeEventListener("keydown", key2, true); w.removeEventListener("blur", blur);
      if (document !== doc) { document.removeEventListener("mousedown", inChat, true); document.removeEventListener("keydown", key2, true); }
    };
  }

  // ---- Several streams at once (bigscreen) ----
  // Streams from the list of what chat is watching, played beside bigscreen's own player:
  // "Watch alongside" in the ⋯ menu. Glorp makes their players as the site makes its own
  // (same addresses, same iframe), on bigscreen's top page, in #stream-wrap next to #embed,
  // and never touches the site's player or the address's hash for them. This browser only:
  //   state.local.multiEmbeds  ["platform/id", ...], MULTI_MAX at most, kept across reloads;
  //   state.local.multiLayout  "strip" (the main one big, the others in a row under it), "side"
  //                            (the others in a column to its right),
  //                            "grid" (all the same size) or "float" (moved and sized by hand);
  //   state.local.multiSound   "one": only the main stream has sound, the others start muted
  //                            (by their address) and the speaker on one makes it the main one;
  //                            "all": every player has its own sound;
  //   state.local.multiPos     { key: { x, y, w } } for "float": where (0-1 of the room left
  //                            over) and how wide (0-1 of the room); its size button steps
  //                            through MULTI_SIZES, and let go near the window's edge, it goes to it;
  //   state.local.multiSplit   { strip, side }: how much room the others take (multiShare),
  //                            set by dragging the line between them and the main one.
  // Each is a whole player decoding its stream, so they're few; while the page is stacked
  // (narrow or upright) they're taken out, not hidden, so none plays unseen. A player isn't
  // moved in the page once made (that would load it again): layouts are CSS on #stream-wrap,
  // and a player is made again only when its address changes (the sound choice).
  var MULTI_MAX = 3;
  var MULTI_ALLOW = "fullscreen; autoplay; encrypted-media; picture-in-picture; web-share";
  var MULTI_PLATFORMS = { rumble: "Rumble", angelthump: "AngelThump", linkers: "Linkers" };
  // Channel names on these are the same whatever their case (chat writes kick/Destiny as often
  // as kick/destiny); the others' ids aren't.
  var MULTI_ANY_CASE = { twitch: 1, kick: 1, angelthump: 1 };
  /** [key] ("platform/id") as the list keeps it: the platform in small letters, and the id where case doesn't matter. */
  function multiNorm(key) {
    if (typeof key !== "string") return key;
    var i = key.indexOf("/");
    if (i < 0) return key;
    var platform = key.slice(0, i).toLowerCase(), id = key.slice(i + 1);
    return platform + "/" + (MULTI_ANY_CASE[platform] ? id.toLowerCase() : id);
  }
  function multiList() {
    var l = state.local.multiEmbeds, seen = {};
    // One more than are shown: the main stream may be one of them (picked from the list), and
    // goes back beside it when another is picked.
    return Array.isArray(l) ? l.filter(function (k) { return typeof k === "string" && /^[a-z-]+\/[\w.:\/-]{1,120}$/i.test(k); })
      .map(multiNorm).filter(function (k) { return seen[k] ? false : (seen[k] = true); }).slice(0, MULTI_MAX + 1) : [];
  }
  /** Those beside the main stream, not counting it. */
  function multiBeside() { var main = multiMain(); return multiList().filter(function (k) { return k !== main; }).slice(0, MULTI_MAX); }
  /** Streams beside the main one loaded though only the main one should have sound: Glorp can't tell their players to start muted, and you said to load them anyway. */
  function multiLoud() { var l = state.local.multiLoud; return Array.isArray(l) ? l.filter(function (k) { return typeof k === "string"; }) : []; }
  /** How see-through a floating player is: 0.2 to 1 (not at all). */
  function multiOpacity(key) {
    var v = state.local.multiOpacity && state.local.multiOpacity[key];
    return typeof v === "number" && isFinite(v) ? Math.min(1, Math.max(0.2, v)) : 1;
  }
  function multiLayout() { var v = state.local.multiLayout; return v === "side" || v === "grid" || v === "float" ? v : "strip"; }
  /** How much of the room the others take in "strip" (the row's height) or "side" (the column's width): 0.12 to 0.5, 0.24 unless dragged. */
  function multiShare(layout) {
    var v = state.local.multiSplit && state.local.multiSplit[layout];
    return typeof v === "number" && isFinite(v) ? Math.min(MULTI_SHARE_MAX, Math.max(MULTI_SHARE_MIN, v)) : 0.24;
  }
  var MULTI_SHARE_MIN = 0.12, MULTI_SHARE_MAX = 0.5;
  /** Floating players' sizes, as a share of the window's width, for the size button. */
  var MULTI_SIZES = [["S", "small", 0.2], ["M", "medium", 0.3], ["L", "large", 0.45]];
  function multiOneSound() { return state.local.multiSound !== "all"; }
  /** DGG Radio's stream beside the main one plays with sound though only the main one should (on unless turned off). */
  function multiRadioLoud() { return state.local.multiRadioLoud !== false; }
  /** The channel the DGG Radio card's station streams to ("kick/dggjams"), kept by the frame the card is in; null for none. */
  function radioStreamKey() { var k = state.local.radioStream; return typeof k === "string" && /^[a-z-]+\/[\w.-]{1,64}$/.test(k) ? k : null; }
  function multiSplit(key) { var i = key.indexOf("/"); return { platform: key.slice(0, i), id: key.slice(i + 1) }; }
  /**
   * A player's address, as bigscreen makes it (its getEmbedUrl), [muted] by the address where
   * the platform has a way; null for one Glorp can't play here, or can't mute when it must.
   */
  function multiUrl(platform, id, muted, parents) {
    var e = encodeURIComponent, par = (parents || []).map(function (h) { return "&parent=" + e(h); }).join("");
    switch (platform) {
      case "twitch": return "https://player.twitch.tv/?channel=" + e(id) + par + (muted ? "&muted=true" : "");
      case "twitch-vod": return "https://player.twitch.tv/?video=" + e(id) + par + (muted ? "&muted=true" : "");
      case "twitch-clip": return "https://clips.twitch.tv/embed?clip=" + e(id) + par + (muted ? "&muted=true" : "");
      case "youtube": return "https://www.youtube.com/embed/" + e(id) + "?autoplay=1&playsinline=1" + (muted ? "&mute=1" : "");
      case "kick": return "https://player.kick.com/" + e(id) + "?autoplay=true" + (muted ? "&muted=true" : "");
      case "vimeo": return "https://player.vimeo.com/video/" + e(id) + "?autoplay=1" + (muted ? "&muted=1" : "");
      // Linkers' embed starts muted unless muted=0 asks for sound (linkers.ooo since 20 Dec).
      case "linkers": return "https://linkers.ooo/streaming/embed/player/" + e(id) + "?autoplay=1" + (muted ? "&muted=1" : "&muted=0");
    }
    if (muted) return null;
    switch (platform) {
      case "rumble": return "https://rumble.com/embed/" + id;
      case "angelthump": return "https://player.angelthump.com/?channel=" + e(id);
    }
    return null;
  }
  /** The hosts Twitch's player is told it's embedded on, as bigscreen tells it. */
  function multiParents(doc) {
    try {
      var l = JSON.parse(doc.querySelector(".streams-metadata[data-twitch-parents]").getAttribute("data-twitch-parents"));
      if (Array.isArray(l) && l.length) return l.filter(function (h) { return typeof h === "string"; });
    } catch (e) { /* not on the page */ }
    return [doc.location.hostname];
  }
  /**
   * What bigscreen's own player shows, as "platform/id": from the hash, else (the site's own
   * pick: Destiny, or what it hosts) read back from its player's address; null if neither says.
   */
  function multiMain() {
    var top = document;
    try { top = window.top.document; } catch (e) { /* another site's page: this one */ }
    var m = /^#([a-z-]+)\/(.+)$/i.exec(top.location.hash);
    if (m) { try { return multiNorm(m[1] + "/" + decodeURIComponent(m[2])); } catch (e) { return multiNorm(m[1] + "/" + m[2]); } }
    var f = top.querySelector("#embed iframe");
    return f ? multiNorm(multiKeyOf(f.src)) : null;
  }
  /** The "platform/id" a player's address [src] plays, as multiUrl makes them; null for others. */
  function multiKeyOf(src) {
    var u;
    try { u = new URL(src); } catch (e) { return null; }
    var q = function (k) { return u.searchParams.get(k); }, seg = u.pathname.split("/").filter(Boolean), d = function (x) { try { return decodeURIComponent(x); } catch (e) { return x; } };
    switch (u.hostname) {
      case "player.twitch.tv": return q("channel") ? "twitch/" + q("channel") : q("video") ? "twitch-vod/" + q("video") : null;
      case "clips.twitch.tv": return q("clip") ? "twitch-clip/" + q("clip") : null;
      case "www.youtube.com": case "www.youtube-nocookie.com": return seg[0] === "embed" && seg[1] ? "youtube/" + d(seg[1]) : null;
      case "player.kick.com": return seg[0] ? "kick/" + d(seg[0]) : null;
      case "player.vimeo.com": return seg[0] === "video" && seg[1] ? "vimeo/" + seg[1] : null;
      case "rumble.com": return seg[0] === "embed" && seg[1] ? "rumble/" + seg[1] : null;
      case "player.angelthump.com": return q("channel") ? "angelthump/" + q("channel") : null;
      case "linkers.ooo": return seg[2] === "player" && seg[3] ? "linkers/" + d(seg[3]) : null;
    }
    return null;
  }
  /** The name the list shows for [key], else its id. */
  function multiName(doc, key) {
    var k = multiSplit(key), list = doc.getElementById("chat-panel-embeds");
    var a = list && Array.prototype.find.call(list.querySelectorAll("a.embed-link[data-platform][data-id]"), function (x) {
      return x.getAttribute("data-platform") === k.platform && x.getAttribute("data-id").toLowerCase() === k.id.toLowerCase();
    });
    var t = a && (a.querySelector(".embed-link__text") || a).textContent.trim();
    return t || k.id;
  }
  function setMulti(key, on) {
    key = multiNorm(key);
    var l = multiList().filter(function (k) { return k !== key; });
    if (on) {
      var main = multiMain();
      if (l.filter(function (k) { return k !== main; }).length >= MULTI_MAX) return;
      // The main stream kept on the list as well: it gives way to the newest.
      if (l.length > MULTI_MAX) l = l.filter(function (k) { return k !== main; });
      l.push(key);
    } else {
      if (multiLoud().indexOf(key) >= 0) state.local.multiLoud = multiLoud().filter(function (k) { return k !== key; });
      if (state.local.multiOpacity && key in state.local.multiOpacity) { var o = Object.assign({}, state.local.multiOpacity); delete o[key]; state.local.multiOpacity = o; }
    }
    state.local.multiEmbeds = l;
    save();
    diag("multi", (on ? "added " : "removed ") + key + " (" + l.length + " beside the main one)");
    apply();
  }
  /**
   * [key] becomes bigscreen's own (with the sound, in "one"); what was there takes its place
   * and its floating spot. [key] stays on the list, so it goes back beside the main one when
   * another is picked.
   */
  function multiSwap(key) {
    key = multiNorm(key);
    if (multiList().indexOf(key) < 0) return;
    multiMainChanges(key);
    location.hash = key;
    apply();
  }
  /**
   * The list as [key] becomes the main stream (by its speaker, or picked in bigscreen's list):
   * the stream that was the main one goes beside it, in [key]'s place if [key] was beside it,
   * else at the end if there's room (with none beside it, or no room, the site's own way: it
   * closes). [key] stays on the list, to go back beside the main one later.
   */
  function multiMainChanges(key) {
    key = multiNorm(key);
    var main = multiMain(), l = multiList(), i = l.indexOf(key);
    if (!main || main === key) return;
    var beside = multiBeside();
    if (!beside.length) return;
    var j = l.indexOf(main);
    if (i >= 0) {
      if (j >= 0) { l[j] = key; l[i] = main; } else { l[i] = main; l.push(key); }
    } else if (beside.length >= MULTI_MAX) {
      // No room: it closes (off the list too, or it would come back over the others).
      if (j >= 0) { l.splice(j, 1); state.local.multiEmbeds = l; save(); }
      diag("multi", "main now " + key + "; no room beside it for " + main);
      return;
    } else {
      if (j < 0) l.push(main);
      l.push(key);
    }
    var pos = Object.assign({}, state.local.multiPos);
    if (i >= 0 && pos[key]) { pos[main] = pos[key]; state.local.multiPos = pos; }
    state.local.multiEmbeds = l.slice(0, MULTI_MAX + 1);
    save();
    diag("multi", "main now " + key + ", " + main + " beside it");
  }
  /** Players beside the main one are laid out around it (not floating over it). */
  function multiAround() {
    if (window.top !== window || multiLayout() === "float") return false;
    var wrap = document.getElementById("stream-wrap");
    return !!wrap && !!wrap.querySelector(":scope>.glorp-tile");
  }
  var MULTI_CSS =
    "#stream-wrap.glorp-multi-strip,#stream-wrap.glorp-multi-side,#stream-wrap.glorp-multi-grid{display:grid !important;gap:4px;place-items:stretch}" +
    "#stream-wrap.glorp-multi-grid{grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:minmax(0,1fr)}" +
    "#stream-wrap.glorp-multi-strip{grid-template-columns:repeat(var(--glorp-n),minmax(0,1fr));grid-template-rows:minmax(0,1fr) minmax(0,var(--glorp-share,24%)) auto}" +
    "#stream-wrap.glorp-multi-strip>#embed{grid-column:1/-1}" +
    "#stream-wrap.glorp-multi-side{grid-template-columns:minmax(0,1fr) minmax(0,var(--glorp-share,24%));grid-template-rows:repeat(var(--glorp-n),minmax(0,1fr)) auto}" +
    "#stream-wrap.glorp-multi-side>#embed{grid-column:1;grid-row:1/span var(--glorp-n)}#stream-wrap.glorp-multi-side>.glorp-tile{grid-column:2}" +
    "#stream-wrap.glorp-multi-grid{grid-template-rows:repeat(var(--glorp-rows,2),minmax(0,1fr)) auto}" +
    // Bigscreen's own bar under its player (the title, Subscribe, Donate; outside cinema mode) across
    // the bottom, not in a player's place.
    ":is(#stream-wrap.glorp-multi-strip,#stream-wrap.glorp-multi-side,#stream-wrap.glorp-multi-grid)>#stream-controls{grid-column:1/-1;order:99}" +
    // The line between the main one and the others, dragged to share the room: out of the grid's
    // flow, put in the gap by multiSplitPlace from where the players are; a grip shows it's there.
    ".glorp-split{display:none;position:absolute;z-index:4;touch-action:none}" +
    "#stream-wrap.glorp-multi-strip>.glorp-split{display:block;cursor:ns-resize}#stream-wrap.glorp-multi-side>.glorp-split{display:block;cursor:ew-resize}" +
    ".glorp-split::before,.glorp-split::after{content:'';position:absolute;transition:background .12s}" +
    ".glorp-split::before{background:transparent}.glorp-split:is(:hover,.glorp-split-on)::before{background:rgba(255,255,255,.35)}" +
    ".glorp-split::after{border-radius:3px;background:rgba(255,255,255,.45);box-shadow:0 0 0 1px rgba(0,0,0,.5)}.glorp-split:is(:hover,.glorp-split-on)::after{background:#fff}" +
    "#stream-wrap.glorp-multi-strip>.glorp-split::before{left:0;right:0;top:4px;height:4px}#stream-wrap.glorp-multi-strip>.glorp-split::after{left:50%;top:3px;width:40px;height:6px;margin-left:-20px}" +
    "#stream-wrap.glorp-multi-side>.glorp-split::before{top:0;bottom:0;left:4px;width:4px}#stream-wrap.glorp-multi-side>.glorp-split::after{top:50%;left:3px;width:6px;height:40px;margin-top:-20px}" +
    ".stream-panel:not(.stream-panel--theater) #stream-wrap:is(.glorp-multi-strip,.glorp-multi-side){position:relative}" +
    ":is(#stream-wrap.glorp-multi-strip,#stream-wrap.glorp-multi-side,#stream-wrap.glorp-multi-grid)>#embed{position:relative !important;inset:auto !important;margin:0 !important;width:100% !important;height:100% !important;" +
      "max-width:none !important;max-height:none !important;aspect-ratio:auto !important;order:0}" +
    ".glorp-tile{position:relative;z-index:3;min-width:0;min-height:0;background:#000}" +
    ".glorp-tile>iframe{position:absolute;inset:0;width:100%;height:100%;border:0}" +
    ".glorp-tile-wait{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:28px 12px 12px;text-align:center;color:#aaa;" +
      "font:13px/1.4 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;background:#111;flex-direction:column;gap:8px}" +
    ".glorp-tile-wait p{margin:0}.glorp-tile-wait button{padding:4px 10px;border:1px solid #555;border-radius:4px;background:#252525;color:#ddd;font:inherit;cursor:pointer}" +
    ".glorp-tile-wait button:hover{background:#333;color:#fff}" +
    ".glorp-tile:has(>.glorp-tile-wait)>.glorp-tile-bar{opacity:1}" +
    ".stream-panel:not(.stream-panel--theater) #stream-wrap.glorp-multi-float{position:relative}" +
    // Floating players go anywhere in the window, over the docked chat too, as the radio card
    // does: fixed to the window. bigscreen's #stream-panel has contain:layout, which would hold
    // them inside it and under chat, so it's dropped while any float.
    // #stream-wrap (z-index 2) would hold them under the strip of open streams at the top of
    // chat (#chat-panel-embeds, a flex item at z-index 6), so it isn't a layer of its own then
    // (what's in it keeps its order: the main player 3, its controls 3 after it), and the
    // floating players go to 7-9: over that strip, under chat lying over the stream (20) and
    // bigscreen's dialogs (50 and up).
    "#stream-wrap.glorp-multi-float>.glorp-tile{position:fixed;left:var(--glorp-tx);top:var(--glorp-ty);width:var(--glorp-tw);aspect-ratio:16/9;z-index:7;box-shadow:0 2px 8px rgba(0,0,0,.5)}" +
    "#stream-panel:has(>#stream-wrap.glorp-multi-float>.glorp-tile){contain:none !important}" +
    "#stream-wrap.glorp-multi-float:has(>.glorp-tile){z-index:auto !important}" +
    ".glorp-tile-bar{position:absolute;top:0;left:0;right:0;z-index:1;display:flex;align-items:center;gap:2px;padding:2px 4px;background:rgba(0,0,0,.75);color:#ddd;" +
      "font:12px/20px system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;opacity:0;transition:opacity .15s}" +
    ".glorp-tile:hover>.glorp-tile-bar,html.glorp-moving .glorp-tile-bar{opacity:1}" +
    "#stream-wrap.glorp-multi-float .glorp-tile-bar{cursor:move}" +
    ".glorp-tile-name{flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;padding:0 4px}" +
    ".glorp-tile-bar button{flex:none;width:22px;height:20px;padding:0;border:0;border-radius:4px;background:none;color:inherit;font:14px/20px system-ui,sans-serif;cursor:pointer}" +
    ".glorp-tile-bar button:hover{background:#333;color:#fff}" +
    ".glorp-tile-fade{display:none;flex:none;width:64px;margin:0 4px;cursor:pointer}#stream-wrap.glorp-multi-float .glorp-tile-fade{display:block}" +
    ".glorp-tile-bar .glorp-tile-size{display:none;font:600 11px/20px system-ui,sans-serif}#stream-wrap.glorp-multi-float .glorp-tile-size{display:block}" +
    ".glorp-tile-grip{display:none;position:absolute;right:0;bottom:0;z-index:1;width:16px;height:16px;cursor:nwse-resize;touch-action:none;opacity:0}" +
    ".glorp-tile-grip::after{content:'';position:absolute;inset:4px;border:solid rgba(255,255,255,.8);border-width:0 2px 2px 0}" +
    "#stream-wrap.glorp-multi-float .glorp-tile-grip{display:block}.glorp-tile:hover>.glorp-tile-grip{opacity:1}" +
    // Alt held (as for chat over the stream): the bars and grips step aside for each player's own
    // controls, and floating players let clicks through to the main one under them.
    "html[data-glorp-pass] :is(.glorp-tile-bar,.glorp-tile-grip){display:none !important}" +
    "#stream-wrap.glorp-multi-float>.glorp-tile{opacity:var(--glorp-to,1);transition:opacity .15s}" +
    "html[data-glorp-pass] #stream-wrap.glorp-multi-float>.glorp-tile{opacity:calc(var(--glorp-to,1) * .35);pointer-events:none}" +
    "html[data-glorp-pass] #stream-wrap.glorp-multi-float>.glorp-tile *{pointer-events:none !important}";
  var multiStyle = null, multiWatching = false;
  /** The player touched last on top of the others: 7, 8, 9 in the order they were touched. */
  function multiRaise(tile) {
    var all = Array.prototype.slice.call(tile.parentNode.querySelectorAll(":scope>.glorp-tile"));
    all.sort(function (a, b) { return (a === tile) - (b === tile) || (parseInt(a.style.zIndex, 10) || 0) - (parseInt(b.style.zIndex, 10) || 0); });
    all.forEach(function (t, i) { t.style.zIndex = String(7 + i); });
  }
  /** On bigscreen's top page: the players beside the main one, as the settings say. */
  function applyMulti() {
    if (window.top !== window || !/^\/bigscreen\/?$/.test(location.pathname)) return;
    var wrap = document.getElementById("stream-wrap");
    if (!wrap) return;
    watchMulti(wrap);
    var wide = window.matchMedia(SIDE_BY_SIDE_QUERY).matches;
    var main = multiMain(), one = multiOneSound(), parents = multiParents(document);
    var keys = wide ? multiBeside() : [];
    var want = {}, radioKey = multiRadioLoud() ? radioStreamKey() : null;
    // A stream whose player can't start muted, while only the main one has sound: its place is
    // kept without a player ("" here), until its speaker makes it the main one. DGG Radio's
    // stream beside the main one has its sound all the same: it's there to be heard.
    keys.forEach(function (k) {
      var mute = one && k.toLowerCase() !== radioKey;
      var p = multiSplit(k), u = multiUrl(p.platform, p.id, mute, parents);
      var loud = mute && !u ? multiUrl(p.platform, p.id, false, parents) : null;
      if (u) want[k] = u; else if (loud) want[k] = multiLoud().indexOf(k) >= 0 ? loud : "";
    });
    keys = keys.filter(function (k) { return want[k] != null; });
    wrap.querySelectorAll(":scope>.glorp-tile").forEach(function (t) {
      if (want[t.dataset.key] !== t.dataset.src) { diag("multi", "player closed: " + t.dataset.key); t.remove(); }
    });
    keys.forEach(function (k, i) {
      var t = wrap.querySelector(':scope>.glorp-tile[data-key="' + CSS.escape(k) + '"]');
      if (!t) { t = multiTile(k, want[k]); wrap.appendChild(t); diag("multi", "player made: " + k + (one ? " (muted)" : "")); }
      t.style.order = String(i + 1);
      t.style.setProperty("--glorp-to", String(multiOpacity(k)));
      var name = multiName(document, k);
      t.querySelector(".glorp-tile-name").textContent = name;
      var sw = t.querySelector(".glorp-tile-swap");
      sw.textContent = one ? "\uD83D\uDD0A" : "\u21C4";
      sw.setAttribute("aria-label", one ? "Listen to " + name + " (it becomes the main stream)" : "Make " + name + " the main stream");
      setTip(sw, one ? "Listen: this becomes the main stream" : "Make this the main stream");
    });
    var layout = multiLayout(), any = keys.length > 0;
    wrap.classList.toggle("glorp-multi-strip", any && layout === "strip");
    wrap.classList.toggle("glorp-multi-side", any && layout === "side");
    // Not while the line is being dragged (something else redrawing the players mustn't put it back).
    var dragging = wrap.querySelector(":scope>.glorp-split.glorp-split-on");
    if ((layout === "strip" || layout === "side") && !dragging) wrap.style.setProperty("--glorp-share", (multiShare(layout) * 100).toFixed(1) + "%");
    wrap.style.setProperty("--glorp-rows", String(Math.max(1, Math.ceil((keys.length + 1) / 2))));
    multiSplitLine(wrap);
    multiSplitPlace(wrap);
    wrap.classList.toggle("glorp-multi-grid", any && layout === "grid");
    wrap.classList.toggle("glorp-multi-float", any && layout === "float");
    wrap.style.setProperty("--glorp-n", String(Math.max(1, keys.length)));
    markOverlayButton();
    placeMultiFloat();
    placeGlow();
  }
  /**
   * The line between the main stream and the others ("strip", "side") in the gap between them,
   * from where they are (bigscreen's own padding and bar around them included).
   */
  function multiSplitPlace(wrap) {
    var line = wrap.querySelector(":scope>.glorp-split"), embed = document.getElementById("embed"), tile = wrap.querySelector(":scope>.glorp-tile");
    if (!line || !embed || !tile) return;
    var layout = multiLayout(), w = wrap.getBoundingClientRect(), e = embed.getBoundingClientRect(), t = tile.getBoundingClientRect();
    var ox = w.left + wrap.clientLeft, oy = w.top + wrap.clientTop, st = line.style;
    if (layout === "strip") {
      st.left = (e.left - ox) + "px"; st.width = e.width + "px"; st.height = "12px"; st.top = ((e.bottom + t.top) / 2 - 6 - oy) + "px";
    } else if (layout === "side") {
      st.top = (e.top - oy) + "px"; st.height = e.height + "px"; st.width = "12px"; st.left = ((e.right + t.left) / 2 - 6 - ox) + "px";
    }
  }
  /** Once: that line, dragged to share the room (it follows the pointer: the row's or column's size in pixels); a double-click puts it back. */
  function multiSplitLine(wrap) {
    if (wrap.querySelector(":scope>.glorp-split")) return;
    var line = el("div", { "class": "glorp-split", "aria-hidden": "true", title: "Drag to size; double-click to put back" });
    var layout = null, from = null, frame = 0;
    var share = function (dx, dy) {
      var v = (from.size - (layout === "side" ? dx : dy)) / from.room;
      return Math.min(MULTI_SHARE_MAX, Math.max(MULTI_SHARE_MIN, v));
    };
    dragFrom(line, null, function () {
      layout = multiLayout();
      var tile = wrap.querySelector(":scope>.glorp-tile");
      if ((layout !== "strip" && layout !== "side") || !tile) return false;
      var cs = getComputedStyle(wrap), t = tile.getBoundingClientRect();
      // Shares are of the grid's own box (inside bigscreen's padding).
      from = layout === "side" ? { size: t.width, room: wrap.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) }
        : { size: t.height, room: wrap.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) };
      if (!(from.room > 0)) return false;
      line.classList.add("glorp-split-on");
    }, function (dx, dy) {
      wrap.style.setProperty("--glorp-share", (share(dx, dy) * 100).toFixed(2) + "%");
      if (!frame) frame = requestAnimationFrame(function () { frame = 0; multiSplitPlace(wrap); });
    }, function (gone) {
      line.classList.remove("glorp-split-on");
      if (!gone) return;
      var all = Object.assign({}, state.local.multiSplit);
      all[layout] = Math.round(share(gone.dx, gone.dy) * 1000) / 1000;
      state.local.multiSplit = all;
      save();
      diag("multi", layout + " share " + all[layout]);
      applyMulti();
    });
    line.addEventListener("dblclick", function () {
      var all = Object.assign({}, state.local.multiSplit);
      delete all[multiLayout()];
      state.local.multiSplit = all;
      save();
      applyMulti();
    });
    wrap.appendChild(line);
    // Kept in the gap as the page or bigscreen's player changes size.
    if (typeof ResizeObserver !== "undefined") {
      var ro = new ResizeObserver(function () { multiSplitPlace(wrap); });
      ro.observe(wrap);
      var embed = document.getElementById("embed");
      if (embed) ro.observe(embed);
    }
  }
  /** Which of MULTI_SIZES floating player [key] is nearest (by its kept width, else the default 0.28). */
  function multiSizeAt(key) {
    var p = state.local.multiPos && state.local.multiPos[key], w = p && typeof p.w === "number" ? p.w : 0.28, best = 0;
    MULTI_SIZES.forEach(function (z, i) { if (Math.abs(z[2] - w) < Math.abs(MULTI_SIZES[best][2] - w)) best = i; });
    return best;
  }
  function multiTile(key, src) {
    var swap = el("button", { type: "button", "class": "glorp-tile-swap", onclick: function (e) { e.stopPropagation(); multiSwap(key); } });
    var close = el("button", { type: "button", "class": "glorp-tile-close", text: "\u2715", "aria-label": "Stop watching this one", tip: "Stop watching this one",
      onclick: function (e) { e.stopPropagation(); setMulti(key, false); } });
    // How see-through it is (floating only), as state.local.multiOpacity[key], this browser only.
    var fade = el("input", { type: "range", "class": "glorp-tile-fade", min: "20", max: "100", step: "5", value: String(Math.round(multiOpacity(key) * 100)),
      "aria-label": "How see-through this one is", title: "How see-through this one is",
      oninput: function () {
        var o = Object.assign({}, state.local.multiOpacity);
        o[key] = Number(fade.value) / 100;
        state.local.multiOpacity = o;
        tile.style.setProperty("--glorp-to", String(o[key]));
        save();
      } });
    // Floating: small, medium, large in turn, keeping its place.
    var size = el("button", { type: "button", "class": "glorp-tile-size", onclick: function (e) {
      e.stopPropagation();
      var next = MULTI_SIZES[(multiSizeAt(key) + 1) % MULTI_SIZES.length];
      var pos = Object.assign({}, state.local.multiPos), b = tile.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight;
      var p = pos[key] || radioFraction(b.left, b.top, b.width, b.height, W, H);
      pos[key] = { x: p.x, y: p.y, w: next[2] };
      state.local.multiPos = pos;
      save();
      placeMultiFloat();
      sizeLabel();
    } });
    var sizeLabel = function () {
      var now = MULTI_SIZES[multiSizeAt(key)], next = MULTI_SIZES[(multiSizeAt(key) + 1) % MULTI_SIZES.length];
      size.textContent = now[0];
      size.setAttribute("aria-label", "Size: " + now[1] + ". Click for " + next[1]);
      size.title = "Size: " + now[1] + ". Click for " + next[1];
    };
    sizeLabel();
    var bar = el("div", { "class": "glorp-tile-bar" }, [el("span", { "class": "glorp-tile-name" }), fade, size, swap, close]);
    var frame;
    if (src) {
      frame = document.createElement("iframe");
      frame.className = "embed-frame";
      // Glorp's player in it (Kick, AngelThump) knows it's a small one beside the main stream.
      frame.name = "glorp-tile";
      frame.setAttribute("allow", MULTI_ALLOW);
      frame.setAttribute("allowfullscreen", "");
      frame.src = src;
    } else {
      frame = el("div", { "class": "glorp-tile-wait" }, [
        el("p", { text: "Glorp can't tell " + MULTI_PLATFORMS[multiSplit(key).platform] + "'s player to start muted, so it waits here. It may play with sound if loaded; its speaker makes it the main stream." }),
        el("button", { type: "button", text: "Load it anyway", onclick: function (e) {
          e.stopPropagation();
          state.local.multiLoud = multiLoud().filter(function (k) { return k !== key; }).concat([key]);
          save();
          diag("multi", "loading " + key + " though it may have sound");
          apply();
        } })]);
    }
    var grip = el("div", { "class": "glorp-tile-grip", "aria-hidden": "true" });
    var tile = el("div", { "class": "glorp-tile", "data-key": key, "data-src": src }, [frame, bar, grip]);
    // Floating: moved by its bar, sized from its corner (the height follows, 16:9), on top once touched.
    var room = null, from = null;
    var begin = function () {
      multiRaise(tile);
      if (multiLayout() !== "float") return false;
      room = { width: window.innerWidth, height: window.innerHeight };
      var b = tile.getBoundingClientRect();
      from = { x: b.left, y: b.top, w: b.width };
    };
    var done = function (gone) {
      if (!gone) return;
      var x = parseFloat(tile.style.getPropertyValue("--glorp-tx")), y = parseFloat(tile.style.getPropertyValue("--glorp-ty")), w = parseFloat(tile.style.getPropertyValue("--glorp-tw"));
      // Let go within 24 px of the window's edge, it goes to the edge (two edges: the corner).
      var h = w * 9 / 16, SNAP = 24;
      if (x < SNAP) x = 0; else if (room.width - (x + w) < SNAP) x = room.width - w;
      if (y < SNAP) y = 0; else if (room.height - (y + h) < SNAP) y = room.height - h;
      var at = radioFraction(x, y, w, h, room.width, room.height);
      var pos = Object.assign({}, state.local.multiPos);
      pos[key] = { x: at.x, y: at.y, w: Math.min(1, w / room.width) };
      state.local.multiPos = pos;
      save();
      placeMultiFloat();
      sizeLabel();
    };
    var clamp = function (v, lo, hi) { return Math.round(Math.min(Math.max(v, lo), Math.max(lo, hi))); };
    dragFrom(bar, "button,input", begin, function (dx, dy) {
      tile.style.setProperty("--glorp-tx", clamp(from.x + dx, 0, room.width - from.w) + "px");
      tile.style.setProperty("--glorp-ty", clamp(from.y + dy, 0, room.height - from.w * 9 / 16) + "px");
    }, done);
    dragFrom(grip, null, begin, function (dx) {
      var w = clamp(from.w + dx, 160, Math.min(room.width - from.x, (room.height - from.y) * 16 / 9));
      tile.style.setProperty("--glorp-tw", w + "px");
    }, done);
    return tile;
  }
  /**
   * Floating players where they were left (state.local.multiPos: shares of the window's room,
   * as the radio card's place), else down the stream's left side.
   */
  function placeMultiFloat() {
    var wrap = document.getElementById("stream-wrap");
    if (!wrap || !wrap.classList.contains("glorp-multi-float") || document.documentElement.classList.contains("glorp-moving")) return;
    var W = window.innerWidth, H = window.innerHeight, pos = state.local.multiPos || {};
    var stream = wrap.getBoundingClientRect();
    wrap.querySelectorAll(":scope>.glorp-tile").forEach(function (t, i) {
      var p = pos[t.dataset.key] || {};
      var w = Math.round(Math.max(160, Math.min(typeof p.w === "number" && p.w > 0 ? p.w * W : stream.width * 0.28, W, H * 16 / 9)));
      var h = w * 9 / 16;
      var at = radioSpot(p, w, h, W, H, { x: stream.left + 12, y: stream.bottom - (h + 12) * (i + 1) });
      t.style.setProperty("--glorp-tx", at.x + "px");
      t.style.setProperty("--glorp-ty", at.y + "px");
      t.style.setProperty("--glorp-tw", w + "px");
    });
  }
  /** Once: the stylesheet, and what changes where the players go (the hash, the page's width, its size). */
  function watchMulti(wrap) {
    if (multiWatching) return;
    multiWatching = true;
    multiStyle = document.createElement("style");
    multiStyle.id = "glorp-multi-style";
    multiStyle.textContent = MULTI_CSS;
    (document.head || document.documentElement).appendChild(multiStyle);
    window.addEventListener("hashchange", guard("several streams", applyMulti));
    // A stream picked in bigscreen's list while others are beside the main one: the main one
    // goes beside it (as its speaker does), before the site follows the click.
    document.addEventListener("click", guard("several streams", function (e) {
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || !e.target.closest) return;
      if (e.target.closest(".glorp-embed-more")) return;
      var a = e.target.closest("#chat-panel-embeds a.embed-link[data-platform][data-id]");
      if (!a) return;
      var key = a.getAttribute("data-platform") + "/" + a.getAttribute("data-id");
      if (!/^[a-z-]+\/[\w.:\/-]{1,120}$/i.test(key)) return;
      multiMainChanges(key);
    }), true);
    // The site's own pick changing (Destiny going live, a new host) changes its player, not the hash.
    var embed = document.getElementById("embed");
    if (embed && typeof MutationObserver !== "undefined") {
      var soon = null;
      new MutationObserver(function () {
        if (soon) return;
        soon = setTimeout(function () { soon = null; guard("several streams", applyMulti)(); }, 200);
      }).observe(embed, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
    }
    window.matchMedia(SIDE_BY_SIDE_QUERY).addEventListener("change", guard("several streams", applyMulti));
    if (typeof ResizeObserver !== "undefined") new ResizeObserver(function () { placeMultiFloat(); }).observe(wrap);
    window.addEventListener("resize", guard("several streams", placeMultiFloat));
  }

  // ---- Bigscreen's stream: Destiny on Kick, streams that open by themselves
  // Destiny on Kick (state.local.preferKick, this browser only): bigscreen plays Destiny on the
  // platform in the page's localStorage "savedPlatform" when he's live there, "youtube" when
  // none is saved, and saves one only when the switch button is pressed. So Kick opens first
  // and YouTube takes over when it goes live. With this on, "kick" is written there on every
  // page (one origin, one storage), and bigscreen reads it again on each live update.
  function applyPreferKick() {
    try {
      if (state.local.preferKick === true) { if (localStorage.getItem("savedPlatform") !== "kick") localStorage.setItem("savedPlatform", "kick"); }
    } catch (e) { /* no storage: bigscreen picks as it would */ }
  }
  function setPreferKick(on) {
    state.local.preferKick = on;
    save();
    // Off: the site's own default again (YouTube), until the switch button saves another.
    try { if (on) applyPreferKick(); else if (localStorage.getItem("savedPlatform") === "kick") localStorage.removeItem("savedPlatform"); } catch (e) { /* as above */ }
    diag("autoopen", "Destiny on Kick " + (on ? "on" : "off"));
    apply();
  }

  // Streams that open by themselves (state.local.autoOpen, this browser only): a list of
  // "platform/id" (Kick, Twitch and the like, whose id is the channel) and "youtube~name"
  // (YouTube's ids are videos, so a channel is matched by the name the list shows). On
  // bigscreen's top page, while Destiny isn't live and you aren't watching an embed of your
  // own, the first of them in the list of what chat is watching opens as if clicked, ahead
  // of what the site hosts. It closes again when Destiny goes live or it leaves the list;
  // closed by hand, it stays closed until it leaves the list and comes back.
  function autoOpenList() {
    var l = state.local.autoOpen;
    return Array.isArray(l) ? l.filter(function (k) { return typeof k === "string" && /^(?:[a-z-]+\/[\w.:-]{1,80}|youtube~.{1,100})$/i.test(k); }) : [];
  }
  /** The key a stream in bigscreen's list is kept under: YouTube's by the name shown. */
  function autoOpenKey(a) {
    var platform = a.getAttribute("data-platform"), id = a.getAttribute("data-id");
    if (platform !== "youtube") return platform + "/" + id;
    var name = (a.querySelector(".embed-link__text") || a).textContent.trim();
    return name && name !== id ? "youtube~" + name.toLowerCase() : "youtube/" + id;
  }
  function autoOpenLabel(k) { return k.indexOf("youtube~") === 0 ? "YouTube: " + k.slice(8) : k; }
  function setAutoOpen(key, on) {
    var l = autoOpenList().filter(function (k) { return k !== key; });
    if (on) l.push(key);
    state.local.autoOpen = l;
    save();
    diag("autoopen", (on ? "added " : "removed ") + key + " (" + l.length + " in all)");
    apply();
  }
  var autoOpen = { opened: null, closedByHand: {}, destinyLive: null, ready: false, busy: false };
  /** The hash of a stream in the list ("#kick/xqc"). */
  function embedHash(a) { return "#" + a.getAttribute("data-platform") + "/" + a.getAttribute("data-id"); }
  function checkAutoOpen() {
    if (!autoOpen.ready || autoOpen.busy) return;
    var list = document.getElementById("chat-panel-embeds"), controls = document.getElementById("stream-controls");
    if (!list) return;
    var hash = location.hash, manual = /^#[a-z-]+\/./i.test(hash);
    var wanted = autoOpenList();
    // What's in chat's list now, by key.
    var shown = {};
    list.querySelectorAll("a.embed-link[data-platform][data-id]").forEach(function (a) { var k = autoOpenKey(a); if (!shown[k]) shown[k] = a; });
    // Closed by hand: forgotten once the stream leaves the list.
    Object.keys(autoOpen.closedByHand).forEach(function (k) { if (!shown[k]) delete autoOpen.closedByHand[k]; });
    if (autoOpen.opened) {
      if (hash !== autoOpen.opened.hash) {
        // You closed it (no embed now) or picked another: Glorp leaves it to you.
        if (!manual) autoOpen.closedByHand[autoOpen.opened.key] = true;
        diag("autoopen", (manual ? "another embed picked over " : "closed by hand: ") + autoOpen.opened.key);
        autoOpen.opened = null;
        return;
      }
      var gone = !shown[autoOpen.opened.key] || wanted.indexOf(autoOpen.opened.key) < 0;
      if (autoOpen.destinyLive === true || gone) {
        diag("autoopen", "closing " + autoOpen.opened.key + (gone ? ", gone from the list" : ", Destiny is live"));
        autoOpen.opened = null;
        closeEmbed();
      }
      return;
    }
    if (manual || !wanted.length) return;
    // Not live: as the socket said, else as bigscreen shows it (only right while no embed is open).
    var live = autoOpen.destinyLive != null ? autoOpen.destinyLive : !!(controls && controls.dataset.embedType === "live");
    if (live) return;
    for (var i = 0; i < wanted.length; i++) {
      var a = shown[wanted[i]];
      if (!a || autoOpen.closedByHand[wanted[i]]) continue;
      autoOpen.opened = { key: wanted[i], hash: embedHash(a) };
      diag("autoopen", "opening " + wanted[i]);
      // As a click on it in the list: the site follows the hash.
      autoOpen.busy = true;
      location.hash = autoOpen.opened.hash.slice(1);
      autoOpen.busy = false;
      return;
    }
  }
  /** Back to what bigscreen plays by itself, as its own close button does. */
  function closeEmbed() {
    autoOpen.busy = true;
    var btn = document.getElementById("close-embed-btn");
    if (btn) btn.click();
    else { history.pushState(null, "", "/bigscreen"); window.dispatchEvent(new PopStateEvent("popstate")); }
    autoOpen.busy = false;
  }
  /** On bigscreen's top page only: watches the list, the live socket and the hash. */
  function watchAutoOpen(tries) {
    if (window.top !== window || !/^\/bigscreen\/?$/.test(location.pathname)) return;
    var list = document.getElementById("chat-panel-embeds");
    if (!list) { if ((tries || 0) < 60) setTimeout(function () { watchAutoOpen((tries || 0) + 1); }, 500); return; }
    var soon = null;
    var later = function () { if (soon) return; soon = setTimeout(function () { soon = null; guard("auto-open", checkAutoOpen)(); }, 300); };
    new MutationObserver(later).observe(list, { childList: true });
    var controls = document.getElementById("stream-controls");
    if (controls) new MutationObserver(later).observe(controls, { attributes: true, attributeFilter: ["data-embed-type"] });
    window.addEventListener("hashchange", later);
    window.addEventListener("popstate", later);
    // A moment for the site's first state, so a stream doesn't open just as Destiny's comes in.
    setTimeout(function () { autoOpen.ready = true; later(); }, 2500);
  }
  document.addEventListener("glorp-live", function (e) {
    var msg; try { msg = JSON.parse(String(e.detail)); } catch (x) { return; }
    if (!msg || msg.type !== "dggApi:streamInfo" || !Array.isArray(msg.live)) return;
    var live = msg.live.length > 0;
    if (live === autoOpen.destinyLive) return;
    autoOpen.destinyLive = live;
    diag("autoopen", "Destiny " + (live ? "live on " + msg.live.join(", ") : "not live"));
    if (autoOpen.ready) setTimeout(guard("auto-open", checkAutoOpen), 300);
  });

  // ---- Mention sound
  // A short chime when a line that mentions you (or one of chat's own highlight words)
  // arrives. Off by default; follows the account. Only for lines written in the last
  // 15 seconds, so chat's history after a load or reconnect stays quiet, and at most
  // once a second. Made with the page's audio (no file). Browsers allow sound only
  // after a click on the page, so the first mention after a reload may be silent.
  var SOUND_FRESH_MS = 15000;
  var soundCtx = null, soundLast = 0;
  function soundOn() { return get("mentionSound", false) === true; }
  function soundVolume() { var v = Number(get("mentionSoundVolume", 60)); return isFinite(v) ? Math.max(0, Math.min(100, v)) : 60; }
  function chime(volume) {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!soundCtx) soundCtx = new AC();
      if (soundCtx.state === "suspended") soundCtx.resume().catch(function () { /* needs a click first */ });
      var at = soundCtx.currentTime, gain = (volume / 100) * 0.35;
      [[880, 0], [1320, 0.12]].forEach(function (n) {
        var o = soundCtx.createOscillator(), g = soundCtx.createGain();
        o.type = "sine";
        o.frequency.value = n[0];
        g.gain.setValueAtTime(0.0001, at + n[1]);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), at + n[1] + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, at + n[1] + 0.35);
        o.connect(g); g.connect(soundCtx.destination);
        o.start(at + n[1]); o.stop(at + n[1] + 0.4);
      });
    } catch (e) { diag("sound", "couldn't play: " + e.message); }
  }
  function soundFor(line) {
    if (!soundOn() || !line.classList.contains("msg-highlight") || line.classList.contains("msg-own") || line.closest(".chat-output-whisper")) return;
    var t = line.querySelector("time[data-unixtimestamp]");
    var at = t ? Number(t.getAttribute("data-unixtimestamp")) : 0;
    if (!at || Date.now() - at > SOUND_FRESH_MS) return;
    if (Date.now() - soundLast < 1000) return;
    soundLast = Date.now();
    chime(soundVolume());
  }

  // ---- Other streams and sticky mentions -----------------------------------------
  var extraStyle = document.createElement("style");
  function applyExtras() {
    var css = ".glorp-icon{margin-left:.3em;margin-right:-.15em}\n" +
      // Glorp's own lines (updates, the radio) say what they are; chat's info icon isn't theirs.
      ".glorp-update .text::before,.glorp-radio-note .text::before{display:none !important}" +
      // The eye's third step (hiding): a slash across its icon.
      "#chat-watching-focus-btn.glorp-hiding .btn-icon{position:relative}" +
      "#chat-watching-focus-btn.glorp-hiding .btn-icon::after{content:\"\";position:absolute;left:50%;top:0;width:2px;height:100%;margin-left:-1px;border-radius:1px;background:#e8e8e8;box-shadow:0 0 0 1px rgba(0,0,0,.55);transform:rotate(-45deg)}\n";
    var hides = hidingSelectors().join(",");
    if (hides) css += hides + "{display:none!important}\n";
    var html = document.documentElement;
    if ((html.getAttribute("data-glorp-hides") || "") !== hides) { if (hides) html.setAttribute("data-glorp-hides", hides); else html.removeAttribute("data-glorp-hides"); }
    css += HIDING_CSS + hiddenFlairCss() + toolButtonsCss() + streamRulesCss();
    markEmbeds();
    if (extraStyle.textContent !== css) extraStyle.textContent = css;
  }

  // Chat's eye button in three steps, as the app's Show, Dim and Hide: off
  // (everyone), on (other streams' chat dimmed, the site's own), on again
  // (hidden). The step syncs with the app. The site keeps the eye's on and
  // off itself; this only adds the hiding in between.
  var EYE_TIPS = {
    Show: "Dim chat from people watching another stream",
    Dim: "Hide chat from people watching another stream",
    Hide: "Show everyone's chat again",
  };
  function eyeOn() { return !!document.querySelector(".chat.watching-focus"); }
  function eyeStep() { return !eyeOn() ? "Show" : get("otherStreams", "Show") === "Hide" ? "Hide" : "Dim"; }
  function markEye() {
    var eye = document.getElementById("chat-watching-focus-btn");
    if (!eye) return;
    var step = eyeStep();
    eye.classList.toggle("glorp-hiding", step === "Hide");
    eye.setAttribute("aria-label", EYE_TIPS[step]);
    setSiteTip(eye, EYE_TIPS[step]);
  }
  /**
   * A new text for the tooltip chat-gui's tippy gave one of its own buttons ([node], set up as
   * chat started): its data-tippy-content, which tippy doesn't read again, and the instance's
   * setContent. That instance is the page's (node._tippy), out of the script manager's reach,
   * so a line of page script (put in once) calls it on Glorp's "glorp-tippy" event.
   */
  function setSiteTip(node, text) {
    node.setAttribute("data-tippy-content", text);
    var html = document.documentElement;
    if (!html.hasAttribute("data-glorp-tippy")) {
      html.setAttribute("data-glorp-tippy", "");
      try {
        var s = document.createElement("script");
        s.textContent = "document.addEventListener('glorp-tippy',function(e){var t=e.target;if(t&&t._tippy)t._tippy.setContent(String(t.getAttribute('data-tippy-content')||''));},true);";
        (document.head || html).appendChild(s);
        s.remove();
      } catch (e) { /* no page script: the tooltip keeps chat's text, the button's name is right */ }
    }
    if (node._tippy) node._tippy.setContent(text); // a manager that runs Glorp in the page itself
    else node.dispatchEvent(new CustomEvent("glorp-tippy", { bubbles: true }));
  }
  function watchEye() {
    // Before the site's own handler: dimmed goes on to hidden without the site
    // turning the eye off; the other steps are the site's own toggle.
    document.addEventListener("click", function (e) {
      if (!e.target.closest || !e.target.closest("#chat-watching-focus-btn")) return;
      var step = eyeStep();
      if (step === "Dim") {
        e.preventDefault();
        e.stopImmediatePropagation();
        set("otherStreams", "Hide");
      } else {
        set("otherStreams", step === "Show" ? "Dim" : "Show");
      }
      setTimeout(markEye, 0);
    }, true);
    markEye();
    watchSwitches();
  }
  // On each bigscreen stream switch: emote combos marked again (below), and a line in
  // Glorp's log of what the eye's steps did with chat. chat-gui marks each line against
  // the stream you watch now (its UPDATEUSER comes within a moment of the switch), so
  // the eye's dimming and hiding follow the switch. Counts only, no names.
  function watchSwitches() {
    var top = null;
    try { if (window.top !== window && window.top.location.hostname === location.hostname) top = window.top; } catch (e) { top = null; }
    if (!top) return;
    var embed = top.location.hash;
    top.addEventListener("hashchange", function () {
      var from = embed;
      embed = top.location.hash;
      if (from === embed) return;
      // chat-gui marks every user line again for the new stream, but not emote combos,
      // which have no one sender and keep the mark from when they ran. A combo marked
      // "same stream" had people on the old one: now another stream. One that wasn't
      // may have had people on the new one: shown, rather than hidden by a guess.
      document.querySelectorAll("#chat-output-frame .msg-chat.msg-emote").forEach(function (l) { l.classList.toggle("watching-same"); });
      setTimeout(function () {
        // The eye's Hide step now hides other lines: runs again.
        markRuns();
        var lines = document.querySelectorAll("#chat-output-frame .msg-chat:is(.msg-user,.msg-emote)");
        var same = 0, shown = 0;
        lines.forEach(function (l) { if (l.classList.contains("watching-same")) same++; if (l.offsetParent !== null) shown++; });
        diag("eye", "switched " + (from || "(none)") + " → " + (embed || "(none)") + "; step " + eyeStep() + "; " + lines.length + " lines, " +
          same + " marked same stream, " + shown + " shown");
      }, 1500);
    });
  }

  var stuck = null;
  var latestMention = null;
  var closedMention = null;
  function checkSticky() {
    if (!stuck) return;
    var frame = document.getElementById("chat-output-frame");
    var on = get("stickyMentions", true) !== false;
    var m = latestMention;
    if (!on || !m || !m.isConnected || m === closedMention || m.classList.contains("glorp-hidden")) { stuck.hidden = true; return; }
    var top = frame.getBoundingClientRect().top;
    var scrolledPast = m.getBoundingClientRect().bottom < top;
    if (!scrolledPast) { stuck.hidden = true; return; }
    if (stuck._for !== m) {
      stuck._for = m;
      stuck.querySelector(".glorp-stuck-line").innerHTML = "";
      var copy = m.cloneNode(true);
      copy.removeAttribute("id");
      stuck.querySelector(".glorp-stuck-line").appendChild(copy);
    }
    stuck.hidden = false;
    placeSticky();
  }
  // Chat's pinned message lies over the top of chat too, above everything else there:
  // the bar goes under it while it's open, and leaves room on the right for chat's pin
  // button (which opens it again) once it's closed, so both close buttons stay in reach.
  function placeSticky() {
    var pinned = document.getElementById("chat-pinned-message");
    var top = 0, pin = false;
    if (pinned) {
      top = parseFloat(getComputedStyle(pinned).top) || 0;
      var msg = pinned.querySelector(".msg-pinned");
      if (msg && msg.offsetHeight > 0) top = pinned.offsetTop + pinned.offsetHeight;
      else { var show = document.getElementById("chat-pinned-show-btn"); pin = !!(show && show.offsetHeight > 0); }
    }
    // A movie-night vote first, then a mention kept in view under it.
    if (vote.el && !vote.el.hidden) { vote.el.style.top = top + "px"; vote.el.classList.toggle("glorp-stuck-pin", pin); top += vote.el.offsetHeight; pin = false; }
    if (!stuck || stuck.hidden) return;
    stuck.style.top = top + "px";
    stuck.classList.toggle("glorp-stuck-pin", pin);
  }

  // ---- Hidden phrases, hidden flairs, alert words ---------------------------------
  // The app's own (LocalOptions in Hiding.kt), synced as hiddenPhrases, hiddenFlairs
  // and alertWords, each a list of strings: phrases and words as typed, flairs by
  // name (flair14) and in order. As in the app: a message with a hidden phrase is
  // left out of chat, except your own; a hidden flair's icon isn't drawn beside
  // names; an alert word in what you're about to send says so over the message
  // box, and the first Enter only arms it. They add to chat's own settings (the
  // ignore list, Harsh ignore, Hide messages with nsfw/nsfl, Show flairs, Custom
  // Highlights) and change none of them.
  function wordList(key) {
    var v = get(key, []);
    return Array.isArray(v) ? v.filter(function (x) { return typeof x === "string"; }) : [];
  }

  // ---- Hiding: matching
  /** A list typed between commas, as the app reads one (highlightWords in Tags.kt). */
  function splitWords(text) {
    var out = [];
    String(text).split(",").forEach(function (w) { w = w.trim(); if (w && out.indexOf(w) < 0) out.push(w); });
    return out;
  }
  /**
   * A word or phrase as the app matches it (Trap in Warnings.kt): text anywhere
   * in the message, ignoring case, or a pattern written /like this/. The
   * pattern keeps its case (\S isn't \s) and matches ignoring case; one that
   * doesn't read is matched as plain text.
   */
  function trap(raw) {
    var typed = String(raw).trim();
    var t = typed.toLowerCase();
    if (typed.length > 2 && typed.charAt(0) === "/" && typed.charAt(typed.length - 1) === "/") {
      try { var re = new RegExp(typed.slice(1, -1), "i"); return function (m) { return re.test(m); }; } catch (e) { /* plain text */ }
    }
    return function (m) { return t !== "" && String(m).toLowerCase().indexOf(t) >= 0; };
  }
  var WHISPER_COMMANDS = ["/w ", "/whisper ", "/msg ", "/message ", "/notify ", "/tell ", "/t ", "/r ", "/reply "];
  /** The first of [traps] a draft would send to chat, as the app checks one (checkDraft in Warnings.kt); null when none. */
  function alertIn(draft, traps) {
    var text = String(draft).trim();
    if (!text) return null;
    var lower = text.toLowerCase();
    // Whispers and commands don't go to chat; /me does.
    if (WHISPER_COMMANDS.some(function (c) { return lower.indexOf(c) === 0; })) return null;
    if (lower.charAt(0) === "/" && lower.indexOf("/me ") !== 0) return null;
    for (var k = 0; k < traps.length; k++) if (traps[k].catches(text)) return traps[k].word;
    return null;
  }
  /** [words] made ready to match, blank ones left out. */
  function trapList(words) {
    return words.filter(function (w) { return w.trim() !== ""; }).map(function (w) { return { word: w, catches: trap(w) }; });
  }

  // Nukes and mutelinks (Warnings.kt and VyneerTools.kt in the app). No banned phrases:
  // destiny.gg's chat tells only moderators about them, so nothing outside can follow them.
  // The app's link test: an address, or a word ending in a common top-level domain.
  var MOD_LINK = /(?:https?:\/\/|www\.)\S|\b[\w-]+\.(?:com|org|ru|net|uk|au|in|de|ir|ca|gov|be|tv|it|gg|io|ly|co|me)\b/i;
  /**
   * Why a draft would get its sender in trouble, in the app's order: links
   * while mutelinks is on, nukes, then your own alert words.
   * watch: { nukes, mutelinks } as they are read below.
   * Null when nothing, and for whispers and commands (but /me), which don't go to chat.
   */
  function draftWarning(draft, watch, alertTraps) {
    var text = String(draft).trim();
    if (!text) return null;
    var lower = text.toLowerCase();
    if (WHISPER_COMMANDS.some(function (c) { return lower.indexOf(c) === 0; })) return null;
    if (lower.charAt(0) === "/" && lower.indexOf("/me ") !== 0) return null;
    var k, list, links = watch && watch.mutelinks;
    if (links && (links.status === "on" || links.status === "all") && MOD_LINK.test(text)) return { kind: "links", what: "links", type: "mute", duration: links.duration };
    list = (watch && watch.nukes) || [];
    for (k = 0; k < list.length; k++) if (list[k].catches(text)) return { kind: "nuke", what: list[k].word, type: list[k].type, duration: list[k].duration };
    var word = alertIn(text, alertTraps || []);
    return word ? { kind: "alert", what: word, type: "", duration: "" } : null;
  }
  /** One line, for over the message box: the app's words (Warning.text). */
  function warningText(w) {
    var penalty = "a " + (w.duration ? w.duration + " " : "") + (/^ban/i.test(w.type || "") ? "ban" : "mute");
    if (w.kind === "nuke") return "\u201c" + w.what + "\u201d is nuked: " + penalty + ".";
    if (w.kind === "links") return "Mutelinks is on. Posting a link gets you " + penalty + ".";
    return "\u201c" + w.what + "\u201d is one of your alert words.";
  }
  function vyneerStr(x) { return typeof x === "string" ? x : typeof x === "number" ? String(x) : null; }
  function vyneerEntries(body) { return body && Array.isArray(body.data) ? body.data.filter(function (e) { return e && typeof e === "object"; }) : null; }
  /** nmptimestamps: each list's last change, { nukes: 1795144303307, ... }; null if it doesn't read. */
  function readStamps(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) return null;
    var out = {};
    Object.keys(body).forEach(function (k) { var n = Number(body[k]); if (body[k] !== null && body[k] !== "" && isFinite(n)) out[k] = n; });
    return out;
  }
  function readNukes(body) {
    var list = vyneerEntries(body);
    return list && list.filter(function (e) { return vyneerStr(e.word) !== null; }).map(function (e) {
      return { word: vyneerStr(e.word), type: vyneerStr(e.type) || "mute", duration: vyneerStr(e.duration) || "", catches: trap(vyneerStr(e.word)) };
    });
  }
  /**
   * Glorp's chat archive (glorp-api /modstate): { nukes: [{ word, type, duration }], mutelinks: { status, user, duration } | null, stale }.
   * Null when it doesn't read, or when the archive says its chat is stale (then vyneer.me is asked), as the app's readModstate.
   */
  function readModstate(body) {
    if (!body || typeof body !== "object" || Array.isArray(body) || body.stale === true || String(body.stale) === "true" || !Array.isArray(body.nukes)) return null;
    var nukes = body.nukes.filter(function (e) { return e && typeof e === "object" && vyneerStr(e.word) !== null && vyneerStr(e.word).trim() !== ""; }).map(function (e) {
      return { word: vyneerStr(e.word), type: vyneerStr(e.type) || "mute", duration: vyneerStr(e.duration) || "", catches: trap(vyneerStr(e.word)) };
    });
    var m = body.mutelinks && typeof body.mutelinks === "object" ? body.mutelinks : null;
    return { nukes: nukes, mutelinks: m ? { status: vyneerStr(m.status) || "off", by: vyneerStr(m.user), duration: vyneerStr(m.duration) || "" } : { status: "off", by: null, duration: "" } };
  }
  /** The newest entry says how mutelinks stands; none means off. */
  function readMutelinks(body) {
    var list = vyneerEntries(body);
    if (!list) return null;
    var e = list[0];
    return e ? { status: vyneerStr(e.status) || "off", by: vyneerStr(e.user), duration: vyneerStr(e.duration) || "" } : { status: "off", by: null, duration: "" };
  }
  // ---- end of Hiding: matching

  var trapCache = {};
  function trapsOf(key) {
    var words = wordList(key), src = JSON.stringify(words);
    if (!trapCache[key] || trapCache[key].src !== src) trapCache[key] = { src: src, traps: trapList(words) };
    return trapCache[key].traps;
  }

  /** A message's text as it was sent: emotes by name, links as written (not as Glorp's titles show them). */
  function messageText(msg) {
    var box = msg.querySelector(":scope > .text");
    if (!box) return "";
    var out = "";
    (function walk(n) {
      n.childNodes.forEach(function (c) {
        if (c.nodeType === 3) out += c.nodeValue;
        else if (c.nodeType !== 1) return;
        else if (c.classList.contains("emote")) out += c.getAttribute("title") || c.textContent.trim();
        else if (c.tagName === "A" && c.classList.contains("externallink")) {
          var t = c.dataset.glorpText != null ? c.dataset.glorpText : c.textContent;
          // chat shortens long links with "..." in the middle; the address is whole.
          out += /\.\.\./.test(t) ? (c.dataset.glorpHref || c.href) : t;
        } else walk(c);
      });
    })(box);
    return out;
  }
  function nickOf(msg) { var u = msg.querySelector(":scope > .user"); return u ? u.textContent.trim().toLowerCase() : null; }
  /**
   * Whether a hidden phrase leaves [msg] out: other people's messages only, not whispers,
   * whether in main chat (msg-whisper) or in a conversation's own window, whose lines
   * chat-gui doesn't mark.
   */
  function hidesLine(msg) {
    if (!msg.classList.contains("msg-user") || msg.classList.contains("msg-own") || msg.classList.contains("msg-whisper")) return false;
    if (msg.closest(".chat-output-whisper")) return false;
    var traps = trapsOf("hiddenPhrases");
    if (!traps.length) return false;
    var text = messageText(msg);
    return traps.some(function (t) { return t.catches(text); });
  }
  // ---- Runs: what chat-gui does with runs of one person's lines, for Glorp's log
  // Counts only, never names or text. The page script below hooks chat-gui's Chat
  // (through its webpack modules) to say when it marks runs again over its whole list
  // (applySettings, and UPDATEUSER for you, both run updateMessages) and how long that
  // list is against the lines on screen: chat-gui trims the list by the lines on screen,
  // so they drift apart when something adds lines it doesn't know (Glorp's own trim, in the
  // page script, takes over from chat-gui's and keeps them in step). Always: the hook, drift
  // as it's seen (at most every 10 minutes), and a name chat-gui itself took that Glorp put
  // back. A summary every 15 minutes only with "Log chat's runs" (Diagnostics, this browser).
  var runStats = { remarks: {}, changed: {}, namesBack: { hidden: 0, chat: 0 }, spared: 0, drift: null };
  var runDriftSaid = 0;
  function watchRuns() {
    document.addEventListener("glorp-chat", function (e) {
      var o; try { o = JSON.parse(String(e.detail)); } catch (x) { return; }
      if (!o) return;
      if (o.kind === "hooked") { diag("runs", o.ok ? "hooked chat's list" : "couldn't hook chat's list: " + String(o.why || "").slice(0, 80)); return; }
      if (o.kind !== "remark") return;
      runStats.remarks[o.cause] = (runStats.remarks[o.cause] || 0) + 1;
      // Your UPDATEUSER: which of its fields differ from your last one (names, never values).
      if (o.changed) { var ch = o.changed.length ? o.changed.join("+") : "nothing"; runStats.changed[ch] = (runStats.changed[ch] || 0) + 1; }
      // On screen and in chat's list should differ only by Glorp's own lines and a pinned message.
      var off = o.list - (o.screen - o.own) - o.pinned;
      runStats.drift = o;
      if (Math.abs(off) > 1 && Date.now() - runDriftSaid > 10 * 60 * 1000) {
        runDriftSaid = Date.now();
        diag("runs", "chat's list is out of step: " + o.list + " in its list, " + o.screen + " lines on screen (" + o.own + " Glorp's, " + o.pinned + " pinned), maxlines " + o.maxlines + ", after " + o.cause);
      }
    });
    var code = "(" + function () {
      if (window.__glorpRuns) return;
      window.__glorpRuns = true;
      function send(o) { document.dispatchEvent(new CustomEvent("glorp-chat", { detail: JSON.stringify(o) })); }
      var chat = null, lastMine = null;
      /** The top-level fields of [d] that differ from [last] (compared as JSON; only their names leave here). */
      function changedFields(last, d) {
        if (!last) return ["(first)"];
        var keys = {}, out = [];
        Object.keys(last).concat(Object.keys(d)).forEach(function (k) { keys[k] = true; });
        Object.keys(keys).forEach(function (k) { if (JSON.stringify(last[k]) !== JSON.stringify(d[k])) out.push(k); });
        return out.sort();
      }
      function report(cause, changed) {
        var w = chat && chat.mainwindow;
        if (!w || !w.lines) return;
        var own = 0, pinned = 0, kids = w.lines.children;
        for (var i = 0; i < kids.length; i++) if (/(^|\s)glorp-/.test(kids[i].className)) own++;
        for (var j = 0; j < w.messages.length; j++) if (w.messages[j].type === "PINNED") pinned++;
        send({ kind: "remark", cause: cause, changed: changed, list: w.messages.length, screen: kids.length, own: own, pinned: pinned, maxlines: w.maxlines });
      }
      // ---- Which lines chat keeps
      // chat-gui keeps its newest `maxlines` lines, shown or not, and only while chat follows
      // the newest. So with most of chat hidden (Only their chat, Hide, hidden phrases) the
      // hidden lines pushed out the few being read, and scrolled up chat grew without end.
      // Main chat's trim is Glorp's instead: the newest `maxlines` of the lines shown and as
      // many hidden ones (they come back, in order, when the hiding is undone). Scrolled up,
      // four times that (1000 at least), so what's being read stays a good while, and the
      // view is held where it is. A message leaves chat's own list with its line.
      // [data-glorp-hides] on <html> is what Glorp's CSS hides now (hidingSelectors).
      var root = document.documentElement;
      function trim(w) {
        var kids = w.lines.children, max = Number(w.maxlines) || 250;
        if (kids.length <= max) return;
        var following = w.scrollplugin.wasPinned, room = following ? max : Math.max(1000, 4 * max);
        // Scrolled up, a few at a time: each trim there measures chat's height.
        if (!following && kids.length <= room + 50) return;
        var sel = root.getAttribute("data-glorp-hides"), hidden = null;
        if (sel) { try { hidden = new Set(w.lines.querySelectorAll(sel)); } catch (e) { hidden = null; } }
        var out = new Set(), shown = 0, unseen = 0;
        for (var i = kids.length - 1; i >= 0; i--) {
          if (hidden && hidden.has(kids[i]) ? ++unseen > max : ++shown > room) out.add(kids[i]);
        }
        if (!out.size) return;
        var height = following ? 0 : w.lines.scrollHeight, top = following ? 0 : w.lines.scrollTop;
        out.forEach(function (l) { l.remove(); });
        w.linecount -= out.size;
        if (!following) {
          // Less what the browser moved by itself.
          var left = (height - w.lines.scrollHeight) - (top - w.lines.scrollTop);
          if (left) w.lines.scrollTop -= left;
        }
        var list = w.messages.filter(function (m) { return !out.has(m.ui); }), first = 0;
        // Before the first line still in chat: messages whose line went another way (moved to the pin bar).
        while (first < list.length && !(list[first].ui && list[first].ui.parentNode === w.lines)) first++;
        w.messages = first < list.length ? list.slice(first) : list;
      }
      function keepLines(c) {
        var w = c.mainwindow;
        if (!w || w.glorpKeeps || !w.lines || !w.scrollplugin || !Array.isArray(w.messages) || typeof w.cleanupThrottle !== "function") return;
        w.glorpKeeps = true;
        var timer = 0;
        w.cleanupThrottle = function () {
          if (!timer) timer = setTimeout(function () { timer = 0; trim(w); }, 50);
        };
        root.setAttribute("data-glorp-lines", "");
      }
      // Who's in the emote combo whose line this event is sent on, in order: chat's list has
      // each one's message, the page only the count. Answered at once, as another event.
      document.addEventListener("glorp-combo", function (e) {
        var list = chat && chat.mainwindow && chat.mainwindow.messages, line = e.target;
        var m = list && list.find(function (x) { return x.ui === line; });
        if (!m || !Array.isArray(m.messages)) return;
        document.dispatchEvent(new CustomEvent("glorp-combo-names", { detail: JSON.stringify(m.messages.map(function (x) { return (x.user && x.user.displayName) || ""; })) }));
      });
      function hook() {
        var req = null;
        try { self.webpackChunkdgg_website.push([[Symbol("glorp")], {}, function (r) { req = r; }]); } catch (e) { return false; }
        if (!req || !req.m) return false;
        var ids = Object.keys(req.m);
        for (var i = 0; i < ids.length; i++) {
          if (!/isContinued\(/.test(String(req.m[ids[i]]))) continue;
          var ex; try { ex = req(ids[i]); } catch (e) { continue; }
          var keys = Object.keys(ex || {});
          for (var k = 0; k < keys.length; k++) {
            var C = ex[keys[k]], P = C && C.prototype;
            if (typeof C !== "function" || !P || !P.withGui || !P.addMessage || !P.applySettings || !P.onUPDATEUSER) continue;
            var add = P.addMessage, apply = P.applySettings, upd = P.onUPDATEUSER;
            P.addMessage = function () { chat = this; keepLines(this); return add.apply(this, arguments); };
            P.applySettings = function () { chat = this; var r = apply.apply(this, arguments); report("settings"); return r; };
            P.onUPDATEUSER = function (d) {
              chat = this;
              var mine = !!(this.user && d && this.user.id === d.id);
              var r = upd.apply(this, arguments);
              if (mine) {
                var changed = changedFields(lastMine, d);
                try { lastMine = JSON.parse(JSON.stringify(d)); } catch (e) { lastMine = null; }
                report("your UPDATEUSER", changed);
              }
              return r;
            };
            return true;
          }
        }
        return null;
      }
      var tries = 0;
      (function again() {
        var ok = hook();
        if (ok) return send({ kind: "hooked", ok: true });
        if (ok === null) return send({ kind: "hooked", ok: false, why: "chat's code has changed" });
        if (++tries < 100) setTimeout(again, 100); else send({ kind: "hooked", ok: false, why: "chat's code never loaded" });
      })();
    } + ")();";
    try {
      var s = document.createElement("script");
      s.textContent = code;
      (document.head || document.documentElement).appendChild(s);
      s.remove();
    } catch (e) { diag("runs", "no page script: " + diagError(e)); }
    setInterval(function () {
      var r = runStats, kinds = Object.keys(r.remarks);
      var back = r.namesBack.hidden + r.namesBack.chat;
      if (state.local.runsLog !== true) {
        // Names put back after lines a stream rule or the eye hides are Glorp working as meant;
        // a name chat-gui's own marking took is worth a line.
        if (r.namesBack.chat) diag("runs", "put back " + r.namesBack.chat + " name" + (r.namesBack.chat === 1 ? "" : "s") + " chat had taken in 15 min" +
          (r.drift ? "; list " + r.drift.list + "/" + r.drift.screen + " on screen (" + r.drift.own + " Glorp's), max " + r.drift.maxlines : ""));
        r.remarks = {}; r.changed = {}; r.namesBack = { hidden: 0, chat: 0 }; r.spared = 0;
        return;
      }
      if (!kinds.length && !back && !r.spared) return;
      var d = r.drift;
      var ch = Object.keys(r.changed).sort(function (x, y) { return r.changed[y] - r.changed[x]; }).slice(0, 4);
      // Short enough for one line of the log (DIAG_LINE_MAX).
      diag("runs", "15 min: re-marked " + (kinds.length ? kinds.map(function (k) { return k.replace("your ", "") + " " + r.remarks[k]; }).join(", ") : "0") +
        (ch.length ? "; your updates changed " + ch.map(function (k) { return k + " " + r.changed[k]; }).join(", ") : "") +
        "; names back " + back + " (chat " + r.namesBack.chat + ", hidden " + r.namesBack.hidden + "); spared " + r.spared +
        (d ? "; list " + d.list + "/" + d.screen + " on screen (" + d.own + " Glorp's), max " + d.maxlines : ""));
      r.remarks = {}; r.changed = {}; r.namesBack = { hidden: 0, chat: 0 }; r.spared = 0;
    }, 15 * 60 * 1000);
  }

  // ---- Who's in an emote combo
  /** [names] in the order they came, each once with how often ("Alice, Bob ×2"), at most [max] of them. */
  function comboText(names, max) {
    var seen = new Map();
    names.forEach(function (n) { if (n) seen.set(n, (seen.get(n) || 0) + 1); });
    var all = Array.from(seen, function (x) { return x[0] + (x[1] > 1 ? " \u00d7" + x[1] : ""); });
    return all.slice(0, max).join(", ") + (all.length > max ? " and " + (all.length - max) + " more" : "");
  }
  // ---- end of Who's in an emote combo
  function comboNamesOn() { return get("comboNames", true) !== false; }
  /** The names in a combo as a tooltip over its emote and count, asked of chat's own list (the page script above) when the mouse gets there. */
  function watchCombos() {
    var over = null, names = [], count = null;
    document.addEventListener("glorp-combo-names", function (e) { try { names = JSON.parse(String(e.detail)); } catch (x) { names = []; } });
    function fill() {
      names = [];
      over.line.dispatchEvent(new CustomEvent("glorp-combo", { bubbles: true }));
      setTip(over.part, comboText(names, 60));
    }
    function leave() {
      if (count) { count.disconnect(); count = null; }
      setTip(over.part, null);
      if (over.title) over.emote.setAttribute("title", over.title);
      over = null;
    }
    // On the window: ahead of the tooltips' own listener on the document, which then finds the names there.
    window.addEventListener("mouseover", function (e) {
      var part = e.target.closest && e.target.closest("#chat-win-main .msg-emote>:is(.text,.chat-combo)");
      if (over && over.part === part) return;
      if (over) leave();
      if (!part || !comboNamesOn() || !part.parentNode.querySelector(":scope>.chat-combo")) return;
      // The emote's own title= would come up over the names a moment later.
      var emote = part.querySelector(".emote[title]");
      over = { part: part, line: part.parentNode, emote: emote, title: emote && emote.getAttribute("title") };
      if (emote) emote.removeAttribute("title");
      fill();
      count = new MutationObserver(fill);
      count.observe(over.line, { attributes: true, attributeFilter: ["data-combo"] });
    }, true);
  }

  /**
   * chat-gui leaves the name off the rest of a run of one person's lines. When
   * the line it ran on from isn't showing, this one shows the name again, as the
   * app works out runs after leaving lines out. Whatever hid that line: a hidden
   * phrase, a stream's Hide or Only, the eye's Hide step, or chat-gui itself.
   * Only lines chat-gui ran on look at the lines before them, one computed style
   * each, so a new line costs nothing unless it continues a run.
   */
  function markRunHead(msg) {
    var head = false, skipped = false;
    if (msg.classList.contains("msg-continue")) {
      var p = msg.previousElementSibling;
      while (p && (p.classList.contains("glorp-hidden") || getComputedStyle(p).display === "none")) { p = p.previousElementSibling; skipped = true; }
      head = !p || !p.classList.contains("msg-user") || nickOf(p) !== nickOf(msg);
    }
    if (msg.classList.contains("glorp-run-head") !== head) {
      msg.classList.toggle("glorp-run-head", head);
      if (head) runStats.namesBack[skipped ? "hidden" : "chat"]++;
    }
  }
  function hideLine(msg) {
    var hide = hidesLine(msg);
    if (msg.classList.contains("glorp-hidden") !== hide) msg.classList.toggle("glorp-hidden", hide);
    markRunHead(msg);
  }
  /** Runs worked out again, a moment after something may have hidden or shown lines (a line's stream became known). */
  var runsLater = null;
  function markRunsSoon() {
    if (runsLater) return;
    runsLater = setTimeout(function () { runsLater = null; markRuns(); }, 100);
  }
  function markRuns() { document.querySelectorAll("#chat-output-frame .chat-lines > .msg-chat").forEach(markRunHead); }
  /** Every line in chat again, after the hidden phrases or the hiding CSS changed. */
  function hideAll() {
    var lines = document.querySelectorAll("#chat-output-frame .chat-lines > .msg-chat");
    if (!lines.length) return;
    if (trapsOf("hiddenPhrases").length || document.querySelector("#chat-output-frame .glorp-hidden"))
      lines.forEach(function (m) { var h = hidesLine(m); if (m.classList.contains("glorp-hidden") !== h) m.classList.toggle("glorp-hidden", h); });
    lines.forEach(markRunHead);
  }
  /** Hidden flairs: their icons beside names in chat's lines (chat-gui marks each with data-flair). */
  function hiddenFlairCss() {
    var names = wordList("hiddenFlairs").filter(function (f) { return /^[\w-]+$/.test(f); });
    if (!names.length) return "";
    return names.map(function (f) { return ".msg-chat .features .flair[data-flair=\"" + f + "\"]"; }).join(",") + "{display:none!important}\n";
  }
  var HIDING_CSS = ".msg-chat.glorp-hidden{display:none!important}" +
    // The run's new first line: its name and flairs back, no "> ", the ": " after the name.
    ".msg-continue.glorp-run-head .user{display:inline}" +
    ".chat:not(.pref-hideflairicons) .msg-user.msg-continue.glorp-run-head .features{display:inline-flex}" +
    ".msg-continue.glorp-run-head .text:before{content:none}" +
    ".msg-continue.glorp-run-head .ctrl:empty::before{content:\": \"}" +
    "#glorp-alert{padding:.35em .9em;font-size:.95em;line-height:1.35;background:#5a1a12;color:#fff}#glorp-alert[hidden]{display:none}\n";

  // The site's flairs (flairs.json), as the app lists them to choose from
  // (Flairs.allBadges): those with a picture that chat shows, by priority. Read
  // only when the choice is open in the panel.
  var siteFlairs = null;
  var flairsState = ""; // "", "loading" or "failed"
  function loadFlairs() {
    if (siteFlairs || flairsState === "loading") return;
    flairsState = "loading";
    var cdn = site === "omniliberal.dev" ? "https://cdn.omniliberal.dev" : "https://cdn.destiny.gg";
    request("GET", cdn + "/flairs/flairs.json").then(function (r) {
      if (r.status !== 200) throw new Error("server " + r.status);
      var list = JSON.parse(r.text);
      siteFlairs = (Array.isArray(list) ? list : []).filter(function (f) {
        var img = f && Array.isArray(f.image) && f.image[0];
        return f && typeof f.name === "string" && /^[\w-]+$/.test(f.name) && !f.hidden && img && /^https:\/\//.test(img.url || "");
      }).sort(function (a, b) { return (a.priority || 0) - (b.priority || 0); })
        .map(function (f) { return { name: f.name, label: String(f.label || f.name), img: f.image[0].url }; });
      flairsState = "";
    }).catch(function () { flairsState = "failed"; }).then(function () { renderSettings(); });
  }
  function flairsWanted() { return ccSettingsOpen() && sectionOpen("hiddenflairs"); }
  function setFlairHidden(name, hidden) {
    var list = wordList("hiddenFlairs").filter(function (f) { return f !== name; });
    if (hidden) list.push(name);
    set("hiddenFlairs", list.sort());
  }

  // Nukes and mutelinks from Glorp's chat archive (glorp-api /modstate, read from
  // the chat bot's own answers), as the app gets them (VyneerTools.kt): every 30
  // seconds while chat is open, on screen and signed in. When the archive doesn't
  // answer or says it's stale, vyneer.me (the service behind the d.gg utilities
  // userscript) instead: its lists' timestamps first, and a list again only when
  // its timestamp moves. No banned phrases: destiny.gg's chat server tells only
  // moderators, and vyneer.me's list stopped changing in June 2026. On unless turned off; the switch is
  // this browser's, as the app keeps it on the phone.
  var VYNEER = "https://vyneer.me/tools/";
  var MOD_EVERY = 30000;
  var modWatch = { nukes: [], mutelinks: null };
  var modStamps = {}, modLast = 0, modBusy = false, modTimer = null;
  function archiveModstate() {
    return request("GET", API + "/modstate").then(function (r) {
      if (r.status !== 200) return null;
      try { return readModstate(JSON.parse(r.text)); } catch (e) { return null; }
    }, function () { return null; });
  }
  function vyneer(path) {
    return new Promise(function (resolve) {
      GM.xmlHttpRequest({
        method: "GET", url: VYNEER + path, anonymous: true, timeout: 15000,
        onload: function (r) { var body = null; if (r.status >= 200 && r.status < 300) { try { body = JSON.parse(r.responseText); } catch (e) { /* none */ } } resolve(body); },
        onerror: function () { resolve(null); },
        ontimeout: function () { resolve(null); },
      });
    });
  }
  function warningsOn() { return get("warnings", true) !== false; }
  function checkMods() {
    if (modBusy || !warningsOn() || document.hidden || !myNick() || Date.now() - modLast < MOD_EVERY - 1000) return;
    modBusy = true;
    modLast = Date.now();
    archiveModstate().then(function (archive) {
      // With the archive answering, vyneer.me's stamps are forgotten, so a fallback
      // later fetches its lists afresh.
      if (archive) { modWatch.nukes = archive.nukes; modWatch.mutelinks = archive.mutelinks; modStamps = {}; return; }
      var lists = [["nukes", readNukes], ["mutelinks", readMutelinks]];
      return vyneer("nmptimestamps").then(function (body) {
        var now = readStamps(body);
        if (!now) return;
        // One after another, as the app asks them.
        return lists.reduce(function (p, l) {
          return p.then(function () {
            if (now[l[0]] === modStamps[l[0]]) return;
            return vyneer(l[0] + "?ts=1").then(function (b) {
              var v = l[1](b);
              if (v !== null && v !== undefined) modWatch[l[0]] = v;
            });
          });
        }, Promise.resolve()).then(function () { modStamps = now; });
      });
    }).catch(function () {}).then(function () {
      modBusy = false;
      if (!warningsOn()) clearMods();
      checkDraft();
    });
  }
  function clearMods() { modWatch = { nukes: [], mutelinks: null }; modStamps = {}; modLast = 0; }
  /** Starts or stops the watch with the setting. */
  function applyMods() {
    if (!warningsOn()) {
      if (modTimer) { clearInterval(modTimer); modTimer = null; document.removeEventListener("visibilitychange", checkMods); }
      clearMods();
      return;
    }
    if (modTimer) return;
    // Checked often and cheaply here; the lists are asked for only once 30 s have passed.
    modTimer = setInterval(checkMods, 5000);
    document.addEventListener("visibilitychange", checkMods);
    checkMods();
  }

  // Alert words, nukes and mutelinks: what's typed is checked as
  // it changes. chat-gui sends on Enter's keypress; a message that would set one
  // off is held back once.
  var alertBar = null;
  var armed = null;
  function warningFor(draft) { return draftWarning(draft, warningsOn() ? modWatch : null, trapsOf("alertWords")); }
  function checkDraft() {
    var input = document.getElementById("chat-input-control");
    var frame = document.getElementById("chat-input-frame");
    if (!input || !frame) return;
    var w = warningFor(input.value);
    if (!w && (!alertBar || alertBar.hidden)) return;
    if (!alertBar) { alertBar = el("div", { id: "glorp-alert", role: "status", hidden: "" }); frame.insertBefore(alertBar, frame.firstChild); }
    var text = w ? warningText(w) + (armed === input.value ? " Send again to send it anyway." : " Sending asks again first.") : "";
    if (alertBar.textContent === text && alertBar.hidden === !w) return;
    alertBar.textContent = text; alertBar.hidden = !w;
  }
  function watchDraft() {
    var input = document.getElementById("chat-input-control");
    if (!input || input._glorpAlert) return;
    input._glorpAlert = true;
    input.addEventListener("input", checkDraft);
    // Chat's history (up and down) and sending change the box without an input event.
    input.addEventListener("keyup", checkDraft);
    // Ahead of chat's own handler on the box.
    document.addEventListener("keypress", function (e) {
      if (e.target !== input || (e.key !== "Enter" && e.keyCode !== 13) || e.shiftKey || e.ctrlKey) return;
      if (!warningFor(input.value)) { armed = null; return; }
      if (armed !== input.value) {
        armed = input.value;
        e.preventDefault();
        e.stopImmediatePropagation();
        checkDraft();
        return;
      }
      armed = null;
      setTimeout(checkDraft, 0);
    }, true);
  }

  // ---- Applying everything ---------------------------------------------------------
  function apply() {
    applyTheme();
    applyOverlay();
    markEye();
    followChat();
    watchScrolling();
    inlineAll();
    applyExtras();
    // After applyExtras: runs are worked out from what its CSS shows.
    hideAll();
    decorateAll();
    applyMods();
    checkDraft();
    checkSticky();
    renderSettingsSoon();
    renderNames();
    applyRadio();
    applyPreferKick();
    checkAutoOpen();
    applyMulti();
  }

  // ---- Updates ----------------------------------------------------------------------
  // A script can't replace itself: this finds the published version, and its
  // link opens the manager's own update page.
  var installed = (typeof GM_info !== "undefined" && GM_info.script && GM_info.script.version) || "?";
  var latest = null; // the published version once checked
  function newer(a, b) {
    var x = String(a).split("."), y = String(b).split(".");
    for (var i = 0; i < Math.max(x.length, y.length); i++) {
      var d = (parseInt(x[i], 10) || 0) - (parseInt(y[i], 10) || 0);
      if (d) return d > 0;
    }
    return false;
  }

  // ---- Counting: the daily version count and problem reports
  // The update check asks the Glorp API (server/README.md), which counts which
  // version asked, once a UTC day: count=1 goes only with the first check of a
  // UTC date, and that date (nothing else) is kept in GM storage, written once
  // the API has answered a counted check. No ID. "Check for updates" off in
  // About: no check by itself and no count. Problem reports go to the same API
  // only when "Send to Glorp" is pressed. io: { request, getValue, setValue, api }.
  var COUNTED_KEY = "glorp-counted"; // the UTC date of the last counted check
  var COUNT_VERSION = /^[0-9]+(\.[0-9]+){1,3}(-[0-9A-Za-z.]+)?$/; // what the API counts
  function utcDate(now) { return new Date(now).toISOString().slice(0, 10); }
  /** The published version, from the API; counted if [count] and not yet today. */
  function apiLatest(io, version, count, now) {
    var day = utcDate(now);
    var may = !!count && version.length <= 32 && COUNT_VERSION.test(version);
    return (may ? io.getValue(COUNTED_KEY, "") : Promise.resolve(day)).then(function (last) {
      var counted = may && last !== day;
      var url = io.api + "/latest?app=userscript&version=" + encodeURIComponent(version) + (counted ? "&count=1" : "");
      return io.request("GET", url).then(function (r) {
        var v = null;
        if (r.status === 200) { try { v = JSON.parse(r.text).version; } catch (e) { v = null; } }
        if (typeof v !== "string" || !/^[0-9][0-9A-Za-z.-]{0,31}$/.test(v)) throw new Error("no version");
        return (counted ? io.setValue(COUNTED_KEY, day) : Promise.resolve()).then(function () { return v; });
      });
    });
  }
  /** POST /report's body. f: { version, device, what, details, nick }; nick null unless chosen. */
  function reportBody(f) {
    return JSON.stringify({
      app: "userscript", version: String(f.version || "").slice(0, 32), device: String(f.device || "").slice(0, 200),
      what: String(f.what || "").slice(0, 4000), details: String(f.details || "").slice(0, 200000),
      nick: f.nick ? String(f.nick).slice(0, 40) : null,
    });
  }
  function reportError(status) {
    if (status === 413) return "That's too long to send. Shorten it, or leave out the scroll log.";
    if (status === 429) return "Too many reports for now. Try again in an hour, or copy the report instead.";
    if (status === 400) return "Glorp's server didn't take the report. Copy it instead.";
    return "Glorp's server couldn't take the report (" + status + "). Try again in a bit, or copy the report instead.";
  }
  /** Sends a report; the code it got, or an Error whose message can be shown as it is. */
  function sendReport(io, f) {
    return io.request("POST", io.api + "/report", reportBody(f)).then(function (r) {
      var body = null;
      try { body = JSON.parse(r.text); } catch (e) { body = null; }
      if (r.status === 200 && body && /^GLORP-[0-9A-HJKMNP-TV-Z]{6}$/.test(body.code)) return body.code;
      throw new Error(reportError(r.status));
    }, function () { throw new Error("Couldn't reach Glorp's server. Try again in a bit, or copy the report instead."); });
  }
  function whisperLine(code) { return "/w StrawWaffle Problem report " + code; }
  // ---- end of Counting

  // ---- Notices: announcements from strawwaffle.dev/glorp/notices.json (docs/NOTICES.md)
  // The same file as the app's; this script shows those whose `platforms` name
  // "userscript", for its version (minVersion to maxVersion, both included) and
  // between `start` and `end` (UTC; a date alone is that whole day).
  var NOTICES_URL = "https://strawwaffle.dev/glorp/notices.json";
  var NOTICES_DISMISSED_KEY = "glorp-notices-dismissed"; // ids dismissed in this browser
  var NOTICES_EVERY = 6 * 3600000;
  /** The notices in the file's text, or null when it isn't one. A notice that can't be read is left out. */
  function readNotices(text) {
    var root;
    try { root = JSON.parse(text); } catch (e) { return null; }
    if (!root || root.schema !== 1 || !Array.isArray(root.notices)) return null;
    var str = function (v) { return typeof v === "string" && v.trim() !== ""; };
    return root.notices.filter(function (n) {
      return n && str(n.id) && str(n.title) && typeof n.text === "string" && Array.isArray(n.platforms) &&
        (n.link == null || (typeof n.link === "string" && n.link.indexOf("https://") === 0));
    });
  }
  /** A time from the file in ms: an ISO time, or a date alone (its first moment, or with endOfDay the next day's); NaN if unreadable. */
  function noticeTime(v, endOfDay) {
    if (typeof v !== "string") return NaN;
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return Date.parse(v + "T00:00:00Z") + (endOfDay ? 86400000 : 0);
    return /^\d{4}-\d{2}-\d{2}T/.test(v) ? Date.parse(v) : NaN;
  }
  /** Whether version [a] is later than [b] (numbers only; a suffix such as -test.1 is ignored). */
  function noticeNewer(a, b) {
    var x = String(a).split("-")[0].split("."), y = String(b).split("-")[0].split(".");
    for (var i = 0; i < Math.max(x.length, y.length); i++) {
      var d = (parseInt(x[i], 10) || 0) - (parseInt(y[i], 10) || 0);
      if (d) return d > 0;
    }
    return false;
  }
  /** Whether notice [n] is for this script at [version] at [now]. A version-limited one isn't shown when the version is unknown. */
  function noticeApplies(n, version, now) {
    if (n.platforms.indexOf("userscript") < 0) return false;
    // Notices limited to `sources` are for marked app builds; the userscript has none.
    if (n.sources != null) return false;
    var known = version && version !== "?";
    if (n.minVersion != null && (!known || noticeNewer(n.minVersion, version))) return false;
    if (n.maxVersion != null && (!known || noticeNewer(version, n.maxVersion))) return false;
    if (n.start != null) { var s = noticeTime(n.start, false); if (!(s <= now)) return false; }
    if (n.end != null) { var e = noticeTime(n.end, true); if (!(e > now)) return false; }
    return true;
  }
  /** The notices to show: for this script, not dismissed. */
  function unreadNotices(list, dismissed, version, now) {
    return (list || []).filter(function (n) { return dismissed.indexOf(n.id) < 0 && noticeApplies(n, version, now); });
  }
  // ---- end of Notices

  var COUNT_NOTE = "Glorp checks once a day for a newer version, and that check counts which version you're on. Nothing else is sent: no ID, no address. The counts are public.";
  var REPORT_NOTE = "Sends this report to Glorp's server (only you and StrawWaffle see it; deleted after 90 days). You get a code to whisper to StrawWaffle if you'd like a reply.";
  var STATS_URL = "https://strawwaffle.dev/glorp/stats/";
  var NOTICE_KEY = "glorp-count-notice"; // true once the chat line about the count has shown
  function apiIo() {
    return {
      request: request, api: API,
      getValue: function (k, d) { return GM.getValue(k, d); }, setValue: function (k, v) { return GM.setValue(k, v); },
    };
  }
  /** The "Check for updates" switch in About: this browser only, on unless turned off. */
  function autoCheck() { return state.local.updateCheck !== false; }
  function statsLink(text) { return el("a", { href: STATS_URL, target: "_blank", rel: "noopener", text: text }); }
  /**
   * Asks the API for the published version (counted once a day while the switch
   * is on); if the API can't answer, reads the published script's @version, uncounted.
   */
  function checkUpdate() {
    var io = apiIo(), counted = false, setValue = io.setValue;
    // The count is kept as the day it was made; writing it means this check counted.
    io.setValue = function (k, v) { if (k === COUNTED_KEY) counted = true; return setValue(k, v); };
    // Nothing is counted until the chat line saying so has shown.
    return GM.getValue(NOTICE_KEY, false).then(function (told) {
      return apiLatest(io, installed, autoCheck() && !!told, Date.now());
    }).then(function (v) {
      diag("update", "checked: " + v + " published, " + installed + " installed, counted " + (counted ? "yes" : "no"));
      return v;
    }, function (e) {
      diag("update", "the API didn't answer (" + String((e && e.message) || e).slice(0, 60) + "); reading the script's @version");
      return request("GET", SCRIPT_URL + "?t=" + Date.now()).then(function (r) {
        var m = r.status === 200 && /@version\s+(\S+)/.exec(r.text);
        if (!m) throw new Error("no version (" + r.status + ")");
        diag("update", "checked: " + m[1] + " published, " + installed + " installed, counted no");
        return m[1];
      });
    }).catch(function (e) {
      diag("update", "failed: " + String((e && e.message) || e).slice(0, 100));
      throw e;
    }).then(function (v) {
      latest = v;
      renderUpdate();
      renderBadge();
      return newer(latest, installed);
    });
  }
  function updateLink(text) {
    return el("a", { href: SCRIPT_URL, target: "_blank", rel: "noopener", text: text });
  }
  function renderUpdate(note) {
    var box = panel && panel.querySelector("#glorp-update");
    if (!box) return;
    box.textContent = "";
    var line = el("p", { "class": "glorp-note" });
    if (note) line.textContent = note;
    else if (latest && newer(latest, installed)) line.append("Version " + latest + " is out (you have " + installed + "). ", updateLink("Update"));
    else if (latest) line.textContent = "Up to date (" + installed + ").";
    else line.textContent = "Version " + installed + ".";
    box.appendChild(line);
    box.appendChild(el("div", { "class": "form-group" }, [el("button", { "class": "btn btn-dark", type: "button", text: "Check for updates", onclick: function () {
      renderUpdate("Checking…");
      checkUpdate().catch(function () { renderUpdate("Couldn't check for updates. Try again in a bit."); });
    } })]));
  }
  /**
   * A dot on the Glorp button while a newer version is out, as the site marks
   * unread whispers on theirs, and the button pulses once when it appears.
   */
  function renderBadge() {
    var button = document.getElementById("chat-glorp-btn");
    if (!button) return;
    var update = !!latest && newer(latest, installed);
    var pending = update || notices.length > 0;
    var dot = button.querySelector(".glorp-update-dot");
    setTip(button, update ? "Glorp: version " + latest + " is out" : notices.length ? "Glorp: a notice to read (About)" : "Glorp");
    if (!pending) { if (dot) dot.remove(); return; }
    if (dot) return;
    button.appendChild(el("span", { "class": "glorp-update-dot", "aria-hidden": "true" }));
    button.classList.add("ping");
    setTimeout(function () { button.classList.remove("ping"); }, 1600);
  }
  /** Looks again twice a day while the page stays open; the chat line only comes once. */
  function keepCheckingUpdates() {
    setInterval(function () { if (!document.hidden && autoCheck()) checkUpdate().catch(function () {}); }, 12 * 60 * 60 * 1000);
  }
  /** A line in chat, like the site's own notices, once chat has its backlog. shown: run once it's in. */
  function chatLine(children, shown) {
    var tries = 0;
    (function wait() {
      var lines = document.querySelector("#chat-output-frame .chat-lines");
      // After the backlog: chat says "Connected as …" once it has its history and the
      // user list, and a moment later the backlog has been drawn. Before that, the
      // backlog arriving pushed the notice out of view within a second.
      var connected = lines && Array.prototype.some.call(lines.querySelectorAll(".msg-status, .msg-info"), function (l) { return /Connected as /.test(l.textContent); });
      if (!connected) { if (++tries < 120) setTimeout(wait, 500); return; }
      setTimeout(function () {
        // Highlighted as chat highlights a mention of you, so it stands out.
        lines.appendChild(el("div", { "class": "msg-chat msg-info msg-highlight glorp-update" }, [el("span", { "class": "text" }, children)]));
        if (shown) shown();
      }, 1500);
    })();
  }
  /** When there's a newer version. */
  function tellChat() {
    chatLine(["Glorp userscript " + latest + " is out (you have " + installed + "). ", updateLink("Update")]);
  }
  /** Once, the first time a version that counts runs: what the update check counts, and the off switch. */
  function tellCountOnce() {
    GM.getValue(NOTICE_KEY, false).then(function (seen) {
      if (seen) return;
      var off = el("a", { href: "#", text: "Turn off", onclick: function (e) {
        e.preventDefault();
        state.local.updateCheck = false;
        save();
        apply();
        off.replaceWith("Turned off (Check for updates, under About in Glorp's settings).");
      } });
      chatLine([COUNT_NOTE + " ", statsLink("See the counts"), " \u00b7 ", off], function () { GM.setValue(NOTICE_KEY, true); });
    });
  }

  // Notices: read on each chat page and every 6 hours while it's open, with a plain
  // anonymous GET (nothing sent). Each unread one is a line in chat once per page,
  // sits at the top of About in the settings, and puts the dot on the Glorp button.
  var notices = []; // unread, for this script
  var noticesTold = {}; // ids put in chat on this page
  function noticeParts(n) {
    var parts = [el("b", { text: n.title })];
    if (n.text) parts.push(" " + n.text);
    if (n.link) parts.push(" ", el("a", { href: n.link, target: "_blank", rel: "noopener", text: n.linkLabel || "Open" }));
    return parts;
  }
  function dismissNotice(id) {
    return Promise.resolve(GM.getValue(NOTICES_DISMISSED_KEY, [])).then(function (d) {
      d = Array.isArray(d) ? d : [];
      if (d.indexOf(id) < 0) d = d.concat([id]);
      notices = notices.filter(function (n) { return n.id !== id; });
      return GM.setValue(NOTICES_DISMISSED_KEY, d);
    }).catch(function () {}).then(function () { renderNotices(); renderBadge(); });
  }
  function renderNotices() {
    var box = panel && panel.querySelector("#glorp-notices");
    if (!box) return;
    box.textContent = "";
    notices.forEach(function (n) {
      box.appendChild(el("p", { "class": "glorp-note" }, noticeParts(n).concat([" · ", el("a", { href: "#", text: "Dismiss", onclick: function (e) {
        e.preventDefault();
        dismissNotice(n.id);
      } })])));
    });
  }
  function checkNotices() {
    return new Promise(function (resolve) {
      GM.xmlHttpRequest({
        method: "GET", url: NOTICES_URL, anonymous: true, timeout: 15000,
        onload: function (r) { resolve(r.status === 200 ? readNotices(r.responseText) : null); },
        onerror: function () { resolve(null); },
        ontimeout: function () { resolve(null); },
      });
    }).then(function (list) {
      if (!list) { diag("notices", "not read"); return; }
      return Promise.resolve(GM.getValue(NOTICES_DISMISSED_KEY, [])).then(function (d) {
        d = Array.isArray(d) ? d : [];
        // Ids no longer in the file needn't be kept.
        var ids = list.map(function (n) { return n.id; });
        var kept = d.filter(function (id) { return ids.indexOf(id) >= 0; });
        if (kept.length !== d.length) GM.setValue(NOTICES_DISMISSED_KEY, kept);
        notices = unreadNotices(list, kept, installed, Date.now());
        diag("notices", "read, " + notices.length + " to show");
        renderNotices();
        renderBadge();
        notices.forEach(function (n) {
          if (noticesTold[n.id]) return;
          noticesTold[n.id] = true;
          var dismiss = el("a", { href: "#", text: "Dismiss", onclick: function (e) {
            e.preventDefault();
            dismissNotice(n.id);
            dismiss.replaceWith("Dismissed.");
          } });
          chatLine(noticeParts(n).concat([" · ", dismiss]));
        });
      });
    }).catch(function () {});
  }
  function keepCheckingNotices() {
    checkNotices();
    setInterval(function () { if (!document.hidden) checkNotices(); }, NOTICES_EVERY);
  }

  // Kickstiny or AngelThump Edge Picker found in a player's frame (playerFrame): Glorp
  // leaves that player to it, and says so once per page in chat until hidden.
  var PLAYER_OTHERS = [["kickstiny", "Kickstiny", "Kick's player"], ["edgePicker", "AngelThump Edge Picker", "AngelThump's player"]];
  var playersSeen = {}, playersTold = {};
  function playerWarnHidden(key) { return !!(state.local.playerWarnHidden && state.local.playerWarnHidden[key]); }
  function hidePlayerWarn(key, hide) {
    var h = Object.assign({}, state.local.playerWarnHidden);
    if (hide) h[key] = true; else delete h[key];
    state.local.playerWarnHidden = h;
    save();
    apply();
  }
  function tellPlayers(seen) {
    playersSeen = seen && typeof seen === "object" ? seen : {};
    PLAYER_OTHERS.forEach(function (o) {
      if (playersSeen[o[0]] !== true || playersTold[o[0]] || playerWarnHidden(o[0])) return;
      playersTold[o[0]] = true;
      var hide = el("a", { href: "#", text: "Don't show again", onclick: function (e) {
        e.preventDefault();
        hidePlayerWarn(o[0], true);
        hide.replaceWith("Hidden (Bigscreen's stream, in Glorp's settings, shows it again).");
      } });
      chatLine([o[1] + " is installed, so Glorp leaves " + o[2] + " to it: no catch-up, rewind or picks of Glorp's there. To use Glorp's, turn " +
        o[1] + " off in your userscript manager. ", hide]);
    });
  }
  // A screenshot or clip from Glorp in Kick's player (its Upload... and Copy): bigscreen's page gets
  // it by postMessage from player.kick.com, and chat's frame (the same site, so it can listen
  // there) offers it as a paste would be, in Glorp's upload. Nothing is uploaded until that's
  // confirmed. Only PNG pictures and MP4 videos, up to the upload's own limit. A reloaded chat
  // frame takes over from the one before.
  var PLAYER_FILE_TYPES = { "image/png": ".png", "video/mp4": ".mp4" };
  function watchPlayerFiles() {
    var topWin;
    try { topWin = window.top; if (topWin === window || !topWin.document) return; } catch (e) { return; }
    var me = {};
    topWin._glorpPlayerFiles = me;
    topWin.addEventListener("message", function (e) {
      if (topWin._glorpPlayerFiles !== me || e.origin !== "https://player.kick.com") return;
      var d = e.data;
      // The bytes come from another frame, whose ArrayBuffer isn't this one's: no instanceof.
      if (!d || d.glorpFile !== 1 || Object.prototype.toString.call(d.bytes) !== "[object ArrayBuffer]") return;
      function reply(ok, why) { try { e.source.postMessage({ glorpFileAck: 1, ok: ok, why: why || "" }, e.origin); } catch (x) { /* the player went away */ } }
      var ext = PLAYER_FILE_TYPES[d.type], input = document.getElementById("chat-input-control");
      // Copy: a picture onto the clipboard, written by bigscreen's page (the player's frame may
      // not), within the click that asked for it.
      if (d.intent === "copy") {
        if (d.type !== "image/png") return reply(false, "Only pictures can be copied.");
        try {
          topWin.navigator.clipboard.write([new topWin.ClipboardItem({ "image/png": new topWin.Blob([d.bytes], { type: "image/png" }) })]).then(function () {
            diag("player", "a picture from Kick's player copied");
            reply(true);
          }, function (x) { reply(false, "The browser didn't let Glorp copy it (" + ((x && x.name) || "refused") + "). Save it instead."); });
        } catch (x) { reply(false, "This browser can't copy pictures. Save it instead."); }
        return;
      }
      if (!ext) return reply(false, "Glorp's upload takes PNG pictures and MP4 videos from the player.");
      if (d.bytes.byteLength > 300 * 1048576) return reply(false, "Too big for Glorp's upload (300 MB at most).");
      if (!input) return reply(false, "Glorp's chat isn't ready yet.");
      if (!uploadsOn()) { if (!state.local.uploadExplained) state.local.uploadShowNote = true; openSettings("upload"); return reply(false, "Uploads are off: Glorp's settings opened at Uploads, on bigscreen."); }
      var name = String(d.name || "").replace(/[^\w.-]+/g, "-").slice(0, 100);
      if (name.slice(-ext.length) !== ext) name = "kick" + ext;
      diag("player", "a " + ext.slice(1) + " from Kick's player, " + d.bytes.byteLength + " bytes, to the upload");
      askToUpload(new File([d.bytes], name, { type: d.type }), input);
      reply(true);
    });
  }
  // What's typed while Kick's or AngelThump's player has the keys (after a click on it, outside
  // fullscreen): the player sends each key to bigscreen's page, and chat's frame puts it in the
  // message box and takes the keys back, so the rest goes there by itself. Keys sent before
  // the player let go can arrive after ones typed here since, so until the player says it has
  // let go (or 500 ms), what's typed here waits behind them; an Enter then is dropped rather
  // than send half a message. A reloaded chat frame takes over from the one before.
  var PLAYER_ORIGINS = { "https://player.kick.com": 1, "https://player.angelthump.com": 1 };
  function watchPlayerKeys() {
    var topWin;
    try { topWin = window.top; if (topWin === window || !topWin.document) return; } catch (e) { return; }
    var me = {}, handover = null;
    topWin._glorpPlayerKeys = me;
    function input() {
      var n = document.getElementById("chat-input-control");
      return n && !n.disabled && !n.readOnly ? n : null;
    }
    function put(n, text) {
      var at = n.selectionStart == null ? n.value.length : n.selectionStart;
      var to = n.selectionEnd == null ? at : n.selectionEnd;
      if (text === "\b") { if (at === to && at > 0) at--; text = ""; }
      n.setRangeText(text, at, to, "end");
      n.dispatchEvent(new Event("input", { bubbles: true }));
    }
    function letGo() {
      if (!handover) return;
      var waiting = handover.waiting, n = input();
      clearTimeout(handover.timer);
      handover = null;
      if (n) waiting.forEach(function (t) { put(n, t); });
    }
    document.addEventListener("keydown", function (e) {
      if (!handover || e.target !== input() || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (e.key === "Enter") { e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (e.key.length > 2 && e.key !== "Backspace") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      handover.waiting.push(e.key === "Backspace" ? "\b" : e.key);
    }, true);
    topWin.addEventListener("message", function (e) {
      if (topWin._glorpPlayerKeys !== me || !PLAYER_ORIGINS[e.origin] || !e.data) return;
      var d = e.data;
      if (d.glorpKeysDone === 1) { letGo(); return; }
      if (d.glorpKey !== 1 || typeof d.text !== "string" || !d.text || d.text.length > 2) return;
      var n = input();
      if (!n) return;
      if (!handover) {
        handover = { waiting: [], timer: setTimeout(letGo, 500) };
        try { window.focus(); } catch (x) { /* focus() alone does */ }
        n.focus();
      }
      put(n, d.text);
    });
  }
  function watchPlayers() {
    Promise.resolve(GM.getValue(PLAYER_SEEN_KEY, {})).then(tellPlayers).catch(function () {});
    if (typeof GM_addValueChangeListener !== "undefined") GM_addValueChangeListener(PLAYER_SEEN_KEY, function (name, before, after) { tellPlayers(after); });
  }



  // ---- Following the newest line -----------------------------------------------------
  // chat-gui's scroll plugin decides whether chat follows the newest line only at a
  // scroll (within 30 px of the bottom), and goes to the bottom only when a new line
  // arrives. Anything already in chat that grows (a combo's counter, a picture or a
  // title loading, chat's area getting shorter) opens a gap below the newest line, and
  // the next scroll of any kind past 30 px stopped chat following, with nobody
  // touching it. This keeps chat at the bottom while it follows, whatever grows: one
  // ResizeObserver on chat's lines and on chat itself (each frame something changed
  // size, after layout and before the scroll events chat-gui reads), and a scroll
  // listener ahead of chat-gui's. Only your own scrolling stops it following.

  // ---- Following: whose scroll it was
  var FOLLOW_SLACK = 30; // chat-gui's own: within 30 px of the bottom is following
  var INPUT_QUIET = 400; // ms after a wheel turn, touch, drag or key that a scroll is still yours
  /**
   * Whether chat follows the newest line, as decided by the person reading it. Only
   * a scroll of theirs up (scrollTop down, further from the bottom) can stop it, and
   * only one ending more than FOLLOW_SLACK px off the bottom. A scroll is theirs
   * while a finger or button is down on chat, within INPUT_QUIET ms of a wheel turn,
   * a scrolling key or a finger lifting, and while a scroll of theirs carries on up
   * (a flick). Growth never looks like theirs: it moves the bottom, not scrollTop
   * (and chat-gui dropping old lines moves scrollTop, not the distance to the bottom).
   * Any scroll that reaches the bottom (theirs, "more messages", Escape) follows again.
   */
  function followState(following) {
    var at = -Infinity, held = false, lastTop = 0, lastDist = 0;
    return {
      following: function () { return following; },
      input: function (now) { at = now; },
      hold: function (down) { held = down; },
      yours: function (now) { return held || now - at < INPUT_QUIET; },
      scrolled: function (now, top, dist) {
        var up = top < lastTop && dist > lastDist;
        if (up && this.yours(now)) { at = now; following = dist <= FOLLOW_SLACK; }
        else if (dist <= FOLLOW_SLACK) following = true;
        lastTop = top; lastDist = dist;
        return following;
      },
    };
  }
  /** A key that scrolls what has focus; arrows, Home, End and Space only outside a text box. */
  function scrollKey(e) {
    if (e.key === "PageUp" || e.key === "PageDown") return true;
    if (["ArrowUp", "ArrowDown", "Home", "End", " "].indexOf(e.key) < 0) return false;
    var t = e.target;
    return !(t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)));
  }
  // ---- end of Following: whose scroll it was

  var scrollNote = function () {}; // the scrolling log's, while it's on
  var follower = null;
  function followChat() {
    var lines = document.querySelector("#chat-output-frame .chat-lines");
    var out = lines && lines.closest(".chat-output");
    if (!lines || !out || (follower && follower.lines === lines) || typeof ResizeObserver === "undefined") return;
    var fs = followState(!out.classList.contains("chat-unpinned"));
    follower = { lines: lines, state: fs };
    function dist() { return lines.scrollHeight - lines.scrollTop - lines.clientHeight; }
    var later = null;
    function repin(why) {
      if (!fs.following()) return;
      if (fs.yours(Date.now())) {
        // Your scroll first; once it's settled, back to the bottom if it left chat following.
        if (!later) later = setTimeout(function () { later = null; repin(why); }, INPUT_QUIET);
        return;
      }
      var d = dist(), lost = out.classList.contains("chat-unpinned");
      if (d < 1 && !lost) return;
      lines.scrollTop = lines.scrollHeight;
      // Already at the bottom, setting it scrolls nothing: chat-gui hears of it as a scroll.
      if (lost && d < 1) lines.dispatchEvent(new Event("scroll"));
      if (d >= 2 || lost) scrollNote("re-pinned after " + why + ", d=" + Math.round(d) + (lost ? ", chat had stopped following" : ""));
    }
    // Ahead of chat-gui's own listener (the capture phase, on chat around the lines):
    // a gap that opened without you is closed before chat-gui measures it.
    out.addEventListener("scroll", function (e) {
      if (e.target !== lines) return;
      var now = Date.now(), d = dist();
      watchLines(fs.scrolled(now, lines.scrollTop, d));
      if (d >= 1 && fs.following() && !fs.yours(now)) repin("a scroll");
    }, true);
    lines.addEventListener("wheel", function () { fs.input(Date.now()); }, { passive: true });
    // Touch has its own events (a touch's pointer is cancelled once it scrolls).
    out.addEventListener("touchstart", function () { fs.hold(true); }, { passive: true });
    var lift = function () { fs.hold(false); fs.input(Date.now()); };
    window.addEventListener("touchend", lift, { passive: true });
    window.addEventListener("touchcancel", lift, { passive: true });
    // A button down on chat: dragging the scroll bar, selecting text, the middle button.
    var down = false;
    out.addEventListener("pointerdown", function (e) { if (e.pointerType !== "touch") { down = true; fs.hold(true); } });
    var up = function () { if (down) { down = false; fs.hold(false); } };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("blur", up);
    window.addEventListener("pointermove", function (e) { if (down && !e.buttons) up(); }, { passive: true });
    document.addEventListener("keydown", function (e) { if (scrollKey(e)) fs.input(Date.now()); }, true);
    // Sizes: chat itself (its area) and each of its lines (combos, pictures, titles).
    var heights = new WeakMap();
    // Each line is watched only while chat follows: scrolled up, nothing is re-pinned, and
    // watching every line of a long scrolled-up chat cost the page a tenth of its time.
    var watching = false;
    function watchLines(on) {
      if (on === watching) return;
      watching = on;
      Array.prototype.forEach.call(lines.children, function (c) { if (on) ro.observe(c); else ro.unobserve(c); });
    }
    var ro = new ResizeObserver(function (entries) {
      if (state.local.scrollLog === true) {
        entries.forEach(function (e) {
          var t = e.target, h = Math.round(e.contentRect.height), was = heights.get(t);
          heights.set(t, h);
          if (t !== lines && was != null && h > was) {
            var kind = t.querySelector(".chat-combo") ? "combo " + (t.getAttribute("data-combo") || "") : t.querySelector(".glorp-inline-row") ? "pictures" : t.querySelector(".glorp-yt-title") ? "title" : "text";
            scrollNote("line grew in place (" + kind + ") +" + (h - was) + "px" + (t === lines.lastElementChild ? ", the newest" : ""));
          }
        });
      }
      repin("growth");
    });
    ro.observe(lines);
    watchLines(fs.following());
    new MutationObserver(function (rs) {
      if (!watching) return;
      rs.forEach(function (r) {
        r.addedNodes.forEach(function (n) { if (n.nodeType === 1) ro.observe(n); });
        r.removedNodes.forEach(function (n) { if (n.nodeType === 1) ro.unobserve(n); });
      });
    }).observe(lines, { childList: true });
  }

  // ---- Chat scrolling log (opt-in) ---------------------------------------------------
  // For finding out why chat sometimes stops following the newest line: each
  // time chat stops (chat-gui's "chat-unpinned", or off the bottom while it
  // still thinks it's at it), what happened just before. Numbers and kinds of
  // change only, never message text. Kept in the script's own storage, the last
  // 40 stops, so it survives a reload; "Copy scroll log" in the panel copies it.
  var SCROLL_LOG_KEY = "glorp-scroll-log";
  var scrollLog = null; // loaded on first use
  var scrollWatching = false;
  function loadScrollLog() {
    if (scrollLog) return Promise.resolve(scrollLog);
    return GM.getValue(SCROLL_LOG_KEY, []).then(function (v) { scrollLog = Array.isArray(v) ? v : []; return scrollLog; });
  }
  function watchScrolling() {
    if (scrollWatching || state.local.scrollLog !== true) return;
    var lines = document.querySelector("#chat-output-frame .chat-lines");
    var out = lines && lines.closest(".chat-output");
    if (!lines || !out) return;
    scrollWatching = true;
    loadScrollLog();
    var recent = [];
    var t0 = Date.now();
    function dist() { return Math.round(lines.scrollHeight - lines.scrollTop - lines.clientHeight); }
    function note(kind) {
      if (state.local.scrollLog !== true) return;
      recent.push(((Date.now() - t0) / 1000).toFixed(1) + "s " + kind);
      while (recent.length > 15) recent.shift();
    }
    scrollNote = note;
    function record(what) {
      if (state.local.scrollLog !== true) return;
      loadScrollLog().then(function (log) {
        log.push({
          at: new Date().toISOString(), what: what, dist: dist(), height: lines.scrollHeight, view: lines.clientHeight,
          overlay: state.local.overlay === true, pictures: get("pictures", false) === true, titles: titlesOn(),
          hidden: document.hidden, following: follower ? follower.state.following() : null, before: recent.slice(),
        });
        while (log.length > 40) log.shift();
        GM.setValue(SCROLL_LOG_KEY, log);
      });
    }
    var unpinned = out.classList.contains("chat-unpinned");
    lines.addEventListener("scroll", function () {
      var now = out.classList.contains("chat-unpinned");
      note("scroll d=" + dist());
      if (now && !unpinned) record("chat stopped following");
      if (!now && unpinned) note("following again");
      unpinned = now;
    }, { passive: true });
    // What a person does, so their own scrolling can be told from the rest.
    ["wheel", "touchmove", "keydown", "pointerdown"].forEach(function (type) {
      lines.addEventListener(type, function (e) { note("you: " + type + (e.key ? " " + e.key : "")); }, { passive: true });
    });
    new MutationObserver(function (rs) {
      var added = 0, removed = 0, other = [];
      rs.forEach(function (r) {
        r.addedNodes.forEach(function (n) {
          if (n.nodeType !== 1) return;
          if (n.classList.contains("msg-chat")) added++;
          else if (n.classList.contains("glorp-inline-row")) other.push("pictures added");
          else if (n.classList && n.classList.contains("glorp-lt-mark")) other.push("link title");
        });
        r.removedNodes.forEach(function (n) { if (n.nodeType === 1 && n.classList.contains("msg-chat")) removed++; });
      });
      if (added) note(added + " line(s) in");
      if (removed) note(removed + " old line(s) out");
      other.forEach(note);
    }).observe(lines, { childList: true, subtree: true });
    lines.addEventListener("load", function (e) { if (e.target.tagName === "IMG") note("picture loaded " + e.target.height + "px, d=" + dist()); }, true);
    if (typeof ResizeObserver !== "undefined") {
      var lastView = lines.clientHeight;
      new ResizeObserver(function () { if (lines.clientHeight !== lastView) { note("chat resized " + lastView + "→" + lines.clientHeight + "px"); lastView = lines.clientHeight; } }).observe(lines);
    }
    document.addEventListener("visibilitychange", function () { note(document.hidden ? "tab hidden" : "tab shown"); });
    setInterval(function () {
      if (state.local.scrollLog === true && dist() > 40 && !out.classList.contains("chat-unpinned") && !document.hidden) record("off the bottom, still following");
    }, 5000);
  }
  /**
   * Copies [text]; [button] then says [label], or that it couldn't. Through the clipboard of
   * the page the button is on: on bigscreen, Glorp's windows are drawn on its page by the code
   * in chat's frame, and a browser lets only the focused page (the one clicked) write it.
   */
  function copyText(text, button, label) {
    var doc = button.ownerDocument || document, win = doc.defaultView || window;
    var done = function () { button.textContent = label; };
    var fallback = function () {
      var area = doc.createElement("textarea"), ok = false;
      area.style.cssText = "position:fixed;left:-9999px";
      area.value = text; doc.body.appendChild(area); area.select();
      try { ok = doc.execCommand("copy"); } catch (e) { ok = false; }
      area.remove();
      if (ok) done(); else button.textContent = "Couldn't copy";
    };
    var clip = win.navigator && win.navigator.clipboard;
    if (clip && clip.writeText) clip.writeText(text).then(done, fallback); else fallback();
  }
  function copyScrollLog(button) {
    loadScrollLog().then(function (log) {
      copyText("Glorp userscript " + installed + " scroll log, " + navigator.userAgent + "\n" + JSON.stringify(log, null, 1), button, "Copied (" + log.length + ")");
    });
  }

  // ---- Report a problem (About): sent only on "Send to Glorp"
  var report = { what: "", log: null, nick: false, settings: false, busy: false, code: null, error: null }; // the draft, kept across redraws
  function reportNick() { return myNick() || (syncInfo() && syncInfo().nick) || null; }
  /** Glorp's log in a report: the newest lines, cut to fit. */
  var REPORT_LOG_MAX = 60000;
  function reportFields() {
    return Promise.all([report.log ? loadScrollLog() : Promise.resolve(null), diagLog.load()]).then(function (got) {
      var log = got[0], lines = diagLog.text(REPORT_LOG_MAX);
      var parts = [];
      if (lines) parts.push("Glorp's log (" + lines.split("\n").length + " lines, newest last):\n" + lines);
      if (log) parts.push("Scroll log (" + log.length + "):\n" + JSON.stringify(log, null, 1));
      if (report.settings) parts.push(settingsForReport());
      return {
        version: installed, device: navigator.userAgent, what: report.what,
        details: parts.join("\n\n"),
        nick: report.nick ? reportNick() : null,
      };
    });
  }
  /**
   * Your settings for a report, only when "Add my settings" is ticked: Glorp's synced
   * settings, this browser's own (without the sync and ControlC tokens or a host's account key) and destiny.gg's
   * chat settings as chat-gui keeps them (chat.settings). These hold your lists (ignored
   * and tagged names, hidden phrases), which is why it's a choice.
   */
  function settingsForReport() {
    var synced = {};
    Object.keys(state.settings).forEach(function (k) { synced[k] = state.settings[k] && state.settings[k].v; });
    var local = localForReport(state.local);
    var site = null;
    try { site = Object.fromEntries(new Map(JSON.parse(localStorage.getItem("chat.settings")) || [])); } catch (e) { site = "unreadable"; }
    return "Glorp's settings:\n" + JSON.stringify(synced) + "\n\nThis browser's Glorp settings:\n" + JSON.stringify(local) +
      "\n\ndestiny.gg chat settings:\n" + JSON.stringify(site);
  }
  function reportText(f) {
    return "Glorp userscript " + f.version + " problem report\nDevice: " + f.device + (f.nick ? "\nNick: " + f.nick : "") +
      "\n\nWhat happened:\n" + f.what + (f.details ? "\n\n" + f.details : "");
  }
  /** Puts [text] in chat's message box, not sent, for you to send. */
  function putInChatBox(text) {
    var input = document.getElementById("chat-input-control");
    if (!input) return false;
    input.value = text;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus();
    try { input.setSelectionRange(text.length, text.length); } catch (e) { /* not a text box */ }
    return true;
  }
  function renderReport() {
    var box = panel && panel.querySelector("#glorp-report");
    if (!box) return;
    box.textContent = "";
    if (report.log === null) report.log = state.local.scrollLog === true;
    var area = el("textarea", { "class": "form-control", id: "glorp-report-what", rows: "4", maxlength: "4000", oninput: function () { report.what = area.value; } });
    area.value = report.what;
    box.appendChild(el("div", { "class": "form-group" }, [el("label", { "for": "glorp-report-what", text: "What happened" }), area]));
    box.appendChild(checkRow("Add the scroll log", report.log, function (v) { report.log = v; },
      { title: "The log from Diagnostics below: numbers and kinds of change, no message text" }));
    var nick = reportNick();
    box.appendChild(checkRow(nick ? "Add my nick (" + nick + ")" : "Add my nick", !!nick && report.nick, function (v) { report.nick = v; },
      { disabled: !nick, title: nick ? "So StrawWaffle knows who sent it" : "Sign in to chat to add it" }));
    box.appendChild(checkRow("Add my settings", report.settings, function (v) { report.settings = v; },
      { title: "Glorp's settings and destiny.gg's chat settings, so StrawWaffle can set chat up the same. They include your lists (ignored and tagged names, hidden phrases); never the sign-in tokens." }));
    box.appendChild(el("p", { "class": "glorp-note", text: REPORT_NOTE + " It also sends the script's version (" + installed + "), your browser (" + navigator.userAgent + ") and Glorp's log from Diagnostics below." }));
    var send = el("button", { "class": "btn btn-dark", type: "button", text: report.busy ? "Sending\u2026" : "Send to Glorp", onclick: function () {
      if (!report.what.trim()) { report.error = "Say what happened first."; renderReport(); return; }
      report.busy = true; report.error = null; report.code = null;
      renderReport();
      reportFields().then(function (f) { return sendReport(apiIo(), f); })
        .then(function (code) { report.code = code; }, function (e) { report.error = e.message; })
        .then(function () { report.busy = false; renderReport(); });
    } });
    send.disabled = report.busy;
    var copy = el("button", { "class": "btn btn-dark", type: "button", text: "Copy report", onclick: function () {
      reportFields().then(function (f) { copyText(reportText(f), copy, "Copied"); });
    } });
    box.appendChild(el("div", { "class": "form-group" }, [send, copy]));
    if (report.error) box.appendChild(el("p", { "class": "glorp-note", role: "alert", text: report.error }));
    if (report.code) {
      var code = report.code;
      box.appendChild(el("p", { "class": "glorp-note", role: "status" }, ["Sent. Your code is ", el("strong", { text: code }), "."]));
      var copyCode = el("button", { "class": "btn btn-dark", type: "button", text: "Copy code", onclick: function () { copyText(code, copyCode, "Copied"); } });
      var whisper = el("button", { "class": "btn btn-dark", type: "button", text: "Whisper it to StrawWaffle", onclick: function () {
        if (!putInChatBox(whisperLine(code))) whisper.textContent = "Chat's message box isn't here";
      } });
      box.appendChild(el("div", { "class": "form-group" }, [copyCode, whisper]));
    }
  }

  // ---- Metadata stripping ----------------------------------------------------------
  // Before a picture leaves the computer: location, camera details, dates, XMP,
  // IPTC, comments and colour profiles' device details are cut out of the file,
  // without re-encoding it (quality and GIF animation stay). Only what draws the
  // picture is kept, from an allow-list, each part at the size its format gives
  // it; colour profiles, GIF graphic controls and the looping extension are
  // rebuilt in a standard form. The result is stripped again (it must come out
  // the same) and searched for metadata signatures, and refused if anything is
  // left. A JPEG or PNG stored sideways with an orientation tag is drawn upright
  // first, since cutting the tag would leave it sideways. The same rules as the
  // app's (shared/.../upload/PictureStrip.kt).
  // Accepted risk: bytes inside the image data itself (after the end of a VP8
  // or VP8L bitstream, inside GIF's LZW stream) can't be told apart from the
  // picture without decoding it, so they stay.
  var StripError = function (message) { this.message = message; };
  function damaged(kind) { return new StripError("This " + kind + " is damaged."); }
  function u16(b, i) { return (b[i] << 8) | b[i + 1]; }
  function u32(b, i) { return ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3]; }
  function le16(b, i) { return b[i] | (b[i + 1] << 8); }
  function le24(b, i) { return b[i] | (b[i + 1] << 8) | (b[i + 2] << 16); }
  function le32(b, i) { return (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0; }
  function ascii(b, i, n) { if (i < 0 || i + n > b.length) return ""; var s = ""; for (var k = 0; k < n; k++) s += String.fromCharCode(b[i + k]); return s; }
  function startsWith(b, at, end, s) { return end - at >= s.length && ascii(b, at, s.length) === s; }
  function bytes() { return Uint8Array.from(arguments); }
  function text(s) { var out = new Uint8Array(s.length); for (var k = 0; k < s.length; k++) out[k] = s.charCodeAt(k) & 255; return out; }
  function be32(v) { return bytes(v >>> 24 & 255, v >>> 16 & 255, v >>> 8 & 255, v & 255); }
  function le32b(v) { return bytes(v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24 & 255); }
  function concat(parts) {
    var n = 0; parts.forEach(function (p) { n += p.length; });
    var out = new Uint8Array(n), o = 0;
    parts.forEach(function (p) { out.set(p, o); o += p.length; });
    return out;
  }
  function same(a, b) { if (a.length !== b.length) return false; for (var k = 0; k < a.length; k++) if (a[k] !== b[k]) return false; return true; }
  function nonZero(b, from) { for (var k = from; k < b.length; k++) if (b[k] !== 0) return true; return false; }
  function indexOf(b, sig, from, to) {
    var last = Math.min(to, b.length) - sig.length;
    outer: for (var i = from; i <= last; i++) {
      if (b[i] !== sig[0]) continue;
      for (var k = 1; k < sig.length; k++) if (b[i + k] !== sig[k]) continue outer;
      return i;
    }
    return -1;
  }
  var CRC_TABLE = (function () {
    var t = new Int32Array(256);
    for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xEDB88320 : c >>> 1; t[n] = c; }
    return t;
  })();
  function crc32(b) { var c = -1; for (var i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
  function adler32(b) {
    var s1 = 1, s2 = 0;
    for (var i = 0; i < b.length;) {
      var n = Math.min(b.length - i, 5552);
      while (n-- > 0) { s1 += b[i++]; s2 += s1; }
      s1 %= 65521; s2 %= 65521;
    }
    return ((s2 << 16) | s1) >>> 0;
  }
  /** [data] as a zlib stream of stored (uncompressed) deflate blocks. */
  function zlibStored(data) {
    var parts = [bytes(0x78, 0x01)], i = 0;
    do {
      var n = Math.min(65535, data.length - i);
      parts.push(bytes(i + n >= data.length ? 1 : 0, n & 255, n >> 8, ~n & 255, (~n >> 8) & 255), data.subarray(i, i + n));
      i += n;
    } while (i < data.length);
    parts.push(be32(adler32(data)));
    return concat(parts);
  }
  /**
   * Inflates the zlib stream made of [parts] (in order, as a PNG's IDAT chunks
   * hold it): { size, bytes } (bytes only when [keep]), or null unless it is one
   * whole stream, ending exactly at the end of the last part, of at most [limit] bytes.
   */
  function inflate(parts, limit, keep) {
    if (typeof DecompressionStream !== "function") return Promise.reject(new StripError("This browser can't check PNG pictures."));
    var ds = new DecompressionStream("deflate"), writer = ds.writable.getWriter(), reader = ds.readable.getReader();
    var noop = function () {};
    parts.forEach(function (p) { if (p.length) writer.write(p).catch(noop); });
    writer.close().catch(noop);
    var total = 0, kept = keep ? [] : null;
    function next() {
      return reader.read().then(function (r) {
        if (r.done) return { size: total, bytes: kept && concat(kept) };
        total += r.value.length;
        if (total > limit) { reader.cancel().catch(noop); return null; }
        if (kept) kept.push(r.value);
        return next();
      });
    }
    return next().catch(function () { return null; });
  }
  function finding() { return { dropped: [], location: false, camera: false, other: false, orientation: 1, sawExif: false, width: 0, height: 0, frames: 0, pixels: [] }; }
  function drop(f, name, hidden) { f.dropped.push(name); if (hidden !== false) f.other = true; }
  function pixels(f, from, to) { if (to > from) f.pixels.push([from, to]); }
  function pictureFormat(b) {
    if (b.length >= 3 && b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return "JPEG";
    if (b.length >= 8 && b[0] === 0x89 && ascii(b, 1, 7) === "PNG\r\n\x1a\n") return "PNG";
    if (b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return "WebP";
    if (b.length >= 6 && (ascii(b, 0, 6) === "GIF87a" || ascii(b, 0, 6) === "GIF89a")) return "GIF";
    return null;
  }
  // What an EXIF block (a TIFF structure in [start, end)) says that's worth naming:
  // a GPS directory, camera details (make, model, lens, serial numbers, maker
  // notes) and, for the first block of a JPEG or PNG, the orientation (browsers
  // don't turn a WebP by its EXIF).
  function readExif(b, start, end, f, noOrientation) {
    var first = !f.sawExif && !noOrientation;
    if (!noOrientation) f.sawExif = true;
    if (end - start < 8) return;
    var order = ascii(b, start, 2);
    if (order !== "II" && order !== "MM") return;
    var little = order === "II";
    var r16 = function (at) { return at < start || at + 2 > end ? -1 : little ? le16(b, at) : u16(b, at); };
    var r32 = function (at) { return at < start || at + 4 > end ? -1 : little ? le32(b, at) : u32(b, at); };
    var seen = {};
    function ifd(offset, visit) {
      if (offset < 8 || offset >= end - start || seen[offset]) return;
      seen[offset] = true;
      var at = start + offset, count = r16(at);
      for (var k = 0; k < count; k++) {
        var e = at + 2 + k * 12;
        if (e + 12 > end) return;
        visit(r16(e), e);
      }
    }
    ifd(r32(start + 4), function (tag, e) {
      if (tag === 0x0112 && first) { var o = r16(e + 8); if (o >= 1 && o <= 8) f.orientation = o; }
      if ((tag === 0x010F || tag === 0x0110) && r32(e + 4) > 1) f.camera = true;
      if (tag === 0x8825) f.location = true;
      if (tag === 0x8769) ifd(r32(e + 8), function (t, x) {
        if ([0xA431, 0xA433, 0xA434, 0xA435, 0x927C].indexOf(t) >= 0 && r32(x + 4) > 1) f.camera = true;
      });
    });
  }

  // ICC colour profiles: rebuilt with only what turns numbers into colours (the
  // header without its device, date and creator; white and black point,
  // primaries, curves, adaptation, chromaticities, CMYK lookup tables, each in a
  // type that suits it at its exact size) and a new description. Null when it
  // can't be read; it's then dropped.
  var ICC_XYZ = ["XYZ "], ICC_CURVE = ["curv", "para"], ICC_LUT = ["mft1", "mft2", "mAB ", "mBA "];
  var ICC_TAGS = {
    wtpt: ICC_XYZ, bkpt: ICC_XYZ, rXYZ: ICC_XYZ, gXYZ: ICC_XYZ, bXYZ: ICC_XYZ,
    rTRC: ICC_CURVE, gTRC: ICC_CURVE, bTRC: ICC_CURVE, kTRC: ICC_CURVE, chad: ["sf32"], chrm: ["chrm"],
    A2B0: ICC_LUT, A2B1: ICC_LUT, A2B2: ICC_LUT, B2A0: ICC_LUT, B2A1: ICC_LUT, B2A2: ICC_LUT, gamt: ICC_LUT,
  };
  var ICC_ZEROED = [[4, 7], [10, 11], [24, 35], [40, 63], [80, 127]];
  function iccTagFits(p, at, size, type) {
    switch (type) {
      case "XYZ ": return size > 8 && (size - 8) % 12 === 0;
      case "sf32": return size > 8 && (size - 8) % 4 === 0;
      case "curv": return size >= 12 && size === 12 + 2 * u32(p, at + 8);
      case "para": var n = [1, 3, 4, 5, 7][u16(p, at + 8)]; return size >= 12 && n !== undefined && size === 12 + 4 * n;
      case "chrm": return size >= 12 && size === 12 + 8 * u16(p, at + 8);
      case "mft1": case "mft2":
        if (size < 48) return false;
        var inputs = p[at + 8], outputs = p[at + 9], grid = p[at + 10], points = 1;
        if (inputs < 1 || inputs > 15 || outputs < 1 || outputs > 15) return false;
        for (var k = 0; k < inputs; k++) { points *= grid; if (points > 1 << 30) return false; }
        if (type === "mft1") return size === 48 + 256 * inputs + points * outputs + 256 * outputs;
        if (size < 52) return false;
        var inEntries = u16(p, at + 48), outEntries = u16(p, at + 50);
        if (inEntries < 2 || inEntries > 4096 || outEntries < 2 || outEntries > 4096) return false;
        return size === 52 + 2 * inputs * inEntries + 2 * points * outputs + 2 * outputs * outEntries;
      case "mAB ": case "mBA ": return size >= 32;
    }
    return false;
  }
  var ICC_DESCRIPTION = "Colour profile";
  function iccDescription(v4) {
    var s = ICC_DESCRIPTION, k;
    if (v4) {
      var m = new Uint8Array(28 + 2 * s.length);
      m.set(text("mluc"), 0); m.set(be32(1), 8); m.set(be32(12), 12); m.set(text("enUS"), 16); m.set(be32(2 * s.length), 20); m.set(be32(28), 24);
      for (k = 0; k < s.length; k++) m[29 + 2 * k] = s.charCodeAt(k);
      return m;
    }
    var d = new Uint8Array(12 + s.length + 1 + 8 + 3 + 67);
    d.set(text("desc"), 0); d.set(be32(s.length + 1), 8); d.set(text(s), 12);
    return d;
  }
  function cleanIcc(p) {
    if (p.length < 132 || u32(p, 0) !== p.length || ascii(p, 36, 4) !== "acsp") return null;
    var major = p[8];
    if (major < 2 || major > 4) return null;
    var count = u32(p, 128);
    if (count > 1000 || 132 + 12 * count > p.length) return null;
    var kept = [], seen = {};
    for (var k = 0; k < count; k++) {
      var at = 132 + 12 * k, sig = ascii(p, at, 4), offset = u32(p, at + 4), size = u32(p, at + 8);
      if (offset < 132 + 12 * count || size < 8 || offset + size > p.length) return null;
      if (seen[sig]) continue;
      seen[sig] = true;
      var allowed = ICC_TAGS.hasOwnProperty(sig) ? ICC_TAGS[sig] : null, type = ascii(p, offset, 4);
      if (!allowed || allowed.indexOf(type) < 0 || !iccTagFits(p, offset, size, type)) continue;
      kept.push({ sig: sig, offset: offset, size: size, type: type });
    }
    var desc = iccDescription(major >= 4);
    kept.push({ sig: "desc", offset: -1, size: desc.length, data: desc });
    var tableEnd = 132 + 12 * kept.length, length = tableEnd, placed = {};
    kept.forEach(function (t) {
      var key = t.offset + ":" + t.size;
      if (placed.hasOwnProperty(key)) { t.at = placed[key]; return; }
      length = (length + 3) & ~3;
      t.at = placed[key] = length;
      t.first = true;
      length += t.size;
    });
    length = (length + 3) & ~3;
    var out = new Uint8Array(length);
    out.set(p.subarray(0, 128), 0);
    ICC_ZEROED.forEach(function (r) { for (var i = r[0]; i <= r[1]; i++) out[i] = 0; });
    if (u32(p, 64) > 3) out.fill(0, 64, 68);
    out.set(be32(length), 0);
    out.set(be32(kept.length), 128);
    kept.forEach(function (t, n) {
      var e = 132 + 12 * n;
      out.set(text(t.sig), e); out.set(be32(t.at), e + 4); out.set(be32(t.size), e + 8);
      if (!t.first) return;
      out.set(t.data || p.subarray(t.offset, t.offset + t.size), t.at);
      // The reserved bytes of the tag's type, zeroed.
      out.fill(0, t.at + 4, t.at + 8);
      if (t.type === "para") out.fill(0, t.at + 10, t.at + 12);
      if (t.type === "mft1" || t.type === "mft2") out[t.at + 11] = 0;
    });
    return out;
  }
  /** The cleaned version of a profile, noting in [f] when cleaning changed it or it had to go. */
  function icc(profile, f) {
    var clean = cleanIcc(profile);
    if (!clean) drop(f, "colour profile"); else if (!same(clean, profile)) f.other = true;
    return clean;
  }

  // JPEG: an allow-list of markers, each at its exact length: frames, tables,
  // scans, restart intervals, the colour profile (APP2, cleaned) and Adobe's
  // colour transform (APP14). Everything else goes, JFIF included, and anything
  // after EOI (a motion photo's video, extra pictures, a gain map).
  var SOF_MARKERS = [0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF];
  var ICC_NAME = "ICC_PROFILE\0", ICC_PIECE = 65519;
  function readJpeg(b) {
    var parts = [], i = 2;
    for (;;) {
      if (i >= b.length) throw new StripError("This JPEG ends early.");
      if (b[i] !== 0xFF) throw damaged("JPEG");
      while (i < b.length && b[i] === 0xFF) i++;
      if (i >= b.length) throw new StripError("This JPEG ends early.");
      var m = b[i++];
      if (m === 0xD9) { parts.push({ mark: m }); return { parts: parts, after: i }; }
      if (m === 0x01 || (m >= 0xD0 && m <= 0xD7)) { parts.push({ mark: m }); continue; }
      if (m === 0xD8 || m === 0x00) throw damaged("JPEG");
      if (i + 2 > b.length) throw new StripError("This JPEG ends early.");
      var len = u16(b, i);
      if (len < 2 || i + len > b.length) throw damaged("JPEG");
      parts.push({ marker: m, p: i + 2, end: i + len });
      i += len;
      if (m === 0xDA) {
        // The entropy-coded data, up to the next marker that isn't a stuffed byte or a restart.
        var j = i;
        for (;;) {
          if (j + 1 >= b.length) throw new StripError("This JPEG ends early.");
          if (b[j] === 0xFF) {
            var n = b[j + 1];
            if (n === 0x00 || (n >= 0xD0 && n <= 0xD7)) { j += 2; continue; }
            if (n === 0xFF) { j++; continue; }
            break;
          }
          j++;
        }
        parts.push({ from: i, to: j });
        i = j;
      }
    }
  }
  function huffmanTablesFit(b, q, end) {
    if (q >= end) return false;
    while (q < end) {
      var id = b[q];
      if (id >> 4 > 1 || (id & 15) > 3 || q + 17 > end) return false;
      var values = 0;
      for (var k = 1; k <= 16; k++) values += b[q + k];
      if (values > 256) return false;
      q += 17 + values;
    }
    return q === end;
  }
  function quantizationTablesFit(b, q, end) {
    if (q >= end) return false;
    while (q < end) {
      var id = b[q];
      if (id >> 4 > 1 || (id & 15) > 3) return false;
      q += 1 + 64 * ((id >> 4) + 1);
    }
    return q === end;
  }
  /** The profile from its numbered APP2 pieces; null unless they are 1 to n, each once. */
  function iccFromPieces(b, pieces) {
    if (!pieces.length) return null;
    var count = pieces[0].end - pieces[0].p >= 14 ? b[pieces[0].p + 13] : 0;
    if (!count || pieces.length !== count) return null;
    var bySeq = [];
    for (var k = 0; k < pieces.length; k++) {
      var piece = pieces[k], seq = b[piece.p + 12];
      if (piece.end - piece.p < 14 || b[piece.p + 13] !== count || seq < 1 || seq > count || bySeq[seq - 1]) return null;
      bySeq[seq - 1] = b.subarray(piece.p + 14, piece.end);
    }
    return concat(bySeq);
  }
  function iccSegments(profile) {
    var count = Math.ceil(profile.length / ICC_PIECE), parts = [];
    if (count > 255) return parts;
    for (var k = 0; k < count; k++) {
      var data = profile.subarray(k * ICC_PIECE, Math.min(profile.length, (k + 1) * ICC_PIECE)), len = 2 + 12 + 2 + data.length;
      parts.push(bytes(0xFF, 0xE2, len >> 8, len & 255), text(ICC_NAME), bytes(k + 1, count), data);
    }
    return parts;
  }
  function stripJpeg(b, f) {
    var read = readJpeg(b), out = [bytes(0xFF, 0xD8)];
    var pieces = read.parts.filter(function (s) { return s.marker === 0xE2 && startsWith(b, s.p, s.end, ICC_NAME); });
    var profileWritten = false, sawFrame = false, sawScan = false;
    read.parts.forEach(function (s) {
      if (s.mark !== undefined) {
        if (s.mark === 0xD9) {
          if (!sawScan) throw new StripError("This JPEG has no picture in it.");
          out.push(bytes(0xFF, 0xD9));
          if (nonZero(b, read.after)) drop(f, "data after the picture");
        } else if (s.mark !== 0x01) out.push(bytes(0xFF, s.mark));
        return;
      }
      if (s.from !== undefined) { out.push(b.subarray(s.from, s.to)); pixels(f, s.from, s.to); return; }
      var m = s.marker, p = s.p, end = s.end, len = end - p + 2;
      var keep = function () { out.push(b.subarray(p - 4, end)); };
      if (SOF_MARKERS.indexOf(m) >= 0) {
        if (sawFrame) return drop(f, "a second frame");
        if (len < 8 || !b[p + 5] || len !== 8 + 3 * b[p + 5]) throw damaged("JPEG");
        f.height = u16(b, p + 1); f.width = u16(b, p + 3); f.frames = 1; sawFrame = true;
        keep();
      } else if (m === 0xC4) {
        if (!huffmanTablesFit(b, p, end)) throw damaged("JPEG");
        keep();
      } else if (m === 0xDB) {
        if (!quantizationTablesFit(b, p, end)) throw damaged("JPEG");
        keep();
      } else if (m === 0xCC) {
        if (len >= 4 && len <= 18 && len % 2 === 0) keep(); else drop(f, "arithmetic tables");
      } else if (m === 0xDD) {
        if (len !== 4) throw damaged("JPEG");
        keep();
      } else if (m === 0xDC) {
        if (len !== 4) throw damaged("JPEG");
        if (!f.height) f.height = u16(b, p); // a height of 0 in the frame: this gives it
        keep();
      } else if (m === 0xDA) {
        var ns = b[p];
        if (!sawFrame || ns < 1 || ns > 4 || len !== 6 + 2 * ns) throw damaged("JPEG");
        sawScan = true;
        keep();
      } else if (m === 0xE2 && startsWith(b, p, end, ICC_NAME)) {
        // Put together from its pieces in order, cleaned, written where the first was.
        if (profileWritten) return;
        profileWritten = true;
        var whole = iccFromPieces(b, pieces), profile = whole && icc(whole, f);
        if (profile) out.push.apply(out, iccSegments(profile)); else if (!whole) drop(f, "colour profile");
      } else if (m === 0xEE && startsWith(b, p, end, "Adobe") && len >= 14) {
        // Its 12 bytes (name, version, flags, colour transform); anything after goes.
        out.push(bytes(0xFF, 0xEE, 0, 14), b.subarray(p, p + 12));
        if (len > 14) drop(f, "APP14 data");
      } else if (m === 0xE0 && startsWith(b, p, end, "JFIF\0")) {
        drop(f, "JFIF", false);
      } else if (m === 0xE1 && startsWith(b, p, end, "Exif\0\0")) {
        drop(f, "Exif");
        readExif(b, p + 6, end, f);
      } else if (m >= 0xE0 && m <= 0xEF) {
        drop(f, m === 0xED ? "IPTC" : "APP" + (m - 0xE0));
      } else {
        drop(f, m === 0xFE ? "comment" : "marker " + m.toString(16));
      }
    });
    return concat(out);
  }

  // PNG: the chunks that draw the picture, its transparency and colour, and
  // APNG's animation, each at the length its colour type gives it; nothing else.
  // The compressed image data must be one whole zlib stream per image that
  // inflates to exactly the image's size; the colour profile is cleaned and
  // stored under a fixed name. Every CRC is written again.
  var PNG_FIXED = { gAMA: 4, cHRM: 32, sRGB: 1, pHYs: 9, cICP: 4, mDCV: 24, cLLI: 8, acTL: 8 };
  var PNG_ONCE = ["PLTE", "tRNS", "gAMA", "cHRM", "sRGB", "iCCP", "sBIT", "bKGD", "pHYs", "acTL", "cICP", "mDCV", "cLLI", "eXIf"];
  var MAX_INFLATED = 1 << 30; // 1 GiB of image data at most, checked per picture
  var ADAM7 = [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]];
  function pngRawSize(h, w, ht) {
    var bits = h.channels * h.depth;
    function plain(pw, ph) { return pw <= 0 || ph <= 0 ? 0 : ph * (1 + Math.floor((pw * bits + 7) / 8)); }
    if (!h.interlaced) return plain(w, ht);
    var total = 0;
    ADAM7.forEach(function (a) { total += plain(Math.floor((w - a[0] + a[2] - 1) / a[2]), Math.floor((ht - a[1] + a[3] - 1) / a[3])); });
    return total;
  }
  function pngChunk(type, data) {
    var typed = concat([text(type), data]);
    return concat([be32(data.length), typed, be32(crc32(typed))]);
  }
  function stripPng(b, f) {
    if (pictureFormat(b) !== "PNG") return Promise.reject(damaged("PNG"));
    // First the chunks, checked; the compressed parts are inflated after; then the file is written.
    var out = [b.subarray(0, 8)], header = null, palette = 0, seen = {}, idat = [], fdat = [], frameW = 0, frameH = 0;
    var streams = [], profile = null, i = 8;
    function endFrame() { if (fdat.length) streams.push({ parts: fdat, w: frameW, h: frameH }); fdat = []; }
    for (;;) {
      if (i + 12 > b.length) return Promise.reject(new StripError("This PNG ends early."));
      var len = u32(b, i), type = ascii(b, i + 4, 4);
      if (len > b.length - i - 12) return Promise.reject(new StripError("This PNG ends early."));
      if (!/^[A-Za-z]{4}$/.test(type)) return Promise.reject(damaged("PNG"));
      var data = i + 8, end = data + len, body = b.subarray(data, end);
      i = end + 4;
      if (!header) {
        if (type !== "IHDR" || len !== 13) return Promise.reject(damaged("PNG"));
        var w = u32(b, data), ht = u32(b, data + 4), depth = b[data + 8], colour = b[data + 9];
        var depthOk = { 0: [1, 2, 4, 8, 16], 3: [1, 2, 4, 8], 2: [8, 16], 4: [8, 16], 6: [8, 16] }[colour];
        if (!depthOk || depthOk.indexOf(depth) < 0 || w < 1 || w > 0x7FFFFFFF || ht < 1 || ht > 0x7FFFFFFF || b[data + 10] || b[data + 11] || b[data + 12] > 1) return Promise.reject(damaged("PNG"));
        header = { w: w, h: ht, depth: depth, colour: colour, interlaced: b[data + 12] === 1, channels: { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colour] };
        f.width = w; f.height = ht; f.frames = 1;
        out.push(pngChunk(type, body));
        continue;
      }
      if (PNG_ONCE.indexOf(type) >= 0) {
        if (seen[type]) { drop(f, "a second " + type); continue; }
        seen[type] = true;
      }
      var c = header.colour;
      if (type === "IHDR") return Promise.reject(damaged("PNG"));
      else if (type === "IDAT") {
        if (fdat.length) return Promise.reject(damaged("PNG"));
        idat.push(body); pixels(f, data, end); out.push(pngChunk(type, body));
      } else if (type === "fdAT") {
        if (!frameW || len < 4) return Promise.reject(damaged("PNG"));
        fdat.push(b.subarray(data + 4, end)); pixels(f, data + 4, end); out.push(pngChunk(type, body));
      } else if (type === "fcTL") {
        if (len !== 26) return Promise.reject(damaged("PNG"));
        endFrame();
        frameW = u32(b, data + 4); frameH = u32(b, data + 8);
        if (frameW < 1 || frameW > header.w || frameH < 1 || frameH > header.h) return Promise.reject(damaged("PNG"));
        out.push(pngChunk(type, body));
      } else if (type === "PLTE") {
        if (len % 3 || len < 3 || len > 768 || c === 0 || c === 4) drop(f, type);
        else { palette = len / 3; out.push(pngChunk(type, body)); }
      } else if (type === "tRNS") {
        if (c === 0 ? len === 2 : c === 2 ? len === 6 : c === 3 ? len >= 1 && len <= palette : false) out.push(pngChunk(type, body)); else drop(f, type);
      } else if (type === "sBIT") {
        if (len === [1, 0, 3, 3, 2, 0, 4][c]) out.push(pngChunk(type, body)); else drop(f, type);
      } else if (type === "bKGD") {
        if (len === [2, 0, 6, 1, 2, 0, 6][c]) out.push(pngChunk(type, body)); else drop(f, type);
      } else if (type === "iCCP") {
        // A name, a zero, the compression method (0), then the zlib-compressed profile.
        var z = data;
        while (z < end && z - data < 80 && b[z] !== 0) z++;
        profile = { index: out.length, renamed: ascii(b, data, z - data) !== "ICC Profile" };
        if (z > data && z < end - 1 && b[z + 1] === 0) profile.zlib = b.subarray(z + 2, end);
        out.push(null); // written once the profile is cleaned
      } else if (type === "eXIf") {
        readExif(b, data, end, f);
        drop(f, type);
      } else if (type === "IEND") {
        if (!idat.length) return Promise.reject(new StripError("This PNG has no picture in it."));
        streams.unshift({ parts: idat, w: header.w, h: header.h });
        endFrame();
        out.push(pngChunk(type, body));
        if (nonZero(b, i)) drop(f, "data after the picture");
        break;
      } else if (PNG_FIXED[type] === len) {
        if (type === "acTL") f.frames = Math.max(1, Math.min(u32(b, data), 0x7FFFFFFF));
        out.push(pngChunk(type, body));
      } else drop(f, type);
    }
    var budget = MAX_INFLATED;
    for (var k = 0; k < streams.length; k++) {
      streams[k].expected = pngRawSize(header, streams[k].w, streams[k].h);
      budget -= streams[k].expected;
      if (budget < 0) return Promise.reject(new StripError("This picture is too big to check."));
    }
    var checks = streams.map(function (s) {
      return inflate(s.parts, s.expected, false).then(function (r) { if (!r || r.size !== s.expected) throw damaged("PNG"); });
    });
    var cleaning = profile && profile.zlib ? inflate([profile.zlib], 64 << 20, true) : Promise.resolve(null);
    return Promise.all([cleaning].concat(checks)).then(function (done) {
      if (profile) {
        var raw = done[0] && done[0].bytes, clean = raw && icc(raw, f);
        if (!raw) drop(f, "iCCP");
        if (clean) {
          if (profile.renamed) f.other = true; // a name of its own (it can be anything)
          out[profile.index] = pngChunk("iCCP", concat([text("ICC Profile\0\0"), zlibStored(clean)]));
        }
      }
      return concat(out.filter(function (x) { return x; }));
    });
  }

  // WebP: the RIFF chunks that draw the picture, its alpha, colour profile
  // (cleaned) and animation; VP8X keeps only the flags for what's left, each
  // animation frame is rebuilt with only its alpha and bitstream.
  function riffChunks(b, from, to) {
    var chunks = [], i = from;
    while (i < to) {
      if (i + 8 > to) throw damaged("WebP");
      var len = le32(b, i + 4), padded = len + (len & 1);
      if (len > to - i - 8 || (padded > to - i - 8 && i + 8 + len !== to)) throw damaged("WebP");
      chunks.push({ type: ascii(b, i, 4), data: i + 8, size: len });
      i = Math.min(to, i + 8 + padded);
    }
    return chunks;
  }
  function riffChunk(type, data) { return concat([text(type), le32b(data.length), data, data.length & 1 ? bytes(0) : bytes()]); }
  function bitstream(b, c, f) {
    var d = c.data;
    if (c.type === "VP8 ") {
      if (c.size < 10 || b[d + 3] !== 0x9D || b[d + 4] !== 0x01 || b[d + 5] !== 0x2A) throw damaged("WebP");
      if (!f.width) { f.width = le16(b, d + 6) & 0x3FFF; f.height = le16(b, d + 8) & 0x3FFF; }
    } else {
      if (c.size < 5 || b[d] !== 0x2F) throw damaged("WebP");
      if (!f.width) { var bits = le32(b, d + 1); f.width = (bits & 0x3FFF) + 1; f.height = ((bits >>> 14) & 0x3FFF) + 1; }
    }
  }
  /** The kept alpha and bitstream of a picture (still or one frame); null when it has no bitstream. */
  function webpImage(b, chunks, f, extended) {
    var alpha = null, stream = null;
    chunks.forEach(function (c) {
      if (c.type === "VP8 " || c.type === "VP8L") { if (!stream) { bitstream(b, c, f); stream = c; } else drop(f, "a second picture"); }
      else if (c.type === "ALPH") { if (extended && !stream && !alpha) alpha = c; else drop(f, "ALPH"); }
    });
    if (!stream) { if (alpha) drop(f, "ALPH"); return null; }
    // Alpha goes with a lossy picture only; a lossless one carries its own.
    if (alpha && stream.type !== "VP8 ") { drop(f, "ALPH"); alpha = null; }
    return alpha ? [alpha, stream] : [stream];
  }
  function stripWebp(b, f) {
    var riff = le32(b, 4);
    if (riff < 4 || riff + 8 > b.length) throw new StripError("This WebP ends early.");
    var total = riff + 8;
    if (nonZero(b, total)) drop(f, "data after the picture");
    var chunks = riffChunks(b, 12, total), extended = chunks.length && chunks[0].type === "VP8X";
    if (extended && chunks[0].size !== 10) throw damaged("WebP");
    var anim = null, profile = null, sawProfile = false, frames = [];
    chunks.forEach(function (c, n) {
      if (c.type === "VP8X") {
        if (n === 0) { f.width = le24(b, c.data + 4) + 1; f.height = le24(b, c.data + 7) + 1; } else drop(f, "VP8X");
      } else if (c.type === "VP8 " || c.type === "VP8L" || c.type === "ALPH") {
        // the picture itself, below
      } else if (c.type === "ANIM") {
        if (extended && !anim && c.size === 6) anim = c; else drop(f, "ANIM");
      } else if (c.type === "ANMF") {
        if (!extended || c.size < 16) return drop(f, "ANMF");
        var inner = riffChunks(b, c.data + 16, c.data + c.size);
        inner.forEach(function (x) {
          if (x.type === "VP8 " || x.type === "VP8L" || x.type === "ALPH") return;
          if (x.type === "EXIF") readExif(b, x.data, x.data + x.size, f, true);
          drop(f, x.type.trim());
        });
        var img = webpImage(b, inner, f, true);
        if (!img) throw damaged("WebP");
        frames.push({ frame: c, img: img });
      } else if (c.type === "ICCP") {
        if (extended && !sawProfile) { sawProfile = true; profile = icc(b.slice(c.data, c.data + c.size), f); } else drop(f, "ICCP");
      } else if (c.type === "EXIF") {
        var at = startsWith(b, c.data, c.data + c.size, "Exif\0\0") ? c.data + 6 : c.data;
        readExif(b, at, c.data + c.size, f, true);
        drop(f, "EXIF");
      } else drop(f, c.type.trim() || "chunk");
    });
    var still = webpImage(b, chunks, f, extended);
    if (!still && !frames.length) throw new StripError("This WebP has no picture in it.");
    if (still && frames.length) drop(f, "a second picture");
    var out = [b.subarray(0, 12)];
    function addImage(img) { img.forEach(function (c) { out.push(riffChunk(c.type, b.subarray(c.data, c.data + c.size))); pixels(f, c.data, c.data + c.size); }); }
    if (extended) {
      var x = chunks[0], flags = (b[x.data] & (0x10 | 0x02)) | (profile ? 0x20 : 0);
      if (flags !== b[x.data] || b[x.data + 1] || b[x.data + 2] || b[x.data + 3]) drop(f, "VP8X flags", false);
      var vp8x = new Uint8Array(10);
      vp8x[0] = flags;
      vp8x.set(b.subarray(x.data + 4, x.data + 10), 4);
      out.push(riffChunk("VP8X", vp8x));
      if (profile) out.push(riffChunk("ICCP", profile));
      if (anim) out.push(riffChunk("ANIM", b.subarray(anim.data, anim.data + 6)));
    }
    if (frames.length) {
      frames.forEach(function (fr) {
        var head = b.slice(fr.frame.data, fr.frame.data + 16);
        // The frame's flags: blending and disposal; the reserved bits zeroed.
        if (head[15] & ~3) { head[15] &= 3; drop(f, "ANMF flags", false); }
        var start = out.length;
        out.push(null, head);
        addImage(fr.img);
        var body = concat(out.slice(start + 1));
        out.splice(start, out.length - start, text("ANMF"), le32b(body.length), body);
        f.frames++;
      });
    } else addImage(still);
    if (!f.frames) f.frames = 1;
    var whole = concat(out);
    whole.set(le32b(whole.length - 8), 4);
    return whole;
  }

  // GIF: the screen, colour tables and frames; the graphic controls and the
  // looping extension (NETSCAPE2.0 / ANIMEXTS1.0) rebuilt in their standard
  // form. Comments, plain text and every other extension go.
  function stripGif(b, f) {
    if (b.length < 13) throw new StripError("This GIF ends early.");
    f.width = le16(b, 6); f.height = le16(b, 8);
    var flags = b[10], i = 13 + (flags & 0x80 ? 3 * (1 << ((flags & 7) + 1)) : 0);
    if (i > b.length) throw new StripError("This GIF ends early.");
    var out = [b.subarray(0, i)];
    function subBlocks(j) {
      for (;;) {
        if (j >= b.length) throw new StripError("This GIF ends early.");
        var n = b[j++];
        if (!n) return j;
        j += n;
      }
    }
    for (;;) {
      if (i >= b.length) throw new StripError("This GIF ends early.");
      var t = b[i];
      if (t === 0x3B) {
        if (!f.frames) throw new StripError("This GIF has no picture in it.");
        out.push(bytes(0x3B));
        if (nonZero(b, i + 1)) drop(f, "data after the picture");
        return concat(out);
      }
      if (t === 0x2C) {
        if (i + 10 > b.length) throw new StripError("This GIF ends early.");
        var p = b[i + 9], code = i + 10 + (p & 0x80 ? 3 * (1 << ((p & 7) + 1)) : 0);
        if (code >= b.length) throw new StripError("This GIF ends early.");
        var end = subBlocks(code + 1);
        out.push(b.subarray(i, end));
        pixels(f, code, end);
        f.frames++;
        i = end;
      } else if (t === 0x21) {
        if (i + 2 > b.length) throw new StripError("This GIF ends early.");
        var label = b[i + 1], stop = subBlocks(i + 2);
        if (label === 0xF9) {
          if (b[i + 2] === 4 && i + 8 <= stop) {
            out.push(bytes(0x21, 0xF9, 4, b[i + 3], b[i + 4], b[i + 5], b[i + 6], 0));
            if (stop !== i + 8) drop(f, "GIF extension data");
          } else drop(f, "GIF graphic control");
        } else if (label === 0xFF) {
          var id = b[i + 2] === 11 ? ascii(b, i + 3, 11) : "", loop = i + 14;
          if ((id === "NETSCAPE2.0" || id === "ANIMEXTS1.0") && loop + 5 <= stop && b[loop] === 3 && b[loop + 1] === 1) {
            out.push(bytes(0x21, 0xFF, 11), b.subarray(i + 3, i + 14), bytes(3, 1, b[loop + 2], b[loop + 3], 0));
            if (stop !== loop + 5) drop(f, "GIF extension data");
          } else drop(f, "GIF application extension");
        } else drop(f, label === 0xFE ? "GIF comment" : label === 0x01 ? "GIF text" : "GIF extension");
        i = stop;
      } else throw damaged("GIF");
    }
  }

  function stripAny(fmt, b, f) {
    try {
      if (fmt === "PNG") return stripPng(b, f);
      return Promise.resolve(fmt === "JPEG" ? stripJpeg(b, f) : fmt === "WebP" ? stripWebp(b, f) : stripGif(b, f));
    } catch (e) { return Promise.reject(e); }
  }
  // Signatures of metadata blocks: the long ones may be nowhere in a cleaned file,
  // the short ones nowhere outside the image data (where they could be chance).
  var SIGNATURES = ["Exif\0\0", "<?xpacket", "<x:xmpmeta", "http://ns.adobe.com/xap", "Photoshop 3.0"].map(text);
  var SHORT_SIGNATURES = ["MM\0*", "II*\0", "8BIM", "jumb", "c2pa", "ftyp"].map(text);
  /** What's left in a stripped file that shouldn't be: an empty list when it's clean. */
  function leftovers(b) {
    var f = finding();
    return stripAny(pictureFormat(b), b, f).then(function (again) {
      var left = f.dropped.slice();
      if (!same(again, b)) left.push("changed by a second pass");
      SIGNATURES.forEach(function (s) { if (indexOf(b, s, 0, b.length) >= 0) left.push("signature"); });
      var from = 0;
      function gap(to) { SHORT_SIGNATURES.forEach(function (s) { if (indexOf(b, s, from, to) >= 0) left.push("short signature"); }); }
      f.pixels.sort(function (x, y) { return x[0] - y[0]; }).forEach(function (r) { if (r[0] > from) gap(r[0]); from = Math.max(from, r[1]); });
      if (from < b.length) gap(b.length);
      return left;
    });
  }
  /**
   * Strips [bytes] (a Uint8Array) and checks the result: a promise of
   * { bytes, format, width, height, removed: {location, camera, other}, orientation }.
   */
  function stripMetadata(bytes) {
    var fmt = pictureFormat(bytes);
    if (!fmt) return Promise.reject(new StripError("Only JPEG, PNG, WebP and GIF pictures can be uploaded."));
    var f = finding();
    return stripAny(fmt, bytes, f).then(function (out) {
      if (f.width <= 0 || f.height <= 0) throw new StripError("This picture has no size.");
      return leftovers(out).then(function (left) {
        if (left.length) throw new StripError("Some hidden details couldn't be removed, so this picture won't be uploaded.");
        return { bytes: out, format: fmt, width: f.width, height: f.height, orientation: f.orientation, removed: { location: f.location, camera: f.camera, other: f.other } };
      });
    }, function (e) {
      if (e instanceof StripError) throw e;
      var d = damaged(fmt);
      d.cause = e;
      throw d;
    });
  }
  // ---- end of metadata stripping

  // ---- Video cleaning
  // A video to upload keeps its picture and sound and loses what else it says
  // about where, when and on what it was made. Nothing is encoded again: each
  // block that holds such details is blanked where it is (its bytes zeroed and
  // the block marked as padding, the same size), so everything after it stays
  // in place and the video plays as before.
  // MP4: every udta, meta and uuid box (location as ©xyz or Apple's ISO6709
  // key, make and model, dates, XMP), and the creation and modification times
  // in mvhd, tkhd and mdhd. A track other than picture, sound or subtitles
  // (GoPro's GPS track, a timecode) can't be blanked without breaking the
  // file, so such a video is refused. QuickTime (.mov) isn't taken.
  // WebM: Tags, Attachments and Chapters, the segment's Title and DateUTC,
  // track names, the SeekHead entries that pointed at them, and a CRC-32 over
  // anything changed. The muxer's and writer's names stay.
  // A second pass must find nothing left, or the video isn't uploaded.
  // Accepted risk: anything inside the picture or sound data itself stays.
  var VIDEO_FORMATS = { WebM: { mime: "video/webm", ext: "webm" }, MP4: { mime: "video/mp4", ext: "mp4" } };
  function videoFormat(b) {
    if (b.length >= 4 && b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3) return "WebM";
    if (b.length >= 12 && ascii(b, 4, 4) === "ftyp") return ascii(b, 8, 4) === "qt  " ? "MOV" : "MP4";
    return null;
  }
  function videoFinding() { return { location: false, camera: false, other: false, changed: 0, refused: null, sound: false, picture: false }; }
  function hasText(b, from, to, text) {
    var t = []; for (var k = 0; k < text.length; k++) t.push(text.charCodeAt(k) & 255);
    return indexOf(b, t, from, to) >= 0;
  }
  /** What a blanked block in [from, to) held, roughly. */
  function noteHeld(b, from, to, f) {
    if (to <= from) return;
    var any = false;
    for (var k = from; k < to; k++) if (b[k]) { any = true; break; }
    if (!any) return;
    if (hasText(b, from, to, "\xA9xyz") || hasText(b, from, to, "ISO6709") || hasText(b, from, to, "loci") || hasText(b, from, to, "LOCATION") || hasText(b, from, to, "location")) f.location = true;
    else if (hasText(b, from, to, "\xA9mak") || hasText(b, from, to, "\xA9mod") || hasText(b, from, to, ".make") || hasText(b, from, to, ".model")) f.camera = true;
    else f.other = true;
  }
  function zero(b, from, to) { for (var k = from; k < to; k++) b[k] = 0; }

  var MP4_INTO = { moov: 1, trak: 1, mdia: 1, minf: 1, edts: 1, dinf: 1, stbl: 1, mvex: 1, moof: 1, traf: 1 };
  var MP4_BLANK = { udta: 1, meta: 1, uuid: 1, XMP_: 1 };
  var MP4_TIMES = { mvhd: 1, tkhd: 1, mdhd: 1 };
  var MP4_TRACKS = { vide: 1, soun: 1, subt: 1, sbtl: 1, text: 1 };
  /** Walks the boxes in [from, to) of [parent]; [blank] false only looks (the second pass). */
  function mp4Walk(b, from, to, f, blank, parent) {
    var i = from;
    while (i < to) {
      if (to - i < 8) throw damaged("video");
      var size = u32(b, i), type = ascii(b, i + 4, 4), head = 8;
      if (size === 1) {
        if (to - i < 16 || u32(b, i + 8) > 0x1FFFFF) throw damaged("video");
        size = u32(b, i + 8) * 4294967296 + u32(b, i + 12); head = 16;
      } else if (size === 0) size = to - i;
      if (size < head || i + size > to) throw damaged("video");
      var end = i + size;
      if (MP4_BLANK[type]) {
        noteHeld(b, i + head, end, f);
        f.changed++;
        if (blank) { b[i + 4] = 0x66; b[i + 5] = 0x72; b[i + 6] = 0x65; b[i + 7] = 0x65; zero(b, i + head, end); }
      } else if (MP4_TIMES[type]) {
        if (size < head + 4) throw damaged("video");
        var at = i + head + 4, n = b[i + head] === 1 ? 16 : 8;
        if (at + n > end) throw damaged("video");
        for (var k = at; k < at + n; k++) if (b[k]) { f.other = true; f.changed++; if (blank) zero(b, at, at + n); break; }
      } else if (type === "hdlr" && parent === "mdia") {
        if (size < head + 12) throw damaged("video");
        if (ascii(b, i + head + 8, 4) === "soun") f.sound = true;
        if (ascii(b, i + head + 8, 4) === "vide") f.picture = true;
        if (!MP4_TRACKS[ascii(b, i + head + 8, 4)]) f.refused = "This video has a data track (" + ascii(b, i + head + 8, 4).replace(/[^\x20-\x7e]/g, "?") + ") that can't be removed, so it won't be uploaded.";
      } else if (MP4_INTO[type]) mp4Walk(b, i + head, end, f, blank, type);
      i = end;
    }
  }

  // EBML: an element's ID keeps its length marker; its size doesn't, and all ones is "unknown".
  function ebmlNum(b, i, isId) {
    if (i >= b.length) throw damaged("video");
    var first = b[i], len = 1, mask = 0x80;
    while (len <= 8 && !(first & mask)) { len++; mask >>= 1; }
    if (len > 8 || i + len > b.length) throw damaged("video");
    var v = isId ? first : first & (mask - 1), ones = (first & (mask - 1)) === mask - 1;
    for (var k = 1; k < len; k++) { v = v * 256 + b[i + k]; if (b[i + k] !== 255) ones = false; }
    return { v: v, len: len, unknown: !isId && ones };
  }
  /** The element at [i]: { id, start, data, end }, or with unknown: true when its size isn't given. */
  function ebmlAt(b, i, to) {
    var id = ebmlNum(b, i, true), size = ebmlNum(b, i + id.len, false);
    var data = i + id.len + size.len;
    if (data > to) throw damaged("video");
    if (size.unknown) return { id: id.v, start: i, data: data, end: to, unknown: true };
    if (data + size.v > to) throw damaged("video");
    return { id: id.v, start: i, data: data, end: data + size.v };
  }
  /** Turns the element in [start, end) into a Void element of the same size, its bytes zeroed. */
  function ebmlVoid(b, start, end) {
    var total = end - start;
    if (total < 2) throw damaged("video");
    var m = Math.min(8, total - 1), rest = total - 1 - m;
    b[start] = 0xEC;
    for (var k = m - 1; k >= 0; k--) { b[start + 1 + k] = rest % 256; rest = Math.floor(rest / 256); }
    b[start + 1] |= 1 << (8 - m);
    zero(b, start + 1 + m, end);
  }
  var EBML = { header: 0x1A45DFA3, docType: 0x4282, segment: 0x18538067, seekHead: 0x114D9B74, seek: 0x4DBB, seekId: 0x53AB,
    info: 0x1549A966, title: 0x7BA9, dateUtc: 0x4461, tracks: 0x1654AE6B, trackEntry: 0xAE, trackName: 0x536E, trackType: 0x83,
    tags: 0x1254C367, attachments: 0x1941A469, chapters: 0x1043A770, cluster: 0x1F43B675, crc: 0xBF };
  var WEBM_GONE = [EBML.tags, EBML.attachments, EBML.chapters];
  var CLUSTER_PARTS = [0xE7, 0xA3, 0xA0, 0xA7, 0xAB, 0x5854, 0xAF, 0xBF, 0xEC];
  /** Voids the children of [parent] whose IDs are in [ids] (and its CRC-32 if anything changed). */
  function ebmlBlankChildren(b, parent, ids, f, blank, inner) {
    var i = parent.data, crc = null, changed = false;
    while (i < parent.end) {
      var c = ebmlAt(b, i, parent.end);
      if (c.unknown) throw damaged("video");
      if (c.id === EBML.crc) crc = c;
      else if (ids.indexOf(c.id) >= 0) { noteHeld(b, c.data, c.end, f); f.changed++; changed = true; if (blank) ebmlVoid(b, c.start, c.end); }
      else if (inner && inner(c)) changed = true;
      i = c.end;
    }
    if (changed && crc && blank) ebmlVoid(b, crc.start, crc.end);
    return changed;
  }
  function webmWalk(b, f, blank) {
    var head = ebmlAt(b, 0, b.length);
    if (head.id !== EBML.header || head.unknown) throw damaged("video");
    var doc = null;
    for (var i = head.data; i < head.end;) {
      var c = ebmlAt(b, i, head.end);
      if (c.id === EBML.docType) doc = ascii(b, c.data, c.end - c.data).replace(/\0+$/, "");
      i = c.end;
    }
    if (doc !== "webm") { f.refused = "Only WebM and MP4 videos can be uploaded."; return; }
    var seg = ebmlAt(b, head.end, b.length);
    if (seg.id !== EBML.segment) throw damaged("video");
    i = seg.data;
    while (i < seg.end) {
      c = ebmlAt(b, i, seg.end);
      if (c.unknown) {
        if (c.id !== EBML.cluster) throw damaged("video");
        // A cluster of unknown size (as a browser's recording writes) ends where something else starts.
        var j = c.data;
        while (j < seg.end) {
          var part = ebmlAt(b, j, seg.end);
          if (CLUSTER_PARTS.indexOf(part.id) < 0) break;
          if (part.unknown) throw damaged("video");
          j = part.end;
        }
        i = j;
        continue;
      }
      if (WEBM_GONE.indexOf(c.id) >= 0) { noteHeld(b, c.data, c.end, f); f.changed++; if (blank) ebmlVoid(b, c.start, c.end); }
      else if (c.id === EBML.info) ebmlBlankChildren(b, c, [EBML.title, EBML.dateUtc], f, blank);
      else if (c.id === EBML.tracks) ebmlBlankChildren(b, c, [], f, blank, function (t) {
        if (t.id !== EBML.trackEntry) return false;
        for (var k = t.data; k < t.end;) {
          var e = ebmlAt(b, k, t.end);
          if (e.id === EBML.trackType && e.end - e.data === 1 && b[e.data] === 2) f.sound = true;
          k = e.end;
        }
        return ebmlBlankChildren(b, t, [EBML.trackName], f, blank);
      });
      else if (c.id === EBML.seekHead) ebmlBlankChildren(b, c, [], f, blank, function (s) {
        if (s.id !== EBML.seek) return false;
        for (var k = s.data; k < s.end;) {
          var e = ebmlAt(b, k, s.end);
          if (e.id === EBML.seekId && e.end - e.data <= 4) {
            var target = 0;
            for (var q = e.data; q < e.end; q++) target = target * 256 + b[q];
            if (WEBM_GONE.indexOf(target) >= 0) { f.changed++; if (blank) ebmlVoid(b, s.start, s.end); return true; }
          }
          k = e.end;
        }
        return false;
      });
      i = c.end;
    }
  }
  /** A promise of { bytes, format, video: true, sound, removed }, cleaned and checked, from the file's [bytes] (changed in place). */
  function cleanVideo(bytes) {
    return new Promise(function (resolve) {
      var fmt = videoFormat(bytes);
      if (fmt !== "WebM" && fmt !== "MP4") throw new StripError("Only WebM and MP4 videos can be uploaded.");
      var walk = fmt === "MP4" ? function (f, blank) { mp4Walk(bytes, 0, bytes.length, f, blank); } : function (f, blank) { webmWalk(bytes, f, blank); };
      var f = videoFinding();
      try { walk(f, true); } catch (e) { if (e instanceof StripError) throw e; throw damaged("video"); }
      if (f.refused) throw new StripError(f.refused);
      var again = videoFinding();
      walk(again, false);
      if (again.changed) throw new StripError("Some hidden details couldn't be removed, so this video won't be uploaded.");
      // An MP4 with sound and no picture is an M4A, whatever it was called.
      if (fmt === "MP4" && f.sound && !f.picture) { resolve({ bytes: bytes, format: "M4A", audio: true, removed: { location: f.location, camera: f.camera, other: f.other } }); return; }
      resolve({ bytes: bytes, format: fmt, video: true, sound: f.sound, removed: { location: f.location, camera: f.camera, other: f.other } });
    });
  }
  // ---- end of video cleaning

  // ---- Audio cleaning
  // A sound file to upload keeps its sound and loses its tags (title, artist, dates, cover
  // picture, a recorder's notes). Nothing is encoded again; the file is put together anew from
  // the parts that play it, by an allow-list:
  // MP3: its frames, nothing around them (ID3, APE and Lyrics tags; the encoder's own first
  // frame stays). WAV: the chunks fmt, fact and data. FLAC: STREAMINFO and SEEKTABLE, then the
  // sound. Ogg (Vorbis, Opus): the comment header is written empty and the pages numbered and
  // summed again. M4A goes through the MP4 cleaning above.
  // Cleaned again, the result must come out the same, or it isn't uploaded.
  function audioFormat(b) {
    if (ascii(b, 0, 3) === "ID3" || mp3Frame(b, 0)) return "MP3";
    if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WAVE") return "WAV";
    if (ascii(b, 0, 4) === "fLaC") return "FLAC";
    if (ascii(b, 0, 4) === "OggS") return "OGG";
    return null;
  }
  var MP3_RATES = { 3: [32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], 2: [8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160] };
  /** The length of the MPEG layer III frame whose header is at [i]; 0 for none. */
  function mp3Frame(b, i) {
    if (i + 4 > b.length || b[i] !== 0xFF || (b[i + 1] & 0xE0) !== 0xE0) return 0;
    var version = b[i + 1] >> 3 & 3, rate = b[i + 2] >> 4, hz = b[i + 2] >> 2 & 3;
    if (version === 1 || (b[i + 1] >> 1 & 3) !== 1 || rate === 0 || rate === 15 || hz === 3) return 0;
    var freq = [44100, 48000, 32000][hz] >> (version === 3 ? 0 : version === 2 ? 1 : 2);
    return Math.floor((version === 3 ? 144000 : 72000) * MP3_RATES[version === 3 ? 3 : 2][rate - 1] / freq) + (b[i + 2] >> 1 & 1);
  }
  function stripMp3(b, f) {
    var out = [], i = 0, inStep = false, frames = 0;
    while (i < b.length) {
      if (i + 10 <= b.length && ascii(b, i, 3) === "ID3" && b[i + 3] < 0xFF && !((b[i + 6] | b[i + 7] | b[i + 8] | b[i + 9]) & 0x80)) {
        i += 10 + (b[i + 6] << 21 | b[i + 7] << 14 | b[i + 8] << 7 | b[i + 9]) + (b[i + 5] & 0x10 ? 10 : 0);
        f.other = true; inStep = false;
        continue;
      }
      var n = mp3Frame(b, i);
      // One frame may be chance (inside a cover picture): it counts after another, or with another after it.
      if (n && i + n <= b.length && (inStep || mp3Frame(b, i + n))) { out.push(b.subarray(i, i + n)); frames++; i += n; inStep = true; continue; }
      if (b[i]) f.other = true;
      inStep = false;
      i++;
    }
    if (frames < 2) throw damaged("sound file");
    return concat(out);
  }
  function stripWav(b, f) {
    var end = Math.min(b.length, 8 + le32(b, 4)), out = [], has = {};
    riffChunks(b, 12, end).forEach(function (c) {
      if (["fmt ", "fact", "data"].indexOf(c.type) < 0 || has[c.type]) { f.other = true; return; }
      has[c.type] = true;
      out.push(riffChunk(c.type, b.subarray(c.data, c.data + c.size)));
    });
    if (!has["fmt "] || !has.data) throw damaged("sound file");
    if (nonZero(b, end)) f.other = true;
    var body = concat(out);
    return concat([text("RIFF"), le32b(body.length + 4), text("WAVE"), body]);
  }
  function stripFlac(b, f) {
    var i = 4, kept = [], last = false;
    while (!last) {
      if (i + 4 > b.length) throw damaged("sound file");
      var type = b[i] & 0x7F, size = b[i + 1] << 16 | b[i + 2] << 8 | b[i + 3], end = i + 4 + size;
      last = !!(b[i] & 0x80);
      if (end > b.length || (!kept.length && type !== 0)) throw damaged("sound file");
      if (type === 0 || type === 3) kept.push([type, b.subarray(i + 1, end)]);
      else if (nonZero(b.subarray(i + 4, end), 0)) f.other = true;
      i = end;
    }
    var stop = b.length;
    if (stop - i >= 128 && ascii(b, stop - 128, 3) === "TAG") { stop -= 128; f.other = true; }
    if (stop - i < 2 || b[i] !== 0xFF || (b[i + 1] & 0xFC) !== 0xF8) throw damaged("sound file");
    return concat([text("fLaC")].concat(kept.reduce(function (all, k, n) { return all.concat([bytes(k[0] | (n === kept.length - 1 ? 0x80 : 0)), k[1]]); }, []), [b.subarray(i, stop)]));
  }
  var OGG_CRC = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) { var c = n << 24; for (var k = 0; k < 8; k++) c = c & 0x80000000 ? c << 1 ^ 0x04C11DB7 : c << 1; t[n] = c >>> 0; }
    return t;
  })();
  /** [page] with its number set and its sum worked out again. */
  function oggPage(page, number) {
    var p = page.slice();
    p.set(le32b(number), 18);
    p.set([0, 0, 0, 0], 22);
    var c = 0;
    for (var i = 0; i < p.length; i++) c = (c << 8 ^ OGG_CRC[(c >>> 24 ^ p[i]) & 255]) >>> 0;
    p.set(le32b(c), 22);
    return p;
  }
  function stripOgg(b, f) {
    var pages = [], i = 0;
    while (i < b.length) {
      if (i + 27 > b.length || ascii(b, i, 4) !== "OggS" || b[i + 4] !== 0) { if (nonZero(b, i)) { if (!pages.length) throw damaged("sound file"); f.other = true; } break; }
      var segments = b[i + 26], data = i + 27 + segments, size = 0;
      if (data > b.length) throw damaged("sound file");
      for (var k = 0; k < segments; k++) size += b[i + 27 + k];
      if (data + size > b.length) throw damaged("sound file");
      pages.push({ all: b.subarray(i, data + size), lacing: b.subarray(i + 27, data), data: data, serial: le32(b, i + 14), first: !!(b[i + 5] & 2) });
      i = data + size;
    }
    if (pages.some(function (p, n) { return p.serial !== pages[0].serial || p.first !== (n === 0); })) throw new StripError("Only Ogg files with one sound in them can be uploaded.");
    var opus = ascii(b, pages[0].data, 8) === "OpusHead", vorbis = ascii(b, pages[0].data, 7) === "\x01vorbis";
    if (!opus && !vorbis) throw new StripError("Only Ogg files with Vorbis or Opus sound can be uploaded.");
    // The header packets after the first page: the comments, and Vorbis's setup. The sound starts on a page of its own.
    var want = opus ? 1 : 2, packets = [], part = [], n = 1;
    for (; n < pages.length && packets.length < want; n++) {
      var at = pages[n].data;
      Array.prototype.forEach.call(pages[n].lacing, function (l) {
        if (packets.length === want) throw damaged("sound file");
        part.push(b.subarray(at, at + l));
        at += l;
        if (l < 255) { packets.push(concat(part)); part = []; }
      });
    }
    var empty = opus ? concat([text("OpusTags"), new Uint8Array(8)]) : concat([text("\x03vorbis"), new Uint8Array(8), bytes(1)]);
    if (packets.length < want || !startsWith(packets[0], 0, packets[0].length, opus ? "OpusTags" : "\x03vorbis") || (vorbis && !startsWith(packets[1], 0, packets[1].length, "\x05vorbis"))) throw damaged("sound file");
    if (!same(packets[0], empty)) f.other = true;
    packets[0] = empty;
    // Those packets on pages of their own again, at most 255 pieces of 255 bytes on each.
    var lacing = [], body = concat(packets), sent = 0, made = [pages[0].all];
    packets.forEach(function (p) { for (var left = p.length; left >= 255; left -= 255) lacing.push(255); lacing.push(p.length % 255); });
    for (var q = 0; q < lacing.length; q += 255) {
      var here = lacing.slice(q, q + 255), len = here.reduce(function (a, x) { return a + x; }, 0), goesOn = q > 0 && lacing[q - 1] === 255;
      // No packet ends on the page: its time is "none" (all ones), else 0 as headers have.
      var ends = here.some(function (x) { return x < 255; }), time = ends ? new Uint8Array(8) : new Uint8Array(8).fill(255);
      made.push(concat([text("OggS"), bytes(0, goesOn ? 1 : 0), time, le32b(pages[0].serial), new Uint8Array(8), bytes(here.length), Uint8Array.from(here), body.subarray(sent, sent + len)]));
      sent += len;
    }
    return concat(made.concat(pages.slice(n).map(function (p) { return p.all; })).map(oggPage));
  }
  /** A promise of { bytes, format, audio: true, removed }, cleaned and checked, from the file's [b]. */
  function cleanAudio(b) {
    return new Promise(function (resolve) {
      var fmt = audioFormat(b), strip = { MP3: stripMp3, WAV: stripWav, FLAC: stripFlac, OGG: stripOgg }[fmt];
      if (!strip) throw new StripError("Only MP3, M4A, Ogg, Opus, WAV and FLAC sound files can be uploaded.");
      var f = { other: false }, again = { other: false }, out;
      try {
        out = strip(b, f);
        if (!same(strip(out, again), out) || again.other) throw new StripError("Some hidden details couldn't be removed, so this sound file won't be uploaded.");
      } catch (e) { if (e instanceof StripError && !/WebP/.test(e.message)) throw e; throw damaged("sound file"); }
      resolve({ bytes: out, format: fmt, audio: true, removed: { location: false, camera: false, other: f.other } });
    });
  }
  // ---- end of audio cleaning

  // ---- Text files
  var TEXT_MAX = 5 * 1024 * 1024;
  /** The kind of text file this is, by its name or type: "TXT", "CSV" or "MD"; null for none. */
  function textFormat(name, type) {
    var ext = (/\.(\w+)$/.exec(String(name || "").toLowerCase()) || [])[1];
    if (ext === "csv" || type === "text/csv") return "CSV";
    if (ext === "md" || type === "text/markdown") return "MD";
    return ext === "txt" || ext === "log" || (type === "text/plain" && !ext) ? "TXT" : null;
  }
  /** { bytes, format, text, removed }: the file's text as it is, or a StripError when it isn't text (UTF-8). */
  function readText(b, format) {
    var said;
    try { said = new TextDecoder("utf-8", { fatal: true }).decode(b); } catch (e) { said = null; }
    if (said == null || said.indexOf("\0") >= 0) throw new StripError("That isn't plain text (UTF-8), so it can't be uploaded.");
    if (!said.trim()) throw new StripError("That file is empty.");
    return { bytes: new TextEncoder().encode(said), format: format, text: said, removed: { location: false, camera: false, other: false } };
  }
  /** [pic]'s text for a host that shows Markdown: Markdown as it is, anything else in a code block, which keeps it exactly as written. */
  function asMarkdown(pic) {
    if (pic.format === "MD") return pic.text;
    var fence = "```";
    while (pic.text.indexOf(fence) >= 0) fence += "`";
    return fence + "\n" + pic.text.replace(/\r\n?/g, "\n").replace(/\n$/, "") + "\n" + fence;
  }
  // ---- end of Text files

  // ---- Video editing
  // The upload dialog can cut a video to a part and take its sound out, with
  // Mediabunny (MPL-2.0, Vanilagy and contributors), loaded unchanged from
  // jsDelivr the first time a video is edited on a page and pinned by SHA-256.
  // destiny.gg's CSP allows workers from blob: URLs, so it runs in one made
  // for the dialog and ended with it. A cut copies the video without encoding
  // it again, so the part starts at a key frame, the one before the chosen
  // start or the one after, and ends exactly; or, picked in the dialog (and
  // the default for a part up to EXACT_CUT_AUTO seconds), the picture is
  // encoded again so it starts exactly where chosen. Taking the sound out drops its track entirely, so
  // none of it is left in the file. The result is cleaned again like any video.
  var MEDIABUNNY = ["https://cdn.jsdelivr.net/npm/mediabunny@1.66.0/dist/bundles/mediabunny.min.cjs", "515308bfb924787acc9247f3f9da759ec78cce93b67a5037ed08f9ae46849ea1"];
  // The largest video the dialog takes: bigger than an upload may be, so a long one can be cut down to fit.
  var VIDEO_EDIT_MAX = 300 * 1024 * 1024;
  // A part this long or shorter (seconds) is cut exactly, by converting, unless picked otherwise.
  var EXACT_CUT_AUTO = 60;
  var mediabunnyCode = null; // the checked bundle, once per page
  /** In the worker, with Mediabunny loaded: answers "probe" and "edit". */
  function videoWorker() {
    var M = Mediabunny;
    function open(file) { return new M.Input({ source: new M.BlobSource(file), formats: M.ALL_FORMATS }); }
    function probe(m) {
      var input = open(m.file);
      return input.getPrimaryVideoTrack().then(function (v) {
        if (!v) throw new Error("it has no picture");
        var sink = new M.EncodedPacketSink(v), keys = [];
        function more(p) {
          if (!p || keys.length >= 20000) return;
          keys.push(p.timestamp);
          return sink.getNextKeyPacket(p, { metadataOnly: true }).then(more);
        }
        return sink.getFirstPacket({ metadataOnly: true }).then(function (p) {
          return p && p.type !== "key" ? sink.getNextKeyPacket(p, { metadataOnly: true }) : p;
        }).then(more).then(function () {
          return Promise.all([input.computeDuration(), input.getAudioTracks()]);
        }).then(function (r) { return { duration: r[0], keys: keys, sound: r[1].length > 0 }; });
      });
    }
    function edit(m, progress) {
      var input = open(m.file);
      var output = new M.Output({ format: m.format === "MP4" ? new M.Mp4OutputFormat({ fastStart: "in-memory" }) : new M.WebMOutputFormat(), target: new M.BufferTarget() });
      if (m.exact) return convert(m, input, output, progress);
      return M.Conversion.init({
        input: input, output: output, tracks: "primary",
        trim: { start: m.start, end: m.end },
        audio: { discard: !!m.mute },
        copy: { mode: "forced", boundaryPolicy: "shrink", shiftTolerance: Infinity },
      }).then(function (c) {
        if (!c.isValid || c.discardedTracks.some(function (d) { return d.track.isVideoTrack() || !m.mute; })) throw new Error("it can't be cut without encoding it again");
        return c.execute().then(function () { return { bytes: output.target.buffer }; });
      });
    }
    // An exact cut: the picture is encoded again (in the same container, with the first codec this
    // browser can encode for it), so the part can start on any frame. The sound is copied when it can be.
    function convert(m, input, output, progress) {
      return input.getPrimaryVideoTrack().then(function (v) {
        if (!v) throw new Error("it has no picture");
        var codecs = m.format === "MP4" ? ["avc", "vp9", "av1"] : ["vp9", "vp8", "av1"];
        return M.getFirstEncodableVideoCodec(codecs, { width: v.displayWidth, height: v.displayHeight, quality: M.QUALITY_HIGH });
      }).then(function (codec) {
        if (!codec) throw new Error("this browser can't encode video, so it can only be cut at a key frame");
        return M.Conversion.init({
          input: input, output: output, tracks: "primary",
          trim: { start: m.start, end: m.end },
          video: { codec: codec, quality: M.QUALITY_HIGH, forceTranscode: true },
          audio: { discard: !!m.mute },
        });
      }).then(function (c) {
        var lost = c.discardedTracks.filter(function (d) { return d.track.isVideoTrack() || !m.mute; });
        if (!c.isValid || lost.length) {
          throw new Error(lost.some(function (d) { return !d.track.isVideoTrack(); }) ? "its sound can't be kept when converting in this browser; take the sound out or start at a key frame" : "this browser can't convert it");
        }
        c.onProgress = function (p) { progress(p); };
        return c.execute().then(function () { return { bytes: output.target.buffer }; });
      });
    }
    self.onmessage = function (e) {
      var m = e.data;
      var progress = function (p) { self.postMessage({ id: m.id, progress: p }); };
      (m.op === "probe" ? probe(m) : edit(m, progress)).then(function (r) {
        r.id = m.id;
        self.postMessage(r, r.bytes ? [r.bytes] : []);
      }, function (err) { self.postMessage({ id: m.id, error: String((err && err.message) || err) }); });
    };
  }
  /** A worker running Mediabunny: { ask(message), end() }; ask answers with a promise. */
  function videoEditor() {
    if (!mediabunnyCode) mediabunnyCode = ccFetchChecked(MEDIABUNNY).catch(function (e) { mediabunnyCode = null; throw e; });
    return mediabunnyCode.then(function (code) {
      var url = URL.createObjectURL(new Blob([code, "\n;(" + videoWorker.toString() + ")();\n"], { type: "text/javascript" }));
      var worker;
      try { worker = new Worker(url); } catch (e) { URL.revokeObjectURL(url); throw new Error("the video tools couldn't start in this browser"); }
      var waiting = {}, next = 1, broken = null;
      function failAll(err) { broken = err; Object.keys(waiting).forEach(function (k) { waiting[k].reject(err); delete waiting[k]; }); }
      worker.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); failAll(new Error("the video tools stopped" + (e && e.message ? ": " + e.message : ""))); };
      worker.onmessage = function (e) {
        var r = e.data || {}, w = waiting[r.id];
        if (!w) return;
        if (typeof r.progress === "number") { if (w.progress) w.progress(r.progress); return; }
        delete waiting[r.id];
        r.error ? w.reject(new Error(r.error)) : w.resolve(r);
      };
      return {
        ask: function (m, progress) {
          if (broken) return Promise.reject(broken);
          return new Promise(function (resolve, reject) { m.id = next++; waiting[m.id] = { resolve: resolve, reject: reject, progress: progress }; worker.postMessage(m); });
        },
        end: function () { worker.terminate(); URL.revokeObjectURL(url); failAll(new Error("closed")); },
      };
    });
  }
  /**
   * Where a copied part starts: with [early], the last key frame at or before [start] (seconds), so
   * nothing chosen is left out; otherwise the first at or after it, or null if there's none before [end].
   */
  function cutStart(keys, start, end, early) {
    if (early) {
      var before = null;
      for (var j = 0; j < keys.length && keys[j] <= start + 0.001; j++) before = keys[j];
      if (before !== null) return before;
    }
    for (var k = 0; k < keys.length; k++) if (keys[k] >= start - 0.001) return keys[k] < end ? keys[k] : null;
    return null;
  }
  function clock(t) {
    t = Math.max(0, t);
    var m = Math.floor(t / 60), sec = t - m * 60;
    return m + ":" + (sec < 10 ? "0" : "") + sec.toFixed(1);
  }
  // ---- end of video editing

  // ---- Uploading a pasted picture ----------------------------------------------------
  // Off until turned on. With it on, pasting a picture into chat's message box asks
  // first: the picture, what was removed from it, where it goes and for how long.
  // Uploaded, its link goes into the box at the cursor; nothing is sent until you
  // press Enter. Hosts that take uploads without an account; chat previews catbox.moe's
  // links for everyone, the others' only for whoever has "Preview images from any site" on.
  // The most Glorp itself uploads, for memory (the file is held whole while it is cleaned); each
  // host's own limit (maxBytes) applies under it.
  var UPLOAD_MAX = 300 * 1024 * 1024;
  // ControlC answers the userscript with 403 "Use the ControlC website to access this
  // feature": it's shown but can't be picked until its owner lets Glorp in.
  var CONTROLC_OPEN = false;
  var CONTROLC_CLOSED = "ControlC doesn't allow Glorp yet.";
  function uploadsOn() { return get("uploads", false) === true; }
  // ---- Upload hosts
  // Where uploads go, from Glorp's host file (pages/upload-hosts.json, shared with the app
  // and DGG DVR; the copy below is checked against it by upload-hosts.test.cjs). A host with
  // flow "form" takes a plain form upload, all of it described by the file (endpoint,
  // fields, fileField, expiryField, headers, answer, linkHosts); "put" takes the file as the
  // raw body of a PUT to its endpoint (headers, expiryHeader); "controlc" is ControlC's own
  // code below; "gone" can't be picked any more and stays only so Recent uploads can name it.
  // Only hosts whose `for` lists "userscript" are offered here (uploadHosts); any others are
  // read by uploadHost only so the shared fixtures run. The default is the file's
  // defaults.userscript.
  // A host with a `delete` hands back a secret with each upload (img.fish's delete link,
  // put.icu's delete key): it's kept with that upload's row in Recent uploads (the script
  // manager's storage, this browser only), never synced, logged or put in a problem report,
  // and sent only to that host, by Delete there (deleteWithSecret).
  // A host with an `account` (catbox.moe) takes an optional key the person pastes in
  // (kept in state.local, this browser only, never synced or logged; the callers pass it in
  // as [key]): uploads then belong to their account, and they can be deleted from here.
  // When the upload dialog opens and the last look is over a day old, the published copy
  // (HOSTS_URL) is read once, without cookies, for hosts switched off since (off, offNote).
  // It can only switch off hosts listed here: never add one or change where uploads go.
  // What it said is kept in the script manager's storage (HOSTS_KEY), this browser only;
  // a failed read changes nothing.
  // ---- Upload host file: pages/upload-hosts.json as it is (upload-hosts.test.cjs --write copies it)
  var UPLOAD_HOST_FILE = {
    "format": 1,
    "about": "Where Glorp (app and userscript) and DGG DVR upload. The source of truth for all three: the app builds it in, the userscript and dgg-dvr carry copies checked against it. Published at https://strawwaffle.dev/glorp/upload-hosts.json, which clients read only to turn a built-in host off (off, offNote), never to add or change where uploads go. Plan: plans/upload-hosts/PLAN.md in the strawwaffle folder. `defaults` names each project's default host. Each host's `for` lists the projects that offer it (app, userscript, dvr). `flow`: `form` = multipart POST of `fields` plus the file in `fileField`; `put` = the file as the raw body of a PUT to `endpoint`, its expiry in the `expiryHeader` header; `controlc` and `gone` are special. `headers` are sent with the upload as they are. `answer`: `text` (the body is the link) or `json:<path>` (numbers index lists, files.0.url). `directPrefix` is put in front of the returned link's path. `delete`: how one upload is deleted later without an account: `from` reads a secret from the upload's answer (kept on the device with that upload, never synced); kind `url` = request that URL with `method`; kind `key` = request the upload's page link (read with `linkFrom`, else the link) with `method` and the secret in the `header` header; `urlHosts` limits where a kind `url` delete may go; kind `query` = request `url` with `method` and the secret in its `param` query parameter. kind `code` = request `url` plus the upload's page name with `method` and the secret in the `param` form field (the userscript only). `kinds`: picture, video, audio, text (the app and DGG DVR send pictures and videos). `textField`: the host takes text itself, in that form field, not a file. `statusFrom`: where the answer says how it went, for a host that answers 200 to everything (anything but 200 there is a failure). `linkHasExtension`: false when the host's links have no file extension; the uploader then adds the file's own (the host serves the file at either). `account` describes an optional key the person pastes in (kept on their device only) that ties uploads to their own account on the host. `keeps`: forever, expiry, account, or unknown (the host doesn't say).",
    "hosts": [
      {
        "id": "imgfish",
        "label": "img.fish",
        "longLabel": "img.fish",
        "terms": "https://img.fish/tos",
        "for": [
          "app",
          "userscript"
        ],
        "flow": "form",
        "endpoint": "https://img.fish/up",
        "fields": {},
        "fileField": "file",
        "headers": {
          "Accept": "application/json"
        },
        "answer": "json:link",
        "linkHosts": [
          "img.fish"
        ],
        "linkHasExtension": true,
        "maxBytes": 99614720,
        "kinds": [
          "picture",
          "video",
          "audio"
        ],
        "keeps": "unknown",
        "keepsNote": "img.fish doesn't say how long it keeps anonymous uploads.",
        "canDelete": "link",
        "delete": {
          "kind": "url",
          "from": "json:destroy",
          "method": "GET",
          "urlHosts": [
            "img.fish"
          ]
        },
        "chatPreviews": false,
        "cors": false,
        "off": false
      },
      {
        "id": "kappa",
        "label": "kappalol.com",
        "longLabel": "kappalol.com",
        "terms": "https://kappalol.com/terms",
        "for": [
          "app",
          "userscript",
          "dvr"
        ],
        "flow": "form",
        "endpoint": "https://kappalol.com/api/upload",
        "fields": {},
        "fileField": "file",
        "answer": "json:link",
        "linkHosts": [
          "kappalol.com",
          "kappa.gay",
          "kappa.soy",
          "failed.gay",
          "agraelus.gay"
        ],
        "linkHasExtension": false,
        "maxBytes": 104857600,
        "kinds": [
          "picture",
          "video"
        ],
        "keeps": "unknown",
        "keepsNote": "kappalol.com doesn't say how long it keeps uploads.",
        "canDelete": "link",
        "delete": {
          "kind": "query",
          "from": "json:key",
          "method": "GET",
          "url": "https://kappalol.com/api/delete",
          "param": "key"
        },
        "chatPreviews": false,
        "cors": true,
        "off": false
      },
      {
        "id": "puticu",
        "label": "put.icu",
        "longLabel": "put.icu (temporary)",
        "terms": "https://put.icu/",
        "for": [
          "app",
          "userscript"
        ],
        "flow": "put",
        "endpoint": "https://put.icu/upload/",
        "headers": {
          "Accept": "application/json",
          "Linx-Randomize": "yes"
        },
        "expiryHeader": "Linx-Expiry",
        "expiries": [
          {
            "code": "3600",
            "label": "1 hour",
            "hours": 1
          },
          {
            "code": "43200",
            "label": "12 hours",
            "hours": 12
          },
          {
            "code": "86400",
            "label": "1 day",
            "hours": 24
          }
        ],
        "defaultExpiry": "86400",
        "answer": "json:direct_url",
        "linkHosts": [
          "put.icu"
        ],
        "linkHasExtension": true,
        "maxBytes": 2147483648,
        "kinds": [
          "picture",
          "video",
          "audio",
          "text"
        ],
        "keeps": "expiry",
        "canDelete": "link",
        "delete": {
          "kind": "key",
          "from": "json:delete_key",
          "method": "DELETE",
          "header": "Linx-Delete-Key",
          "linkFrom": "json:url"
        },
        "chatPreviews": false,
        "cors": false,
        "off": false
      },
      {
        "id": "nuuls",
        "label": "i.nuuls.com",
        "longLabel": "i.nuuls.com",
        "terms": "https://i.nuuls.com/",
        "for": [
          "app",
          "userscript",
          "dvr"
        ],
        "flow": "form",
        "endpoint": "https://i.nuuls.com/upload",
        "fields": {},
        "fileField": "attachment",
        "answer": "text",
        "linkHosts": [
          "i.nuuls.com"
        ],
        "linkHasExtension": true,
        "kinds": [
          "picture",
          "video"
        ],
        "keeps": "unknown",
        "keepsNote": "i.nuuls.com publishes no terms and doesn't say how long it keeps uploads.",
        "canDelete": "none",
        "chatPreviews": false,
        "cors": true,
        "off": false
      },
      {
        "id": "litterbox",
        "label": "Litterbox",
        "longLabel": "Litterbox (catbox.moe, temporary)",
        "terms": "https://catbox.moe/legal.php",
        "flow": "form",
        "endpoint": "https://litterbox.catbox.moe/resources/internals/api.php",
        "fields": {
          "reqtype": "fileupload"
        },
        "fileField": "fileToUpload",
        "expiryField": "time",
        "expiries": [
          {
            "code": "1h",
            "label": "1 hour",
            "hours": 1
          },
          {
            "code": "12h",
            "label": "12 hours",
            "hours": 12
          },
          {
            "code": "24h",
            "label": "1 day",
            "hours": 24
          },
          {
            "code": "72h",
            "label": "3 days",
            "hours": 72
          }
        ],
        "defaultExpiry": "24h",
        "answer": "text",
        "linkHosts": [
          "litter.catbox.moe"
        ],
        "linkHasExtension": true,
        "maxBytes": 1073741824,
        "kinds": [
          "picture",
          "video",
          "audio",
          "text"
        ],
        "keeps": "expiry",
        "canDelete": "none",
        "chatPreviews": false,
        "cors": true,
        "off": false,
        "for": [
          "app",
          "userscript",
          "dvr"
        ]
      },
      {
        "id": "catbox",
        "label": "catbox.moe",
        "longLabel": "catbox.moe",
        "terms": "https://catbox.moe/legal.php",
        "flow": "form",
        "endpoint": "https://catbox.moe/user/api.php",
        "fields": {
          "reqtype": "fileupload",
          "userhash": ""
        },
        "fileField": "fileToUpload",
        "answer": "text",
        "linkHosts": [
          "files.catbox.moe"
        ],
        "linkHasExtension": true,
        "maxBytes": 209715200,
        "kinds": [
          "picture",
          "video",
          "audio",
          "text"
        ],
        "keeps": "forever",
        "canDelete": "none",
        "chatPreviews": true,
        "cors": false,
        "off": false,
        "for": [
          "app",
          "userscript"
        ],
        "keepsNote": "Anonymous uploads are removed after 2 years without views; uploads with your account are kept for good.",
        "account": {
          "keyField": "userhash",
          "keyLabel": "catbox.moe userhash",
          "keyPattern": "^[A-Za-z0-9]{10,64}$",
          "page": "https://catbox.moe/user/manage.php",
          "signup": "https://catbox.moe/user/register.php",
          "deleteFields": {
            "reqtype": "deletefiles"
          },
          "deleteFilesField": "files",
          "deleteOk": "successfully"
        }
      },
      {
        "id": "rentry",
        "label": "Rentry",
        "longLabel": "Rentry (text)",
        "terms": "https://rentry.co/terms",
        "for": [
          "userscript"
        ],
        "flow": "form",
        "endpoint": "https://rentry.co/api/new",
        "fields": {},
        "textField": "text",
        "maxBytes": 199000,
        "headers": {
          "Accept": "application/json"
        },
        "statusFrom": "json:status",
        "answer": "json:url",
        "linkHosts": [
          "rentry.co"
        ],
        "linkHasExtension": true,
        "kinds": [
          "text"
        ],
        "keeps": "forever",
        "canDelete": "link",
        "delete": {
          "kind": "code",
          "from": "json:edit_code",
          "method": "POST",
          "url": "https://rentry.co/api/delete/",
          "param": "edit_code"
        },
        "chatPreviews": false,
        "cors": false,
        "off": false
      },
      {
        "id": "controlc",
        "label": "ControlC",
        "longLabel": "ControlC",
        "terms": "https://controlc.com/terms",
        "flow": "controlc",
        "kinds": [
          "picture"
        ],
        "keeps": "expiry",
        "canDelete": "account",
        "chatPreviews": false,
        "cors": false,
        "off": false,
        "for": [
          "app",
          "userscript"
        ]
      },
      {
        "id": "femboy",
        "label": "femboy.beauty",
        "longLabel": "femboy.beauty",
        "terms": "https://femboy.beauty/terms",
        "flow": "gone",
        "linkHosts": [
          "femboy.beauty"
        ],
        "kinds": [
          "picture",
          "video"
        ],
        "keeps": "forever",
        "canDelete": "none",
        "chatPreviews": true,
        "cors": true,
        "off": true,
        "offNote": "femboy.beauty went offline on 6 Dec 2026, with its sister sites; its links no longer work.",
        "for": [
          "app",
          "userscript",
          "dvr"
        ]
      }
    ],
    "defaults": {
      "app": "imgfish",
      "userscript": "imgfish",
      "dvr": "nuuls"
    }
  };
  // ---- end of Upload host file
  var HOSTS_URL = "https://strawwaffle.dev/glorp/upload-hosts.json";
  var HOSTS_KEY = "glorp-upload-hosts";
  var HOSTS_EVERY = 24 * 3600000;
  var hostsRemote = {}; // id: { off, offNote }, from the last read of HOSTS_URL
  var hostsAsked = false; // read on this page already (a failed read isn't tried again until the next page)
  /** The host [id] as the file has it, with a switch-off read since; null for one the file doesn't list. */
  function uploadHost(id) {
    var h = null;
    UPLOAD_HOST_FILE.hosts.forEach(function (x) { if (x.id === id) h = x; });
    var r = h && hostsRemote[id];
    if (!r || !r.off || h.off) return h;
    return Object.assign({}, h, { off: true, offNote: r.offNote || h.offNote || null });
  }
  /** Whether the host file offers [h] in the userscript (its `for`). */
  function hostOffered(h) { return !!h && (h.for || []).indexOf("userscript") >= 0; }
  /** Whether [h] is one the uploader below sends to by itself (flow form or put; not ControlC's, not a gone one). */
  function hostDirect(h) { return !!h && (h.flow === "form" || h.flow === "put"); }
  /** The file's default host for the userscript. */
  function defaultHostId() { return (UPLOAD_HOST_FILE.defaults || {}).userscript; }
  /** The longest time [h] keeps an upload, in hours; Infinity for one that keeps them for good, 0 for one that doesn't say. */
  function hostMaxHours(h) {
    if (h.keeps === "forever") return Infinity;
    return (h.expiries || []).reduce(function (m, x) { return Math.max(m, x.hours); }, 0);
  }
  /**
   * The hosts offered here, in the order they're shown: the default first, then the others
   * that upload by themselves as the file has them (put.icu, i.nuuls.com, Litterbox,
   * catbox.moe), then the rest (ControlC, the gone ones).
   */
  function uploadHosts() {
    var list = UPLOAD_HOST_FILE.hosts.filter(hostOffered).map(function (h) { return uploadHost(h.id); });
    var def = defaultHostId();
    var direct = list.filter(hostDirect);
    return direct.filter(function (h) { return h.id === def; }).concat(direct.filter(function (h) { return h.id !== def; }),
      list.filter(function (h) { return !hostDirect(h); }));
  }
  /** Whether uploads can go to [h] now. */
  function hostUsable(h) { return hostOffered(h) && !h.off && (hostDirect(h) || (h.flow === "controlc" && CONTROLC_OPEN)); }
  function hostTakes(h, kind) { return !!h && (h.kinds || []).indexOf(kind) >= 0; }
  /** What [pic] is, as hosts' `kinds` name it. */
  function uploadKind(pic) { return pic.video ? "video" : pic.audio ? "audio" : pic.text != null ? "text" : "picture"; }
  /** A kind in words: one of them, or [many]. */
  function kindName(kind, many) { return kind === "audio" ? (many ? "sound files" : "sound file") : kind === "text" ? (many ? "text files" : "text") : kind + (many ? "s" : ""); }
  function hostOffNote(h) { return h.offNote || h.label + " is switched off for now."; }
  /** The synced pick, or the file's default when that's unknown, gone or switched off. */
  function uploadHostId() {
    var h = uploadHost(get("uploadHost", defaultHostId()));
    if (hostUsable(h) && hostTakes(h, "picture")) return h.id;
    var d = uploadHost(defaultHostId());
    if (hostUsable(d)) return d.id;
    var any = uploadHosts().filter(function (x) { return hostUsable(x) && hostDirect(x) && hostTakes(x, "picture"); })[0];
    return any ? any.id : d.id;
  }
  /** One of [h]'s times by its code (the file's default for any other); null for a host without. */
  function hostExpiry(h, code) {
    var list = h.expiries || [];
    var pick = function (c) { return list.filter(function (x) { return x.code === c; })[0]; };
    return pick(code) || pick(h.defaultExpiry) || list[0] || null;
  }
  /** The synced time (uploadExpiry), for [h]; one [h] doesn't have reads as its default. */
  function uploadExpiry(h) { return hostExpiry(h, get("uploadExpiry", h.defaultExpiry)); }
  /** How long [h] keeps an upload, in ms; null for good. */
  function keptMs(h, expiry) {
    if (h.flow === "controlc") return ccTime() * 1000;
    return h.keeps === "expiry" && expiry ? expiry.hours * 3600000 : null;
  }
  /** The most [h] takes: its own limit, and never over Glorp's. */
  function hostLimit(h) { return Math.min(h.maxBytes || UPLOAD_MAX, UPLOAD_MAX); }
  /**
   * The next host after [fromId] (in uploadHosts' order) that takes a [kind] of [bytes] now,
   * for "Upload to … instead"; null if none. Form and put hosts only (ControlC needs its account).
   */
  function nextHost(fromId, kind, bytes) {
    var list = uploadHosts(), at = 0;
    // One made for that kind alone (Rentry for text) comes first.
    var own = list.filter(function (h) { return h.id !== fromId && (h.kinds || []).join() === kind && hostDirect(h) && hostUsable(h) && (bytes || 0) <= hostLimit(h); })[0];
    if (own) return own;
    list.forEach(function (h, i) { if (h.id === fromId) at = i; });
    for (var k = 1; k <= list.length; k++) {
      var h = list[(at + k) % list.length];
      if (h.id !== fromId && hostDirect(h) && hostUsable(h) && hostTakes(h, kind) && (bytes || 0) <= hostLimit(h)) return h;
    }
    return null;
  }
  function keptTag(h, expiry) {
    if (h.keeps === "forever") return "kept for good";
    if (h.keeps === "unknown") return "kept for an unknown time";
    if (h.flow === "controlc") return "deleted after " + ccTimeLabel();
    if (expiry) return "deleted after " + expiry.label;
    var list = h.expiries || [];
    return list.length ? "deleted after " + list[0].label + " to " + list[list.length - 1].label : "deleted after a while";
  }
  /** Whether chat previews what's on [h]; only pictures and videos ever are ([kind]: what goes up, when that's known). */
  function previewTag(h, kind) { return h.chatPreviews && kind !== "audio" && kind !== "text" ? "previewed in chat" : "not previewed in chat"; }
  /** The site people's browsers load [h]'s uploads from: its first link domain (files.catbox.moe as catbox.moe), else its terms page's. */
  function hostSite(h) {
    var d = (h.linkHosts || [])[0];
    if (d) return d.replace(/^files\./, "");
    try { return new URL(h.terms).hostname.replace(/^www\./, ""); } catch (e) { return h.label; }
  }
  /** Who sees whose IP address once an upload to [h] is in chat, in one plain line. */
  function hostPrivacy(h, kind) {
    var site = hostSite(h);
    if (kind === "audio" || kind === "text") return "Not previewed in chat; people see a link, and " + site + " sees the IP address of those who open it.";
    if (h.chatPreviews) return "Previewed in destiny.gg chat; everyone who sees it loads it from " + site + ", which sees their IP address.";
    if (!(h.linkHosts || []).length) return "Not previewed in destiny.gg chat; people see a link, and " + site + " sees the IP address of those who open it.";
    return "Not previewed in destiny.gg chat for most people; they see a link. Glorp users who load it share their IP address with " + site + ".";
  }
  /** [h]'s home page (its terms page's root) and its terms page, for a look before choosing; one link when they're the same page. */
  function hostPages(h) {
    var home = null;
    try { home = new URL("/", h.terms).href; } catch (e) { return []; }
    var name = new URL(home).hostname.replace(/^www\./, "");
    var out = [{ href: home, text: name, tip: "Open " + name + " in a new tab" }];
    if (h.terms !== home) out.push({ href: h.terms, text: "Terms", tip: name + "'s terms, in a new tab" });
    return out;
  }
  /** Whether [key] is one [h]'s account takes (its keyPattern). */
  function accountKeyOk(h, key) {
    return !!(h && h.account && typeof key === "string" && new RegExp(h.account.keyPattern).test(key));
  }
  /**
   * What sets [h] apart, short: previewed, kept, can delete, size limit. [expiry]: the time
   * picked, if any; [key]: the account key set for [h], if any.
   */
  function hostTags(h, expiry, key) {
    return [previewTag(h), keptTag(h, expiry),
      accountKeyOk(h, key) ? "can delete (with your account)"
        : h.canDelete === "none" ? "can't be deleted" : h.canDelete === "account" ? "can delete on its site" : "can delete",
      "up to " + sizeText(hostLimit(h))];
  }
  /** "To Litterbox · deleted after 1 day · not previewed in chat" */
  function hostLine(h, expiry, kind) { return "To " + h.label + " · " + keptTag(h, expiry) + " · " + previewTag(h, kind); }
  /**
   * The string at [spec] in an answer [body]: "text" is the whole body, "json:<path>" a value in
   * it (numbers pick list items, files.0.url; only its own keys); null for anything else.
   */
  function readAnswerPath(spec, body) {
    if (spec === "text") return body.trim() || null;
    if (!/^json:/.test(spec || "")) return null;
    var v = null;
    try {
      v = spec.slice(5).split(".").reduce(function (o, k) {
        if (Array.isArray(o)) return /^\d+$/.test(k) ? o[Number(k)] : undefined;
        return o && typeof o === "object" && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined;
      }, JSON.parse(body));
    } catch (e) { v = null; }
    return typeof v === "string" && v.trim() ? v.trim() : null;
  }
  /** [link] split as https://<host>/<path> when it's one https link on one of [hosts], with a path and no spaces; else null. */
  function ownLink(link, hosts) {
    var m = /^https:\/\/([a-z0-9.-]+)\/([\w.~-]+(?:\/[\w.~-]+)*)$/i.exec(link || "");
    return m && (hosts || []).indexOf(m[1].toLowerCase()) >= 0 && /[\w~-]/.test(m[2]) ? { host: m[1].toLowerCase(), path: m[2] } : null;
  }
  /** A delete URL [h]'s delete may request: https, on its urlHosts, nothing but a plain path and query. */
  function deleteUrlOk(h, url) {
    var d = h && h["delete"];
    return !!(d && d.kind === "url" && typeof url === "string" && url.length <= 500 &&
      /^https:\/\/[a-z0-9.-]+\/[\w.~\/?=&%-]*$/i.test(url) && (d.urlHosts || []).indexOf(url.slice(8).split(/[\/?]/)[0].toLowerCase()) >= 0);
  }
  /** A delete key fit for a header: printable ASCII without spaces, at most 200 characters. */
  function deleteKeyOk(key) { return typeof key === "string" && /^[\x21-\x7e]{1,200}$/.test(key); }
  /** A page's name fit to go at the end of a kind "code" delete's address. */
  function deletePageOk(name) { return typeof name === "string" && /^[\w-]{1,200}$/.test(name); }
  /** A delete key fit for a kind "query" delete's parameter: letters, digits, - and _, at most 200. */
  function deleteQueryOk(key) { return typeof key === "string" && /^[\w-]{1,200}$/.test(key); }
  /** [link] with "." + [ext] at the end, unless its last part has an extension already. */
  function withExtension(link, ext) {
    if (!/^[a-z0-9]+$/i.test(ext || "") || /[?#]/.test(link)) return link;
    return /\.\w+$/.test(link.slice(link.lastIndexOf("/") + 1)) ? link : link + "." + ext;
  }
  /**
   * What [h] answered to an upload: { link } (plus deleteSecret, and deleteAt for a kind "key"
   * delete, when its `delete` reads one), or { error } of the host file's kinds: "http" (not
   * 2xx), "nolink" (no answer to read), "notours" (anything but one https link on one of its
   * linkHosts, on one line, with a path and no spaces). A host's directPrefix goes in front of
   * the link's path, which makes it the file itself. A secret that isn't one its delete can use
   * (a delete URL off its urlHosts, a key unfit for a header) is left out; so is a page link
   * (linkFrom) off its linkHosts, and the delete then goes to the link.
   */
  function readUploadAnswer(h, status, text) {
    if (!(status >= 200 && status < 300)) return { error: "http" };
    var body = String(text == null ? "" : text);
    // A host that answers 200 to everything says how it went in the answer (Rentry's status).
    var said = h.statusFrom ? readAnswerPath(h.statusFrom, body) : null;
    if (said && said !== "200") return { error: "http", status: said };
    var link = readAnswerPath(h.answer, body);
    if (!link) return { error: "nolink" };
    var m = ownLink(link, h.linkHosts);
    if (!m) return { error: "notours" };
    var pre = (h.directPrefix || "").replace(/^\/+|\/+$/g, "");
    if (pre && m.path.indexOf(pre + "/") !== 0) link = "https://" + m.host + "/" + pre + "/" + m.path;
    var out = { link: link }, d = h["delete"];
    var secret = d && d.from ? readAnswerPath(d.from, body) : null;
    if (secret && d.kind === "url" && deleteUrlOk(h, secret)) out.deleteSecret = secret;
    if (secret && d.kind === "key" && deleteKeyOk(secret)) {
      out.deleteSecret = secret;
      var page = d.linkFrom ? readAnswerPath(d.linkFrom, body) : null;
      if (page && page !== link && ownLink(page, h.linkHosts)) out.deleteAt = page;
    }
    if (secret && d.kind === "query" && deleteQueryOk(secret)) out.deleteSecret = secret;
    if (secret && d.kind === "code" && deleteKeyOk(secret)) out.deleteSecret = secret;
    return out;
  }
  function uploadError(h, kind, status) {
    var text = {
      network: h.label + " isn't answering. Check your connection and try again.",
      timeout: h.label + " took too long to answer.",
      http: h.label + " didn't take it (HTTP " + status + ").",
      nolink: h.label + " didn't send back a link.",
      notours: h.label + " didn't send back a link.",
      empty: h.label + " saved an empty copy. Try again, or another host.",
      broken: h.label + " saved a broken copy (" + status + " bytes). Try again, or another host.",
      canceled: "Upload canceled.",
      off: h.off ? hostOffNote(h) : h.label + " can't be uploaded to from here.",
    }[kind] || "The upload failed.";
    return Object.assign(new Error(text), { kind: kind, status: status || kind, canceled: kind === "canceled", final: kind === "off" });
  }
  /** The name an upload goes up as: picture.<ext>, video.<ext> and so on, from what it is now (never the file's own name). */
  function uploadName(pic) { return uploadKind(pic) + "." + EXT[pic.format]; }
  /**
   * The form [h] takes for [pic]: its fixed fields, the time picked, the file, and the account
   * [key] in its keyField when one is set (the field isn't sent at all without it).
   */
  function uploadForm(h, pic, expiry, key) {
    var form = new FormData();
    var keyField = h.account && h.account.keyField;
    Object.keys(h.fields || {}).forEach(function (k) { if (k !== keyField) form.append(k, h.fields[k]); });
    if (keyField && accountKeyOk(h, key)) form.append(keyField, key);
    if (h.expiryField && expiry) form.append(h.expiryField, expiry.code);
    // A host that takes text itself (textField) gets it as a field, not a file.
    if (h.textField) { form.append(h.textField, asMarkdown(pic)); return form; }
    form.append(h.fileField, new Blob([pic.bytes], { type: MIME[pic.format] }), uploadName(pic));
    return form;
  }
  /** The headers an upload to [h] goes with: its own `headers`, and for a put host the time picked in its expiryHeader; undefined for none. */
  function uploadHeaders(h, expiry) {
    var out = {}, any = false;
    Object.keys(h.headers || {}).forEach(function (k) { out[k] = String(h.headers[k]); any = true; });
    if (h.flow === "put" && h.expiryHeader && expiry) { out[h.expiryHeader] = expiry.code; any = true; }
    return any ? out : undefined;
  }
  /**
   * Uploads [pic] to the form or put host [h], without cookies: a form host gets uploadForm as
   * a POST, a put host the file itself as the body of a PUT; both with [h]'s headers.
   * o: expiry, progress(sent, total), key (the account key for [h], if one is set).
   * { promise (of { link }, plus deleteSecret and deleteAt when [h] hands one back), abort() };
   * abort rejects it as canceled.
   */
  function uploadPicture(pic, h, o) {
    o = o || {};
    var req = null, done = false, fail = null;
    var promise = new Promise(function (resolve, reject) {
      fail = function (kind, status) { if (done) return; done = true; reject(uploadError(h, kind, status)); };
      if (!hostUsable(h) || !hostDirect(h)) { fail("off"); return; }
      var put = h.flow === "put";
      req = GM.xmlHttpRequest({
        method: put ? "PUT" : "POST", url: h.endpoint, anonymous: true, // no cookies: an upload isn't tied to an account on the host
        data: put ? new Blob([pic.bytes], { type: MIME[pic.format] }) : uploadForm(h, pic, o.expiry, o.key),
        headers: uploadHeaders(h, o.expiry),
        timeout: 120000 + Math.round(pic.bytes.length / 100), // two minutes, and as long again as 100 KB/s takes
        upload: { onprogress: function (e) { if (!done && o.progress && e && e.lengthComputable && e.total > 0) o.progress(e.loaded, e.total); } },
        onload: function (r) {
          if (done) return;
          var a = readUploadAnswer(h, r.status, r.responseText);
          if (!a.link) { fail(a.error, a.status || r.status); return; }
          // Links without an extension get the file's own, so chat and Glorp see what kind it is.
          if (h.linkHasExtension === false) a.link = withExtension(a.link, EXT[pic.format]);
          // A page with the text on it, not the file: nothing to measure.
          if (h.textField) { done = true; resolve(a); return; }
          // Hosts have handed back links to empty files: one look at what's there before the link is used.
          req = checkSaved(h, a.link, pic.bytes.length, function (bad) {
            if (done) return;
            if (bad) { fail(bad.kind, bad.status); return; }
            done = true; resolve(a);
          });
        },
        onerror: function () { fail("network"); },
        ontimeout: function () { fail("timeout"); },
        onabort: function () { fail("canceled"); },
      });
      // Some managers hand back a promise of the answer too; its failure is handled above.
      if (req && typeof req.catch === "function") req.catch(function () {});
    });
    return {
      promise: promise,
      abort: function () {
        if (done) return;
        try { if (req && typeof req.abort === "function") req.abort(); } catch (e) { /* gone already */ }
        fail("canceled");
      },
    };
  }
  /** How long checkSaved waits for the host before taking the link as it is. */
  var CHECK_MS = 10000;
  /** Content-Length out of a manager's responseHeaders text; null without one, or when the body is encoded (gzip). */
  function headerLength(text) {
    var head = {};
    String(text || "").split(/\r?\n/).forEach(function (line) {
      var i = line.indexOf(":");
      if (i > 0) head[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
    });
    var enc = (head["content-encoding"] || "identity").toLowerCase();
    if (enc !== "identity" || !/^\d+$/.test(head["content-length"] || "")) return null;
    return Number(head["content-length"]);
  }
  /**
   * One GET request, stopped once its headers are in (no cookies, no headers of Glorp's, as the
   * upload; not HEAD, which files.catbox.moe answers with Content-Length 0 even for a whole
   * file), for what [h] holds at
   * [link]: a 2xx with a Content-Length of 0, or other than the [sent] bytes, calls
   * done({ kind: "empty" | "broken", status: "<length> of <sent>" }). Without such an answer
   * (no connection, timeout, not 2xx, no length) the link is taken: done(null), and the log says
   * why it wasn't checked. Returns the request, for abort().
   */
  function checkSaved(h, link, sent, done) {
    var over = false;
    var end = function (bad, why) {
      if (over) return;
      over = true;
      if (why) diag("upload", h.id + " copy not checked: " + why);
      else if (bad) diag("upload", h.id + " saved " + bad.length + " of " + sent + " bytes");
      done(bad ? { kind: bad.length === 0 ? "empty" : "broken", status: bad.length + " of " + sent } : null);
    };
    var req;
    var judge = function (r) {
      if (!(r.status >= 200 && r.status < 300)) { end(null, "HTTP " + r.status); return; }
      var n = headerLength(r.responseHeaders);
      if (n == null) end(null, "no Content-Length");
      else if (n !== sent) end({ length: n });
      else end(null);
    };
    req = GM.xmlHttpRequest({
      method: "GET", url: link, anonymous: true, timeout: CHECK_MS,
      // The headers are all it needs: once they're in, the download is stopped.
      onreadystatechange: function (r) {
        if (over || !r || r.readyState < 2 || !r.status) return;
        judge(r);
        try { if (req && typeof req.abort === "function") req.abort(); } catch (e) { /* already done */ }
      },
      onload: function (r) { judge(r); },
      onerror: function () { end(null, "no connection"); },
      ontimeout: function () { end(null, "no answer in " + CHECK_MS / 1000 + " s"); },
      onabort: function () { end(null, "stopped"); },
    });
    if (req && typeof req.catch === "function") req.catch(function () {});
    return req;
  }
  /** Whether [h] answered a delete with success: a 2xx whose text has its account's deleteOk, any case. */
  function readDeleteAnswer(h, status, text) {
    var ok = h.account && h.account.deleteOk;
    return !!ok && status >= 200 && status < 300 && String(text == null ? "" : text).toLowerCase().indexOf(ok.toLowerCase()) >= 0;
  }
  /**
   * Deletes the upload at [link] from [h] with the account [key]: one POST, without cookies, of
   * its account's deleteFields, the key, and the link's file name in deleteFilesField.
   * Resolves when the host says it's gone; rejects with a message otherwise. Nothing is logged
   * but the host and how it ended.
   */
  function deleteUpload(h, link, key) {
    return new Promise(function (resolve, reject) {
      var a = h && h.account;
      var name = String(link || "").split(/[?#]/)[0].split("/").pop();
      if (!a || !accountKeyOk(h, key)) { reject(new Error("Add your " + (h ? h.label : "") + " account in Glorp's settings first.")); return; }
      if (!/^[\w.~-]+$/.test(name)) { reject(new Error("That link can't be deleted from here.")); return; }
      var form = new FormData();
      Object.keys(a.deleteFields || {}).forEach(function (k) { form.append(k, a.deleteFields[k]); });
      form.append(a.keyField, key);
      form.append(a.deleteFilesField, name);
      var fail = function (why, text) { diag("upload", h.id + " delete failed: " + why); reject(new Error(text)); };
      var req = GM.xmlHttpRequest({
        method: "POST", url: h.endpoint, data: form, anonymous: true, timeout: 30000,
        onload: function (r) {
          if (readDeleteAnswer(h, r.status, r.responseText)) { diag("upload", h.id + " delete: ok"); resolve(); return; }
          fail("HTTP " + r.status, r.status >= 200 && r.status < 300 ? h.label + " didn't delete it. Is it on this account?" : h.label + " didn't delete it (HTTP " + r.status + ").");
        },
        onerror: function () { fail("no connection", h.label + " isn't answering. Try again later."); },
        ontimeout: function () { fail("timeout", h.label + " took too long to answer."); },
      });
      if (req && typeof req.catch === "function") req.catch(function () {});
    });
  }
  /**
   * Deletes the upload in Recent uploads row [u] ({ link, del, delAt }) from [h] with the secret
   * kept with it (u.del): kind "url" requests that delete URL (only https on delete.urlHosts);
   * kind "key" requests the upload's page link (u.delAt, else its link; only on linkHosts) with
   * the key in delete.header; kind "query" requests delete.url with the key in its delete.param;
   * kind "code" sends the key as the form field delete.param to delete.url and the page's name.
   * Without cookies; resolves on a 2xx, rejects with a message
   * otherwise. Nothing is logged but the host and how it ended.
   */
  function deleteWithSecret(h, u) {
    return new Promise(function (resolve, reject) {
      var d = h && h["delete"], o = null;
      if (d && d.kind === "url" && deleteUrlOk(h, u && u.del)) o = { url: u.del };
      else if (d && d.kind === "key" && d.header && deleteKeyOk(u && u.del)) {
        var at = u.delAt && ownLink(u.delAt, h.linkHosts) ? u.delAt : u.link;
        if (ownLink(at, h.linkHosts)) { o = { url: at, headers: {} }; o.headers[d.header] = u.del; }
      } else if (d && d.kind === "query" && deleteQueryOk(u && u.del) && deleteQueryOk(d.param) && /^https:\/\/[a-z0-9.-]+\/[\w.~\/-]*$/i.test(d.url || "")) {
        o = { url: d.url + "?" + d.param + "=" + u.del };
      } else if (d && d.kind === "code" && deleteKeyOk(u && u.del) && deleteQueryOk(d.param) && /^https:\/\/[a-z0-9.-]+\/[\w.~\/-]*$/i.test(d.url || "")) {
        var page = ownLink(u.link, h.linkHosts);
        if (page && deletePageOk(page.path)) o = { url: d.url + page.path, data: d.param + "=" + encodeURIComponent(u.del), headers: { "Content-Type": "application/x-www-form-urlencoded" } };
      }
      if (!o) { reject(new Error("That upload can't be deleted from here.")); return; }
      var fail = function (why, text) { diag("upload", h.id + " delete failed: " + why); reject(new Error(text)); };
      var req = GM.xmlHttpRequest({
        method: d.method || "GET", url: o.url, headers: o.headers, data: o.data, anonymous: true, timeout: 30000,
        onload: function (r) {
          var said = h.statusFrom ? readAnswerPath(h.statusFrom, String(r.responseText || "")) : null;
          if (r.status >= 200 && r.status < 300 && said && said !== "200") { fail("said " + said, h.label + " didn't delete it (" + said + ")."); return; }
          if (r.status >= 200 && r.status < 300) { diag("upload", h.id + " delete: ok"); resolve(); return; }
          fail("HTTP " + r.status, h.label + " didn't delete it (HTTP " + r.status + ").");
        },
        onerror: function () { fail("no connection", h.label + " isn't answering. Try again later."); },
        ontimeout: function () { fail("timeout", h.label + " took too long to answer."); },
      });
      if (req && typeof req.catch === "function") req.catch(function () {});
    });
  }
  /** What a published host file may change here: off and offNote, for hosts this file lists. null for anything unreadable. */
  function hostsSwitches(file) {
    if (!file || typeof file !== "object" || !Array.isArray(file.hosts)) return null;
    var out = {};
    file.hosts.forEach(function (x) {
      if (!x || typeof x !== "object" || typeof x.id !== "string" || typeof x.off !== "boolean") return;
      if (!UPLOAD_HOST_FILE.hosts.some(function (h) { return h.id === x.id; })) return;
      var note = typeof x.offNote === "string" ? x.offNote.replace(/[\u0000-\u001f\u007f-\u009f]/g, " ").trim().slice(0, 300) : "";
      out[x.id] = { off: x.off, offNote: note || null };
    });
    return out;
  }
  function loadHostsRemote() {
    return GM.getValue(HOSTS_KEY, null).then(function (v) {
      hostsRemote = (v && hostsSwitches({ hosts: Object.keys(v.hosts || {}).map(function (id) { return Object.assign({ id: id }, v.hosts[id]); }) })) || {};
      return v;
    }).catch(function () { return null; });
  }
  /** Reads HOSTS_URL when the last read is over a day old; true when it changed what's switched off. */
  function checkHostsRemote() {
    return loadHostsRemote().then(function (v) {
      var at = v && typeof v.at === "number" ? v.at : 0, now = Date.now();
      if (hostsAsked || (at <= now && now - at < HOSTS_EVERY)) return false;
      hostsAsked = true;
      return new Promise(function (resolve) {
        GM.xmlHttpRequest({
          method: "GET", url: HOSTS_URL, anonymous: true, timeout: 15000,
          onload: function (r) {
            var sw = null;
            try { sw = r.status === 200 ? hostsSwitches(JSON.parse(r.responseText)) : null; } catch (e) { sw = null; }
            if (!sw) { diag("upload", "host list: not read (" + r.status + ")"); resolve(false); return; }
            var before = JSON.stringify(hostsRemote);
            hostsRemote = sw;
            var off = Object.keys(sw).filter(function (id) { return sw[id].off; });
            diag("upload", "host list: read" + (off.length ? ", off: " + off.join(" ") : ""));
            Promise.resolve(GM.setValue(HOSTS_KEY, { at: Date.now(), hosts: sw })).catch(function () {}).then(function () { resolve(JSON.stringify(sw) !== before); });
          },
          onerror: function () { diag("upload", "host list: not read (network)"); resolve(false); },
          ontimeout: function () { diag("upload", "host list: not read (timeout)"); resolve(false); },
        });
      });
    }).catch(function () { return false; });
  }
  /**
   * [value] without the link that went in as [piece] at [at] (insertIntoInput's answer), for
   * Undo: that exact piece if it's still there, else the copy of [link] nearest to [at] and
   * one space beside it. null when the link isn't there any more.
   */
  function takeOutLink(value, link, piece, at) {
    if (piece && value.substr(at, piece.length) === piece) return { value: value.slice(0, at) + value.slice(at + piece.length), at: at };
    var best = -1;
    for (var i = value.indexOf(link); i >= 0; i = value.indexOf(link, i + 1)) if (best < 0 || Math.abs(i - at) < Math.abs(best - at)) best = i;
    if (best < 0) return null;
    var before = value.slice(0, best), after = value.slice(best + link.length);
    if (/^ /.test(after) && (!before || / $/.test(before))) after = after.slice(1);
    else if (/ $/.test(before) && !after) before = before.slice(0, -1);
    return { value: before + after, at: before.length };
  }
  // ---- end of Upload hosts
  // ---- Host accounts
  // The account key a host takes (catbox.moe's userhash), pasted in Glorp's settings. Kept in
  // state.local.hostKeys (the script manager's storage, this browser only): never synced, never
  // in the log or a problem report, never in the page's storage. It goes only to that host.
  function hostKey(h) {
    var k = h && state.local.hostKeys && state.local.hostKeys[h.id];
    return accountKeyOk(h, k) ? k : null;
  }
  /** Keeps [key] for [h] (null removes it); false, and nothing kept, for a key its account doesn't take. */
  function setHostKey(h, key) {
    if (key != null && !accountKeyOk(h, key)) return false;
    var keys = Object.assign({}, state.local.hostKeys);
    if (key != null) keys[h.id] = key; else delete keys[h.id];
    state.local.hostKeys = keys;
    save();
    return true;
  }
  /** This browser's settings for a problem report: the tokens and keys only as whether they're set. */
  function localForReport(local) {
    var out = {};
    Object.keys(local).forEach(function (k) {
      if (k === "sync") out.sync = local.sync ? { signedIn: !!local.sync.token, paused: !!local.sync.paused } : null;
      else if (k === "controlc") out.controlc = { paired: !!(local.controlc && local.controlc.token) };
      else if (k === "hostKeys") out.hostKeys = Object.keys(local.hostKeys || {});
      else out[k] = local[k];
    });
    return out;
  }
  // ---- end of Host accounts
  /** The size of an upload for the log, roughly. */
  function sizeBucket(n) { return n < 102400 ? "under 100 KB" : n < 1048576 ? "100 KB-1 MB" : n < 5242880 ? "1-5 MB" : n < 20971520 ? "5-20 MB" : "over 20 MB"; }
  /** "Removed: location, camera details", as the app says it. */
  function removedText(r) {
    var what = [];
    if (r.location) what.push("location");
    if (r.camera) what.push("camera details");
    if (!what.length && r.other) what.push("hidden details");
    return what.length ? "Removed: " + what.join(", ") : "No hidden details found";
  }
  /**
   * A JPEG or PNG stored sideways ([r] is what stripping it found), drawn upright
   * and encoded again as the same kind: the browser applies the orientation tag
   * when decoding. A browser that didn't (the picture's sides not swapped where
   * they should be) is refused.
   */
  function upright(blob, r) {
    var fail = function () { return new StripError("This picture couldn't be turned upright."); };
    return createImageBitmap(blob, { imageOrientation: "from-image" }).then(function (bmp) {
      var swapped = r.orientation >= 5;
      if (bmp.width !== (swapped ? r.height : r.width) || bmp.height !== (swapped ? r.width : r.height)) throw fail();
      var c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height;
      c.getContext("2d").drawImage(bmp, 0, 0);
      return new Promise(function (res, rej) { c.toBlob(function (b) { b ? res(b) : rej(fail()); }, r.format === "PNG" ? "image/png" : "image/jpeg", 0.92); });
    }).then(function (b) { return b.arrayBuffer(); });
  }
  /** The picture ready to upload: { bytes, format, removed }, stripped and checked. */
  function preparePicture(file) {
    if (file.size > UPLOAD_MAX) return Promise.reject(new StripError("That picture is over " + sizeText(UPLOAD_MAX) + "."));
    return file.arrayBuffer().then(function (buf) {
      return stripMetadata(new Uint8Array(buf));
    }).then(function (r) {
      if (r.orientation === 1) return r;
      return upright(file, r).then(function (ub) {
        return stripMetadata(new Uint8Array(ub));
      }).then(function (again) {
        if (again.format !== r.format) throw new StripError("This picture couldn't be turned upright.");
        again.removed = r.removed;
        return again;
      });
    });
  }
  var MIME = { JPEG: "image/jpeg", PNG: "image/png", WebP: "image/webp", GIF: "image/gif", WebM: "video/webm", MP4: "video/mp4",
    MP3: "audio/mpeg", M4A: "audio/mp4", WAV: "audio/wav", FLAC: "audio/flac", OGG: "audio/ogg", TXT: "text/plain", CSV: "text/csv", MD: "text/markdown" };
  var EXT = { JPEG: "jpg", PNG: "png", WebP: "webp", GIF: "gif", WebM: "webm", MP4: "mp4",
    MP3: "mp3", M4A: "m4a", WAV: "wav", FLAC: "flac", OGG: "ogg", TXT: "txt", CSV: "csv", MD: "md" };
  /** A pasted or dropped file ready to upload: a picture (preparePicture), a video (cleanVideo) or a sound file (cleanAudio), told apart by its first bytes, or text (readText), by its name. */
  function prepareUpload(file) {
    return file.slice(0, 16).arrayBuffer().then(function (buf) {
      var head = new Uint8Array(buf);
      if (pictureFormat(head)) return preparePicture(file);
      if (audioFormat(head)) {
        if (file.size > UPLOAD_MAX) throw new StripError("That sound file is over " + sizeText(UPLOAD_MAX) + ".");
        return file.arrayBuffer().then(function (all) { return cleanAudio(new Uint8Array(all)); });
      }
      var words = videoFormat(head) ? null : textFormat(file.name, file.type);
      if (words) {
        if (file.size > TEXT_MAX) throw new StripError("That text is over " + sizeText(TEXT_MAX) + ".");
        return file.arrayBuffer().then(function (all) { return readText(new Uint8Array(all), words); });
      }
      if (!videoFormat(head)) throw new StripError("Only pictures (JPEG, PNG, WebP, GIF), videos (WebM, MP4), sound (MP3, M4A, Ogg, Opus, WAV, FLAC) and text (.txt, .csv, .log, .md) can be uploaded.");
      if (file.size > VIDEO_EDIT_MAX) throw new StripError("That video is over 300 MB, too big to cut down here.");
      return file.arrayBuffer().then(function (all) { return cleanVideo(new Uint8Array(all)); });
    });
  }
  // ---- Recent uploads ------------------------------------------------------------------
  // The last 20 uploads from this browser, newest first, with their links and how long the
  // host keeps them. Kept in the script manager's storage (RECENT_KEY), never the page's, and
  // not synced. put.icu, Litterbox and ControlC delete theirs after the time picked (the rows
  // drop off then), and ControlC's can be deleted on its site. Uploads made with a host
  // account (catbox.moe's userhash) are marked (account: true, never the key) and can be
  // deleted from here, after asking; other catbox.moe uploads can't. A host that hands back a
  // delete secret (img.fish's delete link, put.icu's key) has it kept with the row (del, and
  // delAt for the page link put.icu's key goes to), as femboy.beauty's delete links were:
  // this browser only, never synced, logged or reported; Delete sends it to that host only,
  // after asking (deleteWithSecret). A row from a host that's
  // switched off (off in the host file, femboy.beauty for one) says why instead of offering
  // its link. The thumbnail is drawn from the bytes that went up; nothing goes on the network
  // here but a delete.
  var RECENT_KEY = "glorp-uploads";
  var RECENT_MAX = 20;
  var CONTROLC_MEDIA = "https://controlc.com/dashboard/media";
  var recentTimer = null;
  function recentFresh(list, now) {
    return (Array.isArray(list) ? list : []).filter(function (u) {
      return u && typeof u.link === "string" && uploadHost(u.host) && (!u.expires || u.expires > now);
    }).slice(0, RECENT_MAX);
  }
  function loadRecent() { return GM.getValue(RECENT_KEY, []).then(function (v) { return recentFresh(v, Date.now()); }); }
  function saveRecent(list) { return GM.setValue(RECENT_KEY, list); }
  /** "1 hour", "12 hours", "3 days": how long a host keeps an upload. */
  function keptFor(ms) {
    var minutes = Math.round(ms / 60000);
    var plural = function (n, one) { return n === 1 ? "1 " + one : n + " " + one + "s"; };
    if (minutes >= 1440 && minutes % 1440 === 0) return plural(minutes / 1440, "day");
    if (minutes >= 60 && minutes % 60 === 0) return plural(minutes / 60, "hour");
    return plural(minutes, "minute");
  }
  /** "17:42" today, a date and time otherwise. */
  function recentTime(at, now) {
    var d = new Date(at), n = new Date(now);
    var time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    return d.toDateString() === n.toDateString() ? time : d.toLocaleDateString([], { day: "numeric", month: "short" }) + " " + time;
  }
  /** A small JPEG of the picture that went up, as a data: URL; null where it can't be drawn. */
  function makeThumb(pic) {
    var SIZE = 96;
    // A video's is drawn from its first frame in the upload dialog.
    if (uploadKind(pic) !== "picture") return Promise.resolve(pic.thumb || null);
    return createImageBitmap(new Blob([pic.bytes], { type: MIME[pic.format] })).then(function (bmp) {
      var scale = Math.min(1, SIZE / Math.max(bmp.width, bmp.height));
      var c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(bmp.width * scale)); c.height = Math.max(1, Math.round(bmp.height * scale));
      var g = c.getContext("2d");
      g.fillStyle = "#3a3a44"; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(bmp, 0, 0, c.width, c.height);
      if (bmp.close) bmp.close();
      return c.toDataURL("image/jpeg", 0.7);
    }).catch(function () { return null; });
  }
  /**
   * Lists an upload; [keptMs] is how long the host keeps it (null: for good); up.account: made
   * with the host account; up.deleteSecret (and up.deleteAt): what deletes it, kept with the row.
   */
  function addRecent(host, up, keptMs, pic) {
    return makeThumb(pic).then(function (thumb) {
      return loadRecent().then(function (list) {
        var at = Date.now();
        var row = { host: host, link: up.link, at: at, expires: keptMs ? at + keptMs : null, thumb: thumb };
        if (up.account) row.account = true;
        if (typeof up.deleteSecret === "string" && up.deleteSecret) row.del = up.deleteSecret;
        if (row.del && typeof up.deleteAt === "string" && up.deleteAt) row.delAt = up.deleteAt;
        return saveRecent([row].concat(list.filter(function (u) { return u.link !== up.link; })).slice(0, RECENT_MAX));
      });
    }).then(renderRecent, function () { /* the upload itself went fine */ });
  }
  /** Whether row [u] can be deleted from here: with the host account, or with the secret kept with it. */
  function recentCanDelete(u, h) { return !h.off && !u.deleted && (!!(u.account && h.account) || (!!h["delete"] && typeof u.del === "string" && !!u.del)); }
  /** What becomes of an upload, for its row: why its link is dead, or how long it stays. */
  function recentFate(u, h, now) {
    if (h.off) return hostOffNote(h);
    if (u.deleted) return "Deleted from " + h.label;
    if (h["delete"] && !recentCanDelete(u, h)) {
      var gone = u.expires ? h.label + " deletes it after " + keptFor(u.expires - u.at) + ", at " + recentTime(u.expires, now) : h.keepsNote || "";
      return "Can't be deleted from here: no delete key was kept for it." + (gone ? " " + gone : "");
    }
    if (u.expires && h.canDelete === "none") return "Can't be deleted sooner: " + h.label + " deletes it after " + keptFor(u.expires - u.at) + ", at " + recentTime(u.expires, now);
    if (u.expires) return "Deleted after " + keptFor(u.expires - u.at) + ", at " + recentTime(u.expires, now);
    if (u.account && h.account) return "With your " + h.label + " account: kept for good";
    if (h.canDelete === "none") return h.keepsNote ? "Can't be deleted. " + h.keepsNote : "Can't be deleted: " + h.label + " keeps it for good";
    if (h.keeps === "unknown") return "Kept for an unknown time." + (h.keepsNote ? " " + h.keepsNote : "");
    return null;
  }
  /** Marks the row for [link] deleted (its delete secret forgotten), kept until it drops off with the others. */
  function markDeleted(link) {
    return GM.getValue(RECENT_KEY, []).then(function (raw) {
      var list = recentFresh(raw, Date.now()).map(function (u) {
        if (u.link !== link) return u;
        var out = Object.assign({}, u, { deleted: true });
        delete out.del; delete out.delAt;
        return out;
      });
      return saveRecent(list);
    });
  }
  /** Asks, then deletes the upload [u] from [h], with the host account or the secret kept with it; [say] shows how it went. */
  function deleteRecent(u, h, say) {
    var account = !!(u.account && h.account), key = account ? hostKey(h) : null;
    if (account && !key) { say("Add your " + h.label + " account in the settings above to delete it."); return Promise.resolve(false); }
    if (!confirm("Delete this upload from " + h.label + "?\n\n" + u.link + "\n\nThe link stops working for everyone. This can't be undone.")) return Promise.resolve(false);
    say("Deleting…");
    return (account ? deleteUpload(h, u.link, key) : deleteWithSecret(h, u)).then(function () {
      return markDeleted(u.link).then(renderRecent).then(function () { return true; });
    }, function (e) { say((e && e.message) || "It wasn't deleted."); return false; });
  }
  function recentButton(text, onclick) {
    return el("button", { type: "button", "class": "btn btn-dark btn-xs", text: text, onclick: onclick });
  }
  function renderRecent() {
    var box = panel && panel.querySelector("#glorp-recent");
    if (!box) return Promise.resolve();
    return GM.getValue(RECENT_KEY, []).then(function (raw) {
      var now = Date.now();
      var list = recentFresh(raw, now);
      if (Array.isArray(raw) && list.length !== raw.length) saveRecent(list);
      box.textContent = "";
      if (!list.length) {
        box.appendChild(el("p", { "class": "glorp-note", text: "Nothing uploaded from this browser yet. The last " + RECENT_MAX + " uploads show here, kept in this browser only." }));
      } else {
        box.appendChild(el("p", { "class": "glorp-note", text: "The last " + RECENT_MAX + " uploads, kept in this browser only, with the keys that delete them. Glorp can delete those on " +
          uploadHosts().filter(function (x) { return x["delete"] && !x.off; }).map(function (x) { return x.label; }).concat(["catbox.moe with your account"]).join(", ") +
          "; ControlC's can be deleted on its site." }));
      }
      list.forEach(function (u) {
        var h = uploadHost(u.host);
        var dead = !!(h.off || u.deleted);
        var fate = recentFate(u, h, now);
        var actions = el("div", { "class": "glorp-recent-actions" });
        if (!dead) {
          actions.appendChild(recentButton("Copy link", function (e) {
            var b = e.currentTarget;
            copyText(u.link, b, "Copied");
          }));
          if (h.flow === "controlc") actions.appendChild(el("a", { href: CONTROLC_MEDIA, target: "_blank", rel: "noopener noreferrer", text: "Manage on ControlC" }));
          if (recentCanDelete(u, h)) {
            var said = el("span", { "class": "glorp-note", role: "status" });
            actions.appendChild(recentButton("Delete", function (e) {
              var b = e.currentTarget;
              b.disabled = true;
              deleteRecent(u, h, function (t) { said.textContent = t; }).then(function (gone) { if (!gone) b.disabled = false; });
            }));
            actions.appendChild(said);
          }
        }
        var thumb = typeof u.thumb === "string" && u.thumb.indexOf("data:image/jpeg;base64,") === 0
          ? el("img", { "class": "glorp-recent-thumb", src: u.thumb, alt: "" }) : el("span", { "class": "glorp-recent-thumb" });
        box.appendChild(el("div", { "class": "glorp-recent-row" + (dead ? " glorp-recent-deleted" : ""), "data-link": u.link }, [
          thumb,
          el("div", { "class": "glorp-recent-main" }, [
            dead ? el("span", { "class": "glorp-recent-link", text: u.link })
              : el("a", { "class": "glorp-recent-link", href: u.link, target: "_blank", rel: "noopener noreferrer", text: u.link }),
            el("div", { "class": "glorp-note", text: h.label + " · " + recentTime(u.at, now) }),
            fate ? el("div", { "class": "glorp-note" + (h.off ? " glorp-recent-problem" : ""), text: fate }) : null,
            actions.childNodes.length ? actions : null,
          ]),
        ]));
      });
      // Wakes once, at the next expiry, while the panel is there.
      clearTimeout(recentTimer);
      var next = list.reduce(function (m, u) { return u.expires && (!m || u.expires < m) ? u.expires : m; }, 0);
      if (next) recentTimer = setTimeout(renderRecent, Math.min(next - now + 500, 0x7fffffff));
    });
  }
  // ---- end of Recent uploads
  // ---- ControlC ------------------------------------------------------------------------
  // ControlC (controlc.com) has no public API; this is the one its desktop app (1.2.3) uses,
  // on best behaviour: every request names Glorp (User-Agent, and X-Client for managers that
  // don't let a script set the User-Agent) so ControlC can tell it apart and block it; it pairs
  // as "glorp"; nothing is sent but on a click (connect, upload, disconnect) and the pairing poll
  // while Glorp's settings are open; parts go one at a time; a 401, 403 or 429 stops it without
  // trying again. No cookies go with any of it. Pictures pass the desktop app's own nudity check
  // first (controlcCheck, in a worker), and the checksum the upload ends with is made only for a
  // picture that passed. The token is kept in the script manager's storage (state.local.controlc).
  var CONTROLC = "https://controlc.com";
  var CONTROLC_VERSION = (typeof GM_info !== "undefined" && GM_info.script && GM_info.script.version) || "?";
  var CONTROLC_HEADERS = { "User-Agent": "Glorp/" + CONTROLC_VERSION + " (unofficial ControlC client; +https://strawwaffle.dev/glorp)", "X-Client": "Glorp/" + CONTROLC_VERSION };
  var CONTROLC_TIMES = [[300, "5 minutes"], [3600, "1 hour"], [10800, "3 hours"], [21600, "6 hours"], [43200, "12 hours"], [86400, "1 day"], [172800, "2 days"]];
  var CONTROLC_POLL = 3000, CONTROLC_POLLS = 200; // every 3 s for 10 minutes, as the desktop app
  var CONTROLC_STOP = [401, 403, 429];
  // nsfwjs 2.4.2 (with TensorFlow.js 3.7.0) and its quantized MobileNetV2 model: byte for byte what
  // the desktop app ships. Fetched on the first ControlC upload of a page only, and checked.
  var CONTROLC_FILES = {
    lib: ["https://cdn.jsdelivr.net/npm/nsfwjs@2.4.2/dist/nsfwjs.min.js", "ed166292880456978d31f36cbe5586b7442550cee60da4ce36b567bed4ababc0"],
    topology: ["https://cdn.jsdelivr.net/gh/infinitered/nsfwjs@4.4.0/models/mobilenet_v2/model.json", "11846416217e68bf1eb7b0e651bcfd305973566453c63275bbd16766ab089979"],
    weights: ["https://cdn.jsdelivr.net/gh/infinitered/nsfwjs@4.4.0/models/mobilenet_v2/group1-shard1of1", "8e7dddbb16acacc1bf1601b1b8a761e730ff934b7f2d7771312b2f000e5f5f13"],
  };
  var ccPairing = null; // { code, url, token }
  var ccEmail = null; // from the approval, this page only
  var ccProblem = null;
  function ccInfo() { return state.local.controlc || {}; }
  function ccToken() { return ccInfo().token || null; }
  function ccKeep(changes) { state.local.controlc = Object.assign({}, ccInfo(), changes); save(); }
  function ccTime() { var t = state.local.controlcExpires; return CONTROLC_TIMES.some(function (x) { return x[0] === t; }) ? t : 3600; }
  function ccTimeLabel() { var t = ccTime(); return CONTROLC_TIMES.filter(function (x) { return x[0] === t; })[0][1]; }
  /** What the desktop app sends as its platform on this computer. */
  function ccOsPlatform() {
    var p = ((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "").toLowerCase();
    return /win/.test(p) ? "windows" : /mac/.test(p) ? "macos" : /linux|x11|cros|android/.test(p) ? "linux" : "";
  }
  function ccSend(method, path, o) {
    o = o || {};
    var headers = Object.assign({}, CONTROLC_HEADERS);
    if (o.token) headers.Authorization = "Bearer " + o.token;
    if (o.upload) headers["X-Upload-Token"] = o.upload;
    if (o.json) headers["Content-Type"] = "application/json";
    if (o.bytes) headers["Content-Type"] = "application/octet-stream";
    return new Promise(function (resolve, reject) {
      GM.xmlHttpRequest({
        method: method, url: CONTROLC + path, headers: headers, anonymous: true, timeout: o.bytes ? 180000 : 60000,
        data: o.json ? JSON.stringify(o.json) : o.bytes ? new Blob([o.bytes], { type: "application/octet-stream" }) : undefined,
        onload: function (r) { resolve({ status: r.status, text: r.responseText || "" }); },
        onerror: function () { reject(new Error("Couldn't reach ControlC.")); },
        ontimeout: function () { reject(new Error("ControlC took too long.")); },
      });
    });
  }
  function ccQuietly(method, path, token) { return ccSend(method, path, { token: token }).catch(function () {}); }
  function ccJson(text) { try { var j = JSON.parse(text); return j && typeof j === "object" ? j : null; } catch (e) { return null; } }
  function ccError(text) { var j = ccJson(text); return j && typeof j.error === "string" && j.error.trim() ? j.error.replace(/\s+/g, " ").trim().slice(0, 120) : null; }
  function ccDetail(r) { var e = ccError(r.text); return "HTTP " + r.status + (e ? ": " + e : ""); }
  /** A 401, 403 or 429: stop there. A 401 also ends the connection here. */
  function ccTurnedAway(r) {
    if (r.status === 401) { ccKeep({ token: null }); ccEmail = null; renderControlC(); }
    var err = new Error("ControlC turned Glorp away (" + ccDetail(r) + ")" +
      (r.status === 401 ? ". The connection was ended; connect again in Glorp's settings." : r.status === 429 ? ". Wait a while before trying again." : "."));
    err.turnedAway = true;
    return err;
  }
  function ccCheckAnswer(r) {
    if (r.status >= 200 && r.status < 300) return r;
    if (CONTROLC_STOP.indexOf(r.status) >= 0) throw ccTurnedAway(r);
    throw new Error("ControlC didn't take it (" + ccDetail(r) + ").");
  }
  function ccSettingsOpen() { return !!(panel && panel.classList.contains("active")); }

  /** Pairs as "glorp"; if ControlC won't take that, once more as the desktop app would here, remembered. */
  function ccPair() {
    var platform = ccInfo().platform || "glorp";
    return ccSend("POST", "/api/desktop/pair", { json: { platform: platform } }).then(function (r) {
      if (platform === "glorp" && r.status >= 400 && r.status < 500 && CONTROLC_STOP.indexOf(r.status) < 0 && /platform/i.test(r.text)) {
        var other = ccOsPlatform();
        return ccSend("POST", "/api/desktop/pair", { json: { platform: other } }).then(function (again) {
          if (again.status >= 200 && again.status < 300) ccKeep({ platform: other });
          return again;
        });
      }
      return r;
    }).then(function (r) {
      if (CONTROLC_STOP.indexOf(r.status) >= 0) throw ccTurnedAway(r);
      if (r.status < 200 || r.status >= 300) throw new Error("ControlC couldn't start connecting (" + ccDetail(r) + ").");
      var j = ccJson(r.text);
      if (!j || !/^[a-f0-9]{64}$/.test(j.token || "") || typeof j.code !== "string" || !/^[A-Z0-9-]{4,12}$/.test(j.code) ||
        typeof j.url !== "string" || j.url.indexOf(CONTROLC + "/desktop/connect?id=") !== 0) throw new Error("ControlC's answer wasn't a connection request.");
      return { token: j.token, code: j.code, url: j.url };
    });
  }
  function ccConnect() {
    ccProblem = null;
    var old = ccToken();
    var start = old ? ccQuietly("POST", "/api/desktop/logout", old).then(function () { ccKeep({ token: null }); }) : Promise.resolve();
    return start.then(ccPair).then(function (p) {
      p.polls = 0;
      ccPairing = p;
      renderControlC();
      return new Promise(function (done) { setTimeout(function () { ccPoll(p, done); }, CONTROLC_POLL); });
    }, function (e) { ccProblem = e.message; renderControlC(); });
  }
  function ccPoll(p, done) {
    if (ccPairing !== p) return done();
    // Only while the settings are open: closing them withdraws the request.
    if (!ccSettingsOpen()) { ccCancel(); return done(); }
    var again = function () {
      if (ccPairing !== p) return done();
      if (++p.polls >= CONTROLC_POLLS) { ccCancel("The code expired. Connect again for a new one."); return done(); }
      setTimeout(function () { ccPoll(p, done); }, CONTROLC_POLL);
    };
    ccSend("GET", "/api/desktop/me", { token: p.token }).then(function (r) {
      if (ccPairing !== p) return done();
      if (r.status === 200) {
        ccPairing = null;
        var j = ccJson(r.text);
        ccEmail = j && typeof j.email === "string" ? j.email : null;
        ccKeep({ token: p.token });
        renderControlC();
        return done();
      }
      if (r.status === 403 || r.status === 429) { ccPairing = null; ccProblem = ccTurnedAway(r).message; renderControlC(); return done(); }
      again(); // 401: not approved yet; anything else: ask again, as the desktop app does
    }, again);
  }
  /** Withdraws the request being approved. */
  function ccCancel(why) {
    var p = ccPairing;
    ccPairing = null;
    ccProblem = why || null;
    renderControlC();
    if (p) ccQuietly("POST", "/api/desktop/logout", p.token);
  }
  function ccDisconnect() {
    var token = ccToken();
    ccKeep({ token: null });
    ccEmail = null;
    renderControlC();
    return token ? ccQuietly("POST", "/api/desktop/logout", token) : Promise.resolve();
  }
  function renderControlC() {
    var box = panel && panel.querySelector("#glorp-controlc");
    if (!box) return;
    box.textContent = "";
    box.appendChild(el("p", { "class": "glorp-note", text: "Glorp is an unofficial ControlC client. It connects the way ControlC's desktop app does, " +
      "and ControlC can see and disconnect it on its account page. Before each upload Glorp runs ControlC's own nudity check on the picture, in this browser; ControlC doesn't take pictures it flags." }));
    if (ccToken()) {
      box.appendChild(el("p", {}, [el("strong", { text: "Connected to ControlC" + (ccEmail ? " as " + ccEmail : "") })]));
      box.appendChild(el("div", { "class": "form-group" }, [el("button", { "class": "btn btn-dark", type: "button", text: "Disconnect", onclick: function () { ccDisconnect(); } })]));
    } else if (ccPairing) {
      box.appendChild(el("p", { "class": "glorp-note", text: "On controlc.com, type this code:" }));
      box.appendChild(el("p", { "class": "glorp-cc-code", text: ccPairing.code }));
      box.appendChild(el("div", { "class": "form-group" }, [
        el("a", { "class": "btn btn-dark", href: ccPairing.url, target: "_blank", rel: "noopener noreferrer", text: "Open ControlC" }),
        el("button", { "class": "btn btn-dark", type: "button", text: "Cancel", onclick: function () { ccCancel(); } }),
      ]));
      box.appendChild(el("p", { "class": "glorp-note", text: "Waiting for you to approve on controlc.com…" }));
    } else {
      box.appendChild(el("div", { "class": "form-group" }, [el("button", { "class": "btn btn-dark", type: "button", text: "Connect your ControlC account", onclick: function (e) { e.target.disabled = true; ccConnect(); } })]));
    }
    if (ccProblem) box.appendChild(el("p", { "class": "glorp-note", text: ccProblem }));
  }

  // ---- ControlC's check
  /**
   * As ControlC Desktop 1.2.3 runs it (scan-client.js, scanner/js/nsfw-worker.js): the
   * picture drawn at most 512 px on its longer side, nsfwjs's classify on those pixels
   * (it scales them to 224x224 itself), Porn + Hentai as the score. A GIF: one frame for
   * each second of its running time, the worst counting, stopping at the first at 0.60 or
   * more. It only reports the classes; the caller decides, and refuses on any error.
   */
  function controlcCheck(model, blob) {
    function canvas(w, h) {
      if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
      var c = document.createElement("canvas"); c.width = w; c.height = h; return c;
    }
    function classify(bmp) {
      var scale = Math.min(1, 512 / Math.max(bmp.width, bmp.height));
      var w = Math.max(1, Math.round(bmp.width * scale)), h = Math.max(1, Math.round(bmp.height * scale));
      var ctx = canvas(w, h).getContext("2d");
      ctx.drawImage(bmp, 0, 0, w, h);
      var data = ctx.getImageData(0, 0, w, h);
      if (bmp.close) bmp.close();
      return model.classify(data).then(function (preds) {
        var out = {};
        preds.forEach(function (p) { out[p.className] = p.probability; });
        if (!Number.isFinite(out.Porn) || !Number.isFinite(out.Hentai)) throw new Error("the check gave no score");
        return out;
      });
    }
    function score(c) { return c.Porn + c.Hentai; }
    function sized(w, h, limit) {
      if (w < 8 || h < 8 || w > 12000 || h > 12000 || w * h > limit) throw new Error("the picture is outside ControlC's size limits");
    }
    // Each frame's delay in hundredths of a second; under 2 counts as 10, as browsers play
    // them, and a frame without its own delay keeps the last one, as the desktop app reads them.
    function gifFrames(b) {
      function fail() { throw new Error("the GIF couldn't be read"); }
      if (b.length < 13 || b[0] !== 71 || b[1] !== 73 || b[2] !== 70) fail();
      var width = b[6] | b[7] << 8, height = b[8] | b[9] << 8, delay = 0, delays = [];
      var at = 13 + (b[10] & 128 ? 3 * (1 << ((b[10] & 7) + 1)) : 0);
      function skip() { for (;;) { if (at >= b.length) fail(); var n = b[at++]; if (!n) return; at += n; } }
      while (at < b.length) {
        var kind = b[at++];
        if (kind === 0x3b) break;
        if (kind === 0x21) {
          if (b[at++] === 0xf9 && b[at] === 4) delay = b[at + 2] | b[at + 3] << 8;
          skip();
        } else if (kind === 0x2c) {
          if (at + 9 > b.length) fail();
          var x = b[at] | b[at + 1] << 8, y = b[at + 2] | b[at + 3] << 8, fw = b[at + 4] | b[at + 5] << 8, fh = b[at + 6] | b[at + 7] << 8, packed = b[at + 8];
          if (x + fw > width || y + fh > height) fail();
          at += 9 + (packed & 128 ? 3 * (1 << ((packed & 7) + 1)) : 0) + 1;
          skip();
          delays.push(delay < 2 ? 10 : delay);
        } else fail();
      }
      if (!delays.length) fail();
      return { width: width, height: height, delays: delays };
    }
    async function gif() {
      if (typeof ImageDecoder === "undefined") throw new Error("this browser can't read a GIF's frames");
      var buf = await blob.arrayBuffer();
      var info = gifFrames(new Uint8Array(buf));
      sized(info.width, info.height, 16777216);
      var total = info.delays.reduce(function (a, d) { return a + d; }, 0);
      if (total > 1500) throw new Error("ControlC takes GIFs of up to 15 seconds");
      var dec = new ImageDecoder({ data: buf, type: "image/gif" });
      try {
        await dec.tracks.ready;
        await dec.completed;
        if (dec.tracks.selectedTrack.frameCount !== info.delays.length) throw new Error("the GIF's frames couldn't be counted");
        var worst = null, checked = 0, start = 0, next = 0;
        for (var v = 0; v < info.delays.length && next < total; v++) {
          var end = start + info.delays[v];
          if (next < end) {
            var frame = (await dec.decode({ frameIndex: v })).image;
            var bmp = await createImageBitmap(frame);
            frame.close();
            var c = await classify(bmp);
            checked++;
            if (!worst || score(c) > score(worst)) worst = c;
            if (score(worst) >= 0.6) break;
            while (next < end) next += 100;
          }
          start = end;
        }
        return { classes: worst, frames: checked };
      } finally { dec.close(); }
    }
    if (blob.type === "image/gif") return gif();
    return createImageBitmap(blob).then(function (bmp) {
      try { sized(bmp.width, bmp.height, 40000000); } catch (e) { bmp.close(); throw e; }
      return classify(bmp).then(function (c) { return { classes: c, frames: 1 }; });
    });
  }
  // ---- end of ControlC's check

  /** In the worker: the model from the bytes it's given (already checked), then the picture. */
  function controlcWorker() {
    self.onmessage = function (e) {
      var m = e.data;
      var io = { load: function () { return Promise.resolve({ modelTopology: m.topology, weightSpecs: m.weightSpecs, weightData: m.weights }); } };
      nsfwjs.load(io, { size: 224 }).then(function (model) { return controlcCheck(model, m.picture); })
        .then(function (r) { self.postMessage(r); }, function (err) { self.postMessage({ error: String((err && err.message) || err) }); });
    };
  }
  /**
   * The page's CSP (no 'unsafe-eval') reaches into the worker too, and nsfwjs's bundled GIF readers
   * (ndarray, cwise) compile helpers with new Function as the bundle loads. ControlC's check never uses
   * them (it gives nsfwjs pixels), so in the bundle's own scope Function makes functions that refuse to
   * run; the bundle's bytes stay as checked.
   */
  function controlcNoEval() {
    var refuse = function () { throw new Error("not available under this page's CSP"); };
    var stand = function () { return function () { return refuse; }; };
    stand.prototype = Function.prototype;
    return stand;
  }
  function ccFetchChecked(file) {
    return new Promise(function (resolve, reject) {
      GM.xmlHttpRequest({
        method: "GET", url: file[0], responseType: "arraybuffer", anonymous: true, timeout: 120000,
        onload: function (r) { r.status === 200 && r.response ? resolve(r.response) : reject(new Error("it didn't download (" + r.status + ")")); },
        onerror: function () { reject(new Error("it didn't download")); },
        ontimeout: function () { reject(new Error("it took too long to download")); },
      });
    }).then(function (buf) {
      return crypto.subtle.digest("SHA-256", buf).then(function (d) {
        if (toHex(d) !== file[1]) throw new Error("a download wasn't the file it should be");
        return buf;
      });
    });
  }
  /**
   * Runs the check on [pic] in a worker made for it, ended afterwards: { classes, frames }.
   * destiny.gg's CSP lets the page start workers from blob: URLs (worker-src blob:) but not run
   * fetched scripts or eval, so the worker's one blob is nsfwjs and the check together.
   */
  function controlcRun(pic, say) {
    say("Loading ControlC's nudity check (about 5 MB, once for this page)…");
    return Promise.all([ccFetchChecked(CONTROLC_FILES.lib), ccFetchChecked(CONTROLC_FILES.topology), ccFetchChecked(CONTROLC_FILES.weights)]).then(function (got) {
      var model = JSON.parse(new TextDecoder().decode(got[1]));
      var groups = model.weightsManifest;
      if (!groups || groups.length !== 1 || groups[0].paths.length !== 1) throw new Error("the model isn't the one expected");
      say("Checking the picture as ControlC's app does…");
      var code = new Blob(["(function (Function) {\n", got[0], "\n}).call(self, (" + controlcNoEval.toString() + ")());\nvar controlcCheck = " + controlcCheck.toString() +
        ";\n(" + controlcWorker.toString() + ")();\n"], { type: "text/javascript" });
      var url = URL.createObjectURL(code);
      return new Promise(function (resolve, reject) {
        var worker;
        try { worker = new Worker(url); } catch (e) { URL.revokeObjectURL(url); throw new Error("the check couldn't start in this browser"); }
        var timer = setTimeout(function () { finish(new Error("it took too long")); }, 60000);
        function finish(err, value) { clearTimeout(timer); worker.terminate(); URL.revokeObjectURL(url); err ? reject(err) : resolve(value); }
        worker.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); finish(new Error("the check couldn't start in this browser" + (e && e.message ? ": " + e.message : ""))); };
        worker.onmessage = function (e) { var r = e.data || {}; r.error ? finish(new Error(r.error)) : finish(null, r); };
        worker.postMessage({ topology: model.modelTopology, weightSpecs: groups[0].weights, weights: got[2], picture: new Blob([pic.bytes], { type: MIME[pic.format] }) });
      });
    });
  }
  /** MD5, for the checksum ControlC's upload ends with (Web Crypto has none). */
  function md5Hex(input) {
    var n = input.length, len = ((n + 8) >>> 6 << 6) + 64, b = new Uint8Array(len), v = new DataView(b.buffer);
    b.set(input); b[n] = 0x80;
    v.setUint32(len - 8, (n * 8) >>> 0, true); v.setUint32(len - 4, Math.floor(n / 536870912), true);
    var K = [], S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21], M = new Int32Array(16);
    for (var i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0;
    var a0 = 0x67452301, b0 = 0xefcdab89 | 0, c0 = 0x98badcfe | 0, d0 = 0x10325476;
    for (var off = 0; off < len; off += 64) {
      for (var j = 0; j < 16; j++) M[j] = v.getInt32(off + 4 * j, true);
      var A = a0, B = b0, C = c0, D = d0;
      for (i = 0; i < 64; i++) {
        var F, g;
        if (i < 16) { F = (B & C) | (~B & D); g = i; } else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
        else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; } else { F = C ^ (B | ~D); g = (7 * i) % 16; }
        F = (F + A + K[i] + M[g]) | 0; A = D; D = C; C = B;
        var s = S[(i >> 4) * 4 + (i & 3)];
        B = (B + ((F << s) | (F >>> (32 - s)))) | 0;
      }
      a0 = (a0 + A) | 0; b0 = (b0 + B) | 0; c0 = (c0 + C) | 0; d0 = (d0 + D) | 0;
    }
    var out = new DataView(new ArrayBuffer(16));
    [a0, b0, c0, d0].forEach(function (x, k) { out.setInt32(4 * k, x, true); });
    return toHex(out.buffer);
  }
  /** The checksum the desktop app sends once the check has passed: MD5 of "hash:" and the picture. */
  function ccChecksum(bytes) {
    var prefix = new TextEncoder().encode("hash:"), all = new Uint8Array(prefix.length + bytes.length);
    all.set(prefix); all.set(bytes, prefix.length);
    return md5Hex(all);
  }
  /** ControlC's desktop app's size limits. */
  function ccLimits(pic) {
    var gif = pic.format === "GIF";
    if (pic.width < 8 || pic.height < 8) return "ControlC takes pictures of at least 8×8 pixels.";
    if (pic.width > 12000 || pic.height > 12000) return "ControlC takes pictures of up to 12000 pixels a side.";
    if (pic.width * pic.height > (gif ? 16777216 : 40000000)) return "ControlC takes pictures of up to " + (gif ? "16.7" : "40") + " million pixels.";
    return null;
  }
  function ccWait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  /**
   * Checks [pic], then uploads it: the link. [say] shows how far it got. [run] is the check
   * (controlcRun); the checksum is made from its verdict only.
   */
  function controlcUpload(pic, say, run) {
    var token = ccToken();
    if (!token) return Promise.reject(new Error("Connect your ControlC account first, in Glorp's settings under Uploads."));
    var limit = ccLimits(pic);
    if (limit) return Promise.reject(new Error(limit));
    var id = null, upload = null, completed = false;
    return (run || controlcRun)(pic, say).then(function (r) {
      var c = (r && r.classes) || {};
      var score = c.Porn + c.Hentai;
      if (!Number.isFinite(score)) throw new Error("Glorp couldn't run ControlC's nudity check (it gave no score), so nothing was uploaded.");
      if (score >= 0.6) { var flagged = new Error("ControlC doesn't take this picture: its nudity check flagged it. Nothing was uploaded."); flagged.final = true; throw flagged; }
      return ccChecksum(pic.bytes);
    }, function (e) {
      throw new Error("Glorp couldn't run ControlC's nudity check (" + ((e && e.message) || "it failed") + "), so nothing was uploaded.");
    }).then(function (checksum) {
      say("Uploading to ControlC…");
      return ccSend("POST", "/api/media/init", { token: token, json: { expires: ccTime(), files: [{ name: "picture." + EXT[pic.format], size: pic.bytes.length, type: MIME[pic.format] }] } }).then(function (r) {
        ccCheckAnswer(r);
        var j = ccJson(r.text), f = j && Array.isArray(j.files) && j.files[0];
        if (!f || !/^[A-Za-z0-9]{7}$/.test(f.id || "") || !(f.partSize > 0) || Math.floor(f.partSize) !== f.partSize ||
          typeof f.deleteToken !== "string" || !f.deleteToken || Math.ceil(pic.bytes.length / f.partSize) > 10000) throw new Error("ControlC's answer didn't say where the picture goes.");
        id = f.id; upload = f.deleteToken;
        var parts = [];
        var next = function (n, offset) {
          if (offset >= pic.bytes.length) return Promise.resolve(parts);
          var end = Math.min(offset + f.partSize, pic.bytes.length);
          return ccSend("PUT", "/api/media/" + id + "/part/" + n, { token: token, upload: upload, bytes: pic.bytes.subarray(offset, end) }).then(function (pr) {
            ccCheckAnswer(pr);
            var pj = ccJson(pr.text);
            if (!pj) throw new Error("ControlC's answer to a part wasn't readable.");
            parts.push(pj);
            say("Uploading to ControlC… " + Math.round(end * 100 / pic.bytes.length) + "%");
            return next(n + 1, end);
          });
        };
        return next(1, 0);
      }).then(function (parts) {
        return ccSend("POST", "/api/media/" + id + "/complete", { token: token, upload: upload, json: { parts: parts, scanChecksum: checksum } });
      }).then(function (r) {
        ccCheckAnswer(r);
        completed = true;
        var j = ccJson(r.text);
        if (!j || typeof j.url !== "string" || !/^\/[iv]\/[A-Za-z0-9]{7}$/.test(j.url)) throw new Error("ControlC gave back something that isn't one of its links.");
        say("ControlC is checking the picture…");
        return ccModerated(id, token, 2).then(function () { return CONTROLC + j.url; });
      }).catch(function (e) {
        // Taken away again, as the desktop app does, unless ControlC turned Glorp away.
        if (id && !completed && !e.turnedAway) ccQuietly("DELETE", "/api/desktop/files/" + id, token);
        throw e;
      });
    });
  }
  /** Asks [left] times, 3 s apart, whether ControlC's own check kept it; still checking after that, the link goes. */
  function ccModerated(id, token, left) {
    if (!left) return Promise.resolve();
    return ccWait(CONTROLC_POLL).then(function () { return ccSend("GET", "/api/media/status/" + id, { token: token }); }).then(function (r) {
      var rejected = new Error("ControlC's own check rejected the picture and removed it, so there's no link to post.");
      rejected.final = true;
      if (r.status === 404) throw rejected;
      ccCheckAnswer(r);
      var j = ccJson(r.text);
      if (j && j.status === "approved") return;
      if (j && j.status === "rejected") throw rejected;
      return ccModerated(id, token, left - 1);
    }, function (e) { if (e.turnedAway) throw e; });
  }
  // ---- end of ControlC
  /** Puts [text] into chat's message box at the cursor, with spaces around it as needed; { piece, at }: what went in where. */
  function insertIntoInput(input, text) {
    var v = input.value, start = input.selectionStart != null ? input.selectionStart : v.length, end = input.selectionEnd != null ? input.selectionEnd : start;
    var before = v.slice(0, start), after = v.slice(end);
    var piece = (before && !/\s$/.test(before) ? " " : "") + text + (after && !/^\s/.test(after) ? " " : (after ? "" : " "));
    input.value = before + piece + after;
    var at = (before + piece).length;
    input.setSelectionRange(at, at);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus();
    return { piece: piece, at: before.length };
  }
  /**
   * The video part of the upload dialog: where to cut it, and whether to keep
   * its sound. [onChange] runs whenever what Upload would do changes; [limit]() is the most the chosen host takes.
   * { node, ready(): false while it can't upload as set, changed(), make(say): a promise of the edited, cleaned video, end() }.
   */
  function videoTrimmer(pic, shown, onChange, limit) {
    var dur = 0, keys = null, tools = null, probing = null, problem = "";
    var start = 0, end = 0, mute = pic.sound && state.local.uploadMute === true;
    // Whether a start between key frames moves back (keeping a little more) or forward; as last time, back at first.
    var early = state.local.uploadCutLater !== true;
    // Or exactly where chosen, by converting the video: on by default for a part up to
    // EXACT_CUT_AUTO seconds, until picked either way in this dialog.
    var exactPick = null;
    var pickExact = el("input", { type: "radio", name: "glorp-up-from" });
    var pickEarly = el("input", { type: "radio", name: "glorp-up-from" }), pickLate = el("input", { type: "radio", name: "glorp-up-from" });
    var exactText = el("span"), earlyText = el("span"), lateText = el("span");
    var picks = el("div", { "class": "glorp-up-from", hidden: "" }, [
      el("label", {}, [pickExact, exactText]),
      el("label", {}, [pickEarly, earlyText]),
      el("label", {}, [pickLate, lateText]),
    ]);
    pickExact.addEventListener("change", function () { exactPick = true; render(); });
    [pickEarly, pickLate].forEach(function (r) {
      r.addEventListener("change", function () {
        exactPick = false;
        early = pickEarly.checked; state.local.uploadCutLater = !early; save();
        render();
      });
    });
    var a = el("input", { type: "range", min: "0", max: "1", step: "0.05", value: "0", "aria-label": "Start of the part to upload", disabled: "" });
    var b = el("input", { type: "range", min: "0", max: "1", step: "0.05", value: "1", "aria-label": "End of the part to upload", disabled: "" });
    var sel = el("div", { "class": "glorp-up-sel" });
    var times = el("p", { "class": "glorp-up-times", text: "Reading the video…" });
    var note = el("p", { "class": "glorp-note" });
    var sound = pic.sound
      ? el("label", { "class": "glorp-up-mute" }, [el("input", { type: "checkbox" }), " Take the sound out"])
      : el("p", { "class": "glorp-note", text: "No sound" });
    if (pic.sound) {
      var box = sound.querySelector("input");
      box.checked = mute;
      box.addEventListener("change", function () {
        mute = box.checked; state.local.uploadMute = mute; save();
        if (mute) shown.muted = true;
        render();
      });
    }
    var node = el("div", { "class": "glorp-up-video" }, [el("div", { "class": "glorp-up-trim" }, [sel, a, b]), times, picks, note, sound]);
    function grabThumb() {
      try {
        var scale = Math.min(1, 96 / Math.max(shown.videoWidth, shown.videoHeight));
        var c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(shown.videoWidth * scale)); c.height = Math.max(1, Math.round(shown.videoHeight * scale));
        c.getContext("2d").drawImage(shown, 0, 0, c.width, c.height);
        pic.thumb = c.toDataURL("image/jpeg", 0.7);
      } catch (e) { /* no thumbnail, then */ }
    }
    function setDuration(d) {
      if (!(d > 0) || !isFinite(d)) return;
      dur = d; end = end && end < d ? end : d;
      [a, b].forEach(function (r) { r.max = String(d); r.removeAttribute("disabled"); });
      b.value = String(end);
      render();
    }
    function trimmed() { return start > 0.05 || (dur && end < dur - 0.05); }
    function changed() { return trimmed() || (mute && pic.sound); }
    /** The start falls between key frames, so copying can't start exactly there. */
    function between() {
      var back = keys && trimmed() ? cutStart(keys, start, end, true) : null;
      return back !== null && start - back > 0.05;
    }
    function exact() { return between() && (exactPick !== null ? exactPick : end - start <= EXACT_CUT_AUTO); }
    function from() { return keys && trimmed() && !exact() ? cutStart(keys, start, end, early) : start; }
    function estimate() { var f = from(); return dur ? pic.bytes.length * ((end - (f === null ? start : f)) / dur) : pic.bytes.length; }
    function render() {
      var at = dur ? start / dur * 100 : 0, to = dur ? end / dur * 100 : 100;
      sel.style.left = at + "%"; sel.style.width = Math.max(0, to - at) + "%";
      if (!dur) { onChange(); return; }
      var cut = from();
      // A start between key frames: say both places it can start, and let either be picked.
      var back = keys && trimmed() ? cutStart(keys, start, end, true) : null, on = keys && trimmed() ? cutStart(keys, start, end, false) : null;
      var apart = between(), exactly = exact();
      picks.hidden = !apart;
      if (apart) {
        exactText.textContent = " Exactly from " + clock(start) + ", by converting the video (slower, a little quality lost)";
        earlyText.textContent = " From " + clock(back) + ", keeping " + (start - back).toFixed(1) + " s before your start";
        lateText.textContent = on === null ? " No later point to start at in this part" : " From " + clock(on) + ", leaving out " + (on - start).toFixed(1) + " s after your start";
        pickLate.disabled = on === null;
        if (on === null && !early) { early = true; if (!exactly) cut = back; }
        pickExact.checked = exactly; pickEarly.checked = !exactly && early; pickLate.checked = !exactly && !early;
      }
      times.textContent = trimmed() ? "Part: " + clock(start) + " to " + clock(end) + " (" + (end - start).toFixed(1) + " s)" : "The whole video, " + clock(dur);
      note.textContent = problem
        || (trimmed() && keys && cut === null ? "There's no point to cut at in this part. Choose a longer part." : "")
        || (apart && !exactly ? "Without converting, a video can only start at a key frame. The end is exact." : "")
        || (exactly ? "Converting takes a while for a long or large video. About " + sizeText(estimate()) + " once cut, roughly." : "")
        || (trimmed() && !keys ? "Finding where it can be cut…" : "")
        || (estimate() > limit() ? (changed() ? "About " + sizeText(estimate()) + ": still over " + sizeText(limit()) + ". Choose a shorter part." : "Over " + sizeText(limit()) + ". Choose a shorter part to upload it.") : "")
        || (trimmed() ? "About " + sizeText(estimate()) + " once cut." : "");
      onChange();
    }
    function load() {
      if (!probing) {
        probing = videoEditor().then(function (t) {
          tools = t;
          return t.ask({ op: "probe", file: new Blob([pic.bytes], { type: MIME[pic.format] }) });
        }).then(function (r) {
          keys = r.keys;
          if (!dur) setDuration(r.duration);
          render();
        }, function (e) {
          problem = "The video tools couldn't load (" + ((e && e.message) || e) + "), so it can only be uploaded whole.";
          a.disabled = b.disabled = true;
          start = 0; end = dur;
          render();
          throw e;
        });
      }
      return probing;
    }
    a.addEventListener("input", function () {
      start = Math.min(Number(a.value), end - 0.5); a.value = String(start);
      shown.currentTime = start; load().catch(function () { /* said in the note */ }); render();
    });
    b.addEventListener("input", function () {
      end = Math.max(Number(b.value), start + 0.5); b.value = String(end);
      shown.currentTime = Math.max(start, end - 1); load().catch(function () { /* said in the note */ }); render();
    });
    // The preview plays only the part, and the list's thumbnail is its first frame.
    shown.addEventListener("timeupdate", function () { if (trimmed() && (shown.currentTime > end || shown.currentTime < start - 0.3)) shown.currentTime = start; });
    shown.addEventListener("seeked", function () { if (Math.abs(shown.currentTime - start) < 0.2) grabThumb(); });
    shown.addEventListener("loadeddata", grabThumb, { once: true });
    shown.addEventListener("loadedmetadata", function () { if (isFinite(shown.duration)) setDuration(shown.duration); else load().catch(function () {}); });
    if (mute) shown.muted = true;
    return {
      node: node,
      changed: changed,
      ready: function () {
        if (!dur) return pic.bytes.length <= limit();
        if (trimmed() && keys && from() === null) return false;
        return estimate() <= limit() * 1.1 && (!changed() || !problem);
      },
      make: function (say) {
        var converting = exact();
        say(converting ? "Converting the video…" : "Cutting the video…");
        return load().then(function () {
          // From the key frame itself, so the file's first frame is at 0 (or exactly, when converting).
          var at = trimmed() ? from() : 0;
          if (at === null) throw new StripError("There's no point to cut at in this part. Choose a longer part.");
          return tools.ask(
            { op: "edit", file: new Blob([pic.bytes], { type: MIME[pic.format] }), format: pic.format, start: at, end: trimmed() ? end : dur, mute: !!(mute && pic.sound), exact: converting },
            converting ? function (p) { say("Converting the video… " + Math.round(p * 100) + "%"); } : null
          );
        }).then(function (r) {
          return cleanVideo(new Uint8Array(r.bytes));
        }).then(function (out) {
          if (out.bytes.length > limit()) throw new StripError("It's " + sizeText(out.bytes.length) + " once cut, still over " + sizeText(limit()) + ". Choose a shorter part.");
          out.thumb = pic.thumb;
          out.removed = pic.removed;
          return out;
        });
      },
      end: function () { if (tools) tools.end(); },
    };
  }
  var uploadDialog = null;
  function closeUploadDialog() {
    if (!uploadDialog) return;
    if (uploadDialog._abort) uploadDialog._abort();
    if (uploadDialog._url) URL.revokeObjectURL(uploadDialog._url);
    if (uploadDialog._close) uploadDialog._close();
    uploadDialog.remove(); uploadDialog = null;
  }
  /** The page the dialog and the drop cover go on: bigscreen's own around chat's frame (as the lightbox), else chat's. */
  function uploadDoc() {
    try { if (window.top !== window && window.top.document.body && window.top.location.hostname === location.hostname) return window.top.document; } catch (e) { /* another site's page */ }
    return document;
  }
  function showUploadDialog(dialog) {
    var doc = uploadDoc();
    if (doc !== document && !doc.getElementById("glorp-upload-style")) {
      var st = doc.createElement("style"); st.id = "glorp-upload-style"; st.textContent = UPLOAD_CSS;
      (doc.head || doc.documentElement).appendChild(st);
    }
    doc.body.appendChild(dialog);
  }
  /** [h]'s privacy line (hostPrivacy) and links to its site and terms (hostPages), as a note. */
  function hostAbout(h, tag, kind) {
    var links = hostPages(h).map(function (l) { return el("a", { href: l.href, target: "_blank", rel: "noopener noreferrer", text: l.text, tip: l.tip }); });
    var parts = [hostPrivacy(h, kind)];
    links.forEach(function (a, i) { parts.push(i ? " · " : " "); parts.push(a); });
    return el(tag || "p", { "class": "glorp-note glorp-host-about" }, parts);
  }
  /** [h]'s tags (hostTags) as small labels. */
  function tagsNode(h, expiry) {
    return el("span", { "class": "glorp-tags" }, hostTags(h, expiry, hostKey(h)).map(function (t) { return el("span", { "class": "glorp-tag", text: t }); }));
  }
  function mbText(n) { return (n / 1048576).toFixed(1); }
  // After an upload's link goes into the message: "Link added · Undo" just above chat's
  // message box for 10 s. Undo takes that link out again (takeOutLink); the upload stays up.
  var undoNote = null, undoTimer = 0;
  function offerUndo(input, link, put) {
    if (undoNote) undoNote.remove();
    clearTimeout(undoTimer);
    var note = null;
    var gone = function () { clearTimeout(undoTimer); if (note && note.isConnected) note.remove(); if (undoNote === note) undoNote = null; };
    note = el("div", { id: "glorp-undo", role: "status" }, [
      el("span", { text: "Link added" }), el("span", { "aria-hidden": "true", text: " · " }),
      el("button", { type: "button", text: "Undo", onclick: function () {
        var out = takeOutLink(input.value, link, put && put.piece, put ? put.at : input.value.length);
        gone();
        if (!out) return;
        input.value = out.value;
        input.setSelectionRange(out.at, out.at);
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.focus();
        diag("upload", "Undo: taken out of the message");
      } }),
    ]);
    var r = input.getBoundingClientRect();
    note.style.left = Math.max(4, Math.round(r.left)) + "px";
    // Above the box, as chat has it at the bottom; below it where there's no room above.
    if (r.top > 40) note.style.bottom = Math.round(window.innerHeight - r.top + 6) + "px";
    else note.style.top = Math.round(r.bottom + 6) + "px";
    undoNote = note;
    document.body.appendChild(note);
    undoTimer = setTimeout(gone, 10000);
  }
  function askToUpload(file, input) {
    closeUploadDialog();
    // Where this one goes: the usual host and time, changeable in the dialog for this upload only.
    var choice = { id: uploadHostId() };
    choice.code = (uploadExpiry(uploadHost(choice.id)) || {}).code;
    var host = function () { return uploadHost(choice.id); };
    var expiry = function () { var h = host(); return h.expiries && h.expiries.length ? hostExpiry(h, choice.code) : null; };
    var hostsRead = checkHostsRemote();
    var body = el("div", { "class": "glorp-up-body" }, [el("p", { "class": "glorp-note", text: "Removing hidden details…" })]);
    var buttons = el("div", { "class": "glorp-up-buttons" });
    var title = el("h4", { text: "Upload this?" });
    uploadDialog = el("div", { id: "glorp-upload", role: "dialog", "aria-label": "Upload this?" }, [
      el("div", { "class": "glorp-up-card" }, [title, body, buttons]),
    ]);
    var dialog = uploadDialog;
    uploadDialog.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.stopPropagation(); closeUploadDialog(); input.focus(); } });
    showUploadDialog(uploadDialog);
    // Closing the dialog also stops an upload under way (closeUploadDialog).
    var cancel = el("button", { type: "button", "class": "btn btn-dark", text: "Cancel", onclick: function () { closeUploadDialog(); input.focus(); } });
    buttons.appendChild(cancel);
    prepareUpload(file).then(function (pic) {
      if (dialog !== uploadDialog) return;
      var what = uploadKind(pic), whats = kindName(what, true);
      title.textContent = "Upload this " + kindName(what) + "?";
      uploadDialog.setAttribute("aria-label", title.textContent);
      var url = URL.createObjectURL(new Blob([pic.bytes], { type: MIME[pic.format] }));
      uploadDialog._url = url;
      var dims = el("span", { text: "" });
      var shown;
      var trim = null;
      if (pic.video) {
        shown = el("video", { "class": "glorp-up-img", src: url, controls: "", muted: "", loop: "", playsinline: "", preload: "auto", "aria-label": "The video to upload" });
        shown.muted = true;
        shown.addEventListener("loadedmetadata", function () { dims.textContent = shown.videoWidth + "×" + shown.videoHeight + " "; });
      } else if (pic.audio) {
        shown = el("audio", { "class": "glorp-up-audio", src: url, controls: "", preload: "metadata", "aria-label": "The sound file to upload" });
        shown.addEventListener("loadedmetadata", function () { if (isFinite(shown.duration)) dims.textContent = clock(shown.duration) + " "; });
      } else if (what === "text") {
        shown = el("pre", { "class": "glorp-up-text", tabindex: "0", "aria-label": "The text to upload", text: pic.text.slice(0, 5000) + (pic.text.length > 5000 ? "\n…" : "") });
      } else {
        shown = el("img", { "class": "glorp-up-img", src: url, alt: "The picture to upload" });
        shown.addEventListener("load", function () { dims.textContent = shown.naturalWidth + "×" + shown.naturalHeight + " "; });
      }
      body.textContent = "";
      body.appendChild(shown);
      body.appendChild(el("p", {}, [dims, el("span", { text: pic.format + ", " + sizeText(pic.bytes.length) })]));
      body.appendChild(el("p", { text: what === "text" ? "It goes up as written; the file's name doesn't." : removedText(pic.removed) }));
      var go = el("button", { type: "button", "class": "btn btn-dark glorp-up-go", text: "Upload" });
      var hostBox = el("div", { "class": "glorp-up-host" });
      var offerBox = el("div", { "class": "glorp-up-offer" }); // too big for the host, or the host is off: another that takes it
      var status = el("p", { "class": "glorp-note", role: "status" });
      var bar = el("progress", { max: "1" }), barText = el("span");
      var progress = el("div", { "class": "glorp-up-progress", hidden: "" }, [bar, barText]);
      var altBox = el("div", { "class": "glorp-up-offer" }); // after a failure: "Upload to … instead"
      var busy = false, picker = false, said = "", made = null;
      // A host that doesn't take this kind (ControlC and videos): the next one that does, for this upload.
      if (!hostTakes(host(), what)) {
        var other = nextHost(choice.id, what, pic.bytes.length) || nextHost(choice.id, what, 0);
        if (other) {
          said = host().label + " doesn't take " + whats + ", so this one goes to " + other.label + ".";
          choice.id = other.id; choice.code = (uploadExpiry(other) || {}).code;
        }
      }
      var otherButton = function (h, now) {
        return el("button", { type: "button", "class": "btn btn-dark glorp-up-other", text: "Upload to " + h.label + " instead", onclick: function () {
          pickHost(h);
          if (now) start(); else go.focus();
        } });
      };
      function pickHost(h) {
        choice.id = h.id; choice.code = (uploadExpiry(h) || {}).code;
        said = ""; status.textContent = ""; altBox.textContent = "";
        renderHost();
      }
      function update() {
        var h = host(), size = pic.bytes.length;
        var over = size > hostLimit(h) && !(trim && trim.changed());
        offerBox.textContent = "";
        if (!busy && (over || !hostUsable(h))) {
          if (over && !trim) offerBox.appendChild(el("p", { "class": "glorp-up-warn", text: "It's " + sizeText(size) + "; " + h.label + " takes up to " + sizeText(hostLimit(h)) + "." }));
          var alt = nextHost(h.id, what, size);
          if (alt && !altBox.childNodes.length) offerBox.appendChild(otherButton(alt, false));
        }
        go.disabled = busy || !hostUsable(h) || !hostTakes(h, what) || (trim ? !trim.ready() : over);
      }
      function renderHost() {
        var h = host(), exp = expiry();
        var focused = hostBox.contains(hostBox.ownerDocument.activeElement) ? hostBox.ownerDocument.activeElement.getAttribute("data-k") : null;
        hostBox.textContent = "";
        var line = el("button", { type: "button", "class": "glorp-up-line", "data-k": "line", "aria-expanded": String(picker), tip: "Upload this one somewhere else",
          onclick: function () { picker = !picker; renderHost(); } }, [hostLine(h, exp, what) + " ", el("span", { "aria-hidden": "true", text: "▾" })]);
        line.disabled = busy;
        hostBox.appendChild(el("p", {}, [line]));
        hostBox.appendChild(hostAbout(h, null, what));
        if (said) hostBox.appendChild(el("p", { "class": "glorp-note", text: said }));
        if (picker && !busy) {
          var hostSel = el("select", { "aria-label": "Upload to", "data-k": "host", onchange: function () { pickHost(uploadHost(hostSel.value)); } });
          uploadHosts().filter(function (x) { return x.flow !== "gone" && (hostTakes(x, "picture") || hostTakes(x, what)); }).forEach(function (x) {
            var ok = hostUsable(x) && hostTakes(x, what);
            var o = el("option", { value: x.id, text: x.label + (ok ? "" : x.off ? " (switched off)" : !hostTakes(x, what) ? " (no " + whats + ")" : " (not available)") });
            o.disabled = !ok && x.id !== h.id;
            if (x.id === h.id) o.selected = true;
            hostSel.appendChild(o);
          });
          var row = el("div", { "class": "glorp-up-pick" }, [hostSel]);
          if (exp) {
            var timeSel = el("select", { "aria-label": "Delete after", "data-k": "time", onchange: function () { choice.code = timeSel.value; renderHost(); } });
            h.expiries.forEach(function (t) { var o = el("option", { value: t.code, text: "deleted after " + t.label }); if (t.code === exp.code) o.selected = true; timeSel.appendChild(o); });
            row.appendChild(timeSel);
          }
          hostBox.appendChild(row);
          hostBox.appendChild(el("p", {}, [tagsNode(h, exp)]));
          if (h.keepsNote && !hostKey(h)) hostBox.appendChild(el("p", { "class": "glorp-note", text: h.keepsNote }));
          hostBox.appendChild(el("p", { "class": "glorp-note", text: "For this upload only. Where uploads usually go is in Glorp's settings." }));
        }
        if (h.off) hostBox.appendChild(el("p", { "class": "glorp-up-warn", text: hostOffNote(h) }));
        if (h.flow === "controlc") {
          hostBox.appendChild(el("p", { "class": "glorp-note", text: "Glorp runs ControlC's own nudity check on it first, in this browser; ControlC doesn't take pictures it flags." }));
          if (!ccToken()) hostBox.appendChild(el("p", { "class": "glorp-note" }, ["Connect your ControlC account first, in Glorp's settings under ",
            el("a", { href: "#", text: "Uploads", onclick: function (e) { e.preventDefault(); closeUploadDialog(); openSettings("upload"); } }), "."]));
        }
        if (focused) { var back = hostBox.querySelector("[data-k=" + focused + "]"); if (back) back.focus(); }
        update();
      }
      function start() {
        var h = host(), exp = expiry();
        if (busy || !hostUsable(h)) return;
        busy = true; picker = false;
        go.textContent = "Uploading…"; status.textContent = ""; altBox.textContent = "";
        renderHost();
        var say = function (text) { status.textContent = text; };
        var size = sizeBucket((pic.bytes && pic.bytes.byteLength) || 0);
        var edited = !!(trim && trim.changed());
        diag("upload", h.id + ", " + what + (edited ? " (cut)" : "") + ", " + size + ": started");
        (!edited ? Promise.resolve(pic) : made ? Promise.resolve(made) : trim.make(say).then(function (out) { made = out; return out; })).then(function (final) {
          if (dialog !== uploadDialog) throw uploadError(h, "canceled");
          if (h.flow === "controlc") return controlcUpload(final, say).then(function (link) { return { link: link, pic: final }; });
          say("");
          progress.hidden = false;
          bar.removeAttribute("value");
          barText.textContent = "Uploading " + sizeText(final.bytes.length) + "…";
          var key = hostKey(h);
          var job = uploadPicture(final, h, { expiry: exp, key: key, progress: function (sent, total) {
            bar.value = sent / total;
            barText.textContent = mbText(sent) + " / " + mbText(total) + " MB";
          } });
          dialog._abort = job.abort;
          return job.promise.then(function (up) { up.pic = final; up.account = !!key; return up; });
        }).then(function (up) {
          dialog._abort = null;
          diag("upload", h.id + ", " + size + ": ok");
          // Closed meanwhile (ControlC's can't be stopped): it's up, but nothing goes into the message.
          if (dialog === uploadDialog) {
            closeUploadDialog();
            offerUndo(input, up.link, insertIntoInput(input, up.link));
          }
          addRecent(h.id, up, keptMs(h, exp), up.pic);
        }).catch(function (e) {
          dialog._abort = null;
          if (e && e.canceled) { diag("upload", h.id + ", " + size + ": canceled"); return; }
          diag("upload", h.id + ", " + size + ": failed" + (e && e.status ? " (" + e.status + ")" : e && e.final ? " (refused by the host's check)" : ""));
          if (dialog !== uploadDialog) return;
          busy = false;
          progress.hidden = true;
          status.textContent = (e && e.message) || "The upload failed.";
          // Flagged, or removed by ControlC: trying again won't change that, nor will another host.
          if (e && e.final && e.kind !== "off") go.remove();
          else {
            go.textContent = "Retry";
            var alt = nextHost(h.id, what, (made || pic).bytes.length);
            if (alt) altBox.appendChild(otherButton(alt, true));
          }
          renderHost();
        });
      }
      if (pic.video) {
        trim = videoTrimmer(pic, shown, function () { made = null; update(); }, function () { return hostLimit(host()); });
        uploadDialog._close = trim.end;
        body.insertBefore(trim.node, body.children[1]);
      }
      body.appendChild(hostBox);
      body.appendChild(offerBox);
      body.appendChild(el("p", { "class": "glorp-note", text: "Anyone with the link can see it. The link goes into your message; nothing is sent until you send it." }));
      body.appendChild(progress);
      body.appendChild(status);
      body.appendChild(altBox);
      go.addEventListener("click", function () { start(); });
      buttons.insertBefore(go, cancel);
      renderHost();
      // A host switched off since the last look (read as the dialog opened).
      hostsRead.then(function (changed) { if (changed && dialog === uploadDialog && !busy) renderHost(); });
      if (!go.disabled) go.focus(); else cancel.focus();
    }).catch(function (e) {
      if (dialog !== uploadDialog) return;
      body.textContent = "";
      body.appendChild(el("p", { text: (e && e.message) || "This can't be uploaded." }));
    });
  }
  /** Whether pasted text is only where files are (file:///… or /home/…/clip.webm), as Firefox on Linux pastes a file copied in a file manager. */
  function isFileLocation(text) {
    var lines = String(text || "").trim().split(/\r?\n/).filter(function (l) { return l && l.charAt(0) !== "#"; });
    return lines.length > 0 && lines.every(function (l) {
      return /^file:\/\/\S+$/i.test(l.trim()) || /^\/[^\n]+\.(?:png|jpe?g|gif|webp|webm|mp4|mp3|m4a|ogg|opus|wav|flac|txt|csv|log|md)$/i.test(l.trim());
    });
  }
  /** Says the browser gave only the file's location, and to drag it in instead. */
  function askToDrag(input) {
    closeUploadDialog();
    var ok = el("button", { type: "button", "class": "btn btn-dark glorp-up-go", text: "OK", onclick: function () { closeUploadDialog(); input.focus(); } });
    uploadDialog = el("div", { id: "glorp-upload", role: "dialog", "aria-label": "Drag the file in instead" }, [
      el("div", { "class": "glorp-up-card" }, [
        el("h4", { text: "Drag the file in instead" }),
        el("div", { "class": "glorp-up-body" }, [
          el("p", { text: "Your browser pasted where the file is, not the file itself, and a web page can't open a file from where it is." }),
          el("p", { text: "Drag it from your file manager onto chat, and Glorp offers to upload it." }),
        ]),
        el("div", { "class": "glorp-up-buttons" }, [ok]),
      ]),
    ]);
    uploadDialog.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.stopPropagation(); closeUploadDialog(); input.focus(); } });
    showUploadDialog(uploadDialog);
    ok.focus();
  }
  function watchPaste() {
    var input = document.getElementById("chat-input-control");
    if (!input || input._glorpPaste) return;
    input._glorpPaste = true;
    input.addEventListener("paste", function (e) {
      if (!uploadsOn()) return;
      var data = e.clipboardData;
      if (!data) return;
      var items = data.items || [], file = null, picture = null;
      for (var k = 0; k < items.length; k++) {
        if (items[k].kind !== "file") continue;
        var f = items[k].getAsFile();
        if (!f) continue;
        if (/^image\//.test(items[k].type)) { picture = f; break; }
        if (!file) file = f;
      }
      file = picture || file || (data.files && data.files[0]) || null;
      if (file) { e.preventDefault(); askToUpload(file, input); return; }
      if (isFileLocation(data.getData("text/uri-list") || data.getData("text/plain"))) { e.preventDefault(); askToDrag(input); }
    });
  }
  // The paperclip in chat's message box: a file picker for the same upload as a paste.
  // With uploads off, it opens their settings (and the note on what uploading does).
  function mountUploadButton() {
    var wrap = document.getElementById("chat-input-wrap"), input = document.getElementById("chat-input-control");
    if (!wrap || !input || document.getElementById("chat-glorp-upload-btn")) return;
    var picker = el("input", { type: "file", accept: "image/*,video/mp4,video/webm,audio/*,.m4a,.opus,.txt,.csv,.log,.md", hidden: "", onchange: function () {
      var file = picker.files && picker.files[0];
      picker.value = "";
      if (file) askToUpload(file, input);
    } });
    var clip = el("a", { id: "chat-glorp-upload-btn", "class": "chat-tool-btn", role: "button", tabindex: "0", tip: "Upload a picture, video, sound or text file", "aria-label": "Upload a picture, video, sound or text file" }, [el("i", { "class": "btn-icon" })]);
    function go(e) {
      e.preventDefault(); e.stopPropagation();
      if (!uploadsOn()) { if (!state.local.uploadExplained) state.local.uploadShowNote = true; openSettings("upload"); return; }
      picker.click();
    }
    clip.addEventListener("click", go);
    clip.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") go(e); });
    wrap.appendChild(clip);
    wrap.appendChild(picker);
  }
  // A file dragged over chat, or over bigscreen around it (only with uploads on),
  // shows "Drop to upload" over the whole page; dropped, it's offered like a paste.
  // One file at a time; the rest of a drop is ignored. Nothing runs until
  // something is dragged over the page. Bigscreen's own page keeps only the
  // listeners of the chat frame that set them last (a reloaded frame takes over).
  function watchDrop() {
    if (document._glorpDrop || !document.getElementById("chat-input-control")) return;
    document._glorpDrop = true;
    var top = uploadDoc(), me = {}, depth = 0, cover = null, hide = 0;
    if (top !== document) top._glorpDropOwner = me;
    function files(e) {
      var types = e.dataTransfer && e.dataTransfer.types;
      return uploadsOn() && !!types && Array.prototype.indexOf.call(types, "Files") >= 0;
    }
    function show(on) {
      clearTimeout(hide);
      if (on) {
        if (cover && cover.isConnected) return;
        cover = el("div", { id: "glorp-drop" }, [el("div", { text: "Drop to upload" })]);
        showUploadDialog.call(null, cover);
      } else {
        // Moving between bigscreen and chat's frame leaves one before entering the other.
        hide = setTimeout(function () { if (!depth && cover) { cover.remove(); cover = null; } }, 80);
      }
    }
    function listen(doc) {
      var mine = function () { return doc === document || doc._glorpDropOwner === me; };
      doc.addEventListener("dragenter", function (e) { if (!mine() || !files(e)) return; e.preventDefault(); depth++; show(true); });
      doc.addEventListener("dragover", function (e) { if (!mine() || !files(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = "copy"; if (!cover) show(true); });
      doc.addEventListener("dragleave", function (e) { if (!mine() || !files(e)) return; depth = Math.max(0, depth - 1); if (!depth) show(false); });
      doc.addEventListener("drop", function (e) {
        if (!mine() || !files(e)) return;
        e.preventDefault();
        depth = 0; show(false);
        var file = e.dataTransfer.files && e.dataTransfer.files[0];
        var input = document.getElementById("chat-input-control");
        if (file && input) askToUpload(file, input);
      });
    }
    listen(document);
    if (top !== document) listen(top);
  }
  var UPLOAD_CSS =
    "#glorp-upload{position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.6)}" +
    "#glorp-upload .glorp-up-card{background:#1b1b1b;color:#ddd;border:1px solid #333;border-radius:8px;padding:1em;width:min(40em,94vw);max-height:94vh;overflow:auto;box-sizing:border-box;font-size:14px}" +
    "#glorp-upload h4{margin:0 0 .6em;font-size:1.05em}#glorp-upload p{margin:.35em 0}" +
    "#glorp-upload .glorp-up-img{display:block;max-width:100%;max-height:55vh;margin:0 auto .5em;border-radius:6px;background:repeating-conic-gradient(#2a2a2a 0 25%,#222 0 50%) 0 0/16px 16px}" +
    "#glorp-upload .glorp-up-audio{display:block;width:100%;margin:0 0 .5em}" +
    "#glorp-upload .glorp-up-text{max-height:40vh;margin:0 0 .5em;padding:.6em .8em;overflow:auto;border:1px solid #333;border-radius:6px;background:#111;color:#ddd;font:12px/1.45 ui-monospace,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere}" +
    "#glorp-upload .glorp-up-buttons{display:flex;justify-content:flex-end;gap:.5em;margin-top:.8em}" +
    "#glorp-upload .glorp-up-buttons .btn{color:#eee;background:#2b2b2b;border:1px solid #444;border-radius:4px;padding:.35em 1em}" +
    "#glorp-upload .glorp-up-buttons .btn:hover,#glorp-upload .glorp-up-buttons .btn:focus{color:#fff;background:#3a3a3a}" +
    "#glorp-upload .glorp-up-buttons .glorp-up-go{background:#1d5fa8;border-color:#2a74c6}#glorp-upload .glorp-up-buttons .glorp-up-go:hover,#glorp-upload .glorp-up-buttons .glorp-up-go:focus{background:#2a74c6}" +
    "#glorp-upload .glorp-up-buttons .btn:disabled{opacity:.6;cursor:default}" +
    "#glorp-upload .glorp-up-trim{position:relative;height:24px;margin:.2em 0 .1em}" +
    "#glorp-upload .glorp-up-trim::before{content:'';position:absolute;left:6px;right:6px;top:10px;height:4px;border-radius:2px;background:#3a3a3a}" +
    "#glorp-upload .glorp-up-sel{position:absolute;top:10px;height:4px;background:#2a74c6;margin-left:6px;max-width:calc(100% - 12px)}" +
    "#glorp-upload .glorp-up-trim input{position:absolute;inset:0;width:100%;height:24px;margin:0;padding:0;background:none;pointer-events:none;-webkit-appearance:none;appearance:none}" +
    "#glorp-upload .glorp-up-trim input::-webkit-slider-runnable-track{background:none;height:24px}" +
    "#glorp-upload .glorp-up-trim input::-moz-range-track{background:none}" +
    "#glorp-upload .glorp-up-trim input::-webkit-slider-thumb{pointer-events:auto;-webkit-appearance:none;width:12px;height:22px;margin-top:1px;border-radius:3px;background:#ddd;border:1px solid #2a74c6;cursor:ew-resize}" +
    "#glorp-upload .glorp-up-trim input::-moz-range-thumb{pointer-events:auto;width:10px;height:20px;border-radius:3px;background:#ddd;border:1px solid #2a74c6;cursor:ew-resize}" +
    "#glorp-upload .glorp-up-trim input:disabled::-webkit-slider-thumb{display:none}#glorp-upload .glorp-up-trim input:disabled::-moz-range-thumb{visibility:hidden}" +
    "#glorp-upload .glorp-up-from{margin:.3em 0}#glorp-upload .glorp-up-from label{display:flex;align-items:center;gap:.4em;margin:.15em 0;font-weight:normal;cursor:pointer}" +
    "#glorp-upload .glorp-up-from[hidden]{display:none}" +
    "#glorp-upload .glorp-up-mute{display:flex;align-items:center;gap:.4em;margin:.3em 0;font-weight:normal;cursor:pointer}" +
    "#glorp-upload .glorp-up-line{padding:0;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}#glorp-upload .glorp-up-line:hover:not(:disabled){text-decoration:underline}#glorp-upload .glorp-up-line:disabled{cursor:default}" +
    "#glorp-upload .glorp-up-pick{display:flex;flex-wrap:wrap;gap:.5em;margin:.3em 0}#glorp-upload .glorp-up-pick select{padding:.2em .4em;border:1px solid #444;border-radius:4px;background:#111;color:#eee;font:inherit}" +
    "#glorp-upload .glorp-tag{display:inline-block;margin:2px 4px 0 0;padding:0 6px;border:1px solid #3a3a3a;border-radius:3px;color:#aaa;font-size:12px;white-space:nowrap}" +
    "#glorp-upload .glorp-up-warn{color:#f0a35e}" +
    "#glorp-upload .glorp-host-about{color:#aaa}#glorp-upload .glorp-host-about a{color:#8fc9ff;text-decoration:underline}" +
    "#glorp-upload .glorp-up-other{margin:.3em 0;color:#eee;background:#2b2b2b;border:1px solid #444;border-radius:4px;padding:.3em .9em}#glorp-upload .glorp-up-other:hover,#glorp-upload .glorp-up-other:focus{background:#3a3a3a}" +
    "#glorp-upload .glorp-up-progress{display:flex;align-items:center;gap:.6em;margin:.4em 0}#glorp-upload .glorp-up-progress[hidden]{display:none}" +
    "#glorp-upload .glorp-up-progress progress{flex:1;height:8px;accent-color:#2a74c6}#glorp-upload .glorp-up-progress span{font-variant-numeric:tabular-nums;white-space:nowrap}" +
    "#glorp-undo{position:fixed;z-index:10001;display:flex;align-items:center;gap:.2em;padding:3px 8px;border:1px solid #444;border-radius:4px;background:#1b1b1b;color:#ddd;font-size:13px;box-shadow:0 1px 4px rgba(0,0,0,.4)}" +
    "#glorp-undo button{padding:0 2px;border:0;background:none;color:#8fc9ff;font:inherit;text-decoration:underline;cursor:pointer}" +
    "#glorp-drop{position:fixed;inset:0;z-index:10000;pointer-events:none;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55)}" +
    "#glorp-drop div{padding:1.2em 2em;border:2px dashed #888;border-radius:8px;background:#1b1b1b;color:#eee;font-size:1.1em}";

  // ---- Pictures and X posts -----------------------------------------------------
  // What chat-gui shows when a link is hovered (its linkpreview.js), drawn under
  // the message instead, and in the Links panel: pictures from the hosts chat-gui
  // trusts (any host with chat's own "Preview images from any site"), Imgur
  // pages by their thumbnail, and X posts from api.fxtwitter.com, as chat-gui
  // asks it. destiny.gg keeps no preview of its own; links are looked up here.
  var IMGUR_HOSTS = ["imgur.com", "www.imgur.com", "m.imgur.com"];
  var SHORT_LINK_HOSTS = ["catbox.moe", "files.catbox.moe", "gachi.gay", "femboy.beauty"];
  // Chat's own list (chat-gui loads pictures only from these: loading one shares the viewer's
  // IP address with a host the poster picked), plus the domains of Glorp's own upload hosts
  // (UPLOAD_HOST_FILE), so pictures uploaded with Glorp can show too (dead hosts left out).
  // Those added ones never load by themselves: see "Picture sites" below.
  var CHAT_IMAGE_HOSTS = IMGUR_HOSTS.concat(["i.imgur.com"], SHORT_LINK_HOSTS, ["pbs.twimg.com"]);
  var KNOWN_IMAGE_HOSTS = CHAT_IMAGE_HOSTS.concat(
    UPLOAD_HOST_FILE.hosts.filter(function (h) { return h.flow !== "gone"; }).reduce(function (all, h) { return all.concat(h.linkHosts || []); }, []));
  // Imgur doesn't answer in the UK. With "Load Imgur through DuckDuckGo" on (off unless turned
  // on), Glorp's own previews ask DuckDuckGo's picture proxy, which fetches the picture itself:
  // Imgur then sees DuckDuckGo, and DuckDuckGo the viewer. Pictures only; it takes no videos.
  function imgurProxyOn() { return get("imgurProxy", false) === true; }
  /** The address to load the picture at [src] from. */
  function pictureFrom(src) {
    return imgurProxyOn() && /^https:\/\/i\.imgur\.com\/\w+\.(?:png|jpe?g|gif|webp)$/i.test(src)
      ? "https://external-content.duckduckgo.com/iu/?u=" + encodeURIComponent(src) : src;
  }
  function chatSetting(key) {
    try { var m = new Map(JSON.parse(localStorage.getItem("chat.settings")) || []); return m.get(key); } catch (e) { return undefined; }
  }
  function imageUrl(href) {
    var url; try { url = new URL(href); } catch (e) { return null; }
    if (url.protocol !== "https:") return null;
    if (IMGUR_HOSTS.indexOf(url.hostname) >= 0 || url.hostname === "i.imgur.com") {
      var m = /^\/(\w{5,8})$/.exec(url.pathname);
      if (m) return "https://i.imgur.com/" + m[1] + "m.jpg";
    }
    if (chatSetting("previewallimages") !== true && KNOWN_IMAGE_HOSTS.indexOf(url.hostname) < 0) return null;
    return /\.(?:png|jpe?g|gif|webp|avif)$/i.test(url.pathname) ? url.href : null;
  }
  // ---- Picture sites
  // A picture from a site that isn't on chat's own list (CHAT_IMAGE_HOSTS: the upload sites
  // added above, or any site in the Links panel's fallback) loads only once asked: in its place
  // a small "Picture from img.fish" with Load (this one) and "Always from img.fish". The
  // sites allowed that way are this browser's only (state.local.pictureSites, not synced),
  // listed in Pictures settings, where each can be taken off again. With chat's own "Preview
  // images from any site" on, nothing is asked: that already says yes to every site.
  // Video tiles download only on a click anyway; from such a site their text says the same.
  /** The sites allowed in this browser, lower case. */
  function pictureSites() {
    var l = state.local.pictureSites;
    return Array.isArray(l) ? l.filter(function (x) { return typeof x === "string" && x; }) : [];
  }
  /** Whether a picture from [host] waits to be asked for. */
  function pictureAsks(host) {
    host = String(host || "").toLowerCase();
    return chatSetting("previewallimages") !== true && CHAT_IMAGE_HOSTS.indexOf(host) < 0 && pictureSites().indexOf(host) < 0;
  }
  /** Allows [host] in this browser for good ([on]), or asks again for it. */
  function setPictureSite(host, on) {
    host = String(host || "").toLowerCase();
    var l = pictureSites().filter(function (x) { return x !== host; });
    if (on && host) l.push(host);
    state.local.pictureSites = l;
    save();
    apply();
  }
  /** What a link's picture preview is: { src, ask } (ask: the site to ask about, else null), or null for none. */
  function picturePlan(href) {
    var src = imageUrl(href);
    if (!src) return null;
    var host = new URL(src).hostname.toLowerCase();
    return { src: src, ask: pictureAsks(host) ? host : null };
  }
  /** "Loading it shares your IP address with img.fish" */
  function ipNote(host, what) { return (what || "Loading it") + " shares your IP address with " + host; }
  /**
   * In place of a picture from [host]: what it is, and Load / "Always from …". [make] gives the
   * picture once said yes; it takes the placeholder's place (and its link, for the settings
   * that hide it), here and wherever else that picture waits when it's "Always".
   */
  function askPicture(host, make) {
    var box = el("span", { "class": "glorp-inline glorp-inline-ask", "data-glorp-site": host }, [
      el("span", { "class": "glorp-ask-text" }, [el("b", { text: "Picture from " + host }), el("small", { text: ipNote(host) })]),
      el("span", { "class": "glorp-ask-buttons" }, [
        el("button", { type: "button", "class": "glorp-ask-btn", text: "Load", tip: "Load this picture from " + host, onclick: function (e) { e.preventDefault(); e.stopPropagation(); load(); } }),
        el("button", { type: "button", "class": "glorp-ask-btn", text: "Always from " + host, tip: "Load pictures from " + host + " without asking, in this browser. Glorp's Pictures settings can take it off again.",
          onclick: function (e) { e.preventDefault(); e.stopPropagation(); setPictureSite(host, true); } }),
      ]),
    ]);
    function load() {
      if (!box.isConnected) return;
      var made = make();
      made._glorpLink = box._glorpLink;
      box.replaceWith(made);
      scrollNote("picture loaded");
    }
    box._glorpLoad = load;
    return box;
  }
  /** Loads the pictures still waiting whose site is allowed now (after "Always", here or on another page). */
  function loadAllowedPictures(doc) {
    (doc || document).querySelectorAll(".glorp-inline-ask[data-glorp-site]").forEach(function (box) {
      if (box._glorpLoad && !pictureAsks(box.getAttribute("data-glorp-site"))) box._glorpLoad();
    });
  }
  // ---- end of Picture sites
  /** An X post from api.fxtwitter.com, shared with its title in chat (askTitle below), or null. */
  function xPost(id) {
    return askTitle(linkMedia("https://x.com/i/status/" + id)).then(function (b) { return (b && b.tweet) || null; });
  }
  function previewImage(src, href) {
    var img = el("img", { "class": "glorp-inline-img", src: pictureFrom(src), alt: "", loading: "lazy", referrerpolicy: "no-referrer" });
    var full = previewOriginal(href, src);
    if (full !== src) img.dataset.glorpFull = pictureFrom(full);
    img.addEventListener("error", function () { var a = img.closest(".glorp-inline"); if (a) a.remove(); });
    return el("a", { "class": "glorp-inline", href: href, target: "_blank", rel: "nofollow noopener" }, [img]);
  }
  // Videos: destiny.gg lets the page play video only from its own servers or from a
  // file already in the page (media-src), so a video is downloaded through the
  // script manager when it's opened, never before. Under the message it's a tile:
  // Imgur's own thumbnail, else the host and the file's size.
  var VIDEO_MAX = 50 * 1024 * 1024;
  var VIDEO_ICON = "url(\"data:image/svg+xml," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='#000' stroke-width='2'><rect x='3' y='5' width='18' height='14' rx='2'/><path d='m10 9 5 3-5 3z' fill='#000'/></svg>") + "\")";
  function videosOn() { return get("videos", true) !== false; }
  function youtubeCardsOn() { return get("youtubeCards", true) !== false; }
  function redditCardsOn() { return get("redditCards", true) !== false; }
  function redditTextOn() { return get("redditText", false) === true; }
  /** { url, thumb, host } for a link to a video file Glorp can play, or null. */
  function videoLink(href) {
    var url; try { url = new URL(href); } catch (e) { return null; }
    if (url.protocol !== "https:") return null;
    if (IMGUR_HOSTS.indexOf(url.hostname) >= 0 || url.hostname === "i.imgur.com") {
      var m = /^\/(\w{5,8})\.(?:gifv|mp4)$/.exec(url.pathname);
      return m ? { url: "https://i.imgur.com/" + m[1] + ".mp4", thumb: "https://i.imgur.com/" + m[1] + "m.jpg", host: "Imgur" } : null;
    }
    if (!/\.(?:mp4|webm)$/i.test(url.pathname)) return null;
    // Hosts listed under @connect play straight away. Any other is a tile that asks
    // nothing until it's clicked; the manager may then ask to allow that site.
    var listed = SHORT_LINK_HOSTS.indexOf(url.hostname) >= 0;
    return { url: url.href, thumb: null, host: listed ? url.hostname.replace(/^files\./, "") : url.hostname, unlisted: !listed };
  }
  function sizeText(n) { return n >= 1048576 ? (n / 1048576).toFixed(n >= 10485760 ? 0 : 1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB"; }
  // What a short link (femboy.beauty, gachi.gay and the like: no file type in it) is,
  // asked once with HEAD and remembered for the page: { kind: "image"|"video"|null, size }.
  var PROBE_KEEP = 300, probes = new Map();
  function probeLink(href) {
    if (probes.has(href)) return probes.get(href);
    var p = new Promise(function (resolve) {
      function headers(r) {
        var h = r.responseHeaders || "", type = (/^content-type:\s*([^;\r\n]+)/im.exec(h) || [])[1] || "";
        var size = Number((/^content-length:\s*(\d+)/im.exec(h) || [])[1] || (/^content-range:\s*bytes [^/]*\/(\d+)/im.exec(h) || [])[1] || 0);
        type = type.trim().toLowerCase();
        return { kind: /^image\//.test(type) ? "image" : /^video\/(?:mp4|webm)$/.test(type) ? "video" : null, size: size };
      }
      function ask(method, extra, next) {
        GM.xmlHttpRequest({
          method: method, url: href, anonymous: true, timeout: 15000, headers: extra || {},
          onload: function (r) { if (r.status >= 200 && r.status < 300) resolve(headers(r)); else next(); },
          onerror: next, ontimeout: next,
        });
      }
      // Some hosts refuse HEAD: then one byte of the file, which still says its type and size.
      ask("HEAD", null, function () { ask("GET", { range: "bytes=0-0" }, function () { resolve({ kind: null, size: 0 }); }); });
    });
    probes.set(href, p);
    while (probes.size > PROBE_KEEP) probes.delete(probes.keys().next().value);
    return p;
  }
  /** A video under its message: a thumbnail with a play mark, or a plain tile. Opens in the large view. */
  function videoTile(v, href, size) {
    // From a site off chat's list (Picture sites): it says, before the click, who sees the viewer's address.
    var ask = v.unlisted && pictureAsks(v.host) ? v.host : null;
    var a = el("a", { "class": "glorp-inline glorp-inline-video", href: href, target: "_blank", rel: "nofollow noopener",
      tip: ask ? "Play here. It downloads from " + ask + ", which sees your IP address; your script manager may ask to let Glorp reach it first."
        : v.unlisted ? "Play here. Your script manager may ask to let Glorp reach " + v.host + " first." : "Play" });
    a.dataset.glorpVideo = v.url;
    if (ask) a.dataset.glorpAsk = ask;
    if (v.thumb) {
      var img = el("img", { "class": "glorp-inline-img", src: pictureFrom(v.thumb), alt: "", loading: "lazy", referrerpolicy: "no-referrer" });
      img.addEventListener("error", function () { img.replaceWith(plain()); });
      a.appendChild(img);
      a.appendChild(el("span", { "class": "glorp-video-play", "aria-hidden": "true" }));
      a.appendChild(el("span", { "class": "glorp-video-badge", text: v.host + " · video" }));
    } else a.appendChild(plain());
    function plain() {
      var small = el("small", { text: size ? sizeText(size) + " · click to play" : ask ? "Click to play. " + ipNote(ask, "Playing it") + "." : v.unlisted ? "click to play here" : "click to play" });
      // A host Glorp doesn't list isn't asked anything before the click.
      if (!size && !v.unlisted) probeLink(v.url).then(function (r) { if (r.size) { a.dataset.glorpSize = String(r.size); small.textContent = sizeText(r.size) + " · click to play"; } });
      else a.dataset.glorpSize = String(size);
      return el("span", { "class": "glorp-video-plain" }, [
        el("span", { "class": "glorp-video-icon", "aria-hidden": "true" }),
        el("span", {}, [el("b", { text: "Video · " + v.host }), small]),
      ]);
    }
    return a;
  }
  /** A short link: nothing until its type is known, then a picture, a video tile, or nothing. */
  function shortLinkPreview(href) {
    var box = el("span", { "class": "glorp-inline-wait" });
    probeLink(href).then(function (r) {
      var url; try { url = new URL(href); } catch (e) { url = null; }
      var host = url ? url.hostname : "";
      var made = r.kind === "image" ? previewImage(href, href) : r.kind === "video" && videosOn() ? videoTile({ url: href, thumb: null, host: host }, href, r.size) : null;
      if (made) { made._glorpLink = box._glorpLink; box.replaceWith(made); scrollNote("short link shown"); }
      else box.remove();
    });
    return box;
  }
  /** The preview for a link, or null. */
  /** What a link previews, for telling two links to the same thing apart from two things. */
  function previewKey(href) {
    var yt = youtubeId(href);
    if (yt) return "youtube:" + yt;
    var x = xPostId(href);
    if (x) return "x:" + x;
    return String(href).replace(/#.*$/, "");
  }
  function linkPreview(href) {
    if (youtubeCardsOn() && youtubeId(href) && !/#youtube\//.test(href)) return youtubeCard(href);
    if (redditCardsOn()) { var rc = redditCard(href); if (rc) return rc; }
    var v = videoLink(href);
    if (v) return videosOn() ? videoTile(v, href, 0) : null;
    var u; try { u = new URL(href); } catch (e) { u = null; }
    if (u && u.protocol === "https:" && SHORT_LINK_HOSTS.indexOf(u.hostname) >= 0 && /^\/\w+$/.test(u.pathname)) return shortLinkPreview(href);
    var id = xPostId(href);
    if (id) {
      var card = el("a", { "class": "glorp-inline glorp-inline-post", href: href, target: "_blank", rel: "nofollow noopener" });
      xPost(id).then(function (post) {
        if (!post || !post.author) { card.remove(); return; }
        card.appendChild(el("div", { "class": "glorp-inline-author" }, [el("strong", { text: post.author.name }), el("span", { text: " @" + post.author.screen_name })]));
        if (post.text) card.appendChild(el("div", { "class": "glorp-inline-text", text: post.text }));
        var media = post.media && post.media.all && post.media.all[0];
        var src = media && (media.type === "photo" ? media.url : media.thumbnail_url);
        if (src) {
          var img = el("img", { "class": "glorp-inline-img", src: src, alt: "", loading: "lazy", referrerpolicy: "no-referrer" });
          img.addEventListener("error", function () { img.remove(); });
          card.appendChild(img);
        }
      });
      return card;
    }
    var pic = picturePlan(href);
    if (!pic) return null;
    return pic.ask ? askPicture(pic.ask, function () { return previewImage(pic.src, href); }) : previewImage(pic.src, href);
  }

  // ---- Previews, large ----------------------------------------------------------------
  // A click on a picture preview (under a message, or in the Links panel) opens it
  // over the whole page. On bigscreen chat is a frame of the same site, so it's
  // drawn into the top page. It shows what the preview already loaded (an Imgur
  // thumbnail's original instead; Imgur's .mp4 and .gifv as the video they are),
  // so nothing new is looked up, and nothing is loaded ahead. The arrows step
  // through the previews still shown in chat (or in the panel), in order; what
  // the NSFW and NSFL settings or a spoiler keep from chat never gets there.
  // Nothing runs while it's closed but the one click listener.
  function lightboxOn() { return get("previewsLarge", true) !== false; }
  /** The Imgur original for a link previewed by its thumbnail, else the preview's own address. */
  function previewOriginal(href, src) {
    var url; try { url = new URL(href); } catch (e) { return src; }
    if (IMGUR_HOSTS.indexOf(url.hostname) >= 0 || url.hostname === "i.imgur.com") {
      var m = /^\/(\w{5,8})$/.exec(url.pathname);
      if (m) return "https://i.imgur.com/" + m[1] + ".jpg";
    }
    return src;
  }
  function lightboxScope(img) { return img.closest("#glorp-links") || img.closest("#chat-output-frame") || document; }
  // What opens in the large view: pictures, video tiles and YouTube cards (as a whole).
  var LIGHTBOX_ITEMS = ".glorp-inline:not(.glorp-inline-video) img.glorp-inline-img, .glorp-inline-video, .glorp-yt-card";
  /** The previews that can open: still shown, and allowed by the settings their message's link is under. */
  function lightboxItems(scope) {
    return Array.prototype.filter.call(scope.querySelectorAll(LIGHTBOX_ITEMS), function (item) {
      var card = item.closest(".glorp-inline");
      if (card && card._glorpLink && !inlineAllowed(card._glorpLink)) return false;
      return item.tagName !== "IMG" || !!item.getAttribute("src");
    });
  }
  /**
   * Downloads a video through the script manager (the page may not play it from its
   * own address): { done: Promise of a Blob, abort }. Over VIDEO_MAX it stops with "big".
   */
  function downloadVideo(url, progress) {
    var req = null, over = false;
    var done = new Promise(function (resolve, reject) {
      req = GM.xmlHttpRequest({
        method: "GET", url: url, responseType: "blob", anonymous: true, timeout: 180000,
        onprogress: function (e) {
          if (over) return;
          if ((e.lengthComputable && e.total > VIDEO_MAX) || e.loaded > VIDEO_MAX) { over = true; stop(); reject(new Error("big")); return; }
          progress(e.loaded, e.lengthComputable ? e.total : 0);
        },
        onload: function (r) {
          if (over) return;
          if (r.status !== 200 || !r.response) { reject(new Error("HTTP " + r.status)); return; }
          var type = /\.webm(?:$|\?)/i.test(url) ? "video/webm" : "video/mp4";
          resolve(r.response.type && /^video\//.test(r.response.type) ? r.response : new Blob([r.response], { type: type }));
        },
        onerror: function () { if (!over) reject(new Error("network")); },
        ontimeout: function () { if (!over) reject(new Error("timeout")); },
      });
    });
    function stop() { try { if (req && req.abort) req.abort(); } catch (e) { /* gone already */ } }
    return { done: done, abort: function () { over = true; stop(); } };
  }
  var LIGHTBOX_CSS =
    "#glorp-lightbox{position:fixed;inset:0;z-index:2147483600;background:rgba(0,0,0,.85);color:#eee;font:14px/1.4 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;touch-action:none;user-select:none;-webkit-user-select:none;outline:none}" +
    "#glorp-lightbox .glorp-lb-stage{position:absolute;inset:0;overflow:hidden}" +
    "#glorp-lightbox .glorp-lb-note{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(320px,80vw);text-align:center;line-height:1.6}" +
    "#glorp-lightbox .glorp-lb-note small{color:#aaa}" +
    "#glorp-lightbox .glorp-lb-ask{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:.8em}" +
    "#glorp-lightbox .glorp-lb-bar-track{height:4px;margin:.6em 0 .3em;border-radius:2px;background:#333;overflow:hidden}" +
    "#glorp-lightbox .glorp-lb-bar-track i{display:block;height:100%;width:0;background:#b7fa44;transition:width .2s}" +
    "#glorp-lightbox iframe.glorp-lb-media{border:0}" +
    "#glorp-lightbox .glorp-lb-media{position:absolute;left:0;top:0;max-width:none;max-height:none;margin:0;padding:0;border:0;border-radius:0;visibility:hidden;background:#000}" +
    "#glorp-lightbox img.glorp-lb-media{cursor:zoom-in;-webkit-user-drag:none}#glorp-lightbox.glorp-lb-zoomed img.glorp-lb-media{cursor:zoom-out}" +
    "#glorp-lightbox.glorp-lb-pan img.glorp-lb-media{cursor:grab}#glorp-lightbox.glorp-lb-dragging img.glorp-lb-media{cursor:grabbing}" +
    "#glorp-lightbox .glorp-lb-bar{position:absolute;top:0;left:0;right:0;display:flex;align-items:center;gap:8px;padding:8px 10px;pointer-events:none}" +
    "#glorp-lightbox .glorp-lb-bar>*{pointer-events:auto}#glorp-lightbox .glorp-lb-gap{flex:1;pointer-events:none}" +
    "#glorp-lightbox .glorp-lb-count{padding:4px 8px;border-radius:4px;background:rgba(0,0,0,.6);font-variant-numeric:tabular-nums}" +
    "#glorp-lightbox .glorp-lb-btn,#glorp-lightbox .glorp-lb-original{font:inherit;color:#eee !important;background:#2b2b2b;border:1px solid #444;border-radius:4px;padding:4px 10px;line-height:1.4;cursor:pointer;text-decoration:none !important;box-shadow:none}" +
    "#glorp-lightbox .glorp-lb-btn:hover,#glorp-lightbox .glorp-lb-btn:focus-visible,#glorp-lightbox .glorp-lb-original:hover,#glorp-lightbox .glorp-lb-original:focus-visible{color:#fff !important;background:#3a3a3a}" +
    "#glorp-lightbox .glorp-lb-btn:disabled{opacity:.35;cursor:default;background:#2b2b2b}" +
    "#glorp-lightbox .glorp-lb-step{position:absolute;top:50%;margin-top:-32px;width:44px;height:64px;padding:0;font-size:28px;line-height:60px;text-align:center}" +
    "#glorp-lightbox .glorp-lb-prev{left:8px}#glorp-lightbox .glorp-lb-next{right:8px}" +
    "#glorp-lightbox [hidden]{display:none !important}";

  var lightbox = null; // the open one's close(), or null
  function openLightbox(start) {
    if (lightbox) lightbox(false);
    // The top page when it's this site (bigscreen around chat's frame), else chat's own.
    var doc = document;
    try { if (window.top !== window && window.top.document.body) doc = window.top.document; } catch (e) { doc = document; }
    var win = doc.defaultView;
    var left = doc.getElementById("glorp-lightbox");
    if (left) { if (left._glorpClose) left._glorpClose(false); else left.remove(); }
    if (!doc.getElementById("glorp-lightbox-style")) {
      var st = doc.createElement("style"); st.id = "glorp-lightbox-style"; st.textContent = LIGHTBOX_CSS;
      (doc.head || doc.documentElement).appendChild(st);
    }
    var scope = lightboxScope(start);
    var back = document.activeElement && document.activeElement !== document.body ? document.activeElement : start.closest("a");
    var current = null, at = 0, media = null, fit = 1, natural = { w: 0, h: 0 }, view = { s: 1, x: 0, y: 0 };

    var stage = el("div", { "class": "glorp-lb-stage" });
    var count = el("span", { "class": "glorp-lb-count" });
    var original = el("a", { "class": "glorp-lb-original", target: "_blank", rel: "noopener noreferrer", text: "Open original" });
    var closeBtn = el("button", { type: "button", "class": "glorp-lb-btn", tip: "Close (Esc)", "aria-label": "Close", text: "✕", onclick: function () { close(true); } });
    var prev = el("button", { type: "button", "class": "glorp-lb-btn glorp-lb-step glorp-lb-prev", tip: "Previous (←)", "aria-label": "Previous", text: "‹", onclick: function () { step(-1); } });
    var next = el("button", { type: "button", "class": "glorp-lb-btn glorp-lb-step glorp-lb-next", tip: "Next (→)", "aria-label": "Next", text: "›", onclick: function () { step(1); } });
    var root = el("div", { id: "glorp-lightbox", role: "dialog", "aria-modal": "true", "aria-label": "Preview", tabindex: "-1" },
      [stage, el("div", { "class": "glorp-lb-bar" }, [count, el("span", { "class": "glorp-lb-gap" }), original, closeBtn]), prev, next]);
    root._glorpClose = close;

    function area() { return { w: win.innerWidth, h: win.innerHeight }; }
    function zoomable() { return media && media.tagName === "IMG"; }
    function clampView() {
      var a = area(), w = natural.w * view.s, h = natural.h * view.s;
      view.x = w <= a.w ? (a.w - w) / 2 : Math.min(0, Math.max(a.w - w, view.x));
      view.y = h <= a.h ? (a.h - h) / 2 : Math.min(0, Math.max(a.h - h, view.y));
    }
    function paint() {
      if (!media || !natural.w) return;
      clampView();
      media.style.left = view.x + "px"; media.style.top = view.y + "px";
      media.style.width = natural.w * view.s + "px"; media.style.height = natural.h * view.s + "px";
      media.style.visibility = "visible";
      var a = area();
      root.classList.toggle("glorp-lb-zoomed", zoomable() && Math.abs(view.s - fit) > 1e-3);
      root.classList.toggle("glorp-lb-pan", zoomable() && (natural.w * view.s > a.w + 1 || natural.h * view.s > a.h + 1));
    }
    // Fitted with room around it: more at the top and bottom, where the buttons are.
    function fitView() {
      if (!natural.w) return;
      var a = area(), side = a.w < 600 ? 8 : 64, ends = 52;
      fit = Math.max(0.01, Math.min((a.w - 2 * side) / natural.w, (a.h - 2 * ends) / natural.h));
      view.s = fit; view.x = 0; view.y = 0;
      paint();
    }
    function minScale() { return Math.min(fit, 1); }
    function maxScale() { return Math.max(8, fit * 2); }
    /** Zoomed to s, keeping the point (ax, ay) of the view `from` under (tx, ty). */
    function zoomTo(s, from, ax, ay, tx, ty) {
      s = Math.min(maxScale(), Math.max(minScale(), s));
      view = { s: s, x: tx - (ax - from.x) * s / from.s, y: ty - (ay - from.y) * s / from.s };
      paint();
    }
    function settled(node) { if (media !== node) return false; return true; }

    function put(node) {
      stage.textContent = "";
      natural = { w: 0, h: 0 };
      media = node;
      stage.appendChild(node);
    }
    function showImage(src, fallback) {
      var node = el("img", { "class": "glorp-lb-media", alt: "", referrerpolicy: "no-referrer", draggable: "false" });
      node.addEventListener("load", function () { if (!settled(node)) return; natural = { w: node.naturalWidth, h: node.naturalHeight }; fitView(); });
      node.addEventListener("error", function () { if (settled(node) && fallback && node.src !== fallback) node.src = fallback; });
      node.addEventListener("dblclick", function (e) {
        if (Math.abs(view.s - fit) > 1e-3) fitView();
        else zoomTo(1, view, e.clientX, e.clientY, e.clientX, e.clientY);
      });
      put(node);
      node.src = src;
    }
    // The video being downloaded or shown: its download and its blob: address, let go on a step or close.
    var loading = null, blobUrl = null;
    function letGo() {
      if (loading) { loading.abort(); loading = null; }
      if (blobUrl) { URL.revokeObjectURL(blobUrl); blobUrl = null; }
    }
    function note(lines, withBar) {
      var bar = withBar ? el("div", { "class": "glorp-lb-bar-track" }, [el("i")]) : null;
      var box = el("div", { "class": "glorp-lb-note" }, lines.concat(bar ? [bar] : []));
      put(box);
      box.style.visibility = "visible";
      return { box: box, bar: bar };
    }
    function showVideo(src, size) {
      if (size > VIDEO_MAX) { note([el("div", { text: "Too big to play here (" + sizeText(size) + ")." }), el("div", { text: "Open original to watch it on its site." })]); return; }
      var shown = note([el("div", { text: "Loading video…" }), el("small", { text: size ? "0 of " + sizeText(size) : "" })], true);
      var job = downloadVideo(src, function (got, total) {
        if (loading !== job) return;
        var all = total || size;
        shown.box.querySelector("small").textContent = sizeText(got) + (all ? " of " + sizeText(all) : "") + " · Esc to cancel";
        if (all) shown.bar.firstChild.style.width = Math.min(100, got / all * 100) + "%";
      });
      loading = job;
      job.done.then(function (blob) {
        if (loading !== job) return;
        loading = null;
        blobUrl = URL.createObjectURL(blob);
        var node = el("video", { "class": "glorp-lb-media", src: blobUrl, controls: "", loop: "", playsinline: "", preload: "auto" });
        node.addEventListener("loadedmetadata", function () { if (!settled(node)) return; natural = { w: node.videoWidth || 640, h: node.videoHeight || 360 }; fitView(); });
        node.addEventListener("error", function () { if (settled(node)) note([el("div", { text: "This video can't be played here." })]); });
        put(node);
        // With sound if the browser lets it (the click was a while ago), else muted.
        var go = node.play();
        if (go && go.catch) go.catch(function () { node.muted = true; node.play().catch(function () { /* controls are there */ }); });
      }, function (err) {
        if (loading !== job) return;
        loading = null;
        diag("lightbox", "video not loaded: " + err.message);
        note([el("div", { text: err.message === "big" ? "Too big to play here (over " + sizeText(VIDEO_MAX) + ")." : "Couldn't load the video." }), el("div", { text: "Open original to watch it on its site." })]);
      });
    }
    function showYoutube(id, start) {
      // destiny.gg's pages allow frames from www.youtube.com (not youtube-nocookie.com).
      var node = el("iframe", { "class": "glorp-lb-media", src: "https://www.youtube.com/embed/" + id + "?autoplay=1" + (start ? "&start=" + start : ""),
        allow: "autoplay; encrypted-media; picture-in-picture; fullscreen", allowfullscreen: "", referrerpolicy: "strict-origin-when-cross-origin" });
      put(node);
      natural = { w: 1280, h: 720 };
      fitView();
    }
    function show(item) {
      letGo();
      current = item;
      var items = lightboxItems(scope);
      at = Math.max(0, items.indexOf(item));
      var card = item.closest(".glorp-inline");
      if (item.dataset.glorpVideo && item.dataset.glorpAsk && !item._glorpAllowed && pictureAsks(item.dataset.glorpAsk)) {
        // Reached with the arrows, not clicked: nothing is downloaded before a yes.
        original.href = item.href;
        var site = item.dataset.glorpAsk, go = function () { item._glorpAllowed = true; if (current === item) show(item); };
        note([el("div", { text: "Video from " + site }), el("small", { text: ipNote(site, "Playing it") + "." }),
          el("div", { "class": "glorp-lb-ask" }, [
            el("button", { type: "button", "class": "glorp-lb-btn", text: "Play", onclick: go }),
            el("button", { type: "button", "class": "glorp-lb-btn", text: "Always from " + site, tip: "Load pictures and videos from " + site + " without asking, in this browser",
              onclick: function () { setPictureSite(site, true); go(); } }),
          ])]);
      } else if (item.dataset.glorpVideo) {
        original.href = item.href;
        showVideo(item.dataset.glorpVideo, Number(item.dataset.glorpSize || 0));
      } else if (item.dataset.glorpYt) {
        original.href = youtubeLink(item.dataset.glorpYt, Number(item.dataset.glorpStart || 0));
        showYoutube(item.dataset.glorpYt, Number(item.dataset.glorpStart || 0));
      } else {
        var shown = item.getAttribute("src");
        var full = item.dataset.glorpFull || shown;
        original.href = (card && card.href) || full;
        showImage(full, shown);
      }
      counter(items);
    }
    function counter(items) {
      var i = items.indexOf(current);
      count.textContent = (i < 0 ? at + 1 : i + 1) + " / " + items.length;
      var many = items.length > 1;
      count.hidden = !many; prev.hidden = !many; next.hidden = !many;
      prev.disabled = i <= 0 && at <= 0;
      next.disabled = i < 0 ? at >= items.length : i >= items.length - 1;
    }
    function step(d) {
      var items = lightboxItems(scope);
      var i = items.indexOf(current);
      // Gone from chat since (old lines leave as new ones come): from where it was.
      var to = i >= 0 ? i + d : d > 0 ? at : at - 1;
      if (to >= 0 && to < items.length) show(items[to]);
      else counter(items);
    }

    // Wheel and pinch zoom around the pointer; a drag pans once the picture is bigger than the window.
    var pointers = new Map(), drag = null, pinch = null, moved = false, downOn = null;
    function onWheel(e) {
      e.preventDefault();
      if (!zoomable() || !natural.w) return;
      var dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
      // A trackpad pinch comes as the wheel with ctrl held, in small steps where 100 is a
      // factor of e (as Chrome and Firefox send it), so the picture follows the fingers.
      // Ctrl and a mouse wheel's notch (100 or so) is held to a step of about 1.3.
      if (e.ctrlKey) dy = Math.max(-25, Math.min(25, dy)) / 0.15;
      zoomTo(view.s * Math.exp(-dy * 0.0015), view, e.clientX, e.clientY, e.clientX, e.clientY);
    }
    function onDown(e) {
      if (e.target.closest(".glorp-lb-bar > *, .glorp-lb-btn") || (media && media.tagName === "VIDEO" && e.target === media)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) { moved = false; downOn = e.target; }
      if (!zoomable()) return;
      if (pointers.size === 2) {
        pointers.forEach(function (v, id) { try { root.setPointerCapture(id); } catch (err) {} });
        var p = Array.from(pointers.values());
        pinch = { d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1, mx: (p[0].x + p[1].x) / 2, my: (p[0].y + p[1].y) / 2, from: { s: view.s, x: view.x, y: view.y } };
        drag = null;
      } else if (pointers.size === 1 && e.target === media && root.classList.contains("glorp-lb-pan")) {
        drag = { x: e.clientX, y: e.clientY, from: { s: view.s, x: view.x, y: view.y } };
        root.classList.add("glorp-lb-dragging");
      }
    }
    function onMove(e) {
      if (!pointers.has(e.pointerId)) return;
      var first = pointers.get(e.pointerId);
      if (!moved && Math.abs(e.clientX - first.x) + Math.abs(e.clientY - first.y) > 4) {
        moved = true;
        // Held from here, so a drag can leave the window; a plain click or double-click isn't retargeted.
        if (drag) try { root.setPointerCapture(e.pointerId); } catch (err) {}
      }
      if (pinch) {
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        var p = Array.from(pointers.values());
        var d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1;
        zoomTo(pinch.from.s * d / pinch.d, pinch.from, pinch.mx, pinch.my, (p[0].x + p[1].x) / 2, (p[0].y + p[1].y) / 2);
      } else if (drag && moved) {
        view = { s: drag.from.s, x: drag.from.x + e.clientX - drag.x, y: drag.from.y + e.clientY - drag.y };
        paint();
      }
    }
    function onUp(e) {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (!pointers.size) { drag = null; root.classList.remove("glorp-lb-dragging"); }
    }
    // Only a click that started and ended on the backdrop closes.
    function onClick(e) {
      var on = downOn; downOn = null;
      if (moved) { moved = false; return; }
      if ((e.target === root || e.target === stage) && (on === root || on === stage)) close(true);
    }
    function onKey(e) {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(true); }
      else if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); e.stopPropagation(); step(e.key === "ArrowLeft" ? -1 : 1); }
      else if (e.key === "Tab") {
        // Focus stays in here while it's open.
        var f = [original, closeBtn, prev, next].concat(Array.prototype.slice.call(stage.querySelectorAll("button"))).filter(function (b) { return !b.hidden && !b.disabled; });
        var i = f.indexOf(doc.activeElement);
        e.preventDefault();
        f[(i < 0 ? 0 : i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
      }
    }
    // Focus stays in here while it's open (chat moves it to its message box after a click).
    function onFocus(e) { if (!root.contains(e.target)) closeBtn.focus({ preventScroll: true }); }
    function onResize() { if (Math.abs(view.s - fit) < 1e-3) fitView(); else paint(); }
    function onGone() { close(false); }

    var overflow = doc.documentElement.style.overflow;
    function close(restore) {
      if (lightbox !== close) return;
      lightbox = null;
      doc.removeEventListener("keydown", onKey, true);
      doc.removeEventListener("focusin", onFocus, true);
      if (doc !== document) { document.removeEventListener("keydown", onKey, true); document.removeEventListener("focusin", onFocus, true); }
      win.removeEventListener("resize", onResize);
      window.removeEventListener("pagehide", onGone);
      if (media && media.pause) media.pause();
      letGo();
      root.remove();
      doc.documentElement.style.overflow = overflow;
      if (restore && back && back.isConnected) try { back.focus({ preventScroll: true }); } catch (e) {}
    }

    root.addEventListener("wheel", onWheel, { passive: false });
    root.addEventListener("pointerdown", onDown);
    root.addEventListener("pointermove", onMove);
    root.addEventListener("pointerup", onUp);
    root.addEventListener("pointercancel", onUp);
    root.addEventListener("click", onClick);
    doc.addEventListener("keydown", onKey, true);
    doc.addEventListener("focusin", onFocus, true);
    if (doc !== document) { document.addEventListener("keydown", onKey, true); document.addEventListener("focusin", onFocus, true); }
    win.addEventListener("resize", onResize);
    window.addEventListener("pagehide", onGone);
    lightbox = close;
    doc.documentElement.style.overflow = "hidden";
    doc.body.appendChild(root);
    show(start);
    closeBtn.focus({ preventScroll: true });
  }
  // A plain click on a picture preview opens it; ctrl-, cmd-, shift- and middle-click open the link as before.
  function watchPreviewClicks() {
    pageClick(function (e) {
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      if (!lightboxOn()) {
        // A YouTube card isn't a link of its own: without the large view it opens YouTube.
        var yt = e.target.closest && e.target.closest(".glorp-yt-card");
        if (yt) { e.preventDefault(); window.open(youtubeLink(yt.dataset.glorpYt, Number(yt.dataset.glorpStart || 0)), "_blank", "noopener"); }
        return;
      }
      var item = e.target.closest && e.target.closest(LIGHTBOX_ITEMS);
      if (!item || lightboxItems(lightboxScope(item)).indexOf(item) < 0) return;
      e.preventDefault();
      e.stopPropagation();
      // A click on a video tile is the yes its text asks for (Picture sites).
      if (item.dataset && item.dataset.glorpVideo) item._glorpAllowed = true;
      openLightbox(item);
    });
  }



  // ---- Link titles: matching
  // Which links in chat read as their title, and where each title is asked: a
  // public answer with no sign-in. YouTube's oEmbed as chat-gui asks it (chat's
  // page allows it), X posts from api.fxtwitter.com as for the pictures above,
  // Reddit's, SoundCloud's, Spotify's, Vimeo's and TikTok's oEmbed, Rumble's as
  // the app asks it (LinkTitles.kt), and Kick VODs from kick.com's own video
  // lookup, which the app's player uses. Kick clips and Twitch have no such
  // source in the app, so they stay links.
  var YOUTUBE_ID = /(?:youtube\.com\/(?:watch\?v=|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/;
  function youtubeId(href) {
    if (/#youtube\//.test(href)) return null; // bigscreen's own links stay as the site makes them
    var m = YOUTUBE_ID.exec(href);
    return m ? m[1] : null;
  }
  var X_HOSTS = ["x.com", "www.x.com", "mobile.x.com", "twitter.com", "www.twitter.com", "mobile.twitter.com"];
  function xPostId(href) {
    var url; try { url = new URL(href); } catch (e) { return null; }
    if (X_HOSTS.indexOf(url.hostname) < 0) return null;
    var m = /^\/\w{1,15}\/status\/(\d{2,19})/.exec(url.pathname);
    return m ? m[1] : null;
  }
  // SoundCloud's own pages, which aren't people, and people's pages, which aren't tracks.
  var SC_NOT_PEOPLE = ["discover", "search", "stream", "you", "upload", "charts", "settings", "messages", "notifications", "pages", "terms-of-use",
    "jobs", "imprint", "mobile", "pro", "people", "tags", "stations", "feed", "popular", "signin", "logout", "connect", "artists", "playlists"];
  var SC_NOT_TRACKS = ["likes", "followers", "following", "tracks", "albums", "sets", "reposts", "comments", "popular-tracks", "spotlight", "recommended"];
  var UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
  function titleMedia(platform, key, api, extra) {
    var m = { platform: platform, key: key, api: api, host: new URL(api).hostname };
    Object.keys(extra || {}).forEach(function (k) { m[k] = extra[k]; });
    return m;
  }
  /**
   * The link's platform, the key its title is kept under (one per post or
   * video, however the link is spelled) and where it's asked; null for links
   * that aren't read as titles. page: asked with the page's own fetch.
   */
  function linkMedia(href) {
    var id = youtubeId(href);
    if (id) return titleMedia("youtube", "yt:" + id, "https://youtube.com/oembed?url=" + encodeURIComponent("https://youtu.be/" + id) + "&format=json", { id: id, page: true });
    id = xPostId(href);
    if (id) return titleMedia("x", "x:" + id, "https://api.fxtwitter.com/status/" + id, { id: id, page: true });
    var url; try { url = new URL(href); } catch (e) { return null; }
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    var host = url.hostname.toLowerCase(), path = url.pathname, m;
    if (/^(?:www\.|old\.|new\.|np\.|m\.)?reddit\.com$/.test(host) && (m = /^\/(?:r\/(\w{2,21})\/)?comments\/([a-z0-9]{1,12})(?:\/|$)/i.exec(path))) {
      var post = "https://www.reddit.com/" + (m[1] ? "r/" + m[1] + "/" : "") + "comments/" + m[2].toLowerCase() + "/";
      return titleMedia("reddit", "rd:" + m[2].toLowerCase(), "https://www.reddit.com/oembed?url=" + encodeURIComponent(post), { sub: m[1] || "" });
    }
    if (/^(?:www\.|m\.)?soundcloud\.com$/.test(host)) {
      var parts = path.split("/").filter(Boolean), word = /^[\w-]+$/;
      var isTrack = parts.length >= 2 && parts.every(function (p) { return word.test(p); }) && SC_NOT_PEOPLE.indexOf(parts[0].toLowerCase()) < 0 &&
        (parts[1].toLowerCase() === "sets" ? parts.length === 3 : parts.length === 2 && SC_NOT_TRACKS.indexOf(parts[1].toLowerCase()) < 0);
      if (isTrack) return titleMedia("soundcloud", "sc:" + parts.join("/").toLowerCase(),
        "https://soundcloud.com/oembed?format=json&url=" + encodeURIComponent("https://soundcloud.com/" + parts.join("/")));
    }
    if (host === "open.spotify.com" && (m = /^(?:\/intl-[a-z]{2}(?:-[a-z]{2,4})?)?\/(track|album|playlist|episode)\/([A-Za-z0-9]{22})\/?$/i.exec(path))) {
      var item = m[1].toLowerCase() + "/" + m[2];
      return titleMedia("spotify", "sp:" + item, "https://open.spotify.com/oembed?url=" + encodeURIComponent("https://open.spotify.com/" + item));
    }
    if ((/^(?:www\.)?vimeo\.com$/.test(host) && (m = /^\/(?:channels\/[\w-]+\/|groups\/[\w-]+\/videos\/)?(\d{6,11})(?:\/([0-9a-f]{6,20}))?\/?$/i.exec(path))) ||
        (host === "player.vimeo.com" && (m = /^\/video\/(\d{6,11})\/?$/.exec(path)))) {
      var hash = m[2] || (/^[0-9a-f]{6,20}$/i.test(url.searchParams.get("h") || "") ? url.searchParams.get("h") : "");
      var video = m[1] + (hash ? "/" + hash.toLowerCase() : "");
      return titleMedia("vimeo", "vm:" + video, "https://vimeo.com/api/oembed.json?url=" + encodeURIComponent("https://vimeo.com/" + video));
    }
    if (/^(?:www\.|m\.)?tiktok\.com$/.test(host) && (m = /^\/@([\w.-]{1,40})\/video\/(\d{8,22})\/?$/.exec(path))) {
      return titleMedia("tiktok", "tt:" + m[2], "https://www.tiktok.com/oembed?url=" + encodeURIComponent("https://www.tiktok.com/@" + m[1] + "/video/" + m[2]));
    }
    if (/^(?:www\.)?rumble\.com$/.test(host) && (m = /^\/(v[a-z0-9]+-[^?#\s]*\.html)/i.exec(path))) {
      return titleMedia("rumble", "rumble:" + m[1].toLowerCase(), "https://rumble.com/api/Media/oembed.json?url=" + encodeURIComponent("https://rumble.com/" + m[1]));
    }
    if (/^(?:www\.)?kick\.com$/.test(host) && (m = new RegExp("^/(?:([\\w-]{1,40})/videos|video)/(" + UUID + ")/?$", "i").exec(path))) {
      return titleMedia("kick", "kick:" + m[2].toLowerCase(), "https://kick.com/api/v1/video/" + m[2].toLowerCase(), { channel: m[1] || "" });
    }
    return null;
  }
  var ENTITIES = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " " };
  /** A title as plain text: one line, and (decode) its HTML entities read, as some of these answers write them. */
  function titleText(s, decode) {
    s = typeof s === "string" ? s : "";
    if (decode) s = s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,6});/gi, function (all, e) {
      if (e.charAt(0) === "#") { var n = e.charAt(1) === "x" || e.charAt(1) === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : all; }
      return ENTITIES.hasOwnProperty(e.toLowerCase()) ? ENTITIES[e.toLowerCase()] : all;
    });
    return s.replace(/\s+/g, " ").trim();
  }
  /** [s] cut to about [n] characters, at a space where there's one near. */
  function shorten(s, n) {
    var chars = Array.from(s);
    if (chars.length <= n) return s;
    var cut = chars.slice(0, n - 1).join(""), space = cut.lastIndexOf(" ");
    return (space > n / 2 ? cut.slice(0, space) : cut).replace(/[\s.,;:]+$/, "") + "\u2026";
  }
  function titleBy(title, by) { return by ? [{ text: title }, { text: " \u00b7 " + by, dim: true }] : [{ text: title }]; }
  /** What a link reads as, in parts ({ text, dim }), from its source's answer; null when there's nothing to show. */
  function titleParts(media, answer) {
    if (!media || !answer || typeof answer !== "object") return null;
    var p = media.platform;
    if (p === "x") {
      var tweet = answer.tweet, handle = tweet && tweet.author && titleText(tweet.author.screen_name);
      if (!handle) return null;
      return [{ text: "@" + handle + ": ", dim: true }, { text: shorten(titleText(tweet.text), 80) || "post" }];
    }
    if (p === "kick") {
      var stream = answer.livestream || {}, name = titleText(stream.session_title, true);
      if (!name) return null;
      var channel = stream.channel || {};
      return titleBy(name, titleText(channel.user && channel.user.username) || titleText(channel.slug) || media.channel);
    }
    var decode = p !== "youtube", title = titleText(answer.title, decode), author = titleText(answer.author_name, decode);
    if (p === "tiktok") {
      author = author || titleText(answer.author_unique_id);
      return author ? [{ text: author + ": ", dim: true }, { text: shorten(title, 80) || "video" }] : null;
    }
    if (!title) return null;
    if (p === "youtube") return [{ text: title }, { text: " \u00b7 " + author, dim: true }];
    if (p === "reddit") {
      var sub = media.sub || (/reddit\.com\/r\/(\w{2,21})\/?/.exec(typeof answer.html === "string" ? answer.html : "") || [])[1];
      return sub ? [{ text: "r/" + sub + ": ", dim: true }, { text: title }] : [{ text: title }];
    }
    if (p === "spotify") return [{ text: title }];
    // SoundCloud's titles are "Track by Someone": the name once is enough.
    if (p === "soundcloud" && author && title.length > author.length + 4 && title.toLowerCase().slice(-(author.length + 4)) === " by " + author.toLowerCase()) title = title.slice(0, -(author.length + 4));
    return titleBy(title, author);
  }
  // ---- end of Link titles: matching

  // ---- Link titles: asking
  // Each link's source is asked once per page (the answers kept for the last 300
  // links, null ones too), two at a time, with at most 60 waiting. A host that
  // answers 429 isn't asked again for 10 minutes. Requests through the script
  // manager carry no cookies (anonymous).
  var TITLE_KEEP = 300, TITLE_AT_ONCE = 2, TITLE_QUEUE = 60, TITLE_REST = 10 * 60000;
  var titleAnswers = new Map(); // media key -> Promise of the answer (parsed JSON), or of null
  var titleWaiting = [], titleRunning = 0, titleRest = {}; // host -> until when it isn't asked
  var SKIPPED = {};
  function titleRequest(media) {
    if (media.page) {
      return fetch(media.api, { credentials: "omit" }).then(function (r) {
        return r.ok ? r.json().then(function (j) { return { status: r.status, json: j }; }) : { status: r.status };
      });
    }
    return new Promise(function (resolve) {
      GM.xmlHttpRequest({
        method: "GET", url: media.api, anonymous: true, timeout: 15000, headers: { accept: "application/json" },
        onload: function (r) { var j = null; if (r.status === 200) { try { j = JSON.parse(r.responseText); } catch (e) { /* none */ } } resolve({ status: r.status, json: j }); },
        onerror: function () { resolve(null); },
        ontimeout: function () { resolve(null); },
      });
    });
  }
  function pumpTitles() {
    while (titleRunning < TITLE_AT_ONCE && titleWaiting.length) {
      var job = titleWaiting.shift();
      if (Date.now() < (titleRest[job.media.host] || 0) || (job.still && !job.still())) { job.done(SKIPPED); continue; }
      titleRunning++;
      (function (job) {
        titleRequest(job.media).catch(function () { return null; }).then(function (r) {
          titleRunning--;
          if (r && r.status === 429) { titleRest[job.media.host] = Date.now() + TITLE_REST; job.done(SKIPPED); }
          else job.done(r && r.status === 200 ? r.json : null);
          pumpTitles();
        });
      })(job);
    }
  }
  /** [media]'s answer, asked once, or null. still: whether it's still wanted when its turn comes. */
  function askTitle(media, still) {
    if (!media) return Promise.resolve(null);
    if (titleAnswers.has(media.key)) return titleAnswers.get(media.key);
    if (Date.now() < (titleRest[media.host] || 0) || titleWaiting.length >= TITLE_QUEUE) return Promise.resolve(null);
    var answer = new Promise(function (resolve) { titleWaiting.push({ media: media, still: still, done: resolve }); }).then(function (v) {
      if (v !== SKIPPED) return v;
      // Not asked after all: a later line may ask again.
      if (titleAnswers.get(media.key) === answer) titleAnswers.delete(media.key);
      return null;
    });
    titleAnswers.set(media.key, answer);
    while (titleAnswers.size > TITLE_KEEP) titleAnswers.delete(titleAnswers.keys().next().value);
    pumpTitles();
    return answer;
  }
  function youtubeInfo(id) {
    return askTitle(linkMedia("https://youtu.be/" + id)).then(function (o) { return o && o.title ? { title: o.title, author: o.author_name || "" } : null; });
  }
  function redditInfo(href) {
    var media = linkMedia(href);
    if (!media || media.platform !== "reddit") return Promise.resolve(null);
    return askTitle(media).then(function (o) { return o && o.title ? { title: titleText(o.title, true), author: titleText(o.author_name, true) } : null; });
  }
  // Each platform's mark (Simple Icons, CC0), drawn in its colour before the title.
  var LINK_MARKS = {
    youtube: ["YouTube", "#ff0000", "M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"],
    reddit: ["Reddit", "#ff4500", "M12 0C5.373 0 0 5.373 0 12c0 3.314 1.343 6.314 3.515 8.485l-2.286 2.286C.775 23.225 1.097 24 1.738 24H12c6.627 0 12-5.373 12-12S18.627 0 12 0Zm4.388 3.199c1.104 0 1.999.895 1.999 1.999 0 1.105-.895 2-1.999 2-.946 0-1.739-.657-1.947-1.539v.002c-1.147.162-2.032 1.15-2.032 2.341v.007c1.776.067 3.4.567 4.686 1.363.473-.363 1.064-.58 1.707-.58 1.547 0 2.802 1.254 2.802 2.802 0 1.117-.655 2.081-1.601 2.531-.088 3.256-3.637 5.876-7.997 5.876-4.361 0-7.905-2.617-7.998-5.87-.954-.447-1.614-1.415-1.614-2.538 0-1.548 1.255-2.802 2.803-2.802.645 0 1.239.218 1.712.585 1.275-.79 2.881-1.291 4.64-1.365v-.01c0-1.663 1.263-3.034 2.88-3.207.188-.911.993-1.595 1.959-1.595Zm-8.085 8.376c-.784 0-1.459.78-1.506 1.797-.047 1.016.64 1.429 1.426 1.429.786 0 1.371-.369 1.418-1.385.047-1.017-.553-1.841-1.338-1.841Zm7.406 0c-.786 0-1.385.824-1.338 1.841.047 1.017.634 1.385 1.418 1.385.785 0 1.473-.413 1.426-1.429-.046-1.017-.721-1.797-1.506-1.797Zm-3.703 4.013c-.974 0-1.907.048-2.77.135-.147.015-.241.168-.183.305.483 1.154 1.622 1.964 2.953 1.964 1.33 0 2.47-.81 2.953-1.964.057-.137-.037-.29-.184-.305-.863-.087-1.795-.135-2.769-.135Z"],
    x: ["X", "currentColor", "M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z"],
    soundcloud: ["SoundCloud", "#ff5500", "M23.999 14.165c-.052 1.796-1.612 3.169-3.4 3.169h-8.18a.68.68 0 0 1-.675-.683V7.862a.747.747 0 0 1 .452-.724s.75-.513 2.333-.513a5.364 5.364 0 0 1 2.763.755 5.433 5.433 0 0 1 2.57 3.54c.282-.08.574-.121.868-.12.884 0 1.73.358 2.347.992s.948 1.49.922 2.373ZM10.721 8.421c.247 2.98.427 5.697 0 8.672a.264.264 0 0 1-.53 0c-.395-2.946-.22-5.718 0-8.672a.264.264 0 0 1 .53 0ZM9.072 9.448c.285 2.659.37 4.986-.006 7.655a.277.277 0 0 1-.55 0c-.331-2.63-.256-5.02 0-7.655a.277.277 0 0 1 .556 0Zm-1.663-.257c.27 2.726.39 5.171 0 7.904a.266.266 0 0 1-.532 0c-.38-2.69-.257-5.21 0-7.904a.266.266 0 0 1 .532 0Zm-1.647.77a26.108 26.108 0 0 1-.008 7.147.272.272 0 0 1-.542 0 27.955 27.955 0 0 1 0-7.147.275.275 0 0 1 .55 0Zm-1.67 1.769c.421 1.865.228 3.5-.029 5.388a.257.257 0 0 1-.514 0c-.21-1.858-.398-3.549 0-5.389a.272.272 0 0 1 .543 0Zm-1.655-.273c.388 1.897.26 3.508-.01 5.412-.026.28-.514.283-.54 0-.244-1.878-.347-3.54-.01-5.412a.283.283 0 0 1 .56 0Zm-1.668.911c.4 1.268.257 2.292-.026 3.572a.257.257 0 0 1-.514 0c-.241-1.262-.354-2.312-.023-3.572a.283.283 0 0 1 .563 0Z"],
    spotify: ["Spotify", "#1ed760", "M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"],
    vimeo: ["Vimeo", "#1ab7ea", "M23.9765 6.4168c-.105 2.338-1.739 5.5429-4.894 9.6088-3.2679 4.247-6.0258 6.3699-8.2898 6.3699-1.409 0-2.578-1.294-3.553-3.881l-1.9179-7.1138c-.719-2.584-1.488-3.878-2.312-3.878-.179 0-.806.378-1.8809 1.132l-1.129-1.457a315.06 315.06 0 003.501-3.1279c1.579-1.368 2.765-2.085 3.5539-2.159 1.867-.18 3.016 1.1 3.447 3.838.465 2.953.789 4.789.971 5.5069.5389 2.45 1.1309 3.674 1.7759 3.674.502 0 1.256-.796 2.265-2.385 1.004-1.589 1.54-2.797 1.612-3.628.144-1.371-.395-2.061-1.614-2.061-.574 0-1.167.121-1.777.391 1.186-3.8679 3.434-5.7568 6.7619-5.6368 2.4729.06 3.6279 1.664 3.4929 4.7969z"],
    tiktok: ["TikTok", "currentColor", "M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"],
    rumble: ["Rumble", "#85c742", "M14.4528 13.5458c.8064-.6542.9297-1.8381.2756-2.6445a1.8802 1.8802 0 0 0-.2756-.2756 21.2127 21.2127 0 0 0-4.3121-2.776c-1.066-.51-2.256.2-2.4261 1.414a23.5226 23.5226 0 0 0-.14 5.5021c.116 1.23 1.292 1.964 2.372 1.492a19.6285 19.6285 0 0 0 4.5062-2.704v-.008zm6.9322-5.4002c2.0335 2.228 2.0396 5.637.014 7.8723A26.1487 26.1487 0 0 1 8.2946 23.846c-2.6848.6713-5.4168-.914-6.1662-3.5781-1.524-5.2002-1.3-11.0803.17-16.3045.772-2.744 3.3521-4.4661 6.0102-3.832 4.9242 1.174 9.5443 4.196 13.0764 8.0121v.002z"],
    kick: ["Kick", "#53fc18", "M1.333 0h8v5.333H12V2.667h2.667V0h8v8H20v2.667h-2.667v2.666H20V16h2.667v8h-8v-2.667H12v-2.666H9.333V24h-8Z"]
  };
  function linkMarkCss() {
    return Object.keys(LINK_MARKS).map(function (p) {
      var svg = "url(\"data:image/svg+xml," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><path d='" + LINK_MARKS[p][2] + "'/></svg>") + "\")";
      return ".glorp-lt-" + p + "{background-color:" + LINK_MARKS[p][1] + ";-webkit-mask-image:" + svg + ";mask-image:" + svg + "}";
    }).join("");
  }
  /** Where in the video a link starts, in seconds: t= or start=, as 90, 90s or 1h2m3s. */
  function youtubeStart(href) {
    var url; try { url = new URL(href); } catch (e) { return 0; }
    var t = url.searchParams.get("t") || url.searchParams.get("start") || (/[#&]t=([^&]+)/.exec(url.hash) || [])[1] || "";
    if (/^\d+s?$/.test(t)) return parseInt(t, 10);
    var m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(t);
    return m && t ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0;
  }
  /** The plain watch address, keeping where it starts. */
  function youtubeLink(id, start) { return "https://www.youtube.com/watch?v=" + id + (start ? "&t=" + start + "s" : ""); }

  // In chat: a link reads as its platform's mark and its title ("Links show their
  // title", synced as linkTitles). It still opens where it went, except that a
  // YouTube link opens the plain watch address (start time kept). The link it was
  // is in its tooltip, and copying the line copies it. Titles are asked only for
  // lines that came in with the setting on and aren't hidden; one already known
  // shows anywhere.
  function lineHidden(msg) { return msg.classList.contains("glorp-hidden") || getComputedStyle(msg).display === "none"; }
  function untitle(a) {
    a.href = a.dataset.glorpHref;
    a.textContent = a.dataset.glorpText;
    a.removeAttribute("title");
    a.classList.remove("glorp-lt");
    delete a.dataset.glorpText; delete a.dataset.glorpHref; delete a.dataset.glorpLt;
  }
  // Off unless turned on (before 4.3 it was on unless turned off; a stored true stays on).
  function titlesOn() { return get("linkTitles", false) === true; }
  function titleLinks(msg) {
    var on = titlesOn();
    msg.querySelectorAll(".text a.externallink[href]").forEach(function (a) {
      if (!on) { if (a.dataset.glorpText != null) untitle(a); return; }
      if (a.dataset.glorpText != null || a.dataset.glorpLt) return;
      var media = linkMedia(a.href);
      if (!media) { a.dataset.glorpLt = "none"; return; }
      if (!titleAnswers.has(media.key) && (!msg._glorpFresh || lineHidden(msg))) return;
      a.dataset.glorpLt = "asked";
      var before = a.href;
      askTitle(media, function () { return titlesOn() && msg.isConnected && !lineHidden(msg); }).then(function (answer) {
        if (a.dataset.glorpLt === "asked") delete a.dataset.glorpLt;
        var parts = titleParts(media, answer);
        // A failed one stays a plain link (and isn't asked again while it's remembered).
        if (!parts) { if (titleAnswers.has(media.key) && a.dataset.glorpText == null) a.dataset.glorpLt = "none"; return; }
        if (!titlesOn() || a.dataset.glorpText != null || a.href !== before) return;
        var start = media.platform === "youtube" ? youtubeStart(before) : 0;
        a.dataset.glorpText = a.textContent;
        a.dataset.glorpHref = before;
        if (media.platform === "youtube") a.href = youtubeLink(media.id, start);
        a.title = before;
        a.textContent = "";
        a.classList.add("glorp-lt");
        a.appendChild(el("span", { "class": "glorp-lt-mark glorp-lt-" + media.platform, role: "img", "aria-label": LINK_MARKS[media.platform][0] + ": " }));
        parts.forEach(function (part) { if (part.text) a.appendChild(el("span", { "class": part.dim ? "glorp-lt-rest" : "glorp-lt-title", text: part.text })); });
        if (start) a.appendChild(el("span", { "class": "glorp-lt-rest", text: " · from " + clockOf(start) }));
        scrollNote("titles applied");
      });
    });
  }
  /** Copying chat's lines copies a titled link as the link it was. */
  function watchCopy() {
    document.addEventListener("copy", function (e) {
      var sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.rangeCount || !e.clipboardData) return;
      var range = sel.getRangeAt(0);
      var within = range.commonAncestorContainer;
      within = within.nodeType === 1 ? within : within.parentElement;
      var one = within && within.closest("a.glorp-lt");
      if (one) { e.clipboardData.setData("text/plain", one.dataset.glorpHref); e.preventDefault(); return; }
      var copy = range.cloneContents();
      var titled = copy.querySelectorAll("a.glorp-lt");
      if (!titled.length) return;
      titled.forEach(function (t) { t.replaceWith(document.createTextNode(t.dataset.glorpHref || t.getAttribute("href"))); });
      copy.querySelectorAll(".glorp-inline-row").forEach(function (n) { n.remove(); });
      var lines = copy.querySelectorAll(".msg-chat");
      var text = lines.length ? Array.prototype.map.call(lines, function (l) { return l.textContent.replace(/\s+/g, " ").trim(); }).join("\n") : copy.textContent;
      e.clipboardData.setData("text/plain", text);
      e.preventDefault();
    });
  }
  function clockOf(s) {
    var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
    return (h ? h + ":" + ("0" + m).slice(-2) : m) + ":" + ("0" + sec).slice(-2);
  }

  // YouTube as a card (in chat and in the Links panel) that plays in the large view,
  // or opens YouTube with the large view off. One player, only when asked.
  function youtubeCard(href) {
    var id = youtubeId(href);
    if (!id) return null;
    var start = youtubeStart(href);
    var thumb = el("div", { "class": "glorp-yt-thumb", style: "background-image:url(https://i.ytimg.com/vi/" + id + "/hqdefault.jpg)" }, [el("span", { "class": "glorp-yt-play" })]);
    var title = el("div", { "class": "glorp-inline-author" });
    var card = el("div", { "class": "glorp-inline glorp-inline-post glorp-yt-card", title: "Play" }, [thumb, title]);
    card.dataset.glorpYt = id;
    if (start) card.dataset.glorpStart = String(start);
    youtubeInfo(id).then(function (info) {
      if (!info) return;
      title.appendChild(el("strong", { text: info.title }));
      title.appendChild(el("span", { text: " · " + info.author + (start ? " · from " + clockOf(start) : "") }));
    });
    return card;
  }
  function redditCard(href) {
    var url; try { url = new URL(href); } catch (e) { return null; }
    var media = linkMedia(href);
    if (!media || media.platform !== "reddit") return null;
    var sub = (/^\/r\/([^/]+)/.exec(url.pathname) || [])[1];
    var card = el("a", { "class": "glorp-inline glorp-inline-post", href: href, target: "_blank", rel: "nofollow noopener" }, [
      el("div", { "class": "glorp-reddit-sub", text: sub ? "r/" + sub : "Reddit" }),
    ]);
    redditInfo(href).then(function (info) {
      if (!info) return;
      card.appendChild(el("div", { "class": "glorp-inline-author" }, [el("strong", { text: info.title })]));
      if (info.author) card.appendChild(el("div", { "class": "glorp-reddit-by", text: "by u/" + info.author }));
      // The post's picture (it opens large when clicked), and its text with "Show the post's text", from Reddit's JSON.
      redditPost(media.key.slice(3)).then(function (post) {
        if (!post || !card.isConnected) return;
        if (post.text && redditTextOn()) card.appendChild(el("div", { "class": "glorp-inline-text", text: post.text }));
        if (post.picture) {
          var img = el("img", { "class": "glorp-inline-img", src: post.picture, alt: "", loading: "lazy", referrerpolicy: "no-referrer" });
          img.addEventListener("error", function () { img.remove(); });
          card.appendChild(img);
        }
        scrollNote("reddit text");
      });
    });
    return card;
  }
  // A Reddit post's text (the first 600 characters) and first picture, asked once per
  // page through the same queue as the titles, so Reddit gets two requests at a time at most.
  var redditRefused = false;
  function redditPost(id) {
    var media = { key: "rdj:" + id, host: "www.reddit.com", api: "https://www.reddit.com/comments/" + id + ".json?raw_json=1&limit=1" };
    return askTitle(media).then(function (j) {
      var d = j && j[0] && j[0].data && j[0].data.children && j[0].data.children[0] && j[0].data.children[0].data;
      if (!d) {
        // Reddit refuses anonymous requests from some networks: said once a page, for problem reports.
        if (!redditRefused) { redditRefused = true; diag("reddit", "no answer for a post's picture and text (Reddit may be refusing this network)"); }
        return null;
      }
      var text = typeof d.selftext === "string" ? d.selftext.trim() : "";
      if (text.length > 600) text = text.slice(0, 600) + "…";
      // A picture post's own picture, else a gallery's first, else the link's preview.
      var first = d.media_metadata && d.gallery_data && d.gallery_data.items && d.gallery_data.items[0] && d.media_metadata[d.gallery_data.items[0].media_id];
      var pic = (/^https:\/\/i\.redd\.it\//.test(d.url || "") && /\.(?:png|jpe?g|gif|webp)$/i.test(d.url) ? d.url : null) ||
        (first && first.s && (first.s.u || first.s.gif)) ||
        (d.preview && d.preview.images && d.preview.images[0] && d.preview.images[0].source && d.preview.images[0].source.url);
      if (d.over_18 || d.spoiler) pic = null;
      return { text: text, picture: /^https:\/\//.test(pic || "") ? pic : null };
    });
  }

  // In chat: under each message, its pictures and posts (two at most). Links in a
  // message marked NSFW or NSFL only with their own setting; spoilers never.
  var INLINE_MAX = 2;
  function inlineAllowed(a) {
    if (a.classList.contains("spoilers-link")) return false;
    if (a.classList.contains("nsfl-link")) return get("picturesNsfl", false) === true;
    if (a.classList.contains("nsfw-link")) return get("picturesNsfw", false) === true;
    return true;
  }
  function inline(msg) {
    var old = msg.querySelectorAll(":scope > .glorp-inline-row");
    if (get("pictures", false) !== true) { old.forEach(function (n) { n.remove(); }); return; }
    var key = (get("picturesNsfw", false) === true ? "w" : "") + (get("picturesNsfl", false) === true ? "l" : "") + (videosOn() ? "v" : "") +
      (youtubeCardsOn() ? "y" : "") + (redditCardsOn() ? "r" : "") + (redditTextOn() ? "t" : "") + (imgurProxyOn() ? "d" : "");
    if (old.length && old[0].dataset.glorpKey === key) return;
    old.forEach(function (n) { n.remove(); });
    var links = Array.prototype.filter.call(msg.querySelectorAll(".text a.externallink[href]"), inlineAllowed);
    var made = [], seen = {};
    links.forEach(function (a) {
      if (made.length >= INLINE_MAX) return;
      // The same thing linked twice in a message (a YouTube video at any time, an X post, a
      // picture) gets one preview.
      var same = previewKey(a.href);
      if (seen[same]) return;
      seen[same] = true;
      var p = linkPreview(a.href);
      if (p) { p._glorpLink = a; made.push(p); }
    });
    if (made.length) msg.appendChild(el("div", { "class": "glorp-inline-row", "data-glorp-key": key }, made));
  }
  function inlineAll() {
    document.querySelectorAll("#chat-output-frame .msg-chat.msg-user").forEach(function (m) { inline(m); titleLinks(m); });
    loadAllowedPictures(document);
  }

  // ---- The site's user menu ------------------------------------------------------
  // Two parts added to the menu a name opens (click or right-click), as Aerith's
  // themes for the site have them: the Glorp icon you give them (synced), and
  // chat's own tag (colour and note), set through chat's /tag and /untag.
  var ICON_CHOICES = ["💗", "⭐", "👑", "🍃", "🔥", "💀", "💩", "🐸", "🤡", "🎮"];
  var TAG_COLOURS = [["green", "#61bd4f"], ["yellow", "#f2d600"], ["orange", "#ffab4a"], ["red", "#eb5a46"], ["purple", "#c377e0"],
    ["blue", "#0079bf"], ["sky", "#00c2e0"], ["lime", "#51e898"], ["pink", "#ff80ce"], ["black", "#4d4d4d"]];
  /**
   * Runs a chat command as if typed and sent, leaving whatever you were
   * writing in place. chat-gui sends on a keypress with key code 13; that
   * runs in the page's own world (the site allows inline scripts), where
   * chat's handlers see the key code.
   */
  function chatCommand(text) {
    if (!document.getElementById("chat-input-control")) return;
    var code = "(function (text) {" +
      "var input = document.getElementById('chat-input-control'); var draft = input.value; input.value = text;" +
      "var e = new KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true });" +
      "Object.defineProperty(e, 'keyCode', { get: function () { return 13; } });" +
      "Object.defineProperty(e, 'which', { get: function () { return 13; } });" +
      "input.dispatchEvent(e); input.value = draft; input.dispatchEvent(new Event('input', { bubbles: true }));" +
      "})(" + JSON.stringify(text) + ");";
    var script = document.createElement("script");
    script.textContent = code;
    (document.head || document.documentElement).appendChild(script);
    script.remove();
  }
  /** The colour and note chat has for [nick], read off their messages. */
  function chatTag(nick) {
    var line = document.querySelector('.msg-user[data-username="' + nick.toLowerCase() + '"][class*="msg-tagged-"]');
    if (!line) return null;
    var m = /msg-tagged-([a-z]+)/.exec(line.className);
    return m ? { colour: m[1], note: line.getAttribute("title") || "" } : null;
  }
  function renderUserInfo(menu) {
    var name = menu.querySelector(".user-identity .username");
    var nick = name && name.textContent.trim();
    var old = menu.querySelector("#glorp-userinfo");
    if (old) old.remove();
    if (!nick) return;
    var key = nick.toLowerCase();
    var box = el("div", { id: "glorp-userinfo" });
    // Your icon for them.
    box.appendChild(el("h5", { text: "Your icon for them" }));
    var now = icons()[key];
    var row = el("div", { "class": "glorp-choices" });
    ICON_CHOICES.concat(now && ICON_CHOICES.indexOf(now) < 0 ? [now] : []).forEach(function (icon) {
      row.appendChild(el("button", { type: "button", "class": "glorp-choice" + (icon === now ? " picked" : ""), tip: icon === now ? "Remove" : "Use this", text: icon, onclick: function () {
        var next = Object.assign({}, icons());
        if (next[key] === icon) delete next[key]; else next[key] = icon;
        set("nameIcons", next);
        renderUserInfo(menu);
      } }));
    });
    box.appendChild(row);
    // Chat's tag.
    var tag = chatTag(nick);
    box.appendChild(el("h5", { text: "Tag" }));
    var picked = tag ? tag.colour : null;
    var swatches = el("div", { "class": "glorp-choices" });
    var note = el("input", { "class": "form-control", placeholder: "Why? (a note)", value: tag ? tag.note : "" });
    TAG_COLOURS.forEach(function (c) {
      var b = el("button", { type: "button", "class": "glorp-choice glorp-swatch" + (c[0] === picked ? " picked" : ""), tip: c[0], style: "background:" + c[1] + ";color:" + c[1] });
      b.addEventListener("click", function () {
        picked = c[0];
        swatches.querySelectorAll(".glorp-swatch").forEach(function (x) { x.classList.toggle("picked", x === b); });
      });
      swatches.appendChild(b);
    });
    box.appendChild(swatches);
    box.appendChild(el("div", { "class": "glorp-tagrow" }, [
      note,
      el("button", { type: "button", "class": "btn btn-dark", text: "Set", onclick: function () {
        if (!picked) return;
        chatCommand("/tag " + nick + " " + picked + (note.value.trim() ? " " + note.value.trim() : ""));
        setTimeout(function () { renderUserInfo(menu); }, 300);
      } }),
      tag ? el("button", { type: "button", "class": "btn btn-dark", text: "Remove", onclick: function () {
        chatCommand("/untag " + nick);
        setTimeout(function () { renderUserInfo(menu); }, 300);
      } }) : null,
    ]));
    box.appendChild(el("div", { "class": "glorp-tagrow glorp-logrow" }, [
      el("button", { type: "button", "class": "btn btn-dark", text: "Log search", tip: "Their messages, from rustlesearch.dev", onclick: function () {
        var fields = searchPanel.querySelectorAll("input");
        fields[0].value = nick; fields[1].value = "";
        runSearch(nick, "");
        openFinder("search");
      } }),
      el("button", { type: "button", "class": "btn btn-dark", text: "Mentions", tip: "Messages naming them, from the last 35 days", onclick: function () {
        mentionsPanel._name.value = nick;
        showMentionsOf(nick);
        openFinder("mentions");
      } }),
      el("button", { type: "button", "class": "btn btn-dark", text: "Conversation", tip: "Their chat in the last 2 hours; add others to see them talk", onclick: function () {
        convoWith(nick);
      } }),
    ]));
    var info = menu.querySelector(".user-info");
    var messages = info && Array.prototype.find.call(info.querySelectorAll(":scope > h5"), function (h) { return /^Messages/.test(h.textContent.trim()); });
    if (messages) info.insertBefore(box, messages);
    else if (info) info.appendChild(box);
  }
  function watchUserInfo() {
    var menu = document.getElementById("chat-user-info");
    if (!menu) return;
    menu.classList.add("glorp-menu");
    var shownFor = null;
    new MutationObserver(function () {
      var open = menu.classList.contains("active");
      var nick = (menu.querySelector(".user-identity .username") || {}).textContent;
      if (!open) { shownFor = null; return; }
      if (nick && nick !== shownFor) { shownFor = nick; renderUserInfo(menu); }
    }).observe(menu, { attributes: true, attributeFilter: ["class"], subtree: true, childList: true, characterData: true });
  }

  // ---- Mentions ---------------------------------------------------------------------
  // Messages naming you, newest first, in a menu of its own beside the whisper
  // button. They come from StrawWaffle's chat archive through the Glorp API (the
  // last ~35 days), or polecat.me's chat logger when the API doesn't answer.
  // polecat allows 60 requests a minute; past that, or on a 429, it isn't asked
  // until it says. A list keeps whichever answered its first page.
  var POLECAT = "https://polecat.me";
  var polecatRest = 0;
  var mentions = { nick: null, lines: [], loading: false, ended: false, failed: false, source: null, windowFrom: null };
  var emoteNames = null;
  function loadEmoteNames() {
    if (emoteNames) return Promise.resolve(emoteNames);
    var cdn = site === "omniliberal.dev" ? "https://cdn.omniliberal.dev" : "https://cdn.destiny.gg";
    return request("GET", cdn + "/emotes/emotes.json").then(function (r) {
      emoteNames = new Set(JSON.parse(r.text).map(function (e) { return e.prefix; }));
      return emoteNames;
    }).catch(function () { emoteNames = new Set(); return emoteNames; });
  }
  function myNick() {
    var input = document.getElementById("chat-input-control");
    var m = input && /^Write something (\S+) \.\.\.$/.exec(input.placeholder || "");
    return m ? m[1] : null;
  }
  function polecatPage(nick, offset) { return polecatGet("/api/mentions/" + encodeURIComponent(nick) + "?size=50&offset=" + offset); }
  /** One request to the Glorp API's chat logs (StrawWaffle's archive): the parsed JSON, or a rejection. */
  function archiveGet(path) {
    return request("GET", API + path).then(function (r) {
      if (r.status !== 200) throw new Error(String(r.status));
      return JSON.parse(r.text);
    });
  }
  /** An archive line in polecat's shape, which the drawing code reads: date in ms, flairs comma-joined. */
  function fromArchive(l) { return { id: l.id, date: l.at, nick: l.nick, flairs: (l.flairs || []).join(","), text: l.text }; }
  /** A mentions page from [source] ("archive" or "polecat"): { lines (newest first), ended, windowFrom }. */
  function mentionsPage(source, m) {
    if (source === "polecat") return polecatPage(m.nick, m.lines.length).then(function (page) {
      return { lines: page.sort(function (a, b) { return b.date - a.date; }), ended: page.length < 50 };
    });
    var oldest = m.lines[m.lines.length - 1];
    return archiveGet("/mentions?nick=" + encodeURIComponent(m.nick) + "&before=" + (oldest ? oldest.date : Date.now() + 60000)).then(function (body) {
      var lines = (body.mentions || []).map(fromArchive).reverse();
      return { lines: lines, ended: lines.length < 50, windowFrom: body.windowFrom || null };
    });
  }
  /** [ask](source) from the source already chosen, else the archive, else polecat: resolves [source, answer]. */
  function fromSources(chosen, ask) {
    if (chosen) return ask(chosen).then(function (a) { return [chosen, a]; });
    return ask("archive").then(function (a) { return ["archive", a]; }, function () {
      return ask("polecat").then(function (a) { return ["polecat", a]; });
    });
  }
  /** One request to polecat.me, kept within its limit (60 a minute; after a 429, nothing until it says). */
  function polecatGet(path) {
    if (Date.now() < polecatRest) return Promise.reject(new Error("resting"));
    return new Promise(function (resolve, reject) {
      GM.xmlHttpRequest({
        method: "GET", url: POLECAT + path, anonymous: true, timeout: 15000,
        onload: function (r) {
          var head = r.responseHeaders || "";
          var left = /ratelimit-remaining:\s*(\d+)/i.exec(head);
          if (r.status === 429 || (left && left[1] === "0")) {
            var wait = /retry-after:\s*(\d+)/i.exec(head) || /ratelimit-reset:\s*(\d+)/i.exec(head);
            polecatRest = Date.now() + Math.min(3600, wait ? +wait[1] : 60) * 1000;
          }
          if (r.status !== 200) return reject(new Error(String(r.status)));
          try { resolve(JSON.parse(r.responseText)); } catch (e) { reject(e); }
        },
        onerror: function () { reject(new Error("network")); },
        ontimeout: function () { reject(new Error("timeout")); },
      });
    });
  }
  function moreMentions() {
    var m = mentions;
    if (!m.nick || m.loading || m.ended) return;
    m.loading = true; m.failed = false; renderMentions();
    Promise.all([fromSources(m.source, function (source) { return mentionsPage(source, m); }), loadEmoteNames()]).then(function (got) {
      if (m !== mentions) return;
      m.source = got[0][0];
      var page = got[0][1];
      if (page.windowFrom) m.windowFrom = page.windowFrom;
      var known = new Set(m.lines.map(function (l) { return l.id; }));
      page.lines.forEach(function (l) { if (!known.has(l.id)) m.lines.push(l); });
      if (page.ended) m.ended = true;
    }).catch(function () { if (m === mentions) m.failed = true; }).then(function () {
      if (m !== mentions) return;
      m.loading = false; renderMentions();
    });
  }
  function showMentionsOf(nick) {
    mentions = { nick: nick, lines: [], loading: false, ended: false, failed: false, source: null, windowFrom: null };
    // A new name starts at its newest end, whichever way up.
    var old = mentionsPanel && mentionsPanel.querySelector("#glorp-mentions-list");
    if (old) old.textContent = "";
    renderMentions();
    moreMentions();
  }
  /** One logged message in the chat's own markup, emotes as the site's emote classes draw them. */
  /** A word that is [nick], as chat writes it: maybe an @ before, punctuation after. */
  function namePattern(nick) {
    return new RegExp("^@?" + nick.replace(/[^\w]/g, "") + "[^\\w]*$", "i");
  }
  /**
   * [opts]: around (default true), a click on the line opens the chat around it;
   * names, a click on the name offers their messages or their mentions;
   * to, whom the line names (Mentions), for "Just these two".
   */
  // Names the window knows: everyone who wrote a line loaded in it (learned before drawing),
  // and everyone in chat now (chat's own list, heard with what they watch).
  var finderNicks = new Set();
  function learnNicks(lines) {
    lines.forEach(function (l) {
      if (!l || !l.nick) return;
      finderNicks.add(String(l.nick).toLowerCase());
      if (/^\w{1,30}$/.test(l.nick) && !chatNames.has(String(l.nick).toLowerCase())) heardName(String(l.nick), 0);
    });
  }

  // ---- Name suggestions -------------------------------------------------------------
  // chat-gui's own suggestions belong to the message box alone (its ChatAutoComplete
  // isn't reachable from outside), so Glorp's name fields get the same here: from one
  // letter (an @ first is left out), everyone chat has named (chatNames), those who
  // wrote most recently first, then names picked here, then A to Z. Tab and Shift+Tab
  // go through them writing each in, as in chat; the arrows move without writing; Enter
  // or a click takes one; Escape closes the list (not the window).
  var namePicks = new Map(); // nick (lower case) -> when it was picked here
  function nameSuggestions(prefix) {
    var q = prefix.toLowerCase(), out = [];
    chatNames.forEach(function (n, key) { if (key.indexOf(q) === 0 && (q || n.spoke || namePicks.has(key))) out.push(n); });
    function weight(n) { return Math.max(n.spoke, namePicks.get(n.nick.toLowerCase()) || 0); }
    out.sort(function (a, b) {
      var ka = a.nick.toLowerCase(), kb = b.nick.toLowerCase();
      return (kb === q) - (ka === q) || weight(b) - weight(a) || (ka < kb ? -1 : ka > kb ? 1 : 0);
    });
    return out.slice(0, 20).map(function (n) { return n.nick; });
  }
  /**
   * Suggestions under [input]. opts.atOnly: only after an @ or on Tab (a field for
   * words, not names). opts.onPick(nick): a name taken with Enter or a click, after it's
   * written in; without it, Enter takes the name and submits as usual when nothing changed.
   */
  function suggestNames(input, opts) {
    opts = opts || {};
    var list = null, items = [], at = -1, span = null;
    input.setAttribute("autocomplete", "off");
    function wordAt() {
      var v = input.value, caret = input.selectionStart == null ? v.length : input.selectionStart, a = caret, b = caret;
      while (a > 0 && !/[\s,]/.test(v.charAt(a - 1))) a--;
      while (b < v.length && !/[\s,]/.test(v.charAt(b))) b++;
      return { start: a, end: b, text: v.slice(a, b) };
    }
    function close() { if (list) list.remove(); list = null; items = []; at = -1; span = null; }
    function draw() {
      var host = input.closest(".chat-menu-inner") || input.parentNode;
      if (!list) {
        list = el("ul", { "class": "glorp-suggest", role: "listbox" });
        list.addEventListener("mousedown", function (e) {
          var li = e.target.closest("li");
          e.preventDefault(); // the field keeps the focus
          if (li) take(Number(li.getAttribute("data-index")), true);
        });
        host.appendChild(list);
        // The window's own colour, or chat's dark grey where the window's is see-through.
        var bg = host.ownerDocument.defaultView.getComputedStyle(host).backgroundColor;
        if (!bg || bg === "transparent" || /rgba\(.*,\s*0\)$/.test(bg)) list.style.background = "#1b1b1b";
      }
      list.textContent = "";
      items.forEach(function (n, i) { list.appendChild(el("li", { "class": "glorp-suggest-item" + (i === at ? " active" : ""), role: "option", "data-index": String(i), text: n })); });
      var r = input.getBoundingClientRect(), h = host.getBoundingClientRect();
      list.style.left = (r.left - h.left) + "px";
      list.style.top = (r.bottom - h.top + 2) + "px";
      list.style.minWidth = Math.min(r.width, 260) + "px";
      var on = list.querySelector(".active");
      if (on) on.scrollIntoView({ block: "nearest" });
    }
    function search(force) {
      var w = wordAt(), hasAt = w.text.charAt(0) === "@", q = hasAt ? w.text.slice(1) : w.text;
      if ((opts.atOnly && !hasAt && !force) || (!q && !force) || /\W/.test(q)) { close(); return false; }
      items = nameSuggestions(q);
      if (!items.length) { close(); return false; }
      span = w;
      at = items[0].toLowerCase() === q.toLowerCase() ? 0 : -1;
      draw();
      return true;
    }
    function write(i) {
      var v = input.value, name = items[i];
      input.value = v.slice(0, span.start) + name + v.slice(span.end);
      span = { start: span.start, end: span.start + name.length, text: name };
      input.setSelectionRange(span.end, span.end);
      namePicks.set(name.toLowerCase(), Date.now());
    }
    function take(i, clicked) {
      var name = items[i], same = span && span.text === name;
      write(i);
      close();
      if (opts.onPick) opts.onPick(name);
      else if (clicked) input.focus();
      return !same || !!opts.onPick;
    }
    input.addEventListener("input", function () { search(false); });
    input.addEventListener("blur", function () { setTimeout(function () { if (input.getRootNode().activeElement !== input) close(); }, 150); });
    input.addEventListener("keydown", function (e) {
      if (e.key === "Tab" && !e.altKey && !e.ctrlKey && !e.metaKey) {
        var fresh = !list;
        if (fresh && !search(true)) return; // nothing to suggest: Tab moves on
        e.preventDefault();
        at = fresh ? (e.shiftKey ? items.length - 1 : 0) : (at + (e.shiftKey ? -1 : 1) + items.length) % items.length;
        write(at);
        draw();
      } else if (!list) return;
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        at = (at + (e.key === "ArrowUp" ? -1 : 1) + items.length) % items.length;
        draw();
      } else if (e.key === "Enter" && at >= 0) {
        if (take(at, false)) { e.preventDefault(); e.stopImmediatePropagation(); }
      } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    });
  }
  /** A word that is a known name, as written (an @ before and punctuation after left out), or null. */
  function nameIn(word) {
    var m = /^@?(\w{3,30})[^\w]*$/.exec(word);
    if (!m) return null;
    var key = m[1].toLowerCase();
    return finderNicks.has(key) || watchingOf.has(key) ? m[1] : null;
  }
  // Lines of the logs as chat draws its own: greentext, a message's NSFW / NSFL / spoiler
  // marks on its links (as chat-gui's UrlFormatter), and with opts.media the pictures, cards
  // and link titles under it (inline, titleLinks), by the same settings as chat.
  function linkTags(text) {
    var t = String(text || "");
    return (/\bnsfl\b/i.test(t) ? " nsfl-link" : "") + (/\bnsfw\b/i.test(t) ? " nsfw-link" : "") + (/\bspoilers?\b/i.test(t) ? " spoilers-link" : "");
  }
  // A log line is drawn once and kept with its message, so drawing a list again keeps its pictures.
  var drawnLines = new WeakMap();
  function logLine(l, make) {
    var line = drawnLines.get(l);
    if (!line) { line = make(); drawnLines.set(l, line); }
    return line;
  }
  function mentionLine(l, hit, opts) {
    opts = opts || {};
    var text = el("span", { "class": "text" + (/^\s*>/.test(l.text || "") ? " greentext" : "") }), tags = linkTags(l.text);
    (l.text || "").split(/(\s+)/).forEach(function (word) {
      if (emoteNames && emoteNames.has(word)) { text.appendChild(el("div", { "class": "emote " + word, title: word, text: word })); return; }
      if (/^https?:\/\/\S+$/i.test(word)) { text.appendChild(el("a", { "class": "externallink" + tags, href: word, target: "_blank", rel: "nofollow noopener", text: word })); return; }
      // A name in the message offers the same as the sender's: their messages, or mentions of them.
      var who = opts.names ? nameIn(word) : null;
      if (who) {
        var span = el("span", { "class": "glorp-name" + (hit && hit.test(word) ? " glorp-hit" : ""), tip: "Their messages, or mentions of them", text: word });
        span.addEventListener("click", function (e) { openNickMenu(e, who, opts.extra && opts.extra(who)); });
        text.appendChild(span);
      } else if (hit && hit.test(word)) text.appendChild(el("span", { "class": "glorp-hit", text: word }));
      else text.appendChild(document.createTextNode(word));
    });
    // polecat keeps each line's flairs (flair13, subscriber…): as classes, the site's flairs.css colours the name.
    var flairs = String(l.flairs || "").split(",").filter(function (f) { return /^[\w-]+$/.test(f); });
    var when = new Date(l.date);
    var around = opts.around !== false;
    var name = el("a", { "class": ["user"].concat(flairs).join(" "), text: l.nick });
    var line = el("div", { "class": "msg-chat msg-user glorp-mention-line" + (around ? " glorp-around" : ""), title: around ? "Show the conversation around this" : "" }, [
      el("time", { "class": "time", text: ("0" + when.getHours()).slice(-2) + ":" + ("0" + when.getMinutes()).slice(-2) + " " }),
      name, el("span", { "class": "ctrl", text: ": " }), text,
    ]);
    if (opts.names) {
      setTip(name, "Their messages, or mentions of them");
      name.addEventListener("click", function (e) { openNickMenu(e, l.nick, opts.extra && opts.extra(l.nick)); });
    }
    if (around) line.addEventListener("click", function (e) {
      if (e.target.closest("a[href],.glorp-inline-row")) return; // a link in the message, or its picture or card, opens itself
      openConvoAround(l, opts.to);
    });
    if (opts.media) {
      inline(line);
      line._glorpFresh = titlesOn();
      titleLinks(line);
    }
    return line;
  }
  // A name clicked in Mentions, Log search or Conversation: their messages, or what's said to them.
  var nickMenu = null;
  function closeNickMenu() { if (nickMenu) { nickMenu.remove(); nickMenu = null; } }
  /** In the Conversation tab with names chosen: add [nick] to them, or take them out. */
  function convoMenuItems(nick) {
    var c = convo, inConvo = convoPanel && convoPanel.classList.contains("active") && c.from != null && c.users.length;
    if (!inConvo) return [];
    var key = nick.toLowerCase(), has = c.users.some(function (u) { return u.toLowerCase() === key; });
    if (has) return c.users.length > 1 ? [el("button", { type: "button", role: "menuitem", text: "Take out of this conversation", onclick: function (ev) {
      ev.stopPropagation(); closeNickMenu();
      changeConvo({ users: c.users.filter(function (u) { return u.toLowerCase() !== key; }) });
    } })] : [];
    return c.users.length < CONVO_USERS ? [el("button", { type: "button", role: "menuitem", text: "Add to this conversation", onclick: function (ev) {
      ev.stopPropagation(); closeNickMenu();
      addConvoNames(nick);
    } })] : [];
  }
  function openNickMenu(e, nick, extra) {
    e.preventDefault();
    e.stopPropagation();
    closeNickMenu();
    var host = e.target.closest(".chat-menu-inner");
    if (!host) return;
    var box = host.getBoundingClientRect();
    nickMenu = el("div", { "class": "glorp-nick-menu", role: "menu" }, [
      el("div", { "class": "glorp-nick-title", text: nick }),
      el("button", { type: "button", role: "menuitem", text: "Their messages (Log search)", onclick: function (ev) {
        ev.stopPropagation(); closeNickMenu();
        var fields = searchPanel.querySelectorAll("input");
        fields[0].value = nick; fields[1].value = "";
        runSearch(nick, "");
        openFinder("search");
      } }),
      el("button", { type: "button", role: "menuitem", text: "Mentions of them", onclick: function (ev) {
        ev.stopPropagation(); closeNickMenu();
        mentionsPanel._name.value = nick;
        showMentionsOf(nick);
        openFinder("mentions");
      } }),
      el("button", { type: "button", role: "menuitem", text: "Conversation with them", tip: "Their chat in the last 2 hours", onclick: function (ev) {
        ev.stopPropagation(); closeNickMenu();
        convoWith(nick);
      } }),
    ].concat(extra || [], convoMenuItems(nick)));
    nickMenu.style.left = Math.max(4, Math.min(e.clientX - box.left, box.width - 210)) + "px";
    nickMenu.style.top = (e.clientY - box.top + 6) + "px";
    host.appendChild(nickMenu);
    // Clicks anywhere else close it: on the page the window is on (bigscreen's, when it's
    // there). Set now, not later: the click that opened it is past the page already.
    var doc = host.ownerDocument;
    doc.addEventListener("click", function off(ev) {
      if (nickMenu && ev.composedPath().indexOf(nickMenu) >= 0) return;
      doc.removeEventListener("click", off, true);
      closeNickMenu();
    }, true);
  }

  // ---- Conversation: chat between two times
  // From StrawWaffle's chat archive through the Glorp API (back to 2013), or
  // polecat.me's convo (from December 2025) when the API doesn't answer; a
  // conversation keeps whichever answered its first page, since their cursors
  // differ. For everyone, or a few names (only to each other, if asked), oldest first, 200
  // lines a page. A line clicked in Mentions, Log search or Links opens here, 10
  // minutes either side, marked. Asked only when shown or scrolled to the end; what
  // was loaded is kept for the page, so going back to it asks nothing.
  var CONVO_AROUND = 10 * 60000, CONVO_PAGE = 200, CONVO_USERS = 10, CONVO_STEP = 10 * 60000, CONVO_PAIR = 60 * 60000, CONVO_SEEK = 2000;
  var convo = { users: [], from: null, to: null, mutual: false, mark: null, lines: [], next: null, loading: false, ended: false, failed: false, source: null };
  var convoKept = new Map();
  var convoPanel = null;
  function utcParam(ms) {
    var d = new Date(ms), z = function (n) { return ("0" + n).slice(-2); };
    return d.getUTCFullYear() + "-" + z(d.getUTCMonth() + 1) + "-" + z(d.getUTCDate()) + "T" + z(d.getUTCHours()) + ":" + z(d.getUTCMinutes()) +
      (d.getUTCSeconds() ? ":" + z(d.getUTCSeconds()) : "") + "Z";
  }
  function convoKey(c) { return c.users.join(",").toLowerCase() + "|" + c.from + "|" + c.to; }
  /** A page of chat from [source] between [from] and [to] after [after] (that source's cursor): { lines, next }. */
  function convoPage(source, users, from, to, after) {
    if (source === "polecat") {
      return polecatGet("/api/convo_range?from=" + utcParam(from) + (to != null ? "&to=" + utcParam(to) : "") + "&size=" + CONVO_PAGE +
        (users.length ? "&users=" + users.map(encodeURIComponent).join(",") : "") + (after != null ? "&after_id=" + after : "")).then(function (body) {
        return { lines: body.messages || [], next: body.next_after_id == null ? null : body.next_after_id };
      });
    }
    return archiveGet("/convo?from=" + from + (to != null ? "&to=" + to : "") + (users.length ? "&users=" + users.map(encodeURIComponent).join(",") : "") +
      (after != null ? "&after=" + after : "")).then(function (body) {
      return { lines: (body.messages || []).map(fromArchive), next: body.next == null ? null : body.next };
    });
  }
  /** The "From …" line under a list: the archive, or polecat.me's logs with [extra] (e.g. a link to the same view there). */
  function showCredit(id, source, polecatPage, extra) {
    var p = document.getElementById(id);
    if (!p) return;
    p.textContent = "";
    if (source === "archive") p.appendChild(document.createTextNode("From StrawWaffle's chat archive"));
    else if (source === "polecat") {
      [document.createTextNode("From "), el("a", { href: polecatPage, target: "_blank", rel: "noopener", text: "polecat.me" }),
        document.createTextNode("'s chat logs")].concat(extra || []).forEach(function (n) { p.appendChild(n); });
    }
  }
  /** "More messages below": the bottom, and every page still to come up to the end. */
  var CONVO_FOLLOW = 5000;
  function convoToNewest() {
    var c = convo, sc = convoPanel.querySelector(".scrollable");
    sc.scrollTop = convoNewestFirst() ? 0 : sc.scrollHeight;
    if (!c.ended && c.from != null) { c.follow = true; moreConvo(); }
    markConvoBars();
  }
  /**
   * The bars over the lines: "More messages below" (oldest first), as chat's own, once you're
   * more than a screen from the bottom or more is still to load; and over the top, once you're
   * more than a screen down, back to the start, or newest first, back to the newest.
   */
  function markConvoBars() {
    if (!convoPanel) return;
    var c = convo, rev = convoNewestFirst(), sc = convoPanel.querySelector(".scrollable"), wrap = convoPanel.querySelector(".glorp-convo-lines");
    var away = sc.scrollHeight - sc.scrollTop - sc.clientHeight;
    wrap.classList.toggle("chat-unpinned", !rev && c.from != null && !c.follow && (away > sc.clientHeight || (away > 40 && !c.ended)));
    wrap.classList.toggle("glorp-scrolled", c.from != null && sc.scrollTop > sc.clientHeight);
    convoPanel._fields.top.textContent = rev ? "Back to the newest" : "Back to the start";
  }
  /** The cursor that carries on after [line]: polecat's is its id, the archive's its time. */
  function convoAfter(source, line) { return source === "polecat" ? line.id : line.date; }
  function moreConvo() {
    var c = convo;
    if (c.loading || c.ended || c.from == null) return;
    c.loading = true; c.failed = false; renderConvo();
    Promise.all([fromSources(c.source, function (source) { return convoPage(source, c.users, c.from, c.to, c.next); }), loadEmoteNames()]).then(function (got) {
      if (c !== convo) return;
      c.source = got[0][0];
      var page = got[0][1];
      page.lines.forEach(function (m) { c.lines.push(m); });
      c.next = page.next;
      if (c.next == null) c.ended = true;
    }).catch(function () { if (c === convo) c.failed = true; }).then(function () {
      if (c !== convo) return;
      c.loading = false;
      renderConvo(true);
      // Jumping to the newest: pages until the end, kept at the bottom.
      if (c.follow) {
        var sc = convoPanel.querySelector(".scrollable");
        sc.scrollTop = convoNewestFirst() ? 0 : sc.scrollHeight;
        if (!c.failed && !c.ended && c.lines.length < CONVO_FOLLOW) { moreConvo(); return; }
        c.follow = false;
      }
      // A busy stretch: pages until the marked line is in.
      var last = c.lines[c.lines.length - 1];
      if (c.mark && !c.failed && !c.ended && c.lines.length < CONVO_SEEK && last && last.date < c.mark.date + 2000 &&
        !c.lines.some(function (m) { return isMarked(m, c.mark); })) moreConvo();
    });
  }
  /** Ten minutes more before: only that stretch is asked (a few pages at most), put ahead of what's loaded. */
  function earlierConvo() {
    var c = convo;
    if (c.extending || c.from == null) return;
    c.extending = true; c.extendFailed = false; renderConvo();
    var from = c.from - CONVO_STEP, got = [], pages = 0, source = c.source;
    // The same source as what's loaded, so the lines join up.
    function page(after) {
      return fromSources(source, function (s) { return convoPage(s, c.users, from, c.from, after); }).then(function (answer) {
        source = answer[0];
        answer[1].lines.forEach(function (m) { got.push(m); });
        if (answer[1].next != null && ++pages < 5) return page(answer[1].next);
      });
    }
    page(null).then(function () {
      c.extending = false;
      if (c !== convo) return;
      var known = new Set(c.lines.map(function (m) { return m.id; }));
      var wider = { users: c.users, from: from, to: c.to, mutual: c.mutual, mark: c.mark, lines: got.filter(function (m) { return !known.has(m.id); }).concat(c.lines),
        next: c.next, loading: false, ended: c.ended, failed: false, source: source };
      keepConvo(wider);
      convo = wider;
      renderConvo(false);
    }).catch(function () { c.extending = false; c.extendFailed = true; if (c === convo) renderConvo(); });
  }
  /** Ten minutes more after (up to now): carries on from the last line loaded. */
  function laterConvo() {
    var c = convo;
    if (c.to == null) return;
    var to = c.to + CONVO_STEP;
    if (to > Date.now()) to = null;
    var key = convoKey({ users: c.users, from: c.from, to: to });
    var last = c.lines[c.lines.length - 1];
    var wider = convoKept.get(key) || { users: c.users, from: c.from, to: to, mutual: c.mutual, mark: c.mark, lines: c.lines.slice(),
      next: last && c.source ? convoAfter(c.source, last) : null, loading: false, ended: false, failed: false, source: c.source };
    keepConvo(wider);
    convo = wider;
    renderConvo();
    if (!wider.ended) moreConvo();
  }
  function keepConvo(c) {
    var key = convoKey(c);
    convoKept.delete(key);
    convoKept.set(key, c);
    while (convoKept.size > 20) convoKept.delete(convoKept.keys().next().value);
  }
  /** The marked line's writer and the person it names (from the lines loaded, or whom the mentions were of), while showing everyone. */
  function convoPair(c) {
    var mark = c.mark;
    if (!mark || c.users.length) return null;
    var nicks = new Map();
    c.lines.forEach(function (m) { nicks.set(String(m.nick).toLowerCase(), m.nick); });
    var other = null;
    String(mark.text || "").split(/\W+/).some(function (w) {
      var n = nicks.get(w.toLowerCase());
      if (n && n.toLowerCase() !== mark.nick) { other = n; return true; }
      return false;
    });
    if (!other && mark.to && mark.to.toLowerCase() !== mark.nick) other = mark.to;
    return other ? [nicks.get(mark.nick) || mark.nick, other] : null;
  }
  /** Shows the conversation [q] (users, from, to, mark), from what's kept if it was loaded before. */
  function showConvo(q) {
    var key = convoKey(q);
    convo = convoKept.get(key) || { users: q.users, from: q.from, to: q.to, mutual: false, lines: [], next: null, loading: false, ended: false, failed: false, source: null };
    convo.mark = q.mark || null;
    if (q.mutual != null) convo.mutual = q.mutual && q.users.length > 1;
    convo.preset = q.preset || null;
    convo.scrollToMark = true;
    keepConvo(convo);
    renderConvo(true);
    if (convoNewestFirst() && !convo.mark && convo.to == null && !convo.ended) { convo.follow = true; moreConvo(); }
    else if (!convo.lines.length && !convo.ended) moreConvo();
  }
  /** A line clicked: the chat around it; [to] is whom it names, when known. */
  function openConvoAround(l, to) {
    var at = l.ts ? Date.parse(l.ts) : l.date;
    if (!isFinite(at)) return;
    openFinder("convo");
    showConvo({ users: [], from: at - CONVO_AROUND, to: at + CONVO_AROUND, mark: { nick: String(l.nick || "").toLowerCase(), date: at, text: String(l.text || "").trim(), to: to || null } });
  }
  function isMarked(m, mark) {
    return !!mark && String(m.nick).toLowerCase() === mark.nick && Math.abs(m.date - mark.date) < 2000 && (!mark.text || String(m.text || "").trim() === mark.text);
  }
  function rustleDay(mark) {
    var day = new Date(mark.date).toISOString().slice(0, 10);
    return "https://rustlesearch.dev/?username=" + encodeURIComponent(mark.nick) + "&start_date=" + day + "&end_date=" + day + "&channel=Destinygg";
  }
  // The order switches (Mentions, Log search, Conversation, Links): an arrow pointing to the
  // end the newest is at, "Newest"; a click turns the list over. Each list its own, this browser only.
  var ORDER_ICON = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 3 4.5 10.5l1.4 1.4L11 6.8V21h2V6.8l5.1 5.1 1.4-1.4z'/%3E%3C/svg%3E\")";
  /** A switch for a list whose newest end is [up]() ? the bottom : the top; [flip] turns it over. */
  function orderSlot(up, flip) {
    var slot = el("span", { "class": "glorp-order-slot" });
    function draw() {
      var bottom = up();
      slot.textContent = "";
      var b = el("button", { type: "button", "class": "glorp-chip glorp-order" + (bottom ? " glorp-order-down" : ""), "aria-label": bottom ? "Newest at the bottom" : "Newest at the top",
        tip: bottom ? "The newest at the bottom, as chat reads. Click for the newest at the top" : "The newest at the top. Click for the newest at the bottom, as chat reads",
        onclick: function () { flip(); draw(); } }, [el("span", { "class": "glorp-order-icon", "aria-hidden": "true" }), "Newest"]);
      slot.appendChild(b);
    }
    draw();
    return slot;
  }
  /** Conversation newest first (state.local.convoNewest, this browser only) instead of as chat reads, oldest first. */
  /** "Back to the top" over [scroller]'s top (wrapped in a .glorp-lines-wrap), once it's more than a screen down. */
  /** With [up]() true (the newest at the bottom), it's "Back to the newest" over the bottom instead. */
  function topBar(scroller, up) {
    var bar = el("div", { "class": "chat-scroll-notify glorp-to-top", role: "button", tabindex: "0", text: "Back to the top", onclick: function () {
      scroller.scrollTop = up && up() ? scroller.scrollHeight : 0;
    } });
    bar.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); bar.click(); } });
    var mark = function () {
      if (!bar.parentNode) return;
      var bottom = !!(up && up()), away = bottom ? scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight : scroller.scrollTop;
      bar.textContent = bottom ? "Back to the newest" : "Back to the top";
      bar.classList.toggle("glorp-to-bottom", bottom);
      bar.parentNode.classList.toggle("glorp-scrolled", away > scroller.clientHeight);
    };
    scroller.addEventListener("scroll", mark, { passive: true });
    return bar;
  }
  function convoNewestFirst() { return state.local.convoNewest === true; }
  /** The first line in view and how far it sits from the list's top, to put it back there after drawing. */
  function lineInView(scroller, sel) {
    var top = scroller.getBoundingClientRect().top, lines = scroller.querySelectorAll(sel || ".glorp-convo-line");
    for (var i = 0; i < lines.length; i++) {
      var r = lines[i].getBoundingClientRect();
      if (r.bottom > top) return { key: lines[i].getAttribute("data-k"), at: r.top - top };
    }
    return null;
  }
  function convoLineKey(m) { return m.id != null ? String(m.id) : m.date + "|" + m.nick; }
  function renderConvo(scrollToMark) {
    var box = convoPanel && convoPanel.querySelector("#glorp-convo-list");
    if (!box) return;
    var c = convo, rev = convoNewestFirst();
    showCredit("glorp-convo-credit", c.source, POLECAT + "/convo", [document.createTextNode(" \u00b7 "), el("a", { href: "#", text: "Open there", onclick: function (e) {
      e.preventDefault();
      if (convo.from == null) return;
      window.open(POLECAT + "/convo?from=" + utcParam(convo.from) + (convo.to != null ? "&to=" + utcParam(convo.to) : "") +
        (convo.users.length ? "&users=" + convo.users.map(encodeURIComponent).join(",") : "") + (convo.mutual ? "&mutual=true" : ""), "_blank", "noopener");
    } })]);
    var scroller = convoPanel.querySelector(".scrollable");
    var held = scroller.scrollTop > 0 ? lineInView(scroller) : null;
    renderConvoForm();
    box.textContent = "";
    if (c.from == null) { box.appendChild(el("p", { "class": "glorp-note", text: "Add names, or pick a time to see everyone. A line clicked in Mentions, Log search or Links shows the chat around it." })); markConvoBars(); return; }
    // The earlier end (a link 10 minutes back) and the later end (loading, more, or up to now): ends swap with the order.
    var earlier = c.lines.length || c.ended ? el("p", { "class": "glorp-note glorp-convo-more" }, [c.extending ? "Loading\u2026" :
      el("a", { href: "#", text: c.extendFailed ? "Chat logs didn't answer. Try again" : "10 minutes earlier", onclick: function (e) { e.preventDefault(); earlierConvo(); } })]) : null;
    var names = c.users.map(function (u) { return u.toLowerCase(); });
    var mutual = c.mutual && names.length > 1;
    learnNicks(c.lines);
    var shown = c.lines.filter(function (m) {
      if (!mutual) return true;
      var from = String(m.nick).toLowerCase(), words = String(m.text || "").toLowerCase().split(/[^\w]+/);
      return names.some(function (n) { return n !== from && words.indexOf(n) >= 0; });
    });
    var later = null;
    if (c.loading) later = el("p", { "class": "glorp-note", text: "Loading\u2026" });
    else if (c.failed) later = el("p", { "class": "glorp-note", text: "Chat logs aren't answering right now. Scroll again to retry." });
    else if (c.ended && !shown.length) {
      // Nothing logged then (polecat starts in December 2025): rustlesearch.dev might have it.
      later = el("p", { "class": "glorp-note" }, [c.lines.length ? "No lines to each other here. " : "No chat logged then. ",
        c.mark ? el("a", { href: rustleDay(c.mark), target: "_blank", rel: "noopener", text: "Look on rustlesearch.dev" }) : null]);
    } else if (c.ended && c.to != null && c.to < Date.now()) later = el("p", { "class": "glorp-note glorp-convo-more" }, [
      el("a", { href: "#", text: "10 minutes later", onclick: function (e) { e.preventDefault(); laterConvo(); } })]);
    else if (c.ended) later = el("p", { "class": "glorp-note", text: "Up to now." });
    var day = null, marked = null, keep = null;
    if (rev ? later : earlier) box.appendChild(rev ? later : earlier);
    (rev ? shown.slice().reverse() : shown).forEach(function (m) {
      var d = new Date(m.date).toDateString();
      if (d !== day) { day = d; box.appendChild(el("div", { "class": "glorp-day", text: d })); }
      var line = logLine(m, function () { return mentionLine(m, null, { around: false, names: true, media: true }); });
      line.classList.add("glorp-convo-line");
      line.setAttribute("data-k", convoLineKey(m));
      var on = isMarked(m, c.mark);
      line.classList.toggle("glorp-convo-mark", on);
      if (on) marked = line;
      if (held && line.getAttribute("data-k") === held.key) keep = line;
      box.appendChild(line);
    });
    if (rev ? earlier : later) box.appendChild(rev ? earlier : later);
    loadAllowedPictures(box);
    if (scrollToMark && marked && c.scrollToMark) {
      c.scrollToMark = false;
      scroller.scrollTop = Math.max(0, marked.offsetTop - scroller.clientHeight / 3);
    } else if (keep) scroller.scrollTop += keep.getBoundingClientRect().top - scroller.getBoundingClientRect().top - held.at;
    markConvoBars();
  }
  // The form over a conversation: names as chips (with suggestions), a time, "Only to each
  // other", and the pair or everyone around a clicked line. A change shows the new
  // conversation at once; only picked times wait for Show.
  var CONVO_PRESETS = [["30m", "Last 30 min"], ["2h", "Last 2 hours"], ["today", "Today"], ["pick", "Pick\u2026"]];
  var CONVO_DEFAULT = 2 * 3600000; // a conversation started from a name: the last 2 hours, up to now
  var convoPicking = false, convoNoteTimer = 0;
  function presetTimes(p) {
    var now = Date.now();
    if (p === "30m") return { from: now - 30 * 60000, to: null };
    if (p === "today") { var d = new Date(now); d.setHours(0, 0, 0, 0); return { from: d.getTime(), to: null }; }
    return { from: now - CONVO_DEFAULT, to: null };
  }
  /** The conversation showing, changed by [change]: users, a preset, or from and to. */
  function changeConvo(change) {
    var c = convo, users = change.users || c.users, preset = c.preset, t;
    if (change.preset) { preset = change.preset; t = presetTimes(preset); }
    else if (change.from != null) { preset = null; t = { from: change.from, to: change.to }; }
    else if (c.from != null) t = { from: c.from, to: c.to };
    else { preset = "2h"; t = presetTimes(preset); }
    // Two names: what they said to each other, until unticked; fewer: everything.
    var mutual = users.length < 2 ? false : users.length === 2 && c.users.length !== 2 ? true : c.mutual;
    convoPicking = false;
    showConvo({ users: users, from: t.from, to: t.to, preset: preset, mutual: mutual, mark: t.from === c.from && t.to === c.to ? c.mark : null });
  }
  /** A conversation with [nick] from a name's menu: the last 2 hours. */
  function convoWith(nick) {
    convoPicking = false;
    showConvo({ users: [nick], from: Date.now() - CONVO_DEFAULT, to: null, preset: "2h", mutual: false });
    openFinder("convo");
  }
  function convoNote(text) {
    var n = convoPanel && convoPanel._fields.warn;
    if (!n) return;
    n.textContent = text; n.hidden = !text;
    clearTimeout(convoNoteTimer);
    if (text) convoNoteTimer = setTimeout(function () { n.hidden = true; }, 6000);
  }
  /** Names in [text] (between commas or spaces) added; a note for any left out. */
  function addConvoNames(text) {
    var users = convo.users.slice(), bad = [], full = false;
    text.split(/[\s,]+/).forEach(function (w) {
      w = w.replace(/^@/, "");
      if (!w) return;
      if (!/^\w{1,30}$/.test(w)) { bad.push(w); return; }
      if (users.some(function (u) { return u.toLowerCase() === w.toLowerCase(); })) return;
      if (users.length >= CONVO_USERS) { full = true; return; }
      users.push(w);
    });
    convoNote(bad.length ? "\u201c" + bad.join("\u201d, \u201c") + "\u201d " + (bad.length > 1 ? "aren't names." : "isn't a name.") : full ? "Up to " + CONVO_USERS + " names." : "");
    if (users.length !== convo.users.length) changeConvo({ users: users });
  }
  function convoWhen(c) {
    var when = function (ms) { return new Date(ms).toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); };
    var sameDay = c.to != null && new Date(c.to).toDateString() === new Date(c.from).toDateString();
    return (c.users.length ? "" : "Everyone, ") + when(c.from) + " to " + (c.to == null ? "now" : sameDay ? new Date(c.to).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : when(c.to));
  }
  function renderConvoForm() {
    if (!convoPanel) return;
    var c = convo, f = convoPanel._fields;
    f.chips.textContent = "";
    c.users.forEach(function (u) {
      f.chips.appendChild(el("span", { "class": "glorp-name-chip" }, [u, el("button", { type: "button", "aria-label": "Take " + u + " out", tip: "Take " + u + " out", text: "\u00d7",
        onclick: function () { changeConvo({ users: c.users.filter(function (x) { return x !== u; }) }); } })]));
    });
    var full = c.users.length >= CONVO_USERS, me = myNick();
    f.input.placeholder = full ? "" : c.users.length ? "Add a name" : "Names (none for everyone)";
    f.input.disabled = full;
    f.me.hidden = full || !me || c.users.some(function (u) { return u.toLowerCase() === me.toLowerCase(); });
    f.presets.textContent = "";
    CONVO_PRESETS.forEach(function (p) {
      var on = p[0] === "pick" ? convoPicking : !convoPicking && c.from != null && c.preset === p[0];
      f.presets.appendChild(chip(p[1], on, function () {
        if (p[0] !== "pick") { changeConvo({ preset: p[0] }); return; }
        convoPicking = !convoPicking;
        f.from.value = localInput(c.from != null ? c.from : Date.now() - CONVO_DEFAULT);
        f.to.value = localInput(c.to);
        renderConvoForm();
        if (convoPicking) f.from.focus();
      }));
    });
    // Two names or more: only what they said to each other, or everything they said.
    if (c.users.length > 1) f.presets.appendChild(chip("To each other", !!c.mutual, function () { convo.mutual = !convo.mutual; renderConvo(); },
      "Only lines where one of these names mentions another"));
    f.presets.appendChild(f.order);
    f.times.hidden = !convoPicking;
    f.what.textContent = c.from == null ? "" : convoWhen(c);
    f.pair.textContent = "";
    if (!c.mark) return;
    var pair = convoPair(c);
    if (pair) f.pair.appendChild(el("button", { type: "button", "class": "btn btn-dark glorp-secondary", text: "Just " + pair[0] + " and " + pair[1], onclick: function () {
      showConvo({ users: pair, from: c.mark.date - CONVO_PAIR, to: c.mark.date + CONVO_PAIR, mark: c.mark, mutual: true });
    } }));
    else if (c.users.length) f.pair.appendChild(el("button", { type: "button", "class": "btn btn-dark glorp-secondary", text: "Everyone around it", onclick: function () {
      showConvo({ users: [], from: c.mark.date - CONVO_AROUND, to: c.mark.date + CONVO_AROUND, mark: c.mark });
    } }));
  }
  function localInput(ms) {
    if (ms == null) return "";
    var d = new Date(ms - new Date(ms).getTimezoneOffset() * 60000);
    return d.toISOString().slice(0, 16);
  }
  function buildConvo() {
    var input = el("input", { "class": "glorp-names-input", spellcheck: "false", "aria-label": "Names" });
    var chips = el("span", { "class": "glorp-name-chips" });
    var me = el("button", { type: "button", "class": "glorp-chip", text: "Add me", tip: "Add yourself", onclick: function () { var n = myNick(); if (n) addConvoNames(n); } });
    var from = el("input", { "class": "form-control", type: "datetime-local", tip: "From" });
    var to = el("input", { "class": "form-control", type: "datetime-local", tip: "To (empty for now)" });
    var order = orderSlot(function () { return !convoNewestFirst(); }, function () {
      state.local.convoNewest = !convoNewestFirst(); save();
      var c = convo, sc = convoPanel.querySelector(".scrollable");
      c.scrollToMark = true;
      renderConvo(true);
      if (!c.mark) { sc.scrollTop = 0; if (convoNewestFirst() && !c.ended && c.from != null) { c.follow = true; moreConvo(); } }
      markConvoBars();
    });
    var field = el("div", { "class": "glorp-names-field form-control", onclick: function (e) { if (e.target === field) input.focus(); } }, [chips, input]);
    convoPanel = el("div", { id: "glorp-convo", "class": "chat-menu left glorp-menu glorp-logs" }, [
      el("div", { "class": "chat-menu-inner" }, [
        finderBar("convo"),
        el("form", { "class": "glorp-convo-form", onsubmit: function (e) {
          e.preventDefault();
          if (!convoPicking) { if (input.value.trim()) { addConvoNames(input.value); input.value = ""; } return; }
          var a = from.value ? new Date(from.value).getTime() : null, b = to.value ? new Date(to.value).getTime() : null;
          if (a == null || !isFinite(a)) { from.focus(); return; }
          if (b != null && (!isFinite(b) || b <= a)) b = null;
          changeConvo({ from: a, to: b });
        } }, [
          el("div", { "class": "glorp-convo-names" }, [field, me]),
          el("p", { "class": "glorp-note glorp-convo-warn", hidden: "", role: "status" }),
          el("div", { "class": "glorp-chips glorp-convo-presets" }),
          el("div", { "class": "glorp-convo-times", hidden: "" }, [from, to, el("button", { "class": "btn btn-dark", type: "submit", text: "Show" })]),
          el("div", { "class": "glorp-convo-row" }, [el("span", { "class": "glorp-convo-what" })]),
          el("div", { "class": "glorp-convo-pair" }),
        ]),
        el("div", { "class": "glorp-convo-lines glorp-lines-wrap" }, [
          el("div", { "class": "scrollable", style: "overflow-y:auto;flex:1" }, [el("div", { id: "glorp-convo-list", "class": "chat-lines" })]),
          el("div", { "class": "chat-scroll-notify glorp-convo-newest", role: "button", tabindex: "0", text: "More messages below", onclick: function () { convoToNewest(); } }),
          el("div", { "class": "chat-scroll-notify glorp-to-top", role: "button", tabindex: "0", onclick: function () {
            if (convoNewestFirst()) convoToNewest();
            else { convoPanel.querySelector(".scrollable").scrollTop = 0; markConvoBars(); }
          } }),
        ]),
        el("p", { id: "glorp-convo-credit", "class": "glorp-note glorp-credit" }),
      ]),
    ]);
    var q = function (sel) { return convoPanel.querySelector(sel); };
    convoPanel._fields = { input: input, chips: chips, me: me, from: from, to: to, order: order,
      warn: q(".glorp-convo-warn"), top: q(".glorp-to-top"), presets: q(".glorp-convo-presets"), times: q(".glorp-convo-times"), what: q(".glorp-convo-what"), pair: q(".glorp-convo-pair") };
    suggestNames(input, { onPick: function (nick) { input.value = ""; addConvoNames(nick); } });
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && input.value.trim()) { e.preventDefault(); addConvoNames(input.value); input.value = ""; }
      else if (e.key === "Backspace" && !input.value && convo.users.length) { e.preventDefault(); changeConvo({ users: convo.users.slice(0, -1) }); }
    });
    // A comma or a space ends a name.
    input.addEventListener("input", function () {
      var m = /^(.*)[\s,]+([^\s,]*)$/.exec(input.value);
      if (!m) return;
      input.value = m[2];
      if (m[1].trim()) addConvoNames(m[1]);
    });
    var scroller = convoPanel.querySelector(".scrollable"), lastTop = 0;
    stickToBottom(scroller, convoPanel.querySelector("#glorp-convo-list"), function () { return !convoNewestFirst(); });
    scroller.addEventListener("scroll", function () {
      var c = convo, rev = convoNewestFirst(), top = scroller.scrollTop, up = top < lastTop, down = top > lastTop;
      lastTop = top;
      // Scrolling away from the newest stops a jump to it.
      if (rev ? down : up) c.follow = false;
      markConvoBars();
      if (c.from == null) return;
      var nearTop = top < (rev ? 200 : 80), nearEnd = top + scroller.clientHeight > scroller.scrollHeight - 200;
      // Towards the earlier end: 10 minutes earlier, the place kept. Towards the later end: more, then 10 minutes later.
      var toEarlier = rev ? down && nearEnd : up && nearTop, toLater = rev ? nearTop && !down : nearEnd && !up;
      if (toEarlier && (c.lines.length || c.ended) && !c.extending && !c.extendFailed) { earlierConvo(); return; }
      if (toLater) {
        if (c.failed) c.failed = false;
        if (c.ended && !c.loading && c.to != null && c.to < Date.now()) laterConvo();
        else moreConvo();
      }
    }, { passive: true });
    document.getElementById("chat").appendChild(convoPanel);
    renderConvo();
  }

  // ---- Mentions, Log search and Conversation: one window, three tabs, one button
  var FINDER_TABS = [["mentions", "Mentions"], ["search", "Log search"], ["convo", "Conversation"], ["links", "Links"], ["schedule", "Schedule"], ["movies", "Movies"]];
  function finderPanel(tab) {
    return tab === "search" ? searchPanel : tab === "convo" ? convoPanel : tab === "links" ? linksPanel : tab === "schedule" ? schedulePanel : tab === "movies" ? moviesPanel : mentionsPanel;
  }
  function logsTab(tab) { return tab === "mentions" || tab === "search" || tab === "convo"; }
  /** A tab's bar: the four tabs, ↻ (its list again, from the newest), and close; the corner button joins it where it can go. */
  function finderBar(tab) {
    return el("div", { "class": "toolbar" }, [el("h5", {}, [finderTabs(tab),
      el("button", { type: "button", "class": "glorp-refresh", tip: "Load again", "aria-label": "Load again", text: "\u21bb", onclick: function (e) { e.stopPropagation(); refreshTab(tab); } }),
      el("i", { "class": "chat-menu-close", onclick: function () { closeMentions(); } })])]);
  }
  function refreshTab(tab) {
    if (tab === "mentions") { if (mentions.nick) showMentionsOf(mentions.nick); }
    else if (tab === "search") { if (search.name || search.words) runSearch(search.name, search.words, search.start, search.end); }
    else if (tab === "convo") {
      var c = convo;
      if (c.from == null) return;
      // "Last 30 min" and the like count back from now again; a set time is asked again.
      if (c.preset) changeConvo({ preset: c.preset });
      else { convoKept.delete(convoKey(c)); showConvo({ users: c.users, from: c.from, to: c.to, mark: c.mark, mutual: c.mutual }); }
    } else if (tab === "schedule") loadSchedule(true);
    else if (tab === "movies") loadMovies(true);
    else reloadLinks();
  }
  function finderTabs(on) {
    return el("span", { "class": "glorp-tabs", role: "tablist" }, FINDER_TABS.map(function (t) {
      return el("button", { type: "button", role: "tab", "class": "glorp-tab", "aria-selected": String(t[0] === on), text: t[1],
        onclick: function (e) { e.stopPropagation(); openFinder(t[0]); } });
    }));
  }
  function finderOpen() { return FINDER_TABS.some(function (t) { var p = finderPanel(t[0]); return p && p.classList.contains("active"); }); }
  function openFinder(tab) {
    var p = finderPanel(tab);
    if (!p) return;
    homeFinder();
    closeOtherMenus(p);
    stagePanels().forEach(function (o) { if (o !== p) o.classList.remove("active"); });
    if (linksButton) linksButton.classList.remove("active");
    p.classList.add("active");
    showStage();
    // The @ is lit for the first three tabs, the link button for Links, the calendar for Schedule and Movies.
    if (mentionsButton) mentionsButton.classList.toggle("active", logsTab(tab));
    if (linksButton) linksButton.classList.toggle("active", tab === "links");
    if (scheduleButton) scheduleButton.classList.toggle("active", tab === "schedule" || tab === "movies");
    if (logsTab(tab) && state.local.finderTab !== tab) { state.local.finderTab = tab; save(); }
    if ((tab === "schedule" || tab === "movies") && state.local.scheduleTab !== tab) { state.local.scheduleTab = tab; save(); }
    if (tab === "schedule") loadSchedule(false);
    else if (tab === "movies") { loadMovies(false); var q = moviesPanel.querySelector("input"); if (q) q.focus(); }
    else if (tab === "links") {
      // Opened for the first time, or again after a while: from the newest.
      if (!links || (!links.loading && Date.now() - links.at > STALE_MS)) reloadLinks();
    } else if (tab === "mentions") {
      var me = myNick();
      if (!mentions.nick && me) { mentionsPanel._name.value = me; showMentionsOf(me); }
      else if (!mentions.nick) renderMentions();
    } else {
      var f = p.querySelector("input");
      if (f && !(tab === "convo" && convo.from != null)) f.focus();
    }
  }
  /** The @: the tab used last of the first three, or closed when one of them is open. */
  function toggleFinder() {
    if (FINDER_TABS.slice(0, 3).some(function (t) { var p = finderPanel(t[0]); return p && p.classList.contains("active"); })) closeMentions();
    else openFinder(state.local.finderTab && state.local.finderTab !== "links" ? state.local.finderTab : "mentions");
  }

  // ---- The window bigger, on bigscreen's page
  // Where chat sits beside the stream, the window opens on bigscreen's own page
  // (as the settings panel does): beside chat over the stream, so chat stays in
  // view, or in the middle of the page (state.local.finderPlace "side", "centre",
  // or "chat" for chat's column as before; this browser only). Chat under the
  // stream, a player in fullscreen or too little room: in chat. It's drawn in a
  // shadow root holding copies of chat's own stylesheets (chat's, emotes, flairs,
  // Glorp's and its theme), so lines look as in chat and nothing reaches
  // bigscreen's page; the copies follow chat's <head> while the window exists.
  var bigStage = null, stageCopy = 0;
  // Clicks chat's page handles for its lines (pictures, links that open here): the bigger window
  // is on another page, so they're listened for there too.
  var stageClicks = [];
  function pageClick(fn) {
    document.addEventListener("click", fn, true);
    stageClicks.push(fn);
    if (bigStage) bigStage.root.addEventListener("click", fn, true);
  }
  /** The windows that go bigger: Mentions, Log search, Conversation, and Links. */
  function stagePanels() { return [mentionsPanel, searchPanel, convoPanel, linksPanel, schedulePanel, moviesPanel].filter(Boolean); }
  function stageOpen() { return stagePanels().some(function (p) { return p.classList.contains("active"); }); }
  function finderPlace() { var p = state.local.finderPlace; return p === "centre" || p === "chat" ? p : "side"; }
  function chatFrame() { try { return window.frameElement; } catch (e) { return null; } }
  /** Where the window can go bigger now ("side" or "centre", as [want] asks), or null: in chat. */
  function bigRoom(want) {
    var doc = panelHost(), frame = chatFrame();
    if (doc === document || !frame || !parentSideBySide() || doc.fullscreenElement) return null;
    var w = doc.defaultView, r = frame.getBoundingClientRect();
    // Floating chat (off both edges): only the middle makes sense.
    if (r.left > 4 && r.right < w.innerWidth - 4) return "centre";
    if (want === "centre") return "centre";
    var room = r.left + r.width / 2 > w.innerWidth / 2 ? r.left : w.innerWidth - r.right;
    return room >= 380 ? "side" : "centre";
  }
  function bigPlace() { var p = finderPlace(); return p === "chat" ? null : bigRoom(p); }
  function copyChatStyles(st) {
    st.sheets.textContent = "";
    document.querySelectorAll('link[rel~="stylesheet"],style').forEach(function (n) { st.sheets.appendChild(n.cloneNode(true)); });
    // What chat's page gives its lines from above: the font, the colour, and custom properties.
    var cs = getComputedStyle(document.body), root = getComputedStyle(document.documentElement);
    ["font-family", "font-size", "line-height", "color"].forEach(function (k) { st.wrap.style.setProperty(k, cs.getPropertyValue(k)); });
    for (var i = 0; i < root.length; i++) if (root[i].indexOf("--") === 0) st.wrap.style.setProperty(root[i], root.getPropertyValue(root[i]));
  }
  function stage() {
    var doc = panelHost();
    if (bigStage && bigStage.doc === doc && bigStage.host.isConnected) return bigStage;
    var host = doc.createElement("div");
    host.id = "glorp-finder-stage";
    host.style.cssText = "position:fixed;z-index:2147483000;display:none";
    var root = host.attachShadow({ mode: "open" });
    var st = { doc: doc, host: host, root: root, sheets: doc.createElement("div"), wrap: doc.createElement("div"), dim: doc.createElement("div") };
    var own = doc.createElement("style");
    own.textContent = STAGE_CSS;
    st.wrap.id = "chat"; st.wrap.className = "chat glorp-big";
    st.dim.className = "glorp-big-dim";
    st.dim.addEventListener("click", function () { closeMentions(); });
    root.appendChild(st.sheets); root.appendChild(own); root.appendChild(st.dim); root.appendChild(st.wrap);
    ["n", "s", "e", "w", "ne", "nw", "se", "sw"].forEach(function (edge) {
      var g = doc.createElement("div");
      g.className = "glorp-big-grip glorp-grip-" + edge;
      g.addEventListener("pointerdown", function (e) { dragStage(e, g, edge); });
      root.appendChild(g);
    });
    // Its bar moves it (not from a tab or a button); a double-click puts it back beside chat.
    st.wrap.addEventListener("pointerdown", function (e) {
      if (host.getAttribute("data-place") !== "side" || e.button !== 0 || !e.target.closest(".toolbar") || e.target.closest("button,a,i,input")) return;
      dragStage(e, e.target, "move");
    });
    st.wrap.addEventListener("dblclick", function (e) {
      if (host.getAttribute("data-place") !== "side" || !e.target.closest(".toolbar") || e.target.closest("button,a,i,input")) return;
      delete state.local.finderBox; save(); showStage();
    });
    doc.body.appendChild(host);
    bigStage = st;
    stageClicks.forEach(function (fn) { root.addEventListener("click", fn, true); });
    copyChatStyles(st);
    // chat's <head> changes (a theme picked, emotes loaded): copied again, once things settle.
    new MutationObserver(function () {
      clearTimeout(stageCopy);
      stageCopy = setTimeout(function () { if (bigStage === st) copyChatStyles(st); }, 250);
    }).observe(document.head, { childList: true, subtree: true, characterData: true });
    // Keys typed on bigscreen's page: Escape closes, as in chat.
    doc.addEventListener("keydown", function (e) {
      if (e.key !== "Escape" || e.defaultPrevented || !stageOpen() || !host.contains(e.target)) return;
      e.preventDefault();
      closeMentions();
    });
    var again = function () { if (stageOpen()) { homeFinder(); showStage(); } };
    doc.defaultView.addEventListener("resize", again);
    doc.addEventListener("fullscreenchange", again);
    if (window.ResizeObserver && chatFrame()) new ResizeObserver(again).observe(chatFrame());
    return st;
  }
  /** The three tabs moved to where they go now: chat's column, or the window on bigscreen's page. */
  function homeFinder() {
    var place = bigPlace(), chat = document.getElementById("chat");
    var target = place ? stage().wrap : chat;
    if (!target) return;
    stagePanels().forEach(function (p) {
      if (p.parentNode !== target) target.appendChild(p);
      placeButton(p, place);
    });
    if (bigStage) bigStage.host.setAttribute("data-place", place || "");
  }
  /** The window's corner button: into chat, or bigger again; only where both can be. */
  function placeButton(p, place) {
    var h5 = p.querySelector(".toolbar h5"), b = h5 && h5.querySelector(".glorp-place-btn");
    if (!h5) return;
    if (!b) {
      b = el("button", { type: "button", "class": "glorp-place-btn", onclick: function (e) {
        e.stopPropagation();
        var big = bigPlace();
        if (big) { state.local.finderBig = finderPlace(); state.local.finderPlace = "chat"; }
        else state.local.finderPlace = state.local.finderBig === "centre" ? "centre" : "side";
        save();
        homeFinder(); showStage();
        var on = stagePanels().filter(function (x) { return x.classList.contains("active"); })[0];
        var f = on && on.querySelector("input"); if (f && on !== convoPanel && on !== linksPanel && on !== schedulePanel) f.focus();
      } });
      h5.insertBefore(b, h5.querySelector(".chat-menu-close"));
    }
    var could = place || bigRoom(state.local.finderBig === "centre" ? "centre" : "side");
    b.hidden = !could;
    b.textContent = place ? "\u2198" : "\u2196";
    setTip(b, place ? "Show in chat" : "Show bigger, over the stream");
    b.setAttribute("aria-label", place ? "Show in chat" : "Show bigger");
  }
  /** A drag from the window's bar ([edge] "move") or one of its edges: the window follows, and is kept there. */
  function dragStage(e, grip, edge) {
    var st = bigStage, s = st.host.style, w = st.doc.defaultView, r = st.host.getBoundingClientRect();
    var x0 = e.clientX, y0 = e.clientY, box = { l: r.left, t: r.top, w: r.width, h: r.height };
    e.preventDefault();
    // Held by the grip, so a stream's player under the pointer doesn't take the moves.
    try { grip.setPointerCapture(e.pointerId); } catch (x) { /* already let go */ }
    st.host.classList.add("glorp-dragging");
    function move(ev) {
      var dx = ev.clientX - x0, dy = ev.clientY - y0, b = { l: box.l, t: box.t, w: box.w, h: box.h };
      if (edge === "move") { b.l += dx; b.t += dy; }
      else {
        if (/e/.test(edge)) b.w = Math.max(FLOAT_MIN_W, box.w + dx);
        if (/s/.test(edge)) b.h = Math.max(FLOAT_MIN_H, box.h + dy);
        if (/w/.test(edge)) { b.w = Math.max(FLOAT_MIN_W, box.w - dx); b.l = box.l + box.w - b.w; }
        if (/n/.test(edge)) { b.h = Math.max(FLOAT_MIN_H, box.h - dy); b.t = box.t + box.h - b.h; }
      }
      b = fitFloatBox(b, w);
      s.left = b.l + "px"; s.top = b.t + "px"; s.width = b.w + "px"; s.height = b.h + "px";
    }
    function done() {
      grip.removeEventListener("pointermove", move);
      grip.removeEventListener("pointerup", done);
      grip.removeEventListener("pointercancel", done);
      st.host.classList.remove("glorp-dragging");
      var q = st.host.getBoundingClientRect();
      state.local.finderBox = { l: Math.round(q.left), t: Math.round(q.top), w: Math.round(q.width), h: Math.round(q.height) };
      save();
    }
    grip.addEventListener("pointermove", move);
    grip.addEventListener("pointerup", done);
    grip.addEventListener("pointercancel", done);
  }
  var FLOAT_MIN_W = 320, FLOAT_MIN_H = 220;
  /** [b] kept inside the page: never bigger than it, its bar always in reach. */
  function fitFloatBox(b, w) {
    var vw = w.innerWidth, vh = w.innerHeight, out = { w: Math.min(b.w, vw - 8), h: Math.min(b.h, vh - 8) };
    out.l = Math.max(4, Math.min(b.l, vw - out.w - 4));
    out.t = Math.max(4, Math.min(b.t, vh - out.h - 4));
    return out;
  }
  /** The window on bigscreen's page shown or hidden with the tabs, and placed. */
  function showStage() {
    if (!bigStage) return;
    var st = bigStage, place = st.host.getAttribute("data-place"), open = stageOpen() && !!place;
    st.host.style.display = open ? "block" : "none";
    if (!open) return;
    var w = st.doc.defaultView, s = st.host.style;
    if (place === "centre") { s.left = s.top = "0"; s.width = "100vw"; s.height = "100vh"; return; }
    // Floating where it was left, if moved or sized; else beside chat, over the stream, as tall as chat, no wider than lines read well.
    var kept = state.local.finderBox;
    if (kept && isFinite(kept.l) && isFinite(kept.t) && kept.w > 0 && kept.h > 0) {
      var b = fitFloatBox(kept, w);
      s.left = b.l + "px"; s.top = b.t + "px"; s.width = b.w + "px"; s.height = b.h + "px";
      return;
    }
    var r = chatFrame().getBoundingClientRect(), right = r.left + r.width / 2 > w.innerWidth / 2;
    var room = right ? r.left : w.innerWidth - r.right, width = Math.min(room - 16, 860);
    s.width = width + "px";
    s.left = (right ? r.left - width - 8 : r.right + 8) + "px";
    s.top = (Math.max(r.top, 0) + 8) + "px";
    s.height = Math.max(200, Math.min(r.bottom, w.innerHeight) - Math.max(r.top, 0) - 16) + "px";
  }
  var STAGE_CSS =
    ":host{all:initial}" +
    "#chat.glorp-big{position:absolute;inset:0;width:auto;height:auto;min-width:0;overflow:hidden;border-radius:.5em;border:1px solid rgba(127,127,127,.3);box-shadow:0 10px 40px rgba(0,0,0,.6);container-type:inline-size;box-sizing:border-box}" +
    ".glorp-big-dim{display:none;position:fixed;inset:0;background:rgba(0,0,0,.55)}" +
    ":host([data-place=centre]) .glorp-big-dim{display:block}" +
    ":host([data-place=centre]) #chat.glorp-big{inset:auto;left:50%;top:50%;transform:translate(-50%,-50%);width:min(960px,92vw);height:min(86vh,900px)}" +
    "#chat.glorp-big>.chat-menu{position:absolute !important;inset:0 !important;width:auto !important;max-width:none !important;min-width:0 !important;height:auto !important}" +
    // Floating: grips along its edges and corners, its bar a handle.
    ".glorp-big-grip{display:none;position:absolute;z-index:3;touch-action:none}" +
    ":host([data-place=side]) .glorp-big-grip{display:block}" +
    ".glorp-grip-n,.glorp-grip-s{left:10px;right:10px;height:8px;cursor:ns-resize}.glorp-grip-n{top:-4px}.glorp-grip-s{bottom:-4px}" +
    ".glorp-grip-e,.glorp-grip-w{top:10px;bottom:10px;width:8px;cursor:ew-resize}.glorp-grip-e{right:-4px}.glorp-grip-w{left:-4px}" +
    ".glorp-grip-ne,.glorp-grip-nw,.glorp-grip-se,.glorp-grip-sw{width:14px;height:14px}.glorp-grip-ne{top:-4px;right:-4px;cursor:nesw-resize}.glorp-grip-sw{bottom:-4px;left:-4px;cursor:nesw-resize}" +
    ".glorp-grip-nw{top:-4px;left:-4px;cursor:nwse-resize}.glorp-grip-se{bottom:-4px;right:-4px;cursor:nwse-resize}" +
    ":host([data-place=side]) .toolbar{cursor:move}:host([data-place=side]) .toolbar :is(button,a,i){cursor:pointer}" +
    ":host(.glorp-dragging) #chat.glorp-big{user-select:none}" +
    "#chat.glorp-big>.chat-menu:not(.active){display:none !important}#chat.glorp-big>.chat-menu.active{display:block !important}" +
    "#chat.glorp-big>.chat-menu .chat-menu-inner{border-radius:0;height:100%;display:flex;flex-direction:column}" +
    // chat's own menu colour (its theme's, where one is on) underneath: never see-through over the stream.
    "#chat.glorp-big>.chat-menu>.chat-menu-inner{background-color:#222}";

  function mentionsUp() { return state.local.mentionsUp === true; }
  /** A list turned over: drawn again, at its newest end. */
  /**
   * A list scrolled to its bottom while the newest is there ([bottom]()) stays at the bottom
   * as pictures and cards under its lines load. Only for growth with the same lines: new lines
   * keep the one in view instead (drawNewestFirst, renderConvo).
   */
  function stickToBottom(scroller, list, bottom) {
    var pinned = false, count = -1;
    scroller.addEventListener("scroll", function () { pinned = scroller.scrollTop > 0 && scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 30; }, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(function () {
      var n = list.childElementCount;
      if (n !== count) { count = n; return; }
      if (pinned && bottom()) scroller.scrollTop = scroller.scrollHeight;
    }).observe(list);
  }
  function turnOver(panel, render, up) {
    var sc = panel.querySelector(".scrollable");
    render();
    sc.scrollTop = up() ? sc.scrollHeight : 0;
    sc.dispatchEvent(new Event("scroll"));
  }
  /** Scrolled to a newest-first list's older end: the bottom, or bottom up the top. */
  function atOlderEnd(scroller, up) {
    return up ? scroller.scrollTop < 200 : scroller.scrollTop + scroller.clientHeight > scroller.scrollHeight - 200;
  }
  function searchUp() { return state.local.searchUp === true; }
  /**
   * Draws a newest-first list into [box] as [up] says: lines (newest first) and a note for
   * the older end, which goes at the bottom, or bottom up at the top. The line in view stays
   * put; bottom up, a list at its bottom stays there.
   */
  function drawNewestFirst(box, up, lines, note) {
    var scroller = box.closest(".scrollable");
    var held = lineInView(scroller, "#" + box.id + " > .glorp-mention-line");
    var atEnd = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 30;
    box.textContent = "";
    if (up && note) box.appendChild(note);
    var day = null, keep = null;
    (up ? lines.slice().reverse() : lines).forEach(function (x) {
      var d = new Date(x.l.date).toDateString();
      if (d !== day) { day = d; box.appendChild(el("div", { "class": "glorp-day", text: d })); }
      x.line.setAttribute("data-k", convoLineKey(x.l));
      if (held && x.line.getAttribute("data-k") === held.key) keep = x.line;
      box.appendChild(x.line);
    });
    if (!up && note) box.appendChild(note);
    loadAllowedPictures(box);
    if (up && atEnd) scroller.scrollTop = scroller.scrollHeight;
    else if (keep) scroller.scrollTop += keep.getBoundingClientRect().top - scroller.getBoundingClientRect().top - held.at;
  }
  function renderMentions() {
    var box = mentionsPanel && mentionsPanel.querySelector("#glorp-mentions-list");
    if (!box) return;
    var m = mentions;
    box.textContent = "";
    if (!m.nick) { box.appendChild(el("p", { "class": "glorp-note", text: "Type a name above to see the messages naming it." })); return; }
    var hit = namePattern(m.nick);
    finderNicks.add(m.nick.toLowerCase());
    learnNicks(m.lines);
    var end = m.loading ? "Loading…" : m.failed ? "Chat logs aren't answering right now. Scroll again to retry."
      : m.ended ? (m.lines.length ? "" : "No mentions of " + m.nick + ". ") +
        (m.source === "archive" && m.windowFrom ? "Mentions here go back to " + new Date(m.windowFrom).toLocaleString() + "." : m.lines.length ? "No older mentions." : "") : "";
    drawNewestFirst(box, mentionsUp(), m.lines.map(function (l) { return { l: l, line: logLine(l, function () { return mentionLine(l, hit, { names: true, to: m.nick, media: true }); }) }; }),
      end ? el("p", { "class": "glorp-note" }, [end].concat(m.ended && m.source === "archive" ? [" ",
        el("a", { href: POLECAT + "/mentions?usernames=" + encodeURIComponent(m.nick), target: "_blank", rel: "noopener", text: "Older ones on polecat.me" })] : [])) : null);
    showCredit("glorp-mentions-credit", m.source, POLECAT + "/mentions");
  }
  var mentionsPanel = null;
  function buildMentions() {
    var nameIn = el("input", { "class": "form-control", placeholder: "Name", spellcheck: "false" });
    var list = el("div", { id: "glorp-mentions-list", "class": "chat-lines" });
    mentionsPanel = el("div", { id: "glorp-mentions", "class": "chat-menu left glorp-menu" }, [
      el("div", { "class": "chat-menu-inner" }, [
        finderBar("mentions"),
        el("form", { "class": "glorp-finder-form", onsubmit: function (e) { e.preventDefault(); var n = nameIn.value.trim(); if (n) showMentionsOf(n); } }, [
          el("div", { "class": "glorp-finder-row" }, [nameIn, el("button", { "class": "btn btn-dark", type: "submit", text: "Show" })]),
          el("div", { "class": "glorp-chips" }, [orderSlot(mentionsUp, function () { state.local.mentionsUp = !mentionsUp(); save(); turnOver(mentionsPanel, renderMentions, mentionsUp); })])]),
        el("div", { "class": "glorp-lines-wrap" }, [el("div", { "class": "scrollable", style: "overflow-y:auto;flex:1" }, [list])]),
        el("p", { id: "glorp-mentions-credit", "class": "glorp-note glorp-credit" }),
      ]),
    ]);
    var scroller = mentionsPanel.querySelector(".scrollable");
    scroller.parentNode.appendChild(topBar(scroller, mentionsUp));
    stickToBottom(scroller, list, mentionsUp);
    scroller.addEventListener("scroll", function () {
      if (atOlderEnd(scroller, mentionsUp())) {
        if (mentions.failed) mentions.failed = false;
        moreMentions();
      }
    }, { passive: true });
    document.getElementById("chat").appendChild(mentionsPanel);
    mentionsPanel._name = nameIn;
    suggestNames(nameIn);
  }
  var mentionsButton = null;
  /** The menus off chat's bar (Mentions, Log search, Links, Name icons), closed. */
  function closeMentions() {
    [mentionsPanel, mentionsButton, searchPanel, convoPanel, linksPanel, linksButton, schedulePanel, moviesPanel, scheduleButton, namesPanel].forEach(function (x) { if (x) x.classList.remove("active"); });
    showStage();
  }
  /** As the site's own menus: one open at a time. Every other menu closes and no other button stays marked. */
  function closeOtherMenus(keep) {
    document.querySelectorAll("#chat .chat-menu.active").forEach(function (m) {
      if (m === keep) return;
      // Chat's own menus (the user info a name opens) are closed by their close
      // control: chat-gui keeps its own `visible` flag, and a menu that lost
      // its class while that stays true never opens again.
      var close = !/^glorp-/.test(m.id) && m.querySelector(".chat-menu-close");
      if (close) close.click();
      if (m.classList.contains("active")) m.classList.remove("active");
    });
    [mentionsButton, linksButton, document.getElementById("chat-glorp-btn")].forEach(function (b) { if (b) b.classList.remove("active"); });
  }
  /** Escape closes Glorp's menus as it closes chat's own. */
  function watchEscape() {
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      var open = [panel, mentionsPanel, searchPanel, convoPanel, linksPanel, schedulePanel, moviesPanel, namesPanel].some(function (m) { return m && m.classList.contains("active"); });
      if (!open) return;
      // The settings panel has its own Escape (on whichever page it's drawn).
      if (panel && panel.classList.contains("active")) return;
      closeOtherMenus(null);
      closeMentions();
    });
  }

  // ---- Log search ----------------------------------------------------------------------
  // rustlesearch.dev's chat logs, as the app's log search: by name, words or
  // both, newest first, a page at a time. Since December 2026 its API is
  // GraphQL (the old /anon/* paths answer 404); a page is only asked for when
  // you search or scroll to the end, as anonymous use may be limited.
  var RUSTLE = "https://api-v2.rustlesearch.dev/graphql";
  var RUSTLE_SEARCH = "query Search($input: SearchInput!) { search(input: $input) { nextCursor messages { text ts username } } }";
  var search = { name: "", words: "", start: null, end: null, lines: [], cursor: null, loading: false, ended: false, failed: null };
  var searchPanel = null;
  function moreSearch() {
    var q = search;
    if ((!q.name && !q.words) || q.loading || q.ended) return;
    q.loading = true; q.failed = null; renderSearch();
    var input = { channel: "Destinygg" };
    if (q.name) input.username = q.name;
    if (q.words) input.text = q.words;
    if (q.start) input.startDate = q.start;
    if (q.end) input.endDate = q.end;
    if (q.cursor) input.after = q.cursor;
    var body = JSON.stringify({ query: RUSTLE_SEARCH, variables: { input: input } });
    Promise.all([request("POST", RUSTLE, body), loadEmoteNames()]).then(function (got) {
      if (q !== search) return;
      var r = got[0];
      if (r.status === 429) { q.failed = "rustlesearch.dev's daily limit for this address is used up. Try again tomorrow."; return; }
      var reply = null;
      try { reply = JSON.parse(r.text); } catch (e) { /* not JSON: said below by its status */ }
      var err = reply && reply.errors && reply.errors[0] && reply.errors[0].message;
      if (r.status !== 200 || !reply || err || !reply.data) { q.failed = err ? "rustlesearch.dev: " + err : "rustlesearch.dev answered " + r.status + "."; return; }
      var found = reply.data.search || {};
      (found.messages || []).forEach(function (m) {
        q.lines.push({ id: m.ts + " " + m.username, date: Date.parse(m.ts), ts: m.ts, nick: m.username, text: m.text });
      });
      q.cursor = found.nextCursor || null;
      if (!q.cursor || !(found.messages || []).length) q.ended = true;
    }).catch(function () { if (q === search) q.failed = "Couldn't reach rustlesearch.dev."; }).then(function () {
      if (q !== search) return;
      q.loading = false; renderSearch();
    });
  }
  function runSearch(name, words, start, end) {
    if (searchPanel && searchPanel._dates) {
      searchPanel._dates[0].value = start || ""; searchPanel._dates[1].value = end || "";
      if (start || end) searchPanel.classList.add("glorp-dates-on");
    }
    search = { name: name, words: words, start: start || null, end: end || null, lines: [], cursor: null, loading: false, ended: false, failed: null };
    var box = searchPanel && searchPanel.querySelector(".scrollable"); if (box) box.scrollTop = searchUp() ? box.scrollHeight : 0;
    renderSearch();
    moreSearch();
  }
  function renderSearch() {
    var box = searchPanel && searchPanel.querySelector("#glorp-search-list");
    if (!box) return;
    var q = search;
    box.textContent = "";
    if (!q.name && !q.words) {
      box.appendChild(el("p", { "class": "glorp-note", text: "Search chat's logs by name, words or both, newest first. In words: a | b for either, \"a phrase\" for exact words, -word to leave one out. Click a line to see the chat around it." }));
      return;
    }
    learnNicks(q.lines);
    var end = q.loading ? "Loading…" : q.failed ? q.failed
      : q.ended ? (q.lines.length ? "No older messages." : "No messages found.") : "";
    drawNewestFirst(box, searchUp(), q.lines.map(function (l) { return { l: l, line: logLine(l, function () { return mentionLine(l, null, { names: true, media: true }); }) }; }),
      end ? el("p", { "class": "glorp-note", text: end }) : null);
  }
  function buildSearch() {
    var nameIn = el("input", { "class": "form-control", placeholder: "Name", spellcheck: "false" });
    var wordsIn = el("input", { "class": "form-control", placeholder: "Words", spellcheck: "false", tip: "Tab or @ suggests names" });
    var startIn = el("input", { "class": "form-control", type: "date", tip: "From this day", "aria-label": "From" });
    var endIn = el("input", { "class": "form-control", type: "date", tip: "To this day", "aria-label": "To" });
    var dates = el("div", { "class": "glorp-search-dates" }, [el("span", { text: "Days" }), startIn, el("span", { text: "to" }), endIn,
      el("button", { type: "button", "class": "glorp-chip", text: "Any", tip: "Any day", onclick: function () { startIn.value = endIn.value = ""; if (search.name || search.words) runSearch(search.name, search.words); } })]);
    var datesChip = el("button", { type: "button", "class": "glorp-chip glorp-search-dates-btn", text: "Days\u2026", tip: "Only between two days", onclick: function () { searchPanel.classList.toggle("glorp-dates-on"); if (searchPanel.classList.contains("glorp-dates-on")) startIn.focus(); } });
    searchPanel = el("div", { id: "glorp-search", "class": "chat-menu left glorp-menu glorp-logs" }, [
      el("div", { "class": "chat-menu-inner" }, [
        finderBar("search"),
        el("form", { "class": "glorp-finder-form glorp-search-form", onsubmit: function (e) {
          e.preventDefault();
          var a = startIn.value || null, b = endIn.value || null;
          if (a && b && b < a) { var t = a; a = b; b = t; startIn.value = a; endIn.value = b; }
          runSearch(nameIn.value.trim(), wordsIn.value.trim(), a, b);
        } }, [
          el("div", { "class": "glorp-finder-row" }, [nameIn, wordsIn, el("button", { "class": "btn btn-dark", type: "submit", text: "Search" })]),
          el("div", { "class": "glorp-chips" }, [datesChip, orderSlot(searchUp, function () { state.local.searchUp = !searchUp(); save(); turnOver(searchPanel, renderSearch, searchUp); })]), dates,
        ]),
        el("div", { "class": "glorp-lines-wrap" }, [el("div", { "class": "scrollable", style: "overflow-y:auto;flex:1" }, [el("div", { id: "glorp-search-list", "class": "chat-lines" })])]),
        el("p", { "class": "glorp-note glorp-credit" }, ["Search by ", el("a", { href: "https://rustlesearch.dev/", target: "_blank", rel: "noopener", text: "rustlesearch.dev" })]),
      ]),
    ]);
    var scroller = searchPanel.querySelector(".scrollable");
    scroller.parentNode.appendChild(topBar(scroller, searchUp));
    stickToBottom(scroller, searchPanel.querySelector("#glorp-search-list"), searchUp);
    scroller.addEventListener("scroll", function () {
      if (!search.failed && atOlderEnd(scroller, searchUp())) moreSearch();
    }, { passive: true });
    document.getElementById("chat").appendChild(searchPanel);
    searchPanel._dates = [startIn, endIn];
    suggestNames(nameIn);
    suggestNames(wordsIn, { atOnly: true });
    renderSearch();
  }


  // ---- Links -------------------------------------------------------------------------
  // The links and pictures posted in chat and the reactions to them, as the app's
  // Links screen: newest or most reactions over a time, by kind, NSFW too or not,
  // one person's posts, and the chat messages that reacted. From Glorp's chat
  // archive (glorp-api /links, the last 35 days, in linkers.ooo's shape), or from
  // linkers.ooo, Pizza's log, when the archive doesn't answer a list's first page.
  // A list stays with the source that answered its first page: the two number
  // their links differently. Pictures always come through linkers.ooo's saved
  // copies. A page of 20 at a time; linkers.ooo allows 60 requests a minute and
  // says when to wait. Opened again after a couple of minutes, it starts over from the newest.
  var LINKERS = "https://linkers.ooo";
  var LINK_KINDS = [["image", "Pictures"], ["video", "Videos"], ["youtube", "YouTube"], ["twitter", "X"], ["reddit", "Reddit"], ["imgur", "Imgur"], ["audio", "Audio"]];
  var LINK_TIMES = [["6h", "6 hours"], ["12h", "12 hours"], ["1d", "Day"], ["1w", "Week"], ["2w", "2 weeks"], ["1m", "Month"]];
  var STALE_MS = 2 * 60 * 1000;
  var linkQuery = { sort: "newest", timeframe: "1d", kinds: [], nsfw: false, user: null };
  var links = null;
  var linksWait = 0;
  var linksPanel = null, linksButton = null;
  function freshLinks() { return { posts: [], offset: 0, more: true, loading: false, failed: null, at: Date.now(), source: null }; }
  function moreLinks() {
    var q = links;
    if (!q || q.loading || !q.more) return;
    if (q.source === "linkers" && Date.now() < linksWait) { q.failed = "linkers.ooo asked to wait a minute."; renderLinks(); return; }
    q.loading = true; q.failed = null; renderLinks();
    var f = linkQuery;
    var query = "?limit=20&offset=" + q.offset + "&sort=" + f.sort +
      (f.sort === "reactions" ? "&timeframe=" + f.timeframe : "") + "&nsfw=" + (f.nsfw ? "include" : "exclude") +
      (f.kinds.length ? "&types=" + f.kinds.slice().sort().join(",") : "") + (f.user ? "&user=" + encodeURIComponent(f.user) : "");
    /** A page from one source: the body, or null with q.failed set. */
    function page(source) {
      var url = source === "archive" ? API + "/links" + query : LINKERS + "/api/media-links" + query;
      var name = source === "archive" ? "The chat archive" : "linkers.ooo";
      return request("GET", url).then(function (r) {
        if (r.status === 429) { if (source === "linkers") linksWait = Date.now() + 60000; q.failed = name + " asked to wait a minute."; return null; }
        if (r.status !== 200) { q.failed = name + " answered " + r.status + "."; return null; }
        try { var body = JSON.parse(r.text); } catch (e) { q.failed = name + " answered something unreadable."; return null; }
        return body && Array.isArray(body.links) ? body : (q.failed = name + " answered something unreadable.", null);
      }, function () { q.failed = "Couldn't reach " + (source === "archive" ? "the chat archive" : "linkers.ooo") + "."; return null; });
    }
    var got = q.source ? page(q.source).then(function (b) { return b && [q.source, b]; })
      // The first page: the archive, then linkers.ooo if it doesn't answer.
      : page("archive").then(function (b) {
        if (b) return ["archive", b];
        if (Date.now() < linksWait) { q.failed = "Neither the chat archive nor linkers.ooo is answering right now."; return null; }
        return page("linkers").then(function (b2) {
          if (!b2) q.failed = "Neither the chat archive nor linkers.ooo is answering right now.";
          return b2 && ["linkers", b2];
        });
      });
    Promise.all([got, loadEmoteNames()]).then(function (res) {
      if (q !== links || !res[0]) return;
      q.failed = null;
      q.source = res[0][0];
      var body = res[0][1];
      body.links.forEach(function (l) { if (l && l.url) { l._archive = q.source === "archive"; q.posts.push(l); } });
      q.offset = typeof body.offset === "number" ? body.offset : q.offset + 20;
      q.more = body.hasMore === true;
    }).catch(function () { if (q === links) q.failed = "Couldn't load links."; }).then(function () {
      if (q !== links) return;
      q.loading = false; renderLinks();
    });
  }
  /** Starts the list over, with the filters as they are now. */
  function reloadLinks() {
    links = freshLinks();
    var box = linksPanel && linksPanel.querySelector(".scrollable"); if (box) box.scrollTop = 0;
    renderLinkFilters();
    moreLinks();
  }
  function setLinkQuery(change) {
    Object.keys(change).forEach(function (k) { linkQuery[k] = change[k]; });
    reloadLinks();
  }
  /**
   * An image post as linkers.ooo saved it when it was logged, through its own
   * proxy, so it still shows once the original is deleted or its link expires
   * (Discord's do within a day). If linkers.ooo can't serve it, the original (asked
   * first when its site isn't on chat's list: Picture sites); if that fails too, nothing.
   */
  function savedPicture(l) {
    var shown = /^https:\/\//.test(l.previewUrl || "") ? l.previewUrl : l.url;
    if (!/^https?:\/\//.test(shown)) return null;
    var a = previewImage(LINKERS + "/api/media-proxy?url=" + encodeURIComponent(shown), l.url);
    var img = a.querySelector("img");
    img.addEventListener("error", function retry(e) {
      img.removeEventListener("error", retry, true);
      e.stopImmediatePropagation();
      var host = new URL(shown).hostname.toLowerCase();
      if (pictureAsks(host)) { a.replaceWith(askPicture(host, function () { return previewImage(shown, l.url); })); return; }
      img.src = shown; delete img.dataset.glorpFull;
    }, true);
    return a;
  }
  function ago(ms) {
    var m = Math.max(0, Math.floor((Date.now() - ms) / 60000));
    return m < 60 ? m + "m" : m < 48 * 60 ? Math.floor(m / 60) + "h" : Math.floor(m / 1440) + "d";
  }
  function linkPost(l) {
    var at = Date.parse(l.timestamp);
    var line = mentionLine({ date: at, nick: l.user, text: l.message, flairs: (l.user_flairs || []).join(",") }, null, { names: true, extra: function (nick) {
      return [el("button", { type: "button", role: "menuitem", text: "Only their links", onclick: function (ev) { ev.stopPropagation(); closeNickMenu(); setLinkQuery({ user: nick }); } })];
    } });
    line.classList.add("glorp-link-post");
    // Most reactions: how long ago, as the app; newest: the time, under its day.
    if (linkQuery.sort === "reactions") { var t = line.querySelector("time"); if (t) t.textContent = ago(at) + " "; }
    var media = youtubeCard(l.url) || redditCard(l.url) || (l.mediaType === "image" ? savedPicture(l) : linkPreview(l.url));
    if (media) {
      var row = el("div", { "class": "glorp-inline-row" });
      if (l.nsfw) {
        // Marked NSFW: shown only when asked, as the app.
        row.appendChild(el("button", { type: "button", "class": "glorp-nsfw-cover", text: "Marked NSFW. Click to show.", onclick: function (e) { e.stopPropagation(); row.textContent = ""; row.appendChild(media); } }));
      } else row.appendChild(media);
      line.appendChild(row);
    }
    var reactions = Object.keys(l.reactions || {}).map(function (k) { return [k, (l.reactions[k] || {}).count || 0]; })
      .filter(function (r) { return r[1] > 0; }).sort(function (a, b) { return b[1] - a[1]; });
    if (reactions.length) {
      var list = el("div", { "class": "glorp-reactions" }, reactions.map(function (r) {
        var face = r[0] === "@" ? el("span", { text: "replies" }) : emoteNames && emoteNames.has(r[0]) ? el("div", { "class": "emote " + r[0], title: r[0], text: r[0] }) : el("span", { text: r[0] });
        return el("button", { type: "button", "class": "glorp-reaction", tip: "The messages that reacted" }, [face, el("span", { text: String(r[1]) })]);
      }));
      var replies = el("div", { "class": "glorp-replies" });
      list.addEventListener("click", function (e) {
        if (!e.target.closest(".glorp-reaction")) return;
        e.stopPropagation();
        toggleReplies(l, replies);
      });
      line.appendChild(list);
      line.appendChild(replies);
    }
    return line;
  }
  // The chat messages that reacted to a post, oldest first, under it.
  function toggleReplies(l, box) {
    if (box.childNodes.length) { box.textContent = ""; return; }
    box.appendChild(el("p", { "class": "glorp-note", text: "Loading…" }));
    var url = l._archive ? API + "/links/" + encodeURIComponent(l.id) + "/reactions" : LINKERS + "/api/media-links/" + encodeURIComponent(l.id) + "/reaction-messages";
    request("GET", url).then(function (r) {
      box.textContent = "";
      if (r.status === 429 && !l._archive) { linksWait = Date.now() + 60000; }
      if (r.status !== 200) { box.appendChild(el("p", { "class": "glorp-note", text: l._archive ? "The chat archive isn't answering right now." : "linkers.ooo isn't answering right now, or asked to wait a minute." })); return; }
      var msgs = (JSON.parse(r.text).messages || []).slice().sort(function (a, b) { return Date.parse(a.timestamp) - Date.parse(b.timestamp); });
      if (!msgs.length) { box.appendChild(el("p", { "class": "glorp-note", text: "No messages logged for these reactions." })); return; }
      msgs.forEach(function (m) {
        var reply = mentionLine({ date: Date.parse(m.timestamp), nick: m.user, text: m.message, flairs: (m.user_flairs || []).join(",") });
        reply.title = "";
        box.appendChild(reply);
      });
    }).catch(function () { box.textContent = ""; box.appendChild(el("p", { "class": "glorp-note", text: l._archive ? "Couldn't reach the chat archive." : "Couldn't reach linkers.ooo." })); });
  }
  function chip(label, on, onclick, title) {
    return el("button", { type: "button", "class": "glorp-chip" + (on ? " on" : ""), tip: title || "", onclick: onclick }, [label]);
  }
  function renderLinkFilters() {
    var box = linksPanel && linksPanel.querySelector(".glorp-link-filters");
    if (!box) return;
    var f = linkQuery;
    box.textContent = "";
    var first = el("div", { "class": "glorp-chips" }, [
      chip("Recent", f.sort === "newest", function () { setLinkQuery({ sort: "newest" }); }),
      chip("Most reactions", f.sort === "reactions", function () { setLinkQuery({ sort: "reactions" }); }),
      chip("NSFW too", f.nsfw, function () { setLinkQuery({ nsfw: !f.nsfw }); }),
    ].concat(f.user ? [chip("Only " + f.user + " \u2715", true, function () { setLinkQuery({ user: null }); })] : []).concat([
      orderSlot(linksUp, function () {
        state.local.linksUp = !linksUp(); save();
        var sc = linksPanel.querySelector(".scrollable");
        renderLinks();
        sc.scrollTop = linksUp() ? sc.scrollHeight : 0;
        linksPinned = true;
      }),
    ]));
    box.appendChild(first);
    if (f.sort === "reactions") {
      box.appendChild(el("div", { "class": "glorp-chips" }, LINK_TIMES.map(function (t) {
        return chip(t[1], f.timeframe === t[0], function () { setLinkQuery({ timeframe: t[0] }); });
      })));
    }
    box.appendChild(el("div", { "class": "glorp-chips" }, [chip("All", !f.kinds.length, function () { setLinkQuery({ kinds: [] }); })].concat(LINK_KINDS.map(function (k) {
      var on = f.kinds.indexOf(k[0]) >= 0;
      return chip(k[1], on, function () { setLinkQuery({ kinds: on ? f.kinds.filter(function (x) { return x !== k[0]; }) : f.kinds.concat([k[0]]) }); });
    }))));
  }
  /** Links bottom up (state.local.linksUp, this browser only): the newest at the bottom, as chat reads, older above. */
  function linksUp() { return state.local.linksUp === true; }
  var linksPinned = true; // bottom up: at the bottom, kept there as pictures load
  function renderLinks() {
    var box = linksPanel && linksPanel.querySelector("#glorp-links-list");
    if (!box || !links) return;
    linkCredit();
    var scroller = linksPanel.querySelector(".scrollable"), up = linksUp();
    var held = lineInView(scroller, "#glorp-links-list > .glorp-link-post");
    var atEnd = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 30;
    box.textContent = "";
    var note = null;
    if (links.loading) note = el("p", { "class": "glorp-note", text: "Loading\u2026" });
    else if (links.failed) note = el("p", { "class": "glorp-note" }, [links.failed + " ", el("a", { href: "#", text: "Try again", onclick: function (e) { e.preventDefault(); links.failed = null; moreLinks(); } })]);
    else if (!links.more) note = el("p", { "class": "glorp-note", text: links.posts.length ? "No older links." : "Nothing posted that fits these filters." });
    // The older end (loading, or nothing older) is at the bottom, or bottom up at the top.
    if (up && note) box.appendChild(note);
    var day = null, keep = null;
    (up ? links.posts.slice().reverse() : links.posts).forEach(function (l) {
      if (linkQuery.sort === "newest") {
        var d = new Date(l.timestamp).toDateString();
        if (d !== day) { day = d; box.appendChild(el("div", { "class": "glorp-day", text: d })); }
      }
      var post = linkPost(l);
      post.setAttribute("data-k", String(l.id));
      if (held && post.getAttribute("data-k") === held.key) keep = post;
      box.appendChild(post);
    });
    if (!up && note) box.appendChild(note);
    if (up && atEnd) { scroller.scrollTop = scroller.scrollHeight; linksPinned = true; }
    else if (keep) scroller.scrollTop += keep.getBoundingClientRect().top - scroller.getBoundingClientRect().top - held.at;
  }
  /** Under the list: the archive needs no credit, but its pictures and a linkers.ooo list do. */
  function linkCredit() {
    var p = linksPanel && linksPanel.querySelector(".glorp-credit");
    if (!p) return;
    var archive = !links || links.source !== "linkers";
    var key = archive ? "archive" : "linkers";
    if (p.dataset.source === key) return;
    p.dataset.source = key;
    p.textContent = "";
    var site = function (text) { return el("a", { href: LINKERS + "/", target: "_blank", rel: "noopener", text: text }); };
    [archive ? "The last 35 days. Pictures from Pizza's " : "From Pizza's ", site("linkers.ooo"), " · ", site("Open on site")].forEach(function (n) { p.appendChild(typeof n === "string" ? document.createTextNode(n) : n); });
  }
  function buildLinks() {
    linksPanel = el("div", { id: "glorp-links", "class": "chat-menu left glorp-menu glorp-logs" }, [
      el("div", { "class": "chat-menu-inner" }, [
        finderBar("links"),
        el("div", { "class": "glorp-link-filters" }),
        el("div", { "class": "glorp-lines-wrap" }, [el("div", { "class": "scrollable", style: "overflow-y:auto;flex:1" }, [el("div", { id: "glorp-links-list", "class": "chat-lines" })])]),
        el("p", { "class": "glorp-note glorp-credit" }),
      ]),
    ]);
    var scroller = linksPanel.querySelector(".scrollable");
    scroller.parentNode.appendChild(topBar(scroller, linksUp));
    scroller.addEventListener("scroll", function () {
      var away = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
      linksPinned = away < 30;
      // Older links at the far end: the bottom, or bottom up the top.
      if (links && !links.failed && (linksUp() ? scroller.scrollTop < 300 : away < 300)) moreLinks();
    }, { passive: true });
    // Bottom up and at the bottom: pictures and cards growing as they load keep it there.
    if (window.ResizeObserver) new ResizeObserver(function () {
      if (linksUp() && linksPinned) scroller.scrollTop = scroller.scrollHeight;
    }).observe(linksPanel.querySelector("#glorp-links-list"));
    document.getElementById("chat").appendChild(linksPanel);
    linkCredit();
    renderLinkFilters();
  }
  /** The link button: the Links tab, or closed when it's open. */
  function toggleLinks() {
    if (linksPanel.classList.contains("active")) closeMentions();
    else openFinder("links");
  }

  // ---- Schedule and movie nights ----------------------------------------------------------
  // The finder's Schedule and Movies tabs, and movie-night votes pinned over chat. All from
  // Glorp's API (server/schedule.go): /schedule (Destiny's calendar, destiny.gg/schedule, with
  // dinkdonk.mov's movie nights), asked when the tab opens and again after 15 minutes; /movies
  // (dinkdonk's watch log, ~4,000 films and episodes), kept in GM storage for 6 hours; and
  // /votes/{kind}/{id}, a vote's options and votes, every 5 s while one is pinned. A vote is
  // pinned when chat's broadcast of its link arrives (or, at start, from the API's /votes).
  // Nothing runs while the tabs are closed and no vote is open.
  var SCHEDULE_FOR = 15 * 60 * 1000, MOVIES_FOR = 6 * 3600 * 1000, MOVIES_KEY = "glorp-movies";
  var DINKDONK = "https://dinkdonk.mov";
  var schedulePanel = null, moviesPanel = null, scheduleButton = null;
  var sched = { data: null, at: 0, loading: false, failed: null, open: null };
  // The Movies tab's search, as dinkdonk's own history page has it: title or notes ("quotes"
  // for exact words), type, how it was picked, conductor, picker, newest or oldest first.
  var films = { list: null, at: 0, loading: false, failed: null, query: "", type: "", how: "", conductor: "", picker: "", order: "new", built: null };
  function dayStart(t) { var d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }
  function addDays(t, n) { var d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime(); }
  function weekStart(t) { var d = new Date(dayStart(t)); return addDays(d.getTime(), -((d.getDay() + 6) % 7)); }
  function hm(t) { return new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); }
  function hmET(t) { return new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", timeZone: "America/New_York" }); }
  function dayName(t, long) { return new Date(t).toLocaleDateString([], long ? { weekday: "long", day: "numeric", month: "long" } : { weekday: "short", day: "numeric" }); }
  // An all-day event's "2026-12-25" as this browser's midnight that day.
  function dateAt(s) { var p = String(s).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]).getTime(); }
  function scheduleView() { var v = state.local.scheduleView; return v === "week" || v === "month" ? v : "agenda"; }
  var AGENDA_DAYS = 14;

  function loadSchedule(force) {
    if (sched.loading || (!force && sched.data && Date.now() - sched.at < SCHEDULE_FOR)) { renderSchedule(); return; }
    sched.loading = true;
    sched.failed = null;
    renderSchedule();
    request("GET", API + "/schedule").then(function (r) {
      if (r.status !== 200) throw new Error("status " + r.status);
      var body = JSON.parse(r.text);
      if (!body || !Array.isArray(body.events) || !Array.isArray(body.movies)) throw new Error("unreadable");
      sched.data = body;
      sched.at = Date.now();
    }).catch(function (e) {
      sched.failed = "The schedule didn't load (" + ((e && e.message) || e) + ").";
      diag("schedule", "schedule: " + sched.failed);
    }).then(function () { sched.loading = false; renderSchedule(); });
  }

  // What a day shows: Destiny's events (timed, or all-day) and the movie nights, each cut
  // to the day. { all: [...], timed: [{ title, start, end, kind, item }], nights: [...] }.
  function dayItems(day) {
    var end = addDays(day, 1), out = { all: [], timed: [], nights: [] }, d = sched.data;
    if (!d) return out;
    d.events.forEach(function (e) {
      if (e.date) {
        if (dateAt(e.date) < end && dateAt(e.endDate || e.date) > day) out.all.push(e);
        return;
      }
      if (e.start < end && e.end > day) out.timed.push({ title: e.title, start: Math.max(e.start, day), end: Math.min(e.end, end), kind: "event", item: e });
    });
    d.movies.forEach(function (n) {
      if (n.start < end && n.end > day) out.nights.push({ start: Math.max(n.start, day), end: Math.min(n.end, end), item: n });
    });
    out.timed.sort(function (a, b) { return a.start - b.start || b.end - a.end; });
    return out;
  }
  // Side by side where they overlap: each a lane, and the lanes its group spans.
  function lanes(items) {
    var group = [], groupEnd = 0;
    function close() { var n = 0; group.forEach(function (x) { n = Math.max(n, x.lane + 1); }); group.forEach(function (x) { x.lanes = n; }); group = []; }
    items.forEach(function (it) {
      if (group.length && it.start >= groupEnd) close();
      var used = {};
      group.forEach(function (x) { if (x.end > it.start) used[x.lane] = true; });
      var l = 0;
      while (used[l]) l++;
      it.lane = l;
      group.push(it);
      groupEnd = Math.max(groupEnd, it.end);
    });
    close();
    return items;
  }

  function scheduleDetail(title, start, end, extra) {
    var box = schedulePanel && schedulePanel.querySelector(".glorp-sched-detail");
    if (!box) return;
    box.textContent = "";
    box.hidden = false;
    var when = start == null ? "" : dayName(start, true) + ", " + hm(start) + "\u2013" + hm(end);
    var et = start == null ? "" : hmET(start) + "\u2013" + hmET(end) + " ET";
    box.append(el("button", { type: "button", "class": "glorp-sched-x", tip: "Close", "aria-label": "Close", text: "\u2715", onclick: function () { box.hidden = true; } }),
      el("b", { text: title }), when ? el("div", { "class": "glorp-note", text: when + (et && et !== hm(start) + "\u2013" + hm(end) + " ET" ? "  \u00b7  " + et : "") }) : null);
    (extra || []).forEach(function (x) { if (x) box.appendChild(x); });
  }
  // A description's text with its addresses as links.
  function linkedText(text) {
    var p = el("p", { "class": "glorp-sched-desc" }), re = /https?:\/\/[^\s<>"]+/g, at = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > at) p.appendChild(document.createTextNode(text.slice(at, m.index)));
      p.appendChild(el("a", { href: m[0], target: "_blank", rel: "noopener noreferrer", text: m[0] }));
      at = m.index + m[0].length;
    }
    if (at < text.length) p.appendChild(document.createTextNode(text.slice(at)));
    return p;
  }
  function eventDetail(e) {
    if (e.date) scheduleDetail(e.title, null, null, [el("div", { "class": "glorp-note", text: "All day" }), e.desc ? linkedText(e.desc) : null]);
    else scheduleDetail(e.title, e.start, e.end, [e.desc ? linkedText(e.desc) : null]);
  }
  function nightDetail(n) {
    var parts = n.primetime.map(function (p) { return hm(p.start) + "\u2013" + hm(p.end); });
    scheduleDetail("Movie night (dinkdonk.mov)", n.start, n.end, [
      parts.length ? el("div", { "class": "glorp-note", text: "Primetime " + parts.join(", ") }) : null,
      n.booked.length ? el("ul", { "class": "glorp-sched-films" }, n.booked.map(function (f) { return el("li", { text: (f.start ? hm(f.start) + "  " : "") + f.title }); })) :
        el("div", { "class": "glorp-note", text: "Nothing booked yet: what's watched is voted on in chat." }),
      el("a", { href: DINKDONK + "/schedule", target: "_blank", rel: "noopener noreferrer", text: "dinkdonk.mov/schedule" }),
    ]);
  }

  function renderSchedule() {
    if (!schedulePanel) return;
    var body = schedulePanel.querySelector(".glorp-sched-body"), head = schedulePanel.querySelector(".glorp-sched-head");
    var view = scheduleView(), on = sched.open || dayStart(Date.now());
    var first = view === "agenda" ? on : view === "week" ? weekStart(on) : weekStart(new Date(new Date(on).getFullYear(), new Date(on).getMonth(), 1).getTime());
    var span = function (a, b) { return new Date(a).toLocaleDateString([], { day: "numeric", month: "short" }) + " \u2013 " + new Date(b).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" }); };
    var label = view === "agenda" ? span(first, addDays(first, AGENDA_DAYS - 1)) : view === "week" ? span(first, addDays(first, 6)) :
      new Date(on).toLocaleDateString([], { month: "long", year: "numeric" });
    head.textContent = "";
    var step = function (n) { return function () {
      var d = new Date(on);
      sched.open = view === "agenda" ? addDays(on, AGENDA_DAYS * n) : view === "week" ? addDays(on, 7 * n) : new Date(d.getFullYear(), d.getMonth() + n, 1).getTime();
      renderSchedule();
    }; };
    var unit = view === "agenda" ? "two weeks" : view;
    head.append(el("button", { type: "button", "class": "btn btn-dark", tip: "The " + unit + " before", "aria-label": "Before", text: "\u2039", onclick: step(-1) }),
      el("button", { type: "button", "class": "btn btn-dark", text: "Today", onclick: function () { sched.open = null; renderSchedule(); } }),
      el("button", { type: "button", "class": "btn btn-dark", tip: "The " + unit + " after", "aria-label": "After", text: "\u203a", onclick: step(1) }),
      el("span", { "class": "glorp-sched-title", text: label }),
      el("span", { "class": "glorp-tabs glorp-sched-views", role: "tablist" }, [["agenda", "Agenda"], ["week", "Week"], ["month", "Month"]].map(function (v) {
        return el("button", { type: "button", role: "tab", "class": "glorp-tab", "aria-selected": String(v[0] === view), text: v[1], onclick: function () { state.local.scheduleView = v[0]; save(); renderSchedule(); } });
      })));
    body.textContent = "";
    if (!sched.data) {
      body.appendChild(el("p", { "class": "glorp-note", text: sched.failed || "Loading the schedule\u2026" }));
      return;
    }
    if (view === "agenda") agendaList(body, first);
    else if (view === "week") weekGrid(body, first);
    else monthGrid(body, on, first);
    if (sched.failed) body.appendChild(el("p", { "class": "glorp-note", text: sched.failed + " This is the last one read." }));
  }

  var HOUR_PX = 26;
  function weekGrid(body, first) {
    var today = dayStart(Date.now()), days = [];
    for (var i = 0; i < 7; i++) days.push(addDays(first, i));
    var items = days.map(dayItems);
    var header = el("div", { "class": "glorp-week-row glorp-week-days" }, [el("span", { "class": "glorp-week-gutter" })].concat(days.map(function (d) {
      return el("span", { "class": "glorp-week-day" + (d === today ? " glorp-today" : ""), text: dayName(d) });
    })));
    var allDay = el("div", { "class": "glorp-week-row glorp-week-all" }, [el("span", { "class": "glorp-week-gutter", text: "all day" })].concat(items.map(function (it) {
      return el("span", { "class": "glorp-week-cell" }, it.all.map(function (e) {
        return el("button", { type: "button", "class": "glorp-sched-chip", text: e.title, onclick: function () { eventDetail(e); } });
      }));
    })));
    var grid = el("div", { "class": "glorp-week-grid", style: "height:" + 24 * HOUR_PX + "px" });
    var gutter = el("div", { "class": "glorp-week-gutter glorp-week-hours" });
    for (var h = 0; h < 24; h++) gutter.appendChild(el("span", { style: "top:" + h * HOUR_PX + "px", text: h ? new Date(2000, 0, 1, h).toLocaleTimeString([], { hour: "numeric" }) : "" }));
    grid.appendChild(gutter);
    var px = function (t, day) { return (t - day) / 3600000 * HOUR_PX; };
    days.forEach(function (day, i) {
      var col = el("div", { "class": "glorp-week-col" + (day === today ? " glorp-today" : "") });
      items[i].nights.forEach(function (n) {
        var band = el("button", { type: "button", "class": "glorp-night", tip: "Movie night (dinkdonk.mov)", "aria-label": "Movie night " + hm(n.item.start),
          style: "top:" + px(n.start, day) + "px;height:" + Math.max(4, px(n.end, day) - px(n.start, day)) + "px", onclick: function () { nightDetail(n.item); } });
        n.item.primetime.forEach(function (p) {
          var s = Math.max(p.start, day), e = Math.min(p.end, addDays(day, 1));
          if (e > s) band.appendChild(el("span", { "class": "glorp-primetime", style: "top:" + (px(s, day) - px(n.start, day)) + "px;height:" + (px(e, day) - px(s, day)) + "px" }));
        });
        n.item.booked.forEach(function (f) {
          if (f.start && f.start >= n.start && f.start < n.end) band.appendChild(el("span", { "class": "glorp-booked", style: "top:" + (px(f.start, day) - px(n.start, day)) + "px", text: f.title }));
        });
        col.appendChild(band);
      });
      lanes(items[i].timed).forEach(function (it) {
        var top = px(it.start, day), height = Math.max(18, px(it.end, day) - top);
        col.appendChild(el("button", { type: "button", "class": "glorp-event", tip: it.title + "  " + hm(it.item.start) + "\u2013" + hm(it.item.end),
          style: "top:" + top + "px;height:" + height + "px;left:" + (it.lane * 100 / it.lanes) + "%;width:" + (100 / it.lanes) + "%",
          onclick: function () { eventDetail(it.item); } }, [el("span", { "class": "glorp-event-time", text: hm(it.item.start) }), " ", it.title]));
      });
      if (day === today) col.appendChild(el("span", { "class": "glorp-now", style: "top:" + px(Date.now(), day) + "px" }));
      grid.appendChild(col);
    });
    var scroller = el("div", { "class": "glorp-week-scroll" }, [grid]);
    body.append(header, allDay, scroller, el("div", { "class": "glorp-sched-detail", hidden: "" }),
      el("p", { "class": "glorp-note glorp-sched-key" }, [el("i", { "class": "glorp-key-event" }), "Destiny's schedule  ", el("i", { "class": "glorp-key-night" }), "Movie night  ",
        el("i", { "class": "glorp-key-prime" }), "Primetime  \u00b7  your time; Destiny's is ET (" + hmET(Date.now()) + " now)"]));
    // Open at the morning, or the hour before now this week.
    requestAnimationFrame(function () { scroller.scrollTop = Math.max(0, (first <= Date.now() && Date.now() < addDays(first, 7) ? new Date().getHours() - 2 : 9) * HOUR_PX); });
  }
  // The days ahead as a list: each day's events and movie nights in order, your time with
  // Destiny's (ET) beside it. Days with nothing on are left out, today never.
  function agendaList(body, first) {
    var today = dayStart(Date.now()), list = el("div", { "class": "glorp-agenda scrollable" }), any = false;
    var range = function (a, b, cut) { return cut ? "until " + hm(b) : hm(a) + "\u2013" + hm(b); };
    for (var i = 0; i < AGENDA_DAYS; i++) {
      var day = addDays(first, i), it = dayItems(day), rows = [];
      it.all.forEach(function (e) { rows.push({ at: day, when: "all day", title: e.title, cls: "glorp-agenda-event", open: function () { eventDetail(e); } }); });
      it.timed.forEach(function (x) {
        var e = x.item, cut = e.start < day;
        rows.push({ at: x.start, when: range(e.start, e.end, cut), et: cut ? "" : hmET(e.start) + " ET", title: e.title, cls: "glorp-agenda-event", open: function () { eventDetail(e); } });
      });
      it.nights.forEach(function (x) {
        var n = x.item, cut = n.start < day, films = n.booked.map(function (f) { return (f.start ? hm(f.start) + " " : "") + f.title; });
        rows.push({ at: x.start, when: range(n.start, n.end, cut), et: cut ? "" : hmET(n.start) + " ET", title: "Movie night" + (films.length ? ": " + films.join(", ") : ""),
          sub: !cut && n.primetime.length ? "Primetime " + n.primetime.map(function (p) { return hm(p.start) + "\u2013" + hm(p.end); }).join(", ") : "",
          cls: "glorp-agenda-night", open: function () { nightDetail(n); } });
      });
      if (!rows.length && day !== today) continue;
      any = true;
      rows.sort(function (a, b) { return a.at - b.at; });
      list.appendChild(el("h6", { "class": "glorp-agenda-day" + (day === today ? " glorp-today" : ""), text: (day === today ? "Today, " : day === addDays(today, 1) ? "Tomorrow, " : "") + dayName(day, true) }));
      if (!rows.length) list.appendChild(el("p", { "class": "glorp-note", text: "Nothing on the schedule." }));
      rows.forEach(function (r) {
        list.appendChild(el("button", { type: "button", "class": "glorp-agenda-row " + r.cls, onclick: r.open }, [
          el("span", { "class": "glorp-agenda-when" }, [r.when, r.et ? el("small", { text: r.et }) : null]),
          el("span", { "class": "glorp-agenda-what" }, [r.title, r.sub ? el("small", { text: r.sub }) : null]),
        ]));
      });
    }
    if (!any) list.appendChild(el("p", { "class": "glorp-note", text: "Nothing on the schedule these two weeks." }));
    body.append(list, el("div", { "class": "glorp-sched-detail", hidden: "" }),
      el("p", { "class": "glorp-note glorp-sched-key" }, [el("i", { "class": "glorp-key-event" }), "Destiny's schedule  ", el("i", { "class": "glorp-key-night" }), "Movie night  \u00b7  your time, ET beside it"]));
  }
  function monthGrid(body, on, first) {
    var month = new Date(on).getMonth(), today = dayStart(Date.now());
    var grid = el("div", { "class": "glorp-month" });
    for (var w = 0; w < 7; w++) grid.appendChild(el("span", { "class": "glorp-month-head", text: new Date(addDays(first, w)).toLocaleDateString([], { weekday: "short" }) }));
    for (var i = 0; i < 42; i++) {
      var day = addDays(first, i), it = dayItems(day), cell = el("button", { type: "button",
        "class": "glorp-month-cell" + (new Date(day).getMonth() !== month ? " glorp-other-month" : "") + (day === today ? " glorp-today" : ""),
        onclick: (function (d) { return function () { state.local.scheduleView = "week"; sched.open = d; save(); renderSchedule(); }; })(day) }, [el("b", { text: String(new Date(day).getDate()) })]);
      var lines = it.all.map(function (e) { return { text: e.title, cls: "glorp-month-event" }; })
        .concat(it.timed.map(function (e) { return { text: hm(e.item.start) + " " + e.title, cls: "glorp-month-event", at: e.start }; }))
        .concat(it.nights.map(function (n) {
          // Begun the day before: how long it goes on.
          if (n.item.start < day) return { text: "Movie night until " + hm(n.item.end), cls: "glorp-month-night", at: n.start };
          return { text: hm(n.item.start) + " Movie night" + (n.item.booked.length ? ": " + n.item.booked.map(function (f) { return f.title; }).join(", ") : ""), cls: "glorp-month-night", at: n.start };
        }));
      lines.sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
      lines.slice(0, 3).forEach(function (l) { cell.appendChild(el("span", { "class": l.cls, text: l.text })); });
      if (lines.length > 3) cell.appendChild(el("span", { "class": "glorp-note", text: "+" + (lines.length - 3) + " more" }));
      grid.appendChild(cell);
    }
    body.append(grid, el("p", { "class": "glorp-note glorp-sched-key" }, [el("i", { "class": "glorp-key-event" }), "Destiny's schedule  ", el("i", { "class": "glorp-key-night" }),
      "Movie night  \u00b7  a day opens its week"]));
  }

  function buildSchedule() {
    schedulePanel = el("div", { id: "glorp-schedule", "class": "chat-menu left glorp-menu glorp-logs" }, [
      el("div", { "class": "chat-menu-inner" }, [
        finderBar("schedule"),
        el("div", { "class": "glorp-sched-head" }),
        el("div", { "class": "glorp-sched-body" }),
        el("p", { "class": "glorp-note glorp-credit" }, ["Destiny's schedule from ", el("a", { href: "https://www.destiny.gg/schedule", target: "_blank", rel: "noopener", text: "destiny.gg/schedule" }),
          ", movie nights from ", el("a", { href: DINKDONK + "/schedule", target: "_blank", rel: "noopener", text: "dinkdonk.mov" }), " by Mitch."]),
      ]),
    ]);
    document.getElementById("chat").appendChild(schedulePanel);
    moviesPanel = el("div", { id: "glorp-movies", "class": "chat-menu left glorp-menu glorp-logs" }, [
      el("div", { "class": "chat-menu-inner" }, [
        finderBar("movies"),
        el("div", { "class": "glorp-movies-find" }, [el("input", { type: "search", "class": "form-control", id: "glorp-movies-q", placeholder: "Title or notes (\u201cquotes\u201d for exact words)",
          "aria-label": "Find in the movie-night log", autocomplete: "off", spellcheck: "false", oninput: function () { films.query = this.value; renderMovies(); } }),
          el("div", { "class": "glorp-movies-filters" })]),
        el("div", { "class": "glorp-movies-list scrollable", style: "overflow-y:auto;flex:1" }),
        el("p", { "class": "glorp-note glorp-credit" }, ["What movie nights have watched, from ", el("a", { href: DINKDONK + "/history", target: "_blank", rel: "noopener", text: "dinkdonk.mov" }), " by Mitch."]),
      ]),
    ]);
    document.getElementById("chat").appendChild(moviesPanel);
  }
  function toggleSchedule() {
    if ((schedulePanel && schedulePanel.classList.contains("active")) || (moviesPanel && moviesPanel.classList.contains("active"))) closeMentions();
    else openFinder(state.local.scheduleTab === "movies" ? "movies" : "schedule");
  }

  // ---- The Movies tab: dinkdonk's watch log, searched here.
  function loadMovies(force) {
    if (films.loading) return;
    if (!force && films.list && Date.now() - films.at < MOVIES_FOR) { renderMovies(); return; }
    films.loading = true;
    films.failed = null;
    renderMovies();
    var got = function (text, at) {
      var body = JSON.parse(text);
      if (!body || !Array.isArray(body.movies)) throw new Error("unreadable");
      films.list = body.movies;
      films.at = at;
    };
    Promise.resolve(force ? null : GM.getValue(MOVIES_KEY, null)).then(function (kept) {
      if (kept && kept.at && Date.now() - kept.at < MOVIES_FOR && typeof kept.text === "string") { got(kept.text, kept.at); return; }
      return request("GET", API + "/movies").then(function (r) {
        if (r.status !== 200) throw new Error("status " + r.status);
        got(r.text, Date.now());
        return GM.setValue(MOVIES_KEY, { at: films.at, text: r.text });
      });
    }).catch(function (e) {
      films.failed = "The movie-night log didn't load (" + ((e && e.message) || e) + ").";
      diag("schedule", "movies: " + films.failed);
    }).then(function () { films.loading = false; renderMovies(); });
  }
  /**
   * The log's entries that match [f]: every word of its query in the title or notes ("quoted"
   * words together, as written), and its type, how, conductor and picker when set. One per
   * film (an episode by its title), by its latest watch, newest or oldest first.
   */
  function findMovies(list, f) {
    f = typeof f === "string" ? { query: f } : f || {};
    var q = String(f.query || "").toLowerCase(), phrases = [], m0;
    var re = /["\u201c\u201d]([^"\u201c\u201d]+)["\u201c\u201d]?/g;
    while ((m0 = re.exec(q))) phrases.push(m0[1].trim());
    var words = q.replace(re, " ").split(/\s+/).filter(Boolean).concat(phrases.filter(Boolean)), byFilm = {}, out = [];
    list.forEach(function (m) {
      if ((f.type && m.type !== f.type) || (f.how && (m.how || "") !== f.how) || (f.conductor && m.conductor !== f.conductor) || (f.picker && m.picker !== f.picker)) return;
      var hay = (m.title + " " + (m.notes || "")).toLowerCase();
      if (!words.every(function (w) { return hay.indexOf(w) >= 0; })) return;
      var key = m.imdb && m.type === "movie" ? m.imdb : m.title.toLowerCase();
      if (!byFilm[key]) { byFilm[key] = { film: m, times: [] }; out.push(byFilm[key]); }
      byFilm[key].times.push(m);
    });
    out.forEach(function (g) { g.times.sort(function (a, b) { return b.at - a.at; }); g.film = g.times[0]; });
    out.sort(function (a, b) { return f.order === "old" ? a.times[a.times.length - 1].at - b.times[b.times.length - 1].at : b.film.at - a.film.at; });
    return out;
  }
  /**
   * The Movies tab's filters, under the search box: type (All, Movies, TV), how it was picked,
   * conductor and picker (fields that find a name as it's typed, from the log's own, busiest
   * first with their counts), newest or oldest first, and Clear filters.
   */
  function movieFilters() {
    var box = moviesPanel && moviesPanel.querySelector(".glorp-movies-filters");
    if (!box || !films.list) return;
    if (films.built !== films.list) {
      films.built = films.list;
      box.textContent = "";
      var counts = function (key) {
        var c = {};
        films.list.forEach(function (m) { if (m[key]) c[m[key]] = (c[m[key]] || 0) + 1; });
        return Object.keys(c).sort(function (a, b) { return c[b] - c[a] || a.localeCompare(b); }).map(function (k) { return [k, c[k]]; });
      };
      var type = el("span", { "class": "glorp-seg", role: "radiogroup", "aria-label": "Type" });
      [["", "All"], ["movie", "Movies"], ["tv", "TV"]].forEach(function (o) {
        type.appendChild(el("button", { type: "button", role: "radio", "data-value": o[0], text: o[1], onclick: function () { films.type = o[0]; renderMovies(); } }));
      });
      var how = el("select", { "class": "form-control glorp-how", "aria-label": "Picked by", onchange: function () { films.how = how.value; renderMovies(); } });
      [["", "Any way picked"], ["poll", "Poll"], ["dictator", "Dictator"], ["marbles", "Marbles"], ["raffle", "Raffle"], ["other", "Other"]].forEach(function (o) {
        how.appendChild(el("option", { value: o[0], text: o[1] }));
      });
      var order = el("button", { type: "button", "class": "btn btn-dark glorp-order", onclick: function () { films.order = films.order === "old" ? "new" : "old"; renderMovies(); } });
      var clear = el("button", { type: "button", "class": "btn btn-dark glorp-clear", text: "Clear filters", onclick: function () {
        films.type = films.how = films.conductor = films.picker = "";
        films.order = "new";
        box.querySelectorAll(".glorp-combo input").forEach(function (f) { f.value = ""; });
        renderMovies();
      } });
      box.append(el("div", { "class": "glorp-filter-row" }, [type, how, order]),
        el("div", { "class": "glorp-filter-row" }, [nameFilter("conductor", "Conductor", counts("conductor")), nameFilter("picker", "Picker", counts("picker")), clear]));
    }
    // What's picked now.
    box.querySelectorAll(".glorp-seg button").forEach(function (b) { b.setAttribute("aria-checked", String(b.getAttribute("data-value") === films.type)); });
    box.querySelector(".glorp-how").value = films.how;
    box.querySelector(".glorp-order").textContent = films.order === "old" ? "Oldest first" : "Newest first";
    box.querySelector(".glorp-clear").hidden = !(films.type || films.how || films.conductor || films.picker || films.order === "old");
  }
  /** A field that finds one of [names] ([name, count]) as it's typed: arrows, Enter, Escape, ✕ to clear. */
  function nameFilter(key, label, names) {
    var input = el("input", { type: "text", "class": "form-control", placeholder: "Any " + label.toLowerCase(), "aria-label": label, role: "combobox",
      "aria-expanded": "false", "aria-autocomplete": "list", autocomplete: "off", spellcheck: "false" });
    var list = el("div", { "class": "glorp-combo-list", role: "listbox", hidden: "" });
    var x = el("button", { type: "button", "class": "glorp-combo-x", tip: "Any " + label.toLowerCase(), "aria-label": "Clear " + label.toLowerCase(), text: "\u2715", hidden: "" });
    var shown = [], active = -1;
    input.value = films[key] || "";
    x.hidden = !films[key];
    var draw = function () {
      var q = input.value.trim().toLowerCase();
      // Names that start with what's typed first, then the ones that have it inside.
      shown = names.filter(function (n) { return n[0].toLowerCase().indexOf(q) === 0; })
        .concat(q ? names.filter(function (n) { var i = n[0].toLowerCase().indexOf(q); return i > 0; }) : []).slice(0, 40);
      list.textContent = "";
      shown.forEach(function (n, i) {
        list.appendChild(el("div", { role: "option", "class": "glorp-combo-item" + (i === active ? " glorp-active" : ""), "aria-selected": String(n[0] === films[key]),
          onmousedown: function (e) { e.preventDefault(); choose(n[0]); } }, [el("span", { text: n[0] }), el("span", { "class": "glorp-combo-count", text: String(n[1]) })]));
      });
      if (!shown.length) list.appendChild(el("div", { "class": "glorp-note glorp-combo-none", text: "No " + label.toLowerCase() + " by that name" }));
      list.hidden = false;
      input.setAttribute("aria-expanded", "true");
      var on = list.querySelector(".glorp-active");
      if (on) on.scrollIntoView({ block: "nearest" });
    };
    var close = function () { list.hidden = true; active = -1; input.setAttribute("aria-expanded", "false"); };
    var choose = function (v) { films[key] = v; input.value = v; x.hidden = !v; close(); renderMovies(); };
    input.addEventListener("focus", function () { input.select(); draw(); });
    input.addEventListener("input", function () { active = -1; if (!input.value.trim() && films[key]) { films[key] = ""; x.hidden = true; renderMovies(); } draw(); });
    // Left without a pick: back to what's set.
    input.addEventListener("blur", function () { setTimeout(function () { close(); input.value = films[key] || ""; }, 0); });
    input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (list.hidden) { draw(); return; }
        active = Math.max(0, Math.min(shown.length - 1, active + (e.key === "ArrowDown" ? 1 : -1)));
        draw();
      } else if (e.key === "Enter") {
        e.preventDefault();
        var n = shown[active >= 0 ? active : 0];
        if (n && input.value.trim()) choose(n[0]);
        else if (!input.value.trim()) choose("");
      } else if (e.key === "Escape" && !list.hidden) {
        e.preventDefault();
        e.stopPropagation();
        close();
        input.value = films[key] || "";
      }
    });
    x.addEventListener("click", function () { choose(""); });
    return el("div", { "class": "glorp-combo" }, [input, x, list]);
  }
  function renderMovies() {
    if (!moviesPanel) return;
    var box = moviesPanel.querySelector(".glorp-movies-list");
    box.textContent = "";
    if (!films.list) { box.appendChild(el("p", { "class": "glorp-note", text: films.failed || "Loading the log\u2026" })); return; }
    movieFilters();
    var filtered = films.query.trim() || films.type || films.how || films.conductor || films.picker || films.order === "old";
    var found = findMovies(films.list, films), shown = found.slice(0, 80);
    box.appendChild(el("p", { "class": "glorp-note", text: filtered ?
      (found.length ? found.length + (found.length === 1 ? " film or show" : " films and shows") + (found.length > shown.length ? ", the " + (films.order === "old" ? "oldest " : "newest ") + shown.length + " shown" : "") : "Nothing watched matches." ) :
      films.list.length.toLocaleString() + " watched since " + new Date(films.list[films.list.length - 1].at).toLocaleDateString([], { month: "short", year: "numeric" }) + ". The latest:" }));
    shown.forEach(function (g) {
      var m = g.film, links = [];
      if (m.imdb) links.push(el("a", { href: "https://www.imdb.com/title/" + m.imdb + "/", target: "_blank", rel: "noopener noreferrer", text: "IMDb" }));
      if (m.rating) links.push(el("a", { href: DINKDONK + "/rate/" + m.rating + "/results", target: "_blank", rel: "noopener noreferrer", text: "Rating" }));
      (m.polls || []).slice(0, 3).forEach(function (p, i) { links.push(el("a", { href: DINKDONK + "/poll/" + p + "/results", target: "_blank", rel: "noopener noreferrer", text: i ? "Poll " + (i + 1) : "Poll" })); });
      var who = [m.how, m.conductor ? "conductor " + m.conductor : "", m.picker && m.picker !== m.conductor ? "picked by " + m.picker : ""].filter(Boolean).join(", ");
      var row = el("div", { "class": "glorp-film" }, [
        el("div", { "class": "glorp-film-title" }, [el("b", { text: m.title }), m.type === "tv" ? el("span", { "class": "glorp-tag", text: "TV" }) : null,
          g.times.length > 1 ? el("span", { "class": "glorp-tag", tip: g.times.map(function (t) { return new Date(t.at).toLocaleDateString(); }).join(", "), text: "\u00d7" + g.times.length }) : null]),
        el("div", { "class": "glorp-note" }, [new Date(m.at).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" }) + (who ? "  \u00b7  " + who : "")]),
        links.length ? el("div", { "class": "glorp-film-links" }, links.reduce(function (a, l, i) { if (i) a.push(" \u00b7 "); a.push(l); return a; }, [])) : null,
      ]);
      box.appendChild(row);
    });
  }

  // ---- Votes pinned over chat.
  var vote = { el: null, now: null, result: null, timer: 0, closed: {}, failures: 0 };
  function votesPinned() { return state.local.pinVotes !== false; }
  /** A dinkdonk vote heard of (a broadcast's link, or the API's open ones): pinned while it's open. */
  function seeVote(kind, id) {
    if (!votesPinned() || vote.closed[kind + "/" + id] || (vote.now && vote.now.kind === kind && vote.now.id === id)) return;
    vote.now = { kind: kind, id: id, seen: Date.now() };
    vote.result = null;
    vote.failures = 0;
    askVote();
  }
  // While it's open dinkdonk shows no counts, so it's asked every 10 s for its end; once
  // ended, nothing more changes.
  function nextVoteAsk() {
    clearTimeout(vote.timer);
    var res = vote.result;
    if (vote.now && !(res && res.ended)) vote.timer = setTimeout(askVote, 10000);
    else if (vote.now) vote.timer = setTimeout(askVote, 30000);
  }
  function askVote() {
    var v = vote.now;
    if (!v) return;
    request("GET", API + "/votes/" + v.kind + "/" + v.id).then(function (r) {
      if (vote.now !== v) return;
      if (r.status !== 200) throw new Error("status " + r.status);
      vote.result = JSON.parse(r.text);
      vote.failures = 0;
    }).catch(function () { if (vote.now === v) vote.failures++; }).then(function () {
      if (vote.now !== v) return;
      var res = vote.result;
      // Ended 3 minutes ago (time to see how it went), 15 minutes on, or the API not
      // answering: unpinned.
      if ((res && res.ended && Date.now() - res.ended > 3 * 60000) || Date.now() - v.seen > 15 * 60000 || vote.failures >= 6) { dropVote(); return; }
      renderVote();
      nextVoteAsk();
    });
  }
  function dropVote() {
    clearTimeout(vote.timer);
    vote.now = vote.result = null;
    if (vote.el) vote.el.hidden = true;
    placeSticky();
  }
  function renderVote() {
    var v = vote.now, res = vote.result, box = vote.el;
    if (!box || !v || !res) return;
    box.textContent = "";
    var rating = v.kind === "rate", ended = !!res.ended, hidden = !!res.hidden;
    var head = el("div", { "class": "glorp-vote-head" }, [
      el("b", { text: rating ? "Rate the film" : "Movie poll" }),
      el("span", { "class": "glorp-note", text: (res.title && !rating ? res.title + "  \u00b7  " : "") + (ended ? "ended" : hidden ? "open, results when it ends" : "open") +
        (res.voters && !hidden ? "  \u00b7  " + res.voters + " voted" : "") }),
      el("a", { "class": "btn btn-dark glorp-vote-go", href: res.url, target: "_blank", rel: "noopener noreferrer", text: ended ? "Results" : rating ? "Rate" : "Vote" }),
      el("span", { "class": "glorp-stuck-close", tip: "Close", text: "\u2715", onclick: function () { vote.closed[v.kind + "/" + v.id] = true; dropVote(); } }),
    ]);
    box.appendChild(head);
    if (rating) {
      var f = res.options[0];
      box.appendChild(el("div", { "class": "glorp-vote-opt" }, [el("span", { "class": "glorp-vote-name", text: f ? f.title : "" }),
        el("span", { "class": "glorp-note", text: typeof res.average === "number" ? "average " + res.average.toFixed(2) + " / 5 from " + res.voters + (res.skipped ? ", " + res.skipped + " didn't watch" : "") : "" })]));
    } else {
      // Open: the options only. Ended: each one's votes and share, the most votes marked.
      var top = Math.max.apply(null, res.options.map(function (o) { return o.votes || 0; }).concat([0]));
      res.options.forEach(function (o) {
        var counted = typeof o.votes === "number";
        box.appendChild(el("div", { "class": "glorp-vote-opt" + (counted && o.votes && o.votes === top ? " glorp-vote-lead" : "") }, [
          counted ? el("span", { "class": "glorp-vote-bar", style: "width:" + Math.max(0, Math.min(100, o.share || 0)) + "%" }) : null,
          el("span", { "class": "glorp-vote-name", text: o.title }),
          counted ? el("span", { "class": "glorp-vote-count", text: o.votes + "  " + Math.round(o.share || 0) + "%" }) : null,
        ]));
      });
    }
    box.hidden = false;
    placeSticky();
  }
  /** A broadcast line with a dinkdonk vote's link. */
  function voteFromLine(n) {
    var m = /https:\/\/(?:www\.)?dinkdonk\.mov\/(poll|rate)\/([A-Za-z0-9]{3,12})\b/.exec(n.textContent || "");
    if (m) seeVote(m[1], m[2]);
  }
  /** At start: a vote already open (the API keeps the last ones). */
  function openVotes() {
    if (!votesPinned()) return;
    request("GET", API + "/votes").then(function (r) {
      if (r.status !== 200) return;
      var open = (JSON.parse(r.text) || {}).open || [];
      var last = open[open.length - 1];
      if (last && (last.kind === "poll" || last.kind === "rate") && Date.now() - last.at < 10 * 60000) seeVote(last.kind, last.id);
    }).catch(function () {});
  }
  // ---- end of Schedule and movie nights

  // ---- Links that open here ------------------------------------------------------------
  // As in the app: a rustlesearch.dev search linked in chat opens the log
  // search on it, and a polecat.me mentions link the mentions list, instead
  // of a new tab. Ctrl-, shift- or middle-clicks still open the site.
  var DATE = /^\d{4}-\d{2}-\d{2}$/;
  function openHere(href) {
    var url;
    try { url = new URL(href); } catch (e) { return false; }
    var host = url.hostname.replace(/^www\./, "");
    var p = url.searchParams;
    if (host === "rustlesearch.dev" && url.pathname.replace(/\/+$/, "") === "" && searchPanel) {
      if ((p.get("channel") || "Destinygg").toLowerCase() !== "destinygg") return false;
      var name = (p.get("username") || "").trim(), words = (p.get("text") || "").trim();
      if (!name && !words) return false;
      var start = DATE.test(p.get("start_date") || "") ? p.get("start_date") : null;
      var end = DATE.test(p.get("end_date") || "") ? p.get("end_date") : null;
      openFinder("search");
      var fields = searchPanel.querySelectorAll("input");
      fields[0].value = name; fields[1].value = words;
      runSearch(name, words, start, end);
      return true;
    }
    if (host === "polecat.me" && url.pathname.replace(/\/+$/, "") === "/mentions" && mentionsPanel) {
      var who = ((p.get("usernames") || p.get("username") || "").split(",")[0] || "").trim();
      if (!who) return false;
      mentionsPanel._name.value = who;
      showMentionsOf(who);
      openFinder("mentions");
      return true;
    }
    if (host === "polecat.me" && url.pathname.replace(/\/+$/, "") === "/convo" && convoPanel) {
      var since = Date.parse(p.get("from") || "");
      if (!isFinite(since)) return false;
      var until = p.get("to") ? Date.parse(p.get("to")) : null;
      var names = (p.get("users") || "").split(",").map(function (u) { return u.trim(); }).filter(function (u) { return /^\w{1,30}$/.test(u); }).slice(0, CONVO_USERS);
      openFinder("convo");
      showConvo({ users: names, from: since, to: isFinite(until) ? until : null, mutual: p.get("mutual") === "true" });
      return true;
    }
    return false;
  }
  function watchLinks() {
    pageClick(function (e) {
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest && e.target.closest("a[href]");
      if (!a || !a.closest(".msg-chat")) return;
      if (openHere(a.href)) { e.preventDefault(); e.stopPropagation(); }
    });
  }

  // ---- Name icons panel ----------------------------------------------------------------
  // A menu of its own off chat's bar, as Mentions and Links: every name icon,
  // adding one (a name already there gets the new icon), changing an icon in
  // place and removing one. Typing a name narrows the list to it. Synced.
  var namesPanel = null;
  function nameProblem(nick, icon) {
    return !/^\w{3,20}$/.test(nick) ? "A name is 3 to 20 letters, numbers or _." : !icon ? "Type or paste an emoji too." : "";
  }
  function setIcon(nick, icon) {
    var next = Object.assign({}, icons());
    if (icon) next[nick] = icon; else delete next[nick];
    set("nameIcons", next);
  }
  function renderNames() {
    var box = namesPanel && namesPanel.querySelector("#glorp-names-list");
    if (!box) return;
    // Not while an icon in the list is being changed: once it's left, it's drawn again.
    if (box.contains(document.activeElement)) { box._stale = true; return; }
    box._stale = false;
    box.textContent = "";
    var list = icons();
    var typed = namesPanel._nick.value.trim().toLowerCase();
    namesPanel._add.textContent = list[typed] ? "Change" : "Add";
    var shown = Object.keys(list).sort().filter(function (n) { return !typed || n.indexOf(typed) >= 0; });
    shown.forEach(function (nick) {
      var iconIn = el("input", { "class": "form-control glorp-name-icon", maxlength: "12", "aria-label": "Icon for " + nick });
      iconIn.value = list[nick];
      iconIn.addEventListener("change", function () { var v = iconIn.value.trim(); if (v) setIcon(nick, v); else iconIn.value = icons()[nick] || ""; });
      iconIn.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); iconIn.blur(); } });
      box.appendChild(el("div", { "class": "glorp-name-row", "data-nick": nick }, [iconIn, el("span", { "class": "glorp-name-nick", text: nick }),
        el("button", { type: "button", "class": "btn btn-dark glorp-secondary", text: "Remove", "aria-label": "Remove " + nick + "'s icon", onclick: function () { setIcon(nick, null); } })]));
    });
    var total = Object.keys(list).length;
    if (!shown.length) box.appendChild(el("p", { "class": "glorp-note", text: total ? "No icon for a name with \u201c" + typed + "\u201d in it." : "No name icons yet. Add one above, or pick one in the menu a name in chat opens." }));
    var s = syncInfo();
    var foot = namesPanel.querySelector(".glorp-names-sync");
    foot.textContent = "";
    foot.append(s ? "Synced as " + (s.nick || "your destiny.gg account") + (s.paused ? " (paused). " : ". ") : "Not synced yet. ",
      el("a", { href: "#", text: "Sync settings", onclick: function (e) { e.preventDefault(); openSettings("sync"); } }));
  }
  function buildNames() {
    var problem = el("p", { "class": "glorp-note glorp-names-problem", hidden: "" });
    var retyped = function () { problem.hidden = true; };
    var nickIn = el("input", { "class": "form-control", placeholder: "Name", spellcheck: "false", "aria-label": "Name", oninput: function () { retyped(); renderNames(); } });
    var iconIn = el("input", { "class": "form-control glorp-name-icon", placeholder: "Emoji", maxlength: "12", "aria-label": "Emoji", oninput: retyped });
    var add = el("button", { "class": "btn btn-dark", type: "submit", text: "Add" });
    namesPanel = el("div", { id: "glorp-names", "class": "chat-menu left glorp-menu" }, [
      el("div", { "class": "chat-menu-inner" }, [
        el("div", { "class": "toolbar" }, [el("h5", {}, [el("span", { text: "Name icons" }), syncedMark(), el("i", { "class": "chat-menu-close", onclick: function () { closeMentions(); } })])]),
        el("p", { "class": "glorp-note", text: "An emoji before someone's name, that only you see." }),
        el("form", { "class": "glorp-names-add", onsubmit: function (e) {
          e.preventDefault();
          var nick = nickIn.value.trim().toLowerCase(), icon = iconIn.value.trim();
          var why = nameProblem(nick, icon);
          problem.textContent = why; problem.hidden = !why;
          if (why) return;
          nickIn.value = ""; iconIn.value = "";
          setIcon(nick, icon);
          nickIn.focus();
        } }, [nickIn, iconIn, add]),
        problem,
        el("div", { "class": "scrollable", style: "overflow-y:auto;flex:1" }, [el("div", { id: "glorp-names-list" })]),
        el("p", { "class": "glorp-note glorp-credit glorp-names-sync" }),
      ]),
    ]);
    namesPanel._nick = nickIn;
    namesPanel._add = add;
    var list = namesPanel.querySelector("#glorp-names-list");
    list.addEventListener("focusout", function () { setTimeout(function () { if (list._stale) renderNames(); }, 0); });
    document.getElementById("chat").appendChild(namesPanel);
    renderNames();
  }
  function toggleNames() {
    var open = !namesPanel.classList.contains("active");
    closeOtherMenus(namesPanel);
    namesPanel.classList.toggle("active", open);
    if (open) { renderNames(); namesPanel._nick.focus(); }
  }
  function openNames() { if (!namesPanel.classList.contains("active")) toggleNames(); }

  // ---- DGG Radio -------------------------------------------------------------------
  // DGG Radio's player card (DggRadioCard, DGG Radio's own public/card/radio-card.js,
  // loaded with @require and pinned by its SHA-256) floating over the page (on bigscreen
  // over the stream as well as chat), dragged anywhere, showing what the station plays
  // and how far in, with its votes, saving to playlists and a Queue overlay. Off by
  // default, and this browser only (state.local.radio, state.local.radioStation): while
  // it's off, nothing is asked of DGG Radio. destiny.gg's CSP allows neither a frame from
  // the station's site nor its socket, so the card asks the API through the script
  // manager and polls: the station's revision (one indexed read) every 15 to 20 s while
  // chat is on screen, and the whole station only when that number moves, after the
  // card's own writes and when the Queue panel opens.
  // Glorp's part, here: where the card sits and dragging it, the tower that shows and
  // hides it, the station kept in this browser, a mark after the names of listeners in
  // chat and lines in chat about the track.

  // ---- DGG Radio: chat
  // What the card says in chat when the track changes, and who it marks as listening.
  var RADIO_NOTE_FRESH = 60000; // a track older than this when first seen isn't news
  var RADIO_NOTES_KEPT = 30; // the card's lines kept in chat; older ones go
  /**
   * Between two snapshots: what to tell chat, oldest first. [now] this clock, [offset]
   * the server's clock less this one's. Kinds: "skip" (the track the card saw playing was
   * skipped, as the station's `previous` says, with who: { kind, by }), "mine" (the
   * listener's own request started), "now" (anyone else's). The track already playing
   * when the card started is never news: there's no [before].
   */
  function radioNotices(before, after, meId, now, offset) {
    if (!before || !after) return [];
    var prev = before.onAir ? before.current : null, cur = after.onAir ? after.current : null;
    if (!prev && !cur) return [];
    if (prev && cur && prev.id === cur.id) return [];
    var serverNow = now + (offset || 0), out = [];
    var last = after.previous;
    if (prev && last && last.id === prev.id && last.endedBy === "skipped") {
      var ended = Date.parse(last.finishedAt);
      if (isNaN(ended) || serverNow - ended < RADIO_NOTE_FRESH) {
        var sk = last.skip && typeof last.skip === "object" ? last.skip : null;
        out.push({ kind: "skip", title: String(last.title || prev.media.title), skip: sk ? { kind: String(sk.kind), by: typeof sk.by === "string" ? sk.by : null } : null });
      }
    }
    if (cur && cur.media) {
      var started = cur.startedAt ? Date.parse(cur.startedAt) : NaN;
      if (isNaN(started) || serverNow - started < RADIO_NOTE_FRESH) {
        var by = cur.requestedBy;
        out.push({ kind: by && meId && by.id === meId ? "mine" : "now", title: cur.media.title, artist: cur.media.artist || "", by: by ? by.username : null });
      }
    }
    return out;
  }
  /** A notice as text and bold parts ({ b }). */
  function radioNoticeParts(n) {
    if (n.kind === "skip") {
      var k = n.skip ? n.skip.kind : null, who = n.skip ? n.skip.by : null;
      if (k === "requester") return ["♪ ", { b: n.title }, " was skipped by its requester"];
      if (k === "vote") return ["♪ ", { b: n.title }, " was voted off"];
      if (k === "moderator" && who) return ["♪ ", { b: n.title }, " was skipped by ", { b: who }];
      if (k === "rule" && who) return ["♪ ", { b: n.title }, " was blocked by ", { b: who }];
      return ["♪ ", { b: n.title }, " was skipped"];
    }
    if (n.kind === "mine") return ["♪ Your request ", { b: n.title }, " is playing"];
    var parts = ["♪ Now playing ", { b: n.title }];
    if (n.artist) parts.push(" by " + n.artist);
    if (n.by) parts.push(" · requested by ", { b: n.by });
    return parts;
  }
  /**
   * Whether the listener is listening: what the linked radio tab says when there is one
   * (playing, snoozed included), else their own name on the station's listeners list.
   */
  function radioListening(tabState, names, myNick) {
    if (tabState) return tabState.state === "playing" || tabState.snoozed === true;
    return !!(myNick && names && names.has(String(myNick).toLowerCase()));
  }
  // ---- end of DGG Radio: chat

  // ---- DGG Radio: place
  /**
   * The card's place is kept as a fraction of the room the window leaves it (0 at the
   * left or top edge, 1 at the right or bottom), so it stays put through resizes and
   * on screen when the window shrinks.
   */
  function radioFraction(x, y, w, h, W, H) {
    var fx = W > w ? x / (W - w) : 0, fy = H > h ? y / (H - h) : 0;
    return { x: Math.min(1, Math.max(0, fx)), y: Math.min(1, Math.max(0, fy)) };
  }
  /** Where a box [w]×[h] goes in a [W]×[H] window: the kept fraction, else [fallback], always on screen. */
  function radioSpot(pos, w, h, W, H, fallback) {
    var x, y;
    if (pos && typeof pos.x === "number" && typeof pos.y === "number" && isFinite(pos.x) && isFinite(pos.y)) {
      x = Math.min(1, Math.max(0, pos.x)) * Math.max(0, W - w);
      y = Math.min(1, Math.max(0, pos.y)) * Math.max(0, H - h);
    } else { x = fallback.x; y = fallback.y; }
    return { x: Math.round(Math.min(Math.max(0, x), Math.max(0, W - w))), y: Math.round(Math.min(Math.max(0, y), Math.max(0, H - h))) };
  }
  // ---- end of DGG Radio: place

  // The tower button, on bigscreen's bar above chat and in chat's tools: just the tower (the
  // count of listeners is on the card's display).
  var RADIO_BUTTON_CSS =
    "#glorp-radio-btn{display:inline-flex;align-items:center}" +
    "#glorp-radio-btn svg{width:16px;height:16px}#glorp-radio-btn.is-open{color:#70b8ff}" +
    // Asked "Keep my spot?" with the card minimised: the tower lights, no sound.
    "#glorp-radio-btn.is-asking{color:#ffc53d;box-shadow:inset 0 -2px #ffc53d}" +
    "#chat-glorp-radio-btn.is-asking .btn-icon{opacity:1}#chat-glorp-radio-btn.is-asking{box-shadow:inset 0 -2px #ffc53d}" +
    // In chat's tools it's drawn as the site draws its own icons there (white, faded until
    // hovered), its 10×10 grid at twice its size: 20 px, with lines as thick as theirs.
    "#chat-glorp-radio-btn{display:inline-flex;align-items:center;justify-content:center}" +
    "#chat-glorp-radio-btn .btn-icon{width:20px;height:20px;background:url(\"data:image/svg+xml," + encodeURIComponent(DggRadioCard.pixelSvg(DggRadioCard.pixels.tower10).replace('fill="currentColor"', 'fill="#fff"')) +
    "\") center/20px 20px no-repeat;image-rendering:pixelated;opacity:.25}#chat-glorp-radio-btn:hover .btn-icon{opacity:1}" +
    "#chat-glorp-radio-btn,#chat-glorp-radio-btn *{text-decoration:none !important;border-bottom:0}";
  // On the page the card is on: the card over everything, dragged by its grip, its display
  // or its empty space, never its buttons; and the tower on bigscreen's bar. Added after the
  // card's own style, so it places the card.
  var RADIO_PAGE_CSS =
    "#dgr-card{position:fixed;left:-9999px;top:0;z-index:2147483500;width:340px;max-width:calc(100vw - 16px);" +
    "box-shadow:0 2px 8px rgba(0,0,0,.45);touch-action:none;cursor:grab}" +
    "#dgr-card.is-dragging{cursor:grabbing}" +
    "html.glorp-radio-dragging iframe{pointer-events:none}" +
    RADIO_BUTTON_CSS;
  // In chat itself: the listening mark after a name, and the card's lines.
  var RADIO_CHAT_CSS = RADIO_BUTTON_CSS +
    // At the right end of the message's first line; the text wraps under it, not over it.
    ".glorp-radio-mark{float:right;width:12px;height:12px;margin:.25em 0 0 .5em;color:#70b8ff !important}.glorp-radio-mark svg{display:block;width:12px;height:12px}" +
    ".msg-continue:not(.glorp-run-head)>.glorp-radio-mark{display:none}" +
    ".glorp-radio-note b{font-weight:600}";
  // The card's own settings, kept in this browser under these names.
  // nextLine: the room's next track under the display (on unless false); queueTab: the
  // Queue's tab last picked (next, mine, past).
  var RADIO_PREFS = { countSplit: "radioCountSplit", nextLine: "radioNextLine", queueTab: "radioQueueTab" };

  // While the card is on: { ui (DggRadioCard's handle), slug, doc, win, min, chatButton, off }.
  var radio = null;
  var chatMounted = false;
  function radioSlug() {
    var s = state.local.radioStation;
    return typeof s === "string" && /^[a-z0-9][a-z0-9-]{1,31}$/.test(s) ? s : "main";
  }
  // On screen: the tab is shown. The card floats over the page, so a folded chat still shows it.
  function radioVisible() { return document.visibilityState === "visible"; }
  // The top page when it's this site (bigscreen around chat's frame, as the lightbox does it),
  // else chat's own: /embed/chat alone, the popout.
  function radioDoc() {
    try { if (window.top !== window && window.top.document.body && window.top.location.hostname === location.hostname) return window.top.document; } catch (e) { /* another site's page */ }
    return document;
  }
  /**
   * One request to DGG Radio's API, through the manager. These are the only requests in
   * Glorp that send cookies (the listener's DGG Radio session: DggRadioCard.send);
   * every other request Glorp makes is anonymous.
   */
  function radioCall(method, path, body) { return DggRadioCard.send(GM.xmlHttpRequest, method, path, body); }
  /** Each kind of chat line on unless turned off (state.local.radioNoteNow, …Skip, …Mine). */
  function radioNoteOn(kind) { return state.local[{ now: "radioNoteNow", skip: "radioNoteSkip", mine: "radioNoteMine" }[kind]] !== false; }

  /** The card on or off, and on the station picked, as the settings say. */
  function applyRadio() {
    var want = state.local.radio === true && chatMounted;
    if (!want) { if (radio) radioStop(); return; }
    if (radio && radio.slug === radioSlug()) {
      // The next line turned on or off in the settings: drawn again, here or from another frame.
      var nextLine = state.local.radioNextLine !== false;
      if (radio.nextLine !== nextLine) { radio.nextLine = nextLine; radio.ui.redraw(); }
      return;
    }
    // Another station: the card starts over, keeping the radio tab it holds.
    var keep = radio ? radio.ui.handOver() : null;
    if (radio) radioStop();
    radioStart(radioSlug(), keep);
  }
  function radioStart(slug, keep) {
    var doc = radioDoc(), win = doc.defaultView;
    if (!document.getElementById("glorp-radio-chat-style")) {
      var cs = document.createElement("style"); cs.id = "glorp-radio-chat-style"; cs.textContent = RADIO_CHAT_CSS;
      (document.head || document.documentElement).appendChild(cs);
    }
    // Left by a chat frame that reloaded: its listeners are gone with it.
    var oldButton = doc.getElementById("glorp-radio-btn");
    if (oldButton) oldButton.remove();
    radio = { ui: null, slug: slug, doc: doc, win: win, min: state.local.radioMin === true, nextLine: state.local.radioNextLine !== false, streamOn: false, chatButton: null, off: [] };
    var r = radio;
    r.ui = DggRadioCard.start({
      request: radioCall,
      doc: doc, win: win, docs: [document], wins: [window],
      slug: slug, stationName: state.local.radioStationName, keep: keep,
      prefs: {
        get: function (k) { return state.local[RADIO_PREFS[k]]; },
        set: function (k, v) { state.local[RADIO_PREFS[k]] = v; save(); },
      },
      log: function (text) { diag("radio", text); },
      logLines: function () { return diagLog.lines("radio"); },
      logTitle: "Glorp userscript " + installed + ", DGG Radio connection",
      guard: guard,
      visible: radioVisible,
      minimise: radioMinimise,
      grip: true,
      // destiny.gg's CSP lets neither youtube-nocookie.com nor SoundCloud's player in.
      preview: false,
      popupSite: site,
      onStation: function (s, name) {
        state.local.radioStation = s;
        state.local.radioStationName = name;
        save();
        apply();
      },
      onSnapshot: function (before, snap) { if (radio === r) radioSnapshot(before, snap); },
      onListeners: function () { if (radio === r) radioMarkAll(); },
      onChange: function () { if (radio === r) { radioRenderButton(); radioStreamCheck(); } },
      // On bigscreen: the station's stream played beside the main stream (or as it).
      playStream: radioOnBigscreen(doc) ? { text: "Stream", title: "Play the station's stream on bigscreen, beside the main stream", onClick: radioPlayStream } : null,
      onLayout: function () { if (radio === r) radioPlace(); },
    });
    if (!doc.getElementById("glorp-radio-style")) {
      var st = doc.createElement("style"); st.id = "glorp-radio-style"; st.textContent = RADIO_PAGE_CSS;
      (doc.head || doc.documentElement).appendChild(st);
    }
    radioDraggable(r.ui.card);
    radioMountButton();
    // Placed again when chat's message box moves; the chat frame going away takes the card
    // with it (a new one draws its own).
    var RO = win.ResizeObserver;
    if (RO) {
      var sizes = new RO(function () { radioPlace(); });
      [document.getElementById("chat-input-frame"), document.getElementById("chat")].forEach(function (x) { if (x) sizes.observe(x); });
      r.off.push(function () { sizes.disconnect(); });
    }
    radioWatchStream(r);
    var gone = guard("radio pagehide", function () { if (radio === r) radioStop(); });
    window.addEventListener("pagehide", gone);
    r.off.push(function () { window.removeEventListener("pagehide", gone); });
    radioShowCard();
  }
  function radioStop() {
    if (!radio) return;
    radio.ui.stop();
    radio.off.forEach(function (f) { f(); });
    if (radio.chatButton) radio.chatButton.remove();
    radio.doc.documentElement.classList.remove("glorp-radio-dragging");
    radio = null;
    radioMarkAll(); // the marks go with it
  }
  /** What changed in a new snapshot, said in chat while the listener is listening. */
  function radioSnapshot(before, snap) {
    var notes = radioNotices(before, snap, snap.me ? snap.me.id : null, Date.now(), radio.ui.offset());
    if (notes.length && radioListeningNow()) notes.forEach(function (n) { if (radioNoteOn(n.kind)) radioTell(radioNoticeParts(n)); });
  }

  // ---- DGG Radio: the card's place
  /** The card's default spot: chat's bottom right, above its message box (in the top page's terms on bigscreen). */
  function radioDefaultSpot(w, h, W, H) {
    var f = document.getElementById("chat-input-frame");
    var b = f && f.getBoundingClientRect();
    if (!b || !b.width) return { x: W - w - 12, y: H - h - 12 };
    var dx = 0, dy = 0;
    if (radio.doc !== document) { try { var fr = window.frameElement.getBoundingClientRect(); dx = fr.left; dy = fr.top; } catch (e) { /* not reachable */ } }
    return { x: dx + b.right - w - 8, y: dy + b.top - h - 8 };
  }
  /** The card where it was left (state.local.radioPos), on screen; its pickers open towards the middle. */
  function radioPlace() {
    if (!radio || !radio.ui || radio.ui.card.hidden) return;
    var box = radio.ui.card, W = radio.win.innerWidth, H = radio.win.innerHeight;
    var w = box.offsetWidth, h = box.offsetHeight;
    if (!w) return;
    var at = radioSpot(state.local.radioPos, w, h, W, H, radioDefaultSpot(w, h, W, H));
    box.style.left = at.x + "px";
    box.style.top = at.y + "px";
    radio.ui.setBelow(at.y + h / 2 < H / 2);
  }
  /** Dragged with a mouse, a pen or a finger; from the card's grip or empty space, never its controls. */
  function radioDraggable(box) {
    box.addEventListener("dragstart", function (e) { if (!e.target.closest || !e.target.closest("a,input")) e.preventDefault(); });
    box.addEventListener("pointerdown", function (e) {
      if (!radio || (e.pointerType === "mouse" && e.button !== 0)) return;
      if (e.target.closest("button,[role=button],a,input,label,select,textarea,.dgr-pick,.dgr-pop,.dgr-stations")) return;
      var r = radio, start = box.getBoundingClientRect(), sx = e.clientX, sy = e.clientY, id = e.pointerId, moved = false;
      var root = r.doc.documentElement;
      function move(ev) {
        if (ev.pointerId !== id) return;
        if (!moved && Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 5) return;
        if (!moved) { moved = true; box.classList.add("is-dragging"); root.classList.add("glorp-radio-dragging"); }
        var W = r.win.innerWidth, H = r.win.innerHeight;
        box.style.left = Math.round(Math.min(Math.max(0, start.left + ev.clientX - sx), Math.max(0, W - start.width))) + "px";
        box.style.top = Math.round(Math.min(Math.max(0, start.top + ev.clientY - sy), Math.max(0, H - start.height))) + "px";
        ev.preventDefault();
      }
      function end(ev) {
        if (ev.pointerId !== id) return;
        box.removeEventListener("pointermove", move); box.removeEventListener("pointerup", end); box.removeEventListener("pointercancel", end);
        box.classList.remove("is-dragging"); root.classList.remove("glorp-radio-dragging");
        if (!moved || radio !== r) return;
        var b = box.getBoundingClientRect();
        // Kept in this browser, without drawing the panel again.
        state.local.radioPos = radioFraction(b.left, b.top, b.width, b.height, r.win.innerWidth, r.win.innerHeight);
        save();
        radioPlace();
      }
      // No text selection or native drag from here: either would cancel the pointer mid-drag.
      e.preventDefault();
      try { box.setPointerCapture(id); } catch (err) { /* the pointer is already gone */ }
      box.addEventListener("pointermove", move); box.addEventListener("pointerup", end); box.addEventListener("pointercancel", end);
    });
  }
  /** Hides the card (minimise) or shows it; the tower button in chat does both. Kept in this browser. */
  function radioMinimise(on) {
    state.local.radioMin = on;
    save();
    radioShowCard();
    if (!on) try { radio.ui.card.querySelector("button,a").focus({ preventScroll: true }); } catch (e) { /* nothing to focus */ }
  }
  function radioShowCard() {
    radio.min = state.local.radioMin === true;
    radio.ui.card.hidden = radio.min;
    radio.ui.shown();
  }

  // ---- DGG Radio: the button in chat
  /**
   * The tower that opens and closes the card. On bigscreen it sits in the bar above chat
   * (the site's #chat-controls, beside Glorp's overlay button), chat's own top bar there;
   * on chat's own page, which has no top bar, in chat's tools under the message box, by
   * the Glorp button.
   */
  function radioMountButton() {
    var r = radio, bar = r.doc !== document ? r.doc.getElementById("chat-controls") : null, b;
    var toggle = function (e) { e.preventDefault(); e.stopPropagation(); radioMinimise(!r.min); };
    if (bar) {
      b = r.doc.createElement("button");
      b.type = "button"; b.id = "glorp-radio-btn";
      var after = r.doc.getElementById("glorp-overlay") || r.doc.getElementById("popout");
      if (after && after.parentNode === bar) bar.insertBefore(b, after.nextSibling); else bar.appendChild(b);
    } else {
      var tools = document.querySelectorAll("#chat-tools-wrap .chat-tools-group");
      if (!tools.length) return;
      b = el("a", { id: "chat-glorp-radio-btn", "class": "chat-tool-btn", role: "button", tabindex: "0" });
      var glorpBtn = document.getElementById("chat-glorp-btn"), group = tools[tools.length - 1];
      if (glorpBtn && glorpBtn.parentNode === group) group.insertBefore(b, glorpBtn); else group.insertBefore(b, group.firstChild);
      b.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") toggle(e); });
    }
    if (bar) b.innerHTML = DggRadioCard.pixelSvg(DggRadioCard.pixels.tower16); else b.appendChild(el("i", { "class": "btn-icon" }));
    b.addEventListener("click", guard("radio button", toggle));
    r.chatButton = b;
    radioRenderButton();
  }
  function radioRenderButton() {
    var b = radio && radio.ui && radio.chatButton;
    if (!b) return;
    var asking = radio.min && !!radio.ui.stillHere();
    var tip = asking ? "DGG Radio: it's almost your turn. Show the card to keep your spot"
      : (radio.min ? "Show " : "Hide ") + "the DGG Radio card";
    // In bigscreen's bar a title=, as the site's own buttons there; in chat's tools, chat's tooltip.
    if (b.closest("#chat-controls")) b.title = tip; else setTip(b, tip);
    b.setAttribute("aria-label", tip);
    b.setAttribute("aria-pressed", String(!radio.min));
    b.classList.toggle("is-open", !radio.min);
    b.classList.toggle("is-asking", asking);
  }

  // ---- DGG Radio: its stream on bigscreen
  // A station that streams somewhere (the main one to kick/dggjams) says where; the card knows
  // it (radio.ui.stream()). Kept as state.local.radioStream for bigscreen's own page, which plays
  // it with sound beside the main stream (multiRadioLoud). While it plays on bigscreen, as the
  // main stream or beside it, the card hears of it (radio.ui.streamHere: counted with the
  // station, the lamp, a radio tab playing too), and the chat lines count it as listening.
  // Watched from chat's frame: bigscreen's hash, and what changes in its #stream-wrap.
  function radioOnBigscreen(doc) {
    try { return doc !== document && /^\/bigscreen\/?$/.test(doc.location.pathname); } catch (e) { return false; }
  }
  /**
   * Whether the stream [key] ("kick/dggjams") plays with sound on bigscreen's page [doc]: as its
   * main stream (the hash, else the site's player), or a player of Glorp's beside it whose
   * address doesn't mute it.
   */
  function radioStreamOn(doc, key) {
    if (!key || !doc.getElementById("stream-wrap")) return false;
    var m = /^#([a-z-]+)\/(.+)$/i.exec(doc.location.hash), f = doc.querySelector("#embed iframe");
    var main = m ? m[1] + "/" + m[2] : f ? multiKeyOf(f.src) : null;
    if (main && main.toLowerCase() === key) return true;
    return Array.prototype.some.call(doc.querySelectorAll("#stream-wrap>.glorp-tile>iframe"), function (p) {
      var k = multiKeyOf(p.src);
      return !!k && k.toLowerCase() === key && !/[?&](muted=(true|1)|mute=1)(&|$)/.test(p.src);
    });
  }
  /** The station's stream kept for bigscreen's page, and whether it plays there, told to the card. */
  function radioStreamCheck() {
    if (!radio.ui) return; // the card is still starting
    var key = radio.ui.stream();
    if ((radioStreamKey() || null) !== key) { state.local.radioStream = key; save(); }
    var on = radioOnBigscreen(radio.doc) && radioStreamOn(radio.doc, key);
    if (on === radio.streamOn) return;
    radio.streamOn = on;
    diag("radio", "its stream " + (on ? "plays on bigscreen" : "stopped on bigscreen"));
    radio.ui.streamHere(on);
  }
  function radioWatchStream(r) {
    if (!radioOnBigscreen(r.doc)) return;
    var soon = null;
    var later = function () { clearTimeout(soon); soon = setTimeout(guard("radio stream", function () { if (radio === r) radioStreamCheck(); }), 300); };
    r.win.addEventListener("hashchange", later);
    r.off.push(function () { r.win.removeEventListener("hashchange", later); clearTimeout(soon); });
    var wrap = r.doc.getElementById("stream-wrap"), MO = r.win.MutationObserver;
    if (wrap && MO) {
      var mo = new MO(later);
      mo.observe(wrap, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
      r.off.push(function () { mo.disconnect(); });
    }
    later();
  }
  /** The card's Stream button: beside the main stream; as it with none, or in a window too narrow for any beside it. */
  function radioPlayStream(key) {
    var r = radio, top = r.doc.defaultView;
    if (!multiMain()) { top.location.hash = key; return; }
    if (!top.matchMedia(SIDE_BY_SIDE_QUERY).matches) { r.ui.say("This window is too narrow for streams beside the main one; widen it, or pick the station's stream in bigscreen's list."); return; }
    if (multiBeside().length >= MULTI_MAX) { r.ui.say("Already " + MULTI_MAX + " streams beside the main one: close one to add the station's."); return; }
    setMulti(key, true);
  }

  // ---- DGG Radio: who's listening
  /** The tower after a chatter's name while they listen to the same station (a set lookup per line). */
  function radioMark(msg) {
    var user = msg.querySelector(":scope > .user");
    var old = msg.querySelector(":scope > .glorp-radio-mark");
    var l = radio && radio.ui ? radio.ui.listeners() : null;
    var set = l ? l.set : null;
    var nick = (user ? user.textContent || "" : "").trim().toLowerCase();
    if (!user || !set || !set.has(nick)) { if (old) old.remove(); return; }
    var station = radio.ui.stationName();
    var title = l.watching.has(nick)
      ? "Watching the stream of " + station + " (DGG Radio)"
      : "Listening to " + station + " on DGG Radio";
    if (old) { old.title = title; return; }
    var m = el("span", { "class": "glorp-radio-mark", title: title, role: "img", "aria-label": title });
    m.innerHTML = DggRadioCard.pixelSvg(DggRadioCard.pixels.tower);
    // First in the line, floated right, so it sits at the top right of the message.
    msg.insertBefore(m, msg.firstChild);
  }
  /** Every line in chat again, when the list changed (chat keeps a few hundred lines at most). */
  function radioMarkAll() {
    var lines = document.querySelector("#chat-output-frame .chat-lines");
    if (lines) lines.querySelectorAll(":scope > .msg-chat.msg-user").forEach(radioMark);
  }
  /** Whether the listener is listening now: the linked tab's word, else their name on the list. */
  function radioListeningNow() {
    if (radio.streamOn) return true;
    var snap = radio.ui.snap(), l = radio.ui.listeners(), me = snap && snap.me;
    return radioListening(radio.ui.tabState(), l ? l.set : null, me ? me.username : null);
  }
  /** One of the card's lines at chat's bottom, like Glorp's update notice; chat follows it if it follows. */
  function radioTell(parts) {
    var lines = document.querySelector("#chat-output-frame .chat-lines");
    if (!lines) return;
    var text = el("span", { "class": "text" }, parts.map(function (p) { return typeof p === "string" ? p : el("b", { text: p.b }); }));
    lines.appendChild(el("div", { "class": "msg-chat msg-info msg-highlight glorp-radio-note" }, [text]));
    var notes = lines.querySelectorAll(":scope > .glorp-radio-note");
    for (var i = 0; i < notes.length - RADIO_NOTES_KEPT; i++) notes[i].remove();
  }

  function fillRadio(form) {
    var on = state.local.radio === true;
    form.appendChild(checkRow("Show the DGG Radio card", on, keepLocal("radio"),
      { title: "What DGG Radio plays and what's next, with its votes, saving and a Queue (up next, your queue, played before), in a small card you can drag anywhere, and who in chat is listening" }));
    form.appendChild(checkRow("Show what's next under the display", state.local.radioNextLine !== false, keepLocal("radioNextLine"),
      { sub: true, disabled: !on, title: "The room's next track and who asked for it, and your place when you're further back. A click opens the Queue." }));
    form.appendChild(el("p", { "class": "glorp-note", text: "Lines in chat while you listen:" }));
    [["radioNoteNow", "Now playing"], ["radioNoteSkip", "A track was skipped"], ["radioNoteMine", "Your own request is playing"]].forEach(function (n) {
      form.appendChild(checkRow(n[1], state.local[n[0]] !== false, keepLocal(n[0]), { sub: true, disabled: !on }));
    });
    var reset = el("button", { "class": "btn btn-dark", type: "button", text: "Reset the card's position", tip: "Back to chat's bottom right, above the message box, and shown",
      onclick: function () { delete state.local.radioPos; state.local.radioMin = false; save(); if (radio) radioShowCard(); reset.textContent = "Position reset"; } });
    reset.disabled = !on;
    form.appendChild(el("div", { "class": "form-group" }, [reset]));
    form.appendChild(el("p", { "class": "glorp-note", text: "The card floats over the page; drag it by its display or its empty space. The station is picked on the card, beside QUEUE. The radio tower by chat shows or hides it, with how many are listening; a tower after a name in chat means that person is listening to the same station. While the page is on screen the card asks DGG Radio every 15 to 20 seconds whether anything changed. Voting, saving and queueing use your DGG Radio sign-in, made on its site." }));
  }


  // ---- Tooltips
  // chat's own: chat-gui gives its buttons (the tools under the message box, the user menu's
  // actions) tippy.js tooltips from their data-tippy-content, set up once as chat starts:
  // theme "dgg", the round arrow, above the button (below when there's no room), shown at
  // once without a fade, at most 250 px wide, staying on a click. tippy lives inside chat's
  // own code, out of the script manager's reach, and takes no buttons added later, so
  // Glorp draws the same markup itself (data-tippy-root > .tippy-box[data-theme=dgg] >
  // .tippy-content + .tippy-svg-arrow) for anything with data-glorp-tip (el's `tip`, setTip),
  // and chat's stylesheet styles it. bigscreen's page has no tippy styles: there TIP_CSS, the
  // same values, goes in first. Its bar above chat (#chat-controls) and its list of embeds give
  // the site's own buttons plain title= tooltips, and so Glorp's buttons there keep title=;
  // so do Glorp's marks inside chat's lines, as chat's flairs and emotes have them.
  // A tip that's the only text of its element (an icon button) is also its aria-label; any
  // other is its description while shown (aria-describedby, as tippy does).
  // One listener set per page: on mouseover, focus (from the keyboard), and nothing else.
  function tipArrowSvg() {
    return '<svg width="16" height="6" xmlns="http://www.w3.org/2000/svg"><path d="M0 6s1.796-.013 4.67-3.615C5.851.9 6.93.006 8 0c1.07-.006 2.148.887 3.343 2.385C14.233 6.005 16 6 16 6H0z"></path></svg>';
  }
  /** tippy's own rules and chat's "dgg" theme, for a page without chat's stylesheet (bigscreen's). */
  function tipCss() {
    return "#glorp-tip .tippy-box{position:relative;background-color:#333;color:#dedede;border-radius:4px;font-size:14px;line-height:1.4;white-space:normal;outline:0;text-align:center}" +
      "#glorp-tip .tippy-content{position:relative;padding:5px 9px;z-index:1}" +
      "#glorp-tip .tippy-svg-arrow{position:absolute;width:16px;height:16px;fill:#333;text-align:initial}#glorp-tip .tippy-svg-arrow>svg{position:absolute}" +
      "#glorp-tip .tippy-box[data-placement^=top]>.tippy-svg-arrow{bottom:0}#glorp-tip .tippy-box[data-placement^=top]>.tippy-svg-arrow>svg{top:16px;transform:rotate(180deg)}" +
      "#glorp-tip .tippy-box[data-placement^=bottom]>.tippy-svg-arrow{top:0}#glorp-tip .tippy-box[data-placement^=bottom]>.tippy-svg-arrow>svg{bottom:16px}";
  }
  /**
   * Gives [node] the tooltip [text] (empty or null takes it away), and, when it has no text of its
   * own nor a name otherwise (aria-label, or a field with an id, which its label names), the
   * same accessible name.
   */
  function setTip(node, text) {
    text = text == null ? "" : String(text);
    var named = node.hasAttribute("data-glorp-tip-name");
    var labelled = /^(INPUT|SELECT|TEXTAREA)$/.test(node.tagName) && !!node.id;
    if (!text) {
      node.removeAttribute("data-glorp-tip");
      if (named) { node.removeAttribute("aria-label"); node.removeAttribute("data-glorp-tip-name"); }
      return node;
    }
    node.setAttribute("data-glorp-tip", text);
    if (named || (!labelled && !node.hasAttribute("aria-label") && !node.hasAttribute("aria-labelledby") && !node.textContent.trim())) {
      node.setAttribute("aria-label", text);
      node.setAttribute("data-glorp-tip-name", "");
    }
    return node;
  }
  /** Shows the tooltips of elements with data-glorp-tip on [doc], once per page whichever Glorp (chat's frame, bigscreen's page) comes first. */
  function watchTips(doc) {
    var html = doc && doc.documentElement;
    if (!html || html.hasAttribute("data-glorp-tips")) return;
    html.setAttribute("data-glorp-tips", "");
    var win = doc.defaultView, root = null, box = null, content = null, arrow = null;
    var shown = null, reader = null, readerHad = null, watch = null, timer = 0;
    var target = function (n) { return n && n.closest ? n.closest("[data-glorp-tip]") : null; };
    function hide() {
      clearInterval(timer); timer = 0;
      if (watch) { watch.disconnect(); watch = null; }
      if (root) root.remove();
      if (reader) { if (readerHad) reader.setAttribute("aria-describedby", readerHad); else reader.removeAttribute("aria-describedby"); }
      shown = reader = readerHad = null;
    }
    function place() {
      var text = shown && shown.isConnected && shown.getAttribute("data-glorp-tip");
      if (!text) { hide(); return; }
      if (content.textContent !== text) content.textContent = text;
      var r = shown.getBoundingClientRect();
      if (!r.width && !r.height) { hide(); return; }
      var vw = html.clientWidth || win.innerWidth, vh = html.clientHeight || win.innerHeight;
      var w = box.offsetWidth, h = box.offsetHeight, gap = 10;
      var top = r.top - gap - h >= 2 || r.bottom + gap + h > vh - 2;
      var x = Math.max(5, Math.min(r.left + r.width / 2 - w / 2, vw - w - 5));
      box.setAttribute("data-placement", top ? "top" : "bottom");
      root.style.left = Math.round(x) + "px";
      root.style.top = Math.round(top ? r.top - gap - h : r.bottom + gap) + "px";
      arrow.style.left = Math.round(Math.max(3, Math.min(r.left + r.width / 2 - x - 8, w - 19))) + "px";
      root.style.visibility = "visible";
    }
    function show(t, by) {
      if (shown !== t) hide();
      if (!root) {
        root = doc.createElement("div");
        root.id = "glorp-tip"; root.setAttribute("data-tippy-root", "");
        box = doc.createElement("div");
        box.className = "tippy-box";
        ["data-state=visible", "data-animation=fade", "role=tooltip", "data-theme=dgg"].forEach(function (a) { var i = a.indexOf("="); box.setAttribute(a.slice(0, i), a.slice(i + 1)); });
        box.style.maxWidth = "250px"; box.style.transitionDuration = "0ms";
        content = doc.createElement("div");
        content.className = "tippy-content"; content.setAttribute("data-state", "visible"); content.id = "glorp-tip-text";
        arrow = doc.createElement("div");
        arrow.className = "tippy-svg-arrow"; arrow.innerHTML = tipArrowSvg();
        box.appendChild(content); box.appendChild(arrow); root.appendChild(box);
      }
      root.style.cssText = "position:fixed;left:0;top:0;z-index:2147483640;pointer-events:none;visibility:hidden;margin:0";
      (doc.body || html).appendChild(root);
      // Chat's stylesheet styles it; on a page without (bigscreen's), Glorp's copy goes in once.
      if (win.getComputedStyle(box).position !== "relative" && !doc.getElementById("glorp-tip-style")) {
        var st = doc.createElement("style");
        st.id = "glorp-tip-style"; st.textContent = tipCss();
        (doc.head || html).appendChild(st);
      }
      shown = t;
      place();
      if (!shown) return;
      if (by && by !== reader) {
        reader = by; readerHad = by.getAttribute("aria-describedby");
        by.setAttribute("aria-describedby", (readerHad ? readerHad + " " : "") + "glorp-tip-text");
      }
      // Its text changed (the overlay button's, the radio's) or the element moved or went: followed while shown.
      if (!watch && typeof MutationObserver !== "undefined") {
        watch = new MutationObserver(function () { if (shown) place(); });
        watch.observe(t, { attributes: true, attributeFilter: ["data-glorp-tip"] });
      }
      if (!timer) timer = setInterval(function () { if (shown) place(); else hide(); }, 250);
    }
    doc.addEventListener("mouseover", function (e) {
      var t = target(e.target);
      if (t === shown) return;
      if (t) show(t, null); else if (shown && !reader) hide();
    }, true);
    doc.addEventListener("mouseout", function (e) { if (shown && !e.relatedTarget && !reader) hide(); }, true);
    doc.addEventListener("focusin", function (e) {
      var t = target(e.target);
      var keyboard = false;
      try { keyboard = e.target.matches(":focus-visible"); } catch (x) { keyboard = true; }
      if (t && keyboard) show(t, e.target);
    }, true);
    doc.addEventListener("focusout", function () { if (reader) hide(); }, true);
    doc.addEventListener("keydown", function (e) { if (e.key === "Escape" && shown) hide(); }, true);
    doc.addEventListener("scroll", function () { if (shown) hide(); }, true);
    win.addEventListener("blur", hide);
  }

  // ---- The panel ----------------------------------------------------------------------
  var panel = null;
  /** An element: attrs are its attributes, but text (its text), on<event> (a listener) and tip (its tooltip, setTip). */
  function el(tag, attrs, children) {
    var e = document.createElement(tag), tip = null;
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") e.textContent = attrs[k];
      else if (k === "tip") tip = attrs[k];
      else if (k.indexOf("on") === 0) e.addEventListener(k.slice(2), guard(tag + " " + k, attrs[k]));
      else e.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    if (tip) setTip(e, tip);
    return e;
  }

  // Glorp's settings open over the whole page, as the large picture view does: on
  // bigscreen, chat is a frame of the same site, so the panel goes on the top page.
  // Sections on the left (one column in a narrow window), search across all of them.
  var panelDoc = null, panelSearch = null, panelQuery = "", panelBack = null, panelOverflow = "";
  // Its own look, the same on bigscreen's page and chat's (neither stylesheet reaches the other).
  // Every rule !important: a Glorp theme recolours the page with !important rules too.
  function important(css) { return css.replace(/([{;]\s*)([a-z-]+\s*:[^{};!]+?)(\s*)(?=[;}])/g, "$1$2 !important$3"); }
  var SETTINGS_CSS = important(
    "#glorp-settings{position:fixed;inset:0;z-index:2147483500;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.6);" +
      "font:14px/1.45 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#ddd;text-align:left}" +
    "#glorp-settings.active{display:flex}" +
    "#glorp-settings *{box-sizing:border-box}" +
    "#glorp-settings .gs-window{display:flex;flex-direction:column;width:min(980px,calc(100vw - 32px));height:min(760px,calc(100vh - 32px));background:#1c1c1c;border:1px solid #333;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,.4);overflow:hidden}" +
    "#glorp-settings .gs-top{display:flex;align-items:center;gap:12px;padding:10px 14px;border-bottom:1px solid #333;background:#181818}" +
    "#glorp-settings .gs-title{display:flex;align-items:center;gap:8px;font-weight:700;color:#fff}" +
    "#glorp-settings .gs-search{flex:1;max-width:360px;margin:0 0 0 12px;padding:6px 10px;border:1px solid #3a3a3a;border-radius:4px;background:#101010;color:#eee;font:inherit}" +
    "#glorp-settings .gs-search:focus{outline:2px solid #6fae1f;outline-offset:-1px}" +
    "#glorp-settings .gs-close{margin-left:auto;padding:4px 8px;border:0;border-radius:4px;background:none;color:#aaa;font:16px/1 inherit;cursor:pointer}" +
    "#glorp-settings .gs-close:hover{background:#2a2a2a;color:#fff}" +
    "#glorp-settings .gs-body{flex:1;min-height:0;display:grid;grid-template-columns:190px minmax(0,1fr)}" +
    "#glorp-settings .gs-nav{overflow-y:auto;padding:8px 0;border-right:1px solid #333;background:#191919}" +
    "#glorp-settings .gs-nav-item{display:block;width:100%;padding:7px 16px;border:0;background:none;color:#bbb;font:inherit;text-align:left;cursor:pointer}" +
    "#glorp-settings .gs-nav-item:hover{color:#fff;background:#222}" +
    "#glorp-settings .gs-nav-item[aria-current=true]{color:#fff;background:#262626;box-shadow:inset 2px 0 #b7fa44}" +
    "#glorp-settings .gs-content{overflow-y:auto;padding:16px 24px 28px;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.3) transparent}" +
    "#glorp-settings .gs-heading{margin:0 0 10px;font-size:18px;font-weight:700;color:#fff}" +
    "#glorp-settings .gs-back{display:none}" +
    "#glorp-settings .gs-found-head{margin:18px 0 2px;font-size:13px}#glorp-settings .gs-found-head:first-child{margin-top:0}" +
    "#glorp-settings .gs-found-head button{padding:0;border:0;background:none;color:#9a9a9a;font:inherit;font-weight:600;cursor:pointer}#glorp-settings .gs-found-head button:hover{color:#fff;text-decoration:underline}" +
    "#glorp-settings a{color:#8fc9ff}" +
    "#glorp-settings h4,#glorp-settings h5{margin:0;font-size:1em;font-weight:normal}" +
    "#glorp-settings .form-group{display:block;position:relative;margin:12px 0}" +
    "#glorp-settings label{display:inline-block;max-width:100%;margin-bottom:6px;font-weight:normal}" +
    "#glorp-settings .checkbox label{display:flex;align-items:center;gap:8px;margin:0;cursor:pointer}" +
    // Bigscreen's page restyles checkboxes (no native look, placed absolutely): put back here.
    "#glorp-settings input[type=checkbox]{-webkit-appearance:checkbox;appearance:auto;position:static;display:inline-block;opacity:1;visibility:visible;clip:auto;clip-path:none;transform:none;" +
      "margin:0;accent-color:#8fd13a;width:15px;height:15px;min-width:0;flex:none;border:0;background:none}" +
    "#glorp-settings input[type=checkbox]::before,#glorp-settings input[type=checkbox]::after,#glorp-settings .checkbox label::before,#glorp-settings .checkbox label::after{content:none;display:none}" +
    "#glorp-settings input[type=radio]{-webkit-appearance:radio;appearance:auto;position:static;display:inline-block;opacity:1;visibility:visible;margin:0;accent-color:#8fd13a;width:14px;height:14px}" +
    "#glorp-settings input[type=radio]::before,#glorp-settings input[type=radio]::after{content:none;display:none}" +
    "#glorp-settings input[type=range]{-webkit-appearance:auto;appearance:auto;position:static;opacity:1;visibility:visible}" +
    "#glorp-settings input[type=color]{-webkit-appearance:auto;appearance:auto;position:static;opacity:1;visibility:visible}" +
    "#glorp-settings .glorp-sub{margin-left:23px}#glorp-settings .glorp-disabled label{opacity:.45;cursor:default}" +
    "#glorp-settings select,#glorp-settings input.form-control,#glorp-settings textarea{display:block;width:100%;max-width:420px;padding:6px 8px;border:1px solid #3a3a3a;border-radius:4px;background:#101010;color:#eee;font:inherit}" +
    "#glorp-settings select:focus,#glorp-settings input.form-control:focus,#glorp-settings textarea:focus{outline:2px solid #6fae1f;outline-offset:-1px}" +
    "#glorp-settings input[type=range]{width:100%;max-width:420px;accent-color:#8fd13a}" +
    "#glorp-settings .btn{display:inline-block;margin:2px 6px 2px 0;padding:5px 12px;border:1px solid #3a3a3a;border-radius:4px;background:#2a2a2a;color:#eee;font:inherit;line-height:1.4;text-decoration:none;cursor:pointer}" +
    "#glorp-settings .btn:hover{background:#333}#glorp-settings .btn:disabled{opacity:.5;cursor:default}" +
    "#glorp-settings .btn.glorp-secondary{background:transparent;color:#aaa;font-size:.9em;padding:4px 10px}" +
    "#glorp-settings .glorp-note{margin:4px 0 10px;color:#9a9a9a;font-size:13px}#glorp-settings .glorp-note.glorp-under{margin:4px 0 0}" +
    "#glorp-settings .glorp-update-top{padding:8px 10px;border-radius:4px;background:rgba(183,250,68,.1);color:#ddd}" +
    "#glorp-settings .glorp-synced{margin-left:8px;padding:0 4px;border:1px solid #3c4a30;border-radius:3px;color:#9eb38c;font-size:11px;font-weight:normal;white-space:nowrap}" +
    "#glorp-settings .glorp-count{color:#9a9a9a}" +
    "#glorp-settings .gs-warn{padding:8px 10px;border-radius:4px;background:rgba(255,201,77,.1);color:#ffc94d}" +
    "#glorp-settings .gs-stream-rule{display:flex;align-items:center;gap:10px;margin:4px 0}#glorp-settings .gs-stream-key{min-width:12em}#glorp-settings .gs-stream-rule .glorp-note{margin:0}" +
    "#glorp-settings .gs-profile{display:flex;align-items:center;gap:12px;margin:0 0 14px;padding:10px 12px;border:1px solid #333;border-radius:6px;background:#232323}" +
    "#glorp-settings .gs-profile-text{flex:1;min-width:0}#glorp-settings .gs-profile-text label{margin:0;font-weight:600}" +
    "#glorp-settings .gs-profile-text small{display:block;color:#8a8a8a;font-size:12px}" +
    "#glorp-settings .gs-profile select{width:auto;min-width:12em}" +
    "#glorp-settings .gs-color-row{display:flex;align-items:center;gap:10px}#glorp-settings .gs-color-row label{min-width:9em;margin:0}" +
    "#glorp-settings .gs-color-row .glorp-note{margin:0;min-width:7em}" +
    "#glorp-settings .gs-color{width:34px;height:24px;padding:0;border:1px solid #555;border-radius:4px;background:none;cursor:pointer}" +
    "#glorp-settings .form-group.checkbox{display:flex;align-items:center;gap:8px}" +
    "#glorp-settings .gs-mark{position:relative;display:inline-flex;align-items:center;gap:2px;vertical-align:middle}" +
    "#glorp-settings label+.gs-mark{margin-left:-2px}#glorp-settings .form-group:not(.checkbox)>.gs-mark{margin-bottom:6px}" +
    "#glorp-settings .glorp-synced.glorp-device{color:#ffc94d;border-color:#5a4a20}" +
    // destiny.gg's own settings: their mark, group headings, and the ignore list.
    "#glorp-settings .glorp-synced.glorp-site{color:#8fb8e0;border-color:#2c4660}" +
    "#glorp-settings .gs-site-group{margin:18px 0 6px;font-size:13px;font-weight:600;color:#9aa0a6;text-transform:none}" +
    "#glorp-settings .gs-ignore-add{display:flex;gap:8px;margin-top:6px}#glorp-settings .gs-ignore-add input{flex:1;min-width:0}" +
    "#glorp-settings .gs-ignored{margin-top:8px}#glorp-settings .gs-ignored-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:3px 0}" +
    "#glorp-settings .gs-dots{width:22px;height:20px;padding:0;border:0;border-radius:4px;background:none;color:#888;font:16px/1 inherit;cursor:pointer}" +
    "#glorp-settings .gs-dots:hover,#glorp-settings .gs-dots[aria-expanded=true]{background:#2f2f2f;color:#eee}" +
    "#glorp-settings .gs-menu{position:absolute;left:0;top:24px;z-index:3;width:240px;padding:4px 0;border:1px solid #3a3a3a;border-radius:6px;background:#252525;box-shadow:0 2px 8px rgba(0,0,0,.4)}" +
    "#glorp-settings .gs-menu[hidden]{display:none}" +
    "#glorp-settings .gs-menu-item{display:block;width:100%;padding:6px 12px;border:0;background:none;color:#ddd;font:inherit;text-align:left;cursor:pointer}" +
    "#glorp-settings .gs-menu-item:hover{background:#2f2f2f}" +
    "#glorp-settings .gs-menu-item[aria-checked=true]::before{content:'\\2713  ';color:#b7fa44}" +
    "#glorp-settings .gs-menu-note{padding:0 12px 4px;color:#8a8a8a;font-size:12px}" +
    "#glorp-settings .glorp-fold{margin-top:14px;border-top:1px solid #2a2a2a}" +
    "#glorp-settings .glorp-fold-head{display:flex;align-items:center;gap:8px;width:100%;margin:0;padding:10px 0 4px;border:0;background:none;color:#ccc;font:inherit;font-weight:600;text-align:left;cursor:pointer}" +
    "#glorp-settings .glorp-fold-head:hover{color:#fff}#glorp-settings .glorp-fold-head:focus-visible{outline:1px solid currentColor}" +
    "#glorp-settings .glorp-chevron{flex:none;width:6px;height:6px;margin:0 2px;border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:rotate(-45deg);transition:transform .15s}" +
    "#glorp-settings [aria-expanded=true] .glorp-chevron{transform:rotate(45deg)}" +
    "#glorp-settings .glorp-flair-row{margin:4px 0 4px 8px}" +
    "#glorp-settings .glorp-flair-row .flair{display:inline-block;flex:none;width:16px;height:16px;background:center/contain no-repeat}" +
    "#glorp-settings .glorp-status{margin:8px 0}" +
    "#glorp-settings pre.glorp-diag{max-height:16em;overflow:auto;margin:0 0 8px;padding:6px 8px;border:1px solid #333;border-radius:4px;background:#111;color:inherit;font:12px/1.35 ui-monospace,monospace;white-space:pre-wrap;word-break:break-word}" +
    "#glorp-settings #glorp-report textarea{max-width:none;min-height:5em;resize:vertical}" +
    "#glorp-settings .glorp-up-explain{margin:10px 0 14px;padding:10px 12px;border:1px solid rgba(183,250,68,.35);border-left:3px solid #b7fa44;border-radius:4px;background:rgba(183,250,68,.06)}" +
    "#glorp-settings .glorp-up-setup{margin:0 0 6px;font-weight:600;color:#e6e6e6}#glorp-settings .glorp-up-explain .glorp-up-choose{margin:8px 0}" +
    "#glorp-settings .glorp-cc-code{margin:.2em 0;font:600 2em/1.3 ui-monospace,Consolas,monospace;letter-spacing:.08em;user-select:all}" +
    "#glorp-recent .glorp-recent-row{display:flex;gap:10px;align-items:flex-start;margin:10px 0}" +
    "#glorp-recent .glorp-recent-thumb{flex:0 0 48px;width:48px;height:48px;object-fit:cover;border-radius:4px;background:rgba(127,127,127,.2)}" +
    "#glorp-recent .glorp-recent-main{min-width:0;flex:1}#glorp-recent .glorp-recent-main .glorp-note{margin:0}" +
    "#glorp-recent .glorp-recent-link{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;user-select:all}" +
    "#glorp-recent .glorp-recent-deleted .glorp-recent-link{opacity:.6;text-decoration:line-through}" +
    "#glorp-recent .glorp-recent-actions{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:4px}" +
    "#glorp-recent .glorp-recent-problem{color:#f0a35e}" +
    "#glorp-settings .glorp-hosts{margin:6px 0 4px}#glorp-settings .glorp-host{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 8px;margin:0 0 8px;cursor:pointer}" +
    "#glorp-settings .glorp-host input{margin:0;flex:none}#glorp-settings .glorp-host-off{cursor:default}#glorp-settings .glorp-host-off .glorp-host-name{opacity:.55}" +
    "#glorp-settings .glorp-host .glorp-tags{flex:1 1 auto;min-width:0}#glorp-settings .glorp-host .glorp-note{flex-basis:100%;margin:0 0 0 23px}" +
    "#glorp-settings .glorp-tag{display:inline-block;margin:2px 4px 0 0;padding:0 6px;border:1px solid #3a3a3a;border-radius:3px;color:#aaa;font-size:12px;white-space:nowrap}" +
    "#glorp-settings .glorp-up-choose{display:flex;flex-wrap:wrap;gap:4px}#glorp-settings .glorp-up-choice .glorp-note{margin:2px 0 8px}" +
    "#glorp-settings .gs-sites{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0}" +
    "#glorp-settings .gs-site{display:inline-flex;align-items:center;gap:2px;padding:1px 2px 1px 8px;border:1px solid #3a3a3a;border-radius:4px;background:#232323}" +
    "#glorp-settings .gs-site-x{width:22px;height:22px;padding:0;border:0;border-radius:3px;background:none;color:#999;font:16px/1 inherit;cursor:pointer}" +
    "#glorp-settings .gs-site-x:hover,#glorp-settings .gs-site-x:focus-visible{background:#333;color:#eee}" +
    "#glorp-settings .glorp-host-about{color:#9a9a9a}" +
    "#glorp-settings .glorp-account-row{display:flex;flex-wrap:wrap;gap:4px}#glorp-settings .glorp-account-row .form-control{flex:1 1 12em;min-width:0;width:auto}" +
    "#glorp-recent .btn{padding:2px 8px;font-size:.9em}" +
    // A narrow window (chat's popout, a phone): the sections as a list, one opened in its place.
    "@media (max-width:640px){" +
      "#glorp-settings .gs-window{width:100vw;height:100vh;border:0;border-radius:0}" +
      "#glorp-settings .gs-top{flex-wrap:wrap}#glorp-settings .gs-search{order:3;flex-basis:100%;max-width:none;margin:0}" +
      "#glorp-settings .gs-body{grid-template-columns:minmax(0,1fr)}" +
      "#glorp-settings .gs-nav{border-right:0;background:none}#glorp-settings .gs-nav-item{padding:12px 16px;border-bottom:1px solid #262626}" +
      "#glorp-settings .gs-nav-item[aria-current=true]{box-shadow:none;background:none}" +
      "#glorp-settings:not(.gs-in-section):not(.gs-searching) .gs-content{display:none}" +
      "#glorp-settings:is(.gs-in-section,.gs-searching) .gs-nav{display:none}" +
      "#glorp-settings .gs-content{padding:12px 16px 24px}" +
      "#glorp-settings .gs-back{display:block;margin:0 0 8px;padding:4px 0;border:0;background:none;color:#8fc9ff;font:inherit;cursor:pointer}" +
      "#glorp-settings.gs-searching .gs-back{display:none}" +
    "}") +
    "#glorp-settings .gs-logo{width:20px !important;height:20px !important;background:url(" + ICON + ") center/contain no-repeat !important}";
  function panelHost() {
    try { if (window.top !== window && window.top.document.body && window.top.location.hostname === location.hostname) return window.top.document; } catch (e) { /* another site's page */ }
    return document;
  }
  function buildPanel() {
    panelDoc = panelHost();
    if (!panelDoc.getElementById("glorp-settings-style")) {
      var st = panelDoc.createElement("style");
      st.id = "glorp-settings-style";
      st.textContent = SETTINGS_CSS;
      panelDoc.head.appendChild(st);
    }
    panelSearch = el("input", { type: "search", "class": "gs-search", id: "glorp-settings-search", placeholder: "Search settings", "aria-label": "Search settings",
      autocomplete: "off", spellcheck: "false", oninput: function () { panelQuery = panelSearch.value.trim(); renderSettings(); } });
    panel = el("div", { id: "glorp-settings", role: "dialog", "aria-modal": "true", "aria-label": "Glorp settings" }, [
      el("div", { "class": "gs-window" }, [
        el("div", { "class": "gs-top" }, [
          el("div", { "class": "gs-title" }, [el("span", { "class": "gs-logo", "aria-hidden": "true" }), "Glorp"]),
          panelSearch,
          el("button", { type: "button", "class": "gs-close", tip: "Close (Esc)", "aria-label": "Close", text: "\u2715", onclick: function () { showSettings(false); } }),
        ]),
        el("div", { "class": "gs-body" }, [el("nav", { "class": "gs-nav", "aria-label": "Sections" }), el("div", { "class": "gs-content", id: "glorp-settings-form" })]),
      ]),
    ]);
    // A click on the dimmed page around the window closes it.
    panel.addEventListener("mousedown", function (e) { panel._downOut = e.target === panel; });
    panel.addEventListener("pointerdown", function () { panelPressed = true; }, true);
    var released = function () { panelPressed = false; };
    panelDoc.addEventListener("pointerup", released, true);
    panelDoc.addEventListener("pointercancel", released, true);
    panel.addEventListener("click", function (e) {
      if (!e.target.closest(".gs-mark")) closeMarkMenus();
      if (e.target === panel && panel._downOut) showSettings(false);
    });
    panelDoc.body.appendChild(panel);
    var onKey = function (e) {
      if (!panel.classList.contains("active") || e.key !== "Escape") return;
      e.preventDefault(); e.stopPropagation();
      // A search is cleared first, then the panel closes.
      if (panelQuery) { panelSearch.value = ""; panelQuery = ""; renderSettings(); panelSearch.focus(); }
      else showSettings(false);
    };
    panelDoc.addEventListener("keydown", onKey, true);
    if (panelDoc !== document) document.addEventListener("keydown", onKey, true);
  }

  function shadeText(v) { return v <= 0.01 ? "clear" : Math.round(v * 100) + "% dark"; }

  // The panel's sections, in order. Each folds; all start folded, and which are
  // open is kept in this browser only (state.local.sections), never synced.
  var SECTIONS = [["look", "Appearance"], ["chat", "Chat"], ["hiding", "Hiding"], ["pictures", "Pictures and posts"], ["stream", "Bigscreen's stream"], ["overlay", "Chat over the stream"],
    ["radio", "DGG Radio"], ["upload", "Uploads"], ["site", "destiny.gg chat"], ["sync", "Sync"], ["about", "About"], ["credits", "Credits"]];
  // Words that find a whole section, besides what its settings say.
  var SECTION_WORDS = {
    look: "theme colours colors dark light icons",
    chat: "mention sticky titles warnings nuke mutelink alert sound chime volume buttons movie votes poll rating dinkdonk pin",
    hiding: "hide hidden phrases words flairs filter",
    pictures: "images imgur uk blocked unblock duckduckgo proxy video youtube reddit x twitter nsfw nsfl preview lightbox",
    stream: "bigscreen kick youtube destiny platform delay embed host autohost auto open several multi alongside grid streams sound angelthump player catch up live rewind quality server edge kickstiny",
    overlay: "cinema bigscreen overlay shade glow blur float floating move alt passthrough",
    radio: "music dgg radio song",
    upload: "paste drop audio sound music text rentry img.fish imgfish put.icu nuuls catbox litterbox controlc upload host where time expire expiry delete deleted undo progress size limit",
    site: "destiny.gg site chat settings cog ignore ignored timestamps",
    sync: "account app devices destiny.gg",
    about: "update version report problem log diagnostics bug runs names",
    credits: "credits thanks sources licence license open source",
  };
  function panelSection() {
    var id = state.local.settingsSection;
    return SECTIONS.some(function (x) { return x[0] === id; }) ? id : "look";
  }
  function sectionOpen(id) { return !!(state.local.sections && state.local.sections[id]); }
  function keepSection(id, open) {
    var next = Object.assign({}, state.local.sections);
    if (open) next[id] = true; else delete next[id];
    state.local.sections = next;
    save();
  }
  /**
   * A heading button that folds what's under it: h4 for a section, h5 for a group
   * inside one. title: text, or a list of text and elements; onOpen: run each time it opens.
   */
  function foldable(id, title, level, fill, onOpen) {
    var body = el("div", { "class": "glorp-fold-body", id: "glorp-fold-" + id });
    var open = sectionOpen(id);
    body.hidden = !open;
    var head = el("button", { type: "button", "class": "glorp-fold-head", "aria-expanded": String(open), "aria-controls": body.id, onclick: function () {
      var now = head.getAttribute("aria-expanded") !== "true";
      head.setAttribute("aria-expanded", String(now));
      body.hidden = !now;
      keepSection(id, now);
      if (now && onOpen) onOpen();
    } }, [el("span", { "class": "glorp-chevron", "aria-hidden": "true" }), el("span", {}, [].concat(title))]);
    fill(body);
    return el("section", { "class": "glorp-fold glorp-fold-" + level, "data-section": id }, [el(level, {}, [head]), body]);
  }
  /** The mark on a setting that syncs (see the Sync section and its keys). */
  function syncedMark() {
    return el("span", { "class": "glorp-synced", text: "synced", tip: "Kept the same in the Glorp app and your other browsers, once Sync is on" });
  }
  /**
   * The mark on a setting that follows the account, with its menu: "Only on this device"
   * keeps the setting here (state.local.deviceOnly), starting from [current].
   */
  function syncMark(key, current) {
    var here = deviceOnly(key);
    var mark = el("span", { "class": here ? "glorp-synced glorp-device" : "glorp-synced", text: here ? "this device" : "synced",
      tip: here ? "Only on this device: your other devices and the app keep the account's choice" : "Kept the same in the Glorp app and your other browsers, once Sync is on" });
    var menu = el("div", { "class": "gs-menu", role: "menu", hidden: "" }, [
      el("button", { type: "button", "class": "gs-menu-item", role: "menuitemcheckbox", "aria-checked": String(here), text: "Only on this device",
        onclick: function (e) { e.preventDefault(); e.stopPropagation(); keepOnDevice(key, !here, current); } }),
      el("div", { "class": "gs-menu-note", text: here ? "Turn it off to use your account's setting here again." : "Your other devices and the app keep their own." }),
    ]);
    var dots = el("button", { type: "button", "class": "gs-dots", tip: "More", "aria-label": "More", "aria-haspopup": "menu", text: "⋯", onclick: function (e) {
      e.preventDefault(); e.stopPropagation();
      var show = menu.hidden;
      closeMarkMenus();
      menu.hidden = !show;
    } });
    return el("span", { "class": "gs-mark" }, [mark, dots, menu]);
  }
  function closeMarkMenus() { if (panel) panel.querySelectorAll(".gs-menu").forEach(function (m) { m.hidden = true; }); }
  /** A checkbox row. o: title, key (follows the account: its mark and menu), sub (indented under the one before), disabled. */
  function checkRow(label, on, change, o) {
    o = o || {};
    var box = el("input", { type: "checkbox", onchange: function () { change(box.checked); } });
    box.checked = on;
    box.disabled = !!o.disabled;
    return el("div", { "class": "form-group checkbox" + (o.sub ? " glorp-sub" : "") + (o.disabled ? " glorp-disabled" : "") }, [
      el("label", o.title ? { tip: o.title } : {}, [box, " " + label]), o.key ? syncMark(o.key, on) : null,
    ]);
  }
  function keepLocal(key) { return function (v) { state.local[key] = v; save(); apply(); }; }

  function fillLook(form) {
    // The profile this browser uses, and the ones there are.
    var list = profiles(), id = profileId();
    var pick = el("select", { "class": "form-control gs-profile-pick", id: "glorp-profile", onchange: function () {
      var v = pick.value;
      pick.value = id;
      if (v === "+new") addProfile();
      else if (v === "+rename") renameProfile();
      else if (v === "+delete") deleteProfile();
      else { state.local.profile = v; save(); apply(); }
    } });
    list.forEach(function (p) { var o = el("option", { value: p.id, text: p.name }); if (p.id === id) o.selected = true; pick.appendChild(o); });
    var more = el("optgroup", { label: list.length + " of " + PROFILE_MAX + " profiles" });
    if (list.length < PROFILE_MAX) more.appendChild(el("option", { value: "+new", text: "New profile\u2026" }));
    more.appendChild(el("option", { value: "+rename", text: "Rename \u201c" + currentProfile().name + "\u201d\u2026" }));
    if (list.length > 1) more.appendChild(el("option", { value: "+delete", text: "Delete \u201c" + currentProfile().name + "\u201d\u2026" }));
    pick.appendChild(more);
    form.appendChild(el("div", { "class": "gs-profile" }, [
      el("div", { "class": "gs-profile-text" }, [el("label", { "for": "glorp-profile", text: "Look profile" }),
        el("small", { text: "The theme and colours below belong to it. This browser uses it; the app starts on \u201cPhone and tablet\u201d." })]),
      pick,
    ]));
    var select = el("select", { "class": "form-control", id: "glorp-theme", onchange: function () { lookSet("theme", select.value); } });
    var shown = lookGet("theme", "");
    THEME_LABELS.forEach(function (o) { var opt = el("option", { value: o[0], text: o[1] }); if (o[0] === shown) opt.selected = true; select.appendChild(opt); });
    form.appendChild(el("div", { "class": "form-group" }, [el("label", { "for": "glorp-theme" }, ["Theme"]), select]));
    [["mentionColor", "Mentions of you", "The background of lines that mention you or your highlight words", "#2c4a63"],
      ["greentextColor", "Greentext", "Lines that start with >", "#6ca528"]].forEach(function (c) {
      var now = lookGet(c[0], "");
      var input = el("input", { type: "color", "class": "gs-color", id: "glorp-" + c[0], value: HEX.test(now) ? now : c[3], tip: c[2],
        onchange: function () { lookSet(c[0], input.value.toLowerCase()); } });
      var reset = el("button", { type: "button", "class": "btn glorp-secondary", text: "Theme's own", onclick: function () { lookSet(c[0], ""); } });
      reset.disabled = !HEX.test(now);
      form.appendChild(el("div", { "class": "form-group gs-color-row" }, [el("label", { "for": "glorp-" + c[0], tip: c[2], text: c[1] }), input,
        el("span", { "class": "glorp-note", text: HEX.test(now) ? now : "the theme's own" }), reset]));
    });
    form.appendChild(el("p", { "class": "glorp-note", text: "Profiles follow your account once you sync, so a profile changed here changes on every device using it. \"Leave the site as it is\" keeps destiny.gg's own look." }));
    form.appendChild(el("div", { "class": "form-group" }, [
      el("a", { href: "#", id: "glorp-open-names", text: "Name icons\u2026", onclick: function (e) { e.preventDefault(); showSettings(false); openNames(); } }), syncMark("nameIcons", get("nameIcons", {})),
    ]));
  }
  function fillChat(form) {
    form.appendChild(checkRow("Pin movie-night votes at the top of chat", votesPinned(), function (v) { state.local.pinVotes = v; save(); if (!v) dropVote(); apply(); },
      { title: "dinkdonk.mov's polls and ratings, with their options and votes as they come in, while they're open (a few minutes). Vote opens dinkdonk.mov" }));
    var place = el("select", { "class": "form-control", id: "glorp-finder-place", onchange: function () {
      state.local.finderPlace = place.value;
      if (place.value !== "chat") state.local.finderBig = place.value;
      save(); homeFinder(); showStage();
    } });
    [["side", "Floating over the stream, starting beside chat"], ["centre", "Bigger, in the middle of the page"], ["chat", "In chat, as chat's own menus"]].forEach(function (o) {
      var opt = el("option", { value: o[0], text: o[1] }); if (finderPlace() === o[0]) opt.selected = true; place.appendChild(opt);
    });
    form.appendChild(el("div", { "class": "form-group" }, [el("label", { "for": "glorp-finder-place", text: "Mentions, Log search, Conversation and Links" }), place,
      el("p", { "class": "glorp-note", text: "On bigscreen while chat is beside the stream; under it, or with a player in fullscreen, they open in chat. Floating: drag its bar to move it, its edges or corners to size it, double-click its bar to put it back beside chat. This browser only." })]));
    if (state.local.finderBox) form.appendChild(el("div", { "class": "form-group" }, [el("button", { type: "button", "class": "btn glorp-secondary", text: "Put the floating window back beside chat", onclick: function () {
      delete state.local.finderBox; save(); showStage(); apply();
    } })]));
    form.appendChild(checkRow("Keep my latest mention in view", get("stickyMentions", true) !== false, function (v) { set("stickyMentions", v); },
      { key: "stickyMentions", title: "Your newest mention stays at the top of chat after it scrolls past, until you close it" }));
    // The app's link titles, synced as linkTitles.
    form.appendChild(checkRow("Links show their title", titlesOn(), function (v) { set("linkTitles", v); },
      { key: "linkTitles", title: "Links in chat read as their title: YouTube, Reddit posts, X posts, SoundCloud, Spotify, Vimeo, TikTok, Rumble and Kick VODs. " +
        "Off unless you turn it on: turning it on asks those sites (api.fxtwitter.com for X) for the titles of links other people post, so they see your IP address. The link still opens the same page (YouTube's the plain watch page, at the same time), and copying it copies the link" }));
    // The app's "Warn about nukes and mutelinks", kept on the phone; here in this browser.
    form.appendChild(checkRow("Warn about nukes and mutelinks", warningsOn(), function (v) { set("warnings", v); },
      { key: "warnings", title: "Before a message would get you muted or banned, the first Enter only asks. Glorp reads them from the chat bot's answers in chat, every 30 seconds while chat is open. Banned phrases can't be warned about: destiny.gg's chat tells only moderators about them" }));
    form.appendChild(checkRow("Rainbow names play twice, then hold", get("rainbowOnce", false) === true, function (v) { set("rainbowOnce", v); },
      { key: "rainbowOnce", title: "Tier 5's rainbow names never stop on the site, and while one moves anywhere in chat the browser redraws all of chat many times a second. " +
        "This lets each play twice and stop, which keeps chat lighter on slower computers, most of all scrolled up in busy chat" }));
    form.appendChild(checkRow("Names in an emote combo", comboNamesOn(), function (v) { set("comboNames", v); },
      { key: "comboNames", title: "Hover a combo's emote or its count to see who's in it" }));
    form.appendChild(checkRow("Sound when someone mentions you", soundOn(), function (v) { set("mentionSound", v); if (v) chime(soundVolume()); },
      { key: "mentionSound", title: "A short chime for new lines that mention you or one of chat's own highlight words. Browsers play sound only after you've clicked the page once." }));
    var volLabel = el("label", { "for": "glorp-sound-volume", text: "Volume: " + soundVolume() + "%" });
    var vol = el("input", { type: "range", id: "glorp-sound-volume", min: "5", max: "100", step: "5", value: String(soundVolume()),
      oninput: function () { volLabel.textContent = "Volume: " + vol.value + "%"; },
      onchange: function () { set("mentionSoundVolume", Number(vol.value)); chime(Number(vol.value)); } });
    if (!soundOn()) vol.disabled = true;
    form.appendChild(el("div", { "class": "form-group glorp-sub" + (soundOn() ? "" : " glorp-disabled") }, [volLabel, syncMark("mentionSoundVolume", soundVolume()), vol]));
    // Glorp's buttons around chat, and the site's settings cog, each can be hidden (Glorp's settings button can't).
    var hidden = toolHidden();
    form.appendChild(el("div", { "class": "form-group" }, [el("label", { text: "Buttons" }), syncMark("toolButtons", hidden)]));
    TOOL_BUTTONS.forEach(function (b) {
      form.appendChild(checkRow(b[1], hidden.indexOf(b[0]) < 0, function (v) {
        var next = toolHidden().filter(function (x) { return x !== b[0]; });
        if (!v) next.push(b[0]);
        set("toolButtons", next);
      }, { sub: true, title: b[2] }));
    });
    form.appendChild(wordsRow("glorp-alert-words", "alertWords", "My alert words",
      "Words to be warned about before sending: the first Enter only asks. Chat's own Custom Highlights are for other people's messages."));
  }
  /** A synced list of words, typed between commas as in the app; kept when it changes (Enter, or leaving the box). */
  function wordsRow(id, key, label, note) {
    var input = el("input", { type: "text", "class": "form-control", id: id, placeholder: "None. Between commas", autocomplete: "off", spellcheck: "false",
      onchange: function () {
        var next = splitWords(input.value);
        if (canon(next) !== canon(wordList(key))) set(key, next);
        else input.value = next.join(", ");
      } });
    input.value = wordList(key).join(", ");
    return el("div", { "class": "form-group" }, [
      el("label", { "for": id }, [label]), syncMark(key, wordList(key)), input,
      note ? el("p", { "class": "glorp-note glorp-under", text: note }) : null,
    ]);
  }
  // ---- destiny.gg's own chat settings, inside Glorp's panel
  // Built from the site's own settings menu (#chat-settings-form) each time: its
  // groups, labels, controls and choices, so a setting the site adds shows up by
  // itself. A change sets the site's own control and fires its change event, so
  // chat-gui saves it exactly as from its menu (this browser, and the account a
  // second later when signed in); nothing goes through Glorp's sync. Values come
  // from the site's chat.settings, or its defaults while nothing is stored, or
  // what was just set here until the site has saved it. The ignore list and the
  // timestamp format, which the site's menu doesn't have, go through its own
  // commands (/ignore, /unignore, /timestampformat).
  var SITE_DEFAULTS = { showtime: false, showentireurl: false, hideflairicons: false, timestampformat: "HH:mm", notificationwhisper: false,
    notificationhighlight: false, highlight: true, customhighlight: [], showremoved: 0, showhispersinchat: false, ignorenicks: [], focusmentioned: false,
    notificationtimeout: true, ignorementions: false, autocompletehelper: true, taggedvisibility: false, hidensfw: false, hidensfl: false,
    fontscale: "auto", censorbadwords: false, disableanimations: false, previewallimages: false, collapsepolls: false };
  // A line under the few that need one.
  var SITE_HELP = {
    fontscale: "The size of chat's text on this site.",
    ignorementions: "Also hides other people's messages that mention someone you ignore.",
    showremoved: "What happens to a message whose sender was just banned or muted: removed, shown as <censored>, or left as it was.",
    previewallimages: "Glorp's pictures under messages follow this too: on, pictures from any site show, not only the known hosts.",
    customhighlight: "Words or names that highlight a message when they're in it. Between commas.",
  };
  // Other words people search for them by.
  var SITE_WORDS = {
    fontscale: "text size zoom font", hideflairicons: "badges icons flairs", showtime: "timestamps clock time",
    ignorementions: "ignore ignored", showentireurl: "links addresses url", previewallimages: "pictures images preview",
    hidensfw: "nsfw spoilers", hidensfl: "nsfl gore", censorbadwords: "swearing profanity curse words", showremoved: "banned removed censored",
    collapsepolls: "polls votes", disableanimations: "emotes moving animated gifs motion", notificationtimeout: "notifications popups",
    notificationwhisper: "whispers notifications", showhispersinchat: "whispers inline", notificationhighlight: "mentions highlights notifications",
    highlight: "mentions highlights", focusmentioned: "focus click name", taggedvisibility: "tags tagged", customhighlight: "highlight words names",
    autocompletehelper: "tab complete suggestions",
  };
  var siteJustSet = {};
  function siteValue(name) {
    if (Object.prototype.hasOwnProperty.call(siteJustSet, name)) return siteJustSet[name];
    var v = chatSetting(name);
    return v === undefined ? SITE_DEFAULTS[name] : v;
  }
  function siteForm() { return document.getElementById("chat-settings-form"); }
  /** Sets the site's own control for [name] to [value] and lets chat-gui save it, as its menu does. */
  function siteSet(name, value) {
    var form = siteForm();
    var input = form && form.querySelector('[name="' + name + '"]');
    if (!input) return;
    siteJustSet[name] = value;
    if (input.type === "checkbox") {
      input.checked = input.hasAttribute("data-opposite") ? !value : !!value;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    } else if (input.tagName === "SELECT") {
      input.value = String(value);
      input.dispatchEvent(new Event("change", { bubbles: true }));
    } else if (input.tagName === "TEXTAREA") {
      // chat-gui saves Custom Highlights when its box loses focus (jQuery's blur is the native focusout).
      input.value = value.join(", ");
      input.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    }
    diag("site", "set " + name);
  }
  function siteMark() {
    return el("span", { "class": "glorp-synced glorp-site", text: "destiny.gg",
      tip: "destiny.gg's own setting, as in its settings menu: saved by the site, to your destiny.gg account when you're signed in" });
  }
  function siteWords(name) { return SITE_WORDS[name] ? el("span", { "class": "gs-words", hidden: "", text: SITE_WORDS[name] }) : null; }
  function fillSite(form) {
    var menu = siteForm();
    form.appendChild(el("p", { "class": "glorp-note", text: "destiny.gg's own chat settings, the same as in its settings menu (the cog under chat). The site saves them, to your destiny.gg account when you're signed in, not Glorp's sync." }));
    if (!menu) { form.appendChild(el("p", { "class": "glorp-note", text: "Chat's settings menu isn't on this page." })); return; }
    // Labels the menu uses more than once (Whispers' and Highlights' "Notification") take the site's longer title.
    var group = "", count = {};
    Array.prototype.forEach.call(menu.querySelectorAll("label"), function (l) { var t = l.textContent.trim().replace(/\s+/g, " "); count[t] = (count[t] || 0) + 1; });
    Array.prototype.forEach.call(menu.children, function (node) {
      if (node.tagName === "H4") { group = node.textContent.trim(); form.appendChild(el("h5", { "class": "gs-site-group", text: group })); return; }
      var input = node.querySelector("input[name], select[name], textarea[name]");
      if (!input) return;
      var name = input.getAttribute("name");
      var label = node.querySelector("label");
      var title = (label && label.title) || "";
      var text = label ? label.textContent.trim().replace(/\s+/g, " ") : name;
      if (count[text] > 1 && title) text = title.charAt(0).toUpperCase() + title.slice(1);
      var row;
      if (input.type === "checkbox") {
        var opposite = input.hasAttribute("data-opposite");
        row = checkRow(text, opposite ? !siteValue(name) : !!siteValue(name), function (v) { siteSet(name, opposite ? !v : v); }, { title: title });
      } else if (input.tagName === "SELECT") {
        var pick = el("select", { "class": "form-control", id: "glorp-site-" + name, onchange: function () { siteSet(name, pick.value); } });
        Array.prototype.forEach.call(input.options, function (o) {
          var opt = el("option", { value: o.value, text: o.textContent.trim() });
          if (String(siteValue(name)) === o.value) opt.selected = true;
          pick.appendChild(opt);
        });
        row = el("div", { "class": "form-group" }, [el("label", title ? { "for": pick.id, tip: title } : { "for": pick.id }, [text]), pick]);
      } else {
        var words = el("input", { type: "text", "class": "form-control", id: "glorp-site-" + name, placeholder: "None. Between commas", autocomplete: "off", spellcheck: "false",
          onchange: function () { siteSet(name, splitWords(words.value)); } });
        var now = siteValue(name);
        words.value = Array.isArray(now) ? now.join(", ") : "";
        row = el("div", { "class": "form-group" }, [el("label", title ? { "for": words.id, tip: title } : { "for": words.id }, [text]), words]);
      }
      row.appendChild(siteMark());
      var extra = siteWords(name);
      if (extra) row.appendChild(extra);
      if (SITE_HELP[name]) row.appendChild(el("p", { "class": "glorp-note glorp-under", text: SITE_HELP[name] }));
      form.appendChild(row);
    });
    // What the site sets only by command: the time's format, and who you ignore.
    form.appendChild(el("h5", { "class": "gs-site-group", text: "More from the site" }));
    var format = el("input", { type: "text", "class": "form-control", id: "glorp-site-timestampformat", autocomplete: "off", spellcheck: "false",
      placeholder: "HH:mm", onchange: function () {
        var v = format.value.trim();
        if (!v) return;
        siteJustSet.timestampformat = v;
        chatCommand("/timestampformat " + v);
      } });
    format.value = String(siteValue("timestampformat") || "HH:mm");
    form.appendChild(el("div", { "class": "form-group" }, [el("label", { "for": format.id }, ["Time format"]), siteMark(),
      el("span", { "class": "gs-words", hidden: "", text: "timestamps clock format" }), format,
      el("p", { "class": "glorp-note glorp-under", text: "How Show time writes the time: HH:mm is 21:05, h:mm a is 9:05 pm, HH:mm:ss adds seconds. The site's /timestampformat." })]));
    var ignored = (siteValue("ignorenicks") || []).filter(function (n) { return typeof n === "string" && n; });
    var who = el("input", { type: "text", "class": "form-control", id: "glorp-site-ignore", placeholder: "A name", autocomplete: "off", spellcheck: "false" });
    var addIgnore = function () {
      var n = who.value.trim().replace(/^@/, "");
      if (!/^\w{1,30}$/.test(n)) return;
      siteJustSet.ignorenicks = ignored.concat([n]);
      chatCommand("/ignore " + n);
      renderSettingsSoon();
    };
    who.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); addIgnore(); } });
    var list = el("div", { "class": "gs-ignored" });
    if (!ignored.length) list.appendChild(el("p", { "class": "glorp-note", text: "Nobody. Their messages are hidden from chat once you ignore them." }));
    ignored.slice().sort(function (a, b) { return a.toLowerCase() < b.toLowerCase() ? -1 : 1; }).forEach(function (n) {
      list.appendChild(el("div", { "class": "gs-ignored-row" }, [el("span", { text: n }), el("button", { type: "button", "class": "btn glorp-secondary", text: "Unignore", onclick: function () {
        siteJustSet.ignorenicks = ignored.filter(function (x) { return x !== n; });
        chatCommand("/unignore " + n);
        renderSettingsSoon();
      } })]));
    });
    form.appendChild(el("div", { "class": "form-group" }, [el("label", { "for": who.id }, ["People you ignore"]), siteMark(),
      el("span", { "class": "gs-words", hidden: "", text: "ignore ignored unignore block mute hide people" }),
      el("div", { "class": "gs-ignore-add" }, [who, el("button", { type: "button", "class": "btn", text: "Ignore", onclick: addIgnore })]), list]));
  }
  function fillHiding(form) {
    var rules = streamRules(), keys = Object.keys(rules);
    if (!heard.frames && Date.now() - heard.since > 20000) form.appendChild(el("p", { "class": "glorp-note gs-warn",
      text: "Glorp hasn't heard what chatters are watching on this page, so the stream rules below can't match anyone here yet. If this stays, Report a problem in About sends Glorp's log." }));
    form.appendChild(el("div", { "class": "form-group" }, [el("label", { text: "Streams" }), syncMark("streamRules", rules),
      el("p", { "class": "glorp-note glorp-under", text: keys.length ? "Chat from people watching these streams, as set from the \u22ef beside each stream in bigscreen's list (or right-click it)." :
        "None yet. On bigscreen, the \u22ef beside a stream in the list of what chat is watching (or a right-click on it) hides, highlights or shows only the chat of people watching it." })]));
    var ytNames = ytRuleNames();
    keys.forEach(function (k) {
      var r = rules[k], what = r === "hide" ? "Hidden" : r === "only" ? "Only theirs" : "Highlighted";
      form.appendChild(el("div", { "class": "form-group gs-stream-rule" }, [
        el("span", { "class": "gs-stream-key", text: ytNames[k] ? "YouTube: " + ytNames[k] : k, tip: ytNames[k] ? k + ". Moves to the channel's next stream once that's in bigscreen's list." : null }),
        el("span", { "class": "glorp-note", style: r.indexOf("highlight:") === 0 ? "color:" + r.slice(10) : "", text: what }),
        r.indexOf("highlight:") === 0 ? el("input", { type: "color", "class": "gs-color", value: r.slice(10), tip: "The highlight's colour",
          onchange: function (e) { setStreamRule(k, "highlight:" + e.target.value.toLowerCase()); } }) : null,
        el("button", { type: "button", "class": "btn glorp-secondary", text: "Undo", onclick: function () { setStreamRule(k, ""); } }),
      ]));
    });
    form.appendChild(wordsRow("glorp-hidden-phrases", "hiddenPhrases", "Hide messages with these words",
      "Anywhere in a message, any case; a word can be a /pattern/. Your own messages always show."));
    var hidden = wordList("hiddenFlairs");
    var wantFlairs = function () { if (flairsWanted()) loadFlairs(); };
    form.appendChild(foldable("hiddenflairs", ["Flair icons to hide", el("span", { "class": "glorp-count", text: " \u00b7 " + (hidden.length ? hidden.length + " hidden" : "none hidden") }), syncedMark()], "h5", function (box) {
      if (!siteFlairs) {
        if (flairsState === "failed") {
          box.appendChild(el("p", { "class": "glorp-note", text: "Couldn't load the site's flairs." }));
          box.appendChild(el("div", { "class": "form-group" }, [el("button", { "class": "btn btn-dark", type: "button", text: "Try again", onclick: function () { flairsState = ""; loadFlairs(); } })]));
        } else {
          box.appendChild(el("p", { "class": "glorp-note", text: "Loading the site's flairs\u2026" }));
          if (flairsWanted()) setTimeout(loadFlairs, 0);
        }
        return;
      }
      var list = siteFlairs.slice();
      // Hidden elsewhere (the app, another copy of the site) and not in this list: still shown, to show again.
      hidden.forEach(function (n) { if (!list.some(function (f) { return f.name === n; })) list.push({ name: n, label: n }); });
      list.forEach(function (f) {
        var box2 = el("input", { type: "checkbox", onchange: function () { setFlairHidden(f.name, box2.checked); } });
        box2.checked = hidden.indexOf(f.name) >= 0;
        box.appendChild(el("div", { "class": "form-group checkbox glorp-flair-row" }, [
          el("label", { tip: f.name }, [box2, el("i", { "class": "flair " + f.name, "data-glorp-flair": f.name, "aria-hidden": "true",
            style: f.img ? "background-image:url(\"" + f.img + "\")" : "" }), " " + f.label]),
        ]));
      });
      box.appendChild(el("p", { "class": "glorp-note", text: "Beside names in chat. Chat's own Show flairs turns them all off." }));
    }, wantFlairs));
  }
  function fillPictures(form) {
    var inlineOn = get("pictures", false) === true;
    form.appendChild(checkRow("Show pictures, videos and posts in chat", inlineOn, function (v) { set("pictures", v); },
      { key: "pictures", title: "What's linked in chat, under its message: pictures, X posts, and the kinds below" }));
    form.appendChild(el("p", { "class": "glorp-note", text: "Pictures load from the site that holds them, and that site sees your IP address. From the sites chat's own previews trust (Imgur, catbox and the like) they load by themselves, only for messages on screen. From other sites Glorp's uploads go to (img.fish, put.icu, i.nuuls.com, Litterbox) a picture waits until you click Load or \"Always from\" that site, unless chat's own \"Preview images from any site\" is on." }));
    var sites = pictureSites();
    if (sites.length) {
      form.appendChild(el("div", { "class": "form-group" }, [el("label", { text: "Picture sites you allowed" }),
        el("span", { "class": "gs-words", hidden: "", text: "allowed sites always load ip address img.fish" }),
        el("div", { "class": "gs-sites" }, sites.map(function (site) {
          return el("span", { "class": "gs-site" }, [el("span", { text: site }),
            el("button", { type: "button", "class": "gs-site-x", text: "×", "aria-label": "Take " + site + " off", tip: "Ask again before loading pictures from " + site,
              onclick: function () { setPictureSite(site, false); } })]);
        })),
        el("p", { "class": "glorp-note glorp-under", text: "Pictures from these load without asking. This browser only; not synced." })]));
    }
    [["picturesNsfw", "Show NSFW", "Pictures in messages marked NSFW too"], ["picturesNsfl", "Show NSFL", "Pictures in messages marked NSFL too"]].forEach(function (o) {
      form.appendChild(checkRow(o[1], get(o[0], false) === true, function (v) { set(o[0], v); }, { sub: true, disabled: !inlineOn, key: o[0], title: o[2] }));
    });
    [["videos", videosOn(), "Videos", "Imgur videos and .mp4/.webm links from the picture hosts: a tile under the message, downloaded and played only when you click it (up to " + sizeText(VIDEO_MAX) + ")"],
      ["youtubeCards", youtubeCardsOn(), "YouTube", "A card with the video's picture and title; it plays in the large view"],
      ["redditCards", redditCardsOn(), "Reddit posts", "A card with the post's title, subreddit, who posted it and its picture, asked of Reddit for each post shown"]].forEach(function (o) {
      form.appendChild(checkRow(o[2], o[1], function (v) { set(o[0], v); }, { sub: true, disabled: !inlineOn, key: o[0], title: o[3] }));
    });
    form.appendChild(checkRow("Show the post's text", redditTextOn(), function (v) { set("redditText", v); },
      { sub: true, disabled: !inlineOn || !redditCardsOn(), key: "redditText", title: "The first lines of a Reddit post under its title (its picture shows either way)" }));
    form.appendChild(checkRow("Load Imgur through DuckDuckGo", imgurProxyOn(), function (v) { set("imgurProxy", v); },
      { sub: true, disabled: !inlineOn, key: "imgurProxy", title: "For where Imgur doesn't work, such as the UK: Imgur's pictures come through DuckDuckGo's picture proxy, which sees your IP address instead of Imgur. Not its videos, and a link you open still goes to Imgur." }));
    form.appendChild(checkRow("Open previews large when clicked", lightboxOn(), function (v) { set("previewsLarge", v); },
      { key: "previewsLarge", title: "A click on a picture in chat or in the Links panel shows it over the whole page. Ctrl-click or middle-click still opens the link." }));
    form.appendChild(el("p", { "class": "glorp-note", text: "Spoilers stay hidden. Pictures come from the hosts chat's previews trust, from Glorp's upload sites once you say so, or from any site with chat's own \"Preview images from any site\"." }));
  }
  /** A group inside a section that folds, its heading saying what's set now ([summary]). */
  function group(id, title, summary, fill, onOpen) {
    return foldable(id, [title, el("span", { "class": "glorp-count", text: summary ? " \u00b7 " + summary : "" })], "h5", fill, onOpen);
  }
  /** A labelled list to pick from: options [[value, label]], [change](value as text). */
  function pickRow(box, id, label, value, options, change) {
    var sel = el("select", { "class": "form-control", id: id, onchange: function () { change(sel.value); } });
    options.forEach(function (o) { var opt = el("option", { value: String(o[0]), text: o[1] }); if (String(value) === String(o[0])) opt.selected = true; sel.appendChild(opt); });
    box.appendChild(el("div", { "class": "form-group" }, [el("label", { "for": id, text: label }), sel]));
  }
  function note(text) { return el("p", { "class": "glorp-note", text: text }); }
  function fillStream(form) {
    form.appendChild(note("All of this is kept in this browser only."));
    form.appendChild(group("stream-platform", "Destiny's stream", state.local.preferKick === true ? "Kick when he's live there" : "as bigscreen picks", function (box) {
      box.appendChild(checkRow("Destiny on Kick when he's live there", state.local.preferKick === true, setPreferKick,
        { title: "Kick runs ahead of YouTube's delay" }));
      box.appendChild(note("Bigscreen otherwise picks YouTube when he's live on both. Its switch button still works until the page reloads."));
    }));
    fillPlayers(form);
    var keys = autoOpenList();
    form.appendChild(group("stream-autoopen", "Streams that open by themselves", keys.length ? keys.length + " listed" : "none", function (box) {
      box.appendChild(note(keys.length ?
        "While Destiny is offline and you're not watching another embed, the first of these that chat is watching opens. It closes when he goes live." :
        "Add one from the \u22ef beside a stream in bigscreen's list: \"Open by itself when it's here\"."));
      keys.forEach(function (k, i) {
        box.appendChild(el("div", { "class": "form-group gs-stream-rule" }, [
          el("span", { "class": "gs-stream-key", text: autoOpenLabel(k) }),
          i > 0 ? el("button", { type: "button", "class": "btn glorp-secondary", text: "\u2191", "aria-label": "Before the one above", tip: "Tried before the one above",
            onclick: function () { var l = autoOpenList(); l.splice(i, 1); l.splice(i - 1, 0, k); state.local.autoOpen = l; save(); apply(); } }) : null,
          el("button", { type: "button", "class": "btn glorp-secondary", text: "Remove", onclick: function () { setAutoOpen(k, false); } }),
        ]));
      });
    }));
    fillMulti(form);
  }
  function fillPlayers(form) {
    var cfg = playerConfig(state.local);
    var on = [["Kick", cfg.kick], ["AngelThump", cfg.at], ["Linkers", cfg.linkers]].filter(function (x) { return x[1]; }).map(function (x) { return x[0]; });
    form.appendChild(group("stream-players", "Glorp's players", on.length ? on.join(", ") : "off", function (box) {
      box.appendChild(note("Glorp's controls in place of the players' own: the title along the top, play, sound, the timeline and settings along the bottom. In fullscreen: Space or K, M, F and the arrows."));
      box.appendChild(checkRow("Kick: rewind to the broadcast's start, LWOD chapters, screenshots and clips (S, C)", cfg.kick, keepLocal("playerKick"),
        { title: "A pause goes on from where it was; Destiny's timeline shows the LWOD chapters written so far; a screenshot or clip can be saved, copied or uploaded" }));
      box.appendChild(checkRow("AngelThump: rewind, save while paused, pick its server", cfg.at, keepLocal("playerAt"),
        { title: "Fastest asks each of AngelThump's servers once and takes the quickest; one that fails is left for a minute" }));
      box.appendChild(checkRow("Linkers: rewind and save while paused", cfg.linkers, keepLocal("playerLinkers"),
        { title: "Glorp plays the stream in Linkers' embed itself, with the same controls as on AngelThump" }));
      PLAYER_OTHERS.forEach(function (o) {
        if (playersSeen[o[0]] !== true) return;
        box.appendChild(note(o[1] + " is installed, so Glorp leaves " + o[2] + " to it."));
        box.appendChild(checkRow("Say so in chat", !playerWarnHidden(o[0]), function (v) { hidePlayerWarn(o[0], !v); }, { sub: true }));
      });
    }));
    var own = function (list, v, label) { return list.some(function (o) { return String(o[0]) === String(v); }) ? list : list.concat([[v, label]]); };
    form.appendChild(group("stream-catchup", "Catching up with live", cfg.catchUp > 1 ? "up to " + cfg.catchUp + "\u00d7, from " + cfg.behind + " s behind" : "off", function (box) {
      pickRow(box, "glorp-player-catchup", "Up to", cfg.catchUp, own([[1, "Off"], [1.25, "1.25\u00d7"], [1.5, "1.5\u00d7"], [2, "2\u00d7"], [3, "3\u00d7"]], cfg.catchUp, cfg.catchUp + "\u00d7"),
        function (v) { state.local.playerCatchUp = Number(v); save(); apply(); });
      var delay = Object.keys(PLAYER_BEHIND).filter(function (k) { return PLAYER_BEHIND[k] === cfg.behind; })[0] || "close";
      pickRow(box, "glorp-player-delay", "Once it's further behind than", delay, [["close", "About 3.5 s"], ["steadier", "About 8 s"], ["steadiest", "About 15 s"]],
        function (v) { state.local.playerDelay = v; save(); apply(); });
      box.appendChild(note("Faster the further behind, easing off near live. A stall holds it 2 s further back."));
    }));
    var mode = !(cfg.saveAt > 0) ? "off" : cfg.saveDisk ? "disk" : "memory";
    var room = function (mb) { return mb >= 1024 ? mb / 1024 + " GB" : mb + " MB"; };
    var saving = mode === "off" ? "saving off" : "saving " + (mode === "disk" ? "on disk" : "in memory") + ", " + room(cfg.saveAt);
    form.appendChild(group("stream-saving", "AngelThump and Linkers: rewind and saving", "rewind " + (cfg.rewind ? clockText(cfg.rewind) : "as kept") + ", " + saving, function (box) {
      pickRow(box, "glorp-player-rewind", "Rewind up to", String(cfg.rewind), own([["30", "30 s"], ["60", "1 min"], ["120", "2 min"], ["0", "As much as the browser keeps (about 3 min)"]], String(cfg.rewind), clockText(cfg.rewind)),
        function (v) { state.local.playerRewind = Number(v); save(); apply(); });
      pickRow(box, "glorp-player-save-at", "Save the stream while paused", mode, [["off", "Off"], ["memory", "In memory"], ["disk", "On disk"]], function (v) {
        state.local.playerSaveDisk = v === "disk";
        state.local.playerSaveAt = v === "off" ? 0 : v === mode ? cfg.saveAt : v === "disk" ? 2048 : 512;
        save(); apply();
      });
      if (mode !== "off") pickRow(box, "glorp-player-room", "Room", cfg.saveAt, (mode === "disk" ? [1024, 2048, 4096] : [256, 512, 1024]).map(function (mb) { return [mb, room(mb)]; }),
        function (v) { state.local.playerSaveAt = Number(v); save(); apply(); });
      box.appendChild(note("A pause keeps downloading the stream (about 45 MB a minute at 6 Mb/s), so play goes on from it. The room is one total for every player saving in this browser. The players' own menus have these too."));
    }));
  }
  function fillMulti(form) {
    var keys = multiList();
    form.appendChild(group("stream-multi", "Several streams at once", keys.length ? keys.length + " beside the main one" : "none", function (box) {
      box.appendChild(note((keys.length ? "Played beside bigscreen's own player, and back after a reload." :
        "Add one from the \u22ef beside a stream in bigscreen's list: \"Watch alongside\".") + " " + MULTI_MAX + " at most. Hold Alt to reach the player under Glorp's bar."));
      var main = multiMain();
      keys.forEach(function (k) {
        box.appendChild(el("div", { "class": "form-group gs-stream-rule" }, [
          el("span", { "class": "gs-stream-key", text: k + (k === main ? " (the main stream now)" : "") }),
          el("button", { type: "button", "class": "btn glorp-secondary", text: "Remove", onclick: function () { setMulti(k, false); } }),
        ]));
      });
      var set = function (key) { return function (v) { state.local[key] = v; save(); apply(); }; };
      pickRow(box, "glorp-multi-layout", "Layout", multiLayout(), [
        ["strip", "The main stream big, the others in a row under it"],
        ["side", "The main stream big, the others in a column beside it"],
        ["grid", "All the same size"],
        ["float", "Floating over the main stream"]], set("multiLayout"));
      pickRow(box, "glorp-multi-sound", "Sound", multiOneSound() ? "one" : "all", [
        ["one", "Only the main stream"],
        ["all", "Every stream"]], set("multiSound"));
      box.appendChild(checkRow("DGG Radio's stream plays with sound beside the main one", multiRadioLoud(), keepLocal("multiRadioLoud"),
        { sub: true, disabled: !multiOneSound(), title: "The stream DGG Radio's station plays on is heard beside the main one, as music under another stream" }));
      box.appendChild(note("With sound from the main stream only, a speaker makes another stream the main one. Rumble and AngelThump can't start muted, so they wait until you load them."));
      if (multiLayout() === "float" && state.local.multiPos && Object.keys(state.local.multiPos).length) {
        box.appendChild(el("div", { "class": "form-group" }, [el("button", { type: "button", "class": "btn glorp-secondary", text: "Put floating streams back",
          onclick: function () { delete state.local.multiPos; save(); apply(); } })]));
      }
    }));
  }
  function fillOverlay(form) {
    form.appendChild(el("p", { "class": "glorp-note", text: "On bigscreen in cinema mode: the button beside Popout above chat lays chat over the stream, the one after it makes chat float, and the slider there sets the background behind chat. Hold Alt to reach the player under it." }));
    var shadeNow = typeof state.local.overlayShade === "number" ? state.local.overlayShade : 0;
    var shadeLabel = el("label", { "for": "glorp-shade", text: "Background behind chat: " + shadeText(shadeNow) });
    var shade = el("input", { type: "range", id: "glorp-shade", min: "0", max: "85", step: "5", value: String(Math.round(shadeNow * 100)), style: "width:100%",
      oninput: function () {
        state.local.overlayShade = Number(shade.value) / 100;
        shadeLabel.textContent = "Background behind chat: " + shadeText(state.local.overlayShade);
        save(); applyOverlay();
      },
      // Settled: the panel is drawn again with the rest.
      onchange: function () { apply(); } });
    form.appendChild(el("div", { "class": "form-group" }, [shadeLabel, shade]));
    var where = el("select", { "class": "form-control", id: "glorp-chat-where", onchange: function () { state.local.overlayFloat = where.value === "float"; save(); apply(); } });
    [["side", "Along the stream's side, where chat was"], ["float", "Floating: moved by its bar, sized from its edges"]].forEach(function (o) {
      var opt = el("option", { value: o[0], text: o[1] }); if ((state.local.overlayFloat === true ? "float" : "side") === o[0]) opt.selected = true; where.appendChild(opt);
    });
    form.appendChild(el("div", { "class": "form-group" }, [el("label", { "for": "glorp-chat-where", text: "Where chat lies" }), where]));
    if (state.local.overlayFloat === true) {
      var put = el("button", { type: "button", "class": "btn glorp-secondary", text: "Put floating chat back",
        onclick: function () { delete state.local.chatFloatPos; save(); placeFloatChat(); put.textContent = "Put back"; } });
      form.appendChild(el("div", { "class": "form-group" }, [put]));
    } else {
      form.appendChild(checkRow("Chat stays on the picture", state.local.overlayFit === true, keepLocal("overlayFit"),
        { title: "Chat's side lines up with the stream's edge, not the window's, and stays within the picture's height" }));
    }
    var amb = el("select", { "class": "form-control", id: "glorp-ambient-mode", onchange: function () { state.local.ambient = amb.value; save(); apply(); } });
    [["", "Black"], ["glow", "A glow of the stream's colours (experimental)"], ["blur", "The stream's picture, blurred (experimental)"]].forEach(function (o) {
      var opt = el("option", { value: o[0], text: o[1] }); if ((state.local.ambient || "") === o[0]) opt.selected = true; amb.appendChild(opt);
    });
    form.appendChild(el("div", { "class": "form-group" }, [el("label", { "for": "glorp-ambient-mode", text: "Around the stream (experimental)" }), amb]));
    form.appendChild(el("p", { "class": "glorp-note", text: "The glow and the blur come from the stream's preview picture, updated every few minutes, so they follow its colours, not each moment." }));
  }
  function fillUpload(form) {
    form.appendChild(checkRow("Offer to upload files I paste or drop", uploadsOn(), function (v) {
      if (v && !state.local.uploadExplained) state.local.uploadShowNote = true;
      set("uploads", v);
    }, { key: "uploads", title: "Paste a picture into chat's message box, or drop a picture, video, sound or text file on chat, to be offered an upload" }));
    // Answered once a choice is made here, below, or "Not now".
    var answered = function () { if (!state.local.uploadShowNote) return; state.local.uploadExplained = true; state.local.uploadShowNote = false; save(); };
    if (uploadsOn() && state.local.uploadShowNote) {
      // The first time: how long uploads stay up picks the host (and its time). One button per
      // host, in the order they're shown (the default first): one that says nothing of how long
      // it keeps them by name, one that deletes after a time picked by each time no host
      // before it has, one that keeps them for good as "For good". Each host's details are in
      // the list below once picked.
      var done = function () { answered(); apply(); };
      var row = el("div", { "class": "glorp-up-choose" });
      var longest = 0;
      uploadHosts().filter(function (h) { return hostUsable(h) && hostDirect(h) && hostTakes(h, "picture"); }).forEach(function (h) {
        if (h.keeps === "expiry") {
          (h.expiries || []).forEach(function (x) {
            if (x.hours <= longest) return;
            row.appendChild(el("button", { type: "button", "class": "btn btn-dark", text: x.label, tip: "On " + h.label + ", deleted after that", "aria-label": x.label + ", on " + h.label,
              onclick: function () { set("uploadHost", h.id); set("uploadExpiry", x.code); done(); } }));
          });
          longest = Math.max(longest, hostMaxHours(h));
        } else {
          row.appendChild(el("button", { type: "button", "class": "btn btn-dark",
            text: h.keeps === "forever" ? "For good" : h.label + (h.id === defaultHostId() ? " (the default)" : ""),
            tip: h.keeps === "forever" ? "On " + h.label + (h.chatPreviews ? ", previewed in chat" : "") : h.label + " doesn't say how long it keeps them",
            onclick: function () { set("uploadHost", h.id); done(); } }));
        }
      });
      row.appendChild(el("button", { type: "button", "class": "btn glorp-secondary", text: "Not now", tip: "Keep " + uploadHost(uploadHostId()).label, onclick: done }));
      form.appendChild(el("div", { "class": "form-group glorp-up-explain", role: "group", "aria-labelledby": "glorp-up-setup" }, [
        el("p", { "class": "glorp-up-setup", id: "glorp-up-setup", text: "Before your first upload: how long should uploads stay up?" }),
        el("p", { text: "Glorp asks before uploading what you paste or drop on chat, removes its hidden details (location, camera, dates) and puts the link in your message for you to send. Anyone with the link can see it." }),
        row,
        el("p", { "class": "glorp-note", text: "Asked once. Your pick sets the host below, which you can change any time." }),
      ]));
    }
    var cur = uploadHost(uploadHostId());
    // One line per host; what the picked one says (how long it keeps uploads, who sees what,
    // its site and terms) under it only. Hosts that can't be used now are folded away.
    var hostRow = function (h, usable) {
      var pick = el("input", { type: "radio", name: "glorp-upload-host", value: h.id, onchange: function () { if (pick.checked) { answered(); set("uploadHost", h.id); } } });
      pick.checked = h.id === cur.id;
      pick.disabled = !usable;
      var picked = h.id === cur.id;
      var why = usable ? null : h.off ? hostOffNote(h) : h.flow === "controlc" && !CONTROLC_OPEN ? CONTROLC_CLOSED : null;
      return el("label", { "class": "glorp-host" + (usable ? "" : " glorp-host-off") }, [
        pick, el("span", { "class": "glorp-host-name", text: h.longLabel || h.label }),
        tagsNode(h, picked ? uploadExpiry(h) : null),
        why ? el("span", { "class": "glorp-note", text: why }) : null,
        picked && !why && h.keepsNote && !hostKey(h) ? el("span", { "class": "glorp-note", text: h.keepsNote }) : null,
        picked ? hostAbout(h, "span") : null,
      ]);
    };
    var hosts = el("div", { "class": "glorp-hosts", role: "radiogroup", "aria-labelledby": "glorp-upload-host-label" }), unusable = [];
    // Those for pictures; one for text alone (Rentry) is picked by itself in the dialog.
    uploadHosts().filter(function (h) { return h.flow !== "gone" && hostTakes(h, "picture"); }).forEach(function (h) {
      var usable = hostUsable(h);
      if (!usable && h.id !== cur.id) unusable.push(h);
      else hosts.appendChild(hostRow(h, usable));
    });
    form.appendChild(el("div", { "class": "form-group" }, [el("label", { id: "glorp-upload-host-label", text: "Upload to" }), syncMark("uploadHost", cur.id), hosts]));
    if (unusable.length) form.appendChild(group("upload-unavailable", "Not available now", unusable.map(function (h) { return h.label; }).join(", "), function (box) {
      var list = el("div", { "class": "glorp-hosts" });
      unusable.forEach(function (h) { list.appendChild(hostRow(h, false)); });
      box.appendChild(list);
    }));
    if (cur.account && cur.flow === "form") form.appendChild(hostAccountBox(cur));
    if (cur.expiries && cur.expiries.length) {
      var time = uploadExpiry(cur);
      var timeSel = el("select", { "class": "form-control", id: "glorp-upload-time", onchange: function () { answered(); set("uploadExpiry", timeSel.value); } });
      cur.expiries.forEach(function (t) { var o = el("option", { value: t.code, text: t.label }); if (t.code === time.code) o.selected = true; timeSel.appendChild(o); });
      form.appendChild(el("div", { "class": "form-group" }, [el("label", { "for": "glorp-upload-time", text: "Delete after" }), syncMark("uploadExpiry", time.code), timeSel]));
    }
    if (cur.flow === "controlc") {
      var ccSel = el("select", { "class": "form-control", id: "glorp-controlc-time", onchange: function () { state.local.controlcExpires = Number(ccSel.value); save(); apply(); } });
      CONTROLC_TIMES.forEach(function (t) { var o = el("option", { value: String(t[0]), text: t[1] }); if (t[0] === ccTime()) o.selected = true; ccSel.appendChild(o); });
      form.appendChild(el("div", { "class": "form-group" }, [el("label", { "for": "glorp-controlc-time", text: "Delete after" }), ccSel]));
      form.appendChild(el("div", { id: "glorp-controlc", "class": "form-group" }));
    }
    form.appendChild(group("upload-how", "How uploads work", "", function (box) {
      box.appendChild(note("Pictures (JPEG, PNG, WebP, GIF) and videos (WebM, MP4; not ControlC), up to the host's limit. In the upload dialog a longer video can be cut to fit and muted, and one upload can go to another host."));
      box.appendChild(note("Sound files (MP3, M4A, Ogg, Opus, WAV, FLAC) go to your host too if it takes them, and text files (.txt, .csv, .log, .md) to Rentry unless your host takes text. Either goes to another host when yours doesn't, and the dialog says so first."));
      box.appendChild(note("Hidden details (location, camera, dates) are always removed first; nothing is uploaded if any are left."));
      box.appendChild(note("If pasting a file copied in your file manager doesn't work (Firefox on Linux), drag it onto chat instead."));
      box.appendChild(note("Cutting uses Mediabunny (MPL-2.0), downloaded unchanged from jsDelivr (about 760 KB) the first time you cut a video on a page. Once a day Glorp reads strawwaffle.dev/glorp/upload-hosts.json to learn of a host that stopped working; it sends nothing."));
    }));
    form.appendChild(foldable("recent-uploads", "Recent uploads", "h5", function (box) {
      box.appendChild(el("div", { id: "glorp-recent" }));
    }, renderRecent));
  }
  /**
   * "catbox.moe account (optional)": the account key, pasted in, shown masked (Show reveals
   * it), checked against the host's keyPattern, kept by setHostKey; Remove forgets it.
   */
  function hostAccountBox(h) {
    var a = h.account, key = hostKey(h), id = "glorp-account-" + h.id;
    var name = h.label.replace(/\.[a-z]+$/i, "");
    var problem = el("p", { "class": "glorp-note", role: "status" });
    var field = el("input", { "class": "form-control", type: "password", id: id, autocomplete: "off", spellcheck: "false", placeholder: a.keyField });
    field.value = key || "";
    var show = el("button", { type: "button", "class": "btn btn-dark", text: "Show", "aria-pressed": "false", onclick: function () {
      var on = field.type === "password";
      field.type = on ? "text" : "password";
      show.textContent = on ? "Hide" : "Show";
      show.setAttribute("aria-pressed", String(on));
    } });
    var keep = el("button", { type: "button", "class": "btn btn-dark", text: "Save", onclick: function () {
      var v = field.value.trim();
      if (!v) { problem.textContent = "Paste your " + a.keyField + " first."; return; }
      if (!setHostKey(h, v)) { problem.textContent = "That doesn't look like a " + a.keyLabel + "."; return; }
      diag("upload", h.id + " account: set");
      apply();
    } });
    var remove = key ? el("button", { type: "button", "class": "btn btn-dark", text: "Remove", onclick: function () {
      setHostKey(h, null);
      diag("upload", h.id + " account: removed");
      apply();
    } }) : null;
    var link = function (href, text) { return el("a", { href: href, target: "_blank", rel: "noopener noreferrer", text: text }); };
    return el("div", { "class": "form-group" }, [
      el("label", { "for": id, text: h.label + " account (optional)" }),
      el("div", { "class": "glorp-account-row" }, [field, show, keep, remove]),
      problem,
      el("p", { "class": "glorp-note" }, ["Your " + a.keyField + " is on " + name + "'s ", link(a.page, "Manage page"), " once you're signed in. No account? ",
        link(a.signup, "Make one"), "."]),
      el("p", { "class": "glorp-note", text: "With it, your " + name + " uploads belong to your account: kept for good, and you can delete them here. " +
        "It stays in this browser's script manager and goes only to " + h.label + "." }),
    ]);
  }
  function fillSync(form) { form.appendChild(el("div", { id: "glorp-sync" })); }
  function fillAbout(form) {
    form.appendChild(el("div", { id: "glorp-notices" }));
    form.appendChild(checkRow("Check for updates", autoCheck(), keepLocal("updateCheck"), { title: "This browser only" }));
    form.appendChild(el("p", { "class": "glorp-note" }, [COUNT_NOTE + " ", statsLink("See the counts"),
      autoCheck() ? "" : " Off: Glorp doesn't check by itself and nothing is counted; the button below still checks, uncounted."]));
    form.appendChild(el("div", { id: "glorp-update" }));
    form.appendChild(foldable("report", "Report a problem", "h5", function (box) {
      box.appendChild(el("div", { id: "glorp-report" }));
    }, renderReport));
    form.appendChild(foldable("diagnostics", "Diagnostics", "h5", function (box) {
      box.appendChild(checkRow("Log chat's runs every 15 minutes", state.local.runsLog === true, keepLocal("runsLog"),
        { title: "In Glorp's log below: how often chat marked runs of one person's lines again and why, names Glorp put back, and chat's list against the lines on screen. Counts only." }));
      box.appendChild(checkRow("Log chat scrolling", state.local.scrollLog === true, keepLocal("scrollLog"),
        { title: "Notes each time chat stops following the newest line, and what happened just before. No message text." }));
      var copyBtn = el("button", { "class": "btn btn-dark", type: "button", text: "Copy scroll log", onclick: function () { copyScrollLog(copyBtn); } });
      var clearBtn = el("button", { "class": "btn btn-dark", type: "button", text: "Clear it", onclick: function () { scrollLog = []; GM.setValue(SCROLL_LOG_KEY, []); clearBtn.textContent = "Cleared"; } });
      box.appendChild(el("div", { "class": "form-group" }, [copyBtn, clearBtn]));
      // Glorp's own log: always on, this browser only.
      var shown = el("pre", { "class": "glorp-diag", tabindex: "0", "aria-label": "Glorp's log" });
      var show = function () {
        diagLog.load().then(function () {
          var lines = diagLog.lines();
          shown.textContent = lines.length ? lines.join("\n") : "Nothing yet.";
          shown.scrollTop = shown.scrollHeight;
        });
      };
      box.appendChild(el("p", { "class": "glorp-note", text: "Glorp's log: the last " + DIAG_MAX + " things it did in this browser (the radio's connection, sync, update checks, uploads and its own errors), newest last. No message text, nicks or tokens. Problem reports include it." }));
      box.appendChild(shown);
      var copyLog = el("button", { "class": "btn btn-dark", type: "button", text: "Copy log", onclick: function () {
        diagLog.load().then(function () { copyText("Glorp userscript " + installed + " log, " + navigator.userAgent + "\n" + diagLog.lines().join("\n"), copyLog, "Copied"); });
      } });
      var clearLog = el("button", { "class": "btn btn-dark", type: "button", text: "Clear log", onclick: function () { diagLog.clear(); show(); clearLog.textContent = "Cleared"; } });
      box.appendChild(el("div", { "class": "form-group" }, [copyLog, clearLog]));
      show();
    }));
  }
  // Who Glorp builds on, what for, and where they are: the app's credits (MainMenu.kt), for what
  // the userscript uses. Glorp's own services need none.
  var CREDITS = [
    ["polecat.me", "Mentions and conversations when Glorp's own archive doesn't answer", "https://polecat.me/"],
    ["rustlesearch.dev", "Chat log search", "https://rustlesearch.dev/"],
    ["linkers.ooo, by Pizza", "Links: the saved pictures, and the list when Glorp's own archive doesn't answer", "https://linkers.ooo/"],
    ["vyneer.me, by vyneer", "Nuke and mutelinks warnings when Glorp's own archive doesn't answer", "https://vyneer.me/"],
    ["Last Week on Destiny, by Valdebich", "The chapters on Destiny's timeline on Kick, written stream by stream by Valdebich with mif, hhhapz and other volunteers", "https://wiki.destiny.gg/Last_Week_on_Destiny"],
  ["Kickstiny", "How Glorp finds Kick's player, and steps aside for it when it's installed", null],
    ["Mediabunny, by Vanilagy", "Clips from Kick's recording, copied into MP4 (MPL-2.0)", "https://mediabunny.dev/"],
    ["NSFW JS, by Infinite Red", "ControlC's nudity check, its model and code (MIT)", "https://github.com/infinitered/nsfwjs"],
    ["TensorFlow.js, by Google", "Runs that check, inside NSFW JS (Apache 2.0)", "https://www.tensorflow.org/js"],
    ["Lucide", "The overlay, move, layout and link icons (ISC)", "https://lucide.dev/"],
  ];
  function fillCredits(form) {
    CREDITS.forEach(function (c) {
      var who = c[2] ? el("a", { href: c[2], target: "_blank", rel: "noopener", text: c[0] }) : el("span", { text: c[0] });
      form.appendChild(el("div", { "class": "form-group glorp-credit-row" }, [el("strong", {}, [who]), el("p", { "class": "glorp-note", text: c[1] })]));
    });
  }
  var FILLS = { look: fillLook, chat: fillChat, hiding: fillHiding, pictures: fillPictures, stream: fillStream, overlay: fillOverlay, radio: fillRadio, upload: fillUpload, sync: fillSync, about: fillAbout, site: fillSite, credits: fillCredits };

  // Drawn again after a change (apply), but never while a mouse button is down in the
  // panel: replacing the element under a press loses the click (a text box saved on
  // blur, then the section button pressed, used to do that).
  var renderQueued = false, panelPressed = false;
  function renderSettingsSoon() {
    if (!panel || !panel.classList.contains("active") || renderQueued) return;
    if (!panelPressed) { renderSettings(); return; }
    renderQueued = true;
    var go = function () { if (panelPressed) { setTimeout(go, 50); return; } renderQueued = false; renderSettings(); };
    setTimeout(go, 0);
  }
  function renderSettings() {
    if (!panel || !panel.classList.contains("active")) return;
    var content = panel.querySelector(".gs-content"), nav = panel.querySelector(".gs-nav");
    var top = content.scrollTop;
    var a = panelDoc.activeElement;
    var typing = a && a.id && a !== panelSearch && ((a.tagName === "INPUT" && a.type === "text") || a.tagName === "TEXTAREA") && content.contains(a) ?
      { id: a.id, value: a.value, start: a.selectionStart, end: a.selectionEnd } : null;
    var current = panelSection();
    nav.textContent = "";
    SECTIONS.forEach(function (x) {
      nav.appendChild(el("button", { type: "button", "class": "gs-nav-item", "aria-current": !panelQuery && x[0] === current ? "true" : "false", text: x[1], onclick: function () {
        state.local.settingsSection = x[0];
        save();
        panelSearch.value = ""; panelQuery = "";
        panel.classList.add("gs-in-section");
        renderSettings();
        content.scrollTop = 0;
      } }));
    });
    content.textContent = "";
    // A newer version, first thing in the panel.
    if (latest && newer(latest, installed)) content.appendChild(el("p", { "class": "glorp-note glorp-update-top" }, ["Version " + latest + " is out (you have " + installed + "). ", updateLink("Update")]));
    panel.classList.toggle("gs-searching", !!panelQuery);
    if (panelQuery) renderFound(content);
    else {
      var name = SECTIONS.filter(function (x) { return x[0] === current; })[0][1];
      content.appendChild(el("button", { type: "button", "class": "gs-back", text: "\u2039 Sections", onclick: function () { panel.classList.remove("gs-in-section"); } }));
      content.appendChild(el("h2", { "class": "gs-heading", text: name }));
      var body = el("div", { "class": "gs-section", "data-section": current });
      FILLS[current](body);
      content.appendChild(body);
    }
    renderSync();
    renderUpdate();
    renderNotices();
    renderReport();
    renderControlC();
    renderRecent();
    var back = typing && panel.querySelector("#" + typing.id);
    if (back) { back.value = typing.value; back.focus({ preventScroll: true }); try { back.setSelectionRange(typing.start, typing.end); } catch (e) { /* not a text box */ } }
    content.scrollTop = top;
  }
  /** Search: from every section, the settings whose words (or the section's own words) match, under their section's name. */
  function renderFound(content) {
    var q = panelQuery.toLowerCase(), any = false;
    SECTIONS.forEach(function (x) {
      var body = el("div", { "class": "gs-section", "data-section": x[0] });
      FILLS[x[0]](body);
      // The settings that match; if none do, the whole section when its own words match.
      var all = Array.prototype.slice.call(body.children);
      var rows = all.filter(function (row) {
        var words = row.textContent + " " + Array.prototype.map.call(row.querySelectorAll("[title]"), function (t) { return t.title; }).join(" ") + " " + (row.title || "");
        return words.toLowerCase().indexOf(q) >= 0;
      });
      var whole = false;
      if (!rows.length && (x[1] + " " + (SECTION_WORDS[x[0]] || "")).toLowerCase().indexOf(q) >= 0) { rows = all; whole = true; }
      if (!rows.length) return;
      any = true;
      content.appendChild(el("h3", { "class": "gs-found-head" }, [el("button", { type: "button", text: x[1], tip: "Open " + x[1], onclick: function () {
        state.local.settingsSection = x[0]; save(); panelSearch.value = ""; panelQuery = ""; panel.classList.add("gs-in-section"); renderSettings();
      } })]));
      var keep = el("div", { "class": "gs-section", "data-section": x[0] });
      rows.forEach(function (row) {
        // A group with what was searched for inside shows open (not kept: it's folded again after).
        if (!whole && row.classList.contains("glorp-fold")) {
          var body = row.querySelector(".glorp-fold-body"), head = row.querySelector(".glorp-fold-head");
          if (body) body.hidden = false;
          if (head) head.setAttribute("aria-expanded", "true");
        }
        keep.appendChild(row);
      });
      content.appendChild(keep);
    });
    if (!any) content.appendChild(el("p", { "class": "glorp-note gs-none", text: "No settings match \u201c" + panelQuery + "\u201d." }));
  }

  var TOOL_BUTTONS = [["finder", "Mentions, log search and conversations", "The @ under chat"], ["links", "Links", "Links and pictures posted in chat, under chat"],
    ["schedule", "Schedule and movies", "Destiny's schedule with the movie nights, and what movie nights have watched: the calendar under chat"],
    ["upload", "Upload (the paperclip)", "In the message box"], ["radio", "DGG Radio", "The radio tower"],
    ["sitesettings", "destiny.gg's own settings (the cog)", "Everything in it is in Glorp's settings too, under destiny.gg chat"]];
  function toolHidden() { var v = get("toolButtons", []); return Array.isArray(v) ? v.filter(function (x) { return typeof x === "string"; }) : []; }
  var TOOL_IDS = { finder: "chat-glorp-mentions-btn", links: "chat-glorp-links-btn", schedule: "chat-glorp-schedule-btn", upload: "chat-glorp-upload-btn", radio: "chat-glorp-radio-btn", sitesettings: "chat-settings-btn" };
  function toolButtonsCss() {
    var ids = toolHidden().map(function (k) { return TOOL_IDS[k]; }).filter(Boolean);
    return ids.length ? ids.map(function (id) { return "#" + id; }).join(",") + "{display:none !important}\n" : "";
  }
  /** The panel opened or closed, as its button does it. */
  function showSettings(open) {
    var button = document.getElementById("chat-glorp-btn");
    closeOtherMenus(null);
    var was = panel.classList.contains("active");
    panel.classList.toggle("active", open);
    if (button) button.classList.toggle("active", open);
    if (!open) {
      if (was) {
        panelDoc.documentElement.style.overflow = panelOverflow;
        panelSearch.value = ""; panelQuery = "";
        siteJustSet = {};
        if (panelBack && panelBack.isConnected) try { panelBack.focus({ preventScroll: true }); } catch (e) { /* gone */ }
      }
      return;
    }
    if (!was) {
      panelBack = document.activeElement;
      panelOverflow = panelDoc.documentElement.style.overflow;
      panelDoc.documentElement.style.overflow = "hidden";
      panel.classList.remove("gs-in-section");
    }
    renderSettings();
    if (!was) panelSearch.focus({ preventScroll: true });
    syncSoon();
  }
  /** Opens the panel at [section]. */
  function openSettings(section) {
    if (section) { state.local.settingsSection = section; save(); }
    showSettings(true);
    panel.classList.toggle("gs-in-section", !!section);
  }

  function syncClock(ms) { return new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); }
  var SYNC_ABOUT = "Keeps the settings marked \u201csynced\u201d the same here, in your other browsers and in the Glorp app, with the look profiles and the eye button's step. " +
    "A setting's \u22ef keeps it on this device only. They go through Glorp's server, tied to your destiny.gg account, " +
    "and the server can read them. The rest (chat over the stream, the radio, where things sit) stays in this browser.";
  function renderSync() {
    var box = panel && panel.querySelector("#glorp-sync");
    if (!box) return;
    box.textContent = "";
    var s = syncInfo();
    var problem = lastSync && !lastSync.ok ? "Couldn't sync: " + lastSync.error + "." : null;
    if (!s) {
      box.appendChild(el("p", { "class": "glorp-note", text: SYNC_ABOUT }));
      if (claiming) {
        box.appendChild(el("p", { "class": "glorp-note", text: "Sign in on destiny.gg in the tab that opened, then come back here." }));
        box.appendChild(el("div", { "class": "form-group" }, [el("button", { "class": "btn btn-dark", type: "button", text: "Cancel", onclick: cancelLogin })]));
      } else {
        var go = el("button", { "class": "btn btn-dark", type: "button", text: "Sync with destiny.gg", onclick: function () { startLogin(); } });
        go.disabled = !nextLogin;
        prepareLogin().then(function () { go.disabled = false; });
        box.appendChild(el("div", { "class": "form-group" }, [go]));
      }
      if (problem) box.appendChild(el("p", { "class": "glorp-note", text: problem }));
      return;
    }
    var nick = s.nick || "your destiny.gg account";
    var deleted = lastSync && lastSync.deleted;
    var status = deleted ? "deleted from Glorp's server" : s.paused ? "paused" : problem ? "not synced" : lastSync ? "synced " + syncClock(lastSync.at) : "syncing\u2026";
    box.appendChild(el("p", { "class": "glorp-status" }, ["Syncing as ", el("strong", { text: nick }), " \u00b7 " + status]));
    if (deleted) box.appendChild(el("p", { "class": "glorp-note", text: "Syncing is paused here; turn it back on to send this browser's settings again." }));
    else if (problem && !s.paused) box.appendChild(el("p", { "class": "glorp-note", text: problem }));
    // Chat signed in as someone else than the account sync uses.
    var chatNick = myNick();
    if (chatNick && s.nick && chatNick.toLowerCase() !== s.nick.toLowerCase()) {
      box.appendChild(el("p", { "class": "glorp-note glorp-mismatch", text: "Signed in to chat as " + chatNick + ". Sync uses " + s.nick + "'s settings." }));
    }
    box.appendChild(checkRow("Pause syncing", s.paused === true, function (v) { pauseSync(v); }, { title: "Stops syncing in this browser only; it stays connected" }));
    var now = el("button", { "class": "btn btn-dark", type: "button", text: "Sync now", onclick: function () { syncNow(); } });
    now.disabled = s.paused === true;
    box.appendChild(el("div", { "class": "form-group" }, [now]));
    box.appendChild(el("div", { "class": "form-group glorp-secondary-row" }, [
      el("button", { "class": "btn btn-dark glorp-secondary", type: "button", text: "Delete my synced settings", onclick: function () {
        if (confirm("Delete your synced settings from Glorp's server?\n\nThis browser keeps its own settings and stays connected, with syncing paused so they " +
          "aren't sent straight back. Other devices that are still syncing will send theirs again; pause or disconnect them first.")) deleteSynced();
      } }),
      el("button", { "class": "btn btn-dark glorp-secondary", type: "button", text: "Disconnect this browser", onclick: function () { disconnectSync(); } }),
    ]));
    box.appendChild(el("p", { "class": "glorp-note", text: SYNC_ABOUT }));
  }

  // ---- Into the chat --------------------------------------------------------------------
  function mountChat() {
    var groups = document.querySelectorAll("#chat-tools-wrap .chat-tools-group");
    if (groups.length < 2 || document.getElementById("chat-glorp-btn")) return false;
    document.head.appendChild(extraStyle);
    var style = document.createElement("style");
    style.textContent =
      "#chat-glorp-btn .btn-icon{background:url(" + ICON + ") center/contain no-repeat}" +
      "#chat-glorp-btn{position:relative}#chat-glorp-btn .glorp-update-dot{position:absolute;top:6%;right:6%;width:.4em;height:.4em;border-radius:50%;background:#5cb82a;pointer-events:none}" +
      // An @ in a circle, drawn as the site's own icons are (white strokes, faded until hovered).
      "#chat-glorp-mentions-btn .btn-icon{background:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23fff' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='12' cy='12' r='4'/%3E%3Cpath d='M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8'/%3E%3C/svg%3E\") center/contain no-repeat}" +
      UPLOAD_CSS +
      "#glorp-search .chat-menu-inner,#glorp-convo .chat-menu-inner,#glorp-links .chat-menu-inner,#glorp-names .chat-menu-inner{display:flex;flex-direction:column}" +
      // The three tabs in the window's bar.
      // As wide as chat, so the three tabs fit on one line; in a very narrow chat they scroll sideways.
      "#glorp-mentions,#glorp-search,#glorp-convo,#glorp-links{left:0 !important;right:0 !important;width:auto !important;min-width:0 !important;max-width:none !important}" +
      // Schedule: the week grid (hours down, days across) and the month; Movies: the log found.
      ".glorp-sched-head{display:flex;flex-wrap:wrap;align-items:center;gap:.3em;padding:.4em .5em}.glorp-sched-head .btn{padding:.15em .6em;border-radius:4px}" +
      ".glorp-sched-title{flex:1;min-width:8em;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.glorp-sched-views{flex:none}" +
      ".glorp-sched-body{position:relative;flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden}" +
      ".glorp-week-row{display:flex;flex:none}.glorp-week-gutter{flex:none;width:3.4em;font-size:.8em;opacity:.6;text-align:right;padding-right:.3em}" +
      ".glorp-week-day,.glorp-week-cell{flex:1;min-width:0;padding:.15em .2em;font-size:.85em;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
      ".glorp-week-days{border-bottom:1px solid rgba(127,127,127,.3)}.glorp-week-day.glorp-today{font-weight:700;color:#b7fa44}" +
      ".glorp-week-all{border-bottom:1px solid rgba(127,127,127,.3)}.glorp-week-all .glorp-week-gutter{padding-top:.2em}" +
      ".glorp-week-cell{display:flex;flex-direction:column;gap:2px;text-align:left}" +
      ".glorp-sched-chip{display:block;width:100%;padding:0 .3em;border:0;border-radius:3px;background:rgba(127,127,127,.3);color:inherit;font:inherit;font-size:.9em;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}" +
      ".glorp-week-scroll{flex:1;min-height:0;overflow-y:auto;position:relative}.glorp-week-grid{position:relative;display:flex}" +
      ".glorp-week-hours{position:relative}.glorp-week-hours span{position:absolute;right:.3em;transform:translateY(-.55em);white-space:nowrap}" +
      ".glorp-week-col{flex:1;min-width:0;position:relative;border-left:1px solid rgba(127,127,127,.2);background:repeating-linear-gradient(to bottom,transparent 0,transparent " + "25px,rgba(127,127,127,.12) 25px,rgba(127,127,127,.12) 26px)}" +
      ".glorp-week-col.glorp-today{background-color:rgba(183,250,68,.04)}" +
      ".glorp-night{position:absolute;left:0;right:0;padding:0;border:0;border-left:3px solid rgba(232,163,61,.8);background:rgba(232,163,61,.13);cursor:pointer;overflow:hidden}" +
      ".glorp-primetime{position:absolute;left:0;right:0;background:rgba(232,163,61,.22);pointer-events:none}" +
      ".glorp-booked{position:absolute;left:3px;right:2px;font-size:.75em;color:#f0c27a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none}" +
      ".glorp-event{position:absolute;display:flex;flex-direction:column;justify-content:flex-start;align-items:flex-start;padding:1px 3px;border:0;border-left:3px solid #b7fa44;border-radius:3px;background:rgba(60,70,50,.92);color:#eee;font:inherit;font-size:.8em;line-height:1.2;text-align:left;overflow:hidden;cursor:pointer;box-sizing:border-box}" +
      ".glorp-event:hover,.glorp-night:hover,.glorp-sched-chip:hover{filter:brightness(1.25)}.glorp-event-time{opacity:.75}" +
      ".glorp-now{position:absolute;left:0;right:0;height:0;border-top:2px solid #e5484d;pointer-events:none}" +
      ".glorp-sched-detail{position:absolute;left:.5em;right:.5em;bottom:2.4em;z-index:3;max-height:60%;overflow:auto;padding:.5em .7em;border:1px solid rgba(127,127,127,.4);border-radius:4px;background:#1b1b1b;box-shadow:0 2px 8px rgba(0,0,0,.4)}" +
      ".glorp-sched-detail[hidden]{display:none}.glorp-sched-x{float:right;border:0;background:none;color:inherit;opacity:.6;cursor:pointer}" +
      ".glorp-sched-desc{white-space:pre-wrap;word-break:break-word;margin:.4em 0 0}.glorp-sched-films{margin:.3em 0;padding-left:1.2em}" +
      ".glorp-sched-key{flex:none;padding:.3em .5em;margin:0}.glorp-sched-key i{display:inline-block;width:.8em;height:.8em;margin:0 .3em -.05em 0;border-radius:2px}" +
      ".glorp-key-event{background:#b7fa44}.glorp-key-night{background:rgba(232,163,61,.45)}.glorp-key-prime{background:rgba(232,163,61,.8)}" +
      ".glorp-month{flex:1;min-height:0;overflow-y:auto;display:grid;grid-template-columns:repeat(7,minmax(0,1fr));grid-auto-rows:minmax(4.6em,auto);gap:1px;padding:0 .3em}" +
      ".glorp-month-head{font-size:.8em;opacity:.6;text-align:center;padding:.2em 0;align-self:end}" +
      ".glorp-month-cell{display:flex;flex-direction:column;gap:1px;min-width:0;padding:.15em .2em;border:0;border-radius:3px;background:rgba(127,127,127,.1);color:inherit;font:inherit;font-size:.78em;text-align:left;cursor:pointer;overflow:hidden}" +
      ".glorp-month-cell:hover{background:rgba(127,127,127,.2)}.glorp-month-cell.glorp-other-month{opacity:.45}.glorp-month-cell.glorp-today b{color:#b7fa44}" +
      ".glorp-month-event,.glorp-month-night{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding-left:.25em;border-left:2px solid #b7fa44}.glorp-month-night{border-left-color:rgba(232,163,61,.9);color:#f0c27a}" +
      ".glorp-agenda{flex:1;min-height:0;overflow-y:auto;padding:0 .5em}.glorp-agenda-day{margin:.7em 0 .25em;font-size:.85em;font-weight:600;opacity:.75}.glorp-agenda-day.glorp-today{color:#b7fa44;opacity:1}" +
      ".glorp-agenda-row{display:flex;gap:.7em;width:100%;padding:.3em .4em;margin:1px 0;border:0;border-left:3px solid #b7fa44;border-radius:3px;background:rgba(127,127,127,.1);color:inherit;font:inherit;text-align:left;cursor:pointer}" +
      ".glorp-agenda-row:hover{background:rgba(127,127,127,.2)}.glorp-agenda-night{border-left-color:rgba(232,163,61,.9)}" +
      ".glorp-agenda-when{flex:none;min-width:7.5em;white-space:nowrap;font-variant-numeric:tabular-nums}.glorp-agenda-what{flex:1;min-width:0}" +
      ".glorp-agenda-row small{display:block;opacity:.6;font-size:.8em}" +
      ".glorp-movies-filters{display:flex;flex-direction:column;gap:.35em;margin-top:.4em}.glorp-filter-row{display:flex;flex-wrap:wrap;align-items:stretch;gap:.35em}" +
      ".glorp-filter-row .form-control{height:auto;padding:.25em .45em;min-width:0}.glorp-filter-row .btn{padding:.2em .7em;border-radius:4px;white-space:nowrap}.glorp-filter-row .glorp-clear[hidden]{display:none}" +
      ".glorp-how{flex:1 1 9em;width:auto}" +
      ".glorp-seg{display:inline-flex;flex:none;border:1px solid rgba(127,127,127,.45);border-radius:4px;overflow:hidden}" +
      ".glorp-seg button{padding:.2em .7em;border:0;border-left:1px solid rgba(127,127,127,.45);background:none;color:inherit;font:inherit;cursor:pointer}.glorp-seg button:first-child{border-left:0}" +
      ".glorp-seg button:hover{background:rgba(127,127,127,.18)}.glorp-seg button[aria-checked=true]{background:rgba(127,127,127,.35);font-weight:600}" +
      ".glorp-combo{position:relative;flex:1 1 10em;min-width:0}.glorp-combo input{width:100%;box-sizing:border-box;padding-right:1.8em}" +
      ".glorp-combo-x{position:absolute;right:.25em;top:50%;transform:translateY(-50%);padding:0 .3em;border:0;background:none;color:inherit;opacity:.6;cursor:pointer}.glorp-combo-x[hidden]{display:none}" +
      ".glorp-combo-list{position:absolute;left:0;right:0;top:calc(100% + 2px);z-index:30;max-height:15em;overflow-y:auto;padding:2px 0;border:1px solid rgba(127,127,127,.5);border-radius:4px;background:#1b1b1b;box-shadow:0 2px 8px rgba(0,0,0,.4)}" +
      ".glorp-combo-list[hidden]{display:none}.glorp-combo-item{display:flex;justify-content:space-between;gap:.6em;padding:.25em .55em;cursor:pointer}" +
      ".glorp-combo-item:hover,.glorp-combo-item.glorp-active{background:rgba(127,127,127,.25)}.glorp-combo-item[aria-selected=true]{font-weight:600}" +
      ".glorp-combo-count{opacity:.55;font-variant-numeric:tabular-nums}.glorp-combo-none{padding:.3em .55em;margin:0}" +
      ".glorp-movies-find{padding:.4em .5em}.glorp-movies-find input{width:100%;box-sizing:border-box}" +
      ".glorp-movies-list{padding:0 .5em}.glorp-film{padding:.35em 0;border-bottom:1px solid rgba(127,127,127,.2)}" +
      ".glorp-film-title{display:flex;flex-wrap:wrap;align-items:baseline;gap:.4em}.glorp-film .glorp-tag{font-size:.75em}.glorp-film-links{font-size:.85em}" +
      "#chat-glorp-schedule-btn .btn-icon{background:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23fff' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='3' y='4' width='18' height='18' rx='2'/%3E%3Cpath d='M16 2v4M8 2v4M3 10h18'/%3E%3C/svg%3E\") center/contain no-repeat}" +
      // The vote pinned over chat: like a kept mention, above it.
      "#glorp-vote{position:absolute;top:0;left:0;right:0;z-index:6;padding:.35em .6em;background:#151515;border-bottom:1px solid #333;font-size:.9em}#glorp-vote[hidden]{display:none}" +
      "#glorp-vote.glorp-stuck-pin{padding-right:2.4em}.glorp-vote-head{display:flex;align-items:center;gap:.5em;margin-bottom:.25em}.glorp-vote-head .glorp-note{flex:1;min-width:0;margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
      ".glorp-vote-go{padding:.1em .7em;border-radius:4px}.glorp-vote-head .glorp-stuck-close{cursor:pointer;opacity:.6;padding:0 .2em}" +
      ".glorp-vote-opt{position:relative;display:flex;gap:.5em;padding:.1em .35em;margin:1px 0;border-radius:3px;overflow:hidden}" +
      ".glorp-vote-bar{position:absolute;left:0;top:0;bottom:0;background:rgba(232,163,61,.18)}.glorp-vote-lead .glorp-vote-bar{background:rgba(232,163,61,.35)}" +
      ".glorp-vote-name{position:relative;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.glorp-vote-count{position:relative;flex:none;opacity:.75;font-variant-numeric:tabular-nums}" +
      ".glorp-tabs{display:flex;flex-wrap:nowrap;gap:0;flex:1;min-width:0;overflow-x:auto;scrollbar-width:none}" +
      ".glorp-tab{flex:none;padding:.2em .5em;border:0;border-bottom:2px solid transparent;background:none;color:inherit;font:inherit;opacity:.65;cursor:pointer;white-space:nowrap}" +
      ".glorp-tab:hover{opacity:1}.glorp-tab[aria-selected=true]{opacity:1;border-bottom-color:currentColor}" +
      "#glorp-mentions .toolbar h5,#glorp-search .toolbar h5,#glorp-convo .toolbar h5,#glorp-links .toolbar h5{display:flex;align-items:center;gap:.4em}" +
      "#glorp-convo .glorp-convo-form{display:flex;flex-direction:column;gap:.4em;margin:.6em}" +
      "#glorp-convo input.form-control{min-width:0;border-radius:.25em;padding:.3em;box-sizing:border-box;width:100%}" +
      "#glorp-convo .glorp-convo-times{display:flex;gap:.4em}#glorp-convo .glorp-convo-row{display:flex;align-items:center;justify-content:space-between;gap:.4em}" +
      "#glorp-convo .glorp-convo-row label{display:flex;align-items:center;gap:.35em;margin:0;font-weight:normal}" +
      "#glorp-convo .chat-lines{overflow:visible;height:auto}" +
      "#glorp-convo .glorp-mention-line{padding:.15em .6em}#glorp-convo .glorp-convo-mark{background:rgba(183,250,68,.14);box-shadow:inset 3px 0 #b7fa44}" +
      "#glorp-convo .glorp-day{text-align:center;font-size:.85em;opacity:.6;margin:.6em 0 .2em}" +
      "#glorp-convo .glorp-note{opacity:.7;font-size:.9em;margin:.6em}#glorp-convo .glorp-credit{margin:.4em .6em}" +
      "#glorp-convo .glorp-convo-more{text-align:center;opacity:1}" +
      "#glorp-convo .glorp-convo-names{display:flex;align-items:flex-start;gap:.4em}#glorp-convo .glorp-convo-names .glorp-chip{flex:none;margin-top:.3em}" +
      "#glorp-convo .glorp-names-field{flex:1;min-width:0;display:flex;flex-wrap:wrap;align-items:center;gap:.25em;height:auto;min-height:2.1em;border-radius:.25em;padding:.2em .3em;box-sizing:border-box;cursor:text}" +
      "#glorp-convo .glorp-name-chips{display:contents}" +
      "#glorp-convo .glorp-names-input{flex:1;min-width:6em;border:0;outline:0;background:transparent;color:inherit;font:inherit;padding:.1em 0}" +
      ".glorp-name-chip{display:inline-flex;align-items:center;gap:.1em;padding:0 .15em 0 .5em;border-radius:999px;background:rgba(127,127,127,.25);font-size:.9em;line-height:1.6}" +
      ".glorp-name-chip button{border:0;background:none;color:inherit;font:inherit;line-height:1;padding:0 .3em;cursor:pointer;opacity:.7}.glorp-name-chip button:hover{opacity:1}" +
      "#glorp-convo .glorp-convo-warn{margin:0}#glorp-convo .glorp-convo-presets{display:flex;flex-wrap:wrap;gap:.3em}" +
      "#glorp-convo .glorp-convo-times button{flex:none}#glorp-convo [hidden]{display:none !important}" +
      "#glorp-convo .glorp-convo-what{flex:1;min-width:0;font-size:.9em;opacity:.8}#glorp-convo .glorp-convo-pair{display:flex;flex-wrap:wrap;gap:.4em}#glorp-convo .glorp-convo-pair:empty{display:none}" +
      // The window's corner button (into chat, or bigger).
      ".glorp-place-btn{flex:none;border:0;background:none;color:inherit;font:inherit;font-size:1.1em;line-height:1;padding:0 .3em;opacity:.55;cursor:pointer}.glorp-place-btn:hover{opacity:1}.glorp-place-btn[hidden]{display:none}" +
      // Log search's days: under the fields, opened by "Days…"; always shown in the bigger window.
      "#glorp-search .glorp-search-dates{display:none;align-items:center;gap:.4em;font-size:.9em}" +
      "#glorp-search .glorp-search-dates input{flex:1;min-width:0;width:auto;border-radius:.25em;padding:.2em .3em}#glorp-search.glorp-dates-on .glorp-search-dates{display:flex}" +
      "#glorp-search.glorp-dates-on .glorp-search-dates-btn{opacity:1;background:rgba(127,127,127,.25)}#glorp-search .glorp-search-dates-btn{flex:none}" +
      ".glorp-big #glorp-search .glorp-search-dates{display:flex}.glorp-big #glorp-search .glorp-search-dates-btn{display:none}" +
      // Conversation's lines and chat's "More messages below" over their bottom.
      // A list in a wrap of its own, for the bars over its top and bottom.
      ".glorp-lines-wrap{position:relative;flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden}" +
      ".glorp-lines-wrap .glorp-to-top{position:absolute;left:.6em;right:.6em;z-index:6;padding:.25em 0;text-align:center;cursor:pointer;border-radius:.25em;background:#222;" +
        "top:-2.5em !important;bottom:auto !important;opacity:0 !important;pointer-events:none;transition:top 250ms,opacity 250ms}" +
      ".glorp-lines-wrap.glorp-scrolled .glorp-to-top{top:.3em !important;opacity:1 !important;pointer-events:auto}" +
      ".glorp-lines-wrap .glorp-to-top.glorp-to-bottom{top:auto !important;bottom:-2.5em !important}.glorp-lines-wrap.glorp-scrolled .glorp-to-top.glorp-to-bottom{top:auto !important;bottom:.3em !important}" +
      // Every tab alike: a row of fields and its button, then a row of chips, the order switch at its end.
      ".glorp-finder-form{display:flex;flex-direction:column;gap:.4em;margin:.6em}.glorp-finder-row{display:flex;gap:.4em}" +
      ".glorp-finder-row input{flex:1;min-width:0;border-radius:.25em;padding:.3em}.glorp-finder-row .btn{flex:none}" +
      ".glorp-menu .glorp-chips{display:flex;flex-wrap:wrap;align-items:center;gap:.3em}.glorp-chips>.glorp-order-slot{margin-left:auto}" +
      "#glorp-links .glorp-link-filters{padding:.6em .6em 0}" +
      ".glorp-order-slot{display:inline-flex;flex:none}.glorp-order{display:inline-flex;align-items:center;gap:.3em;opacity:.9}" +
      ".glorp-order-icon{display:inline-block;width:1em;height:1em;background:currentColor;-webkit-mask:" + ORDER_ICON + " center/contain no-repeat;mask:" + ORDER_ICON + " center/contain no-repeat}" +
      ".glorp-order-down .glorp-order-icon{transform:rotate(180deg)}" +
      "#glorp-convo .glorp-convo-newest{z-index:5}#glorp-convo .glorp-convo-lines:not(.chat-unpinned) .glorp-convo-newest{opacity:0;pointer-events:none}" +
      // Wide enough, Conversation puts its form beside the lines.
      "@container (min-width: 640px){" +
        "#chat.glorp-big #glorp-convo .chat-menu-inner{display:grid;grid-template-columns:minmax(15em,19em) minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto}" +
        ".glorp-big #glorp-convo .toolbar,.glorp-big #glorp-convo .glorp-credit{grid-column:1/3}" +
        ".glorp-big #glorp-convo .glorp-convo-form{grid-column:1;grid-row:2;align-self:start;overflow-y:auto;max-height:100%}" +
        ".glorp-big #glorp-convo .glorp-convo-lines{grid-column:2;grid-row:2;border-left:1px solid rgba(127,127,127,.2)}" +
        ".glorp-big #glorp-convo .glorp-convo-row{flex-direction:column;align-items:flex-start}" +
      "}" +
      ".glorp-big .glorp-mention-line{white-space:normal}" +
      // Pictures loading above the line you're reading don't push it away (chat turns this off for its own lines).
      "#glorp-mentions-list,#glorp-search-list,#glorp-convo-list{overflow-anchor:auto !important}" +
      // Links bigger: a grid of cards, days and notes across it.
      "@container (min-width: 560px){" +
        "#chat.glorp-big #glorp-links-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(17em,1fr));gap:.6em;padding:.6em;align-items:start}" +
        "#chat.glorp-big #glorp-links-list>:not(.glorp-link-post){grid-column:1/-1}" +
        "#chat.glorp-big #glorp-links-list>.glorp-link-post{margin:0;padding:.5em .6em;border:1px solid rgba(127,127,127,.25);border-radius:.5em;white-space:normal;min-width:0}" +
        "#chat.glorp-big #glorp-links-list>.glorp-link-post .glorp-inline-row{max-width:100%}#chat.glorp-big #glorp-links-list>.glorp-link-post :is(img,video,iframe){max-width:100%}" +
      "}" +
      // Name suggestions, as chat's own over its message box.
      ".glorp-suggest{position:absolute;z-index:11;margin:0;padding:.2em 0;list-style:none;max-height:14em;overflow-y:auto;background:inherit;border:1px solid rgba(127,127,127,.4);border-radius:.4em;box-shadow:0 4px 14px rgba(0,0,0,.45)}" +
      ".glorp-suggest-item{padding:.25em .8em;cursor:pointer;white-space:nowrap}.glorp-suggest-item:hover{background:rgba(127,127,127,.15)}.glorp-suggest-item.active{background:rgba(127,127,127,.3)}" +
      // When each line was said matters here, whatever chat's own timestamp setting.
      "#glorp-mentions .glorp-mention-line .time,#glorp-search .glorp-mention-line .time,#glorp-convo .glorp-mention-line .time{display:inline !important;opacity:.55;font-size:.85em}" +
      "#glorp-mentions .glorp-mention-line .user,#glorp-search .glorp-mention-line .user,#glorp-convo .glorp-mention-line .user{cursor:pointer}" +
      "#glorp-links .glorp-link-post>.user{cursor:pointer}" +
      ".glorp-mention-line .glorp-name{cursor:pointer;text-decoration:underline dotted;text-underline-offset:2px}.glorp-mention-line .glorp-name:hover{text-decoration-style:solid}" +
      ".glorp-menu .chat-menu-inner{position:relative}" +
      ".glorp-nick-menu{position:absolute;z-index:10;min-width:200px;background:#1b1b1b;border:1px solid #333;border-radius:.4em;box-shadow:0 4px 14px rgba(0,0,0,.5);padding:.3em 0;display:flex;flex-direction:column}" +
      ".glorp-nick-menu .glorp-nick-title{padding:.3em .8em;font-weight:600;opacity:.8}" +
      ".glorp-nick-menu button{background:none;border:0;color:inherit;font:inherit;text-align:left;padding:.4em .8em;cursor:pointer}.glorp-nick-menu button:hover{background:rgba(127,127,127,.18)}" +
      // The paperclip, where the site puts its sub-only mark (moved over beside it).
      "#chat-input-control{padding-right:2.1em !important}" +
      "#chat-glorp-upload-btn{position:absolute;top:.6em;right:.3em;width:1.5em;height:1.5em;cursor:pointer}" +
      "#chat-input-wrap:has(#chat-glorp-upload-btn) #chat-input-subonly{right:1.9em}" +
      "#chat-glorp-upload-btn .btn-icon{opacity:.6;background:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23fff' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48'/%3E%3C/svg%3E\") center/contain no-repeat}" +
      "#chat-glorp-upload-btn:hover .btn-icon{opacity:1}" +
      "#glorp-names .toolbar h5{display:flex;align-items:center;gap:.5em}#glorp-names .toolbar h5 .glorp-synced{margin-right:auto}" +
      "#glorp-names .glorp-note{opacity:.7;font-size:.9em;margin:.6em}#glorp-names .glorp-credit{margin:.4em .6em}" +
      "#glorp-names .glorp-names-add{display:flex;gap:.4em;margin:.6em}#glorp-names input.form-control{min-width:0;flex:1;border-radius:.25em;padding:.3em;box-sizing:border-box}" +
      "#glorp-names input.glorp-name-icon{flex:0 0 4.5em;width:4.5em;text-align:center}" +
      "#glorp-names .glorp-name-row{display:flex;align-items:center;gap:.6em;padding:.25em .6em}#glorp-names .glorp-name-row:hover{background:rgba(127,127,127,.12)}" +
      "#glorp-names .glorp-name-nick{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}" +
      // Lucide's link (ISC), white strokes as the site's own icons.
      "#chat-glorp-links-btn .btn-icon{background:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23fff' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71'/%3E%3Cpath d='M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'/%3E%3C/svg%3E\") center/contain no-repeat}" +
      "#glorp-links .glorp-link-filters{padding:.3em .5em 0}#glorp-links .glorp-chips{display:flex;flex-wrap:wrap;gap:.3em;margin-bottom:.35em}" +
      ".glorp-chip{font:inherit;font-size:.85em;padding:.2em .6em;border-radius:999px;border:1px solid rgba(127,127,127,.35);background:transparent;color:inherit;cursor:pointer;opacity:.75}" +
      ".glorp-chip.on{opacity:1;background:rgba(127,127,127,.25);border-color:rgba(127,127,127,.6)}.glorp-chip:hover{opacity:1}" +
      "#glorp-links .toolbar h5{display:flex;align-items:center;gap:.5em}#glorp-links .toolbar h5>span{flex:1}" +
      ".glorp-refresh{flex:none;border:0;background:none;color:inherit;font:inherit;font-size:1.15em;line-height:1;padding:0 .3em;opacity:.55;cursor:pointer}.glorp-refresh:hover{opacity:1}" +
      "#glorp-links .chat-lines{overflow:visible;height:auto}" +
      ".glorp-nsfw-cover{font:inherit;font-size:.9em;padding:.6em .8em;border-radius:6px;border:0;background:rgba(127,127,127,.15);color:#ffab4a;cursor:pointer}" +
      ".glorp-reaction{font:inherit;border:0;color:inherit;cursor:pointer}" +
      ".glorp-replies{margin:.2em 0 .2em .8em;border-left:2px solid rgba(127,127,127,.35);padding-left:.4em}.glorp-replies .glorp-mention-line{cursor:default;padding:.1em .3em}" +
      "#glorp-links .glorp-link-post{padding:.3em .6em}" +
      ".glorp-reactions{display:flex;flex-wrap:wrap;gap:.35em;margin-top:.3em;font-size:.9em}" +
      ".glorp-reaction{display:inline-flex;align-items:center;gap:.25em;padding:.1em .45em;border-radius:999px;background:rgba(127,127,127,.15)}" +
      // Pictures and posts under a message: no wider than chat, no taller than a few lines.
      ".glorp-inline-row{display:flex;flex-wrap:wrap;gap:.4em;margin:.3em 0 .15em}" +
      ".glorp-inline{display:block;max-width:100%;text-decoration:none !important;color:inherit !important}" +
      ".glorp-inline-img{display:block;max-width:100%;max-height:220px;border-radius:6px}" +
      ".glorp-inline-post{padding:.45em .6em;border-radius:6px;background:rgba(127,127,127,.15);max-width:26em}" +
      ".glorp-inline-post .glorp-inline-author span{opacity:.7}" +
      ".glorp-inline-text{white-space:pre-wrap;margin:.2em 0;display:-webkit-box;-webkit-line-clamp:6;-webkit-box-orient:vertical;overflow:hidden}" +
      ".glorp-inline-post .glorp-inline-img{margin-top:.3em;max-height:200px}" +
      ".glorp-lt-rest{opacity:.75}" +
      ".glorp-lt-mark{display:inline-block;width:1em;height:1em;vertical-align:-.15em;margin-right:.3em;-webkit-mask:center/contain no-repeat;mask:center/contain no-repeat}" +
      linkMarkCss() +
      ".glorp-yt-card{width:26em;max-width:100%;box-sizing:border-box}" +
      ".glorp-yt-thumb{display:block;width:100%;aspect-ratio:16/9;border:0;border-radius:6px;margin-bottom:.35em}" +
      ".glorp-yt-thumb{background:#000 center/cover no-repeat;cursor:pointer;position:relative}" +
      ".glorp-yt-play{position:absolute;left:50%;top:50%;width:3.2em;height:2.2em;margin:-1.1em 0 0 -1.6em;border-radius:.6em;background:rgba(0,0,0,.7)}" +
      ".glorp-yt-play::after{content:\"\";position:absolute;left:1.25em;top:.6em;border-style:solid;border-width:.5em 0 .5em .85em;border-color:transparent transparent transparent #fff}" +
      ".glorp-yt-thumb:hover .glorp-yt-play{background:#e00}" +
      ".glorp-reddit-sub{font-size:.85em;opacity:.75}.glorp-reddit-by{font-size:.85em;opacity:.7;margin-top:.15em}" +
      ".glorp-inline-video{position:relative;display:inline-block;cursor:pointer}" +
      ".glorp-inline-video .glorp-inline-img{max-height:160px}" +
      ".glorp-video-play{position:absolute;left:50%;top:50%;width:2.6em;height:2.6em;margin:-1.3em 0 0 -1.3em;border-radius:50%;background:rgba(0,0,0,.65)}" +
      ".glorp-video-play::after{content:\"\";position:absolute;left:1em;top:.75em;border-style:solid;border-width:.55em 0 .55em .9em;border-color:transparent transparent transparent #fff}" +
      ".glorp-inline-video:hover .glorp-video-play{background:rgba(0,0,0,.85)}" +
      ".glorp-video-badge{position:absolute;left:.4em;bottom:.4em;font-size:.75em;padding:0 .35em;border-radius:3px;background:rgba(0,0,0,.75);color:#eee}" +
      ".glorp-video-plain{display:flex;align-items:center;gap:.6em;padding:.5em .75em;border-radius:6px;background:rgba(127,127,127,.15);min-width:13em}" +
      ".glorp-video-plain b{display:block;font-weight:600}.glorp-video-plain small{opacity:.7}" +
      // A picture from a site off chat's list, waiting to be asked for (Picture sites).
      ".glorp-inline-ask{display:flex;flex-wrap:wrap;align-items:center;gap:.4em .8em;padding:.45em .7em;border-radius:6px;background:rgba(127,127,127,.15);max-width:26em;box-sizing:border-box}" +
      ".glorp-ask-text{flex:1 1 12em;min-width:0}.glorp-ask-text b{display:block;font-weight:600}.glorp-ask-text small{display:block;opacity:.7;font-size:.85em}" +
      ".glorp-ask-buttons{display:flex;flex-wrap:wrap;gap:.35em}" +
      ".glorp-ask-btn{font:inherit;font-size:.85em;line-height:1.3;padding:.2em .65em;border-radius:4px;border:1px solid rgba(127,127,127,.45);background:transparent;color:inherit;cursor:pointer;white-space:nowrap}" +
      ".glorp-ask-btn:hover,.glorp-ask-btn:focus-visible{background:rgba(127,127,127,.25);border-color:rgba(127,127,127,.7)}" +
      ".glorp-video-icon{width:1.5em;height:1.5em;flex:none;background:currentColor;opacity:.75;-webkit-mask:" + VIDEO_ICON + " center/contain no-repeat;mask:" + VIDEO_ICON + " center/contain no-repeat}" +
      ".glorp-yt-card{cursor:pointer}" +
      "#glorp-search .chat-lines{overflow:visible;height:auto}" +
      "#glorp-search .glorp-mention-line{cursor:pointer;padding:.15em .6em}#glorp-search .glorp-mention-line:hover{background:rgba(127,127,127,.12)}" +
      "#glorp-search .glorp-day{text-align:center;font-size:.85em;opacity:.6;margin:.6em 0 .2em}" +
      "#glorp-search .glorp-note{opacity:.7;font-size:.9em;margin:.6em}#glorp-search .glorp-credit{margin:.4em .6em}" +
      "#glorp-mentions .chat-menu-inner{display:flex;flex-direction:column}" +
      "#glorp-mentions .chat-lines{overflow:visible;height:auto}" +
      "#glorp-mentions .glorp-mention-line{cursor:pointer;padding:.15em .6em}#glorp-mentions .glorp-mention-line:hover{background:rgba(127,127,127,.12)}" +
      "#glorp-mentions .glorp-hit{font-weight:600;text-decoration:underline;text-underline-offset:2px}" +
      // Lines in Glorp's windows (Mentions, Log search, Conversation, Links) are logs, not live
      // chat: the eye's dimming of other streams' chat, and any hiding of it, never reaches them.
      ".glorp-menu .msg-chat{opacity:1!important}" +
      "#glorp-mentions .glorp-day{text-align:center;font-size:.85em;opacity:.6;margin:.6em 0 .2em}" +
      "#glorp-mentions .glorp-note{opacity:.7;font-size:.9em;margin:.6em}#glorp-mentions .glorp-credit{margin:.4em .6em}" +
      "#glorp-names .glorp-synced{font-size:.8em;font-weight:normal;color:#777}" +
      // One size for every button in Glorp's menus; the secondary ones are plainer and a little smaller.
      ".glorp-menu .btn{display:inline-block;box-sizing:border-box;height:auto;font-size:1em;line-height:1.4;background:#222;color:#dedede;border:1px solid #333;border-radius:.25em;padding:.35em .8em;cursor:pointer;text-decoration:none}" +
      ".glorp-menu .btn:disabled{opacity:.5;cursor:default}" +
      ".glorp-menu .btn.glorp-secondary{background:transparent;font-size:.85em;padding:.25em .7em;color:#aaa}" +
      ".glorp-menu .btn:hover{background:#333}" +
      ".glorp-menu .scrollable{scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.4) transparent}" +
      // In the site's user menu: your icon for them, and chat's tag.
      "#glorp-userinfo h5{border-bottom:none !important}" +
      "#glorp-userinfo .glorp-choices{display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:.25em;padding:0 .6em .5em}" +
      "#glorp-userinfo .glorp-choice{width:100%;height:auto;aspect-ratio:1;display:inline-flex;align-items:center;justify-content:center;border-radius:.5em;background:rgba(127,127,127,.18);cursor:pointer;border:2px solid transparent;font-size:1em;padding:0}" +
      "#glorp-userinfo .glorp-choice.picked{border-color:currentColor}" +
      "#glorp-userinfo .glorp-swatch{border-radius:.45em;box-shadow:inset 0 0 0 1px rgba(127,127,127,.5)}" +
      "#glorp-userinfo .glorp-tagrow{display:flex;gap:.4em;padding:0 .6em .6em;align-items:center}" +
      "#glorp-userinfo .glorp-tagrow input{flex:1;min-width:0;border-radius:9999px;padding:.3em .7em}" +
      // Log search, Mentions and Conversation: on one line where they fit, else wrapping, never cut off.
      "#glorp-userinfo .glorp-logrow{flex-wrap:wrap}#glorp-userinfo .glorp-logrow .btn{flex:1 1 auto;min-width:0;white-space:nowrap}" +
      "#glorp-userinfo .btn{border-radius:9999px;padding:.3em .9em}" +
      "#glorp-stuck{position:absolute;top:0;left:0;right:0;z-index:5;background:inherit;border-bottom:1px solid #333;display:flex;align-items:flex-start}#glorp-stuck[hidden]{display:none}" +
      "#glorp-stuck .glorp-stuck-line{flex:1;min-width:0}#glorp-stuck .glorp-stuck-close{cursor:pointer;padding:.3em .6em;opacity:.6}#glorp-stuck.glorp-stuck-pin{padding-right:2.2em}";
    document.head.appendChild(style);

    var button = el("a", { id: "chat-glorp-btn", "class": "chat-tool-btn", tip: "Glorp", "aria-label": "Glorp" }, [el("i", { "class": "btn-icon" })]);
    groups[1].insertBefore(button, groups[1].firstChild);
    buildPanel();
    mentionsButton = el("a", { id: "chat-glorp-mentions-btn", "class": "chat-tool-btn", tip: "Mentions, log search and conversations", "aria-label": "Mentions, log search and conversations" }, [el("i", { "class": "btn-icon" })]);
    var whisper = document.getElementById("chat-whisper-btn");
    if (whisper && whisper.parentNode === groups[0]) groups[0].insertBefore(mentionsButton, whisper.nextSibling);
    else groups[0].appendChild(mentionsButton);
    buildMentions();
    buildSearch();
    buildConvo();
    mentionsButton.addEventListener("click", function (e) { e.stopPropagation(); toggleFinder(); });
    linksButton = el("a", { id: "chat-glorp-links-btn", "class": "chat-tool-btn", tip: "Links", "aria-label": "Links" }, [el("i", { "class": "btn-icon" })]);
    groups[0].insertBefore(linksButton, mentionsButton.nextSibling);
    buildLinks();
    linksButton.addEventListener("click", function (e) { e.stopPropagation(); toggleLinks(); });
    scheduleButton = el("a", { id: "chat-glorp-schedule-btn", "class": "chat-tool-btn", tip: "Schedule and movies", "aria-label": "Schedule and movies" }, [el("i", { "class": "btn-icon" })]);
    groups[0].insertBefore(scheduleButton, linksButton.nextSibling);
    buildSchedule();
    scheduleButton.addEventListener("click", function (e) { e.stopPropagation(); toggleSchedule(); });
    // Name icons open from Glorp's settings (Appearance); their menu is still chat's.
    buildNames();
    mountUploadButton();
    button.addEventListener("click", function (e) {
      e.stopPropagation();
      showSettings(!panel.classList.contains("active"));
    });
    watchEscape();
    ["chat-emoticon-btn", "chat-whisper-btn", "chat-settings-btn", "chat-users-btn"].forEach(function (id) {
      var b = document.getElementById(id);
      if (b) b.addEventListener("click", function () { if (panel.classList.contains("active")) showSettings(false); closeMentions(); });
    });
    var output = document.getElementById("chat-output-frame");
    if (output) output.addEventListener("click", function () { closeMentions(); });

    // The sticky mention bar, over the top of chat.
    stuck = el("div", { id: "glorp-stuck", hidden: "" }, [
      el("div", { "class": "glorp-stuck-line" }),
      el("span", { "class": "glorp-stuck-close", tip: "Close", text: "✕", onclick: function () { closedMention = latestMention; stuck.hidden = true; } }),
    ]);
    vote.el = el("div", { id: "glorp-vote", hidden: "", role: "status" });
    if (output) { output.style.position = output.style.position || "relative"; output.appendChild(vote.el); output.appendChild(stuck); }
    openVotes();
    var pinnedFrame = document.getElementById("chat-pinned-message");
    if (pinnedFrame) new MutationObserver(placeSticky).observe(pinnedFrame, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });

    // New lines: name icons, pictures, link titles, and mentions of you to keep in view.
    // Main chat's, and each whisper conversation's: chat-gui gives a conversation a
    // window of its own (.chat-output beside main chat's), made when it's first opened,
    // its lines loaded then and added as they come, and dropped when it's closed.
    function fresh(n) {
      if (n.nodeType === 1 && n.classList.contains("msg-broadcast")) voteFromLine(n);
      if (n.nodeType !== 1 || !n.classList.contains("msg-chat")) return;
      hideLine(n);
      if (n.classList.contains("msg-user")) { markWatching(n); soundFor(n); decorate(n); radioMark(n); inline(n); if (titlesOn()) n._glorpFresh = true; titleLinks(n); }
      if (n.classList.contains("msg-highlight") && n.classList.contains("msg-user") && !n.classList.contains("glorp-hidden") && !n.closest(".chat-output-whisper")) latestMention = n;
    }
    var seen = new MutationObserver(function (records) {
      records.forEach(function (r) { r.addedNodes.forEach(fresh); });
      var main = document.querySelector("#chat-win-main > .chat-lines");
      if (main && records.some(function (r) { return r.target === main; })) spareChatsList(main);
      checkSticky();
    });
    /**
     * Glorp's own lines in main chat (the update notice, the radio's) go before chat-gui
     * trims them. chat-gui trims its list of messages by the number of lines on screen
     * (ChatWindow.cleanup), so each line of Glorp's it trimmed cost its list one message
     * more: over hours of radio notes and a short maxlines its list ran down to the newest
     * line, and every re-marking of runs (updateMessages, which compares the list's first
     * message with the newest when there's none before it) took that line's name. Kept
     * a few lines clear of the trim; one look at the oldest lines per batch of new ones.
     * Only when chat-gui still trims by itself: Glorp's own trim (watchRuns' page script)
     * takes each message out of the list with its line.
     */
    function spareChatsList(lines) {
      if (document.documentElement.hasAttribute("data-glorp-lines")) return;
      var max = Number(chatSetting("maxlines")) || 250, n = lines.children.length;
      var reach = n - max + 10;
      for (var i = 0; i < reach && i < n; i++) {
        var l = lines.children[i];
        if (l && /(^|\s)glorp-/.test(l.className)) { l.remove(); i--; n--; reach--; runStats.spared++; }
      }
    }
    function watchWindow(out) {
      var lines = out && out.nodeType === 1 && out.classList.contains("chat-output") && out.querySelector(":scope > .chat-lines");
      if (!lines || lines._glorpWatched) return;
      lines._glorpWatched = true;
      seen.observe(lines, { childList: true });
      // chat-gui marks runs again over its whole list (on a settings change, UPDATEUSER),
      // and its list holds lines that aren't in the window: a pinned message is added
      // like a line, then moved to the pin bar, so its writer's next line runs on from
      // it. A line whose run mark changed is worked out again. Class changes inside
      // lines (emotes) come through too; each is one class check.
      if (out.id === "chat-win-main") new MutationObserver(function (records) {
        records.forEach(function (r) {
          var l = r.target;
          if (l.parentNode !== lines) return;
          if (/(^|\s)msg-continue(\s|$)/.test(r.oldValue || "") !== l.classList.contains("msg-continue")) markRunHead(l);
        });
      }).observe(lines, { subtree: true, attributes: true, attributeFilter: ["class"], attributeOldValue: true });
      // A conversation's window may already hold lines when it's seen.
      if (out.classList.contains("chat-output-whisper")) Array.prototype.forEach.call(lines.children, fresh);
    }
    var watchLines = function () {
      var lines = document.querySelector("#chat-output-frame .chat-lines");
      if (!lines) return setTimeout(watchLines, 500);
      var frame = document.getElementById("chat-output-frame");
      new MutationObserver(function (records) {
        records.forEach(function (r) { r.addedNodes.forEach(watchWindow); });
      }).observe(frame, { childList: true });
      Array.prototype.forEach.call(frame.children, watchWindow);
      lines.addEventListener("scroll", checkSticky, { passive: true });
      // Lines already there came in with the setting as it is now.
      if (titlesOn()) lines.querySelectorAll(":scope > .msg-user").forEach(function (m) { m._glorpFresh = true; });
      hideAll();
      decorateAll();
      followChat();
      watchScrolling();
      watchRuns();
      watchCombos();
    };
    watchLines();
    watchEye();
    watchPaste();
    watchDrop();
    watchDraft();
    watchCopy();
    watchUserInfo();
    watchLinks();
    watchPreviewClicks();
    chatMounted = true;
    apply();
    syncSoon();
    keepSyncing();
    if (autoCheck()) checkUpdate().then(function (isNewer) { if (isNewer) tellChat(); }).catch(function () {});
    keepCheckingUpdates();
    tellCountOnce();
    keepCheckingNotices();
    watchPlayers();
    watchPlayerFiles();
    watchPlayerKeys();
    return true;
  }

  listenToChatSocket();
  function begin() {
  load().then(guard("start", function () {
    diag("start", "Glorp " + installed + " on " + location.pathname + (window.top === window ? "" : " (in a frame)"));
    loadHostsRemote();
    applyPreferKick();
    watchAutoOpen();
    // Tooltips on this page, and on bigscreen's around chat's frame if its own Glorp hasn't yet.
    watchTips(document);
    try { if (window.top !== window && window.top.location.hostname === location.hostname) watchTips(window.top.document); } catch (e) { /* another site's page */ }
    // The theme on every page of the site (bigscreen's header and chat column too), not only in chat.
    (document.head || document.documentElement).appendChild(themeStyle);
    (document.head || document.documentElement).appendChild(lookStyle);
    (document.head || document.documentElement).appendChild(overlayStyle);
    applyTheme();
    applyOverlay();
    // A change made in chat's Glorp panel (another frame) or another tab shows here at once.
    if (typeof GM_addValueChangeListener !== "undefined") {
      // What's stored now, not [after]: a write of this page's may have come since.
      GM_addValueChangeListener("glorp", guard("settings from another page", function (name, before, after, remote) {
        if (!remote) return;
        saving.then(function () { return GM.getValue("glorp", null); }).then(guard("settings from another page", function (saved) {
          if (!saved || typeof saved !== "object") return;
          adoptState(saved);
          apply();
        }));
      }));
    }
    if (typeof GM_registerMenuCommand !== "undefined") {
      GM_registerMenuCommand("Check for updates", function () {
        checkUpdate().then(function (isNewer) {
          if (isNewer) window.open(SCRIPT_URL, "_blank");
          else alert("Glorp userscript is up to date (" + installed + ").");
        }).catch(function () { alert("Couldn't check for updates. Try again in a bit."); });
      });
    }
    // Bigscreen's bar is drawn by the site's own script, a moment after load.
    var barTries = 0;
    var tryBar = guard("bigscreen bar", function () {
      var bar = mountOverlayButton();
      if (!embedList && window.top !== window) watchEmbedList();
      if ((bar && (embedList || window.top === window)) || ++barTries > 60) return;
      setTimeout(tryBar, 500);
    });
    tryBar();
    // The chat (on its own page, or in bigscreen's frame) is ready a little after load.
    var tries = 0;
    var tryMount = guard("chat", function () {
      if (mountChat() || ++tries > 60) return;
      setTimeout(tryMount, 500);
    });
    tryMount();
  }));
  }
  // The script starts with the page (document-start) only to listen to chat's socket;
  // the rest waits until the page is read, as it always did.
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", begin, { once: true });
  else begin();
})();
