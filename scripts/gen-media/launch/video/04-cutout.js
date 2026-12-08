/* Background removal in one tap: a family is cut out of a photo, then a colour goes behind them. */
'use strict';
const { tap, studio, fromPhoto, panel } = require('../../clips/_util');
const { caption } = require('../lib');

const PHOTO = '/assets/photos/collage/people-07.jpg';

module.exports = {
  vw: 1920, vh: 1080, w: 1920, h: 1080, fmt: 'jpeg', speed: 1.2,
  async run(p, base, mark) {
    await studio(p, base);
    await fromPhoto(p, PHOTO);
    await p.evaluate(() => LE.modules.needAll(['cutout']));
    /* Warm up: the first cut-out loads the model. Run it once, then undo, so the recorded tap is quick. */
    await p.evaluate(async () => {
      const c = window.LEStudio, l = c.scene.layers().find((x) => x.type === 'image');
      c.scene.select([l.id]);
      const r = await window.LEStudioCutout.run(null, { quiet: true });
      if (!r) throw new Error('warm-up cut-out failed');
      c.scene.undo();
    });
    /* The Remove background panel is open from the start so the canvas does not move when it is tapped. */
    await p.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().find((x) => x.type === 'image'); c.scene.select([l.id]); });
    await panel(p, 'cutout');
    await p.locator('#sx-panel-body .sxc-go:visible').first().waitFor({ timeout: 20000 });
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    await p.mouse.move(1500, 800);
    await p.waitForTimeout(2500);
    mark('start'); await caption(p, 'Remove a background in one tap');
    await p.waitForTimeout(900);
    const rm = p.locator('#sx-panel-body .sxc-go:visible').first();
    await tap(p, rm, 20);
    await p.waitForTimeout(450); mark('cut-a');
    await p.waitForFunction(() => { const l = window.LEStudio.scene.layers().find((x) => x.type === 'image'); return l && l.cutout && l.cutout.enabled; }, null, { timeout: 60000 });
    mark('cut-b'); await p.waitForTimeout(900);
    const bg = p.locator('.sx-rail-btn:visible:has-text("Background")').first();
    await tap(p, bg, 14);
    await p.waitForTimeout(550);
    await p.evaluate(() => window.LEStudio.scene.select([]));
    const col = p.locator('#sx-panel-body :is(button,[role=button],.pk-tile):visible:has-text("Colour")').last();
    await tap(p, col, 12);
    await p.waitForTimeout(550);
    for (const hex of ['#FEB38C']) {
      await tap(p, p.locator('#sx-panel-body button[aria-label="JustEdit ' + hex + '"]:visible').first(), 14);
      await p.waitForTimeout(700);
    }
    await p.mouse.move(1500, 820, { steps: 12 });
    await p.waitForTimeout(1000);
    mark('end');
  }
};
