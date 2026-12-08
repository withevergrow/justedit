#!/usr/bin/env node
/* Screenshots of the real app for the feature-family stills (assets/photos/pages/fam/fam-<family>.webp).
     node scripts/gen-media/shoot-screens.js [family ...]   -> .benchtmp/gm/screens/<family>.png (1280 x 800, 2x)
   Needs a static server on 8790 serving the repo root. compose-stills.py turns the shots into the stills.
   Each step drives the app the way a person would (or through the same LEStudio / PS calls the tests use). */
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..', '..');
const BASE = process.env.LE_BASE || 'http://localhost:8790';   /* LE_BASE: any static server on the repo root */
const OUT = path.join(ROOT, '.benchtmp', 'gm', 'screens');
const HIDE = '.pt-dock,.pt-bubble,.pt-show,#__rec-cur{display:none!important}';
const photo = (n) => '/assets/photos/collage/' + n + '.jpg';

async function studio(p, url) {
  await p.goto(BASE + (url || '/studio/'), { waitUntil: 'networkidle' });
  await p.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await p.addStyleTag({ content: HIDE });
}
async function fromPhoto(p, src) {
  await p.evaluate(async (s) => { const b = await (await fetch(s)).blob(); await window.LEStudio.newFromPhoto(new File([b], 'photo.jpg', { type: 'image/jpeg' })); }, src);
  await p.waitForFunction(() => window.LEStudio.scene.layers().length >= 1);
  await p.waitForTimeout(600);
}
async function panel(p, id, opts) {
  await p.evaluate(([i, o]) => window.LEStudio.openPanel(i, o || {}), [id, opts || null]);
  await p.waitForFunction(() => !document.querySelector('#sx-panel-body .le-load-wait'), null, { timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(900);
}
async function pdf(p, rel, name) {
  await p.goto(BASE + '/pdf-studio/', { waitUntil: 'networkidle' });
  await p.addStyleTag({ content: HIDE });
  await p.waitForFunction(() => window.PS && window.LE && window.LE.pdf);
  const b64 = fs.readFileSync(path.join(ROOT, rel)).toString('base64');
  await p.evaluate(async ([bb, n]) => { await LE.pdf.ready(); const bin = Uint8Array.from(atob(bb), (c) => c.charCodeAt(0)); await PS.addFiles([new File([bin], n, { type: 'application/pdf' })]); }, [b64, name]);
  await p.waitForFunction(() => PS.S.pages.length > 0);
  await p.waitForTimeout(1500);
}
/* A scene page from scripts/gen-media/scenes/, shot as a transparent element. */
async function scene(p, name) {
  await p.goto(BASE + '/scripts/gen-media/scenes/' + name + '.html', { waitUntil: 'networkidle' });
  await p.waitForSelector('body[data-ready]');
  await p.waitForTimeout(3500);
  await p.locator('#scene').screenshot({ path: path.join(OUT, name + '.png'), omitBackground: true });
  return 'shot';
}
async function need(p, ids) { await p.waitForFunction(() => window.LE && LE.modules); await p.evaluate((l) => LE.modules.needAll(l), ids); }

const SHOTS = {
  async collage(p) {
    await studio(p);
    await p.evaluate(() => window.LEStudio.useSample());
    await p.waitForFunction(() => window.LEStudio.scene.layers().length > 0);
    await need(p, ['collage']);
    await p.evaluate(async (srcs) => {
      const c = window.LEStudio, ids = [];
      for (const s of srcs) { const b = await (await fetch(s)).blob(); ids.push((await c.ingest(new File([b], s.split('/').pop(), { type: 'image/jpeg' }))).id); }
      LEStudioCollage.createGrid(c, ids, {});
      LEStudioCollage.tune(c, { radius: 28, spacing: 22, border: { width: 0, color: '#FFFFFF' } });
    }, [photo('people-07'), photo('travel-07'), photo('still-01'), photo('soft-02')]);
    await panel(p, 'apps', { app: 'collage' });
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await p.waitForTimeout(1500);
  },
  async edit(p) {
    await studio(p); await fromPhoto(p, photo('people-08'));
    await panel(p, 'adjust');
    await p.evaluate(() => { const c = window.LEStudio; const img = c.targetImage(); if (img) c.patch(img.id, { adjust: Object.assign({}, img.adjust || {}, { brightness: 12, warmth: 18, contrast: 8 }) }); });
    await p.waitForTimeout(900);
  },
  async text(p) {
    await studio(p); await fromPhoto(p, photo('garden-05'));
    await panel(p, 'text');
    await p.evaluate(() => { const c = window.LEStudio; c.addText({ text: 'Slow Sunday\nin the garden', size: 54, weight: 600, font: 'Playfair Display', color: '#ffffff' }); });
    await p.waitForTimeout(600);
    await p.evaluate(() => { const c = window.LEStudio; const t = c.scene.layers().filter((l) => l.type === 'text').pop(); const d = c.scene.toJSON(); c.scene.update(t.id, { size: Math.round(d.width * 0.085), w: Math.round(d.width * 0.7), x: Math.round(d.width * 0.07), y: Math.round(d.height * 0.08) }); c.scene.select([t.id]); });
    await p.waitForTimeout(900);
  },
  async background(p) {
    await studio(p); await fromPhoto(p, photo('people-08'));
    await p.evaluate(() => {
      const c = window.LEStudio, img = c.scene.layers().find((l) => l.type === 'image'), d = c.scene.toJSON(), W = d.width, H = d.height;
      c.scene.update(img.id, { adjust: Object.assign({}, img.adjust || {}, { blur: 14 }) });
      c.scene.add({ type: 'shape', shape: 'rect', x: W * 0.25, y: H * 0.26, w: W * 0.5, h: H * 0.48, radius: 26, fill: { type: 'solid', color: '#FFF8EE' } });
      c.addText({ text: 'Summer\nstories', size: Math.round(W * 0.075), weight: 700, font: 'Playfair Display', color: '#1C1A2E' });
      const t = c.scene.layers().filter((l) => l.type === 'text').pop();
      c.scene.update(t.id, { x: W * 0.31, y: H * 0.34, w: W * 0.4 });
      c.scene.select([img.id]);
    });
    await panel(p, 'background');
    await p.waitForTimeout(1200);
  },
  async sizes(p) {
    await studio(p, '/studio/?tool=templates&q=retro+weekend');
    const card = p.locator('#sx-panel-body .tpg-card[data-tpl="ig-retro-diner"]');
    await card.waitFor({ timeout: 30000 });
    await card.click();
    await p.waitForFunction(() => window.LEStudio.scene.layers().length > 2, null, { timeout: 20000 });
    await p.waitForLoadState('networkidle');
    await p.waitForTimeout(3000);
    await panel(p, 'export', { tab: 'sizes' });
    await p.waitForTimeout(4000);
    await p.mouse.move(1279, 799);
    await p.screenshot({ path: path.join(OUT, 'sizes.png') });
    /* The same design adapted by the app to post, portrait and story (Add these as pages), each page exported. */
    const urls = await p.evaluate(async () => {
      const c = window.LEStudio, f = (window.LEStudioPanels._cmds || {}).resizeCopy;
      const sizes = [{ id: 'ig-portrait', name: 'Instagram portrait', w: 1080, h: 1350 }, { id: 'story', name: 'Story', w: 1080, h: 1920 }];
      const n0 = c.S.project.pages.length;
      await f(c, { sizes, over: {} });
      await new Promise((r) => setTimeout(r, 2500));
      const out = [];
      const idx = [0].concat(c.S.project.pages.map((_, i) => i).filter((i) => i >= n0)).filter((i, k, a) => a.indexOf(i) === k);
      for (const i of idx) {
        await c.switchPage(i); await new Promise((r) => setTimeout(r, 1500));
        const b = await c.exportImage({ format: 'png', scale: 0.6, dryRun: true });
        out.push(await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b.blob || b); }));
      }
      return out;
    });
    urls.forEach((u, i) => fs.writeFileSync(path.join(OUT, 'sizes-' + ['post', 'portrait', 'story'][i] + '.png'), Buffer.from(u.split(',')[1], 'base64')));
    console.log('sizes pages', urls.length);
    return 'shot';
  },
  async brand(p) {
    await studio(p, '/studio/?tool=templates&q=bakery');
    await p.waitForSelector('#sx-panel-body .tpg-card', { timeout: 30000 });
    await p.locator('#sx-panel-body .tpg-card').first().click();
    await p.waitForFunction(() => window.LEStudio.scene.layers().length > 2, null, { timeout: 20000 });
    await p.waitForTimeout(2500);
    await panel(p, 'brand');
    await p.locator('#sx-panel-body button:has-text("Add all colours from this design")').click();
    await p.waitForTimeout(800);
    const sel = p.locator('#sx-panel-body select');
    const n = await sel.count();
    const fonts = ['Archivo Black', 'Archivo', 'Inter'];
    for (let i = 0; i < Math.min(n, 3); i++) {
      const opts = await sel.nth(i).locator('option').allTextContents();
      const want = opts.find((o) => o.trim() === fonts[i]) || opts[Math.min(opts.length - 1, 2 + i)];
      await sel.nth(i).selectOption({ label: want }).catch(() => {});
    }
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await p.waitForTimeout(1000);
  },
  async privacy(p) {
    await p.goto(BASE + '/photo-privacy/', { waitUntil: 'networkidle' });
    await p.addStyleTag({ content: HIDE });
    const input = p.locator('input[type=file]').first();
    await input.setInputFiles(path.join(ROOT, 'tests/fixtures/privacy/full.jpg'));
    await p.waitForTimeout(2500);
    await p.evaluate(() => { const e = [...document.querySelectorAll('h2,h3,p,div')].find((x) => /This photo shows where/.test(x.textContent) && x.children.length < 3); if (e) e.scrollIntoView({ block: 'start' }); window.scrollBy(0, -24); });
    await p.evaluate(() => window.scrollBy(0, 330));
    await p.waitForTimeout(800);
  },
  async doc(p) {
    await pdf(p, 'tests/fixtures/pdf-office/contract-v1.pdf', 'Services agreement.pdf');
    await p.locator('#ps-rail [data-panel="sign"]').click();
    await p.waitForSelector('.ps-pane[data-pane="sign"] .ps-pad canvas');
    await p.waitForTimeout(700);
    const box = await p.locator('.ps-pane[data-pane="sign"] .ps-pad canvas').boundingBox();
    const d = 'M4 34c10-2 14-24 22-24 7 0-4 30 4 30 6 0 10-20 16-20 5 0 1 14 7 14 5 0 9-10 14-10 4 0 2 8 7 8 8 0 18-8 30-10 10-2 20 0 30 2';
    const pts = await p.evaluate(([d, bx, by, bw, bh]) => {
      const NS = 'http://www.w3.org/2000/svg'; const svg = document.createElementNS(NS, 'svg'); const pa = document.createElementNS(NS, 'path');
      pa.setAttribute('d', d); svg.appendChild(pa); document.body.appendChild(svg);
      const L = pa.getTotalLength(), out = [], sx = bw * 0.78 / 160, x0 = bx + bw * 0.1, y0 = by + bh * 0.5 - 24 * sx;
      for (let i = 0; i <= 90; i++) { const q = pa.getPointAtLength(L * i / 90); out.push([x0 + q.x * sx, y0 + q.y * sx]); }
      svg.remove(); return out;
    }, [d, box.x, box.y, box.width, box.height]);
    await p.mouse.move(pts[0][0], pts[0][1]); await p.mouse.down();
    for (const q of pts) await p.mouse.move(q[0], q[1]);
    await p.mouse.up();
    await p.locator('.ps-place').click();
    await p.waitForTimeout(600);
    const pg = await p.locator('.pv-page').first().boundingBox();
    await p.mouse.click(pg.x + pg.width * 0.66, Math.min(pg.y + pg.height * 0.8, 560));
    await p.waitForFunction(() => document.body.classList.contains('ps-signed'));
    await p.waitForTimeout(1200);
  },
  async office(p) {
    await p.goto(BASE + '/pdf-studio/', { waitUntil: 'networkidle' });
    await p.addStyleTag({ content: HIDE });
    await p.waitForFunction(() => window.PS && window.LE && LE.pdf && LE.modules);
    await p.evaluate(() => LE.modules.needAll(['security', 'bulk']));
    const b64 = fs.readFileSync(path.join(ROOT, 'tests/fixtures/pdf-office/contract-v1.pdf')).toString('base64');
    const n = await p.evaluate(async (bb) => {
      await LE.pdf.ready();
      let bytes = Uint8Array.from(atob(bb), (c) => c.charCodeAt(0));
      const f = await LE.pdfSecurity.findSensitive(bytes, { terms: ['Contoso Facilities Group', '$10,000', '12 Harbour Street'], wholeWords: false });
      const m = (f.matches || []).filter((x) => x.page === 0);
      if (m.length) { const r = await LE.pdfSecurity.redact(bytes, [{ page: 0, rects: [].concat.apply([], m.map((x) => x.rects)) }], { label: 'REDACTED' }); bytes = r.bytes || r; }
      bytes = await LE.pdfBulk.watermark(bytes, 'CONFIDENTIAL', { opacity: 0.16, color: '#C0262D' });
      await PS.addFiles([new File([bytes], 'Services agreement.pdf', { type: 'application/pdf' })]);
      return m.length;
    }, b64);
    console.log('office redactions', n);
    await p.waitForFunction(() => PS.S.pages.length > 0);
    await p.evaluate(() => PS.openPanel('security'));
    await p.waitForTimeout(2500);
    await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /Make searchable/.test(x.textContent)); let e = b; for (let i = 0; e && i < 4; i++) { e = e.parentElement; if (e && /1 page is a scan/.test(e.textContent)) { e.style.display = 'none'; break; } } });
    await p.waitForTimeout(600);
  },
  async convert(p) {
    await p.goto(BASE + '/convert-to-pdf/', { waitUntil: 'networkidle' });
    await p.addStyleTag({ content: HIDE });
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.locator('text=Choose files').first().click()]);
    await fc.setFiles(path.join(ROOT, 'tests/fixtures/pdf-docs/report.docx'));
    await p.waitForTimeout(6000);
  },
  async recipe(p) {
    await p.goto(BASE + '/recipes/studio/', { waitUntil: 'networkidle' });
    await p.addStyleTag({ content: HIDE });
    await p.locator('#rx-grid .rx-card', { hasText: 'Cinematic Portrait' }).first().click();
    await p.waitForTimeout(2500);
  },
  async class(p) {
    await studio(p, '/studio/?make=certificate');
    await p.waitForTimeout(3000);
  },
  async invoice(p) {
    await p.goto(BASE + '/pdf-studio/?panel=documents&kind=tax-invoice&country=IN', { waitUntil: 'networkidle' });
    await p.addStyleTag({ content: HIDE });
    await p.waitForTimeout(3500);
  },
  async shop(p) {
    /* A product cut-out with the app's soft shadow on a colour backdrop and a price tag. */
    await studio(p);
    await p.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Product post'));
    await p.waitForTimeout(800);
    await p.evaluate(async () => {
      const c = window.LEStudio;
      c.scene.setBackground({ type: 'gradient', kind: 'linear', colors: ['#F6E7D6', '#EBD3C0'], angle: 160 });
      const b = await (await fetch('/assets/photos/pages/fam/peek-shop.webp')).blob();
      await c.addFiles([new File([b], 'speckled-mug.webp', { type: 'image/webp' })]);
      await new Promise((r) => setTimeout(r, 1200));
      const img = c.scene.layers().filter((l) => l.type === 'image').pop();
      c.scene.update(img.id, { x: 190, y: 300, w: 700, h: 700, shadow: { color: 'rgba(70,40,20,.32)', blur: 46, x: 0, y: 34 } });
      c.scene.add({ type: 'shape', shape: 'rect', x: 770, y: 92, w: 230, h: 110, radius: 55, fill: { type: 'solid', color: '#1C1A2E' } });
      const T = (text, o, box) => { c.addText(Object.assign({ text }, o)); const t = c.scene.layers().filter((l) => l.type === 'text').pop(); c.scene.update(t.id, box); };
      T('$38', { size: 66, weight: 800, font: 'Plus Jakarta Sans', color: '#FFF8EE', align: 'center' }, { x: 770, y: 106, w: 230 });
      T('Speckle mug', { size: 76, weight: 700, font: 'Playfair Display', color: '#2B1E16', align: 'left' }, { x: 90, y: 86, w: 640 });
      T('Handmade stoneware, 350 ml', { size: 34, color: '#5B4636', align: 'left' }, { x: 94, y: 190, w: 620 });
      c.scene.select([img.id]);
    });
    await panel(p, 'effects');
    await p.addStyleTag({ content: '.sx-mini{display:none!important}' });   /* it would cover the title */
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    await p.waitForTimeout(1500);
  },
  async code(p) { return scene(p, 'code'); },
  async install(p) { return scene(p, 'install'); },
  async storage(p) {
    await studio(p); await fromPhoto(p, photo('arch-02'));
    await p.evaluate(() => window.LEStudio.saveNow && window.LEStudio.saveNow());
    await p.waitForTimeout(800);
    await p.goto(BASE + '/storage-manager/?storage=1', { waitUntil: 'networkidle' });
    await p.waitForTimeout(2000);
  },
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const want = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SHOTS);
  const b = await chromium.launch();
  for (const k of want) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, serviceWorkers: 'block', colorScheme: 'light' });
    await ctx.addInitScript(() => { try { localStorage.setItem('le-makers-mode', '{"*":"full"}'); localStorage.setItem('le-photo-setup', '"seen"'); localStorage.setItem('le-business-profile-asked', '{"any":1}'); localStorage.setItem('le-online-libs', '"allow"'); } catch (e) {} });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => console.log(k, 'pageerror', e.message.slice(0, 120)));
    try { if (await SHOTS[k](p) === 'shot') { console.log(k, 'ok'); await ctx.close(); continue; } await p.mouse.move(1279, 799); await p.waitForTimeout(400); await p.screenshot({ path: path.join(OUT, k + '.png') }); console.log(k, 'ok'); }
    catch (e) { console.log(k, 'FAIL', e.message.split('\n')[0].slice(0, 160)); await p.screenshot({ path: path.join(OUT, k + '-fail.png') }).catch(() => {}); }
    await ctx.close();
  }
  await b.close();
})();
