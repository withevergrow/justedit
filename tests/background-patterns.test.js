'use strict';
/* Background panel, part 2: Photos first (the JustEdit collection, uploads, stock), icon and emoji patterns (ready-made,
   the pattern maker, My patterns), patterned shapes. All of it is data in the document: saved, reopened, exported. */

const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, key) => { o[key] = x[key]; return o; }, {}) : x));
const bg = (page) => page.evaluate(() => window.LEStudio.scene.toJSON().background);

async function blank(h, browser, base, viewport) {
  const page = await h.newDesign(browser, base, viewport || 'desktop', 'Instagram post');
  await h.need(page, ['background', 'patterns']);
  await page.evaluate(() => { try { localStorage.removeItem('le-my-patterns'); } catch (e) {} });
  return page;
}
async function patternsTab(h, page) {
  await h.openPanel(page, 'background', { tab: 'patterns' });
  await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body .sxp-grid .sxp-tile').length >= 20, null, { timeout: 15000 });
}
/* A pattern made of two emoji and one icon, built the way the maker builds it. */
async function sampleSpec(page, extra) {
  return page.evaluate(async (x) => {
    await LE.assets.load('emoji'); await LE.assets.load('lucide');
    const motifs = ['emoji:lemon', 'emoji:cherries', 'lucide:heart'].map((id) => ({ ref: id, svg: LE.assets.svg(id), mono: !/^emoji:/.test(id) }));
    return LE.Scene.motifOf(Object.assign({ kind: 'motif', id: 'custom', name: 'Test', layout: 'grid', size: 0.1, spacing: 0.6, colors: ['#D94A6E', '#1E4E79'], bg: '#FFF6F3', motifs }, x || {}));
  }, extra || null);
}
/* Mean channel difference between two areas of an export, and how far a pixel is from a colour. */
async function exportStats(page, scale) {
  return page.evaluate(async (s) => {
    const cv = await window.LEStudio.scene.render(s, { includeBackground: true });
    const x = cv.getContext('2d');
    const d = x.getImageData(0, 0, cv.width, cv.height).data;
    let off = 0, n = 0;
    const b = window.LEStudio.scene.toJSON().background;
    const hex = (b.spec && b.spec.bg) || b.color || '#ffffff';
    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), bl = parseInt(hex.slice(5, 7), 16);
    for (let i = 0; i < d.length; i += 16) { n++; if (Math.abs(d[i] - r) + Math.abs(d[i + 1] - g) + Math.abs(d[i + 2] - bl) > 60) off++; }
    return { w: cv.width, h: cv.height, motifShare: off / n };
  }, scale || 0.5);
}

const cases = {};

cases['photos tab first: the collection, uploads and stock come before colours, gradients, patterns and textures'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  await page.evaluate(() => window.LEStudio.scene.setBackground({ type: 'gradient', kind: 'linear', colors: ['#ff0000', '#0000ff'], angle: 45 }));
  await h.openPanel(page, 'background');
  const tiles = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .pk-tile')].map((b) => [b.dataset.id, b.getAttribute('aria-pressed')]));
  h.assert.equal(tiles.map((t) => t[0]).join(','), 'solid,gradients,photos,patterns,textures,bgfx', 'the five types and Glass and light');
  h.assert.equal(tiles.filter((t) => t[1] === 'true').map((t) => t[0]).join(','), 'gradients', 'the current background type is marked');
  await h.openPanel(page, 'background', { tab: 'photos' });
  await page.waitForFunction(() => document.querySelectorAll('.sxb-coll-pic').length >= 4, null, { timeout: 15000 });
  const order = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .sxb-panel > *')].map((n) => n.className.split(' ').filter((c) => /^sxb-/.test(c)).join('.')).filter(Boolean));
  h.assert(order.indexOf('sxb-coll') >= 0 && order.indexOf('sxb-yours') > order.indexOf('sxb-coll'), 'collection, then your photos & stock: ' + order);
  h.assert(await page.evaluate(() => !!document.querySelector('.sxb-yours .sxb-stock')), 'stock search hand-off button');
  /* Categories: switching shows that category's pictures. */
  const cats = await page.evaluate(() => [...document.querySelectorAll('.sxb-cats .sx-chip')].map((b) => b.dataset.cat));
  for (const want of ['luxury-backdrop', 'texture-paper-marble', 'abstract-gradient', 'nature-botanical', 'travel-landscape', 'interiors']) h.assert(cats.indexOf(want) >= 0, 'category ' + want);
  await page.evaluate(() => document.querySelector('.sxb-cats [data-cat="nature-botanical"]').click());
  await page.waitForTimeout(200);
  const file = await page.evaluate(() => document.querySelector('.sxb-coll-pic').dataset.file);
  h.assert(/nature-botanical|garden|nature/.test(file), 'botanical pictures: ' + file);
  /* Picking one makes it the background, with the photo controls. */
  await page.evaluate(() => document.querySelector('.sxb-coll-pic').click());
  await page.waitForFunction(() => window.LEStudio.scene.toJSON().background.type === 'image', null, { timeout: 15000 });
  await page.waitForFunction(() => !!document.querySelector('.sxb-hero'), null, { timeout: 10000 });
  const b = await bg(page);
  h.assert(b.src && !b.spec, 'collection photo is the background');
  h.assert(await page.evaluate(() => !!document.querySelector('.sxb-focal') && document.querySelectorAll('.sxb-tint').length >= 6), 'focal point and tint swatches');
  h.assert(await page.evaluate(() => document.querySelectorAll('#sx-panel-body details.le-fold').length >= 3), 'advanced photo controls fold away');
  /* Tint: a colour wash; focal point moves the framing; one undo each. */
  const undo0 = await page.evaluate(() => window.LEStudio.scene._hist.undo.length);
  await page.evaluate(() => document.querySelector('.sxb-tint[data-tint="#14213d"]').click());
  await page.waitForTimeout(150);
  let b2 = await bg(page);
  h.assert(b2.dim && b2.dim.color === '#14213d' && b2.dim.amount === 0.35, 'tint sets the dim colour at 35%: ' + JSON.stringify(b2.dim));
  const box = await page.evaluate(() => { const r = document.querySelector('.sxb-focal canvas').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  await page.mouse.click(box.x + box.w * 0.1, box.y + box.h * 0.1);
  await page.waitForTimeout(150);
  b2 = await bg(page);
  h.assert(b2.y > 0 || b2.x > 0, 'focal point near the top left moves the photo right or down: ' + b2.x + ',' + b2.y);
  h.assert.equal(await page.evaluate(() => window.LEStudio.scene._hist.undo.length), undo0 + 2, 'one undo step per tint and focal pick');
  /* The other tabs still work. */
  await h.openPanel(page, 'background', { tab: 'solid' });
  await page.waitForTimeout(300);
  h.assert(await page.evaluate(() => !!document.querySelector('#sx-panel-head .pk-back') && !!document.querySelector('#sx-panel-body .sx-sw')), 'Colour page shows swatches under a Back chevron');
  await h.openPanel(page, 'background', { tab: 'textures' });
  await page.waitForTimeout(300);
  h.assert(await page.evaluate(() => document.querySelectorAll('#sx-panel-body .sx-pat').length >= 4), 'Textures tab');
  /* Reopening the panel goes back to Photos. */
  await page.evaluate(() => window.LEStudio.closePanel());
  await h.openPanel(page, 'background');
  h.assert.equal(await page.evaluate(() => document.querySelectorAll('#sx-panel-body .pk-tile').length), 6, 'the six tiles on the next open');
  h.assert.noErrors(page);
};

cases['patterns: ready-made apply as a seamless background, the maker builds one, My patterns, undo, save and reopen'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  await patternsTab(h, page);
  const count = await page.evaluate(() => document.querySelectorAll('.sxp-grid .sxp-tile').length);
  h.assert(count >= 20, '20+ ready-made patterns: ' + count);
  const undo0 = await page.evaluate(() => window.LEStudio.scene._hist.undo.length);
  await page.evaluate(() => document.querySelector('.sxp-tile[data-id="coffee-house"]').click());
  await page.waitForTimeout(300);
  let b = await bg(page);
  h.assert(b.type === 'color' && b.spec && b.spec.kind === 'motif' && b.spec.id === 'coffee-house', 'ready-made pattern is the background: ' + JSON.stringify(b).slice(0, 120));
  h.assert.equal(b.color, b.spec.bg, 'base colour is the pattern background');
  h.assert.equal(await page.evaluate(() => window.LEStudio.scene._hist.undo.length), undo0 + 1, 'one undo step');
  await page.waitForFunction(() => !!(window.LE.motif), null, { timeout: 10000 });
  await page.evaluate(() => window.LE.motif.ready(window.LEStudio.scene.toJSON().background.spec));
  const st = await exportStats(page, 0.5);
  h.assert(st.motifShare > 0.03 && st.motifShare < 0.8, 'export shows motifs over the base colour: ' + st.motifShare.toFixed(3));
  /* Seamless: every repeating arrangement matches itself one period over, wrapped motifs included (drawn without the page). */
  const seams = await page.evaluate(async () => {
    const s0 = window.LEStudio.scene.toJSON().background.spec;
    const out = {};
    for (const layout of ['grid', 'brick', 'halfdrop', 'diagonal', 'scatter', 'honeycomb', 'wave']) {
      const s = Object.assign({}, s0, { layout, size: 0.035, spacing: 0.5, jitter: { rotate: 40, scale: 0.3 } });
      const W = 1080, H = 1080;
      const pl = LE.motif.plan(s, W, H);
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const x = cv.getContext('2d');
      await LE.motif.ready(s);
      LE.motif.paint(x, s, W, H, { export: true });
      const pw = Math.round(pl.pw), ph = Math.round(pl.ph);
      const a = x.getImageData(10, 10, pw, ph).data, b2 = x.getImageData(10 + pw, 10, pw, ph).data, c2 = x.getImageData(10, 10 + ph, pw, ph).data;
      let dx = 0, dy = 0;
      for (let i = 0; i < a.length; i += 4) { dx += Math.abs(a[i] - b2[i]) + Math.abs(a[i + 1] - b2[i + 1]); dy += Math.abs(a[i] - c2[i]) + Math.abs(a[i + 1] - c2[i + 1]); }
      out[layout] = Math.max(dx, dy) / (a.length / 4) / 2;
    }
    return out;
  });
  Object.keys(seams).forEach((k) => h.assert(seams[k] < 8, k + ' repeats seamlessly (mean diff ' + seams[k].toFixed(2) + ')'));
  /* Quick controls on the current pattern: one undo step per slider gesture. */
  await page.waitForFunction(() => !!document.querySelector('.sxp-cur'), null, { timeout: 5000 });
  const undo1 = await page.evaluate(() => window.LEStudio.scene._hist.undo.length);
  await page.evaluate(() => {
    const row = [...document.querySelectorAll('.sxp-cur .sx-slider')].find((n) => n.querySelector('label').textContent.trim() === 'Size');
    const input = row.querySelector('input'); input.dispatchEvent(new Event('pointerdown'));
    input.value = 14; input.dispatchEvent(new Event('input')); input.value = 16; input.dispatchEvent(new Event('input')); input.dispatchEvent(new Event('change'));
  });
  await page.waitForTimeout(150);
  b = await bg(page);
  h.assert.equal(b.spec.size, 0.16, 'size slider');
  h.assert.equal(await page.evaluate(() => window.LEStudio.scene._hist.undo.length), undo1 + 1, 'one undo step for the drag');
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert((await bg(page)).spec.size !== 0.16, 'undo restores the size');
  /* The maker: pick emoji, choose an arrangement and colours, apply. */
  await page.evaluate(() => document.querySelector('.sxp-make').click());
  await page.waitForFunction(() => !!document.querySelector('#sx-modal .sxpm .sxp-modes') && !!document.querySelector('#sx-modal .sxp-apply') && !document.querySelector('#sx-modal .sxp-apply').disabled, null, { timeout: 15000 });
  await page.evaluate(() => { let n; while ((n = document.querySelector('#sx-modal .sxp-chosen .sxp-chip-motif'))) n.click(); });
  await page.waitForTimeout(100);
  /* The maker's library: Icons, which lists our own icons first; switch to Emoji, then to Line icons (Lucide). */
  await page.evaluate(() => document.querySelector('#sx-modal .sxp-modes button[data-v="icons"]').click());
  await page.waitForFunction(() => !!document.querySelector('#sx-modal .sxp-sets [data-set="emoji"]'), null, { timeout: 15000 });
  await page.evaluate(() => document.querySelector('#sx-modal .sxp-sets [data-set="emoji"]').click());
  await page.waitForFunction(() => !!document.querySelector('#sx-modal .sxp-pick[data-ref="emoji:lemon"]'), null, { timeout: 15000 });
  await page.evaluate(() => { const p = [...document.querySelectorAll('#sx-modal .sxp-pick')]; p.find((n) => n.dataset.ref === 'emoji:lemon').click(); p.find((n) => n.dataset.ref === 'emoji:cherries').click(); });
  await page.evaluate(() => document.querySelector('#sx-modal .sxp-sets [data-set="lucide"]').click());
  await page.waitForFunction(() => !!document.querySelector('#sx-modal .sxp-pick[data-ref="lucide:heart"]'), null, { timeout: 15000 });
  await page.evaluate(() => document.querySelector('#sx-modal .sxp-pick[data-ref="lucide:heart"]').click());
  await page.evaluate(() => document.querySelector('#sx-modal .sxp-layout[data-layout="honeycomb"]').click());
  await page.evaluate(() => [...document.querySelectorAll('#sx-modal .sxp-palchip')].find((n) => /Coast/.test(n.textContent)).click());
  const chosen = await page.evaluate(() => [...document.querySelectorAll('#sx-modal .sxp-chosen .sxp-chip-motif')].length);
  h.assert.equal(chosen, 3, 'three motifs chosen');
  const prevPx = await page.evaluate(async () => { await new Promise((r) => setTimeout(r, 400)); const cv = document.querySelector('#sx-modal .sxpm-cv'); return cv.width > 50 && cv.height > 50; });
  h.assert(prevPx, 'live preview canvas');
  await page.evaluate(() => { document.querySelector('#sx-modal #sxpm-name').value = 'Summer kitchen'; });
  await page.evaluate(() => document.querySelector('#sx-modal .sxp-save').click());
  await page.waitForTimeout(100);
  await page.evaluate(() => document.querySelector('#sx-modal .sxp-apply').click());
  await page.waitForTimeout(300);
  b = await bg(page);
  h.assert.equal(b.spec.layout, 'honeycomb', 'maker layout applied');
  h.assert.equal(b.spec.motifs.map((m) => m.ref).join(','), 'emoji:lemon,emoji:cherries,lucide:heart', 'maker motifs applied');
  h.assert.equal(b.spec.colors.join(','), '#1E4E79,#5B8DB8,#E7C8A0', 'palette applied');
  h.assert.equal(b.spec.name, 'Summer kitchen', 'name kept');
  h.assert(b.spec.motifs.every((m) => /^<svg[\s>]/.test(m.svg) && !/<script/i.test(m.svg)), 'motifs are self-contained SVG');
  const mine = await page.evaluate(() => JSON.parse(localStorage.getItem('le-my-patterns') || '[]'));
  h.assert(mine.length === 1 && mine[0].name === 'Summer kitchen', 'saved to My patterns');
  await page.waitForFunction(() => document.querySelectorAll('.sxp-mine .sxp-tile').length === 1, null, { timeout: 5000 });
  /* Round trips: .leproject and the open design format keep the pattern exactly. */
  const rt = await page.evaluate(async () => {
    const c = window.LEStudio;
    if (window.LE.modules && window.LE.modules.need) await window.LE.modules.need("design");   /* the design reader loads when idle: wait for it */
    c.syncProject();
    const blob = await LE.project.exportFile(c.S.project, {});
    const p = await LE.project.importFile(new File([blob], 'p.leproject'));
    const text = LE.design.stringify(c.S.project, {}).text;
    const back = await LE.design.parse(text);
    return { now: c.scene.toJSON().background, project: p.pages[0].background, design: back.project.pages[0].background, errors: back.errors || [], json: JSON.parse(text).pages[0].background };
  });
  h.assert.equal(canon(rt.project), canon(rt.now), '.leproject keeps the pattern');
  h.assert.equal(canon(rt.design.spec), canon(rt.now.spec), 'design file keeps the pattern');
  h.assert.equal(rt.json.spec.kind, 'motif', 'design JSON carries the motif spec');
  /* Reopen: a design file with a pattern background opens and draws it. */
  const reopened = await page.evaluate(async () => {
    const c = window.LEStudio;
    const text = LE.design.stringify(c.S.project, {}).text;
    c.scene.setBackground({ type: 'color', color: '#ffffff' });
    const back = await LE.design.parse(text);
    c.scene.setBackground(back.project.pages[0].background);
    await LE.motif.ready(c.scene.toJSON().background.spec);
    return c.scene.toJSON().background.spec.layout;
  });
  h.assert.equal(reopened, 'honeycomb', 'reopened');
  const st2 = await exportStats(page, 0.4);
  h.assert(st2.motifShare > 0.02, 'reopened pattern renders: ' + st2.motifShare.toFixed(3));
  h.assert.noErrors(page);
};

cases['patterned shapes: heart, arch and a letter filled with a pattern, editable, exported, one undo each'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  await patternsTab(h, page);
  await page.evaluate(() => document.querySelector('.sxp-tile[data-id="heart-confetti"]').click());
  await page.waitForTimeout(200);
  const n0 = await page.evaluate(() => window.LEStudio.scene.layers().length);
  const shapes = await page.evaluate(() => [...document.querySelectorAll('.sxp-shape')].map((b) => b.getAttribute('aria-label')));
  for (const want of ['circle', 'rounded square', 'heart', 'star', 'blob', 'arch', 'hexagon', 'speech bubble', 'letter', 'number']) h.assert(shapes.some((s) => s.indexOf(want) >= 0), 'shape ' + want + ' offered');
  await page.evaluate(() => document.querySelector('.sxp-shape[data-shape="heart"]').click());
  await page.waitForTimeout(200);
  let l = await page.evaluate(() => window.LEStudio.one());
  h.assert(l && l.type === 'shape' && l.shape === 'heart' && l.fill.type === 'pattern' && l.fill.pattern.kind === 'motif', 'heart layer with a pattern fill');
  h.assert(await page.evaluate(() => !!document.querySelector('#sx-tool [data-cmd="patternEdit"]')), 'toolbar: Edit pattern');
  /* Export the layer: motifs inside the heart, transparent outside it. */
  await page.evaluate((id) => LE.motif.ready(window.LEStudio.scene.layer(id).fill.pattern), l.id);
  const px = await page.evaluate(async (id) => {
    const cv = await window.LEStudio.scene.exportLayer(id, 0.5);
    const x = cv.getContext('2d'), d = x.getImageData(0, 0, cv.width, cv.height).data;
    let inside = 0, colours = {};
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] > 200) { inside++; colours[(d[i] >> 5) + ',' + (d[i + 1] >> 5) + ',' + (d[i + 2] >> 5)] = 1; } }
    const corner = x.getImageData(1, 1, 1, 1).data[3];
    return { share: inside / (d.length / 4), colours: Object.keys(colours).length, corner };
  }, l.id);
  h.assert(px.share > 0.3 && px.share < 0.85, 'heart-shaped coverage: ' + px.share.toFixed(2));
  h.assert(px.corner === 0, 'transparent outside the heart');
  h.assert(px.colours >= 3, 'pattern colours inside the heart: ' + px.colours);
  /* Edit the pattern inside the shape through the maker: one undo step. */
  const undo0 = await page.evaluate(() => window.LEStudio.scene._hist.undo.length);
  await page.evaluate(() => window.LEStudio.cmd('patternEdit'));
  await page.waitForFunction(() => !!document.querySelector('#sx-modal .sxpm'), null, { timeout: 10000 });
  h.assert(await page.evaluate(() => /Apply to shape/.test(document.querySelector('#sx-modal .sxp-apply').textContent)), 'maker targets the shape');
  /* (The maker 2.0 offers only arrangements that tile; the old spiral is read but no longer offered, so this uses Diamond.) */
  await page.evaluate(() => document.querySelector('#sx-modal .sxp-layout[data-layout="diamond"]').click());
  await page.evaluate(() => document.querySelector('#sx-modal .sxp-apply').click());
  await page.waitForTimeout(200);
  l = await page.evaluate((id) => window.LEStudio.scene.layer(id), l.id);
  h.assert.equal(l.fill.pattern.layout, 'diamond', 'shape pattern edited');
  h.assert.equal(await page.evaluate(() => window.LEStudio.scene._hist.undo.length), undo0 + 1, 'one undo step');
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert.equal(await page.evaluate((id) => window.LEStudio.scene.layer(id).fill.pattern.layout, l.id), 'scatter', 'undo restores the shape pattern');
  /* Arch and a letter. */
  await page.evaluate(() => document.querySelector('.sxp-shape[data-shape="arch"]').click());
  await page.waitForTimeout(150);
  await page.evaluate(() => { const i = document.querySelector('.sxp-letter input'); i.value = 'K'; document.querySelector('.sxp-letter .btn').click(); });
  await page.waitForTimeout(200);
  const g = await page.evaluate(() => window.LEStudio.one());
  h.assert(g.shape === 'glyph' && g.params.char === 75 && g.fill.type === 'pattern', 'letter K shape: ' + JSON.stringify(g.params));
  h.assert.equal(await page.evaluate(() => window.LEStudio.scene.layers().length), n0 + 3, 'three shapes added');
  await page.evaluate((id) => LE.motif.ready(window.LEStudio.scene.layer(id).fill.pattern), g.id);
  const gp = await page.evaluate(async (id) => {
    const cv = await window.LEStudio.scene.exportLayer(id, 0.5);
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let inside = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 200) inside++;
    return inside / (d.length / 4);
  }, g.id);
  h.assert(gp > 0.12 && gp < 0.7, 'letter-shaped coverage: ' + gp.toFixed(2));
  /* PNG export of the page and PDF have the shapes; the round trip keeps the pattern fills and the letter. */
  const rt = await page.evaluate(async () => {
    const c = window.LEStudio;
    if (window.LE.modules && window.LE.modules.need) await window.LE.modules.need("design");
    c.syncProject();
    const blob = await LE.project.exportFile(c.S.project, {});
    const p = await LE.project.importFile(new File([blob], 'p.leproject'));
    const back = await LE.design.parse(LE.design.stringify(c.S.project, {}).text);
    const pick = (ls) => ls.filter((x) => x.type === 'shape' && x.fill && x.fill.type === 'pattern').map((x) => ({ shape: x.shape, params: x.params, fill: x.fill }));
    return { now: pick(c.scene.layers()), project: pick(p.pages[0].layers), design: pick(back.project.pages[0].layers) };
  });
  h.assert.equal(rt.now.length, 3, 'three patterned shapes');
  h.assert.equal(canon(rt.project), canon(rt.now), '.leproject keeps patterned shapes');
  h.assert.equal(canon(rt.design.map((x) => [x.shape, x.fill])), canon(rt.now.map((x) => [x.shape, x.fill])), 'design file keeps patterned shapes');
  h.assert.equal(rt.design.filter((x) => x.shape === 'glyph')[0].params.char, 75, 'design file keeps the letter');
  await page.evaluate(() => window.LEStudio.scene.select([]));
  const png = await h.capture(page, () => page.evaluate(() => window.LEStudio.exportImage({ format: 'png', scale: 0.5 })));
  const info = h.imageInfo(png.buf);
  h.assert(info.type === 'png' && info.w === 540, 'PNG download: ' + JSON.stringify(info));
  const pdf = await h.capture(page, () => page.evaluate(() => window.LEStudio.exportImage({ format: 'pdf', scale: 0.5 })));
  const pi = h.pdfInfo(pdf.buf);
  h.assert(pi.isPdf && pi.size > 20000, 'PDF download with the patterned page: ' + JSON.stringify(pi));
  h.assert.noErrors(page);
};

cases['project files saved before the rename still open, and are saved under the new name'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  const out = await page.evaluate(() => ['localeditor.project', 'justedit.project', 'other.project'].map((schema) => {
    const r = LE.project.validate(JSON.stringify({ schema, v: 1, id: 'p1', name: 'Old file', pages: [{ width: 100, height: 100, background: { type: 'color', color: '#fff' }, layers: [] }] }));
    return r.ok ? r.project.schema : 'refused';
  }));
  h.assert.equal(out.join(' '), 'justedit.project justedit.project refused', 'old name read, new name written, others refused');
};

cases['format: motif data is sanitised (no script, capped sizes) and bad patterns are refused'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  const spec = await sampleSpec(page);
  const out = await page.evaluate(async (s) => {
    const bad = JSON.parse(JSON.stringify(s));
    bad.motifs.push({ svg: '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>' });
    bad.motifs.push({ svg: '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><div>x</div></foreignObject></svg>' });
    bad.size = 99; bad.layout = 'nope'; bad.colors = ['javascript:alert(1)', '#123456']; bad.__proto__polluted = 1;
    const clean = LE.Scene.motifOf(bad);
    const none = LE.Scene.motifOf({ kind: 'motif', motifs: [{ svg: '<svg onload="x()"></svg>' }] });
    const proj = LE.project.validate ? LE.project.validate(JSON.stringify({ schema: 'justedit.project', v: 1, id: 'p1', name: 'x', pages: [{ width: 100, height: 100, background: { type: 'color', color: '#fff', spec: bad }, layers: [{ type: 'shape', shape: 'heart', fill: { type: 'pattern', pattern: bad } }] }] })) : null;
    const parsed = await LE.design.parse(JSON.stringify({ format: 'justedit.design', version: 1, width: 400, height: 400, background: { type: 'color', spec: { kind: 'motif', motifs: [] } }, layers: [] }));
    return { n: clean.motifs.length, size: clean.size, layout: clean.layout, colors: clean.colors, none, proj: proj && proj.ok ? proj.project.pages[0] : (proj && proj.errors), parsedErrs: (parsed.errors || []).length + (parsed.ok === false ? 1 : 0) };
  }, spec);
  h.assert.equal(out.n, 3, 'unsafe motifs dropped');
  h.assert.equal(out.size, 0.6, 'size capped');
  h.assert.equal(out.layout, 'grid', 'unknown layout falls back');
  h.assert.equal(out.colors.join(','), '#123456', 'unsafe colour dropped');
  h.assert.equal(out.none, null, 'a pattern with nothing safe in it is refused');
  if (out.proj && out.proj.background) {
    h.assert.equal(out.proj.background.spec.motifs.length, 3, 'project sanitiser keeps safe motifs only');
    h.assert.equal(out.proj.layers[0].fill.type, 'pattern', 'pattern fill survives the project sanitiser');
  }
  h.assert(out.parsedErrs >= 1, 'design reader reports an empty pattern');
  h.assert.noErrors(page);
};

['phone', 'small'].forEach((vp) => {
  cases[vp + ': photos first, the pattern maker fits, no sideways scroll'] = async ({ browser, base, h }) => {
    const page = await blank(h, browser, base, vp);
    await h.openPanel(page, 'background', { tab: 'photos' });
    await page.waitForFunction(() => document.querySelectorAll('.sxb-coll-pic').length >= 3, null, { timeout: 15000 });
    h.assert(await h.noOverflow(page), 'no sideways scroll on Photos');
    await patternsTab(h, page);
    h.assert(await h.noOverflow(page), 'no sideways scroll on Patterns');
    const small = await page.evaluate(() => [...document.querySelectorAll('.sxp-shape, .sxp-hero .btn')].filter((b) => b.offsetParent).map((b) => Math.round(b.getBoundingClientRect().height)).filter((x) => x < 40));
    h.assert(!small.length, 'targets are large enough: ' + small);
    await page.evaluate(() => document.querySelector('.sxp-make').click());
    await page.waitForFunction(() => !!document.querySelector('#sx-modal .sxpm .sxp-modes') && !!document.querySelector('#sx-modal .sxp-apply') && !document.querySelector('#sx-modal .sxp-apply').disabled, null, { timeout: 15000 });
    await page.waitForTimeout(600);
    h.assert(await h.noOverflow(page), 'no sideways scroll in the maker');
    const fits = await page.evaluate(() => { const r = document.querySelector('#sx-modal .sxp-apply').getBoundingClientRect(); return { ok: r.right <= window.innerWidth + 1 && r.left >= -1 && r.height >= 43.5 && r.bottom <= window.innerHeight + 1, r: [r.left, r.right, r.top, r.bottom, r.height, innerWidth, innerHeight] }; });
    h.assert(fits.ok, 'Apply button on screen and 44px tall: ' + fits.r);
    await page.evaluate(() => document.querySelector('#sx-modal .sxp-apply').click());
    await page.waitForTimeout(300);
    const b = await bg(page);
    h.assert(b.spec && b.spec.kind === 'motif', 'applied from the phone');
    h.assert.noErrors(page);
  };
});

cases['textures: the Paper and Ink colours reach the page and the thumbnails (cream stays cream, not grey)'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  await h.openPanel(page, 'background', { tab: 'textures' });
  await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body .sx-pat').length >= 4, null, { timeout: 15000 });
  for (const id of ['canvas', 'concrete']) {
    await page.evaluate((i) => document.querySelector('.sx-pat[data-id="' + i + '"]').click(), id);
    await page.waitForTimeout(1200);
    const m = await page.evaluate(async () => {
      const cv = await window.LEStudio.scene.render(0.3, { includeBackground: true });
      const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      let r = 0, g = 0, b = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
      return [r / n, g / n, b / n];
    });
    /* Paper #f6efe1 is warm (red 21 above blue) and bright; the old multiply tint gave grey (mean red near 205). */
    h.assert(m[0] > 215 && m[0] - m[2] > 12, id + ' page keeps the cream Paper colour: ' + m.map(Math.round));
  }
  const thumb = await page.evaluate(() => new Promise((res) => {
    const u = document.querySelector('.sx-pat i').style.backgroundImage.slice(5, -2), im = new Image();
    im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let r = 0, b = 0, n = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; b += d[i + 2]; n++; } res([r / n, b / n]); };
    im.src = u;
  }));
  h.assert(thumb[0] > 215 && thumb[0] - thumb[1] > 12, 'thumbnails are cream too: ' + thumb.map(Math.round));
  h.assert.noErrors(page);
};

module.exports = cases;
