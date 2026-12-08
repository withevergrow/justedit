/* Mockup studio pictures (docs/MOCKUPS.md), drawn with headless Chromium:

     node scripts/gen-media/mockup-art.js samples    the four sample designs (scenes/mockup-samples.html)
                                                     -> assets/photos/mockups/samples/{wide,tall,poster,card}.webp
     node scripts/gen-media/mockup-art.js thumbs     every scene with the samples on it, drawn by the real engine
                                                     -> assets/photos/mockups/<id>-t.webp
     node scripts/gen-media/mockup-art.js landing    the landing page's hero pictures -> assets/photos/mockups/landing/
     node scripts/gen-media/mockup-art.js            all three

   Run `samples` once (or after changing the sample page) and `thumbs` after scenes change. */
'use strict';
const fs = require('fs');
const path = require('path');
const h = require('../../tests/lib/harness');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'assets/photos/mockups');
const what = process.argv[2] || 'all';

const SAMPLES = [['wide', 1.5], ['tall', 3], ['poster', 1.5], ['card', 1.6]];
const CARDS = [['mockup-generator', 'oak-duo'], ['mockup-generator-studio', 'ember-ledge']];
const LANDING = [['hero-a', 'ember-duet', 1400], ['hero-b', 'hand-cafe', 560], ['hero-c', 'pastel-poster', 560]];

async function webp(page, pngBuf, quality) {
  const b64 = await page.evaluate(async ([data, q]) => {
    const im = new Image();
    im.src = 'data:image/png;base64,' + data;
    await im.decode();
    const c = document.createElement('canvas');
    c.width = im.naturalWidth; c.height = im.naturalHeight;
    c.getContext('2d').drawImage(im, 0, 0);
    const blob = await new Promise((res) => c.toBlob(res, 'image/webp', q));
    const buf = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode.apply(null, buf.subarray(i, i + 8192));
    return btoa(s);
  }, [pngBuf.toString('base64'), quality]);
  return Buffer.from(b64, 'base64');
}

(async () => {
  const { server, base } = await h.serve();
  const browser = await h.chromium.launch();
  try {
    if (what === 'samples' || what === 'all') {
      fs.mkdirSync(path.join(OUT, 'samples'), { recursive: true });
      for (const [id, dpr] of SAMPLES) {
        const ctx = await browser.newContext({ viewport: { width: 1700, height: 1500 }, deviceScaleFactor: dpr });
        const page = await ctx.newPage();
        await page.goto(base + '/scripts/gen-media/scenes/mockup-samples.html');
        await page.evaluate(() => document.fonts.ready);
        const png = await page.locator('#' + id).screenshot({ type: 'png' });
        const buf = await webp(page, png, 0.9);
        fs.writeFileSync(path.join(OUT, 'samples', id + '.webp'), buf);
        console.log('sample', id, Math.round(buf.length / 1024) + ' KB');
        await ctx.close();
      }
    }
    if (what === 'thumbs' || what === 'landing' || what === 'all') {
      const page = await h.open(browser, base, '/mockup-generator/studio/', 'desktop');
      await page.waitForFunction(() => window.LEMockupLab && document.getElementById('mu').getAttribute('data-state') === 'ready', null, { timeout: 30000 });
      const ids = await page.evaluate(() => LE.mockup.manifest().then((m) => m.scenes.map((s) => s.id)));
      /* one scene with the sample designs on it, `width` px wide, as WebP */
      const draw = async (id, width, quality, cropH) => {
        const b64 = await page.evaluate(async ([sid, tw, q, ch]) => {
          const M = LE.mockup, m = await M.manifest(), scene = m.scenes.find((s) => s.id === sid), L = await M.load(scene);
          const root = document.documentElement.getAttribute('data-root') || '';
          const fills = {};
          for (const su of scene.surfaces) {
            const im = new Image();
            im.src = root + 'assets/photos/mockups/samples/' + M.sampleFor(scene, su) + '.webp';
            await im.decode();
            fills[su.id] = { image: im, fit: 'cover', y: su.kind === 'screen' ? -1 : 0 };
          }
          let c = M.render(L, fills, { scale: (tw || (scene.w >= scene.h ? 560 : 400)) / scene.w });
          if (ch && ch < c.height) { const k = document.createElement('canvas'); k.width = c.width; k.height = ch; k.getContext('2d').drawImage(c, 0, -Math.round((c.height - ch) / 2)); c = k; }
          const blob = await new Promise((res) => c.toBlob(res, 'image/webp', q));
          const buf = new Uint8Array(await blob.arrayBuffer());
          let s = '';
          for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode.apply(null, buf.subarray(i, i + 8192));
          return btoa(s);
        }, [id, width, quality, cropH || 0]);
        return Buffer.from(b64, 'base64');
      };
      if (what !== 'landing') {
        let bytes = 0;
        for (const id of ids) {
          const buf = await draw(id, 0, 0.8);
          fs.writeFileSync(path.join(OUT, id + '-t.webp'), buf);
          bytes += buf.length;
        }
        console.log('thumbs', ids.length, Math.round(bytes / 1024) + ' KB');
      }
      if (what !== 'thumbs') {
        /* the landing page's hero: [file, scene, width] (mockup-landing.py names the same files) */
        fs.mkdirSync(path.join(OUT, 'landing'), { recursive: true });
        for (const [name, id, w] of LANDING) {
          if (!ids.includes(id)) { console.warn('landing: no scene ' + id); continue; }
          const buf = await draw(id, w, 0.84);
          fs.writeFileSync(path.join(OUT, 'landing', name + '.webp'), buf);
          console.log('landing', name, id, Math.round(buf.length / 1024) + ' KB');
        }
      }
      if (what !== 'thumbs') {
        /* the pages' cards in the Apps menu and the search (960 x 600, as scripts/gen-media/card-pics.js makes for other pages) */
        for (const [slug, id] of CARDS) {
          if (!ids.includes(id)) continue;
          const buf = await draw(id, 960, 0.8, 600);
          fs.writeFileSync(path.join(ROOT, 'assets/photos/pages/card', slug + '.webp'), buf);
          console.log('card', slug, id, Math.round(buf.length / 1024) + ' KB');
        }
      }
      const errs = (page.errors || []).filter((e) => !/favicon/.test(e));
      if (errs.length) console.warn('Console: ' + errs.slice(0, 5).join(' | '));
    }
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
