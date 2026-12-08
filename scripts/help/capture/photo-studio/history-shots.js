/* Undo and history: Undo and Redo, Compare, saving a version and Version history. */
'use strict';
const L = require('./_lib.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.photoDesign(p, t, {});
    await t.shot('uh-before', { clip: { x: 640, y: 0, width: 640, height: 50 }, ring: ['[data-cmd=undo]', '[data-cmd=redo]'], ringPad: 4 });
    /* An edit: the Vivid look from Edit photo. */
    await L.open(p, t, 'photo', null, 1200);
    const vivid = p.locator('#sx-panel-body button', { hasText: /^Vivid/ }).first();
    await vivid.scrollIntoViewIfNeeded();
    await t.tap(vivid, 10);
    await t.pause(1200);
    await p.mouse.move(900, 500);
    await t.shot('uh-edited', { ring: '[data-cmd=undo]', ringPad: 4 });
    await t.tap(p.locator('[data-cmd=undo]'), 10);
    await t.pause(900);
    await p.mouse.move(900, 500);
    await t.shot('uh-undone', { ring: '[data-cmd=redo]', ringPad: 4 });
    await t.tap(p.locator('[data-cmd=redo]'), 10);
    await t.pause(900);

    /* Hold to compare. */
    await p.evaluate(() => window.LEStudio.closePanel());
    await t.pause(500);
    const cmp = p.locator('#sx-foot [data-cmd=compareHold]');
    await t.to(cmp, 10);
    await p.mouse.down();
    await t.pause(700);
    await t.shot('uh-compare', { ring: cmp, ringPad: 4 });
    await p.mouse.up();

    /* A named version, then the history. */
    await t.tap(p.locator('[data-cmd=fileMenu]'), 10);
    await p.mouse.move(640, 640);
    await t.pause(600);
    await p.locator('.sx-pop-app [role=tab]', { hasText: /^Save$/ }).first().click();
    await t.pause(700);
    await t.shot('uh-save-menu', { ring: ['.sx-pop-app [data-cmd=checkpoint]', '.sx-pop-app [data-cmd=history]'], ringPad: 3 });
    await p.keyboard.press('Escape');
    await p.evaluate(() => window.LEStudio.openPanel('history'));
    await p.mouse.move(900, 500);
    await t.pause(1500);
    await t.tap(p.locator('#sx-panel-body input[aria-label="Version name"]'), 10);
    await p.locator('#sx-panel-body input[aria-label="Version name"]').fill('Before the sale');
    await t.pause(300);
    await t.shot('uh-history', { ring: '#sx-panel-body form', ringPad: 4 });
    await p.locator('#sx-panel-body form button[type=submit]').click();
    await t.pause(1500);
    await p.mouse.move(900, 500);
    await t.shot('uh-history-saved');
    await t.tap(p.locator('#sx-panel-body .sx-version').first(), 10);
    await t.pause(2000);
    await p.mouse.move(900, 780);
    await t.shot('uh-preview');
  }
};
