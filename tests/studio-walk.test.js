'use strict';
/* The whole studio at once, the way a person uses it on a phone: fingers on the canvas mixed with panels, undo, cropping
   and typing (tests/lib/studio-walk.js; long walks: tests/qa/studio-walk.js), and one case per fault that walk found. */
const T = require('./lib/touch.js');
const W = require('./lib/canvas-walk.js');
const S = require('./lib/studio-walk.js');
const M = W.model;
const cases = {};

const get = (page) => page.evaluate(W.pageState);
const mid = (st, id) => M.toScreen(st, M.centre(M.byId(st, id)));
async function setMask(page) {
  await page.evaluate(() => {
    const c = window.LEStudio, s = c.scene, l = s.layers()[0];
    const cv = document.createElement('canvas'); cv.width = 96; cv.height = 64;
    const x = cv.getContext('2d'); x.ellipse(48, 34, 26, 24, 0, 0, 7); x.fill();
    s.addAsset('mask-for-test', cv);
    c.S.baseId = c.S.baseId || l.id;
    c.patch(l.id, { cutout: { enabled: true, asset: 'mask-for-test', model: 'manual' } });
  });
}

async function short(browser, base, h, kind, size, seed) {
  const page = await W.openPhone(browser, base, kind, 'iPhone 13', null, { viewport: size });
  await W.populate(page);
  const r = await S.walk(page, T.synth(page), { seed, steps: 12, maxFails: 2 });
  h.assert(!r.fails.length, 'seed ' + seed + ': ' + r.fails.join(' || '));
  await page.context().close();
}
cases['Chromium: a seeded walk over canvas, panels, undo and modes; the canvas answers after every step'] = async ({ browser, base, h }) => { await short(browser, base, h, 'chromium', { width: 375, height: 667 }, 5); };
cases['WebKit: the same walk, another seed'] = async ({ base, h }) => {
  let wk;
  try { wk = await W.launchWebkit(); } catch (e) { console.log('skip: WebKit is not installed here'); return; }
  try { await short(wk, base, h, 'webkit', { width: 390, height: 844 }, 6); } finally { await wk.close(); }
};

/* "Nothing could be selected, moved or resized": two quick taps on a photo start cropping, and cropping had no way out but
   its Done button. Nothing else on the canvas answered, whatever panel was opened. */
cases['two quick taps on a photo crop it; a tap on another thing, beside the photo, or on a tab ends that, and the canvas answers'] = async ({ browser, base, h }) => {
  const page = await W.openPhone(browser, base, 'chromium');
  const ids = await W.populate(page), f = T.synth(page), G = T.gestures(page, f);
  const crop = async () => {
    await page.evaluate(() => { window.LEStudio.closePanel(); window.LEStudio.scene.select([]); });
    await W.settle(page);
    const st = await get(page), q = M.toScreen(st, { x: st.doc.w * 0.5, y: st.doc.h * 0.9 });
    await page.waitForTimeout(400);
    await G.tap(q); await page.waitForTimeout(40); await G.tap(q);
    await page.waitForTimeout(500);
    h.assert((await get(page)).crop, 'two quick taps start cropping');
  };
  await crop();
  let st = await get(page);
  await G.tap(mid(st, ids.rect));
  await W.settle(page);
  st = await get(page);
  h.assert(!st.crop && st.sel.join() === ids.rect, 'a tap on a thing over the photo ends cropping and picks it: ' + JSON.stringify([st.crop, st.sel]));
  await crop();
  st = await get(page);
  await G.tap({ x: 60, y: st.box.top + st.box.height - 40 });
  await W.settle(page);
  h.assert(!(await get(page)).crop, 'a tap beside the photo ends cropping');
  await crop();
  await page.tap('#sx-tabs [data-panel-btn="text"]');
  await W.settle(page);
  st = await get(page);
  h.assert(!st.crop && st.panel === 'text', 'a tab ends cropping: ' + JSON.stringify([st.crop, st.panel]));
  /* and a drag inside the window still moves the photo under it, without ending the crop */
  await crop();
  st = await get(page);
  const c = mid(st, ids.rect);
  await G.drag(c, { x: c.x + 30, y: c.y + 10 }, { steps: 5 });
  h.assert((await get(page)).crop, 'a drag does not end it');
  h.assert.noErrors(page);
  await page.context().close();
};

/* The other way to a dead canvas, straight from Remove background: Touch up by hand left its brush on under every panel
   opened after it, painting instead of picking; the strip's Gradient led there too. */
cases['touching up a cut-out, then another panel: the touch-up is kept and finished, that panel stays, and the canvas answers'] = async ({ browser, base, h }) => {
  const page = await W.openPhone(browser, base, 'chromium');
  const ids = await W.populate(page), f = T.synth(page), G = T.gestures(page, f);
  await setMask(page);
  await page.evaluate((id) => { window.LEStudio.scene.select([id]); window.LEStudio.openPanel('cutout'); }, ids.base);
  await page.waitForFunction(() => window.LEStudioCutout);
  await W.settle(page);
  await page.evaluate(() => window.LEStudioCutout.refine());
  await page.waitForFunction(() => window.LEStudioModes.active() === 'cutout-refine');
  await page.waitForTimeout(700);
  let st = await get(page);
  const c = mid(st, ids.base);
  await G.drag({ x: c.x - 60, y: c.y + 30 }, { x: c.x + 40, y: c.y + 40 }, { steps: 8 });
  h.assert(!(await page.evaluate(() => document.querySelector('.sx-cutbar:not([hidden])') && document.querySelector('.sx-cutbar').getClientRects().length)), 'no strip while the brush has the canvas');
  const before = await page.evaluate((id) => window.LEStudio.L(id).cutout.asset, ids.base);
  await page.tap('#sx-tabs [data-panel-btn="text"]');
  await page.waitForTimeout(2500);
  st = await get(page);
  h.assert.equal(st.panel, 'text', 'the panel asked for stays open');
  h.assert.equal(await page.evaluate(() => window.LEStudioModes.active()), null, 'the brush is put down');
  const after = await page.evaluate((id) => window.LEStudio.L(id).cutout, ids.base);
  h.assert(after && after.enabled && after.asset && !/work|live/.test(after.asset) && after.asset !== before, 'the touch-up is kept: ' + before + ' -> ' + (after && after.asset));
  await page.evaluate(() => window.LEStudio.closePanel());
  await W.settle(page);
  await page.waitForTimeout(400);
  await G.tap(mid(await get(page), ids.tilt));
  await W.settle(page);
  h.assert.equal((await get(page)).sel.join(), ids.tilt, 'a tap picks a thing again');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['undo under a finger that is dragging: the rest of that drag changes nothing, and nothing is lost from the history'] = async ({ browser, base, h }) => {
  const page = await W.openPhone(browser, base, 'chromium');
  const ids = await W.populate(page), f = T.synth(page);
  const st = await get(page), x0 = M.byId(st, ids.rect).x, c = mid(st, ids.rect);
  await f.down(1, c.x, c.y);
  for (let i = 1; i <= 5; i++) { await f.move(1, c.x + i * 8, c.y); await page.waitForTimeout(20); }
  await page.evaluate(() => window.LEStudio.scene.undo());
  for (let i = 6; i <= 9; i++) { await f.move(1, c.x + i * 8, c.y); await page.waitForTimeout(20); }
  await f.up(1);
  await page.waitForTimeout(100);
  const a = await get(page);
  h.assert.equal(M.byId(a, ids.rect).x, x0, 'where it was before the drag');
  h.assert.equal(a.undo, st.undo, 'no step was lost or made');
  h.assert.equal(a.input.state + '/' + a.input.counted, 'idle/0', 'idle');
  await page.context().close();
};

cases['a thumb that stays still, the other finger pinching twice: both are pinches'] = async ({ browser, base, h }) => {
  const page = await W.openPhone(browser, base, 'chromium');
  const ids = await W.populate(page), f = T.synth(page);
  await page.evaluate((id) => window.LEStudio.scene.select([id]), ids.rect);
  await W.settle(page);
  const st = await get(page), c = mid(st, ids.rect), w0 = M.byId(st, ids.rect).w;
  const spread = async () => { await f.down(2, c.x + 15, c.y); for (let i = 1; i <= 8; i++) { await f.move(2, c.x + 15 + i * 3, c.y); await page.waitForTimeout(170); } await f.up(2); await page.waitForTimeout(100); };
  await f.down(1, c.x - 15, c.y);
  await page.waitForTimeout(60);
  await spread();
  const w1 = M.byId(await get(page), ids.rect).w;
  await spread();
  await f.up(1);
  const w2 = M.byId(await get(page), ids.rect).w;
  h.assert(Math.abs(w1 / w0 - 1.8) < 0.06 && Math.abs(w2 / w1 - 1.8) < 0.06, 'each made it 1.8 times as big: ' + [w0, w1, w2].map(Math.round));
  await page.context().close();
};

cases['a drag just after typing stays under the finger: the page zooms back out only when it lifts'] = async ({ browser, base, h }) => {
  const page = await W.openPhone(browser, base, 'chromium');
  const ids = await W.populate(page), f = T.synth(page);
  await page.evaluate((id) => { const s = window.LEStudio.scene; s.select([id]); s._startEdit(s._find(id)); }, ids.text);
  await page.waitForTimeout(900);
  await page.evaluate(() => window.LEStudio.scene._commitEdit(true));
  await page.waitForTimeout(250);
  const st = await get(page), c = mid(st, ids.text);
  await f.down(1, c.x, c.y);
  for (let i = 1; i <= 14; i++) { await f.move(1, c.x + i * 3, c.y + i * 2); await page.waitForTimeout(40); }
  const a = await get(page);
  h.assert.equal(a.zoom, st.zoom, 'the view stands still under the finger');
  h.assert(Math.abs((M.byId(a, ids.text).x - M.byId(st, ids.text).x) * st.zoom - 42) < 7.1, 'it moved with the finger');
  await f.up(1);
  await page.waitForTimeout(1000);
  h.assert((await get(page)).zoom < st.zoom, 'then the whole page is back');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['phones: with a half sheet open the canvas keeps 40 % of the screen; "Background removed" shows when the sheet is closed'] = async ({ browser, base, h }) => {
  for (const [width, height] of [[390, 844], [375, 667], [360, 740], [320, 568]]) {
    const page = await W.openPhone(browser, base, 'chromium', 'iPhone 13', null, { viewport: { width, height } });
    await setMask(page);
    const strip = () => page.evaluate(() => { const n = document.querySelector('.sx-cutbar'); return !!n && n.getClientRects().length > 0; });
    for (const id of ['cutout', 'background', 'text', 'elements']) {
      await page.evaluate((i) => window.LEStudio.openPanel(i, { sheet: 'half' }), id);
      await W.settle(page, 4000);
      const st = await get(page);
      h.assert.equal(st.sheet, 'half', id);
      h.assert(st.box.height >= height * 0.4 - 1, width + 'x' + height + ' ' + id + ': the canvas has ' + Math.round(st.box.height) + ' px');
      h.assert(!(await strip()), 'no strip over an open sheet');
      const p = await page.evaluate(() => { const r = window.LEStudio.scene.pageRect(); return [r.top, r.bottom]; });
      h.assert(p[0] >= st.box.top && p[1] <= st.box.top + st.box.height + 0.5, 'the whole page shows: ' + p);
    }
    await page.evaluate(() => window.LEStudio.closePanel());
    await W.settle(page);
    h.assert(await strip(), 'closed: the strip');
    await page.context().close();
  }
};

cases['sizing a photo with fingers draws the bitmap it has; the new one is made once, when they lift; undo never blanks a cut-out'] = async ({ browser, base, h }) => {
  const page = await W.openPhone(browser, base, 'chromium');
  await setMask(page);
  await W.settle(page);
  const f = T.synth(page), id = (await get(page)).layers[0].id;
  await page.evaluate((i) => { const s = window.LEStudio.scene; s.select([i]); window.__n = 0; const a = s._processImage; s._processImage = function () { window.__n++; return a.apply(this, arguments); }; }, id);
  await W.settle(page);
  const st = await get(page), k = st.handles.find((x) => x.name === 'se');
  await page.evaluate(() => { window.__n = 0; });
  await f.down(1, k.x, k.y);
  for (let i = 1; i <= 20; i++) { await f.move(1, k.x - i * 7, k.y - i * 5); await page.waitForTimeout(20); }
  h.assert.equal(await page.evaluate(() => window.__n), 0, 'nothing is made again while the finger is down');
  await f.up(1);
  await page.waitForTimeout(500);
  h.assert((await page.evaluate(() => window.__n)) >= 1, 'it is made when the finger lifts');
  const drawn = await page.evaluate((i) => { const s = window.LEStudio.scene; s.undo(); return !!(s._imageCache[i] && s._imageCache[i].canvas && s._imageCache[i].canvas.width > 4); }, id);
  h.assert(drawn, 'right after undo the photo still has a picture to draw');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['a mirrored photo: the corner goes with the finger, the opposite one stays, in resizing and in cropping, turned or not'] = async ({ browser, base, h }) => {
  const page = await W.openPhone(browser, base, 'chromium');
  const f = T.synth(page), G = T.gestures(page, f), id = (await get(page)).layers[0].id;
  for (const p of [{ flipX: true }, { flipY: true }, { flipX: true, flipY: true, rotation: 30 }]) {
    await page.evaluate(([i, q]) => { const c = window.LEStudio, s = c.scene; s.setTool('select'); c.closePanel(); c.patch(i, Object.assign({ flipX: false, flipY: false, rotation: 0, x: 280, y: 200, w: 360, h: 240 }, q)); s.select([i]); }, [id, p]);
    await W.settle(page);
    const at = (st, k) => { const l = Object.assign({}, M.byId(st, id), { flipX: false, flipY: false }); return M.toScreen(st, M.toWorld(l, l.w * k[0], l.h * k[1])); };
    for (const [name, own, opp] of [['se', [1, 1], [0, 0]], ['nw', [0, 0], [1, 1]]]) {
      const st = await get(page), k = st.handles.find((x) => x.name === name), a0 = at(st, own), b0 = at(st, opp), c = at(st, [0.5, 0.5]);
      const d = { x: (a0.x - c.x) * 0.3, y: (a0.y - c.y) * 0.3 };
      await G.drag(k, { x: k.x + d.x, y: k.y + d.y }, { steps: 6 });
      const e = await get(page), a1 = at(e, own), b1 = at(e, opp);
      h.assert(Math.hypot(b1.x - b0.x, b1.y - b0.y) < 0.5, JSON.stringify(p) + ' ' + name + ': the opposite corner moved ' + Math.hypot(b1.x - b0.x, b1.y - b0.y).toFixed(1));
      h.assert(Math.hypot(a1.x - a0.x - d.x, a1.y - a0.y - d.y) < 2, JSON.stringify(p) + ' ' + name + ': the corner is ' + Math.hypot(a1.x - a0.x - d.x, a1.y - a0.y - d.y).toFixed(1) + ' px from the finger');
    }
    /* cropping: the right-hand handle pulled in brings the right-hand side in */
    await page.evaluate((i) => { const s = window.LEStudio.scene; s.select([i]); s._beginCrop(s._find(i)); }, id);
    await W.settle(page);
    const st = await get(page), e0 = at(st, [1, 0.5]), w0 = at(st, [0, 0.5]);
    const kb = await page.evaluate(() => { const r = document.querySelector('.le-crop .le-h[data-h="e"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await G.drag(kb, { x: kb.x + (w0.x - e0.x) * 0.2, y: kb.y + (w0.y - e0.y) * 0.2 }, { steps: 6 });
    const e = await get(page), w1 = at(e, [0, 0.5]), e1 = at(e, [1, 0.5]);
    h.assert(Math.hypot(w1.x - w0.x, w1.y - w0.y) < 1, JSON.stringify(p) + ' crop: the other side stays: ' + Math.hypot(w1.x - w0.x, w1.y - w0.y).toFixed(1));
    h.assert(Math.hypot(e1.x - e0.x, e1.y - e0.y) > 8, JSON.stringify(p) + ' crop: the side that was pulled moved');
    await page.evaluate(() => window.LEStudio.scene._cancelCrop());
  }
  h.assert.noErrors(page);
  await page.context().close();
};

cases['iPad: the handles stay out from under the floating panel and the small bar'] = async ({ browser, base, h }) => {
  for (const viewport of [{ width: 810, height: 1080 }, { width: 844, height: 390 }]) {
    const page = await W.openPhone(browser, base, 'chromium', 'iPhone 13', null, { viewport });
    await setMask(page);
    await page.evaluate(() => { const s = window.LEStudio.scene; s.select([s.layers()[0].id]); window.LEStudio.openPanel('cutout'); });
    await W.settle(page, 4000);
    await page.waitForTimeout(400);
    const st = await get(page);
    st.handles.filter((k) => k.shown && /^(move|rotate|nw|ne|se|sw)$/.test(k.name)).forEach((k) => h.assert(k.hit === k.name, viewport.width + ': a finger on ' + k.name + ' touches ' + k.hit));
    h.assert(st.handles.some((k) => k.name === 'move' && k.shown), 'Move shows');
    await page.context().close();
  }
};

/* Each of these made every panel and every sheet motion restyle the whole page (60 to 130 ms on a computer). */
cases['opening a panel does not restyle the page: no icon rule per element, none tied to the open panel, nothing inherited while a sheet moves'] = async ({ browser, base, h }) => {
  const page = await W.openPhone(browser, base, 'chromium');
  await page.evaluate(() => window.LEStudio.openPanel('text'));
  await page.waitForTimeout(900);
  const r = await page.evaluate(() => {
    const st = document.getElementById('le-aq-icons'), rules = st ? [].slice.call(st.sheet.cssRules).map((x) => x.selectorText || '') : [];
    return { panel: rules.filter((x) => /data-panel/.test(x)).length, star: rules.filter((x) => /\*\s*$/.test(x)).length, body: document.body.style.getPropertyValue('--sx-free-b') };
  });
  h.assert.equal(r.panel, 0, 'no icon rule for [data-panel] in the studio');
  h.assert(r.star <= 1, 'one rule hides the icons\' own drawing: ' + r.star);
  h.assert.equal(r.body, '', 'the toast\'s place is not inherited by the whole page');
  await page.context().close();
};

cases['iPhone: a field or words on the canvas never zoom the whole page (and only there)'] = async ({ browser, base, h }) => {
  const vp = (page) => page.evaluate(() => document.querySelector('meta[name="viewport"]').content);
  let page = await W.openPhone(browser, base, 'chromium');   /* (an iPhone's user agent) */
  h.assert(/maximum-scale=1/.test(await vp(page)), 'on an iPhone');
  h.assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('sx')).touchAction), 'pan-x pan-y', 'two fingers on a toolbar do not zoom the editor');
  await page.context().close();
  page = await h.open(browser, base, '/studio/', 'phone');
  h.assert(!/maximum-scale/.test(await vp(page)), 'not elsewhere');
  await page.context().close();
};

module.exports = cases;
