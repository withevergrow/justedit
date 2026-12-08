#!/usr/bin/env node
/* JustEdit: builds the CocoMaterial, Flowbite Illustrations and Transhumans packs (Elements → Graphics) into
   assets/data/illustrations/<pack>/ and adds them to the manifest as lazy packs.

     node tools/illustrations/build-packs.js <downloads-dir>

   <downloads-dir> holds coco/coco-all.json (the CocoMaterial API listing with each SVG, https://cocomaterial.com/api/vectors/),
   flowbite/<name>.svg (github.com/themesberg/flowbite-illustrations, src/3d/light) and trans/<Name>.svg (transhumans.xyz).
   Which items are taken, with their titles and tags, is in tools/illustrations/packs-sources.json. Licences (checked 28 Nov 2026):
   CocoMaterial CC0 1.0, Flowbite Illustrations MIT, Transhumans CC0 1.0; see docs/licenses/illustrations.md.

   Made for phones with little memory: each pack has its own manifest (<pack>/index.json) that the editor fetches only when the pack
   is opened or a search is typed; the main index.json carries the pack's entry and a few preview items. A file over TILE_OVER bytes
   also gets a small WebP tile (<id>-t.webp) so the grid never decodes a heavy drawing; the SVG is fetched only when it is added.
   Every file goes through the same sanitiser and colour-role mapper as the other packs (build.js convert()). */
'use strict';
const fs = require('fs');
const path = require('path');
const { convert } = require('./build.js');

const SRC = process.argv[2];
if (!SRC) { console.error('usage: node tools/illustrations/build-packs.js <downloads-dir>'); process.exit(1); }
const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'assets', 'data', 'illustrations');
const SOURCES = JSON.parse(fs.readFileSync(path.join(__dirname, 'packs-sources.json'), 'utf8'));
const TILE_OVER = 24000;
const PREVIEW = 8;

const PACKS = [
  { id: 'cocomaterial', prefix: 'coco-', group: 'doodles', title: 'CocoMaterial', author: 'CocoMaterial (PIWEEK, Kaleidos)', licence: 'CC0-1.0', source: 'https://cocomaterial.com', credit: 'CocoMaterial hand-drawn illustrations, CC0 (public domain).', tags: 'hand drawn doodle sketch ink line art black white', opts: { crop: true, whiteIsPrimary: true }, cap: 40000 },
  { id: 'flowbite', prefix: 'fb-', group: 'scenes', title: 'Flowbite Illustrations', author: 'Themesberg (Flowbite)', licence: 'MIT', source: 'https://github.com/themesberg/flowbite-illustrations', credit: 'Flowbite Illustrations by Themesberg, MIT licence.', tags: 'flat blue modern website app saas scene illustration', opts: { crop: true, dropFilters: true }, cap: 48000 },
  { id: 'transhumans', prefix: 'th-', group: 'people', title: 'Transhumans', author: 'Pablo Stanley', licence: 'CC0-1.0', source: 'https://www.transhumans.xyz', credit: 'Transhumans by Pablo Stanley, CC0 (public domain).', tags: 'people person character ink black white comic hand drawn', opts: { crop: true, whiteIsPrimary: true, dp: 0 }, cap: 170000 }
];

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const words = (s) => String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && w.length > 1 && !/^\d+$/.test(w));
function tagList() { const set = new Set(); [].slice.call(arguments).forEach((s) => words(s).forEach((w) => set.add(w))); set.add('illustration'); return [...set]; }
const FIXES = { groupe: 'group', firstaid: 'first aid', postit: 'sticky note' };
function cocoTitle(n) { return String(n).replace(/\s*\((large|medium|small) size\)/i, '').replace(/:\s*/g, ' ').replace(/\b(groupe|firstaid|postit)\b/gi, (w) => FIXES[w.toLowerCase()]).replace(/\s+/g, ' ').trim(); }
function humanise(file) { const s = file.replace(/-/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); }

/* the items of each pack, as { key, title, tags, svg } */
function sourceItems(p) {
  if (p.id === 'cocomaterial') {
    const all = JSON.parse(fs.readFileSync(path.join(SRC, 'coco', 'coco-all.json'), 'utf8'));
    const byId = {}; all.forEach((v) => { byId[v.id] = v; });
    return SOURCES.cocomaterial.map((s) => { const v = byId[s.id]; return v && { key: s.id + '-' + slug(s.name), title: cocoTitle(s.name), tags: tagList(s.name, s.tags.replace(/,/g, ' '), p.tags), svg: v.svg }; });
  }
  if (p.id === 'flowbite') return SOURCES.flowbite.map((f) => { const file = [f + '.svg', f + '-light.svg'].map((n) => path.join(SRC, 'flowbite', n)).find((x) => fs.existsSync(x)); return !!file && { key: f, title: humanise(f), tags: tagList(f, p.tags), svg: fs.readFileSync(file, 'utf8') }; });
  return SOURCES.transhumans.map((t) => { const file = path.join(SRC, 'trans', t.file); return fs.existsSync(file) && { key: slug(t.title), title: t.title, tags: tagList(t.title, t.tags, p.tags), svg: fs.readFileSync(file, 'utf8') }; });
}

(async () => {
  const idxFile = path.join(OUT, 'index.json');
  const m = JSON.parse(fs.readFileSync(idxFile, 'utf8'));
  const mine = new Set(PACKS.map((p) => p.id));
  const tiles = [];   /* [{ file, svg }] rendered to WebP below */
  const entries = [], previews = [], report = [];
  for (const p of PACKS) {
    const dir = path.join(OUT, p.id);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const items = [], skipped = [];
    sourceItems(p).forEach((s) => {
      if (!s) { skipped.push('missing download'); return; }
      const r = convert(s.svg, p.opts);
      if (r.skip) { skipped.push(s.key + ': ' + r.skip); return; }
      const bytes = Buffer.byteLength(r.text);
      if (bytes > p.cap) { skipped.push(s.key + ': ' + bytes + ' bytes'); return; }
      const id = p.prefix + s.key;
      fs.writeFileSync(path.join(dir, id + '.svg'), r.text);
      const it = { id, pack: p.id, group: p.group, title: s.title, tags: s.tags, roles: r.roles, w: Math.round(r.w), h: Math.round(r.h), licence: p.licence, bytes };
      if (bytes > TILE_OVER) { it.tile = 1; tiles.push({ file: path.join(dir, id + '-t.webp'), svg: r.text, it }); }
      items.push(it);
    });
    fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({ version: 1, pack: p.id, items }));
    entries.push({ id: p.id, title: p.title, author: p.author, licence: p.licence, source: p.source, credit: p.credit, count: items.length, lazy: p.id + '/index.json', prefix: p.prefix });
    previews.push.apply(previews, items.slice(0, PREVIEW));
    report.push(p.id + ' ' + items.length + ' items, ' + (items.reduce((a, i) => a + i.bytes, 0) / 1048576).toFixed(2) + ' MB, skipped ' + skipped.length + (skipped.length ? ' (' + skipped.slice(0, 6).join('; ') + ')' : ''));
  }

  /* WebP tiles for the heavy drawings: 240 px on the long side, transparent background */
  if (tiles.length) {
    const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
    const browser = await chromium.launch();
    const page = await browser.newPage();
    for (const t of tiles) {
      const data = await page.evaluate(async (svg) => {
        const img = new Image();
        const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
        await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = url; });
        const vb = (/viewBox="([^"]+)"/.exec(svg) || [])[1].split(/[\s,]+/).map(Number);
        const k = 240 / Math.max(vb[2], vb[3]);
        const cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(vb[2] * k)); cv.height = Math.max(1, Math.round(vb[3] * k));
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        return cv.toDataURL('image/webp', 0.86);
      }, t.svg);
      const buf = Buffer.from(data.split(',')[1], 'base64');
      fs.writeFileSync(t.file, buf);
      t.it.tileBytes = buf.length;
    }
    await browser.close();
    /* the per-pack manifests again, now with the tile sizes */
    for (const p of PACKS) {
      const f = path.join(OUT, p.id, 'index.json');
      const pm = JSON.parse(fs.readFileSync(f, 'utf8'));
      const sizes = {}; tiles.forEach((t) => { sizes[t.it.id] = t.it.tileBytes; });
      pm.items.forEach((it) => { if (sizes[it.id]) it.tileBytes = sizes[it.id]; });
      fs.writeFileSync(f, JSON.stringify(pm));
    }
  }

  m.items = m.items.filter((i) => !mine.has(i.pack)).concat(previews.map((it) => Object.assign({}, it)));
  m.packs = m.packs.filter((pk) => !mine.has(pk.id)).concat(entries);
  fs.writeFileSync(idxFile, JSON.stringify(m));
  report.forEach((r) => console.log(r));
  console.log('tiles', tiles.length, (tiles.reduce((a, t) => a + (t.it.tileBytes || 0), 0) / 1024).toFixed(0) + ' KB');
})().catch((e) => { console.error(e); process.exit(1); });
