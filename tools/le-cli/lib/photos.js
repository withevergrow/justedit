'use strict';
/* The stock photos that ship with JustEdit (assets/photos/stock, manifest assets/data/stock-local.json), searched offline
   for agents. A design names a picture by a path relative to itself, so a photo is used by copying it next to the design
   (assets/stock/<id>.webp): use(id, design) does that and answers the src to write. */
const fs = require('fs');
const path = require('path');
const { LEError } = require('./files');

let cache = null;
function manifest() {
  if (cache) return cache;
  const site = require('./static-server').siteRoot();
  const read = (rel) => { try { return JSON.parse(fs.readFileSync(path.join(site, rel), 'utf8')); } catch (e) { return null; } };
  const m = read('assets/data/stock-local.json') || { images: [] };
  const syn = read('assets/data/stock-synonyms.json') || {};
  const groups = Array.isArray(syn.groups) ? syn.groups : [];
  const stop = new Set(Array.isArray(syn.stop) ? syn.stop : ['a', 'an', 'the', 'of', 'and', 'with', 'for', 'in', 'on', 'photo', 'photos', 'picture', 'image']);
  const originals = Array.isArray(m.images) ? m.images : [];
  const images = originals.map((row) => row.picker
    ? { cat: row.cat, tags: row.tags, featured: row.featured, ...row.picker }
    : row);
  cache = { site, images, originals, groups, stop };
  return cache;
}

const ORIENT = { portrait: (i) => i.h > i.w * 1.05, landscape: (i) => i.w > i.h * 1.05, square: (i) => Math.abs(i.w - i.h) <= Math.max(i.w, i.h) * 0.05 };

function item(i, site) {
  return {
    id: i.id, ref: 'stock:' + i.id, category: i.cat, width: i.w, height: i.h,
    orientation: ORIENT.portrait(i) ? 'portrait' : ORIENT.landscape(i) ? 'landscape' : 'square',
    alt: i.alt || '', tags: i.tags || [],
    file: path.join(site, i.file),
    src: 'assets/stock/' + i.id + path.extname(i.file)
  };
}

/* search(query, { limit }) → { ok, items, total, categories, hint }. Words match the id, category, alt text and tags; a
   word also finds its synonyms ("cafe" finds coffee). "portrait", "landscape" and "square" filter by shape. An exact id
   answers that photo. */
function search(query, o) {
  o = o || {};
  const M = manifest();
  const limit = Math.max(1, Math.min(200, Number(o.limit) || 40));
  const q = String(query || '').trim().toLowerCase();
  const cats = {};
  M.images.forEach((i) => { cats[i.cat] = (cats[i.cat] || 0) + 1; });
  const hint = 'Use one: write "src": "stock:<id>" in an operation (apply, MCP design_apply, the API); the photo is copied to <design folder>/assets/stock/<id>.webp and the file keeps that relative path. Or: justedit catalog photos <id> --use <design>.';
  if (!M.images.length) return { ok: true, items: [], total: 0, categories: [], hint: 'This copy of JustEdit has no stock photos (assets/data/stock-local.json is empty or missing).' };
  const exact = M.images.find((i) => i.id === q);
  if (exact) return { ok: true, items: [item(exact, M.site)], total: 1, hint };
  let words = q.split(/[\s,]+/).filter((w) => w && !M.stop.has(w));
  const shape = words.filter((w) => ORIENT[w]);
  words = words.filter((w) => !ORIENT[w]);
  const expand = (w) => { const g = M.groups.find((x) => x.indexOf(w) >= 0); return g ? g : [w]; };
  const scored = [];
  for (const i of M.images) {
    if (shape.some((s) => !ORIENT[s](i))) continue;
    const hay = { id: i.id.toLowerCase(), cat: i.cat.toLowerCase(), alt: String(i.alt || '').toLowerCase(), tags: (i.tags || []).map((t) => String(t).toLowerCase()) };
    let score = 0, hits = 0;
    for (const w of words) {
      const alts = expand(w);
      let s = 0;
      for (const a of alts) {
        const word = a.replace(/[^\w]/g, '');
        if (hay.tags.indexOf(a) >= 0) s = Math.max(s, 4);
        else if (hay.cat.split('-').indexOf(a) >= 0 || hay.cat === a) s = Math.max(s, 3);
        else if (word && new RegExp('\\b' + word + '\\w{0,2}\\b').test(hay.alt)) s = Math.max(s, 2);
        else if (hay.id.indexOf(a) >= 0 || hay.alt.indexOf(a) >= 0) s = Math.max(s, 1);
      }
      if (s) hits++;
      score += s;
    }
    if (!words.length || hits) scored.push({ i, hits, score: score + (i.featured ? 0.5 : 0) });
  }
  /* Every word first; when no photo has them all, the ones that have most of them. */
  const full = scored.filter((x) => x.hits === words.length);
  const list = full.length ? full : scored;
  list.sort((a, b) => b.hits - a.hits || b.score - a.score || a.i.id.localeCompare(b.i.id));
  return {
    ok: true, total: list.length, partial: !full.length && list.length ? true : undefined, items: list.slice(0, limit).map((x) => item(x.i, M.site)),
    categories: words.length || shape.length ? undefined : Object.keys(cats).map((c) => ({ id: c, count: cats[c] })),
    hint: !list.length ? 'No photo matches "' + query + '". Try one word, or a category: ' + Object.keys(cats).join(', ') + '.'
      : (full.length ? '' : 'No photo has every word of "' + query + '"; the closest come first. ') + hint
  };
}

/* The photo on disk: the site folder (a checkout), else the verified copy in the asset store (lib/assets.js). */
function fileOf(i) {
  const M = manifest();
  const local = path.join(M.site, i.file);
  if (fs.existsSync(local)) return local;
  let A = null;
  try { A = require('./assets').get(M.site); } catch (e) { A = null; }
  const p = A && A.storePath(i.file);
  if (p) return p;
  throw new LEError('asset-missing', 'The stock photo ' + i.id + ' is not on this computer yet. Fetch it with: justedit assets pull ' + i.id, { path: i.file });
}
/* Copies the photo: from the site folder, else from the verified asset-store fd (no reopen by path after the check). */
function copyPhoto(i, target) {
  const M = manifest();
  const local = path.join(M.site, i.file);
  if (fs.existsSync(local)) { fs.copyFileSync(local, target); return; }
  let A = null;
  try { A = require('./assets').get(M.site); } catch (e) { A = null; }
  if (A && A.copyTo(i.file, target)) return;
  throw new LEError('asset-missing', 'The stock photo ' + i.id + ' is not on this computer yet. Fetch it with: justedit assets pull ' + i.id, { path: i.file });
}
/* Fetches the photos (ids or stock: refs) that are not local yet, before a sync use()/rewriteOps(). */
async function prefetch(refs) {
  const M = manifest();
  const need = [];
  for (const r of refs) {
    const i = byRef(/^stock:/i.test(r) ? r : 'stock:' + r);
    if (i && !fs.existsSync(path.join(M.site, i.file))) need.push(i.file);
  }
  if (!need.length) return [];
  const A = require('./assets').get(M.site);
  const res = await A.ensure(need);
  const bad = res.find((x) => !x.ok);
  if (bad) throw new LEError(bad.code === 'not-found' ? 'asset-missing' : bad.code || 'asset-missing', bad.message, { path: bad.key });
  return res;
}
function refsIn(ops) {
  const out = [];
  JSON.stringify(ops, (k, v) => { if (k === 'src' && typeof v === 'string' && /^stock:/i.test(v)) out.push(v); return v; });
  return out;
}

/* use(id, designAbs, sandbox) → { ok, id, src, file, copied }: copies the photo next to the design (once). */
function use(id, designAbs, sandbox) {
  const M = manifest();
  const key = String(id || '').trim();
  const i = M.images.find((x) => x.id === key) || M.originals.find((x) => x.id === key);
  if (!i) {
    const near = search(id, { limit: 3 }).items.map((x) => x.id);
    throw new LEError('not-found', 'There is no stock photo with the id "' + id + '".' + (near.length ? ' Did you mean ' + near.map((x) => '"' + x + '"').join(', ') + '?' : ' Search with: justedit catalog photos <words>'));
  }
  const it = item(i, M.site);
  const target = sandbox.file(path.join(path.dirname(designAbs), it.src), 'the photo copy');
  let copied = false;
  if (!fs.existsSync(target)) { fs.mkdirSync(path.dirname(target), { recursive: true }); copyPhoto(i, target); copied = true; }
  return { ok: true, id: i.id, src: it.src, file: target, copied, width: i.w, height: i.h,
    op: { op: 'add', layer: { id: 'photo', type: 'image', src: it.src, fit: 'cover', x: 0, y: 0, w: '100%', h: '100%' }, at: 'back' } };
}

/* "stock:<id>", "stock:<category>" or "stock:<category>#<n>" (n from 0, wraps) → the manifest entry, or null. */
function byRef(ref) {
  const M = manifest();
  const m = /^stock:([\w-]+)(?:[#.](-?\d+))?$/i.exec(String(ref || '').trim());
  if (!m) return null;
  const key = m[1].toLowerCase();
  const exact = M.images.find((x) => x.id === key) || M.originals.find((x) => x.id === key);
  if (exact && m[2] == null) return exact;
  // Existing category/index references keep the same image and ordering.
  const list = M.originals.filter((x) => x.cat === key);
  if (!list.length) return null;
  const n = Number(m[2] || 0);
  return list[((n % list.length) + list.length) % list.length];
}
/* Operations may name a stock photo as "src": "stock:…". Each is copied next to the design and the operation gets the
   relative path, which is what the file stores. → { ops, errors: [{ path, message }] } */
function rewriteOps(ops, designAbs, sandbox, opt) {
  const errors = [];
  const files = {}; /* dry run: nothing is copied; src → the photo in the library, read from there */
  const walk = (v, p) => {
    if (Array.isArray(v)) return v.map((x, i) => walk(x, p + '/' + i));
    if (!v || typeof v !== 'object') return v;
    const o = {};
    for (const k of Object.keys(v)) {
      if (k === 'src' && typeof v[k] === 'string' && /^stock:/i.test(v[k])) {
        const hit = byRef(v[k]);
        if (!hit) { errors.push({ path: p + '/' + k, code: 'not-found', message: 'There is no stock photo "' + v[k] + '". Find one with: justedit catalog photos <words> (MCP: catalog_search kind "photos").' }); o[k] = v[k]; continue; }
        if (opt && opt.dryRun) { const it = item(hit, manifest().site); o[k] = it.src; files[it.src] = fileOf(hit); } else o[k] = use(hit.id, designAbs, sandbox).src;
      } else o[k] = walk(v[k], p + '/' + k);
    }
    return o;
  };
  return { ops: walk(ops, '/ops'), errors, files };
}

module.exports = { search, use, byRef, rewriteOps, prefetch, refsIn, fileOf };
