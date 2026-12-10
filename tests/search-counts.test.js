'use strict';
/* Counts in the photo searches follow the results as they arrive: the Photos panel's "All N" (our collection, then each
   online library's own count as it answers, "N+" while one is still looking, back down when one cannot answer), the large
   gallery's header count (a late library, then the next page as you scroll; said aloud once it settles), the studio home's
   results counts (a picture that cannot load takes its count with it) and the quick search's one announcement.
   The manifest is mocked over the committed sample photos; Openverse is mocked, answering late or failing on demand. */
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
const POOL = ['arch-01', 'arch-02', 'books-01', 'books-02', 'garden-01', 'garden-02'];
/* 30 coffee photos and 30 others; cfg.broken: the first coffee photo's picture is missing (it answers 404). */
function library(cfg) {
  const images = [];
  for (let i = 0; i < 60; i++) {
    const coffee = i < 30;
    const f = 'assets/photos/collage/' + POOL[i % POOL.length] + '.jpg';
    images.push({ id: (coffee ? 'food-' : 'pets-') + String(i).padStart(3, '0'), cat: coffee ? 'food' : 'pets', file: f,
      thumb: cfg.broken && i === 0 ? 'assets/photos/collage/missing-picture.jpg' : f, w: 1200, h: 900,
      alt: coffee ? 'Espresso and croissant on marble ' + i : 'Golden retriever on a linen sofa ' + i, tags: coffee ? ['coffee', 'cafe'] : ['dog', 'sofa'] });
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
/* net.ov: { delay (ms before each search answers), total (its result_count), fail (answer 500) } */
async function setup(browser, base, h, vp, cfg) {
  cfg = cfg || {};
  const page = await h.open(browser, base, '/404-not-a-page', vp || 'desktop');
  await page.route(/\/assets\/data\/stock-local\.json(\?.*)?$/, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: library(cfg) }));
  const net = { ov: Object.assign({ delay: 0, total: 240, fail: false }, cfg.ov || {}), calls: [] };
  const img = await jpeg(page);
  await page.route(/^https:\/\/(api\.openverse\.org|pixabay\.com|api\.pexels\.com|api\.unsplash\.com|api\.iconify\.design)\//, async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const url = new URL(req.url());
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body), headers: CORS });
    if (url.pathname === '/v1/images/') {
      const pg = Number(url.searchParams.get('page') || 1), per = Number(url.searchParams.get('page_size') || 24);
      net.calls.push({ q: url.searchParams.get('q'), page: pg });
      if (net.ov.delay) await new Promise((r) => setTimeout(r, net.ov.delay));
      if (net.ov.fail) return json(500, { detail: 'down' });
      const results = [];
      for (let i = 0; i < per && (pg - 1) * per + i < net.ov.total; i++) {
        const id = 'ov-' + pg + '-' + i;
        results.push({ id, title: 'Cup ' + id, url: 'https://api.openverse.org/img/' + id + '.jpg', thumbnail: 'https://api.openverse.org/thumb/' + id + '.jpg', creator: 'Archive', license: 'by', width: 800, height: 600, foreign_landing_url: 'https://example.org/' + id });
      }
      return json(200, { result_count: net.ov.total, page_count: Math.ceil(net.ov.total / per), page: pg, results });
    }
    if (url.hostname === 'api.iconify.design') return json(200, { icons: [], total: 0, limit: 32, start: 0, collections: {} });
    if (/\/(api|search)/.test(url.pathname) && !/\.(jpg|png)$/.test(url.pathname)) return json(200, { total: 0, totalHits: 0, hits: [], results: [], photos: [] });
    return route.fulfill({ status: 200, contentType: 'image/jpeg', body: img, headers: CORS });
  });
  page.errors.length = 0;
  await page.goto(base + (cfg.url || '/studio/'), { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(() => { localStorage.setItem('le-stock-sources', '{}'); localStorage.setItem('le-online-libs', JSON.stringify('allow')); sessionStorage.setItem('le-ov-nudge', JSON.stringify({ off: 1 })); });
  if (!cfg.url) {
    await page.evaluate(() => window.LEStudio.useSample());
    await page.waitForFunction(() => window.LEStudio.scene.layers().length > 0);
    await page.waitForTimeout(300);
  }
  return { page, net };
}
const allText = (page) => page.evaluate(() => { const b = document.querySelector('#sx-panel-body .ph-results [data-group="free"] .pk-more'); return b ? b.textContent : null; });
/* The panel's own errors: a picture that cannot load is expected in some cases, nothing else. */
const realErrors = (page) => page.errors.filter((e) => !/Failed to load resource/.test(e));

async function panelLateBatch(browser, base, h, vp) {
  const { page, net } = await setup(browser, base, h, vp, { ov: { delay: 2500, total: 240 } });
  await h.openPanel(page, 'photos', { q: 'coffee' });
  await page.waitForSelector('#sx-panel-body .ph-results [data-group="free"] .ph-cell img', { timeout: 20000 });
  const local = await page.evaluate(() => LEStudioStock.find('coffee', { limit: 1 }).then((r) => r.total));
  h.assert(local >= 30, 'our collection has the coffee photos: ' + local);
  /* Openverse is still answering: our count, and "+" (more is on its way) */
  await page.waitForSelector('#sx-panel-body .ph-online [data-state="busy"]', { timeout: 5000 });
  h.assert.equal(await allText(page), 'All ' + local + '+', 'while Openverse looks');
  /* its late batch: the count takes in what it has */
  await page.waitForSelector('#sx-panel-body [data-group="free"] .ph-item[data-key^="openverse:"]', { timeout: 10000 });
  await page.waitForFunction((t) => { const b = document.querySelector('#sx-panel-body [data-group="free"] .pk-more'); return b && b.textContent === t; }, 'All ' + (local + 240).toLocaleString('en-US'), { timeout: 5000 });
  h.assert(net.calls.length >= 1, 'Openverse was asked');
  /* a new search Openverse cannot answer: the count is our collection's again, with no "+" once it has said so */
  net.ov.fail = true; net.ov.delay = 300;
  await page.fill('#sx-panel-body .ph-search input', 'espresso');
  await page.waitForSelector('#sx-panel-body .ph-online [data-state="error"]', { timeout: 15000 });
  const local2 = await page.evaluate(() => LEStudioStock.find('espresso', { limit: 1 }).then((r) => r.total));
  h.assert.equal(await allText(page), 'All ' + local2, 'a library that failed adds none');
  /* Try again, now answering: the count grows back */
  net.ov.fail = false;
  await page.click('#sx-panel-body .ph-online [data-state="error"] button');
  await page.waitForFunction((t) => { const b = document.querySelector('#sx-panel-body [data-group="free"] .pk-more'); return b && b.textContent === t; }, 'All ' + (local2 + 240).toLocaleString('en-US'), { timeout: 10000 });
  h.assert.equal(realErrors(page).length, 0, 'no errors: ' + realErrors(page));
}

const cases = {};

cases['Photos panel, desktop: "All N+" while Openverse looks, its late batch counted, a failure counted out, Try again counted back'] = async ({ browser, base, h }) => {
  await panelLateBatch(browser, base, h, 'desktop');
};

cases['Photos panel, phone: the same count follows the late batch'] = async ({ browser, base, h }) => {
  await panelLateBatch(browser, base, h, 'phone');
};

async function galleryPages(browser, base, h, vp) {
  const { page, net } = await setup(browser, base, h, vp, { ov: { delay: 1500, total: 240 } });
  await h.need(page, ['stock', 'stockui']);
  /* every change of the spoken count, in order */
  await page.evaluate(() => {
    window.__said = [];
    new MutationObserver(() => { const s = document.querySelector('.lsg-ov .lsg-count-say'); if (s && s.textContent && window.__said[window.__said.length - 1] !== s.textContent) window.__said.push(s.textContent); })
      .observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  await page.evaluate(() => { LEStudioStock.set({ q: 'coffee' }); LEStudioStock.open({ c: window.LEStudio }); });
  await page.waitForSelector('.lsg-ov.is-on .lsg-tile');
  const live = await page.evaluate(() => ({ visible: document.querySelector('.lsg-ov .lsg-count-live').getAttribute('aria-live'), say: document.querySelector('.lsg-ov .lsg-count-say').getAttribute('aria-live') }));
  h.assert(!live.visible && live.say === 'polite', 'one polite region says the count: ' + JSON.stringify(live));
  const count = () => page.textContent('.lsg-ov .lsg-count-live');
  /* our collection at once; Openverse still answering: "+" */
  const first = await count();
  h.assert(/^\d+\+ photos$/.test(first), 'while Openverse looks: ' + first);
  const n0 = parseInt(first, 10);
  /* the late batch joins: the count grows by its photos */
  await page.waitForSelector('.lsg-ov .lsg-tile[data-provider="openverse"]', { timeout: 10000 });
  await page.waitForFunction((n) => parseInt(document.querySelector('.lsg-ov .lsg-count-live').textContent, 10) > n, n0, { timeout: 5000 });
  const n1 = parseInt(await count(), 10);
  const ovTiles = await page.locator('.lsg-ov .lsg-tile[data-provider="openverse"]').count();
  h.assert.equal(n1, n0 + ovTiles, 'grown by the photos that joined: ' + n0 + ' + ' + ovTiles);
  h.assert(/\+ photos$/.test(await count()), 'Openverse has more pages: still "+"');
  await page.waitForFunction(() => window.__said.length >= 1, null, { timeout: 3000 });
  const said1 = await page.evaluate(() => window.__said.slice());
  h.assert.equal(said1.length, 1, 'said once, when it settled: ' + said1);
  h.assert.equal(said1[0], n1 + '+ photos', 'what is said is what is shown');
  /* the next page, as you scroll to the end (Load more): the count grows again */
  const before = net.calls.length;
  for (let i = 0; i < 12 && parseInt(await count(), 10) <= n1; i++) {
    await page.evaluate(() => { const m = document.querySelector('.lsg-ov .lsg-main'); m.scrollTop = m.scrollHeight; m.dispatchEvent(new Event('scroll')); });
    await page.waitForTimeout(500);
  }
  await page.waitForFunction((n) => parseInt(document.querySelector('.lsg-ov .lsg-count-live').textContent, 10) > n, n1, { timeout: 10000 });
  h.assert(net.calls.length > before || parseInt(await count(), 10) > n1, 'more was asked or shown');
  /* until the pages stop (the count stays the same for a while), then what was said */
  let end = await count();
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(2200);
    const now = await count();
    if (now === end) break;
    end = now;
  }
  const said2 = await page.evaluate(() => window.__said.slice());
  h.assert(said2.length <= 4, 'not said for every page on the way: ' + said2);
  h.assert.equal(said2[said2.length - 1], end, 'the last thing said is the count shown: ' + said2 + ' / ' + end);
  h.assert.equal(realErrors(page).length, 0, 'no errors: ' + realErrors(page));
}

cases['large gallery, desktop: the header count grows with a late batch and the next page; said once each time it settles'] = async ({ browser, base, h }) => {
  await galleryPages(browser, base, h, 'desktop');
};

cases['large gallery, phone: the header count grows with a late batch and the next page'] = async ({ browser, base, h }) => {
  await galleryPages(browser, base, h, 'phone');
};

cases['studio home results: a photo whose picture cannot load leaves the counts; the total is said once'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h, 'desktop', { broken: true, url: '/studio/?q=coffee' });
  await page.waitForSelector('.sh-sr');
  await page.waitForFunction(() => { const g = LE.home.resultGroups(); return g && Object.keys(g).every((k) => g[k].done); }, null, { timeout: 20000 });
  await page.click('.sh-sr-chips [data-chip="photos"]');
  await page.waitForSelector('.sh-sr-sec[data-g="photos"] .sh-sr-tile.is-ready', { timeout: 10000 });
  await page.waitForTimeout(800);
  const r = await page.evaluate(() => ({
    tiles: document.querySelectorAll('.sh-sr-sec[data-g="photos"] .sh-sr-tile').length,
    head: (document.querySelector('.sh-sr-sec[data-g="photos"] .sh-sr-c') || {}).textContent,
    chip: (document.querySelector('.sh-sr-chips [data-chip="photos"] .sh-chip-n') || {}).textContent,
    n: LE.home.resultGroups().photos.n,
    missing: [...document.querySelectorAll('.sh-sr-sec[data-g="photos"] img')].some((i) => /missing-picture/.test(i.src)),
    said: document.querySelector('.sh-sr-say').textContent, shown: document.querySelector('.sh-sr-n').textContent
  }));
  h.assert(!r.missing, 'the photo that cannot load is gone');
  h.assert.equal(r.n, 29, 'its result is gone: ' + r.n);
  h.assert.equal(String(r.tiles), r.head, 'the section count is the tiles shown: ' + JSON.stringify(r));
  h.assert.equal(r.chip, r.head, 'the chip agrees');
  h.assert(/^\d+ results? for “coffee”$/.test(r.said) && r.said.indexOf(r.shown) === 0, 'said: ' + r.said + ' / shown: ' + r.shown);
};

cases['studio quick search: the result count is said once, after the photos and elements have answered'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h, 'desktop');
  await page.evaluate(() => { window.LEStudio.scene.select([]); if (document.activeElement) document.activeElement.blur(); });
  await page.keyboard.press('Control+k');
  await page.waitForSelector('dialog.le-qs[open]');
  await page.evaluate(() => {
    const live = document.querySelector('dialog.le-qs [aria-live]');
    window.__qs = [];
    new MutationObserver(() => window.__qs.push({ t: live.textContent, busy: !!document.querySelector('dialog.le-qs .qs-skel') })).observe(live, { childList: true, characterData: true, subtree: true });
  });
  await page.fill('dialog.le-qs input', 'coffee');
  await page.waitForFunction(() => window.__qs.some((x) => x.t), null, { timeout: 15000 });
  await page.waitForTimeout(1200);
  const r = await page.evaluate(() => ({ said: window.__qs.filter((x) => x.t), n: window.LEStudioSearch.results().length, skel: !!document.querySelector('dialog.le-qs .qs-skel') }));
  h.assert.equal(r.said.length, 1, 'one announcement: ' + JSON.stringify(r.said));
  h.assert(!r.said[0].busy, 'not while a group still loads');
  h.assert(!r.skel, 'every group answered');
  h.assert.equal(r.said[0].t, r.n + (r.n === 1 ? ' result' : ' results'), 'the count of what is shown');
  h.assert.equal(realErrors(page).length, 0, 'no errors: ' + realErrors(page));
};

/* Elements search: the results box is not a live region (no tile is read out as groups arrive); one polite line says the
   count once every group has answered, matching what is shown, and a second search is said again. */
async function elementsSearch(browser, base, h, vp) {
  const { page } = await setup(browser, base, h, vp);
  await h.openPanel(page, 'elements');
  await page.waitForSelector('.el-head .sx-search input');
  await page.evaluate(() => {
    const say = document.querySelector('#sx-panel-body .el-said');
    window.__el = [];
    new MutationObserver(() => window.__el.push({ t: say.textContent, busy: !!document.querySelector('.el-group.is-loading') })).observe(say, { childList: true, characterData: true, subtree: true });
  });
  const one = async (q) => {
    const from = await page.evaluate(() => window.__el.length);
    await page.locator('.el-head .sx-search input').fill(q);
    await page.waitForFunction((w) => document.querySelector('.el-results[data-q="' + w + '"]') && !document.querySelector('.el-group.is-loading'), q, { timeout: 30000 });
    await page.waitForFunction((k) => window.__el.length > k, from, { timeout: 5000 });
    await page.waitForTimeout(800);
    return page.evaluate((k) => ({
      said: window.__el.slice(k), live: [...document.querySelectorAll('#sx-panel-body .el-results')].map((b) => b.getAttribute('aria-live')),
      role: document.querySelector('#sx-panel-body .el-said').getAttribute('aria-live'),
      items: [...document.querySelectorAll('#sx-panel-body .el-results .el-group:not([hidden]) .el-item')].length
    }), from);
  };
  const r = await one('star');
  h.assert(r.live.every((x) => x === null), 'the results box is not a live region: ' + r.live);
  h.assert.equal(r.role, 'polite', 'one polite line says the count');
  h.assert.equal(r.said.length, 1, 'said once: ' + JSON.stringify(r.said));
  h.assert(!r.said[0].busy, 'not while a group still loads');
  h.assert(r.items > 0 && r.said[0].t === r.items + (r.items === 1 ? ' result' : ' results') + ' for “star”', 'the count shown: ' + r.said[0].t + ' / ' + r.items);
  const r2 = await one('heart');
  h.assert.equal(r2.said.length, 1, 'a new search is said once too: ' + JSON.stringify(r2.said));
  h.assert.equal(r2.said[0].t, r2.items + (r2.items === 1 ? ' result' : ' results') + ' for “heart”');
  h.assert.equal(realErrors(page).length, 0, 'no errors: ' + realErrors(page));
}

cases['Elements search, desktop: no live results box; the count is said once when every group has answered'] = async ({ browser, base, h }) => {
  await elementsSearch(browser, base, h, 'desktop');
};

cases['Elements search, phone: the count is said once when every group has answered'] = async ({ browser, base, h }) => {
  await elementsSearch(browser, base, h, 'phone');
};

module.exports = cases;
