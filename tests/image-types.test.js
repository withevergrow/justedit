'use strict';
/* Pictures are judged by their bytes, not by the label a server or folder gives them.
   - LE.imageType names JPEG, PNG, GIF, WebP, AVIF, HEIC, HEIF, JPEG XL, BMP, TIFF, ICO and SVG from their first bytes.
   - A template opens with its own photos when the host sends .webp as application/octet-stream (Python 3.10's
     http.server does): before, every such photo was refused and swapped for a sample (a desert for the Santa card).
   - LE.load opens a mislabelled photo, and says plainly when the browser cannot decode HEIC. */

const sig = (s) => Array.from(s).map((ch) => ch.charCodeAt(0));
const ftyp = (major, compat, last) => [0, 0, 0, 0x18].concat(sig('ftyp'), sig(major), [0, 0, 0, 0], sig(compat || major), sig(last || 'mif1'));

module.exports = {
  'LE.imageType names every known picture format from its bytes': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/studio/', 'desktop');
    await page.waitForFunction(() => window.LE && typeof window.LE.imageType === 'function');
    const samples = {
      jpg: [0xFF, 0xD8, 0xFF, 0xE0, 0, 0x10],
      png: [0x89].concat(sig('PNG\r\n'), [0x1A, 0x0A]),
      gif: sig('GIF89a'),
      webp: sig('RIFF').concat([0x24, 0, 0, 0], sig('WEBPVP8 ')),
      avif: ftyp('avif'),
      heic: ftyp('heic'),
      heif: ftyp('mif1', 'miaf'),
      jxl: [0xFF, 0x0A, 0xFA, 0x7F],
      bmp: sig('BM').concat(new Array(30).fill(0)),
      tiff: sig('II').concat([42, 0, 8, 0, 0, 0]),
      ico: [0, 0, 1, 0, 1, 0, 16, 16],
      svg: sig('<?xml version="1.0"?>\n<!-- logo -->\n<svg xmlns="http://www.w3.org/2000/svg"/>'),
      none: sig('<!doctype html><html>'),
      mp4: ftyp('isom', 'mp41', 'avc1')
    };
    const got = await page.evaluate((s) => {
      const out = {};
      for (const k of Object.keys(s)) { const t = LE.imageType(new Uint8Array(s[k])); out[k] = t ? t.ext : null; }
      return out;
    }, samples);
    for (const k of Object.keys(samples)) {
      const want = k === 'none' || k === 'mp4' ? null : k;
      h.assert.equal(got[k], want, k + ' read as ' + got[k]);
    }
    /* The shipped files are what their names say. */
    const real = await page.evaluate(async () => {
      const urls = ['assets/photos/stock/scenes/sc-santa-desk.webp', 'assets/photos/collage/sky-01.jpg'];
      const out = [];
      for (const u of urls) { const b = await (await fetch('/' + u)).blob(); out.push((await LE.sniffImage(b) || {}).mime); }
      return out;
    });
    h.assert.equal(real.join(), 'image/webp,image/jpeg');
    h.assert.noErrors(page);
    await page.close();
  },

  'a template keeps its own photos when the host labels .webp as application/octet-stream': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/studio/', 'desktop');
    await page.route('**/assets/photos/**/*.webp', async (route) => {
      const res = await route.fetch();
      route.fulfill({ status: 200, body: await res.body(), headers: { 'content-type': 'application/octet-stream' } });
    });
    await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LE && window.LE.modules);
    await h.settle(page);
    await h.need(page, ['templates']);
    const r = await page.evaluate(async () => {
      const c = window.LEStudio;
      c.newDesign(1080, 1350, 'T');
      await LE.templates.apply('xmas-santa-chat');
      const d = c.scene._doc;
      const assets = (c.S.project && c.S.project.assets) || {};
      const pick = (id) => { const l = d.layers.find((x) => x.id === id); const m = l && assets[l.src]; return m ? { src: l.src, w: m.width, h: m.height } : null; };
      return { photo: pick('photo'), avatar: pick('avatar') };
    });
    const want = await page.evaluate(async () => {
      const bm = await createImageBitmap(await (await fetch('/assets/photos/stock/scenes/sc-santa-desk.webp')).blob());
      return { w: bm.width, h: bm.height };
    });
    h.assert(r.photo && r.avatar, 'photo and avatar layers have photos: ' + JSON.stringify(r));
    h.assert.equal(r.photo.w + 'x' + r.photo.h, want.w + 'x' + want.h, 'the desk photo, not a sample');
    h.assert(r.photo.src !== r.avatar.src, 'the avatar is its own photo (Santa portrait), not the same sample');
    h.assert(!(r.photo.w === 640 && r.photo.h === 427), 'not the 640x427 sample');
    await page.close();
  },

  'HEIC opens in Chromium through the on-demand decoder, asked once, licence noted, colours right': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/studio/', 'desktop');
    const reqs = [];
    page.on('request', (rq) => { if (/heic-decoder|le-heic/.test(rq.url())) reqs.push(rq.url().split('/').pop()); });
    await page.waitForFunction(() => window.LE && typeof window.LE.load === 'function');
    h.assert(!reqs.length, 'nothing HEIC is fetched before a HEIC photo is opened: ' + reqs.join());
    await page.evaluate(() => {
      window.__asked = [];
      const real = window.LE.downloads;
      window.LE.downloads = Object.assign({}, real, { request: (o) => { window.__asked.push(o); return Promise.resolve({ ok: true }); }, track: () => ({ progress() {}, done() {}, fail() {} }) });
      try { localStorage.removeItem('le-heic-licence-seen'); } catch (e) {}
    });
    const r = await page.evaluate(async () => {
      const blob = await (await fetch('/tests/fixtures/heic/quadrants.heic')).blob();
      const at = (cv, x, y) => Array.from(cv.getContext('2d').getImageData(x, y, 1, 1).data.slice(0, 3));
      const cv = await LE.load(new File([blob], 'IMG_0420.HEIC', { type: '' }));
      const again = await LE.load(new File([blob], 'IMG_0421.heic', { type: 'image/heic' }));
      return {
        w: cv.width, h: cv.height, tl: at(cv, 20, 20), tr: at(cv, 140, 20), bl: at(cv, 20, 100), br: at(cv, 140, 100),
        again: again.width, asked: window.__asked.map((a) => a.id + ':' + a.kind), notice: !!document.querySelector('.le-heic-licence'),
        cached: await LE.heic.isCached(), info: LE.heic.info()
      };
    });
    h.assert.equal(r.w + 'x' + r.h, '160x120');
    const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 24);
    h.assert(near(r.tl, [220, 30, 40]) && near(r.tr, [30, 170, 60]) && near(r.bl, [40, 70, 210]) && near(r.br, [245, 245, 245]), 'colours: ' + JSON.stringify(r));
    h.assert.equal(r.again, 160);
    h.assert.equal(r.asked.join(), 'photo.heic:feature', 'asked once before the first download');
    h.assert(r.notice, 'the licence line shows on first use');
    h.assert(r.cached, 'the decoder is kept in le-models-v1');
    h.assert.equal(r.info.licence, 'LGPL-3.0');
    h.assert.equal(reqs.filter((x) => x === 'libheif.wasm').length, 1, 'wasm fetched once: ' + reqs.join());
    await page.evaluate(() => LE.heic.remove());
    await page.close();
  },

  'a declined HEIC download leaves a clear message and fetches nothing': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/studio/', 'desktop');
    const reqs = [];
    page.on('request', (rq) => { if (/libheif\.wasm/.test(rq.url())) reqs.push(rq.url()); });
    await page.waitForFunction(() => window.LE && typeof window.LE.load === 'function');
    const msg = await page.evaluate(async () => {
      window.LE.downloads = Object.assign({}, window.LE.downloads, { request: () => Promise.resolve({ ok: false, why: 'declined' }) });
      const blob = await (await fetch('/tests/fixtures/heic/quadrants.heic')).blob();
      try { await LE.load(new File([blob], 'IMG_1.HEIC')); return 'opened'; } catch (e) { return String(e.message); }
    });
    h.assert(/HEIC/.test(msg) && /not downloaded/.test(msg), 'message: ' + msg);
    h.assert(!reqs.length, 'no decoder download after a no');
    await page.close();
  },

  'LE.load opens a mislabelled photo and names HEIC when the browser cannot decode it': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/studio/', 'desktop');
    await page.waitForFunction(() => window.LE && typeof window.LE.load === 'function');
    const r = await page.evaluate(async () => {
      window.LE.downloads = Object.assign({}, window.LE.downloads, { request: () => Promise.resolve({ ok: true }), track: () => ({ progress() {}, done() {}, fail() {} }) });
      const webp = await (await fetch('/assets/photos/stock/scenes/sc-santa-portrait.webp')).blob();
      const cv = await LE.load(new File([webp], 'photo.bin', { type: 'application/octet-stream' }));
      const heicBytes = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63, 0, 0, 0, 0, 0x6D, 0x69, 0x66, 0x31, 0x68, 0x65, 0x69, 0x63, 0, 0, 0, 0]);
      let heic = '';
      try { await LE.load(new File([heicBytes], 'IMG_0001.HEIC', { type: '' })); heic = 'opened'; } catch (e) { heic = String(e && e.message); }
      return { w: cv.width, h: cv.height, heic, nativeHeic: !!(LE.heic) };
    });
    h.assert(r.w > 100 && r.h > 100, 'mislabelled WebP opened: ' + r.w + 'x' + r.h);
    h.assert(/HEIC/.test(r.heic) && r.heic !== 'opened', 'a broken HEIC file gives a clear message: ' + r.heic);
    await page.close();
  }
};
