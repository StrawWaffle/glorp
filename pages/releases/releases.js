// The releases page: /dl/glorp/releases.json (docs/RELEASES.md), listed newest
// first with notes, the APK's size and SHA-256. The latest full release's APK
// goes on the download button. Without the list, a plain fallback.
(function () {
  "use strict";
  var DL = "/dl/glorp/";
  var INDEX = DL + "releases.json";
  var REMEMBERED = "glorp-latest-apk"; // the last latest APK seen here, for the fallback

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function link(href, text) {
    var a = el("a", null, text);
    a.href = href;
    return a;
  }
  function remember(name) {
    try { if (name) localStorage.setItem(REMEMBERED, name); else return localStorage.getItem(REMEMBERED); } catch (e) { /* storage blocked */ }
    return null;
  }
  // Only plain file names here, or https addresses.
  function apkUrl(apk) {
    if (/^https:\/\//.test(apk)) return apk;
    if (/^[A-Za-z0-9._+-]+$/.test(apk)) return DL + apk;
    return null;
  }
  function megabytes(n) { return (n / 1048576).toFixed(1) + " MB"; }
  function longDate(iso) {
    var d = new Date(iso + "T00:00:00Z");
    if (isNaN(d)) return iso;
    return d.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
  }
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return Promise.reject();
  }

  // Release notes are Markdown; this reads the part of it they use: paragraphs,
  // "-" lists, **bold**, `code` and [links](https://…). Nothing becomes HTML.
  function inline(parent, text) {
    var re = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g;
    var last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) parent.appendChild(document.createTextNode(text.slice(last, m.index)));
      if (m[1] != null) parent.appendChild(el("b", null, m[1]));
      else if (m[2] != null) parent.appendChild(el("code", null, m[2]));
      else parent.appendChild(link(m[4], m[3]));
      last = re.lastIndex;
    }
    if (last < text.length) parent.appendChild(document.createTextNode(text.slice(last)));
  }
  function notes(md) {
    var box = el("div", "notes");
    var list = null, para = null;
    String(md || "").replace(/\r/g, "").split("\n").forEach(function (line) {
      var item = /^\s*[-*]\s+(.*)$/.exec(line);
      var heading = /^#+\s+(.*)$/.exec(line);
      if (!line.trim()) { list = null; para = null; return; }
      if (item) {
        para = null;
        if (!list) list = box.appendChild(el("ul"));
        inline(list.appendChild(el("li")), item[1]);
      } else if (heading) {
        list = null; para = null;
        inline(box.appendChild(el("p", "notes-heading")), heading[1]);
      } else if (list && /^\s+/.test(line)) {
        inline(list.lastChild, " " + line.trim());
      } else {
        list = null;
        if (para) para.appendChild(document.createTextNode(" "));
        else para = box.appendChild(el("p"));
        inline(para, line.trim());
      }
    });
    return box;
  }

  function release(r, latest) {
    var art = el("article", "release");
    art.id = "v" + r.version;
    var head = el("h3", null, "Glorp " + r.version);
    if (r.prerelease) head.appendChild(el("span", "mark", "test version"));
    else if (r === latest) head.appendChild(el("span", "mark", "latest"));
    art.appendChild(head);
    if (r.date) art.appendChild(el("p", "quiet when", longDate(r.date)));
    art.appendChild(notes(r.notes));
    var a = r.android || {};
    var url = a.apk && apkUrl(a.apk);
    if (url) {
      var file = el("p", "file");
      file.appendChild(link(url, a.apk.split("/").pop()));
      if (a.size) file.appendChild(document.createTextNode(", " + megabytes(a.size)));
      art.appendChild(file);
    }
    if (a.sha256) {
      var sum = el("p", "sum");
      sum.appendChild(document.createTextNode("SHA-256 "));
      sum.appendChild(el("code", null, a.sha256));
      var b = el("button", "copy-link", "Copy");
      b.type = "button";
      b.setAttribute("aria-label", "Copy the SHA-256 of Glorp " + r.version);
      var timer;
      b.addEventListener("click", function () {
        function say(words) {
          b.textContent = words;
          clearTimeout(timer);
          timer = setTimeout(function () { b.textContent = "Copy"; }, 1800);
        }
        copyText(a.sha256).then(function () { say("Copied"); }, function () { say("Couldn't copy"); });
      });
      sum.appendChild(document.createTextNode(" "));
      sum.appendChild(b);
      art.appendChild(sum);
    }
    return art;
  }

  function show(index) {
    var all = (index && Array.isArray(index.releases) ? index.releases : []).filter(function (r) { return r && r.version; });
    if (!all.length) throw new Error("no releases");
    var latest = all.filter(function (r) { return !r.prerelease && r.android && r.android.apk && apkUrl(r.android.apk); })[0];
    var list = document.getElementById("list");
    list.textContent = "";
    all.forEach(function (r) { list.appendChild(release(r, latest)); });
    var line = document.getElementById("latest-line");
    if (latest) {
      document.getElementById("latest").href = apkUrl(latest.android.apk);
      line.textContent = "Glorp " + latest.version + (latest.android.size ? ", " + megabytes(latest.android.size) : "") +
        (latest.date ? ", " + longDate(latest.date) : "") + ".";
      remember(latest.android.apk);
    } else {
      line.textContent = "Only test versions right now.";
    }
  }

  function fallback() {
    var known = remember();
    var url = known && apkUrl(known);
    var list = document.getElementById("list");
    list.textContent = "";
    var p = el("p", null, "The list couldn't be loaded. ");
    if (url) {
      p.appendChild(document.createTextNode("The latest APK last seen here: "));
      p.appendChild(link(url, known));
      p.appendChild(document.createTextNode(". The list itself: "));
      document.getElementById("latest").href = url;
    } else {
      p.appendChild(document.createTextNode("Here it is as plain data, with each APK's file name: "));
    }
    p.appendChild(link(INDEX, "releases.json"));
    p.appendChild(document.createTextNode(". Files are at strawwaffle.dev/dl/glorp/<file name>."));
    list.appendChild(p);
    document.getElementById("latest-line").textContent = "The list couldn't be loaded; see below.";
  }

  function start() {
    // Always asked again (a 304 when unchanged): a cached list would hide new releases.
    fetch(INDEX, { credentials: "same-origin", cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(show)
      .catch(fallback);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
