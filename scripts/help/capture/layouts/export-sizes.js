/* Export every size: Download, Every size, tick sizes, check the previews, download one zip. */
'use strict';
const S = require('./_studio.js');

module.exports = {
  kind: 'clip',
  posterAt: 0.8,
  async run(p, base, t) {
    await S.photoDesign(p, t);
    /* No sizes ticked yet, so the three picks are what the clip shows. */
    await p.evaluate(() => { localStorage.setItem('le-studio-export-sizes', JSON.stringify({ ids: [], custom: [], format: 'jpeg' })); });
    await p.evaluate(() => window.LEStudio.openPanel('export', { tab: 'sizes' }));
    await p.evaluate(() => window.LEStudio.closePanel());
    await p.mouse.move(1215, 430);
    await t.pause(1200);
    t.mark('start');
    await t.pause(900);
    await t.tap(p.locator('button:visible:has-text("Download")').first(), 16);
    await t.pause(700);
    await t.tap(p.locator('#sx-panel-body :is(button,[role=tab]):visible:has-text("Every size")').first(), 12);
    await t.pause(700);
    const chip = (n) => p.locator('#sx-panel-body .sxe-size-chip:visible', { hasText: n }).first();
    for (const n of ['Instagram post', 'Instagram portrait', 'Story / Reel']) { await t.tap(chip(n), 11); await t.pause(350); }
    const dy = await p.evaluate(() => document.querySelector('#sx-panel-body .sxe-thumbs').getBoundingClientRect().top - 175);
    await p.mouse.move(250, 450, { steps: 10 });
    for (let i = 0; i < 4; i++) { await p.mouse.wheel(0, dy / 4); await t.pause(60); }
    await p.waitForFunction(() => document.querySelectorAll('#sx-panel-body .sxe-thumb.is-ready').length >= 3, null, { timeout: 20000 });
    await t.pause(1200);
    p.on('download', (d) => d.cancel().catch(() => {}));
    await t.tap(p.locator('#sx-panel-body button:visible:has-text("Download zip")').first(), 14);
    await t.pause(1500);
    await p.mouse.move(1215, 430, { steps: 10 });
    await t.pause(500);
    t.mark('end');
  }
};
