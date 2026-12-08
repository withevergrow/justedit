/* Quick makers: where they are, the gallery, the guided and full forms, the finished design, Edit details. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  init: L.guided,
  async run(p, base, t) {
    /* 1. Apps, Quick makers. */
    await t.studio('/studio/?new=1080x1080');
    await t.pause(1500);
    await t.panel('apps');
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    await t.pause(800);
    await t.shot('qm-apps', { ring: [p.locator('.sx-rail-btn', { hasText: 'Apps' }), p.locator('.sxm-app').filter({ hasText: 'Quick makers' }).first()] });
    /* 2. The gallery, filtered. */
    await p.locator('.sxm-app').filter({ hasText: 'Quick makers' }).first().click();
    await t.pause(2000);
    await t.shot('qm-gallery', { ring: ['input[placeholder="Search makers"]', '.sx-chip:has-text("Business")'] });
    await p.locator('.sx-chip', { hasText: 'Business' }).first().click();
    await t.pause(1800);
    await t.shot('qm-gallery-business');
    /* 3. A maker opens the guided start. */
    await p.locator('.mk-card', { hasText: 'Business card' }).first().click();
    await p.waitForSelector('.mk-sheet .mk-render', { timeout: 30000 });
    await t.pause(1800);
    await t.shot('qm-guided-start', { ring: ['.mk-wiz-choice.is-main', '.mk-wiz-choice:not(.is-main)', '.mk-modes'] });
    await p.locator('.mk-wiz-choice.is-main').click();
    await t.pause(1200);
    await L.put(p, 'name', 'Asha Rao');
    await L.put(p, 'role', 'Owner');
    await t.pause(900);
    await t.shot('qm-guided-question', { ring: ['.mk-wnext', '.mk-wiz-skipall'] });
    /* 4. The full form. */
    await p.locator('.mk-modes button[data-v="full"]').click();
    await t.pause(1500);
    await p.mouse.move(300, 740);
    await t.pause(900);
    await t.shot('qm-full-form', { ring: '.mk-modes' });
    await L.reveal(p, '.mk-stylebox', 10);
    await L.settle(p, 6);
    await t.shot('qm-looks', { ring: '.mk-stylebox .mk-style-count', ringPad: 6 });
    await L.reveal(p, '.mk-sizebox', 300);
    await t.shot('qm-size', { ring: '.mk-sizebox', ringPad: 4 });
    /* 5. Make it, then Edit details. */
    await L.make(p, t);
    await t.shot('qm-made', { ring: '.sx-toast-act' });
    await t.pause(500);
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await t.panel('apps');
    await p.locator('.sxm-app').filter({ hasText: 'Quick makers' }).first().click();
    await t.pause(1500);
    console.log('BANNER', await p.locator('.mk-banner').count());
    await t.shot('qm-edit-details', { ring: '.mk-banner button' });
  }
};
