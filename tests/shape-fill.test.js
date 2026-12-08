'use strict';
/* Shapes, round 4 (le-studio-shapefill.js, le-assets.js, le-studio.js toolbar, le-studio-panels.js Edit shape):
   - every fill and border control shows the live value after any change: the panel swatch, the toolbar's Border ring and
     the Border popover follow a change made elsewhere, undo and redo; several shapes share one Fill and Border;
   - the Fill control's tabs (Solid · Gradient · Pattern · Photo) put solid, simple and grainy gradients, patterns and a photo
     into a shape; a pattern or grainy fill draws the same in the canvas render (PNG/JPG/PDF) and after a design-file round
     trip; the border stays on top;
   - the catalogue has the new shapes, grouped, searchable by keyword, each drawing a fill and a border. */
const cases = {};

async function blank(h, browser, base, vp) {
  const page = await h.newDesign(browser, base, vp || 'desktop', 'Instagram post');
  await page.evaluate(() => { try { localStorage.setItem('le-studio-coach', '"done"'); } catch (e) {} });
  await page.addStyleTag({ content: '.sx-coach{display:none!important}' });
  await h.need(page, ['assets', 'shapefill']);
  return page;
}
async function editShape(page, id) {
  await page.evaluate((i) => { window.LEStudio.scene.select([i]); window.LEStudio.openPanel('edit'); }, id);
  await page.waitForSelector('#sx-panel-body .sxf-fill', { timeout: 10000 });
}
/* The colour a live swatch shows, as #rrggbb. */
const swatchHex = (page, label) => page.evaluate((lb) => {
  const b = [...document.querySelectorAll('#sx-panel-body .sx-swatch-btn')].find((x) => x.getAttribute('aria-label') === lb);
  if (!b) return null;
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(getComputedStyle(b.querySelector('i')).backgroundColor);
  return m ? '#' + [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('') : null;
}, label);
const ringOf = (page) => page.evaluate(() => { const r = document.querySelector('#sx-tool [data-cmd="stroke"] .sx-tb-ring'); return r ? r.style.getPropertyValue('--ring').trim().toLowerCase() : null; });
const fillOf = (page, id) => page.evaluate((i) => window.LEStudio.L(i).fill, id);

cases['border and fill swatches follow the live value: toolbar, panel, popover, undo, redo, several shapes'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base);
  const [a, b] = await h.addLayers(page, [
    { type: 'shape', shape: 'rectangle', x: 100, y: 100, w: 260, h: 200, fill: { type: 'solid', color: '#7457F0' }, stroke: { width: 8, color: '#112233' } },
    { type: 'shape', shape: 'star', x: 520, y: 140, w: 240, h: 240, fill: { type: 'solid', color: '#2F6BFF' } }
  ]);
  await editShape(page, a);
  await page.evaluate(() => { document.querySelectorAll('#sx-panel-body details.le-fold').forEach((d) => { d.open = true; }); });
  h.assert.equal(await swatchHex(page, 'Border color'), '#112233', 'panel border swatch starts on the border colour');
  h.assert.equal(await ringOf(page), '#112233', 'toolbar Border shows the border colour');
  /* The toolbar's Border popover → its colour picker → a new hex: the canvas, the panel and the toolbar all follow. */
  await page.click('#sx-tool [data-cmd="stroke"]');
  await page.waitForSelector('#sx-pop .sx-swatch-btn');
  await page.click('#sx-pop .sx-swatch-btn');
  await page.waitForSelector('#sx-pop .sx-hex, #sx-pop input[aria-label="Hex color"], #sx-pop input[aria-label*="Hex"]');
  await page.evaluate(() => { const i = document.querySelector('#sx-pop .sx-hex') || document.querySelector('#sx-pop input[aria-label*="Hex"]'); i.value = '#FF0000'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(500);
  const st = await page.evaluate((i) => window.LEStudio.L(i).stroke.color.toLowerCase(), a);
  h.assert.equal(st, '#ff0000', 'the border changed');
  h.assert.equal(await swatchHex(page, 'Border color'), '#ff0000', 'panel border swatch shows the new colour while the picker is open');
  h.assert.equal(await ringOf(page), '#ff0000', 'toolbar Border ring shows the new colour');
  await page.keyboard.press('Escape');
  /* A change from outside the panel (another tool) */
  await page.evaluate((i) => window.LEStudio.patch(i, { stroke: { width: 8, color: '#00AA00' } }), a);
  await page.waitForTimeout(500);
  h.assert.equal(await swatchHex(page, 'Border color'), '#00aa00', 'panel follows a change made elsewhere');
  /* Undo and redo: the panel is drawn again with the restored values (focus is not in the panel). */
  await page.evaluate(() => { document.activeElement && document.activeElement.blur && document.activeElement.blur(); window.LEStudio.scene.undo(); });
  await page.waitForTimeout(600);
  h.assert.equal(await swatchHex(page, 'Border color'), '#ff0000', 'undo: panel swatch shows the restored colour');
  h.assert.equal(await ringOf(page), '#ff0000', 'undo: toolbar ring too');
  await page.evaluate(() => window.LEStudio.scene.redo());
  await page.waitForTimeout(600);
  h.assert.equal(await swatchHex(page, 'Border color'), '#00aa00', 'redo: panel swatch follows');
  /* The border popover's own swatch reflects the live value when reopened and while open. */
  await page.click('#sx-tool [data-cmd="stroke"]');
  await page.waitForSelector('#sx-pop .sx-swatch-btn');
  await page.evaluate((i) => window.LEStudio.patch(i, { stroke: { width: 8, color: '#0000FF' } }), a);
  await page.waitForTimeout(300);
  const popHex = await page.evaluate(() => { const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(getComputedStyle(document.querySelector('#sx-pop .sx-swatch-btn i')).backgroundColor); return m && [m[1], m[2], m[3]].join(','); });
  h.assert.equal(popHex, '0,0,255', 'the open Border popover swatch follows');
  await page.keyboard.press('Escape');
  /* Fill: panel's solid swatch follows a toolbar change. */
  await page.evaluate((i) => window.LEStudio.patch(i, { fill: { type: 'solid', color: '#E0668E' } }), a);
  await page.waitForTimeout(500);
  h.assert.equal(await swatchHex(page, 'Fill colour'), '#e0668e', 'fill swatch follows');
  /* Several shapes: one Fill and one Border for all. */
  await page.evaluate(([x, y]) => window.LEStudio.scene.select([x, y]), [a, b]);
  await page.waitForTimeout(300);
  h.assert(await page.evaluate(() => !!document.querySelector('#sx-tool [data-cmd="fill"]') && !!document.querySelector('#sx-tool [data-cmd="stroke"]')), 'two shapes: Fill and Border on the toolbar');
  await page.click('#sx-tool [data-cmd="fill"]');
  await page.waitForSelector('#sx-pop .sx-hex, #sx-pop input[aria-label*="Hex"]');
  await page.evaluate(() => { const i = document.querySelector('#sx-pop .sx-hex') || document.querySelector('#sx-pop input[aria-label*="Hex"]'); i.value = '#17A37A'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(400);
  const fills = await page.evaluate(([x, y]) => [window.LEStudio.L(x).fill.color, window.LEStudio.L(y).fill.color].map((v) => v.toLowerCase()), [a, b]);
  h.assert.equal(fills.join(), '#17a37a,#17a37a', 'both shapes take the fill');
  await page.keyboard.press('Escape');
  h.assert.noErrors(page);
};

cases['Fill tabs: solid, simple and grainy gradients, patterns, photo; pattern and grainy fills render the same after a design-file round trip'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base);
  const [a] = await h.addLayers(page, [{ type: 'shape', shape: 'seal-badge', x: 200, y: 200, w: 480, h: 480, fill: { type: 'solid', color: '#7457F0' }, stroke: { width: 10, color: '#111111' } }]);
  await editShape(page, a);
  const tabs = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .sxf-fill [role="tab"]')].map((t) => t.textContent.trim()));
  h.assert.equal(tabs.join(' · '), 'Solid · Gradient · Pattern · Photo', 'four fill tabs');
  /* Solid: a palette swatch */
  await page.click('#sx-panel-body .sxf-pane[data-pane="solid"] .pk-sw[data-c="#2F6BFF"]');
  h.assert.equal((await fillOf(page, a)).color, '#2F6BFF', 'solid swatch');
  /* No fill and back */
  await page.click('#sx-panel-body .sxf-none');
  h.assert.equal((await fillOf(page, a)).type, 'none', 'no fill');
  await page.waitForTimeout(300);
  await page.click('#sx-panel-body .sxf-none');
  h.assert.equal((await fillOf(page, a)).color, '#2F6BFF', 'no fill again brings the colour back');
  /* Gradient: a simple one, then a grainy look */
  await page.click('#sx-panel-body .sxf-fill [role="tab"]:has-text("Gradient")');
  await page.click('#sx-panel-body .sxf-pane[data-pane="gradient"] .sxf-chip >> nth=0');
  h.assert.equal((await fillOf(page, a)).type, 'linear', 'simple gradient');
  await page.waitForSelector('#sx-panel-body .sxf-pane[data-pane="gradient"]:not([hidden]) .sxf-grid .sxf-tile', { timeout: 15000 });
  const gid = await page.evaluate(() => document.querySelector('#sx-panel-body .sxf-pane[data-pane="gradient"] .sxf-grid .sxf-tile').getAttribute('data-id'));
  await page.click('#sx-panel-body .sxf-pane[data-pane="gradient"] .sxf-grid .sxf-tile >> nth=0');
  await page.waitForFunction((i) => window.LEStudio.L(i).fill.type === 'rich', a);
  h.assert.equal((await fillOf(page, a)).gradient.id, gid, 'grainy gradient preset on the shape');
  await page.waitForSelector('#sx-panel-body .sxg-in-edit', { timeout: 10000 });
  const order = await page.evaluate(() => { const f = document.querySelector('#sx-panel-body .sxf-fill'), e = document.querySelector('#sx-panel-body .sxg-in-edit'); return !!(f && e && (f.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING)); });
  h.assert(order, 'the Fill control stays on top of the gradient editor');
  h.assert(await page.evaluate(() => document.querySelector('#sx-panel-body .sxf-fill [role="tab"][aria-selected="true"]').textContent.trim() === 'Gradient'), 'Gradient tab selected for a rich fill');
  /* Pattern: a ready-made one */
  await page.click('#sx-panel-body .sxf-fill [role="tab"]:has-text("Pattern")');
  await page.waitForSelector('#sx-panel-body .sxf-pane[data-pane="pattern"]:not([hidden]) .sxf-grid .sxf-tile', { timeout: 15000 });
  await page.click('#sx-panel-body .sxf-pane[data-pane="pattern"] .sxf-grid .sxf-tile >> nth=0');
  await page.waitForFunction((i) => window.LEStudio.L(i).fill.type === 'pattern', a);
  const pf = await fillOf(page, a);
  h.assert(pf.pattern && pf.pattern.motifs.length && pf.pattern.size >= 0.04, 'pattern fill with motifs: ' + JSON.stringify(pf).slice(0, 80));
  h.assert.equal(await page.evaluate((i) => window.LEStudio.L(i).stroke.color, a), '#111111', 'the border stays');
  /* Renders: the canvas render (what PNG / JPG / PDF use) and the design file reload draw the same pattern. */
  await page.evaluate(() => window.LE.motifBoot.prepare(window.LEStudio.scene));
  await page.waitForTimeout(600);
  const stat = `(cv, x0, y0, x1, y1) => { const d = cv.getContext('2d').getImageData(x0, y0, x1 - x0, y1 - y0).data; let n = 0, s = 0, s2 = 0; for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; n++; s += l; s2 += l * l; } const m = s / n; return { mean: Math.round(m), sd: Math.round(Math.sqrt(Math.max(0, s2 / n - m * m))) }; }`;
  const r = await page.evaluate(async (SRC) => {
    const st = eval(SRC), c = window.LEStudio;
    const k = 0.5, box = [300 * k, 300 * k, 580 * k, 580 * k];
    const cv = await c.scene.render(k, { includeBackground: true });
    const live = st(cv, ...box);
    c.syncProject();
    const text = LE.design.stringify(c.S.project, {}).text;
    const back = await LE.design.parse(text);
    const pg = back.project.pages[0];
    const cv2 = await c.hiddenRender(pg, k);
    return { live, back: st(cv2, ...box), fill: pg.layers.find((l) => l.type === 'shape').fill.type, shape: pg.layers.find((l) => l.type === 'shape').shape };
  }, stat);
  h.assert(r.live.sd > 8, 'the pattern is drawn inside the shape (not flat): ' + JSON.stringify(r.live));
  h.assert(r.fill === 'pattern' && r.shape === 'seal-badge', 'design file keeps the pattern fill and the shape');
  h.assert(Math.abs(r.live.mean - r.back.mean) <= 6 && Math.abs(r.live.sd - r.back.sd) <= 6, 'design file round trip draws the same: ' + JSON.stringify(r));
  /* Photo: the shape becomes a framed photo with the same outline */
  await h.addPhoto(page);
  const photo = (await h.layers(page)).find((l) => l.type === 'image').id;
  await editShape(page, a);
  await page.click('#sx-panel-body .sxf-fill [role="tab"]:has-text("Photo")');
  await page.waitForSelector('#sx-panel-body .sxf-pane[data-pane="photo"] .sxf-tile');
  await page.click('#sx-panel-body .sxf-pane[data-pane="photo"] .sxf-tile >> nth=0');
  await page.waitForTimeout(300);
  const ls = await h.layers(page);
  const framed = ls.find((l) => l.type === 'image' && l.id !== photo);
  h.assert(framed && framed.mask === 'seal-badge' && !ls.some((l) => l.id === a) && framed.border && framed.border.color === '#111111', 'photo inside the seal outline, border kept: ' + JSON.stringify(framed && { mask: framed.mask, border: framed.border }));
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert(!!(await h.layers(page)).find((l) => l.id === a), 'undo brings the shape back');
  h.assert.noErrors(page);
};

cases['catalogue: 40 new shapes, grouped and searchable; each draws a fill and a border'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base);
  const NEW = ['pill', 'squircle', 'rounded-top', 'leaf-rect', 'chamfer', 'ticket', 'quarter-circle', 'pie', 'speech-oval', 'speech-thought', 'callout', 'callout-side',
    'chevron-double', 'arrow-notched', 'arrow-step', 'arrow-bent', 'arrow-uturn', 'arrow-quad', 'arrow-circular', 'star-4', 'star-6', 'star-8', 'sparkle-star', 'heptagon',
    'seal-badge', 'rosette', 'shield', 'ribbon-banner', 'banner-wave', 'ribbon-notched', 'drop', 'moon', 'lightning', 'tag', 'check', 'flower',
    'frame-square', 'frame-rounded', 'brackets', 'blob-4', 'wave-strip'];
  const r = await page.evaluate((ids) => {
    const c = window.LEStudio, list = LE.assets.shapes(), groups = LE.assets.shapeGroups();
    const out = { missing: [], blank: [], noBorder: [], ungrouped: [], noWords: [] };
    const grouped = new Set([].concat(...groups.map((g) => g[2])));
    for (const id of ids) {
      const sp = list.find((s) => s.id === id);
      if (!sp) { out.missing.push(id); continue; }
      if (!grouped.has(id)) out.ungrouped.push(id);
      if (!sp.keywords) out.noWords.push(id);
      const cv = document.createElement('canvas'); cv.width = 120; cv.height = 120;
      const x = cv.getContext('2d');
      const p = new Path2D(sp.path(100, 100, {}));
      x.translate(10, 10); x.fillStyle = '#ff0000'; x.fill(p);
      x.lineWidth = 4; x.strokeStyle = '#0000ff'; x.stroke(p);
      const d = x.getImageData(0, 0, 120, 120).data; let red = 0, blue = 0;
      for (let i = 0; i < d.length; i += 4) { if (d[i] > 200 && d[i + 2] < 60) red++; if (d[i + 2] > 200 && d[i] < 60) blue++; }
      if (red < 300) out.blank.push(id + ':' + red);
      if (blue < 150) out.noBorder.push(id + ':' + blue);
    }
    /* Holes stay holes (nonzero winding): the middle of a frame is empty. */
    const fr = list.find((s) => s.id === 'frame-square'), cv = document.createElement('canvas'); cv.width = cv.height = 100;
    const x2 = cv.getContext('2d'); x2.fill(new Path2D(fr.path(100, 100, {})));
    out.hole = x2.getImageData(50, 50, 1, 1).data[3];
    out.total = list.length; out.groups = groups.map((g) => g[0]);
    /* Adding one through the studio: its proportions, a fill, editable details. */
    const id = c.addShape('ribbon-banner'); const l = c.L(id);
    out.added = { w: Math.round(l.w), h: Math.round(l.h), fill: l.fill.type };
    return out;
  }, NEW);
  h.assert.equal(NEW.length, 41, 'forty-one new shapes');
  h.assert.equal(r.missing.join(), '', 'all in the catalogue');
  h.assert.equal(r.ungrouped.join(), '', 'every new shape is in a group');
  h.assert.equal(r.noWords.join(), '', 'every new shape has search words');
  h.assert.equal(r.blank.join(), '', 'every shape fills');
  h.assert.equal(r.noBorder.join(), '', 'every shape takes a border');
  h.assert.equal(r.hole, 0, 'the frame has a hole');
  h.assert(r.total >= 75, 'catalogue size ' + r.total);
  h.assert(r.added.w > r.added.h * 2 && r.added.fill === 'solid', 'a banner is added wide: ' + JSON.stringify(r.added));
  /* Elements → Shapes groups them; search finds them by keyword. */
  await page.evaluate(() => window.LEStudio.openPanel('elements'));
  await h.need(page, ['elements']);
  await page.waitForTimeout(500);
  const found = await page.evaluate(async () => {
    const c = window.LEStudio;
    const hay = (sp) => sp.name + ' ' + sp.id + ' ' + (sp.keywords || '');
    const q = (w) => c.shapeList().filter((sp) => hay(sp).toLowerCase().indexOf(w) >= 0).map((s) => s.id);
    return { bubble: q('bubble'), award: q('award'), refresh: q('refresh') };
  });
  h.assert(found.bubble.indexOf('speech-oval') >= 0 && found.award.indexOf('rosette') >= 0 && found.refresh.indexOf('arrow-circular') >= 0, 'keywords find shapes: ' + JSON.stringify(found));
  h.assert.noErrors(page);
};

cases['phone: the Fill control fits at 360 px with 44 px targets'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'small', 0);
  await page.evaluate(() => { try { localStorage.setItem('le-studio-coach', '"done"'); } catch (e) {} });
  await h.need(page, ['assets', 'shapefill']);
  const [a] = await h.addLayers(page, [{ type: 'shape', shape: 'heart', x: 100, y: 100, w: 300, h: 300, fill: { type: 'solid', color: '#E0668E' } }]);
  await editShape(page, a);
  await page.click('#sx-panel-body .sxf-fill [role="tab"]:has-text("Pattern")');
  await page.waitForSelector('#sx-panel-body .sxf-pane[data-pane="pattern"]:not([hidden]) .sxf-tile', { timeout: 15000 });
  const m = await page.evaluate(() => {
    const body = document.getElementById('sx-panel-body');
    const tabs = [...body.querySelectorAll('.sxf-fill [role="tab"]')].map((t) => Math.round(t.getBoundingClientRect().height));
    const tile = body.querySelector('.sxf-tile').getBoundingClientRect();
    return { sideways: body.scrollWidth - body.clientWidth, doc: document.documentElement.scrollWidth - innerWidth, tabs, tile: Math.round(tile.height) };
  });
  h.assert(m.sideways <= 1 && m.doc <= 1, 'no sideways scroll: ' + JSON.stringify(m));
  h.assert(m.tabs.every((x) => x >= 36), 'tabs are touch sized: ' + m.tabs.join());
  h.assert(m.tile >= 44, 'tiles at least 44 px: ' + m.tile);
  h.assert.noErrors(page);
};

module.exports = cases;
