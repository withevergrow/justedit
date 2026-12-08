/* CV and resume builder pictures: the start, the design gallery, a step, the check, the page view. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  timeout: 60000,
  async run(p, base, t) {
    await L.start(p, base);
    await L.rail(p, t, 'tools', false).catch(() => {});
    await p.evaluate(() => PS.openPanel('resume'));
    await p.waitForSelector('[data-act="resume-new"]', { timeout: 60000 });
    await t.pause(1500);
    await L.noHint(p);
    console.log('  start:', (await p.locator('#ps-panel-body').innerText()).replace(/\n+/g, ' | ').slice(0, 900));
    await t.shot('resume-start', { ring: '[data-act="resume-new"]', ringPad: 5 });
    await p.click('[data-act="resume-new"]');
    await p.waitForSelector('.rsm-work:not([hidden]) .rsm-page svg', { timeout: 90000 });
    await t.pause(2500);
    await p.mouse.move(700, 790);
    await t.shot('resume-gallery');
    await p.click('.rsm-card[data-design="atelier-cv"]');
    await t.pause(1500);
    await t.shot('resume-design-picked');
    await p.click('[data-act="resume-next"]');
    await t.pause(800);
    await p.fill('[data-f="name"]', 'Asha Rao');
    await t.pause(1500);
    await t.shot('resume-about', { ring: '[data-f="name"]', ringPad: 5 });
    console.log('  dots:', await p.$$eval('.rsm-dots li', (l) => l.map((x) => x.textContent.trim()).join(' | ')));
    console.log('  tabs:', await p.$$eval('.rsm-tabs button', (l) => l.map((x) => x.textContent.trim()).join(' | ')).catch(() => ''));
    await p.evaluate(() => PS.resume.goStep(7));
    await p.waitForSelector('.rsm-ring', { timeout: 20000 });
    await t.pause(1200);
    await t.shot('resume-check');
    console.log('  finish:', (await p.locator('.rsm-work').innerText()).replace(/\n+/g, ' | ').slice(0, 1400));
  }
};
