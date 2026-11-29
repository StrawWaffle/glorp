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

  function start() { Array.prototype.forEach.call(document.querySelectorAll("figure[data-switch]"), setUp); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
