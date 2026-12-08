'use strict';
/* Blurry blobs (le-blobs.js, le-studio-blobs.js): 100–120 presets that all draw, search by colour, seeded randomise, a
   preset from Elements lands as a layer, Randomise / New shape / Keep colours / Undo, the grain switch, export pixels
   (PNG matches the preview raster; JPG and PDF not empty), save and reopen keeps every setting and reopens the creator,
   nothing loads before first use, phones fit. */

const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, key) => { o[key] = x[key]; return o; }, {}) : x));
const undoN = (page) => page.evaluate(() => window.LEStudio.scene._hist.undo.length);

async function blank(h, browser, base, viewport) {
  const page = await h.newDesign(browser, base, viewport || 'desktop', 'Instagram post');
  await page.evaluate(() => { try { localStorage.setItem('le-studio-coach', '"done"'); } catch (e) {} });
  await page.addStyleTag({ content: '.sx-coach{display:none!important}' });
  await h.need(page, ['blobs']);
  await page.waitForFunction(() => !!(window.LE.blobs && window.LEStudioBlobs), null, { timeout: 15000 });
  return page;
}
/* Rasterise an SVG string; → stats of the pixels (coverage: share of pixels with alpha, corner alpha). */
const RASTER = `(async function (svg, w, hh) {
  const im = new Image();
  await new Promise((res, rej) => { im.onload = res; im.onerror = rej; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
  const cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
  const x = cv.getContext('2d'); x.drawImage(im, 0, 0, w, hh);
  const d = x.getImageData(0, 0, w, hh).data;
  let cov = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 24) cov++;
  return { cov: cov / (w * hh), corner: Math.max(d[3], d[(w - 1) * 4 + 3], d[(w * (hh - 1)) * 4 + 3], d[d.length - 1]), px: Array.from(d) };
})`;

const cases = {};

cases['library: 250–300 presets in every group all draw, see-through at the corners; search by colour; seeds repeat'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  const r = await page.evaluate(async (RS) => {
    const raster = eval(RS), B = window.LE.blobs, out = { n: B.presets.length, groups: {}, bad: [], big: 0 };
    B.presets.forEach((p) => { out.groups[p.group] = (out.groups[p.group] || 0) + 1; });
    for (const p of B.presets) {
      const svg = B.svg(p.spec);
      out.big = Math.max(out.big, svg.length);
      const st = await raster(B.svg(p.spec, { thumb: true }), 64, Math.round(64 / p.spec.ar));
      if (!(st.cov > 0.04) || st.corner > 8) out.bad.push(p.id + ' ' + st.cov.toFixed(2) + '/' + st.corner);
    }
    out.shapes = new Set(B.presets.map((p) => p.spec.shape)).size;
    out.ids = new Set(B.presets.map((p) => p.id)).size;
    out.blue = B.find('blue').length; out.pinkRing = B.find('pink ring').map((p) => p.spec.shape);
    out.gold = B.find('gold').length; out.none = B.find('zzzz').length;
    out.seeded = B.svg(B.reseed(B.preset('deep-blue').spec, 9)) === B.svg(B.reseed(B.preset('deep-blue').spec, 9)) && B.svg(B.reseed(B.preset('deep-blue').spec, 9)) !== B.svg(B.reseed(B.preset('deep-blue').spec, 10));
    out.random = JSON.stringify(B.random(42)) === JSON.stringify(B.random(42)) && JSON.stringify(B.random(42)) !== JSON.stringify(B.random(43));
    out.keep = B.random(5, B.preset('deep-blue').spec, { colors: true }).colors.join() === B.preset('deep-blue').spec.colors.join();
    /* Bad input is cleaned: unknown shape, too many colours, out-of-range values. */
    const c = B.clean({ shape: 'nope', colors: ['#f00', 'zz', '#00ff00', '#0000ff', '#ffffff', '#000'], blur: 900, grain: -5, ar: 99 });
    out.clean = c.shape === 'blob' && c.colors.length === 4 && c.blur === 100 && c.grain === 0 && c.ar === 4 && c.kind === 'blob';
    return out;
  }, RASTER);
  h.assert(r.n >= 250 && r.n <= 300, '250–300 presets: ' + r.n);
  h.assert.equal(r.ids, r.n, 'preset ids are unique');
  h.assert(Object.keys(r.groups).length >= 20 && Object.values(r.groups).every((n) => n >= 8), 'grouped, every group filled: ' + JSON.stringify(r.groups));
  h.assert.equal(r.shapes, 16, 'every shape (8 classic, 8 organic) has presets');
  h.assert(!r.bad.length, 'every preset draws and stays see-through at the corners: ' + r.bad.join(', '));
  h.assert(r.big < 30000, 'compact markup: ' + r.big);
  h.assert(r.blue >= 10 && r.gold >= 2 && r.pinkRing.length >= 2 && r.pinkRing.every((s) => s === 'ring') && r.none === 0, 'search by colour and shape: ' + JSON.stringify([r.blue, r.gold, r.pinkRing, r.none]));
  h.assert(r.seeded && r.random && r.keep, 'seeds repeat; keep colours keeps them: ' + JSON.stringify([r.seeded, r.random, r.keep]));
  h.assert(r.clean, 'input is cleaned');
  h.assert.noErrors(page);
};

cases['Elements → Blurry blobs: a preset inserts as a layer; selecting opens the creator; Randomise, New shape, Keep colours, Undo; grain switch'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  await h.openPanel(page, 'elements', { tab: 'blurry-blobs' });
  /* All: one shelf per group. */
  await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body .sxb-shelf').length >= 20, null, { timeout: 15000 });
  /* A filter chip narrows to a group. */
  await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .el-frow button')].find((b) => /Rings/.test(b.textContent)).click());
  await page.waitForFunction(() => { const n = document.querySelectorAll('#sx-panel-body .sxb-tile').length; return n >= 8 && n < 20; }, null, { timeout: 8000 });
  await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .el-frow button')].find((b) => /^Blobs$/.test(b.textContent.trim())).click());
  await page.waitForFunction(() => !!document.querySelector('#sx-panel-body .sxb-tile[data-blob="deep-blue"]'), null, { timeout: 8000 });
  let u0 = await undoN(page);
  await page.click('#sx-panel-body .sxb-tile[data-blob="deep-blue"]');
  await page.waitForTimeout(250);
  const d1 = await h.doc(page);
  const l = d1.layers[d1.layers.length - 1];
  h.assert(l.type === 'svg' && l.gen && l.gen.kind === 'blob' && l.gen.preset === 'deep-blue' && /<svg/.test(l.svg) && /feGaussianBlur/.test(l.svg) && /feTurbulence/.test(l.svg), 'a blob layer with its settings: ' + JSON.stringify(l.gen).slice(0, 160));
  h.assert(l.w > 200 && l.h > 200 && l.x > 0 && l.y > 0, 'placed on the page, movable: ' + [l.x, l.y, l.w, l.h].join(','));
  h.assert.equal(await undoN(page), u0 + 1, 'one undo step to add');
  /* Selecting it opens the creator with its values. */
  await page.evaluate((id) => { window.LEStudio.scene.select([id]); window.LEStudio.openPanel('edit'); }, l.id);
  await page.waitForFunction(() => !!document.querySelector('#sx-panel-body .sxb-panel .sxb-randomise'), null, { timeout: 8000 });
  const shown = await page.evaluate(() => Number(document.querySelector('#sx-panel-body [data-le-help="blobs.control.complexity"] input').value));
  h.assert.equal(shown, l.gen.complexity, 'creator shows the complexity');
  h.assert(await page.evaluate(() => !!document.querySelector('[data-cmd="blobEdit"]')), 'Edit blob on the toolbar');
  /* Randomise: a new seed (and look) in one undo step. */
  const g0 = l.gen;
  u0 = await undoN(page);
  await page.click('#sx-panel-body .sxb-randomise');
  await page.waitForTimeout(200);
  const g1 = (await page.evaluate((id) => window.LEStudio.L(id).gen, l.id));
  h.assert(g1.seed !== g0.seed, 'randomise changes the seed');
  h.assert.equal(await undoN(page), u0 + 1, 'randomise is one undo step');
  /* New shape: only the seed. */
  await page.click('#sx-panel-body .sxb-shape-shuffle');
  await page.waitForTimeout(200);
  const g2 = (await page.evaluate((id) => window.LEStudio.L(id).gen, l.id));
  h.assert(g2.seed !== g1.seed && g2.shape === g1.shape && g2.colors.join() === g1.colors.join() && g2.blur === g1.blur, 'new shape keeps the settings');
  /* Keep colours: randomise five times, the colours stay. */
  await page.click('#sx-panel-body .sxb-keep input', { force: true }).catch(() => page.evaluate(() => document.querySelector('#sx-panel-body .sxb-keep input').click()));
  await page.waitForTimeout(100);
  for (let i = 0; i < 5; i++) { await page.click('#sx-panel-body .sxb-randomise'); await page.waitForTimeout(60); }
  const g3 = (await page.evaluate((id) => window.LEStudio.L(id).gen, l.id));
  h.assert(g3.colors.join() === g2.colors.join() && g3.seed !== g2.seed, 'keep colours keeps them: ' + g3.colors.join() + ' vs ' + g2.colors.join());
  /* Undo button walks back. */
  await page.click('#sx-panel-body .sxb-undo');
  await page.waitForTimeout(150);
  h.assert((await page.evaluate((id) => window.LEStudio.L(id).gen.seed, l.id)) !== g3.seed, 'undo goes back');
  /* A slider drag is one undo step and writes the setting. */
  u0 = await undoN(page);
  await page.evaluate(() => {
    const input = document.querySelector('#sx-panel-body [data-le-help="blobs.control.blur"] input'); input.dispatchEvent(new Event('pointerdown'));
    for (const v of [50, 60, 70]) { input.value = v; input.dispatchEvent(new Event('input')); }
    input.dispatchEvent(new Event('change'));
  });
  await page.waitForTimeout(200);
  h.assert.equal(await undoN(page), u0 + 1, 'a slider drag is one undo step');
  h.assert.equal(await page.evaluate((id) => window.LEStudio.L(id).gen.blur, l.id), 70, 'blur written');
  /* Grain off: no noise filter, different pixels; on again remembers the amount. */
  await page.evaluate((id) => { const s = Object.assign({}, window.LEStudio.L(id).gen, { grain: 40 }); window.LEStudioBlobs.write(id, s); }, l.id);
  await page.waitForTimeout(100);
  const withGrain = await page.evaluate((id) => window.LEStudio.L(id).svg, l.id);
  await page.evaluate(() => document.querySelector('#sx-panel-body .sxb-grain-on input').click());
  await page.waitForTimeout(150);
  const off = await page.evaluate((id) => window.LEStudio.L(id), l.id);
  h.assert(off.gen.grain === 0 && !/feTurbulence/.test(off.svg), 'grain off removes the noise');
  const diff = await page.evaluate(async (a) => {
    const raster = eval(a.RS), x = await raster(a.on, 200, 200), y = await raster(a.off, 200, 200);
    let s = 0; for (let i = 0; i < x.px.length; i += 4) s += Math.abs(x.px[i] - y.px[i]) + Math.abs(x.px[i + 1] - y.px[i + 1]) + Math.abs(x.px[i + 2] - y.px[i + 2]);
    return s / (x.px.length / 4);
  }, { RS: RASTER, on: withGrain, off: off.svg });
  h.assert(diff > 2, 'grain changes the pixels: ' + diff.toFixed(2));
  await page.evaluate(() => document.querySelector('#sx-panel-body .sxb-grain-on input').click());
  await page.waitForTimeout(150);
  h.assert.equal(await page.evaluate((id) => window.LEStudio.L(id).gen.grain, l.id), 40, 'grain on again restores the amount');
  /* A preset applied inside the creator keeps the layer and its centre. */
  const before = await page.evaluate((id) => { const x = window.LEStudio.L(id); return { cx: x.x + x.w / 2, cy: x.y + x.h / 2, n: window.LEStudio.doc().layers.length }; }, l.id);
  await page.evaluate(() => { const f = document.querySelector('#sx-panel-body .sxb-presets'); if (f.tagName === 'DETAILS') f.open = true; });
  await page.evaluate(() => document.querySelector('#sx-panel-body .sxb-presets .sxb-tile[data-blob="green-v"]').click());
  await page.waitForTimeout(200);
  const after = await page.evaluate((id) => { const x = window.LEStudio.L(id); return { cx: x.x + x.w / 2, cy: x.y + x.h / 2, n: window.LEStudio.doc().layers.length, shape: x.gen.shape, ar: x.w / x.h }; }, l.id);
  h.assert(after.shape === 'swoosh' && after.n === before.n && Math.abs(after.cx - before.cx) < 2 && Math.abs(after.cy - before.cy) < 2 && Math.abs(after.ar - 1.3) < 0.05, 'preset applied onto the same layer: ' + JSON.stringify([before, after]));
  /* Opacity and blend are the layer's own. */
  await page.evaluate(() => { const s = document.querySelector('#sx-panel-body .sxb-blend select'); s.value = 'screen'; s.dispatchEvent(new Event('change')); });
  await page.waitForTimeout(100);
  h.assert.equal(await page.evaluate((id) => window.LEStudio.L(id).blend, l.id), 'screen', 'blend mode on the layer');
  /* Every option is explained and every explainer exists. */
  const help = await page.evaluate(async () => {
    const ids = new Set([...document.querySelectorAll('#sx-panel-body [data-le-help]')].map((n) => n.getAttribute('data-le-help')));
    const known = await fetch('../assets/data/help/blobs.json').then((r) => r.json());
    const idx = await fetch('../assets/data/help/index.json').then((r) => r.json());
    const ctl = Object.keys(window.LE.blobs.controls).map((k) => 'blobs.control.' + k);
    return { missing: [...ids].filter((i) => /^blobs\./.test(i) && !known[i]).concat(ctl.filter((i) => !known[i])), listed: idx.files.includes('blobs.json') && idx.present.includes('blobs.json') };
  });
  h.assert(!help.missing.length && help.listed, 'every blob option explained: ' + help.missing.join(', '));
  h.assert.noErrors(page);
};

cases['export: PNG pixels match the preview raster; JPG and PDF are not empty; as background it fills the page'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  await h.need(page, ['export']);
  const id = await page.evaluate(() => window.LEStudioBlobs.insert('sunset-orb'));
  await page.evaluate(() => window.LEStudio.scene.select([]));
  /* Wait for the preview raster (what the canvas draws). */
  await page.waitForFunction((lid) => { const c = window.LEStudio.scene._svgCache[lid]; return !!(c && c.image); }, id, { timeout: 10000 });
  const r = await page.evaluate(async (lid) => {
    const c = window.LEStudio, l = c.L(lid), d = c.doc(), k = 0.5;
    const blob = await c.exportImage({ format: 'png', scale: k, dryRun: true });
    const bmp = await createImageBitmap(blob);
    const W = bmp.width, H = bmp.height, a = document.createElement('canvas'); a.width = W; a.height = H;
    const ax = a.getContext('2d'); ax.drawImage(bmp, 0, 0);
    /* The preview: the page colour, then the cached raster at the layer's box. */
    const b = document.createElement('canvas'); b.width = W; b.height = H;
    const bx = b.getContext('2d'); bx.fillStyle = (d.background && d.background.color) || '#ffffff'; bx.fillRect(0, 0, W, H);
    bx.globalAlpha = l.opacity == null ? 1 : l.opacity;
    bx.drawImage(c.scene._svgCache[lid].image, l.x * k, l.y * k, l.w * k, l.h * k);
    const A = ax.getImageData(0, 0, W, H).data, Bp = bx.getImageData(0, 0, W, H).data;
    let diff = 0, ink = 0;
    for (let i = 0; i < A.length; i += 4) { diff += Math.abs(A[i] - Bp[i]) + Math.abs(A[i + 1] - Bp[i + 1]) + Math.abs(A[i + 2] - Bp[i + 2]); if (A[i] + A[i + 1] + A[i + 2] < 700) ink++; }
    const jpg = await c.exportImage({ format: 'jpeg', scale: k, dryRun: true });
    const pdf = await c.exportImage({ format: 'pdf', scale: k, dryRun: true });
    const head = new Uint8Array(await pdf.slice(0, 5).arrayBuffer());
    return { W, H, diff: diff / (A.length / 4) / 3, ink: ink / (A.length / 4), png: blob.size, jpg: jpg.size, pdf: pdf.size, pdfHead: String.fromCharCode.apply(null, head) };
  }, id);
  h.assert(r.W === 540 && r.H === 540, 'PNG at the asked size: ' + r.W + 'x' + r.H);
  h.assert(r.ink > 0.1, 'the blob is in the export: ' + r.ink.toFixed(3));
  h.assert(r.diff < 4, 'export matches the preview: mean difference ' + r.diff.toFixed(2));
  h.assert(r.jpg > 5000 && r.pdf > 5000 && r.pdfHead === '%PDF-', 'JPG and PDF not empty: ' + JSON.stringify([r.jpg, r.pdf, r.pdfHead]));
  /* As background: page-sized, at the back, locked, one undo step. */
  const u0 = await undoN(page);
  await page.evaluate((lid) => { window.LEStudioBlobs.edit(lid); }, id);
  await page.waitForFunction(() => !!document.querySelector('#sx-panel-body .sxb-asbg'), null, { timeout: 8000 });
  await page.click('#sx-panel-body .sxb-asbg');
  await page.waitForTimeout(200);
  const d2 = await h.doc(page);
  const bg = d2.layers[0];
  h.assert(bg.id === id && bg.locked && bg.gen.role === 'bg' && bg.x === 0 && bg.y === 0 && bg.w === d2.width && bg.h === d2.height && Math.abs(bg.gen.ar - 1) < 0.01, 'background blob: ' + JSON.stringify({ x: bg.x, w: bg.w, locked: bg.locked, role: bg.gen.role }));
  h.assert.equal(await undoN(page), u0 + 1, 'one undo step');
  h.assert.noErrors(page);
};

cases['save and reopen: .leproject and the design file keep every setting; the reopened blob opens the creator and draws the same'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  await h.need(page, ['design']);
  const ids = await page.evaluate(() => {
    const a = window.LEStudioBlobs.insert('iridescent-ring');
    const b = window.LEStudioBlobs.insert(Object.assign({}, LE.blobs.preset('purple-wisps').spec, { fade: 40, grain: 33, grainSize: 2.2, angle: 210 }));
    window.LEStudio.scene.update(b, { opacity: 0.7, blend: 'multiply', rotation: 12 });
    return [a, b];
  });
  const rt = await page.evaluate(async () => {
    const c = window.LEStudio;
    c.syncProject();
    const now = c.scene.toJSON();
    const blob = await LE.project.exportFile(c.S.project, {});
    const p = await LE.project.importFile(new File([blob], 'p.leproject'));
    const text = LE.design.stringify(c.S.project, {}).text;
    const back = await LE.design.parse(text);
    return { now, project: p.pages[0], design: back.project.pages[0] };
  });
  const blobs = (pg) => pg.layers.filter((l) => l.gen && l.gen.kind === 'blob').map((l) => ({ gen: l.gen, svg: l.svg, opacity: l.opacity, blend: l.blend, rotation: l.rotation }));
  h.assert.equal(blobs(rt.now).length, 2, 'two blob layers');
  h.assert.equal(canon(blobs(rt.project)), canon(blobs(rt.now)), '.leproject keeps settings, markup, opacity, blend and rotation');
  h.assert.equal(canon(blobs(rt.design).map((g) => g.gen)), canon(blobs(rt.now).map((g) => g.gen)), 'the design file keeps the settings');
  /* The saved markup is exactly what the settings draw (so a reopened file looks the same). */
  const same = await page.evaluate((list) => list.every((x) => LE.blobs.svg(x.gen) === x.svg), blobs(rt.project));
  h.assert(same, 'saved markup = the settings drawn again');
  /* Reopen: load into the studio, select the wisps: the creator shows their values. */
  await page.evaluate(async () => {
    const c = window.LEStudio;
    const blob = await LE.project.exportFile(c.S.project, {});
    const p = await LE.project.importFile(new File([blob], 'p.leproject'));
    c.scene.load(p.pages[0]);
  });
  await page.waitForTimeout(300);
  await page.evaluate((id) => { window.LEStudio.scene.select([id]); window.LEStudio.openPanel('edit'); }, ids[1]);
  await page.waitForFunction(() => !!document.querySelector('#sx-panel-body .sxb-panel [data-le-help="blobs.control.fade"]'), null, { timeout: 10000 });
  const v = await page.evaluate(() => { const val = (k) => Number(document.querySelector('#sx-panel-body [data-le-help="blobs.control.' + k + '"] input').value); return { fade: val('fade'), grain: val('grain'), size: val('grainSize'), angle: val('angle'), shape: document.querySelector('.sxb-shape[aria-checked="true"]').getAttribute('data-shape'), blend: document.querySelector('.sxb-blend select').value }; });
  h.assert(v.fade === 40 && v.grain === 33 && v.size === 2.2 && v.angle === 210 && v.shape === 'wisp' && v.blend === 'multiply', 'reopened with its settings: ' + JSON.stringify(v));
  h.assert.noErrors(page);
};

cases['loading: nothing of Blurry blobs loads before first use; the Elements category is registered'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  const urls = [];
  page.on('request', (r) => urls.push(r.url()));
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.waitForTimeout(2500);
  const hit = urls.filter((u) => /le-blobs\.js|le-studio-blobs\.js|studio-blobs\.css/.test(u));
  h.assert(!hit.length, 'no first-load bytes: ' + hit.join(', '));
  const cat = await page.evaluate(() => { const c = (window.LE.elementsCategories || []).find((x) => x.id === 'blurry-blobs'); return c && [c.title, typeof c.open, typeof c.search, c.filters.length]; });
  h.assert(cat && cat[0] === 'Blurry blobs' && cat[1] === 'function' && cat[2] === 'function' && cat[3] >= 9, 'category registered: ' + JSON.stringify(cat));
  /* The category's search loads the module and finds by colour. */
  const found = await page.evaluate(async () => { const c = window.LE.elementsCategories.find((x) => x.id === 'blurry-blobs'); const list = await c.search('pink', 50); return list.map((x) => [x.id, typeof x.insert, /^data:image\/svg/.test(x.thumb)]); });
  h.assert(found.length >= 8 && found.every((x) => /^blob:/.test(x[0]) && x[1] === 'function' && x[2]), 'search finds pink blobs: ' + found.length);
  h.assert.noErrors(page);
};

cases['phone: the creator fits at 390 px and 360 px with 44 px targets; no sideways scroll'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'phone');
  const id = await page.evaluate(() => window.LEStudioBlobs.insert('holo-loop'));
  await page.evaluate((lid) => window.LEStudioBlobs.edit(lid), id);
  await page.waitForFunction(() => !!document.querySelector('#sx-panel-body .sxb-randomise'), null, { timeout: 10000 });
  await page.waitForTimeout(400);
  h.assert(await h.noOverflow(page), 'no sideways scroll in the creator');
  const small = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .sxb-randomise, #sx-panel-body .sxb-shape-shuffle, #sx-panel-body .sxb-undo, #sx-panel-body .sxb-shape, #sx-panel-body .sxb-back')].filter((n) => { const r = n.getBoundingClientRect(); return r.width && (r.width < 43 || r.height < 43); }).map((n) => n.className));
  h.assert(!small.length, '44 px targets: ' + small.join(', '));
  await page.setViewportSize({ width: 360, height: 740 });
  await page.waitForTimeout(300);
  h.assert(await h.noOverflow(page), 'no sideways scroll at 360 px');
  await page.evaluate(() => { window.LEStudioBlobs.edit(null); });
  await h.openPanel(page, 'blobs');
  await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body .sxb-tile').length >= 100, null, { timeout: 10000 });
  h.assert(await h.noOverflow(page), 'no sideways scroll in the gallery');
  h.assert.noErrors(page);
};

/* ---------- Round 5: organic families, layers, stipple, shelves ---------- */
const live = (page, id) => page.evaluate((lid) => LE.blobs.clean(window.LEStudio.L(lid).gen), id);

cases['creator v2: family picker, lobes slider, Randomise keeps the family, layer looks, stipple, document colours, SVG'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  /* Two document colours for the "Document" chip. */
  await page.evaluate(() => { const c = window.LEStudio; c.studio().docColors = ['#123456', '#FEDCBA']; });
  const id = await page.evaluate(() => window.LEStudioBlobs.insert('blue-bean'));
  const g0 = await live(page, id);
  h.assert(g0.shape === 'bean' && Math.abs(g0.ar - 1.6) > 0.001, 'an organic preset arrives at its own aspect: ' + g0.ar);
  await page.evaluate((lid) => { window.LEStudio.scene.select([lid]); window.LEStudio.openPanel('edit'); }, id);
  await page.waitForFunction(() => !!document.querySelector('#sx-panel-body .sxb-panel .sxb-randomise'), null, { timeout: 8000 });
  /* The picker: 8 organic and 8 classic, the current one checked. */
  const pick = await page.evaluate(() => ({ heads: [...document.querySelectorAll('#sx-panel-body .sxb-shapes-h')].map((n) => n.textContent), n: document.querySelectorAll('#sx-panel-body .sxb-shape').length, on: document.querySelector('#sx-panel-body .sxb-shape[aria-checked="true"]').getAttribute('data-shape') }));
  h.assert(pick.n === 16 && pick.heads.join() === 'Organic,Classic' && pick.on === 'bean', 'family picker: ' + JSON.stringify(pick));
  /* Soft star: its Points slider (3-8). */
  await page.click('#sx-panel-body .sxb-shape[data-shape="star"]');
  await page.waitForFunction(() => !!document.querySelector('#sx-panel-body [data-le-help="blobs.control.lobes"]'), null, { timeout: 5000 });
  const lob = await page.evaluate(() => { const n = document.querySelector('#sx-panel-body [data-le-help="blobs.control.lobes"]'), i = n.querySelector('input'); return { text: n.textContent, min: i.min, max: i.max }; });
  h.assert(/Points/.test(lob.text) && lob.min === '3' && lob.max === '8', 'points slider: ' + JSON.stringify(lob));
  h.assert.equal((await live(page, id)).shape, 'star', 'shape switched');
  /* Randomise keeps the family (Keep shape family is on), one undo step each. */
  const u0 = await undoN(page);
  for (let i = 0; i < 4; i++) { await page.click('#sx-panel-body .sxb-randomise'); await page.waitForTimeout(80); }
  const shapes = await page.evaluate((lid) => window.LEStudio.L(lid).gen.shape, id);
  h.assert.equal(shapes, 'star', 'Randomise stayed a star');
  h.assert.equal(await undoN(page), u0 + 4, 'four undo steps');
  /* Layer looks: Echo adds outlines; None clears them. */
  await page.click('#sx-panel-body .sxb-look[data-look="echo"]');
  await page.waitForTimeout(150);
  let s = await live(page, id), svg = await page.evaluate((lid) => window.LEStudio.L(lid).svg, id);
  h.assert(s.fx && s.fx.echo === 3 && (svg.match(/fill="none" stroke=/g) || []).length >= 3, 'echo outlines: ' + JSON.stringify(s.fx));
  await page.click('#sx-panel-body .sxb-look[data-look="poster"]');
  await page.waitForTimeout(150);
  s = await live(page, id);
  h.assert(s.fx && !s.fx.echo && s.fx.ripple === 4 && s.fx.glitch === 1 && s.fx.sats === 2 && s.fx.geo === 2, 'poster look replaces the parts: ' + JSON.stringify(s.fx));
  await page.click('#sx-panel-body .sxb-look[data-look="none"]');
  await page.waitForTimeout(150);
  h.assert(!(await live(page, id)).fx, 'None clears the layers');
  /* A layer slider is one undo step. */
  const u1 = await undoN(page);
  await page.evaluate(() => {
    const input = document.querySelector('#sx-panel-body [data-le-help="blobs.layers.ripple"] input'); input.dispatchEvent(new Event('pointerdown'));
    for (const v of [2, 4, 5]) { input.value = v; input.dispatchEvent(new Event('input')); }
    input.dispatchEvent(new Event('change'));
  });
  await page.waitForTimeout(200);
  h.assert.equal(await undoN(page), u1 + 1, 'ripple slider drag: one undo step');
  h.assert.equal((await live(page, id)).fx.ripple, 5, 'ripples written');
  /* Stipple: grain on, then the noise type. */
  if (!(await page.evaluate(() => document.querySelector('#sx-panel-body .sxb-grain-on input').checked))) await page.evaluate(() => document.querySelector('#sx-panel-body .sxb-grain-on input').click());
  await page.waitForTimeout(100);
  await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .sxb-noise button')].find((b) => /Stipple/.test(b.textContent)).click());
  await page.waitForTimeout(150);
  s = await live(page, id); svg = await page.evaluate((lid) => window.LEStudio.L(lid).svg, id);
  h.assert(s.noise === 'stipple' && s.grain >= 50 && /<mask id="sm"/.test(svg), 'stipple on: ' + JSON.stringify([s.noise, s.grain]));
  /* Document colours chip. */
  await page.click('#sx-panel-body .sxb-pal-doc');
  await page.waitForTimeout(120);
  h.assert.equal((await live(page, id)).colors.join(), '#123456,#FEDCBA', 'document colours applied');
  h.assert.equal(await page.evaluate(() => document.querySelectorAll('#sx-panel-body .sxb-pal:not(.sxb-pal-doc)').length), 12, 'twelve colour chips');
  h.assert(await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .sxb-grad button')].some((b) => /Mesh/.test(b.textContent) && !b.hidden)), 'mesh glow offered');
  /* SVG: the page's markup at the layer size. */
  const file = await page.evaluate((lid) => window.LEStudioBlobs.svgFile(lid), id);
  const l = await page.evaluate((lid) => window.LEStudio.L(lid), id);
  h.assert(file.indexOf('width="' + Math.round(l.w) + '"') > 0 && file.replace(/ width="\d+" height="\d+"/, '') === l.svg, 'SVG file is the layer markup with its size');
  /* Every option is explained. */
  const help = await page.evaluate(async () => {
    const ids = new Set([...document.querySelectorAll('#sx-panel-body [data-le-help]')].map((n) => n.getAttribute('data-le-help')));
    const known = await fetch('../assets/data/help/blobs.json').then((r) => r.json());
    return [...ids].filter((i) => /^blobs\./.test(i) && !known[i]);
  });
  h.assert(!help.length, 'every v2 option explained: ' + help.join(', '));
  h.assert.noErrors(page);
};

cases['Elements v2: families as shelves with See all; search finds cloud, bean, grain, glitch, fluid'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  await h.openPanel(page, 'elements', { tab: 'blurry-blobs' });
  await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body .pk-page.is-top .sxb-shelf, #sx-panel-body .sxb-shelf').length >= 20, null, { timeout: 15000 });
  const titles = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .sxb-shelf')].map((s) => s.getAttribute('data-blob-group')));
  h.assert(titles[0] === 'fluid' && titles[1] === 'grainy' && titles.indexOf('beans') > 0 && titles.indexOf('rings') > titles.indexOf('beans'), 'new looks first: ' + titles.join(','));
  /* A shelf draws 3 or 4 real blobs when it scrolls into view. */
  await page.evaluate(() => document.querySelector('#sx-panel-body .sxb-shelf[data-blob-group="beans"]').scrollIntoView());
  await page.waitForFunction(() => { const n = document.querySelectorAll('#sx-panel-body .sxb-shelf[data-blob-group="beans"] .sxb-tile').length; return n >= 3 && n <= 4; }, null, { timeout: 8000 });
  /* See all: a page with the whole group. */
  await page.evaluate(() => { const s = document.querySelector('#sx-panel-body .sxb-shelf[data-blob-group="beans"]'); const b = [...s.querySelectorAll('button')].find((x) => /See all/i.test(x.textContent)); b.click(); });
  await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body .pk-page.is-top .sxb-tile').length === 12, null, { timeout: 8000 });
  /* Thumbnails load lazily: the first rows have pictures. */
  await page.waitForFunction(() => [...document.querySelectorAll('#sx-panel-body .pk-page.is-top .sxb-tile img')].slice(0, 3).every((i) => /^data:image\/svg/.test(i.src)), null, { timeout: 8000 });
  const n0 = await page.evaluate(() => window.LEStudio.doc().layers.length);
  await page.click('#sx-panel-body .pk-page.is-top .sxb-tile[data-blob="coral-kidney"]');
  await page.waitForTimeout(250);
  const d = await h.doc(page), last = d.layers[d.layers.length - 1];
  h.assert(d.layers.length === n0 + 1 && last.gen.preset === 'coral-kidney' && last.gen.shape === 'bean', 'a tile adds the blob');
  await page.click('#sx-panel-head .pk-back');
  await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body .pk-page.is-top .sxb-shelf, #sx-panel-body .sxb-shelf').length >= 20, null, { timeout: 8000 });
  /* The category's search (also used by the Elements home search). */
  const found = await page.evaluate(async () => {
    const cat = window.LE.elementsCategories.find((x) => x.id === 'blurry-blobs'), out = {};
    for (const w of ['cloud', 'bean', 'grain', 'glitch', 'fluid', 'peanut', 'heart', 'arch', 'stipple', 'ripple']) out[w] = (await cat.search(w, 50)).length;
    return out;
  });
  h.assert(Object.values(found).every((n) => n >= 3), 'search finds the new words: ' + JSON.stringify(found));
  h.assert.noErrors(page);
};

cases['export v2: a layered blob and a stippled blob, PNG matches the preview; PDF not empty; save and reopen keeps layers and noise'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  await h.need(page, ['export', 'design']);
  for (const preset of ['memphis-blob', 'grainy-blue-bean']) {
    const id = await page.evaluate((p) => { const c = window.LEStudio; c.doc().layers.filter((l) => l.gen).forEach((l) => c.scene.remove([l.id])); return window.LEStudioBlobs.insert(p); }, preset);
    await page.evaluate(() => window.LEStudio.scene.select([]));
    await page.waitForFunction((lid) => { const c = window.LEStudio.scene._svgCache[lid]; return !!(c && c.image); }, id, { timeout: 10000 });
    const r = await page.evaluate(async (lid) => {
      const c = window.LEStudio, l = c.L(lid), d = c.doc(), k = 0.5;
      const blob = await c.exportImage({ format: 'png', scale: k, dryRun: true });
      const bmp = await createImageBitmap(blob);
      const W = bmp.width, H = bmp.height, a = document.createElement('canvas'); a.width = W; a.height = H;
      const ax = a.getContext('2d'); ax.drawImage(bmp, 0, 0);
      const b = document.createElement('canvas'); b.width = W; b.height = H;
      const bx = b.getContext('2d'); bx.fillStyle = (d.background && d.background.color) || '#ffffff'; bx.fillRect(0, 0, W, H);
      bx.globalAlpha = l.opacity == null ? 1 : l.opacity;
      bx.drawImage(c.scene._svgCache[lid].image, l.x * k, l.y * k, l.w * k, l.h * k);
      /* Compare 8 x 8 cell averages (grain is per pixel; its density and colour must match). */
      const A = ax.getImageData(0, 0, W, H).data, Bp = bx.getImageData(0, 0, W, H).data, cell = 8;
      let diff = 0, cells = 0, ink = 0;
      for (let y = 0; y + cell <= H; y += cell) for (let x = 0; x + cell <= W; x += cell) {
        let sa = [0, 0, 0], sb = [0, 0, 0];
        for (let yy = 0; yy < cell; yy++) for (let xx = 0; xx < cell; xx++) { const i = ((y + yy) * W + x + xx) * 4; for (let ch = 0; ch < 3; ch++) { sa[ch] += A[i + ch]; sb[ch] += Bp[i + ch]; } if (A[i] + A[i + 1] + A[i + 2] < 700) ink++; }
        diff += (Math.abs(sa[0] - sb[0]) + Math.abs(sa[1] - sb[1]) + Math.abs(sa[2] - sb[2])) / (cell * cell * 3); cells++;
      }
      const pdf = await c.exportImage({ format: 'pdf', scale: k, dryRun: true });
      return { diff: diff / cells, ink: ink / (W * H), pdf: pdf.size };
    }, id);
    h.assert(r.ink > 0.05, preset + ': in the export ' + r.ink.toFixed(3));
    h.assert(r.diff < 4, preset + ': export matches the preview (cell mean difference ' + r.diff.toFixed(2) + ')');
    h.assert(r.pdf > 5000, preset + ': PDF not empty');
  }
  /* Round trip: both organic blobs keep fx, noise and lobes in .leproject and the design file. */
  const rt = await page.evaluate(async () => {
    const c = window.LEStudio;
    window.LEStudioBlobs.insert('memphis-blob');
    c.syncProject();
    const now = c.scene.toJSON();
    const file = await LE.project.exportFile(c.S.project, {});
    const p = await LE.project.importFile(new File([file], 'p.leproject'));
    const back = await LE.design.parse(LE.design.stringify(c.S.project, {}).text);
    const pick = (pg) => pg.layers.filter((l) => l.gen && l.gen.kind === 'blob').map((l) => ({ gen: LE.blobs.clean(l.gen), svg: l.svg }));
    return { now: pick(now), project: pick(p.pages[0]), design: pick(back.project.pages[0]) };
  });
  h.assert(rt.now.length === 2 && rt.now.some((x) => x.gen.noise === 'stipple') && rt.now.some((x) => x.gen.fx && x.gen.fx.glitch), 'a stippled and a layered blob');
  h.assert.equal(canon(rt.project), canon(rt.now), '.leproject keeps them');
  h.assert.equal(canon(rt.design.map((x) => x.gen)), canon(rt.now.map((x) => x.gen)), 'the design file keeps the settings');
  h.assert(await page.evaluate((list) => list.every((x) => LE.blobs.svg(x.gen) === x.svg), rt.project), 'saved markup = the settings drawn again');
  h.assert.noErrors(page);
};

cases['phone v2: layers and colour chips have 44 px targets; no sideways scroll at 360 px'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'phone');
  const id = await page.evaluate(() => window.LEStudioBlobs.insert('fluid-echo'));
  await page.evaluate((lid) => window.LEStudioBlobs.edit(lid), id);
  await page.waitForFunction(() => !!document.querySelector('#sx-panel-body .sxb-look'), null, { timeout: 10000 });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.waitForTimeout(400);
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  const small = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .sxb-look, #sx-panel-body .sxb-lc-sw, #sx-panel-body .sxb-shape, #sx-panel-body .sxb-svg')].filter((n) => { const r = n.getBoundingClientRect(); return r.width && (r.width < 43 || r.height < 43); }).map((n) => n.className));
  h.assert(!small.length, '44 px targets: ' + small.join(', '));
  h.assert.noErrors(page);
};

module.exports = cases;
