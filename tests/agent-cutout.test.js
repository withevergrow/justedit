'use strict';
/* Precise manual cut-out (assets/js/le-cutout-kit.js): image.crop, cutout.shape / brush / points / color / refine and the
   cutout.preview query through agent mode, the same operations on design files (LE.link), and the people's Precise
   tools. Each batch is one undo step. LE_CUTOUT_SHOTS=<folder> writes the previews and screenshots there. */
const fs = require('fs');
const path = require('path');
const cases = {};
const SHOTS = process.env.LE_CUTOUT_SHOTS;
function shot(name, dataUrl) { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); fs.writeFileSync(path.join(SHOTS, name), Buffer.from(String(dataUrl).split(',')[1], 'base64')); }

async function session(browser, base, h, vp) {
  const page = await h.open(browser, base, '/studio/', vp || 'desktop');
  await h.need(page, ['agentui']);
  await page.waitForFunction(() => window.LEAgent && window.LEStudio && LEAgent._internal.A.ready);
  const p = page.evaluate(() => LEAgent.begin({ name: 'Test agent', task: 'Cutting out' }));
  await page.click('.sxa-ask [data-yes]');
  const r = await p;
  h.assert(r.ok, 'begin failed: ' + JSON.stringify(r));
  await page.evaluate(() => LEAgent._person.setSpeed('instant'));
  return page;
}
const depth = (page) => page.evaluate(() => LEStudio.scene._hist.undo.length);
const apply = (page, ops) => page.evaluate((ops) => LEAgent.apply(ops), ops);
/* A photo of a person that is in every checkout (assets/photos/collage), as a data: URI. */
async function stockPerson(page) {
  return page.evaluate(async () => {
    const b = await (await fetch('/assets/photos/collage/people-01.jpg')).blob();
    return new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(b); });
  });
}
/* A synthetic photo: a soft-edged subject (disc + fine "hair" strands) on a green backdrop, and its true alpha. */
function synth(page) {
  return page.evaluate(() => {
    const W = 800, H = 600, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const x = cv.getContext('2d'), img = x.createImageData(W, H), d = img.data, gt = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) {
      const dx = i - 400, dy = y - 330, r = Math.hypot(dx, dy);
      let a = Math.max(0, Math.min(1, 160.5 - r));
      /* strands: thin partial-alpha lines above the head */
      for (let k = 0; k < 9; k++) { const sx = 330 + k * 17 + Math.sin(y / 20 + k) * 6; if (y > 90 && y < 200) a = Math.max(a, 0.85 * Math.max(0, 1 - Math.abs(i - sx) / 1.6)); }
      gt[y * W + i] = a;
      const F = [120, 70, 40], B = [40 + i * 0.05, 190, 70 + y * 0.05], j = (y * W + i) * 4;
      for (let c = 0; c < 3; c++) d[j + c] = Math.round(a * F[c] + (1 - a) * B[c]);
      d[j + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    window.__gt = gt;
    return cv.toDataURL('image/png');
  });
}
/* Mask alpha at photo-normalised points, plus the mask size. */
const maskAt = (page, id, pts) => page.evaluate(([id, pts]) => {
  const l = LEStudio.L(id); const m = l.cutout && (LEStudio.S.mem || LEStudio.mem)[l.cutout.asset];
  if (!m) return null;
  const cv = m.canvas, x = cv.getContext('2d', { willReadFrequently: true });
  return { w: cv.width, h: cv.height, a: pts.map((p) => x.getImageData(Math.min(cv.width - 1, Math.floor(p[0] * cv.width)), Math.min(cv.height - 1, Math.floor(p[1] * cv.height)), 1, 1).data[3] / 255) };
}, [id, pts]);

cases['cutout.shape cuts a person out in one undo step at the photo\'s full resolution, and errors name the field'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h);
  const src = await stockPerson(page);
  let r = await apply(page, [{ op: 'add', layer: { id: 'hero', type: 'image', src, x: 0, y: 0, w: 1080, h: 1080, fit: 'cover' } }]);
  h.assert(r.ok, JSON.stringify(r).slice(0, 400));
  const d0 = await depth(page);
  r = await apply(page, [{ op: 'cutout.shape', id: 'hero', units: 'photo', points: [[0.3, 0.1], [0.7, 0.1], [0.8, 1], [0.2, 1]], feather: 2 }]);
  h.assert(r.ok, JSON.stringify(r).slice(0, 600));
  h.assert.equal(await depth(page) - d0, 1, 'one undo step');
  const photo = await page.evaluate(() => { const l = LEStudio.L('hero'); const c = (LEStudio.S.mem || LEStudio.mem)[l.src].canvas; return { w: c.width, h: c.height }; });
  const m = await maskAt(page, 'hero', [[0.5, 0.5], [0.05, 0.5]]);
  h.assert(m.w === Math.min(photo.w, 4096) && m.a[0] > 0.99 && m.a[1] < 0.01, 'full-res mask, inside kept, outside gone: ' + JSON.stringify([m, photo]));
  r = await apply(page, [{ op: 'cutout.shape', id: 'hero', units: 'photo', path: 'M 0.45 0.4 L 0.55 0.4 L 0.55 0.5 L 0.45 0.5 Z', combine: 'subtract' }]);
  h.assert(r.ok && (await maskAt(page, 'hero', [[0.5, 0.45]])).a[0] < 0.01, 'subtract with an SVG path');
  r = await apply(page, [{ op: 'cutout.shape', id: 'hero', units: 'photo', points: [[0, 0], [0.5, 0], [0.5, 1], [0, 1]], combine: 'intersect' }]);
  const mi = await maskAt(page, 'hero', [[0.4, 0.6], [0.6, 0.6]]);
  h.assert(r.ok && mi.a[0] > 0.99 && mi.a[1] < 0.01, 'intersect keeps only the cut-out inside the outline: ' + JSON.stringify(mi.a));
  await page.evaluate(() => LEAgent.undo());
  r = await apply(page, [{ op: 'cutout.shape', id: 'hero', points: [[1, 2]] }, { op: 'cutout.shape', id: 'hero', points: [[0, 0], [1, 0], [1, 1]], combine: 'merge' }, { op: 'cutout.shape', id: 'nope', points: [[0, 0], [1, 0], [1, 1]] }]);
  h.assert(!r.ok && r.applied === 0, 'refused');
  const paths = r.errors.map((e) => e.path);
  h.assert(paths.indexOf('/ops/0/points') >= 0 && paths.indexOf('/ops/1/combine') >= 0 && paths.indexOf('/ops/2/id') >= 0, 'each error names its field: ' + JSON.stringify(r.errors));
  h.assert(/at least 3 points/.test(r.errors[0].message), r.errors[0].message);
  const u = await page.evaluate(() => LEAgent.undo());
  h.assert(u.ok !== false, 'undo: ' + JSON.stringify(u).slice(0, 200));
  h.assert((await maskAt(page, 'hero', [[0.5, 0.45]])).a[0] > 0.99, 'undo brings the hole back');
  h.assert.noErrors(page);
};

cases['cutout.brush keeps and erases on top of the mask; preview shows the edge at native resolution'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h);
  const src = await stockPerson(page);
  await apply(page, [{ op: 'add', layer: { id: 'hero', type: 'image', src, x: 0, y: 0, w: 1080, h: 1080, fit: 'cover' } }]);
  await apply(page, [{ op: 'cutout.shape', id: 'hero', units: 'photo', points: [[0.3, 0.1], [0.7, 0.1], [0.8, 1], [0.2, 1]] }]);
  const d0 = await depth(page);
  let r = await apply(page, [{ op: 'cutout.brush', id: 'hero', units: 'photo', strokes: [{ mode: 'erase', size: 0.04, hard: true, points: [[0.5, 0.3], [0.55, 0.3]] }, { mode: 'keep', size: 0.04, points: [[0.1, 0.5]] }] }]);
  h.assert(r.ok, JSON.stringify(r).slice(0, 500));
  h.assert.equal(await depth(page) - d0, 1, 'one undo step for two strokes');
  const m = await maskAt(page, 'hero', [[0.52, 0.3], [0.1, 0.5], [0.5, 0.6]]);
  h.assert(m.a[0] < 0.05 && m.a[1] > 0.9 && m.a[2] > 0.99, 'erased, kept, untouched: ' + JSON.stringify(m.a));
  r = await apply(page, [{ op: 'cutout.brush', id: 'hero', strokes: [{ mode: 'paint', points: [[1, 1]] }] }]);
  h.assert(!r.ok && r.errors.some((e) => e.path === '/ops/0/strokes/0/mode') && r.errors.some((e) => /size/.test(e.message) || e.path === '/ops/0/strokes/0/mode'), JSON.stringify(r.errors));
  const p = await page.evaluate(() => LEAgent.cutoutPreview({ id: 'hero', units: 'photo', region: { x: 0.25, y: 0.25, w: 0.1, h: 0.1 } }));
  h.assert(p.ok && /^data:image\/png/.test(p.image) && p.native && p.edgePixels > 0, 'preview: ' + JSON.stringify(Object.assign({}, p, { image: undefined })));
  shot('brush-preview.png', p.image);
  const z = await page.evaluate(() => LEAgent.command({ op: 'cutout.preview', id: 'hero', units: 'photo', region: { x: 0.49, y: 0.28, w: 0.04, h: 0.04 }, zoom: 4, show: 'checker' }));
  h.assert(z.ok && z.scale === 4, 'zoomed pixel view through command(): ' + JSON.stringify(Object.assign({}, z, { image: undefined })));
  shot('brush-zoom4.png', z.image);
  const bad = await page.evaluate(() => LEAgent.cutoutPreview({ id: 'hero', show: 'xray' }));
  h.assert(!bad.ok && /show/.test(bad.message), JSON.stringify(bad));
  h.assert.noErrors(page);
};

cases['cutout.color removes a green backdrop; cutout.points keeps the clicked part; cutout.refine mattes the edges (measured)'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h);
  const src = await synth(page);
  await apply(page, [{ op: 'add', layer: { id: 's', type: 'image', src, x: 0, y: 0, w: 800, h: 600 } }]);
  let r = await apply(page, [{ op: 'cutout.color', id: 's', at: [20, 20], tolerance: 14 }]);
  h.assert(r.ok && r.results[0].removed > 0.6, JSON.stringify(r).slice(0, 500));
  let m = await maskAt(page, 's', [[0.02, 0.02], [0.5, 0.55], [0.98, 0.98]]);
  h.assert(m.a[0] < 0.05 && m.a[1] > 0.95 && m.a[2] < 0.05, 'backdrop gone, subject kept: ' + JSON.stringify(m.a));
  /* points: add a stray blob, then keep only the subject */
  await apply(page, [{ op: 'cutout.shape', id: 's', points: [[700, 40], [780, 40], [780, 100], [700, 100]], combine: 'add' }]);
  r = await apply(page, [{ op: 'cutout.points', id: 's', positive: [[400, 330]], negative: [[740, 70]] }]);
  h.assert(r.ok && r.results[0].partsKept === 1, JSON.stringify(r).slice(0, 500));
  m = await maskAt(page, 's', [[740 / 800, 70 / 600], [0.5, 0.55]]);
  h.assert(m.a[0] < 0.05 && m.a[1] > 0.95, 'stray part dropped: ' + JSON.stringify(m.a));
  /* edge quality: a model-like mask (320 px, upscaled, hardened) vs the true alpha, before and after refine */
  const score = await page.evaluate(async () => {
    const gt = window.__gt, W = 800, H = 600, s = 320;
    const small = new Float32Array(s * s);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) small[y * s + x] = gt[Math.floor((y + 0.5) * H / s) * W + Math.floor((x + 0.5) * W / s)];
    const up = LE.cutoutKit.resample(small, s, s, W, H);
    for (let i = 0; i < up.length; i++) { let q = (up[i] - 0.2) / 0.6; q = Math.max(0, Math.min(1, q)); up[i] = q * q * (3 - 2 * q); }
    const cv = LE.cutoutKit.planeCanvas(up, W, H);
    const id = await LEStudioCutout.storeMask(cv);
    LEStudio.patch('s', { cutout: { asset: id, enabled: true, model: 'test', feather: 0, refine: 'none', version: 1, outline: null } });
    function err(a) { let sad = 0, mse = 0, n = 0; for (let i = 0; i < gt.length; i++) { if (gt[i] > 0.001 && gt[i] < 0.999 || Math.abs(a[i] - gt[i]) > 0.001) { const e = Math.abs(a[i] - gt[i]); sad += e; mse += e * e; n++; } } return { sad: Math.round(sad), mse: +(mse / Math.max(1, n)).toFixed(4), px: n }; }
    return { before: err(up) };
  });
  await page.waitForTimeout(500);
  await page.evaluate(() => LEAgent.state());   /* the test's own patch counts as a person edit: read it first */
  r = await apply(page, [{ op: 'cutout.refine', id: 's', matte: true, radius: 6 }]);
  h.assert(r.ok, JSON.stringify(r).slice(0, 400));
  const after = await page.evaluate(() => {
    const gt = window.__gt, l = LEStudio.L('s'), cv = (LEStudio.S.mem || LEStudio.mem)[l.cutout.asset].canvas, d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let sad = 0, mse = 0, n = 0;
    for (let i = 0; i < gt.length; i++) { const a = d[i * 4 + 3] / 255; if (gt[i] > 0.001 && gt[i] < 0.999 || Math.abs(a - gt[i]) > 0.001) { const e = Math.abs(a - gt[i]); sad += e; mse += e * e; n++; } }
    return { sad: Math.round(sad), mse: +(mse / Math.max(1, n)).toFixed(4), px: n };
  });
  console.log('    edge error vs true alpha: model-like mask ' + JSON.stringify(score.before) + ' → after cutout.refine matte ' + JSON.stringify(after));
  h.assert(after.sad < score.before.sad * 0.8, 'refine reduces the edge error by 20 %+: ' + JSON.stringify([score.before, after]));
  const z = await page.evaluate(() => LEAgent.cutoutPreview({ id: 's', region: { x: 320, y: 90, w: 100, h: 60 }, zoom: 4 }));
  shot('hair-after-refine-400.png', z.image);
  r = await apply(page, [{ op: 'cutout.refine', id: 's', shift: -2, smooth: 1, decontaminate: true }]);
  h.assert(r.ok && r.results[0].photo === 'decontaminated', JSON.stringify(r).slice(0, 400));
  r = await apply(page, [{ op: 'cutout.color', id: 's' }, { op: 'cutout.refine', id: 's' }, { op: 'cutout.color', id: 's', color: 'green' }]);
  h.assert(!r.ok && r.errors.map((e) => e.path).join() === '/ops/0/at,/ops/1,/ops/2/color', JSON.stringify(r.errors));
  h.assert.noErrors(page);
};

cases['image.crop crops to a box or a ratio around a focus point, keeping the scale'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h);
  const src = await synth(page);
  await apply(page, [{ op: 'add', layer: { id: 's', type: 'image', src, x: 100, y: 100, w: 800, h: 600 } }]);
  let r = await apply(page, [{ op: 'image.crop', id: 's', box: { x: 300, y: 200, w: 400, h: 300 } }]);
  h.assert(r.ok, JSON.stringify(r).slice(0, 400));
  let l = await page.evaluate(() => LEStudio.L('s'));
  h.assert(l.x === 300 && l.y === 200 && l.w === 400 && l.h === 300 && Math.abs(l.crop.x - 0.25) < 1e-3 && Math.abs(l.crop.w - 0.5) < 1e-3, JSON.stringify([l.x, l.y, l.w, l.h, l.crop]));
  r = await apply(page, [{ op: 'image.crop', id: 's', ratio: '1:1', focus: [0.9, 0.5], units: 'photo', within: 'photo' }]);
  l = await page.evaluate(() => LEStudio.L('s'));
  h.assert(r.ok && Math.abs(l.w - l.h) < 0.02 && Math.abs(l.crop.x + l.crop.w - 1) < 1e-3, 'square at the right edge: ' + JSON.stringify([l.w, l.h, l.crop]));
  r = await apply(page, [{ op: 'image.crop', id: 's', box: { x: -5000, y: 0, w: 10, h: 10 } }, { op: 'image.crop', id: 's', ratio: 'wide' }, { op: 'image.crop', id: 's' }]);
  h.assert(!r.ok && r.errors.map((e) => e.path).join() === '/ops/0/box,/ops/1/ratio,/ops/2/box', JSON.stringify(r.errors));
  h.assert(/outside the photo/.test(r.errors[0].message), r.errors[0].message);
  h.assert.noErrors(page);
};

cases['the same operations on a design file (LE.link): crop, shape, brush and refine; colour and points say why not'] = async ({ h }) => {
  const L = require(path.join(__dirname, '..', 'assets', 'js', 'le-link.js'));
  const K = require(path.join(__dirname, '..', 'assets', 'js', 'le-cutout-kit.js'));
  const doc = { format: 'justedit-design', version: 1, pages: [{ width: 1080, height: 1080, layers: [{ id: 'hero', type: 'image', src: 'data:image/png;base64,iVBORw0KGgo=', x: 0, y: 0, w: 1080, h: 720 }] }] };
  const r = L.applyOps(doc, [{ op: 'cutout.shape', id: 'hero', points: [[100, 100], [900, 120], [540, 700]], feather: 4 }, { op: 'cutout.brush', id: 'hero', strokes: [{ mode: 'erase', size: 40, points: [[540, 300], [600, 320]] }] }, { op: 'cutout.refine', id: 'hero', shift: -2 }, { op: 'image.crop', id: 'hero', ratio: '1:1' }]);
  h.assert(r.ok, JSON.stringify(r.errors));
  const l = r.doc.pages[0].layers[0], m = K.pngDecode(l.cutout.src);
  h.assert(m && m.w === 2048 && m.a[Math.round(400 / 720 * m.h) * m.w + 1024] > 0.99 && m.a[Math.round(300 / 720 * m.h) * m.w + Math.round(570 / 1080 * m.w)] < 0.05, 'shape kept, brush erased');
  h.assert(l.w === 720 && l.h === 720 && l.x === 180, 'square crop in the middle: ' + JSON.stringify([l.x, l.w, l.h]));
  const bad = L.applyOps(doc, [{ op: 'cutout.color', id: 'hero', at: [5, 5] }, { op: 'cutout.points', id: 'hero', positive: [[5, 5]] }, { op: 'cutout.refine', id: 'hero', matte: true }]);
  h.assert(bad.errors.length === 3 && bad.errors.every((e) => e.code === 'unsupported' || e.code === 'invalid') && /agent mode/.test(bad.errors[0].message), JSON.stringify(bad.errors));
};

cases['cutout.clean drops loose specks, fills pinholes and clears a haze in one step (design file)'] = async ({ h }) => {
  const L = require(path.join(__dirname, '..', 'assets', 'js', 'le-link.js'));
  const K = require(path.join(__dirname, '..', 'assets', 'js', 'le-cutout-kit.js'));
  const W = 400, H = 300, a = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if ((x - 200) ** 2 + (y - 150) ** 2 < 90 ** 2) a[i] = 1;   /* the subject */
    else a[i] = 0.05;                                            /* a faint haze of backdrop */
  }
  const specks = [[20, 20], [380, 30], [30, 280], [370, 270], [60, 150], [340, 150]];
  specks.forEach(([cx, cy]) => { for (let y = cy - 2; y <= cy + 2; y++) for (let x = cx - 2; x <= cx + 2; x++) a[y * W + x] = 1; });
  const holes = [[200, 150], [170, 120], [230, 180]];
  holes.forEach(([cx, cy]) => { for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) a[y * W + x] = 0; });
  const doc = { format: 'justedit-design', version: 1, pages: [{ width: 1080, height: 810, layers: [{ id: 'hero', type: 'image', src: 'data:image/png;base64,iVBORw0KGgo=', x: 0, y: 0, w: 1080, h: 810, cutout: { src: K.pngEncode(a, W, H), enabled: true, model: 'u2netp' } }] }] };
  const before = L.applyOps(JSON.parse(JSON.stringify(doc)), [{ op: 'cutout.brush', id: 'hero', strokes: [{ mode: 'keep', size: 1, points: [[540, 405]] }] }]);
  h.assert(before.ok, JSON.stringify(before.errors));
  const fb = before.results[0].feedback;
  h.assert(fb && fb.issues[0] && fb.issues[0].op.op === 'cutout.clean', 'feedback suggests cutout.clean for many specks: ' + JSON.stringify(fb && fb.issues));
  const r = L.applyOps(doc, [{ op: 'cutout.clean', id: 'hero', faint: true }]);
  h.assert(r.ok, JSON.stringify(r.errors));
  const res = r.results[0], m = K.pngDecode(r.doc.pages[0].layers[0].cutout.src);
  h.assert(res.removedParts === specks.length && res.filledHoles === holes.length && res.clearedFaint > 0.5, JSON.stringify(res));
  h.assert(specks.every(([x, y]) => m.a[y * W + x] < 0.01) && holes.every(([x, y]) => m.a[y * W + x] > 0.99) && m.a[5 * W + 200] < 0.01, 'specks gone, holes filled, haze cleared');
  h.assert(res.feedback.verdict === 'good', JSON.stringify(res.feedback));
  const kept = L.applyOps(doc, [{ op: 'cutout.clean', id: 'hero', keep: 'largest', holes: false }]);
  h.assert(kept.ok && kept.results[0].removedParts === specks.length && kept.results[0].filledHoles === 0, JSON.stringify(kept.results));
  const bad = L.applyOps(doc, [{ op: 'cutout.clean', id: 'hero', islands: false, holes: false }, { op: 'cutout.clean', id: 'hero', keep: 'biggest' }, { op: 'cutout.clean', id: 'hero', holes: 3 }]);
  h.assert(!bad.ok && bad.errors.map((e) => e.path).join() === '/ops/0,/ops/1/keep,/ops/2/holes', JSON.stringify(bad.errors));
};

async function toolsCase(browser, base, h, vp) {
  const page = await session(browser, base, h, vp);
  const src = await synth(page);
  await apply(page, [{ op: 'add', layer: { id: 's', type: 'image', src, x: 140, y: 240, w: 800, h: 600 } }]);
  await page.evaluate(() => { LEStudio.scene.select(['s']); LEStudio.openPanel('cutout'); });
  await page.waitForSelector('.sxc-precise');
  await page.click('.sxc-precise');
  await page.waitForFunction(() => window.LEStudioCutoutTools && LEStudioCutoutTools.state());
  const d0 = await depth(page);
  /* click an outline around the disc (page units), close it, apply */
  await page.evaluate(() => { const T = LEStudioCutoutTools; [[380, 400], [700, 400], [720, 760], [360, 760]].forEach((p) => T.click(p[0], p[1])); T.click(380, 400); });
  h.assert((await page.evaluate(() => LEStudioCutoutTools.state())).closed, 'clicking the first point closes the outline');
  await page.evaluate(() => LEStudioCutoutTools.apply());
  h.assert.equal(await depth(page) - d0, 1, 'Apply is one undo step');
  /* colour removal with real pointer clicks on the overlay */
  if (vp === 'phone') await page.click('[data-cmd="cutkMenu"]');   /* phones: the tools are in one Tool menu */
  await page.click('[data-cmd="cutk:color"]');
  const box = await page.evaluate(() => { const v = LEStudio.scene.view(), r = document.querySelector('.sxk-ov').getBoundingClientRect(); return { x: r.left + v.panX + 400 * v.zoom, y: r.top + v.panY + 420 * v.zoom }; });
  await page.mouse.click(box.x, box.y);
  h.assert((await page.evaluate(() => LEStudioCutoutTools.state())).sample, 'a click picks the colour');
  await page.evaluate(() => LEStudioCutoutTools.set({ tolerance: 14 }));
  const ab = await page.evaluate(() => { const r = document.querySelector('.sxk-act [data-k="apply"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height, in: r.right <= innerWidth && r.bottom <= innerHeight && r.width > 0 }; });
  h.assert(ab.in && ab.h >= 44, 'Apply is on screen with a 44 px target: ' + JSON.stringify(ab));
  await page.mouse.click(ab.x, ab.y);
  await page.waitForFunction(() => !LEStudioCutoutTools.state().busy && !LEStudioCutoutTools.state().sample);
  h.assert.equal(await depth(page) - d0, 2, 'colour Apply is one more undo step');
  await page.waitForFunction(() => LEStudioCutoutTools.state().preview);
  const n = await page.evaluate(() => [...document.querySelectorAll('.sx-tool [data-cmd^="cutk:"]')].filter((b) => { const r = b.getBoundingClientRect(); return r.width && r.height < 40; }).length);
  if (vp === 'phone') h.assert(n === 0, n + ' tool buttons under 40 px tall on a phone');
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'precise-tools-' + vp + '.png') });
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  h.assert(!(await page.evaluate(() => LEStudioCutoutTools.state())), 'Escape closes the tools');
  await page.evaluate(() => LEStudio.scene.undo());
  h.assert.equal(await depth(page) - d0, 1, 'undo takes one Apply back');
  h.assert.noErrors(page);
}
cases['Precise tools: outline and colour pick with Apply as one undo step (desktop)'] = async ({ browser, base, h }) => toolsCase(browser, base, h, 'desktop');
cases['Precise tools on a phone: 44 px targets'] = async ({ browser, base, h }) => toolsCase(browser, base, h, 'phone');

/* SAD / MSE of the layer's mask against the synthetic photo's true alpha (window.__gt), over pixels that matter. */
const gtError = (page, id) => page.evaluate((id) => {
  const gt = window.__gt, l = LEStudio.L(id), cv = (LEStudio.S.mem || LEStudio.mem)[l.cutout.asset].canvas;
  const W = 800, H = 600, x = document.createElement('canvas'); x.width = W; x.height = H;
  const g = x.getContext('2d', { willReadFrequently: true }); g.drawImage(cv, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data;
  let sad = 0, mse = 0, n = 0, hair = 0, soft = 0;
  for (let i = 0; i < gt.length; i++) {
    const a = d[i * 4 + 3] / 255;
    if (gt[i] > 0.001 && gt[i] < 0.999 || Math.abs(a - gt[i]) > 0.001) { const e = Math.abs(a - gt[i]); sad += e; mse += e * e; n++; }
    const y = Math.floor(i / W); if (y > 95 && y < 165 && gt[i] > 0.05) hair += Math.abs(a - gt[i]);
    if (a > 0.04 && a < 0.96) soft++;
  }
  return { sad: Math.round(sad), mse: +(mse / Math.max(1, n)).toFixed(4), hairSad: Math.round(hair), soft, w: cv.width, h: cv.height };
}, id);

cases['auto-matte: the kit turns a hardened model mask into partial alpha (synthetic hair, measured)'] = async ({ h }) => {
  const K = require(path.join(__dirname, '..', 'assets', 'js', 'le-cutout-kit.js'));
  const W = 800, H = 600, gt = new Float32Array(W * H), rgb = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) {
    let a = Math.max(0, Math.min(1, 160.5 - Math.hypot(i - 400, y - 330)));
    for (let k = 0; k < 9; k++) { const sx = 330 + k * 17 + Math.sin(y / 20 + k) * 6; if (y > 90 && y < 200) a = Math.max(a, 0.85 * Math.max(0, 1 - Math.abs(i - sx) / 1.6)); }
    gt[y * W + i] = a;
    const F = [120, 70, 40], B = [40 + i * 0.05, 190, 70 + y * 0.05], j = (y * W + i) * 4;
    for (let c = 0; c < 3; c++) rgb[j + c] = Math.round(a * F[c] + (1 - a) * B[c]);
    rgb[j + 3] = 255;
  }
  const s = 320, small = new Float32Array(s * s);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) small[y * s + x] = gt[Math.floor((y + 0.5) * H / s) * W + Math.floor((x + 0.5) * W / s)];
  const soft = K.resample(small, s, s, W, H), hard = new Float32Array(soft.length);
  for (let i = 0; i < soft.length; i++) { let q = (soft[i] - 0.2) / 0.6; q = Math.max(0, Math.min(1, q)); hard[i] = q * q * (3 - 2 * q); }
  const sad = (a) => { let e = 0; for (let i = 0; i < gt.length; i++) if (gt[i] > 0.001 && gt[i] < 0.999 || Math.abs(a[i] - gt[i]) > 0.001) e += Math.abs(a[i] - gt[i]); return Math.round(e); };
  const t0 = Date.now(), am = K.autoMatte(rgb, soft, hard, W, H, 4), ms = Date.now() - t0;
  console.log('    edge error (SAD) vs true alpha: hardened ' + sad(hard) + ' -> auto-matte ' + sad(am.a) + ' (band ' + (am.band * 100).toFixed(1) + ' % of pixels, ' + ms + ' ms at 800x600)');
  h.assert(sad(am.a) < sad(hard) * 0.8, 'auto-matte cuts the edge error by 20 %+');
  h.assert(am.a[330 * W + 400] === 1 && am.a[20 * W + 20] === 0, 'confident inside / outside stay hard');
  /* box -> photo units */
  const f = K.frame({ x: 100, y: 50, w: 800, h: 600 });
  const b = K.boxToPhoto(f, { x: 300, y: 200, w: 400, h: 300 }, 'page');
  h.assert(Math.abs(b.x - 0.25) < 1e-3 && Math.abs(b.y - 0.25) < 1e-3 && Math.abs(b.w - 0.5) < 1e-3, JSON.stringify(b));
  let threw = null; try { K.boxToPhoto(f, { x: 5000, y: 0, w: 10, h: 10 }, 'page', '/ops/0/box', (c, m, p) => ({ code: c, message: m, path: p })); } catch (e) { threw = e; }
  h.assert(threw && threw.path === '/ops/0/box', 'a box outside the photo is refused');
};

cases['image.cutout: soft edges by default (matte:false gives the hard edge), and box cuts out only what is inside'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h);
  const src = await synth(page);
  await apply(page, [{ op: 'add', layer: { id: 's', type: 'image', src, x: 0, y: 0, w: 800, h: 600 } }]);
  let r = await apply(page, [{ op: 'image.cutout', id: 's', model: 'u2netp', matte: false }]);
  h.assert(r.ok && r.followUp && r.followUp[0].ok && r.followUp[0].matte === false, JSON.stringify(r).slice(0, 500));
  const hardE = await gtError(page, 's');
  r = await apply(page, [{ op: 'image.cutout', id: 's', model: 'u2netp' }]);
  h.assert(r.ok && r.followUp[0].ok && r.followUp[0].matte === true, JSON.stringify(r).slice(0, 500));
  const softE = await gtError(page, 's');
  const last = await page.evaluate(() => LEStudioCutout.state().last);
  console.log('    model mask vs true alpha: hard ' + JSON.stringify(hardE) + ' -> auto-matte ' + JSON.stringify(softE) + ' (matte ' + last.matteMs + ' ms)');
  h.assert(softE.soft > hardE.soft, 'more partial-alpha pixels with soft edges');
  h.assert(softE.sad < hardE.sad, 'auto-matte lowers the edge error');
  /* box: everything outside it is removed; error paths */
  r = await apply(page, [{ op: 'image.cutout', id: 's', model: 'u2netp', box: { x: 200, y: 60, w: 400, h: 480 } }]);
  h.assert(r.ok && r.results[0].box && Math.abs(r.results[0].box.x - 0.25) < 1e-3 && r.followUp[0].ok && r.followUp[0].box, JSON.stringify(r).slice(0, 600));
  const m = await maskAt(page, 's', [[0.5, 0.55], [0.2, 0.55], [0.8, 0.55], [0.5, 0.05]]);
  h.assert(m.a[0] > 0.95 && m.a[1] === 0 && m.a[2] === 0 && m.a[3] === 0, 'inside kept, outside the box gone: ' + JSON.stringify(m));
  r = await apply(page, [{ op: 'cutout.points', id: 's', units: 'photo', box: { x: 0.25, y: 0.1, w: 0.5, h: 0.8 } }]);
  h.assert(r.ok && r.followUp && r.followUp[0].ok && r.followUp[0].box, JSON.stringify(r).slice(0, 600));
  r = await apply(page, [{ op: 'image.cutout', id: 's', box: { x: 1, y: 1 } }, { op: 'image.cutout', id: 's', box: { x: 5000, y: 0, w: 10, h: 10 } }, { op: 'image.cutout', id: 's', matte: 'yes' }, { op: 'cutout.points', id: 's', box: [1, 2] }]);
  h.assert(!r.ok && r.errors.map((e) => e.path).join() === '/ops/0/box,/ops/1/box,/ops/2/matte,/ops/3/box', JSON.stringify(r.errors));
  h.assert.noErrors(page);
};

cases['Precise tools: Box drags a box, Apply runs the model on it (one undo step); the panel has the soft-edges toggle'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h);
  const src = await synth(page);
  await apply(page, [{ op: 'add', layer: { id: 's', type: 'image', src, x: 140, y: 240, w: 800, h: 600 } }]);
  await page.evaluate(() => { LEStudio.scene.select(['s']); LEStudio.openPanel('cutout'); });
  await page.waitForSelector('.sxc-matte input');
  h.assert(await page.isChecked('.sxc-matte input'), 'soft edges on by default');
  await page.evaluate(() => LEStudioCutout.setModel('u2netp'));
  await page.click('.sxc-boxit');
  await page.waitForFunction(() => window.LEStudioCutoutTools && LEStudioCutoutTools.state() && LEStudioCutoutTools.state().tool === 'box');
  const d0 = await depth(page);
  const r = await page.evaluate(() => { const v = LEStudio.scene.view(), o = document.querySelector('.sxk-ov').getBoundingClientRect(); return { x0: o.left + v.panX + 340 * v.zoom, y0: o.top + v.panY + 300 * v.zoom, x1: o.left + v.panX + 740 * v.zoom, y1: o.top + v.panY + 780 * v.zoom }; });
  await page.mouse.move(r.x0, r.y0); await page.mouse.down(); await page.mouse.move((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, { steps: 4 }); await page.mouse.move(r.x1, r.y1, { steps: 4 }); await page.mouse.up();
  const b = (await page.evaluate(() => LEStudioCutoutTools.state())).box;
  h.assert(b && Math.abs(b.x - 340) < 3 && Math.abs(b.w - 400) < 3, 'dragged box in page units: ' + JSON.stringify(b));
  await page.evaluate(() => LEStudioCutoutTools.apply());
  h.assert.equal(await depth(page) - d0, 1, 'one undo step');
  const m = await maskAt(page, 's', [[0.5, 0.55], [0.1, 0.55]]);
  h.assert(m.a[0] > 0.95 && m.a[1] === 0, JSON.stringify(m));
  h.assert(await page.evaluate(() => !!LEStudioCutout.state().last.box), 'the run used the box');
  h.assert.noErrors(page);
};

module.exports = cases;
