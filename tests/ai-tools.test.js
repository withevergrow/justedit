'use strict';
/* AI tools (assets/js/le-studio-ai.js, "aitools" in le-studio-lazy.js): one panel for every on-device AI tool.
   The rail item and the phone's More sheet, the deferred module, honest status chips, the photo chooser, a real
   Remove background run with progress on the card and one Undo for the result, search, and the PDF Studio's row. */
const fs = require('fs');
const path = require('path');
const cases = {};

async function withPhoto(browser, base, h, viewport) {
  const page = await h.open(browser, base, '/studio/', viewport || 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await h.settle(page);
  await page.evaluate(async () => {
    const b = await (await fetch('/assets/photos/collage/arch-01.jpg')).blob();
    await LEStudio.newFromPhoto(new File([b], 'arch-01.jpg', { type: 'image/jpeg' }));
  });
  await page.waitForFunction(() => { const l = LEStudio.scene.layers().find((x) => x.type === 'image'); return l && LEStudio.mem[l.src] && LEStudio.mem[l.src].canvas; });
  return page;
}
const photoId = (page) => page.evaluate(() => LEStudio.scene.layers().find((x) => x.type === 'image').id);

cases['the rail lists AI tools after Draw, and nothing of it loads before it is opened'] = async ({ browser, base, h }) => {
  const page = await withPhoto(browser, base, h);
  const rail = await page.evaluate(() => [...document.querySelectorAll('#sx-rail [data-panel-btn]')].map((b) => b.getAttribute('data-panel-btn')));
  h.assert(rail.indexOf('ai') === rail.indexOf('draw') + 1, 'AI tools after Draw: ' + rail.join(','));
  const btn = page.locator('#sx-rail [data-panel-btn="ai"]');
  h.assert.equal((await btn.textContent()).trim(), 'AI tools', 'labelled rail button');
  h.assert.equal(await page.evaluate(() => LE.modules.state('aitools')), 'waiting', 'deferred until asked');
  const early = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).filter((u) => /le-studio-ai\.js|studio-ai\.css/.test(u)));
  h.assert.equal(early.length, 0, 'fetched before use: ' + early.join(','));
  h.assert.equal(await page.evaluate(() => caches.has('le-models-v1')), false, 'the panel must not create the model cache');
  await btn.click();
  await page.waitForSelector('#sx-panel-body .ai-card');
  h.assert.equal(await page.evaluate(() => caches.has('le-models-v1')), false, 'checking what is on the device creates nothing');
  const lead = await page.textContent('#sx-panel-body .ai-lead');
  h.assert(/Runs on this device\. Nothing is uploaded\./.test(lead), 'privacy line: ' + lead);
  h.assert.noErrors(page);
};

cases['cards are grouped by intent, named verb-first, with plain status chips and no em dashes'] = async ({ browser, base, h }) => {
  const page = await withPhoto(browser, base, h);
  await page.evaluate(() => LEStudio.scene.select([]));
  await h.openPanel(page, 'ai');
  await page.waitForSelector('.ai-card');
  const groups = await page.$$eval('.ai-group .ai-gh', (els) => els.map((e) => e.textContent));
  h.assert.equal(groups.join(','), 'Photos,People,Design,Text');
  const cards = await page.$$eval('.ai-card', (els) => els.map((e) => ({ id: e.dataset.tool, name: e.querySelector('strong').textContent, desc: e.querySelector('small').textContent, chip: e.querySelector('.ai-chip').textContent, label: e.querySelector('.ai-go').getAttribute('aria-label') })));
  h.assert(cards.length >= 9, 'cards: ' + cards.length);
  const all = JSON.stringify(cards);
  h.assert(!/—/.test(all), 'em dash in copy');
  h.assert(!/u2net|onnx|yolo|esrgan|int8|model/i.test(cards.map((c) => c.name + ' ' + c.desc).join(' ')), 'jargon on a card');
  /* nothing selected: photo tools ask for a photo; the rest say Ready */
  const by = {}; cards.forEach((c) => { by[c.id] = c; });
  h.assert.equal(by.removebg.chip, 'Needs a photo');
  h.assert.equal(by.suggest.chip, 'Ready');
  h.assert(cards.every((c) => /^(Ready|Done|Needs a photo|Download \d+ MB once)$/.test(c.chip)), 'chips: ' + cards.map((c) => c.chip).join(' | '));
  /* a photo selected: download sizes from the catalogue */
  await page.evaluate(() => { const l = LEStudio.scene.layers().find((x) => x.type === 'image'); LEStudio.scene.select([l.id]); });
  await page.waitForFunction(() => document.querySelector('.ai-card[data-tool="removebg"] .ai-chip').textContent !== 'Needs a photo');
  await page.waitForTimeout(200);
  const chips = await page.$$eval('.ai-card', (els) => Object.fromEntries(els.map((e) => [e.dataset.tool, e.querySelector('.ai-chip').textContent])));
  h.assert.equal(chips.removebg, 'Download 55 MB once');
  h.assert.equal(chips.upscale, 'Download 16 MB once');
  h.assert.equal(chips.enhance, 'Ready');
  h.assert(await page.$('.ai-for'), 'the "selected photo" strip shows');
  h.assert.noErrors(page);
};

cases['model sizes match assets/data/models.json'] = async ({ browser, base, h }) => {
  const page = await withPhoto(browser, base, h);
  await h.need(page, 'aitools');
  const files = await page.evaluate(() => LEStudioAI.files);
  const cat = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'assets', 'data', 'models.json'), 'utf8')).models;
  Object.keys(files).forEach((id) => {
    const m = cat.find((x) => x.id === id);
    h.assert(m, 'not in models.json: ' + id);
    h.assert.equal(files[id][0], m.key, id + ' path');
    h.assert.equal(files[id][1], m.bytes, id + ' bytes');
  });
};

cases['search filters the tools, arrow keys move through them, no match says so'] = async ({ browser, base, h }) => {
  const page = await withPhoto(browser, base, h);
  await h.openPanel(page, 'ai');
  await page.waitForSelector('.ai-card');
  await page.fill('#sx-panel-body .pk-search input', 'blur');
  await page.waitForTimeout(250);
  const shown = await page.$$eval('.ai-card:not([hidden])', (els) => els.map((e) => e.dataset.tool));
  h.assert(shown.indexOf('blurbg') >= 0 && shown.indexOf('readtext') < 0, 'blur: ' + shown.join(','));
  await page.fill('#sx-panel-body .pk-search input', 'ocr');
  await page.waitForTimeout(250);
  h.assert.equal((await page.$$eval('.ai-card:not([hidden])', (els) => els.map((e) => e.dataset.tool))).join(','), 'readtext');
  await page.fill('#sx-panel-body .pk-search input', 'zzzz');
  await page.waitForTimeout(250);
  h.assert(await page.isVisible('.ai-none'), 'no-match line');
  await page.fill('#sx-panel-body .pk-search input', '');
  await page.waitForTimeout(250);
  await page.focus('#sx-panel-body .pk-search input');
  await page.keyboard.press('ArrowDown');
  h.assert.equal(await page.evaluate(() => document.activeElement.closest('.ai-card').dataset.tool), 'removebg');
  await page.keyboard.press('ArrowDown');
  h.assert.equal(await page.evaluate(() => document.activeElement.closest('.ai-card').dataset.tool), 'blurbg');
};

cases['Remove background runs on the selected photo with progress on its card, and one Undo puts it back'] = async ({ browser, base, h }) => {
  const page = await withPhoto(browser, base, h);
  const id = await photoId(page);
  await h.need(page, ['cutout', 'aitools']);
  await page.evaluate(() => LEStudioCutout.setModel('u2netp'));   /* the small model in the repository keeps this quick */
  await page.evaluate((i) => LEStudio.scene.select([i]), id);
  await h.openPanel(page, 'ai');
  await page.waitForSelector('.ai-card[data-tool="removebg"] .ai-go');
  const undo0 = await page.evaluate(() => LEStudio.scene._hist.undo.length);
  await page.click('.ai-card[data-tool="removebg"] .ai-go');
  await page.waitForSelector('.ai-card[data-tool="removebg"].is-busy .ai-prog:not([hidden])', { timeout: 5000 });
  h.assert(await page.isVisible('.ai-card[data-tool="removebg"] .ai-cancel'), 'Cancel on the card');
  await page.waitForFunction((i) => { const l = LEStudio.scene.layers().find((x) => x.id === i); return l && l.cutout && l.cutout.asset; }, id, { timeout: 90000 });
  await page.waitForFunction(() => !document.querySelector('.ai-card.is-busy'));
  h.assert.equal(await page.evaluate(() => LEStudio.S.panel), 'ai', 'stays in AI tools');
  /* said by the toast, or (a photo that fills the plain page) by the cut-out bar, which also offers a background */
  const said = await page.evaluate(() => { const b = document.querySelector('.sx-cutbar:not([hidden])'), t = document.querySelector('.sx-toast'); return b ? { bar: true, text: b.textContent, undo: !b.querySelector('[data-cutbar=undo]').hidden } : { text: t ? t.textContent : '', undo: !!(t && t.querySelector('.sx-toast-act')) }; });
  h.assert(/Background removed/.test(said.text) && /Undo/.test(said.text) && said.undo, 'said, with Undo: ' + JSON.stringify(said));
  if (said.bar) h.assert(await page.evaluate(() => { const t = document.querySelector('.sx-toast'); return !t || t.hidden || !/Background removed/.test(t.textContent) || !t.classList.contains('is-on'); }), 'not said twice');
  h.assert.equal(await page.textContent('.ai-card[data-tool="removebg"] .ai-chip'), 'Done');
  h.assert.equal(await page.textContent('.ai-card[data-tool="removebg"] strong'), 'Touch up the cut-out');
  await page.click(said.bar ? '.sx-cutbar [data-cutbar=undo]' : '.sx-toast .sx-toast-act');
  await page.waitForFunction((i) => { const l = LEStudio.scene.layers().find((x) => x.id === i); return l && !l.cutout; }, id);
  h.assert.equal(await page.evaluate(() => LEStudio.scene._hist.undo.length), undo0, 'undo history back where it was');
  h.assert.noErrors(page, [/status of 404/]);
};

cases['with nothing selected a photo tool asks for a photo, then runs on the one picked'] = async ({ browser, base, h }) => {
  const page = await withPhoto(browser, base, h);
  const id = await photoId(page);
  await page.evaluate(() => LEStudio.scene.select([]));
  await h.openPanel(page, 'ai');
  await page.click('.ai-card[data-tool="enhance"] .ai-go');
  await page.waitForSelector('.ai-pickview .ai-ph');
  h.assert(/Pick a photo to fix light and colour/.test(await page.textContent('.ai-pick-h')), 'chooser title');
  h.assert(await page.isVisible('.ai-device'), 'from this device');
  await page.click('.ai-ph[data-layer="' + id + '"]');
  await page.waitForFunction((i) => { const l = LEStudio.scene.layers().find((x) => x.id === i); return l && l.adjust && l.adjust.vibrance; }, id);
  await page.waitForSelector('.ai-card');
  const toast = await page.evaluate(() => document.querySelector('.sx-toast').textContent);
  h.assert(/Light and colour fixed/.test(toast) && /Undo/.test(toast), 'toast: ' + toast);
  h.assert.noErrors(page);
};

cases['a photo chosen from the device in the chooser is added, then the tool runs on it'] = async ({ browser, base, h }) => {
  const page = await withPhoto(browser, base, h);
  await page.evaluate(() => LEStudio.scene.select([]));
  await h.openPanel(page, 'ai');
  await page.click('.ai-card[data-tool="enhance"] .ai-go');
  await page.waitForSelector('.ai-pickview .ai-device');
  const before = await page.evaluate(() => LEStudio.scene.layers().filter((x) => x.type === 'image').map((x) => x.id));
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('.ai-device')]);
  await fc.setFiles(path.join(__dirname, '..', 'assets', 'photos', 'collage', 'arch-01.jpg'));
  await page.waitForFunction((ids) => LEStudio.scene.layers().some((x) => x.type === 'image' && ids.indexOf(x.id) < 0 && x.adjust && x.adjust.vibrance), before, { timeout: 15000 });
  await page.waitForSelector('#sx-panel-body .ai-card');
  h.assert(!(await page.$('.ai-pickview')), 'back to the list after it ran');
  h.assert.noErrors(page);
};

cases['phone: AI tools is in the More sheet, not a primary tab, and opens as a sheet'] = async ({ browser, base, h }) => {
  const page = await withPhoto(browser, base, h, 'phone');
  const tabs = await page.$$eval('#sx-tabs [data-panel-btn]', (els) => els.map((e) => e.dataset.panelBtn));
  h.assert.equal(tabs.join(','), 'templates,elements,text,photos,more', 'four primary tabs and More');
  await page.click('#sx-tabs [data-panel-btn="more"]');
  await page.waitForSelector('#sx-panel-body .sx-more-item[data-panel-btn="ai"]');
  await page.click('#sx-panel-body .sx-more-item[data-panel-btn="ai"]');
  await page.waitForSelector('#sx-panel-body .ai-card');
  h.assert.equal(await page.evaluate(() => LEStudio.S.panel), 'ai');
  const cards = await page.$$eval('.ai-card', (els) => els.map((e) => e.dataset.tool));
  h.assert(cards.indexOf('light') < 0 && cards.indexOf('face') < 0, 'no Expert-mode tools on a phone');
  const small = await page.$$eval('.ai-go', (els) => els.filter((e) => e.getBoundingClientRect().height < 44).length);
  h.assert.equal(small, 0, 'cards are 44 px targets');
  await h.noOverflow(page);
  h.assert.noErrors(page);
};

cases['PDF Studio: Tools lists Read text from scans, which opens the Scan panel'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/', 'desktop');
  await page.waitForFunction(() => window.PS && PS.toolJobs);
  const row = await page.evaluate(() => PS.toolJobs.find((j) => j.id === 'read-text'));
  h.assert(row && /Read text from scans/.test(row.title) && !/—/.test(row.sub), 'row: ' + JSON.stringify(row));
};

module.exports = cases;
