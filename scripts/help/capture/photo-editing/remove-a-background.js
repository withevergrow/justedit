/* Remove a background: one tap cuts a family out of a photo, then a colour goes behind them. */
'use strict';
module.exports = {
  kind: 'clip',
  posterAt: 0.9,
  async run(p, base, t) {
    await t.studio();
    await t.fromPhoto('/assets/photos/collage/people-07.jpg');
    await p.evaluate(() => LE.modules.needAll(['cutout']));
    /* Warm up: the first cut-out loads the model. Run it once and undo, so the recorded tap is quick. */
    await p.evaluate(async () => {
      const c = window.LEStudio, l = c.scene.layers().find((x) => x.type === 'image');
      c.scene.select([l.id]);
      const r = await window.LEStudioCutout.run(null, { quiet: true });
      if (!r) throw new Error('warm-up cut-out failed');
      c.scene.undo();
    });
    await p.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().find((x) => x.type === 'image'); c.scene.select([l.id]); });
    await t.panel('cutout');
    await p.addStyleTag({ content: '.sx-toast{display:none!important}' });
    await p.locator('#sx-panel-body .sxc-go:visible').first().waitFor({ timeout: 20000 });
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    await p.mouse.move(1150, 720);
    await t.pause(2200);
    t.mark('start');
    await t.pause(700);
    await t.tap(p.locator('#sx-panel-body .sxc-go:visible').first(), 20);
    await p.waitForFunction(() => { const l = window.LEStudio.scene.layers().find((x) => x.type === 'image'); return l && l.cutout && l.cutout.enabled; }, null, { timeout: 60000 });
    await t.pause(1400);
    await t.tap(p.locator('.sx-rail-btn:visible:has-text("Background")').first(), 14);
    await t.pause(550);
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await t.tap(p.locator('#sx-panel-body :is(button,[role=button],.pk-tile):visible:has-text("Colour")').last(), 12);
    await t.pause(550);
    await t.tap(p.locator('#sx-panel-body button[aria-label="JustEdit #FEB38C"]:visible').first(), 14);
    await t.pause(900);
    await p.mouse.move(1150, 730, { steps: 12 });
    await t.pause(1000);
    t.mark('end');
  }
};
