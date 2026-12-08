/* Carousel maker pictures. */
'use strict';
const K = require('./_carousel.js');
const S = require('./_studio.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await K.portraitPhoto(p, t);
    await t.tap(p.locator('button:visible:has-text("Download")').first(), 6);
    await t.pause(700);
    await t.tap(p.locator('#sx-panel-body :is(button,[role=tab]):visible:has-text("Slides")').first(), 6);
    await t.pause(1000);
    await t.shot('carousel-open', { ring: [p.getByRole('button', { name: 'Make slides' }), '#sx-panel-body .sxe-stepper'] });
    await t.shot('carousel-new', { ring: p.getByRole('button', { name: /New caro/ }) });

    await p.getByRole('button', { name: 'Make slides' }).click();
    await t.pause(2200);
    await p.evaluate(() => {
      const c = window.LEStudio;
      c.addText({ text: 'A day by the sea', size: 150 });
      const l = c.scene.layers().slice(-1)[0];
      c.scene.update(l.id, { x: 700, y: 560, w: 1700, color: '#ffffff', rotation: 0 });
      c.scene.select([]);
      document.querySelectorAll('.sx-toast').forEach((e) => e.remove());
    });
    await t.pause(1500);
    await p.mouse.move(1180, 120);
    await t.shot('carousel-guides', { ring: '.sxe-strip', ringPad: 6 });
    await t.shot('carousel-panel', { ring: '#sx-panel-body .sxe-slides', ringPad: 4 });

    await p.locator('#sx-panel-body .sxe-row', { hasText: 'Swipe preview' }).click();
    await p.waitForSelector('.sxe-swipe-slide img');
    await t.pause(1200);
    await p.getByText('Show seams side by side').click();
    await t.pause(1200);
    await t.shot('carousel-swipe');
    await p.evaluate(() => window.LEStudio.closeModal());
    await t.pause(600);
    await S.reveal(p, '#sx-panel-body button:has-text("Download 3 slides")', 250);
    await t.shot('carousel-download', { ring: ['#sx-panel-body button:has-text("Download 3 slides")', '#sx-panel-body .sxe-row:has-text("Back to a single page")'] });
  }
};
