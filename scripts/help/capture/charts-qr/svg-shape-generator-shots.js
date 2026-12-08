/* Shape generator: the landing page, and Apps, Shape generator in the Design Studio. */
'use strict';
const L = require('./_lib.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await p.goto(base + '/svg-shape-generator/', { waitUntil: 'networkidle' });
    await t.pause(2500);
    await t.shot('shapegen-landing', { ring: ['a:has-text("Open the shape studio")', 'a:has-text("See poster ideas")'], ringPad: 4 });
    await p.evaluate(() => { const h = [...document.querySelectorAll('h2')].find((e) => /What can I make/.test(e.textContent)); window.scrollTo(0, window.scrollY + h.getBoundingClientRect().top - 120); });
    await t.pause(1500);
    await t.shot('shapegen-posters');
    await p.evaluate(() => { const h = [...document.querySelectorAll('h2')].find((e) => /Which shape styles/.test(e.textContent)); window.scrollTo(0, window.scrollY + h.getBoundingClientRect().top - 120); });
    await t.pause(1500);
    await t.shot('shapegen-styles');

    await L.blank(p, t, '1080x1350');
    await p.evaluate(() => window.LEStudio.openPanel('apps'));
    await p.waitForSelector('.sxm-app');
    await t.pause(1000);
    await L.reveal(p, '.sxm-app:has-text("Shape generator")', 200);
    await t.shot('shapegen-apps', { ring: ['.sx-rail-btn:has-text("Apps")', '.sxm-app:has-text("Shape generator")'] });
    await p.locator('.sxm-app', { hasText: 'Shape generator' }).first().click();
    await p.waitForSelector('.sx-modal #ss-fam-open', { state: 'visible' });
    await t.pause(1800);
    await p.locator('.sx-modal .sx-lab-tile', { hasText: 'Pinwheel' }).first().click();
    await t.pause(1500);
    await t.shot('shapegen-dialog', { ring: ['.sx-modal #ss-studio >> nth=0', '.sx-modal #ss-dl'], ringPad: 3 });
    await p.locator('.sx-modal #ss-studio').last().click();
    await p.waitForFunction(() => !document.querySelector('.sx-modal.is-on'), null, { timeout: 15000 }).catch(() => {});
    await t.pause(1500);
    await p.evaluate(() => { window.LEStudio.cmd('fit'); document.querySelectorAll('.sx-toast').forEach((e) => e.remove()); });
    await t.pause(1000);
    await t.shot('shapegen-result');
  }
};
