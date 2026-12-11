'use strict';
/* The stock gallery (le-studio-stock.js): the JustEdit collection first and offline, connected libraries only on a search,
   the wide overlay, the lightbox with edit-before-insert, one-step inserts, the connect guides and their Verify button.
   The manifest is mocked (120 entries over the committed sample photos) and every online host is mocked. */
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-expose-headers': 'X-Ratelimit-Limit, X-Ratelimit-Remaining, Retry-After'
};
const POOL = ['arch-01', 'arch-02', 'arch-03', 'arch-04', 'books-01', 'books-02', 'books-03', 'books-04', 'garden-01', 'garden-02', 'garden-03', 'garden-04'];
const CATS = ['food', 'interiors', 'pets', 'architecture'];
function manifest(n) {
  const images = [];
  for (let i = 0; i < n; i++) {
    const f = 'assets/photos/collage/' + POOL[i % POOL.length] + '.jpg';
    const cat = CATS[i % CATS.length];
    const shape = i % 3;
    images.push({ id: cat + '-' + String(i).padStart(3, '0'), cat, file: f, thumb: f, w: shape === 0 ? 1400 : shape === 1 ? 1000 : 1200, h: shape === 0 ? 1000 : shape === 1 ? 1400 : 1200,
      alt: (cat === 'pets' ? 'Golden retriever on a linen sofa' : cat === 'food' ? 'Espresso and croissant on marble' : 'Quiet room with warm light') + ' ' + i,
      tags: cat === 'pets' ? ['dog', 'sofa'] : cat === 'food' ? ['coffee', 'breakfast'] : ['calm', 'light'] });
  }
  return JSON.stringify({ version: 1, images });
}
async function jpeg(page) {
  const b64 = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 640; c.height = 480;
    const x = c.getContext('2d'); x.fillStyle = '#7f9fb5'; x.fillRect(0, 0, 640, 480); x.fillStyle = '#e0a050'; x.fillRect(120, 90, 300, 220);
    return c.toDataURL('image/jpeg', 0.8).split(',')[1];
  });
  return Buffer.from(b64, 'base64');
}
function pexelsBody(page) {
  const photos = [];
  for (let i = 0; i < 24; i++) photos.push({ id: 1000 + (page - 1) * 24 + i, width: 1600, height: 1067, url: 'https://www.pexels.com/photo/' + i + '/', photographer: 'Pex Person ' + i, photographer_url: 'https://www.pexels.com/@pex' + i, avg_color: '#8899AA', alt: 'Ocean ' + i,
    src: { medium: 'https://images.pexels.com/m' + i + '.jpg', large: 'https://images.pexels.com/l' + i + '.jpg', large2x: 'https://images.pexels.com/x' + i + '.jpg', tiny: 'https://images.pexels.com/t' + i + '.jpg' } });
  return JSON.stringify({ total_results: 100, photos });
}
/* The studio with the sample scene, the manifest mocked from the first request (templates and makers may read it early). */
async function studioMocked(browser, base, h, viewport, onManifest) {
  const page = await h.open(browser, base, '/404-not-a-page', viewport || 'desktop');
  await page.route(/\/assets\/data\/stock-local\.json(\?.*)?$/, onManifest);
  page.errors.length = 0;
  await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(() => window.LEStudio.useSample());
  await page.waitForFunction(() => window.LEStudio.scene.layers().length > 0);
  await page.waitForTimeout(300);
  return page;
}
/* cfg: { keys, n, sources } */
async function setup(browser, base, h, viewport, cfg) {
  cfg = cfg || {};
  const page = await studioMocked(browser, base, h, viewport, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: cfg.images ? JSON.stringify({ version: 1, images: cfg.images }) : manifest(cfg.n == null ? 120 : cfg.n) }));
  const st = { calls: [], pexels: { status: 200 }, abort: false };
  const img = await jpeg(page);
  await page.route(/^https:\/\/(api\.openverse\.org|pixabay\.com|api\.pexels\.com|images\.pexels\.com|api\.unsplash\.com|images\.unsplash\.com)\//, (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const url = new URL(req.url());
    st.calls.push({ host: url.hostname, path: url.pathname, q: url.searchParams, headers: req.headers() });
    if (st.abort) return route.abort('failed');
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body), headers: CORS });
    if (url.hostname === 'api.pexels.com') return st.pexels.status !== 200 ? json(st.pexels.status, { error: 'nope' }) : json(200, pexelsBody(Number(url.searchParams.get('page') || 1)));
    if (url.pathname === '/v1/images/') return json(200, { result_count: 1, page: 1, results: [{ id: 'ov-1', title: 'Old map', url: 'https://api.openverse.org/img/1.jpg', thumbnail: 'https://api.openverse.org/thumb/1.jpg', creator: 'Archive', license: 'by', width: 800, height: 600, foreign_landing_url: 'https://example.org/1', attribution: '"Old map" by Archive is licensed under CC BY 2.0.' }] });
    if (url.hostname === 'pixabay.com' && url.pathname === '/api/') return json(200, { total: 1, totalHits: 1, hits: [] });
    if (url.hostname === 'api.unsplash.com') return json(200, { total: 0, results: [] });
    return route.fulfill({ status: 200, contentType: 'image/jpeg', body: img, headers: CORS });
  });
  await page.evaluate((c) => { localStorage.removeItem('le-stock-favs'); localStorage.removeItem('le-stock-recent'); localStorage.setItem('le-stock-sources', JSON.stringify(c.sources || {})); if (c.consent === '') localStorage.removeItem('le-online-libs'); else localStorage.setItem('le-online-libs', JSON.stringify(c.consent || 'allow')); LE.stock && LE.stock.setKeys(c.keys || { pixabay: '', pexels: '', unsplash: '' }); }, cfg).catch(() => {});
  await h.need(page, ['stock', 'collage', 'stockui']);
  await page.evaluate((c) => { LE.stock.setKeys(c.keys || { pixabay: '', pexels: '', unsplash: '' }); }, cfg);
  return { page, st };
}
const searches = (st, host) => st.calls.filter((c) => c.host === host && /\/v1\/images\/$|\/api\/$|\/search/.test(c.path));
/* Photos › Free photos opens on collection tiles; the first tile is every photo (with the sources and collections as chips). */
async function openInline(page, h) {
  await h.openPanel(page, 'uploads', { tab: 'stock' });
  await page.waitForSelector('#sx-panel-body .pk-tile[data-id="all"], .lsg.is-inline .lsg-tile');
  if (await page.locator('#sx-panel-body .pk-tile[data-id="all"]').count()) await page.click('#sx-panel-body .pk-tile[data-id="all"]');
  await page.waitForSelector('.lsg.is-inline .lsg-tile');
  /* The kit's drill-in slides the page 24 px in from the right (clipped by the panel); measure once it has landed. */
  await page.waitForFunction(() => !document.getAnimations().some((a) => a.playState === 'running' && a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('#sx-panel-body')), null, { timeout: 5000 }).catch(() => {});
}
async function openWide(page) {
  await page.evaluate(() => LEStudioStock.open({ c: window.LEStudio }));
  await page.waitForSelector('.lsg-ov.is-on .lsg-tile');
}
const tiles = (page, scope) => page.$$eval((scope || '') + ' .lsg-tile', (t) => t.length);
async function lightboxFirst(page, scope) {
  await page.click((scope || '.lsg-ov') + ' .lsg-tile >> nth=0 >> .lsg-open');
  await page.waitForSelector('.lsg-lb.is-ready', { timeout: 10000 });
}

const cases = {};

cases['the JustEdit collection comes first, pages in, and makes no third-party request'] = async ({ browser, base, h }) => {
  const { page, st } = await setup(browser, base, h, 'desktop', { keys: { pexels: 'PEXKEY-aaaa5678' } });
  await openInline(page, h);
  h.assert.equal(await tiles(page, '.lsg.is-inline'), 48, 'first page of the collection');
  const chips = await page.$$eval('.lsg-srcs .lsg-chip', (b) => b.map((x) => x.dataset.src));
  h.assert.equal(chips.slice(0, 2).join(), 'all,justedit', 'JustEdit first');
  h.assert(chips.includes('pexels') && chips.includes('unsplash'), 'online libraries listed');
  await openWide(page);
  await page.locator('.lsg-ov .lsg-sentinel').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelectorAll('.lsg-ov .lsg-tile').length >= 96, null, { timeout: 8000 });
  h.assert.equal(st.calls.length, 0, 'browsing without a search never calls a provider, even with a key');
  /* Justified rows fill the width. */
  const fill = await page.evaluate(() => { const g = document.querySelector('.lsg-ov .lsg-grid'); const r = [...g.querySelectorAll('.lsg-r:not(.is-last)')][1]; const t = [...r.children]; return { w: g.clientWidth, right: t[t.length - 1].getBoundingClientRect().right - g.getBoundingClientRect().left, hs: [...new Set(t.map((x) => x.offsetHeight))].length }; });
  h.assert(Math.abs(fill.right - fill.w) <= 3 && fill.hs === 1, 'row fills the width at one height: ' + JSON.stringify(fill));
  h.assert.noErrors(page);
};

cases['search, collections, orientation and favourites filter the collection'] = async ({ browser, base, h }) => {
  const { page, st } = await setup(browser, base, h, 'desktop', { sources: { openverse: false } });
  await openWide(page);
  await page.fill('.lsg-bigsearch input', 'golden retriever');
  /* results arrive as you type (online libraries after a short pause) */
  await page.waitForFunction(() => document.querySelectorAll('.lsg-ov .lsg-tile').length === 30);
  h.assert((await page.$$eval('.lsg-ov .lsg-tile', (t) => t.map((x) => x.dataset.key))).every((k) => /^le:pets-/.test(k)), 'only pets');
  h.assert(await page.isVisible('.lsg-notice.is-tip'), 'suggests connecting a library');
  await page.fill('.lsg-bigsearch input', '');
  /* results arrive as you type (online libraries after a short pause) */
  await page.click('.lsg-side [data-cat="food"]');
  await page.waitForFunction(() => document.querySelectorAll('.lsg-ov .lsg-tile').length === 30);
  await page.click('.lsg-orient button:has-text("Landscape")');
  await page.waitForFunction(() => document.querySelectorAll('.lsg-ov .lsg-tile').length > 0 && document.querySelectorAll('.lsg-ov .lsg-tile').length < 30);
  const ok = await page.evaluate(() => [...document.querySelectorAll('.lsg-ov .lsg-tile')].every((t) => t.offsetWidth > t.offsetHeight));
  h.assert(ok, 'landscape tiles only');
  await page.hover('.lsg-ov .lsg-tile >> nth=0');
  await page.click('.lsg-ov .lsg-tile >> nth=0 >> .lsg-fav');
  const fav = await page.evaluate(() => JSON.parse(localStorage.getItem('le-stock-favs')));
  h.assert(fav.length === 1 && /^le:food-/.test(fav[0].key) && !('hit' in fav[0]), 'favourite stored on this device');
  await page.click('.lsg-side [data-view="favs"]');
  await page.waitForFunction(() => document.querySelectorAll('.lsg-ov .lsg-tile').length === 1);
  h.assert.equal(st.calls.length, 0, 'no network');
  h.assert.noErrors(page);
};

cases['lightbox: keyboard navigation, details, then edit and add as one undo step'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h);
  await openWide(page);
  await lightboxFirst(page);
  const k0 = await page.evaluate(() => document.querySelector('.lsg-lb-pos').textContent);
  h.assert(/^1 of /.test(k0), 'position: ' + k0);
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => /^2 of/.test(document.querySelector('.lsg-lb-pos').textContent));
  await page.keyboard.press('ArrowLeft');
  await page.waitForFunction(() => /^1 of/.test(document.querySelector('.lsg-lb-pos').textContent));
  h.assert(/No credit needed/.test(await page.textContent('.lsg-attr')), 'credit line');
  h.assert(/JustEdit library/.test(await page.textContent('.lsg-dls')), 'licence row');
  await page.click('.lsg-lb-tabs [data-tab="edit"]');
  await page.click('.lsg-aspects button:has-text("Square")');
  await page.waitForSelector('.lsg-crop:not([hidden])');
  const box = await page.evaluate(() => { const r = document.querySelector('.lsg-crop').getBoundingClientRect(); return Math.abs(r.width - r.height) < 2; });
  h.assert(box, 'square crop frame');
  await page.click('button[aria-label="Rotate right"]');
  await page.click('.lsg-look:has-text("Mono")');
  await page.waitForTimeout(150);
  const before = await h.doc(page);
  const undo0 = await page.evaluate(() => window.LEStudio.scene._hist.undo.length);
  await page.click('.lsg-lb [data-act="add"]');
  await page.waitForFunction((n) => window.LEStudio.scene.layers().length === n + 1, before.layers.length, { timeout: 10000 });
  const res = await page.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().slice(-1)[0]; const m = c.mem[l.src]; return { type: l.type, filter: l.filter, w: m.canvas.width, h: m.canvas.height, lw: l.w, lh: l.h, crop: l.crop, src: c.S.project.assets[l.src] }; });
  h.assert(res.type === 'image' && res.filter && res.filter.name === 'mono', 'look kept as an editable filter');
  /* The square crop is the layer's own crop (canvas Crop and Reset can still change it), not baked into the pixels. */
  h.assert(Math.abs(res.lw - res.lh) <= 1, 'a square layer: ' + res.lw + 'x' + res.lh);
  h.assert(res.crop && (res.crop.w < 1 || res.crop.h < 1) && Math.abs(res.w * res.crop.w - res.h * res.crop.h) <= 2, 'square crop kept as a layer crop: ' + JSON.stringify(res));
  h.assert(Math.max(res.w, res.h) > Math.min(res.w, res.h) + 2, 'the whole picture is kept: ' + res.w + 'x' + res.h);
  h.assert(res.src.source && res.src.source.provider === 'justedit', 'source recorded');
  h.assert.equal(await page.evaluate(() => window.LEStudio.scene._hist.undo.length), undo0 + 1, 'one undo step');
  await page.waitForSelector('.lsg-lb', { state: 'detached' });
  await page.waitForSelector('.lsg-ov', { state: 'detached' });
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert.equal((await h.doc(page)).layers.length, before.layers.length, 'undo removes it in one step');
  const recent = await page.evaluate(() => JSON.parse(localStorage.getItem('le-stock-recent') || '[]'));
  h.assert(recent.length === 1, 'recent list');
  h.assert.noErrors(page);
};

cases['replace selected keeps the frame; set as background; download'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h);
  const target = await page.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().filter((x) => x.type === 'image')[0]; c.scene.select([l.id]); return { id: l.id, w: l.w, h: l.h, src: l.src }; });
  await openWide(page);
  await lightboxFirst(page);
  const n0 = await page.evaluate(() => window.LEStudio.scene._hist.undo.length);
  await page.click('.lsg-lb [data-act="replace-selected"]');
  await page.waitForFunction((t) => window.LEStudio.L(t.id).src !== t.src, target, { timeout: 10000 });
  const l = await page.evaluate((id) => window.LEStudio.L(id), target.id);
  h.assert(l.w === target.w && l.h === target.h, 'frame kept');
  h.assert.equal(await page.evaluate(() => window.LEStudio.scene._hist.undo.length), n0 + 1, 'one undo step');
  await openWide(page);
  await lightboxFirst(page);
  await page.click('.lsg-lb [data-act="background"]');
  await page.waitForFunction(() => (window.LEStudio.doc().background || {}).type === 'image', null, { timeout: 10000 });
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert((await page.evaluate(() => window.LEStudio.doc().background.type)) !== 'image', 'background undone in one step');
  await openWide(page);
  await lightboxFirst(page);
  const dl = await h.capture(page, () => page.click('.lsg-lb [data-act="download"]'));
  h.assert(/^justedit-food-000\.(jpg|webp)$/.test(dl.name) && dl.size > 1000, 'download ' + dl.name);
  h.assert.noErrors(page);
};

cases['connected libraries join only a typed search, with colour and credits'] = async ({ browser, base, h }) => {
  const { page, st } = await setup(browser, base, h, 'desktop', { keys: { pexels: 'PEXKEY-aaaa5678' } });
  await openWide(page);
  h.assert.equal(st.calls.length, 0, 'opening makes no outside request (Openverse is on by default, Pexels has a key)');
  await page.fill('.lsg-bigsearch input', 'ocean');
  /* results arrive as you type (online libraries after a short pause) */
  await page.waitForSelector('.lsg-ov .lsg-tile[data-provider="pexels"]');
  h.assert.equal(searches(st, 'api.pexels.com').length, 1, 'one Pexels search');
  h.assert.equal(searches(st, 'api.openverse.org').length, 1, 'Openverse joins by default, with no setup');
  await page.waitForSelector('.lsg-ov .lsg-tile[data-provider="openverse"]');
  h.assert(/Photos provided by Pexels/.test(await page.textContent('.lsg-ov .lsg-credit')), 'Pexels credit link');
  await page.click('.lsg-sw[aria-label="Teal"]');
  await page.waitForFunction(() => document.querySelectorAll('.lsg-ov .lsg-tile[data-provider="pexels"]').length > 0);
  h.assert.equal(searches(st, 'api.pexels.com').slice(-1)[0].q.get('color'), 'turquoise', 'colour reaches the API');
  await page.click('.lsg-ov .lsg-tile[data-provider="pexels"] >> nth=0 >> .lsg-open');
  await page.waitForSelector('.lsg-lb');
  const attr = await page.$eval('.lsg-attr', (n) => ({ text: n.textContent, links: [...n.querySelectorAll('a')].map((a) => [a.href, a.target, a.rel]) }));
  h.assert(/Photo by Pex Person 0 on Pexels/.test(attr.text), 'attribution: ' + attr.text);
  h.assert(attr.links.every((a) => /^https:/.test(a[0]) && a[1] === '_blank' && /noopener/.test(a[2])), 'links open safely');
  const n0 = (await h.doc(page)).layers.length;
  await page.click('.lsg-lb [data-act="add"]');
  await page.waitForFunction((n) => window.LEStudio.scene.layers().length === n + 1, n0, { timeout: 10000 });
  const src = await page.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().slice(-1)[0]; return c.S.project.assets[l.src].source; });
  h.assert(src && src.provider === 'pexels' && /Pex Person/.test(src.photographer), 'source stored');
  /* An explicit "off" is remembered: Openverse sits out the next search. */
  await page.evaluate(() => localStorage.setItem('le-stock-sources', JSON.stringify({ openverse: false })));
  const ov0 = searches(st, 'api.openverse.org').length;
  await openWide(page);
  await page.fill('.lsg-bigsearch input', 'map');
  /* results arrive as you type (online libraries after a short pause) */
  await page.waitForFunction(() => document.querySelectorAll('.lsg-ov .lsg-tile[data-provider="pexels"]').length > 0);
  h.assert.equal(searches(st, 'api.openverse.org').length, ov0, 'switched off: no Openverse search');
  h.assert.equal(await page.$$eval('.lsg-ov .lsg-tile[data-provider="openverse"]', (t) => t.length), 0, 'no Openverse tiles');
  h.assert(!(await page.content()).includes('PEXKEY-aaaa5678'), 'key never rendered');
  h.assert.noErrors(page, [/Failed to load resource/]);
};

cases['connect guide: one step at a time, safe links, verify once, masked key, remove; the library list switches Openverse'] = async ({ browser, base, h }) => {
  const { page, st } = await setup(browser, base, h);
  await openWide(page);
  await page.click('.lsg-chip[data-src="pexels"]');
  await page.waitForSelector('.pls-ov .pls-guide[data-provider="pexels"][data-step="0"]', { timeout: 8000 });
  h.assert.equal(await page.$$eval('.pls-ov .pls-steps > li', (l) => l.length), 4, 'four steps');
  const links = [];
  for (let i = 0; i < 2; i++) {
    links.push(...await page.$$eval('.pls-ov .pls-body a', (a) => a.map((x) => [x.href, x.target, x.rel])));
    await page.click('.pls-ov .pls-next');
  }
  h.assert(links.length >= 2 && links.every((l) => /^https:\/\//.test(l[0]) && l[1] === '_blank' && /noopener/.test(l[2])), 'links: ' + JSON.stringify(links));
  h.assert(links.some((l) => l[0] === 'https://www.pexels.com/api/'), 'the official API page');
  h.assert.equal(st.calls.length, 0, 'opening the guide makes no request');
  await page.waitForSelector('.pls-ov .pls-keyform input[name="key"]');
  st.pexels.status = 401;
  await page.fill('.pls-ov .pls-keyform input[name="key"]', 'BAD-KEY-0000');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.pls-ov .pls-status[data-state="err"]');
  h.assert.equal(st.calls.length, 1, 'verify made one request');
  h.assert.equal(await page.evaluate(() => LE.stock.keys().pexels), '', 'rejected key not saved');
  st.pexels.status = 200;
  await page.fill('.pls-ov .pls-keyform input[name="key"]', 'GOOD-KEY-1234');
  await page.click('.pls-ov .pls-check');
  await page.waitForSelector('.pls-ov .pls-connected .pls-status[data-state="ok"]');
  h.assert.equal(st.calls.length, 2, 'one more request');
  h.assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('le-stock-keys')).pexels), 'GOOD-KEY-1234', 'saved in le-stock-keys');
  const txt = await page.textContent('.pls-ov');
  h.assert(/••••1234/.test(txt) && !/GOOD-KEY/.test(txt) && /only on this device/i.test(txt), 'masked, with the privacy note');
  await page.click('.pls-ov [data-le-help="stock-key-remove"]');
  await page.waitForFunction(() => LE.stock.keys().pexels === '');
  /* The list: Openverse is on by default; switching it off is remembered, and back on again. */
  await page.evaluate(() => LEStudioStock.connect(''));
  await page.waitForSelector('.pls-ov[data-view="libraries"]');
  h.assert(await page.isChecked('.pls-lib[data-provider="openverse"] .pls-switch-in'), 'Openverse on by default');
  await page.click('.pls-lib[data-provider="openverse"] .pls-switchrow');
  await page.waitForFunction(() => (JSON.parse(localStorage.getItem('le-stock-sources') || '{}')).openverse === false);
  h.assert(!(await page.isChecked('.pls-lib[data-provider="openverse"] .pls-switch-in')), 'switch shows off');
  await page.click('.pls-lib[data-provider="openverse"] .pls-switchrow');
  await page.waitForFunction(() => (JSON.parse(localStorage.getItem('le-stock-sources') || '{}')).openverse === true);
  await page.keyboard.press('Escape');
  await page.waitForSelector('.pls-ov', { state: 'detached' });
  h.assert(await page.isVisible('.lsg-ov'), 'Escape leaves the connect view first');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.lsg-ov', { state: 'detached' });
  h.assert.noErrors(page, [/Failed to load resource/, /401/]);
};

cases['a stock photo replaces just the selected slot from the replace sheet'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h);
  await page.evaluate(() => LEStudioCollage.createGrid(window.LEStudio, ['', '', '']));
  await page.waitForTimeout(200);
  const target = await page.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().filter((x) => x.slot)[1]; const r = c.scene.screenRect(l.id); return { id: l.id, x: r.left + r.width / 2, y: r.top + r.height / 2, w: l.w, h: l.h, slot: l.slot }; });
  await page.mouse.click(target.x, target.y);
  await page.waitForSelector('.sx-rep-root');
  await page.click('.sx-rep-tabs button:has-text("Stock photos")');
  await page.waitForSelector('.sx-rep-root .lsg-tile');
  await page.click('.sx-rep-root .lsg-tile >> nth=2 >> .lsg-open');
  await page.waitForSelector('.lsg-lb [data-act="replace"]');
  await page.click('.lsg-lb [data-act="replace"]');
  await page.waitForFunction((id) => window.LEStudio.L(id).src, target.id, { timeout: 10000 });
  const d = await h.doc(page);
  const cells = d.layers.filter((l) => l.slot);
  h.assert.equal(cells.filter((l) => l.src).length, 1, 'only one cell filled');
  const l = cells.find((x) => x.id === target.id);
  h.assert(l.w === target.w && l.h === target.h && l.slot.id === target.slot.id, 'frame and slot kept');
  h.assert(await page.isHidden('.sx-rep-root'), 'sheet closed');
  await page.waitForSelector('.lsg-lb', { state: 'detached' });
  h.assert.noErrors(page);
};

cases['a missing library falls back to the sample pool'] = async ({ browser, base, h }) => {
  const page = await studioMocked(browser, base, h, 'desktop', (route) => route.fulfill({ status: 404, body: 'Not found' }));
  await h.need(page, ['stock', 'collage', 'stockui']);
  await h.openPanel(page, 'uploads', { tab: 'stock' });
  await page.waitForSelector('.lsg.is-inline .lsg-tile[data-provider="pool"]');
  h.assert.noErrors(page, [/Failed to load resource/, /404/]);
};

['phone', 'small'].forEach((vp) => {
  cases['gallery at ' + vp + ': inline, overlay, preview and guide have no sideways scroll'] = async ({ browser, base, h }) => {
    const { page } = await setup(browser, base, h, vp);
    await openInline(page, h);
    h.assert(await h.noOverflow(page), 'inline overflow');
    const wide = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body *')].filter((n) => !n.closest('.lsg-row') && n.getBoundingClientRect().right > window.innerWidth + 1).map((n) => n.className).slice(0, 3));
    h.assert.equal(wide.length, 0, 'nothing past the edge: ' + wide);
    await page.click('.lsg-expand');
    await page.waitForSelector('.lsg-ov.is-on .lsg-tile');
    h.assert(await h.noOverflow(page), 'overlay overflow');
    const sheet = await page.$eval('.lsg-sheet', (n) => { const r = n.getBoundingClientRect(); return { l: r.left, r: r.right, w: window.innerWidth, h: r.height, vh: window.innerHeight }; });
    h.assert(sheet.l >= 0 && sheet.r <= sheet.w + 1 && sheet.h > sheet.vh * 0.9, 'full-height sheet: ' + JSON.stringify(sheet));
    await lightboxFirst(page);
    await page.waitForTimeout(400);   /* the side panel slides in */
    const acts = await page.$eval('.lsg-lb-acts', (n) => n.getBoundingClientRect().bottom <= window.innerHeight + 1);
    h.assert(acts, 'actions visible');
    await page.click('.lsg-lb-tabs [data-tab="edit"]');
    h.assert(await h.noOverflow(page), 'lightbox overflow');
    await page.click('.lsg-lb-close');
    await page.click('.lsg-head-connect');
    await page.click('.pls-lib[data-provider="unsplash"] [data-connect]');
    await page.click('.pls-ov .pls-skip');
    await page.waitForSelector('.pls-keyform');
    const over = await page.evaluate(() => [...document.querySelectorAll('.pls-ov *')].filter((n) => n.getBoundingClientRect().right > window.innerWidth + 1).length);
    h.assert.equal(over, 0, 'guide fits');
    h.assert.noErrors(page);
  };
});

/* ---------- Search over our own collection, and best-first order (owner, 18 Nov 2026) ---------- */
function img(id, cat, alt, tags, extra) {
  const f = 'assets/photos/collage/' + POOL[id.length % POOL.length] + '.jpg';
  return Object.assign({ id, cat, file: f, thumb: f, w: 1200, h: 900, alt, tags }, extra || {});
}
const FILL_WORDS = ['soft', 'pastel', 'gradient', 'grain', 'linen', 'stone', 'paper', 'marble', 'glow', 'haze', 'dune', 'ripple', 'fold', 'mist', 'velvet', 'satin', 'copper', 'slate', 'cloud', 'shadow'];
function searchLibrary() {
  const list = [
    img('drinks-coffee-001', 'drinks-coffee', 'Barista pouring latte art into a ceramic cup', ['coffee', 'cafe', 'latte']),
    img('business-office-001', 'business-office', 'Team meeting in a glass-walled office', ['office', 'team', 'meeting']),
    img('wedding-001', 'wedding', 'Bride holding a bouquet of white roses', ['wedding', 'bride', 'flowers']),
    img('travel-landscape-001', 'travel-landscape', 'Turquoise sea and white sand on a quiet coast', ['beach', 'ocean', 'summer']),
    img('product-beauty-001', 'product-beauty', 'Glass serum bottles on travertine', ['skincare', 'serum', 'beauty']),
    img('pets-001', 'pets', 'Two dogs running along the beach', ['dogs', 'beach', 'pets']),
    img('seasonal-holiday-001', 'seasonal-holiday', 'Festive table with candles and ornaments', ['christmas', 'festive', 'dinner']),
    img('portrait-business-001', 'portrait-business', 'Woman working on a laptop in a corporate office', ['woman', 'laptop', 'business'])
  ];
  for (let i = 0; i < 330; i++) {
    const a = FILL_WORDS[i % 20], b = FILL_WORDS[(i * 7 + 3) % 20], c = FILL_WORDS[(i * 13 + 5) % 20];
    list.push(img('abstract-gradient-' + String(i).padStart(3, '0'), i % 2 ? 'abstract-gradient' : 'texture-paper-marble', 'Abstract ' + a + ' ' + b + ' backdrop with ' + c + ' texture ' + i, [a, b, 'abstract']));
  }
  return list;
}

cases['search: synonyms, typos, plurals, AND words, partial matches, all under 16 ms'] = async ({ browser, base, h }) => {
  const { page, st } = await setup(browser, base, h, 'desktop', { images: searchLibrary() });
  await page.evaluate(() => LEStudioStock.ready());
  const r = await page.evaluate(() => {
    const ids = (q) => { const x = LEStudioStock.search(q); return x ? x.items.map((i) => i.id) : null; };
    const one = (q) => LEStudioStock.search(q);
    const qs = ['espresso', 'cofee', 'coffee', 'dog', 'running dogs', 'workplace', 'bridal', 'ocean', 'beach dogs', 'woman laptop office', 'christmas dinner', 'xmas', 'beach zebra', 'skin care', 'cosmetics', 'linen backdrop', 'velvt'];
    const t0 = performance.now();
    for (let k = 0; k < 5; k++) qs.forEach((q) => one(q));
    const per = (performance.now() - t0) / (qs.length * 5);
    let worst = 0;
    qs.forEach((q) => { const a = performance.now(); one(q); worst = Math.max(worst, performance.now() - a); });
    return {
      per, worst, espresso: ids('espresso'), cofee: one('cofee'), dog: ids('dog'), running: ids('running dogs'), workplace: ids('workplace'), bridal: ids('bridal'),
      ocean: ids('ocean'), beachDogs: ids('beach dogs'), wlo: ids('woman laptop office'), xd: ids('christmas dinner'), xmas: ids('xmas'), zebra: one('beach zebra'),
      cosmetics: ids('cosmetics'), stop: one('the of'), prefix: ids('wedd'), velvt: one('velvt')
    };
  });
  h.assert(r.per < 16 && r.worst < 40, 'fast: ' + r.per.toFixed(2) + ' ms average, ' + r.worst.toFixed(1) + ' ms worst');
  h.assert.equal(r.espresso[0], 'drinks-coffee-001', 'synonym: espresso finds the latte');
  h.assert(r.cofee.items[0].id === 'drinks-coffee-001' && r.cofee.suggest === 'coffee', 'typo with a suggestion: ' + r.cofee.suggest);
  h.assert.equal(r.dog[0], 'pets-001', 'plural: dog finds dogs');
  h.assert.equal(r.running.join(), 'pets-001', 'running dogs');
  h.assert(r.workplace.includes('business-office-001') && r.workplace.includes('portrait-business-001'), 'workplace = office, corporate');
  h.assert.equal(r.bridal[0], 'wedding-001', 'bridal finds the bride');
  h.assert(r.ocean[0] === 'travel-landscape-001' && r.ocean.includes('pets-001'), 'exact tag ranks above the synonym: ' + r.ocean);
  h.assert.equal(r.beachDogs.join(), 'pets-001', 'several words must all match');
  h.assert.equal(r.wlo[0], 'portrait-business-001', 'woman laptop office');
  h.assert(r.xd[0] === 'seasonal-holiday-001' && r.xmas[0] === 'seasonal-holiday-001', 'christmas / xmas');
  h.assert(r.zebra.partial && r.zebra.items.some((i) => i.id === 'travel-landscape-001'), 'nothing has every word: closest matches');
  h.assert.equal(r.cosmetics[0], 'product-beauty-001', 'cosmetics = skincare');
  h.assert(r.stop === null, 'only stop words: no search');
  h.assert.equal(r.prefix[0], 'wedding-001', 'as-you-type prefix');
  h.assert(r.velvt.items.length > 0 && r.velvt.suggest === 'velvet', 'typo on a word from the descriptions');
  h.assert.equal(st.calls.length, 0, 'no outside request');
};

cases['search box: as you type, Did you mean, Enter opens the first photo, Esc clears, recent searches, our library only'] = async ({ browser, base, h }) => {
  const { page, st } = await setup(browser, base, h, 'desktop', { images: searchLibrary(), keys: { pexels: 'PEXKEY-aaaa5678' } });
  await openWide(page);
  h.assert(await page.isVisible('.lsg-suggest .lsg-chip.is-q'), 'suggested searches when nothing is typed');
  await page.click('.lsg-chip[data-src="justedit"]');
  await page.focus('.lsg-bigsearch input');
  await page.keyboard.type('cofee');
  await page.waitForSelector('.lsg-dym');
  h.assert(/1/.test(await page.textContent('.lsg-count-line')), 'result count');
  h.assert.equal(await page.getAttribute('.lsg-ov .lsg-tile >> nth=0', 'data-key'), 'le:drinks-coffee-001');
  await page.click('.lsg-dym button');
  await page.waitForFunction(() => document.querySelector('.lsg-bigsearch input').value === 'coffee');
  h.assert(await page.isHidden('.lsg-dym'), 'suggestion taken');
  h.assert(/<mark>/.test(await page.innerHTML('.lsg-ov .lsg-tile >> nth=0 >> .lsg-by')), 'matched words marked');
  await page.focus('.lsg-bigsearch input');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.lsg-lb');
  h.assert(/Barista/.test(await page.textContent('.lsg-info-alt')), 'Enter opened the first result');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.lsg-lb', { state: 'detached' });
  await page.focus('.lsg-bigsearch input');
  await page.keyboard.press('Escape');
  h.assert.equal(await page.inputValue('.lsg-bigsearch input'), '', 'Esc clears the search');
  h.assert(await page.isVisible('.lsg-ov'), 'and keeps the gallery open');
  await page.waitForSelector('.lsg-suggest .lsg-chip.is-q:has-text("coffee")');
  /* Arrow keys: from the search into the grid and along it. */
  /* (the panel kit's Esc: clear, then Esc again leaves the box, so the box is focused again for the next search) */
  await page.focus('.lsg-bigsearch input');
  await page.keyboard.type('abstract');
  /* (results are drawn as you type: wait for the photos, not for the clock) */
  await page.waitForFunction(() => LEStudioStock.state().q === 'abstract' && /^le:(abstract|texture)/.test(((document.querySelector('.lsg-ov .lsg-tile') || {}).dataset || {}).key || ''), null, { timeout: 8000 });
  await page.keyboard.press('ArrowDown');
  const keyOf = () => page.evaluate(() => { const t = document.activeElement && document.activeElement.closest && document.activeElement.closest('.lsg-tile'); return t ? t.dataset.key : 'focus is on ' + (document.activeElement && (document.activeElement.className || document.activeElement.tagName)); });
  const k1 = await keyOf();
  await page.keyboard.press('ArrowRight');
  const k2 = await keyOf();
  h.assert(/^le:/.test(k1) && /^le:/.test(k2) && k1 !== k2, 'arrows move between photos: ' + k1 + ' / ' + k2);
  h.assert.equal(st.calls.length, 0, 'searching only our library makes no outside request (Pexels key and Openverse on)');
  h.assert.noErrors(page);
};

cases['empty results suggest searches that exist; people filter; colour from descriptions'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h, 'desktop', { images: searchLibrary(), sources: { openverse: false } });
  await openWide(page);
  await page.fill('.lsg-bigsearch input', 'qwxz');
  await page.waitForSelector('.lsg-state .lsg-tries .lsg-chip');
  const tries = await page.$$eval('.lsg-tries .lsg-chip', (b) => b.map((x) => x.textContent));
  const found = await page.evaluate((t) => t.every((q) => LEStudioStock.search(q).items.length > 0), tries);
  h.assert(tries.length >= 4 && found, 'every suggestion finds photos: ' + tries);
  await page.click('.lsg-tries .lsg-chip >> nth=0');
  await page.waitForSelector('.lsg-ov .lsg-tile');
  await page.fill('.lsg-bigsearch input', '');
  await page.click('.lsg-people button:has-text("With people")');
  const keys = await page.$$eval('.lsg-ov .lsg-tile', (t) => t.map((x) => x.dataset.key));
  h.assert(keys.length >= 3 && keys.every((k) => !/abstract-gradient/.test(k)), 'with people: ' + keys.slice(0, 5));
  await page.click('.lsg-people button:has-text("Anyone")');
  await page.click('.lsg-sw[aria-label="Teal"]');
  await page.waitForFunction(() => document.querySelectorAll('.lsg-ov .lsg-tile').length === 1);
  h.assert.equal(await page.getAttribute('.lsg-ov .lsg-tile', 'data-key'), 'le:travel-landscape-001', 'turquoise sea is teal');
  h.assert.noErrors(page);
};

cases['best first: featured by rank, then categories mixed with the strongest models leading'] = async ({ browser, base, h }) => {
  const images = [];
  ['food', 'interiors', 'pets'].forEach((cat) => {
    for (let i = 1; i <= 10; i++) images.push(img(cat + '-' + String(i).padStart(3, '0'), cat, cat + ' photo ' + i, [cat], { model: i % 3 === 0 ? 'black-forest-labs/flux.2-pro' : i % 3 === 1 ? 'recraft/recraft-v4.1-flash-v2' : 'black-forest-labs/flux-3-image-klein' }));
  });
  const withFeat = images.map((x) => Object.assign({}, x));
  withFeat.find((x) => x.id === 'food-007').featured = 1;
  withFeat.find((x) => x.id === 'food-002').featured = 2;
  withFeat.find((x) => x.id === 'pets-005').featured = 3;
  const { page } = await setup(browser, base, h, 'desktop', { images: withFeat });
  await page.evaluate(() => LEStudioStock.ready());
  const o = await page.evaluate(() => LEStudioStock.browseOrder().map((i) => i.id));
  h.assert.equal(o.slice(0, 3).join(), 'food-007,pets-005,food-002', 'featured first, nudged so neighbours differ');
  let same = 0; for (let i = 1; i < o.length; i++) if (o[i].split('-')[0] === o[i - 1].split('-')[0]) same++;
  h.assert(same === 0, 'no two neighbours share a category: ' + o.join());
  const next3 = o.slice(3, 6);
  h.assert(next3.every((id) => /-(003|006|009)$/.test(id)), 'stronger model leads each category: ' + next3);
  const cat = await page.evaluate(() => LEStudioStock.browseOrder('food').map((i) => i.id));
  h.assert(cat[0] === 'food-007' && cat[1] === 'food-002' && /-(003|006|009)$/.test(cat[2]), 'within a collection featured lead: ' + cat.slice(0, 4));
  await openWide(page);
  h.assert.equal(await page.getAttribute('.lsg-ov .lsg-tile >> nth=0', 'data-key'), 'le:food-007', 'the gallery opens on the top pick');
  /* Without any featured ranks: FLUX pro images first. */
  const page2 = (await setup(browser, base, h, 'desktop', { images })).page;
  await page2.evaluate(() => LEStudioStock.ready());
  const o2 = await page2.evaluate(() => LEStudioStock.browseOrder().map((i) => i.model));
  h.assert(o2.slice(0, 3).every((m) => /flux\.2-pro/.test(m)), 'pro models first: ' + o2.slice(0, 4));
  h.assert.noErrors(page);
};

cases['full size: automatic choice by page size, remembered choice, loaded only when used, both download sizes'] = async ({ browser, base, h }) => {
  const FULL = 'assets/photos/collage/people-07.jpg';
  const images = [
    { id: 'food-001', cat: 'food', file: 'assets/photos/collage/books-01.jpg', thumb: 'assets/photos/collage/books-01.jpg', w: 1400, h: 1050, alt: 'Big standard photo', tags: ['food'], full: FULL, fw: 960, fh: 640, fbytes: 114400 },
    { id: 'pets-001', cat: 'pets', file: 'assets/photos/collage/books-01.jpg', thumb: 'assets/photos/collage/books-01.jpg', w: 640, h: 480, alt: 'Small standard photo', tags: ['pets'], full: FULL, fw: 960, fh: 640, fbytes: 114400 },
    { id: 'interiors-001', cat: 'interiors', file: 'assets/photos/collage/books-01.jpg', thumb: 'assets/photos/collage/books-01.jpg', w: 640, h: 480, alt: 'No full file', tags: ['room'] }
  ];
  const { page } = await setup(browser, base, h, 'desktop', { images });
  const fullHits = [];
  page.on('request', (r) => { if (/people-07\.jpg/.test(r.url())) fullHits.push(r.url()); });
  await page.evaluate(() => localStorage.removeItem('le-stock-size'));
  const pageW = await page.evaluate(() => { const d = window.LEStudio.doc(); return Math.max(d.width, d.height); });
  h.assert(pageW > 640 && pageW < 1400, 'sample page between the two standard sizes: ' + pageW);
  await openWide(page);
  const open = async (key) => { await page.click('.lsg-ov .lsg-tile[data-key="' + key + '"] .lsg-open'); await page.waitForSelector('.lsg-lb.is-ready'); };
  /* A standard photo bigger than the page: Standard. */
  await open('le:food-001');
  h.assert.equal(await page.getAttribute('.lsg-size-opt[aria-checked="true"]', 'data-size'), 'std', 'standard covers this page');
  h.assert(/960×640/.test(await page.textContent('.lsg-size-opt[data-size="full"]')) && /114 KB/.test(await page.textContent('.lsg-size-opt[data-size="full"]')), 'full size and weight shown');
  h.assert.equal(fullHits.length, 0, 'the full file is never prefetched');
  await page.keyboard.press('Escape');
  /* A standard photo smaller than the page: Full size, and adding uses the full JPEG as it is. */
  await open('le:pets-001');
  h.assert.equal(await page.getAttribute('.lsg-size-opt[aria-checked="true"]', 'data-size'), 'full', 'full when standard would not cover the page');
  h.assert(/Download full size/.test(await page.textContent('.lsg-lb-acts')), 'download offers the chosen size');
  const n0 = (await h.doc(page)).layers.length;
  await page.click('.lsg-lb [data-act="add"]');
  await page.waitForFunction((n) => window.LEStudio.scene.layers().length === n + 1, n0, { timeout: 10000 });
  const added = await page.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().slice(-1)[0]; const m = c.mem[l.src]; return { w: m.canvas.width, h: m.canvas.height, type: m.meta.type, name: m.meta.name }; });
  h.assert(added.w === 960 && added.h === 640 && /jpeg/.test(added.type), 'the full JPEG went in: ' + JSON.stringify(added));
  h.assert(fullHits.length >= 1, 'full file fetched only now');
  /* An explicit choice is remembered and wins over the automatic rule. */
  await openWide(page);
  await open('le:pets-001');
  await page.click('.lsg-size-opt[data-size="std"]');
  h.assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('le-stock-size'))), 'std', 'choice stored');
  const dl = await h.capture(page, () => page.click('.lsg-lb [data-act="download"]'));
  h.assert(!/-full/.test(dl.name), 'standard download: ' + dl.name);
  await page.click('.lsg-size-opt[data-size="full"]');
  const dl2 = await h.capture(page, () => page.click('.lsg-lb [data-act="download"]'));
  h.assert(/-full\.jpg$/.test(dl2.name) && h.imageInfo(dl2.buf).w === 960, 'full download: ' + dl2.name);
  await page.keyboard.press('Escape');
  await page.evaluate(() => localStorage.setItem('le-stock-size', JSON.stringify('std')));
  await open('le:pets-001');
  h.assert.equal(await page.getAttribute('.lsg-size-opt[aria-checked="true"]', 'data-size'), 'std', 'remembered choice beats the automatic rule');
  await page.keyboard.press('Escape');
  /* No full file: no size choice. */
  await open('le:interiors-001');
  h.assert.equal(await page.$$eval('.lsg-size', (n) => n.length), 0, 'no choice without a full file');
  await page.keyboard.press('Escape');
  /* Quick add follows the automatic rule. */
  await page.evaluate(() => localStorage.removeItem('le-stock-size'));
  const before = fullHits.length, n1 = (await h.doc(page)).layers.length;
  await page.hover('.lsg-ov .lsg-tile[data-key="le:pets-001"]');
  await page.click('.lsg-ov .lsg-tile[data-key="le:pets-001"] .lsg-quick');
  await page.waitForFunction((n) => window.LEStudio.scene.layers().length === n + 1, n1, { timeout: 10000 });
  h.assert(fullHits.length > before, 'quick add used the full file on this page');
  /* The upscaler offer appears only where it can run. */
  const can = await page.evaluate(() => !!(LE.modules.state('upscalelib') != null && (!LE.capabilities || LE.capabilities.for('upscale-ai') !== 'unavailable')));
  await openWide(page);
  await open('le:pets-001');
  h.assert.equal(await page.$$eval('.lsg-enhance', (n) => n.length), can ? 1 : 0, 'enhance offered only when the upscaler is available (' + can + ')');
  h.assert.noErrors(page);
};

cases['Add and edit: one click from the gallery to Edit photo with every tool; crop and flip stay on the layer; full size and credit come along'] = async ({ browser, base, h }) => {
  const FULL = 'assets/photos/collage/people-07.jpg';
  const images = [
    { id: 'pets-001', cat: 'pets', file: 'assets/photos/collage/books-01.jpg', thumb: 'assets/photos/collage/books-01.jpg', w: 640, h: 480, alt: 'Small standard photo', tags: ['pets'], full: FULL, fw: 960, fh: 640, fbytes: 114400 },
    { id: 'interiors-001', cat: 'interiors', file: 'assets/photos/collage/books-01.jpg', thumb: 'assets/photos/collage/books-01.jpg', w: 640, h: 480, alt: 'No full file', tags: ['room'] }
  ];
  const { page } = await setup(browser, base, h, 'desktop', { images });
  await page.evaluate(() => localStorage.setItem('le-stock-size', JSON.stringify('std')));
  await openWide(page);
  await page.click('.lsg-ov .lsg-tile[data-key="le:pets-001"] .lsg-open');
  await page.waitForSelector('.lsg-lb.is-ready');
  /* The preview's own tab is the quick part, and says where everything else is. */
  await page.click('.lsg-lb-tabs [data-tab="edit"]');
  h.assert.equal((await page.textContent('.lsg-lb-tabs [data-tab="edit"]')).trim(), 'Quick edit', 'the tab is named Quick edit');
  h.assert(/Remove the background/.test(await page.textContent('.lsg-fulledit')), 'the tab points to the full editor');
  await page.click('.lsg-aspects button:has-text("Square")');
  await page.click('button[aria-label="Flip horizontally"]');
  const n0 = (await h.doc(page)).layers.length;
  const undo0 = await page.evaluate(() => window.LEStudio.scene._hist.undo.length);
  await page.click('.lsg-lb [data-act="edit"]');
  await page.waitForFunction((n) => window.LEStudio.scene.layers().length === n + 1, n0, { timeout: 10000 });
  await page.waitForSelector('#sx-panel-body .ph-home .ph-card', { timeout: 15000 });
  await page.waitForSelector('.lsg-lb', { state: 'detached' });
  const l = await page.evaluate(() => { const c = window.LEStudio; const x = c.scene.layers().slice(-1)[0]; const m = c.mem[x.src]; return { id: x.id, flipX: x.flipX, crop: x.crop, w: x.w, h: x.h, mw: m.canvas.width, mh: m.canvas.height, src: x.src, sel: c.scene.selection(), panel: c.S.panel, source: c.S.project.assets[x.src].source }; });
  h.assert(l.sel.length === 1 && l.sel[0] === l.id, 'the new photo is selected');
  h.assert(l.panel === 'photo' || l.panel === 'edit', 'Edit photo is open: ' + l.panel);
  h.assert.equal(await page.locator('#sx-panel-head h2').first().innerText(), 'Edit photo');
  h.assert(l.flipX === true && l.mw === 640 && l.mh === 480, 'the flip is a layer property, the picture untouched: ' + JSON.stringify(l));
  h.assert(l.crop && Math.abs(l.crop.w - 0.75) < 0.01 && Math.abs(l.w - l.h) <= 1, 'the square crop is a layer crop: ' + JSON.stringify(l.crop));
  h.assert(l.source && l.source.provider === 'justedit', 'the source stays with the photo');
  h.assert.equal(await page.evaluate(() => window.LEStudio.scene._hist.undo.length), undo0 + 1, 'adding is one undo step');
  /* Every photo tool on the home: the cards, then More for this photo. */
  const tools = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .ph-home .ph-tool')].map((b) => b.getAttribute('data-id')).join(','));
  for (const t of ['upscale', 'behind', 'blur', 'shape', 'opacity', 'hide', 'grade', 'details']) h.assert(tools.split(',').includes(t), t + ' in More for this photo: ' + tools);
  const cards = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .ph-home .ph-card')].map((n) => n.dataset.tool).join(','));
  h.assert(/^remove,crop,erase,enhance,adjust,filters,looks,effects/.test(cards), 'the cards: ' + cards);
  /* The credit, and the full size on offer. */
  await page.waitForSelector('#sx-panel-body .ph-src .ph-src-full', { timeout: 8000 });
  h.assert(/JustEdit collection/.test(await page.textContent('#sx-panel-body .ph-src')), 'the credit line');
  await page.click('#sx-panel-body .ph-src-full');
  await page.waitForFunction((id) => { const c = window.LEStudio, x = c.L(id); return c.mem[x.src] && c.mem[x.src].canvas.width === 960; }, l.id, { timeout: 10000 });
  const up = await page.evaluate((id) => { const c = window.LEStudio, x = c.L(id); return { crop: x.crop, flipX: x.flipX, src: x.src, source: c.S.project.assets[x.src].source }; }, l.id);
  h.assert(up.src !== l.src && up.flipX && JSON.stringify(up.crop) === JSON.stringify(l.crop), 'full size swaps the picture, crop and flip stay: ' + JSON.stringify(up));
  h.assert(up.source && up.source.provider === 'justedit', 'the full-size picture keeps the credit');
  await page.waitForSelector('#sx-panel-body .ph-src-full', { state: 'detached' });
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert.equal(await page.evaluate((id) => window.LEStudio.L(id).src, l.id), l.src, 'one undo puts the standard picture back');
  /* Plain Add: the toast offers Edit photo, which opens it for that photo. */
  await page.evaluate(() => window.LEStudio.openPanel('elements'));
  await openWide(page);
  await page.click('.lsg-ov .lsg-tile[data-key="le:interiors-001"] .lsg-open');
  await page.waitForSelector('.lsg-lb.is-ready');
  await page.click('.lsg-lb [data-act="add"]');
  await page.waitForSelector('#sx-toast .sx-toast-act, .sx-toast .sx-toast-act', { timeout: 10000 });
  h.assert.equal((await page.textContent('#sx-toast .sx-toast-act, .sx-toast .sx-toast-act')).trim(), 'Edit photo', 'the toast offers Edit photo');
  await page.waitForSelector('.lsg-ov', { state: 'detached' });
  await page.click('#sx-toast .sx-toast-act, .sx-toast .sx-toast-act');
  await page.waitForSelector('#sx-panel-body .ph-home .ph-card');
  const last = await page.evaluate(() => { const c = window.LEStudio; return { sel: c.scene.selection()[0], id: c.scene.layers().slice(-1)[0].id }; });
  h.assert.equal(last.sel, last.id, 'Edit photo for the photo just added');
  h.assert.noErrors(page);
};

module.exports = cases;
