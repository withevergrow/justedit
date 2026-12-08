/* Redact a photo: the Hide parts panel, a redaction under way, its strength, and the Apply permanently check. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.start(p, t);
    await L.selectPhoto(p);
    await t.shot('redact-toolbar', { ring: p.locator('button:visible:has-text("Hide parts")').first() });
    await t.panel('redact');
    await p.mouse.move(1150, 740);
    await t.pause(600);
    await t.shot('redact-panel', { ring: '#sx-panel-body .sxp-modes' });
    await p.locator('#sx-panel-body .sxp-mode[data-mode="blur"]').first().click();
    await p.mouse.move(722, 262);
    await p.mouse.down(); await p.mouse.move(822, 360, { steps: 12 }); await p.mouse.up();
    await t.pause(1000);
    await p.keyboard.press('Escape');
    await p.evaluate(() => { window.LEStudio.scene.select([]); window.LEStudio.openPanel('redact'); });
    await t.pause(700);
    await p.locator('#sx-panel-body .sxp-mode[data-mode="solid"]').first().click();
    await p.mouse.move(880, 330);
    await p.mouse.down(); await p.mouse.move(985, 440, { steps: 12 }); await p.mouse.up();
    await t.pause(1200);
    await p.mouse.move(1150, 740);
    await t.shot('redact-drawn', { ring: '#sx-tool' });
    await p.evaluate(() => window.LEStudio.openPanel('redact'));
    await t.pause(800);
    await t.shot('redact-done', { ring: '#sx-panel-body .sxp-seg' });
    await p.locator('#sx-panel-body').evaluate((e) => { e.scrollTop = e.scrollHeight; });
    await t.pause(400);
    await t.shot('redact-bake', { el: '#sx-panel', pad: 6, ring: '#sx-panel-body .sxp-bake' });
    await p.locator('#sx-panel-body .sxp-bake').first().click();
    await t.pause(900);
    await t.shot('redact-confirm');
  }
};
