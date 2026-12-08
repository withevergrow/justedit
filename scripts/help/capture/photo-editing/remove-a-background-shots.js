/* Remove a background: the starting panel, the quality options, the result and the finishing tools. */
'use strict';
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await t.studio();
    await t.fromPhoto('/assets/photos/collage/people-07.jpg');
    await p.addStyleTag({ content: '.sx-toast{display:none!important}' });
    await p.evaluate(() => LE.modules.needAll(['cutout']));
    await p.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().find((x) => x.type === 'image'); c.scene.select([l.id]); window.LEStudio.cmd('fit'); });
    await t.panel('cutout');
    await p.locator('#sx-panel-body .sxc-go:visible').first().waitFor({ timeout: 20000 });
    await t.pause(800);
    await t.shot('cutout-start', { ring: '#sx-panel-body .sxc-go' });

    /* Other quality options, opened. */
    await p.locator('#sx-panel-body details.sxc-other > summary').first().click({ position: { x: 20, y: 12 } }); await p.keyboard.press('Escape');
    await t.pause(1800);
    await t.shot('cutout-quality', { el: '#sx-panel', pad: 8, ring: '#sx-panel-body details.sxc-other > summary' });
    await p.locator('#sx-panel-body details.sxc-other > summary').first().click({ position: { x: 20, y: 12 } }); await p.keyboard.press('Escape');
    await t.pause(400);

    /* Run it. */
    await p.locator('#sx-panel-body .sxc-go:visible').first().click();
    await p.waitForFunction(() => { const l = window.LEStudio.scene.layers().find((x) => x.type === 'image'); return l && l.cutout && l.cutout.enabled; }, null, { timeout: 60000 });
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await t.pause(300);
    await p.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().find((x) => x.type === 'image'); c.scene.select([l.id]); });
    await t.pause(1200);
    await t.shot('cutout-result', { ring: '#sx-panel-body .sxc-seg' });
    await t.shot('cutout-fix-edges', { el: '#sx-panel', pad: 8, ring: '#sx-panel-body .sxc-tools' });

    /* Touch up by hand. */
    await p.locator('#sx-panel-body .sxc-refine').click();
    await t.pause(1500);
    await t.shot('cutout-touch-up');
    await p.evaluate(() => window.LEStudio.cmd('cutDone'));
    await t.pause(800);

    /* Outline and shadow, Put it on. */
    await p.locator('#sx-panel-body .sx-sec-head:has-text("Outline")').first().click().catch(() => {});
    await t.pause(500);
    await p.locator('#sx-panel-body').evaluate((e) => { e.scrollTop = e.scrollHeight; });
    await t.pause(600);
    await t.shot('cutout-finish', { el: '#sx-panel', pad: 8 });

    /* The large editor. */
    await p.evaluate(() => { const b = document.querySelector('#sx-panel-body'); b.scrollTop = 0; });
    await p.locator('#sx-panel-body .sxc-editor').click(); await t.pause(3500);
    await t.pause(2500);
    await t.shot('cutout-editor');
  }
};
