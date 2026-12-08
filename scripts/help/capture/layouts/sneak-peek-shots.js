/* Sneak peek kit pictures: the kit window, ten photos chosen, the look and mark, collages, sizes, the result. */
'use strict';
const S = require('./_studio.js');
const shotIn = async (p, t, name, sels) => { await S.ringIn(p, 'dialog.wfk-sneak', sels, 4); await t.shot(name); await S.clearRings(p); };
const NAMES = ['people-07', 'travel-07', 'garden-05', 'garden-02', 'nature-01', 'people-02', 'travel-02', 'street-01', 'sky-01', 'books-01'];
const near = (p, sel) => p.locator(sel).first().evaluate((e) => e.scrollIntoView({ block: 'start' }));

module.exports = {
  kind: 'shots',
  timeout: 120000,
  async run(p, base, t) {
    await t.studio('/studio/');
    await t.panel('apps');
    await t.shot('sneak-apps', { ring: p.locator('.sxm-app').filter({ hasText: 'Sneak peek' }).first() });
    await p.locator('.sxm-app').filter({ hasText: 'Sneak peek' }).first().click();
    await p.getByRole('button', { name: 'Open the sneak peek kit' }).click();
    await p.waitForSelector('dialog.wfk-sneak[open] .wsp-drop', { timeout: 30000 });
    await t.pause(1500);
    await shotIn(p, t, 'sneak-open', ['.wsp-drop']);

    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.locator('.wsp-drop').click()]);
    await fc.setFiles(NAMES.map((n) => t.sample.file('assets/photos/collage/' + n + '.jpg')));
    await p.waitForFunction(() => document.querySelectorAll('.wsp-grid li').length >= 10, null, { timeout: 60000 });
    await t.pause(3000);
    await shotIn(p, t, 'sneak-photos', ['.wsp-grid']);

    await p.locator('[data-k="wmText"]').fill('Maple Street Studio');
    await t.pause(1500);
    await shotIn(p, t, 'sneak-look', ['[data-k="look"]', '.wfk-seg[aria-label="Watermark"]', '[data-k="wmText"]']);

    await near(p, '#wsp-h4');
    await t.pause(600);
    await shotIn(p, t, 'sneak-collages', ['[aria-label="Number of teasers"]', '[data-styles]']);
    await near(p, '#wsp-h5');
    await near(p, '#wsp-h5');
    await t.pause(500);
    await shotIn(p, t, 'sneak-sizes', ['[data-le-help="wf.sneak.sizes"]', '.wfk-check']);

    await p.getByRole('button', { name: 'Make the sneak peek' }).click();
    await p.waitForSelector('dialog.wfk-sneak [data-a="download"], dialog.wfk-sneak .wsp-done, dialog.wfk-sneak .wfk-done', { timeout: 100000 }).catch(() => {});
    await t.pause(2500);
    await shotIn(p, t, 'sneak-result', ['.wfk-done, [data-a="download"]']);
  }
};
