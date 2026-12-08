/* Stamps and comment summary pictures. */
'use strict';
const L = require('./_lib');

const body = (p, y) => p.evaluate((v) => { document.querySelector('.po-body').scrollTop = v === 'end' ? 99999 : v; }, y);

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.start(p, base);
    await L.choose(p, t, L.fx('bundle-invoice.pdf'));
    await L.noHint(p);
    const entry = await L.fromTools(p, t, 'Stamps and comment summary', false);
    await t.shot('stamps-entry', { ring: entry, ringPad: 4 });
    await entry.click();
    await p.waitForSelector('.po-work:not([hidden])');
    await t.pause(1000);
    await p.click('.po-stamp[data-p="approved"]');
    await t.pause(500);
    await t.shot('stamps-choose', { ring: '.po-stamp[data-p="approved"]', ringPad: 4 });
    await p.fill('.po-work input[placeholder^="Your name"]', 'Asha Rao');
    await t.pause(700);
    await t.shot('stamps-name', { ring: ['.po-work input[placeholder^="Your name"]'], ringPad: 4 });
    await p.locator('.po-stamp', { hasText: 'Your own' }).click();
    await t.pause(600);
    await t.shot('stamps-own');
    await p.click('.po-stamp[data-p="paid"]');
    await body(p, 'end');
    await t.pause(500);
    await t.shot('stamps-every-options', { ring: '[data-po="stamp-every"]', ringPad: 5 });
    await body(p, 0);
    await t.pause(300);
    await p.click('.po-go');
    await t.pause(900);
    const box = await p.locator('.pv-page').first().boundingBox();
    await p.mouse.click(box.x + box.width * 0.55, box.y + box.height * 0.45);
    await t.pause(1200);
    await t.shot('stamps-placed');
    await L.start(p, base);
    await L.choose(p, t, L.fx('bundle-invoice.pdf'));
    await L.noHint(p);
    await L.fromTools(p, t, 'Stamps and comment summary');
    await p.click('.po-stamp[data-p="paid"]');
    await body(p, 'end');
    await p.click('[data-po="stamp-every"]');
    await t.pause(1800);
    await t.shot('stamps-every');

    await L.start(p, base);
    await L.choose(p, t, L.fx('commented.pdf'));
    await L.noHint(p);
    await L.fromTools(p, t, 'Stamps and comment summary');
    await body(p, 'end');
    await t.pause(600);
    await t.shot('stamps-summary', { ring: ['.po-comments', '.po-comments + .po-row-acts'], ringPad: 4 });
  }
};
