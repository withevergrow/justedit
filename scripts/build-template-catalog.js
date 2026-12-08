/* Builds the template catalog (docs/TEMPLATE-CATALOG.md) from assets/data/templates/gallery/index.json:
     gallery/catalog.json                    the pointer: version, publish time, shards with sha256 and bytes, news
     gallery/catalog/<name>.<sha12>.json     content-addressed shards: taxonomy, order, search, items-<group>
   Deterministic: the same index.json gives the same bytes (publishedAt only moves when the version does).
   Keeps the shards of the previous pointer one more publish (a pointer may still be cached at the edge) and deletes older ones.
   Run: node scripts/build-template-catalog.js   (also run by scripts/build.js and scripts/build-design-templates.js)
   LE_CATALOG_NOW=<ISO date> fixes the clock (tests). */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const GALLERY = path.join(ROOT, 'assets/data/templates/gallery');
const KIND = 'localeditor-template-catalog';
const SCHEMA = 1;
const POINTER = 'catalog.json';
const DIR = 'catalog';
const MAX_SHARD = 2 * 1024 * 1024;
const NEWS_MAX = 200;
const ID = /^[a-z0-9][a-z0-9-]{1,63}$/;
const SHARD_FILE = /^([a-z0-9-]{1,40})\.([a-f0-9]{12})\.json$/;

/* Item shards by a template's first category. A themed drop rewrites one or two of these. Unlisted categories go to "more". */
const GROUPS = [
  ['campaign', ['campaign', 'launch', 'sale']],
  ['wedding', ['wedding']],
  ['celebrations', ['party', 'event', 'personal', 'quote']],
  ['seasonal', ['christmas', 'holiday']],
  ['food', ['food']],
  ['business', ['corporate', 'finance', 'hiring', 'tech', 'real-estate', 'education']],
  ['lifestyle', ['fashion', 'luxury', 'travel', 'beauty', 'fitness', 'wellness']]
];
/* Categories whose chips lead the gallery's chip row (after the season's own). */
const LEAD = ['layered-designs', 'campaign', 'invitations', 'wedding', 'party'];
/* Search: the platform names people type (docs/SITE.md "Platform sizes") and plain synonyms. */
const SIZE_ALIASES = {
  story: 'whatsapp status reel cover shorts', 'ig-portrait': 'linkedin carousel grid', 'fb-post': 'link preview', 'web-og': 'link preview',
  'yt-thumb': 'youtube video', 'yt-banner': 'youtube channel art cover header',
  'li-banner': 'linkedin cover background header profile', 'banner-hd': 'display ad 16:9 hero screen 1920'
};
const SYNONYMS = {
  bday: ['birthday'], xmas: ['christmas'], ig: ['instagram'], insta: ['instagram'], yt: ['youtube'], fb: ['facebook'],
  invite: ['invitation'], invites: ['invitation'], flyer: ['poster'], ad: ['campaign', 'poster'], promo: ['sale', 'campaign'],
  discount: ['sale'], offer: ['sale'], resume: ['cv'], cv: ['resume'], marriage: ['wedding'], shaadi: ['wedding'], nikah: ['wedding'],
  restaurant: ['menu', 'food'], cafe: ['coffee', 'food'], realty: ['real-estate', 'property'], property: ['real-estate'], job: ['hiring'],
  hiring: ['job'], holiday: ['christmas', 'season'], diwali: ['party', 'festival']
};

function groupOf(t) {
  const c = (t.cats || [])[0];
  const g = GROUPS.find((x) => x[1].includes(c));
  return 'items-' + (g ? g[0] : 'more');
}
function sha256(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }
function readJSON(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } }

/* The shards' content, from the gallery index. Pure: same index, same objects. */
function shardsOf(ix) {
  const problems = [];
  if (!ix || !Array.isArray(ix.templates) || !Array.isArray(ix.sizes)) throw new Error('index.json: no templates or sizes');
  const sizes = new Set(ix.sizes.map((s) => s.id));
  const seen = new Set();
  ix.templates.forEach((t) => {
    if (!ID.test(t.id || '')) problems.push('bad id ' + t.id);
    if (seen.has(t.id)) problems.push('duplicate id ' + t.id);
    seen.add(t.id);
    if (!sizes.has(t.size)) problems.push(t.id + ': unknown size ' + t.size);
  });
  if (problems.length) throw new Error('Template catalog: ' + problems.join('; '));
  const out = [];
  out.push({ name: 'taxonomy', kind: 'taxonomy', body: { kind: 'taxonomy', sizes: ix.sizes, categories: ix.categories || [], seasons: ix.seasons || [], traditions: ix.traditions || [] } });
  const featured = ix.templates.filter((t) => t.feat > 0).sort((a, b) => a.feat - b.feat).map((t) => t.id);
  out.push({ name: 'order', kind: 'order', body: { kind: 'order', order: ix.templates.map((t) => t.id), featured, lead: LEAD } });
  out.push({ name: 'search', kind: 'search', body: { kind: 'search', sizeAliases: SIZE_ALIASES, synonyms: SYNONYMS } });
  const groups = {};
  ix.templates.forEach((t) => {
    const row = Object.assign({}, t);
    delete row.feat;   /* the ranking lives in "order": re-ranking touches no item shard */
    (groups[groupOf(t)] = groups[groupOf(t)] || []).push(row);
  });
  Object.keys(groups).sort().forEach((g) => out.push({ name: g, kind: 'items', body: { kind: 'items', group: g.slice(6), items: groups[g] } }));
  return out.map((s) => {
    const buf = Buffer.from(JSON.stringify(s.body) + '\n', 'utf8');
    if (buf.length > MAX_SHARD) throw new Error('Template catalog: shard ' + s.name + ' is ' + buf.length + ' bytes (limit ' + MAX_SHARD + ')');
    const hash = sha256(buf);
    return { name: s.name, kind: s.kind, path: DIR + '/' + s.name + '.' + hash.slice(0, 12) + '.json', sha256: hash, bytes: buf.length, buf };
  });
}

function idsOf(dir, pointer) {
  const o = pointer && (pointer.shards || []).find((s) => s.kind === 'order');
  const j = o && readJSON(path.join(dir, o.path));
  return j && Array.isArray(j.order) ? j.order : null;
}

function build(opts) {
  opts = opts || {};
  const dir = opts.dir || GALLERY;
  const ix = readJSON(path.join(dir, 'index.json'));
  if (!ix) throw new Error('Template catalog: cannot read ' + path.join(dir, 'index.json'));
  const shards = shardsOf(ix);
  const version = sha256(shards.map((s) => s.name + ':' + s.sha256).join('\n')).slice(0, 16);
  const prev = readJSON(path.join(dir, POINTER));
  const same = prev && prev.version === version;
  const now = opts.now || process.env.LE_CATALOG_NOW || new Date().toISOString();
  const publishedAt = same && prev.publishedAt ? prev.publishedAt : new Date(now).toISOString();
  /* News: what the last change that added templates added (first build: nothing is "new"). */
  let news = prev && prev.news && Array.isArray(prev.news.added) ? prev.news : null;
  if (prev && !same) {
    const before = idsOf(dir, prev);
    if (before) {
      const had = new Set(before);
      const added = ix.templates.map((t) => t.id).filter((id) => !had.has(id));
      if (added.length) news = { at: publishedAt, added: added.slice(0, NEWS_MAX) };
    }
  }
  if (news) { const ids = new Set(ix.templates.map((t) => t.id)); news = { at: news.at, added: news.added.filter((id) => ids.has(id)) }; }

  fs.mkdirSync(path.join(dir, DIR), { recursive: true });
  let written = 0;
  shards.forEach((s) => {
    const f = path.join(dir, s.path);
    if (fs.existsSync(f) && fs.readFileSync(f).equals(s.buf)) return;
    fs.writeFileSync(f, s.buf);
    written++;
  });
  const pointer = {
    kind: KIND, schema: SCHEMA, version, publishedAt, count: ix.templates.length,
    shards: shards.map((s) => ({ name: s.name, kind: s.kind, path: s.path, sha256: s.sha256, bytes: s.bytes })),
    news: news && news.added.length ? news : null,
    /* For the builder only (clients ignore it): the shards of the version before, kept one more publish. */
    previous: same ? (prev.previous || null) : (prev && prev.version ? { version: prev.version, paths: (prev.shards || []).map((s) => s.path).filter((p) => typeof p === 'string') } : null)
  };
  const text = JSON.stringify(pointer, null, 1) + '\n';
  /* The pointer last: it never names a file that is not written yet. */
  if (!fs.existsSync(path.join(dir, POINTER)) || fs.readFileSync(path.join(dir, POINTER), 'utf8') !== text) fs.writeFileSync(path.join(dir, POINTER), text);
  /* Keep this version's and the previous version's shards; delete the rest. */
  const keep = new Set(pointer.shards.map((s) => path.basename(s.path)));
  if (pointer.previous) pointer.previous.paths.forEach((p) => keep.add(path.basename(p)));
  let removed = 0;
  fs.readdirSync(path.join(dir, DIR)).forEach((n) => {
    if (SHARD_FILE.test(n) && !keep.has(n)) { fs.unlinkSync(path.join(dir, DIR, n)); removed++; }
  });
  const bytes = shards.reduce((a, s) => a + s.bytes, 0);
  if (!opts.quiet) console.log('Template catalog ' + version + ': ' + ix.templates.length + ' templates in ' + shards.length + ' shards, ' + (bytes / 1024).toFixed(1) + ' KB' +
    (written ? ', ' + written + ' written' : ', unchanged') + (removed ? ', ' + removed + ' old removed' : '') + (pointer.news ? ', news: ' + pointer.news.added.length + ' new' : ''));
  return { version, publishedAt, shards: pointer.shards, written, removed, bytes, news: pointer.news, pointer };
}

/* Before an upload (scripts/deploy.sh): every shard the pointer names exists with its exact size and sha256. Throws otherwise. */
function verify(opts) {
  const dir = (opts && opts.dir) || GALLERY;
  const p = readJSON(path.join(dir, POINTER));
  if (!p || p.kind !== KIND || p.schema !== SCHEMA || !Array.isArray(p.shards) || !p.shards.length) throw new Error('Template catalog: no valid ' + POINTER);
  p.shards.forEach((s) => {
    const f = path.join(dir, s.path);
    if (!/^catalog\/[a-z0-9-]{1,40}\.[a-f0-9]{12}\.json$/.test(s.path) || !fs.existsSync(f)) throw new Error('Template catalog: missing ' + s.path);
    const buf = fs.readFileSync(f);
    if (buf.length !== s.bytes || sha256(buf) !== s.sha256) throw new Error('Template catalog: ' + s.path + ' does not match the pointer');
  });
  return p;
}

module.exports = { build, verify, shardsOf, groupOf, GROUPS, LEAD, SIZE_ALIASES, SYNONYMS, KIND, SCHEMA, POINTER, MAX_SHARD };

if (require.main === module) build();
