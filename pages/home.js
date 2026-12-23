// The homepage's picture switches. Each <figure data-switch> holds its default
// picture, a hidden row of option groups and a hidden list of the other pictures
// (<li data-key="group=value group=value" data-src data-w data-h data-alt>).
// Without this script the default picture shows and the options stay hidden.
// A picture is fetched only when its options are picked.
(function () {
  "use strict";

  function setUp(fig) {
    var img = fig.querySelector(".stage img");
    var opts = fig.querySelector(".opts");
    if (!img || !opts) return;
    var groups = Array.prototype.slice.call(opts.querySelectorAll("[data-group]"));
    var shots = {};
    Array.prototype.forEach.call(fig.querySelectorAll(".shots li"), function (li) {
      shots[li.getAttribute("data-key")] = li;
    });
    var names = groups.map(function (g) { return g.getAttribute("data-group"); });
    var state = {};
    groups.forEach(function (g) {
      var on = g.querySelector('[aria-pressed="true"]') || g.querySelector("button");
      state[g.getAttribute("data-group")] = on.getAttribute("data-value");
    });

    function key(s) { return names.map(function (n) { return n + "=" + s[n]; }).join(" "); }
    // Whether some picture has [value] for [group] with the groups before it as they are.
    function possible(group, value) {
      var i = names.indexOf(group);
      return Object.keys(shots).some(function (k) {
        var parts = k.split(" ");
        if (parts[i] !== group + "=" + value) return false;
        for (var j = 0; j < i; j++) if (parts[j] !== names[j] + "=" + state[names[j]]) return false;
        return true;
      });
    }
    // After a pick, each later group keeps its value where it can, else takes its first possible one.
    function settle(from) {
      for (var i = from + 1; i < names.length; i++) {
        var n = names[i];
        if (possible(n, state[n])) continue;
        var first = Array.prototype.filter.call(groups[i].querySelectorAll("button"), function (b) {
          return possible(n, b.getAttribute("data-value"));
        })[0];
        if (first) state[n] = first.getAttribute("data-value");
      }
    }
    function paint() {
      groups.forEach(function (g) {
        var n = g.getAttribute("data-group");
        Array.prototype.forEach.call(g.querySelectorAll("button"), function (b) {
          var v = b.getAttribute("data-value");
          b.setAttribute("aria-pressed", String(state[n] === v));
          b.disabled = !possible(n, v);
        });
      });
    }
    var want = 0;
    function show() {
      var li = shots[key(state)];
      if (!li) return;
      var src = li.getAttribute("data-src");
      if (img.getAttribute("src") === src) return;
      var mine = ++want;
      var next = new Image();
      next.onload = function () {
        if (mine !== want) return; // a later pick won
        img.src = src;
        img.width = +li.getAttribute("data-w");
        img.height = +li.getAttribute("data-h");
        img.alt = li.getAttribute("data-alt");
        fig.classList.remove("loading");
      };
      next.onerror = function () { if (mine === want) fig.classList.remove("loading"); };
      fig.classList.add("loading");
      next.src = src;
    }

    groups.forEach(function (g, i) {
      g.addEventListener("click", function (e) {
        var b = e.target.closest("button");
        if (!b || b.disabled) return;
        state[g.getAttribute("data-group")] = b.getAttribute("data-value");
        settle(i);
        paint();
        show();
      });
    });
    paint();
    opts.hidden = false;
  }

  // A "copy link" button beside each section's heading. The link is the page's
  // address with the section's id, and the address bar takes it too.
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var t = document.createElement("textarea");
      t.value = text;
      t.setAttribute("readonly", "");
      t.style.position = "fixed";
      t.style.opacity = "0";
      document.body.appendChild(t);
      t.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { /* stays false */ }
      document.body.removeChild(t);
      if (ok) resolve(); else reject();
    });
  }

  function addLink(section) {
    var h = section.querySelector("h2, h3");
    if (!h) return;
    var id = section.id;
    var b = document.createElement("button");
    b.type = "button";
    b.className = "copy-link";
    b.textContent = "Copy link";
    b.setAttribute("aria-label", "Copy link to " + h.textContent);
    var timer;
    b.addEventListener("click", function () {
      var url = location.origin + location.pathname + "#" + id;
      try { history.replaceState(null, "", "#" + id); } catch (e) { /* only the address bar */ }
      function say(words) {
        b.textContent = words;
        clearTimeout(timer);
        timer = setTimeout(function () { b.textContent = "Copy link"; }, 1800);
      }
      copyText(url).then(function () { say("Copied"); }, function () { say("Couldn't copy"); });
    });
    h.appendChild(document.createTextNode(" "));
    h.appendChild(b);
  }


  // Home's device picker: shows the panel for one device, picked from the
  // browser at first. Without this script all three panels show.
  function setUpPicker(pick) {
    var panels = document.querySelectorAll(".get[data-device]");
    var buttons = pick.querySelectorAll("button[data-device]");
    // Parts of the page about one device only (the battery tests are the Android app's).
    var only = document.querySelectorAll("[data-for]");
    function choose(device) {
      Array.prototype.forEach.call(panels, function (p) { p.hidden = p.getAttribute("data-device") !== device; });
      Array.prototype.forEach.call(only, function (p) { p.hidden = p.getAttribute("data-for") !== device; });
      Array.prototype.forEach.call(buttons, function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-device") === device)); });
    }
    var ua = navigator.userAgent;
    var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    var hash = location.hash.slice(1);
    var start = hash === "app" || hash === "battery" ? "android" : hash === "userscript" ? "computer" : hash === "iphone" ? "iphone"
      : ios ? "iphone" : /Android/.test(ua) ? "android" : "computer";
    Array.prototype.forEach.call(buttons, function (b) {
      b.addEventListener("click", function () { choose(b.getAttribute("data-device")); });
    });
    choose(start);
    pick.hidden = false;
  }

  // Copy buttons beside an address.
  function setUpCopy(b) {
    var timer;
    b.addEventListener("click", function () {
      function say(words) {
        b.textContent = words;
        clearTimeout(timer);
        timer = setTimeout(function () { b.textContent = "Copy"; }, 1800);
      }
      copyText(b.getAttribute("data-copy")).then(function () { say("Copied"); }, function () { say("Couldn't copy"); });
    });
    b.hidden = false;
  }

  // Links to the old one-page home's sections go to the page that has them now.
  var MOVED = {
    "chat-over": "android/", themes: "android/", "link-titles": "android/", pictures: "android/",
    warnings: "android/", "other-streams": "android/", uploads: "android/", "name-icons": "android/",
    tools: "android/", radio: "android/", looks: "android/", streams: "android/", sideways: "android/",
    previews: "android/", notifications: "android/", "sign-in": "android/",
    "settings-us": "userscript/", "players-us": "userscript/", bigscreen: "userscript/", "as-it-is": ""
  };
  function moved() {
    if (!document.body.hasAttribute("data-home")) return false;
    var id = location.hash.slice(1);
    if (!Object.prototype.hasOwnProperty.call(MOVED, id) || document.getElementById(id)) return false;
    location.replace(MOVED[id] ? MOVED[id] + "#" + id : "#faq");
    return true;
  }

  function start() {
    if (moved()) return;
    Array.prototype.forEach.call(document.querySelectorAll("figure[data-switch]"), setUp);
    Array.prototype.forEach.call(document.querySelectorAll("section.panel[id]:not(.get)"), addLink);
    var pick = document.querySelector(".pick");
    if (pick) setUpPicker(pick);
    Array.prototype.forEach.call(document.querySelectorAll("button[data-copy]"), setUpCopy);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
