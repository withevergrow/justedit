'use strict';
/* iPhone photos (HEIC) on the small tool pages, in Chromium (which cannot decode HEIC itself):
   - IT.dropzone pickers list .heic, and a HEIC photo arrives at the tool as a JPEG (app.js IT.heicReady);
   - IT.loadImage opens HEIC (the image cropper, colour picker, etc. use it);
   - Convert to PDF turns a HEIC photo into a PDF;
   - a "no" to the HEIC download leaves a plain message and fetches nothing.
   The decoder download question is answered yes by a stub; tests/image-types.test.js covers the question itself. */
const path = require('path');
const fs = require('fs');
const HEIC = path.join(__dirname, 'fixtures', 'heic', 'quadrants.heic');
const bytes = () => Array.from(fs.readFileSync(HEIC));

async function allowDownload(page) {
  await page.evaluate(() => {
    const ok = () => Promise.resolve({ ok: true });
    const D = window.LE && window.LE.downloads;
    if (D) { D.request = ok; D.track = () => ({ progress() {}, done() {}, fail() {} }); }
    else { window.LE = window.LE || {}; window.LE.downloads = { request: ok, track: () => ({ progress() {}, done() {}, fail() {} }) }; }
  });
}
async function cleanUp(page) { await page.evaluate(() => window.LE && window.LE.heic && window.LE.heic.remove()); }

module.exports = {
  'Image resizer: the picker lists .heic and a HEIC photo opens at its real size': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/image-resizer/', 'desktop');
    await page.waitForFunction(() => window.IT && window.IT.heicReady && window.LE && window.LE.downloads);
    await allowDownload(page);
    const accept = await page.getAttribute('input[type=file]', 'accept');
    h.assert(/\.heic/.test(accept || ''), 'accept lists .heic: ' + accept);
    await page.setInputFiles('input[type=file]', HEIC);
    await page.waitForFunction(() => document.querySelector('#w') && +document.querySelector('#w').value === 160, null, { timeout: 15000 });
    const r = await page.evaluate(() => ({ w: +document.querySelector('#w').value, h: +document.querySelector('#h').value, bad: document.querySelectorAll('.is-bad,[data-bad]').length }));
    h.assert.equal(r.w + 'x' + r.h, '160x120', 'the HEIC photo was read');
    h.assert.equal(r.bad, 0, 'not marked unreadable');
    await cleanUp(page);
    h.assert.noErrors(page);
    await page.close();
  },

  'JPG to PDF takes a HEIC photo, named .jpg, and IT.loadImage reads HEIC directly': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/jpg-to-pdf/', 'desktop');
    await page.waitForFunction(() => window.IT && window.IT.heicReady && window.LE && window.LE.downloads);
    await allowDownload(page);
    await page.setInputFiles('input[type=file]', HEIC);
    await page.waitForFunction(() => document.querySelectorAll('#grid [data-id]').length === 1, null, { timeout: 15000 });
    const r = await page.evaluate(async () => {
      const direct = await IT.loadImage(new File([await (await fetch('/tests/fixtures/heic/quadrants.heic')).blob()], 'IMG_7.HEIC'));
      const ready = await IT.heicReady([new File([await (await fetch('/tests/fixtures/heic/quadrants.heic')).blob()], 'IMG_8.HEIC')]);
      return { out: document.querySelector('#outName').value, tiles: document.querySelectorAll('#grid [data-id]').length, dw: direct.naturalWidth, name: ready[0].name, type: ready[0].type };
    });
    h.assert.equal(r.tiles, 1, 'the HEIC photo is in the list');
    h.assert.equal(r.out, 'quadrants', 'named after the photo');
    h.assert.equal(r.name + ' ' + r.type, 'IMG_8.jpg image/jpeg', 'a picked HEIC arrives as a JPEG named like the original');
    h.assert.equal(r.dw, 160, 'IT.loadImage opens HEIC');
    await cleanUp(page);
    await page.close();
  },

  'Convert to PDF makes a PDF from a HEIC photo': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/convert-to-pdf/', 'desktop');
    await page.waitForFunction(() => window.IT && window.LE && window.LE.lazy && window.LE.downloads);
    await allowDownload(page);
    const r = await page.evaluate(async (b) => {
      await LE.lazy((document.documentElement.getAttribute('data-root') || '../') + 'assets/js/le-convert.js');
      const file = new File([new Uint8Array(b)], 'IMG_0042.HEIC', { type: '' });
      const out = await LE.convert.toPDF(file, { pageSize: 'image' });
      const u8 = out && (out.bytes || out);
      const arr = u8 instanceof Uint8Array ? u8 : new Uint8Array(u8.buffer || u8);
      return { head: String.fromCharCode.apply(null, arr.slice(0, 5)), size: arr.length };
    }, bytes());
    h.assert.equal(r.head, '%PDF-', 'a PDF came out');
    h.assert(r.size > 1000, 'with the photo in it: ' + r.size + ' bytes');
    await cleanUp(page);
    await page.close();
  },

  'Image converter: a HEIC photo is listed as HEIC, converts to a JPG at its real size and downloads': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/image-converter/', 'desktop');
    await page.waitForFunction(() => window.IT && window.IT.heicReady && window.LE && window.LE.downloads);
    await allowDownload(page);
    h.assert(/\.heic/.test(await page.getAttribute('input[type=file]', 'accept') || ''), 'the picker lists .heic');
    await page.setInputFiles('input[type=file]', HEIC);
    await page.waitForFunction(() => !document.getElementById('dl-all').disabled, null, { timeout: 20000 });
    const r = await page.evaluate(() => ({ badge: document.querySelector('.cv-badge').textContent, meta: document.querySelector('.tl-card-meta').textContent, bad: document.querySelectorAll('.is-error').length }));
    h.assert(/HEIC/i.test(r.badge) && /JPG/i.test(r.badge), 'the card says HEIC to JPG: ' + r.badge);
    h.assert(/160\s*×\s*120/.test(r.meta), 'real size shown: ' + r.meta);
    h.assert.equal(r.bad, 0, 'not marked unreadable');
    const d = await h.capture(page, () => page.click('#dl-all'));
    const i = h.imageInfo(d.buf);
    h.assert(i.type === 'jpeg' && i.w === 160 && i.h === 120, 'downloaded ' + JSON.stringify(i) + ' ' + d.name);
    await cleanUp(page);
    h.assert.noErrors(page);
    await page.close();
  },

  'Image converter: a "no" to the HEIC download marks the card with a plain reason': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/image-converter/', 'desktop');
    await page.waitForFunction(() => window.IT && window.IT.heicReady && window.LE && window.LE.downloads);
    await page.evaluate(() => { LE.downloads.request = () => Promise.resolve({ ok: false }); });
    await page.setInputFiles('input[type=file]', HEIC);
    await page.waitForSelector('.tl-card.is-error', { timeout: 15000 });
    const meta = await page.textContent('.tl-card-meta');
    h.assert(/HEIC/.test(meta) && /not downloaded/.test(meta), 'reason: ' + meta);
    await page.close();
  },

  'a "no" to the HEIC download says so plainly and fetches nothing': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/image-cropper/', 'desktop');
    const reqs = [];
    page.on('request', (rq) => { if (/libheif\.wasm/.test(rq.url())) reqs.push(rq.url()); });
    await page.waitForFunction(() => window.IT && window.IT.loadImage && window.LE && window.LE.downloads);
    const msg = await page.evaluate(async () => {
      LE.downloads.request = () => Promise.resolve({ ok: false });
      try { await IT.loadImage(new File([await (await fetch('/tests/fixtures/heic/quadrants.heic')).blob()], 'IMG_1.HEIC')); return 'opened'; }
      catch (e) { return String(e && e.message); }
    });
    h.assert(/HEIC/.test(msg) && /not downloaded/.test(msg), 'message: ' + msg);
    h.assert(!reqs.length, 'no decoder download after a no');
    await page.close();
  }
};
