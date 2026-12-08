'use strict';
/* Template catalog (docs/TEMPLATE-CATALOG.md): the builder (deterministic, content-addressed, news, retention), the client
   (pointer with no-store, only changed shards on a version bump, sha256 checks with the last good catalog kept, offline from
   the stored catalog, index.json as the last fallback, new templates in an open gallery without a reload) and the worker
   routes (pointer network-first, shards cache-first). Catalog versions are built into temp folders with the real builder
   from the real index.json and served by route interception. */
const fs = require('fs');
const os = require('os');
const http = require('http');
const path = require('path');
const build = require('../scripts/build.js');
const CAT = require('../scripts/build-template-catalog.js');

const ROOT = build.ROOT;
const GALLERY = path.join(ROOT, 'assets', 'data', 'templates', 'gallery');
const NEW_ID = 'zz-catalog-new';
const cases = {};

/* Two published versions in one folder, as a real publish leaves it: v1, then v2 with one wedding template added.
   Returns both pointers and a reader for any file of the folder. */
function versions() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'le-tplcat-'));
  const ix = JSON.parse(fs.readFileSync(path.join(GALLERY, 'index.json'), 'utf8'));
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(ix));
  const v1 = CAT.build({ dir, now: '2026-11-01T00:00:00.000Z', quiet: true });
  const base = ix.templates.find((t) => t.cats[0] === 'wedding');
  const copy = Object.assign({}, base, { id: NEW_ID, name: 'Catalog test wedding', feat: undefined });
  delete copy.feat;
  ix.templates.push(copy);
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(ix));
  const v2 = CAT.build({ dir, now: '2026-11-20T00:00:00.000Z', quiet: true });
  return { dir, v1, v2, base, read: (rel) => fs.readFileSync(path.join(dir, rel)) };
}

/* A studio page whose catalog requests are answered from `state` (pointer: which version; shards: that folder; bad: paths
   answered with damaged bytes; offline: refuse catalog requests). Every catalog fetch is logged with its cache mode. */
async function studio(browser, base, state) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, serviceWorkers: 'block', colorScheme: 'light' });
  await ctx.addInitScript(() => {
    window.__catLog = [];
    const f = window.fetch;
    window.fetch = function (u, init) {
      const url = String(u && u.url || u);
      if (/templates\/gallery\/(catalog|index\.json)/.test(url)) window.__catLog.push({ url: url.replace(/^.*\/gallery\//, ''), cache: (init && init.cache) || 'default' });
      return f.apply(this, arguments);
    };
  });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  page.served = [];
  await page.route(/\/assets\/data\/templates\/gallery\/(catalog\.json|catalog\/[^?]+|index\.json)(\?.*)?$/, (route) => {
    const rel = new URL(route.request().url()).pathname.replace(/^.*\/gallery\//, '');
    if (state.offline || (rel !== 'index.json' && state.noCatalog)) return route.abort('internetdisconnected');
    if (rel === 'index.json') return route.continue();
    page.served.push(rel);
    if (rel === 'catalog.json') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(state.pointer) });
    if (state.bad && state.bad.includes(rel)) return route.fulfill({ status: 200, contentType: 'application/json', body: state.read(rel).toString('utf8').replace(/"name":"/, '"name":"X') });
    let buf;
    try { buf = state.read(rel); } catch (e) { return route.fulfill({ status: 404, body: 'Not found' }); }
    return route.fulfill({ status: 200, contentType: 'application/json', body: buf });
  });
  /* The added template borrows its design and thumbnail from the one it was copied from. */
  await page.route(new RegExp('/gallery/(t|previews)/' + NEW_ID + '\\.(json|webp)'), (route) => {
    const u = new URL(route.request().url());
    return route.fulfill({ path: path.join(GALLERY, u.pathname.indexOf('/t/') >= 0 ? 't' : 'previews', state.base.id + (u.pathname.endsWith('.json') ? '.json' : '.webp')) });
  });
  await page.goto(base + '/studio/', { waitUntil: 'load' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LE && window.LE.modules);
  await page.evaluate(() => window.LE.modules.need('templates'));
  return { ctx, page };
}
const log = (page) => page.evaluate(() => window.__catLog.splice(0));
const shardPaths = (p) => p.shards.map((s) => s.path);

cases['builder: deterministic, content-addressed, news for the added template, previous shards kept one publish'] = async ({ h }) => {
  const { dir, v1, v2, read } = versions();
  try {
    h.assert(/^[a-f0-9]{16}$/.test(v1.version) && v1.version !== v2.version, 'a new version for new content');
    v2.shards.forEach((s) => {
      h.assert(new RegExp('^catalog/' + s.name + '\\.' + s.sha256.slice(0, 12) + '\\.json$').test(s.path), 'hash in the name: ' + s.path);
      h.assert.equal(require('crypto').createHash('sha256').update(read(s.path)).digest('hex'), s.sha256, 'sha256 of ' + s.path);
      h.assert(s.bytes <= CAT.MAX_SHARD, 'size limit');
    });
    const changed = v2.shards.filter((s) => !shardPaths(v1.pointer).includes(s.path)).map((s) => s.name).sort();
    h.assert.equal(changed.join(','), 'items-wedding,order', 'only the wedding items and the order changed: ' + changed);
    h.assert.equal(JSON.stringify(v2.news.added), JSON.stringify([NEW_ID]), 'news names the added template');
    h.assert.equal(v2.pointer.count, v1.pointer.count + 1, 'count');
    /* Same input, same bytes: publishedAt does not move. */
    const before = read('catalog.json').toString();
    const again = CAT.build({ dir, now: '2027-01-01T00:00:00.000Z', quiet: true });
    h.assert.equal(again.written, 0, 'nothing rewritten');
    h.assert.equal(read('catalog.json').toString(), before, 'pointer byte for byte the same');
    /* v1's shards stay one more publish (an edge may still serve its pointer), then go. */
    const files = () => fs.readdirSync(path.join(dir, 'catalog')).map((n) => 'catalog/' + n);
    h.assert(shardPaths(v1.pointer).every((p) => files().includes(p)), 'previous shards kept');
    const ix = JSON.parse(read('index.json'));
    ix.templates = ix.templates.filter((t) => t.id !== NEW_ID);
    ix.templates[0].name = 'Renamed for the test';
    fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(ix));
    const v3 = CAT.build({ dir, now: '2026-11-21T00:00:00.000Z', quiet: true });
    const kept = new Set(shardPaths(v3.pointer).concat(shardPaths(v2.pointer)));
    h.assert(files().every((f) => kept.has(f)) && [...kept].every((f) => files().includes(f)), 'exactly v3 + v2 shards on disk');
    h.assert(!v3.news || !v3.news.added.includes(NEW_ID), 'a removed template leaves the news');
    CAT.verify({ dir });
    fs.appendFileSync(path.join(dir, v3.pointer.shards[0].path), ' ');
    let threw = false;
    try { CAT.verify({ dir }); } catch (e) { threw = /does not match/.test(e.message); }
    h.assert(threw, 'verify refuses a shard that does not match its sha256');
    /* The repository's own catalog is current and valid. */
    const live = CAT.verify();
    h.assert.equal(live.count, JSON.parse(fs.readFileSync(path.join(GALLERY, 'index.json'), 'utf8')).templates.length, 'committed catalog matches index.json');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
};

cases['online: pointer with no-store, then only the changed shards; the open gallery shows the new template without a reload'] = async ({ browser, base, h }) => {
  const V = versions();
  const state = { pointer: V.v1.pointer, read: V.read, base: V.base };
  const { ctx, page } = await studio(browser, base, state);
  try {
    const first = await page.evaluate(() => window.LE.templates.index().then((ix) => ({ n: ix.count, cat: window.LE.templates.catalog() })));
    h.assert.equal(first.cat.version, V.v1.version, 'catalog v1 in use');
    h.assert.equal(first.n, V.v1.pointer.count, 'all templates');
    let l = await log(page);
    const ptr = l.filter((x) => x.url === 'catalog.json');
    h.assert(ptr.length >= 1 && ptr.every((x) => x.cache === 'no-store'), 'pointer fetched with no-store: ' + JSON.stringify(ptr));
    h.assert(!l.some((x) => x.url === 'index.json'), 'index.json not needed');
    h.assert.equal(l.filter((x) => /^catalog\//.test(x.url)).length, V.v1.pointer.shards.length, 'every shard once on first use');
    /* The gallery open (it checks the pointer behind the stored list). */
    await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Test'));
    await page.evaluate(() => window.LEStudio.openPanel('design', {}));
    await page.waitForSelector('#sx-panel-body .tpg-card', { timeout: 20000 });
    h.assert(!(await page.$('#sx-panel-body .tpg-new')), 'no pill without news');
    await log(page);
    /* Publish v2. */
    state.pointer = V.v2.pointer;
    const r = await page.evaluate(() => window.LE.templateCatalog.refresh({ force: true }));
    h.assert(r.changed && r.version === V.v2.version, 'v2 installed: ' + JSON.stringify(r));
    l = await log(page);
    const got = l.filter((x) => /^catalog\//.test(x.url)).map((x) => x.url).sort();
    const want = V.v2.pointer.shards.filter((s) => !shardPaths(V.v1.pointer).includes(s.path)).map((s) => s.path).sort();
    h.assert.equal(JSON.stringify(got), JSON.stringify(want), 'only the changed shards downloaded');
    h.assert.equal(r.downloaded, want.length, 'downloaded count');
    await page.waitForSelector('#sx-panel-body .tpg-new', { timeout: 5000 });
    h.assert.equal((await page.textContent('#sx-panel-body .tpg-new')).trim(), '1 new template', 'the pill');
    h.assert(!(await page.$('#sx-panel-body .tpg-card[data-tpl="' + NEW_ID + '"]')), 'the view was not redrawn under the person');
    await page.click('#sx-panel-body .tpg-new');
    await page.waitForSelector('#sx-panel-body .tpg-card[data-tpl="' + NEW_ID + '"]', { timeout: 10000 });
    h.assert.equal(await page.$$eval('#sx-panel-body .tpg-card', (n) => n.length), 1, 'the New chip lists the added template');
    h.assert.equal(await page.textContent('#sx-panel-body .tpg-chip[aria-pressed="true"]').then((t) => t.trim()), 'New', 'New chip selected');
    const ix = await page.evaluate(() => window.LE.templates.index().then((x) => x.templates.map((t) => t.id)));
    h.assert(ix.includes(NEW_ID), 'LE.templates.index() has it (home and start screens read the same list)');
    /* Featured ranking comes from the order shard. */
    const feat = await page.evaluate(() => window.LE.templates.index().then((x) => x.templates.filter((t) => t.feat).sort((a, b) => a.feat - b.feat).map((t) => t.id)));
    h.assert.equal(feat[0], JSON.parse(V.read(V.v2.pointer.shards.find((s) => s.kind === 'order').path)).featured[0], 'featured order');
    /* Same pointer again: nothing downloaded. */
    const same = await page.evaluate(() => window.LE.templateCatalog.refresh({ force: true }));
    h.assert(!same.changed, 'unchanged');
    h.assert.equal((await log(page)).filter((x) => /^catalog\//.test(x.url)).length, 0, 'no shard for an unchanged version');
    h.assert.noErrors(page);
  } finally { await ctx.close(); fs.rmSync(V.dir, { recursive: true, force: true }); }
};

cases['a shard that does not match its sha256 is refused (asked again past caches) and the last good catalog stays'] = async ({ browser, base, h }) => {
  const V = versions();
  const state = { pointer: V.v1.pointer, read: V.read, base: V.base };
  const { ctx, page } = await studio(browser, base, state);
  try {
    await page.evaluate(() => window.LE.templates.index());
    const bad = V.v2.pointer.shards.find((s) => s.name === 'items-wedding').path;
    state.pointer = V.v2.pointer;
    state.bad = [bad];
    await log(page);
    const err = await page.evaluate(() => window.LE.templateCatalog.refresh({ force: true }).then(() => 'no error', (e) => String(e.message)));
    h.assert(/hash mismatch/.test(err), 'refused: ' + err);
    const l = await log(page);
    const tries = l.filter((x) => x.url === bad).map((x) => x.cache);
    h.assert.equal(JSON.stringify(tries), JSON.stringify(['default', 'reload']), 'asked once more with reload: ' + tries);
    const st = await page.evaluate(() => window.LE.templateCatalog.state());
    h.assert.equal(st.version, V.v1.version, 'still v1 in memory');
    h.assert(!(await page.evaluate((id) => window.LE.templates.index().then((x) => x.templates.some((t) => t.id === id)), NEW_ID)), 'no half update');
    /* What is stored is still v1, whole. */
    const stored = await page.evaluate(() => { window.LE.templateCatalog._reset(); return window.LE.templateCatalog.get().then((c) => ({ v: c.version, s: c.source })); });
    h.assert.equal(JSON.stringify(stored), JSON.stringify({ v: V.v1.version, s: 'cache' }), 'stored catalog is v1');
    /* A pointer that names a path outside catalog/ is refused before anything is fetched. */
    state.bad = null;
    state.pointer = JSON.parse(JSON.stringify(V.v2.pointer));
    state.pointer.shards[0].path = '../../../../assets/js/app.js';
    const err2 = await page.evaluate(() => window.LE.templateCatalog.refresh({ force: true }).then(() => 'no error', (e) => String(e.message)));
    h.assert(/bad shard path/.test(err2), 'path whitelist: ' + err2);
    h.assert(!(await log(page)).some((x) => /app\.js/.test(x.url)), 'nothing fetched for it');
    state.pointer = Object.assign({}, V.v2.pointer, { schema: 2 });
    const err3 = await page.evaluate(() => window.LE.templateCatalog.refresh({ force: true }).then(() => 'no error', (e) => String(e.message)));
    h.assert(/schema 2/.test(err3), 'unknown schema refused: ' + err3);
    h.assert.equal((await page.evaluate(() => window.LE.templateCatalog.state())).version, V.v1.version, 'still v1');
  } finally { await ctx.close(); fs.rmSync(V.dir, { recursive: true, force: true }); }
};

cases['offline: the stored catalog without a request; with nothing stored, index.json; the gallery draws either way'] = async ({ browser, base, h }) => {
  const V = versions();
  const state = { pointer: V.v1.pointer, read: V.read, base: V.base };
  const { ctx, page } = await studio(browser, base, state);
  try {
    await page.evaluate(() => window.LE.templates.index());
    await ctx.setOffline(true);
    state.offline = true;
    page.served.length = 0;
    await log(page);
    const r = await page.evaluate(() => { window.LE.templateCatalog._reset(); return window.LE.templateCatalog.get().then((c) => ({ v: c.version, s: c.source, n: c.data.templates.length })); });
    h.assert.equal(JSON.stringify(r), JSON.stringify({ v: V.v1.version, s: 'cache', n: V.v1.pointer.count }), 'stored v1 offline');
    const chk = await page.evaluate(() => window.LE.templateCatalog.refresh({ reason: 'panel' }));
    h.assert(chk.offline, 'no check while offline');
    h.assert.equal(page.served.length, 0, 'no catalog request offline');
    await ctx.setOffline(false);
  } finally { await ctx.close(); }
  /* A new device, catalog unreachable: index.json (the bundled list) still fills the gallery. */
  const st2 = { pointer: V.v1.pointer, read: V.read, base: V.base, noCatalog: true };
  const b = await studio(browser, base, st2);
  try {
    await b.page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Test'));
    await b.page.evaluate(() => window.LEStudio.openPanel('design', {}));
    await b.page.waitForSelector('#sx-panel-body .tpg-card', { timeout: 20000 });
    const s = await b.page.evaluate(() => window.LE.templates.catalog());
    h.assert.equal(s.source, 'legacy', 'index.json filled the gallery');
    h.assert.equal(await b.page.evaluate(() => window.LE.templates.index().then((x) => x.count)), V.v1.pointer.count, 'the whole list');
  } finally { await b.ctx.close(); fs.rmSync(V.dir, { recursive: true, force: true }); }
};

/* ---------- The worker's routes (its own server, as tests/pwa.test.js) ---------- */
cases['worker: the pointer is network-first (a publish is seen at once, the stored copy offline); shards are cache-first'] = async ({ browser, h }) => {
  const PTR = '/assets/data/templates/gallery/catalog.json';
  const live = JSON.parse(fs.readFileSync(path.join(GALLERY, 'catalog.json'), 'utf8'));
  const SHARD = '/assets/data/templates/gallery/' + live.shards[0].path;
  const override = {};
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p === '/sw.js') { res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(build.swSource({ version: 'cat-1', files: build.CRITICAL })); return; }
    if (override[p]) { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(override[p]); return; }
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(ROOT, p);
    if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404); res.end('Not found'); return; }
      const ext = path.extname(file);
      res.writeHead(200, { 'Content-Type': { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json' }[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(buf);
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const page = await h.open(browser, base, '/', 'desktop', { serviceWorkers: 'allow' });
  try {
    await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 30000 });
    const get = (u) => page.evaluate((u) => fetch(u).then((r) => r.text()), u);
    override[PTR] = '{"v":"A"}';
    h.assert.equal(await get(PTR), '{"v":"A"}', 'pointer A');
    override[PTR] = '{"v":"B"}';
    h.assert.equal(await get(PTR), '{"v":"B"}', 'a plain fetch sees the new pointer at once (not stale-while-revalidate)');
    await page.waitForTimeout(400);
    const s1 = await get(SHARD);
    h.assert.equal(s1, fs.readFileSync(path.join(GALLERY, live.shards[0].path), 'utf8'), 'shard served');
    await page.waitForTimeout(400);
    override[SHARD] = 'changed under the same name';
    h.assert.equal(await get(SHARD), s1, 'shard from the cache, never revalidated');
    await page.context().setOffline(true);
    h.assert.equal(await get(PTR), '{"v":"B"}', 'offline: the last pointer from the cache');
    await page.context().setOffline(false);
  } finally { await page.context().close(); server.close(); }
};

module.exports = cases;
