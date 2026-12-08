/* Sizes for every platform: open Resize, click a size to preview it, Use this size, then try another and go back. */
'use strict';
const S = require('./_studio.js');

module.exports = {
  kind: 'clip',
  posterAt: 0.55,
  async run(p, base, t) {
    await S.photoDesign(p, t);
    await p.mouse.move(900, 500);
    await t.pause(1200);
    t.mark('start');
    await t.pause(600);
    await t.tap(p.locator('button', { hasText: /^Resize$/ }).first(), 16);
    await t.pause(1200);
    const tile = (n) => p.locator('#sx-panel-body .sx-size-mini', { hasText: n }).first();
    await S.reveal(p, tile('Story / Reel'), 300);
    await t.tap(tile('Story / Reel'), 14);
    await t.pause(1700);
    await t.tap(p.getByRole('button', { name: 'Use this size' }), 16);
    await t.pause(1600);
    await S.reveal(p, tile('YouTube thumbnail'), 300);
    await t.tap(tile('YouTube thumbnail'), 14);
    await t.pause(1500);
    await t.tap(p.getByRole('button', { name: 'Use this size' }), 16);
    await t.pause(1600);
    await p.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 0; });
    await t.pause(500);
    await t.tap(p.getByRole('button', { name: 'Reset to original' }), 16);
    await t.pause(1700);
    await p.mouse.move(1000, 700, { steps: 10 });
    await t.pause(500);
    t.mark('end');
  }
};
