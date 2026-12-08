/* Work offline: the offline page, and the places that keep the app on this device. */
'use strict';
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await p.goto(base + '/offline.html', { waitUntil: 'networkidle' });
    await t.pause(1200);
    await t.shot('offline-page', { ring: 'main :text("Try again")', ringPad: 5 });

    await p.goto(base + '/', { waitUntil: 'networkidle' });
    await t.pause(1000);
    await p.click('button[aria-label="Open menu"]');
    await t.pause(1400);
    await t.shot('offline-menu', { ring: ['.le-side-foot [data-le-install]', '.le-side-foot [data-le-storage]'], ringPad: 4 }).catch(() => {});
  }
};
