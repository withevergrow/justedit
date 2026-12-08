#!/usr/bin/env node
/* JustEdit: builds the design graphics (Elements → Graphics: banners, badges, frames, garlands, shop, school, food, festivals,
   business, callouts) into assets/data/illustrations/gfx-<set>/ and writes docs/licenses/graphics.md.

     node tools/illustrations/build-graphics.js

   Every graphic is drawn in tools/illustrations/graphics/sets/*.js with the kit in graphics/kit.js: plain geometry written for
   JustEdit, no outside source. Each file goes through the same sanitiser and colour-role mapper as the other packs (build.js
   convert()), so Edit → Colours recolours it. Review by eye with graphics/sheet.js before building.
   index.json is updated in place: the gfx-* packs and their items are replaced, everything else is left alone. */
'use strict';
const fs = require('fs');
const path = require('path');
const { convert } = require('./build.js');

const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'assets', 'data', 'illustrations');
const SETS = path.join(__dirname, 'graphics', 'sets');
const ORDER = ['banners', 'badges', 'frames', 'party', 'shop', 'school', 'food', 'festive', 'business', 'callouts'];
const MAX_BYTES = 24000;
const CREDIT = 'Drawn for JustEdit, no outside source.';

function words(s) { return String(s || '').toLowerCase().split(/[^a-z0-9']+/).filter(Boolean); }
function tagList(title, tags, packTags) {
  const set = new Set();
  [title, tags, packTags].forEach(s => words(s).forEach(w => set.add(w)));
  ['graphic', 'vector', 'design'].forEach(w => set.add(w));
  return [...set];
}

const names = ORDER.filter(n => fs.existsSync(path.join(SETS, n + '.js')));
const extra = fs.readdirSync(SETS).filter(n => n.endsWith('.js')).map(n => n.slice(0, -3)).filter(n => !ORDER.includes(n));
if (extra.length) { console.error('sets not in ORDER: ' + extra.join(', ')); process.exit(1); }

const items = [], packs = [], problems = [];
const seen = {};
names.forEach(name => {
  const set = require(path.join(SETS, name + '.js'));
  const p = set.pack;
  fs.rmSync(path.join(OUT, p.id), { recursive: true, force: true });
  fs.mkdirSync(path.join(OUT, p.id), { recursive: true });
  let n = 0;
  set.items.forEach(it => {
    if (seen[it.id]) { problems.push('duplicate id ' + it.id); return; }
    seen[it.id] = 1;
    const r = convert(it.svg, {});
    if (r.skip) { problems.push(it.id + ': ' + r.skip); return; }
    const bytes = Buffer.byteLength(r.text);
    if (bytes > MAX_BYTES) { problems.push(it.id + ': ' + bytes + ' bytes'); return; }
    fs.writeFileSync(path.join(OUT, p.id, it.id + '.svg'), r.text);
    items.push({ id: it.id, pack: p.id, group: p.group || 'design', title: it.title, tags: tagList(it.title, it.tags, p.tags), roles: r.roles, w: Math.round(r.w), h: Math.round(r.h), licence: 'Original', bytes });
    n++;
  });
  packs.push({ id: p.id, title: p.title, author: 'JustEdit', licence: 'Original', source: 'tools/illustrations/graphics/sets/' + name + '.js', credit: CREDIT, count: n });
});

const idxFile = path.join(OUT, 'index.json');
const m = JSON.parse(fs.readFileSync(idxFile, 'utf8'));
const mine = id => /^gfx-/.test(id);
m.items = m.items.filter(i => !mine(i.pack)).concat(items);
/* the new packs go first in the chip row: they are what people making posters look for */
m.packs = packs.concat(m.packs.filter(p => !mine(p.id)));
if (!m.groups.some(gr => gr[0] === 'design')) m.groups.splice(m.groups.findIndex(gr => gr[0] === 'flowers'), 0, ['design', 'Design graphics']);
fs.writeFileSync(idxFile, JSON.stringify(m));

const lines = [
  '# Design graphics: licence record', '',
  'Files: `assets/data/illustrations/gfx-*/` (built by `tools/illustrations/build-graphics.js`). Every graphic below is drawn in',
  '`tools/illustrations/graphics/sets/` with plain geometry written for JustEdit. Nothing was copied, traced or downloaded, so there is no outside licence.', '',
  '| Pack | Items | Source file |', '|---|---|---|'
].concat(packs.map(p => '| ' + p.title + ' | ' + p.count + ' | `' + p.source + '` |'));
fs.writeFileSync(path.join(ROOT, 'docs', 'licenses', 'graphics.md'), lines.join('\n') + '\n');

const total = items.reduce((a, i) => a + i.bytes, 0);
console.log('graphics', items.length, 'bytes', total, '(' + (total / 1048576).toFixed(2) + ' MB)', 'largest', Math.max(...items.map(i => i.bytes)));
packs.forEach(p => console.log('  ' + p.id + ' ' + p.count));
if (problems.length) { console.log('problems', problems.length); problems.forEach(s => console.log('  ' + s)); process.exitCode = 1; }
