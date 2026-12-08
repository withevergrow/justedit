/* Batch in the studio: Apps, Batch. Import, choose a look, edit, review, export. */
'use strict';
const S = require('./_studio.js');
const shotIn = async (p, t, name, sels) => { await S.ringIn(p, 'dialog.bw', sels, 4); await t.shot(name); await S.clearRings(p); };
const NAMES = ['people-07', 'travel-07', 'garden-05', 'garden-02', 'nature-01', 'people-02'];

module.exports = {
  kind: 'shots',
  timeout: 100000,
  async run(p, base, t) {
    await t.studio('/studio/');
    await t.panel('apps');
    await t.shot('batch-apps', { ring: p.locator('.sxm-app').filter({ hasText: 'Batch' }).first() });
    await p.locator('.sxm-app').filter({ hasText: 'Batch' }).first().click();
    await p.waitForSelector('dialog.bw[open] .bw-drop-btn', { timeout: 30000 });
    await t.pause(1200);
    await shotIn(p, t, 'batch-import', ['.bw-drop-btn', '[data-pick="folder"]']);
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.locator('.bw-drop-btn').click()]);
    await fc.setFiles(NAMES.map((n) => t.sample.file('assets/photos/collage/' + n + '.jpg')));
    await p.waitForFunction(() => document.querySelectorAll('.bw-tile').length >= 6, null, { timeout: 40000 });
    await t.pause(1800);
    await shotIn(p, t, 'batch-photos', ['.bw-grid', '.bw-tools']);
    await p.locator('.bw-next').click();
    await p.waitForSelector('.bw-cards', { timeout: 30000 });
    await t.pause(3500);
    await shotIn(p, t, 'batch-look', ['.bw-tabs', '.bw-cards']);
    await p.locator('.bw-cards [role=radio]').nth(2).click();
    await t.pause(800);
    console.log('LOOK:' + await p.evaluate(() => document.querySelector('.bw-cards [aria-checked="true"]').innerText));
    await p.locator('.bw-next').click();
    await p.waitForSelector('.bw-canvas', { timeout: 30000 });
    await t.pause(3000);
    await shotIn(p, t, 'batch-edit', ['.bw-strip', '.bw-reset', '.bw-change']);
    await p.locator('.bw-next').click();
    await p.waitForFunction(() => { const b = document.querySelector('.bw-next'); return b && !b.disabled; }, null, { timeout: 60000 });
    await t.pause(1500);
    await shotIn(p, t, 'batch-review', ['.bw-next']);
    await p.locator('.bw-next').click();
    await t.pause(2500);
    await t.shot('batch-export');
  }
};
