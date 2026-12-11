/* A seeded random walk of fingers over the studio canvas, checked against a small model after every step
   (tests/canvas-touch.test.js runs a short one; tests/qa/canvas-walk.js runs long ones in Chromium and WebKit).

   The model is this file's own arithmetic, not the scene's: which thing is on top at a point (boxes, turned, with the
   44 px target of small things), how far a drag of d px moves a thing (d / zoom, give or take the snap), what a pinch of
   k does. What must hold after every step:
     - no finger down: the scene is idle and counts no pointer (after a lost lift: by the next touch at the latest);
     - a tap on a thing that is seen selects it; a drag moves it by d / zoom; the Move handle does the same;
     - a corner handle resizes with the opposite corner still; the turn handle turns about the middle;
     - two fingers on the selection scale and turn it about the point between them; elsewhere they zoom the view;
     - every handle of the selection is on screen and is what a finger would touch there;
     - every number is finite, sizes stay sane, and nothing drifts;
     - the page reports no error. */
'use strict';
const T = require('./touch.js');

const SNAP = 6.5;   /* px on screen a snap may pull a moved thing */

/* ---- in the page ---- */
function pageState() {
  const c = window.LEStudio, s = c.scene, r = s.el.getBoundingClientRect();
  const st = s.inputState ? s.inputState() : { state: s._gesture ? s._gesture.type : 'idle', pointers: Object.keys(s._pointers).length, counted: Object.keys(s._pointers).length };
  const selEl = s.el.querySelector('.le-sel');
  const handles = [].map.call(selEl.querySelectorAll('.le-h'), (n) => {
    const b = n.getBoundingClientRect(), cs = getComputedStyle(n), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
    const own = { w: n.offsetWidth, h: n.offsetHeight };
    const shown = selEl.classList.contains('is-on') && cs.display !== 'none' && cs.visibility !== 'hidden' && b.width > 0;
    const e = shown ? document.elementFromPoint(cx, cy) : null;
    const hit = e ? (e.closest && e.closest('.le-h') ? e.closest('.le-h').getAttribute('data-h') : (e.id || e.className || e.tagName)) : null;
    return { name: n.getAttribute('data-h'), x: cx, y: cy, w: own.w, h: own.h, shown, hit: String(hit), label: n.getAttribute('aria-label') || '' };
  });
  return {
    layers: s._doc.layers.map((l) => ({ id: l.id, type: l.type, x: l.x, y: l.y, w: l.w, h: l.h, rotation: l.rotation || 0, groupId: l.groupId || null, locked: !!l.locked, visible: l.visible !== false, flipX: !!l.flipX, flipY: !!l.flipY, size: l.size, shape: l.shape })),
    sel: s._sel.slice(), zoom: s._zoom, panX: s._panX, panY: s._panY, doc: { w: s._doc.width, h: s._doc.height },
    box: { left: r.left, top: r.top, width: r.width, height: r.height }, win: { w: innerWidth, h: innerHeight },
    input: st, editing: !!s._editing, crop: !!s._crop, tool: s._tool, held: !!s._held, handles, coarse: matchMedia('(pointer: coarse)').matches,
    panel: c.S.panel, sheet: c.S.sheet, undo: s._hist.undo.length,
    /* what the studio has laid over the canvas: a finger there is not on the canvas */
    cover: ['#sx-panel', '.sx-stage-chips', '#sx-mini', '.sx-cutbar', '#sx-ra', '.sx-modebar'].map((q) => { const n = document.querySelector(q), b = n && !n.hidden && n.getClientRects().length ? n.getBoundingClientRect() : null; return b && b.width ? { l: b.left, t: b.top, r: b.right, b: b.bottom } : null; }).filter(Boolean),
    menu: !!document.querySelector('.sx-ctx-sheet, .sx-ctx'), modal: !!document.querySelector('dialog[open]')
  };
}

/* ---- the model ---- */
const rad = (d) => d * Math.PI / 180;
function toLocal(l, x, y) {
  const dx = x - (l.x + l.w / 2), dy = y - (l.y + l.h / 2), r = -rad(l.rotation), c = Math.cos(r), s = Math.sin(r);
  let lx = dx * c - dy * s, ly = dx * s + dy * c;
  if (l.flipX) lx = -lx;
  if (l.flipY) ly = -ly;
  return { x: lx + l.w / 2, y: ly + l.h / 2 };
}
function toWorld(l, lx, ly) {
  let x = lx - l.w / 2, y = ly - l.h / 2;
  if (l.flipX) x = -x;
  if (l.flipY) y = -y;
  const r = rad(l.rotation), c = Math.cos(r), s = Math.sin(r);
  return { x: l.x + l.w / 2 + x * c - y * s, y: l.y + l.h / 2 + x * s + y * c };
}
const byId = (st, id) => st.layers.find((l) => l.id === id);
function topGroup(st, id) { let l = byId(st, id), n = 0; while (l && l.groupId && n++ < 16) { const g = byId(st, l.groupId); if (!g) break; l = g; } return l ? l.id : id; }
function lockedOrHidden(st, l) { let n = 0; while (l && n++ < 16) { if (l.locked || !l.visible) return true; l = l.groupId ? byId(st, l.groupId) : null; } return false; }
function inBox(l, p, pad) { const o = toLocal(l, p.x, p.y); pad = pad || 0; return o.x >= -pad && o.y >= -pad && o.x <= l.w + pad && o.y <= l.h + pad; }
/* The leaf a finger at page point p picks: the topmost whose box holds it, or whose 44 px target does when it is small. */
function topAt(st, p) {
  for (let i = st.layers.length - 1; i >= 0; i--) {
    const l = st.layers[i];
    if (l.type === 'group' || l.type === 'adjust' || lockedOrHidden(st, l)) continue;
    if (inBox(l, p)) return l;
    if (Math.min(l.w, l.h) * st.zoom < 44) {
      const o = toLocal(l, p.x, p.y), dx = Math.max(-o.x, 0, o.x - l.w), dy = Math.max(-o.y, 0, o.y - l.h);
      if (dx <= Math.max(0, (44 / st.zoom - l.w) / 2) && dy <= Math.max(0, (44 / st.zoom - l.h) / 2)) return l;
    }
  }
  return null;
}
/* Is anything within reach of a finger at p (so that "empty" really is empty)? */
function nearAny(st, p) { return st.layers.some((l) => l.type !== 'group' && !lockedOrHidden(st, l) && inBox(l, p, 60 / st.zoom)); }
const toScreen = (st, p) => ({ x: st.box.left + p.x * st.zoom + st.panX, y: st.box.top + p.y * st.zoom + st.panY });
const toPage = (st, q) => ({ x: (q.x - st.box.left - st.panX) / st.zoom, y: (q.y - st.box.top - st.panY) / st.zoom });
function onScreen(st, q, m) { m = m == null ? 30 : m; return !(st.cover || []).some((k) => q.x > k.l - 4 && q.x < k.r + 4 && q.y > k.t - 4 && q.y < k.b + 4) && q.x >= st.box.left + m && q.x <= st.box.left + st.box.width - m && q.y >= st.box.top + m && q.y <= Math.min(st.box.top + st.box.height, st.win.h) - m; }
/* (a handle's 44 px square turns with the thing: its corners reach 31 px from its middle) */
function clearOfHandles(st, q) { return !st.handles.some((h) => h.shown && Math.hypot(q.x - h.x, q.y - h.y) < 34); }
/* The thing a drag that starts at p carries: the selected thing under the finger, unless a smaller thing lies on it. */
function dragTarget(st, p) {
  const leaf = topAt(st, p);
  if (!leaf) return null;
  let sid = topGroup(st, leaf.id);
  if (st.sel.length && st.sel.indexOf(sid) < 0) {
    for (let i = st.layers.length - 1; i >= 0; i--) {
      const l = st.layers[i];
      if (l.type === 'group' || l.type === 'adjust' || lockedOrHidden(st, l)) continue;
      const g = topGroup(st, l.id);
      if (st.sel.indexOf(g) < 0 && st.sel.indexOf(l.id) < 0) continue;
      if (!inBox(l, p)) continue;
      const own = st.sel.indexOf(g) >= 0 ? g : l.id, a1 = byId(st, sid), a2 = byId(st, own);
      const onTop = st.layers.indexOf(leaf) > i && Math.abs(a1.w * a1.h) < Math.abs(a2.w * a2.h) * 0.9;
      if (!onTop) return { sid: own, moves: st.sel.slice(), reselect: false };
      break;
    }
  }
  return { sid, moves: st.sel.indexOf(sid) >= 0 ? st.sel.slice() : [sid], reselect: st.sel.indexOf(sid) < 0 };
}
/* A point of layer l that is seen, on screen, clear of handles, and where l is what a finger picks. */
/* (words under a decoration: the scene may pick the words, hitTest in le-objects.js; not a place to judge it by) */
function wordsUnder(st, l, p) { return st.layers.some((x) => x.type === 'text' && x.id !== l.id && !lockedOrHidden(st, x) && inBox(x, p, 60 / st.zoom)); }
function pointOn(st, l, rnd) {
  for (let k = 0; k < 24; k++) {
    const u = rnd.range(0.2, 0.8), v = rnd.range(0.2, 0.8);
    const p = toWorld(l, l.w * u, l.h * v), q = toScreen(st, p);
    if (!onScreen(st, q) || !clearOfHandles(st, q)) continue;
    const t = topAt(st, p);
    if (t && !wordsUnder(st, l, p) && t.id === l.id) return { p, q };
  }
  return null;
}
function emptyPoint(st, rnd) {
  for (let k = 0; k < 40; k++) {
    const q = { x: st.box.left + rnd.range(30, st.box.width - 30), y: st.box.top + rnd.range(30, st.box.height - 30) };
    if (!onScreen(st, q) || !clearOfHandles(st, q)) continue;
    if (!nearAny(st, toPage(st, q))) return q;
  }
  return null;
}
const leaves = (st) => st.layers.filter((l) => l.type !== 'group' && l.type !== 'adjust' && !lockedOrHidden(st, l));
const centre = (l) => ({ x: l.x + l.w / 2, y: l.y + l.h / 2 });
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const angDiff = (a, b) => { let d = (a - b) % 360; if (d > 180) d -= 360; if (d < -180) d += 360; return d; };

/* ---- the walk ---- */
async function settle(page, ms) {
  /* the sheet's move, the canvas frame it carries, a refit: wait until the view has stood still for a moment */
  const t0 = Date.now();
  let last = '', same = 0;
  while (Date.now() - t0 < (ms || 2500)) {
    const k = await page.evaluate(() => { const c = window.LEStudio, s = c.scene, r = s.el.getBoundingClientRect(); return [s._zoom, s._panX, s._panY, !!s._held, r.top, r.height, s._sel.join(), c.S.panel, c.S.sheet, document.documentElement.className.length, c.S.pointer].join('|'); });
    if (k === last && k.indexOf('|true|') < 0) { if (++same >= 3) return; } else same = 0;
    last = k;
    await page.waitForTimeout(90);
  }
}
async function closeMenus(page) {
  await page.evaluate(() => {
    const c = window.LEStudio;
    document.querySelectorAll('.sx-ctx-sheet, .sx-ctx').forEach((n) => { const s = n.closest('.pk-sheet') || n; const x = s.querySelector('.pk-close, [data-pk-close], [aria-label="Close"]'); if (x) x.click(); });
    if (c.closePop) c.closePop();
    if (c.scene._editing) c.scene._commitEdit(false);
    if (c.scene._crop) c.scene._applyCrop();
  });
  if (await page.evaluate(() => !!document.querySelector('.sx-ctx-sheet, .sx-ctx'))) { await page.keyboard.press('Escape'); await page.waitForTimeout(350); }
}

function checkCommon(st, fails, tag, opts) {
  const bad = (m) => fails.push(tag + ': ' + m);
  if (!(opts && opts.lost)) {
    if (st.input.state !== 'idle') bad('no finger is down but the scene is in "' + st.input.state + '"');
    if (st.input.counted) bad('no finger is down but ' + st.input.counted + ' pointer(s) are still counted');
  }
  if (![st.zoom, st.panX, st.panY].every(Number.isFinite) || !(st.zoom >= 0.05 && st.zoom <= 8)) bad('view is not sane: ' + [st.zoom, st.panX, st.panY]);
  st.layers.forEach((l) => {
    if (![l.x, l.y, l.w, l.h, l.rotation].every(Number.isFinite)) bad('layer ' + l.id + ' has a number that is not finite: ' + [l.x, l.y, l.w, l.h, l.rotation]);
    else if (l.type !== 'group' && (!(l.w > 0) || !(l.h > 0) || Math.abs(l.w) > 2e5 || Math.abs(l.h) > 2e5 || Math.abs(l.x) > 1e6 || Math.abs(l.y) > 1e6)) bad('layer ' + l.id + ' has a size or place that is not sane: ' + [l.x, l.y, l.w, l.h].map(Math.round));
  });
  /* handles: on screen, and what a finger there would touch */
  if (st.sel.length && st.box.height > 100 && st.tool === 'select' && !st.crop && !st.editing && st.coarse && !(opts && opts.noHandles)) {
    const need = ['move', 'rotate', 'nw', 'ne', 'se', 'sw'];
    need.forEach((n) => {
      const h = st.handles.find((x) => x.name === n);
      if (!h || !h.shown) { bad('handle ' + n + ' is not shown'); return; }
      if (h.w < 43.5 || h.h < 43.5) bad('handle ' + n + ' is ' + Math.round(h.w) + 'x' + Math.round(h.h) + ' px to the finger');
      if (!onScreen(st, h, 20)) bad('handle ' + n + ' is off the canvas at ' + Math.round(h.x) + ',' + Math.round(h.y) + ' (canvas ' + [st.box.left, st.box.top, st.box.width, st.box.height].map(Math.round) + ')');
      else if (need.indexOf(h.hit) < 0 && ['n', 's', 'e', 'w'].indexOf(h.hit) < 0) bad('handle ' + n + ' is under "' + h.hit + '"');
    });
    const mv = st.handles.find((x) => x.name === 'move'), rt = st.handles.find((x) => x.name === 'rotate');
    if (mv && mv.shown && mv.hit !== 'move') bad('the Move handle is under "' + mv.hit + '"');
    if (rt && rt.shown && rt.hit !== 'rotate') bad('the Turn handle is under "' + rt.hit + '"');
    if (mv && mv.label !== 'Move') bad('the Move handle has no name for screen readers');
  }
}

async function walk(page, fingers, o) {
  o = o || {};
  const rnd = T.rng(o.seed || 1), G = T.gestures(page, fingers), fails = [], log = [];
  const state = () => page.evaluate(pageState);
  const steps = o.steps || 40;
  const actions = o.actions || ['tap', 'tap', 'drag', 'drag', 'drag', 'moveHandle', 'moveHandle', 'resize', 'rotate', 'pinchItem', 'pinchView', 'tapEmpty',
    'lostDrag', 'lostPinch', 'lostPress', 'cancelDrag', 'sheet', 'undo', 'longPress', 'three', 'palm', 'dragThenTouch'];
  let lost = !!o.lost, errorsSeen = 0;
  for (let i = 0; i < steps && fails.length < (o.maxFails || 6); i++) {
    await closeMenus(page);
    await settle(page);
    let st = await state();
    const act = rnd.pick(actions), tag = '#' + i + ' ' + act;
    const bad = (m) => fails.push(tag + ': ' + m);
    const wasLost = lost;
    lost = false;
    let note = '';
    /* a lost lift from the step before is healed by the touch itself; nothing to assert before it */
    if (!wasLost) checkCommon(st, fails, tag + ' (before)', {});
    const ls = leaves(st);
    if (act === 'tap' || act === 'longPress') {
      const cand = ls.filter((l) => !(l.type === 'text' && st.sel.length === 1 && st.sel[0] === topGroup(st, l.id)));
      const l = cand.length ? rnd.pick(cand) : null, at = l && pointOn(st, l, rnd);
      if (!at) { lost = wasLost; log.push(tag + ' skipped'); continue; }
      if (act === 'tap') {
        await page.waitForTimeout(340);   /* never a double tap */
        await G.tap(at.q);
        await settle(page);
        const a = await state(), want = topGroup(st, l.id);
        if (a.sel.join() !== want) bad('a tap on ' + l.type + ' ' + l.id + ' selected [' + a.sel + '], not it');
        if (a.crop) bad('a single tap started cropping');
      } else {
        await G.press(at.q, 620);
        await page.waitForTimeout(500);
        const a = await state(), want = topGroup(st, l.id);
        const own = dragTarget(st, at.p);   /* (on the selected thing it stays with that, also where something else lies over it) */
        if (a.sel.indexOf(want) < 0 && !(own && a.sel.indexOf(own.sid) >= 0)) bad('a long press on ' + l.id + ' did not select it: [' + a.sel + ']');
        if (!a.menu) bad('a long press that lifts without moving opens the menu');
        if (st.layers.some((x) => { const y = byId(a, x.id); return y && (Math.abs(y.x - x.x) > 0.01 || Math.abs(y.y - x.y) > 0.01); })) bad('a long press moved something');
        await closeMenus(page);
      }
    } else if (act === 'tapEmpty') {
      const q = emptyPoint(st, rnd);
      if (!q) { lost = wasLost; log.push(tag + ' skipped'); continue; }
      await G.tap(q);
      await settle(page);
      const a = await state();
      if (a.sel.length) bad('a tap on empty canvas left [' + a.sel + '] selected');
    } else if (act === 'drag' || act === 'cancelDrag' || act === 'lostDrag' || act === 'three' || act === 'dragThenTouch' || act === 'sheet') {
      const l = rnd.pick(ls), at = pointOn(st, l, rnd);
      if (!at) { lost = wasLost; log.push(tag + ' skipped'); continue; }
      const tgt = dragTarget(st, at.p);
      let d = null;
      for (let k = 0; k < 20 && !d; k++) { const a = rnd.range(0, Math.PI * 2), r = rnd.range(24, 70), e = { x: at.q.x + Math.cos(a) * r, y: at.q.y + Math.sin(a) * r }; if (onScreen(st, e, 46)) d = { x: e.x - at.q.x, y: e.y - at.q.y }; }
      if (!d) { lost = wasLost; log.push(tag + ' skipped'); continue; }
      const to = { x: at.q.x + d.x, y: at.q.y + d.y };
      await page.waitForTimeout(340);
      const opt = { steps: 8 };
      if (act === 'cancelDrag') opt.end = 'cancel';
      if (act === 'lostDrag') { opt.end = 'lose'; opt.how = rnd.pick(['', 'touch']); lost = true; }
      if (act === 'three') opt.mid = async () => { await fingers.down(2, at.q.x + 40, at.q.y + 70); await fingers.down(3, at.q.x - 50, at.q.y + 60); await page.waitForTimeout(20); await fingers.up(3); await fingers.up(2); };
      if (act === 'sheet') opt.mid = async () => { await page.evaluate((open) => { const c = window.LEStudio; if (open) c.openPanel('background'); else c.closePanel(); }, !st.panel); };
      if (act === 'three' && fingers.kind === 'real') { lost = wasLost; log.push(tag + ' skipped'); continue; }   /* CDP lifts every finger at once */
      await G.drag(at.q, to, opt);
      if (act === 'dragThenTouch') { await G.drag({ x: to.x - d.x * 0.1, y: to.y - d.y * 0.1 }, { x: to.x + 4, y: to.y + 3 }, { steps: 2, rest: 30 }); }
      await settle(page);
      const a = await state();
      if (act === 'dragThenTouch') { if (a.crop) bad('a drag followed at once by a touch was taken as a double tap (cropping started)'); }
      else if (act === 'three' || act === 'sheet') { /* the common checks below */ }
      else {
        const m0 = byId(st, tgt.sid), m1 = byId(a, tgt.sid), tol = SNAP / st.zoom + 0.6;
        if (!m1) bad('the dragged thing is gone');
        else {
          const gx = (m1.x - m0.x) * st.zoom, gy = (m1.y - m0.y) * st.zoom;
          if (!near(gx, d.x, SNAP + 0.6) || !near(gy, d.y, SNAP + 0.6)) bad('a drag of ' + [d.x, d.y].map(Math.round) + ' px on ' + m0.type + ' moved it ' + [gx, gy].map((v) => Math.round(v * 10) / 10) + ' px (zoom ' + st.zoom.toFixed(3) + ', tolerance ' + tol.toFixed(1) + '; selected before [' + st.sel + '], finger on ' + l.type + ' ' + l.id + ' at page ' + [at.p.x, at.p.y].map(Math.round) + '; ' + st.layers.map((x) => x.id + ':' + x.type + (x.groupId ? '<' + x.groupId : '') + ' ' + [x.x, x.y, x.w, x.h, x.rotation].map(Math.round)).join(' / ') + ')');
          if (!lost && a.sel.indexOf(tgt.sid) < 0) bad('the dragged thing is not selected after the drag: [' + a.sel + ']');
        }
        st.layers.forEach((x) => { if (x.type === 'group' || tgt.moves.indexOf(topGroup(st, x.id)) >= 0 || tgt.moves.indexOf(x.id) >= 0 || x.id === tgt.sid || topGroup(st, x.id) === tgt.sid) return; const y = byId(a, x.id); if (y && (Math.abs(y.x - x.x) > 0.01 || Math.abs(y.y - x.y) > 0.01)) bad('the drag also moved ' + x.id); });
      }
    } else if (act === 'moveHandle' || act === 'resize' || act === 'rotate') {
      if (!st.sel.length) { const l = rnd.pick(ls), at = pointOn(st, l, rnd); if (!at) { lost = wasLost; log.push(tag + ' skipped'); continue; } await page.waitForTimeout(340); await G.tap(at.q); await settle(page); st = await state(); }
      if (!st.sel.length || st.editing) { lost = wasLost; log.push(tag + ' skipped'); continue; }
      const one = st.sel.length === 1 ? byId(st, st.sel[0]) : null;
      if (act === 'moveHandle') {
        const hd = st.handles.find((x) => x.name === 'move');
        if (!hd || !hd.shown || hd.hit !== 'move') { bad('no Move handle to drag'); continue; }
        let d = null;
        for (let k = 0; k < 20 && !d; k++) { const a = rnd.range(0, Math.PI * 2), r = rnd.range(14, 60), e = { x: hd.x + Math.cos(a) * r, y: hd.y + Math.sin(a) * r }; if (onScreen(st, e, 46)) d = { x: e.x - hd.x, y: e.y - hd.y }; }
        if (!d) { lost = wasLost; log.push(tag + ' skipped'); continue; }
        await G.drag(hd, { x: hd.x + d.x, y: hd.y + d.y }, { steps: 6 });
        await settle(page);
        const a = await state();
        st.sel.forEach((id) => { const m0 = byId(st, id), m1 = byId(a, id); if (!m1) return; const gx = (m1.x - m0.x) * st.zoom, gy = (m1.y - m0.y) * st.zoom; if (!near(gx, d.x, SNAP + 0.6) || !near(gy, d.y, SNAP + 0.6)) bad('the Move handle dragged ' + [d.x, d.y].map(Math.round) + ' px moved ' + m0.type + ' by ' + [gx, gy].map((v) => Math.round(v * 10) / 10) + ' px'); });
        if (a.sel.join() !== st.sel.join()) bad('the Move handle changed the selection');
      } else if (act === 'resize') {
        if (!one || one.type === 'group') { lost = wasLost; log.push(tag + ' skipped'); continue; }
        const name = rnd.pick(['nw', 'ne', 'se', 'sw']), hd = st.handles.find((x) => x.name === name);
        if (!hd || !hd.shown || hd.hit !== name) { log.push(tag + ' skipped (handle ' + name + ' under ' + (hd && hd.hit) + ')'); continue; }
        const d = { x: rnd.range(-40, 40), y: rnd.range(-40, 40) };
        if (!onScreen(st, { x: hd.x + d.x, y: hd.y + d.y }, 10)) { lost = wasLost; log.push(tag + ' skipped'); continue; }
        const opp = { nw: [1, 1], ne: [0, 1], se: [0, 0], sw: [1, 0] }[name], seen = (x) => Object.assign({}, x, { flipX: false, flipY: false }), fix0 = toWorld(seen(one), one.w * opp[0], one.h * opp[1]);   /* (the handles stand round the box as it is seen, also on a mirrored thing) */
        await G.drag(hd, { x: hd.x + d.x, y: hd.y + d.y }, { steps: 6 });
        await settle(page);
        const a = await state(), n = byId(a, one.id);
        if (!n) { bad('the resized thing is gone'); continue; }
        const fix1 = toWorld(seen(n), n.w * opp[0], n.h * opp[1]);
        if (Math.hypot(fix1.x - fix0.x, fix1.y - fix0.y) > 0.05 + 0.002 * Math.max(one.w, one.h)) bad('resizing from ' + name + ' moved the opposite corner by ' + Math.hypot(fix1.x - fix0.x, fix1.y - fix0.y).toFixed(2));
        if (!(n.w >= 7.99) || !(n.h >= 7.99)) bad('resized below the smallest size: ' + [n.w, n.h]);
        if (n.flipX !== one.flipX || n.flipY !== one.flipY) bad('resizing flipped the thing');
        if (Math.abs(n.rotation - one.rotation) > 1e-6) bad('resizing from ' + name + ' turned the thing from ' + one.rotation + ' to ' + n.rotation + ' (' + one.type + ' ' + [one.w, one.h].map(Math.round) + ' -> ' + [n.w, n.h].map(Math.round) + ', handle at ' + [hd.x, hd.y].map(Math.round) + ', others ' + st.handles.filter((x) => x.shown).map((x) => x.name + ' ' + Math.round(x.x) + ',' + Math.round(x.y)).join(' ') + ')');
      } else {
        const hd = st.handles.find((x) => x.name === 'rotate');
        if (!one || one.type === 'group' || !hd || !hd.shown || hd.hit !== 'rotate') { lost = wasLost; log.push(tag + ' skipped'); continue; }
        const c0 = toScreen(st, centre(one)), a0 = Math.atan2(hd.y - c0.y, hd.x - c0.x), r0 = Math.hypot(hd.x - c0.x, hd.y - c0.y);
        if (r0 < 30) { lost = wasLost; log.push(tag + ' skipped'); continue; }
        const turn = rnd.range(-70, 70), e = { x: c0.x + Math.cos(a0 + rad(turn)) * r0, y: c0.y + Math.sin(a0 + rad(turn)) * r0 };
        if (!onScreen(st, e, 6)) { lost = wasLost; log.push(tag + ' skipped'); continue; }
        await G.drag(hd, e, { steps: 8 });
        await settle(page);
        const a = await state(), n = byId(a, one.id);
        if (!n) { bad('the turned thing is gone'); continue; }
        if (Math.abs(angDiff(n.rotation - one.rotation, turn)) > 4.5) bad('the turn handle moved ' + turn.toFixed(1) + ' degrees about the middle turned it ' + (n.rotation - one.rotation).toFixed(1));
        const c1 = centre(n), cc = centre(one);
        if (Math.hypot(c1.x - cc.x, c1.y - cc.y) > 0.05) bad('turning moved the middle');
        if (Math.abs(n.w - one.w) > 0.01 || Math.abs(n.h - one.h) > 0.01) bad('turning changed the size');
      }
    } else if (act === 'pinchItem' || act === 'lostPinch') {
      const cand = ls.filter((l) => Math.min(l.w, l.h) * st.zoom > 50), l = cand.length ? rnd.pick(cand) : null, at = l && pointOn(st, l, rnd);
      if (!at) { lost = wasLost; log.push(tag + ' skipped'); continue; }
      await page.waitForTimeout(340);
      await G.tap(at.q);
      await settle(page);
      st = await state();
      const sid = topGroup(st, l.id);
      if (st.sel.join() !== sid || st.editing) { lost = wasLost; log.push(tag + ' skipped'); continue; }
      const it = byId(st, sid), c = toScreen(st, centre(it));
      if (!onScreen(st, c, 60)) { lost = wasLost; log.push(tag + ' skipped'); continue; }
      const k = rnd.range(0.6, 1.7), turn = rnd.pick([0, 0, rnd.range(-50, 50)]), sh = { x: rnd.range(-18, 18), y: rnd.range(-18, 18) };
      const d0 = 70, d1 = d0 * k, ang = rnd.range(0, Math.PI);
      const far = Math.max(d0, d1) / 2 + 24;
      /* the fingers start on the thing, not on one of its handles (a finger on a handle resizes) */
      if (!clearOfHandles(st, { x: c.x - Math.cos(ang) * d0 / 2, y: c.y - Math.sin(ang) * d0 / 2 }) || !clearOfHandles(st, { x: c.x + Math.cos(ang) * d0 / 2, y: c.y + Math.sin(ang) * d0 / 2 })) { lost = wasLost; log.push(tag + ' skipped'); continue; }
      if (!onScreen(st, { x: c.x - far, y: c.y - far }, 4) || !onScreen(st, { x: c.x + far + Math.abs(sh.x), y: c.y + far + Math.abs(sh.y) }, 4)) { lost = wasLost; log.push(tag + ' skipped'); continue; }
      const opt = { angle: ang };
      if (act === 'lostPinch') { opt.end = rnd.pick(['lose', 'lose1']); opt.how = rnd.pick(['', 'touch']); lost = true; }
      if (act === 'lostPinch' && fingers.kind === 'real') opt.end = 'lose';
      await G.pinch(c, d0, d1, rad(turn), sh, opt);
      await settle(page);
      const a = await state();
      if (it.type !== 'group') {
        const n = byId(a, sid);
        if (!n) { bad('the pinched thing is gone'); continue; }
        if (!near(n.w / it.w, k, 0.03 * k + 0.01) || !near(n.h / it.h, k, 0.03 * k + 0.01)) bad('two fingers spread by ' + k.toFixed(3) + ' scaled ' + it.type + ' by ' + (n.w / it.w).toFixed(3) + ' x ' + (n.h / it.h).toFixed(3));
        if (Math.abs(angDiff(n.rotation - it.rotation, turn)) > 4.6) bad('two fingers turned by ' + turn.toFixed(1) + ' turned it ' + (n.rotation - it.rotation).toFixed(1));
        /* the point between the fingers stays between them: it was the middle of the thing, so the middle moves with the pair */
        const c1 = toScreen(st, centre(n));
        if (Math.hypot(c1.x - (c.x + sh.x), c1.y - (c.y + sh.y)) > 2.5) bad('the thing did not stay under the fingers: its middle is ' + Math.hypot(c1.x - (c.x + sh.x), c1.y - (c.y + sh.y)).toFixed(1) + ' px off');
        if (Math.abs(a.zoom - st.zoom) > 1e-9) bad('two fingers on the selection zoomed the view');
      }
    } else if (act === 'pinchView') {
      /* nothing selected: two fingers anywhere zoom the view about the point between them */
      const q = emptyPoint(st, rnd);
      if (q) { await G.tap(q); await settle(page); st = await state(); }
      else if (st.sel.length) { await page.evaluate(() => window.LEStudio.scene.select([])); await settle(page); st = await state(); }
      if (st.sel.length) { lost = wasLost; log.push(tag + ' skipped'); continue; }
      const c = { x: st.box.left + st.box.width * rnd.range(0.35, 0.65), y: st.box.top + st.box.height * rnd.range(0.35, 0.65) };
      const k = rnd.range(0.7, 1.6), d0 = 80, pg = toPage(st, c);
      if (!onScreen(st, { x: c.x - d0 * k / 2 - 6, y: c.y }, 2) || !onScreen(st, { x: c.x + d0 * k / 2 + 6, y: c.y }, 2)) { lost = wasLost; log.push(tag + ' skipped'); continue; }
      await G.pinch(c, d0, d0 * k, 0, null, {});
      await page.waitForTimeout(250);
      const a = await state(), want = Math.min(8, Math.max(0.05, st.zoom * k));
      /* the canvas changed size under the fingers (a sheet came or went): the view was fitted again, nothing to compare */
      if (Math.abs(a.box.height - st.box.height) > 1 || a.panel !== st.panel || a.sheet !== st.sheet) note = 'refitted';
      else if (!near(a.zoom / want, 1, 0.03)) bad('two fingers on the view spread by ' + k.toFixed(3) + ' changed the zoom from ' + st.zoom.toFixed(4) + ' to ' + a.zoom.toFixed(4));
      else { const back = toScreen(a, pg); if (Math.hypot(back.x - c.x, back.y - c.y) > 3) bad('the page point between the fingers moved ' + Math.hypot(back.x - c.x, back.y - c.y).toFixed(1) + ' px while zooming'); }
      st.layers.forEach((x) => { const y = byId(a, x.id); if (y && (y.x !== x.x || y.y !== x.y || y.w !== x.w || y.h !== x.h)) bad('zooming the view changed ' + x.id); });
      /* back to a view that shows the page, as the Fit button does */
      await page.evaluate(() => { const c2 = window.LEStudio; if (c2.fit) c2.fit(); else c2.scene.fit(); });
    } else if (act === 'lostPress') {
      const l = rnd.pick(ls), at = pointOn(st, l, rnd);
      if (!at) { lost = wasLost; log.push(tag + ' skipped'); continue; }
      await G.press(at.q, rnd.pick([60, 700]), { end: 'lose' });
      lost = true;
    } else if (act === 'palm') {
      if (fingers.kind === 'real') { lost = wasLost; log.push(tag + ' skipped'); continue; }
      /* a thumb rests on the canvas edge; a finger then drags something: it must be a drag, not a pinch */
      const l = rnd.pick(ls), at = pointOn(st, l, rnd);
      if (!at) { lost = wasLost; log.push(tag + ' skipped'); continue; }
      const rest = { x: st.box.left + 12, y: st.box.top + st.box.height - 14 };
      const tgt = dragTarget(st, at.p), d = { x: at.q.x < st.box.left + st.box.width / 2 ? 34 : -34, y: 0 };
      if (!onScreen(st, { x: at.q.x + d.x, y: at.q.y }, 46)) { lost = wasLost; log.push(tag + ' skipped'); continue; }
      await fingers.down(7, rest.x, rest.y);
      await page.waitForTimeout(1400);
      const sel0 = (await state()).sel.slice();
      const z0 = st.zoom, before = await state();
      const t2 = dragTarget(before, at.p), b0 = byId(before, t2.sid);
      await fingers.down(8, at.q.x, at.q.y);
      for (let s = 1; s <= 6; s++) { await fingers.move(8, at.q.x + d.x * s / 6, at.q.y); await page.waitForTimeout(16); }
      await fingers.up(8);
      await page.waitForTimeout(60);
      await fingers.up(7);
      await settle(page);
      const a = await state(), b1 = byId(a, t2.sid);
      if (Math.abs(a.zoom - z0) > 1e-6 && a.sheet === before.sheet && a.panel === before.panel) bad('a resting thumb turned a one-finger drag into a zoom');
      if (b1 && (!near((b1.x - b0.x) * before.zoom, d.x, SNAP + 0.6) || Math.abs(b1.w - b0.w) > 0.01)) bad('with a thumb resting, a drag of ' + d.x + ' px moved it ' + ((b1.x - b0.x) * before.zoom).toFixed(1) + ' px and changed its width by ' + (b1.w - b0.w).toFixed(1));
      note = 'sel ' + sel0 + ' ' + tgt.sid;
    } else if (act === 'undo') {
      if (!st.undo) { lost = wasLost; log.push(tag + ' skipped'); continue; }
      await page.evaluate(() => window.LEStudio.scene.undo());
      await settle(page);
    }
    const end = await state();
    checkCommon(end, fails, tag, { lost });
    const errs = (page.errors || []).slice(errorsSeen);
    errorsSeen = (page.errors || []).length;
    if (errs.length) bad('the page reported: ' + errs.slice(0, 2).join(' | '));
    log.push(tag + ' ok' + (note ? ' ' + note : ''));
  }
  if (o.tail === false) return { fails, log };   /* one part of a longer walk (studio-walk.js) */
  /* after the walk (and whatever was lost on the way): one plain touch puts everything right */
  await closeMenus(page);
  await settle(page);
  let st = await state();
  const l = leaves(st).find((x) => pointOn(st, x, rnd));
  if (l) {
    const at = pointOn(st, l, rnd);
    await page.waitForTimeout(340);
    await G.tap(at.q);
    await settle(page);
    st = await state();
    checkCommon(st, fails, 'end', {});
    if (st.sel.join() !== topGroup(st, l.id)) fails.push('end: after the walk a tap on ' + l.id + ' selected [' + st.sel + ']');
  }
  return { fails, log };
}

/* No drift: the same pinch out and back, many times, leaves the thing where and as big as it was. */
async function drift(page, fingers, id, rounds) {
  const G = T.gestures(page, fingers);
  const get = () => page.evaluate(pageState);
  await page.evaluate((i) => window.LEStudio.scene.select([i]), id);
  await settle(page);
  const s0 = await get(), l0 = byId(s0, id), c = toScreen(s0, centre(l0));
  for (let i = 0; i < (rounds || 8); i++) {
    await G.pinch(c, 60, 96, Math.PI / 6, { x: 10, y: -6 }, { rest: 60 });
    const s = await get(), m = toScreen(s, centre(byId(s, id)));
    await G.pinch(m, 96, 60, -Math.PI / 6, { x: -10, y: 6 }, { rest: 60 });
  }
  await settle(page);
  const s1 = await get(), l1 = byId(s1, id);
  return { dw: l1.w - l0.w, dh: l1.h - l0.h, dx: l1.x - l0.x, dy: l1.y - l0.y, dr: angDiff(l1.rotation, l0.rotation), w: l0.w, zoom: s0.zoom };
}

/* A page-sized photo with a few things on it: what most people have on the canvas. Returns the ids. */
async function populate(page) {
  return page.evaluate(() => {
    const s = window.LEStudio.scene, W = s._doc.width, H = s._doc.height, u = Math.min(W, H);
    const add = (x) => { const L = s.add(x); return (L && L.id) || s.layers().slice(-1)[0].id; };
    const ids = {};
    ids.base = (s.layers()[0] || {}).id;
    ids.rect = add({ type: 'shape', shape: 'rectangle', x: W * 0.08, y: H * 0.1, w: u * 0.3, h: u * 0.24, fill: { type: 'solid', color: '#1E6B45' } });
    ids.text = add({ type: 'text', text: 'Sale', x: W * 0.5, y: H * 0.12, w: u * 0.5, h: u * 0.2, size: u * 0.16 });
    ids.dot = add({ type: 'shape', shape: 'ellipse', x: W * 0.86, y: H * 0.46, w: u * 0.05, h: u * 0.05, fill: { type: 'solid', color: '#D9483F' } });
    ids.tilt = add({ type: 'shape', shape: 'rectangle', x: W * 0.1, y: H * 0.6, w: u * 0.34, h: u * 0.22, rotation: 30, fill: { type: 'solid', color: '#3F67D9' } });
    const a = add({ type: 'shape', shape: 'rectangle', x: W * 0.56, y: H * 0.6, w: u * 0.16, h: u * 0.16, fill: { type: 'solid', color: '#F2B544' } });
    const b = add({ type: 'shape', shape: 'ellipse', x: W * 0.7, y: H * 0.66, w: u * 0.18, h: u * 0.18, fill: { type: 'solid', color: '#8A4FD3' } });
    const g = s.group([a, b]);
    ids.group = (g && g.id) || (typeof g === 'string' ? g : s.layers().find((l) => l.type === 'group').id);
    s.select([]);
    return ids;
  });
}

/* The studio on a phone with a photo opened the way the start screen does it. `kind`: chromium | webkit. */
async function openPhone(browser, base, kind, device, photo, over) {
  const pw = require('playwright');
  const d = pw.devices[device || 'iPhone 13'];
  const o = kind === 'webkit' ? Object.assign({}, d) : { viewport: d.viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: d.userAgent };
  const ctx = await browser.newContext(Object.assign(o, { serviceWorkers: 'block', colorScheme: 'light' }, over || {}));
  await ctx.addInitScript(() => { try { localStorage.setItem('le-photo-setup', '"seen"'); localStorage.setItem('le-makers-mode', '{"*":"full"}'); } catch (e) { /* storage blocked */ } });
  const page = await ctx.newPage();
  page.errors = [];
  /* (WebKit prints the viewport's interactive-widget key, which it does not know, as an error) */
  page.on('console', (m) => { if (m.type() === 'error' && !/interactive-widget/.test(m.text())) page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(async (p) => {
    const b = await (await fetch('/assets/photos/collage/' + p + '.jpg')).blob();
    await window.LEStudio.newFromPhoto(new File([b], p + '.jpg', { type: 'image/jpeg' }));
  }, photo || 'people-07');
  await page.waitForFunction(() => window.LEStudio.scene.layers().length === 1, null, { timeout: 20000 });
  await page.waitForTimeout(600);
  /* the walk asserts on handles: a message over the canvas for a few seconds is not what is being tested */
  await page.addStyleTag({ content: '.sx-toast, .sx-coach, .le-coach { display: none !important; }' });
  return page;
}

/* WebKit, from wherever Playwright keeps it: the shared folder, or inside node_modules (PLAYWRIGHT_BROWSERS_PATH=0 installs). */
async function launchWebkit() {
  const pw = require('playwright'), fs = require('fs'), path = require('path');
  try { return await pw.webkit.launch(); } catch (e) {
    const dir = path.join(path.dirname(require.resolve('playwright-core/package.json')), '.local-browsers');
    const wk = fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => /^webkit-/.test(n)).sort().pop() : null;
    const exe = wk && ['Playwright.exe', 'pw_run.sh'].map((n) => path.join(dir, wk, n)).find((p) => fs.existsSync(p));
    if (!exe) throw e;
    return pw.webkit.launch({ executablePath: exe });
  }
}

module.exports = { launchWebkit, walk, checkCommon, drift, populate, openPhone, pageState, settle, closeMenus, model: { wordsUnder, topAt, dragTarget, toScreen, toPage, toWorld, toLocal, byId, topGroup, centre, pointOn, leaves, onScreen } };
