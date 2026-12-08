/* Fill forms from saved details pictures (an invented person and company). */
'use strict';
const L = require('./_lib');

const body = (p, y) => p.evaluate((v) => { document.querySelector('.po-body').scrollTop = v === 'end' ? 99999 : v; }, y);
const set = async (p, label, v) => {
  const e = p.locator('.po-work').getByLabel(label, { exact: true }).first();
  await e.scrollIntoViewIfNeeded();
  await e.fill(v);
};
const group = (p, name) => p.locator('.po-work summary, .po-work .po-group > button', { hasText: name }).first();

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.job(p, base, 'panel=office&job=details');
    await t.pause(600);
    await t.shot('details-open');
    await set(p, 'Name of this set', 'Me');
    await set(p, 'First name', 'Asha');
    await set(p, 'Last name', 'Rao');
    await set(p, 'Town or city', 'Sample Town');
    await group(p, 'Contact').click();
    await set(p, 'Email', 'asha.rao@example.com');
    await group(p, 'Work and tax').click();
    await set(p, 'Company or organisation', 'Maple Street Bakery');
    await t.pause(400);
    await t.shot('details-typed', { ring: '.po-work [data-k="company"], .po-work input:focus', ringPad: 3 });
    await body(p, 'end');
    await t.pause(400);
    await t.shot('details-save', { ring: ['.po-work .btn:has-text("Save details")'], ringPad: 4 });
    await p.locator('.po-work .btn', { hasText: 'Save details' }).click();
    await t.pause(900);
    await t.shot('details-saved');
    await t.shot('details-privacy', { ring: ['.po-work .btn:has-text("Export")', '.po-work .btn:has-text("Erase all")'], ringPad: 4 });

    await L.start(p, base);
    await L.choose(p, t, L.fx('form.pdf'));
    await L.noHint(p);
    await L.rail(p, t, 'fill', true);
    await t.pause(800);
    await t.shot('details-fill-panel', { ring: '.po-forms-cta', ringPad: 4 });
    await p.click('.po-forms-cta');
    await p.waitForSelector('.po-rev-row');
    await t.pause(1000);
    await body(p, 0);
    const rev = p.locator('.po-review');
    await rev.scrollIntoViewIfNeeded();
    await t.pause(400);
    await t.shot('details-review', { ring: '.po-review', ringPad: 3 });
    await p.locator('.po-rev-row.is-locked').first().scrollIntoViewIfNeeded();
    await t.pause(400);
    await t.shot('details-locked', { ring: '.po-rev-row.is-locked', ringPad: 3 });
    await p.click('.po-go');
    await p.waitForFunction(() => document.querySelector('.po-work').hidden);
    await t.pause(1500);
    await t.shot('details-filled');

    await L.start(p, base);
    await L.choose(p, t, L.fx('bundle-invoice.pdf'));
    await L.noHint(p);
    await p.evaluate(() => PS.office.open('details'));
    await p.waitForSelector('.po-detail-chip');
    await t.pause(800);
    await p.locator('.po-detail-chip[data-k="company"]').click();
    await t.pause(500);
    const box = await p.locator('.pv-page').first().boundingBox();
    await p.mouse.click(box.x + box.width * 0.45, box.y + box.height * 0.3);
    await t.pause(1200);
    await t.shot('details-stamped');
  }
};
