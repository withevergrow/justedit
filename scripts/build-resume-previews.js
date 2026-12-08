/* Draws the résumé design previews with the real layout engine (le-resume-render.js in headless Chromium), filled with
   the sample résumé and a drawn placeholder portrait: assets/data/resume/previews/<id>.webp (480 px wide).
   Used by the design gallery in the PDF Studio and by the /resume-builder/ page. Run after a design changes:
     node scripts/build-resume-previews.js [--only=id,id] [--width=480] */
'use strict';
const fs = require('fs');
const path = require('path');
const h = require('../tests/lib/harness');

const ROOT = path.resolve(__dirname, '..');
const arg = (k, d) => { const a = process.argv.find((x) => x.indexOf('--' + k + '=') === 0); return a ? a.slice(k.length + 3) : d; };
const DEST = arg('out', '') ? path.resolve(arg('out', '')) : path.join(ROOT, 'assets/data/resume/previews');
const ONLY = (arg('only', '') || '').split(',').filter(Boolean);
const WIDTH = Number(arg('width', 480));

(async () => {
  fs.mkdirSync(DEST, { recursive: true });
  const { server, base } = await h.serve();
  const browser = await h.chromium.launch();
  let bytes = 0, n = 0;
  try {
    const page = await h.open(browser, base, '/scripts/test-resume.html?mode=show', 'desktop');
    await page.waitForFunction(() => window.LE && window.LE.resumeRender && window.__done);
    await page.setViewportSize({ width: WIDTH + 40, height: Math.ceil(WIDTH * 1.42) + 40 });
    const ids = await page.evaluate(() => window.LE.resumeRender.DESIGNS.map((d) => d.id));
    for (const id of ids) {
      if (ONLY.length && ONLY.indexOf(id) < 0) continue;
      const b64 = await page.evaluate(async ([id, W]) => {
        const R = window.LE.resumeRender, RS = window.LE.resume;
        const doc = RS.sample();
        const c = document.createElement('canvas'); c.width = 300; c.height = 360; const x = c.getContext('2d');
        const g = x.createLinearGradient(0, 0, 0, 360); g.addColorStop(0, '#C9B7A5'); g.addColorStop(1, '#7D6656'); x.fillStyle = g; x.fillRect(0, 0, 300, 360);
        x.fillStyle = '#F0D9C4'; x.beginPath(); x.arc(150, 140, 62, 0, 7); x.fill(); x.fillStyle = '#3B2E2A'; x.fillRect(60, 250, 180, 110);
        doc.photo.src = c.toDataURL('image/jpeg', 0.85);
        const res = await R.layout(doc, { design: id, noMark: true });
        await R.webFonts(res);
        await document.fonts.ready;
        /* an SVG drawn as an <img> cannot use the page's web fonts, so the SVG goes into the page and is screenshotted */
        const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:0;top:0;width:' + W + 'px;background:#fff;z-index:99';
        host.innerHTML = R.toSVG(res.pages[0], { width: W });
        document.body.appendChild(host);
        await new Promise((r) => setTimeout(r, 120));
        const rect = host.getBoundingClientRect();
        window.__clip = { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
        return 'ok';
      }, [id, WIDTH]);
      if (b64 !== 'ok') throw new Error(id + ': ' + b64);
      const clip = await page.evaluate(() => window.__clip);
      const png = await page.screenshot({ clip, type: 'png' });
      await page.evaluate(() => { document.querySelectorAll('body > div[style*="z-index:99"]').forEach((n) => n.remove()); });
      /* PNG -> WebP in the page (the build has no image library) */
      const webp = await page.evaluate(async (b64png) => {
        const img = new Image(); img.src = 'data:image/png;base64,' + b64png; await img.decode();
        const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
        c.getContext('2d').drawImage(img, 0, 0);
        const blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.82));
        const buf = new Uint8Array(await blob.arrayBuffer()); let s = '';
        for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode.apply(null, buf.subarray(i, i + 8192));
        return btoa(s);
      }, png.toString('base64'));
      const out = Buffer.from(webp, 'base64');
      fs.writeFileSync(path.join(DEST, id + '.webp'), out);
      bytes += out.length; n++;
    }
    const errs = page.errors.filter((e) => !/favicon/.test(e));
    if (errs.length) console.warn('Console: ' + errs.slice(0, 5).join(' | '));
  } finally {
    await browser.close();
    server.close();
  }
  console.log('Wrote ' + n + ' previews, ' + Math.round(bytes / 1024) + ' KB, to ' + path.relative(ROOT, DEST));
})().catch((e) => { console.error(e); process.exit(1); });
