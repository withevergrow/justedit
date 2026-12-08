#!/usr/bin/env node
/* JustEdit: registers the Watercolour flowers (Elements → Flowers → Watercolour) in assets/data/illustrations/index.json and writes their rows
   into docs/licenses/flowers.md.

     node tools/illustrations/build-watercolour.js

   Reads tools/illustrations/watercolour-sources.json (one record per picture: title, tags, artist, date, licence, the museum's page and the scan it
   was cut from). Every scan comes from the Cleveland Museum of Art Open Access collection (https://openaccess-api.clevelandart.org; each record's
   share_license_status is "CC0"); the seven wreaths, garlands and corner sprays are assembled from several of those CC0 plates. The pictures are in
   assets/data/illustrations/flowers-watercolour/<id>.webp (transparent background, longest side up to 1200 px) and <id>-t.webp (tile picture). They were
   cut out from the scans with a script kept outside the repo (colour distance from the paper, soft matte, paper colour taken out of the edges); only the
   finished WebP files are committed. Nothing here runs in the browser. */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'assets', 'data', 'illustrations');
const DIR = path.join(OUT, 'flowers-watercolour');
const src = JSON.parse(fs.readFileSync(path.join(__dirname, 'watercolour-sources.json'), 'utf8'));

function dims(file) {
  const b = fs.readFileSync(file);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WEBP') throw new Error('not WebP: ' + file);
  const k = b.toString('ascii', 12, 16);
  if (k === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
  if (k === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
  if (k === 'VP8L') { const v = b.readUInt32LE(21); return { w: (v & 0x3fff) + 1, h: ((v >> 14) & 0x3fff) + 1 }; }
  throw new Error('unknown WebP chunk ' + k);
}
const words = (s) => String(s || '').toLowerCase().split(/[^a-z0-9’']+/).filter(Boolean);
const BASE_TAGS = 'flower flowers floral bloom botanical nature garden watercolour watercolor painted painting vintage antique illustration transparent hand coloured';
const SUB_TAGS = { bouquet: 'bouquet bunch arrangement', single: 'single stem flower', wreath: 'wreath garland frame border', corner: 'corner spray sprig border frame', spray: 'spray sprig branch stem', leaves: 'leaves foliage greenery branch' };

/* The shelf opens on the showiest pictures; the rest follow in file order. */
const FIRST = ['wreath-of-roses', 'poppy-bouquet', 'tulip-white-red', 'wreath-pink-roses', 'auricula', 'china-rose', 'garland-pink-roses', 'crown-imperial', 'corner-pink-roses', 'velvet-gallica-rose', 'garden-hyacinth', 'single-cabbage-rose', 'wreath-crimson-roses', 'morning-glory', 'corner-garden', 'tulip-crimson'].map((x) => 'fl-wc-' + x);
src.sort((x, y) => { const i = FIRST.indexOf(x.id), j = FIRST.indexOf(y.id); return (i < 0 ? 999 : i) - (j < 0 ? 999 : j); });
const items = [], records = [];
src.forEach((s) => {
  const full = path.join(DIR, s.id + '.webp'), tile = path.join(DIR, s.id + '-t.webp');
  if (!fs.existsSync(full) || !fs.existsSync(tile)) throw new Error('missing files for ' + s.id);
  const d = dims(full), bytes = fs.statSync(full).size, tbytes = fs.statSync(tile).size;
  const set = new Set();
  [s.title, s.tags, SUB_TAGS[s.sub], BASE_TAGS].forEach((t) => words(t).forEach((w) => set.add(w.replace(/’s?$/, ''))));
  items.push({ id: s.id, pack: 'flowers-watercolour', group: 'flowers', kind: 'watercolour', raster: true, title: s.title, tags: [...set], roles: {}, w: d.w, h: d.h, licence: 'CC0-1.0', author: s.author, src: s.url, bytes: bytes + tbytes });
  records.push(s);
});

const PACK = { id: 'flowers-watercolour', title: 'Watercolour flowers', author: 'Botanical artists (named on each flower), cut out from Cleveland Museum of Art Open Access scans; eucalyptus painted by JustEdit', licence: 'CC0-1.0', source: 'https://www.clevelandart.org/open-access', credit: 'Watercolour flowers cut out from botanical prints and paintings in the Cleveland Museum of Art Open Access collection (CC0). The eucalyptus sprigs are original watercolours made for JustEdit (CC0).', group: 'flowers' };
const idxFile = path.join(OUT, 'index.json');
const m = JSON.parse(fs.readFileSync(idxFile, 'utf8'));
m.items = m.items.filter((i) => i.pack !== PACK.id).concat(items);
m.packs = m.packs.filter((p) => p.id !== PACK.id).concat([Object.assign({}, PACK, { count: items.length })]);
m.kinds = [['watercolour', 'Watercolour']].concat((m.kinds || []).filter((k) => k[0] !== 'watercolour'));
fs.writeFileSync(idxFile, JSON.stringify(m));

/* docs/licenses/flowers.md: the Watercolour section is replaced, everything above it stays. */
const mdFile = path.join(ROOT, 'docs', 'licenses', 'flowers.md');
let md = fs.readFileSync(mdFile, 'utf8');
const at = md.indexOf('\n## Watercolour flowers');
if (at >= 0) md = md.slice(0, at + 1);
const rows = records.map((r) => '| ' + [r.id, r.title, r.sub, r.author, r.date, 'CC0 1.0 (public domain)', r.url, r.original].join(' | ') + ' |');
md = md.replace(/\n+$/, '\n') + '\n## Watercolour flowers\n\n' +
  'Checked ' + (process.env.CHECKED || '19 November 2026') + '. Files: `assets/data/illustrations/flowers-watercolour/` (built by `tools/illustrations/build-watercolour.js`, sources in `tools/illustrations/watercolour-sources.json`).\n\n' +
  'Every picture is cut out from a scan in the Cleveland Museum of Art Open Access collection (https://www.clevelandart.org/open-access). The museum releases the images of its public-domain works under CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/). ' +
  'The licence of each item was read from the museum\'s own API (https://openaccess-api.clevelandart.org, field `share_license_status` = "CC0") before its scan was downloaded, and the works are hand-coloured engravings and drawings of 1790 to 1840 by artists who died long ago, so the artwork is in the public domain as well. ' +
  'Copies of the same prints on Wikimedia Commons were looked at first and not used where the Commons page also carries a CC BY tag from its uploader. Items under any other licence, and anything unclear, were left out. No credit is needed; the artist and museum record are kept here.\n\n' +
  'Peonies: five are cut out from Cleveland scans (the tree peony print of c. 1820 and four folios of a 1608 Florilegium). No usable CC0 or public-domain eucalyptus painting was found in the Cleveland, Met, Rijksmuseum or Smithsonian open collections, so the four eucalyptus rows (artist JustEdit) are original watercolour-style paintings made by `tools/illustrations/make-eucalyptus.py` from nothing, with no scan or other picture used, and dedicated to the public domain under CC0 1.0 by JustEdit.\n\n' +
  'The picture in the editor is a cut-out (background removed, cropped, resized, saved as WebP); the colours are those of the scan. The rows by "JustEdit, assembled from the plates below" (wreaths, garlands and corner sprays) are made for JustEdit by arranging several cut-out plates; the Museum page column lists every plate used (all CC0, so the result is CC0 too).\n\n' +
  '| Flower id | Title | Type | Artist | Date | Licence | Museum page | Scan used |\n|---|---|---|---|---|---|---|---|\n' + rows.join('\n') + '\n';
fs.writeFileSync(mdFile, md);
const total = items.reduce((a, i) => a + i.bytes, 0);
console.log('watercolour', items.length, 'bytes', total, '(' + (total / 1048576).toFixed(2) + ' MB)', 'largest', Math.max.apply(null, items.map((i) => i.bytes)));
