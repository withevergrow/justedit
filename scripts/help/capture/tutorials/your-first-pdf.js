/* Your first PDF: open the offer letter, fix the salary line, sign and date it, save. */
'use strict';
const L = require('../pdf-studio/_lib.js');
const NEW = 'Your salary is \u00A354,000 a year, paid monthly, with 27 days of holiday plus public holidays and a pension matched up to 5%.';
module.exports = {
  kind: 'clip',
  posterAt: 0.92,
  async run(p, base, t) {
    await L.start(p, base);
    await L.noHint(p);
    await p.mouse.move(640, 650);
    await t.pause(1200);
    t.mark('start');
    await t.pause(400);
    await L.choose(p, t, t.sample.pdf('offer-letter'));
    /* Fix a line */
    await L.rail(p, t, 'edit');
    await t.tap(p.locator('#ps-panel-body').getByRole('button', { name: 'Edit text' }).first(), 18);
    await p.waitForSelector('.pet-box', { timeout: 20000 });
    await t.pause(1000);
    const id = await p.evaluate(() => { const ref = PS.S.pages[0]; return PS.editText.state.paras[ref.docId + ':0'].value.paragraphs.find((x) => /salary/.test(x.text)).id; });
    await t.tap(p.locator('.pet-box[data-pet-para="' + id + '"]'), 18);
    await p.waitForSelector('.pet-ed .pet-ta');
    await t.pause(600);
    await p.keyboard.press('Control+Home');
    for (let i = 0; i < 17; i++) await p.keyboard.press('ArrowRight');
    await p.keyboard.press('Shift+ArrowRight');
    await p.keyboard.type('4', { delay: 200 });
    await t.pause(600);
    await t.tap(p.locator('.pet-apply'), 16);
    await p.waitForSelector('.pet-badge.is-ok', { timeout: 20000 });
    await t.pause(900);
    /* Sign */
    await L.rail(p, t, 'sign');
    await t.tap(p.locator('.ps-pane[data-pane="sign"] .ps-tab').filter({ hasText: 'Type' }), 14);
    await t.pause(400);
    await t.type(p.locator('.ps-pane[data-pane="sign"] input[type=text]').first(), 'Asha Rao', 80);
    await t.pause(700);
    await t.tap(p.locator('.ps-place'), 16);
    await t.pause(500);
    await t.to({ x: 760, y: 610 }, 16);
    await p.mouse.click(760, 610);
    await t.pause(1200);
    const dateBtn = p.locator('.ps-pane[data-pane="sign"] button').filter({ hasText: /^\s*Date\s*$/ }).first();
    await dateBtn.evaluate((e) => e.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    await t.pause(600);
    await t.tap(dateBtn, 16);
    await t.pause(400);
    await t.to({ x: 930, y: 690 }, 16);
    await p.mouse.click(930, 690);
    await t.pause(1000);
    await p.keyboard.press('Escape');
    /* Save */
    p.on('download', () => {});
    await t.tap(p.getByRole('button', { name: 'Save PDF' }).first(), 18);
    await t.pause(1800);
    t.mark('end');
  }
};
