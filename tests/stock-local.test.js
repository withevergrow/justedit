'use strict';
/* JustEdit's generated stock library: manifest integrity on disk, and the LE.stockLocal resolver
   (load, pick, resolve) including its fallback to the collage pool when the library or a category is missing. */
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CATS = ['portrait-business', 'portrait-lifestyle', 'product-beauty', 'product-tech', 'product-luxury', 'fashion',
  'food', 'drinks-coffee', 'interiors', 'architecture', 'real-estate', 'travel-landscape', 'nature-botanical',
  'wellness-fitness', 'events-celebration', 'wedding', 'kids-family', 'education', 'business-office',
  'abstract-gradient', 'texture-paper-marble', 'luxury-backdrop', 'seasonal-holiday', 'automotive', 'pets',
  /* round 5, Campaign posters (scripts/stock-plan-campaign.js) */
  'campaign-sport', 'campaign-beauty', 'campaign-drinks', 'campaign-snacks', 'campaign-tech', 'campaign-people', 'campaign-sky', 'campaign-trades',
  /* People photos from Pixabay (scripts/fetch-pixabay-people.mjs), Pixabay Content License */
  'people-photo',
  /* round 8, stationery backdrops and editorial scenes (scripts/stock-plan-stationery.js) */
  'stationery', 'scenes', 'nappy'];

/* Only paid-tier models: the free tier carries no commercial rights. */
const PAID = ['microsoft/mai-image-2.7', 'black-forest-labs/flux.2-pro', 'black-forest-labs/flux-3-image-klein', 'sourceful/riverflow-v2.5-fast', 'recraft/recraft-v4.1-flash-v2', 'openai/gpt-image-2'];
/* A small manifest over files that ship with the repo, so the resolver is tested even when the library is empty. */
function fixture() {
  const ids = ['still-01', 'still-02', 'still-03', 'travel-01', 'travel-02'];
  return { version: 1, images: ids.map((id, i) => ({ id: 'fx-' + id, cat: i < 3 ? 'product-luxury' : 'travel-landscape',
    file: 'assets/photos/collage/' + id + '.jpg', thumb: 'assets/photos/collage/' + id + '.jpg', w: 640, h: 427,
    alt: 'Fixture ' + id, tags: ['fixture'], model: PAID[0] })) };
}
const serveFixture = (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixture()) });
function manifest() {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/stock-local.json'), 'utf8'));
}
/* A page with data-root (the collage maker sits one folder deep) and the resolver injected. */
async function page(browser, base, h, route) {
  const p = await h.open(browser, base, '/collage-maker/', 'desktop');
  if (route) await p.route('**/assets/data/stock-local.json', route);
  await p.addScriptTag({ url: '/assets/js/le-stock-local.js' });
  await p.waitForFunction(() => window.LE && window.LE.stockLocal);
  return p;
}

const cases = {};

cases['manifest lists existing WebP files for the agreed categories'] = async ({ h }) => {
  const m = manifest();
  h.assert.equal(m.version, 1, 'version 1');
  h.assert(Array.isArray(m.images), 'images list (may be empty while the paid library is being generated)');
  const ids = new Set();
  m.images.forEach((im) => {
    h.assert(!ids.has(im.id), 'unique id ' + im.id);
    ids.add(im.id);
    h.assert(CATS.indexOf(im.cat) >= 0, 'known category ' + im.cat);
    h.assert.equal(im.file, 'assets/photos/stock/' + im.cat + '/' + im.id + '.webp', 'file path ' + im.id);
    h.assert.equal(im.thumb, 'assets/photos/stock/' + im.cat + '/' + im.id + '-t.webp', 'thumb path ' + im.id);
    h.assert(im.w > 0 && im.h > 0 && Math.max(im.w, im.h) <= 1400, 'size ' + im.id);
    h.assert(typeof im.alt === 'string' && im.alt.length > 8, 'alt ' + im.id);
    h.assert(Array.isArray(im.tags) && im.tags.length > 0, 'tags ' + im.id);
    if (im.model === 'photo/pixabay') h.assert(im.credit && im.credit.license === 'Pixabay Content License' && /^https:\/\/pixabay\.com\//.test(im.credit.url) && im.credit.author, 'Pixabay credit ' + im.id);
    else if (im.model === 'photo/nappy') h.assert(im.credit && im.credit.source === 'Nappy' && im.credit.license === 'CC0 1.0' &&
      /^https:\/\/nappy\.co\/photo\/[\w-]+$/.test(im.credit.url) && im.credit.author, 'Nappy credit ' + im.id);
    else h.assert(im.model === 'openai/imagegen' || PAID.includes(im.model), 'generator recorded ' + im.id + ' ' + im.model);
    h.assert(!/(Nigerian|Japanese|Korean|Chinese|Indian|Latina|Latino|African|Asian|heritage|ethnicit)/i.test(im.alt), 'neutral alt ' + im.id);
    for (const f of [im.file, im.thumb]) {
      const buf = fs.readFileSync(path.join(ROOT, f));
      h.assert(buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP', 'webp ' + f);
      h.assert(buf.length < 400 * 1024, 'small enough ' + f);
    }
  });
};

/* Each row is either a generated photo itself, or an original kept for existing designs with a generated "picker" photo for
   new ones. The public library holds no originals. */
cases['each of the 72 people and drink photos is generated, or an original with a generated picker photo'] = async ({ h }) => {
  const images = manifest().images;
  const pixabay = images.filter((im) => im.model === 'photo/pixabay');
  const ids = new Set(images.map((im) => im.id));
  const rows = images.filter((im) => im.cat === 'people-photo' || /^campaign-drinks-1[1-4]$/.test(im.id));
  h.assert.equal(rows.length, 72, 'every row is kept, so category and index references still resolve');
  h.assert(pixabay.every((im) => rows.includes(im)), 'originals only in these rows');
  h.assert(rows.every((im) => pixabay.includes(im) || (im.model === 'openai/gpt-image-2' && !im.credit && !im.picker)), 'every other row is a generated photo');
  for (const original of pixabay) {
    const photo = original.picker;
    h.assert(photo && !ids.has(photo.id), 'distinct picker ID for ' + original.id);
    ids.add(photo.id);
    h.assert.equal(photo.model, 'openai/gpt-image-2', 'generation provenance');
    h.assert(photo.method === 'text-only' || photo.method === 'reference-guided', 'generation method recorded');
    h.assert(photo.w > 0 && photo.h > 0 && Math.max(photo.w, photo.h) <= 1400, 'picker dimensions');
    const base = 'assets/photos/stock/' + original.cat + '/' + photo.id;
    h.assert.equal(photo.file, base + '.webp', 'full picker asset');
    h.assert.equal(photo.thumb, base + '-t.webp', 'picker thumbnail');
    for (const name of [photo.file, photo.thumb]) {
      const buf = fs.readFileSync(path.join(ROOT, name));
      h.assert(buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP', 'WebP ' + name);
      h.assert(buf.length < 400 * 1024, 'photo budget ' + name);
    }
    h.assert(!fs.readFileSync(path.join(ROOT, photo.file)).equals(fs.readFileSync(path.join(ROOT, original.file))), 'separate photo bytes');
  }
};

cases['Nappy collection is searchable locally and new design assets keep the photo credit'] = async ({ browser, base, h }) => {
  const photos = manifest().images.filter((im) => im.cat === 'nappy');
  h.assert.equal(photos.length, 30, '30 Nappy photos');
  h.assert.equal(new Set(photos.map((im) => im.credit.url)).size, 30, 'distinct Nappy photo pages');
  const expected = photos[0];
  const page = await h.studioWithSample(browser, base);
  await h.need(page, ['stockui']);
  const external = [];
  page.on('request', (request) => { if (new URL(request.url()).origin !== base) external.push(request.url()); });
  const state = await page.evaluate(async (id) => {
    const stock = LEStudioStock;
    stock.setConsent('deny');
    await stock.ready();
    const matches = await stock.find('nappy', { cat: 'nappy', limit: 100 });
    const collections = (await stock.collections()).map((item) => item.id);
    const photo = matches.items.find((im) => im.id === id);
    const meta = await stock.use('add', photo, LEStudio);
    stock.preview(photo, LEStudio, [photo]);
    return { count: matches.total, credit: meta.source, collections };
  }, expected.id);
  h.assert.equal(state.count, 30, 'offline search finds the complete collection');
  ['nappy', 'people-photo', 'campaign-drinks'].forEach((id) => h.assert(state.collections.includes(id), 'browsable collection ' + id));
  h.assert.equal(state.credit.photographer, expected.credit.author, 'inserted image retains its photographer');
  h.assert.equal(state.credit.pageUrl, expected.credit.url, 'inserted image retains its source page');
  h.assert.equal(await page.getAttribute('.lsg-lb a:has-text("View original on Nappy")', 'href'), expected.credit.url, 'original opens on Nappy');
  h.assert.equal(await page.locator('.lsg-lb [data-act=download]').count(), 0, 'source link in place of standalone download');
  h.assert.equal(external.length, 0, 'search and insertion use bundled files only');
};

cases['browser finds and inserts the generated photo while a shipped template loads its own photo'] = async ({ browser, base, h }) => {
  const original = manifest().images.find((im) => im.id === 'people-photo-01');
  const photo = original.picker || original;
  const cutId = 'people-photo-40' + (original.picker ? '-generated' : '');
  const page = await h.studioWithSample(browser, base);
  await h.need(page, ['templates', 'stockui']);
  const requests = [];
  page.on('request', (request) => requests.push(new URL(request.url())));
  const result = await page.evaluate(async ({ id, oldId, cutId }) => {
    const studio = LEStudio;
    const stock = LEStudioStock;
    stock.setConsent('deny');
    await stock.ready();
    const found = stock.search('golden balloons').items;
    const photo = found.find((item) => item.id === id);
    if (!photo) throw new Error('Generated photo did not appear in search');
    const template = await LE.templates.apply('pp-birthday-bash', 'replace');
    const before = studio.doc().layers.length;
    await stock.use('add', photo, studio);
    const cutout = stock.browseOrder('people-photo').find((item) => item.id === cutId);
    const imported = await stock.use('pick', cutout, studio);
    const sample = document.createElement('canvas');
    sample.width = sample.height = 24;
    const ctx = sample.getContext('2d');
    ctx.drawImage(studio.mem[imported.id].canvas, 0, 0, 24, 24);
    const pixels = ctx.getImageData(0, 0, 24, 24).data;
    let transparent = 0, opaque = 0;
    for (let i = 3; i < pixels.length; i += 4) {
      if (pixels[i] < 8) transparent++;
      if (pixels[i] > 247) opaque++;
    }
    return { file: photo.file, template: !!template, added: studio.doc().layers.length - before,
      oldSearchResult: found.some((item) => item.id === oldId), transparent, opaque };
  }, { id: photo.id, oldId: original.id, cutId });
  h.assert(result.template, 'birthday template opened');
  h.assert(requests.some((url) => url.origin === base && url.pathname === '/' + original.file), 'template fetched the photo in its row');
  h.assert(requests.some((url) => url.origin === base && url.pathname === '/' + photo.file), 'adding the search result fetched the generated asset');
  h.assert(!requests.some((url) => /(?:^|\.)(pixabay\.com|pexels\.com|openverse\.org)$/.test(url.hostname)), 'no stock provider requests');
  h.assert.equal(result.file, photo.file, 'picker returned the full generated file');
  h.assert.equal(result.added, 1, 'one image layer was added');
  if (original.picker) h.assert(!result.oldSearchResult, 'the old photo was not offered in search');
  h.assert(result.transparent > 0 && result.opaque > 0, 'the picker preserved cutout transparency through import');
};

cases['CLI search returns generated IDs and keeps old photo references and copies separate'] = async ({ h }) => {
  const photos = require('../tools/le-cli/lib/photos');
  const { Sandbox } = require('../tools/le-cli/lib/files');
  const m = manifest();
  const originals = m.images.filter((im) => im.cat === 'people-photo');
  const original = originals.find((im) => im.id === 'people-photo-01');
  const generated = original.picker || original;
  h.assert.equal(photos.search(generated.id).items[0].ref, 'stock:' + generated.id, 'search returns an insertable generated reference');
  if (original.picker) h.assert(!photos.search('golden balloons').items.some((im) => im.id === original.id), 'old ID is absent from search');
  h.assert.equal(photos.byRef('stock:people-photo#' + originals.indexOf(original)).file, original.file, 'category ordinal unchanged');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'le-picker-test-'));
  try {
    const sandbox = new Sandbox({ root: tmp });
    const design = path.join(tmp, 'test.ledesign.json');
    const oldCopy = photos.use(original.id, design, sandbox);
    const newCopy = photos.use(generated.id, design, sandbox);
    if (original.picker) h.assert(oldCopy.src !== newCopy.src, 'distinct relative paths');
    h.assert(fs.readFileSync(oldCopy.file).equals(fs.readFileSync(path.join(ROOT, original.file))), 'old design photo bytes');
    h.assert(fs.readFileSync(newCopy.file).equals(fs.readFileSync(path.join(ROOT, generated.file))), 'new insertion photo bytes');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
};

cases['load, pick and resolve use the library manifest'] = async ({ browser, base, h }) => {
  const p = await page(browser, base, h, serveFixture);
  const r = await p.evaluate(async () => {
    const S = window.LE.stockLocal;
    const m = await S.load();
    const cat = m.images[0].cat;
    const list = S.list(cat);
    const a = S.pick(cat, 0), b = S.pick(cat, list.length), c = S.pick(cat, -1);
    const img = new Image();
    img.src = S.resolve('stock:' + cat + '#1');
    await img.decode();
    return {
      n: m.images.length, cat, len: list.length, a: a.id, b: b.id, c: c.id, last: list[list.length - 1].id,
      url: a.url, file: a.file, first: S.resolve('stock:' + cat), hash0: S.resolve('stock:' + cat + '#0'),
      dot1: S.resolve('stock:' + cat + '.1'), hash1: S.resolve('stock:' + cat + '#1'),
      other: S.resolve('assets/photos/collage/still-01.jpg'), nat: img.naturalWidth, async: await S.resolveAsync('stock:' + cat),
      fallback: !!a.fallback, ready: S.ready(), cats: S.categories().length
    };
  });
  h.assert(r.n > 0 && r.len > 0, 'images loaded');
  h.assert.equal(r.a, r.b, 'pick wraps around');
  h.assert.equal(r.c, r.last, 'negative index counts from the end');
  h.assert.equal(r.url, '../' + r.file, 'url is relative to data-root');
  h.assert.equal(r.first, r.hash0, 'stock:<cat> is image 0');
  h.assert.equal(r.async, r.first, 'resolveAsync agrees');
  h.assert.equal(r.dot1, r.hash1, 'stock:<cat>.<n> resolves like stock:<cat>#<n>');
  h.assert.equal(r.other, 'assets/photos/collage/still-01.jpg', 'other sources pass through');
  h.assert(r.nat > 0, 'resolved image decodes');
  h.assert(!r.fallback && r.ready, 'not a fallback');
  h.assert.equal(r.cats, 25, '25 categories');
  h.assert.noErrors(p);
};

cases['missing category and missing library fall back to the collage pool'] = async ({ browser, base, h }) => {
  let p = await page(browser, base, h);
  const miss = await p.evaluate(async () => {
    const S = window.LE.stockLocal;
    await S.load();
    const im = S.pick('no-such-cat', 3);
    return { url: S.resolve('stock:no-such-cat#3'), fallback: im.fallback, file: im.file };
  });
  h.assert(miss.fallback, 'fallback flag');
  h.assert(/^\.\.\/assets\/photos\/collage\/[a-z]+-\d\d\.jpg$/.test(miss.url), 'pool url ' + miss.url);
  h.assert(fs.existsSync(path.join(ROOT, miss.file)), 'pool file exists');
  await p.context().close();

  p = await page(browser, base, h, (route) => route.fulfill({ status: 404, body: 'Not found' }));
  const r = await p.evaluate(async () => {
    const S = window.LE.stockLocal;
    const m = await S.load();
    const urls = S.categories().map((c) => S.resolve('stock:' + c + '#1'));
    const img = new Image();
    img.src = urls[0];
    await img.decode();
    return { missing: m.missing, count: m.images.length, urls, nat: img.naturalWidth, bad: S.resolve('stock:BAD cat') };
  });
  h.assert(r.missing && r.count === 0, 'empty manifest when missing');
  r.urls.forEach((u) => h.assert(/^\.\.\/assets\/photos\/collage\/[a-z]+-\d\d\.jpg$/.test(u), 'pool url ' + u));
  r.urls.forEach((u) => h.assert(fs.existsSync(path.join(ROOT, u.slice(3))), 'pool file exists ' + u));
  h.assert(r.nat > 0, 'pool image decodes');
  h.assert.equal(r.bad, 'stock:BAD cat', 'malformed references pass through');
};

module.exports = cases;
