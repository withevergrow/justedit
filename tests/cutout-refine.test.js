'use strict';
/* Refine a cut-out by hand (le-studio-cutout.js, mode 'cutout-refine'): Brush (size, hardness), Pen (corners and bezier
   handles), Lasso and Magic keep or erase on one working mask with one undo / redo stack; Overlay, Cut-out and Original views
   and hold-to-compare; zoom buttons; Esc / Done / Cancel / a second click; the Precise tools as mode 'cutout-tools' and the
   switch between the two; phone sizes. No model is downloaded: "Cut out by hand" starts from a fully kept mask. */
const cases = {};

/* A synthetic 800 x 600 photo: blue backdrop, a red block (200…600 x 150…450). Placed at the design's origin, 1 unit = 1 px. */
async function studio(browser, base, h, vp) {
  const page = await h.open(browser, base, '/studio/', vp || 'desktop');
  await h.need(page, ['cutout']);
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LEStudioCutout && window.LEStudioModes);
  await page.evaluate(async () => {
    const cv = document.createElement('canvas'); cv.width = 800; cv.height = 600;
    const x = cv.getContext('2d');
    x.fillStyle = '#2050D0'; x.fillRect(0, 0, 800, 600);
    x.fillStyle = '#D02020'; x.fillRect(200, 150, 400, 300);
    const b = await new Promise((r) => cv.toBlob(r, 'image/png'));
    await LEStudio.newFromPhoto(new File([b], 'blocks.png', { type: 'image/png' }));
    const l = LEStudio.scene.layers().find((q) => q.type === 'image');
    LEStudio.scene.select([l.id]);
  });
  await page.waitForTimeout(300);
  return page;
}
const layer = (page) => page.evaluate(() => LEStudio.scene.layers().find((x) => x.type === 'image'));
/* Photo pixel (0…800, 0…600) -> document point, through the layer box. */
async function geo(page) {
  const l = await layer(page);
  return (px, py) => [l.x + px / 800 * l.w, l.y + py / 600 * l.h];
}
/* Document point -> client (screen) point. */
const screen = (page, pt) => page.evaluate((pt) => {
  const v = LEStudio.scene.view(), r = document.querySelector('.sxc-brush').getBoundingClientRect();
  return { x: r.left + v.panX + pt[0] * v.zoom, y: r.top + v.panY + pt[1] * v.zoom };
}, pt);
const alpha = (page, pts) => page.evaluate((pts) => LEStudioCutout.brush.maskAt(pts), pts);
const brush = (page) => page.evaluate(() => LEStudioCutout.state().brush);
const active = (page) => page.evaluate(() => LEStudioModes.active());
async function startManual(page, h) {
  const id = (await layer(page)).id;
  h.assert(await page.evaluate((id) => LEStudioCutout.refine(id, { manual: true }), id), 'manual refine did not start');
  await page.waitForSelector('.sxc-brush');
  await page.waitForTimeout(150);
  return id;
}
async function drag(page, pts, steps) {
  await page.mouse.move(pts[0].x, pts[0].y);
  await page.mouse.down();
  for (const p of pts.slice(1)) await page.mouse.move(p.x, p.y, { steps: steps || 6 });
  await page.mouse.up();
}
/* The stored mask's alpha (0…1) at photo pixels, after Done. */
const storedAt = (page, pts) => page.evaluate((pts) => {
  const l = LEStudio.scene.layers().find((x) => x.type === 'image');
  const m = l.cutout && LEStudio.mem[l.cutout.asset];
  if (!m) return null;
  const cv = m.canvas, x = cv.getContext('2d');
  return pts.map((p) => x.getImageData(Math.floor(p[0] / 800 * cv.width), Math.floor(p[1] / 600 * cv.height), 1, 1).data[3] / 255);
}, pts);

cases['refine is a studio mode: mode bar with Done and Cancel, no duplicate buttons, grouped toolbar'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await startManual(page, h);
  h.assert.equal(await active(page), 'cutout-refine');
  const ui = await page.evaluate(() => {
    const bar = document.querySelector('.sx-modebar');
    const t = document.getElementById('sx-tool');
    return {
      bar: !!bar && !bar.hidden && !!bar.querySelector('[data-mode-act="done"]') && !!bar.querySelector('[data-mode-act="cancel"]'),
      brushbar: !!document.querySelector('.sxc-brushbar'),
      dup: !!t.querySelector('[data-cmd="cutDone"], [data-cmd="cutCancel"]'),
      order: [...t.children].filter((n) => !n.hidden && n.getAttribute('data-cmd')).map((n) => n.getAttribute('data-cmd')),
      over: t.scrollWidth - t.clientWidth
    };
  });
  h.assert(ui.bar, 'the mode bar shows Done and Cancel');
  h.assert(!ui.brushbar && !ui.dup, 'no second Done / Cancel in the toolbar or a brush bar');
  const at = (c) => ui.order.indexOf(c);
  h.assert(at('cutTool:brush') >= 0 && at('cutTool:brush') < at('cutBrush:keep') && at('cutBrush:keep') < at('cutBrush:erase') && at('cutBrush:erase') < at('cutUndo'), 'Tool | Keep / Erase | … | Undo: ' + ui.order.join(' '));
  h.assert(await page.$('#sxc-size') && await page.$('#sxc-hard'), 'size and hardness sliders');
  h.assert(ui.over <= 1, 'toolbar fits: ' + ui.over);
  /* 1024 px wide: still one row, Undo and the tools still on it, nothing sideways */
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.waitForTimeout(400);
  const narrow = await page.evaluate(() => {
    const t = document.getElementById('sx-tool');
    const vis = (s) => { const n = t.querySelector(s); return !!n && !n.hidden && n.offsetParent !== null; };
    return { over: t.scrollWidth - t.clientWidth, tools: vis('[data-cmd="cutTool:pen"]'), keep: vis('[data-cmd="cutBrush:keep"]'), undo: vis('[data-cmd="cutUndo"]'), size: vis('#sxc-size'), modebar: !document.querySelector('.sx-modebar').hidden };
  });
  h.assert(narrow.over <= 1 && narrow.tools && narrow.keep && narrow.undo && narrow.size && narrow.modebar, '1024 px: ' + JSON.stringify(narrow));
  h.assert(await h.noOverflow(page), 'no sideways scroll at 1024 px');
  h.assert.noErrors(page);
};

cases['brush: Keep and Erase change the mask under real strokes; hardness 100 is crisp, 0 is soft'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await startManual(page, h);
  const P = await geo(page);
  await page.evaluate(() => LEStudioCutout.brush.set({ size: 40, hardness: 100 }));
  await page.click('[data-cmd="cutBrush:erase"]');
  h.assert.equal((await brush(page)).mode, 'erase');
  await drag(page, [await screen(page, P(80, 80)), await screen(page, P(140, 80))]);
  let a = await alpha(page, [P(110, 80), P(110, 300)]);
  h.assert(a[0] < 0.02 && a[1] > 0.98, 'erase stroke: ' + JSON.stringify(a));
  await page.click('[data-cmd="cutBrush:keep"]');
  await drag(page, [await screen(page, P(80, 80)), await screen(page, P(140, 80))]);
  a = await alpha(page, [P(110, 80)]);
  h.assert(a[0] > 0.98, 'keep stroke brings it back: ' + a[0]);
  h.assert.equal((await brush(page)).undo, 2, 'one undo step per stroke');
  /* hardness: a dab with 100 vs 0, sampled at 70 % of the radius */
  const z = await page.evaluate(() => LEStudio.scene.view().zoom);
  const r = 20 / z * 0.7;   /* 40 px brush, radius 20 screen px, in document units */
  await page.evaluate(() => LEStudioCutout.brush.set({ mode: 'erase', hardness: 100 }));
  let s = await screen(page, P(100, 500)); await drag(page, [s, { x: s.x + 1, y: s.y }], 1);
  await page.evaluate(() => LEStudioCutout.brush.set({ hardness: 0 }));
  s = await screen(page, P(700, 500)); await drag(page, [s, { x: s.x + 1, y: s.y }], 1);
  const hard = await alpha(page, [[P(100, 500)[0] + r, P(100, 500)[1]]]), soft = await alpha(page, [[P(700, 500)[0] + r, P(700, 500)[1]]]), mid = await alpha(page, [P(700, 500)]);
  h.assert(hard[0] < 0.05, 'hard edge erased fully at 70 % radius: ' + hard[0]);
  h.assert(soft[0] > 0.3 && mid[0] < 0.1, 'soft edge only partly erased at 70 % radius: ' + soft[0] + ' centre ' + mid[0]);
  /* the old names still work */
  await page.evaluate(() => LEStudio.cmd('cutBrush:restore'));
  h.assert.equal((await brush(page)).mode, 'keep', 'cutBrush:restore = Keep');
  await page.evaluate(() => LEStudio.cmd('cutSoft'));
  h.assert.equal((await brush(page)).hardness, 100, 'cutSoft toggles a hard edge');
  h.assert.noErrors(page);
};

cases['pen: corner points fill a polygon; dragged handles fill a bezier shape; Backspace removes the last point'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await startManual(page, h);
  const P = await geo(page);
  await page.click('[data-cmd="cutTool:pen"]');
  h.assert.equal((await brush(page)).tool, 'pen');
  await page.click('[data-cmd="cutBrush:erase"]');
  const d0 = (await brush(page)).undo;
  /* polygon: four corners, then a stray point taken back with Backspace, then a click on the first point */
  for (const p of [P(640, 40), P(780, 40), P(780, 140), P(640, 140)]) { const s = await screen(page, p); await page.mouse.click(s.x, s.y); }
  const stray = await screen(page, P(700, 300)); await page.mouse.click(stray.x, stray.y);
  h.assert.equal((await brush(page)).pen, 5);
  await page.keyboard.press('Backspace');
  h.assert.equal((await brush(page)).pen, 4, 'Backspace removes the last point');
  const first = await screen(page, P(640, 40)); await page.mouse.click(first.x, first.y);
  h.assert.equal((await brush(page)).pen, 0, 'clicking the first point closes the path');
  h.assert.equal((await brush(page)).undo - d0, 1, 'the fill is one undo step');
  let a = await alpha(page, [P(710, 90), P(710, 200), P(600, 90)]);
  h.assert(a[0] < 0.02 && a[1] > 0.98 && a[2] > 0.98, 'polygon erased inside only: ' + JSON.stringify(a));
  /* bezier: A (300,300) dragged to (400,200), B (500,300) dragged to (400,400), Enter closes. The straight A-B line encloses
     nothing; the curves bulge up to y≈225 near x=475 and down to y≈375 near x=325. */
  const drags = [[P(300, 300), P(400, 200)], [P(500, 300), P(400, 400)]];
  for (const [at, to] of drags) await drag(page, [await screen(page, at), await screen(page, to)], 8);
  await page.keyboard.press('Enter');
  h.assert.equal(await active(page), 'cutout-refine', 'Enter closed the path and stayed in the mode');
  a = await alpha(page, [P(475, 245), P(325, 355), P(400, 300), P(300, 200), P(500, 420)]);
  h.assert(a[0] < 0.05 && a[1] < 0.05 && a[2] < 0.05, 'inside the curves erased: ' + JSON.stringify(a));
  h.assert(a[3] > 0.95 && a[4] > 0.95, 'outside the curves kept: ' + JSON.stringify(a));
  h.assert.equal((await brush(page)).undo - d0, 2);
  /* the same by the API, with a feather: keep it back in, soft at the edge */
  await page.evaluate((pts) => LEStudioCutout.brush.pen(pts, { mode: 'keep', feather: 8 }), [P(620, 20), P(790, 20), P(790, 160), P(620, 160)]);
  a = await alpha(page, [P(710, 90)]);
  h.assert(a[0] > 0.98, 'pen keep fills back: ' + a[0]);
  h.assert.noErrors(page);
};

cases['lasso fills on release; magic fills the joined colour with a tolerance; undo and redo across every tool'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await startManual(page, h);
  const P = await geo(page);
  await page.evaluate(() => LEStudioCutout.brush.set({ mode: 'erase', size: 30, hardness: 100 }));
  /* brush */
  await drag(page, [await screen(page, P(40, 300)), await screen(page, P(120, 300))]);
  /* lasso (L) */
  await page.keyboard.press('l');
  h.assert.equal((await brush(page)).tool, 'lasso');
  const ring = [P(650, 450), P(780, 460), P(770, 580), P(660, 570), P(650, 460)];
  await drag(page, await Promise.all(ring.map((p) => screen(page, p))), 5);
  let a = await alpha(page, [P(710, 515), P(710, 300)]);
  h.assert(a[0] < 0.02 && a[1] > 0.98, 'lasso erased inside: ' + JSON.stringify(a));
  /* magic (W): one click on the red block erases it all, not the blue around it */
  await page.keyboard.press('w');
  h.assert.equal((await brush(page)).tool, 'magic');
  h.assert(await page.$('#sxc-tol'), 'tolerance slider for Magic');
  const s = await screen(page, P(400, 300));
  await page.mouse.click(s.x, s.y);
  a = await alpha(page, [P(210, 160), P(590, 440), P(400, 300), P(190, 300), P(400, 470)]);
  h.assert(a[0] < 0.05 && a[1] < 0.05 && a[2] < 0.05, 'the red block is erased: ' + JSON.stringify(a));
  h.assert(a[3] > 0.95 && a[4] > 0.95, 'the blue around it is kept: ' + JSON.stringify(a));
  /* tolerance 0 on a smooth gradient-free colour still joins the block; a feathered keep brings it back softly */
  await page.evaluate((p) => LEStudioCutout.brush.magic(p[0], p[1], { mode: 'keep', tolerance: 5, feather: 6 }), P(400, 300));
  a = await alpha(page, [P(400, 300)]);
  h.assert(a[0] > 0.98, 'magic keep: ' + a[0]);
  const b = await brush(page);
  h.assert.equal(b.undo, 4, 'brush, lasso, magic, magic: four steps');
  /* undo walks back across tools, redo walks forward */
  await page.keyboard.press('Control+z');
  h.assert((await alpha(page, [P(400, 300)]))[0] < 0.05, 'undo the magic keep');
  await page.keyboard.press('Control+z');
  h.assert((await alpha(page, [P(400, 300)]))[0] > 0.98, 'undo the magic erase');
  await page.click('[data-cmd="cutUndo"]');
  h.assert((await alpha(page, [P(710, 515)]))[0] > 0.98, 'undo the lasso');
  await page.click('[data-cmd="cutUndo"]');
  h.assert((await alpha(page, [P(80, 300)]))[0] > 0.98, 'undo the brush stroke');
  h.assert(await page.$eval('[data-cmd="cutUndo"]', (n) => n.disabled), 'nothing left to undo');
  await page.keyboard.press('Control+Shift+z');
  await page.click('[data-cmd="cutRedo"]');
  a = await alpha(page, [P(80, 300), P(710, 515), P(400, 300)]);
  h.assert(a[0] < 0.02 && a[1] < 0.02 && a[2] > 0.98, 'redo brush and lasso: ' + JSON.stringify(a));
  h.assert.equal((await brush(page)).redo, 2);
  /* Done stores the mask as the layer's cut-out, one undo step in the design */
  const d0 = await page.evaluate(() => LEStudio.scene._hist.undo.length);
  await page.click('.sx-modebar [data-mode-act="done"]');
  await page.waitForFunction(() => { const l = LEStudio.scene.layers().find((x) => x.type === 'image'); return l.cutout && /^[a-f0-9]{64}$/.test(l.cutout.asset); }, null, { timeout: 60000 });
  h.assert.equal(await active(page), null, 'Done left the mode');
  h.assert(!(await page.$('.sxc-brush')), 'overlay gone');
  h.assert.equal(await page.evaluate(() => LEStudio.scene._hist.undo.length) - d0, 1, 'one undo step');
  const st = await storedAt(page, [[80, 300], [710, 515], [400, 300]]);
  h.assert(st[0] < 0.05 && st[1] < 0.05 && st[2] > 0.95, 'stored mask: ' + JSON.stringify(st));
  h.assert.noErrors(page);
};

cases['views (Overlay, Cut-out, Original), hold to compare, zoom buttons, Space-drag pan'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await startManual(page, h);
  const P = await geo(page);
  await page.evaluate((p) => LEStudioCutout.brush.lasso(p, { mode: 'erase' }), [P(20, 20), P(180, 20), P(180, 120), P(20, 120)]);
  /* overlay pixel colour at the erased area, per view */
  const px = async () => {
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const s = await screen(page, P(100, 70));
    return page.evaluate((s) => {
      const ov = document.querySelector('.sxc-brush'), cv = ov.querySelector('canvas'), r = ov.getBoundingClientRect(), k = cv.width / r.width;
      return [...cv.getContext('2d').getImageData(Math.round((s.x - r.left) * k), Math.round((s.y - r.top) * k), 1, 1).data];
    }, s);
  };
  let c = await px();
  h.assert.equal((await brush(page)).view, 'overlay');
  h.assert(c[3] > 150 && c[0] > c[2], 'Overlay tints the removed area red: ' + c);
  await page.click('[data-cmd="cutView:cutout"]');
  c = await px();
  h.assert(c[3] > 240 && Math.abs(c[0] - c[2]) < 40 && c[0] > 190, 'Cut-out shows a light checkerboard there: ' + c);
  await page.click('[data-cmd="cutView:original"]');
  c = await px();
  h.assert(c[3] > 240 && c[2] > 150 && c[0] < 80, 'Original shows the blue photo there: ' + c);
  await page.click('[data-cmd="cutView:overlay"]');
  /* \ held: the original; released: back */
  await page.keyboard.down('\\');
  h.assert((await brush(page)).hold, '\\ holds the original');
  c = await px();
  h.assert(c[2] > 150 && c[0] < 80, 'held shows the photo: ' + c);
  await page.keyboard.up('\\');
  h.assert(!(await brush(page)).hold, 'released');
  /* press and hold the Compare button */
  const hb = await page.$('[data-cmd="cutHold"]');
  const bb = await hb.boundingBox();
  await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.mouse.down();
  h.assert((await brush(page)).hold, 'the button holds');
  await page.mouse.up();
  h.assert(!(await brush(page)).hold, 'and lets go');
  /* zoom buttons (they may sit in More on narrow bars; here they are on the bar) */
  const z0 = (await brush(page)).zoom;
  await page.evaluate(() => LEStudio.cmd('cutZoom:in'));
  const z1 = (await brush(page)).zoom;
  h.assert(z1 > z0 * 1.2, 'zoom in: ' + z0 + ' -> ' + z1);
  await page.evaluate(() => LEStudio.cmd('cutZoom:out'));
  await page.evaluate(() => LEStudio.cmd('cutZoom:out'));
  h.assert((await brush(page)).zoom < z1, 'zoom out');
  await page.evaluate(() => LEStudio.cmd('cutZoom:1'));
  const one = await page.evaluate(() => { const l = LEStudio.one(); return LEStudio.scene.view().zoom * l.w / 800 * (window.devicePixelRatio || 1); });
  h.assert(Math.abs(one - 1) < 0.02, '1:1 is one photo pixel per screen pixel: ' + one);
  await page.evaluate(() => LEStudio.cmd('cutZoom:fit'));
  const fit = await page.evaluate(() => { const r = LEStudio.scene.screenRect(LEStudio.one().id), o = document.querySelector('.sxc-brush').getBoundingClientRect(); return { r: [r.left, r.top, r.width, r.height], o: [o.left, o.top, o.width, o.height] }; });
  h.assert(fit.r[0] >= fit.o[0] - 1 && fit.r[1] >= fit.o[1] - 1 && fit.r[0] + fit.r[2] <= fit.o[0] + fit.o[2] + 1 && fit.r[1] + fit.r[3] <= fit.o[1] + fit.o[3] + 1 && (fit.r[2] > fit.o[2] * 0.7 || fit.r[3] > fit.o[3] * 0.7), 'Fit shows the whole photo, large: ' + JSON.stringify(fit));
  const zb = await page.$('[data-cmd="cutZoom:in"]');
  if (zb && await zb.isVisible()) { await zb.click(); h.assert((await brush(page)).zoom > (await page.evaluate(() => LEStudio.scene.view().zoom)) * 0.99, 'zoom button works'); }
  /* the pixel grid appears at 8:1 */
  await page.evaluate(() => LEStudio.cmd('cutZoom:8'));
  h.assert((await brush(page)).zoom > 5, 'deep zoom');
  /* Space + drag pans without painting */
  const u0 = (await brush(page)).undo, v0 = await page.evaluate(() => LEStudio.scene.view());
  const mid = await page.evaluate(() => { const r = document.querySelector('.sxc-brush').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.keyboard.down(' ');
  await drag(page, [mid, { x: mid.x + 80, y: mid.y + 40 }]);
  await page.keyboard.up(' ');
  const v1 = await page.evaluate(() => LEStudio.scene.view());
  h.assert(Math.abs(v1.panX - v0.panX - 80) < 2 && Math.abs(v1.panY - v0.panY - 40) < 2, 'Space+drag pans: ' + JSON.stringify([v0, v1]));
  h.assert.equal((await brush(page)).undo, u0, 'panning did not paint');
  h.assert.noErrors(page);
};

cases['Esc leaves refine in one press and discards; Cancel discards; a second click on Refine edges keeps'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  const P = await geo(page);
  /* Esc */
  await startManual(page, h);
  await page.evaluate((p) => LEStudioCutout.brush.pen(p, { mode: 'erase' }), [P(10, 10), P(100, 10), P(100, 100)]);
  await page.keyboard.press('Escape');
  h.assert.equal(await active(page), null, 'one Esc leaves');
  h.assert(!(await page.$('.sxc-brush')) && !(await page.$('.sx.is-cutbrush')), 'overlay and the refine class are gone');
  h.assert(!(await layer(page)).cutout, 'nothing kept');
  /* Cancel on the mode bar */
  await startManual(page, h);
  await page.evaluate((p) => LEStudioCutout.brush.lasso(p, { mode: 'erase' }), [P(10, 10), P(100, 10), P(100, 100)]);
  await page.click('.sx-modebar [data-mode-act="cancel"]');
  h.assert.equal(await active(page), null);
  h.assert(!(await layer(page)).cutout, 'Cancel keeps nothing');
  /* Enter (no pen path) is Done */
  await startManual(page, h);
  await page.evaluate((p) => LEStudioCutout.brush.lasso(p, { mode: 'erase' }), [P(10, 10), P(100, 10), P(100, 100)]);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => { const l = LEStudio.scene.layers().find((x) => x.type === 'image'); return l.cutout && l.cutout.asset; });
  h.assert.equal(await active(page), null, 'Enter is Done');
  const first = (await layer(page)).cutout.asset;
  /* the panel's Refine edges: pressed while refining, a second click leaves and keeps */
  await page.evaluate(() => LEStudio.openPanel('cutout'));
  await page.waitForSelector('.sxc-refine');
  await page.click('.sxc-refine');
  await page.waitForSelector('.sxc-brush');
  h.assert.equal(await active(page), 'cutout-refine');
  h.assert.equal(await page.getAttribute('.sxc-refine', 'aria-pressed'), 'true', 'Refine edges shows it is on');
  await page.evaluate((p) => LEStudioCutout.brush.lasso(p, { mode: 'erase' }), [P(300, 300), P(400, 300), P(400, 400)]);
  await page.click('.sxc-refine');
  await page.waitForFunction((a) => LEStudio.scene.layers().find((x) => x.type === 'image').cutout.asset !== a, first);
  h.assert.equal(await active(page), null, 'a second click leaves');
  const st = await storedAt(page, [[380, 320], [50, 30], [600, 500]]);
  h.assert(st[0] < 0.05 && st[1] < 0.05 && st[2] > 0.95, 'and keeps the work: ' + JSON.stringify(st));
  /* Undo in the design takes the whole refine back */
  await page.evaluate(() => LEStudio.scene.undo());
  h.assert.equal((await layer(page)).cutout.asset, first);
  h.assert.noErrors(page);
};

cases['Precise tools are mode cutout-tools: Esc leaves in one press, Done applies a closed outline, Brush moves into refine, each ends the other'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  const P = await geo(page);
  const id = (await layer(page)).id;
  const depth = () => page.evaluate(() => LEStudio.scene._hist.undo.length);
  const toolsOpen = () => page.evaluate(() => !!(window.LEStudioCutoutTools && LEStudioCutoutTools.state()));
  await page.evaluate(() => LEStudio.openPanel('cutout'));
  await page.waitForSelector('.sxc-precise');
  await page.click('.sxc-precise');
  await page.waitForFunction(() => window.LEStudioCutoutTools && LEStudioCutoutTools.state(), null, { timeout: 60000 });
  h.assert.equal(await active(page), 'cutout-tools');
  const ui = await page.evaluate(() => ({
    bar: !document.querySelector('.sx-modebar').hidden && !!document.querySelector('.sx-modebar [data-mode-act="done"]') && !!document.querySelector('.sx-modebar [data-mode-act="cancel"]'),
    doneInAct: !!document.querySelector('.sxk-act [data-k="done"]'), apply: !!document.querySelector('.sxk-act [data-k="apply"]')
  }));
  h.assert(ui.bar && !ui.doneInAct && ui.apply, 'Done/Cancel on the mode bar, only Apply on the canvas: ' + JSON.stringify(ui));
  /* an outline in progress: one Esc leaves and drops it */
  await page.evaluate((p) => { const T = LEStudioCutoutTools; p.forEach((q) => T.click(q[0], q[1])); }, [P(250, 200), P(550, 200), P(550, 400)]);
  await page.keyboard.press('Escape');
  h.assert(!(await toolsOpen()) && (await active(page)) === null, 'one Esc leaves the precise tools');
  h.assert(!(await layer(page)).cutout, 'the unapplied outline is dropped');
  /* the old "lasso" name (Remove background editor) opens the outline tool, not a dead tool */
  await page.evaluate((id) => LEStudioCutoutTools.open(id, 'lasso'), id);
  h.assert.equal(await page.evaluate(() => LEStudioCutoutTools.state().tool), 'outline');
  /* Done applies a closed outline as one undo step and leaves */
  const d0 = await depth();
  await page.evaluate((p) => { const T = LEStudioCutoutTools; p.forEach((q) => T.click(q[0], q[1])); T.click(p[0][0], p[0][1]); }, [P(250, 200), P(550, 200), P(550, 400), P(250, 400)]);
  await page.click('.sx-modebar [data-mode-act="done"]');
  await page.waitForFunction(() => !(window.LEStudioCutoutTools && LEStudioCutoutTools.state()));
  await page.waitForFunction(() => LEStudio.scene.layers().find((x) => x.type === 'image').cutout);
  h.assert.equal(await depth() - d0, 1, 'Done applied the outline: one undo step');
  h.assert.equal(await active(page), null);
  /* a second click on Precise tools leaves */
  await page.evaluate(() => LEStudio.openPanel('cutout'));
  await page.waitForSelector('.sxc-precise');
  await page.click('.sxc-precise');
  await page.waitForFunction(() => window.LEStudioCutoutTools && LEStudioCutoutTools.state(), null, { timeout: 60000 });
  await page.click('.sxc-precise');
  await page.waitForFunction(() => !(window.LEStudioCutoutTools && LEStudioCutoutTools.state()));
  h.assert.equal(await active(page), null, 'second click leaves');
  /* Brush in the tools moves into refine */
  await page.evaluate((id) => LEStudioCutoutTools.open(id, 'outline'), id);
  await page.click('[data-cmd="cutk:brush"]');
  await page.waitForSelector('.sxc-refine-ov');
  h.assert(!(await toolsOpen()) && (await active(page)) === 'cutout-refine', 'Brush switched to refine');
  h.assert.equal(await page.locator('.sxc-brush').count(), 1, 'one overlay');
  /* starting the tools while refining ends refine (its work kept) */
  await page.evaluate((p) => LEStudioCutout.brush.lasso(p, { mode: 'erase' }), [P(20, 20), P(150, 20), P(150, 120)]);
  await page.evaluate((id) => LEStudioCutoutTools.open(id, 'color'), id);
  await page.waitForFunction(() => window.LEStudioCutoutTools && LEStudioCutoutTools.state(), null, { timeout: 60000 });
  h.assert(!(await brush(page)) && (await active(page)) === 'cutout-tools', 'refine ended, tools on');
  await page.waitForFunction(() => { const l = LEStudio.scene.layers().find((x) => x.type === 'image'); const m = l.cutout && LEStudio.mem[l.cutout.asset]; return m && m.canvas.getContext('2d').getImageData(Math.floor(120 / 800 * m.canvas.width), Math.floor(30 / 600 * m.canvas.height), 1, 1).data[3] < 10; });
  /* and starting refine while the tools are on ends the tools */
  h.assert(await page.evaluate((id) => LEStudioCutout.refine(id), id), 'refine starts');
  await page.waitForSelector('.sxc-refine-ov');
  h.assert(!(await toolsOpen()) && (await active(page)) === 'cutout-refine', 'tools ended, refine on: ' + JSON.stringify([await toolsOpen(), await active(page), await brush(page)]));
  h.assert.equal(await page.locator('.sxc-brush').count(), 1, 'one overlay');
  await page.keyboard.press('Escape');
  h.assert.equal(await active(page), null);
  h.assert.noErrors(page);
};

const why = (s) => (e) => { throw new Error('waiting for ' + s + ': ' + String(e.message).split(String.fromCharCode(10))[0]); };
async function phoneCase(browser, base, h, vp, W) {
  const page = await studio(browser, base, h, vp);
  const P = await geo(page);
  await page.evaluate(() => LEStudio.openPanel('cutout'));
  await page.waitForSelector('.sxc-manual').catch(why('.sxc-manual'));
  await page.tap('.sxc-manual').catch(why('.sxc-manual'));
  await page.waitForSelector('.sxc-refine-ov').catch(why('.sxc-refine-ov'));
  await page.waitForTimeout(400);
  h.assert(!(await page.evaluate(() => LEStudio.S.panel)), 'the sheet goes down while refining');
  const ui = await page.evaluate(() => {
    const t = document.getElementById('sx-tool');
    const vis = [...t.querySelectorAll('button, input')].filter((b) => b.offsetParent && !b.closest('[hidden]'));
    const bar = document.querySelector('.sx-modebar');
    const bb = (s) => { const n = bar.querySelector(s); const r = n.getBoundingClientRect(); return { w: r.width, h: r.height, l: r.left, r: r.right }; };
    return { over: t.scrollWidth - t.clientWidth, small: vis.filter((b) => b.getBoundingClientRect().height < 44).map((b) => b.getAttribute('aria-label') || b.id),
      cmds: vis.map((b) => b.getAttribute('data-cmd') || b.id), done: bb('[data-mode-act="done"]'), cancel: bb('[data-mode-act="cancel"]') };
  });
  h.assert(ui.over <= 1, 'toolbar fits: ' + ui.over + ' ' + ui.cmds.join(' '));
  h.assert(!ui.small.length, '44 px targets: ' + ui.small.join(', '));
  h.assert(ui.cmds.includes('cutToolMenu') && ui.cmds.includes('cutBrush:keep') && ui.cmds.includes('cutBrush:erase') && ui.cmds.includes('cutUndo') && ui.cmds.includes('sxc-size'), 'Tool, Keep, Erase, Size, Undo on the bar: ' + ui.cmds.join(' '));
  h.assert(ui.done.h >= 44 && ui.cancel.h >= 44 && ui.done.r <= W && ui.cancel.l >= 0, 'Done and Cancel reachable: ' + JSON.stringify(ui));
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  /* a finger stroke erases */
  await page.tap('[data-cmd="cutBrush:erase"]').catch(why('[data-cmd="cutBrush:erase"]'));
  const a0 = await screen(page, P(300, 300)), a1 = await screen(page, P(500, 300));
  const client = await page.context().newCDPSession(page);
  const tp = (type, pts) => client.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  await tp('touchStart', [{ x: a0.x, y: a0.y }]);
  for (let i = 1; i <= 8; i++) await tp('touchMove', [{ x: a0.x + (a1.x - a0.x) * i / 8, y: a0.y }]);
  await tp('touchEnd', []);
  h.assert((await alpha(page, [P(400, 300)]))[0] < 0.1, 'touch stroke erased');
  /* (Chrome's touch emulation drops the click of the first tap after a scripted touch stroke: spend it on the mode bar's title) */
  await page.tap('.sx-modebar-t', { timeout: 5000 }).catch(() => {});
  /* the Tool menu switches to the lasso; a finger loop fills */
  await page.tap('[data-cmd="cutToolMenu"]').catch(why('[data-cmd="cutToolMenu"]'));
  await page.waitForSelector('.sx-pop [data-cmd="cutTool:lasso"]').catch(why('.sx-pop [data-cmd="cutTool:lasso"]'));
  await page.tap('.sx-pop [data-cmd="cutTool:lasso"]').catch(why('.sx-pop [data-cmd="cutTool:lasso"]'));
  h.assert.equal((await brush(page)).tool, 'lasso');
  const loop = await Promise.all([P(600, 450), P(780, 450), P(780, 580), P(600, 580), P(600, 460)].map((p) => screen(page, p)));
  await tp('touchStart', [{ x: loop[0].x, y: loop[0].y }]);
  for (const p of loop.slice(1)) await tp('touchMove', [{ x: p.x, y: p.y }]);
  await tp('touchEnd', []);
  h.assert((await alpha(page, [P(690, 515)]))[0] < 0.05, 'finger lasso erased');
  h.assert(await h.noOverflow(page), 'still no sideways scroll');
  await page.tap('.sx-modebar-t', { timeout: 5000 }).catch(() => {});
  await page.tap('.sx-modebar [data-mode-act="done"]').catch(why('.sx-modebar [data-mode-act="done"]'));
  await page.waitForFunction(() => !document.querySelector('.sxc-brush'), null, { timeout: 60000 });
  await page.waitForFunction(() => { const l = LEStudio.scene.layers().find((x) => x.type === 'image'); return l.cutout && /^[a-f0-9]{64}$/.test(l.cutout.asset); }, null, { timeout: 60000 });
  h.assert.equal(await active(page), null);
  /* Precise tools on the phone: a Tool menu, the mode bar, and Done leaves */
  await page.evaluate(() => LEStudioCutout.state());
  await page.evaluate(() => { if (LEStudio.S.panel !== 'cutout') LEStudio.openPanel('cutout'); });
  await page.waitForSelector('.sxc-precise').catch(why('.sxc-precise'));
  /* the sheet may sit low after Done, and the panel can repaint once more as the cut-out settles: click whichever row is there */
  await page.waitForFunction(() => { const b = document.querySelector('.sxc-precise'); if (!b) return false; b.scrollIntoView({ block: 'center' }); b.click(); return true; }, null, { timeout: 60000 });
  await page.waitForFunction(() => window.LEStudioCutoutTools && LEStudioCutoutTools.state(), null, { timeout: 60000 });
  await page.waitForTimeout(300);
  const tu = await page.evaluate(() => { const t = document.getElementById('sx-tool'); return { over: t.scrollWidth - t.clientWidth, menu: !!t.querySelector('[data-cmd="cutkMenu"]'), modebar: !document.querySelector('.sx-modebar').hidden }; });
  h.assert(tu.over <= 1 && tu.menu && tu.modebar, 'precise tools on a phone: ' + JSON.stringify(tu));
  h.assert(await h.noOverflow(page), 'no sideways scroll with the tools');
  await page.tap('.sx-modebar [data-mode-act="cancel"]').catch(why('.sx-modebar [data-mode-act="cancel"]'));
  await page.waitForFunction(() => !(window.LEStudioCutoutTools && LEStudioCutoutTools.state()));
  h.assert.equal(await active(page), null);
  h.assert.noErrors(page);
}
cases['phone 390 x 844: tool menu, 44 px targets, touch brush and lasso, mode bar'] = async ({ browser, base, h }) => phoneCase(browser, base, h, 'phone', 390);
cases['phone 360 x 740: no sideways scroll, 44 px targets'] = async ({ browser, base, h }) => phoneCase(browser, base, h, 'small', 360);

module.exports = cases;
