/* Trace to vector (assets/js/le-trace.js engine, assets/js/le-studio-trace.js panel; docs/VECTOR.md).
   Engine: LE.trace.run(imageData, options) on canvases drawn in the page. Panel: the "trace" panel on a selected photo,
   asserted on the scene document (h.doc). window.LEStudioTrace.state / .ready() / .add() / .svg() are the panel's hooks. */
'use strict';

/* The engine needs no design: any studio page with LE.modules will do. */
async function engine(browser, base, h) {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  page.setDefaultTimeout(20000);
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await h.need(page, ['trace']);
  return page;
}
/* Draws a test picture in the page, traces it, and returns the engine's answer plus a few measurements. */
function traceIn(page, kind, opts) {
  return page.evaluate(async ([k, o]) => {
    const mk = (w, hh) => { const c = document.createElement('canvas'); c.width = w; c.height = hh; return [c, c.getContext('2d', { willReadFrequently: true })]; };
    let c, g;
    if (k === 'circle') { [c, g] = mk(400, 400); g.fillStyle = '#fff'; g.fillRect(0, 0, 400, 400); g.fillStyle = '#000'; g.beginPath(); g.arc(200, 200, 100, 0, Math.PI * 2); g.fill(); }
    else if (k === 'square') { [c, g] = mk(400, 400); g.fillStyle = '#fff'; g.fillRect(0, 0, 400, 400); g.fillStyle = '#000'; g.fillRect(100, 100, 200, 200); }
    else if (k === 'ring') { [c, g] = mk(400, 400); g.fillStyle = '#fff'; g.fillRect(0, 0, 400, 400); g.fillStyle = '#000'; g.beginPath(); g.arc(200, 200, 120, 0, Math.PI * 2); g.arc(200, 200, 60, 0, Math.PI * 2, true); g.fill('evenodd'); }
    else if (k === 'flag') { [c, g] = mk(300, 200); ['#d62828', '#ffffff', '#1d4ed8'].forEach((col, i) => { g.fillStyle = col; g.fillRect(i * 100, 0, 100, 200); }); }
    else if (k === 'transparent') { [c, g] = mk(300, 300); g.fillStyle = '#e11d48'; g.fillRect(50, 50, 100, 100); }
    else if (k === 'big') {
      [c, g] = mk(1000, 1000);
      for (let i = 0; i < 8; i++) { g.fillStyle = 'hsl(' + i * 45 + ',70%,50%)'; g.fillRect((i % 4) * 250, Math.floor(i / 4) * 500, 250, 500); }
      g.fillStyle = '#fff'; for (let i = 0; i < 40; i++) { g.beginPath(); g.arc(60 + (i * 97) % 880, 60 + (i * 211) % 880, 25 + i % 20, 0, Math.PI * 2); g.fill(); }
    }
    const img = g.getImageData(0, 0, c.width, c.height);
    const t0 = performance.now();
    const r = await LE.trace.run(img, o || {});
    const ms = Math.round(performance.now() - t0);
    const out = { r, ms };
    if (k !== 'big') {
      const [, pg] = mk(c.width, c.height);
      r.layers.forEach((l) => { pg.fillStyle = l.color; pg.fill(new Path2D(LE.trace.toD(l, 2)), 'evenodd'); });
      const a = pg.getImageData(0, 0, c.width, c.height).data, b = img.data, tot = c.width * c.height;
      let same = 0, transparentPx = 0, leaked = 0, ink = 0;
      for (let i = 0; i < tot; i++) {
        const j = i * 4;
        if (a[j + 3] > 128) ink++;
        if (b[j + 3] < 128) { transparentPx++; if (a[j + 3] < 128) same++; else leaked++; continue; }
        if (a[j + 3] > 128 && Math.abs(a[j] - b[j]) + Math.abs(a[j + 1] - b[j + 1]) + Math.abs(a[j + 2] - b[j + 2]) < 90) same++;
      }
      out.match = same / tot; out.transparentPx = transparentPx; out.leaked = leaked; out.drawnArea = ink;
    }
    if (k === 'circle' && r.layers[0]) {
      let worst = 0;
      LE.vector.flatten(r.layers[0].paths, 0.1).forEach((p) => p.pts.forEach((q) => { worst = Math.max(worst, Math.abs(Math.hypot(q[0] - 200, q[1] - 200) - 100)); }));
      out.dev = worst;
    }
    return out;
  }, [kind, opts || null]);
}
const BW = { mode: 'bw', removeBackground: true };   /* the Black and white preset's own setting: the paper is not a shape */
const errCode = (page, kind, opts) => page.evaluate(async ([k, o]) => {
  const n = k === 'tiny' ? 8 : 300, c = document.createElement('canvas'); c.width = n; c.height = n;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (k === 'white') { g.fillStyle = '#fff'; g.fillRect(0, 0, n, n); }
  if (k === 'tiny') { g.fillStyle = '#000'; g.fillRect(0, 0, 4, 8); }
  try { await LE.trace.run(g.getImageData(0, 0, n, n), o || {}); return { ok: true }; } catch (e) { return { code: e.code, reason: e.reason }; }
}, [kind, opts || null]);

/* ---- studio helpers ---- */
async function blank(browser, base, h, viewport) {
  const page = await h.newDesign(browser, base, viewport || 'desktop', 0);
  await h.settle(page);
  return page;
}
const tracePanel = async (page) => {
  await page.evaluate(() => window.LEStudio.cmd('trace'));
  await page.waitForSelector('.trc', { timeout: 20000 });
  await page.waitForTimeout(150);
};
const done = (page, timeout) => page.waitForFunction(() => { const s = document.querySelector('.trc-status'); return s && /^Done:/.test(s.textContent); }, null, { timeout: timeout || 30000 });
const photoLayers = async (page) => (await page.evaluate(() => window.LEStudio.scene.toJSON())).layers.filter((l) => l.type === 'image');
const undoLen = (page) => page.evaluate(() => window.LEStudio.scene._hist.undo.length);
async function withPhoto(browser, base, h, viewport) {
  const page = await blank(browser, base, h, viewport);
  await h.addPhoto(page, h.PHOTO(0));
  const p = (await photoLayers(page))[0];
  await h.select(page, [p.id]);
  await page.waitForTimeout(250);
  return { page, photo: p };
}
const vectorsOf = async (h, page) => (await h.doc(page)).layers.filter((l) => l.type === 'shape' && l.shape === 'vector');

module.exports = {
  'engine: a black circle in black and white is one smooth shape with few anchors, the right area and about 1 px of error': async ({ browser, base, h }) => {
    const page = await engine(browser, base, h);
    const o = await traceIn(page, 'circle', BW);
    const r = o.r, piR2 = Math.PI * 100 * 100;
    h.assert.equal(r.stats.shapes, 1, 'one shape (stats.shapes)');
    h.assert.equal(r.layers.length, 1, 'one layer');
    h.assert(Math.abs(r.layers[0].area - piR2) / piR2 < 0.015, 'layer.area ' + r.layers[0].area + ' within 1.5% of ' + piR2.toFixed(0));
    h.assert(Math.abs(o.drawnArea - piR2) / piR2 < 0.015, 'drawn pixel area ' + o.drawnArea + ' within 1.5% of ' + piR2.toFixed(0));
    h.assert(o.dev <= 1.2, 'max deviation from the true circle ' + o.dev.toFixed(2) + ' px (about 1)');
    h.assert(r.layers[0].color.toLowerCase() === '#000000', 'ink colour ' + r.layers[0].color);
    const pts = r.layers[0].points;
    h.assert(pts >= 3 && pts <= 10, 'anchors 3 to 10, got ' + pts + ' (deviation ' + o.dev.toFixed(2) + ' px, area ' + r.layers[0].area + ')');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'engine: a filled square keeps four straight corners': async ({ browser, base, h }) => {
    const page = await engine(browser, base, h);
    const o = await traceIn(page, 'square', BW);
    const l = o.r.layers[0];
    h.assert.equal(o.r.layers.length, 1, 'one layer');
    h.assert.equal(l.paths.length, 1, 'one loop');
    const p = l.paths[0];
    h.assert.equal(p.pts.length, 4, 'four anchors, got ' + p.pts.length);
    h.assert(p.pts.every((q) => !(q.hi && Math.hypot(q.hi[0] - q.x, q.hi[1] - q.y) > 0.5) && !(q.ho && Math.hypot(q.ho[0] - q.x, q.ho[1] - q.y) > 0.5)), 'no handles: straight sides');
    const near = (a, b) => Math.abs(a - b) <= 1;
    const want = [[100, 100], [300, 100], [300, 300], [100, 300]];
    h.assert(want.every((w) => p.pts.some((q) => near(q.x, w[0]) && near(q.y, w[1]))), 'corners at (100,100) to (300,300) within 1 px: ' + JSON.stringify(p.pts.map((q) => [Math.round(q.x * 10) / 10, Math.round(q.y * 10) / 10])));
    h.assert(Math.abs(l.area - 40000) < 400, 'area ' + l.area);
    h.assert.noErrors(page);
    await page.context().close();
  },

  'engine: a ring is two loops in one even-odd path with the right area': async ({ browser, base, h }) => {
    const page = await engine(browser, base, h);
    const o = await traceIn(page, 'ring', BW);
    const want = Math.PI * (120 * 120 - 60 * 60);
    h.assert.equal(o.r.layers.length, 1, 'one layer');
    h.assert.equal(o.r.layers[0].paths.length, 2, 'two loops');
    h.assert(Math.abs(o.r.layers[0].area - want) / want < 0.02, 'layer.area ' + o.r.layers[0].area + ' vs ' + want.toFixed(0));
    h.assert(Math.abs(o.drawnArea - want) / want < 0.02, 'drawn area (even-odd) ' + o.drawnArea + ' vs ' + want.toFixed(0));
    h.assert.noErrors(page);
    await page.context().close();
  },

  'engine: a three-colour flag gives three layers with the right colours and area, and draws back within 2% of the source': async ({ browser, base, h }) => {
    const page = await engine(browser, base, h);
    const o = await traceIn(page, 'flag', { colors: 3, removeBackground: false });
    const r = o.r;
    h.assert.equal(r.layers.length, 3, 'three layers, got ' + r.layers.map((l) => l.color));
    ['#d62828', '#ffffff', '#1d4ed8'].forEach((c) => {
      const l = r.layers.find((x) => { const a = parseInt(x.color.slice(1), 16), b = parseInt(c.slice(1), 16); return Math.abs((a >> 16) - (b >> 16)) + Math.abs(((a >> 8) & 255) - ((b >> 8) & 255)) + Math.abs((a & 255) - (b & 255)) < 20; });
      h.assert(l, 'a layer near ' + c + ' in ' + r.layers.map((x) => x.color));
    });
    /* stacked shapes underlap a little, so each area is about its third of 60000 px, a bit more for the lower ones */
    h.assert(r.layers.every((l) => l.area >= 0.33 * 60000 * 0.95 && l.area <= 0.5 * 60000), 'each layer.area about a third (60000 px): ' + r.layers.map((l) => Math.round(l.area)));
    h.assert(o.match >= 0.98, 'drawn back matches the source on ' + (o.match * 100).toFixed(2) + '% of pixels (need 98%)');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'engine: where the input is transparent the trace stays empty': async ({ browser, base, h }) => {
    const page = await engine(browser, base, h);
    const o = await traceIn(page, 'transparent', { colors: 2, removeBackground: false });
    h.assert(o.r.layers.length >= 1, 'something was traced');
    h.assert.equal(o.leaked, 0, 'no ink in the ' + o.transparentPx + ' transparent pixels (leaked ' + o.leaked + ')');
    h.assert(o.drawnArea > 9000 && o.drawnArea < 11000, 'the 100 by 100 square is there: ' + o.drawnArea);
    h.assert.noErrors(page);
    await page.context().close();
  },

  'engine: removeBackground sets stats.background and drops that layer': async ({ browser, base, h }) => {
    const page = await engine(browser, base, h);
    const on = await traceIn(page, 'circle', { colors: 2, removeBackground: true });
    const off = await traceIn(page, 'circle', { colors: 2, removeBackground: false });
    h.assert(on.r.stats.background, 'stats.background set: ' + JSON.stringify(on.r.stats.background));
    h.assert(!off.r.stats.background, 'stats.background is empty when the option is off: ' + JSON.stringify(off.r.stats.background));
    h.assert.equal(off.r.layers.length, 2, 'off: two layers');
    h.assert.equal(on.r.layers.length, 1, 'on: the white layer is gone');
    h.assert(on.r.layers[0].color.toLowerCase() !== '#ffffff', 'the kept layer is the ink: ' + on.r.layers[0].color);
    h.assert.noErrors(page);
    await page.context().close();
  },

  'engine: the same input twice gives identical results; a newer run supersedes an older one': async ({ browser, base, h }) => {
    const page = await engine(browser, base, h);
    const r = await page.evaluate(async () => {
      const c = document.createElement('canvas'); c.width = 600; c.height = 600; const g = c.getContext('2d', { willReadFrequently: true });
      for (let i = 0; i < 12; i++) { g.fillStyle = 'hsl(' + i * 30 + ',65%,' + (35 + i * 3) + '%)'; g.beginPath(); g.arc(80 + (i * 137) % 440, 80 + (i * 89) % 440, 60 + i * 4, 0, Math.PI * 2); g.fill(); }
      const img = g.getImageData(0, 0, 600, 600), o = { colors: 6 };
      const strip = (x) => { const y = JSON.parse(JSON.stringify(x)); delete y.stats.ms; delete y.stats.steps; delete y.stats.worker; return JSON.stringify(y); };
      const a = await LE.trace.run(img, o), b = await LE.trace.run(img, o);
      const first = LE.trace.run(img, { colors: 8 }).then(() => 'resolved', (e) => e.code);
      const second = LE.trace.run(img, { colors: 5 });
      const fc = await first, sr = await second;
      return { same: strip(a) === strip(b), shapes: a.stats.shapes, first: fc, second: sr.layers.length };
    });
    h.assert(r.same, 'two runs on the same pixels give the same layers (' + r.shapes + ' shapes)');
    h.assert.equal(r.first, 'cancelled', 'the older run rejects with code "cancelled"');
    h.assert(r.second >= 1, 'the newer run resolves');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'engine: error codes: clear image is empty, 8 by 8 is small, blank white with removeBackground is empty': async ({ browser, base, h }) => {
    const page = await engine(browser, base, h);
    h.assert.equal((await errCode(page, 'clear')).code, 'empty', 'a clear image');
    h.assert.equal((await errCode(page, 'tiny')).code, 'small', '8 by 8');
    h.assert.equal((await errCode(page, 'white', { removeBackground: true })).code, 'empty', 'blank white with the background removed');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'engine: 1000 by 1000 with 8 colours finishes in time': async ({ browser, base, h }) => {
    const page = await engine(browser, base, h);
    const o = await traceIn(page, 'big', { colors: 8 });
    console.log('    1000x1000, 8 colours: ' + o.ms + ' ms wall, stats.ms ' + o.r.stats.ms + ', ' + o.r.stats.shapes + ' shapes, ' + o.r.stats.points + ' points, worker ' + o.r.stats.worker);
    h.assert(o.ms < 8000, 'took ' + o.ms + ' ms (bound 8000)');
    h.assert(o.r.layers.length >= 2, 'layers: ' + o.r.layers.length);
    h.assert.noErrors(page);
    await page.context().close();
  },

  'trace: the module loads on first use: the toolbar button on a selected photo opens the panel and traces it': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    await h.addPhoto(page, h.PHOTO(0));
    const p = (await photoLayers(page))[0];
    await h.select(page, [p.id]);
    await page.waitForTimeout(300);
    h.assert.equal(await page.evaluate(() => LE.modules.loaded('trace')), false, 'not loaded before first use');
    const btn = page.locator('#sx-tool [data-cmd="trace"]');
    h.assert.equal(await btn.count(), 1, 'the Trace button is on the photo toolbar');
    await btn.click();
    await page.waitForSelector('.trc', { timeout: 20000 });
    await page.waitForFunction(() => window.LEStudio.S.panel === 'trace');
    h.assert.equal(await page.evaluate(() => LE.modules.loaded('trace')), true, 'loaded once asked for');
    await done(page);
    h.assert(await page.locator('.trc-prev canvas').isVisible(), 'a preview is shown');
    h.assert(await page.locator('.pk-footer .trc-add').isEnabled() && await page.locator('.pk-footer .trc-svg').isEnabled(), 'both actions enabled once there is a result');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'trace: a different preset gives a different result; the compare button flips the preview': async ({ browser, base, h }) => {
    const { page } = await withPhoto(browser, base, h);
    await tracePanel(page); await done(page);
    const sig = () => page.evaluate(() => { const r = LEStudioTrace.state.result; return r ? r.stats.shapes + '/' + r.stats.points + '/' + r.layers.length : ''; });
    const a = await sig();
    await page.locator('.trc-presets [data-preset="poster"]').click();
    await page.waitForFunction(() => LEStudioTrace.state.preset === 'poster');
    await page.waitForFunction((x) => { const r = LEStudioTrace.state.result; return r && (r.stats.shapes + '/' + r.stats.points + '/' + r.layers.length) !== x; }, a, { timeout: 30000 });
    await done(page);
    const b = await sig();
    h.assert(a !== b, 'logo ' + a + ' vs poster ' + b);
    const cmp = page.locator('.trc-compare');
    h.assert.equal(await cmp.getAttribute('aria-pressed'), 'false', 'compare starts off');
    await cmp.click();
    h.assert.equal(await cmp.getAttribute('aria-pressed'), 'true', 'compare on');
    await cmp.click();
    h.assert.equal(await cmp.getAttribute('aria-pressed'), 'false', 'compare off');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'trace: the sliders are there; black and white swaps Colours for Black level': async ({ browser, base, h }) => {
    const { page } = await withPhoto(browser, base, h);
    await tracePanel(page); await done(page);
    h.assert.equal(await page.locator('.trc [data-opt="colors"] input[type=range]').count(), 1, 'Colours slider in colour mode');
    for (const k of ['detail', 'smoothness', 'corners']) h.assert.equal(await page.locator('.trc [data-opt="' + k + '"] input[type=range]').count(), 1, k + ' slider');
    await page.locator('.trc-presets [data-preset="bw"]').click();
    await page.waitForSelector('.trc [data-opt="threshold"] input[type=range]');
    h.assert.equal(await page.locator('.trc [data-opt="colors"]').count(), 0, 'no Colours slider in black and white');
    await done(page);
    h.assert.noErrors(page);
    await page.context().close();
  },

  'trace: Add as shapes puts one group of vector layers over the photo, selected, and one undo removes it all': async ({ browser, base, h }) => {
    const { page, photo } = await withPhoto(browser, base, h);
    await tracePanel(page); await done(page);
    await page.locator('.trc-bg').click();
    await page.waitForTimeout(200);
    await done(page);
    const before = await h.doc(page), u0 = await undoLen(page);
    await page.locator('.pk-footer .trc-add').click();
    await page.waitForFunction((n) => window.LEStudio.scene.layers().length > n, before.layers.length, { timeout: 40000 });
    await page.waitForTimeout(300);
    const d = await h.doc(page), vs = await vectorsOf(h, page);
    h.assert(vs.length >= 2, 'several vector layers, got ' + vs.length);
    const gk = ['groupId', 'group', 'parent', 'gid'].find((k) => vs[0][k]);
    h.assert(gk, 'the vector layers are in a group; layer keys: ' + Object.keys(vs[0]).join(','));
    h.assert(vs.every((v) => v[gk] === vs[0][gk]), 'one group');
    const ph = d.layers.find((l) => l.id === photo.id);
    const idx = (id) => d.layers.findIndex((l) => l.id === id);
    h.assert(vs.every((v) => idx(v.id) > idx(ph.id)), 'every shape is above the photo');
    const L = Math.min(...vs.map((v) => v.x)), T = Math.min(...vs.map((v) => v.y)), R = Math.max(...vs.map((v) => v.x + v.w)), B = Math.max(...vs.map((v) => v.y + v.h));
    const rd = (n) => Math.round(n * 10) / 10;
    h.assert(Math.abs(L - ph.x) <= 1 && Math.abs(T - ph.y) <= 1 && Math.abs(R - (ph.x + ph.w)) <= 1 && Math.abs(B - (ph.y + ph.h)) <= 1, 'the shapes box ' + [L, T, R, B].map(rd) + ' matches the photo ' + [ph.x, ph.y, ph.x + ph.w, ph.y + ph.h].map(rd));
    h.assert(vs.every((v) => v.fill && v.fill.type === 'solid'), 'solid fills');
    h.assert(vs.every((v) => /^Traced /.test(v.name || '')), 'named "Traced ...": ' + vs[0].name);
    const toast = (await page.locator('#sx-toast').textContent()).trim();
    h.assert(/^Added \d+ shapes over the photo\./.test(toast), 'toast: ' + toast);
    h.assert(d.layers.some((l) => l.id === photo.id), 'the photo stays');
    h.assert.equal(await undoLen(page), u0 + 1, 'one undo step');
    h.assert((await h.selection(page)).length >= 1, 'the new shapes are selected');
    await h.key(page, 'z', { ctrl: true });
    const after = await h.doc(page);
    h.assert.equal(after.layers.length, before.layers.length, 'one undo removes every added layer');
    h.assert(!(await vectorsOf(h, page)).length, 'no vectors left');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'trace: a rotated photo keeps its rotation on the shapes': async ({ browser, base, h }) => {
    const { page, photo } = await withPhoto(browser, base, h);
    await page.evaluate((id) => { window.LEStudio.scene.update(id, { rotation: 20 }); }, photo.id);
    await h.select(page, [photo.id]);
    await page.waitForTimeout(250);
    await tracePanel(page); await done(page);
    await page.evaluate(() => window.LEStudioTrace.add(window.LEStudio));
    await page.waitForFunction(() => window.LEStudio.scene.toJSON().layers.some((l) => l.shape === 'vector'), null, { timeout: 40000 });
    const vs = await vectorsOf(h, page);
    h.assert(vs.length >= 1, 'shapes added');
    h.assert(vs.every((v) => Math.abs((v.rotation || 0) - 20) < 0.01), 'rotation 20 on every shape: ' + vs.map((v) => v.rotation));
    h.assert.noErrors(page);
    await page.context().close();
  },

  'trace: Replace the photo removes it and one undo brings it back': async ({ browser, base, h }) => {
    const { page, photo } = await withPhoto(browser, base, h);
    await tracePanel(page); await done(page);
    await page.locator('.trc-keep [data-id="replace"]').click();
    const before = await h.doc(page), u0 = await undoLen(page);
    await page.locator('.pk-footer .trc-add').click();
    await page.waitForFunction((id) => !window.LEStudio.scene.layers().some((l) => l.id === id), photo.id, { timeout: 40000 });
    await page.waitForTimeout(300);
    h.assert(!(await h.doc(page)).layers.some((l) => l.id === photo.id), 'the photo is gone');
    h.assert((await vectorsOf(h, page)).length >= 1, 'the shapes took its place');
    const toast = await page.locator('#sx-toast').textContent();
    h.assert(/in place of the photo\./.test(toast), 'toast: ' + toast);
    h.assert.equal(await undoLen(page), u0 + 1, 'one undo step');
    await h.key(page, 'z', { ctrl: true });
    const after = await h.doc(page);
    h.assert(after.layers.some((l) => l.id === photo.id), 'undo brings the photo back');
    h.assert.equal(after.layers.length, before.layers.length, 'and takes the shapes away');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'trace: Download SVG gives a parseable SVG with the right viewBox': async ({ browser, base, h }) => {
    const { page } = await withPhoto(browser, base, h);
    await tracePanel(page); await done(page);
    const dim = await page.evaluate(() => { const r = window.LEStudioTrace.state.result; return [r.width, r.height]; });
    const f = await h.capture(page, () => page.locator('.pk-footer .trc-svg').click());
    h.assert(/\.svg$/i.test(f.name), 'a .svg file: ' + f.name);
    const parsed = await page.evaluate((t) => { const d = new DOMParser().parseFromString(t, 'image/svg+xml'); const s = d.documentElement; return { err: !!d.querySelector('parsererror'), tag: s.tagName, vb: s.getAttribute('viewBox'), paths: d.querySelectorAll('path').length }; }, f.buf.toString('utf8'));
    h.assert(!parsed.err && parsed.tag === 'svg', 'parses as SVG');
    h.assert.equal(parsed.vb, '0 0 ' + dim[0] + ' ' + dim[1], 'viewBox');
    h.assert(parsed.paths >= 1, 'has paths: ' + parsed.paths);
    h.assert.noErrors(page);
    await page.context().close();
  },

  'trace: the Apps row opens the panel; with no photo it offers "Choose a photo"': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    await h.openPanel(page, 'apps');
    const row = page.locator('[data-app="trace"]');
    h.assert.equal(await row.count(), 1, 'an Apps row for Trace to vector');
    await row.click();
    await page.waitForFunction(() => window.LEStudio.S.panel === 'trace', null, { timeout: 20000 });
    await page.waitForSelector('.trc-empty', { timeout: 20000 });
    h.assert(await page.locator('.trc-choose').isVisible(), 'Choose a photo button');
    h.assert(/Choose a photo/.test(await page.locator('.trc-choose').textContent()), 'its label');
    h.assert.equal(await page.locator('.pk-footer .trc-add').count(), 0, 'no Add as shapes without a photo');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'trace: a fully see-through photo shows the plain message and keeps the actions off': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const png = require('path').join(require('os').tmpdir(), 'le-trace-clear.png');
    const b = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const bl = await new Promise((r) => c.toBlob(r, 'image/png')); const u = new Uint8Array(await bl.arrayBuffer()); let s = ''; u.forEach((x) => { s += String.fromCharCode(x); }); return btoa(s); });
    require('fs').writeFileSync(png, Buffer.from(b, 'base64'));
    await h.addPhoto(page, png);
    const p = (await photoLayers(page))[0];
    await h.select(page, [p.id]);
    await tracePanel(page);
    await page.waitForSelector('.trc-status.is-error', { timeout: 30000 });
    const msg = await page.locator('.trc-status').textContent();
    h.assert(/see-through/.test(msg), 'plain message: ' + msg);
    h.assert(await page.locator('.pk-footer .trc-add').isDisabled(), 'Add as shapes is disabled');
    h.assert(await page.locator('.pk-footer .trc-svg').isDisabled(), 'Download SVG is disabled');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'dark theme: the panel is readable': async ({ browser, base, h }) => {
    const page = await h.openTheme(browser, base, '/studio/', 'desktop', 'dark');
    page.setDefaultTimeout(20000);
    await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
    await page.evaluate(() => window.LEStudio.useSample());
    await page.waitForFunction(() => window.LEStudio.scene.layers().length > 0);
    await h.settle(page);
    await h.addPhoto(page, h.PHOTO(0));
    const p = (await photoLayers(page)).pop();
    await h.select(page, [p.id]);
    await tracePanel(page); await done(page);
    h.assert(await page.locator('.trc-prev canvas').isVisible(), 'preview visible');
    const ink = await h.inkContrast(page, '.trc .trc-compare, .trc .trc-status, .pk-footer .trc-add, .pk-footer .trc-svg');
    h.assert(ink.length >= 3 && ink.every((i) => i.ratio >= 4.5), 'text meets 4.5:1 in dark: ' + JSON.stringify(ink.map((i) => [i.text, i.ratio])));
    h.assert.noErrors(page);
    await page.context().close();
  },

  'phone 390: Trace is reachable, the panel works in the sheet, nothing scrolls sideways': async ({ browser, base, h }) => {
    const { page } = await withPhoto(browser, base, h, 'phone');
    const direct = page.locator('#sx-tool [data-cmd="trace"]');
    if (!(await direct.count()) || !(await direct.isVisible())) {
      const more = page.locator('#sx-tool [data-cmd=more]');
      h.assert(await more.count() >= 1, 'Trace is neither in the toolbar nor is there a More');
      await more.first().tap(); await page.waitForTimeout(300);
    }
    const entry = page.locator('[data-cmd="trace"]:visible').first();
    h.assert(await entry.count() === 1, 'a visible Trace entry');
    await entry.tap();
    await page.waitForSelector('.trc', { timeout: 20000 });
    await done(page);
    h.assert(await h.noOverflow(page), 'no sideways scroll');
    const fit = await page.evaluate(() => { const r = document.querySelector('.trc').getBoundingClientRect(); const a = document.querySelector('.pk-footer .trc-add').getBoundingClientRect(); return { l: r.left, r: r.right, vw: innerWidth, ab: a.bottom, vh: innerHeight, ah: a.height }; });
    h.assert(fit.l >= 0 && fit.r <= fit.vw + 1, 'the panel fits the width: ' + JSON.stringify(fit));
    h.assert(fit.ab <= fit.vh + 1 && fit.ah >= 40, 'Add as shapes is on screen and a touch target: ' + JSON.stringify(fit));
    await page.locator('.pk-footer .trc-add').tap();
    await page.waitForFunction(() => window.LEStudio.scene.toJSON().layers.some((l) => l.shape === 'vector'), null, { timeout: 40000 });
    h.assert((await vectorsOf(h, page)).length >= 1, 'shapes added from the sheet');
    h.assert(await h.noOverflow(page), 'still no sideways scroll');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'phone 360: the panel fits and nothing scrolls sideways': async ({ browser, base, h }) => {
    const { page } = await withPhoto(browser, base, h, 'small');
    const direct = page.locator('#sx-tool [data-cmd="trace"]');
    if (!(await direct.count()) || !(await direct.isVisible())) { await page.locator('#sx-tool [data-cmd=more]').first().tap(); await page.waitForTimeout(300); }
    const entry = page.locator('[data-cmd="trace"]:visible').first();
    h.assert(await entry.count() === 1, 'a visible Trace entry at 360 wide');
    await entry.tap();
    await page.waitForSelector('.trc', { timeout: 20000 });
    await done(page);
    h.assert(await h.noOverflow(page), 'no sideways scroll');
    const fit = await page.evaluate(() => { const r = document.querySelector('.trc').getBoundingClientRect(); return { l: r.left, r: r.right, vw: innerWidth }; });
    h.assert(fit.l >= 0 && fit.r <= fit.vw + 1, 'the panel fits the width: ' + JSON.stringify(fit));
    h.assert.noErrors(page);
    await page.context().close();
  }
};
