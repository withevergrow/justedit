/* Fillable forms pictures: Build a form, find fields for me, field types, tab order, teachers, Done. */
'use strict';
const L = require('./_lib');
const { openForm } = require('./_lib2');
const sec = (p, txt) => p.locator('#ps-panel-body').getByText(txt, { exact: false }).first();

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await openForm(p, base, false);
    await L.rail(p, t, 'fill', true);
    await L.noHint(p);
    await p.locator('[data-pfb-tab="build"]').click();
    await t.pause(1200);
    await p.mouse.move(700, 790);
    await t.shot('forms-build-tab', { ring: '[data-pfb-tab="build"]', ringPad: 4 });
    await t.shot('forms-field-types', { ring: ['#ps-panel-body button:has-text("Dropdown")', '#ps-panel-body button:has-text("Signature")', '#ps-panel-body button:has-text("Tick box")', '#ps-panel-body button:has-text("Paragraph")'], ringPad: 3 });
    await p.getByRole('button', { name: 'Find fields for me' }).click();
    await t.pause(900);
    const tryIt = p.getByRole('button', { name: 'Try it' });
    if (await tryIt.count()) await tryIt.click();
    await p.waitForSelector('.pfb-sug', { timeout: 20000 });
    await t.pause(1000);
    await t.shot('forms-suggestions');
    await p.locator('.pfb-sugbar .btn-primary').click();
    await t.pause(1200);
    await t.shot('forms-fields-added');
    for (const [txt, name] of [['Fields and tab', 'forms-tab-order'], ['For teachers', 'forms-teachers']]) {
      const h = sec(p, txt);
      await h.evaluate((e) => e.scrollIntoView({ block: 'start' }));
      await t.pause(500);
      await t.shot(name, { el: '#ps-panel', pad: 4, ring: h, ringPad: 6 });
    }
    const done = p.locator('#ps-panel-body').getByRole('button', { name: /Done: make fillable/ });
    await done.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await t.pause(400);
    await t.shot('forms-done-buttons', { el: '#ps-panel', pad: 4, ring: done, ringPad: 5 });
    await done.click();
    await t.pause(1800);
    await t.shot('forms-made-fillable');
  }
};
