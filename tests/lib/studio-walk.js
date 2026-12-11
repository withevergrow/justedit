/* One walk over everything at once (tests/studio-walk.test.js runs short ones, tests/qa/studio-walk.js long ones): fingers on
   the canvas, panels and tabs, undo and redo, cropping, typing, layers added, locked, grouped and deleted, pages, zoom,
   the phone turned, the app left and come back to. Seeded: the same seed walks the same walk.

   What must hold after every step:
     - the panel shell is sound (panel-walk.js pageCheck, LEStudio.panels.check) and the scene is idle (canvas-walk.js);
     - THE CANVAS ANSWERS: a thing that is seen on the canvas is selected by a tap (two, when the first one ends cropping or
       typing), and a drag on it then moves it with the finger. Whatever state the studio was left in. This is the report
       this walk exists for ("nothing could be selected, moved or resized"); nothing is closed or repaired before the taps.
     - with a half sheet open the canvas keeps 40 % of the screen's height (phones);
     - no error, also none swallowed by the scene's own event listeners. */
'use strict';
const T = require('./touch.js');
const W = require('./canvas-walk.js');
const PW = require('./panel-walk.js');
const M = W.model;

/* Fingers of a mouse, for the desktop walk. */
function mouse(page) {
  return { kind: 'mouse', down: async (id, x, y) => { await page.mouse.move(x, y); await page.mouse.down(); }, move: (id, x, y) => page.mouse.move(x, y), up: () => page.mouse.up(), cancel: () => page.mouse.up(), lose: () => page.mouse.up(), close: async () => {} };
}

async function watch(page) {
  await page.evaluate(() => {
    if (window.__sw) return;
    window.__sw = { errs: [] };
    /* the scene swallows what its listeners throw (P._emit): here it is heard */
    const s = window.LEStudio.scene;
    s._emit = function (ev, payload) { (this._ev[ev] || []).slice().forEach((fn) => { try { fn(payload); } catch (e) { window.__sw.errs.push(ev + ': ' + (e && e.stack || e)); } }); };
  });
}

const PANELS = ['design', 'elements', 'text', 'uploads', 'background', 'photo', 'adjust', 'filters', 'effects', 'layers', 'apps', 'export', 'more', 'cutout', 'ai', 'edit', 'draw'];

async function walk(page, fingers, o) {
  const rnd = T.rng(o.seed || 1), G = T.gestures(page, fingers), fails = [], log = [], isMouse = fingers.kind === 'mouse';
  const state = () => page.evaluate(W.pageState);
  const vp0 = page.viewportSize();
  await watch(page);
  let step = 0, tag = '', seen = 0, taps = 0;
  const bad = (m) => fails.push(tag + ': ' + m + '   [before: ' + log.slice(-5).join(' > ') + ']');
  const tapEl = async (sel) => {
    const pt = await page.evaluate((q) => { const e = [].slice.call(document.querySelectorAll(q)).filter((n) => n.getClientRects().length && !n.disabled)[0]; if (!e) return null; const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, t = document.elementFromPoint(x, y); return t && (t === e || e.contains(t)) ? { x, y } : { covered: String(t && (t.id || t.className)) }; }, sel);
    if (!pt || pt.covered) return pt ? 'covered by ' + pt.covered : 'absent';
    if (isMouse) await page.mouse.click(pt.x, pt.y); else await page.touchscreen.tap(pt.x, pt.y);
    return '';
  };
  /* a point of the thing that a finger reaches: on the canvas, not under anything of the studio's */
  async function reach(st, l) {
    for (let k = 0; k < 30; k++) {
      const p = M.toWorld(l, l.w * rnd.range(0.15, 0.85), l.h * rnd.range(0.15, 0.85)), q = M.toScreen(st, p);
      if (!M.onScreen(st, q, 26)) continue;
      if (st.handles.some((h) => h.shown && Math.hypot(q.x - h.x, q.y - h.y) < 34)) continue;
      const t = M.topAt(st, p);
      if (!t || t.id !== l.id || M.wordsUnder(st, l, p)) continue;
      if (await page.evaluate((z) => { const e = document.elementFromPoint(z.x, z.y); return !!e && !!e.closest('#sx-scene, .le-scene') && !e.closest('[data-h]'); }, q)) return { p, q };
    }
    return null;
  }
  async function answers() {
    /* menus and dialogs are closed the way a person does: their own Close, or Escape */
    for (let i = 0; i < 3 && await page.evaluate(() => !!document.querySelector('.sx-ctx-sheet, .sx-ctx, dialog[open], .pk-sheet.is-on, .pk-pop.is-on') || !document.getElementById('sx-pop').hidden || !document.getElementById('sx-modal').hidden); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(400); }
    let st = await state();
    if (st.sheet === 'full' && st.panel && !isMouse) { await page.evaluate(() => window.LEStudio.sheet('half')); await W.settle(page); st = await state(); }
    if (st.tool !== 'select' && st.tool !== 'crop') { if (st.panel === 'draw' || st.tool === 'draw') { await page.evaluate(() => { window.LEStudio.closePanel(); window.LEStudio.scene.setTool('select'); }); await W.settle(page); st = await state(); } else { bad('the canvas tool is left at "' + st.tool + '"'); return; } }
    const ls = M.leaves(st);
    if (!ls.length) return;
    let l = null, at = null;
    for (let k = 0; k < 6 && !at; k++) { l = rnd.pick(ls); at = await reach(st, l); }
    if (!at) { await page.evaluate(() => window.LEStudio.fit ? window.LEStudio.fit() : window.LEStudio.scene.fit()); await W.settle(page); st = await state(); for (let k = 0; k < 8 && !at; k++) { l = rnd.pick(ls); at = await reach(st, l); } }
    if (!at) { log.push('nothing in reach'); return; }
    const busy = st.crop || st.editing, want = M.topGroup(st, l.id);
    /* (a tap on words already selected starts typing; on a stacked thing it may pick the one below: a plain second tap is enough) */
    /* (the photo being cropped itself: its own Done, on the canvas) */
    if (st.crop && l.type === 'image') { const r = await tapEl('.sx-modebar [data-mode-act="done"]'); if (r) bad('cropping has no Done to press: ' + r); await W.settle(page); st = await state(); const n = M.byId(st, l.id); at = n && await reach(st, n); if (!at) return; }
    let ok = false;
    for (let i = 0; i < (busy ? 3 : 2) && !ok; i++) {
      await page.waitForTimeout(380);
      await G.tap(at.q); taps++;
      await page.waitForTimeout(450);   /* (a pick opens Edit 320 ms later, and the page makes room) */
      await W.settle(page);
      const a = await state();
      ok = a.sel.indexOf(want) >= 0 && !a.crop;
      if (!ok) { st = a; const n = M.byId(a, l.id); if (!n) return; at = await reach(a, n) || at; }
    }
    if (!ok) { const a = await state(), bar = await page.evaluate(() => (window.LEStudioModes && window.LEStudioModes.active()) || ''); bad('THE CANVAS DOES NOT ANSWER: taps on ' + l.type + ' ' + l.id + ' left [' + a.sel + '] selected (crop ' + a.crop + ', typing ' + a.editing + ', mode ' + bar + ', panel ' + a.panel + ', tool ' + a.tool + ', under the finger ' + await page.evaluate((z) => { const e = document.elementFromPoint(z.x, z.y); return e && (e.id || e.className); }, at.q) + ')'); return; }
    /* and it moves */
    st = await state();
    if (st.editing) { await page.evaluate(() => window.LEStudio.scene._commitEdit(true)); await page.waitForTimeout(900); await W.settle(page); st = await state(); }
    const n = M.byId(st, l.id), g = n && await reach(st, n);
    if (!g) return;
    const c = M.toScreen(st, { x: st.doc.w / 2, y: st.doc.h / 2 }), d = { x: g.q.x < c.x ? 34 : -34, y: g.q.y < c.y ? 22 : -22 };
    if (!M.onScreen(st, { x: g.q.x + d.x, y: g.q.y + d.y }, 46)) return;
    await page.waitForTimeout(380);
    const t = isMouse ? { sid: want } : M.dragTarget(st, g.p), m0 = M.byId(st, t.sid);
    let was = null;
    await G.drag(g.q, { x: g.q.x + d.x, y: g.q.y + d.y }, { steps: 6, mid: async () => { was = await page.evaluate((z) => { const s = window.LEStudio.scene, e = document.elementFromPoint(z.x, z.y); return { input: s.inputState(), drag: (s._gesture || {}).roots, under: e && (e.id || e.className || e.tagName), view: s.view() }; }, g.q); } });
    await W.settle(page);
    const a = await state(), m1 = M.byId(a, t.sid);
    if (!m1) { bad('the dragged thing is gone'); return; }
    const dx = (m1.x - m0.x) * st.zoom, dy = (m1.y - m0.y) * st.zoom;
    if (Math.abs(dx - d.x) > 7.1 || Math.abs(dy - d.y) > 7.1) bad('THE CANVAS DOES NOT ANSWER: a drag of ' + [d.x, d.y] + ' px on ' + m0.type + ' moved it ' + [dx, dy].map((v) => v.toFixed(1)) + ' (panel ' + a.panel + ', sel ' + a.sel + ', mid-drag ' + JSON.stringify(was) + ', view before ' + [st.zoom, st.panX, st.panY] + ', finger ' + [g.q.x, g.q.y].map(Math.round) + ')');
  }
  const ui = {
    tab: async () => { const ids = await page.evaluate(() => [].slice.call(document.querySelectorAll((window.LEStudio.isPhone() ? '#sx-tabs' : '#sx-rail') + ' [data-panel-btn]')).filter((n) => n.getClientRects().length).map((b) => b.getAttribute('data-panel-btn'))); const id = rnd.pick(ids); const r = await tapEl('[data-panel-btn="' + id + '"]'); return id + (r ? ' (' + r + ')' : ''); },
    open: async () => { const id = rnd.pick(PANELS), opts = id === 'background' ? { tab: rnd.pick(['gradients', 'solid', 'patterns', '']) } : {}; await page.evaluate(([i, p]) => { if (window.LEStudioPanels[i] || i === 'photo') window.LEStudio.openPanel(i, p); }, [id, opts]); return id; },
    burst: async () => { const ids = [rnd.pick(PANELS), rnd.pick(PANELS), rnd.pick(PANELS)]; await page.evaluate((a) => a.forEach((i) => { if (window.LEStudioPanels[i]) window.LEStudio.openPanel(i); }), ids); return ids.join('>'); },
    close: async () => (await tapEl('#sx-panel-head [data-cmd="closePanel"]')) || '',
    sheet: async () => { const n = rnd.pick(['peek', 'half', 'full']); await page.evaluate((x) => window.LEStudio.sheet(x), n); return n; },
    gripDrag: async () => { const how = rnd.pick(['up', 'up', 'cancel', 'lost']); await page.evaluate(PW.pageDrag, { sel: '#sx-grip', dy: rnd.pick([-260, -90, 120, 320]), how, steps: 5 }).catch(() => {}); if (how === 'lost') { await page.waitForTimeout(150); await tapEl('#sx-head .sx-title, #sx-head'); } return how; },
    tile: async () => { const r = await page.evaluate((u) => { const t = [].slice.call(document.querySelectorAll('#sx-panel-body .pk-tile, #sx-panel-body .sxg-tile, #sx-panel-body .sx-swatch, #sx-panel-body .pk-sw')).filter((n) => n.getClientRects().length); const e = t[Math.floor(u * Math.min(8, t.length))]; if (!e) return 'none'; e.scrollIntoView({ block: 'nearest' }); const q = e.getBoundingClientRect(); window.__swT = { x: q.left + q.width / 2, y: q.top + q.height / 2 }; return 'ok'; }, rnd()); if (r !== 'ok') return 'none'; const p = await page.evaluate(() => window.__swT); if (isMouse) await page.mouse.click(p.x, p.y); else await page.touchscreen.tap(p.x, p.y); return ''; },
    undo: async () => { const r = await tapEl('[data-cmd="undo"]'); if (r) await page.evaluate(() => window.LEStudio.scene.undo()); return r; },
    redo: async () => { await page.evaluate(() => window.LEStudio.scene.redo()); return ''; },
    crop: async () => {
      /* a double tap on the photo, the accident that made the canvas look dead */
      const st = await state(), l = M.leaves(st).filter((x) => x.type === 'image')[0], at = l && await reach(st, l);
      if (!at) return 'no photo in reach';
      await G.tap(at.q); await page.waitForTimeout(60); await G.tap(at.q);
      return '';
    },
    typing: async () => { await page.evaluate(() => { const s = window.LEStudio.scene, l = s.layers().filter((x) => x.type === 'text')[0]; if (l) { s.select([l.id]); s._startEdit(s._find(l.id)); } }); await page.waitForTimeout(120); if (rnd() < 0.5) await page.keyboard.type('x'); return ''; },
    add: async () => { await page.evaluate((k) => { const s = window.LEStudio.scene, W2 = s._doc.width, H = s._doc.height; if (s.layers().length > 12) return; s.add(k ? { type: 'text', text: 'New', x: W2 * 0.3, y: H * 0.3, w: W2 * 0.3, h: H * 0.12, size: H * 0.09 } : { type: 'shape', shape: 'ellipse', x: W2 * 0.5, y: H * 0.5, w: W2 * 0.2, h: W2 * 0.2, fill: { type: 'solid', color: '#287' } }); }, rnd() < 0.5); return ''; },
    del: async () => { await page.evaluate(() => { const s = window.LEStudio.scene; if (s._sel.length && s.layers().length > 4) s.remove(s._sel.slice()); }); return ''; },
    dup: async () => { await page.evaluate(() => { const s = window.LEStudio.scene; if (s._sel.length && s.layers().length < 12) window.LEStudio.cmd('dup'); }); return ''; },
    lock: async () => { await page.evaluate(() => { const c = window.LEStudio, s = c.scene; if (s._sel.length === 1) c.patch(s._sel[0], { locked: true }); }); await page.waitForTimeout(80); await page.evaluate(() => { const c = window.LEStudio; c.scene.layers().forEach((l) => { if (l.locked) c.patch(l.id, { locked: false }); }); }); return ''; },
    flip: async () => { await page.evaluate(() => { const c = window.LEStudio, s = c.scene; if (s._sel.length === 1) { const l = s._find(s._sel[0]); if (l && l.type !== 'group') c.patch(l.id, { flipX: !l.flipX }); } }); return ''; },
    turn: async () => { await page.evaluate((a) => { const c = window.LEStudio, s = c.scene; if (s._sel.length === 1) { const l = s._find(s._sel[0]); if (l && l.type !== 'group' && l.type !== 'image') c.patch(l.id, { rotation: a }); } }, Math.round(rnd.range(-90, 90))); return ''; },
    mask: async () => { await page.evaluate(() => { const c = window.LEStudio, s = c.scene, l = s.layers().filter((x) => x.type === 'image')[0]; if (!l) return; if (!s._assets['mask-w']) { const cv = document.createElement('canvas'); cv.width = 96; cv.height = 64; const x = cv.getContext('2d'); x.ellipse(48, 34, 26, 24, 0, 0, 7); x.fill(); s.addAsset('mask-w', cv); } c.S.baseId = c.S.baseId || l.id; c.patch(l.id, { cutout: l.cutout && l.cutout.enabled ? null : { enabled: true, asset: 'mask-w', model: 'manual' } }); }); return ''; },
    /* the cut-out brush, left by whatever comes next */
    brush: async () => { const r = await page.evaluate(async () => { const c = window.LEStudio, l = c.scene.layers().filter((x) => x.type === 'image')[0]; if (!l || !window.LEStudioCutout || !c.isPhone()) return 'skip'; c.scene.select([l.id]); window.LEStudioCutout.refine(l.id, { manual: true }); return ''; }); if (r) return r; await page.waitForTimeout(700); await page.evaluate(() => window.LEStudio.openPanel('background')); await page.waitForTimeout(900); return ''; },
    strip: async () => { const r = await tapEl('.sx-cutbar:not([hidden]) [data-cutbar="' + rnd.pick(['solid', 'gradients', 'photos']) + '"]'); return r; },
    zoom: async () => { await page.evaluate(([k, x, y]) => { const s = window.LEStudio.scene, v = s.view(); s.setView(Math.min(3, Math.max(0.1, v.zoom * k)), v.panX + x, v.panY + y); }, [rnd.range(0.6, 1.8), rnd.range(-120, 120), rnd.range(-120, 120)]); return ''; },
    rotate: async () => { await page.setViewportSize({ width: vp0.height, height: vp0.width }); await page.waitForTimeout(rnd.pick([60, 500])); await page.setViewportSize(vp0); return ''; },
    /* the phone turned, or a sheet opened, under a finger that is dragging */
    rotateMid: async () => { const st = await state(), l = rnd.pick(M.leaves(st)), at = l && await reach(st, l); if (!at) return 'skip'; await fingers.down(1, at.q.x, at.q.y); await fingers.move(1, at.q.x + 16, at.q.y + 12); await page.setViewportSize({ width: vp0.height, height: vp0.width }); await page.waitForTimeout(120); await fingers.move(1, at.q.x + 20, at.q.y + 14); if (rnd() < 0.5) await fingers.up(1); else await fingers.lose(1); await page.setViewportSize(vp0); return ''; },
    midDrag: async () => {
      const st = await state(), l = rnd.pick(M.leaves(st)), at = l && await reach(st, l), what = rnd.pick(['undo', 'delete', 'panel', 'close', 'select none', 'load page', 'away']);
      if (!at) return 'skip';
      await page.waitForTimeout(360);
      await fingers.down(1, at.q.x, at.q.y);
      for (let i = 1; i <= 4; i++) { await fingers.move(1, at.q.x + i * 6, at.q.y + i * 4); await page.waitForTimeout(16); }
      const u0 = await page.evaluate(() => window.LEStudio.scene._hist.undo.length);
      await page.evaluate((w) => { const c = window.LEStudio, s = c.scene; if (w === 'undo') s.undo(); else if (w === 'delete') { if (s._sel.length && s.layers().length > 4) s.remove(s._sel.slice()); } else if (w === 'panel') c.openPanel('text'); else if (w === 'close') c.closePanel(); else if (w === 'select none') s.select([]); else if (w === 'load page') s.load(s.toJSON()); else window.dispatchEvent(new Event('blur')); }, what);
      const mid = await page.evaluate(() => JSON.stringify(window.LEStudio.scene._doc.layers));
      for (let i = 5; i <= 8; i++) { await fingers.move(1, at.q.x + i * 6, at.q.y + i * 4); await page.waitForTimeout(16); }
      await fingers.up(1);
      await page.waitForTimeout(60);
      if (what === 'undo' || what === 'load page' || what === 'away') { const end = await page.evaluate(() => JSON.stringify(window.LEStudio.scene._doc.layers)); if (end !== mid && !isMouse) bad('after "' + what + '" under the finger the rest of that drag still changed the design (undo steps ' + u0 + ')'); }
      return what;
    },
    /* two fingers on the tab bar or the sheet while one drags on the canvas */
    restOnTabs: async () => { if (isMouse) return 'skip'; const st = await state(), l = rnd.pick(M.leaves(st)), at = l && await reach(st, l); if (!at || fingers.kind !== 'synth') return 'skip'; await fingers.down(5, 40, st.win.h - 20); await page.waitForTimeout(30); await fingers.down(6, at.q.x, at.q.y); for (let i = 1; i <= 5; i++) { await fingers.move(6, at.q.x + i * 5, at.q.y); await page.waitForTimeout(16); } await fingers.up(6); await fingers.cancel(5); return ''; },
    drift: async () => { const st = await state(), l = rnd.pick(M.leaves(st)), at = l && await reach(st, l); if (!at) return 'skip'; await page.waitForTimeout(360); await fingers.down(1, at.q.x, at.q.y); await fingers.move(1, at.q.x + 4, at.q.y - 3); await page.waitForTimeout(90); await fingers.move(1, at.q.x - 2, at.q.y + 5); await fingers.up(1); await page.waitForTimeout(300); const a = await state(); const n = M.byId(a, l.id); if (n && (Math.abs(n.x - l.x) > 0.01 || Math.abs(n.y - l.y) > 0.01) && !isMouse) bad('a tap with a few px of drift moved ' + l.type); return ''; },
    offScreen: async () => { const st = await state(), l = rnd.pick(M.leaves(st)), at = l && await reach(st, l); if (!at) return 'skip'; await page.waitForTimeout(360); await G.drag(at.q, rnd.pick([{ x: -30, y: at.q.y }, { x: at.q.x, y: -40 }, { x: st.win.w + 30, y: at.q.y }, { x: at.q.x, y: st.win.h - 4 }]), { steps: 5 }); await page.evaluate(() => window.LEStudio.scene.undo()); return ''; },
    flick: async () => { const st = await state(), l = rnd.pick(M.leaves(st)), at = l && await reach(st, l); if (!at) return 'skip'; await page.waitForTimeout(360); await fingers.down(1, at.q.x, at.q.y); await fingers.move(1, at.q.x + (at.q.x > st.win.w / 2 ? -60 : 60), at.q.y); await fingers.up(1); return ''; },
    page: async () => { await page.evaluate(() => { const c = window.LEStudio, p = c.S.project; if (p && p.pages.length < 2 && c.addPage) c.addPage(); }); return ''; },
    away: async () => { await page.evaluate(() => { const set = (h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange')); }; set(true); window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })); setTimeout(() => { set(false); window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); delete document.hidden; delete document.visibilityState; }, 60); }); await page.waitForTimeout(150); return ''; }
  };
  const names = Object.keys(ui), weights = { tab: 4, open: 4, crop: 3, undo: 3, midDrag: 3, gripDrag: 2, tile: 2, sheet: 2, close: 2 };
  const bag = [];
  names.forEach((n) => { if (isMouse && /^(sheet|gripDrag|rotate|rotateMid|restOnTabs|crop|strip)$/.test(n)) return; for (let i = 0; i < (weights[n] || 1); i++) bag.push(n); });
  for (; step < o.steps && fails.length < (o.maxFails || 4); step++) {
    tag = '#' + step;
    try {
      if (!M.leaves(await state()).length) { log.push('a blank page: things added'); await page.evaluate(() => { const s2 = window.LEStudio.scene, w = s2._doc.width, t = s2._doc.height; s2.add({ type: 'shape', shape: 'rectangle', x: w * 0.2, y: t * 0.2, w: w * 0.3, h: t * 0.25, fill: { type: 'solid', color: '#246' } }); s2.add({ type: 'text', text: 'Two', x: w * 0.4, y: t * 0.6, w: w * 0.4, h: t * 0.15, size: t * 0.1 }); s2.select([]); }); await W.settle(page); }
      if (!isMouse && rnd() < 0.4 && (await state()).tool === 'select') {
        const r = await W.walk(page, fingers, { seed: Math.floor(rnd() * 1e9), steps: 1, tail: false, actions: o.canvas, lost: /lost|rotateMid/.test(log.slice(-3).join()) });
        log.push('canvas:' + (r.log[0] || '').replace(/^#0 /, ''));
        r.fails.forEach((f) => bad(f));
      } else {
        const n = rnd.pick(bag), note = await ui[n]();
        log.push(n + (note ? ' ' + note : ''));
        tag += ' ' + log[log.length - 1];
        if (rnd() < 0.2) continue;   /* the next thing comes before this one has settled */
      }
      await W.settle(page, 4000);
      /* the shell */
      let probs = [];
      for (let t0 = Date.now(); Date.now() - t0 < 4000;) { probs = await page.evaluate(PW.pageCheck, true); if (!probs.length) break; await page.waitForTimeout(150); }
      const st = await state();
      if (!st.editing) probs.filter((p) => !(/^S\.pointer/.test(p) && /lost|rotateMid/.test(log.slice(-4).join()))).forEach((p) => bad('panels: ' + p));   /* (typing on a phone: the sheet and the tabs step aside) */
      if (!isMouse && st.win.w < 768 && st.panel && st.sheet === 'half' && !st.editing && st.box.height < st.win.h * 0.4 - 2) bad('the canvas has only ' + Math.round(st.box.height) + ' of ' + st.win.h + ' px with a half sheet (' + st.panel + ')');
      if (st.input.state !== 'idle' && !/lost|rotateMid/.test(log.slice(-4).join())) bad('the scene is in "' + st.input.state + '" with no finger down');
      await answers();
    } catch (e) { bad('the walk threw: ' + String(e.message).split('\n')[0]); }
    const errs = (page.errors || []).slice(seen).concat(await page.evaluate(() => window.__sw ? window.__sw.errs.splice(0) : []).catch(() => ['the page is gone']));
    seen = (page.errors || []).length;
    if (errs.length) bad('the page reported: ' + errs.slice(0, 2).join(' | ').slice(0, 400));
    if (o.say) o.say(step, log[log.length - 1], fails.length);
  }
  return { fails, log, steps: step, taps };
}

module.exports = { walk, mouse, watch };
