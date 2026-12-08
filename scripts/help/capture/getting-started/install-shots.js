/* Install JustEdit: the Install page, the menu's Install app row, and the choice sheet. */
'use strict';
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await p.goto(base + '/install/', { waitUntil: 'networkidle' });
    await t.pause(1500);
    await t.shot('install-page', { ring: 'main button:has-text("Install the app")', ringPad: 5 });

    await p.goto(base + '/', { waitUntil: 'networkidle' });
    await t.pause(1200);
    await p.click('button[aria-label="Open menu"]');
    await t.pause(1500);
    await t.shot('install-menu', { ring: '.le-side [data-le-install]', ringPad: 4 });

    await p.click('.le-side [data-le-install]');
    await p.waitForSelector('dialog.lp-install', { state: 'visible' });
    await t.pause(1200);
    await t.shot('install-choose', { el: 'dialog.lp-install .lp-sheet-in', pad: 10 });

    await p.locator('dialog.lp-install label[data-lp-app="design"]').click();
    await t.pause(900);
    await t.shot('install-choose-design', { el: 'dialog.lp-install .lp-sheet-in', pad: 10 });
  }
};
