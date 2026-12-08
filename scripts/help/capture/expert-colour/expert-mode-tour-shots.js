/* Expert mode tour: the switch, the workspace, the inspector rail, search, the panes and the compare view. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  viewport: { w: 1280, h: 900 },
  timeout: 60000,
  async run(p, base, t) {
    await t.studio('/studio/');
    await t.fromPhoto(L.GARDEN);
    await p.addStyleTag({ content: '.sx-toast{display:none!important}' });
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    await L.selectPhoto(p);
    await t.pause(500);
    await t.shot('tour-switch', { ring: p.getByRole('button', { name: 'Expert', exact: true }).first(), ringPad: 4 });
    await p.evaluate(() => window.LEStudio.mode('expert'));
    await p.waitForFunction(() => window.LE.expert && window.LE.expert.active(), null, { timeout: 60000 });
    await p.evaluate(() => window.LE.fxBoot.load());
    await t.pause(3500);
    await L.selectPhoto(p);
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    await t.pause(900);
    await t.shot('tour-workspace', { ring: ['#xp-strip', '#xp-right'], ringPad: -2 });
    await L.cat(p, 'colour'); await t.pause(800);
    await t.shot('tour-categories', { el: '#xp-right', pad: 0, ring: '.xp-rail-cats', ringPad: 2 });
    await L.cat(p, 'light'); await t.pause(500);
    await t.tap(p.locator('#xp-right .xp-insp-search input').first(), 10);
    await p.keyboard.type('grain', { delay: 40 });
    await t.pause(900);
    await t.shot('tour-search', { el: '#xp-right', pad: 0, ring: '#xp-right .xp-insp-search', ringPad: 3 });
    await p.keyboard.press('Enter'); await t.pause(1500);
    await t.shot('tour-effect-card', { el: '#xp-right', pad: 0 });
    await p.keyboard.press('Escape');
    await t.shot('tour-panes', { el: '#xp-right', pad: 0, ring: ['#xp-right button.xp-pane-tog:has-text("Layers")', '#xp-right button.xp-pane-tog:has-text("Scopes")'], ringPad: 3 });
    const sp = p.locator('#xp-right [data-xp-cmp="split"]').first();
    await t.tap(sp, 6); await t.pause(1500);
    await t.shot('tour-compare', { ring: '#xp-right .xp-cmp-seg', ringPad: 3 });
  }
};
