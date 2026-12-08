/* Rent receipt (India): the guided questions fill the landlord's name on the letterhead; then All fields, the check and one page per month. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  timeout: 150000,
  viewport: { w: 1280, h: 800 },
  async run(p, base, t) {
    await L.open(p, base, 'kind=rent-receipt&country=IN');
    await t.shot('rent-intro', { ring: '[data-act="wz-next"]', ringPad: 5 });
    await p.locator('[data-act="wz-next"]').click();
    await t.pause(1000);
    await L.put(p, 'rent.tenant', 'Asha Rao');
    await L.put(p, 'rent.landlord', 'Ben Carter');
    await L.put(p, 'rent.landlordPan', 'AAAAA0000A');
    await L.put(p, 'rent.property', 'Flat 4, Maple Court\n12 Maple Street, Pune 411001');
    await L.settle(p, 1500);
    await t.shot('rent-people', { ring: ['[data-path="rent.tenant"]', '[data-path="rent.landlord"]', '[data-path="rent.landlordPan"]'], ringPad: 5 });
    await p.locator('[data-act="wz-next"]').click();
    await t.pause(1000);
    await L.put(p, 'rent.amount', '18,000');
    await L.put(p, 'rent.from', '2026-11');
    await p.getByRole('button', { name: '3', exact: true }).first().click();
    await t.pause(500);
    await p.getByRole('button', { name: 'Bank transfer', exact: true }).first().click();
    await L.settle(p, 1800);
    await t.shot('rent-how-much', { ring: ['[data-path="rent.amount"]', '[data-path="rent.from"]'], ringPad: 5 });

  }
};
