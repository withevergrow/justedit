'use strict';
/* The Shape studio inside the Design Studio (le-studio-shapelab.js, docs/SHAPES.md, docs/STUDIO-LAB.md): ?tool=shape-studio opens
   the studio in the shared lab dialog (library | stage with its bar | settings, footer, phone tabs); library and family pictures
   draw promptly; every button has words; Ctrl+Z undoes inside the dialog and leaves the design alone; Escape closes the family
   picker first, then the dialog; Add to design puts one sanitised vector layer on the page; Edit shape reopens it with its
   settings and replaces it in place; Elements › Shapes leads with Shapes from maths, whose tiles add a shape in one tap, and its
   See all page lists every preset and mix. On a phone the stage sits on top of Library | Settings with no sideways scroll. */
const cases = {};

async function openDialog(browser, base, h, vp) {
  const page = await h.open(browser, base, '/studio/?tool=shape-studio', vp || 'desktop');
  page.setDefaultTimeout(20000);
  await page.waitForFunction(() => document.querySelector('.sxsl-host') && document.querySelector('.sxsl-host').getAttribute('data-state') === 'ready');
  return page;
}
const svgLayers = (page) => page.evaluate(() => window.LEStudio.scene.layers().filter((l) => l.type === 'svg').map((l) => ({ id: l.id, assetId: l.assetId, name: l.name, svg: l.svg, w: l.w, h: l.h, x: l.x })));
const inView = (sel) => `[...document.querySelectorAll('${sel}')].filter((p) => { const r = p.getBoundingClientRect(); return r.width && r.top < innerHeight && r.bottom > 0; })`;

cases['?tool=shape-studio opens the Shape studio in the lab dialog; Add to design puts one vector layer on the page'] = async ({ browser, base, h }) => {
  const page = await openDialog(browser, base, h);
  h.assert(await page.isVisible('.sxsl-card.is-lab'), 'the shared lab dialog is open');
  h.assert(await page.isVisible('.sxsl-card .sx-lab-lib') && await page.isVisible('.sxsl-card .sx-lab-stage') && await page.isVisible('.sxsl-card .sx-lab-insp'), 'library, stage and settings');
  h.assert.equal(await page.locator('.sxsl-card .ss-brand').count(), 0, 'no brand inside the dialog');
  h.assert(await page.evaluate(() => document.getElementById('ss-studio').classList.contains('is-primary') && !!document.querySelector('.sx-lab-foot-right #ss-studio')), 'Add to design is the primary action, on the footer right');
  h.assert(/Add to design/.test(await page.textContent('.sxsl-card .sx-lab-head-actions .is-primary')), 'and in the head');
  const left = await page.$$eval('.sxsl-card .sx-lab-foot-left > *', (x) => x.map((e) => e.id || e.className));
  h.assert(left.join(' ').includes('ss-copy') && left.join(' ').includes('ss-fmtwrap') && left.join(' ').includes('ss-dl'), 'Copy SVG and Download on the footer left: ' + left);
  h.assert.equal(await page.locator('.sxsl-card .sx-lab-head-actions button').count(), 1, 'the head holds only the primary action (and Close)');
  const bare = await page.evaluate(() => [...document.querySelectorAll('.sxsl-card button')].filter((b) => b.offsetParent && !b.closest('.ss-opts.is-many') && !b.textContent.trim()).map((b) => b.outerHTML.slice(0, 80)));
  h.assert.equal(bare.length, 0, 'buttons without words: ' + bare.join(' | '));
  await page.waitForFunction(new Function('return (' + inView('.ss-lib .sx-lab-tile-pic') + ').every((p) => p.querySelector("img.is-in"))'), null, { timeout: 3000 });
  await page.click('#ss-t-mixes');
  await page.locator('.ss-lib .ss-pick', { hasText: 'Chladni sun' }).click();
  await page.click('#ss-studio');
  await page.waitForFunction(() => document.getElementById('sx-modal').hidden);
  const L = await svgLayers(page);
  h.assert.equal(L.length, 1, 'one svg layer');
  h.assert(L[0].assetId === 'shapegen:mix' && L[0].name === 'Chladni sun', 'named and marked: ' + L[0].assetId + ' ' + L[0].name);
  h.assert(/<svg[^>]*viewBox/.test(L[0].svg) && !/script|onload|javascript:/i.test(L[0].svg), 'a sanitised vector');
  h.assert(/Edit shape/.test(await page.textContent('#sx-toolbar, .sx-toolbar').catch(() => '')) || await page.locator('[data-cmd="shapeLab:edit"]').count() > 0, 'the toolbar offers Edit shape');
  h.assert.noErrors(page);
};

cases['the family picker shows every family by picture and whole name; Ctrl+Z undoes inside the dialog; Escape closes the picker, then the dialog'] = async ({ browser, base, h }) => {
  const page = await openDialog(browser, base, h);
  const layersBefore = await page.evaluate(() => window.LEStudio.scene.layers().length);
  const fam0 = await page.evaluate(() => window.LEStudio && document.querySelector('.ss-fam[aria-checked="true"]').dataset.f);
  await page.click('#ss-fam-open');
  await page.waitForSelector('#ss-famsheet:not([hidden])');
  await page.waitForFunction(new Function('const t = ' + inView('.ss-fam-pic') + '; return t.length >= 8 && t.every((p) => p.querySelector("img.is-in"))'), null, { timeout: 3000 });
  const cut = await page.evaluate(() => [...document.querySelectorAll('.ss-fam-t b')].filter((n) => n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 1).map((n) => n.textContent));
  h.assert.equal(cut.length, 0, 'family names cut short: ' + cut.join(', '));
  const target = fam0 === 'gear' ? 'blob' : 'gear';
  await page.locator('.ss-fam[data-f="' + target + '"]').click();
  h.assert(await page.isHidden('#ss-famsheet'), 'picking closes the picker');
  h.assert.equal(await page.textContent('#ss-fam-name'), await page.evaluate((f) => LE.shapes.byId[f].name, target), 'the key section shows the new family');
  await page.click('#ss-stage');
  await page.keyboard.press('Control+z');
  h.assert.equal(await page.evaluate(() => document.querySelector('.ss-fam[aria-checked="true"]').dataset.f), fam0, 'Ctrl+Z brings the first family back');
  h.assert.equal(await page.evaluate(() => window.LEStudio.scene.layers().length), layersBefore, 'the design behind is untouched');
  await page.keyboard.press('Control+Shift+z');
  h.assert.equal(await page.evaluate(() => document.querySelector('.ss-fam[aria-checked="true"]').dataset.f), target, 'Shift+Ctrl+Z redoes');
  await page.click('#ss-rand');
  h.assert(await page.evaluate(() => { const s = window.LEStudio && window.LEStudioPanels._shapelab.live().get(); return LE.shapes.quality(s).ok; }), 'Randomise hands out a design that passes the quality gate');
  await page.click('#ss-fam-open');
  await page.keyboard.press('Escape');
  h.assert(await page.isHidden('#ss-famsheet') && await page.isVisible('.sxsl-card'), 'the first Escape closes only the picker');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.getElementById('sx-modal').hidden);
  h.assert.noErrors(page);
};

cases['Edit shape reopens the settings and replaces the same layer in place'] = async ({ browser, base, h }) => {
  const page = await openDialog(browser, base, h);
  await page.evaluate(() => document.querySelector('.ss-fam[data-f="gear"]').click());
  await page.click('#ss-studio');
  await page.waitForFunction(() => document.getElementById('sx-modal').hidden);
  const before = (await svgLayers(page))[0];
  await page.evaluate(() => window.LEStudio.cmd('shapeLab:edit'));
  await page.waitForFunction(() => document.querySelector('.sxsl-host') && document.querySelector('.sxsl-host').getAttribute('data-state') === 'ready');
  h.assert(/Edit shape/.test(await page.textContent('.sxsl-card .sx-modal-head h2')), 'the dialog says Edit shape');
  h.assert(/Replace shape/.test(await page.textContent('#ss-studio')), 'the action says Replace shape');
  h.assert.equal(await page.evaluate(() => document.querySelector('.ss-fam[aria-checked="true"]').getAttribute('data-f')), 'gear', 'the gear comes back');
  await page.fill('#sp-teeth-n', '30'); await page.dispatchEvent('#sp-teeth-n', 'input');
  await page.click('#ss-studio');
  await page.waitForFunction(() => document.getElementById('sx-modal').hidden);
  const after = await svgLayers(page);
  h.assert.equal(after.length, 1, 'still one layer');
  h.assert(after[0].id === before.id && after[0].x === before.x && after[0].w === before.w, 'same layer, same place and width');
  h.assert(after[0].svg !== before.svg, 'the drawing changed');
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert.equal((await svgLayers(page))[0].svg, before.svg, 'one undo step brings the old gear back');
  h.assert.noErrors(page);
};

cases['Elements › Shapes leads with Shapes from maths: a tap adds a shape, See all lists every preset and mix'] = async ({ browser, base, h }) => {
  const page = await openDialog(browser, base, h);
  await page.click('.sx-modal-head [data-close]');
  await page.evaluate(() => window.LEStudio.openPanel('elements', { tab: 'shapes' }));
  const shelf = page.locator('.pk-shelf', { hasText: 'Shapes from maths' });
  await shelf.waitFor();
  const first = await page.evaluate(() => { const s = [...document.querySelectorAll('.pk-shelf')].find((x) => /Shapes from maths/.test(x.textContent) && x.offsetParent); const g = [...document.querySelectorAll('.el-gh')].find((x) => x.offsetParent && /Basic/.test(x.textContent)); return !!(s && g && s.getBoundingClientRect().top < g.getBoundingClientRect().top); });
  h.assert(first, 'Shapes from maths leads the Shapes page, above Basic');
  const tile = shelf.locator('.el-item').nth(1);
  const name = await tile.getAttribute('aria-label');
  await tile.click();
  await page.waitForFunction(() => window.LEStudio.scene.layers().some((l) => /^shapegen:/.test(l.assetId || '')), null, { timeout: 20000 });
  h.assert((await svgLayers(page)).some((l) => l.name === name), 'the tapped shape is on the page: ' + name);
  await shelf.locator('button', { hasText: 'See all' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.sxsl-tile').length >= 70);
  const n = await page.evaluate(() => ({ tiles: document.querySelectorAll('.sxsl-tile').length, presets: LE.shapes.presets.length, mixes: LE.shapes.mixes.length }));
  h.assert.equal(n.tiles, n.presets + n.mixes, 'every preset and mix: ' + JSON.stringify(n));
  await page.click('.sxsl-open');
  await page.waitForFunction(() => document.querySelector('.sxsl-host') && document.querySelector('.sxsl-host').getAttribute('data-state') === 'ready');
  h.assert.noErrors(page);
};

cases['the dialog on a phone: the stage on top, then Library | Settings tabs, no sideways scroll'] = async ({ browser, base, h }) => {
  for (const vp of ['phone', 'small']) {
    const page = await openDialog(browser, base, h, vp);
    h.assert(await h.noOverflow(page), vp + ': scrolls sideways');
    const order = await page.evaluate(() => ['.sx-modal-head', '.sxsl-host .sx-lab-stage', '.sxsl-host .sx-lab-tabs', '.sxsl-host .sx-lab-lib'].map((q) => document.querySelector(q).getBoundingClientRect().top));
    h.assert(order[0] < order[1] && order[1] < order[2] && order[2] < order[3], vp + ': head, stage, tabs, then the library: ' + order);
    await page.waitForFunction(new Function('const t = ' + inView('.ss-lib .sx-lab-tile-pic') + '; return t.length && t.every((p) => p.querySelector("img.is-in"))'), null, { timeout: 3000 });
    await page.click('.sxsl-host .sx-lab-tabs [data-tab="settings"]');
    h.assert(await page.isVisible('#ss-fam-open') && await page.isHidden('.sxsl-host .sx-lab-lib'), vp + ': Settings shows the family first');
    await page.click('#ss-fam-open');
    h.assert(await h.noOverflow(page), vp + ': the family picker scrolls sideways');
    const box = await page.evaluate(() => { const r = document.getElementById('ss-famsheet').getBoundingClientRect(); return { w: r.width, h: r.height }; });
    h.assert(box.w >= 340 && box.h > 400, vp + ': the picker fills the dialog: ' + JSON.stringify(box));
    await page.click('#ss-fam-close');
    const small = await page.evaluate(() => [...document.querySelectorAll('.sxsl-card .sx-lab-tabs button, #ss-dl, #ss-copy, #ss-rand, #ss-undo, #ss-fav, .sxsl-card .sx-lab-head-actions .is-primary')].filter((b) => { const q = b.getBoundingClientRect(); return q.width && q.height < 40; }).map((b) => b.textContent.trim()));
    h.assert.equal(small.length, 0, vp + ': targets under 40 px ' + small.join(', '));
    h.assert.noErrors(page);
    await page.context().close();
  }
};

module.exports = cases;
