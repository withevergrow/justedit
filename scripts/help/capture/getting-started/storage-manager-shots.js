/* Storage manager: the list of what is stored, Free up space, the limits, keeping work safe, and the offline downloads sheet. */
'use strict';

/* Puts a few invented designs and caches on this (throwaway) browser so the lists have something to show. */
async function seed(p) {
  await p.addScriptTag({ url: '/assets/js/le-engine.js' });
  await p.addScriptTag({ url: '/assets/js/le-project.js' });
  await p.evaluate(async () => {
    const P = window.LE.project;
    const png = (w, h, color) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 600; i++) { x.fillStyle = 'hsl(' + (i * 37 % 360) + ',60%,50%)'; x.fillRect((i * 53) % w, (i * 97) % h, 14, 14); }
      return new Promise((r) => c.toBlob(r, 'image/png'));
    };
    const used = await P.putAsset({ blob: await png(900, 700, '#c63'), name: 'bakery.png', width: 900, height: 700 });
    for (const name of ['Summer sale poster', 'Maple Street Bakery menu', 'Open day invitation']) {
      const doc = P.create({ name, width: 1080, height: 1080 });
      doc.assets[used.id] = used;
      doc.pages[0].layers.push({ id: 'l1', type: 'image', src: used.id, x: 0, y: 0, w: 900, h: 700 });
      await P.save(doc, { created: true });
      for (let i = 0; i < 3; i++) await P.snapshot(doc.id, '');
    }
    const put = async (cache, url, bytes) => {
      const c = await caches.open(cache);
      await c.put(location.origin + url, new Response(new Uint8Array(bytes), { headers: { 'content-type': 'application/octet-stream', 'x-le-bytes': String(bytes), 'x-le-at': String(Date.now()) } }));
    };
    await put('le-fonts-v1', '/assets/fonts/library/inter/inter-400-latin.woff2', 240000);
    await put('le-assets-v1', '/assets/data/withicons/clay.json', 2e6);
    await put('le-photos-v1', '/assets/photos/collage/p01.jpg', 900000);
  });
}

const R = require('./_ring.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await p.goto(base + '/storage-manager/', { waitUntil: 'networkidle' });
    await t.pause(800);
    await seed(p);
    await p.goto(base + '/storage-manager/?storage=1', { waitUntil: 'networkidle' });
    await p.waitForSelector('dialog.lp-storage .lp-cats, dialog.lp-storage');
    await t.pause(2000);
    const dlg = 'dialog.lp-storage';
    await R.ringIn(p, dlg, dlg + ' button:has-text("Free up space")', 4);
    await t.shot('storage-open');
    await R.unringIn(p);
    /* Scroll to the limits and the "keep my work safe" part. */
    await p.locator(dlg + ' :text("Space for downloads")').first().scrollIntoViewIfNeeded();
    await t.pause(700);
    await t.shot('storage-limits');
    await p.locator(dlg + ' :text("Back up everything")').first().scrollIntoViewIfNeeded();
    await t.pause(700);
    await R.ringIn(p, dlg, [dlg + ' button:has-text("Protect my work")', dlg + ' button:has-text("Back up everything")'], 4);
    await t.shot('storage-safe');
    await R.unringIn(p);
    await p.keyboard.press('Escape');
    await t.pause(500);
    /* The offline downloads sheet. */
    await p.goto(base + '/storage-manager/?downloads=1', { waitUntil: 'networkidle' });
    await t.pause(2200);
    await t.shot('storage-downloads');
  }
};
