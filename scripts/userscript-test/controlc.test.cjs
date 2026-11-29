// The userscript's ControlC code against a made-up ControlC: no request leaves this machine.
//   node scripts/userscript-test/controlc.test.cjs
// Runs the "ControlC" block of pages/userscript/glorp.user.js with stand-ins for the script
// manager (GM.xmlHttpRequest answers from `server` below), the settings panel and timers.
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");
const nodeCrypto = require("crypto");

const root = path.join(__dirname, "..", "..");
const src = fs.readFileSync(path.join(root, "pages/userscript/glorp.user.js"), "utf8");
const start = src.indexOf("  // ---- ControlC ----");
const end = src.indexOf("  // ---- end of ControlC\n");
assert(start > 0 && end > start, "the ControlC block is in the userscript");
const block = src.slice(start, end);

let tests = 0;
function test(name, fn) { tests++; return Promise.resolve().then(fn).then(() => console.log("ok  " + name), (e) => { console.error("FAIL " + name); throw e; }); }

// A fresh copy of the block, with its own stand-ins.
function load(server, opts = {}) {
  const log = [];
  const state = { settings: {}, local: { controlc: opts.controlc ? Object.assign({}, opts.controlc) : undefined } };
  const panel = { active: opts.panelOpen !== false, classList: { contains: (c) => c === "active" && panel.active }, querySelector: () => null };
  const GM = {
    xmlHttpRequest(o) {
      (async () => {
        let body = null;
        if (o.data instanceof Blob) body = new Uint8Array(await o.data.arrayBuffer());
        else if (typeof o.data === "string") body = JSON.parse(o.data);
        const req = { method: o.method, url: o.url, path: o.url.replace("https://controlc.com", ""), headers: o.headers || {}, anonymous: o.anonymous, body };
        log.push(req);
        const r = await server(req);
        if (r === "network") return o.onerror();
        o.onload({ status: r[0], responseText: typeof r[1] === "string" ? r[1] : JSON.stringify(r[1]) });
      })();
    },
  };
  // Timers fire at once, so the 3 s waits take no time.
  const fastTimeout = (fn) => { setImmediate(fn); return 0; };
  const MIME = { JPEG: "image/jpeg", PNG: "image/png", WebP: "image/webp", GIF: "image/gif" };
  const EXT = { JPEG: "jpg", PNG: "png", WebP: "webp", GIF: "gif" };
  const toHex = (buf) => Array.prototype.map.call(new Uint8Array(buf), (x) => ("0" + x.toString(16)).slice(-2)).join("");
  const api = new Function(
    "GM", "GM_info", "state", "save", "panel", "el", "MIME", "EXT", "toHex", "crypto", "navigator", "setTimeout", "clearTimeout",
    block + "\n;return { ccConnect, ccCancel, ccDisconnect, controlcUpload, md5Hex, ccChecksum, controlcCheck, ccPairing: () => ccPairing, ccEmail: () => ccEmail, ccProblem: () => ccProblem, ccToken, CONTROLC_FILES };",
  )(GM, { script: { version: "3.17" } }, state, () => {}, panel, () => ({}), MIME, EXT, toHex, nodeCrypto.webcrypto,
    { platform: opts.os || "Win32" }, fastTimeout, () => {});
  return { api, log, state, panel };
}

const TOKEN = "a".repeat(64);
const PAIRED = { token: TOKEN, code: "VN6S-CQEF", url: "https://controlc.com/desktop/connect?id=abc" };
const UA = "Glorp/3.17 (unofficial ControlC client; +https://strawwaffle.dev/glorp)";
const named = (log) => log.forEach((r) => {
  assert.strictEqual(r.headers["User-Agent"], UA);
  assert.strictEqual(r.headers["X-Client"], "Glorp/3.17");
  assert.strictEqual(r.anonymous, true, "no cookies go to ControlC");
});
const md5 = (b) => nodeCrypto.createHash("md5").update(b).digest("hex");
const pic = (n = 10) => ({ bytes: Uint8Array.from({ length: n }, (_, i) => (i * 37) % 256), format: "PNG", width: 640, height: 480 });
const clean = () => Promise.resolve({ classes: { Drawing: 0.1, Hentai: 0.02, Neutral: 0.8, Porn: 0.03, Sexy: 0.05 }, frames: 1 });

(async () => {
  await test("md5 matches node's", () => {
    const { api } = load(() => [500, {}]);
    for (const n of [0, 1, 55, 56, 63, 64, 65, 1000, 70000]) {
      const b = nodeCrypto.randomBytes(n);
      assert.strictEqual(api.md5Hex(new Uint8Array(b)), md5(b), "length " + n);
    }
    const b = new Uint8Array(nodeCrypto.randomBytes(300));
    assert.strictEqual(api.ccChecksum(b), md5(Buffer.concat([Buffer.from("hash:"), b])));
  });

  await test("the check is the same text in the app and the userscript", () => {
    const app = fs.readFileSync(path.join(root, "androidApp/src/main/assets/controlc/scan.js"), "utf8");
    const cut = (t) => t.slice(t.indexOf("// ---- ControlC's check\n"), t.indexOf("// ---- end of ControlC's check")).split("\n").map((l) => l.trim()).join("\n");
    assert.strictEqual(cut(src), cut(app));
  });

  await test("the pinned files are the desktop app's", () => {
    const { api } = load(() => [500, {}]);
    const dir = path.join(root, "androidApp/src/main/assets/controlc");
    const sha = (f) => nodeCrypto.createHash("sha256").update(fs.readFileSync(path.join(dir, f))).digest("hex");
    assert.strictEqual(api.CONTROLC_FILES.lib[1], sha("nsfwjs.min.js"));
    assert.strictEqual(api.CONTROLC_FILES.topology[1], sha("model/model.json"));
    assert.strictEqual(api.CONTROLC_FILES.weights[1], sha("model/group1-shard1of1"));
  });

  await test("pairing: asks every poll until approved, keeps the token, not the email", async () => {
    let me = 0;
    const { api, log, state } = load((r) => {
      if (r.path === "/api/desktop/pair") return [200, PAIRED];
      if (r.path === "/api/desktop/me") return ++me < 3 ? [401, { error: "pending" }] : [200, { email: "x@example.com" }];
      return [404, {}];
    });
    await api.ccConnect();
    assert.deepStrictEqual(log[0].body, { platform: "glorp" });
    assert.strictEqual(log.filter((r) => r.path === "/api/desktop/me").length, 3);
    log.filter((r) => r.path === "/api/desktop/me").forEach((r) => assert.strictEqual(r.headers.Authorization, "Bearer " + TOKEN));
    assert.strictEqual(state.local.controlc.token, TOKEN);
    assert.strictEqual(api.ccEmail(), "x@example.com");
    assert(!JSON.stringify(state).includes("example.com"), "the email isn't stored");
    assert.strictEqual(api.ccPairing(), null);
    named(log);
  });

  await test("pairing: gives up after 10 minutes of polls and withdraws the request", async () => {
    const { api, log, state } = load((r) => (r.path === "/api/desktop/pair" ? [200, PAIRED] : r.path === "/api/desktop/me" ? [401, {}] : [200, {}]));
    await api.ccConnect();
    assert.strictEqual(log.filter((r) => r.path === "/api/desktop/me").length, 200);
    const last = log[log.length - 1];
    assert.strictEqual(last.path, "/api/desktop/logout");
    assert.strictEqual(last.headers.Authorization, "Bearer " + TOKEN);
    assert.match(api.ccProblem(), /expired/);
    assert(!state.local.controlc || !state.local.controlc.token);
  });

  await test("pairing: Cancel withdraws it and the polling stops", async () => {
    let api;
    const loaded = load((r) => {
      if (r.path === "/api/desktop/pair") return [200, PAIRED];
      if (r.path === "/api/desktop/me") { api.ccCancel(); return [401, {}]; }
      return [200, {}];
    });
    api = loaded.api;
    await api.ccConnect();
    await new Promise((r) => setTimeout(r, 20));
    assert.strictEqual(loaded.log.filter((r) => r.path === "/api/desktop/me").length, 1);
    assert.strictEqual(loaded.log[loaded.log.length - 1].path, "/api/desktop/logout");
    assert.strictEqual(api.ccPairing(), null);
  });

  await test("pairing: closing the settings withdraws it without polling", async () => {
    const l = load((r) => (r.path === "/api/desktop/pair" ? [200, PAIRED] : [200, {}]), { panelOpen: false });
    await l.api.ccConnect();
    assert.deepStrictEqual(l.log.map((r) => r.path), ["/api/desktop/pair", "/api/desktop/logout"]);
  });

  await test("pairing: 403 or 429 while waiting stops it, nothing tried again", async () => {
    for (const status of [403, 429]) {
      const l = load((r) => (r.path === "/api/desktop/pair" ? [200, PAIRED] : r.path === "/api/desktop/me" ? [status, { error: "nope" }] : [200, {}]));
      await l.api.ccConnect();
      assert.strictEqual(l.log.filter((r) => r.path === "/api/desktop/me").length, 1);
      assert.match(l.api.ccProblem(), new RegExp("ControlC turned Glorp away \\(HTTP " + status + ": nope\\)"));
    }
  });

  await test("platform: falls back once to the OS's value and remembers it", async () => {
    const l = load((r) => {
      if (r.path === "/api/desktop/pair") return r.body.platform === "glorp" ? [400, { error: "Invalid platform." }] : [200, PAIRED];
      if (r.path === "/api/desktop/me") return [200, {}];
      return [200, {}];
    }, { os: "Win32" });
    await l.api.ccConnect();
    assert.deepStrictEqual(l.log.filter((r) => r.path === "/api/desktop/pair").map((r) => r.body.platform), ["glorp", "windows"]);
    assert.strictEqual(l.state.local.controlc.platform, "windows");
    // Next time it goes straight to the remembered one.
    await l.api.ccDisconnect();
    l.log.length = 0;
    await l.api.ccConnect();
    assert.deepStrictEqual(l.log.filter((r) => r.path === "/api/desktop/pair").map((r) => r.body.platform), ["windows"]);
    named(l.log);
  });

  await test("platform: no fallback for a refusal that isn't about it, or for a 403", async () => {
    const a = load((r) => [400, { error: "Bad request" }]);
    await a.api.ccConnect();
    assert.strictEqual(a.log.length, 1);
    const b = load((r) => [403, { error: "platform glorp blocked" }]);
    await b.api.ccConnect();
    assert.strictEqual(b.log.length, 1);
    assert.match(b.api.ccProblem(), /turned Glorp away \(HTTP 403/);
    const linux = load((r) => (r.body && r.body.platform === "glorp" ? [422, { error: "unknown platform" }] : [200, PAIRED]), { os: "Linux x86_64" });
    linux.panel.active = false;
    await linux.api.ccConnect();
    assert.deepStrictEqual(linux.log.filter((r) => r.path === "/api/desktop/pair").map((r) => r.body.platform), ["glorp", "linux"]);
  });

  // An upload against a ControlC that takes parts of 4 bytes.
  function controlc(over = {}) {
    return (r) => {
      if (over[r.path]) return over[r.path](r);
      if (r.path === "/api/media/init") return [200, { files: [{ id: "Ab3dE5g", partSize: 4, deleteToken: "up-token" }] }];
      if (/^\/api\/media\/Ab3dE5g\/part\/\d+$/.test(r.path)) return [200, { n: Number(r.path.split("/").pop()), etag: "e" }];
      if (r.path === "/api/media/Ab3dE5g/complete") return [200, { url: "/i/Ab3dE5g" }];
      if (r.path === "/api/media/status/Ab3dE5g") return [200, { status: "approved" }];
      return [200, {}];
    };
  }
  const connected = { token: TOKEN };

  await test("upload: init, parts of partSize one at a time, complete with the checksum, status", async () => {
    const l = load(controlc(), { controlc: connected });
    const p = pic(10);
    const link = await l.api.controlcUpload(p, () => {}, clean);
    assert.strictEqual(link, "https://controlc.com/i/Ab3dE5g");
    assert.deepStrictEqual(l.log.map((r) => r.method + " " + r.path), [
      "POST /api/media/init", "PUT /api/media/Ab3dE5g/part/1", "PUT /api/media/Ab3dE5g/part/2", "PUT /api/media/Ab3dE5g/part/3",
      "POST /api/media/Ab3dE5g/complete", "GET /api/media/status/Ab3dE5g",
    ]);
    assert.deepStrictEqual(l.log[0].body, { expires: 3600, files: [{ name: "picture.png", size: 10, type: "image/png" }] });
    const parts = l.log.filter((r) => r.method === "PUT");
    assert.deepStrictEqual(parts.map((r) => r.body.length), [4, 4, 2]);
    assert.deepStrictEqual(Buffer.concat(parts.map((r) => Buffer.from(r.body))), Buffer.from(p.bytes));
    parts.forEach((r) => { assert.strictEqual(r.headers["X-Upload-Token"], "up-token"); assert.strictEqual(r.headers["Content-Type"], "application/octet-stream"); });
    const done = l.log[4];
    assert.strictEqual(done.headers["X-Upload-Token"], "up-token");
    assert.deepStrictEqual(done.body.parts, [{ n: 1, etag: "e" }, { n: 2, etag: "e" }, { n: 3, etag: "e" }]);
    assert.strictEqual(done.body.scanChecksum, md5(Buffer.concat([Buffer.from("hash:"), Buffer.from(p.bytes)])));
    l.log.forEach((r) => assert.strictEqual(r.headers.Authorization, "Bearer " + TOKEN));
    named(l.log);
  });

  await test("upload: the expiry picked goes in init", async () => {
    const l = load(controlc(), { controlc: connected });
    l.state.local.controlcExpires = 172800;
    await l.api.controlcUpload(pic(3), () => {}, clean);
    assert.strictEqual(l.log[0].body.expires, 172800);
  });

  await test("status: rejected or removed means no link; still checking after two asks, the link goes", async () => {
    for (const answer of [[200, { status: "rejected" }], [404, { error: "gone" }]]) {
      const l = load(controlc({ "/api/media/status/Ab3dE5g": () => answer }), { controlc: connected });
      await assert.rejects(l.api.controlcUpload(pic(), () => {}, clean), (e) => /rejected the picture/.test(e.message) && e.final);
      assert(!l.log.some((r) => r.method === "DELETE"));
    }
    const l = load(controlc({ "/api/media/status/Ab3dE5g": () => [200, { status: "processing" }] }), { controlc: connected });
    assert.strictEqual(await l.api.controlcUpload(pic(), () => {}, clean), "https://controlc.com/i/Ab3dE5g");
    assert.strictEqual(l.log.filter((r) => r.path.startsWith("/api/media/status/")).length, 2);
  });

  await test("401: stops, forgets the token, nothing else sent", async () => {
    const l = load(controlc({ "/api/media/init": () => [401, { error: "Device revoked" }] }), { controlc: connected });
    await assert.rejects(l.api.controlcUpload(pic(), () => {}, clean), /ControlC turned Glorp away \(HTTP 401: Device revoked\)\. The connection was ended/);
    assert.strictEqual(l.log.length, 1);
    assert.strictEqual(l.state.local.controlc.token, null);
  });

  await test("403 and 429 on a part: stops there, no clean-up request, no retry", async () => {
    for (const status of [403, 429]) {
      const l = load(controlc({ "/api/media/Ab3dE5g/part/2": () => [status, { error: "slow down" }] }), { controlc: connected });
      await assert.rejects(l.api.controlcUpload(pic(), () => {}, clean), new RegExp("turned Glorp away \\(HTTP " + status));
      assert.deepStrictEqual(l.log.map((r) => r.path), ["/api/media/init", "/api/media/Ab3dE5g/part/1", "/api/media/Ab3dE5g/part/2"]);
      assert.strictEqual(l.state.local.controlc.token, TOKEN, "only a 401 ends the connection");
    }
  });

  await test("another failure before complete: the half upload is deleted, as the desktop app does", async () => {
    const l = load(controlc({ "/api/media/Ab3dE5g/part/2": () => [500, { error: "oops" }] }), { controlc: connected });
    await assert.rejects(l.api.controlcUpload(pic(), () => {}, clean), /didn't take it \(HTTP 500: oops\)/);
    await new Promise((r) => setTimeout(r, 10));
    assert.strictEqual(l.log[l.log.length - 1].method + " " + l.log[l.log.length - 1].path, "DELETE /api/desktop/files/Ab3dE5g");
  });

  await test("no checksum, and no request at all, when the check flags the picture, fails or can't run", async () => {
    const runs = [
      () => Promise.resolve({ classes: { Porn: 0.5, Hentai: 0.1, Neutral: 0.4, Drawing: 0, Sexy: 0 } }), // 0.60: refused
      () => Promise.reject(new Error("the model didn't load")),
      () => Promise.resolve({ classes: { Neutral: 1 } }),
      () => Promise.resolve({ error: "x" }),
    ];
    for (const run of runs) {
      const l = load(controlc(), { controlc: connected });
      await assert.rejects(l.api.controlcUpload(pic(), () => {}, run), /doesn't take this picture|couldn't run ControlC's nudity check/);
      assert.strictEqual(l.log.length, 0);
    }
  });

  await test("not connected, or outside the size limits: nothing is checked or sent", async () => {
    let ran = 0;
    const run = () => { ran++; return clean(); };
    const a = load(controlc());
    await assert.rejects(a.api.controlcUpload(pic(), () => {}, run), /Connect your ControlC account first/);
    const b = load(controlc(), { controlc: connected });
    await assert.rejects(b.api.controlcUpload(Object.assign(pic(), { width: 7 }), () => {}, run), /at least 8/);
    await assert.rejects(b.api.controlcUpload(Object.assign(pic(), { format: "GIF", width: 5000, height: 4000 }), () => {}, run), /16.7 million/);
    assert.strictEqual(ran, 0);
    assert.strictEqual(a.log.length + b.log.length, 0);
  });

  console.log(tests + " tests passed");
})().catch((e) => { console.error(e); process.exit(1); });
