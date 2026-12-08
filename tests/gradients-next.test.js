'use strict';
/* Rich gradients (le-gradients.js, le-studio-gradients.js): twenty shapes drawn natively at any size, 100 palettes,
   134 ready-made gradients, the Background → Gradient gallery and editor, fills for shapes and text. All of it plain data
   in the document: saved, reopened, exported. The classic gradients keep working. */

const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, key) => { o[key] = x[key]; return o; }, {}) : x));
const bg = (page) => page.evaluate(() => window.LEStudio.scene.toJSON().background);
const undoN = (page) => page.evaluate(() => window.LEStudio.scene._hist.undo.length);

async function blank(h, browser, base, viewport) {
  const page = await h.newDesign(browser, base, viewport || 'desktop', 'Instagram post');
  await page.evaluate(() => { try { localStorage.setItem('le-studio-coach', '"done"'); } catch (e) {} });
  await page.addStyleTag({ content: '.sx-coach{display:none!important}' });
  await h.need(page, ['background', 'gradients']);
  await page.evaluate(() => window.LE.gradBoot.load(null));
  await page.waitForFunction(() => !!(window.LE.grad && window.LEStudioGradients), null, { timeout: 15000 });
  return page;
}
async function gradientsTab(h, page) {
  await h.openPanel(page, 'background', { tab: 'gradients' });
  await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body .sxg-featured .sxg-tile').length >= 12, null, { timeout: 15000 });
}
/* Luminance spread of a canvas (0–255): a blank or flat picture is near 0. */
const SPREAD = `(function (cv) {
  const x = cv.getContext('2d'), d = x.getImageData(0, 0, cv.width, cv.height).data;
  let n = 0, s = 0, s2 = 0;
  for (let i = 0; i < d.length; i += 4 * 7) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; n++; s += l; s2 += l * l; }
  const m = s / n; return Math.sqrt(Math.max(0, s2 / n - m * m));
})`;

const cases = {};

cases['engine: every type renders a rich, non-blank picture at small and large sizes; 100 harmonious palettes; 120+ presets'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  const r = await page.evaluate(() => {
    const G = window.LE.grad, out = { types: G.types.length, palettes: G.palettes.length, presets: G.presets.length, featured: G.featured.length, bad: [], harmony: [], cats: {} };
    const stat = (px) => { let n = 0, s = 0, s2 = 0, hue = new Set(); for (let i = 0; i < px.length; i += 4 * 5) { const l = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]; n++; s += l; s2 += l * l; hue.add((px[i] >> 5) * 64 + (px[i + 1] >> 5) * 8 + (px[i + 2] >> 5)); } const m = s / n; return { sd: Math.sqrt(Math.max(0, s2 / n - m * m)), tones: hue.size }; };
    G.types.forEach((t) => {
      const p = G.presets.find((x) => x.type === t.id);
      if (!p) { out.bad.push(t.id + ' has no preset'); return; }
      const small = stat(G.pixels(p.spec, 48, 36)), big = stat(G.pixels(p.spec, 1000, 750));
      if (!(small.sd > 2.5 && big.sd > 2.5 && big.tones >= 6)) out.bad.push(t.id + ' ' + JSON.stringify([small, big]));
      const tall = stat(G.pixels(p.spec, 90, 160));
      if (!(tall.sd > 2.5)) out.bad.push(t.id + ' tall ' + JSON.stringify(tall));
    });
    G.palettes.forEach((p) => { if (p.colors.length < 3 || p.colors.length > 6) out.bad.push(p.id + ' has ' + p.colors.length + ' colours'); if (G.harmony(p.colors) < 0.9) out.harmony.push(p.id); out.cats[p.cat] = (out.cats[p.cat] || 0) + 1; });
    out.ids = new Set(G.palettes.map((p) => p.id)).size === G.palettes.length && new Set(G.presets.map((p) => p.id)).size === G.presets.length;
    out.presetTypes = new Set(G.presets.map((p) => p.type)).size;
    out.deterministic = G.pixels(G.preset('mesh-champagne').spec, 64, 48).join(',') === G.pixels(G.preset('mesh-champagne').spec, 64, 48).join(',');
    /* OKLab mixing with chroma kept: blue to orange stays vivid at the midpoint. */
    const A = G.lab('#1E5BFF'), B = G.lab('#FF8A1E'), M = G.mixLab(A, B, 0.5), c = (x) => Math.hypot(x[1], x[2]);
    out.midChroma = c(M) / ((c(A) + c(B)) / 2);
    return out;
  });
  h.assert.equal(r.types, 20, 'twenty gradient types');
  h.assert.equal(r.palettes, 100, '100 palettes');
  h.assert(r.presets >= 120, '120+ ready-made gradients: ' + r.presets);
  h.assert.equal(r.featured, 12, '12 featured');
  h.assert.equal(r.presetTypes, 20, 'presets cover every type');
  h.assert(r.ids, 'unique palette and preset ids');
  h.assert(!r.bad.length, 'non-blank renders, 3–6 colours per palette: ' + r.bad.join(' | '));
  h.assert(!r.harmony.length, 'no muddy midpoints: ' + r.harmony.join(','));
  h.assert(Object.keys(r.cats).length >= 12, 'palette categories: ' + JSON.stringify(r.cats));
  h.assert(r.deterministic, 'same spec, same pixels');
  h.assert(r.midChroma > 0.85, 'chroma kept at the midpoint: ' + r.midChroma.toFixed(2));
  /* On the page, through the scene, preview and export. */
  const sc = await page.evaluate(async (SP) => {
    const spread = eval(SP), c = window.LEStudio, G = window.LE.grad, out = {};
    for (const id of ['aurora-north', 'dunes-desert', 'orbs-sapphire', 'metal-gold']) {
      window.LEStudioGradients.applyPage(G.preset(id).spec);
      const cv = await c.scene.render(0.25, { includeBackground: true });
      const big = await c.scene.render(2, { includeBackground: true });
      out[id] = [spread(cv), spread(big), big.width];
    }
    return out;
  }, SPREAD);
  Object.keys(sc).forEach((k) => { h.assert(sc[k][0] > 4 && sc[k][1] > 4, k + ' renders through the scene: ' + JSON.stringify(sc[k])); h.assert.equal(sc[k][2], 2160, k + ' exports at 2x'); });
  h.assert.noErrors(page);
};

cases['format: page background, shape and text fills round-trip through .leproject and the open design format'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  await h.need(page, ['design']);
  const rt = await page.evaluate(async () => {
    const c = window.LEStudio, G = window.LE.grad;
    const spec = G.withPalette(G.preset('mesh-spectrum').spec, G.palette('golden-hour').colors, 'golden-hour');
    spec.points = G.meshPoints(spec); spec.points[0].x = 0.31; spec.points[0].y = 0.77;
    window.LEStudioGradients.applyPage(spec);
    const sid = c.scene.add({ type: 'shape', shape: 'rect', x: 100, y: 100, w: 400, h: 300, fill: { type: 'solid', color: '#000000' } });
    const tid = c.scene.add({ type: 'text', text: 'Gilded', x: 100, y: 500, w: 600, h: 160, size: 120, weight: 800 });
    window.LEStudioGradients.applyFill([sid, tid], G.preset('metal-gold').spec);
    c.syncProject();
    const now = c.scene.toJSON();
    const blob = await LE.project.exportFile(c.S.project, {});
    const p = await LE.project.importFile(new File([blob], 'p.leproject'));
    const text = LE.design.stringify(c.S.project, {}).text;
    const back = await LE.design.parse(text);
    const json = JSON.parse(text);
    /* Hostile input is cleaned: unknown type, out-of-range numbers, script in a colour, too many points. */
    const dirty = LE.Scene.richOf({ kind: 'rich', type: 'nope', colors: ['#fff', 'javascript:alert(1)', '#000'], angle: 9999, spread: 7, soft: -3, grain: 2, scale: 99, seed: -5, points: Array.from({ length: 20 }, () => ({ x: 4, y: -1, color: '<b>' })), name: '<img onerror=x>' });
    return {
      now, project: p.pages[0], design: back.project.pages[0], errors: back.errors || [], json: json.pages[0],
      fb: now.background.colors, dirty
    };
  });
  const lay = (pg) => pg.layers.filter((l) => l.fill && l.fill.type === 'rich').map((l) => l.fill);
  h.assert.equal(rt.now.background.spec.kind, 'rich', 'page carries the rich spec');
  h.assert.equal(rt.now.background.type, 'gradient', 'plain-gradient fallback type');
  h.assert(rt.fb && rt.fb.length >= 2, 'fallback colours for other readers');
  h.assert.equal(rt.now.background.spec.points[0].x, 0.31, 'mesh points kept');
  h.assert.equal(canon(rt.project.background), canon(rt.now.background), '.leproject keeps the page gradient');
  h.assert.equal(canon(lay(rt.project)), canon(lay(rt.now)), '.leproject keeps the fills');
  h.assert.equal(canon(rt.design.background.spec), canon(rt.now.background.spec), 'design file keeps the page gradient');
  h.assert.equal(canon(lay(rt.design)), canon(lay(rt.now)), 'design file keeps the fills');
  h.assert.equal(lay(rt.now).length, 2, 'shape and text both filled');
  h.assert.equal(rt.json.background.spec.kind, 'rich', 'design JSON has the spec');
  h.assert(!rt.errors.length, 'no read errors: ' + JSON.stringify(rt.errors).slice(0, 200));
  const d = rt.dirty;
  h.assert(d && d.type === 'mesh' && d.colors.length === 2 && d.angle === 360 && d.spread === 1 && d.soft === 0 && d.grain === 1 && d.scale === 4 && d.seed === 1, 'hostile values clamped: ' + JSON.stringify(d).slice(0, 200));
  /* Gradient Studio (round 3) raised the mesh to twelve points. */
  h.assert(d.points.length === 12 && d.points.every((p) => p.x === 1 && p.y === 0 && /^#/.test(p.color)), 'points clamped and capped');
  h.assert(!/[<>]/.test(d.name), 'name has no markup');
  h.assert.noErrors(page);
};

cases['export: PNG and PDF contain the gradient, shape and text fills drawn at export size'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  const r = await page.evaluate(async (SP) => {
    const spread = eval(SP), c = window.LEStudio, G = window.LE.grad;
    window.LEStudioGradients.applyPage(G.preset('silk-champagne').spec);
    const sid = c.scene.add({ type: 'shape', shape: 'ellipse', x: 340, y: 340, w: 400, h: 400, fill: { type: 'solid', color: '#ffffff' } });
    window.LEStudioGradients.applyFill([sid], G.preset('holo-pastel').spec);
    const png = await c.exportImage({ format: 'png', scale: 1, dryRun: true });
    const img = await createImageBitmap(png);
    const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; cv.getContext('2d').drawImage(img, 0, 0);
    const x = cv.getContext('2d');
    const centre = x.getImageData(540, 540, 1, 1).data, corner = x.getImageData(20, 20, 1, 1).data;
    /* PDF: the canvases handed to the PDF writer carry the gradient. */
    let pdfSpread = -1, pdfW = 0;
    const ready = LE.pdf && LE.pdf.fromImages ? Promise.resolve() : LE.lazy('../assets/js/le-pdf.js');
    await ready;
    const orig = LE.pdf.fromImages;
    LE.pdf.fromImages = function (canvases, o) { pdfSpread = spread(canvases[0]); pdfW = canvases[0].width; return orig.call(this, canvases, o); };
    const pdf = await c.exportImage({ format: 'pdf', scale: 1, dryRun: true });
    LE.pdf.fromImages = orig;
    const head = new Uint8Array(await pdf.slice(0, 5).arrayBuffer());
    return { w: img.width, h: img.height, spread: spread(cv), centre: Array.from(centre), corner: Array.from(corner), pdfSpread, pdfW, pdfSize: pdf.size, pdfMagic: String.fromCharCode.apply(null, head) };
  }, SPREAD);
  h.assert.equal(r.w, 1080, 'PNG width');
  h.assert(r.spread > 8, 'PNG shows the gradient: ' + r.spread.toFixed(1));
  h.assert(Math.abs(r.centre[0] - r.corner[0]) + Math.abs(r.centre[2] - r.corner[2]) > 20, 'shape fill differs from the page: ' + r.centre + ' vs ' + r.corner);
  h.assert(!(r.centre[0] > 250 && r.centre[1] > 250 && r.centre[2] > 250), 'shape is filled with the gradient, not left white');
  h.assert.equal(r.pdfMagic, '%PDF-', 'PDF written');
  h.assert(r.pdfSpread > 8 && r.pdfW === 1080, 'PDF page carries the gradient: ' + r.pdfSpread);
  h.assert(r.pdfSize > 20000, 'PDF has the picture: ' + r.pdfSize);
  h.assert.noErrors(page);
};

cases['gallery: featured first, every type in a fold, live tiles; one tap applies (one undo); palette dropdown recolours'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  await gradientsTab(h, page);
  const g = await page.evaluate(() => ({
    featured: document.querySelectorAll('.sxg-featured .sxg-tile').length,
    folds: [...document.querySelectorAll('#sx-panel-body details.sxg-fold')].map((d) => d.getAttribute('data-le-fold')),
    classic: !!document.querySelector('#sx-panel-body details.sxb-classic'),
    helped: [...document.querySelectorAll('#sx-panel-body .sxg-tile, #sx-panel-body details.sxg-fold')].every((n) => !!n.getAttribute('data-le-help'))
  }));
  h.assert.equal(g.featured, 12, '12 featured tiles');
  h.assert.equal(g.folds.length, 20, 'a fold per type: ' + g.folds.length);
  h.assert(g.classic, 'classic gradients fold');
  h.assert(g.helped, 'every tile and fold explained');
  /* Live previews arrive from the engine. */
  await page.waitForFunction(() => [...document.querySelectorAll('.sxg-featured .sxg-art')].filter((n) => /url\(/.test(n.style.backgroundImage)).length >= 6, null, { timeout: 20000 });
  /* Open a fold: its tiles appear and render. */
  await page.evaluate(() => { const d = document.querySelector('details[data-le-fold="gradients-ribbons"]'); d.open = true; d.scrollIntoView(); });
  await page.waitForFunction(() => document.querySelectorAll('details[data-le-fold="gradients-ribbons"] .sxg-tile').length >= 5, null, { timeout: 8000 });
  const total = await page.evaluate(() => { document.querySelectorAll('#sx-panel-body details.sxg-fold').forEach((d) => { d.open = true; }); return new Promise((r) => setTimeout(() => r(document.querySelectorAll('#sx-panel-body .sxg-fold .sxg-tile').length), 300)); });
  h.assert(total >= 120, 'all ready-made gradients in the folds: ' + total);
  /* One tap applies to the page, one undo step; a second tap opens the editor. */
  const u0 = await undoN(page);
  await page.evaluate(() => document.querySelector('.sxg-featured .sxg-tile[data-id="aurora-north"]').click());
  await page.waitForTimeout(250);
  let b = await bg(page);
  h.assert(b.spec && b.spec.kind === 'rich' && b.spec.type === 'aurora' && b.spec.id === 'aurora-north', 'aurora on the page');
  h.assert.equal(await undoN(page), u0 + 1, 'one undo step');
  h.assert(await page.evaluate(() => document.querySelector('.sxg-featured .sxg-tile[data-id="aurora-north"]').getAttribute('aria-pressed') === 'true'), 'tile marked');
  await page.evaluate(() => document.querySelector('.sxg-featured .sxg-tile[data-id="aurora-north"]').click());
  await page.waitForFunction(() => !!document.querySelector('#sx-panel-body .sxg-pal-btn'), null, { timeout: 8000 });
  /* Palette dropdown: 100 palettes, categories, search; a pick recolours at once, one undo step. */
  await page.evaluate(() => document.querySelector('.sxg-pal-btn').click());
  await page.waitForFunction(() => document.querySelectorAll('.sxg-pal-opt').length >= 100, null, { timeout: 8000 });
  const cats = await page.evaluate(() => document.querySelectorAll('.sxg-pal-cats .sx-chip').length);
  h.assert(cats >= 13, 'All + 12 categories: ' + cats);
  const u1 = await undoN(page);
  await page.evaluate(() => document.querySelector('.sxg-pal-opt[data-id="emerald-gold"]').click());
  await page.waitForTimeout(200);
  b = await bg(page);
  h.assert.equal(b.spec.palette, 'emerald-gold', 'palette applied');
  h.assert.equal(b.spec.colors.join(','), await page.evaluate(() => LE.grad.palette('emerald-gold').colors.join(',')), 'colours from the palette');
  h.assert.equal(b.spec.type, 'aurora', 'shape kept');
  h.assert.equal(await undoN(page), u1 + 1, 'palette is one undo step');
  await page.evaluate(() => { const i = document.querySelector('.sxg-pal-search input'); i.value = 'terracotta'; i.dispatchEvent(new Event('input')); });
  await page.waitForFunction(() => document.querySelectorAll('.sxg-pal-opt').length >= 1 && document.querySelectorAll('.sxg-pal-opt').length < 10, null, { timeout: 4000 });
  /* Type switch keeps the colours; a slider drag is one undo step. */
  await page.evaluate(() => document.querySelector('.sxg-type[data-type="silk"]').click());
  await page.waitForTimeout(200);
  b = await bg(page);
  h.assert(b.spec.type === 'silk' && b.spec.palette === 'emerald-gold', 'shape switched, palette kept');
  const u2 = await undoN(page);
  await page.evaluate(() => {
    const row = document.querySelector('.sxg-ed-top') && [...document.querySelectorAll('#sx-panel-body .sx-slider')].find((n) => n.getAttribute('data-le-help') === 'gradients.control.soft');
    const input = row.querySelector('input'); input.dispatchEvent(new Event('pointerdown'));
    input.value = 20; input.dispatchEvent(new Event('input')); input.value = 30; input.dispatchEvent(new Event('input')); input.dispatchEvent(new Event('change'));
  });
  await page.waitForTimeout(150);
  b = await bg(page);
  h.assert.equal(b.spec.soft, 0.3, 'soft slider');
  h.assert.equal(await undoN(page), u2 + 1, 'one undo step for the drag');
  h.assert(await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .sxg-ed-top ~ * [data-le-help], #sx-panel-body .sx-slider')].every((n) => n.closest('[data-le-help]'))), 'editor options explained');
  h.assert.noErrors(page);
};

cases['mesh points: dragging a point on the page is one undo step; keyboard moves it too'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  await page.evaluate(() => window.LEStudioGradients.applyPage(LE.grad.preset('mesh-lavender').spec));
  await page.evaluate(() => window.LEStudioGradients.edit('page'));
  await page.waitForFunction(() => !!document.querySelector('.sxg-pts'), null, { timeout: 10000 });
  await page.evaluate(() => document.querySelector('.sxg-pts').click());
  await page.waitForFunction(() => document.querySelectorAll('.sxg-pt').length >= 4, null, { timeout: 5000 });
  /* The page settles into its place beside the panel first (the view refits when the panel opens): wait until the dot stops moving. */
  await h.waitForAsync(page, async () => { const at = () => { const r = document.querySelector('.sxg-pt').getBoundingClientRect(); return r.left + ',' + r.top; }; const a = at(); await new Promise((r) => setTimeout(r, 150)); return a === at(); }, null, 5000);
  const u0 = await undoN(page);
  const box = await page.evaluate(() => { const r = document.querySelector('.sxg-pt').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const pr = await page.evaluate(() => window.LEStudio.scene.pageRect());
  await page.mouse.move(box.x, box.y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(box.x + i * 12, box.y + i * 9);
  await page.mouse.up();
  await page.waitForTimeout(200);
  const b = await bg(page);
  h.assert(Array.isArray(b.spec.points) && b.spec.points.length >= 4, 'points written into the spec');
  const want = (box.x + 96 - pr.left) / pr.width;
  h.assert(Math.abs(b.spec.points[0].x - want) < 0.03, 'point follows the pointer: ' + b.spec.points[0].x + ' vs ' + want.toFixed(3));
  h.assert.equal(await undoN(page), u0 + 1, 'one undo step for the whole drag');
  await page.evaluate(() => window.LEStudio.scene.undo());
  const back = await bg(page);
  h.assert(!back.spec.points || Math.abs(back.spec.points[0].x - want) > 0.03, 'undo puts the point back');
  /* Keyboard: arrow keys move the focused point. */
  await page.evaluate(() => window.LEStudio.scene.redo());
  await page.waitForTimeout(100);
  const x0 = (await bg(page)).spec.points[1].x;
  await page.evaluate(() => document.querySelectorAll('.sxg-pt')[1].focus());
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(100);
  h.assert(Math.abs((await bg(page)).spec.points[1].x - x0 - 0.01) < 0.002, 'arrow key nudges the point');
  /* Add and remove points stay within 4–9. */
  await page.evaluate(() => [...document.querySelectorAll('.sxg-mesh .btn')].find((b) => /Add/.test(b.textContent)).click());
  await page.waitForTimeout(150);
  h.assert.equal((await bg(page)).spec.points.length, (await page.evaluate(() => LE.grad.meshPoints(LE.grad.preset('mesh-lavender').spec).length)) + 1, 'a point added');
  h.assert.noErrors(page);
};

cases['use as fill: shapes and text take a gradient from the gallery and the editor; Edit gradient on their toolbar'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  const ids = await page.evaluate(() => {
    const c = window.LEStudio;
    const a = c.scene.add({ type: 'shape', shape: 'rect', x: 80, y: 80, w: 360, h: 240, fill: { type: 'solid', color: '#222222' } });
    const t = c.scene.add({ type: 'text', text: 'Hello', x: 80, y: 480, w: 600, h: 140, size: 110 });
    c.scene.select([a, t]);
    return [a, t];
  });
  await gradientsTab(h, page);
  h.assert(await page.evaluate(() => !!document.querySelector('.sxg-target')), 'apply-to choice appears with a selection');
  await page.evaluate(() => [...document.querySelectorAll('.sxg-target button')].find((b) => /selected/i.test(b.textContent)).click());
  const u0 = await undoN(page);
  await page.evaluate(() => document.querySelector('.sxg-featured .sxg-tile[data-id="metal-gold"]').click());
  await page.waitForTimeout(200);
  const layers = await page.evaluate((x) => x.map((id) => window.LEStudio.L(id).fill), ids);
  h.assert(layers.every((f) => f && f.type === 'rich' && f.gradient.type === 'metal'), 'both filled: ' + JSON.stringify(layers).slice(0, 160));
  h.assert.equal(await undoN(page), u0 + 1, 'one undo step for both');
  h.assert((await bg(page)).type === 'color', 'page untouched');
  /* Toolbar: Edit gradient for a filled layer opens the editor on its fill. */
  await page.evaluate((id) => { window.LEStudio.scene.select([id]); }, ids[0]);
  await page.waitForTimeout(300);
  h.assert(await page.evaluate(() => !!document.querySelector('[data-cmd="gradientEdit"]')), 'Edit gradient on the toolbar');
  await page.evaluate(() => document.querySelector('[data-cmd="gradientEdit"]').click());
  await page.waitForFunction(() => !!document.querySelector('.sxg-ed-top'), null, { timeout: 8000 });
  await page.evaluate(() => document.querySelector('.sxg-type[data-type="holo"]').click());
  await page.waitForTimeout(150);
  h.assert.equal(await page.evaluate((id) => window.LEStudio.L(id).fill.gradient.type, ids[0]), 'holo', 'editor edits the fill');
  /* From a page gradient: Use as fill. */
  await page.evaluate(() => { window.LEStudioGradients.applyPage(LE.grad.preset('rings-sapphire').spec); window.LEStudioGradients.edit('page'); });
  await page.evaluate((id) => window.LEStudio.scene.select([id]), ids[1]);
  await page.waitForFunction(() => !!document.querySelector('.sxg-usefill'), null, { timeout: 8000 });
  await page.evaluate(() => document.querySelector('.sxg-usefill').click());
  await page.waitForTimeout(150);
  h.assert.equal(await page.evaluate((id) => window.LEStudio.L(id).fill.gradient.type, ids[1]), 'rings', 'text took the page gradient');
  h.assert.noErrors(page);
};

cases['classic: the earlier gradients still load, draw and stay editable under Classic'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  const r = await page.evaluate(async (SP) => {
    const spread = eval(SP), c = window.LEStudio, out = {};
    c.scene.setBackground({ type: 'gradient', kind: 'linear', colors: ['#2A2154', '#C44B7A', '#F2D594'], angle: 45 });
    out.linear = spread(await c.scene.render(0.25, { includeBackground: true }));
    c.scene.setBackground({ type: 'gradient', kind: 'radial', colors: ['#0C2438', '#3AA7B8'] });
    out.radial = spread(await c.scene.render(0.25, { includeBackground: true }));
    const sid = c.scene.add({ type: 'shape', shape: 'rect', x: 0, y: 0, w: 300, h: 300, fill: { type: 'linear', colors: ['#ff0000', '#0000ff'], angle: 0 } });
    out.fill = c.L(sid).fill.type;
    return out;
  }, SPREAD);
  h.assert(r.linear > 8 && r.radial > 8, 'classic linear and radial draw: ' + JSON.stringify(r));
  h.assert.equal(r.fill, 'linear', 'classic shape fill kept');
  await gradientsTab(h, page);
  const cl = await page.evaluate(() => { const d = document.querySelector('details.sxb-classic'); d.open = true; return { tiles: d.querySelectorAll('.sx-grad').length, open: d.open }; });
  h.assert(cl.tiles >= 80, 'the classic gradients are all there: ' + cl.tiles);
  await page.evaluate(() => document.querySelector('details.sxb-classic .sx-grad').click());
  await page.waitForTimeout(500);
  const b = await bg(page);
  h.assert(b.type === 'gradient' || (b.type === 'image' && b.spec && b.spec.kind === 'gradient'), 'a classic gradient applies: ' + b.type);
  h.assert.noErrors(page);
};

cases['phone: the gallery rows swipe, the editor and palette dropdown fit, no sideways scroll'] = async ({ browser, base, h }) => {
  for (const vp of ['phone', 'small']) {
    const page = await blank(h, browser, base, vp);
    await page.evaluate(() => window.LEStudioGradients.applyPage(LE.grad.preset('mesh-champagne').spec));
    await gradientsTab(h, page);
    const row = await page.evaluate(() => { const g = document.querySelector('.sxg-featured .sxg-grid'); const cs = getComputedStyle(g); return { flow: cs.gridAutoFlow, over: cs.overflowX, scroll: g.scrollWidth > g.clientWidth + 10 }; });
    h.assert(/column/.test(row.flow) && row.over === 'auto' && row.scroll, vp + ': featured is a swipeable row ' + JSON.stringify(row));
    h.assert(await h.noOverflow(page), vp + ': no sideways scroll in the gallery');
    await page.evaluate(() => window.LEStudioGradients.edit('page'));
    await page.waitForFunction(() => !!document.querySelector('.sxg-pal-btn'), null, { timeout: 8000 });
    await page.evaluate(() => document.querySelector('.sxg-pal-btn').click());
    await page.waitForFunction(() => document.querySelectorAll('.sxg-pal-opt').length >= 100, null, { timeout: 8000 });
    h.assert(await h.noOverflow(page), vp + ': no sideways scroll in the editor');
    const fits = await page.evaluate(() => { const r = document.querySelector('.sxg-pal-pop').getBoundingClientRect(); return r.left >= -1 && r.right <= window.innerWidth + 1; });
    h.assert(fits, vp + ': palette list fits the screen');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

module.exports = cases;
