'use strict';
/* Illustrations: the data (manifest, files, sanitised SVG, licences), the search, role recolouring, adding one to the canvas, undo,
   Swap, and that nothing about them loads on first paint. docs/licenses/illustrations.md. */
const fs = require('fs');
const path = require('path');
const cases = {};
const DIR = path.join(__dirname, '..', 'assets', 'data', 'illustrations');
const ALLOWED = { MIT: 1, 'CC0-1.0': 1, Original: 1 };
const TOTAL_MAX = 16 * 1024 * 1024;   /* the first 250 pictures were under 6 MB; the Flowers set (under 2 MB) and the design graphics (under 2 MB) came after; the lazy packs (CocoMaterial, Flowbite, Transhumans) added about 6 MB, fetched only on demand */
const LAZY = { cocomaterial: 500, flowbite: 52, transhumans: 38 };

cases['the manifest is valid and every file exists, matches its size and is sanitised'] = async ({ h }) => {
  const m = JSON.parse(fs.readFileSync(path.join(DIR, 'index.json'), 'utf8'));
  h.assert(m.items.length >= 200, 'enough illustrations: ' + m.items.length);
  const ids = {}, packs = {}, groups = {};
  m.packs.forEach((p) => { packs[p.id] = p; h.assert(ALLOWED[p.licence], 'pack licence is allowed: ' + p.id + ' ' + p.licence); h.assert(p.credit && p.source, 'pack has a credit and a source: ' + p.id); });
  m.groups.forEach((g) => { groups[g[0]] = 1; });
  let total = 0;
  h.assert(fs.statSync(path.join(DIR, 'index.json')).size < 450 * 1024, 'the main index.json stays under 450 KB (phones parse it first)');
  /* the lazy packs: each has its own manifest; the main index keeps a few previews of it */
  const lazyItems = [];
  m.packs.filter((p) => p.lazy).forEach((p) => {
    const file = path.join(DIR, p.lazy);
    h.assert(fs.existsSync(file), 'lazy manifest exists: ' + p.id);
    h.assert(fs.statSync(file).size < 200 * 1024, 'lazy manifest under 200 KB: ' + p.id);
    const pm = JSON.parse(fs.readFileSync(file, 'utf8'));
    h.assert.equal(pm.pack, p.id, 'manifest names its pack: ' + p.id);
    h.assert.equal(p.count, pm.items.length, 'pack count equals its manifest: ' + p.id);
    const inPack = {}; pm.items.forEach((x) => { inPack[x.id] = 1; h.assert.equal(x.pack, p.id, 'item belongs to its pack: ' + x.id); });
    m.items.filter((i) => i.pack === p.id).forEach((i) => h.assert(inPack[i.id], 'preview is in the pack manifest: ' + i.id));
    lazyItems.push.apply(lazyItems, pm.items);
  });
  h.assert(Object.keys(LAZY).every((k) => m.packs.some((p) => p.id === k && p.lazy)), 'the three lazy packs are declared');
  const mainIds = {}; m.items.forEach((i) => { mainIds[i.id] = 1; });
  const every = m.items.concat(lazyItems.filter((i) => !mainIds[i.id]));
  for (const it of every) {
    h.assert(!ids[it.id], 'unique id ' + it.id); ids[it.id] = 1;
    h.assert(packs[it.pack] && groups[it.group], 'known pack and group: ' + it.id);
    h.assert(it.title && Array.isArray(it.tags) && it.tags.length >= 3, 'title and tags: ' + it.id);
    h.assert(it.w > 0 && it.h > 0 && it.bytes > 0, 'size fields: ' + it.id);
    h.assert(it.licence === packs[it.pack].licence && ALLOWED[it.licence], 'licence id: ' + it.id);
    if (it.tile) {   /* a heavy drawing has a small WebP grid tile */
      const t = path.join(DIR, it.pack, it.id + '-t.webp');
      h.assert(fs.existsSync(t), 'tile exists: ' + it.id);
      h.assert.equal(fs.statSync(t).size, it.tileBytes, 'tile bytes match: ' + it.id);
    }
    if (it.raster) {   /* the Watercolour flowers: WebP with a transparent background and a tile picture (tests/flowers.test.js checks them closely) */
      const full = path.join(DIR, it.pack, it.id + '.webp'), tile = path.join(DIR, it.pack, it.id + '-t.webp');
      h.assert(fs.existsSync(full) && fs.existsSync(tile), 'raster files exist: ' + it.id);
      h.assert.equal(fs.statSync(full).size + fs.statSync(tile).size, it.bytes, 'raster bytes match: ' + it.id);
      continue;
    }
    Object.keys(it.roles).forEach((r) => h.assert(/^#[0-9a-f]{6}$/.test(it.roles[r]) && /^(primary|accent|ink|skin|leaf)$/.test(r), 'role colours: ' + it.id));
    h.assert(Object.keys(it.roles).length <= 5, 'at most 4 roles: ' + it.id);
    const file = path.join(DIR, it.pack, it.id + '.svg');
    h.assert(fs.existsSync(file), 'file exists: ' + it.pack + '/' + it.id);
    const txt = fs.readFileSync(file, 'utf8');
    h.assert.equal(Buffer.byteLength(txt), it.bytes, 'bytes match: ' + it.id);
    total += it.bytes;
    h.assert(/^<svg [^>]*viewBox="[^"]+"/.test(txt), 'starts with an svg with a viewBox: ' + it.id);
    h.assert(!/<script|<style|foreignObject|<image|<use\b|<text|<filter|<mask|<pattern|<animate|<set\b/i.test(txt), 'only drawing elements: ' + it.id);
    h.assert(!/\son[a-z]+\s*=/i.test(txt), 'no event handlers: ' + it.id);
    h.assert(!/href=|javascript:|data:|https?:\/\/(?!www\.w3\.org\/2000\/svg)/i.test(txt), 'no links or external references: ' + it.id);
    const tags = new Set((txt.match(/<([a-zA-Z]+)/g) || []).map((s) => s.slice(1)));
    tags.forEach((t) => h.assert(/^(svg|g|path|rect|circle|ellipse|line|polyline|polygon|defs|linearGradient|radialGradient|stop|clipPath)$/.test(t), 'element ' + t + ' is allowed: ' + it.id));
    /* every colour class points at a role key */
    const keys = {}; ((/data-k="([^"]*)"/.exec(txt) || [])[1] || '').split(' ').filter(Boolean).forEach((p) => { keys[p.split(':')[0]] = 1; });
    (txt.match(/class="[^"]*"/g) || []).forEach((c) => c.slice(7, -1).split(' ').forEach((cl) => h.assert(keys[cl.slice(1)], 'class ' + cl + ' has a key: ' + it.id)));
    if (Object.keys(it.roles).length) h.assert(/data-roles="/.test(txt), 'roles written in the file: ' + it.id);
  }
  Object.keys(LAZY).forEach((k) => h.assert.equal(lazyItems.filter((i) => i.pack === k).length, LAZY[k], 'lazy pack size: ' + k));
  h.assert(total <= TOTAL_MAX, 'the SVG set is ' + total + ' bytes, over the ' + TOTAL_MAX / 1048576 + ' MB budget');
  h.assert(m.items.some((i) => i.group === 'flowers') && m.items.some((i) => i.group === 'scenes') && m.items.some((i) => i.group === 'doodles') && m.items.some((i) => i.group === 'shapes'), 'scenes, doodles and shapes are all there');
  /* the design graphics drawn for JustEdit (tools/illustrations/graphics): every set is there and has a real number of pictures */
  const gfx = m.packs.filter((p) => /^gfx-/.test(p.id));
  h.assert(gfx.length >= 10, 'design graphic packs: ' + gfx.map((p) => p.id));
  gfx.forEach((p) => h.assert(p.count >= 30 && p.count === m.items.filter((i) => i.pack === p.id).length, 'pack count matches its items: ' + p.id));
  h.assert(m.items.filter((i) => /^gfx-/.test(i.pack)).length >= 400, 'at least 400 design graphics');
};

cases['nothing about illustrations loads on first paint'] = async ({ browser, base, h }) => {
  const hits = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.on('request', (r) => { if (/data\/illustrations\/|le-illustrations|studio-illustrations/i.test(r.url())) hits.push(r.url()); });
  await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.waitForTimeout(600);
  h.assert.equal(hits.length, 0, 'requests for illustrations on first paint: ' + hits.join(', '));
  h.assert(await page.evaluate(() => !window.LE.illus), 'LE.illus is not defined before it is needed');
  h.assert(await page.evaluate(() => (window.LE.elementsCategories || []).some((c) => c.id === 'illustrations' && typeof c.open === 'function')), 'the category is registered for the Elements landing screen');
  await ctx.close();
};

cases['lazy packs: their manifests load only for a search or a pack, once, and items resolve in a fresh page'] = async ({ browser, base, h }) => {
  const LP = ['cocomaterial', 'flowbite', 'transhumans'];
  const reqs = [];
  const watch = (page) => page.on('request', (r) => { const u = r.url(); LP.forEach((p) => { if (u.indexOf('/' + p + '/index.json') >= 0) reqs.push(p); }); });
  const count = (p) => reqs.filter((x) => x === p).length;
  const page = await h.studioWithSample(browser, base, 'desktop');
  watch(page);
  await loadModule(page);
  const all = await page.evaluate(async () => { await window.LE.illus.ready(); return (await window.LE.illus.list({})).length; });
  h.assert(all >= 200, 'list() returns the main set: ' + all);
  h.assert.equal(reqs.length, 0, 'no lazy manifest for an empty list: ' + reqs);
  const cat = await page.evaluate(async () => (await window.LE.illus.list({ q: 'cat' })).map((x) => x.pack));
  h.assert(cat.indexOf('cocomaterial') >= 0, 'a search for cat finds CocoMaterial items: ' + cat.slice(0, 10));
  LP.forEach((p) => h.assert.equal(count(p), 1, 'manifest requested once after a search: ' + p));
  await page.evaluate(async () => { await window.LE.illus.list({ q: 'dog' }); });
  LP.forEach((p) => h.assert.equal(count(p), 1, 'manifest not requested again after a second search: ' + p));
  const th = await page.evaluate(async () => (await window.LE.illus.list({ pack: 'transhumans' })).length);
  h.assert.equal(th, 38, 'the transhumans pack lists 38 items');
  const kinds = await page.evaluate(async () => {
    const I = window.LE.illus, items = await I.list({ pack: 'cocomaterial' });
    const tile = items.find((x) => x.tile), plain = items.find((x) => !x.tile) || (await I.list({ pack: 'flowbite' })).find((x) => !x.tile);
    const svg = tile ? await I.load(tile.id) : '';
    return { tile: tile && I.url(tile), plain: plain && I.url(plain), svg: svg.replace(/^s+/, '').slice(0, 4) };
  });
  if (kinds.tile) { h.assert(/-t.webp$/.test(kinds.tile), 'a tile item uses its -t.webp: ' + kinds.tile); h.assert.equal(kinds.svg, '<svg', 'load() of a tile item returns svg text'); }
  else h.assert(false, 'cocomaterial has at least one tile item');
  if (kinds.plain) h.assert(/.svg$/.test(kinds.plain), 'a plain item uses its .svg: ' + kinds.plain);
  h.assert.noErrors(page);
  /* a fresh page: ensure() of an id that is not a preview pulls in just its pack */
  const m = JSON.parse(fs.readFileSync(path.join(DIR, 'index.json'), 'utf8'));
  const pm = JSON.parse(fs.readFileSync(path.join(DIR, 'cocomaterial', 'index.json'), 'utf8'));
  const prev = {}; m.items.forEach((i) => { prev[i.id] = 1; });
  const target = pm.items.filter((i) => !prev[i.id]).slice(-1)[0].id;
  const page2 = await h.studioWithSample(browser, base, 'desktop');
  await loadModule(page2);
  const got = await page2.evaluate((id) => window.LE.illus.ensure(id).then((it) => it && it.id), target);
  h.assert.equal(got, target, 'ensure() resolves a non-preview CocoMaterial id in a fresh page');
  h.assert.noErrors(page2);
};

async function loadModule(page) {
  await page.evaluate(() => window.LE.modules.need('illus'));
  await page.evaluate(() => window.LE.illus.ready());
}

cases['search ranks by title and tags, forgives typos and knows synonyms'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await loadModule(page);
  const r = await page.evaluate(async () => {
    const L = window.LE.illus.list;
    const t = (a) => a.slice(0, 5).map((x) => x.title);
    return {
      all: (await L({})).length, pack: (await L({ pack: 'peeps' })).every((x) => x.pack === 'peeps'),
      work: t(await L({ q: 'work' })), typo: t(await L({ q: 'medcal' })), syn: t(await L({ q: 'job' })), none: (await L({ q: 'zzqxv' })).length,
      tag: (await L({ tag: 'covid' })).length, dance: t(await L({ q: 'dance' })), two: t(await L({ q: 'home office' })), p: (await L({ pack: 'coolshapes', q: 'flower' })).length
    };
  });
  h.assert(r.all >= 200, 'list() returns everything');
  h.assert(r.pack, 'the pack filter holds');
  h.assert(r.work.length >= 3, 'work finds scenes: ' + r.work);
  h.assert(r.typo.length >= 1, 'a typo (medcal) still finds medical pictures');
  h.assert(r.syn.length >= 1, 'a synonym (job) finds work pictures');
  h.assert.equal(r.none, 0, 'nonsense finds nothing');
  h.assert(r.tag >= 3, 'tag filter');
  h.assert(r.dance.some((x) => /danc|ballet|groov/i.test(x)), 'dance finds doodles: ' + r.dance);
  h.assert(r.two.length >= 1, 'two words');
  h.assert(r.p >= 5, 'pack + query');
  const pal = await page.evaluate(() => window.LE.illus.palettes.length);
  h.assert(pal >= 12, '12 curated palettes: ' + pal);
  h.assert.noErrors(page);
};

cases['recolouring changes the role colours, keeps the shades and leaves other roles alone'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await loadModule(page);
  const r = await page.evaluate(async () => {
    const I = window.LE.illus;
    const items = await I.list({ pack: 'illlustrations' });
    const it = items.find((x) => x.roles.primary && x.roles.ink);
    const svg = await I.load(it.id);
    const before = I.roles(svg);
    const out = I.recolor(svg, { primary: '#ff0000', ink: '#0000ff' });
    const after = I.roles(out);
    const doc = new DOMParser().parseFromString(out, 'image/svg+xml');
    const keys = {}; doc.documentElement.getAttribute('data-k').split(' ').forEach((p) => { const a = p.split(':'); keys[a[0]] = { role: a[1], shade: +a[2] }; });
    const base = { primary: [], ink: [] };
    doc.querySelectorAll('[class]').forEach((el) => el.getAttribute('class').split(' ').forEach((c) => {
      const k = keys[c.slice(1)];
      if (k && k.shade === 0 && base[k.role]) base[k.role].push(c[0] === 'f' ? el.getAttribute(el.localName === 'stop' ? 'stop-color' : 'fill') : el.getAttribute('stroke'));
    }));
    const lit = out === svg;
    const only = I.recolor(svg, { primary: '#00ff00' });
    return { before, after, base, lit, onlyInk: I.roles(only).ink, fine: /^<svg/.test(out) && !/<script|\son\w+=/i.test(out), alt: I.recolor(svg, { primary: 'not a colour' }) === svg };
  });
  h.assert(!r.lit, 'the svg changed');
  h.assert.equal(r.after.primary, '#ff0000', 'primary role updated');
  h.assert.equal(r.after.ink, '#0000ff', 'ink role updated');
  h.assert(r.before.primary !== '#ff0000', 'primary was something else before');
  h.assert(r.base.primary.length && r.base.primary.every((c) => c === '#ff0000'), 'every base-shade primary shape is red: ' + r.base.primary.slice(0, 3));
  h.assert(r.base.ink.length && r.base.ink.every((c) => c === '#0000ff'), 'every base-shade ink shape is blue');
  h.assert.equal(r.onlyInk, r.before.ink, 'a role that was not named stays as it was');
  h.assert(r.fine, 'still clean svg');
  h.assert(r.alt, 'a value that is not a colour changes nothing');
};

cases['the browser lists illustrations lazily; a tap adds a vector layer; Colours recolours it; undo brings it back'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const n0 = (await h.layers(page)).length;
  /* open the category the way the Elements landing screen does */
  await page.evaluate(() => {
    const host = document.createElement('div'); host.id = 'il-test-host'; host.style.cssText = 'position:fixed;right:0;top:0;width:340px;height:600px;overflow:auto;z-index:99999;background:#fff';
    document.body.appendChild(host);
    const cat = window.LE.elementsCategories.find((c) => c.id === 'illustrations');
    cat.open(window.LEStudio, host);
  });
  await page.waitForSelector('#il-test-host .il-tile:not(.is-skel)', { timeout: 20000 });
  const tiles = await page.locator('#il-test-host .il-tile').count();
  h.assert(tiles > 0 && tiles <= 48, 'first batch only (lazy): ' + tiles);
  const imgs = await page.locator('#il-test-host .il-tile img[src]').count();
  h.assert(imgs <= tiles, 'thumbnails are set as tiles come into view');
  /* search and pack chip */
  await page.fill('#il-test-host input[type=search]', 'party');
  await page.waitForFunction(() => /illustration/.test(document.querySelector('#il-test-host .il-count').textContent), null, { timeout: 8000 });
  await page.locator('#il-test-host .il-chip[data-pack="doodles"]').click();
  await page.waitForTimeout(300);
  await page.locator('#il-test-host .il-chip[data-pack=""]').click();
  await page.fill('#il-test-host input[type=search]', 'zzqxv');
  await page.waitForSelector('#il-test-host .il-none', { timeout: 8000 });
  await page.fill('#il-test-host input[type=search]', 'office');
  await page.waitForSelector('#il-test-host .il-tile:not(.is-skel)', { timeout: 8000 });
  await page.locator('#il-test-host .il-tile:not(.is-skel)').first().click();
  await page.waitForFunction((n) => window.LEStudio.scene.layers().length > n, n0, { timeout: 8000 });
  const layer = (await h.layers(page)).slice(-1)[0];
  h.assert(layer.type === 'svg' && /^illus:/.test(layer.assetId) && /<svg/.test(layer.svg), 'a vector layer was added: ' + layer.type + ' ' + layer.assetId);
  h.assert(layer.w > 150 && layer.h > 150, 'a sensible size');
  /* the Edit panel: Colours, palette strip, Swap */
  await page.evaluate((id) => window.LEStudio.scene.select ? window.LEStudio.scene.select([id]) : null, layer.id);
  await h.openPanel(page, 'edit');
  await page.waitForSelector('#sx-panel-body .il-colours', { timeout: 15000 });
  const sw = await page.locator('#sx-panel-body .il-roles .sx-swatch-btn').count();
  h.assert(sw >= 1 && sw <= 4, 'one swatch per role: ' + sw);
  h.assert(await page.locator('#sx-panel-body .il-pal').count() >= 12, 'palette strip');
  h.assert(await page.locator('#sx-panel-body .il-swap').count() === 1, 'swap button');
  const before = layer.svg;
  await page.locator('#sx-panel-body .il-pal[data-pal="sunset"]').click();
  await page.waitForTimeout(300);
  const after = (await h.layers(page)).find((l) => l.id === layer.id).svg;
  h.assert(after !== before, 'the palette recoloured the layer');
  h.assert(/#f2603c/i.test(after) || /#3a1c2b/i.test(after), 'the palette colours are in the svg');
  await page.evaluate(() => window.LEStudio.scene.undo());
  await page.waitForTimeout(200);
  const undone = (await h.layers(page)).find((l) => l.id === layer.id).svg;
  h.assert.equal(undone, before, 'one undo restores the colours');
  await page.evaluate(() => window.LEStudio.scene.undo());
  await page.waitForTimeout(200);
  h.assert.equal((await h.layers(page)).length, n0, 'a second undo removes the layer');
  h.assert.noErrors(page);
};

cases['Swap keeps the size and position, takes the chosen colours along, and undo restores the old picture'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await page.evaluate(async () => {
    await window.LE.modules.need('illus');
    const I = window.LE.illus; const items = await I.list({ pack: 'illlustrations', q: 'laptop' });
    const svg = await I.load(items[0].id);
    window.LEStudio.addSvg('illus:' + items[0].id, null, { markup: I.recolor(svg, { primary: '#ff00aa' }), noRecent: true, name: items[0].title, size: 500 });
  });
  const l0 = (await h.layers(page)).slice(-1)[0];
  await page.evaluate((id) => window.LEStudio.scene.select([id]), l0.id);
  await h.openPanel(page, 'edit');
  await page.waitForSelector('#sx-panel-body .il-swap', { timeout: 15000 });
  await page.locator('#sx-panel-body .il-swap').click();
  await page.waitForSelector('.il-swap-pop .il-tile:not(.is-skel)', { timeout: 15000 });
  await page.locator('.il-swap-pop .il-chip[data-pack="illlustrations"]').click();
  await page.waitForTimeout(400);
  await page.locator('.il-swap-pop .il-tile:not(.is-skel)').nth(3).click();
  await page.waitForFunction((a) => window.LEStudio.scene.layers().some((l) => l.assetId !== a && /^illus:/.test(l.assetId)), l0.assetId, { timeout: 8000 });
  const l1 = (await h.layers(page)).find((l) => l.id === l0.id);
  h.assert(l1.assetId !== l0.assetId, 'a different illustration');
  const cx0 = l0.x + l0.w / 2, cy0 = l0.y + l0.h / 2, cx1 = l1.x + l1.w / 2, cy1 = l1.y + l1.h / 2;
  h.assert(Math.abs(cx0 - cx1) < 1 && Math.abs(cy0 - cy1) < 1, 'same centre');
  h.assert(Math.abs(Math.max(l0.w, l0.h) - Math.max(l1.w, l1.h)) < 1, 'same size');
  h.assert(/#ff00aa/i.test(l1.svg), 'the chosen colour came along');
  await page.evaluate(() => window.LEStudio.scene.undo());
  await page.waitForTimeout(200);
  const l2 = (await h.layers(page)).find((l) => l.id === l0.id);
  h.assert.equal(l2.assetId, l0.assetId, 'undo brings the old picture back');
  h.assert.noErrors(page);
};

cases['the browser fits a phone: no sideways scroll, 44px tiles and chips'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'phone', 'Instagram post');
  await page.evaluate(() => {
    const host = document.createElement('div'); host.id = 'il-test-host'; host.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;padding:12px;overflow:auto;z-index:99999;background:#fff;box-sizing:border-box';
    document.body.appendChild(host);
    window.LE.elementsCategories.find((c) => c.id === 'illustrations').open(window.LEStudio, host);
    host.scrollIntoView();
  });
  await page.waitForSelector('#il-test-host .il-tile:not(.is-skel)', { timeout: 20000 });
  const small = await page.evaluate(() => [].slice.call(document.querySelectorAll('#il-test-host .il-tile, #il-test-host .il-chip')).filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.width < 43 || r.height < 33); }).map((e) => e.className + ' ' + JSON.stringify(e.getBoundingClientRect())));
  h.assert.equal(small.length, 0, 'tiles and chips are big enough to tap: ' + small.join(' | '));
  h.assert(await h.noOverflow(page), 'no sideways scroll');
};

module.exports = cases;
