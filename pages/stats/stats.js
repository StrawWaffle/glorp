// The version counts: GET /stats from Glorp's API, drawn per app as a column per
// day (versions stacked, newest first) and a table of the last 14 days.
(function () {
  "use strict";
  var API = "https://glorp-api.strawwaffle.dev/stats";
  var CHART_DAYS = 30;
  var TABLE_DAYS = 14;
  var SLOTS = 5; // the newest versions get a colour each; the rest are "Older"
  var DAY = 86400000;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  /** Newer first: 0.1.67 before 0.1.9; a pre-release after its release. */
  function compareVersions(a, b) {
    var x = a.split("-"), y = b.split("-");
    var p = x[0].split("."), q = y[0].split(".");
    for (var i = 0; i < Math.max(p.length, q.length); i++) {
      var d = (parseInt(q[i], 10) || 0) - (parseInt(p[i], 10) || 0);
      if (d) return d;
    }
    if (x.length !== y.length) return x.length - y.length;
    return a < b ? 1 : a > b ? -1 : 0;
  }
  function isoDate(t) { return new Date(t).toISOString().slice(0, 10); }
  function shortDate(iso) {
    return new Date(iso + "T00:00:00Z").toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
  }
  /** A round number at or above n, for the top of the chart. */
  function niceMax(n) {
    if (n <= 5) return 5;
    var p = Math.pow(10, Math.floor(Math.log10(n)));
    var steps = [1, 2, 2.5, 5, 10];
    for (var i = 0; i < steps.length; i++) if (steps[i] * p >= n) return steps[i] * p;
    return 10 * p;
  }

  var tip = null;
  function showTip(target, day) {
    tip = tip || document.getElementById("tip");
    tip.textContent = "";
    tip.appendChild(el("b", null, shortDate(day.date) + (day.total ? ": " + day.total + (day.total === 1 ? " check" : " checks") : ": no checks")));
    day.parts.forEach(function (p) {
      if (!p.n) return;
      var row = el("div", "row");
      var sw = el("span", "swatch");
      sw.style.background = p.color;
      row.append(sw, el("span", null, p.label), el("span", null, String(p.n)));
      tip.appendChild(row);
    });
    tip.hidden = false;
    var r = target.getBoundingClientRect();
    var w = tip.offsetWidth, h = tip.offsetHeight;
    var left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), document.documentElement.clientWidth - w - 8);
    tip.style.left = (left + window.scrollX) + "px";
    tip.style.top = (r.top + window.scrollY - h - 8) + "px";
  }
  function hideTip() { if (tip) tip.hidden = true; }

  /** One app's days → the window's days with their parts, and the series. */
  function shape(days, app, now) {
    var byDate = {};
    days.forEach(function (d) { if (d && typeof d.date === "string" && d[app] && typeof d[app] === "object") byDate[d.date] = d[app]; });
    var dates = [];
    for (var i = CHART_DAYS - 1; i >= 0; i--) dates.push(isoDate(now - i * DAY));
    var seen = {};
    dates.forEach(function (d) { Object.keys(byDate[d] || {}).forEach(function (v) { seen[v] = true; }); });
    var versions = Object.keys(seen).sort(compareVersions);
    var series = versions.slice(0, SLOTS).map(function (v, i) { return { label: v, versions: [v], color: "var(--v" + (i + 1) + ")" }; });
    if (versions.length > SLOTS) series.push({ label: "Older", versions: versions.slice(SLOTS), color: "var(--older)" });
    var shaped = dates.map(function (date) {
      var counts = byDate[date] || {};
      var parts = series.map(function (s) {
        var n = 0;
        s.versions.forEach(function (v) { var c = Number(counts[v]); if (c > 0) n += c; });
        return { label: s.label, color: s.color, n: n };
      });
      return { date: date, parts: parts, total: parts.reduce(function (a, p) { return a + p.n; }, 0) };
    });
    return { days: shaped, series: series };
  }

  function legend(series) {
    var ul = el("ul", "legend");
    series.forEach(function (s) {
      var li = el("li");
      var sw = el("span", "swatch");
      sw.style.background = s.color;
      li.append(sw, el("span", null, s.label));
      ul.appendChild(li);
    });
    return ul;
  }

  function chart(d) {
    var max = niceMax(Math.max.apply(null, d.days.map(function (x) { return x.total; })));
    var box = el("div", "chart");
    box.append(el("span", "axis top", String(max)), el("span", "axis bottom", "0"));
    var plot = el("div", "plot");
    d.days.forEach(function (day) {
      var col = el("div", "day");
      col.setAttribute("role", "img"); // a labelled picture of the day's checks, for screen readers
      col.tabIndex = 0;
      col.setAttribute("aria-label", shortDate(day.date) + ": " + (day.total ? day.parts.filter(function (p) { return p.n; }).map(function (p) { return p.label + " " + p.n; }).join(", ") : "no checks"));
      day.parts.forEach(function (p) {
        if (!p.n) return;
        var seg = el("div", "seg");
        seg.style.background = p.color;
        seg.style.height = "calc(" + (p.n / max * 100) + "% - 2px)";
        col.appendChild(seg);
      });
      col.addEventListener("mouseenter", function () { showTip(col, day); });
      col.addEventListener("focus", function () { showTip(col, day); });
      col.addEventListener("mouseleave", hideTip);
      col.addEventListener("blur", hideTip);
      plot.appendChild(col);
    });
    box.appendChild(plot);
    var dates = el("div", "dates");
    dates.append(el("span", null, shortDate(d.days[0].date)), el("span", null, shortDate(d.days[d.days.length - 1].date) + " (today, UTC)"));
    return [box, dates];
  }

  function table(d) {
    var recent = d.days.slice(-TABLE_DAYS).reverse();
    var t = el("table", "results");
    var cap = el("caption", "quiet", "The last " + TABLE_DAYS + " days, newest first");
    t.appendChild(cap);
    var head = el("tr");
    head.appendChild(el("th", null, "Day (UTC)"));
    d.series.forEach(function (s) {
      var th = el("th", "num");
      var sw = el("span", "swatch");
      sw.style.background = s.color;
      th.append(sw, s.label);
      if (s.versions.length > 1) th.title = s.versions.join(", ");
      head.appendChild(th);
    });
    head.appendChild(el("th", "num", "All"));
    var thead = el("thead");
    thead.appendChild(head);
    t.appendChild(thead);
    var body = el("tbody");
    var sums = d.series.map(function () { return 0; }), all = 0;
    recent.forEach(function (day) {
      var tr = el("tr");
      tr.appendChild(el("td", null, shortDate(day.date)));
      day.parts.forEach(function (p, i) { sums[i] += p.n; tr.appendChild(el("td", p.n ? "num" : "num zero", String(p.n))); });
      all += day.total;
      tr.appendChild(el("td", "num", String(day.total)));
      body.appendChild(tr);
    });
    t.appendChild(body);
    var foot = el("tfoot");
    var tr = el("tr");
    tr.appendChild(el("td", null, TABLE_DAYS + " days"));
    sums.forEach(function (n) { tr.appendChild(el("td", "num", String(n))); });
    tr.appendChild(el("td", "num", String(all)));
    foot.appendChild(tr);
    t.appendChild(foot);
    var wrap = el("div", "table-wrap");
    wrap.appendChild(t);
    return wrap;
  }

  function render(section, days, now) {
    var status = section.querySelector("[data-status]");
    var d = shape(days, section.getAttribute("data-app"), now);
    var total = d.days.reduce(function (a, x) { return a + x.total; }, 0);
    if (!total) { status.textContent = "No counts in the last " + CHART_DAYS + " days yet."; return; }
    status.textContent = "Checks counted each day for the last " + CHART_DAYS + " days, by version. Point at a day for its numbers.";
    section.append(legend(d.series));
    chart(d).forEach(function (n) { section.appendChild(n); });
    section.appendChild(table(d));
  }

  function fail(sections) {
    sections.forEach(function (s) {
      var status = s.querySelector("[data-status]");
      status.textContent = "Couldn't load the counts: Glorp's server didn't answer. Try again in a bit.";
      status.className = "problem";
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    var sections = Array.prototype.slice.call(document.querySelectorAll("[data-app]"));
    fetch(API)
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (body) {
        if (!body || !Array.isArray(body.days)) throw new Error("no days");
        var now = Date.now();
        sections.forEach(function (s) { render(s, body.days, now); });
      })
      .catch(function () { fail(sections); });
    window.addEventListener("scroll", hideTip, { passive: true });
  });
})();
