/* Fingers for the canvas tests (tests/canvas-touch.test.js, tests/qa/canvas-walk.js).
   Two ways to put a finger on the page, with one interface:
   - `synth(page)`: PointerEvents and TouchEvents made in the page. Works in every browser (Playwright's WebKit has no touch
     drag), keeps pointer capture as a browser does, and can lose a finger: `lose(id)` takes it away with no event at all,
     the way iOS does when a sheet slides under it or an alert opens.
   - `real(page)`: Chromium's own touches through CDP. `lose(id)` there swallows the events of the lift before any page
     code sees them. */
'use strict';

/* Runs in the page. */
function install() {
  if (window.__fingers) return;
  var down = {}, order = 0;
  var EP = Element.prototype, set = EP.setPointerCapture, rel = EP.releasePointerCapture, has = EP.hasPointerCapture;
  EP.setPointerCapture = function (id) { if (down[id]) { down[id].capture = this; return; } return set.call(this, id); };
  EP.releasePointerCapture = function (id) { if (down[id]) { if (down[id].capture === this) down[id].capture = null; return; } return rel.call(this, id); };
  EP.hasPointerCapture = function (id) { if (down[id]) return down[id].capture === this; return has.call(this, id); };
  function ids() { return Object.keys(down).sort(function (a, b) { return down[a].n - down[b].n; }); }
  function where(f) { var t = f.capture || f.target; return t && t.isConnected ? t : null; }
  function pe(type, id, f, primary) {
    var t = type === 'pointerdown' ? f.target : where(f);
    if (!t) return;
    var up = type === 'pointerup' || type === 'pointercancel';
    t.dispatchEvent(new PointerEvent(type, { pointerId: +id, pointerType: 'touch', isPrimary: primary, clientX: f.x, clientY: f.y, screenX: f.x, screenY: f.y,
      bubbles: true, cancelable: type !== 'pointercancel', composed: true, button: type === 'pointermove' ? -1 : 0, buttons: up ? 0 : 1, width: 40, height: 40, pressure: up ? 0 : 0.5 }));
  }
  /* The touch event that goes with it: `touches` is every finger still on the glass, as a browser reports it. */
  function te(type, id, f) {
    var t = f.target && f.target.isConnected ? f.target : document;
    var all = ids().map(function (k) { var d = down[k]; return { identifier: +k, target: d.target, clientX: d.x, clientY: d.y, pageX: d.x, pageY: d.y }; });
    var ch = [{ identifier: +id, target: f.target, clientX: f.x, clientY: f.y, pageX: f.x, pageY: f.y }];
    var ev = new Event(type, { bubbles: true, cancelable: true, composed: true });
    Object.defineProperty(ev, 'touches', { value: all });
    Object.defineProperty(ev, 'targetTouches', { value: all.filter(function (x) { return x.target === f.target; }) });
    Object.defineProperty(ev, 'changedTouches', { value: ch });
    t.dispatchEvent(ev);
  }
  window.__fingers = {
    down: function (id, x, y) {
      var primary = !ids().length;
      var f = down[id] = { x: x, y: y, target: document.elementFromPoint(x, y) || document.body, capture: null, n: ++order, primary: primary };
      pe('pointerdown', id, f, primary);
      te('touchstart', id, f);
    },
    move: function (id, x, y) {
      var f = down[id];
      if (!f) return;
      f.x = x; f.y = y;
      pe('pointermove', id, f, f.primary);
      te('touchmove', id, f);
    },
    up: function (id) {
      var f = down[id];
      if (!f) return;
      pe('pointerup', id, f, f.primary);
      var c = f.capture;
      delete down[id];
      te('touchend', id, f);
      if (c && c.isConnected) c.dispatchEvent(new PointerEvent('lostpointercapture', { pointerId: +id, pointerType: 'touch', bubbles: true }));
    },
    cancel: function (id) {
      var f = down[id];
      if (!f) return;
      pe('pointercancel', id, f, f.primary);
      delete down[id];
      te('touchcancel', id, f);
    },
    /* The finger is gone and nothing says so. how 'touch': the touch event still arrives (some browsers), the pointer event does not. */
    lose: function (id, how) {
      var f = down[id];
      if (!f) return;
      delete down[id];
      if (how === 'touch') te('touchend', id, f);
    },
    ids: ids
  };
}

/* Runs in the page (real touches): a lift that is to be lost is swallowed before any page code hears of it. */
function installEater() {
  if (window.__eat) return;
  window.__eat = { on: false, n: 0 };
  ['pointerup', 'pointercancel', 'lostpointercapture', 'touchend', 'touchcancel', 'click'].forEach(function (n) {
    window.addEventListener(n, function (e) { if (window.__eat.on) { window.__eat.n++; e.stopImmediatePropagation(); } }, true);
  });
}

function synth(page) {
  var ready = page.evaluate(install);
  var call = function (fn, a) { return ready.then(function () { return page.evaluate(function (q) { window.__fingers[q[0]].apply(null, q[1]); }, [fn, a]); }); };
  return {
    kind: 'synth',
    down: function (id, x, y) { return call('down', [id, x, y]); },
    move: function (id, x, y) { return call('move', [id, x, y]); },
    up: function (id) { return call('up', [id]); },
    cancel: function (id) { return call('cancel', [id]); },
    lose: function (id, how) { return call('lose', [id, how || '']); },
    close: function () { return Promise.resolve(); }
  };
}

async function real(page) {
  await page.evaluate(installEater);
  const cdp = await page.context().newCDPSession(page);
  const pts = {};
  const list = () => Object.keys(pts).map((k) => ({ x: pts[k].x, y: pts[k].y, id: +k, radiusX: 12, radiusY: 12, force: 0.5 }));
  const send = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: list() });
  return {
    kind: 'real',
    down: async (id, x, y) => { pts[id] = { x, y }; await send('touchStart'); },
    move: async (id, x, y) => { if (!pts[id]) return; pts[id] = { x, y }; await send('touchMove'); },
    up: async (id) => { if (!pts[id]) return; delete pts[id]; await send(Object.keys(pts).length ? 'touchMove' : 'touchEnd').catch(() => {}); if (Object.keys(pts).length) { /* CDP lifts one finger by leaving it out of the next list */ } },
    cancel: async (id) => { if (!pts[id]) return; Object.keys(pts).forEach((k) => delete pts[k]); await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); },
    lose: async (id) => {
      if (!pts[id]) return;
      await page.evaluate(() => { window.__eat.on = true; });
      delete pts[id];
      await send(Object.keys(pts).length ? 'touchMove' : 'touchEnd').catch(() => {});
      await page.evaluate(() => { window.__eat.on = false; });
    },
    close: () => cdp.detach().catch(() => {})
  };
}

/* Gestures on top of either kind of finger. */
function gestures(page, f) {
  const wait = (ms) => page.waitForTimeout(ms);
  const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  const G = {
    f,
    tap: async (p) => { await f.down(1, p.x, p.y); await wait(30); await f.up(1); await wait(60); },
    drag: async (a, b, o) => {
      o = o || {};
      const n = o.steps || 8;
      await f.down(1, a.x, a.y);
      if (o.hold) await wait(o.hold);
      for (let i = 1; i <= n; i++) { const p = lerp(a, b, i / n); await f.move(1, p.x, p.y); if (o.frame !== false) await wait(o.pace || 16); if (o.mid && i === Math.ceil(n / 2)) await o.mid(); }
      if (o.end === 'lose') await f.lose(1, o.how); else if (o.end === 'cancel') await f.cancel(1); else if (o.end !== 'keep') await f.up(1);
      await wait(o.rest == null ? 80 : o.rest);
    },
    /* Two fingers about c: from d0 apart to d1, turning by `turn` radians, the pair moving by `shift`. */
    pinch: async (c, d0, d1, turn, shift, o) => {
      o = o || {};
      const n = o.steps || 10, at = (d, a, m) => [{ x: m.x - Math.cos(a) * d / 2, y: m.y - Math.sin(a) * d / 2 }, { x: m.x + Math.cos(a) * d / 2, y: m.y + Math.sin(a) * d / 2 }];
      const a0 = o.angle || 0;
      let p = at(d0, a0, c);
      await f.down(1, p[0].x, p[0].y);
      await wait(20);
      await f.down(2, p[1].x, p[1].y);
      for (let i = 1; i <= n; i++) {
        const t = i / n, m = shift ? { x: c.x + shift.x * t, y: c.y + shift.y * t } : c;
        p = at(d0 + (d1 - d0) * t, a0 + (turn || 0) * t, m);
        await f.move(1, p[0].x, p[0].y); await f.move(2, p[1].x, p[1].y);
        await wait(16);
      }
      if (o.end === 'lose') { await f.lose(2, o.how); await f.lose(1, o.how); }
      else if (o.end === 'lose1') { await f.lose(2, o.how); await f.up(1); }
      else if (o.end === 'cancel') { await f.cancel(2); await f.cancel(1); }
      else { await f.up(2); await wait(10); await f.up(1); }
      await wait(o.rest == null ? 120 : o.rest);
    },
    press: async (p, ms, o) => { await f.down(1, p.x, p.y); await wait(ms || 600); if (o && o.end === 'lose') await f.lose(1); else await f.up(1); await wait(80); }
  };
  return G;
}

/* A small seeded generator (mulberry32): the same seed walks the same walk. */
function rng(seed) {
  let a = seed >>> 0;
  const r = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.int = (a2, b) => a2 + Math.floor(r() * (b - a2 + 1));
  r.pick = (list) => list[Math.floor(r() * list.length)];
  r.range = (a2, b) => a2 + r() * (b - a2);
  return r;
}

module.exports = { install, installEater, synth, real, gestures, rng };
