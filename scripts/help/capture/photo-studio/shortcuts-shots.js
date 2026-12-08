/* The Menu tabs, the command search, and the keyboard shortcuts sheet. */
'use strict';
const L = require('./_lib.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.photoDesign(p, t, {});
    await t.tap(p.locator('[data-cmd=fileMenu]'), 10);
    await p.mouse.move(640, 640);
    await t.pause(700);
    for (const n of ['Save', 'Edit', 'View', 'Help']) {
      await p.locator('.sx-pop-app [role=tab]', { hasText: new RegExp('^' + n + '$') }).first().click();
      await p.mouse.move(640, 640);
      await t.pause(600);
      await t.shot('menu-' + n.toLowerCase());
    }
    await t.type('.sx-pop-app input[type=search], .sx-pop-app input:not([type=checkbox])', 'resize');
    await t.pause(900);
    await p.mouse.move(640, 700);
    await t.shot('menu-search');
    await p.keyboard.press('Escape');
    await p.evaluate(() => window.LEStudio.closePop && window.LEStudio.closePop());
    await t.pause(500);
    /* The shortcut sheet. */
    await p.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
    await p.mouse.click(160, 500);
    await t.pause(400);
    await p.keyboard.press('?');
    await t.pause(1000);
    await t.shot('keys-top');
    await p.mouse.move(640, 500);
    await p.mouse.wheel(0, 900);
    await t.pause(600);
    await t.shot('keys-bottom');
  }
};
