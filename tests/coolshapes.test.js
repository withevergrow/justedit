'use strict';
/* Cool shapes (Grainy and Solid sets): data, lazy loading, insert, palettes and per-colour editing, grain kept. assets/js/le-coolshapes.js */
const fs = require('fs');
const path = require('path');
const cases = {};
const DIR = path.join(__dirname, '..', 'assets', 'data', 'illustrations', 'coolshapes');

cases['the manifest lists both sets, every file exists, MIT, and the grain is in Grainy only'] = async ({ h }) => {
  const m = JSON.parse(fs.readFileSync(path.join(DIR, 'sets.json'), 'utf8'));
  h.assert.equal(m.licence, 'MIT', 'MIT licence');
  h.assert(m.credit && m.source, 'credit and source');
  h.assert(m.sets.length === 2 && m.items.length >= 200, 'both sets: ' + m.items.length);
  const ids = {};
  m.items.forEach((it) => {
    h.assert(!ids[it.id], 'unique ' + it.id); ids[it.id] = 1;
    h.assert(it.tags.length >= 6 && it.title && it.fam, 'tags, title, family: ' + it.id);
    const file = path.join(DIR, it.file);
    h.assert(fs.existsSync(file), 'file exists ' + it.file);
    const t = fs.readFileSync(file, 'utf8');
    h.assert(!/<script|foreignObject|\son[a-z]+\s*=|href=|<image/i.test(t), 'no scripts or links: ' + it.id);
    h.assert.equal(/feTurbulence/.test(t), it.set === 'grainy', 'grain only in Grainy: ' + it.id);
  });
  const fams = new Set(m.items.map((i) => i.fam));
  ['ellipse', 'flower', 'moon', 'star', 'triangle', 'wheel'].forEach((f) => h.assert(fams.has(f), 'family ' + f));
};

cases['nothing loads on first paint; the two Elements tiles are registered'] = async ({ browser, base, h }) => {
  const hits = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.on('request', (r) => { if (/coolshapes/i.test(r.url())) hits.push(r.url()); });
  await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.waitForTimeout(600);
  h.assert.equal(hits.length, 0, 'requests on first paint: ' + hits.join(', '));
  h.assert(await page.evaluate(() => !window.LE.coolshapes), 'LE.coolshapes is not defined yet');
  const ids = await page.evaluate(() => window.LE.elementsCategories.map((c) => c.id).filter((i) => /^coolshapes-/.test(i)));
  h.assert.equal(ids.join(), 'coolshapes-grainy,coolshapes-solid', 'both tiles registered');
  await ctx.close();
};

cases['browser loads lazily, a tap inserts, palettes and colour edits recolour, the grain stays, undo works'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const n0 = (await h.layers(page)).length;
  await page.evaluate(async () => {
    await window.LE.modules.need('coolshapes');
    const host = document.createElement('div'); host.id = 'cg-host'; host.style.cssText = 'position:fixed;right:0;top:0;width:340px;height:600px;overflow:auto;z-index:99999;background:#fff';
    document.body.appendChild(host);
    window.LE.elementsCategories.find((c) => c.id === 'coolshapes-grainy').open(window.LEStudio, host);
  });
  await page.waitForSelector('#cg-host .il-tile:not(.is-skel)', { timeout: 20000 });
  const tiles = await page.locator('#cg-host .il-tile').count();
  h.assert(tiles > 0 && tiles <= 30, 'first batch only: ' + tiles);
  const total = await page.evaluate(() => window.LE.coolshapes.list({ set: 'grainy' }).then((a) => a.length));
  h.assert(total > tiles, 'more than one batch exists: ' + total);
  await page.locator('#cg-host .il-chip[data-fam="star"]').click();
  await page.waitForFunction(() => /\d+ shapes/.test(document.querySelector('#cg-host .il-count').textContent), null, { timeout: 8000 });
  await page.locator('#cg-host .il-tile:not(.is-skel)').first().click();
  await page.waitForFunction((n) => window.LEStudio.scene.layers().length > n, n0, { timeout: 8000 });
  const layer = (await h.layers(page)).slice(-1)[0];
  h.assert(layer.type === 'svg' && /^cshape:grainy-star-/.test(layer.assetId), 'a Grainy star was added: ' + layer.assetId);
  h.assert(/feTurbulence/.test(layer.svg) && /data-cs="/.test(layer.svg), 'grain filter present and colours tagged');
  await page.evaluate((id) => window.LEStudio.scene.select([id]), layer.id);
  await h.openPanel(page, 'edit');
  await page.waitForSelector('#sx-panel-body .cg-colours .cg-pal', { timeout: 15000 });
  const pals = await page.locator('#sx-panel-body .cg-pal').count();
  h.assert(pals >= 8 && pals <= 10, 'suggested palettes: ' + pals);
  h.assert((await page.locator('#sx-panel-body .cg-pal img').first().getAttribute('src')).indexOf('data:image/svg+xml') === 0, 'palette thumbnails preview the shape');
  const nCols = await page.locator('#sx-panel-body .cg-colour-list .sx-swatch-btn').count();
  const cols0 = await page.evaluate((s) => window.LE.coolshapes.colors(s), layer.svg);
  h.assert(nCols >= 2 && nCols === cols0.length, 'one swatch per distinct colour: ' + nCols + ' vs ' + cols0.length);
  await page.locator('#sx-panel-body .cg-pal[data-pal="neon"]').click();
  await page.waitForTimeout(300);
  const after = (await h.layers(page)).find((l) => l.id === layer.id).svg;
  const cols1 = await page.evaluate((s) => window.LE.coolshapes.colors(s), after);
  h.assert(JSON.stringify(cols1) !== JSON.stringify(cols0), 'the palette changed the colours');
  const neon = ['#12002b', '#7a00ff', '#ff00c8', '#00f0ff', '#c6ff00'];
  h.assert(cols1.every((c) => neon.indexOf(c) >= 0), 'every colour now comes from the palette: ' + cols1);
  h.assert(/feTurbulence/.test(after) && /cs_noise_/.test(after) && /mix-blend-mode:overlay/.test(after) && /<mask/.test(after), 'the grain, mask and blend survive recolouring');
  /* per-colour edit through the API the swatch uses; only that colour changes */
  const one = await page.evaluate((s) => { const I = window.LE.coolshapes; const o = I.recolor(s, { 0: '#123456' }); return { c: I.colors(o), grain: /feTurbulence/.test(o), a: I.colors(s) }; }, after);
  h.assert.equal(one.c[0], '#123456', 'colour 1 changed');
  h.assert.equal(one.c.slice(1).join(), one.a.slice(1).join(), 'the others did not');
  h.assert(one.grain, 'grain intact');
  await page.evaluate(() => window.LEStudio.scene.undo());
  await page.waitForTimeout(200);
  const undone = (await h.layers(page)).find((l) => l.id === layer.id).svg;
  h.assert.equal(undone, layer.svg, 'one undo restores the colours');
  h.assert.noErrors(page);
};

cases['Solid set: search by family word, insert, no grain, palette applies'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const r = await page.evaluate(async () => {
    await window.LE.modules.need('coolshapes');
    const I = window.LE.coolshapes;
    const moons = await I.list({ set: 'solid', q: 'crescent' });
    const none = await I.list({ set: 'solid', q: 'zzqxv' });
    const svg = await I.load(moons[0].id);
    const out = I.applyPalette(svg, I.palettes.find((p) => p.id === 'ocean'));
    return { n: moons.length, none: none.length, grain: /feTurbulence/.test(svg), diff: out !== svg, cols: I.colors(out), pal: I.palettes.length };
  });
  h.assert(r.n >= 5, 'crescent finds moons: ' + r.n);
  h.assert.equal(r.none, 0, 'nonsense finds nothing');
  h.assert(!r.grain, 'Solid has no grain');
  h.assert(r.diff && r.cols.length >= 2, 'palette recoloured it');
  h.assert(r.pal >= 8, 'palettes: ' + r.pal);
  h.assert.noErrors(page);
};

cases['a phone fits: no sideways scroll, big enough tiles and chips'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'phone', 'Instagram post');
  await page.evaluate(async () => {
    await window.LE.modules.need('coolshapes');
    const host = document.createElement('div'); host.id = 'cg-host'; host.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;padding:12px;overflow:auto;z-index:99999;background:#fff;box-sizing:border-box';
    document.body.appendChild(host);
    window.LE.elementsCategories.find((c) => c.id === 'coolshapes-solid').open(window.LEStudio, host);
  });
  await page.waitForSelector('#cg-host .il-tile:not(.is-skel)', { timeout: 20000 });
  const small = await page.evaluate(() => [].slice.call(document.querySelectorAll('#cg-host .il-tile, #cg-host .il-chip')).filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.width < 43 || r.height < 33); }).length);
  h.assert.equal(small, 0, 'tiles and chips are big enough to tap');
  h.assert(await h.noOverflow(page), 'no sideways scroll');
};

module.exports = cases;
