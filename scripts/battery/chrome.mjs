// Chrome on a test device, over its DevTools socket (adb forward tcp:<port>
// localabstract:chrome_devtools_remote; run.sh sets that up). Node 22+ (global WebSocket).
//
//   node chrome.mjs <port> tabs              list the open tabs
//   node chrome.mjs <port> tidy              close all but 4 tabs (KEEP=n to change)
//   node chrome.mjs <port> play              press bigscreen's player (its middle, from the
//                                            page's own layout), for YouTube and Rumble,
//                                            which don't start by themselves
//   node chrome.mjs <port> big WxH [press]   make bigscreen's player W by H CSS px (fixed
//                                            at the left, over the page), then press it
//                                            if asked: Chrome's player at Glorp's size
//   node chrome.mjs <port> eval <js>         run JS in the first tab, print the result
//
// tidy runs between sessions; play and big run at the start of a step that needs them.
const [port, cmd, ...rest] = process.argv.slice(2);
const base = `http://127.0.0.1:${port}`;
const within = (ms, p) => Promise.race([p, new Promise((_, bad) => setTimeout(() => bad(new Error(`no answer in ${ms} ms`)), ms))]);

// Chrome's socket takes a few seconds after a start to answer; try for 30 s.
async function tabs() {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(`${base}/json/list`);
      return (await r.json()).filter((t) => t.type === 'page');
    } catch (e) {
      if (i >= 30) throw e;
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
}

async function evaluate(tab, expression) {
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await within(5000, new Promise((ok, bad) => { ws.onopen = ok; ws.onerror = bad; }));
  const result = await within(10000, new Promise((ok) => {
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id === 1) ok(d.result); };
    ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
  })).finally(() => ws.close());
  return result?.result?.value ?? result;
}

async function navigate(tab, url) {
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await within(5000, new Promise((ok, bad) => { ws.onopen = ok; ws.onerror = bad; }));
  ws.send(JSON.stringify({ id: 1, method: 'Page.navigate', params: { url } }));
  await new Promise((r) => setTimeout(r, 3000));
  ws.close();
}

if (cmd === 'tabs') {
  for (const t of await tabs()) console.log(t.id, t.url.slice(0, 90));
} else if (cmd === 'tidy') {
  // Keep KEEP tabs (default 4), close the rest. Chrome on the Beam lays a
  // page out for a phone, with a toolbar at the bottom and bigscreen's player
  // at 112x63, until about five tabs are open; then the toolbar goes to the
  // top and the player is 194x109 (checked 21 Dec 2026). Closing every tab
  // between sessions gave sessions 2 and 3 the small layout for 4 of 5 visits.
  const keep = Number(process.env.KEEP ?? 4);
  const all = await tabs();
  for (const t of all.slice(keep)) await fetch(`${base}/json/close/${t.id}`);
  console.log(`closed ${Math.max(0, all.length - keep)} tabs, kept ${Math.min(keep, all.length)}`);
} else if (cmd === 'play' || cmd === 'big') {
  const big = cmd === 'big' ? rest[0]?.match(/^(\d+)x(\d+)$/) : null;
  if (cmd === 'big' && !big) throw new Error('big needs WxH');
  const press = cmd === 'play' || rest.includes('press');
  // The bigscreen tab on screen. The tabs tidy keeps are often old bigscreen
  // tabs too, and the first one listed could be one of those, in the background.
  const visible = async (x) => {
    const s = new WebSocket(x.webSocketDebuggerUrl);
    try {
      await within(5000, new Promise((ok, bad) => { s.onopen = ok; s.onerror = bad; }));
      const r = await within(5000, new Promise((ok) => {
        s.onmessage = (m) => ok(JSON.parse(m.data).result?.result?.value);
        s.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: 'document.visibilityState', returnByValue: true } }));
      }));
      return r === 'visible';
    } catch { return false; } finally { s.close(); }
  };
  let t;
  for (let i = 0; i < 20 && !t; i++) {
    for (const x of (await tabs()).filter((x) => x.url.includes('/bigscreen'))) {
      if (await visible(x)) { t = x; break; }
    }
    if (!t) await new Promise((r) => setTimeout(r, 1000));
  }
  if (!t) throw new Error('no bigscreen tab on screen');
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await within(5000, new Promise((ok, bad) => { ws.onopen = ok; ws.onerror = bad; }));
  let id = 0;
  const call = (method, params) => within(20000, new Promise((ok) => {
    const my = ++id;
    ws.addEventListener('message', function on(m) {
      const d = JSON.parse(m.data);
      if (d.id === my) { ws.removeEventListener('message', on); ok(d.result); }
    });
    ws.send(JSON.stringify({ id: my, method, params }));
  }));
  // The player's frame, not chat's; wait for it to be laid out.
  const find = `(() => { const f = [...document.querySelectorAll('iframe')].find((f) => !f.src.includes('/embed/chat'));
    if (!f) return null; const r = f.getBoundingClientRect();
    // Its centre on screen is enough: in portrait on the Beam the page sat
    // 54 px scrolled, the player's top under the toolbar (session 5, 22 Dec 2026).
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (!(r.width > 50 && r.height > 50 && y > 0 && y < innerHeight && x > 0 && x < innerWidth)) return null;
    const top = document.elementFromPoint(x, y);
    return { x, y, w: r.width, h: r.height, src: f.src, covered: top === f ? null : top.tagName + '.' + top.className + ' ' + (top.innerText || '').slice(0, 40) }; })()`;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // Wait until the player is laid out and stays put: bigscreen moves it once
  // chat's list of streams loads (on the Beam a press landed 23 px high and
  // missed, 21 Dec 2026).
  const settle = async (least) => {
    let at = null, last = null;
    for (let i = 0; i < 30; i++) {
      at = (await call('Runtime.evaluate', { expression: find, returnByValue: true }).catch(() => null))?.result?.value;
      if (at && last && at.x === last.x && at.y === last.y && i >= least) break;
      last = at;
      await sleep(1000);
    }
    return at;
  };
  let at = await settle(5);
  if (!at) { ws.close(); throw new Error('player not on screen'); }
  if (big) {
    // Fixed at the left edge, centred top to bottom, over the page (and the
    // left of chat): the picture Glorp gives, in Chrome. Marked, so a rule
    // keeps it that size if the site's own styles change.
    const [, w, h] = big;
    await call('Runtime.evaluate', { expression: `(() => {
      const f = [...document.querySelectorAll('iframe')].find((f) => !f.src.includes('/embed/chat'));
      f.setAttribute('data-glorpbat', 'big');
      // Its parents would hold it under the header and chat: bigscreen's
      // #embed is a layer of its own at z-index 3, and #stream-panel's
      // contain: layout keeps fixed children inside it. Lift every parent.
      for (let e = f.parentElement; e && e !== document.body; e = e.parentElement) {
        e.style.setProperty('contain', 'none', 'important');
        if (getComputedStyle(e).zIndex !== 'auto') e.style.setProperty('z-index', '2147483647', 'important');
      }
      const st = document.createElement('style');
      st.textContent = 'iframe[data-glorpbat=big]{position:fixed!important;left:0!important;top:' + Math.max(0, (innerHeight - ${h}) / 2) + 'px!important;width:${w}px!important;height:${h}px!important;max-width:none!important;max-height:none!important;z-index:2147483647!important}';
      document.head.append(st);
    })()` });
    at = await settle(3);
    if (!at) { ws.close(); throw new Error('player not on screen after resizing'); }
    if (!press) {
      ws.close();
      console.log(`made ${at.src.split('?')[0]} ${Math.round(at.w)}x${Math.round(at.h)}`);
      process.exit(0);
    }
  }
  // Never press something else: on the tablet's Chrome 101 an unseen sign-in
  // button of the site's lay over the player, and a press opened X's login.
  if (at.covered) { ws.close(); throw new Error(`not pressed: the player is covered by ${at.covered}`); }
  // Chrome on the Beam switches between two toolbar layouts from one start to
  // the next; with the bottom bar, bigscreen's player is 112x63, where
  // YouTube's embed is only a link out and a press opens youtube.com in a new
  // tab. Too small: no press, and the step fails its check.
  if (at.w < 150) { ws.close(); throw new Error(`not pressed: the player is only ${Math.round(at.w)}x${Math.round(at.h)}`); }
  // Is the player's video playing? Read inside its frame, in a world of our
  // own. 'unknown' when the frame can't be reached (a separate process).
  const origin = new URL(at.src).origin;
  // Every frame from the player's site (Rumble nests its player a level down),
  // every <video> in them: 'playing' if any plays, else 'paused' or 'none'.
  const videoState = async () => {
    try {
      const tree = (await call('Page.getFrameTree', {}))?.frameTree;
      const frames = [];
      const walk = (n) => { for (const c of n?.childFrames || []) { frames.push(c.frame); walk(c); } };
      walk(tree);
      const mine = frames.filter((f) => new URL(f.url).origin === origin || f.url.startsWith(origin));
      if (!mine.length) return 'unknown';
      const seen = [];
      for (const f of mine) {
        const world = await call('Page.createIsolatedWorld', { frameId: f.id, worldName: 'glorpbat' });
        const r = await call('Runtime.evaluate', { contextId: world.executionContextId, returnByValue: true,
          expression: `[...document.querySelectorAll('video')].map((v) => v.paused ? 'paused' : 'playing')` });
        seen.push(...(r?.result?.value || []));
      }
      if (process.env.GLORPBAT_DEBUG) console.error('videos:', JSON.stringify(seen), 'frames:', mine.map((f) => f.url.slice(0, 60)));
      return seen.includes('playing') ? 'playing' : seen.length ? 'paused' : 'none';
    } catch (e) { if (process.env.GLORPBAT_DEBUG) console.error(e.message); return 'unknown'; }
  };
  // One press only. A second one on a player that does play opens the
  // stream's own site (Rumble did, 21 Dec 2026), and the video check can't
  // be trusted to say it doesn't: Rumble's playing video read as paused. The
  // check is logged; the runner's decoder count 40 s in is what decides.
  await sleep(4000); // the embed's own page loading inside the frame
  // A tap, as a finger gives it; a mouse click isn't taken by every player.
  // Chrome answers a touch only once the page has handled it, which a busy
  // player can hold up; the touch went in either way, so a silence isn't fatal.
  await call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x, y: at.y }] }).catch(() => {});
  await call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }).catch(() => {});
  await sleep(8000);
  const state = await videoState();
  ws.close();
  console.log(`${big ? `made it ${Math.round(at.w)}x${Math.round(at.h)}, ` : ''}pressed ${at.src.split('?')[0]} at ${Math.round(at.x)},${Math.round(at.y)}; its <video> reads ${state}`);
} else if (cmd === 'eval') {
  const [t] = await tabs();
  console.log(JSON.stringify(await evaluate(t, rest.join(' '))));
} else {
  console.error('usage: node chrome.mjs <port> tabs|tidy|play|big WxH [press]|eval <js>');
  process.exit(1);
}
