/* Redact pictures: the Protect list, a drawn box, the look options, the confirmation and the verified result. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.start(p, base);
    await L.addDoc(p, 'tenancyRef', 'Tenancy reference.pdf');
    await p.evaluate(() => PS.openPanel('security'));
    await p.waitForSelector('.sec-pane .sec-entry');
    await p.mouse.move(700, 790);
    await t.pause(500);
    await t.shot('redact-entry', { ring: '[data-sec="redact"]', ringPad: 3 });

    await p.evaluate(() => PS.security.go('redact'));
    await p.waitForSelector('[data-sec-draw]');
    await p.evaluate(() => document.body.classList.add('ps-thumbs-off'));
    await p.evaluate(() => { PS.setZoom(1.2); PS.E.viewer.scrollLeft = 0; PS.E.viewer.scrollTop = 0; });
    await t.pause(900);
    await t.shot('redact-start', { ring: ['[data-sec-draw]', '[data-sec-find]'], ringPad: 4 });

    await p.click('[data-sec-draw]');
    await t.pause(500);
    const box = await p.$eval('.pv-page[data-uid]', (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    const sx = box.x + box.w * (98 / 595.28), sy = box.y + box.h * (316 / 841.89);
    await p.mouse.move(sx, sy);
    await p.mouse.down();
    await p.mouse.move(sx + box.w * (140 / 595.28), sy + box.h * (24 / 841.89), { steps: 8 });
    await p.mouse.up();
    await t.pause(700);
    await p.click('[data-sec-draw]');
    await p.mouse.move(700, 790);
    await t.pause(600);
    await t.shot('redact-box', { ring: '.sec-mark', ringPad: 5 });

    const opts = p.locator('#ps-panel-body').getByText('2. Choose how it looks');
    await opts.evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await t.pause(500);
    await t.shot('redact-options', { el: '#ps-panel', pad: 4 });

    const run = p.locator('[data-sec-run="redact"]');
    await run.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await t.pause(400);
    await run.click();
    await p.waitForSelector('#ps-dialog[open]');
    await t.pause(600);
    await t.shot('redact-confirm');
    await p.click('#ps-dialog button[type="submit"]');
    await p.waitForSelector('[data-verified]', { timeout: 90000 });
    await t.pause(800);
    await p.locator('#ps-panel-body').evaluate((e) => { e.scrollTop = 0; });
    await t.pause(400);
    await t.shot('redact-verified', { el: '#ps-panel', pad: 4, ring: '[data-verified]', ringPad: 3 });
    const dl = p.locator('[data-sec-download]');
    await dl.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await t.pause(400);
    await t.shot('redact-download', { el: '#ps-panel', pad: 4, ring: dl, ringPad: 4 });
  }
};
