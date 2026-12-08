/* Shape generator in the Design Studio: Apps, Shape generator, pick the flowers, change the petals and colours, Add to design. */
'use strict';
const L = require('./_lib.js');

module.exports = {
  kind: 'clip',
  posterAt: 0.93,
  async run(p, base, t) {
    await L.blank(p, t, '1080x1350');
    await p.mouse.move(700, 600);
    await t.pause(900);
    t.mark('start');
    await t.pause(300);
    await L.app(p, t, 'Shape generator');
    await p.waitForSelector('.sx-modal #ss-fam-open', { state: 'visible' });
    await t.pause(1000);
    await L.tap(p, t, p.locator('.sx-modal #ss-fam-open'));
    await p.waitForSelector('.sx-modal #ss-fams button[data-f="flower"]', { state: 'visible' });
    await t.pause(1200);
    const flower = p.locator('.sx-modal #ss-fams button[data-f="flower"]');
    await flower.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await t.pause(900);
    await L.tap(p, t, flower);
    await t.pause(1500);
    const petals = p.locator('.sx-modal #ss-params input[type=range]').first();
    await petals.evaluate((e) => e.scrollIntoView({ block: 'nearest' }));
    await t.pause(400);
    await t.slide(petals, 12, 24);
    await t.pause(900);
    const pal = p.locator('.sx-modal #ss-pals button', { hasText: 'Night' }).first();
    await pal.evaluate((e) => e.scrollIntoView({ block: 'nearest' }));
    await L.tap(p, t, pal);
    await t.pause(1200);
    await L.tap(p, t, p.locator('.sx-modal #ss-studio').last());
    await p.waitForFunction(() => !document.querySelector('.sx-modal.is-on'), null, { timeout: 15000 }).catch(() => {});
    await t.pause(1200);
    await p.evaluate(() => { window.LEStudio.cmd('fit'); });
    await t.pause(1400);
    await p.mouse.move(1180, 740, { steps: 10 });
    await t.pause(600);
    t.mark('end');
  }
};
