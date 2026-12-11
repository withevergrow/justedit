'use strict';
/* Fingers on the canvas (Dec 2026, "the canvas went dead on my iPhone"): the gestures are one state machine that always
   comes back to idle, the handles of the selection stay on screen at finger size, and a cut-out on the plain page says
   what the download will be. The walks are seeded and checked against a model after every step (tests/lib/canvas-walk.js);
   tests/qa/canvas-walk.js runs long ones. */
const T = require('./lib/touch.js');
const W = require('./lib/canvas-walk.js');
const cases = {};

async function walkCase(browser, base, h, o) {
  const page = await W.openPhone(browser, base, o.kind || 'chromium', o.device);
  await W.populate(page);
  const fingers = o.real ? await T.real(page) : T.synth(page);
  const res = await W.walk(page, fingers, { seed: o.seed, steps: o.steps });
  await fingers.close();
  const checked = res.log.filter((l) => / ok/.test(l)).length;
  h.assert(!res.fails.length, 'seed ' + o.seed + ': ' + res.fails.join(' || '));
  h.assert(checked >= Math.floor(o.steps / 2), 'the walk did its steps: ' + checked + ' of ' + o.steps);
  await page.context().close();
}

cases['iPhone 13: a seeded walk of fingers (taps, drags, handles, pinches, lost and cancelled lifts, a sheet mid-drag, undo) holds every invariant'] = async ({ browser, base, h }) => {
  await walkCase(browser, base, h, { seed: 11, steps: 30 });
};
cases['iPhone 13, real touches through the browser: the same walk, another seed'] = async ({ browser, base, h }) => {
  await walkCase(browser, base, h, { seed: 12, steps: 26, real: true });
};
cases['iPhone SE: a seeded walk holds on the small screen'] = async ({ browser, base, h }) => {
  await walkCase(browser, base, h, { seed: 13, steps: 22, device: 'iPhone SE' });
};
cases['WebKit (the engine of every iPhone browser): a seeded walk holds'] = async ({ base, h }) => {
  let wk;
  try { wk = await W.launchWebkit(); } catch (e) { console.log('skip: WebKit is not installed here (npx playwright install webkit)'); return; }
  try { await walkCase(wk, base, h, { seed: 14, steps: 22, kind: 'webkit' }); } finally { await wk.close(); }
};

/* The report itself. A finger lift that never reaches the page (iOS drops it when a sheet moves under the finger, an alert
   comes up, the app switcher opens) used to stay counted as a finger that is down: the next touch was then a second
   finger, a drag became a pinch, and from there nothing could be selected, moved or resized again. */
cases['a finger lift that never arrives does not kill the canvas: the next touch works alone'] = async ({ browser, base, h }) => {
  const page = await W.openPhone(browser, base, 'chromium');
  const fingers = await T.real(page), G = T.gestures(page, fingers);
  const get = () => page.evaluate(W.pageState);
  let st = await get();
  const id = st.layers[0].id, c0 = W.model.toScreen(st, W.model.centre(st.layers[0]));
  await G.drag(c0, { x: c0.x, y: c0.y + 30 }, { steps: 6, end: 'lose' });   /* moved down a bit; the lift is lost */
  await page.waitForTimeout(700);
  await W.settle(page);
  for (let i = 0; i < 3; i++) {
    st = await get();
    const l = W.model.byId(st, id), c = W.model.toScreen(st, W.model.centre(l)), d = i % 2 ? { x: -26, y: -18 } : { x: 28, y: 22 };
    await G.drag(c, { x: c.x + d.x, y: c.y + d.y }, { steps: 6 });
    await W.settle(page);
    const a = await get(), n = W.model.byId(a, id);
    h.assert(Math.abs(n.w - l.w) < 0.01 && Math.abs(n.h - l.h) < 0.01, 'drag ' + i + ' after the lost lift moves, it does not resize: ' + [l.w, l.h, n.w, n.h].map(Math.round));
    h.assert(Math.abs((n.x - l.x) * st.zoom - d.x) < 7.5 && Math.abs((n.y - l.y) * st.zoom - d.y) < 7.5, 'drag ' + i + ' moves the photo with the finger: ' + [(n.x - l.x) * st.zoom, (n.y - l.y) * st.zoom].map(Math.round) + ' for ' + [d.x, d.y]);
    h.assert.equal(a.input.state + '/' + a.input.counted, 'idle/0', 'idle after drag ' + i);
    h.assert(Math.abs(a.zoom - st.zoom) < 1e-9 || a.box.height !== st.box.height, 'the view was not zoomed');
    h.assert.equal(a.sel.join(), id, 'the photo is selected');
  }
  await fingers.close();
  h.assert.noErrors(page);
  await page.context().close();
};

cases['every exit is an exit: cancel, a lost capture, the tab hidden, the window blurred, the layer deleted under the finger'] = async ({ browser, base, h }) => {
  const page = await W.openPhone(browser, base, 'chromium');
  const ids = await W.populate(page);
  const fingers = T.synth(page);
  const get = () => page.evaluate(W.pageState);
  const idle = async (why) => { const s = await get(); h.assert.equal(s.input.state + '/' + s.input.counted, 'idle/0', why); };
  const onRect = async () => { const s = await get(); return W.model.toScreen(s, W.model.centre(W.model.byId(s, ids.rect))); };
  const begin = async () => { const c = await onRect(); await fingers.down(1, c.x, c.y); await fingers.move(1, c.x + 20, c.y + 16); await fingers.move(1, c.x + 30, c.y + 24); return c; };
  await begin();
  h.assert.equal((await get()).input.state, 'move', 'a drag is under way');
  await fingers.cancel(1);
  await idle('pointercancel');
  await begin();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await idle('the window lost focus');
  await fingers.up(1);
  await begin();
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await idle('the page was hidden');
  await fingers.up(1);
  await begin();
  await page.evaluate((id) => window.LEStudio.scene.remove([id]), ids.rect);
  await fingers.move(1, 200, 300);
  await fingers.up(1);
  await idle('the dragged thing was deleted under the finger');
  h.assert((await get()).layers.every((l) => [l.x, l.y, l.w, l.h].every(Number.isFinite)), 'every number is finite');
  /* two fingers, one lift lost, then silence: the next single touch is a single touch */
  const s = await get(), c = W.model.toScreen(s, W.model.centre(W.model.byId(s, ids.tilt)));
  await fingers.down(1, c.x - 20, c.y); await fingers.down(2, c.x + 20, c.y);
  await fingers.move(2, c.x + 40, c.y);
  await fingers.lose(1); await fingers.lose(2);
  const before = await get(), t0 = W.model.byId(before, ids.tilt);
  await page.waitForTimeout(400);
  const G = T.gestures(page, fingers);
  await G.drag(c, { x: c.x + 24, y: c.y + 10 }, { steps: 5 });
  await W.settle(page);
  const after = await get(), t1 = W.model.byId(after, ids.tilt);
  h.assert(Math.abs(t1.w - t0.w) < 0.01, 'after two lost lifts a drag does not scale: ' + t0.w + ' -> ' + t1.w);
  h.assert(Math.abs((t1.x - t0.x) * before.zoom - 24) < 7.5, 'it moves with the finger: ' + ((t1.x - t0.x) * before.zoom).toFixed(1));
  await idle('after the healing drag');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['a page-sized photo dragged part of the way off: every handle stays on the canvas, at finger size, and the Move handle moves it'] = async ({ browser, base, h }) => {
  for (const device of ['iPhone 13', 'iPhone SE']) {
    const page = await W.openPhone(browser, base, 'chromium', device);
    const fingers = await T.real(page), G = T.gestures(page, fingers);
    const get = () => page.evaluate(W.pageState);
    let st = await get();
    const id = st.layers[0].id, c = W.model.toScreen(st, W.model.centre(st.layers[0]));
    await G.tap(c);
    await W.settle(page);
    for (const d of [{ x: 0, y: 60 }, { x: 70, y: 40 }, { x: -150, y: -160 }]) {
      st = await get();
      const mv = st.handles.find((x) => x.name === 'move');
      h.assert(mv && mv.shown && mv.hit === 'move', device + ': the Move handle is shown and on top: ' + JSON.stringify(mv));
      const l0 = W.model.byId(st, id);
      await G.drag(mv, { x: mv.x + d.x, y: mv.y + d.y }, { steps: 8 });
      await W.settle(page);
      const a = await get(), l1 = W.model.byId(a, id);
      h.assert(Math.abs((l1.x - l0.x) * st.zoom - d.x) < 7.5 && Math.abs((l1.y - l0.y) * st.zoom - d.y) < 7.5, device + ': the Move handle moved the photo ' + [(l1.x - l0.x) * st.zoom, (l1.y - l0.y) * st.zoom].map(Math.round) + ' for ' + [d.x, d.y]);
      ['move', 'rotate', 'nw', 'ne', 'se', 'sw'].forEach((n) => {
        const k = a.handles.find((x) => x.name === n);
        h.assert(k && k.shown, device + ': ' + n + ' is shown');
        h.assert(k.w >= 43.5 && k.h >= 43.5, device + ': ' + n + ' is finger sized: ' + k.w + 'x' + k.h);
        h.assert(k.x >= a.box.left + 20 && k.x <= a.box.left + a.box.width - 20 && k.y >= a.box.top + 20 && k.y <= a.box.top + a.box.height - 20, device + ': ' + n + ' is on the canvas after ' + JSON.stringify(d) + ': ' + Math.round(k.x) + ',' + Math.round(k.y));
        h.assert(['move', 'rotate', 'nw', 'ne', 'se', 'sw', 'n', 's', 'e', 'w'].indexOf(k.hit) >= 0, device + ': a finger on ' + n + ' touches a handle, not "' + k.hit + '"');
      });
      h.assert.equal(a.handles.find((x) => x.name === 'move').hit, 'move', device + ': nothing lies on the Move handle');
      h.assert.equal(a.handles.find((x) => x.name === 'rotate').hit, 'rotate', device + ': nothing lies on the turn handle');
    }
    await fingers.close();
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['two fingers out and back, eight times: the thing is where and as big as it was'] = async ({ browser, base, h }) => {
  const page = await W.openPhone(browser, base, 'chromium');
  const fingers = T.synth(page);
  const d = await W.drift(page, fingers, await page.evaluate(() => window.LEStudio.scene.layers()[0].id), 8);
  h.assert(Math.abs(d.dw) < d.w * 0.004 && Math.abs(d.dh) < d.w * 0.004, 'no drift in size: ' + JSON.stringify(d));
  h.assert(Math.abs(d.dx) * d.zoom < 1.5 && Math.abs(d.dy) * d.zoom < 1.5, 'no drift in place: ' + JSON.stringify(d));
  h.assert(Math.abs(d.dr) < 0.05, 'no drift in angle: ' + JSON.stringify(d));
  h.assert.noErrors(page);
  await page.context().close();
};

cases['a long press lifts the thing: released without moving it opens the menu, moved it drags, and neither edits nor crops'] = async ({ browser, base, h }) => {
  const page = await W.openPhone(browser, base, 'chromium');
  const ids = await W.populate(page);
  const fingers = await T.real(page), G = T.gestures(page, fingers);
  const get = () => page.evaluate(W.pageState);
  let st = await get();
  const c = W.model.toScreen(st, W.model.centre(W.model.byId(st, ids.rect)));
  await fingers.down(1, c.x, c.y);
  await page.waitForTimeout(520);
  h.assert.equal((await get()).input.state, 'longpress', 'held still for about 400 ms: lifted');
  h.assert(await page.evaluate(() => !!document.querySelector('.le-press.is-on, .le-sel.is-lift')), 'the lift shows');
  h.assert(!(await get()).menu, 'no menu under the finger while it is down');
  await fingers.up(1);
  await page.waitForTimeout(600);
  st = await get();
  h.assert(st.menu, 'released without moving: the menu');
  h.assert.equal(st.sel.join(), ids.rect, 'the pressed thing is selected');
  await page.waitForTimeout(500);
  h.assert((await get()).menu, 'the menu stays (the click of the lift does not close it)');
  await W.closeMenus(page);
  await W.settle(page);
  st = await get();
  const r0 = W.model.byId(st, ids.rect), c2 = W.model.toScreen(st, W.model.centre(r0));
  await fingers.down(1, c2.x, c2.y);
  await page.waitForTimeout(520);
  for (let i = 1; i <= 6; i++) { await fingers.move(1, c2.x + 6 * i, c2.y + 4 * i); await page.waitForTimeout(16); }
  await fingers.up(1);
  await page.waitForTimeout(500);
  const a = await get(), r1 = W.model.byId(a, ids.rect);
  h.assert(!a.menu, 'moved after the lift: no menu');
  h.assert(Math.abs((r1.x - r0.x) * st.zoom - 36) < 7.5 && Math.abs((r1.y - r0.y) * st.zoom - 24) < 7.5, 'it moved with the finger: ' + [(r1.x - r0.x) * st.zoom, (r1.y - r0.y) * st.zoom].map(Math.round));
  h.assert(!a.crop && !a.editing, 'neither cropping nor typing');
  await fingers.close();
  h.assert.noErrors(page);
  await page.context().close();
};

cases['after Remove background the page is white with one slim line below it; "Keep see-through" is part of the design; the download stays see-through'] = async ({ browser, base, h }) => {
  const page = await W.openPhone(browser, base, 'chromium');
  const bar = () => page.evaluate(() => { const n = document.querySelector('.sx-cutbar'); return n && !n.hidden ? { text: n.querySelector('.sx-cutbar-t').textContent, btns: [].filter.call(n.querySelectorAll('button'), (b) => !b.hidden).map((b) => { const r = b.getBoundingClientRect(), x = Math.min(innerWidth - 2, Math.max(2, r.left + Math.min(r.width / 2, 24))), e = document.elementFromPoint(x, r.top + r.height / 2 - 21), e2 = document.elementFromPoint(x, r.top + r.height / 2 + 21); /* (a choice that is scrolled out of the row's window is reached by scrolling the row) */
      const under = e && (e.classList.contains('sx-cutbar') || e.closest('[data-cutbar=close]')) && !b.matches('[data-cutbar=close]');
      return b.textContent + ':' + (under || r.left > innerWidth - 30 || (e === b || b.contains(e)) && (e2 === b || b.contains(e2)) ? 44 : 0); }), box: (() => { const r = n.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); })() } : null; });
  h.assert.equal(await bar(), null, 'no bar on a plain photo');
  const size0 = await page.evaluate(() => { const s = window.LEStudio.scene; return [s._doc.width, s._doc.height].join('x'); });
  /* the cut-out itself is tests/cutout*.test.js; here: a mask on the photo that fills the page */
  await page.evaluate(() => {
    const c = window.LEStudio, s = c.scene, l = s.layers()[0];
    const cv = document.createElement('canvas'); cv.width = 96; cv.height = 64;
    const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.beginPath(); x.ellipse(48, 34, 26, 24, 0, 0, 7); x.fill();
    s.addAsset('mask-for-test', cv);
    c.S.baseId = c.S.baseId || l.id;
    c.patch(l.id, { cutout: { enabled: true, asset: 'mask-for-test', model: 'manual' } });
  });
  await page.waitForTimeout(500);
  const b = await bar();
  h.assert(b, 'the bar shows after the background is removed');
  h.assert(/^Background removed\./.test(b.text) && !/\u2014/.test(b.text), 'it says what happened: ' + b.text);
  h.assert.equal(b.btns.map((t) => t.split(':')[0]).join('|'), 'Colour|Gradient|Photo|Keep see-through|Close', 'labelled choices and a Close (no Undo: nothing was just removed): ' + b.btns);
  h.assert(b.btns.every((t) => +t.split(':')[1] >= 44), 'finger-sized: ' + b.btns);
  h.assert(b.box[0] >= 0 && b.box[2] <= 390 && b.box[3] - b.box[1] <= 54, 'one slim line on screen: ' + b.box);
  const fit = await page.evaluate(() => { const s = window.LEStudio.scene, r = s.el.getBoundingClientRect(), p = s.pageRect(); return { scene: [r.top, r.bottom].map(Math.round), page: [p.top, p.bottom, p.left, p.right].map(Math.round) }; });
  h.assert(b.box[1] >= fit.scene[1] - 1, 'the bar is below the canvas, not on it: ' + JSON.stringify([b.box, fit]));
  h.assert(fit.page[0] >= fit.scene[0] && fit.page[1] <= fit.scene[1] && fit.page[2] >= 0 && fit.page[3] <= 390, 'the whole page is in view: ' + JSON.stringify(fit));
  const look = () => page.evaluate(async () => {
    /* the canvas on screen, just inside the page's top left corner */
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const s = window.LEStudio.scene, cv = s.el.querySelector('canvas'), k = cv.width / cv.getBoundingClientRect().width;
    const d = cv.getContext('2d').getImageData(Math.round((s._panX + 3) * k), Math.round((s._panY + 3) * k), Math.round(30 * k), Math.round(30 * k)).data;
    let lo = 255, hi = 0; for (let i = 0; i < d.length; i += 4) { lo = Math.min(lo, d[i]); hi = Math.max(hi, d[i]); }
    return { see: /^transparent$/.test(String(s.background().color)), lo, hi };
  });
  let v = await look();
  h.assert(!v.see && v.lo > 250, 'the page is plain white behind the cut-out, no checkerboard: ' + JSON.stringify(v));
  h.assert.equal(await page.evaluate(() => { const s = window.LEStudio.scene; return [s._doc.width, s._doc.height].join('x'); }), size0, 'the page is as big as it was');
  /* the file: see-through by default, exactly as before */
  const file = await page.evaluate(async () => { const s = window.LEStudio.scene, cv = await s.render(0.25, { includeBackground: false }); return cv.getContext('2d').getImageData(2, 2, 1, 1).data[3]; });
  h.assert.equal(file, 0, 'the corner of the file is see-through');
  /* the handles keep out from under the bar */
  await page.evaluate(() => { const s = window.LEStudio.scene; s.select([s.layers()[0].id]); });
  await W.settle(page);
  const st = await page.evaluate(W.pageState);
  st.handles.filter((k) => k.shown).forEach((k) => h.assert(['move', 'rotate', 'nw', 'ne', 'se', 'sw', 'n', 's', 'e', 'w'].indexOf(k.hit) >= 0, 'handle ' + k.name + ' is not under the bar: ' + k.hit));
  st.handles.filter((k) => k.shown && /^(move|rotate|nw|ne|se|sw)$/.test(k.name)).forEach((k) => h.assert(k.y <= st.box.top + st.box.height - 20 && k.y >= st.box.top + 20, 'handle ' + k.name + ' is on the canvas: ' + Math.round(k.y)));
  await page.evaluate(() => document.querySelector('[data-cutbar=keep]').scrollIntoView({ inline: 'center', block: 'nearest' }));
  await page.tap('[data-cutbar=keep]');
  await page.waitForTimeout(500);
  h.assert.equal(await bar(), null, 'kept see-through: the bar is gone');
  v = await look();
  h.assert(v.see && v.hi - v.lo > 15 && v.lo > 200, 'and the page shows a light checkerboard: ' + JSON.stringify(v));
  h.assert.equal(await page.evaluate(() => window.LEStudio.scene.background().color), 'transparent', 'it is the page of the design that is see-through');
  await page.evaluate(() => window.LEStudio.scene.undo());
  await page.waitForTimeout(400);
  h.assert(await bar(), 'one undo brings the white page and the bar back');
  h.assert(!(await look()).see, 'white again');
  await page.evaluate(() => window.LEStudio.scene.redo());
  await page.waitForTimeout(400);
  h.assert.equal(await bar(), null, 'redo: see-through, and the bar is not offered again');
  /* a background of the person's own: no bar, no checkerboard */
  await page.evaluate(() => window.LEStudio.scene.setBackground({ type: 'color', color: '#ffcc00' }));
  await page.waitForTimeout(300);
  h.assert.equal(await bar(), null, 'a chosen page colour: no bar');
  h.assert(!(await look()).see, 'and no checkerboard');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['the bar opens the background panel at the right place'] = async ({ browser, base, h }) => {
  const page = await W.openPhone(browser, base, 'chromium');
  await page.evaluate(() => { const c = window.LEStudio, s = c.scene, l = s.layers()[0]; c.S.baseId = c.S.baseId || l.id; c.patch(l.id, { cutout: { enabled: true, asset: 'none-yet', model: 'manual' } }); });
  await page.waitForSelector('.sx-cutbar:not([hidden])');
  await page.tap('[data-cutbar=gradients]');
  await page.waitForFunction(() => window.LEStudio.S.panel === 'background', null, { timeout: 15000 });
  await page.waitForSelector('.sxg-tile', { timeout: 15000 });
  h.assert(await page.evaluate(() => !!document.querySelector('.sx-cutbar:not([hidden])')), 'the bar stays until a background is chosen');
  await page.evaluate(() => window.LEStudio.closePanel());
  await page.waitForTimeout(600);
  await page.tap('[data-cutbar=close]');
  await page.waitForTimeout(300);
  h.assert(await page.evaluate(() => !document.querySelector('.sx-cutbar:not([hidden])')), 'Close closes it');
  await page.evaluate(() => { const s = window.LEStudio.scene; s.select([s.layers()[0].id]); s.select([]); });
  await page.waitForTimeout(300);
  h.assert(await page.evaluate(() => !document.querySelector('.sx-cutbar:not([hidden])')), 'and it stays closed for this design');
  await page.context().close();
};

module.exports = cases;
