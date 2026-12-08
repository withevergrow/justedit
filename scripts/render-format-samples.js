#!/usr/bin/env node
/* Renders the filled sample documents shown on the Indian "format" pages (site.json entries with "sample"):
   the Documents maker's own invented sample data (LE.docs.sample), laid out by LE.docsRender in a real browser with the
   real fonts, marked SAMPLE, first page only, saved as WebP in assets/photos/formats/<id>.webp (on demand, not precached).
   Needs Playwright and Chromium (see tests/README.md). Usage: node scripts/render-format-samples.js [id ...] */
'use strict';
const fs = require('fs');
const path = require('path');
const h = require('../tests/lib/harness');

const OUT = path.join(h.ROOT, 'assets/photos/formats');
/* id: the site.json entry; kind and design from the Documents maker (le-docs-core.js KINDS, le-docs-render.js DESIGNS) */
const SAMPLES = [
  { id: 'gst-invoice', kind: 'tax-invoice', design: 'meridian' },
  { id: 'gst-bill-format', kind: 'tax-invoice', design: 'swiss' },
  { id: 'quotation', kind: 'quote', design: 'charter' },
  { id: 'proforma-invoice', kind: 'proforma', design: 'northwind' },
  { id: 'delivery-challan', kind: 'delivery-note', design: 'ledger' },
  { id: 'salary-slip-format', kind: 'payslip', design: 'slate' },
  { id: 'credit-note-format', kind: 'credit-note', design: 'paper' },
  { id: 'rent-receipt', kind: 'rent-receipt', design: 'charter' },
];
const WIDTH = 900;

(async () => {
  const only = process.argv.slice(2);
  const list = only.length ? SAMPLES.filter((s) => only.includes(s.id)) : SAMPLES;
  fs.mkdirSync(OUT, { recursive: true });
  const { server, base } = await h.serve();
  const browser = await h.chromium.launch();
  try {
    const page = await h.open(browser, base, '/pdf-studio/', 'desktop');
    page.setDefaultTimeout(90000);
    await h.need(page, ['documents']);
    await page.waitForFunction(() => window.LE && LE.docs && LE.docsRender);
    await page.evaluate(() => LE.docsRender.designsReady());
    for (const s of list) {
      const info = await page.evaluate(async ([s, W]) => {
        const R = LE.docsRender, D = LE.docs;
        const doc = D.sample(s.kind, 'IN');
        doc.design = s.design; doc.watermark = 'SAMPLE';
        const res = await R.layout(doc, { single: true });
        await R.webFonts(res);
        if (document.fonts && document.fonts.ready) await document.fonts.ready;
        let host = document.getElementById('__sample');
        if (!host) { host = document.createElement('div'); host.id = '__sample'; document.body.appendChild(host); }
        host.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;background:#fff;width:' + W + 'px';
        host.innerHTML = R.toSVG(res.pages[0], { width: W, label: 'Sample' });
        await new Promise((r) => setTimeout(r, 400));
        const b = host.getBoundingClientRect();
        return { w: Math.round(b.width), h: Math.round(b.height), design: res.design, pages: res.pages.length };
      }, [s, WIDTH]);
      await page.setViewportSize({ width: WIDTH, height: Math.max(800, info.h) });
      const png = await page.locator('#__sample').screenshot({ type: 'png' });
      const webp = await page.evaluate(async (b64) => {
        const bin = atob(b64), u = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
        const bmp = await createImageBitmap(new Blob([u], { type: 'image/png' }));
        const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
        c.getContext('2d').drawImage(bmp, 0, 0);
        const blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.86));
        const buf = new Uint8Array(await blob.arrayBuffer());
        let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
        return { b64: btoa(s), w: bmp.width, h: bmp.height };
      }, png.toString('base64'));
      const file = path.join(OUT, s.id + '.webp');
      fs.writeFileSync(file, Buffer.from(webp.b64, 'base64'));
      console.log(s.id + ': ' + webp.w + '×' + webp.h + ', ' + Math.round(fs.statSync(file).size / 1024) + ' KB (' + info.design + ')');
    }
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
