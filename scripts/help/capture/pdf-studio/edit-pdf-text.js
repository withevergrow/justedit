/* Edit text: open an invoice, choose Edit text, click the date line, retype it and apply. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'clip',
  posterAt: 0.9,
  async run(p, base, t) {
    await L.start(p, base);
    await L.choose(p, t, t.sample.pdf('invoice'));
    await L.rail(p, t, 'edit', true);
    await p.mouse.move(640, 600);
    await t.pause(900);
    t.mark('start');
    await t.tap(p.locator('#ps-panel-body').getByRole('button', { name: 'Edit text' }).first(), 18);
    await p.waitForSelector('.pet-box', { timeout: 20000 });
    await t.pause(1300);
    const id = await p.evaluate(() => { const ref = PS.S.pages[0]; return PS.editText.state.paras[ref.docId + ':0'].value.paragraphs.find((x) => /Issued/.test(x.text)).id; });
    await t.tap(p.locator('.pet-box[data-pet-para="' + id + '"]'), 20);
    await p.waitForSelector('.pet-ed .pet-ta');
    await t.pause(900);
    await p.keyboard.press('Control+A');
    await p.keyboard.type('Issued 14 March \u00B7 Due 11 April', { delay: 70 });
    await t.pause(700);
    await t.tap(p.locator('.pet-apply'), 16);
    await p.waitForSelector('.pet-badge.is-ok', { timeout: 20000 });
    await p.mouse.move(900, 600, { steps: 12 });
    await t.pause(1800);
    t.mark('end');
  }
};
