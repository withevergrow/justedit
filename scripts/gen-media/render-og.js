#!/usr/bin/env node
/* Social cards (1200 x 630 JPEG) for the generated hub and feature pages.
     node scripts/gen-media/render-og.js <og-list.json> [slug ...]
   og-list.json: [{ file, kind, family, title, line }] (from the pages session). Writes assets/photos/pages/og/<slug>.jpg,
   plus og/fam-<family>.jpg for each feature family. Uses scenes/og.html served on :8790 (or LE_BASE); JPEG via PIL-free canvas re-encode. */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..', '..');
const BASE = process.env.LE_BASE || 'http://localhost:8790';   /* any static server on the repo root, e.g. LE_BASE=http://127.0.0.1:8765 with scripts/serve.js */
const OUT = process.env.OG_OUT ? path.resolve(process.env.OG_OUT) : path.join(ROOT, 'assets', 'photos', 'pages', 'og');   /* OG_OUT: try a design elsewhere */
const SCENE = process.env.OG_SCENE || 'og.html';   /* OG_SCENE: another scene file in scenes/ */
const HUB_MESH = { photo: 'studio', pdf: 'pdf', expert: 'expert', photographers: 'expert', social: 'cutout', sellers: 'makers', business: 'makers', office: 'pdf', teachers: 'makers', 'privacy-tools': 'agents', 'ai-agents': 'agents', tools: 'studio' };
const FAM_MESH = { collage: 'studio', background: 'cutout', recipe: 'cutout', sizes: 'cutout', edit: 'expert', text: 'studio', brand: 'makers', doc: 'pdf', convert: 'pdf', install: 'agents', storage: 'agents', code: 'agents', office: 'pdf', privacy: 'agents', shop: 'makers', class: 'makers', invoice: 'pdf' };
const FAM_TITLE = { collage: ['Collages and invitations', 'Photo grids, photobooth strips and invitations that match'], background: ['Photo backgrounds', 'Remove, blur or replace a background on your device'],
  recipe: ['Looks and recipes', 'Save a set of edits and apply it to many photos'], sizes: ['Every size at once', 'One design as a post, a portrait and a story'],
  edit: ['Photo editing', 'Light, colour, retouching and effects in your browser'], text: ['Text on photos', 'Titles, fonts and text layouts for any picture'],
  brand: ['Brand kit', 'Your colours, fonts and logos in every design'], doc: ['PDF tools', 'Edit, sign, compress and scan PDFs on your device'],
  convert: ['Convert to PDF', 'Word, Excel, slides and images to clean PDFs'], install: ['Install JustEdit', 'Add it to your phone or computer; it works offline'],
  storage: ['Storage manager', 'See what is stored on this device and tidy it in one tap'], code: ['Design as code', 'Open .jedesign.json files that people and agents can write'],
  office: ['Confidential PDFs', 'Redact, watermark, protect and send safely'], privacy: ['Privacy checks', 'See what a file reveals and remove it before you share'],
  shop: ['Shop and product photos', 'Product shadows, catalogues, menus and price tags'], class: ['Classroom printables', 'Certificates, cards and forms for a whole class'],
  invoice: ['Invoices and receipts', 'GST and VAT invoices, quotes and receipts as PDFs'] };
const KICK = { category: 'Tools', audience: 'For you', feature: null };
const media = (rel) => '/' + rel;

function cfg(e) {
  if (e.family.startsWith('hub-')) {
    const id = e.family.slice(4);
    return { mesh: media('assets/photos/landing/mesh-' + (HUB_MESH[id] || 'studio') + '.webp'), cut: media('assets/photos/pages/hub/hub-' + id + '.webp') };
  }
  return { mesh: media('assets/photos/landing/mesh-' + FAM_MESH[e.family] + '.webp'), still: media('assets/photos/pages/fam/fam-' + e.family + '.webp'), peek: media('assets/photos/pages/fam/peek-' + e.family + '.webp') };
}

(async () => {
  const list = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const only = process.argv.slice(3);
  /* Explicit jobs ({ outPath, title, line, mesh, cut, still, peek, kick, note }) render as given; page lists get the family art. */
  const explicit = list.length && list[0].outPath;
  const jobs = explicit ? list.map((e) => Object.assign({ out: e.outPath }, e)) : list.map((e) => Object.assign({ out: path.basename(e.file) }, e));
  if (!explicit) Object.keys(FAM_TITLE).forEach((f) => jobs.push({ out: 'fam-' + f + '.jpg', kind: 'feature', family: f, title: FAM_TITLE[f][0], line: FAM_TITLE[f][1] }));
  fs.mkdirSync(OUT, { recursive: true });
  const tmp = path.join(ROOT, '.benchtmp', 'gm', 'og-png'); fs.mkdirSync(tmp, { recursive: true });
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1, serviceWorkers: 'block' })).newPage();
  await p.goto(BASE + '/scripts/gen-media/scenes/' + SCENE, { waitUntil: 'networkidle' });
  await p.waitForSelector('body[data-ready]');
  for (const e of jobs) {
    if (only.length && !only.includes(e.out.replace(/\.jpg$/, ''))) continue;
    const o = explicit ? e : Object.assign({ title: e.title, line: e.line, kick: KICK[e.kind] }, cfg(e));
    const r = await p.evaluate((x) => window.card(x), o);
    const png = path.join(tmp, e.out.replace(/[\/]/g, '_').replace(/\.jpg$/, '.png'));
    await p.locator('#card').screenshot({ path: png });
    const jpg = explicit ? path.join(ROOT, e.out) : path.join(OUT, e.out);
    let q = 4;   /* ffmpeg mjpeg qscale: 2 best .. 31 worst */
    do { spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', png, '-q:v', String(q), '-pix_fmt', 'yuvj420p', jpg]); q++; } while (fs.statSync(jpg).size > 120 * 1024 && q < 12);
    console.log(e.out, Math.round(fs.statSync(jpg).size / 1024) + ' KB', 'title ' + r.fs + 'px', 'line ' + r.ls + 'px');
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
