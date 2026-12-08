'use strict';
/* Panel UX (le-panelux.js): folds that remember their state, the "i" explainers (hover card with before / after, dialog
   with keyboard support and Try it), in both studios, on desktop and phone. The help files are checked as data too. */
const fs = require('fs');
const path = require('path');
const cases = {};
const HELP = path.join(__dirname, '..', 'assets', 'data', 'help');

async function photo(h, browser, base, vp) {
  const page = await h.openPhotoDesign(browser, base, vp || 'desktop', h.PHOTO(0));
  await ready(page);
  return page;
}
/* It loads by itself after the first paint (idle or the first tap); the help files follow. */
async function ready(page) {
  await page.waitForFunction(() => window.LE && LE.panelux && LE.panelux.entries().length > 100, null, { timeout: 20000 });
}
const foldState = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('le-folds') || '{}'));
const PDF = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF';

/* ---------- Data ---------- */
cases['help files: valid entries, index "present" matches the folder, pictures exist'] = async ({ h }) => {
  const ix = JSON.parse(fs.readFileSync(path.join(HELP, 'index.json'), 'utf8'));
  const have = fs.readdirSync(HELP).filter((n) => /\.json$/.test(n) && n !== 'index.json').sort();
  h.assert.equal(JSON.stringify(ix.present.slice().sort()), JSON.stringify(have), 'index.json "present" lists exactly the shipped help files (run node scripts/build.js)');
  ['core.json', 'stock.json', 'templates.json', 'text.json', 'filters.json', 'docs.json', 'expert.json'].forEach((f) => h.assert(ix.files.includes(f), 'index lists ' + f));
  const core = JSON.parse(fs.readFileSync(path.join(HELP, 'core.json'), 'utf8'));
  const ids = Object.keys(core);
  h.assert(ids.length >= 250, 'core.json covers the options: ' + ids.length);
  ids.forEach((id) => {
    const e = core[id];
    h.assert(e.title && e.short && e.long && Array.isArray(e.where) && e.where.length, id + ': title, short, long and where');
    h.assert(e.short.length <= 110, id + ': short is one line');
    ['before', 'after'].forEach((k) => { if (e[k]) h.assert(fs.existsSync(path.join(HELP, 'img', e[k])), id + ': ' + e[k] + ' exists'); });
  });
  h.assert(fs.existsSync(path.join(HELP, 'img', 'sample.webp')), 'the demo sample photo is bundled');
};

/* ---------- Folds ---------- */
cases['folds: closed by default, open with a click, counted, remembered across re-renders and reloads'] = async ({ browser, base, h }) => {
  const page = await photo(h, browser, base);
  await h.openPanel(page, 'adjust');
  const fold = page.locator('#sx-panel-body details.le-fold[data-le-fold="adjust.color"]');
  h.assert(!(await fold.evaluate((d) => d.open)), 'Color starts closed');
  h.assert(await page.locator('#sx-panel-body input[aria-label=Brightness]').isVisible(), 'Light stays in view');
  h.assert.equal((await fold.locator('summary .le-fold-n [aria-hidden]').innerText()).trim(), '3', 'the count shows three sliders (Saturation and Warmth sit above the folds)');
  await fold.locator('summary').click();
  await page.waitForTimeout(450);
  h.assert(await fold.evaluate((d) => d.open), 'opens');
  h.assert(await page.locator('#sx-panel-body input[aria-label=Vibrance]').isVisible(), 'its sliders show');
  h.assert.equal((await foldState(page))['adjust.color'], 1, 'remembered on this device');
  await h.openPanel(page, 'elements');
  await h.openPanel(page, 'adjust');
  h.assert(await page.locator('#sx-panel-body details[data-le-fold="adjust.color"]').evaluate((d) => d.open), 'still open after the panel is drawn again');
  await page.reload({ waitUntil: 'networkidle' });
  await page.evaluate(() => window.LEStudio.useSample());
  await page.waitForFunction(() => window.LEStudio.scene.layers().length > 0);
  await h.openPanel(page, 'adjust');
  h.assert(await page.locator('#sx-panel-body details[data-le-fold="adjust.color"]').evaluate((d) => d.open), 'still open after a reload');
  /* Keyboard: the summary is a real control. */
  await page.locator('#sx-panel-body details[data-le-fold="adjust.texture"] summary').focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(450);
  h.assert(await page.locator('#sx-panel-body details[data-le-fold="adjust.texture"]').evaluate((d) => d.open), 'Enter opens a fold');
  h.assert.noErrors(page);
};

cases['folds: a fold that holds a value in use opens by itself; reduced motion skips the animation'] = async ({ browser, base, h }) => {
  const page = await photo(h, browser, base);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => { const S = window.LEStudio; const l = S.scene.layers().find((x) => x.type === 'image'); S.patch(l.id, { adjust: { vignette: 0.4 } }); S.scene.select([l.id]); });
  await h.openPanel(page, 'adjust');
  h.assert(await page.locator('details[data-le-fold="adjust.texture"]').evaluate((d) => d.open), 'Texture is open: its vignette is in use');
  const sum = page.locator('details[data-le-fold="adjust.color"] summary');
  await sum.click();
  const anims = await page.locator('details[data-le-fold="adjust.color"]').evaluate((d) => d.getAnimations().length + ':' + d.open);
  h.assert.equal(anims, '0:true', 'opens at once, with no animation');
};

/* ---------- Explainers ---------- */
cases['explainer: hovering the "i" shows a card with a live before / after on the sample photo'] = async ({ browser, base, h }) => {
  const page = await photo(h, browser, base);
  await h.openPanel(page, 'adjust');
  const i = page.locator('[data-le-help="adjust.brightness"] .le-help-i');
  await i.waitFor();
  h.assert.equal(await i.getAttribute('aria-label'), 'About Brightness', 'the "i" is named');
  await i.hover();
  const card = page.locator('.le-help-card');
  await card.waitFor({ state: 'visible' });
  h.assert(/Brightness/.test(await card.innerText()), 'card title');
  await page.waitForFunction(() => { const a = document.querySelector('.le-help-card .le-help-a'), b = document.querySelector('.le-help-card .le-help-b'); return a && b && a.complete && b.complete && a.naturalWidth > 0 && a.src !== b.src; }, null, { timeout: 15000 });
  const box = await card.boundingBox();
  const panel = await page.locator('#sx-panel').boundingBox();
  h.assert(box.x >= panel.x + panel.width - 2, 'the card sits beside the panel, not over it');
  await page.mouse.move(900, 600);
  await page.waitForTimeout(400);
  h.assert(!(await card.isVisible()), 'it goes away when the pointer leaves');
  /* A prerendered pair for an option that is not a photo edit. */
  await page.evaluate(() => { const S = window.LEStudio; S.scene.select([S.scene.layers().find((x) => x.type === 'image').id]); });
  await h.openPanel(page, 'effects');
  await page.locator('[data-le-help="effects.shadow.lift"]').hover();
  await page.locator('[data-le-help="effects.shadow.lift"] .le-help-i').hover();
  await page.waitForFunction(() => document.querySelectorAll('.le-help-card .le-help-media.is-pair img').length === 2, null, { timeout: 10000 });
  h.assert.noErrors(page);
};

cases['explainer: the dialog opens from the "i" and from ? on a focused option, traps focus, closes with Escape, Try it works'] = async ({ browser, base, h }) => {
  const page = await photo(h, browser, base);
  await h.openPanel(page, 'adjust');
  const i = page.locator('[data-le-help="adjust.contrast"] .le-help-i');
  await i.focus();
  await page.keyboard.press('Enter');
  const dlg = page.locator('.le-help-modal[role=dialog]');
  await dlg.waitFor();
  h.assert.equal(await dlg.getAttribute('aria-modal'), 'true', 'modal dialog');
  h.assert(/Where to use it/i.test(await dlg.innerText()), 'shows where to use it');
  h.assert(await page.evaluate(() => document.querySelector('.le-help-modal').contains(document.activeElement)), 'focus moves into the dialog');
  for (let n = 0; n < 6; n++) await page.keyboard.press('Tab');
  h.assert(await page.evaluate(() => document.querySelector('.le-help-modal').contains(document.activeElement)), 'Tab stays inside');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  h.assert.equal(await page.locator('.le-help-modal').count(), 0, 'Escape closes');
  h.assert(await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('le-help-i')), 'focus returns to the "i"');
  /* ? on a focused option (a button whose "i" is a picture inside it). */
  await page.locator('[data-le-help="adjust.crop"]').focus();
  h.assert(await page.locator('[data-le-help="adjust.crop"]').getAttribute('aria-describedby'), 'the option is described for screen readers');
  await page.keyboard.press('?');
  await dlg.waitFor();
  h.assert(/Crop/.test(await dlg.locator('h2').innerText()), 'the dialog for the focused option');
  await page.locator('.le-help-modal [data-close].le-help-x').click();
  await page.waitForTimeout(300);
  /* Try it on a slider: the dialog closes and the slider takes focus. */
  await page.locator('[data-le-help="adjust.saturation"] .le-help-i').click();
  await page.locator('.le-help-try').click();
  await page.waitForTimeout(300);
  h.assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('aria-label')), 'Saturation', 'Try it focuses the slider');
  /* A click on the "i" inside a tile does not press the tile. */
  await h.openPanel(page, 'apps');
  await page.locator('[data-le-help="apps.watermark"]').hover();
  await page.locator('[data-le-help="apps.watermark"] .le-help-i').click();
  await dlg.waitFor();
  h.assert(!(await page.evaluate(() => window.LEStudio.S.panelOpts.app)), 'the app did not open');
  await page.keyboard.press('Escape');
  h.assert.noErrors(page);
};

cases['explainer: works in the PDF Studio (folds, card, dialog)'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/', 'desktop');
  await page.evaluate((src) => PS.addFiles([new File([new Blob([src])], 'a.pdf', { type: 'application/pdf' })]), PDF);
  await page.waitForFunction(() => PS.S.pages.length > 0, null, { timeout: 20000 });
  await ready(page);
  await page.evaluate(() => PS.openPanel('pages'));
  /* Short sections (four controls or fewer) are shown open as plain sections; longer ones stay folds. */
  const flat = page.locator('.ps-pane[data-pane="pages"] details.le-fold--flat');
  h.assert(await flat.count() >= 2, 'Pages shows its short sections open');
  h.assert(await flat.evaluateAll((ds) => ds.every((d) => d.open && !d.classList.contains('is-enhanced'))), 'short sections are open and carry no Expand card');
  await flat.first().locator('summary').click({ force: true });
  h.assert(await flat.first().evaluate((d) => d.open), 'a short section cannot be closed');
  const folds = page.locator('.ps-pane[data-pane="pages"] details.le-fold.is-enhanced');
  await folds.first().waitFor();
  h.assert(await folds.count() >= 1, 'Pages still folds its longer sections');
  const f = folds.first();
  await f.locator('summary').click();
  await page.waitForTimeout(450);
  h.assert(await f.evaluate((d) => d.open), 'a fold opens');
  const id = await f.getAttribute('data-le-fold');
  h.assert.equal((await foldState(page))[id], 1, 'remembered');
  const i = page.locator('.ps-pane[data-pane="pages"] .le-help-i').first();
  await i.scrollIntoViewIfNeeded();
  await i.hover();
  await page.locator('.le-help-card').waitFor({ state: 'visible' });
  await i.click();
  await page.locator('.le-help-modal').waitFor();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  h.assert.equal(await page.locator('.le-help-modal').count(), 0, 'closes');
  h.assert.noErrors(page, [/Warning|Invalid|Indexing/i]);
};

cases['phone: the "i" is visible, a tap opens a bottom sheet, nothing scrolls sideways (light and dark)'] = async ({ browser, base, h }) => {
  for (const theme of ['light', 'dark']) {
    const page = await h.openPhotoDesign(browser, base, 'phone', h.PHOTO(0), { colorScheme: theme });
    await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
    await ready(page);
    await h.openPanel(page, 'adjust');
    const i = page.locator('[data-le-help="adjust.brightness"] .le-help-i');
    await i.waitFor();
    await i.tap();
    const sheet = page.locator('.le-help-modal .le-help-sheet');
    await sheet.waitFor();
    await page.waitForTimeout(400);
    const b = await sheet.boundingBox();
    h.assert(b.x <= 1 && b.width >= 388 && b.width <= 391, theme + ': a full-width sheet: ' + JSON.stringify(b));
    h.assert(b.y + b.height >= 843, theme + ': anchored to the bottom');
    h.assert(await h.noOverflow(page), theme + ': no sideways scroll with the sheet open');
    const tryBox = await page.locator('.le-help-try').boundingBox();
    h.assert(tryBox.height >= 44, theme + ': Try it is a full-size target');
    await page.locator('.le-help-modal .le-help-close').tap();
    await page.waitForTimeout(300);
    await page.locator('#sx-panel-body details[data-le-fold="adjust.color"] summary').tap();
    await page.waitForTimeout(450);
    h.assert(await h.noOverflow(page), theme + ': no sideways scroll with a fold open');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

module.exports = cases;
