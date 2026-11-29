// ControlC's nudity check in the app's hidden web view (upload/NudityCheck.android.kt).
// nsfwjs.min.js and model/ are nsfwjs 2.4.2 and its quantized MobileNetV2 model, byte
// for byte what ControlC's desktop app ships. The check itself is the same text as the
// userscript's (pages/userscript/glorp.user.js); scripts/userscript-test checks they match.
"use strict";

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

// The model as the desktop app loads it (nsfwjs.load(folder, { size: 224 })), then the picture
// the app serves at /scan/picture; the answer goes back to the app, which decides.
(function () {
  function answer(r) { GlorpScan.done(JSON.stringify(r)); }
  nsfwjs.load(location.origin + "/assets/controlc/model/", { size: 224 }).then(function (model) {
    return fetch("/scan/picture").then(function (r) {
      if (!r.ok) throw new Error("the picture didn't load");
      return r.blob();
    }).then(function (blob) { return controlcCheck(model, blob); });
  }).then(answer, function (e) { answer({ error: String((e && e.message) || e) }); });
})();
