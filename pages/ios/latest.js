// The iPhone page's direct download: the newest .ipa in
// /dl/glorp-ios/releases.json (docs/RELEASES.md, "iPhone builds"), with its
// version, build and SHA-256. Without the list, the line keeps its fallback.
(function () {
  "use strict";
  var DL = "/dl/glorp-ios/";

  function show(index) {
    var r = (index.releases || [])[0];
    if (!r || !r.ios || !/^[A-Za-z0-9._+-]+\.ipa$/.test(r.ios.ipa)) return;
    var line = document.getElementById("ipa-line");
    line.textContent = "";
    var a = document.createElement("a");
    a.href = DL + r.ios.ipa;
    a.textContent = r.ios.ipa;
    line.appendChild(document.createTextNode("Or download the .ipa yourself: "));
    line.appendChild(a);
    var mb = (r.ios.size / 1048576).toFixed(1);
    line.appendChild(document.createTextNode(" (" + r.version + ", build " + r.build + ", " + mb + " MB), and in SideStore: My Apps → + → pick it. SHA-256: "));
    var code = document.createElement("code");
    code.textContent = r.ios.sha256;
    line.appendChild(code);
  }

  function start() {
    fetch(DL + "releases.json", { credentials: "same-origin", cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(show)
      .catch(function () {});
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
