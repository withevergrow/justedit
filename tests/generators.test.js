'use strict';
/* Gradient Studio and Waves & shapes (le-gradients.js studio shapes, le-generators.js, le-studio-gradients.js,
   le-studio-generators.js): every gradient type and generator draws, grain changes the pixels, shuffles are seeded,
   a drag frame stays under 16 ms, settings live on the page or layer and survive save and load, selecting a layer
   reopens its editor, nothing loads before first use, and phones get the controls under the page. */

const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, key) => { o[key] = x[key]; return o; }, {}) : x));
const undoN = (page) => page.evaluate(() => window.LEStudio.scene._hist.undo.length);
const SPREAD = `(function (cv) {
  const x = cv.getContext('2d'), d = x.getImageData(0, 0, cv.width, cv.height).data;
  let n = 0, s = 0, s2 = 0;
  for (let i = 0; i < d.length; i += 4 * 7) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; n++; s += l; s2 += l * l; }
  const m = s / n; return Math.sqrt(Math.max(0, s2 / n - m * m));
})`;

async function blank(h, browser, base, viewport) {
  const page = await h.newDesign(browser, base, viewport || 'desktop', 'Instagram post');
  await page.evaluate(() => { try { localStorage.setItem('le-studio-coach', '"done"'); } catch (e) {} });
  await page.addStyleTag({ content: '.sx-coach{display:none!important}' });
  await h.need(page, ['background', 'gradients', 'generators']);
  await page.evaluate(() => window.LE.gradBoot.load(null));
  await page.waitForFunction(() => !!(window.LE.grad && window.LE.gen && window.LEStudioGradients && window.LEStudioGenerators), null, { timeout: 15000 });
  return page;
}

const cases = {};

cases['engine: every gradient type and generator renders at two sizes; grain changes pixels; seeded shuffles repeat'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  const r = await page.evaluate(async (SP) => {
    const spread = eval(SP), G = window.LE.grad, GN = window.LE.gen, out = { bad: [], types: G.allTypes.length, studio: G.studioTypes.length, presets: G.studioPresets.length, gens: GN.types.length };
    const stat = (px) => { let n = 0, s = 0, s2 = 0; for (let i = 0; i < px.length; i += 20) { const l = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]; n++; s += l; s2 += l * l; } const m = s / n; return Math.sqrt(Math.max(0, s2 / n - m * m)); };
    for (const t of G.allTypes) {
      const p = G.studioPresets.find((x) => x.type === t.id) || G.presets.find((x) => x.type === t.id);
      const a = stat(G.pixels(p.spec, 64, 48)), b = stat(G.pixels(p.spec, 360, 640));
      if (!(a > 2.5 && b > 2.5)) out.bad.push('gradient ' + t.id + ' ' + a.toFixed(1) + '/' + b.toFixed(1));
    }
    out.presetTypes = new Set(G.studioPresets.map((p) => p.type)).size;
    const raster = (svg, w, hh) => new Promise((res, rej) => { const im = new Image(); im.onload = () => { const cv = document.createElement('canvas'); cv.width = w; cv.height = hh; cv.getContext('2d').drawImage(im, 0, 0, w, hh); res(cv); }; im.onerror = rej; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
    out.sizes = {};
    for (const t of GN.types) {
      for (const sz of [[540, 540], [360, 640]]) {
        const spec = GN.defaults(t.id); spec.clear = false;
        const svg = GN.svg(spec, sz[0], sz[1]);
        const cv = await raster(svg, sz[0] / 2, sz[1] / 2);
        const sd = spread(cv);
        if (!(sd > 2)) out.bad.push('generator ' + t.id + ' ' + sz.join('x') + ' ' + sd.toFixed(1));
        out.sizes[t.id] = Math.max(out.sizes[t.id] || 0, svg.length);
      }
      if (t.controls.length < 3 || t.controls.length > 5) out.bad.push(t.id + ' has ' + t.controls.length + ' controls');
    }
    /* Grain: the same gradient with and without grain differs pixel by pixel; colour grain differs from mono. */
    const base = Object.assign({}, G.preset('st-mesh-iris').spec);
    const pix = async (s) => { const cv = await G.renderCanvas(s, 320, 320); return cv.getContext('2d').getImageData(0, 0, 320, 320).data; };
    const g0 = await pix(Object.assign({}, base, { grain: 0 })), g1 = await pix(Object.assign({}, base, { grain: 0.6 })), gc = await pix(Object.assign({}, base, { grain: 0.6, noise: 'color' }));
    let d01 = 0, d1c = 0;
    for (let i = 0; i < g0.length; i += 4) { d01 += Math.abs(g0[i] - g1[i]) + Math.abs(g0[i + 1] - g1[i + 1]); d1c += Math.abs(gc[i] - gc[i + 1]) - Math.abs(g1[i] - g1[i + 1]); }
    out.grainDiff = d01 / (g0.length / 4); out.colorGrain = d1c / (g0.length / 4);
    /* Dark backdrops still show grain (bright specks). */
    const dk = Object.assign({}, G.preset('st-spot-night').spec);
    const k0 = await pix(Object.assign({}, dk, { grain: 0 })), k1 = await pix(Object.assign({}, dk, { grain: 0.6 }));
    let dd = 0; for (let i = 0; i < k0.length; i += 4) dd += Math.abs(k0[i] - k1[i]) + Math.abs(k0[i + 2] - k1[i + 2]);
    out.darkGrain = dd / (k0.length / 4);
    /* Seeds: the same seed, the same result. */
    out.shuffle = JSON.stringify(G.shuffle(null, 4242)) === JSON.stringify(G.shuffle(null, 4242)) && JSON.stringify(G.shuffle(null, 4242)) !== JSON.stringify(G.shuffle(null, 4243));
    out.colours = JSON.stringify(G.randomColors(base, 77).colors) === JSON.stringify(G.randomColors(base, 77).colors);
    out.genSeed = GN.svg(GN.reseed(GN.defaults('blobscene'), 9), 500, 500) === GN.svg(GN.reseed(GN.defaults('blobscene'), 9), 500, 500) && GN.svg(GN.reseed(GN.defaults('blobscene'), 9), 500, 500) !== GN.svg(GN.reseed(GN.defaults('blobscene'), 10), 500, 500);
    out.shufflePixels = G.pixels(G.shuffle(null, 5), 40, 30).join() === G.pixels(G.shuffle(null, 5), 40, 30).join();
    /* Twenty shuffles: every one a studio shape, 2–6 colours, grain on, not muddy. */
    out.shuffles = [];
    for (let i = 1; i <= 20; i++) { const s = G.shuffle(null, i * 97); out.shuffles.push(G.studioTypes.some((t) => t.id === s.type) && s.colors.length >= 2 && s.colors.length <= 6 && s.grain >= 0.2 && stat(G.pixels(s, 48, 36)) > 2); }
    /* CSS where CSS can say it. */
    out.css = ['linear', 'radial', 'conic', 'mesh', 'blobs', 'spot'].map((t) => { const p = G.studioPresets.find((x) => x.type === t); const c = G.css(p.spec); return !!c && /^background: /.test(c) && /gradient\(/.test(c); });
    out.noCss = G.css(G.preset('st-swl-midnight').spec) === null;
    return out;
  }, SPREAD);
  h.assert(!r.bad.length, 'every type and generator draws: ' + r.bad.join(' | '));
  h.assert.equal(r.studio, 9, 'nine studio shapes');
  h.assert(r.types >= 24, 'all types: ' + r.types);
  h.assert(r.presets >= 40, '40+ studio looks: ' + r.presets);
  h.assert.equal(r.presetTypes, 9, 'looks cover every studio shape');
  h.assert(r.gens >= 13, 'thirteen generators: ' + r.gens);
  Object.keys(r.sizes).forEach((k) => h.assert(r.sizes[k] < 190000, k + ' stays under the 200 KB SVG limit: ' + r.sizes[k]));
  h.assert(r.grainDiff > 3, 'grain changes the pixels: ' + r.grainDiff.toFixed(2));
  h.assert(r.colorGrain > 1, 'colour grain varies the channels: ' + r.colorGrain.toFixed(2));
  h.assert(r.darkGrain > 2, 'grain shows on a dark backdrop: ' + r.darkGrain.toFixed(2));
  h.assert(r.shuffle && r.colours && r.genSeed && r.shufflePixels, 'fixed seeds repeat exactly: ' + JSON.stringify([r.shuffle, r.colours, r.genSeed, r.shufflePixels]));
  h.assert(r.shuffles.every(Boolean), 'shuffles stay tasteful: ' + JSON.stringify(r.shuffles));
  h.assert(r.css.every(Boolean), 'CSS for linear, radial, conic, mesh, blobs, glow: ' + JSON.stringify(r.css));
  h.assert(r.noCss, 'no CSS where CSS cannot draw it');
  h.assert.noErrors(page);
};

cases['performance: a drag frame at preview size draws in under 16 ms for every studio shape'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  const r = await page.evaluate(() => {
    const G = window.LE.grad, c = window.LEStudio, out = {};
    const rect = c.scene.pageRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.round(rect.width * dpr), ph = Math.round(rect.height * dpr);
    const cv = document.createElement('canvas'); cv.width = pw; cv.height = ph;
    const x = cv.getContext('2d');
    G.drag(true);
    for (const t of G.studioTypes) {
      const p = G.studioPresets.find((q) => q.type === t.id), times = [];
      for (let i = 0; i < 7; i++) {
        const s = Object.assign({}, p.spec, { angle: (p.spec.angle || 0) + i * 7 + 1, spread: Math.min(1, (p.spec.spread || 0.5) + i * 0.01) });
        const t0 = performance.now();
        G.paint(x, s, pw, ph, { preview: true, slot: 'perf' });
        times.push(performance.now() - t0);
      }
      times.sort((a, b) => a - b);
      out[t.id] = Math.round(times[3] * 10) / 10;
    }
    G.drag(false);
    out._size = pw + 'x' + ph;
    return out;
  });
  const slow = Object.keys(r).filter((k) => k !== '_size' && !(r[k] < 16));
  h.assert(!slow.length, 'median drag frame under 16 ms at ' + r._size + ': ' + JSON.stringify(r));
  h.assert.noErrors(page);
};

cases['layers: tiles apply in one undo step; gradient layer and generated graphics keep their settings through save and load; selecting reopens the editor'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  await h.need(page, ['design']);
  /* A studio look on the page: one undo step. */
  let u0 = await undoN(page);
  await page.evaluate(() => window.LEStudioGradients.applyPage(LE.grad.preset('st-blob-chroma').spec));
  h.assert.equal(await undoN(page), u0 + 1, 'one undo step for a look');
  /* As a layer: a page-sized shape filled with the gradient. */
  const gid = await page.evaluate(() => { const s = Object.assign({}, LE.grad.preset('st-swl-midnight').spec, { grain: 0.44, grainSize: 1.5, noise: 'color', vignette: 0.3, warp: 0.2 }); return window.LEStudioGradients.addLayer(s); });
  const gl = await page.evaluate((id) => window.LEStudio.L(id), gid);
  h.assert(gl && gl.type === 'shape' && gl.fill.type === 'rich' && gl.fill.gradient.type === 'swirl' && gl.w === 1080 && gl.h === 1080, 'gradient layer at page size: ' + JSON.stringify(gl && gl.fill).slice(0, 120));
  h.assert(gl.fill.gradient.grainSize === 1.5 && gl.fill.gradient.noise === 'color' && gl.fill.gradient.vignette === 0.3, 'studio settings kept on the layer');
  /* Waves as the background: the bottom layer, locked, one undo step; then an element. */
  u0 = await undoN(page);
  const wid = await page.evaluate(() => window.LEStudioGenerators.apply('waves'));
  h.assert.equal(await undoN(page), u0 + 1, 'one undo step for a generator tile');
  const d1 = await h.doc(page);
  h.assert(d1.layers[0].id === wid && d1.layers[0].locked && d1.layers[0].gen.role === 'bg' && d1.layers[0].gen.type === 'waves', 'waves at the back, locked');
  h.assert(/<svg/.test(d1.layers[0].svg) && d1.layers[0].w === 1080, 'its SVG at page size');
  h.assert.equal(d1.background.type, 'color', 'the page takes the backdrop colour');
  const eid = await page.evaluate(() => { const s = LE.gen.defaults('blob'); s.p.points = 8; s.p.wobble = 70; s.colors = ['#FFFFFF', '#2D6CFF', '#F04BA0']; return window.LEStudioGenerators.addElement(s); });
  /* A slider drag in the editor is one undo step. */
  await page.evaluate(() => window.LEStudioGenerators.edit(window.LEStudioGenerators.background()));
  await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body .sxw-panel .sx-slider').length >= 3, null, { timeout: 10000 });
  u0 = await undoN(page);
  await page.evaluate(() => {
    const row = [...document.querySelectorAll('#sx-panel-body .sx-slider')].find((n) => n.getAttribute('data-le-help') === 'gen.control.layers');
    const input = row.querySelector('input'); input.dispatchEvent(new Event('pointerdown'));
    for (const v of [6, 7, 8]) { input.value = v; input.dispatchEvent(new Event('input')); }
    input.dispatchEvent(new Event('change'));
  });
  await page.waitForTimeout(200);
  h.assert.equal(await undoN(page), u0 + 1, 'one undo step for the slider drag');
  h.assert.equal(await page.evaluate((id) => window.LEStudio.L(id).gen.p.layers, wid), 8, 'slider wrote the setting');
  /* Save and load: .leproject and the open design format keep every setting. */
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
  const gens = (pg) => pg.layers.filter((l) => l.gen).map((l) => ({ gen: l.gen, svg: l.svg.length > 100 }));
  const fills = (pg) => pg.layers.filter((l) => l.fill && l.fill.type === 'rich').map((l) => l.fill.gradient);
  h.assert.equal(gens(rt.now).length, 2, 'two generated layers');
  h.assert.equal(canon(gens(rt.project)), canon(gens(rt.now)), '.leproject keeps the generator settings');
  h.assert.equal(canon(fills(rt.project)), canon(fills(rt.now)), '.leproject keeps the gradient layer settings');
  h.assert.equal(canon(gens(rt.design).map((g) => g.gen)), canon(gens(rt.now).map((g) => g.gen)), 'design file keeps the generator settings');
  /* Reopen: load the saved project into the studio, select the element: its editor shows its values. */
  await page.evaluate(async () => {
    const c = window.LEStudio;
    const blob = await LE.project.exportFile(c.S.project, {});
    const p = await LE.project.importFile(new File([blob], 'p.leproject'));
    c.scene.load(p.pages[0]);
  });
  await page.waitForTimeout(300);
  await page.evaluate((id) => { window.LEStudio.scene.select([id]); window.LEStudio.openPanel('edit'); }, eid);
  await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body .sxw-panel .sx-slider').length >= 3, null, { timeout: 10000 });
  const shown = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .sxw-panel .sx-slider')].map((n) => [n.getAttribute('data-le-help'), Number(n.querySelector('input').value)]));
  h.assert(shown.some((s) => s[0] === 'gen.control.points' && s[1] === 8) && shown.some((s) => s[0] === 'gen.control.wobble' && s[1] === 70), 'the element reopens with its settings: ' + JSON.stringify(shown));
  h.assert(await page.evaluate(() => !!document.querySelector('[data-cmd="genEdit"]')), 'Edit shapes on its toolbar');
  /* Selecting the gradient layer opens the gradient editor on its fill, with its values. */
  await page.evaluate((id) => { window.LEStudio.scene.select([id]); window.LEStudio.openPanel('edit'); }, gid);
  await page.waitForFunction(() => !!document.querySelector('#sx-panel-body .sxg-in-edit .sxg-ed-top'), null, { timeout: 10000 });
  const gs = await page.evaluate(() => {
    const val = (k) => { const n = [...document.querySelectorAll('#sx-panel-body .sx-slider')].find((x) => x.getAttribute('data-le-help') === 'gradients.control.' + k); return n ? Number(n.querySelector('input').value) : null; };
    return { grain: val('grain'), size: val('grainSize'), vig: val('vignette'), type: (document.querySelector('.sxg-type[aria-checked="true"]') || {}).getAttribute && document.querySelector('.sxg-type[aria-checked="true"]').getAttribute('data-type') };
  });
  h.assert(gs.grain === 44 && gs.size === 150 && gs.vig === 30 && gs.type === 'swirl', 'gradient layer reopens with its settings: ' + JSON.stringify(gs));
  /* Choosing another background replaces the generated one in the same step. */
  u0 = await undoN(page);
  await page.evaluate(() => window.LEStudioGradients.applyPage(LE.grad.preset('st-mesh-iris').spec));
  const d2 = await h.doc(page);
  h.assert(!d2.layers.some((l) => l.gen && l.gen.role === 'bg'), 'the waves background made way for the gradient');
  h.assert.equal(await undoN(page), u0 + 1, 'in one undo step');
  h.assert.noErrors(page);
};

cases['panels: Gradients & generators opens on live tiles; every control explained; Elements categories registered'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  await h.openPanel(page, 'background', { tab: 'gradients' });
  await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body .sxs-grid .sxg-tile').length >= 9 && document.querySelectorAll('#sx-panel-body .sxw-sec .sxw-tile').length >= 13, null, { timeout: 15000 });
  await page.waitForFunction(() => [...document.querySelectorAll('.sxs-grid .sxg-art')].filter((n) => /url\(/.test(n.style.backgroundImage)).length >= 6, null, { timeout: 20000 });
  /* Show all: every look as a tile. */
  await page.evaluate(() => document.querySelector('.sxs-more').click());
  const all = await page.evaluate(() => document.querySelectorAll('.sxs-grid .sxg-tile').length);
  h.assert(all >= 40, 'all looks listed: ' + all);
  /* A tap applies, a second tap opens the editor. */
  await page.evaluate(() => document.querySelector('.sxs-grid .sxg-tile[data-id="st-aur-forest"]').click());
  await page.waitForTimeout(200);
  h.assert.equal((await h.doc(page)).background.spec.id, 'st-aur-forest', 'look on the page');
  await page.evaluate(() => document.querySelector('.sxs-grid .sxg-tile[data-id="st-aur-forest"]').click());
  await page.waitForFunction(() => !!document.querySelector('#sx-panel-body .sxg-ed-top'), null, { timeout: 8000 });
  /* Colours: add, remove and reorder are one undo step each. */
  const before = (await h.doc(page)).background.spec.colors;
  let u0 = await undoN(page);
  await page.evaluate(() => document.querySelector('.sxc-add') && document.querySelector('.sxc-add').click());
  await page.waitForTimeout(200);
  await page.evaluate(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); const p = document.querySelector('#sx-pop'); if (p && window.LEStudio.closePop) window.LEStudio.closePop(); });
  let cols = (await h.doc(page)).background.spec.colors;
  h.assert.equal(cols.length, before.length + 1, 'a colour added');
  h.assert.equal(await undoN(page), u0 + 1, 'adding is one undo step');
  await page.evaluate(() => { const sw = document.querySelectorAll('.sxc-sw')[0]; sw.focus(); sw.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true })); });
  await page.waitForTimeout(150);
  const moved = (await h.doc(page)).background.spec.colors;
  h.assert(moved[1] === cols[0] && moved[0] === cols[1], 'Alt+arrow reorders: ' + JSON.stringify([cols.slice(0, 2), moved.slice(0, 2)]));
  await page.evaluate(() => document.querySelectorAll('.sxc-x')[0].click());
  await page.waitForTimeout(150);
  h.assert.equal((await h.doc(page)).background.spec.colors.length, cols.length - 1, 'a colour removed');
  /* Shuffle and random colours. */
  const s0 = (await h.doc(page)).background.spec;
  await page.evaluate(() => [...document.querySelectorAll('.sxg-col-acts .sx-chip')].find((b) => /Random colours/.test(b.textContent)).click());
  await page.waitForTimeout(150);
  const s1 = (await h.doc(page)).background.spec;
  h.assert(s1.type === s0.type && s1.colors.join() !== s0.colors.join(), 'random colours only changes the colours');
  await page.evaluate(() => document.querySelector('.sxg-shuffle').click());
  await page.waitForTimeout(150);
  h.assert((await h.doc(page)).background.spec.seed !== s1.seed, 'shuffle gives a new look');
  /* Grain controls: size, mono or colour, vignette, warp; values shown; double-click resets. */
  const ctl = await page.evaluate(() => ['warp', 'grain', 'grainSize', 'vignette', 'noise'].map((k) => !!document.querySelector('#sx-panel-body [data-le-help="gradients.control.' + k + '"]')));
  h.assert(ctl.every(Boolean), 'warp, grain, grain size, noise and vignette controls: ' + JSON.stringify(ctl));
  await page.evaluate(() => [...document.querySelectorAll('.sxg-noise button')].find((b) => /Colour/.test(b.textContent)).click());
  await page.waitForTimeout(150);
  h.assert.equal((await h.doc(page)).background.spec.noise, 'color', 'colour grain set');
  await page.evaluate(() => { const n = document.querySelector('[data-le-help="gradients.control.vignette"]'); const i = n.querySelector('input'); i.value = 55; i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change')); });
  await page.waitForTimeout(150);
  const vig = await page.evaluate(() => document.querySelector('[data-le-help="gradients.control.vignette"] output').textContent);
  h.assert.equal(vig, '55%', 'the value is shown');
  await page.evaluate(() => document.querySelector('[data-le-help="gradients.control.vignette"] label').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
  await page.waitForTimeout(150);
  h.assert.equal((await h.doc(page)).background.spec.vignette, 0, 'double-click resets');
  /* Copy CSS works for this shape or says why not; PNG download at page size. */
  const dl = await h.capture(page, () => page.evaluate(() => document.querySelector('.sxg-png').click()));
  const info = h.imageInfo(dl.buf);
  h.assert(info.type === 'png' && info.w === 1080 && info.h === 1080, 'PNG at page size: ' + JSON.stringify(info));
  /* Every option in the editor and the generators panel is explained, and every explainer exists. */
  const helpIds = await page.evaluate(async () => {
    const ids = new Set([...document.querySelectorAll('#sx-panel-body [data-le-help]')].map((n) => n.getAttribute('data-le-help')));
    window.LEStudioGenerators.edit(window.LEStudioGenerators.apply('lowpoly'));
    await new Promise((r) => setTimeout(r, 600));
    document.querySelectorAll('#sx-panel-body [data-le-help]').forEach((n) => ids.add(n.getAttribute('data-le-help')));
    const sliders = [...document.querySelectorAll('#sx-panel-body .sx-slider')].every((n) => n.closest('[data-le-help]'));
    const files = await Promise.all(['gradients.json', 'generators.json', 'background.json', 'core.json'].map((f) => fetch('../assets/data/help/' + f).then((r) => r.json()).catch(() => ({}))));
    const known = Object.assign({}, ...files);
    const genCtl = [].concat(...LE.gen.types.map((t) => t.controls.map((k) => 'gen.control.' + k[0])));
    return { missing: [...ids].filter((i) => !known[i] && /^(gen|gradients)\./.test(i)), sliders, genMissing: genCtl.filter((i) => !known[i]), typesMissing: LE.gen.types.map((t) => 'gen.type.' + t.id).concat(LE.grad.studioTypes.map((t) => 'gradients.type.' + t.id)).filter((i) => !known[i]) };
  });
  h.assert(!helpIds.missing.length, 'every help id has an entry: ' + helpIds.missing.join(', '));
  h.assert(!helpIds.genMissing.length && !helpIds.typesMissing.length, 'every generator control and type explained: ' + helpIds.genMissing.concat(helpIds.typesMissing).join(', '));
  h.assert(helpIds.sliders, 'every slider explained');
  /* The Elements landing reads these. */
  const cats = await page.evaluate(() => (window.LE.elementsCategories || []).map((c) => [c.id, c.title, typeof c.open, /<svg/.test(c.icon)]));
  h.assert(cats.some((c) => c[0] === 'generators' && c[1] === 'Waves & shapes' && c[2] === 'function' && c[3]) && cats.some((c) => c[0] === 'gradients' && c[2] === 'function'), 'Elements categories: ' + JSON.stringify(cats));
  await page.evaluate(() => window.LE.elementsCategories.find((c) => c.id === 'generators').open(window.LEStudio));
  await page.waitForFunction(() => window.LEStudio.S.panel === 'generate', null, { timeout: 8000 });
  h.assert.noErrors(page);
};

cases['loading: nothing of the studio or generators loads before first use'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  const urls = [];
  page.on('request', (r) => urls.push(r.url()));
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.waitForTimeout(2500);
  /* The help texts (assets/data/help/*.json) are fetched by the help system after the first paint, for every area alike. */
  const hit = urls.filter((u) => /le-generators\.js|le-studio-generators\.js|studio-generators\.css|le-gradients\.js|le-studio-gradients\.js/.test(u));
  h.assert(!hit.length, 'no first-load bytes: ' + hit.join(', '));
  h.assert(await page.evaluate(() => (window.LE.elementsCategories || []).length >= 2), 'categories are there without loading the modules');
  h.assert.noErrors(page);
};

cases['phone: the editors sit under the page as a sheet; no sideways scroll'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'phone');
  await page.evaluate(() => window.LEStudioGradients.applyPage(LE.grad.preset('st-swl-candy').spec));
  await page.evaluate(() => window.LEStudioGradients.edit('page'));
  await page.waitForFunction(() => !!document.querySelector('#sx-panel-body .sxg-ed-top'), null, { timeout: 10000 });
  await page.waitForTimeout(500);
  const g = await page.evaluate(() => { const p = document.getElementById('sx-panel').getBoundingClientRect(), r = window.LEStudio.scene.pageRect(); return { panelTop: p.top, pageTop: r.top, w: p.width, vw: window.innerWidth }; });
  h.assert(g.panelTop > g.pageTop && g.w <= g.vw + 1, 'controls below the page: ' + JSON.stringify(g));
  h.assert(await h.noOverflow(page), 'no sideways scroll in the gradient editor');
  const small = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .sxc-sw, #sx-panel-body .sxc-add, #sx-panel-body .sxg-shuffle')].filter((n) => { const r = n.getBoundingClientRect(); return r.width && (r.width < 43 || r.height < 43); }).length);
  h.assert.equal(small, 0, 'colour swatches and shuffle are 44px targets');
  await page.evaluate(() => window.LEStudioGenerators.edit(window.LEStudioGenerators.apply('peaks')));
  await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body .sxw-panel .sx-slider').length >= 3, null, { timeout: 10000 });
  h.assert(await h.noOverflow(page), 'no sideways scroll in Waves & shapes');
  h.assert.noErrors(page);
};

module.exports = cases;
