// System, light or dark for Glorp's pages, kept in this browser. Runs in the
// head, so the page never shows in the wrong colours first.
(function () {
  "use strict";
  var KEY = "glorp-theme";
  var root = document.documentElement;
  function saved() {
    try { return localStorage.getItem(KEY) || "system"; } catch (e) { return "system"; }
  }
  function apply(choice) {
    if (choice === "light" || choice === "dark") root.setAttribute("data-theme", choice);
    else root.removeAttribute("data-theme");
  }
  apply(saved());

  // In every [data-theme-slot] (the pages' top bar and its menu), else in the corner.
  document.addEventListener("DOMContentLoaded", function () {
    var slots = Array.prototype.slice.call(document.querySelectorAll("[data-theme-slot]"));
    var all = [];
    function mark(choice) {
      all.forEach(function (x) { x[1].setAttribute("aria-pressed", String(x[0] === choice)); });
    }
    function make(where) {
      var group = document.createElement("div");
      group.className = "theme-switch";
      group.setAttribute("role", "group");
      group.setAttribute("aria-label", "Colours");
      [["system", "System"], ["light", "Light"], ["dark", "Dark"]].forEach(function (o) {
        var b = document.createElement("button");
        b.type = "button";
        b.textContent = o[1];
        b.addEventListener("click", function () {
          try { if (o[0] === "system") localStorage.removeItem(KEY); else localStorage.setItem(KEY, o[0]); } catch (e) {}
          apply(o[0]);
          mark(o[0]);
        });
        group.appendChild(b);
        all.push([o[0], b]);
      });
      where.appendChild(group);
    }
    if (slots.length) slots.forEach(make); else make(document.body);
    mark(saved());
  });
})();
