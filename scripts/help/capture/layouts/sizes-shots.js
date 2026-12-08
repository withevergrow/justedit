/* Sizes for every platform: pictures of the Resize panel and its parts. */
'use strict';
const S = require('./_studio.js');
const tile = (p, n) => p.locator('#sx-panel-body .sx-size-mini', { hasText: n }).first();
const top = (p) => p.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 0; });

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await S.photoDesign(p, t);
    await t.tap(p.locator('button', { hasText: /^Resize$/ }).first(), 6);
    await t.pause(1500);
    await t.shot('sizes-open', { ring: p.locator('button', { hasText: /^Resize$/ }).first() });

    /* The list of sizes, grouped. */
    await S.reveal(p, '#sx-panel-body .sx-sub', 120);
    await t.shot('sizes-list', { ring: '#sx-panel-body .sx-sizes', ringPad: 2 });

    /* Preview a size: the bar at the bottom of the canvas. */
    await S.reveal(p, tile(p, 'Story / Reel'), 300);
    await tile(p, 'Story / Reel').click();
    await t.pause(1700);
    await t.shot('sizes-preview', { ring: p.locator('.sx-bar-act').first().locator('..'), ringPad: 4 });
    await p.getByRole('button', { name: 'Fit' }).first().click();
    await t.pause(1200);
    await t.shot('sizes-fit', { ring: p.getByRole('button', { name: 'Fit' }).first() });
    await p.getByRole('button', { name: 'Cancel' }).first().click();
    await t.pause(800);

    /* Custom size. */
    await S.reveal(p, '#sx-panel-body .sx-form', 200);
    await p.locator('#sx-panel-body .sx-form input').nth(0).fill('900');
    await t.pause(500);
    await t.shot('sizes-custom', { ring: '#sx-panel-body .sx-form', ringPad: 8 });

    /* Compare sizes. */
    await top(p);
    await S.reveal(p, '[data-compare]', 150);
    await p.locator('[data-compare]').click();
    await p.waitForFunction(() => document.querySelectorAll('.sx-compare-card').length >= 3, null, { timeout: 30000 });
    await t.pause(1000);
    await t.shot('sizes-compare');
    await p.evaluate(() => window.LEStudio.closeModal());
    await t.pause(500);

    /* Copy to more sizes. */
    await top(p);
    await t.pause(400);
    await t.shot('sizes-copy', { ring: ['#sx-panel-body .rc-go', '#sx-panel-body .rc-choose'] });
  }
};
