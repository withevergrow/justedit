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

cases['Ctrl+K and / in the studio: studio results first, Enter opens one in place'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await page.evaluate(() => { window.LEStudio.scene.select([]); if (document.activeElement) document.activeElement.blur(); });
  await page.keyboard.press('Control+k');
  await page.waitForSelector('dialog.le-sx[open]');
  await page.fill('dialog.le-sx input', 'pattern');
  await page.waitForSelector('dialog.le-sx a[data-local]', { timeout: 15000 });
  const first = await page.textContent('dialog.le-sx .sx-sec h3');
  h.assert(/in this studio/i.test(first), 'the studio section comes first');
  h.assert(/Pattern maker/.test(await page.textContent('dialog.le-sx a[data-local]')), 'Pattern maker listed');
  await page.press('dialog.le-sx input', 'Enter');
  await page.waitForSelector('#sx-modal .sxpm', { timeout: 20000 });
  h.assert(!(await page.evaluate(() => document.querySelector('dialog.le-sx').open)), 'the search closes');
  h.assert(/\/studio\/?/.test(new URL(page.url()).pathname), 'no page change');

  await page.keyboard.press('Escape');
  await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
  await page.keyboard.press('/');
  await page.waitForSelector('dialog.le-sx[open]');
  await page.fill('dialog.le-sx input', 'shape generator');
  await page.waitForSelector('dialog.le-sx a[data-local]', { timeout: 15000 });
  h.assert(/Shape generator/.test(await page.textContent('dialog.le-sx a[data-local]')), '/ search finds the shape generator');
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
