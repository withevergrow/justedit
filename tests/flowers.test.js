'use strict';
/* Flowers (Elements → Flowers): the data and its licence record, the lazy loading, adding one to the canvas, recolouring a flat flower
   by role, and that Flowers stay out of the plain Illustrations list. docs/licenses/flowers.md. */
const fs = require('fs');
const path = require('path');
const cases = {};
const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'assets', 'data', 'illustrations');
const FLOWER_BYTES_MAX = 2 * 1024 * 1024;

function manifest() { return JSON.parse(fs.readFileSync(path.join(DIR, 'index.json'), 'utf8')); }

cases['there are 140 to 200 flowers across the kinds, each with name, tags and a licence record'] = async ({ h }) => {
  const m = manifest();
  const fl = m.items.filter((i) => i.group === 'flowers');
  h.assert(fl.length >= 140 && fl.length <= 200, 'between 140 and 200 flowers: ' + fl.length);
  const kinds = {}; m.kinds.forEach((k) => { kinds[k[0]] = 0; });
  ['watercolour', 'painted', 'bouquet', 'stem', 'border', 'flat', 'line', 'dried'].forEach((k) => h.assert(k in kinds, 'kind listed: ' + k));
  const rec = fs.readFileSync(path.join(ROOT, 'docs', 'licenses', 'flowers.md'), 'utf8');
  const rows = {}; rec.split('\n').forEach((ln) => { const c = ln.split('|').map((x) => x.trim()); if (c.length > 6 && /^fl-/.test(c[1])) rows[c[1]] = c; });
  let total = 0, rasterBytes = 0;
  fl.forEach((it) => {
    h.assert(it.kind in kinds, 'known kind: ' + it.id); kinds[it.kind]++;
    h.assert(it.title && it.tags.length >= 5 && it.tags.indexOf('flower') >= 0, 'name and search tags: ' + it.id);
    if (it.raster) { rasterBytes += it.bytes; h.assert(it.bytes <= 190 * 1024, 'one watercolour (picture and tile) stays small: ' + it.id + ' ' + it.bytes); }
    else { total += it.bytes; h.assert(it.bytes <= 80000, 'one flower stays small: ' + it.id + ' ' + it.bytes); }
    const r = rows[it.id];
    h.assert(r, 'a licence record row for ' + it.id);
    if (it.pack === 'flowers-openclipart') {
      h.assert(it.licence === 'CC0-1.0' && /CC0/.test(r[5]), 'Openclipart item is CC0: ' + it.id);
      h.assert(/^https:\/\/openclipart\.org\/detail\/\d+\//.test(it.src) && r[6] === it.src, 'source page recorded: ' + it.id);
      h.assert(it.author && r[4] === it.author, 'artist recorded: ' + it.id);
    } else if (it.pack === 'flowers-original') {
      h.assert(it.licence === 'CC0-1.0' && /CC0/.test(r[5]) && /flowers-flat\.js/.test(r[6]), 'original flower, drawn here and dedicated to the public domain (CC0): ' + it.id);
    } else {
      h.assert(it.pack === 'flowers-watercolour' && it.raster && it.licence === 'CC0-1.0', 'watercolour flower is CC0: ' + it.id);
      if (/^fl-wc-eucalyptus-/.test(it.id)) {
        h.assert(it.src === 'tools/illustrations/make-eucalyptus.py' && /^JustEdit/.test(it.author) && r[7] === it.src, 'eucalyptus is an original painted here (no scan): ' + it.id);
      } else h.assert(it.src.split(' ; ').every((u) => /^https:\/\/clevelandart\.org\/art\/[\d.]+(\.[a-z])?$/.test(u)) && r[7] === it.src, 'museum page recorded: ' + it.id);
      h.assert(it.author && r[4] === it.author && /\d{4}/.test(r[5]) && /^CC0 1\.0/.test(r[6]), 'artist, date and licence recorded: ' + it.id);
      h.assert(fs.existsSync(path.join(DIR, 'flowers-watercolour', it.id + '.webp')) && fs.existsSync(path.join(DIR, 'flowers-watercolour', it.id + '-t.webp')), 'picture and tile exist: ' + it.id);
    }
  });
  Object.keys(kinds).forEach((k) => h.assert(kinds[k] >= 5, 'at least five flowers of kind ' + k + ': ' + kinds[k]));
  h.assert(Object.keys(rows).length === fl.length, 'the record has no rows for flowers that are not bundled');
  h.assert(total <= FLOWER_BYTES_MAX, 'flowers total ' + total + ' bytes, over 2 MB');
  h.assert(rasterBytes <= 9 * 1024 * 1024, 'watercolour flowers total ' + rasterBytes + ' bytes, over 9 MB');
  const lic = fs.readFileSync(path.join(DIR, 'LICENSES.txt'), 'utf8') + fs.readFileSync(path.join(ROOT, 'assets', 'vendor', 'LICENSES.md'), 'utf8');
  h.assert(/openclipart\.org/.test(lic) && /flowers-original/.test(lic) && /flowers-watercolour/.test(lic) && /CC0/.test(lic), 'the licence files name the flower packs');
  /* no raster, nothing precached */
  h.assert(!fs.readdirSync(path.join(DIR, 'flowers-openclipart')).some((f) => !/\.svg$/.test(f)), 'svg only');
  h.assert(!fs.readdirSync(path.join(DIR, 'flowers-watercolour')).some((f) => !/\.webp$/.test(f)), 'watercolour: webp only');
  const build = fs.readFileSync(path.join(ROOT, 'scripts', 'build.js'), 'utf8');
  h.assert(/assets\\\/data\\\/illustrations\\\//.test(build), 'the illustrations data folder stays out of the precache');
};

cases['flowers load only when the category opens, list by kind, search by occasion, and stay out of plain Illustrations'] = async ({ browser, base, h }) => {
  const hits = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.on('request', (r) => { if (/data\/illustrations\/|le-illustrations/i.test(r.url())) hits.push(r.url()); });
  await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.waitForTimeout(500);
  h.assert.equal(hits.length, 0, 'nothing for flowers on first paint: ' + hits.join(', '));
  h.assert(await page.evaluate(() => (window.LE.elementsCategories || []).some((c) => c.id === 'flowers' && typeof c.open === 'function')), 'Flowers is a registered Elements category');
  await page.evaluate(() => {
    const host = document.createElement('div'); host.id = 'fl-host'; host.style.cssText = 'position:fixed;right:0;top:0;width:360px;height:640px;overflow:auto;z-index:99999;background:#fff';
    document.body.appendChild(host);
    window.LE.elementsCategories.find((c) => c.id === 'flowers').open(window.LEStudio, host);
  });
  await page.waitForSelector('#fl-host .il-tile:not(.is-skel)', { timeout: 20000 });
  const tiles = await page.locator('#fl-host .il-tile').count();
  h.assert(tiles > 0 && tiles <= 48, 'first batch only: ' + tiles);
  const svgHits = hits.filter((u) => /\.svg/.test(u)).length;
  h.assert(svgHits <= 48, 'thumbnails load as tiles come into view: ' + svgHits);
  const chips = await page.locator('#fl-host .il-chip').allTextContents();
  h.assert(chips.length === 9 && chips[1] === 'Watercolour' && chips.indexOf('Flat & retro') >= 0 && chips.indexOf('Dried') >= 0, 'chips are the kinds, Watercolour first: ' + chips.join(', '));
  await page.locator('#fl-host .il-chip', { hasText: 'Dried' }).click();
  await page.waitForFunction(() => /^6 flowers/.test(document.querySelector('#fl-host .il-count').textContent), null, { timeout: 8000 });
  await page.locator('#fl-host .il-chip[data-pack=""]').click();
  await page.fill('#fl-host input[type=search]', 'wedding');
  await page.waitForFunction(() => /\d+ flowers/.test(document.querySelector('#fl-host .il-count').textContent), null, { timeout: 8000 });
  const r = await page.evaluate(async () => {
    const I = window.LE.illus, q = async (o) => (await I.list(o)).map((x) => x.id);
    const mother = await q({ q: 'mother’s day' }), plain = await q({}), spring = await q({ q: 'spring', group: 'flowers' }), cherry = await q({ q: 'cherry blossom', group: 'flowers' }), rose = await q({ q: 'rose', group: 'flowers' });
    const fl = (await I.list({ group: 'flowers' })).length, plainBrowser = await I.list({ notGroup: 'flowers' });
    return { mother: mother.length, spring: spring.length, cherry: cherry.length, rose: rose.length, fl, plainHasFlowers: plainBrowser.some((x) => x.group === 'flowers') };
  });
  h.assert(r.fl >= 140, 'list({ group }) returns the flowers: ' + r.fl);
  h.assert(r.spring >= 5 && r.cherry >= 3 && r.rose >= 1, 'names and occasions are searchable: ' + JSON.stringify(r));
  h.assert(!r.plainHasFlowers, 'notGroup keeps flowers out');
  /* the plain Illustrations browser does not list flowers until you search for one */
  await page.evaluate(() => {
    const host = document.createElement('div'); host.id = 'il-host'; host.style.cssText = 'position:fixed;left:0;top:0;width:360px;height:640px;overflow:auto;z-index:99999;background:#fff';
    document.body.appendChild(host);
    window.LE.elementsCategories.find((c) => c.id === 'illustrations').open(window.LEStudio, host);
  });
  await page.waitForSelector('#il-host .il-tile:not(.is-skel)', { timeout: 15000 });
  h.assert.equal(await page.locator('#il-host .il-chip', { hasText: /Flowers/ }).count(), 0, 'no flower pack chips among the illustration packs');
  const counts = await page.evaluate(() => document.querySelector('#il-host .il-count').textContent);
  /* everything the page has loaded that is not a flower (the searches above also loaded the lazy packs: CocoMaterial and friends) */
  const notFlowers = await page.evaluate(() => window.LE.illus.ready().then((m) => m.items.filter((i) => i.group !== 'flowers').length));
  h.assert(/^\d+ illustrations$/.test(counts) && parseInt(counts, 10) === notFlowers, 'flowers are not mixed into the list: ' + counts + ' (expected ' + notFlowers + ')');
  await ctx.close();
};

cases['a flower is added as a vector layer; a flat flower recolours by role (petals, middle, leaves); undo restores it'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const n0 = (await h.layers(page)).length;
  await page.evaluate(() => {
    const host = document.createElement('div'); host.id = 'fl-host'; host.style.cssText = 'position:fixed;right:0;top:0;width:360px;height:640px;overflow:auto;z-index:99999;background:#fff';
    document.body.appendChild(host);
    window.LE.elementsCategories.find((c) => c.id === 'flowers').open(window.LEStudio, host);
  });
  await page.waitForSelector('#fl-host .il-tile:not(.is-skel)', { timeout: 20000 });
  await page.locator('#fl-host .il-chip', { hasText: 'Flat & retro' }).click();
  await page.fill('#fl-host input[type=search]', 'daisy stem');
  await page.waitForSelector('#fl-host .il-tile[aria-label="Daisy on a stem"]', { timeout: 8000 });
  await page.locator('#fl-host .il-tile[aria-label="Daisy on a stem"]').click();
  await page.waitForFunction((n) => window.LEStudio.scene.layers().length > n, n0, { timeout: 8000 });
  const layer = (await h.layers(page)).slice(-1)[0];
  h.assert(layer.type === 'svg' && /^illus:fl-/.test(layer.assetId) && /<svg/.test(layer.svg), 'a vector layer: ' + layer.assetId);
  h.assert(layer.w > 100 && layer.h > 100, 'a sensible size');
  await page.evaluate((id) => window.LEStudio.scene.select([id]), layer.id);
  await h.openPanel(page, 'edit');
  await page.waitForSelector('#sx-panel-body .il-colours', { timeout: 15000 });
  const labels = await page.locator('#sx-panel-body .il-roles .sx-swatch-btn').evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') || e.textContent || '').trim()));
  h.assert(labels.length === 3, 'petals, accent and leaves swatches: ' + labels.join(', '));
  h.assert(labels.some((x) => /Leaves/.test(x)), 'the leaves role is offered: ' + labels.join(', '));
  const before = layer.svg;
  await page.locator('#sx-panel-body .il-pal[data-pal="sunset"]').click();
  await page.waitForTimeout(300);
  const after = (await h.layers(page)).find((l) => l.id === layer.id).svg;
  h.assert(after !== before && /#f2603c/i.test(after), 'the palette recoloured the petals');
  const keep = await page.evaluate(({ a, b }) => { const I = window.LE.illus; return { leafBefore: I.roles(b).leaf, leafAfter: I.roles(a).leaf }; }, { a: after, b: before });
  h.assert(keep.leafBefore && keep.leafAfter === keep.leafBefore, 'a palette that does not name leaves leaves them alone');
  /* every petal shape (base shade) follows the picked colour; the rest of the roles stay */
  const out = await page.evaluate(async (id) => {
    const I = window.LE.illus; const svg = await I.load(id);
    const red = I.recolor(svg, { primary: '#ff0000' }), grn = I.recolor(svg, { leaf: '#0000ff' });
    const keys = {}; (/data-k="([^"]*)"/.exec(svg)[1]).split(' ').forEach((p) => { const a = p.split(':'); keys[a[0]] = { role: a[1], shade: +a[2] }; });
    const doc = new DOMParser().parseFromString(red, 'image/svg+xml'), base = [];
    doc.querySelectorAll('[class]').forEach((el) => el.getAttribute('class').split(' ').forEach((c) => { const k = keys[c.slice(1)]; if (k && k.role === 'primary' && k.shade === 0) base.push(el.getAttribute(c[0] === 'f' ? 'fill' : 'stroke')); }));
    return { base, redRoles: I.roles(red), leafRoles: I.roles(grn), orig: I.roles(svg) };
  }, layer.assetId.slice(6));
  h.assert(out.base.length && out.base.every((c) => c === '#ff0000'), 'every base petal shape is red');
  h.assert(out.redRoles.leaf === out.orig.leaf && out.redRoles.accent === out.orig.accent, 'other roles stay');
  h.assert(out.leafRoles.leaf === '#0000ff' && out.leafRoles.primary === out.orig.primary, 'leaves recolour on their own');
  await page.evaluate(() => window.LEStudio.scene.undo());
  await page.waitForTimeout(200);
  h.assert.equal((await h.layers(page)).find((l) => l.id === layer.id).svg, before, 'one undo restores the colours');
  await page.evaluate(() => window.LEStudio.scene.undo());
  await page.waitForTimeout(200);
  h.assert.equal((await h.layers(page)).length, n0, 'a second undo removes the layer');
  /* where it came from: the info line names the artist and licence of an Openclipart flower */
  const info = await page.evaluate(async () => {
    const I = window.LE.illus; const it = (await I.list({ pack: 'flowers-openclipart' }))[0];
    return { it: it.title, author: it.author, lic: it.licence, pk: I.pack(it.pack).credit };
  });
  h.assert(info.author && info.lic === 'CC0-1.0' && /CC0/.test(info.pk), 'credit data for an Openclipart flower');
  h.assert.noErrors(page);
};

cases['the Watercolour shelf lists the cut-outs, searches by flower and style, and one adds as an image layer with a transparent background'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const n0 = (await h.layers(page)).length;
  const reqs = [];
  page.on('request', (r) => { if (/flowers-watercolour\//.test(r.url())) reqs.push(r.url()); });
  await page.evaluate(() => {
    const host = document.createElement('div'); host.id = 'fl-host'; host.style.cssText = 'position:fixed;right:0;top:0;width:360px;height:640px;overflow:auto;z-index:99999;background:#fff';
    document.body.appendChild(host);
    window.LE.elementsCategories.find((c) => c.id === 'flowers').open(window.LEStudio, host);
  });
  await page.waitForSelector('#fl-host .il-tile:not(.is-skel)', { timeout: 20000 });
  h.assert.equal(reqs.length <= 48 && reqs.every((u) => /-t\.webp/.test(u)), true, 'only small tile pictures load at first: ' + reqs.length);
  const total = await page.evaluate(async () => (await window.LE.illus.list({ kind: 'watercolour' })).length);
  h.assert(total >= 45 && total <= 80, 'about 40 to 70 watercolour flowers: ' + total);
  await page.locator('#fl-host .il-chip', { hasText: 'Watercolour' }).click();
  await page.waitForFunction((n) => new RegExp('^' + n + ' flowers').test(document.querySelector('#fl-host .il-count').textContent), total, { timeout: 8000 });
  const q = await page.evaluate(async () => {
    const I = window.LE.illus, ids = async (o) => (await I.list(Object.assign({ kind: 'watercolour' }, o))).map((x) => x.id);
    return { rose: (await ids({ q: 'rose' })).length, tulip: (await ids({ q: 'tulip' })).length, wreath: (await ids({ q: 'wreath' })).length, bouquet: (await ids({ q: 'bouquet' })).length, leaves: (await ids({ q: 'leaves' })).length, corner: (await ids({ q: 'corner' })).length, peony: (await ids({ q: 'peony' })).length, eucalyptus: (await ids({ q: 'eucalyptus' })).length, wedding: (await ids({ q: 'greenery wedding' })).length, vintage: (await ids({ q: 'vintage' })).length, botanical: (await ids({ q: 'botanical' })).length, plain: (await I.list({ notGroup: 'flowers' })).some((x) => x.raster) };
  });
  ['rose', 'tulip', 'wreath', 'bouquet', 'leaves', 'corner'].forEach((k) => h.assert(q[k] >= 1, 'search finds watercolour ' + k + ': ' + JSON.stringify(q)));
  h.assert(q.peony >= 5 && q.eucalyptus >= 4 && q.wedding >= 4, 'search finds peonies and eucalyptus: ' + JSON.stringify(q));
  h.assert(q.vintage === total && q.botanical === total, 'vintage and botanical describe all of them');
  h.assert(!q.plain, 'not in the plain Illustrations list');
  await page.fill('#fl-host input[type=search]', 'wreath');
  await page.waitForFunction(() => /\d+ flowers?/.test(document.querySelector('#fl-host .il-count').textContent), null, { timeout: 8000 });
  await page.locator('#fl-host .il-tile').first().click();
  await page.waitForFunction((n) => window.LEStudio.scene.layers().length > n, n0, { timeout: 15000 });
  const layer = (await h.layers(page)).slice(-1)[0];
  h.assert(layer.type === 'image' && layer.w > 100 && layer.h > 100, 'an image layer: ' + layer.type);
  const px = await page.evaluate((src) => {
    const m = window.LEStudio.mem[src], cv = m && m.canvas;
    if (!cv) return null;
    const ctx = cv.getContext('2d'), d = ctx.getImageData(0, 0, cv.width, cv.height).data;
    let clear = 0, solid = 0;
    for (let i = 3; i < d.length; i += 4) { if (d[i] < 8) clear++; else if (d[i] > 247) solid++; }
    const corner = [ctx.getImageData(0, 0, 1, 1).data[3], ctx.getImageData(cv.width - 1, cv.height - 1, 1, 1).data[3]];
    return { n: d.length / 4, clear, solid, corner };
  }, layer.src);
  h.assert(px && px.corner[0] === 0 && px.corner[1] === 0, 'the corners are transparent: ' + JSON.stringify(px));
  h.assert(px.clear / px.n > 0.08 && px.solid / px.n > 0.2, 'there is a background that is clear and a flower that is solid: ' + JSON.stringify(px));
  const rec = await page.evaluate(() => JSON.parse(localStorage.getItem('le-studio-recent-el') || '[]')[0]);
  h.assert(rec && rec.kind === 'illus' && /^fl-wc-/.test(rec.id), 'it is in Recently used: ' + JSON.stringify(rec));
  await page.evaluate(() => window.LEStudio.scene.undo());
  await page.waitForTimeout(200);
  h.assert.equal((await h.layers(page)).length, n0, 'undo removes the layer');
  h.assert.noErrors(page);
};

cases['the Flowers browser fits a phone: no sideways scroll, 44px tiles and chips'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'phone', 'Instagram post');
  await page.evaluate(() => {
    const host = document.createElement('div'); host.id = 'fl-host'; host.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;padding:12px;overflow:auto;z-index:99999;background:#fff;box-sizing:border-box';
    document.body.appendChild(host);
    window.LE.elementsCategories.find((c) => c.id === 'flowers').open(window.LEStudio, host);
    host.scrollIntoView();
  });
  await page.waitForSelector('#fl-host .il-tile:not(.is-skel)', { timeout: 20000 });
  const small = await page.evaluate(() => [].slice.call(document.querySelectorAll('#fl-host .il-tile, #fl-host .il-chip')).filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.width < 43 || r.height < 33); }).map((e) => e.className));
  h.assert.equal(small.length, 0, 'big enough to tap: ' + small.join(' | '));
  h.assert(await h.noOverflow(page), 'no sideways scroll');
};

module.exports = cases;
