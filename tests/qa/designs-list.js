/* QA measurement script (not part of the regression run): cost of listing saved designs, before and after the design
 * cards (le-project.js, database le-project-cards). "Before" serves the listed files as they are on the base branch (git show).
 * Usage: node tests/qa/designs-list.js [base-branch=ux-overhaul] [counts=50,200]   (prints JSON)
 * For each count: a fresh browser with a version-1 store of realistic designs (tests/lib/designs-seed.js), then
 *   listMs      LE.project.list(), median of 5 warm calls (after = cards only; firstMs includes building the cards once)
 *   readBytes   bytes the list's IndexedDB reads returned (records as JSON; a thumbnail counts when it is decoded)
 *   seeAllMs    "Your designs" view: click to every card in the page and every visible thumbnail decoded
 *   imgs        thumbnails decoded by then; heapMB JS heap after GC with the view open; openMs click to an open design */
'use strict';
const { execSync } = require('child_process');
const path = require('path');
const h = require('../lib/harness');
const { seedV1 } = require('../lib/designs-seed');

const ROOT = path.join(__dirname, '..', '..');
const FILES = ['assets/js/le-project.js', 'assets/js/le-studio-home.js', 'assets/js/le-studio-panels.js', 'assets/js/le-studio-panels-more.js', 'assets/js/le-pwa-more.js', 'assets/css/le-studio-home.css', 'assets/css/studio.css', 'assets/css/studio-panels-more.css'];

async function measure(browser, base, n, old) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', colorScheme: 'light' });
  if (old) {
    for (const f of FILES) {
      const body = execSync('git show ' + old + ':' + f, { cwd: ROOT, maxBuffer: 64 << 20 });
      await ctx.route('**/' + f + '*', (r) => r.fulfill({ status: 200, body, contentType: /\.css$/.test(f) ? 'text/css' : 'application/javascript' }));
    }
  }
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await page.goto(base + '/404.html');
  const seed = await seedV1(page, { n });
  const out = { n, seedMB: +((seed.bytes + seed.thumbBytes) / 1048576).toFixed(1), docKB: Math.round(seed.bytes / n / 1024), thumbKB: Math.round(seed.thumbBytes / n / 1024) };
  /* Home "Your designs" row: navigation start to six cards with their pictures. The first visit after the update
     also builds the cards (after only); the second is every visit after that. */
  const homeRow = async () => {
    await page.goto(base + '/studio/', { waitUntil: 'commit' });
    await page.waitForFunction(() => { const i = document.querySelectorAll('.sh-designs-sec:not([hidden]) .sh-design img'); return i.length >= 6 && [...i].every((x) => x.complete && x.naturalWidth); }, null, { timeout: 30000, polling: 'raf' });
    return page.evaluate(() => Math.round(performance.now()));
  };
  out.homeFirstMs = await homeRow();
  const nexts = [];
  for (let i = 0; i < 5; i++) nexts.push(await homeRow());
  out.homeNextMs = nexts.sort((a, b) => a - b)[2];   /* median of five visits */
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LE.project);
  /* JS memory the list allocates (no GC in between): what a list costs in garbage on every call. */
  await cdp.send('HeapProfiler.collectGarbage');
  const a0 = (await cdp.send('Runtime.getHeapUsage')).usedSize;
  await page.evaluate(() => LE.project.list().then(() => null));
  const a1 = (await cdp.send('Runtime.getHeapUsage')).usedSize;
  out.listAllocMB = +((a1 - a0) / 1048576).toFixed(2);
  out.firstMs = await page.evaluate(async () => { const t = performance.now(); await LE.project.list(); return Math.round(performance.now() - t); });
  out.listMs = await page.evaluate(async () => {
    const ts = [];
    for (let i = 0; i < 5; i++) { const t = performance.now(); await LE.project.list(); ts.push(performance.now() - t); }
    ts.sort((a, b) => a - b);
    return +ts[2].toFixed(1);
  });
  /* Bytes the list's reads returned. */
  out.readBytes = await page.evaluate(async () => {
    let bytes = 0;
    const size = (v) => JSON.stringify(v, (k, x) => (x instanceof Blob ? 0 : x)).length;
    const wrap = (proto) => ['get', 'getAll'].forEach((m) => {
      const f = proto[m];
      proto[m] = function () { const r = f.apply(this, arguments); r.addEventListener('success', () => { bytes += size(r.result || null); }); return r; };
      proto['__' + m] = f;
    });
    wrap(IDBObjectStore.prototype); wrap(IDBIndex.prototype);
    await LE.project.list();
    [IDBObjectStore.prototype, IDBIndex.prototype].forEach((p) => { p.get = p.__get; p.getAll = p.__getAll; });
    return bytes;
  });
  await cdp.send('HeapProfiler.collectGarbage');
  const heap0 = (await cdp.send('Runtime.getHeapUsage')).usedSize;
  const r = await page.evaluate(async (n) => {
    const t = performance.now();
    document.querySelector('.sh-side [data-view=designs]').click();
    const frame = () => new Promise((res) => requestAnimationFrame(res));
    for (;;) {
      await frame();
      const cards = document.querySelectorAll('.sh-grid .sh-design');
      if (cards.length === n) {
        const vis = [...cards].filter((c) => { const b = c.getBoundingClientRect(); return b.bottom > 0 && b.top < innerHeight; });
        const ready = vis.every((c) => { const i = c.querySelector('img'); return i && i.complete && i.naturalWidth > 0; });
        if (ready) break;
      }
      if (performance.now() - t > 30000) break;
    }
    const ms = performance.now() - t;
    await new Promise((res) => setTimeout(res, 800));
    const imgs = [...document.querySelectorAll('.sh-grid .sh-design img')].filter((i) => i.complete && i.naturalWidth);
    return { seeAllMs: Math.round(ms), imgs: imgs.length };
  }, n);
  await cdp.send('HeapProfiler.collectGarbage');
  const heap1 = (await cdp.send('Runtime.getHeapUsage')).usedSize;
  out.seeAllMs = r.seeAllMs;
  out.imgs = r.imgs;
  out.thumbReadKB = Math.round(r.imgs * seed.thumbBytes / n / 1024);
  out.heapMB = +((heap1 - heap0) / 1048576).toFixed(2);
  out.openMs = await page.evaluate(async () => {
    const t = performance.now();
    document.querySelector('.sh-grid .sh-design .sh-card-art').click();
    while (!(window.LEStudio.S.project && LEStudio.scene.layers().length)) await new Promise((res) => setTimeout(res, 5));
    return Math.round(performance.now() - t);
  });
  await ctx.close();
  return out;
}

(async () => {
  const old = process.argv[2] || 'ux-overhaul';
  const counts = (process.argv[3] || '50,200').split(',').map(Number);
  const { server, base } = await h.serve();
  const browser = await h.chromium.launch();
  const res = {};
  try {
    for (const n of counts) {
      res[n] = { before: await measure(browser, base, n, old), after: await measure(browser, base, n, null) };
      res[n].after2 = await measure(browser, base, n, null);
    }
  } finally {
    await browser.close(); server.close();
  }
  console.log(JSON.stringify(res, null, 1));
})();
