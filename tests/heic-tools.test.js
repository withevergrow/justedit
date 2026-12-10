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

  'HEIC to JPG page: one photo saves as a JPG at its real size, read once (no JPEG in between)': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/heic-to-jpg/', 'desktop');
    await page.waitForFunction(() => window.IT && window.IT.loadPixels && window.LETool && window.LE && window.LE.downloads);
    await allowDownload(page);
    h.assert(/\.heic/.test(await page.getAttribute('input[type=file]', 'accept') || ''), 'the picker lists .heic');
    await page.evaluate(() => { const j = IT.heicToJpeg; window.__viaJpeg = 0; IT.heicToJpeg = (f) => { window.__viaJpeg++; return j(f); }; });
    await page.setInputFiles('input[type=file]', HEIC);
    await page.waitForFunction(() => !document.getElementById('dl-all').disabled, null, { timeout: 20000 });
    const r = await page.evaluate(() => ({ meta: document.querySelector('.tl-card-meta').textContent, badge: document.querySelector('.tl-save').textContent, via: window.__viaJpeg, dl: document.getElementById('dl-all').textContent }));
    h.assert(/160\s*×\s*120/.test(r.meta), 'real size: ' + r.meta);
    h.assert.equal(r.badge, 'JPG', 'the card says JPG');
    h.assert.equal(r.via, 0, 'the photo was not squeezed through a JPEG first');
    const d = await h.capture(page, () => page.click('#dl-all'));
    const i = h.imageInfo(d.buf);
    h.assert(i.type === 'jpeg' && i.w === 160 && i.h === 120 && /\.jpg$/.test(d.name), 'downloaded ' + JSON.stringify(i) + ' ' + d.name);
    h.assert(!/—/.test(await page.textContent('main')), 'no em dash on the page');
    await cleanUp(page);
    h.assert.noErrors(page);
    await page.close();
  },

  'HEIC to JPG page: five or more photos come as one ZIP, with two of the same name kept apart': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/heic-to-jpg/', 'desktop');
    await page.waitForFunction(() => window.IT && window.IT.loadPixels && window.LETool && window.LE && window.LE.downloads);
    await allowDownload(page);
    const buf = fs.readFileSync(HEIC);
    const names = ['IMG_1.HEIC', 'IMG_2.HEIC', 'IMG_3.HEIC', 'IMG_4.HEIC', 'photo é.heic', 'IMG_1.heic'];
    await page.setInputFiles('input[type=file]', names.map((name) => ({ name, mimeType: 'image/heic', buffer: buf })));
    await page.waitForFunction(() => /Download 6 files \(ZIP\)/.test(document.getElementById('dl-all').textContent) && !document.getElementById('dl-all').disabled, null, { timeout: 30000 });
    const d = await h.capture(page, () => page.click('#dl-all'));
    h.assert(/\.zip$/.test(d.name), 'a zip: ' + d.name);
    const got = await page.evaluate(async (arr) => {
      const u = new Uint8Array(arr), dv = new DataView(u.buffer), out = [];
      for (let o = 0; dv.getUint32(o, true) === 0x04034b50;) {
        const len = dv.getUint32(o + 18, true), nl = dv.getUint16(o + 26, true);
        out.push({ name: new TextDecoder().decode(u.slice(o + 30, o + 30 + nl)), utf8: !!(dv.getUint16(o + 6, true) & 0x800), jpg: u[o + 30 + nl] === 0xFF && u[o + 31 + nl] === 0xD8 });
        o += 30 + nl + len;
      }
      return out;
    }, Array.from(d.buf));
    h.assert.equal(got.map((x) => x.name).sort().join(), ['IMG_1 (2).jpg', 'IMG_1.jpg', 'IMG_2.jpg', 'IMG_3.jpg', 'IMG_4.jpg', 'photo é.jpg'].sort().join(), 'every photo is in it under its own name');
    h.assert(got.every((x) => x.jpg && x.utf8), 'each one is a JPEG and the names are marked UTF-8');
    await cleanUp(page);
    h.assert.noErrors(page);
    await page.close();
  },

  'iPhone colours: a Display P3 photo is converted, so its red is not dulled': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/heic-to-jpg/', 'desktop');
    await page.waitForFunction(() => window.IT && window.IT.heicCanvas && window.LE && window.LE.downloads);
    await allowDownload(page);
    const r = await page.evaluate(async (b) => {
      const px = async (bytes) => { const cv = await IT.heicCanvas(new File([bytes], 'IMG_5.HEIC')); const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]); return s / (d.length / 4); };
      const plain = new Uint8Array(b), p3 = new Uint8Array(b);
      let at = -1;
      for (let i = 0; i < p3.length - 10; i++) if (String.fromCharCode(...p3.slice(i, i + 8)) === 'colrnclx') at = i;
      if (at >= 0) { p3[at + 8] = 0; p3[at + 9] = 12; }
      const icc = new Uint8Array(64); icc.set([0, 0, 0, 60], 0); icc.set(Array.from('colrprof').map((c) => c.charCodeAt(0)), 4);
      Array.from('Display P3').forEach((c, i) => { icc[20 + i * 2 + 1] = c.charCodeAt(0); });
      const a = await px(plain), q = at >= 0 ? await px(p3) : null;
      return { at, plain: a, p3: q, icc: LE.heic._isP3(icc.buffer), none: LE.heic._isP3(new Uint8Array(64).buffer) };
    }, bytes());
    h.assert.equal(r.icc, true, 'an ICC profile named Display P3 is recognised');
    h.assert.equal(r.none, false, 'a file without a colour box is left alone');
    if (r.at >= 0) h.assert(r.p3 !== r.plain, 'a photo tagged Display P3 is converted: ' + r.plain.toFixed(1) + ' to ' + r.p3.toFixed(1));
    await cleanUp(page);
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
