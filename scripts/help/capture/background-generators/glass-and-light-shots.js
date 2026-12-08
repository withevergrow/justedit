/* Glass and light pictures: the panel of looks, and the looks on a selected photo. */
'use strict';
const L = require('./_lib.js');
const P = '#sx-panel-body';
module.exports = {
  kind: 'shots',
  timeout: 200000,
  async run(p, base, t) {
    await L.blank(p, t);
    await t.panel('apps');
    await t.pause(500);
    const row = L.appRow(p, 'Glass and light');
    await row.scrollIntoViewIfNeeded();
    await t.pause(400);
    await t.shot('glass-apps', { ring: row });
    await row.click();
    await p.waitForSelector(P + ' .bgx-tile img[src]', { timeout: 40000 });
    await t.pause(4000);
    await p.mouse.move(1200, 120);
    await t.shot('glass-home', { ring: p.getByRole('button', { name: 'Randomise a background' }) });
    await L.scrollTo(p, p.locator(P).getByText('Texture and photo', { exact: true }).first(), 10);
    await t.pause(1500);
    await t.shot('glass-groups', { ring: p.locator(P).getByText('Texture and photo', { exact: true }).first() });
    await L.scrollTo(p, p.locator(P).getByText('Soft forms', { exact: true }).first(), 10);
    await t.pause(1500);
    await t.shot('glass-forms');
    /* On a photo. */
    await p.addStyleTag({ content: '.sx-toast{display:none!important}' });
    await t.fromPhoto('/assets/photos/collage/arch-01.jpg');
    await p.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().filter((x) => x.type === 'image')[0]; if (l) c.scene.select([l.id]); c.cmd('fit'); });
    await t.pause(800);
    await p.evaluate(() => window.LEStudio.openPanel('bgfx'));
    await p.waitForSelector(P + ' .bgx-tile img[src]', { timeout: 40000 });
    await t.pause(4500);
    await p.mouse.move(1200, 120);
    await t.shot('glass-on-photo', { ring: p.locator(P).getByText('On this photo', { exact: true }).first() });
    /* A finished background from Randomise. */
    await L.blank(p, t);
    await p.evaluate(() => window.LEStudio.openPanel('bgfx'));
    await p.waitForSelector(P + ' .bgx-tile img[src]', { timeout: 40000 });
    await t.pause(2500);
    await p.locator(P).getByRole('button', { name: 'Randomise a background' }).click();
    await p.waitForSelector(P + ' .bgx-randomise', { timeout: 20000 });
    await t.pause(1500);
    await p.locator('.pk-footer button', { hasText: 'Add as background' }).click();
    await t.pause(2500);
    await p.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); c.scene.select([]); c.cmd('fit'); });
    await t.pause(1500);
    await t.shot('glass-result');
  }
};
