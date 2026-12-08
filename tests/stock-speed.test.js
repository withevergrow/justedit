'use strict';
/* Online photo search, reliable and fast (le-stock.js request layer, le-studio-stock.js gallery, le-studio-photos.js panel):
   one shared, deduplicated request per search for the Photos panel, its See all page and the large gallery; per-request
   time limits and one retry; honest per-library states (never "No photos" while a library is still answering or failed);
   Try again; Pixabay's own request rules and its plain-text errors; the "Open media gallery" button.
   Every online host is stubbed with realistic delays: Openverse slow (seconds, sometimes 20 s) or failing (status 0, 503),
   Pixabay fast. STOCK_SPEED_OUT=<file> also writes the measured timings as JSON. */
const fs = require('fs');
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-expose-headers': 'Retry-After' };
const POOL = ['arch-01', 'arch-02', 'books-01', 'books-02', 'garden-01', 'garden-02', 'still-01', 'still-02', 'sky-01', 'soft-01'];
function library() {
  const images = [];
  const kinds = [['food', 'Espresso and croissant on marble', ['coffee', 'breakfast']], ['pets', 'Golden retriever on a linen sofa', ['dog', 'sofa']]];
  for (let i = 0; i < 24; i++) {
    const k = kinds[i % kinds.length];
    const f = 'assets/photos/collage/' + POOL[i % POOL.length] + '.jpg';
    images.push({ id: k[0] + '-' + String(i).padStart(3, '0'), cat: k[0], file: f, thumb: f, w: 1200, h: i % 2 ? 900 : 1500, alt: k[1] + ' ' + i, tags: k[2] });
  }
  return JSON.stringify({ version: 1, images });
}
async function jpeg(page) {
  const b64 = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 320; c.height = 240;
    const x = c.getContext('2d'); x.fillStyle = '#4a7fb5'; x.fillRect(0, 0, 320, 240);
    return c.toDataURL('image/jpeg', 0.8).split(',')[1];
  });
  return Buffer.from(b64, 'base64');
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/* squareFrom: pages from this one on are square photos (Pixabay has no square filter; earlier pages are 3:2) */
function pixabayHits(q, page, per, total, squareFrom) {
  const hits = [];
  const start = (page - 1) * per;
  const sq = squareFrom && page >= squareFrom;
  for (let i = start; i < Math.min(total, start + per); i++) hits.push({ id: 5000 + i, pageURL: 'https://pixabay.com/photos/p-' + i + '/', previewURL: 'https://pixabay.com/get/p' + i + '_150.jpg', webformatURL: 'https://pixabay.com/get/w' + i + '_640.jpg', largeImageURL: 'https://pixabay.com/get/l' + i + '_1280.jpg', imageWidth: 1600, imageHeight: sq ? 1600 : 1067, user: 'Pix ' + i, tags: q + ', travel' });
  return { total, totalHits: total, hits };
}
function openverseResults(q, page, per, total) {
  const results = [];
  const start = (page - 1) * per;
  for (let i = start; i < Math.min(total, start + per); i++) results.push({ id: 'ov-' + i, title: q + ' ' + i, url: 'https://api.openverse.org/img/' + i + '.jpg', thumbnail: 'https://api.openverse.org/thumb/' + i + '.jpg', creator: 'Archive ' + i, license: 'by', width: 900, height: 600, foreign_landing_url: 'https://example.org/' + i, attribution: '"' + q + '" by Archive ' + i + ' is licensed under CC BY 2.0.' });
  return { result_count: total, page, results };
}
/* net: what each library does next. ov / px: { delay, mode, total }; mode 'ok', 'fail' (status 0), '503', '503once',
   'badkey' (Pixabay's plain-text 400), '429' (Retry-After: retryAfter, default 30). failQ: a pattern; a search whose words
   match it fails (status 0) whatever the mode. calls: every search request, in order. */
async function setup(browser, base, h, vp, cfg) {
  cfg = cfg || {};
  const net = { ov: Object.assign({ delay: 2500, mode: 'ok', total: 60 }, cfg.ov), px: Object.assign({ delay: 250, mode: 'ok', total: 120 }, cfg.px), calls: [] };
  const page = await h.open(browser, base, '/404-not-a-page', vp || 'desktop');
  await page.route(/\/assets\/data\/stock-local\.json(\?.*)?$/, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: library() }));
  const img = await jpeg(page);
  await page.route(/^https:\/\/(api\.openverse\.org|pixabay\.com|api\.pexels\.com|api\.unsplash\.com|api\.iconify\.design)\//, async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const url = new URL(req.url());
    const json = (status, body, extra) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body), headers: Object.assign({}, CORS, extra || {}) }).catch(() => {});
    /* Iconify (vector searches only): answers at once with no icons, so the counts here are Openverse's and Pixabay's. */
    if (url.hostname === 'api.iconify.design') return json(200, { icons: [], total: 0, limit: 32, start: 0, collections: {} });
    const isOv = url.pathname === '/v1/images/';
    const isPx = url.hostname === 'pixabay.com' && url.pathname === '/api/';
    if (!isOv && !isPx) return route.fulfill({ status: 200, contentType: 'image/jpeg', body: img, headers: CORS }).catch(() => {});
    const lib = isOv ? 'openverse' : 'pixabay';
    const c = isOv ? net.ov : net.px;
    const qp = (k) => url.searchParams.get(k);
    net.calls.push({ lib, q: isOv ? qp('q') : qp('q'), page: Number(qp('page') || 1), per: Number(qp(isOv ? 'page_size' : 'per_page')), params: Object.fromEntries(url.searchParams), mode: c.mode, at: Date.now() });
    const mode = c.failQ && c.failQ.test(qp('q') || '') ? 'fail' : c.mode;
    if (mode === '503once') c.mode = 'ok';
    if (c.delay) await wait(c.delay);
    if (mode === 'fail') return route.abort('failed').catch(() => {});
    if (mode === '503' || mode === '503once') return json(503, { detail: 'Service unavailable' });
    if (mode === '429') return json(429, { detail: 'Too many' }, { 'retry-after': String(c.retryAfter || 30) });
    if (mode === 'badkey') return route.fulfill({ status: 400, contentType: 'text/plain', body: '[ERROR 400] Invalid or missing API key', headers: CORS }).catch(() => {});
    if (isOv) return json(200, openverseResults(qp('q'), Number(qp('page') || 1), Number(qp('page_size') || 20), c.total));
    /* Pixabay serves at most 500 hits a search; a page past them answers a plain-text 400 */
    if ((Number(qp('page') || 1) - 1) * Number(qp('per_page') || 20) >= Math.min(500, c.total)) return route.fulfill({ status: 400, contentType: 'text/plain', body: '[ERROR 400] "page" is out of valid range.', headers: CORS }).catch(() => {});
    return json(200, pixabayHits(qp('q'), Number(qp('page') || 1), Number(qp('per_page') || 20), c.total, c.squareFrom));
  });
  page.errors.length = 0;
  await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate((c) => { localStorage.removeItem('le-stock-favs'); localStorage.removeItem('le-stock-recent'); localStorage.removeItem('le-stock-searches'); localStorage.setItem('le-stock-sources', JSON.stringify(c.sources || {})); localStorage.setItem('le-online-libs', JSON.stringify('allow')); }, cfg);
  await page.evaluate(() => window.LEStudio.useSample());
  await page.waitForFunction(() => window.LEStudio.scene.layers().length > 0);
  await h.need(page, ['stock', 'stockui', 'photospanel']).catch(() => {});
  await page.evaluate((c) => {
    LE.stock.setKeys({ pixabay: c.noPixabay ? '' : 'PIXKEY-test-1234', pexels: '', unsplash: '' });
    /* quick pauses in tests (the 25 s / 8 s limits stay unless a case lowers them) */
    if (LE.stock._tune) LE.stock._tune(Object.assign({ backoff: 60 }, c.tune || {}));
  }, cfg);
  await page.waitForTimeout(200);
  return { page, net };
}
const searches = (net, lib, pageNo) => net.calls.filter((c) => c.lib === lib && (pageNo == null || c.page === pageNo));
const TOP = '#sx-panel-body .pk-page.is-top';
async function typeInPanel(page, h, q) {
  await h.openPanel(page, 'photos');
  await page.waitForSelector('#sx-panel-body .ph-search input');
  const t = Date.now();
  await page.fill('#sx-panel-body .ph-search input', q);
  return t;
}
/* Click in the page and count the milliseconds until a selector is on screen (checked every frame): time to render. */
function clickUntil(page, click, until) {
  return page.evaluate(([c, u]) => new Promise((resolve) => {
    const t = performance.now();
    document.querySelector(c).click();
    (function f() { if (document.querySelector(u)) resolve(Math.round(performance.now() - t)); else if (performance.now() - t > 30000) resolve(-1); else requestAnimationFrame(f); })();
  }), [click, until]);
}
/* Poll while waiting: the grid must never say "No photos" (or show an empty state) while a library is answering. */
function watchBlank(page, scope) {
  return page.evaluate((sel) => {
    window.__blank = [];
    const look = () => {
      document.querySelectorAll(sel).forEach((root) => {
        const st = root.querySelector('.lsg-grid > .lsg-state');
        if (st && !st.hasAttribute('data-state')) window.__blank.push(st.textContent.slice(0, 80));
      });
    };
    window.__blankTimer = setInterval(look, 100);
    new MutationObserver(look).observe(document.body, { subtree: true, childList: true });
  }, scope);
}
const blanks = (page) => page.evaluate(() => window.__blank || []);

const cases = {};
const metrics = {};

cases['regression: two new searches while one is answering still show its photos (See all and the large gallery never stay blank)'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop', { sources: { openverse: false }, px: { delay: 1500 } });
  await page.evaluate(() => LEStudioStock.open({ c: window.LEStudio }));
  await page.waitForSelector('.lsg-ov.is-on .lsg-tile');
  await watchBlank(page, '.lsg-ov');
  await page.evaluate(() => LEStudioStock.set({ q: 'taj mahal', view: 'browse', src: 'all' }));
  /* wait until the search is on its way, then start it again twice (what opening See all used to do) */
  const t0 = Date.now();
  while (!searches(net, 'pixabay').length && Date.now() - t0 < 5000) await wait(25);
  h.assert(searches(net, 'pixabay').length === 1, 'the first search went out');
  await page.evaluate(() => { LEStudioStock.set({ q: 'taj mahal' }); LEStudioStock.set({ q: 'taj mahal' }); });
  await page.waitForSelector('.lsg-ov .lsg-tile[data-provider="pixabay"]', { timeout: 8000 });
  h.assert.equal(searches(net, 'pixabay', 1).length, 1, 'the repeat searches reused the request in flight');
  h.assert.equal((await blanks(page)).length, 0, 'never a "No photos" state while answering: ' + (await blanks(page)));
  h.assert.noErrors(page);
};

cases['one request per search: the panel, See all and the large gallery share it; See all and the gallery show the panel\'s photos at once'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop', { ov: { delay: 3000 }, px: { delay: 300 } });
  const t0 = await typeInPanel(page, h, 'Taj Mahal ');
  await page.waitForSelector('#sx-panel-body [data-group="free"] .ph-item[data-key^="pixabay:"]', { timeout: 6000 });
  const panelFirst = Date.now() - t0;
  h.assert.equal(searches(net, 'pixabay', 1).length, 1, 'one Pixabay search');
  h.assert.equal(searches(net, 'openverse', 1).length, 1, 'one Openverse search (still answering)');
  h.assert.equal(searches(net, 'pixabay', 1)[0].q, 'Taj Mahal', 'the words, trimmed');
  /* See all while Openverse is still answering: Pixabay's photos are there at once, Openverse's request is reused. */
  const seeAllFirst = await clickUntil(page, '#sx-panel-body [data-group="free"] .pk-more', TOP + ' .lsg-tile[data-provider="pixabay"]');
  await watchBlank(page, TOP + ' .lsg, .lsg-ov');
  await page.waitForSelector(TOP + ' .lsg-tile[data-provider="openverse"]', { timeout: 8000 });
  h.assert.equal(searches(net, 'openverse', 1).length, 1, 'See all reused the Openverse request in flight');
  h.assert.equal(searches(net, 'pixabay', 1).length, 1, 'See all reused the Pixabay answer');
  /* The large gallery: the same photos, the same search, at once, with no new request for them. */
  const galleryFirst = await clickUntil(page, TOP + ' .lsg-expand', '.lsg-ov.is-on .lsg-tile[data-provider="pixabay"]');
  h.assert(await page.locator('.lsg-ov .lsg-tile[data-provider="openverse"]').count() > 0, 'Openverse photos too');
  h.assert.equal((await page.inputValue('.lsg-bigsearch input')).trim(), 'Taj Mahal', 'the gallery keeps the search');
  h.assert.equal(searches(net, 'openverse', 1).length + searches(net, 'pixabay', 1).length, 2, 'still one first-page request per library');
  h.assert.equal((await blanks(page)).length, 0, 'never blank: ' + (await blanks(page)));
  h.assert(seeAllFirst >= 0 && seeAllFirst < 1500 && galleryFirst >= 0 && galleryFirst < 1500, 'See all ' + seeAllFirst + ' ms, gallery ' + galleryFirst + ' ms');
  Object.assign(metrics, { panelFirstOnlineMs: panelFirst, seeAllFirstOnlineMs: seeAllFirst, galleryFirstOnlineMs: galleryFirst });
  h.assert.noErrors(page);
};

cases['speed: time to first online photo and to render, panel, See all and gallery (Openverse 9 s, Pixabay 0.3 s)'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop', { ov: { delay: 9000 }, px: { delay: 300 } });
  const out = {};
  const t0 = await typeInPanel(page, h, 'eiffel tower');
  await page.waitForSelector('#sx-panel-body [data-group="free"] .ph-item[data-key^="pixabay:"] img', { timeout: 8000 });
  out.panelFirstOnline = Date.now() - t0;
  out.panelRequestAt = searches(net, 'pixabay', 1)[0].at - t0;
  let t = Date.now();
  out.seeAllFirstOnline = await clickUntil(page, '#sx-panel-body [data-group="free"] .pk-more', TOP + ' .lsg-tile[data-provider="pixabay"]');
  await page.waitForSelector(TOP + ' .lsg-tile[data-provider="openverse"]', { timeout: 20000 });
  out.seeAllOpenverse = Date.now() - t;
  out.galleryFirstOnline = await clickUntil(page, TOP + ' .lsg-expand', '.lsg-ov.is-on .lsg-tile[data-provider="pixabay"]');
  out.requests = net.calls.length;
  out.requestsPage1 = net.calls.filter((c) => c.page === 1).length;
  /* render cost of one paint of the large gallery (layout of all its tiles) */
  out.galleryTiles = await page.locator('.lsg-ov .lsg-tile').count();
  console.log('    speed ' + JSON.stringify(out));
  Object.assign(metrics, { speed: out });
  if (process.env.STOCK_SPEED_OUT) fs.writeFileSync(process.env.STOCK_SPEED_OUT, JSON.stringify(metrics, null, 2));
  h.assert(out.seeAllFirstOnline >= 0 && out.seeAllFirstOnline < 1500, 'See all shows the panel\'s online photos at once: ' + out.seeAllFirstOnline + ' ms');
  h.assert.equal(out.requestsPage1, 2, 'one first-page request per library in all: ' + out.requestsPage1);
};

cases['a 20 s Openverse: skeletons and a plain line while it answers, never "No photos"; its photos join when they come'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop', { noPixabay: true, ov: { delay: 20000 } });
  await page.evaluate(() => LEStudioStock.open({ c: window.LEStudio }));
  await page.waitForSelector('.lsg-ov.is-on');
  await watchBlank(page, '.lsg-ov');
  await page.fill('.lsg-bigsearch input', 'taj mahal');
  await page.waitForSelector('.lsg-ov .lsg-skels', { timeout: 3000 });
  h.assert(/Searching Openverse/.test(await page.textContent('.lsg-ov .lsg-notes')), 'says who is searching');
  await page.waitForSelector('.lsg-ov .lsg-libnote[data-state="slow"]', { timeout: 8000 });
  h.assert(/Openverse is slow right now\. Its photos will join here/.test(await page.textContent('.lsg-ov .lsg-libnote[data-state="slow"]')), 'the slow line');
  h.assert.equal(await page.textContent('.lsg-ov .lsg-count-live'), 'Searching…', 'the header count says it is searching, not an old number');
  await page.waitForSelector('.lsg-ov .lsg-tile[data-provider="openverse"]', { timeout: 26000 });
  h.assert.equal(searches(net, 'openverse', 1).length, 1, 'one request (no retry for a slow answer)');
  h.assert.equal(await page.locator('.lsg-ov .lsg-libnote').count(), 0, 'the line goes when it answered');
  h.assert.equal((await blanks(page)).length, 0, 'never blank: ' + (await blanks(page)));
  h.assert.noErrors(page);
};

cases['Openverse fails (status 0): retried once, Pixabay\'s photos show, a plain line with Try again; Try again asks only Openverse'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop', { ov: { delay: 300, mode: 'fail' }, px: { delay: 200 } });
  await page.evaluate(() => LEStudioStock.open({ c: window.LEStudio }));
  await page.waitForSelector('.lsg-ov.is-on');
  await page.fill('.lsg-bigsearch input', 'taj mahal');
  await page.waitForSelector('.lsg-ov .lsg-tile[data-provider="pixabay"]', { timeout: 5000 });
  await page.waitForSelector('.lsg-ov .lsg-libnote[data-provider="openverse"][data-state="error"]', { timeout: 8000 });
  h.assert.equal(searches(net, 'openverse').length, 2, 'one automatic retry for a network failure');
  const note = await page.textContent('.lsg-ov .lsg-libnote[data-provider="openverse"]');
  h.assert(/Openverse could not be reached/.test(note) && /Try again/.test(note), 'plain words and Try again: ' + note);
  net.ov.mode = 'ok';
  const px0 = searches(net, 'pixabay', 1).length;
  /* with the keyboard: focus is not dropped to the page when the line's button goes */
  await page.focus('.lsg-ov .lsg-libnote[data-provider="openverse"] button');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(100);
  const f = await page.evaluate(() => { const a = document.activeElement; return { tag: a && a.tagName, inside: !!(a && a.closest('.lsg-ov')) }; });
  h.assert(f.tag !== 'BODY' && f.inside, 'focus stays in the gallery: ' + JSON.stringify(f));
  await page.waitForSelector('.lsg-ov .lsg-tile[data-provider="openverse"]', { timeout: 5000 });
  h.assert.equal(searches(net, 'pixabay', 1).length, px0, 'Try again did not ask Pixabay again');
  h.assert(await page.locator('.lsg-ov .lsg-tile[data-provider="pixabay"]').count() > 0, 'Pixabay\'s photos stayed');
  h.assert.noErrors(page, [/Failed to load resource/]);
};

cases['a 503 once: a keyed library retries and its photos come; anonymous Openverse is not retried (its budget is small)'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop', { ov: { delay: 200, mode: '503once' }, px: { delay: 100, mode: '503once' } });
  const r = await page.evaluate(() => LE.stock.search('harbour', { provider: 'openverse' }).then((x) => x.hits.length, (e) => 'error ' + e.status));
  h.assert.equal(r, 'error 503', 'anonymous Openverse: the 503 is said, not retried');
  h.assert.equal(searches(net, 'openverse').length, 1, 'one request');
  const rp = await page.evaluate(() => LE.stock.search('harbour', { provider: 'pixabay' }).then((x) => x.hits.length, (e) => 'error ' + e.status));
  h.assert(rp > 0, 'Pixabay answered after one retry: ' + rp);
  h.assert.equal(searches(net, 'pixabay').length, 2, 'two Pixabay requests');
  await page.evaluate(() => LE.stock.clear('openverse'));
  /* a 4xx is never retried */
  net.px.mode = 'badkey';
  await page.evaluate(() => LE.stock.setKeys({ pixabay: 'PIXKEY-test-1234' }));
  await page.evaluate(() => LE.stock.search('harbour sea', { provider: 'pixabay' }).catch(() => null));
  h.assert.equal(searches(net, 'pixabay').length, 3, 'no retry for a 400');
  /* the same search twice at once: one request; again later: from the cache */
  net.ov.mode = 'ok';
  const both = await page.evaluate(() => Promise.all([LE.stock.search('lighthouse', { provider: 'openverse' }), LE.stock.search('  LIGHTHOUSE ', { provider: 'openverse' })]).then((a) => a[0] === a[1]));
  h.assert(both, 'the same answer object');
  await page.evaluate(() => LE.stock.search('Lighthouse', { provider: 'openverse' }));
  h.assert.equal(searches(net, 'openverse').filter((c) => /lighthouse/i.test(c.q)).length, 1, 'one request for three asks');
  h.assert(await page.evaluate(() => !!LE.stock.peek('lighthouse', { provider: 'openverse' })), 'peek sees it');
  /* a request that takes longer than its limit is aborted and named as slow */
  await page.evaluate(() => LE.stock._tune({ openverse: 400, openverseAnon: 400, budget: 0 }));
  net.ov.delay = 1500;
  const slow = await page.evaluate(() => LE.stock.search('volcano', { provider: 'openverse' }).then(() => null, (e) => ({ timeout: e.timeout, status: e.status, msg: e.message })));
  h.assert(slow && slow.timeout && slow.status === 0 && /took too long/.test(slow.msg), 'time limit: ' + JSON.stringify(slow));
};

cases['only Openverse, and it cannot answer: "Could not reach Openverse" with Try again, never "No photos"'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h, 'desktop', { noPixabay: true, ov: { delay: 100, mode: 'fail' } });
  await page.evaluate(() => LEStudioStock.open({ c: window.LEStudio }));
  await page.waitForSelector('.lsg-ov.is-on');
  await watchBlank(page, '.lsg-ov');
  await page.fill('.lsg-bigsearch input', 'taj mahal');
  await page.waitForSelector('.lsg-ov .lsg-state[data-state="failed"]', { timeout: 8000 });
  const t = await page.textContent('.lsg-ov .lsg-state[data-state="failed"]');
  h.assert(/Could not reach Openverse/.test(t) && /Try again/.test(t) && !/No photos/.test(t), 'honest state: ' + t);
  h.assert(/Openverse’s photos may still be there/.test(t), 'says whose photos may be there: ' + t);
  h.assert.equal(await page.locator('.lsg-ov button:has-text("Try again")').count(), 1, 'one Try again, not a banner and a state that say the same');
  h.assert.equal(await page.textContent('.lsg-ov .lsg-count-live'), '', 'no photo count over a failed search');
  h.assert.equal((await blanks(page)).length, 0, 'never "No photos": ' + (await blanks(page)));
  /* Try again with the keyboard: focus stays in the dialog, on the line that says what happens now */
  await page.focus('.lsg-ov .lsg-state[data-state="failed"] .btn-gold');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  const f = await page.evaluate(() => { const a = document.activeElement; return { tag: a && a.tagName, inside: !!(a && a.closest('.lsg-ov')), cls: a && a.className }; });
  h.assert(f.tag !== 'BODY' && f.inside, 'focus kept in the gallery after Try again: ' + JSON.stringify(f));
  h.assert.noErrors(page, [/Failed to load resource/]);
};

cases['Pixabay: the documented request (orientation, colour, page size, safe search, type, page); a bad key says so with Fix key'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop', { sources: { openverse: false }, px: { delay: 100 } });
  await page.evaluate(() => LEStudioStock.open({ c: window.LEStudio }));
  await page.waitForSelector('.lsg-ov.is-on');
  await page.click('.lsg-orient button:has-text("Landscape")');
  await page.click('.lsg-sw[aria-label="Purple"]');
  await page.fill('.lsg-bigsearch input', 'taj mahal ' + 'x'.repeat(120));
  await page.waitForSelector('.lsg-ov .lsg-tile[data-provider="pixabay"]', { timeout: 5000 });
  const p = searches(net, 'pixabay', 1).slice(-1)[0].params;
  h.assert.equal(p.orientation, 'horizontal', 'orientation');
  h.assert.equal(p.colors, 'lilac', 'colour');
  h.assert(Number(p.per_page) >= 3 && Number(p.per_page) <= 200, 'per_page ' + p.per_page);
  h.assert.equal(p.safesearch, 'true', 'safe search');
  h.assert.equal(p.image_type, 'photo', 'photos');
  h.assert.equal(p.page, '1', 'page');
  h.assert(p.q.length <= 100, 'q at most 100 characters: ' + p.q.length);
  /* a page past Pixabay's 500 hits answers 400: the end of the results, not an error */
  const end = await page.evaluate(() => LE.stock.search('taj', { provider: 'pixabay', page: 30, perPage: 24 }).then((r) => r.end === true && r.hits.length === 0, (e) => 'error ' + e.message));
  net.px.mode = 'ok';
  h.assert.equal(end, true, 'page out of range ends the results');
  /* a bad key: Pixabay's plain-text 400 */
  net.px.mode = 'badkey';
  await page.click('.lsg-sw[aria-label="Any colour"]');
  /* Pixabay is the only library here, so the grid itself says so (once: no second line above it) */
  await page.waitForSelector('.lsg-ov .lsg-state[data-state="key"]', { timeout: 6000 });
  const note = await page.textContent('.lsg-ov .lsg-state[data-state="key"]');
  h.assert(/Pixabay did not accept the saved key/.test(note) && /Fix key/.test(note), 'plain message and Fix key: ' + note);
  h.assert.equal(await page.locator('.lsg-ov button:has-text("Fix key")').count(), 1, 'one Fix key');
  await page.click('.lsg-ov .lsg-state[data-state="key"] button:has-text("Fix key")');
  await page.waitForSelector('.pls-ov .pls-guide[data-provider="pixabay"]', { timeout: 6000 });
  h.assert(/Pixabay/.test(await page.textContent('.pls-ov')), 'Fix key opens the Pixabay guide');
  /* the refused key stays named on the next search (the library sits out until a new key is saved) */
  await page.keyboard.press('Escape');
  await page.waitForSelector('.pls-ov', { state: 'detached', timeout: 4000 });
  h.assert(await page.isVisible('.lsg-ov'), 'Escape closes the guide first, the gallery stays');
  await page.fill('.lsg-bigsearch input', 'red fort');
  await page.waitForSelector('.lsg-ov .lsg-state[data-state="key"]', { timeout: 4000 });
  h.assert.equal(await page.evaluate(() => LE.stock.keys().pixabay), '', 'the refused key is not kept');
  h.assert(!(await page.content()).includes('PIXKEY-test-1234'), 'the key is never shown');
  h.assert.noErrors(page, [/Failed to load resource/]);
};

cases['a resting library is named with when it is back; Try now asks again'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop', { sources: { openverse: false }, px: { delay: 100, mode: '429' } });
  await page.evaluate(() => LEStudioStock.open({ c: window.LEStudio }));
  await page.waitForSelector('.lsg-ov.is-on');
  await page.fill('.lsg-bigsearch input', 'taj mahal');
  /* the only library is resting: the grid says so (not "Could not reach ... check the connection"), once */
  await page.waitForSelector('.lsg-ov .lsg-state[data-state="rest"]', { timeout: 6000 });
  const t = await page.textContent('.lsg-ov .lsg-state[data-state="rest"]');
  h.assert(/Pixabay asked for a short break/.test(t) && /back in about (2\d|30) s/.test(t), 'named, with when: ' + t);
  h.assert.equal(await page.locator('.lsg-ov .lsg-state[data-state="failed"]').count(), 0, 'never "could not reach" for a library that is resting');
  h.assert(!/check the connection/i.test(await page.textContent('.lsg-ov')), 'no "check the connection"');
  h.assert.equal(await page.locator('.lsg-ov button:has-text("Try now")').count(), 1, 'one Try now');
  h.assert.equal(await page.locator('.lsg-ov .lsg-srcs [data-src="pixabay"] .lsg-dot.is-rest').count(), 1, 'the chip dot shows the rest at once');
  h.assert.equal(searches(net, 'pixabay').length, 1, 'no retry for a 429');
  /* a new search while it rests: still named (it is left out, not hidden) */
  await page.fill('.lsg-bigsearch input', 'red fort');
  await page.waitForFunction(() => /red fort/.test((document.querySelector('.lsg-ov .lsg-state[data-state="rest"]') || {}).textContent || ''), null, { timeout: 4000 });
  h.assert.equal(searches(net, 'pixabay').length, 1, 'no request while it rests');
  net.px.mode = 'ok';
  await page.click('.lsg-ov .lsg-state[data-state="rest"] button:has-text("Try now")');
  await page.waitForSelector('.lsg-ov .lsg-tile[data-provider="pixabay"]', { timeout: 5000 });
  h.assert.noErrors(page, [/Failed to load resource/]);
};

cases['the Photos panel names a library that failed, with Try again, and never says "no photos" meanwhile'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop', { noPixabay: true, ov: { delay: 200, mode: 'fail' } });
  await typeInPanel(page, h, 'taj mahal');
  await page.waitForSelector('#sx-panel-body .ph-libnote[data-provider="openverse"][data-state="error"]', { timeout: 8000 });
  h.assert(/Openverse could not be reached/.test(await page.textContent('#sx-panel-body .ph-online')), 'the line');
  h.assert.equal(await page.locator('#sx-panel-body .ph-empty .pk-empty, #sx-panel-body .ph-empty *').count(), 0, 'no empty state while a library failed');
  net.ov.mode = 'ok';
  await page.click('#sx-panel-body .ph-libnote[data-provider="openverse"] button');
  await page.waitForSelector('#sx-panel-body [data-group="free"] .ph-item[data-key^="openverse:"]', { timeout: 6000 });
  h.assert.equal(await page.locator('#sx-panel-body .ph-online').count(), 0, 'the line goes');
  h.assert.noErrors(page, [/Failed to load resource/]);
};

cases['Elements vectors share the request: two callers, one search per library'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop', { ov: { delay: 400 }, px: { delay: 100 } });
  const n = await page.evaluate(() => Promise.all([LEStudioStock.findOnline('castle', { kind: 'vector' }), LEStudioStock.findOnline('castle', { kind: 'vector' })]).then((a) => [a[0].items.length, a[1].items.length]));
  h.assert(n[0] > 0 && n[0] === n[1], 'both got the vectors: ' + n);
  h.assert.equal(searches(net, 'openverse').length, 1, 'one Openverse vector search');
  h.assert.equal(searches(net, 'pixabay').length, 1, 'one Pixabay vector search');
  h.assert.equal(searches(net, 'pixabay')[0].params.image_type, 'vector', 'Pixabay vectors');
};

cases['a resting library rejoins by itself when its rest ends: two at once, and after a new search; dot and line follow'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop', { ov: { delay: 100, mode: '429', retryAfter: 2 }, px: { delay: 100, mode: '429', retryAfter: 2 } });
  await page.evaluate(() => LEStudioStock.open({ c: window.LEStudio }));
  await page.waitForSelector('.lsg-ov.is-on');
  await page.fill('.lsg-bigsearch input', 'taj mahal');
  await page.waitForSelector('.lsg-ov .lsg-state[data-state="rest"]', { timeout: 6000 });
  h.assert.equal(await page.locator('.lsg-ov .lsg-srcs .lsg-dot.is-rest').count(), 2, 'both dots show the rest');
  net.ov.mode = 'ok'; net.px.mode = 'ok';
  await page.waitForSelector('.lsg-ov .lsg-tile[data-provider="openverse"]', { timeout: 6000 });
  await page.waitForSelector('.lsg-ov .lsg-tile[data-provider="pixabay"]', { timeout: 6000 });
  h.assert.equal(await page.locator('.lsg-ov .lsg-srcs .lsg-dot.is-rest').count(), 0, 'dots back to connected');
  h.assert.equal(await page.locator('.lsg-ov .lsg-libnote[data-state="rest"]').count(), 0, 'no stale "back in" line');
  /* a new search while one rests: it still rejoins, on the new search */
  net.px.mode = '429';
  await page.fill('.lsg-bigsearch input', 'red fort');
  await page.waitForSelector('.lsg-ov .lsg-libnote[data-provider="pixabay"][data-state="rest"]', { timeout: 6000 });
  await page.fill('.lsg-bigsearch input', 'zzqb harbour');
  net.px.mode = 'ok';
  await page.waitForFunction(() => document.querySelectorAll('.lsg-ov .lsg-tile[data-provider="pixabay"]').length > 0 && !document.querySelector('.lsg-ov .lsg-libnote[data-state="rest"]'), null, { timeout: 7000 });
  h.assert(searches(net, 'pixabay').some((c) => c.q === 'zzqb harbour' && c.mode === 'ok'), 'it asked for the search on screen');
  h.assert.noErrors(page, [/Failed to load resource/]);
};

cases['prefetch never spends tight quotas: idle warm-up asks only Pixabay; anonymous Openverse and Unsplash never; a library running low is skipped'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h, 'desktop', {});
  const r = await page.evaluate(() => {
    const s = LE.stock, keep = { peek: s.peek, pending: s.pending, search: s.search, quota: s.quota };
    LE.stock.setKeys({ pixabay: 'PIXKEY-test-1234', pexels: 'PEXKEY-test-1234', unsplash: 'UNSKEY-test-1234' });
    let calls = [], low = '';
    s.peek = (q, o) => (o.page === 1 ? { hits: [{}], total: 500, perPage: 20 } : null);
    s.pending = () => 0;
    s.search = (q, o) => { calls.push(o.provider); return Promise.resolve({ hits: [] }); };
    s.quota = (id) => (id === low ? { limit: 100, remaining: 4 } : null);
    const out = {};
    LEStudioStock.prefetch('castle', { idle: true }); out.idle = calls.slice().sort(); calls = [];
    LEStudioStock.prefetch('castle'); out.hover = calls.slice().sort(); calls = [];
    low = 'pixabay'; LEStudioStock.prefetch('castle'); out.low = calls.slice().sort();
    Object.assign(s, keep);
    LE.stock.setKeys({ pexels: '', unsplash: '' });
    return out;
  });
  h.assert.equal(r.idle.join(), 'pixabay', 'idle: only the roomy library: ' + r.idle);
  h.assert.equal(r.hover.join(), 'pexels,pixabay', 'asked: Pexels too, never Unsplash or anonymous Openverse: ' + r.hover);
  h.assert(r.low.indexOf('pixabay') < 0, 'a library with few requests left is skipped: ' + r.low);
};

cases['Square with Pixabay: pages of wide photos are skipped at once (no false "No photos"); none at all says so plainly'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop', { sources: { openverse: false }, px: { delay: 100, total: 500, squareFrom: 2 } });
  await page.evaluate(() => LEStudioStock.open({ c: window.LEStudio }));
  await page.waitForSelector('.lsg-ov.is-on');
  await page.click('.lsg-orient button:has-text("Square")');
  await page.fill('.lsg-bigsearch input', 'zzqx tower');
  await watchBlank(page, '.lsg-ov');
  await page.waitForSelector('.lsg-ov .lsg-tile[data-provider="pixabay"]', { timeout: 6000 });
  h.assert.equal((await blanks(page)).length, 0, 'never "No photos" while pages are skipped: ' + (await blanks(page)));
  h.assert(/^\d+\+? photos?$/.test(await page.textContent('.lsg-ov .lsg-count-live')), 'header count: ' + await page.textContent('.lsg-ov .lsg-count-live'));
  /* no square photo on any page: a few pages, then plain words and the way out */
  net.px.squareFrom = 0;
  const n0 = searches(net, 'pixabay').length;
  await page.fill('.lsg-bigsearch input', 'zzqy tower');
  await page.waitForSelector('.lsg-ov .lsg-state[data-state="sparse"]', { timeout: 8000 });
  const t = await page.textContent('.lsg-ov .lsg-state[data-state="sparse"]');
  h.assert(/Pixabay has few square photos/.test(t) && /Any shape/.test(t), 'says why: ' + t);
  const asked = searches(net, 'pixabay').filter((c) => c.q === 'zzqy tower').map((c) => c.page);
  h.assert(asked.length >= 2 && asked.length <= 4, 'a few pages asked at once, at most 4: ' + asked + ' (' + n0 + ' before)');
  h.assert.equal(await page.textContent('.lsg-ov .lsg-count-live'), '', 'no stale count');
  await page.click('.lsg-ov .lsg-state[data-state="sparse"] button:has-text("Any shape")');
  await page.waitForSelector('.lsg-ov .lsg-tile[data-provider="pixabay"]', { timeout: 5000 });
  h.assert.noErrors(page);
};

cases['a late failure of an older search does not mark a library that works as failing'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h, 'desktop', { noPixabay: true, ov: { delay: 1200, failQ: /tajx/ } });
  const r = await page.evaluate(async () => {
    const old = LE.stock.search('tajx', { provider: 'openverse' }).then(() => 'ok', (e) => 'failed ' + e.status);
    await new Promise((res) => setTimeout(res, 300));
    const now = await LE.stock.search('parisx', { provider: 'openverse' }).then((x) => x.hits.length);
    const o = await old;
    return { old: o, now, err: LE.stock.error('openverse'), status: LE.stock.providers().filter((p) => p.id === 'openverse')[0].status };
  });
  h.assert(/failed/.test(r.old) && r.now > 0, 'the old search failed after the new one answered: ' + JSON.stringify(r));
  h.assert.equal(r.err, null, 'no error kept');
  h.assert.equal(r.status, 'ok', 'status ok');
};

cases['the panel, See all and the gallery use the same words; "slow" carries over at once; the panel line keeps its spinner beside the words'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h, 'desktop', { ov: { delay: 12000 }, px: { delay: 200 } });
  await typeInPanel(page, h, 'taj mahal');
  await page.waitForSelector('#sx-panel-body [data-group="free"] .ph-item[data-key^="pixabay:"]', { timeout: 4000 });
  await page.waitForSelector('#sx-panel-body .ph-libnote[data-state="busy"]', { timeout: 3000 });
  h.assert.equal((await page.textContent('#sx-panel-body .ph-libnote[data-state="busy"]')).trim(), 'Searching Openverse…', 'the panel says Searching, like the gallery');
  await page.waitForSelector('#sx-panel-body .ph-libnote[data-state="slow"]', { timeout: 6000 });
  const pl = (await page.textContent('#sx-panel-body .ph-libnote[data-state="slow"]')).trim();
  const geo = await page.$eval('#sx-panel-body .ph-libnote[data-state="slow"]', (n) => { const s = n.querySelector('.ph-spin').getBoundingClientRect(), t = n.querySelector('.ph-libtext').getBoundingClientRect(); return { sTop: s.top, sBottom: s.bottom, tTop: t.top, tLeft: t.left, sRight: s.right }; });
  h.assert(geo.tTop < geo.sBottom && geo.tLeft >= geo.sRight, 'spinner beside the words, not above them: ' + JSON.stringify(geo));
  const ms = await clickUntil(page, '#sx-panel-body [data-group="free"] .pk-more', TOP + ' .lsg-libnote[data-provider="openverse"][data-state="slow"]');
  h.assert(ms >= 0 && ms < 600, 'See all says "slow" at once, not "Searching" again: ' + ms + ' ms');
  const sl = (await page.textContent(TOP + ' .lsg-libnote[data-state="slow"]')).trim();
  h.assert.equal(sl, pl, 'same words in the panel and See all');
  const g = await clickUntil(page, TOP + ' .lsg-expand', '.lsg-ov.is-on .lsg-libnote[data-provider="openverse"][data-state="slow"]');
  h.assert(g >= 0 && g < 600, 'the gallery too: ' + g + ' ms');
  h.assert.noErrors(page);
};

cases['the panel\'s Try again asks only the library that failed, keeps the photos already there, and keeps focus'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop', { ov: { delay: 200, mode: 'fail' }, px: { delay: 100 } });
  await typeInPanel(page, h, 'taj mahal');
  await page.waitForSelector('#sx-panel-body [data-group="free"] .ph-item[data-key^="pixabay:"]', { timeout: 6000 });
  await page.waitForSelector('#sx-panel-body .ph-libnote[data-provider="openverse"][data-state="error"]', { timeout: 8000 });
  await page.$eval('#sx-panel-body [data-group="free"] .ph-item[data-key^="pixabay:"]', (n) => { window.__keep = n; });
  const px0 = searches(net, 'pixabay').length;
  net.ov.mode = 'ok';
  await page.focus('#sx-panel-body .ph-libnote[data-provider="openverse"] button');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(80);
  const f = await page.evaluate(() => { const a = document.activeElement; return { tag: a && a.tagName, cls: a && a.className, inPanel: !!(a && a.closest('#sx-panel-body')) }; });
  h.assert(f.tag !== 'BODY' && f.inPanel, 'focus stays in the panel: ' + JSON.stringify(f));
  await page.waitForSelector('#sx-panel-body [data-group="free"] .ph-item[data-key^="openverse:"]', { timeout: 6000 });
  h.assert(await page.evaluate(() => window.__keep.isConnected), 'Pixabay\'s photos were not redrawn');
  h.assert.equal(searches(net, 'pixabay').length, px0, 'Pixabay not asked again');
  h.assert.noErrors(page, [/Failed to load resource/]);
};

cases['the notes are quiet: paging in does not rebuild them or re-announce, the live region speaks only when a library changes state'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h, 'desktop', { sources: { openverse: false }, px: { delay: 80, total: 400 } });
  await page.evaluate(() => LEStudioStock.open({ c: window.LEStudio }));
  await page.waitForSelector('.lsg-ov.is-on');
  await page.fill('.lsg-bigsearch input', 'taj mahal');
  await page.waitForSelector('.lsg-ov .lsg-tile[data-provider="pixabay"]', { timeout: 5000 });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    window.__line = document.querySelector('.lsg-ov .lsg-count-line');
    window.__live = 0; window.__notes = 0;
    new MutationObserver((m) => { window.__live += m.length; }).observe(document.querySelector('.lsg-ov .lsg-live'), { childList: true, subtree: true, characterData: true });
    new MutationObserver((m) => { window.__notes += m.length; }).observe(document.querySelector('.lsg-ov .lsg-notes'), { childList: true, subtree: true, characterData: true });
  });
  const tiles0 = await page.locator('.lsg-ov .lsg-tile').count();
  for (let i = 0; i < 6; i++) { await page.evaluate(() => { const m = document.querySelector('.lsg-ov .lsg-main'); m.scrollTop = m.scrollHeight; }); await page.waitForTimeout(350); }
  const tiles1 = await page.locator('.lsg-ov .lsg-tile').count();
  const r = await page.evaluate(() => ({ same: window.__line === document.querySelector('.lsg-ov .lsg-count-line'), live: window.__live, notes: window.__notes, role: document.querySelector('.lsg-ov .lsg-notes').getAttribute('aria-live') }));
  h.assert(tiles1 > tiles0, 'it paged in: ' + tiles0 + ' -> ' + tiles1);
  h.assert(r.same, 'the count line kept its node');
  h.assert.equal(r.notes, 0, 'no change to the notes while paging');
  h.assert.equal(r.live, 0, 'nothing re-announced');
  h.assert.equal(r.role, null, 'the notes are not themselves a live region');
};

cases['Open media gallery beside a search box (Replace photo, collage picker): the box keeps its width, the button its words'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h, 'desktop', {});
  const out = [];
  for (const w of [314, 344, 420, 640]) {
    out.push(await page.evaluate(async (w) => {
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;left:0;top:0;z-index:9999;background:var(--surface);width:' + w + 'px';
      document.body.appendChild(host);
      LEStudioStock.render(window.LEStudio, host, { mode: 'pick' });
      await new Promise((r) => setTimeout(r, 100));
      const f = host.querySelector('.lsg-top input'), b = host.querySelector('.lsg-gallery-btn'), t = host.querySelector('.lsg-gallery-t');
      const o = { w, field: f.offsetWidth, btn: b.offsetWidth, words: t.offsetWidth, fBottom: f.getBoundingClientRect().bottom, bTop: b.getBoundingClientRect().top, row: b.parentNode.offsetWidth };
      host.remove();
      return o;
    }, w));
  }
  out.forEach((o) => {
    h.assert(o.words > 60, o.w + ': the button keeps its words: ' + JSON.stringify(o));
    h.assert(o.field >= 180, o.w + ': the search box keeps a usable width: ' + JSON.stringify(o));
    if (o.w < 520) h.assert(o.bTop >= o.fBottom - 1 && o.btn >= o.row - 2, o.w + ': its own full-width row under the box: ' + JSON.stringify(o));
    else h.assert(o.bTop < o.fBottom && o.field > o.btn, o.w + ': beside the box, which stays wider: ' + JSON.stringify(o));
  });
  h.assert.noErrors(page);
};

cases['Open media gallery follows each skin: square-cornered skins get square corners; the arrow stays readable in dark'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h, 'desktop', {});
  await page.evaluate(() => LEStudioStock.open({ c: window.LEStudio }));
  await page.waitForSelector('.lsg-ov.is-on');
  await page.evaluate(() => LEStudioStock.close());
  const res = [];
  for (const [skin, theme] of [['graphite', 'light'], ['folio', 'light'], ['paper', 'dark'], ['', 'dark'], ['lapis', 'dark']]) {
    res.push(await page.evaluate(([skin, theme]) => {
      const d = document.documentElement;
      if (skin) d.setAttribute('data-skin', skin); else d.removeAttribute('data-skin');
      d.setAttribute('data-theme', theme);
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;left:0;top:0;width:700px;background:var(--surface)';
      document.body.appendChild(host);
      LEStudioStock.render(window.LEStudio, host, { mode: 'pick' });
      const b = host.querySelector('.lsg-gallery-btn'), ar = b.querySelector(':scope > svg, :scope > .sx-ic');
      const probe = document.createElement('i'); probe.style.cssText = 'position:fixed;border-radius:var(--btn-radius, 999px);background:var(--surface)'; document.body.appendChild(probe);
      const cv = document.createElement('canvas'); cv.width = cv.height = 1; const x = cv.getContext('2d');
      x.fillStyle = getComputedStyle(probe).backgroundColor; x.fillRect(0, 0, 1, 1); const bg = Array.from(x.getImageData(0, 0, 1, 1).data);
      x.fillStyle = getComputedStyle(ar).color; x.fillRect(0, 0, 1, 1); const fg = Array.from(x.getImageData(0, 0, 1, 1).data);
      const o = { skin: skin || 'default', theme, radius: getComputedStyle(b).borderTopLeftRadius, want: getComputedStyle(probe).borderTopLeftRadius, bg, fg };
      probe.remove(); host.remove();
      return o;
    }, [skin, theme]));
  }
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  res.forEach((o) => {
    if (o.skin === 'graphite' || o.skin === 'folio') h.assert(parseFloat(o.radius) <= 8 && o.radius === o.want, o.skin + ': the skin\'s button corners: ' + o.radius + ' vs ' + o.want);
    const a = lum(o.fg), b = lum(o.bg), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    h.assert(ratio >= 3, o.skin + ' ' + o.theme + ': arrow contrast ' + ratio.toFixed(2));
  });
};

['desktop', 'phone'].forEach((vp) => {
  cases['Open media gallery (' + vp + '): a clear button with words, keyboard and screen-reader friendly, opens on the same search'] = async ({ browser, base, h }) => {
    const { page } = await setup(browser, base, h, vp, { px: { delay: 100 }, ov: { delay: 200 } });
    await typeInPanel(page, h, 'taj mahal');
    await page.waitForSelector('#sx-panel-body [data-group="free"] .ph-item[data-key^="pixabay:"]', { timeout: 6000 });
    await page.click('#sx-panel-body [data-group="free"] .pk-more');
    await page.waitForSelector(TOP + ' .lsg-gallery-btn');
    const b = await page.$eval(TOP + ' .lsg-gallery-btn', (n) => ({ text: n.textContent.trim(), label: n.getAttribute('aria-label'), popup: n.getAttribute('aria-haspopup'), h: n.offsetHeight, w: n.offsetWidth, row: n.parentNode.offsetWidth, right: n.getBoundingClientRect().right, vw: window.innerWidth, tag: n.tagName }));
    h.assert.equal(b.text, 'Open media gallery', 'says what it does');
    h.assert(b.label === 'Open media gallery' && b.popup === 'dialog' && b.tag === 'BUTTON', 'a named button that opens a dialog');
    h.assert(b.h >= (vp === 'phone' ? 44 : 40), 'tall enough: ' + b.h);
    h.assert(b.w >= b.row - 2, 'spans the row in See all: ' + b.w + ' of ' + b.row);
    h.assert(b.right <= b.vw + 1, 'inside the screen');
    if (vp === 'phone') h.assert(await h.noOverflow(page), 'no sideways scroll');
    await page.focus(TOP + ' .lsg-gallery-btn');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.lsg-ov.is-on .lsg-tile[data-provider="pixabay"]', { timeout: 4000 });
    h.assert.equal(await page.inputValue('.lsg-bigsearch input'), 'taj mahal', 'same search');
    await page.click('.lsg-close');
    await page.waitForSelector('.lsg-ov', { state: 'detached', timeout: 4000 });
    h.assert(await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('lsg-gallery-btn')), 'focus comes back to the button');
    h.assert.noErrors(page);
  };
});

/* ---------- One search for every view; no request unless asked (owner, 20 Nov 2026) ---------- */
const firstPages = (net) => ({ ov: searches(net, 'openverse', 1).length, px: searches(net, 'pixabay', 1).length, all: net.calls.length });

cases['one search everywhere: panel, See all, the gallery, Elements › Photos and back again; exactly one request per library, none on switching'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop', { ov: { delay: 400 }, px: { delay: 150 } });
  await typeInPanel(page, h, 'taj mahal');
  await page.waitForSelector('#sx-panel-body [data-group="free"] .ph-item[data-key^="pixabay:"]', { timeout: 8000 });
  /* both libraries answered (the panel shows two rows, which the quicker one may fill) */
  await page.waitForFunction(() => LE.stock.peek('taj mahal', { provider: 'openverse', perPage: 24 }) && !document.querySelector('#sx-panel-body .ph-online'), null, { timeout: 8000 });
  await page.waitForTimeout(400);
  h.assert.equal(JSON.stringify(firstPages(net)), JSON.stringify({ ov: 1, px: 1, all: 2 }), 'the panel: one request per library');
  /* See all: the same photos, nothing asked (not even the next pages) */
  await page.click('#sx-panel-body [data-group="free"] .pk-more');
  await page.waitForSelector(TOP + ' .lsg-tile[data-provider="openverse"]', { timeout: 4000 });
  await page.waitForTimeout(900);
  h.assert.equal(net.calls.length, 2, 'See all opened with no request: ' + JSON.stringify(net.calls.map((c) => c.lib + ':' + c.page)));
  /* the large gallery, then closed */
  await page.click(TOP + ' .lsg-expand');
  await page.waitForSelector('.lsg-ov.is-on .lsg-tile[data-provider="pixabay"]', { timeout: 4000 });
  await page.waitForTimeout(900);
  h.assert.equal(net.calls.length, 2, 'the gallery opened with no request');
  /* a search typed in the gallery carries back to See all and the panel */
  await page.fill('.lsg-bigsearch input', 'red fort');
  await page.waitForFunction(() => document.querySelectorAll('.lsg-ov .lsg-tile[data-provider="pixabay"]').length > 0 && [...document.querySelectorAll('.lsg-ov .lsg-tile')].some((t) => /pixabay/.test(t.dataset.provider)), null, { timeout: 8000 });
  await page.waitForFunction(() => document.querySelector('.lsg-ov .lsg-tile[data-provider="openverse"]'), null, { timeout: 8000 });
  const afterNew = net.calls.length;
  h.assert.equal(afterNew, 4, 'a new search: one more request per library: ' + afterNew);
  await page.click('.lsg-close');
  await page.waitForSelector('.lsg-ov', { state: 'detached' });
  await page.click('#sx-panel-head .pk-back');
  await page.waitForFunction(() => document.querySelector('#sx-panel-body .ph-search input').value === 'red fort', null, { timeout: 4000 });
  await page.waitForSelector('#sx-panel-body [data-group="free"] .ph-item[data-key^="pixabay:"], #sx-panel-body [data-group="free"] .ph-item[data-key^="openverse:"]', { timeout: 4000 });
  /* other panels, then Photos again; Elements › Photos opens on the same words */
  await h.openPanel(page, 'text');
  await h.openPanel(page, 'photos');
  await page.waitForSelector('#sx-panel-body [data-group="free"] .ph-item[data-key^="pixabay:"], #sx-panel-body [data-group="free"] .ph-item[data-key^="openverse:"]', { timeout: 6000 });
  h.assert.equal(await page.inputValue('#sx-panel-body .ph-search input'), 'red fort', 'the panel reopens on the shared search');
  await page.evaluate(() => window.LEStudio.openPanel('elements', { tab: 'photos' }));
  await page.waitForSelector('#sx-panel-body [data-group="free"] .ph-item[data-key^="pixabay:"], #sx-panel-body [data-group="free"] .ph-item[data-key^="openverse:"]', { timeout: 15000 });
  await page.waitForTimeout(900);
  h.assert.equal(net.calls.length, afterNew, 'switching views and panels sent nothing: ' + JSON.stringify(net.calls.map((c) => c.lib + ':' + c.q + ':' + c.page)));
  h.assert.noErrors(page);
};

cases['scrolling asks for the next page; a reload of the tab shows the same search from this device with no request'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop', { sources: { openverse: false }, px: { delay: 80, total: 400 } });
  await page.evaluate(() => LEStudioStock.open({ c: window.LEStudio }));
  await page.waitForSelector('.lsg-ov.is-on');
  await page.fill('.lsg-bigsearch input', 'taj mahal');
  await page.waitForSelector('.lsg-ov .lsg-tile[data-provider="pixabay"]', { timeout: 5000 });
  await page.waitForTimeout(900);
  h.assert.equal(searches(net, 'pixabay').length, 1, 'only the first page until the person scrolls');
  for (let i = 0; i < 4; i++) { await page.evaluate(() => { const m = document.querySelector('.lsg-ov .lsg-main'); m.scrollTop = m.scrollHeight; }); await page.waitForTimeout(300); }
  h.assert(searches(net, 'pixabay').length >= 2, 'scrolling asked for more: ' + searches(net, 'pixabay').length);
  const n = net.calls.length;
  await page.waitForTimeout(400);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await h.need(page, ['stock', 'stockui', 'photospanel']);
  await page.evaluate(() => LE.stock.ready());
  await page.evaluate(() => LEStudioStock.open({ c: window.LEStudio }));
  await page.waitForSelector('.lsg-ov.is-on .lsg-tile[data-provider="pixabay"]', { timeout: 6000 });
  h.assert.equal(await page.inputValue('.lsg-bigsearch input'), 'taj mahal', 'the tab keeps its search');
  await page.waitForTimeout(800);
  h.assert.equal(net.calls.length, n, 'no request after the reload');
  h.assert.noErrors(page);
};

cases['Openverse without an account: 20 a page for every view and page; authenticated keeps the view\'s size'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop', { noPixabay: true, ov: { delay: 100, total: 200 } });
  await page.evaluate(() => Promise.all([LEStudioStock.findOnline('castle'), LEStudioStock.findOnline('castle', { kind: 'vector' }), LE.stock.search('castle', { provider: 'openverse', page: 2, perPage: 24 })]));
  const per = searches(net, 'openverse').map((c) => c.params.page_size);
  h.assert(per.length === 3 && per.every((x) => x === '20'), 'page_size 20 each time: ' + per);
  await page.evaluate(() => LE.stock.setKeys({ openverse: { token: 'TOKEN-test', tokenExp: Date.now() + 3600e3 } }));
  await page.evaluate(() => LE.stock.search('harbour', { provider: 'openverse', perPage: 24 }));
  h.assert.equal(searches(net, 'openverse').slice(-1)[0].params.page_size, '24', 'with an account: the view\'s own size');
  h.assert.equal(await page.evaluate(() => LE.stock.budget().day.used), 3, 'only the anonymous searches were counted');
};

cases['Openverse budget: each anonymous request counts (20 a minute, 200 a day); near the limit a plain line with Connect; at the limit nothing is sent'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop', { noPixabay: true, ov: { delay: 100 } });
  const day = await page.evaluate(() => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); });
  await page.evaluate((day) => localStorage.setItem('le-openverse-budget', JSON.stringify({ day, n: 188, recent: [] })), day);
  await page.evaluate(() => LEStudioStock.open({ c: window.LEStudio }));
  await page.waitForSelector('.lsg-ov.is-on');
  await page.fill('.lsg-bigsearch input', 'taj mahal');
  await page.waitForSelector('.lsg-ov .lsg-tile[data-provider="openverse"]', { timeout: 6000 });
  await page.waitForSelector('.lsg-ov .lsg-libnote[data-state="near"]', { timeout: 4000 });
  const t = await page.textContent('.lsg-ov .lsg-libnote[data-state="near"]');
  h.assert(/Openverse allows 200 searches a day without an account; 11 left today\. Connect for faster searches and higher limits\./.test(t) && /Connect/.test(t), 'the line: ' + t);
  h.assert.equal(await page.evaluate(() => LE.stock.budget().day.used), 189, 'counted');
  /* the same search again (a view switch, a repeat): from the cache, not counted */
  await page.evaluate(() => LE.stock.search('taj mahal', { provider: 'openverse' }));
  h.assert.equal(await page.evaluate(() => LE.stock.budget().day.used), 189, 'a cached answer is not counted');
  /* at the limit: nothing is sent, the grid says why, with Connect */
  await page.evaluate((day) => localStorage.setItem('le-openverse-budget', JSON.stringify({ day, n: 200, recent: [] })), day);
  const n0 = searches(net, 'openverse').length;
  await page.fill('.lsg-bigsearch input', 'red fort');
  await page.waitForSelector('.lsg-ov [data-state="budget"]', { timeout: 6000 });
  const t2 = await page.textContent('.lsg-ov [data-state="budget"]');
  h.assert(/none left today/.test(t2) && /Connect/.test(t2), 'at the limit: ' + t2);
  await page.waitForTimeout(500);
  h.assert.equal(searches(net, 'openverse').length, n0, 'no request at the limit');
  await page.click('.lsg-ov [data-state="budget"] button:has-text("Connect")');
  await page.waitForSelector('.pls-ov .pls-guide[data-provider="openverse"]', { timeout: 6000 });
  /* the minute: 20 at most */
  const m = await page.evaluate(async () => {
    const d = new Date(), day = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
    localStorage.setItem('le-openverse-budget', JSON.stringify({ day, n: 0, recent: [] }));
    LE.stock.clear('openverse');
    const out = [];
    for (let i = 0; i < 22; i++) out.push(await LE.stock.search('minute ' + i, { provider: 'openverse' }).then(() => 'ok', (e) => e.budget || 'error'));
    return out;
  });
  h.assert.equal(m.filter((x) => x === 'ok').length, 20, 'twenty in a minute: ' + m.join());
  h.assert.equal(m[20], 'minute', 'the twenty-first waits for the minute');
  h.assert.noErrors(page);
};

cases['a 30 s anonymous Openverse still arrives (limit 45 s): the slow line, a tip to connect once per tab, dismissable'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop', { noPixabay: true, ov: { delay: 30000 } });
  h.assert.equal(await page.evaluate(() => LE.stock._tune().openverseAnon), 45000, 'the anonymous limit is 45 s');
  await page.evaluate(() => LEStudioStock.open({ c: window.LEStudio }));
  await page.waitForSelector('.lsg-ov.is-on');
  await page.fill('.lsg-bigsearch input', 'taj mahal');
  await page.waitForSelector('.lsg-ov .lsg-libnote[data-state="slow"]', { timeout: 8000 });
  await page.waitForSelector('.lsg-ov .lsg-nudge', { timeout: 3000 });
  h.assert(/free Openverse account/.test(await page.textContent('.lsg-ov .lsg-nudge')), 'the tip');
  await page.waitForSelector('.lsg-ov .lsg-tile[data-provider="openverse"]', { timeout: 40000 });
  h.assert.equal(searches(net, 'openverse').length, 1, 'one request, not timed out or retried');
  h.assert.equal(await page.locator('.lsg-ov .lsg-nudge').count(), 0, 'the tip goes with the slow line');
  /* a second slow search in this tab: no tip (once per tab) */
  net.ov.delay = 6000;
  await page.fill('.lsg-bigsearch input', 'red fort');
  await page.waitForSelector('.lsg-ov .lsg-libnote[data-state="slow"]', { timeout: 8000 });
  h.assert.equal(await page.locator('.lsg-ov .lsg-nudge').count(), 0, 'not shown again');
  /* dismissed: never again this tab */
  await page.evaluate(() => sessionStorage.removeItem('le-ov-nudge'));
  await page.fill('.lsg-bigsearch input', 'blue lake');
  await page.waitForSelector('.lsg-ov .lsg-nudge', { timeout: 8000 });
  await page.click('.lsg-ov .lsg-nudge-x');
  await page.waitForSelector('.lsg-ov .lsg-nudge', { state: 'detached', timeout: 3000 });
  h.assert(await page.evaluate(() => JSON.parse(sessionStorage.getItem('le-ov-nudge')).off === 1), 'remembered for the tab');
  h.assert.noErrors(page);
};

module.exports = cases;
