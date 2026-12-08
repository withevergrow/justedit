/* Expert mode tour: switch from Simple to Expert, visit Colour and Creative, search for an effect and move a slider. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'clip',
  viewport: { w: 1280, h: 900 },
  posterAt: 0.9,
  timeout: 60000,
  async run(p, base, t) {
    await t.studio('/studio/');
    await t.fromPhoto(L.GARDEN);
    await p.addStyleTag({ content: '.sx-toast{display:none!important}' });
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    await L.selectPhoto(p);
    /* Warm the Expert parts off the record, then come back to Simple. */
    await p.evaluate(() => window.LEStudio.mode('expert'));
    await p.waitForFunction(() => window.LE.expert && window.LE.expert.active(), null, { timeout: 60000 });
    await p.evaluate(() => window.LE.fxBoot.load());
    await p.waitForTimeout(3000);
    await p.evaluate(() => window.LEStudio.mode('simple'));
    await p.waitForTimeout(1500);
    await p.mouse.move(640, 600);
    t.mark('start');
    await t.pause(700);
    await t.tap(p.getByRole('button', { name: 'Expert', exact: true }).first(), 24);
    await t.pause(2200);
    await L.selectPhoto(p);
    await t.pause(600);
    const rail = (n) => p.locator('#xp-right').getByRole('tab', { name: n, exact: true }).first();
    await t.tap(rail('Colour'), 20); await t.pause(1100);
    await t.tap(rail('Creative'), 14); await t.pause(1100);
    await t.tap(p.locator('#xp-right .xp-insp-search input').first(), 14);
    await p.keyboard.type('vignette', { delay: 90 });
    await t.pause(700);
    await p.keyboard.press('Enter');
    await t.pause(1300);
    await L.slide(p, L.track(p, 'vignette', 0), '20%', 26);
    await t.pause(1500);
    const cmp = p.locator('#xp-right [data-xp-cmp="split"]').first();
    await t.tap(cmp, 16); await t.pause(1400);
    await t.tap(cmp, 8); await t.pause(900);
    await p.mouse.move(500, 500, { steps: 12 });
    await t.pause(800);
    t.mark('end');
  }
};
