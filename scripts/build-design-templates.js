/* Builds the template gallery (Design → Templates in the studio):
     assets/data/templates/gallery/index.json   sizes, categories and one small row per template
     assets/data/templates/gallery/t/<id>.json  one open-format design per template (docs/FORMAT-DESIGN.md)
     assets/data/templates/gallery/catalog.json + catalog/   the published catalog (scripts/build-template-catalog.js)
   The designs are written in scripts/design-templates/*.js. Photos are "stock:<category>[#n]" references to the generated
   library (assets/data/stock-local.json); the studio resolves them when a template is used. Brand names are invented.
   Then draw the previews: bash <le-run.sh> node scripts/render-template-previews.js [--force]
   Run: node scripts/build-design-templates.js */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const L = require('./design-templates/lib');
const PHOTOS = require('./design-templates/_photos');
const FEATURED = require('./design-templates/_featured');
const LAYER_ORDER = require('./template-layer-order');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'assets/data/templates/gallery');
const STOCK_CATS = ['portrait-business', 'portrait-lifestyle', 'product-beauty', 'product-tech', 'product-luxury', 'fashion', 'food', 'drinks-coffee', 'interiors',
  'architecture', 'real-estate', 'travel-landscape', 'nature-botanical', 'wellness-fitness', 'events-celebration', 'wedding', 'kids-family', 'education',
  'business-office', 'abstract-gradient', 'texture-paper-marble', 'luxury-backdrop', 'seasonal-holiday', 'automotive', 'pets',
  /* round 5, Campaign posters (scripts/stock-plan-campaign.js) */
  'campaign-sport', 'campaign-beauty', 'campaign-drinks', 'campaign-snacks', 'campaign-tech', 'campaign-people', 'campaign-sky',
  /* round 6, trades and local services (scripts/stock-plan-trades.js) */
  'campaign-trades',
  /* People photos from Pixabay (scripts/fetch-pixabay-people.mjs), Pixabay Content License */
  'people-photo',
  /* round 8, stationery backdrops and editorial scenes (scripts/stock-plan-stationery.js) */
  'stationery', 'scenes'];

fs.readdirSync(path.join(__dirname, 'design-templates')).filter((f) => f !== 'lib.js' && f.endsWith('.js')).sort()
  .forEach((f) => require('./design-templates/' + f));

const sizes = {};
L.SIZES.forEach((s) => { sizes[s.id] = s; });
const cats = new Set(L.CATEGORIES.map((c) => c.id));
const ids = new Set();
const problems = [];
const rows = [];
fs.mkdirSync(path.join(OUT, 't'), { recursive: true });

FEATURED.forEach((id, i) => { const t = L.LIST.find((x) => x.id === id); if (!t) problems.push('featured template ' + id + ' does not exist'); else t.feat = i + 1; });
L.LIST.forEach((t) => {
  const where = 'template ' + t.id;
  if (!/^[a-z0-9][a-z0-9-]{1,63}$/.test(t.id || '')) problems.push(where + ': bad id');
  if (ids.has(t.id)) problems.push(where + ': duplicate id');
  ids.add(t.id);
  const s = sizes[t.size];
  if (!s) { problems.push(where + ': unknown size ' + t.size); return; }
  (t.cats || []).forEach((c) => { if (!cats.has(c)) problems.push(where + ': unknown category ' + c); });
  if (t.trad && !L.TRADITIONS.some((x) => x.id === t.trad)) problems.push(where + ': unknown tradition ' + t.trad);
  if (L.STYLES.indexOf(t.style) < 0) problems.push(where + ': unknown style ' + t.style);
  const built = t.build(s.w, s.h, s);
  const layers = built.layers.flat(Infinity).filter(Boolean);
  const imgs = layers.filter((l) => l.type === 'image' && typeof l.src === 'string');
  /* Templates that name their photos by id (L.S) carry them already; the picks file is for the older ones. */
  if (imgs.length && !t.ownPhotos && !imgs.every((l) => /^stock:(stationery|scenes)#\d+$/.test(l.src))) {
    const pick = PHOTOS[t.id];
    if (!pick || pick.length !== imgs.length) problems.push(where + ': photo picks in _photos.js (' + (pick ? pick.length : 0) + ') do not match its ' + imgs.length + ' photo layer(s)');
    else imgs.forEach((l, i) => { l.src = 'stock:' + pick[i]; });
  }
  const lids = new Set();
  layers.forEach((l, i) => {
    if (!l.id) l.id = l.type + '-' + (i + 1);
    if (lids.has(l.id)) problems.push(where + ': duplicate layer id ' + l.id);
    lids.add(l.id);
    if (l.type === 'image' && typeof l.src === 'string') {
      const m = /^stock:([a-z0-9-]+)(?:#\d+)?$/.exec(l.src);
      if (!m || STOCK_CATS.indexOf(m[1]) < 0) problems.push(where + ': bad photo ' + l.src);
    }
    if (l.type === 'text' && /[<>]/.test(l.text)) problems.push(where + ': markup in text ' + l.id);
  });
  const page = { id: 'page', width: s.w, height: s.h, background: built.bg || '#FFFFFF' };
  if (s.print) page.print = s.print;
  page.layers = layers;
  /* Words stay clickable: a large decoration on top of words goes below them (scripts/template-layer-order.js). */
  LAYER_ORDER.reorderPage(page, LAYER_ORDER.KEEP[t.id]);
  const design = { format: 'localeditor-design', version: 1, name: t.name, pages: [page] };
  const text = JSON.stringify(design);
  const rev = crypto.createHash('sha1').update(text).digest('hex').slice(0, 10);
  fs.writeFileSync(path.join(OUT, 't', t.id + '.json'), text + '\n');
  rows.push({ id: t.id, name: t.name, size: t.size, style: t.style, cats: t.cats || [], tags: t.tags || [], ultra: !!t.ultra, brand: t.brand || '', rev, ...(t.trad ? { trad: t.trad } : {}), ...(t.feat ? { feat: t.feat } : {}) });
});

/* Drop designs that are no longer in the list. */
fs.readdirSync(path.join(OUT, 't')).forEach((f) => { if (!ids.has(f.replace(/\.json$/, ''))) fs.unlinkSync(path.join(OUT, 't', f)); });

const ultra = rows.filter((x) => x.ultra).length;
/* Featured: the start screen and the gallery open with these, in rank order (feat 1 first). */
const feats = rows.filter((x) => x.feat).map((x) => x.feat);
if (new Set(feats).size !== feats.length) problems.push('a template is listed twice in _featured.js');
if (ultra < 10 && !process.env.TPL_DRAFT) problems.push('only ' + ultra + ' signature templates (10 or more expected)');
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }

/* Gallery order: by size, then the order written. */
const order = L.SIZES.map((s) => s.id);
rows.sort((a, b) => order.indexOf(a.size) - order.indexOf(b.size));
const index = {
  v: 1, generated: 'scripts/build-design-templates.js',
  sizes: L.SIZES.map((s) => ({ id: s.id, name: s.name, plural: s.plural, group: s.group, w: s.w, h: s.h, note: s.note || '' })),
  categories: L.CATEGORIES,
  seasons: L.SEASONS,
  /* Wedding traditions: the gallery's Wedding category shows them as a second row of chips (template field `trad`). */
  traditions: L.TRADITIONS,
  templates: rows
};
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index) + '\n');
const per = {};
rows.forEach((x) => { per[x.size] = (per[x.size] || 0) + 1; });
console.log(rows.length + ' templates (' + ultra + ' signature) in ' + Object.keys(per).length + ' sizes: ' + Object.keys(per).map((k) => k + ' ' + per[k]).join(', '));
/* The catalog the app checks for new templates (docs/TEMPLATE-CATALOG.md): pointer + content-addressed shards from index.json. */
require('./build-template-catalog.js').build();
