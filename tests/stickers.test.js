/* Stickers (assets/data/stickers.json, scripts/stickers-more.js): 100 added stickers with categories and tags, search,
   insert, recolour, and the withicons sticker styles in Elements > Stickers (loaded on demand). */
'use strict';
const cases = {};

cases['stickers: the data has 140+ stickers, every one small, with a category, tags and a recolour colour for the new ones'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  const r = await page.evaluate(async () => {
    const d = await (await fetch('/assets/data/stickers.json')).json();
    const ids = Object.keys(d.icons);
    return {
      n: ids.length,
      big: ids.filter((k) => d.icons[k].body.length > 3000),
      noCat: ids.filter((k) => !d.icons[k].category),
      noTags: ids.filter((k) => !d.icons[k].tags),
      cats: (d.categories || []).map((c) => c[0]),
      unsafe: ids.filter((k) => /<script|onload|href=|foreignObject/i.test(d.icons[k].body)),
      hasDiwali: !!d.icons['diwali-diya'] && !!d.icons['holi-colour-splash'] && !!d.icons['eid-crescent-star'] && !!d.icons['xmas-tree'],
      search: (d.search.diwali || []).concat(d.search.subscribe || []),
    };
  });
  h.assert(r.n >= 140, 'sticker count ' + r.n);
  h.assert.equal(r.big.length, 0);
  h.assert.equal(r.noCat.length, 0);
  h.assert.equal(r.noTags.length, 0);
  h.assert.equal(r.unsafe.length, 0);
  h.assert(r.hasDiwali, 'festival stickers present');
  h.assert(['badges', 'bubbles', 'doodles', 'faces', 'food', 'celebrate', 'social', 'tape', 'notes', 'marks'].every((c) => r.cats.includes(c)), 'categories: ' + r.cats);
  h.assert(r.search.includes('diwali-diya') && r.search.includes('social-subscribe-button'), 'search index has the words');
};

cases['stickers: search finds new stickers; one inserts and recolours (main colour swaps, the rest stays)'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const r = await page.evaluate(async () => {
    await LE.assets.load('stickers');
    const hits = LE.assets.search('birthday', { set: 'stickers', limit: 10 }).map((x) => x.id);
    const plain = LE.assets.svg('stickers:face-smile');
    const tinted = LE.assets.svg('stickers:face-smile', { color: '#2F6BFF' });
    const old = LE.assets.svg('stickers:heart', { color: '#00AA00' });
    return { hits, plain, tinted, old, list: LE.assets.stickerList().items.length };
  });
  h.assert(r.hits.includes('stickers:party-birthday-cake') && r.hits.includes('stickers:happy-birthday-text'), 'birthday hits: ' + r.hits);
  h.assert(r.plain.includes('#FFD23F') && !r.plain.includes('#2F6BFF'), 'plain keeps its colours');
  h.assert(r.tinted.includes('#2F6BFF') && !r.tinted.includes('#FFD23F'), 'main colour swapped');
  h.assert(r.tinted.includes('#110F17'), 'eyes and mouth keep their ink');
  h.assert(r.old.includes('#00AA00') && !/#E0668E/i.test(r.old), 'older stickers recolour to one colour');
  h.assert(r.list >= 140, 'stickerList ' + r.list);
  await page.evaluate(() => window.LEStudio.addSvg('stickers:face-smile'));
  await page.waitForFunction(() => window.LEStudio.scene.layers().length === 1, null, { timeout: 8000 });
  await page.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers()[0]; c.patch(l.id, { color: '#2F6BFF' }); });
  const m = await page.evaluate(() => window.LEStudio.scene.layers()[0].color);
  h.assert.equal(m, '#2F6BFF');
  h.assert.noErrors(page);
};

cases['stickers: every new sticker draws (valid SVG) in the studio'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const bad = await page.evaluate(async () => {
    await LE.assets.load('stickers');
    const out = [];
    for (const it of LE.assets.stickerList().items) {
      const m = LE.assets.svg(it.id, { color: '#E5484D' });
      const doc = new DOMParser().parseFromString(m, 'image/svg+xml');
      if (doc.querySelector('parsererror')) out.push(it.id);
    }
    return out;
  });
  h.assert.equal(bad.length, 0, 'invalid: ' + bad.join(','));
};

cases['stickers: the category page lists the new categories and the sticker styles load on demand'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await h.openPanel(page, 'elements');
  await page.waitForSelector('#sx-panel-body .el-cat', { timeout: 20000 });
  await page.evaluate(() => window.LEStudioPanels._elApi.open('stickers', { f: 'celebrate' }));
  await page.waitForSelector('.el-view .el-item', { timeout: 20000 });
  const n = await page.locator('.el-view .el-item').count();
  h.assert(n >= 10, 'celebrate stickers: ' + n);
  await page.locator('.el-view .el-item').first().click();
  await page.waitForFunction(() => window.LEStudio.scene.layers().length === 1, null, { timeout: 8000 });
  await page.evaluate(() => window.LEStudioPanels._elApi.open('stickers', { f: 'styles' }));
  await page.waitForSelector('.sx-wi-srow', { timeout: 25000 });
  const rows = await page.evaluate(() => [...document.querySelectorAll('.sx-wi-srow')].map((r) => r.getAttribute('data-style')));
  h.assert(['sticker', 'anime', 'plush', 'clay', 'gothic'].every((s) => rows.includes(s)), 'style rows: ' + rows);
  await page.waitForFunction(() => document.querySelectorAll('.sx-wi-srow .sx-wi-tile.is-ready').length >= 6, null, { timeout: 30000 });
  await page.locator('.sx-wi-srow[data-style="plush"] .sx-wi-tile').first().click();
  await page.waitForFunction(() => window.LEStudio.scene.layers().length === 2, null, { timeout: 15000 });
  const l = await page.evaluate(() => window.LEStudio.scene.layers()[1].assetId);
  h.assert(/^withicons:plush\//.test(l), 'inserted a plush icon: ' + l);
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  h.assert.noErrors(page);
};

cases['stickers: phone, styles rows fit and tiles are touch size'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'phone', 'Instagram post');
  await h.openPanel(page, 'elements');
  await page.waitForSelector('#sx-panel-body .el-cat', { timeout: 20000 });
  await page.evaluate(() => window.LEStudioPanels._elApi.open('stickers', { f: 'styles' }));
  await page.waitForSelector('.sx-wi-srow .sx-wi-tile', { timeout: 25000 });
  const small = await page.evaluate(() => [...document.querySelectorAll('.sx-wi-srow .sx-wi-tile, .sx-wi-srow .sx-link')].filter((t) => t.offsetParent && (t.getBoundingClientRect().height < 40)).length);
  h.assert.equal(small, 0, 'small targets');
  h.assert(await h.noOverflow(page), 'no sideways scroll');
};

module.exports = cases;
