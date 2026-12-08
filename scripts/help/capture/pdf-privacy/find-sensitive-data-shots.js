/* Find sensitive data pictures: the find box, a search with a name added, the list of finds, and the boxes added to the page. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.start(p, base);
    await L.addDoc(p, 'customerSheet', 'Customer sheet.pdf');
    await p.evaluate(() => PS.openPanel('security'));
    await p.waitForSelector('.sec-pane .sec-entry');
    await p.evaluate(() => PS.security.go('redact'));
    await p.waitForSelector('[data-sec-find]');
    await p.evaluate(() => document.body.classList.add('ps-thumbs-off'));
    await p.evaluate(() => { PS.setZoom(1.1); PS.E.viewer.scrollLeft = 0; PS.E.viewer.scrollTop = 0; });
    await p.mouse.move(700, 790);
    await t.pause(700);
    await t.shot('find-button', { ring: '[data-sec-find]', ringPad: 4 });

    await p.click('[data-sec-find]');
    await p.waitForSelector('#sec-terms');
    await t.pause(500);
    await p.locator('.sec-findbox').evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await t.pause(500);
    await t.shot('find-box', { el: '#ps-panel', pad: 4, ring: '.sec-findbox', ringPad: 2 });

    await p.fill('#sec-terms', 'Priya Nair, Tom Becker');
    await p.click('[data-sec-search]');
    await p.waitForSelector('.sec-hits input', { timeout: 30000 });
    await t.pause(1200);
    await p.mouse.move(700, 790);
    await p.locator('.sec-findbox').evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await t.pause(500);
    console.log('  hits:', (await p.locator('.sec-hits').innerText()).replace(/\n+/g, ' | ').slice(0, 900));
    await t.shot('find-results', { el: '#ps-panel', pad: 4, ring: '.sec-hits', ringPad: 3 });

    await p.locator('[data-sec-add]').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await t.pause(500);
    await t.shot('find-preview', { ring: '[data-sec-add]', ringPad: 4 });
    await p.click('[data-sec-add]');
    await p.waitForFunction(() => Object.keys(PS.security.marks).length >= 1);
    await p.mouse.move(700, 790);
    await t.pause(900);
    await t.shot('find-added');
  }
};
