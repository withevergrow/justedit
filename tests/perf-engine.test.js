'use strict';
/* The scene's speed work (docs: the header of assets/js/le-objects.js): gesture notes, hold and holdTo, viewRect, layer caches during a
   move, zoom and pan previewed by transform (with the whole page under the view and a fade to the sharp frame), frame-paced pointer moves, handles placed by transform. Every case checks that
   what is on screen at rest is the same picture a whole redraw gives. */
const cases = {};

const DOC = {
  v: 1, width: 800, height: 600, background: { type: 'color', color: '#F4EFE6' },
  layers: [
    { id: 'under', type: 'shape', shape: 'rectangle', x: 60, y: 60, w: 420, h: 300, fill: { type: 'solid', color: '#2F5BD8' }, shadow: { color: 'rgba(0,0,0,.4)', blur: 18, x: 6, y: 10 } },
    { id: 'mid', type: 'shape', shape: 'ellipse', x: 260, y: 180, w: 240, h: 200, fill: { type: 'solid', color: '#E0668E' }, opacity: 0.8 },
    { id: 'words', type: 'text', text: 'Layer caches', x: 120, y: 400, w: 520, h: 70, size: 56, font: 'Plus Jakarta Sans', weight: 700, color: '#17131F' },
    { id: 'over', type: 'shape', shape: 'rectangle', x: 380, y: 120, w: 300, h: 360, rotation: 12, fill: { type: 'solid', color: '#1F9D6B' }, opacity: 0.6 }
  ]
};

async function studio(h, browser, base, vp, doc, opts) {
  const page = await h.open(browser, base, '/studio/', vp || 'desktop', opts || undefined);
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(() => window.LEStudio.useSample());
  await page.waitForFunction(() => window.LEStudio.scene.layers().length > 0);
  await page.evaluate((d) => { const sc = window.LEStudio.scene; sc.load(d); sc.select([]); sc.fit(); }, doc || DOC);
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const sc = window.LEStudio.scene;
    window.__px = () => { const c = sc._canvas; return c.getContext('2d').getImageData(0, 0, c.width, c.height).data; };
    /* The picture a whole redraw gives now, without touching the caches' state. */
    window.__whole = () => { const g = sc._gesture, on = sc._viewOn; sc._gesture = null; sc._viewOn = false; sc._draw(); const d = window.__px(); sc._gesture = g; sc._viewOn = on; return d; };
    window.__diff = (a, b) => { if (a.length !== b.length) return 999; let m = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (d > m) m = d; } return m; };
    window.__frames = (n) => new Promise((res) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : res()); f(); });
  });
  return page;
}

cases['gesture notes: one start and one end per drag, after the last change; a tap reports nothing; the wheel ends by itself'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop');
  await page.evaluate(() => {
    const sc = window.LEStudio.scene; window.__log = [];
    sc.on('gesture', (g) => window.__log.push(g.phase + ':' + g.type));
    sc.on('change', () => window.__log.push('change'));
    sc.on('select', () => window.__log.push('select'));
  });
  const c = await h.centerOf(page, 'words');
  await page.mouse.click(c.x, c.y);
  await page.waitForTimeout(120);
  let log = await page.evaluate(() => window.__log.filter((x) => /:/.test(x)));
  h.assert.equal(log.length, 0, 'a tap is not a gesture: ' + log.join(' '));
  await page.evaluate(() => { window.__log = []; });
  await h.drag(page, c, { x: c.x + 60, y: c.y + 30 }, 10);
  log = await page.evaluate(() => window.__log);
  h.assert.equal(log.filter((x) => x === 'start:move').length, 1, 'one start: ' + log.join(' '));
  h.assert.equal(log.filter((x) => x === 'end:move').length, 1, 'one end: ' + log.join(' '));
  h.assert.equal(log[log.length - 1], 'end:move', 'the end comes last: ' + log.join(' '));
  h.assert(log.indexOf('start:move') < log.indexOf('change'), 'the start comes before the first change');
  /* resize by a handle */
  await page.evaluate(() => { window.__log = []; });
  const se = await h.handleBox(page, 'se');
  await h.drag(page, se, { x: se.x + 30, y: se.y + 20 }, 6);
  log = await page.evaluate(() => window.__log.filter((x) => /:/.test(x)));
  h.assert.equal(log.join(' '), 'start:resize end:resize');
  /* wheel zoom */
  await page.evaluate(() => { window.__log = []; });
  await page.mouse.move(c.x, c.y);
  await page.keyboard.down('Control');
  for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, -60); await page.waitForTimeout(20); }
  await page.keyboard.up('Control');
  log = await page.evaluate(() => window.__log.filter((x) => /:/.test(x)));
  h.assert.equal(log[0], 'start:wheel', 'the wheel gesture opens with the first step: ' + log.join(' '));
  await page.waitForTimeout(260);
  log = await page.evaluate(() => window.__log.filter((x) => /:/.test(x)));
  h.assert.equal(log[log.length - 1], 'end:wheel', 'and ends by itself: ' + log.join(' '));
  h.assert.equal(log.filter((x) => x === 'start:wheel').length, log.filter((x) => x === 'end:wheel').length, 'every start has its end');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['gesture notes on touch: pan with one finger on the empty stage, pinch with two'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone');
  await page.evaluate(() => { window.__log = []; window.LEStudio.scene.on('gesture', (g) => window.__log.push(g.phase + ':' + g.type)); });
  const r = await page.evaluate(() => { const v = window.LEStudio.scene.viewRect(), p = window.LEStudio.scene.pageRect(); return { x: v.left + v.width / 2, y: p.bottom + (v.bottom - p.bottom) / 2, cx: p.left + p.width / 2, cy: p.top + p.height / 2 }; });
  const cdp = await page.context().newCDPSession(page);
  const z0 = await page.evaluate(() => window.LEStudio.scene.zoom());
  const pts = (d) => [{ x: r.cx - d, y: r.cy, id: 1 }, { x: r.cx + d, y: r.cy, id: 2 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(40) });
  for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(40 + i * 10) }); await page.waitForTimeout(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(200);
  const out = await page.evaluate(() => ({ log: window.__log, z: window.LEStudio.scene.zoom(), t: window.LEStudio.scene._canvas.style.transform }));
  h.assert(out.log.indexOf('start:pinch') >= 0 && out.log[out.log.length - 1] === 'end:pinch', 'pinch: ' + out.log.join(' '));
  h.assert(out.z > z0 * 1.5, 'the pinch zoomed in: ' + z0 + ' to ' + out.z);
  h.assert.equal(out.t, '', 'the preview transform is gone at rest');
  const same = await page.evaluate(() => window.__diff(window.__px(), window.__whole()));
  h.assert.equal(same, 0, 'at rest the canvas is the whole redraw');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['hold keeps the last frame while the host changes size, and fits once on release'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForFunction(() => window.LE && window.LE.Scene);
  const r = await page.evaluate(async (doc) => {
    const frames = (n) => new Promise((res) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : res()); f(); });
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:40px;top:60px;width:500px;height:400px;z-index:99999;background:#888';
    document.body.appendChild(host);
    const sc = new window.LE.Scene({ el: host, width: 800, height: 600 });
    sc.load(doc); await frames(4); sc.fit(); await frames(3);
    const cv = host.querySelector('canvas.le-view'), out = {};
    let draws = 0; const d0 = sc._draw; sc._draw = function () { draws++; return d0.apply(this, arguments); };
    out.before = { w: cv.width, h: cv.height, cw: cv.getBoundingClientRect().width };
    out.rect = sc.viewRect(); out.real = host.getBoundingClientRect().toJSON();
    sc.hold(true);
    host.style.width = '300px'; host.style.height = '260px';
    await frames(4);
    out.held = { w: cv.width, h: cv.height, cw: cv.getBoundingClientRect().width, ch: cv.getBoundingClientRect().height, draws };
    sc.update('mid', { x: 300 }); await frames(3);   /* a change still draws, at the held size */
    out.heldDraw = { w: cv.width, draws };
    sc.hold(false);
    out.after = { w: cv.width, h: cv.height, cw: cv.getBoundingClientRect().width, draws, zoom: sc.zoom() };
    /* not held: a size change is followed as before */
    host.style.width = '420px'; await frames(4);
    out.free = { w: cv.width, cw: cv.getBoundingClientRect().width };
    host.style.left = '90px';
    out.stale = sc.viewRect(true).left;
    sc.destroy(); host.remove();
    return out;
  }, DOC);
  h.assert.equal(r.before.w, 500); h.assert.equal(r.before.cw, 500);
  h.assert(Math.abs(r.rect.left - r.real.left) < 0.01 && Math.abs(r.rect.top - r.real.top) < 0.01 && r.rect.width === 500 && r.rect.height === 400 && r.rect.right === r.rect.left + 500, 'viewRect is the host rectangle');
  h.assert.equal(r.held.w, 500, 'held: the bitmap is not reallocated'); h.assert.equal(r.held.h, 400);
  h.assert.equal(r.held.cw, 500, 'held: the frame keeps its size on screen'); h.assert.equal(r.held.ch, 400);
  h.assert.equal(r.held.draws, 0, 'held: no redraw for the size change');
  h.assert.equal(r.heldDraw.w, 500); h.assert(r.heldDraw.draws >= 1, 'held: a document change still draws');
  h.assert.equal(r.after.w, 300, 'released: fitted in the same task'); h.assert.equal(r.after.h, 260); h.assert.equal(r.after.cw, 300);
  h.assert.equal(r.after.draws, r.heldDraw.draws + 1, 'released: one draw');
  h.assert.equal(r.free.w, 420); h.assert.equal(r.free.cw, 420);
  h.assert.equal(r.stale, 90, 'viewRect(true) measures now');
  h.assert.noErrors(page);
  await page.context().close();
};

for (const vp of ['desktop', 'phone']) {
  cases['a drag draws from layer caches, shows the same picture as a whole redraw, and rests on a whole redraw (' + vp + ')'] = async ({ browser, base, h }) => {
    const page = await studio(h, browser, base, vp);
    await page.evaluate(() => window.LEStudio.scene.select(['mid']));
    await page.waitForTimeout(150);
    const c = await h.centerOf(page, 'mid');
    const cdp = vp === 'phone' ? await page.context().newCDPSession(page) : null;
    const at = (i) => ({ x: c.x + 4 * i, y: c.y + 3 * i });
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c.x, y: c.y, id: 1 }] });
    else { await page.mouse.move(c.x, c.y); await page.mouse.down(); }
    for (let i = 1; i <= 12; i++) {
      if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: at(i).x, y: at(i).y, id: 1 }] }); else await page.mouse.move(at(i).x, at(i).y);
      await page.waitForTimeout(18);
    }
    await page.evaluate(() => window.__frames(3));
    const mid = await page.evaluate(() => {
      const sc = window.LEStudio.scene, gc = sc._gc;
      return { type: sc._gesture && sc._gesture.type, used: !!(gc && gc.used), off: !!(gc && gc.off), below: gc && gc.below ? gc.below.width : 0, above: gc && gc.above ? gc.above.width : 0,
        cw: sc._canvas.width, diff: window.__diff(window.__px(), window.__whole()), sel: document.querySelector('.le-sel').style.left };
    });
    h.assert.equal(mid.type, 'move');
    h.assert(mid.used && !mid.off, 'the drag is drawn from the caches');
    h.assert.equal(mid.below, mid.cw, 'the cache under the moving layer is the size of the view');
    h.assert.equal(mid.above, mid.cw, 'and so is the one over it');
    h.assert(mid.diff <= 2, 'mid-drag the picture is the whole redraw within rounding, worst channel difference ' + mid.diff);
    h.assert.equal(mid.sel, '0px', 'the selection box is moved by transform');
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.mouse.up();
    await page.evaluate(() => window.__frames(3));
    const end = await page.evaluate(() => ({ diff: window.__diff(window.__px(), window.__whole()), x: window.LEStudio.scene.layer('mid').x, used: window.LEStudio.scene._gc && window.LEStudio.scene._gc.used }));
    h.assert.equal(end.diff, 0, 'at rest the canvas is exactly the whole redraw');
    h.assert(!end.used, 'the rest frame did not come from the caches');
    h.assert(end.x > 260, 'the layer moved');
    /* undo gives the first picture back */
    await page.evaluate(() => window.LEStudio.scene.undo());
    h.assert.equal((await h.doc(page)).layers[1].x, 260);
    h.assert.noErrors(page);
    await page.context().close();
  };
}

cases['a layer over the moving one that blends with what is under it is drawn live, not cached'] = async ({ browser, base, h }) => {
  const doc = JSON.parse(JSON.stringify(DOC));
  doc.layers[3].blend = 'multiply';
  const page = await studio(h, browser, base, 'desktop', doc);
  await page.evaluate(() => window.LEStudio.scene.select(['under']));
  const c = await page.evaluate(() => { const r = window.LEStudio.scene.screenRect('under'); return { x: r.left + 20, y: r.top + 20 }; });
  await page.mouse.move(c.x, c.y); await page.mouse.down();
  for (let i = 1; i <= 8; i++) { await page.mouse.move(c.x + 5 * i, c.y + 2 * i); await page.waitForTimeout(18); }
  await page.evaluate(() => window.__frames(3));
  const mid = await page.evaluate(() => { const sc = window.LEStudio.scene; return { span: sc._gcSpan(), used: !!(sc._gc && sc._gc.used), diff: window.__diff(window.__px(), window.__whole()) }; });
  h.assert.equal(mid.span.a, 0); h.assert.equal(mid.span.b, 3, 'the multiply layer is inside the live span');
  h.assert(mid.used, 'still drawn from the cache under it');
  h.assert(mid.diff <= 2, 'same picture as a whole redraw, difference ' + mid.diff);
  await page.mouse.up();
  await page.evaluate(() => window.__frames(3));
  h.assert.equal(await page.evaluate(() => window.__diff(window.__px(), window.__whole())), 0);
  h.assert.noErrors(page);
  await page.context().close();
};

cases['a change from outside during a drag redraws the caches; the low tier frees them when the drag ends'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop');
  await page.evaluate(() => window.LEStudio.scene.select(['mid']));
  const c = await h.centerOf(page, 'mid');
  await page.mouse.move(c.x, c.y); await page.mouse.down();
  for (let i = 1; i <= 6; i++) { await page.mouse.move(c.x + 5 * i, c.y); await page.waitForTimeout(18); }
  await page.evaluate(() => window.__frames(2));
  /* another layer changes while the pointer is still down (a late picture, a script): it must show */
  await page.evaluate(() => { const sc = window.LEStudio.scene; sc._find('under').fill = { type: 'solid', color: '#111111' }; sc._mark(); });
  await page.mouse.move(c.x + 40, c.y + 6);
  await page.evaluate(() => window.__frames(3));
  const mid = await page.evaluate(() => ({ used: !!window.LEStudio.scene._gc.used, diff: window.__diff(window.__px(), window.__whole()) }));
  h.assert(mid.used && mid.diff <= 2, 'the outside change is on screen during the drag, difference ' + mid.diff);
  await page.mouse.up();
  await page.evaluate(() => window.__frames(3));
  const kept = await page.evaluate(() => !!window.LEStudio.scene._gc);
  const low = await page.evaluate(async () => {
    const sc = window.LEStudio.scene; sc._forced = 'low'; sc._mark(); await window.__frames(3);
    return true;
  });
  h.assert(low);
  const c2 = await h.centerOf(page, 'mid');
  await page.mouse.move(c2.x, c2.y); await page.mouse.down();
  for (let i = 1; i <= 6; i++) { await page.mouse.move(c2.x + 5 * i, c2.y); await page.waitForTimeout(18); }
  const during = await page.evaluate(() => !!(window.LEStudio.scene._gc && window.LEStudio.scene._gc.below && window.LEStudio.scene._gc.below.width));
  await page.mouse.up();
  await page.evaluate(() => window.__frames(3));
  await page.waitForTimeout(300);   /* the low tier draws at most 30 frames a second, fewer on a busy machine: let the rest frame come */
  const after = await page.evaluate(() => ({ gc: !!window.LEStudio.scene._gc, diff: window.__diff(window.__px(), window.__whole()) }));
  h.assert(during, 'the low tier uses the caches during the drag');
  h.assert(!after.gc, 'and gives them back at rest (kept a few seconds elsewhere: ' + kept + ')');
  h.assert.equal(after.diff, 0);
  h.assert.noErrors(page);
  await page.context().close();
};

cases['wheel zoom moves the last frame by transform and redraws once at rest, at full quality'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop');
  const c = await h.centerOf(page, 'mid');
  await page.evaluate(() => { const sc = window.LEStudio.scene; window.__draws = 0; const d = sc._draw; sc._draw = function () { window.__draws++; return d.apply(this, arguments); }; window.__zooms = 0; sc.on('zoom', () => window.__zooms++);
    window.__ts = []; const vm = sc._viewMoved; sc._viewMoved = function () { const r = vm.apply(this, arguments); window.__ts.push(this._canvas.style.transform); return r; }; });
  const z0 = await page.evaluate(() => window.LEStudio.scene.zoom());
  await page.mouse.move(c.x, c.y);
  await page.keyboard.down('Control');
  const w0 = Date.now();
  for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, -60); await page.waitForTimeout(16); }
  const took = Date.now() - w0;
  const mid = await page.evaluate(() => { const sc = window.LEStudio.scene; return { z: sc.zoom(), t: window.__ts.filter((x) => /scale\(/.test(x)).length, draws: window.__draws, zooms: window.__zooms, on: !!sc._viewOn }; });
  await page.keyboard.up('Control');
  h.assert(mid.z > z0 * 1.5, 'zoomed: ' + z0 + ' to ' + mid.z);
  h.assert(mid.t >= 4, 'the canvas is previewed by transform: ' + mid.t + ' of 8 steps');
  /* a redraw about every 150 ms while the gesture goes on (and one whenever 120 ms pass with no step, on a busy machine) */
  h.assert(mid.draws <= 1 + Math.floor(took / 120), 'no redraw per wheel step: ' + mid.draws + ' draws in 8 steps over ' + took + ' ms');
  h.assert(mid.zooms >= 1 && mid.zooms <= 8, 'listeners hear of the zoom');
  /* the point under the pointer stays under it */
  await page.waitForTimeout(320);
  const end = await page.evaluate((c0) => { const sc = window.LEStudio.scene; const draws = window.__draws; return { t: sc._canvas.style.transform, wc: sc._canvas.style.willChange, draws, low: !!sc._drewLow, diff: window.__diff(window.__px(), window.__whole()), q: sc._ctx.imageSmoothingQuality }; }, c);
  h.assert.equal(end.t, '', 'no transform at rest'); h.assert.equal(end.wc, '');
  h.assert(end.draws >= 1 && end.draws <= mid.draws + 1 + (mid.on ? 1 : 0), 'one redraw at rest: ' + mid.draws + ' then ' + end.draws);
  h.assert(!end.low && end.q === 'high', 'the rest frame is drawn at full quality');
  h.assert.equal(end.diff, 0);
  /* plain wheel pans; zoom buttons and fit still draw at once */
  const v0 = await page.evaluate(() => window.LEStudio.scene.view());
  await page.mouse.wheel(0, 120);
  const v1 = await page.evaluate(() => window.LEStudio.scene.view());
  h.assert.equal(Math.round(v1.panY), Math.round(v0.panY - 120)); h.assert.equal(v1.zoom, v0.zoom);
  await page.waitForTimeout(260);
  await page.evaluate(async () => { window.__draws = 0; window.LEStudio.scene.fit(); await window.__frames(3); });
  const fit = await page.evaluate(() => ({ draws: window.__draws, t: window.LEStudio.scene._canvas.style.transform, diff: window.__diff(window.__px(), window.__whole()) }));
  h.assert(fit.draws >= 1 && fit.t === '' && fit.diff === 0, 'fit draws at once');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['pointer moves are applied once per frame, and nothing is lost: a read or the pointer going up applies the last one'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop');
  const c = await h.centerOf(page, 'mid');
  const r = await page.evaluate(async (c0) => {
    const sc = window.LEStudio.scene, el = sc.el;
    let applied = 0; const m0 = sc._moveNow; sc._moveNow = function () { applied++; return m0.apply(this, arguments); };
    let rects = 0; const g0 = el.getBoundingClientRect; el.getBoundingClientRect = function () { rects++; return g0.call(this); };
    const ev = (type, x, y) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, isPrimary: true }));
    ev('pointerdown', c0.x, c0.y);
    const x0 = sc.layer('mid').x;
    applied = 0; rects = 0;
    for (let i = 1; i <= 20; i++) ev('pointermove', c0.x + i * 3, c0.y);   /* twenty in one task */
    const inTask = applied;
    const xRead = sc.layer('mid').x;   /* a read sees the last move */
    for (let i = 21; i <= 40; i++) ev('pointermove', c0.x + i * 3, c0.y);
    ev('pointerup', c0.x + 120, c0.y);
    const out = { inTask, applied, rects, dx: sc.layer('mid').x - x0, dxRead: xRead - x0, zoom: sc.zoom() };
    sc._moveNow = m0; el.getBoundingClientRect = g0;
    return out;
  }, c);
  h.assert.equal(r.inTask, 1, 'twenty moves in one task: one applied at once, the rest wait for the frame');
  h.assert(r.applied <= 4, 'forty moves, ' + r.applied + ' applied');
  h.assert(Math.abs(r.dxRead - 60 / r.zoom) < 0.01, 'a read applies the waiting move: ' + r.dxRead);
  h.assert(Math.abs(r.dx - 120 / r.zoom) < 0.01, 'the layer ends where the pointer went: ' + r.dx);
  h.assert(r.rects <= 2, 'the pointer path reads no layout per move: ' + r.rects + ' reads of the host rectangle in 40 moves');
  /* pen strokes keep every point */
  const pts = await page.evaluate(async (c0) => {
    const sc = window.LEStudio.scene, el = sc.el;
    sc.select([]); sc.setTool('pen');
    const ev = (type, x, y) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, isPrimary: true }));
    const n0 = sc.layers().length;
    ev('pointerdown', c0.x - 200, c0.y - 150);
    for (let i = 1; i <= 15; i++) ev('pointermove', c0.x - 200 + i * 6, c0.y - 150 + (i % 2) * 8);
    ev('pointerup', c0.x - 110, c0.y - 150);
    sc.setTool('select');
    const ls = sc.layers(); const p = ls[ls.length - 1];
    return { made: ls.length - n0, type: p.type, n: (p.points || []).length };
  }, c);
  h.assert.equal(pts.made, 1); h.assert.equal(pts.type, 'path');
  h.assert(pts.n >= 15, 'every point of a stroke is kept: ' + pts.n);
  h.assert.noErrors(page);
  await page.context().close();
};

cases['handles sit where the layer is, at any zoom and rotation, and follow a drag'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await studio(h, browser, base, vp);
    for (const id of ['mid', 'over']) {
      await page.evaluate((i) => window.LEStudio.scene.select([i]), id);
      await page.waitForTimeout(80);
      const g = await page.evaluate((i) => {
        const sc = window.LEStudio.scene, l = sc.layer(i), v = sc.viewRect(), z = sc.zoom(), vw = sc.view();
        const el = document.querySelector('.le-sel'), b = el.getBoundingClientRect();
        const cx = v.left + (l.x + l.w / 2) * z + vw.panX, cy = v.top + (l.y + l.h / 2) * z + vw.panY;
        return { dx: Math.abs((b.left + b.right) / 2 - cx), dy: Math.abs((b.top + b.bottom) / 2 - cy), w: el.offsetWidth, want: l.w * z, on: el.classList.contains('is-on') };
      }, id);
      h.assert(g.on, vp + ' ' + id + ': the selection box shows');
      h.assert(g.dx <= 1 && g.dy <= 1, vp + ' ' + id + ': the box is centred on the layer (' + g.dx + ', ' + g.dy + ')');
      h.assert(Math.abs(g.w - g.want) <= 1, vp + ' ' + id + ': the box has the layer width');
    }
    await page.evaluate(() => { const sc = window.LEStudio.scene; sc.select(['mid']); sc.zoomTo(sc.zoom() * 1.7); });
    await page.waitForTimeout(80);
    const nw = await h.handleBox(page, 'nw');
    const want = await page.evaluate(() => { const r = window.LEStudio.scene.screenRect('mid'); return { x: r.left, y: r.top }; });
    h.assert(Math.abs(nw.x - want.x) <= 1.5 && Math.abs(nw.y - want.y) <= 1.5, vp + ': the corner handle is on the corner after a zoom');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['a big photo is shrunk for its preview in a worker, to the same pixels as LE.fit; small pictures and browsers without a worker canvas use LE.fit'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop');
  const r = await page.evaluate(async () => {
    const LE = window.LE, sc = window.LEStudio.scene;
    let workers = 0; const W = window.Worker; window.Worker = function (u, o) { workers++; return new W(u, o); };
    const make = (w, hh) => { const c = document.createElement('canvas'); c.width = w; c.height = hh; const x = c.getContext('2d');
      for (let i = 0; i < 260; i++) { x.fillStyle = 'hsla(' + (i * 37 % 360) + ',70%,' + (30 + i % 40) + '%,' + (i % 5 ? 1 : 0.5) + ')'; x.fillRect((i * 97) % w, (i * 53) % hh, w / 10 + (i % 7) * 40, hh / 10 + (i % 5) * 50); } return c; };
    const px = (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const big = make(4000, 3000), out = {};
    const a = LE.fit(big, 1600), b = await LE.fitAsync(big, 1600);
    out.size = [a.width, a.height, b.width, b.height]; out.diff = window.__diff(px(a), px(b)); out.workers = workers; out.isCanvas = typeof b.getContext === 'function';
    const small = make(900, 600), s1 = LE.fit(small, 300), s2 = await LE.fitAsync(small, 300);
    out.small = window.__diff(px(s1), px(s2)); out.smallWorkers = workers - out.workers;
    const Off = window.OffscreenCanvas; window.OffscreenCanvas = undefined;
    const f = await LE.fitAsync(big, 1600); window.OffscreenCanvas = Off;
    out.fallback = window.__diff(px(a), px(f));
    /* in the scene: the preview copy of a big original comes from the worker, and the page shows the photo */
    const before = workers;
    sc.addAsset('big', big);
    sc.add({ id: 'photo', type: 'image', src: 'big', x: 40, y: 40, w: 400, h: 300, crop: { x: 0, y: 0, w: 1, h: 1 } });
    for (let i = 0; i < 100 && !(sc._assets.big._prev && sc._imageCache.photo && sc._imageCache.photo.canvas); i++) await new Promise((res) => setTimeout(res, 50));
    await window.__frames(3);
    const pv = sc._assets.big._prev;
    out.prev = pv ? Math.max(pv.width, pv.height) : 0; out.max = sc._previewMax(); out.sceneWorkers = workers - before + out.workers;
    out.prevDiff = pv ? window.__diff(px(pv), px(LE.fit(big, sc._previewMax()))) : -1;
    const ex = await sc.render(1);
    out.exportOk = ex.width === sc.toJSON().width;
    window.Worker = W;
    return out;
  });
  h.assert.equal(r.size.join(','), '1600,1200,1600,1200');
  h.assert(r.isCanvas, 'a canvas comes back');
  h.assert.equal(r.workers, 1, 'the big picture went through the worker');
  h.assert.equal(r.diff, 0, 'same pixels as LE.fit');
  h.assert.equal(r.small, 0); h.assert.equal(r.smallWorkers, 0, 'a small picture is scaled in place');
  h.assert.equal(r.fallback, 0, 'without a worker canvas the answer is LE.fit');
  h.assert.equal(r.prev, r.max, 'the scene keeps a preview-size copy of the big original');
  h.assert(r.sceneWorkers >= 1, 'made in the worker');
  h.assert.equal(r.prevDiff, 0, 'with the pixels LE.fit gives');
  h.assert(r.exportOk, 'export still renders');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['removeAsset forgets a picture and its drawn copies; historyUses says when an undo step still names it'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop');
  const r = await page.evaluate(async () => {
    const sc = window.LEStudio.scene, out = {};
    const c = document.createElement('canvas'); c.width = 600; c.height = 400; c.getContext('2d').fillRect(0, 0, 600, 400);
    sc.addAsset('pic', c);
    out.unused = sc.historyUses('pic');
    sc.add({ id: 'photo', type: 'image', src: 'pic', x: 40, y: 40, w: 300, h: 200, crop: { x: 0, y: 0, w: 1, h: 1 } });
    for (let i = 0; i < 100 && !(sc._imageCache.photo && sc._imageCache.photo.canvas); i++) await new Promise((res) => setTimeout(res, 30));
    out.cached = !!(sc._imageCache.photo && sc._imageCache.photo.canvas);
    sc.remove(['photo']);
    out.layerGone = !sc.layer('photo');
    out.inUndo = sc.historyUses('pic');
    out.removed = sc.removeAsset('pic');
    out.record = !!sc._assets.pic; out.copy = !!sc._imageCache.photo;
    out.again = sc.removeAsset('pic');
    out.other = sc.historyUses('no-such-picture');
    await window.__frames(2);
    return out;
  });
  h.assert.equal(r.unused, false, 'a picture no step names');
  h.assert(r.cached && r.layerGone, 'the photo was drawn, then its layer removed');
  h.assert.equal(r.inUndo, true, 'the undo step still names it');
  h.assert.equal(r.removed, true); h.assert.equal(r.record, false, 'the record is gone'); h.assert.equal(r.copy, false, 'and its drawn copy');
  h.assert.equal(r.again, false, 'a second call does nothing'); h.assert.equal(r.other, false);
  h.assert.noErrors(page);
  await page.context().close();
};

/* A page taller than the view, with a bar along its top and one along its bottom. */
const TALL = Object.assign({}, DOC, { height: 1400, layers: DOC.layers.concat([
  { id: 'topbar', type: 'shape', shape: 'rectangle', x: 0, y: 0, w: 800, h: 60, fill: { type: 'solid', color: '#C0392B' } },
  { id: 'botbar', type: 'shape', shape: 'rectangle', x: 0, y: 1340, w: 800, h: 60, fill: { type: 'solid', color: '#8E44AD' } }
]) });
/* Wheel steps made in the page, one per frame: no redraw falls between them by chance. */
const WHEEL = `window.__wheel = async (dy, n) => { const sc = window.LEStudio.scene, r = sc.el.getBoundingClientRect();
  for (let i = 0; i < n; i++) { sc.el.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, ctrlKey: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, cancelable: true })); await window.__frames(1); } };`;

cases['zooming out of a page that is larger than the view shows the whole page at once, from a small picture kept under the view'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop', TALL);
  await page.evaluate(WHEEL);
  await page.evaluate(async () => { const sc = window.LEStudio.scene, r = sc.viewRect(); sc.setView(1.1, (r.width - 880) / 2, (r.height - 1540) / 2); await window.__frames(4);
    window.__draws = 0; const d = sc._draw; sc._draw = function () { window.__draws++; return d.apply(this, arguments); }; });
  const mid = await page.evaluate(async () => {
    const sc = window.LEStudio.scene, el = sc.el;
    await window.__wheel(60, 5);   /* five steps in five frames: under the 150 ms of the first redraw */
    const bk = el.querySelector('canvas.le-back'), v = sc.viewRect(), p = sc.pageRect(), out = { draws: window.__draws, t: sc._canvas.style.transform, z: sc.zoom(), back: !!bk };
    if (!bk) return out;
    const b = bk.getBoundingClientRect(), k = sc._bk;
    out.vis = getComputedStyle(bk).visibility; out.under = !!(bk.compareDocumentPosition(sc._canvas) & Node.DOCUMENT_POSITION_FOLLOWING);
    out.covers = b.left <= p.left + 1 && b.top <= p.top + 1 && b.right >= p.right - 1 && b.bottom >= p.bottom - 1;
    out.px = bk.width * bk.height; out.viewPx = sc._canvas.width * sc._canvas.height;
    /* the page in the picture: its top bar, its bottom bar, and where the page is on screen */
    const at = (dx, dy) => { const x = Math.round((k.m + dx * k.z) * k.r), y = Math.round((k.m + dy * k.z) * k.r); return Array.from(bk.getContext('2d').getImageData(x, y, 1, 1).data); };
    out.top = at(400, 30); out.bottom = at(400, 1370);
    const fb = sc._canvas.getBoundingClientRect(); out.gap = [fb.top - v.top, v.bottom - fb.bottom, p.top - v.top, p.bottom - v.bottom];
    /* where the picture puts the page's top edge on screen, against where the view says it is */
    out.edge = Math.abs((b.top + k.m * (sc.zoom() / k.z)) - p.top);
    /* the frame's box is cut out of the picture: nothing translucent is seen twice */
    out.hole = k.hole && Array.from(bk.getContext('2d').getImageData(k.hole[0] + (k.hole[2] >> 1), k.hole[1] + (k.hole[3] >> 1), 1, 1).data)[3];
    out.clip = getComputedStyle(bk).clipPath;
    return out;
  });
  h.assert(mid.z < 1.1 * 0.8, 'zoomed out: ' + mid.z);
  h.assert.equal(mid.draws, 0, 'no redraw during the steps');
  h.assert(/scale\(0\./.test(mid.t), 'the frame is scaled down: ' + mid.t);
  h.assert(mid.back && mid.vis === 'visible' && mid.under, 'the whole page is shown under the frame: ' + JSON.stringify(mid));
  h.assert(mid.covers && mid.edge < 1, 'it covers the page, where the page is: ' + JSON.stringify(mid));
  h.assert(mid.gap[0] > 20 && mid.gap[1] > 20 && mid.gap[2] < 0 && mid.gap[3] > 0, 'the page runs through the bands above and below the scaled frame, which the frame cannot fill: ' + mid.gap);
  h.assert(mid.top[0] > 170 && mid.top[1] < 90 && mid.top[3] === 255, 'the top of the page is in it: ' + mid.top);
  h.assert(mid.bottom[0] > 120 && mid.bottom[2] > 150 && mid.bottom[3] === 255, 'and the bottom: ' + mid.bottom);
  h.assert.equal(mid.hole, 0, 'the frame box is cut out of it');
  h.assert.equal(mid.clip, 'none', 'by pixels, not by a clip the compositor would pay for');
  h.assert(mid.px <= mid.viewPx * 1.01 && mid.px <= 1.2e6 * 1.01, 'a small picture: ' + mid.px + ' px, the view has ' + mid.viewPx);
  await page.waitForTimeout(420);
  const end = await page.evaluate(() => { const sc = window.LEStudio.scene, bk = sc.el.querySelector('canvas.le-back'); return { t: sc._canvas.style.transform, vis: bk && getComputedStyle(bk).visibility, diff: window.__diff(window.__px(), window.__whole()), draws: window.__draws, first: sc.el.querySelector('canvas') === sc.el.querySelector('canvas.le-back') }; });
  h.assert.equal(end.t, ''); h.assert.equal(end.vis, 'hidden', 'hidden at rest'); h.assert.equal(end.diff, 0);
  h.assert(end.draws >= 1 && end.draws <= 2, 'one redraw at rest: ' + end.draws);
  /* a change to the document makes a new picture at the next zoom; an unchanged one is kept */
  const again = await page.evaluate(async () => {
    const sc = window.LEStudio.scene; let builds = 0; const b = sc._bkBuild; sc._bkBuild = function () { builds++; return b.apply(this, arguments); };
    const r = sc.viewRect(); sc.setView(1.1, (r.width - 880) / 2, (r.height - 1540) / 2); await window.__frames(4);
    await window.__wheel(60, 3); await new Promise((res) => setTimeout(res, 320)); const kept = builds;
    sc.update('topbar', { fill: { type: 'solid', color: '#0B6E4F' } }); await window.__frames(3);
    sc.setView(1.1, (r.width - 880) / 2, (r.height - 1540) / 2); await window.__frames(4);
    await window.__wheel(60, 3);
    const k = sc._bk, bk = k.c, x = Math.round((k.m + 400 * k.z) * k.r), y = Math.round((k.m + 30 * k.z) * k.r);
    const px = Array.from(bk.getContext('2d').getImageData(x, y, 1, 1).data);
    await new Promise((res) => setTimeout(res, 320));
    return { kept, builds, px, diff: window.__diff(window.__px(), window.__whole()) };
  });
  h.assert(again.kept <= 1, 'the picture is not drawn again for a view change alone: ' + again.kept);
  h.assert.equal(again.builds, again.kept + 1, 'drawn again after the document changed');
  h.assert(again.px[1] > again.px[0] + 40, 'with the new colour: ' + again.px); h.assert.equal(again.diff, 0);
  /* given back: at once on the low tier, when paused, when the tab hides */
  const freed = await page.evaluate(async () => {
    const sc = window.LEStudio.scene, r = sc.viewRect(), out = {};
    out.has = !!sc.el.querySelector('canvas.le-back');
    sc.pause(true); out.paused = !!sc.el.querySelector('canvas.le-back, canvas.le-fade'); sc.pause(false); await window.__frames(3);
    sc._forced = 'low'; sc.setView(1.1, (r.width - 880) / 2, (r.height - 1540) / 2); await window.__frames(4);
    await window.__wheel(60, 3); out.lowDuring = !!sc.el.querySelector('canvas.le-back');
    await new Promise((res) => setTimeout(res, 320));
    out.lowAfter = !!sc.el.querySelector('canvas.le-back, canvas.le-fade'); out.timer = !!sc._pvT;
    sc._forced = null;
    return out;
  });
  h.assert(freed.has && !freed.paused, 'pausing the scene gives the picture back');
  h.assert(freed.lowDuring && !freed.lowAfter, 'the low tier gives it back when the view rests: ' + JSON.stringify(freed));
  h.assert(freed.timer, 'elsewhere a timer does (8 s)');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['zooming in: the sharp frame fades in over the scaled one (no pop), a long zoom is redrawn about every 150 ms, and reduced motion gets no fade'] = async ({ browser, base, h }) => {
  for (const calm of [false, true]) {
    const page = await studio(h, browser, base, 'desktop', TALL, calm ? { reducedMotion: 'reduce' } : null);
    await page.evaluate(WHEEL);
    const r = await page.evaluate(async () => {
      const sc = window.LEStudio.scene, el = sc.el, out = { samples: [] };
      let draws = 0; const d = sc._draw; sc._draw = function () { draws++; return d.apply(this, arguments); };
      await window.__wheel(-70, 5);
      out.scaled = sc._canvas.style.transform; out.during = draws;
      /* every frame until the fade is over: what the fade canvas shows, and whether the view still has a transform */
      const t0 = performance.now();
      while (performance.now() - t0 < 520) {
        await window.__frames(1);
        const fd = el.querySelector('canvas.le-fade'), on = !!fd && getComputedStyle(fd).display !== 'none';
        if (draws > out.during && out.at == null) {
          out.at = Math.round(performance.now() - t0); out.first = on ? +getComputedStyle(fd).opacity : -1; out.t = sc._canvas.style.transform;
          if (on) { const p = sc.pageRect(), v = sc.viewRect(), k = fd.width / v.width, x = Math.round((Math.max(p.left, v.left) + 40 - v.left) * k), y = Math.round(v.height / 2 * k);
            out.ink = fd.getContext('2d').getImageData(x, y, 1, 1).data[3]; out.off = fd.getContext('2d').getImageData(2, 2, 1, 1).data[3]; out.size = [fd.width, fd.height, sc._canvas.width, sc._canvas.height]; out.box = [fd.getBoundingClientRect().width, v.width];
            out.over = !!(sc._canvas.compareDocumentPosition(fd) & Node.DOCUMENT_POSITION_FOLLOWING) && !!(fd.compareDocumentPosition(sc._overlay) & Node.DOCUMENT_POSITION_FOLLOWING); }
        }
        if (on) out.samples.push(+(+getComputedStyle(fd).opacity).toFixed(2));
      }
      const fd = el.querySelector('canvas.le-fade');
      out.end = fd ? getComputedStyle(fd).display : 'none'; out.made = !!fd; out.draws = draws;
      out.diff = window.__diff(window.__px(), window.__whole()); out.q = sc._ctx.imageSmoothingQuality;
      /* a long zoom: redrawn while it goes on */
      sc.fit(); await window.__frames(4); draws = 0;
      const t1 = performance.now(); await window.__wheel(-12, 36); out.longMs = Math.round(performance.now() - t1); out.longDraws = draws;
      await new Promise((res) => setTimeout(res, 420));
      out.longDiff = window.__diff(window.__px(), window.__whole());
      return out;
    });
    h.assert(/scale\(/.test(r.scaled) && r.during === 0, 'the zoom is previewed by transform: ' + r.scaled);
    h.assert.equal(r.diff, 0); h.assert.equal(r.q, 'high'); h.assert.equal(r.longDiff, 0);
    h.assert.equal(r.end, 'none', 'nothing is left over the view');
    if (calm) {
      h.assert(!r.made && !r.samples.length, 'reduced motion: no fade: ' + JSON.stringify(r.samples));
    } else {
      h.assert.equal(r.t, '', 'the sharp frame has no transform');
      h.assert(r.first > 0.45, 'in the first frame with the sharp picture the scaled one still covers the page (opacity ' + r.first + ' after ' + r.at + ' ms)');
      h.assert(r.ink === 255 && r.off === 0, 'what fades is the page as it was shown, and only the page: ' + r.ink + ' ' + r.off);
      h.assert(r.size[0] === r.size[2] && r.size[1] === r.size[3] && Math.abs(r.box[0] - r.box[1]) < 0.5 && r.over, 'in the frame\'s own pixels, over the view and under the handles');
      h.assert(r.samples.some((o) => o > 0.05 && o < 0.95), 'it fades: ' + r.samples.join(' '));
      h.assert(r.samples.every((o, i) => !i || o <= r.samples[i - 1] + 0.001), 'downwards only: ' + r.samples.join(' '));
      h.assert(r.samples.length <= 14, 'over about 120 ms: ' + r.samples.length + ' frames');
    }
    /* about every 150 ms, never every step */
    h.assert(r.longDraws >= Math.floor(r.longMs / 150) - 1 && r.longDraws >= 2, 'a long zoom is redrawn while it goes on: ' + r.longDraws + ' in ' + r.longMs + ' ms');
    h.assert(r.longDraws <= Math.ceil(r.longMs / 150) + 1, 'but not at every step: ' + r.longDraws + ' in ' + r.longMs + ' ms (36 steps)');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['the canvas is never stretched or squashed: not while held, not between a resize and its redraw; holdTo moves the held frame to the view that release then shows'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForFunction(() => window.LE && window.LE.Scene);
  const r = await page.evaluate(async (doc) => {
    const frames = (n) => new Promise((res) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : res()); f(); });
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:40px;top:60px;width:500px;height:400px;z-index:99999;background:#888';
    document.body.appendChild(host);
    const sc = new window.LE.Scene({ el: host, width: 800, height: 600 });
    sc.load(doc); await frames(4); sc.fit(); sc.select(['mid']); await frames(3);
    const cv = host.querySelector('canvas.le-view'), ov = host.querySelector('.le-overlay'), out = {};
    const box = () => { const b = cv.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map((x) => Math.round(x * 100) / 100); };
    let draws = 0; const d0 = sc._draw; sc._draw = function () { draws++; return d0.apply(this, arguments); };
    let zooms = 0; sc.on('zoom', () => zooms++);
    /* not held: in the frame of the resize the last frame keeps its size; the next frame is the redraw at the new size */
    host.style.width = '380px';
    out.freeNow = box(); out.freeBitmap = cv.width;
    await frames(3);
    out.freeThen = box(); out.freeBitmapThen = cv.width;
    host.style.width = '500px'; await frames(3); sc.fit(); await frames(3);
    /* held: the box narrows and moves right (a panel opening on its left); the frame keeps its size and its place */
    out.before = box(); draws = 0;
    sc.hold(true);
    host.style.left = '160px'; host.style.width = '380px';
    out.heldSeen = [];
    for (let i = 0; i < 4; i++) { await frames(1); out.heldSeen.push(box().join(',')); }
    out.heldDraws = draws; out.heldBitmap = [cv.width, cv.height];
    /* holdTo with the view the host will show: the page goes there by transform, the handles with it */
    const v0 = sc.view(), z1 = 340 / 800, to = { zoom: z1, panX: 20, panY: (400 - 600 * z1) / 2 };
    sc.holdTo(to, 0);
    const b = cv.getBoundingClientRect(), hb = host.getBoundingClientRect();
    out.k = [b.width / 500, b.height / 400, z1 / v0.zoom];
    /* where the page's corner is on screen now, against where the new view puts it in the host's box */
    out.corner = [b.left + v0.panX * (b.width / 500) - (hb.left + to.panX), b.top + v0.panY * (b.height / 400) - (hb.top + to.panY)];
    out.same = cv.style.transform === ov.style.transform && /scale\(/.test(cv.style.transform);
    out.moveDraws0 = draws; out.moveBitmap = [cv.width, cv.height];
    out.moveDraws = draws;
    /* from the call on the scene reports the view of release (reads and pointer input agree), in the host's box as it is */
    const vv = sc.view(), pr = sc.pageRect();
    const sv = sc.shownView(); out.shown = [sv.zoom - to.zoom, sv.panX - to.panX, sv.panY - to.panY];
    out.reads = [vv.zoom - to.zoom, vv.panX - to.panX, vv.panY - to.panY, pr.left - (hb.left + to.panX), pr.top - (hb.top + to.panY), pr.width - 800 * z1];
    /* a change to the document meanwhile is drawn with the view the frame has, so the picture under the transform stays whole */
    const sel0 = host.querySelector('.le-sel').style.transform;
    sc.update('under', { x: 70 }); await frames(3);
    out.midDraw = [draws - out.moveDraws, sc._dz - v0.zoom, sc._dpx - v0.panX, sc.view().zoom - to.zoom, host.querySelector('.le-sel').style.transform === sel0];
    out.moveDraws = draws;
    /* with a time and a curve: two animations of transform, nothing else */
    sc.holdTo({ zoom: z1, panX: 20, panY: (400 - 600 * z1) / 2 + 6 }, 200, 'cubic-bezier(.2,.8,.2,1)');
    const an = cv.getAnimations(); out.anims = an.length + ov.getAnimations().length;
    out.props = an.length ? Object.keys(an[0].effect.getKeyframes()[0]).filter((p) => !/^(offset|easing|composite|computedOffset)$/.test(p)).join(',') : '';
    out.timing = an.length ? [an[0].effect.getTiming().duration, an[0].effect.getTiming().easing] : [];
    sc.holdTo({ zoom: z1, panX: 20, panY: (400 - 600 * z1) / 2 + 6 }, 200, 'not-a-curve');   /* an unknown curve still moves */
    out.badCurve = cv.getAnimations().length;
    /* part way through a timed move: shownView() is where the page is on screen, view() where it is going */
    sc.holdTo(to, 0); sc.holdTo({ zoom: z1, panX: 120, panY: to.panY }, 400, 'linear'); await frames(6);
    const pw = sc.shownView(); out.partWay = [pw.panX, sc.view().panX, pw.zoom - z1];
    sc.holdTo(to, 0);
    await frames(2);
    out.zoomsHeld = zooms;
    sc.hold(false);
    out.after = { box: box(), hostW: hb.width, bitmap: [cv.width, cv.height], t: cv.style.transform, ot: ov.style.transform, left: cv.style.left, oleft: ov.style.left, anims: cv.getAnimations().length, draws: draws - out.moveDraws, view: sc.view(), zooms: zooms - out.zoomsHeld };
    out.to = to;
    /* the box alone: a page that is wholly in view is fitted in it with the margin it has */
    sc.fit(); await frames(3);
    const f0 = sc.view(), pad = Math.min(f0.panX, f0.panY, 380 - f0.panX - 800 * f0.zoom, 400 - f0.panY - 600 * f0.zoom);
    sc.holdTo({ width: 300, height: 400 }, 0);
    host.style.width = '300px'; await frames(2);
    sc.hold(false);
    const f1 = sc.view();
    out.rect = { pad, z: f1.zoom, want: Math.min((300 - pad * 2) / 800, (400 - pad * 2) / 600), cx: f1.panX + 400 * f1.zoom, cy: f1.panY + 300 * f1.zoom, box: box() };
    sc.destroy(); host.remove();
    return out;
  }, DOC);
  h.assert.equal(r.freeNow[2], 500, 'not held: the last frame is not squashed in the frame of the resize: ' + r.freeNow); h.assert.equal(r.freeBitmap, 500);
  h.assert.equal(r.freeThen[2], 380, 'and the redraw brings the new size'); h.assert.equal(r.freeBitmapThen, 380);
  h.assert(r.heldSeen.every((x) => x === r.before.join(',')), 'held: same size and same place in the window in every frame: ' + r.before + ' then ' + r.heldSeen.join(' | '));
  h.assert.equal(r.heldDraws, 0); h.assert.equal(r.heldBitmap.join('x'), '500x400');
  h.assert(Math.abs(r.k[0] - r.k[2]) < 1e-3 && Math.abs(r.k[1] - r.k[2]) < 1e-3, 'holdTo scales the frame evenly, by the change of zoom: ' + r.k);
  h.assert(Math.abs(r.corner[0]) < 0.6 && Math.abs(r.corner[1]) < 0.6, 'and puts the page where the new view will: ' + r.corner);
  h.assert(r.same, 'the handles move with the frame');
  h.assert(r.reads.every((x) => Math.abs(x) < 0.01), 'view() and pageRect() report the view of release during the move: ' + r.reads);
  h.assert(r.midDraw[0] >= 1 && Math.abs(r.midDraw[1]) < 1e-9 && Math.abs(r.midDraw[2]) < 1e-9 && Math.abs(r.midDraw[3]) < 1e-9 && r.midDraw[4], 'a change during the move is drawn with the frame\'s own view, handles too: ' + r.midDraw);
  h.assert.equal(r.moveDraws0, 0, 'no redraw and no new bitmap for it'); h.assert.equal(r.moveBitmap.join('x'), '500x400');
  h.assert.equal(r.anims, 2, 'a timed holdTo animates the frame and the handles'); h.assert.equal(r.props, 'transform');
  h.assert.equal(r.timing[0], 200); h.assert.equal(r.timing[1], 'cubic-bezier(0.2, 0.8, 0.2, 1)');
  h.assert.equal(r.badCurve, 1, 'an unknown curve falls back to a plain one');
  h.assert(r.shown.every((x) => Math.abs(x) < 0.01), 'shownView() is the view on screen: ' + r.shown);
  h.assert(r.partWay[0] > 21 && r.partWay[0] < 119 && r.partWay[1] === 120 && Math.abs(r.partWay[2]) < 1e-6, 'part way through a move shownView() is between, view() is the end: ' + r.partWay);
  h.assert.equal(r.after.box.join(','), [160, 60, 380, 400].join(','), 'released: the canvas is the host\'s box'); h.assert.equal(r.after.bitmap.join('x'), '380x400');
  h.assert(r.after.t === '' && r.after.ot === '' && r.after.left === '' && r.after.oleft === '' && r.after.anims === 0, 'released: no transform, offset or animation left');
  h.assert.equal(r.after.draws, 1, 'released: one draw');
  h.assert(Math.abs(r.after.view.zoom - r.to.zoom) < 1e-9 && Math.abs(r.after.view.panX - r.to.panX) < 1e-9 && Math.abs(r.after.view.panY - r.to.panY) < 1e-9, 'released: the view holdTo showed, so nothing snaps');
  h.assert.equal(r.after.zooms, 1, 'and the host hears of it once');
  h.assert(Math.abs(r.rect.z - r.rect.want) < 1e-6 && Math.abs(r.rect.cx - 150) < 0.01 && Math.abs(r.rect.cy - 200) < 0.01, 'a box alone: fitted with the margin it had, centred: ' + JSON.stringify(r.rect));
  h.assert.equal(r.rect.box[2], 300);
  h.assert.noErrors(page);
  await page.context().close();
};

module.exports = cases;
