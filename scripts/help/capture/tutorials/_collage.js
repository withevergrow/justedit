/* Shared steps for the collage pictures and clips: open the builder, add four sample photos through the real
   "This device" button, make the collage. */
'use strict';

const PHOTOS = ['people-07', 'travel-07', 'garden-05', 'garden-02'];

async function openBuilder(p, t) {
  await t.studio('/studio/?tool=collage');
  await p.waitForFunction(() => !document.querySelector('#sx-panel-body .le-load-wait') && document.querySelector('.sx-cl-sources'), null, { timeout: 20000 });
  await t.pause(900);
}
/* The "This device" button opens the file chooser; pick the sample photos in it. */
async function pickPhotos(p, t, names, opts) {
  const btn = p.locator('.sx-cl-sources button', { hasText: 'This device' });
  if (opts && opts.move) await t.to(btn, 18);
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), btn.click()]);
  await fc.setFiles((names || PHOTOS).map((n) => t.sample.file('assets/photos/collage/' + n + '.jpg')));
  const n = (names || PHOTOS).length;
  await p.waitForFunction((k) => document.querySelectorAll('.sx-cl-ptile[aria-pressed="true"]').length >= k, n, { timeout: 20000 });
  await t.pause(700);
}
async function make(p, t, opts) {
  const go = p.locator('.sx-cl-go');
  if (opts && opts.move) await t.tap(go, 18); else await go.click();
  await p.waitForSelector('.sx-cl-layouts', { timeout: 20000 });
  await t.pause(1800);
  await p.evaluate(() => document.querySelectorAll('.sx-toast').forEach((e) => e.remove()));
}
async function built(p, t, names) {
  await openBuilder(p, t);
  await pickPhotos(p, t, names);
  await make(p, t);
}
/* Scrolls a panel section into view so a picture can show it. */
async function reveal(p, sel, align) {
  await p.evaluate(([s, a]) => {
    const el = document.querySelector(s); const body = document.getElementById('sx-panel-body');
    if (!el || !body) return;
    const r = el.getBoundingClientRect(), b = body.getBoundingClientRect();
    body.scrollTop += r.top - b.top - (a == null ? 60 : a);
  }, [sel, align]);
  await p.waitForTimeout(400);
}
module.exports = { PHOTOS, openBuilder, pickPhotos, make, built, reveal };
