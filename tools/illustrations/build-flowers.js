#!/usr/bin/env node
/* JustEdit: builds the Flowers set (Elements → Flowers) into assets/data/illustrations/ and writes docs/licenses/flowers.md.

     node tools/illustrations/build-flowers.js <downloads-dir>

   <downloads-dir>/svg/<openclipart id>.svg holds the Openclipart files named in flowers-sources.json (every one is CC0: the
   detail page's own licence field was checked per item, see docs/licenses/flowers.md). Nothing in the downloads is run; the files
   go through the same sanitiser and colour-role mapper as the other illustration packs (build.js convert()).
   The flat, line and dried flowers marked "original" are drawn in flowers-flat.js (plain geometry, no outside source).
   index.json is updated in place: the Flowers items and packs are replaced, everything else is left alone. */
'use strict';
const fs = require('fs');
const path = require('path');
const { convert } = require('./build.js');
const { make, LIST } = require('./flowers-flat.js');

const SRC = process.argv[2];
if (!SRC) { console.error('usage: node tools/illustrations/build-flowers.js <downloads-dir>'); process.exit(1); }
const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'assets', 'data', 'illustrations');
const MAX_BYTES = 80000;

const KINDS = [['painted', 'Painted'], ['bouquet', 'Bouquets'], ['stem', 'Single stems'], ['border', 'Borders & garlands'], ['flat', 'Flat & retro'], ['line', 'Line art'], ['dried', 'Dried']];
const PACKS = [
  { id: 'flowers-openclipart', short: 'fl-oc', title: 'Flowers from Openclipart', author: 'Openclipart artists (named on each flower)', licence: 'CC0-1.0', source: 'https://openclipart.org', credit: 'Flower illustrations from Openclipart, dedicated to the public domain (CC0).', group: 'flowers' },
  { id: 'flowers-original', short: 'fl', title: 'Flowers drawn for JustEdit', author: 'JustEdit', licence: 'CC0-1.0', source: 'https://creativecommons.org/publicdomain/zero/1.0/', credit: 'Flowers drawn for JustEdit and dedicated to the public domain under CC0 1.0.', group: 'flowers' }
];
const KIND_TAGS = { painted: 'painted illustration realistic colour botanical', bouquet: 'bouquet bunch arrangement gift', stem: 'single stem flower', border: 'border garland frame wreath hanging strand decoration', flat: 'flat retro simple vector cute pastel', line: 'line art outline sketch drawing minimal', dried: 'dried flowers boho rustic neutral' };
const BASE_TAGS = 'flower flowers floral bloom botanical nature garden spring';

function words(s) { return String(s || '').toLowerCase().split(/[^a-z0-9’']+/).filter(Boolean); }
function tagList(title, kind, extra) {
  const set = new Set();
  [title, extra, KIND_TAGS[kind], BASE_TAGS].forEach(s => words(s).forEach(w => set.add(w.replace(/’s?$/, ''))));
  set.add('illustration');
  return [...set];
}

const items = [], records = [], skipped = [];
PACKS.forEach(p => fs.rmSync(path.join(OUT, p.id), { recursive: true, force: true }));
PACKS.forEach(p => fs.mkdirSync(path.join(OUT, p.id), { recursive: true }));

/* Openclipart */
const sources = JSON.parse(fs.readFileSync(path.join(__dirname, 'flowers-sources.json'), 'utf8'));
sources.forEach(s => {
  const file = path.join(SRC, 'svg', s.oc + '.svg');
  if (!fs.existsSync(file)) { skipped.push(s.oc + ': not downloaded'); return; }
  const r = convert(fs.readFileSync(file, 'utf8'), { crop: true });
  if (r.skip) { skipped.push(s.oc + ' ' + s.title + ': ' + r.skip); return; }
  const bytes = Buffer.byteLength(r.text);
  if (bytes > MAX_BYTES) { skipped.push(s.oc + ' ' + s.title + ': ' + bytes + ' bytes'); return; }
  const id = 'fl-oc-' + s.oc;
  fs.writeFileSync(path.join(OUT, 'flowers-openclipart', id + '.svg'), r.text);
  items.push({ id, pack: 'flowers-openclipart', group: 'flowers', kind: s.kind, title: s.title, tags: tagList(s.title, s.kind, s.tags), roles: r.roles, w: Math.round(r.w), h: Math.round(r.h), licence: 'CC0-1.0', author: s.author, src: s.url, bytes });
  records.push({ id, title: s.title, kind: s.kind, author: s.author, licence: 'CC0 1.0 (public domain)', src: s.url });
});

/* Originals */
LIST.forEach(d => {
  const r = make(d);
  const id = 'fl-' + d.id.replace(/^flat-/, '');
  const bytes = Buffer.byteLength(r.text);
  fs.writeFileSync(path.join(OUT, 'flowers-original', id + '.svg'), r.text);
  items.push({ id, pack: 'flowers-original', group: 'flowers', kind: d.kind, title: d.title, tags: tagList(d.title, d.kind, d.tags), roles: r.roles, w: Math.round(r.w), h: Math.round(r.h), licence: 'CC0-1.0', bytes });
  records.push({ id, title: d.title, kind: d.kind, author: 'JustEdit (drawn here)', licence: 'CC0 1.0 (public domain)', src: 'tools/illustrations/flowers-flat.js' });
});

/* index.json: swap the Flowers part */
const idxFile = path.join(OUT, 'index.json');
const m = JSON.parse(fs.readFileSync(idxFile, 'utf8'));
m.items = m.items.filter(i => i.group !== 'flowers').concat(items);
m.packs = m.packs.filter(p => p.group !== 'flowers').concat(PACKS.map(p => ({ id: p.id, title: p.title, author: p.author, licence: p.licence, source: p.source, credit: p.credit, group: 'flowers', count: items.filter(i => i.pack === p.id).length })));
m.licences = Object.assign({}, m.licences, { Original: 'Drawn for JustEdit, no outside source' });   /* kept for older packs; the flowers are CC0-1.0 */
m.groups = m.groups.filter(g => g[0] !== 'flowers').concat([['flowers', 'Flowers']]);
m.kinds = KINDS;
fs.writeFileSync(idxFile, JSON.stringify(m));

/* the licence record: one row per flower */
const byKind = k => records.filter(r => r.kind === k);
const lines = [
  '# Flowers: licence record', '',
  'Checked 19 November 2026. Files: `assets/data/illustrations/flowers-openclipart/` and `flowers-original/` (built by `tools/illustrations/build-flowers.js`).',
  'Every Openclipart item below is released under CC0 1.0 (public domain dedication). The licence field on each item’s own Openclipart page was read for every item before it was downloaded ' +
  '(the page’s data names https://creativecommons.org/publicdomain/zero/1.0/), and the site’s licence page is https://openclipart.org/share. Items on Openclipart under any other licence, and anything unclear, were left out. No credit is needed; the artist’s name is kept here and in the flower’s info line in Edit → Colours.',
  'The rows by "JustEdit (drawn here)" are drawn in `tools/illustrations/flowers-flat.js`, with no outside source. Drawn for JustEdit and dedicated to the public domain under CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/).', '',
  '| Flower id | Title | Kind | Artist | Licence | Source |', '|---|---|---|---|---|---|'
].concat(records.map(r => '| ' + [r.id, r.title, r.kind, r.author, r.licence, r.src].join(' | ') + ' |'));
fs.mkdirSync(path.join(ROOT, 'docs', 'licenses'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'docs', 'licenses', 'flowers.md'), lines.join('\n') + '\n');

const total = items.reduce((a, i) => a + i.bytes, 0);
console.log('flowers', items.length, 'bytes', total, '(' + (total / 1048576).toFixed(2) + ' MB)', 'largest', Math.max(...items.map(i => i.bytes)));
console.log('skipped', skipped.length); skipped.forEach(s => console.log('  ' + s));
const by = {}; items.forEach(i => { by[i.kind] = (by[i.kind] || 0) + 1; }); console.log(by);

/* The Watercolour flowers (WebP) live in the same manifest and the same licence record: re-add them after the vector flowers were rebuilt. */
require('./build-watercolour.js');
