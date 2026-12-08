#!/usr/bin/env node
/* Builds the "across styles" files for instant style switching (docs/HANDOFF.md "withicons data"):
     assets/data/withicons/across/<icon>.json.gz   one icon in all 34 styles (about 35 KB each)
     assets/data/withicons/across/popular.json.gz  the Elements → Icons first view (hero + popular icons) in all styles
   Every file is { v, roots: { <style>: <svg root attributes> }, icons: { <icon>: { <style>: <svg body> } } }, gzip
   compressed (level 9, no timestamp, so a rebuild gives the same bytes). The browser inflates them with
   DecompressionStream (le-assets.js loadIconAcross); without it the studio falls back to the style packs.
   The bodies are copied as they are in the style packs (already sanitised by scripts/fetch-assets.js, and sanitised
   again when drawn). Run after the packs change:  node scripts/build-withicons-across.js */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'assets', 'data', 'withicons');
const OUT = path.join(DIR, 'across');
/* Keep in step with POPULAR and HERO in assets/js/le-studio-icons.js. */
const POPULAR = ['heart', 'star', 'home', 'camera', 'gift', 'sun', 'coffee', 'rocket', 'crown', 'sparkles', 'shopping-bag', 'map-pin'];

const index = JSON.parse(fs.readFileSync(path.join(DIR, 'index.json'), 'utf8'));
const styles = index.styles.map((s) => s.id);
const packs = {};
const roots = {};
for (const id of styles) {
  packs[id] = JSON.parse(fs.readFileSync(path.join(DIR, id + '.json'), 'utf8'));
  roots[id] = packs[id].root || {};
}
const SAFE = /^[a-z0-9][a-z0-9-]{0,79}$/;
function entry(name) {
  const o = {};
  for (const id of styles) if (packs[id].icons && typeof packs[id].icons[name] === 'string') o[id] = packs[id].icons[name];
  return o;
}
function write(file, icons) {
  const json = JSON.stringify({ v: 1, roots, icons });
  const gz = zlib.gzipSync(Buffer.from(json, 'utf8'), { level: 9 });
  fs.writeFileSync(file, gz);
  return gz.length;
}
fs.mkdirSync(OUT, { recursive: true });
const keep = new Set(['popular.json.gz']);
let total = 0;
let n = 0;
for (const name of index.names) {
  if (!SAFE.test(name)) throw new Error('Unexpected icon name ' + name);
  const file = name + '.json.gz';
  keep.add(file);
  total += write(path.join(OUT, file), { [name]: entry(name) });
  n++;
}
for (const name of POPULAR) if (index.names.indexOf(name) < 0) throw new Error('Popular icon missing from withicons: ' + name);
const pop = {};
for (const name of POPULAR) pop[name] = entry(name);
const popBytes = write(path.join(OUT, 'popular.json.gz'), pop);
for (const f of fs.readdirSync(OUT)) if (!keep.has(f)) fs.unlinkSync(path.join(OUT, f));
console.log('withicons across:', n, 'icons,', (total / 1048576).toFixed(1) + ' MB gzip; popular bundle', (popBytes / 1024).toFixed(0) + ' KB');
