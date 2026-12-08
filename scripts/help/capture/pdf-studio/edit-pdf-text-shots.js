/* Edit text pictures: the tile, the clickable paragraphs, the editor, the result, how edits are made, find and replace. */
'use strict';
const L = require('./_lib');

const para = (p, re) => p.evaluate((src) => { const ref = PS.S.pages[0]; return PS.editText.state.paras[ref.docId + ':0'].value.paragraphs.find((x) => new RegExp(src).test(x.text)).id; }, re.source);

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.open(p, base, t, t.sample.pdf('invoice'), 'edit');
    await L.noHint(p);
    await p.mouse.move(700, 790);
    await t.shot('edittext-tile', { ring: p.locator('#ps-panel-body').getByRole('button', { name: 'Edit text' }).first(), ringPad: 5 });

    await p.locator('#ps-panel-body').getByRole('button', { name: 'Edit text' }).first().click();
    await p.waitForSelector('.pet-box', { timeout: 20000 });
    await t.pause(1200);
    const id = await para(p, /Issued/);
    await t.shot('edittext-boxes', { ring: '.pet-box[data-pet-para="' + id + '"]', ringPad: 5 });

    await p.locator('.pet-box[data-pet-para="' + id + '"]').click();
    await p.waitForSelector('.pet-ed .pet-ta');
    await t.pause(700);
    await p.keyboard.press('Control+A');
    await p.keyboard.type('Issued 14 March \u00B7 Due 11 April', { delay: 5 });
    await t.pause(500);
    await t.shot('edittext-editor', { ring: '.pet-ed', ringPad: 6 });

    await p.locator('.pet-apply').click();
    await p.waitForSelector('.pet-badge.is-ok', { timeout: 20000 });
    await p.mouse.move(900, 700);
    await t.pause(1200);
    await t.shot('edittext-done', { ring: '.pet-badge.is-ok', ringPad: 6 });

    /* The panel itself: how edits are made, find and replace, the list of edits. */
    await p.evaluate(() => PS.openPanel('edittext'));
    await t.pause(900);
    const how = p.locator('#ps-panel-body').getByText('How edits are made').first();
    await how.evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await t.pause(500);
    await t.shot('edittext-methods', { el: '#ps-panel', pad: 4, ring: how, ringPad: 6 });

    const find = p.locator('#ps-panel-body').getByText('Find and replace').first();
    await find.evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await t.pause(400);
    await p.locator('#pet-q').fill('Northwind');
    await p.locator('#pet-r').fill('Maple Street');
    await t.pause(500);
    await t.shot('edittext-find', { el: '#ps-panel', pad: 4, ring: find, ringPad: 6 });
  }
};
