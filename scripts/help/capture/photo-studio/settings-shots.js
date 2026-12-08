/* Studio settings: appearance, Mode, info tips, storage, offline, canvas surround. */
'use strict';
const L = require('./_lib.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.photoDesign(p, t, {});
    await t.tap(p.locator('[data-cmd=fileMenu]'), 10);
    await p.mouse.move(640, 640);
    await t.pause(600);
    await p.locator('.sx-pop-app [role=tab]', { hasText: /^View$/ }).first().click();
    await t.pause(500);
    await t.shot('ss-menu-view', { ring: ['.sx-pop-app [data-cmd=settings]', '.sx-pop-app [data-cmd=guidesMenu]'], ringPad: 3 });
    await p.locator('.sx-pop-app [data-cmd=settings]').click();
    await p.mouse.move(900, 500);
    await t.pause(1800);
    await t.shot('ss-top');
    const body = p.locator('#sx-panel-body');
    const at = (px) => body.evaluate((e, y) => { e.scrollTop = y; }, px);
    const heading = (re) => p.locator('#sx-panel-body h3, #sx-panel-body summary, #sx-panel-body .sx-sec-head').filter({ hasText: re }).first();
    await heading(/^Mode/).scrollIntoViewIfNeeded();
    await t.pause(500);
    await t.shot('ss-mode', { ring: p.locator('#sx-panel-body .sx-seg').filter({ hasText: 'Battery saver' }).first(), ringPad: 4 });
    await heading(/^Storage/).scrollIntoViewIfNeeded();
    await t.pause(1800);
    await t.shot('ss-storage');
    await heading(/^Canvas surround/).scrollIntoViewIfNeeded();
    await t.pause(600);
    await t.shot('ss-surround');
    await p.locator('#sx-panel-body .sx-seg button', { hasText: /^Dark$/ }).last().click();
    await t.pause(900);
    await p.mouse.move(900, 500);
    await p.locator('#sx-panel-body .sx-seg button', { hasText: /^Auto$/ }).last().click();
    await at(0);
    await p.locator('#sx-panel-body button', { hasText: /^Dark$/ }).first().click();
    await t.pause(1200);
    await p.mouse.move(900, 500);
    await t.shot('ss-dark-theme');
  }
};
