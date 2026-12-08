/* Rent receipt (India): the guided questions fill in the landlord, then All fields, the check and one page per month. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  timeout: 150000,
  viewport: { w: 1280, h: 1100 },
  async run(p, base, t) {
    await L.open(p, base, 'kind=rent-receipt&country=IN');
    await p.locator('[data-act="wz-next"]').click();
    await t.pause(1000);
    await L.put(p, 'rent.tenant', 'Asha Rao');
    await L.put(p, 'rent.landlord', 'Ben Carter');
    await L.put(p, 'rent.landlordPan', 'AAAAA0000A');
    await L.put(p, 'rent.property', 'Flat 4, Maple Court\n12 Maple Street, Pune 411001');
    await L.settle(p, 1500);
    await p.locator('[data-act="wz-next"]').click();
    await t.pause(1000);
    await L.put(p, 'rent.amount', '18,000');
    await L.put(p, 'rent.from', '2026-11');
    await p.getByRole('button', { name: '3', exact: true }).first().click();
    await t.pause(500);
    await p.getByRole('button', { name: 'Bank transfer', exact: true }).first().click();
    await L.settle(p, 1800);

    /* All fields */
    await p.getByRole('button', { name: 'All fields', exact: true }).first().click();
    await t.pause(1800);
    await L.section(p, 'Rent', 8);
    await t.shot('rent-form', { ring: ['[data-path="rent.months"]', '[data-path="rent.mode"]'], ringPad: 5 });
    await L.section(p, 'Check before you send', 8);
    await t.shot('rent-check', { ring: '.pdm-checks', ringPad: 6 });
    await L.scrollTop(p);
    await t.shot('rent-page', { el: '.pdm-page', pad: 10 });
    await L.section(p, 'Rent', 8);
    await L.put(p, 'rent.landlord', 'Ben J. Carter');
    await L.settle(p, 1500);
    await t.shot('rent-landlord', { ring: '[data-path="rent.landlord"]', ringPad: 5 });
    await L.pageAt(p, 2);
    await t.shot('rent-last-month', { el: p.locator('.pdm-page').nth(2), pad: 10 });
  }
};
