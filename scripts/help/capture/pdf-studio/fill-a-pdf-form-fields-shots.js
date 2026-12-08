/* Fill a form pictures, part two: a PDF that already has real fields, typed into. */
'use strict';
const L = require('./_lib');
const { openForm } = require('./_lib2');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await openForm(p, base, true);
    await L.rail(p, t, 'fill', true);
    await L.noHint(p);
    await p.waitForSelector('.pv-field', { timeout: 20000 });
    await t.pause(800);
    await p.mouse.move(700, 790);
    await t.shot('fill-fields-empty', { ring: '.pv-field[data-fkey$="|Full name"]', ringPad: 4 });
    await p.locator('.pv-field[data-fkey$="|Full name"]').fill('Asha Rao');
    await p.locator('.pv-field[data-fkey$="|Email"]').fill('asha@example.com');
    await p.locator('.pv-field[data-fkey$="|Notes for the baker"]').fill('Two sourdough loaves, sliced.');
    await p.locator('.pv-field[data-fkey$="|Call me"]').click();
    await t.pause(700);
    await t.shot('fill-fields-filled');
    console.log('  panel:', (await p.locator('#ps-panel-body').innerText()).replace(/\n+/g, ' | ').slice(0, 600));
  }
};
