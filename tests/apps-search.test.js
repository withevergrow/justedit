'use strict';
/* The studio's Apps panel search and the Ctrl+K / Cmd+K / "/" search inside the studio (le-studio-panels-more.js, app.js):
   quick makers, the shape generator, the pattern maker and the other generators are found by name or job, open in place,
   and the built-in maker list stays in step with the makers that exist. */
const cases = {};

async function studio(browser, base, h) {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LE && window.LE.modules);
  await h.settle(page);
  await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Test'));
  return page;
}
/* Visible groups of the Apps panel: [heading, [row names]] in screen order. */
const groups = (page) => page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .sxm-apps .pk-sec')].filter((s) => !s.hidden)
  .map((s) => [s.querySelector('h3').textContent.trim(), [...s.querySelectorAll('.sxm-row')].filter((b) => !b.hidden).map((b) => b.querySelector('.pk-tile-l').textContent.trim())]));
async function search(page, q) {
  await page.fill('#sx-panel-body input[aria-label="Search apps"]', q);
  await page.waitForTimeout(150);
  return groups(page);
}

cases['the maker list in the Apps search matches every quick maker'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await h.openPanel(page, 'apps');
  const r = await page.evaluate(async () => {
    await window.LE.modules.need('makers');
    const all = (await window.LE.makers.ready()).map((m) => m.id).sort();
    return { all, listed: window.LEStudioApps.makers().slice().sort() };
  });
  h.assert.equal(JSON.stringify(r.listed), JSON.stringify(r.all), 'MAKER_ROWS in le-studio-panels-more.js lists every maker');
};

cases['Apps: a Generate group, makers found by search, best group first, order back when cleared'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await h.openPanel(page, 'apps');
  await page.waitForSelector('#sx-panel-body .sxm-row');
  const start = await groups(page);
  const gen = start.find((g) => g[0] === 'Generate');
  h.assert(gen, 'a Generate group');
  ['Shape generator', 'Pattern maker', 'Gradient backgrounds', 'Waves and shapes', 'Blurry blobs'].forEach((n) => h.assert(gen[1].includes(n), n + ' in Generate'));
  h.assert(!start.some((g) => g[0] === 'Quick makers'), 'makers stay out of the list until a search');

  const cert = await search(page, 'certificate');
  h.assert.equal(cert[0][0], 'Quick makers', 'the makers group leads for "certificate"');
  h.assert.equal(cert[0][1][0], 'Certificate', 'Certificate first');
  h.assert(cert.every((g) => g[1].length > 0), 'no empty group headings');

  const svg = await search(page, 'svg shape');
  h.assert.equal(svg[0][1][0], 'Shape generator', 'svg shape finds the shape generator first');
  const bg = await search(page, 'background generator');
  h.assert(bg.some((g) => g[1].includes('Pattern maker') && g[1].includes('Gradient backgrounds')), 'background generators found');

  const again = await search(page, '');
  h.assert.equal(JSON.stringify(again), JSON.stringify(start), 'clearing the search restores the list');

  await search(page, 'certificate');
  await page.click('#sx-panel-body [data-app="maker-certificate"]');
  await page.waitForFunction(() => window.LEStudioMakers && window.LEStudioMakers.form(), null, { timeout: 20000 });
  h.assert.noErrors(page);
};

cases['Ctrl+K and / in the studio: the studio quick search, Enter opens a result in place'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await page.evaluate(() => { window.LEStudio.scene.select([]); if (document.activeElement) document.activeElement.blur(); });
  await page.keyboard.press('Control+k');
  await page.waitForSelector('dialog.le-qs[open]');
  h.assert.equal(await page.locator('dialog.le-sx[open]').count(), 0, 'not the site search');
  await page.fill('dialog.le-qs input', 'pattern');
  await page.waitForFunction(() => (window.LEStudioSearch.results()[0] || {}).name === 'Pattern maker', null, { timeout: 15000 });
  h.assert(/Tools/.test(await page.evaluate(() => window.LEStudioSearch.results()[0].section)), 'tools come first');
  await page.press('dialog.le-qs input', 'Enter');
  await page.waitForSelector('#sx-modal .sxpm', { timeout: 20000 });
  h.assert(!(await page.evaluate(() => window.LEStudioSearch.isOpen())), 'the search closes');
  h.assert(/\/studio\/?/.test(new URL(page.url()).pathname), 'no page change');

  await page.keyboard.press('Escape');
  await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
  await page.keyboard.press('/');
  await page.waitForSelector('dialog.le-qs[open]');
  await page.fill('dialog.le-qs input', 'shape generator');
  await page.waitForFunction(() => (window.LEStudioSearch.results()[0] || {}).name === 'Shape generator', null, { timeout: 15000 });
  /* typos within a letter or two still find the tool */
  await page.fill('dialog.le-qs input', 'remvoe backgorund');
  await page.waitForFunction(() => (window.LEStudioSearch.results()[0] || {}).name === 'Remove background', null, { timeout: 5000 });
  h.assert.noErrors(page);
};

cases['Studio quick search: "text behind image" puts Text behind a photo first, no unrelated generators'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await page.click('#sx-head [data-search]');
  await page.waitForSelector('dialog.le-qs[open]');
  await page.fill('dialog.le-qs input', 'text behind image');
  await page.waitForFunction(() => window.LEStudioSearch.results().length > 0, null, { timeout: 15000 });
  await page.waitForTimeout(600);
  const r = await page.evaluate(() => window.LEStudioSearch.results().filter((x) => /Tools/.test(x.section)).map((x) => x.name));
  h.assert.equal(r[0], 'Text behind a photo', 'the feature is first');
  ['Texture backgrounds', 'Woven'].forEach((n) => h.assert(!r.includes(n), n + ' is not listed'));
  h.assert.equal(await page.locator('dialog.le-qs .is-active kbd.qs-enter').count(), 1, 'the Enter keycap shows on the active row');
  h.assert.equal(await page.evaluate(() => [...document.querySelectorAll('dialog.le-qs .qs-enter')].filter((k) => getComputedStyle(k).visibility === 'visible').length), 1, 'and only there');
  h.assert.noErrors(page);
};

cases['Studio quick search: only Design Studio results in the Design Studio, only PDF results in the PDF Studio'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await page.keyboard.press('Control+k');
  await page.waitForSelector('dialog.le-qs[open]');
  const chips = await page.evaluate(() => [...document.querySelectorAll('dialog.le-qs .qs-chips button')].map((b) => b.textContent));
  h.assert.equal(chips.join(','), 'All,Tools,Templates,Elements,Photos,Vectors,Fonts,Help', 'design chips');
  await page.fill('dialog.le-qs input', 'merge pdf');
  await page.waitForTimeout(1500);
  const d = await page.evaluate(() => window.LEStudioSearch.results().map((x) => x.key));
  h.assert(!d.some((k) => /^p:/.test(k)), 'no PDF Studio tools in the Design Studio');
  h.assert(!d.some((k) => /^g:help\/(merge|split|sign-a-pdf|compress)/.test(k)), 'no PDF guides in the Design Studio');

  const pdf = await h.open(browser, base, '/pdf-studio/', 'desktop');
  await pdf.waitForFunction(() => window.PS && window.PS.S);
  await h.settle(pdf);
  await pdf.keyboard.press('Control+k');
  await pdf.waitForSelector('dialog.le-qs[open]');
  const pchips = await pdf.evaluate(() => [...document.querySelectorAll('dialog.le-qs .qs-chips button')].map((b) => b.textContent));
  h.assert.equal(pchips.join(','), 'All,Tools,Pages,Help', 'PDF chips');
  await pdf.fill('dialog.le-qs input', 'remove background');
  await pdf.waitForTimeout(1500);
  const p = await pdf.evaluate(() => window.LEStudioSearch.results().map((x) => x.key));
  h.assert(!p.some((k) => /^(t|a|tp|ph|vx):/.test(k)), 'no Design Studio tools, templates, photos or vectors in the PDF Studio');
  await pdf.fill('dialog.le-qs input', 'combine pdfs');
  await pdf.waitForFunction(() => (window.LEStudioSearch.results()[0] || {}).name === 'Merge files', null, { timeout: 10000 });
  h.assert.noErrors(pdf);
};

cases['Studio quick search: nothing cropped at desktop, tablet and phone sizes, results scroll inside'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  for (const [w, hh] of [[1440, 900], [820, 1180], [390, 844]]) {
    await page.setViewportSize({ width: w, height: hh });
    await page.click('#sx-head [data-search]');
    await page.waitForSelector('dialog.le-qs[open]');
    await page.fill('dialog.le-qs input', 'text');
    await page.waitForTimeout(1200);
    const m = await page.evaluate(() => {
      const dl = document.querySelector('dialog.le-qs').getBoundingClientRect();
      const body = document.querySelector('dialog.le-qs .qs-body');
      const out = [...document.querySelectorAll('dialog.le-qs .qs-row, dialog.le-qs .qs-chips, dialog.le-qs .qs-top')].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.left < dl.left - 1 || r.right > dl.right + 1;
      }).length;
      const rows = [...document.querySelectorAll('dialog.le-qs .qs-row')].map((e) => e.getBoundingClientRect().left);
      return { dl: [dl.top, dl.bottom, dl.left, dl.right], vw: innerWidth, vh: innerHeight, out, scrolls: getComputedStyle(body).overflowY, more: body.scrollHeight > body.clientHeight,
        fade: body.classList.contains('is-more'), aligned: new Set(rows.map((x) => Math.round(x))).size };
    });
    h.assert(m.dl[0] >= 0 && m.dl[1] <= m.vh + 1 && m.dl[2] >= 0 && m.dl[3] <= m.vw + 1, w + ': the panel is inside the window ' + JSON.stringify(m));
    h.assert.equal(m.out, 0, w + ': nothing sticks out sideways');
    h.assert.equal(m.scrolls, 'auto', w + ': results scroll inside the panel');
    if (m.more) h.assert(m.fade, w + ': a fade shows there is more');
    h.assert.equal(m.aligned, 1, w + ': rows line up in one column');
    if (w === 390) h.assert(m.dl[3] - m.dl[2] >= 389, 'phone: a full-width sheet');
    await page.keyboard.press('Escape');
  }
  h.assert.noErrors(page);
};

cases['Ctrl+K on a tool page: the site search, no studio section'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/tools/', 'desktop');
  await h.settle(page);
  await page.keyboard.press('Control+k');
  await page.waitForSelector('dialog.le-sx[open]');
  await page.fill('dialog.le-sx input', 'pattern');
  await page.waitForTimeout(800);
  h.assert.equal(await page.locator('dialog.le-sx a[data-local]').count(), 0, 'no studio rows off the studio');
  h.assert(await page.locator('dialog.le-sx a').count() > 0, 'site results');
};

module.exports = cases;
