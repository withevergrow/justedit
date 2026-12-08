/* Photo privacy check page: a photo that reveals where it was taken is added, its hidden details are listed, a clean copy is downloaded. */
'use strict';
module.exports = {
  kind: 'clip',
  posterAt: 0.6,
  async run(p, base, t) {
    await p.goto(base + '/photo-privacy/', { waitUntil: 'networkidle' });
    await p.waitForFunction(() => window.LEPhotoPrivacy);
    await t.pause(1000);
    await p.evaluate(() => { const e = document.querySelector('#tool'); window.scrollTo({ top: e.getBoundingClientRect().top + scrollY - 84 }); });
    await t.pause(900);
    await p.mouse.move(900, 700);
    t.mark('start');
    await t.pause(600);
    await t.addFiles([t.sample.file('tests/fixtures/privacy/full.jpg')]);
    await t.pause(2200);
    await p.mouse.move(800, 600, { steps: 12 });
    await t.pause(1500);
    p.on('download', () => {});
    await t.tap(p.locator('#pp-go'), 18);
    await t.pause(2000);
    t.mark('end');
  }
};
