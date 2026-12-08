'use strict';
/* Photo search answers kept on this device and the libraries' API rules (le-stock.js Store, docs/research/
   STOCK-API-POLICIES-2026-11.md): IndexedDB le-stock-cache, each library's own maximum age (Pixabay 24 h), offline answers,
   the size cap (oldest first out), cleared by the storage manager and "Forget what I use", cached answers cost no request
   and nothing from the Openverse budget; Unsplash's download ping and utm links; source credits wherever results show;
   Pixabay favourites kept a day. Every online host is stubbed. */
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-expose-headers': 'Retry-After' };
const POOL = ['arch-01', 'arch-02', 'books-01', 'garden-01', 'still-01', 'sky-01'];
function library() {
  const images = [];
  for (let i = 0; i < 12; i++) { const f = 'assets/photos/collage/' + POOL[i % POOL.length] + '.jpg'; images.push({ id: 'food-' + String(i).padStart(3, '0'), cat: 'food', file: f, thumb: f, w: 1200, h: 900, alt: 'Espresso ' + i, tags: ['coffee'] }); }
  return JSON.stringify({ version: 1, images });
}
async function jpeg(page) {
  const b64 = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 320; c.height = 240; const x = c.getContext('2d'); x.fillStyle = '#4a7fb5'; x.fillRect(0, 0, 320, 240); return c.toDataURL('image/jpeg', 0.8).split(',')[1]; });
  return Buffer.from(b64, 'base64');
}
async function setup(browser, base, h, vp, cfg) {
  cfg = cfg || {};
  const net = { calls: [], pings: [] };
  const page = await h.open(browser, base, '/404-not-a-page', vp || 'desktop');
  page.ctx = page.context();
  await page.route(/\/assets\/data\/stock-local\.json(\?.*)?$/, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: library() }));
  const img = await jpeg(page);
  await page.route(/^https:\/\/(api\.openverse\.org|pixabay\.com|api\.pexels\.com|api\.unsplash\.com|images\.unsplash\.com|images\.pexels\.com)\//, (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const url = new URL(req.url());
    const q = url.searchParams.get('q') || url.searchParams.get('query') || '';
    const json = (b) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b), headers: CORS });
    const pg = Number(url.searchParams.get('page') || 1);
    if (url.hostname === 'api.unsplash.com' && /\/photos\/[^/]+\/download/.test(url.pathname)) { net.pings.push(url.pathname); return json({ url: 'https://images.unsplash.com/x' }); }
    if (url.pathname === '/v1/images/') {
      net.calls.push({ lib: 'openverse', q, page: pg });
      const results = [];
      for (let i = 0; i < 20; i++) results.push({ id: 'ov-' + q + '-' + pg + '-' + i, title: q + ' ' + i, url: 'https://api.openverse.org/img/' + i + '.jpg', thumbnail: 'https://api.openverse.org/thumb/' + i + '.jpg', creator: 'Archive ' + i, license: 'by', width: 900, height: 600, foreign_landing_url: 'https://example.org/' + i, attribution: '"' + q + '" by Archive ' + i + ' is licensed under CC BY 2.0.' });
      return json({ result_count: 60, page: pg, results });
    }
    if (url.hostname === 'pixabay.com' && url.pathname === '/api/') {
      net.calls.push({ lib: 'pixabay', q, page: pg });
      const hits = [];
      for (let i = 0; i < Number(url.searchParams.get('per_page') || 20); i++) hits.push({ id: 7000 + pg * 100 + i, pageURL: 'https://pixabay.com/photos/p-' + i + '/', previewURL: 'https://pixabay.com/get/p' + i + '_150.jpg', webformatURL: 'https://pixabay.com/get/w' + i + '_640.jpg', largeImageURL: 'https://pixabay.com/get/l' + i + '_1280.jpg', imageWidth: 1600, imageHeight: 1067, user: 'Pix ' + i, tags: q + ', travel' });
      return json({ total: 300, totalHits: 300, hits });
    }
    if (url.hostname === 'api.pexels.com') {
      net.calls.push({ lib: 'pexels', q, page: pg });
      const photos = [];
      for (let i = 0; i < 6; i++) photos.push({ id: 900 + i, width: 1600, height: 1067, url: 'https://www.pexels.com/photo/' + i + '/', photographer: 'Pex ' + i, photographer_url: 'https://www.pexels.com/@pex' + i, alt: 'Pexels ' + i, src: { medium: 'https://images.pexels.com/m' + i + '.jpg', large: 'https://images.pexels.com/l' + i + '.jpg', large2x: 'https://images.pexels.com/x' + i + '.jpg' } });
      return json({ total_results: 60, photos });
    }
    if (url.hostname === 'api.unsplash.com') {
      net.calls.push({ lib: 'unsplash', q, page: pg });
      const results = [];
      for (let i = 0; i < 6; i++) results.push({ id: 'un' + i, width: 1600, height: 1067, alt_description: 'Unsplash ' + i, urls: { raw: 'https://images.unsplash.com/photo-' + i + '?ixid=1', small: 'https://images.unsplash.com/s' + i + '.jpg', regular: 'https://images.unsplash.com/r' + i + '.jpg', thumb: 'https://images.unsplash.com/t' + i + '.jpg' }, user: { name: 'Una ' + i, links: { html: 'https://unsplash.com/@una' + i } }, links: { html: 'https://unsplash.com/photos/un' + i, download_location: 'https://api.unsplash.com/photos/un' + i + '/download?ixid=1' } });
      return json({ total: 60, results });
    }
    return route.fulfill({ status: 200, contentType: 'image/jpeg', body: img, headers: CORS });
  });
  page.errors.length = 0;
  await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate((c) => { localStorage.setItem('le-stock-sources', JSON.stringify(c.sources || {})); localStorage.setItem('le-online-libs', JSON.stringify('allow')); }, cfg);
  await page.evaluate(() => window.LEStudio.useSample());
  await page.waitForFunction(() => window.LEStudio.scene.layers().length > 0);
  await h.need(page, ['stock', 'stockui', 'photospanel']).catch(() => {});
  await page.evaluate((c) => LE.stock.setKeys(Object.assign({ pixabay: 'PIXKEY-test-1234', pexels: '', unsplash: '' }, c.keys || {})), cfg);
  await page.evaluate(() => LE.stock.ready());
  return { page, net };
}
const count = (net, lib) => net.calls.filter((c) => !lib || c.lib === lib).length;
/* The records in IndexedDB le-stock-cache (read in the page). */
function records(page) {
  return page.evaluate(() => new Promise((res) => {
    const r = indexedDB.open('le-stock-cache');
    r.onsuccess = () => { const d = r.result; if (!d.objectStoreNames.contains('answers')) { d.close(); res([]); return; } const g = d.transaction('answers').objectStore('answers').getAll(); g.onsuccess = () => { d.close(); res(g.result); }; };
    r.onerror = () => res([]);
  }));
}
/* Move every record's date back by ms (as if saved that long ago); memory forgets, so the store answers next. */
function age(page, ms) {
  return page.evaluate((ms) => new Promise((res) => {
    const r = indexedDB.open('le-stock-cache');
    r.onsuccess = () => {
      const d = r.result, t = d.transaction('answers', 'readwrite'), os = t.objectStore('answers'), c = os.openCursor();
      c.onsuccess = () => { const cur = c.result; if (!cur) return; const v = cur.value; v.at = Date.now() - ms; cur.update(v); cur.continue(); };
      t.oncomplete = () => { d.close(); window.dispatchEvent(new CustomEvent('le-stock-cache-cleared')); res(); };
    };
  }), ms);
}

const cases = {};

cases['kept on this device: one record per search, details only (no pictures); a reload asks nothing; each library\'s own age'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop', { sources: { openverse: false } });
  await page.evaluate(() => LE.stock.search('castle', { provider: 'pixabay', perPage: 24 }));
  h.assert.equal(count(net, 'pixabay'), 1, 'asked once');
  await page.waitForTimeout(200);
  const recs = await records(page);
  h.assert.equal(recs.length, 1, 'one record');
  const r = recs[0];
  h.assert(/^pixabay\|/.test(r.key) && /castle$/.test(r.key) && r.key.split('|')[2] === '1' && r.key.split('|')[3] === '24', 'keyed by library, words, page and size: ' + r.key);
  const blobs = JSON.stringify(r.out).match(/data:|blob:/g);
  h.assert(!blobs && r.out.hits.length === 24 && typeof r.out.hits[0].thumb === 'string', 'only the details are kept');
  h.assert.equal(JSON.stringify(await page.evaluate(() => ['pixabay', 'pexels', 'unsplash', 'openverse'].map((id) => LE.stock.maxAge(id)))), JSON.stringify([864e5, 864e5, 864e5, 864e5]), 'each library 24 h (Pixabay\'s rule)');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await h.need(page, ['stock']);
  await page.evaluate(() => LE.stock.ready());
  h.assert(await page.evaluate(() => !!LE.stock.peek('castle', { provider: 'pixabay', perPage: 24 })), 'back in memory after the reload');
  await page.evaluate(() => LE.stock.search('Castle ', { provider: 'pixabay', perPage: 24 }));
  h.assert.equal(count(net, 'pixabay'), 1, 'no request after the reload');
  /* a miss (another page) asks */
  await page.evaluate(() => LE.stock.search('castle', { provider: 'pixabay', perPage: 24, page: 2 }));
  h.assert.equal(count(net, 'pixabay'), 2, 'a page not kept is asked');
};

cases['Pixabay 24 h: an answer saved 23 h ago is used, one saved 24 h ago is asked again; expired records are purged'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop', { sources: { openverse: false } });
  await page.evaluate(() => LE.stock.search('harbour', { provider: 'pixabay' }));
  await page.waitForTimeout(150);
  await age(page, 23 * 3600e3);
  await page.evaluate(() => LE.stock.search('harbour', { provider: 'pixabay' }));
  h.assert.equal(count(net, 'pixabay'), 1, '23 h old: still used');
  await age(page, 24 * 3600e3 + 1000);
  await page.evaluate(() => LE.stock.search('harbour', { provider: 'pixabay' }));
  h.assert.equal(count(net, 'pixabay'), 2, '24 h old: asked again');
  /* another library's age applies to its own records only */
  await page.evaluate(() => LE.stock._tune({ age: { pixabay: 100 } }));
  await page.evaluate(() => LE.stock.search('lighthouse', { provider: 'pixabay' }));
  await page.waitForTimeout(300);
  await page.evaluate(() => LE.stock.purgeCache());
  const left = (await records(page)).map((r) => r.key);
  h.assert.equal(left.length, 0, 'expired records purged: ' + left);
};

cases['offline: answers kept on this device show in the gallery at once; a new search says the library is skipped and sends nothing'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop', { sources: { openverse: false } });
  await page.evaluate(() => LE.stock.search('castle', { provider: 'pixabay', perPage: 24 }));
  await page.waitForTimeout(150);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('le-stock-cache-cleared')));   /* memory forgets; the store keeps */
  await page.ctx.setOffline(true);
  await page.evaluate(() => LEStudioStock.open({ c: window.LEStudio }));
  await page.waitForSelector('.lsg-ov.is-on');
  await page.fill('.lsg-bigsearch input', 'castle');
  await page.waitForSelector('.lsg-ov .lsg-tile[data-provider="pixabay"]', { timeout: 5000 });
  await page.fill('.lsg-bigsearch input', 'dragon');
  await page.waitForFunction(() => /You are offline/.test((document.querySelector('.lsg-ov .lsg-grid') || {}).textContent + (document.querySelector('.lsg-ov .lsg-notes') || {}).textContent), null, { timeout: 5000 });
  h.assert.equal(count(net), 1, 'nothing sent offline');
  await page.ctx.setOffline(false);
  h.assert.noErrors(page, [/Failed to load resource/, /ERR_INTERNET_DISCONNECTED/, /Could not load assets/]);
};

cases['size cap: over it, the oldest records go first'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h, 'desktop', { sources: { openverse: false } });
  const one = await page.evaluate(async () => { await LE.stock.search('word0', { provider: 'pixabay' }); await new Promise((r) => setTimeout(r, 100)); return LE.stock.cacheInfo().bytes; });
  await page.evaluate((cap) => LE.stock._tune({ storeBytes: cap }), Math.round(one * 4.5));
  for (let i = 1; i < 10; i++) { await page.evaluate((i) => LE.stock.search('word' + i, { provider: 'pixabay' }), i); await page.waitForTimeout(40); }
  await page.waitForTimeout(200);
  const keys = (await records(page)).map((r) => r.key.split('|').pop());
  const info = await page.evaluate(() => LE.stock.cacheInfo());
  h.assert(info.bytes <= info.max, 'under the cap: ' + JSON.stringify(info));
  h.assert(keys.indexOf('word0') < 0 && keys.indexOf('word9') >= 0 && keys.length <= 5, 'oldest out, newest kept: ' + keys);
};

cases['cleared by the storage manager (Free up space) and by "Forget what I use"; the next search asks again'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop', { sources: { openverse: false } });
  await page.evaluate(() => LE.stock.search('castle', { provider: 'pixabay' }));
  await page.waitForTimeout(150);
  await page.waitForFunction(() => window.LEPwa && window.LEPwa.freeUpSpace, null, { timeout: 15000 });
  const plan = await page.evaluate(() => LEPwa.freeUpSpace({ dryRun: true }).then((p) => p.items.map((x) => x.id + ':' + x.label + ':' + (x.bytes > 0))));
  h.assert(plan.some((x) => /^stock-cache:Saved photo search results:true$/.test(x)), 'listed with its size: ' + plan);
  await page.evaluate(() => LEPwa.freeUpSpace());
  h.assert.equal((await records(page)).length, 0, 'the store is empty');
  h.assert(await page.evaluate(() => !LE.stock.peek('castle', { provider: 'pixabay' })), 'memory too');
  await page.evaluate(() => LE.stock.search('castle', { provider: 'pixabay' }));
  h.assert.equal(count(net, 'pixabay'), 2, 'asked again');
  await page.waitForTimeout(150);
  await page.waitForFunction(() => window.LE && LE.downloads && LE.downloads.forget, null, { timeout: 15000 });
  await page.evaluate(() => LE.downloads.forget());
  await page.waitForTimeout(300);
  h.assert.equal((await records(page)).length, 0, '"Forget what I use" empties it');
};

cases['cached answers cost no request and nothing from the Openverse budget'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop', { keys: { pixabay: '' } });
  await page.evaluate(() => LE.stock.search('castle', { provider: 'openverse' }));
  h.assert.equal(await page.evaluate(() => LE.stock.budget().day.used), 1, 'one counted');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await h.need(page, ['stock']);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('le-stock-cache-cleared')));
  await page.evaluate(() => LE.stock.search('castle', { provider: 'openverse' }));
  h.assert.equal(count(net, 'openverse'), 1, 'from the store');
  h.assert.equal(await page.evaluate(() => LE.stock.budget().day.used), 1, 'nothing spent');
};

cases['Unsplash: the download endpoint is called once when a photo is used; credits link the photographer and Unsplash with utm'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop', { sources: { openverse: false }, keys: { pixabay: '', unsplash: 'UNSKEY-test-1234' } });
  await page.evaluate(() => LEStudioStock.open({ c: window.LEStudio }));
  await page.waitForSelector('.lsg-ov.is-on');
  await page.fill('.lsg-bigsearch input', 'mountain');
  await page.waitForSelector('.lsg-ov .lsg-tile[data-provider="unsplash"]', { timeout: 6000 });
  h.assert.equal(net.pings.length, 0, 'no ping for showing results');
  await page.click('.lsg-ov .lsg-tile[data-provider="unsplash"] >> nth=0 >> .lsg-open');
  await page.waitForSelector('.lsg-lb .lsg-attr a');
  const links = await page.$$eval('.lsg-lb .lsg-attr a', (a) => a.map((x) => x.href));
  h.assert(links.length === 2 && links.every((u) => /utm_source=justedit&utm_medium=referral/.test(u)) && links.some((u) => /unsplash\.com\/@una0/.test(u)), 'photographer and Unsplash linked with utm: ' + links);
  h.assert(/Photo by Una 0 on Unsplash/.test(await page.textContent('.lsg-lb .lsg-attr')), 'the credit words');
  const n0 = await page.evaluate(() => window.LEStudio.scene.layers().length);
  await page.click('.lsg-lb [data-act="add"]');
  await page.waitForFunction((n) => window.LEStudio.scene.layers().length === n + 1, n0, { timeout: 10000 });
  await page.waitForTimeout(300);
  h.assert.equal(JSON.stringify(net.pings), JSON.stringify(['/photos/un0/download']), 'one download ping for the photo used');
  const src = await page.evaluate(() => { const c = window.LEStudio, l = c.scene.layers().slice(-1)[0]; return c.mem[l.src].meta.source || {}; });
  h.assert(src.provider === 'unsplash' && /Una 0/.test(src.attribution) && /utm_source/.test(src.pageUrl), 'the layer keeps the credit: ' + JSON.stringify(src));
  h.assert.noErrors(page, [/Failed to load resource/]);
};

cases['credits wherever results show: the panel and the gallery name Pixabay, Pexels and Openverse with links; Openverse is "not endorsed"'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h, 'desktop', { keys: { pexels: 'PEXKEY-test-1234' } });
  await h.openPanel(page, 'photos');
  await page.fill('#sx-panel-body .ph-search input', 'castle');
  await page.waitForSelector('#sx-panel-body .ph-source a', { timeout: 10000 });
  await page.waitForTimeout(1500);
  /* every library whose photos the panel shows is named, linked */
  const shown = await page.$$eval('#sx-panel-body [data-group="free"] .ph-item[data-kind="stock"]', (n) => [...new Set(n.map((x) => x.dataset.key.split(':')[0]).filter((p) => p !== 'le'))].sort());
  const links = await page.$$eval('#sx-panel-body .ph-source a', (a) => a.map((x) => [x.textContent, x.href, x.target]));
  const WORDS = { pixabay: ['Photos from Pixabay', 'https://pixabay.com/'], pexels: ['Photos provided by Pexels', 'https://www.pexels.com/'], openverse: ['Images from Openverse', 'https://openverse.org/'] };
  h.assert(shown.length >= 1 && links.length === shown.length && shown.every((p) => links.some((l) => l[0] === WORDS[p][0] && l[1] === WORDS[p][1] && l[2] === '_blank')), 'named and linked: ' + JSON.stringify({ shown, links }));
  if (shown.indexOf('openverse') >= 0) h.assert(/not endorsed or certified by Openverse/.test(await page.textContent('#sx-panel-body .ph-source')), 'the Openverse line');
  await page.click('#sx-panel-body [data-group="free"] .pk-more');
  await page.waitForSelector('#sx-panel-body .pk-page.is-top .lsg-credit');
  const foot = await page.textContent('#sx-panel-body .pk-page.is-top .lsg-foot');
  h.assert(/Photos from Pixabay/.test(foot) && /Photos provided by Pexels/.test(foot) && /Images from Openverse/.test(foot) && /not endorsed or certified by Openverse/.test(foot), 'the gallery foot: ' + foot);
  /* the ⋯ menu of an online photo links the photographer */
  await page.click('#sx-panel-head .pk-back');
  await page.click('#sx-panel-body [data-group="free"] .ph-item[data-kind="stock"]:not([data-key^="le:"]) .ph-more');
  await page.waitForSelector('.ph-menu-credit .ph-menu-links a');
  h.assert(/^https:\/\//.test(await page.getAttribute('.ph-menu-credit .ph-menu-links a', 'href')), 'photographer or library linked');
  h.assert.noErrors(page, [/Failed to load resource/]);
};

cases['Pixabay favourites and recents are kept for a day (no permanent links); others stay'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h, 'desktop', { sources: { openverse: false } });
  await page.evaluate(() => {
    const hit = (p, id, at) => ({ key: p + ':' + id, provider: p, id, thumb: 'https://pixabay.com/get/w' + id + '_640.jpg', w: 800, h: 600, at, hit: { id, provider: p, thumb: 'https://pixabay.com/get/w' + id + '_640.jpg', importUrl: 'https://pixabay.com/get/l' + id + '.jpg' } });
    localStorage.setItem('le-stock-favs', JSON.stringify([hit('pixabay', 'old', Date.now() - 25 * 3600e3), hit('pixabay', 'new', Date.now() - 3600e3), Object.assign(hit('openverse', 'ov', Date.now() - 90 * 864e5), { thumb: 'https://api.openverse.org/thumb/1.jpg' })]));
  });
  await page.evaluate(() => LEStudioStock.open({ c: window.LEStudio }));
  await page.waitForSelector('.lsg-ov.is-on');
  await page.click('.lsg-ov .lsg-nav[data-view="favs"], .lsg-ov .lsg-chip[data-view="favs"]');
  await page.waitForFunction(() => document.querySelectorAll('.lsg-ov .lsg-tile').length > 0);
  const keys = await page.$$eval('.lsg-ov .lsg-tile', (t) => t.map((x) => x.dataset.key).sort());
  h.assert.equal(keys.join(), 'openverse:ov,pixabay:new', 'the Pixabay favourite older than a day is gone: ' + keys);
};

module.exports = cases;
