/* Carousel maker: Download, Slides, Make slides; the photo runs across the slides, check the swipe preview, download. */
'use strict';
const K = require('./_carousel.js');

module.exports = {
  kind: 'clip',
  posterAt: 0.5,
  async run(p, base, t) {
    await K.portraitPhoto(p, t);
    p.on('download', (d) => d.cancel().catch(() => {}));
    await p.mouse.move(1215, 430);
    await t.pause(1200);
    t.mark('start');
    await t.pause(900);
    await t.tap(p.locator('button:visible:has-text("Download")').first(), 16);
    await t.pause(700);
    await t.tap(p.locator('#sx-panel-body :is(button,[role=tab]):visible:has-text("Slides")').first(), 12);
    await t.pause(900);
    await t.tap(p.getByRole('button', { name: 'Make slides' }), 14);
    await t.pause(2200);
    await p.evaluate(() => document.querySelectorAll('.sx-toast').forEach((e) => e.remove()));
    await t.tap(p.locator('.sxe-strip [data-slide="1"]'), 14);
    await t.pause(1400);
    await t.tap(p.locator('.sxe-strip [data-slide="2"]'), 14);
    await t.pause(1400);
    await t.tap(p.locator('#sx-panel-body .sxe-row', { hasText: 'Swipe preview' }), 16);
    await p.waitForSelector('.sxe-swipe-slide img');
    await t.pause(1600);
    const dots = p.locator('.sxe-swipe [role=tab], .sxe-swipe-dots button, .sxe-swipe-dots span');
    await p.evaluate(() => { const s = document.querySelector('.sxe-swipe-slide'); const sc = s && s.parentElement; if (sc) sc.scrollTo({ left: sc.scrollWidth, behavior: 'smooth' }); });
    await t.pause(1800);
    await p.evaluate(() => window.LEStudio.closeModal());
    await t.pause(700);
    await t.tap(p.locator('#sx-panel-body button:has-text("Download 3 slides")'), 16);
    await t.pause(1600);
    await p.mouse.move(1215, 430, { steps: 10 });
    await t.pause(400);
    t.mark('end');
  }
};
