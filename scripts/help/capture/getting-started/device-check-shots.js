/* Device check: the device summary, the verdict counts, and the lists with their notes. */
'use strict';
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await p.goto(base + '/device-check/', { waitUntil: 'networkidle' });
    await t.pause(2500);
    await t.shot('device-top');
    await p.evaluate(() => window.scrollTo(0, 520));
    await t.pause(900);
    await t.shot('device-summary');
    await p.getByText('Share to other apps').first().scrollIntoViewIfNeeded();
    await p.mouse.wheel(0, 100);
    await t.pause(900);
    await t.shot('device-limits');
  }
};
