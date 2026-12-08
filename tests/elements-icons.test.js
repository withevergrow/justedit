/* Elements search over the icon sets: typing "camera" shows Lucide and Phosphor results (fetched on demand from
   assets/data/lucide.json and phosphor.json) next to the withicons results; adding one makes a recolourable SVG layer. */
'use strict';
const cases = {};

cases['search "camera": Lucide and Phosphor groups appear, and one result can be added and recoloured'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await h.openPanel(page, 'elements', null);
  await page.waitForSelector('#sx-panel-body .el-cat', { timeout: 20000 });
  await page.locator('.el-head .sx-search input').fill('camera');
  await page.waitForFunction(() => !document.querySelector('.el-group.is-loading') && document.querySelector('.el-group[data-group="lucide"] .el-item') && document.querySelector('.el-group[data-group="phosphor"] .el-item'), null, { timeout: 30000 });
  const r = await page.evaluate(() => {
    const ids = (g) => [...document.querySelectorAll('.el-group[data-group="' + g + '"] .el-item')].map((b) => b.getAttribute('data-el-id'));
    return { wi: ids('icons'), lucide: ids('lucide'), phosphor: ids('phosphor'), titles: [...document.querySelectorAll('.el-group:not([hidden]) h3')].map((n) => n.textContent) };
  });
  h.assert(r.wi.length > 0, 'withicons results are still there: ' + JSON.stringify(r.wi.slice(0, 3)));
  h.assert(r.lucide.some((i) => /^svg:lucide:camera/.test(i)), 'Lucide camera: ' + r.lucide.slice(0, 4));
  h.assert(r.phosphor.some((i) => /^svg:phosphor:camera/.test(i)), 'Phosphor camera: ' + r.phosphor.slice(0, 4));
  for (const g of ['lucide', 'phosphor']) {
    const before = await page.evaluate(() => window.LEStudio.scene.layers().length);
    await page.locator('.el-group[data-group="' + g + '"] .el-item[data-el-id^="svg:' + g + ':camera"]').first().click();
    await page.waitForFunction((k) => window.LEStudio.scene.layers().length === k + 1, before, { timeout: 10000 });
    const l = await page.evaluate(() => { const ls = window.LEStudio.scene.layers(); const x = ls[ls.length - 1]; return { type: x.type, asset: x.assetId, svg: x.svg || '' }; });
    h.assert(l.type === 'svg' && l.asset.indexOf(g + ':camera') === 0, g + ' layer: ' + JSON.stringify(l).slice(0, 200));
    h.assert(/<svg/.test(l.svg) && /currentColor|fill=|stroke=/.test(l.svg), g + ' layer is SVG markup');
  }
  h.assert.noErrors(page);
};

module.exports = cases;
