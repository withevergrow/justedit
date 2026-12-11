'use strict';
/* Speed budgets (round 7b, docs/LOADING.md "Speed budgets"). Each one guards a fix that was measured, with room for a slow
   CI machine: what the studio downloads before anyone clicks, what the start screen's rows cost, how long the Templates
   panel blocks the page, that panels do not keep old copies of themselves alive, and that a page start does not look up
   every stored file one by one.

   Bytes and request counts are exact and do not depend on the machine. Time limits are several times the measured value
   (measured on a 16-core Windows laptop: Templates first open blocked for 1.3 to 4.3 s before, 0.3 s after). */
const KB = 1024;
/* Measured 20 Nov 2026, 12 s after load, no clicks: 3.7 MB of scripts in 60 files (it was 5.0 MB in 103 files), of which
   0 maker files (it was 42, 1.27 MB), and 0 font files (it was 49, 1.36 MB). The limit leaves room for ordinary growth;
   raise it only with a reason in docs/LOADING.md. */
const STUDIO_IDLE_JS_MAX = 4.4 * KB * KB;
const STUDIO_IDLE_JS_FILES_MAX = 80;
const TEMPLATES_LONGEST_TASK_MAX = 1500;   /* ms; was 1,321 to 4,300 ms, now about 300 ms */
const DETACHED_NODES_PER_OPEN_MAX = 150;   /* Templates was +2,900 per open and close, Elements +1,500, Photo +430 */

async function quietStudio(browser, base, h, vp) {
  const page = await h.open(browser, base, '/404.html', vp || 'desktop');
  await page.addInitScript(() => { window.LE_LOAD_NO_WARM = true; });
  return page;
}

const cases = {};

cases['studio start, no clicks: no maker code, no fonts for the makers row, scripts within budget'] = async ({ browser, base, h }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { window.LE_LOAD_NO_WARM = true; window.__lt = []; try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lt.push(Math.round(e.duration)))).observe({ type: 'longtask', buffered: true }); } catch (e) {} });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const reqs = [];
  page.on('request', (r) => { const u = new URL(r.url()); if (u.origin === base) reqs.push(u.pathname); });
  await page.goto(base + '/studio/', { waitUntil: 'load' });
  await page.waitForSelector('.mk-start .mk-card .mk-thumb.is-ready', { timeout: 20000 });
  await page.waitForSelector('.sh-tpl-row .sh-tpl', { timeout: 20000 });
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1500);
  const js = await page.evaluate(() => performance.getEntriesByType('resource').filter((e) => /\.js(\?|$)/.test(e.name)).map((e) => [e.name.replace(location.origin, ''), e.decodedBodySize]));
  const bytes = js.reduce((a, x) => a + x[1], 0);
  const makers = reqs.filter((p) => /\/assets\/js\/makers\//.test(p));
  h.assert(!makers.length, 'the start screen downloaded maker code: ' + makers.slice(0, 6).join(', '));
  const fonts = reqs.filter((p) => /\/assets\/fonts\/library\//.test(p));
  h.assert(!fonts.length, 'the start screen downloaded font files (the makers row draws ready-made pictures): ' + fonts.slice(0, 4).join(', '));
  h.assert(bytes <= STUDIO_IDLE_JS_MAX, 'scripts downloaded before any click: ' + (bytes / KB / KB).toFixed(2) + ' MB, over ' + (STUDIO_IDLE_JS_MAX / KB / KB).toFixed(1) + ' MB. Largest: ' + js.sort((a, b) => b[1] - a[1]).slice(0, 5).map((x) => x[0] + ' ' + Math.round(x[1] / KB) + ' KB').join(', '));
  h.assert(js.length <= STUDIO_IDLE_JS_FILES_MAX, 'script files before any click: ' + js.length + ' (budget ' + STUDIO_IDLE_JS_FILES_MAX + ')');
  /* The six cards are drawn from ready-made pictures, with names, and nothing is pending. */
  const row = await page.evaluate(() => [...document.querySelectorAll('.mk-start .mk-card')].map((b) => [b.getAttribute('data-maker'), b.textContent.trim(), b.querySelector('.mk-thumb img').getAttribute('src')]));
  h.assert.equal(row.length, 6, 'six maker cards');
  h.assert(row.every((r) => r[1] && /assets\/img\/makers\/[\w-]+\.webp\?v=/.test(r[2])), 'cards have names and ready-made pictures: ' + JSON.stringify(row.slice(0, 2)));
  /* No phantom "Untitled design" before anything is made: the header says JustEdit; the privacy status stays. */
  const head = await page.evaluate(() => ({ name: getComputedStyle(document.querySelector('#sx-head .sx-name')).display, app: document.querySelector('#sx-head .sx-home-t').offsetWidth > 0, status: document.querySelector('#sx-save').offsetWidth > 0 }));
  h.assert(head.name === 'none' && head.app && head.status, 'start-screen header: ' + JSON.stringify(head));
  /* Nothing on the way to the first screen holds the page for long. */
  const lt = await page.evaluate(() => window.__lt.slice());
  h.assert(Math.max(0, ...lt) < 2000, 'a start-up task held the page for ' + Math.max(...lt) + ' ms');
  h.assert(!errors.length, 'page errors: ' + errors.join(' | '));
  await ctx.close();
};

cases['a quick maker card opens with only its own maker downloaded, and a print-kit maker brings its kit'] = async ({ browser, base, h }) => {
  const page = await quietStudio(browser, base, h);
  const reqs = [];
  page.on('request', (r) => { const u = new URL(r.url()); if (/\/assets\/js\/makers\//.test(u.pathname)) reqs.push(u.pathname.replace(/^.*\/makers\//, '')); });
  await page.goto(base + '/studio/', { waitUntil: 'load' });
  await page.waitForSelector('.mk-start .mk-card[data-maker="receipt"] .mk-thumb.is-ready', { timeout: 20000 });
  await page.click('.mk-start .mk-card[data-maker="receipt"]');
  await page.waitForSelector('.mk-sheet', { timeout: 20000 });
  h.assert.equal(reqs.join(','), 'receipt.js', 'only the receipt maker downloaded');
  /* A maker that uses the print kit brings the kit with it. */
  await page.evaluate(() => window.LEStudioMakers.close && window.LEStudioMakers.close());
  const ok = await page.evaluate(() => window.LEStudioMakers.open('certificate').then(() => !!document.querySelector('.mk-sheet')));
  h.assert(ok, 'a print-kit maker opens on its own');
  h.assert(reqs.indexOf('printkit.js') >= 0 && reqs.indexOf('certificate.js') >= 0, 'the kit came with it: ' + reqs.join(','));
  h.assert(reqs.length <= 5, 'no other makers: ' + reqs.join(','));
  h.assert.noErrors(page);
  await page.context().close();
};

/* The makers that read helpers from other files (the RSVP kit, the print kit and luxury looks, the flyer's style pack),
   each in a fresh visit where no maker has loaded: a design file with its page, and Edit details on a restored page. */
cases['in a fresh visit, design files and Edit details work for makers that need helper files (wedding, menu, CV, greeting card)'] = async ({ browser, base, h }) => {
  const page = await quietStudio(browser, base, h);
  await page.goto(base + '/studio/', { waitUntil: 'load' });
  await page.waitForFunction(() => window.LE && window.LE.modules);
  await h.need(page, ['makers', 'design']);
  const files = await page.evaluate(async () => {
    const out = {};
    for (const [id, style] of [['weddingsuite'], ['menu', 'chalk'], ['resume'], ['greetingcard']]) {
      const r = await window.LE.design.parse({ format: 'localeditor-design', version: 1, pages: [{ maker: style ? { id, style } : { id } }] });
      out[id] = r.ok ? r.project.pages[0].layers.map((l) => l.name).join('|') : 'error: ' + r.errors.map((e) => e.message || e.msg || JSON.stringify(e)).join('; ');
    }
    return out;
  });
  Object.keys(files).forEach((id) => h.assert(!/^error/.test(files[id]) && files[id].length, id + ' page from a design file: ' + files[id]));
  h.assert(/Border/.test(files.menu) && /Chalk texture/.test(files.menu), 'the chalk menu keeps its border and texture: ' + files.menu);
  await page.context().close();
  /* Made, saved, then opened again in a new visit: Edit details opens the wedding suite's form. */
  const p2 = await quietStudio(browser, base, h);
  await p2.goto(base + '/studio/', { waitUntil: 'load' });
  await h.need(p2, ['makers']);
  await p2.evaluate(() => window.LEStudioMakers.open('weddingsuite'));
  await p2.waitForFunction(() => document.querySelector('.mk-sheet .mk-make'), null, { timeout: 20000 });
  await p2.evaluate(() => window.LEStudioMakers.make());
  await p2.waitForFunction(() => window.LEStudio.S.project && window.LEStudio.scene.toJSON().maker, null, { timeout: 20000 });
  await p2.waitForFunction(() => { try { return !!localStorage.getItem('le-studio-last'); } catch (e) { return false; } });
  await p2.evaluate(() => window.LEStudio.syncProject && window.LEStudio.syncProject());
  await p2.waitForTimeout(1200);   /* the autosave */
  const reqs = [];
  p2.on('request', (r) => { const u = new URL(r.url()); if (/\/assets\/js\/makers\//.test(u.pathname)) reqs.push(u.pathname.replace(/^.*\/makers\//, '')); });
  await p2.reload({ waitUntil: 'load' });
  await p2.waitForFunction(() => window.LEStudio && window.LEStudio.S.project && window.LEStudio.scene.toJSON().maker, null, { timeout: 20000 });
  await h.need(p2, ['makers']);
  await p2.evaluate(() => window.LEStudioMakers.edit());
  await p2.waitForFunction(() => window.LEStudioMakers.form && window.LEStudioMakers.form(), null, { timeout: 20000 });
  h.assert(reqs.indexOf('weddingsuite.js') >= 0 && reqs.indexOf('rsvpkit.js') >= 0, 'the wedding suite and its RSVP kit came on demand: ' + reqs.join(','));
  h.assert(reqs.length <= 4, 'and nothing else: ' + reqs.join(','));
  h.assert.noErrors(p2);
  await p2.context().close();
};

/* A returning visit opens the last design: the page paints in the editor's layout from the start (studio/index.html), so
   the rail and toolbar do not push the canvas across when it arrives. Measured: 0.05 on every run before, 0 after. */
cases['returning visit: the restored design does not shift the page'] = async ({ browser, base, h }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await ctx.addInitScript(() => {
    window.LE_LOAD_NO_WARM = true; window.__ls = [];
    try { new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) window.__ls.push([e.value, (e.sources || []).map((x) => x.node && (x.node.id || x.node.className)).join(',')]); })).observe({ type: 'layout-shift', buffered: true }); } catch (e) {}
  });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  await page.goto(base + '/studio/', { waitUntil: 'load' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(() => window.LEStudio.useSample());
  await page.waitForFunction(() => { try { return !!localStorage.getItem('le-studio-last'); } catch (e) { return false; } });
  await page.waitForTimeout(1500);   /* the autosave */
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.S.project && window.LEStudio.scene.layers().length > 0, null, { timeout: 20000 });
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => ({ ls: window.__ls, start: document.getElementById('sx').classList.contains('is-start'), rail: document.getElementById('sx-rail').offsetWidth, name: getComputedStyle(document.querySelector('#sx-head .sx-name')).display }));
  const cls = r.ls.reduce((a, x) => a + x[0], 0);
  h.assert(!r.start && r.rail > 0 && r.name !== 'none', 'the editor shows with its rail and the design name: ' + JSON.stringify(r));
  h.assert(cls < 0.01, 'layout shift on a returning visit: ' + cls.toFixed(3) + ' (' + r.ls.map((x) => x[0].toFixed(3) + ' ' + x[1]).join('; ') + ')');
  h.assert.noErrors(page);
  await ctx.close();
};

/* The start screen's search finds makers from a small index: typing does not download the forty makers. */
cases['start-screen search finds a maker without downloading maker code; picking it brings only that maker'] = async ({ browser, base, h }) => {
  const page = await quietStudio(browser, base, h);
  const reqs = [];
  page.on('request', (r) => { const u = new URL(r.url()); if (/\/assets\/js\/makers\//.test(u.pathname)) reqs.push(u.pathname.replace(/^.*\/makers\//, '')); });
  await page.goto(base + '/studio/', { waitUntil: 'load' });
  await page.waitForSelector('.sh-search input');
  await page.fill('.sh-search input', 'wifi');
  await page.waitForFunction(() => [...document.querySelectorAll('.sh-results [role=option]')].some((r) => /Wi-Fi sign/.test(r.textContent)), null, { timeout: 20000 });
  await page.waitForTimeout(300);
  h.assert(!reqs.length, 'searching downloaded maker code: ' + reqs.join(','));
  await page.evaluate(() => { const r = [...document.querySelectorAll('.sh-results [role=option]')].find((x) => /Wi-Fi sign/.test(x.textContent)); r.click(); });
  await page.waitForSelector('.mk-sheet', { timeout: 20000 });
  h.assert(reqs.indexOf('wifisign.js') >= 0 && reqs.length <= 3, 'only the Wi-Fi sign and the files it reads: ' + reqs.join(','));
  h.assert.noErrors(page);
  await page.context().close();
};

cases['Templates panel: no long freeze on open, and the same on a second open'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await page.evaluate(() => window.LE.modules.need('templates'));
  await page.evaluate(() => window.LE.panelux ? window.LE.panelux.ready() : null);
  await page.evaluate(() => { window.__lt = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lt.push(Math.round(e.duration)))).observe({ type: 'longtask' }); });
  for (const n of [1, 2]) {
    await page.evaluate(() => { window.__lt.length = 0; });
    await h.openPanel(page, 'templates');
    await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body .tpg-card').length >= 20, null, { timeout: 20000 });   /* the first batch (the rest draws as the list scrolls) */
    await page.waitForTimeout(600);
    const lt = await page.evaluate(() => window.__lt.slice());
    h.assert(Math.max(0, ...lt) < TEMPLATES_LONGEST_TASK_MAX, 'open ' + n + ': the page froze for ' + Math.max(...lt) + ' ms (budget ' + TEMPLATES_LONGEST_TASK_MAX + ' ms)');
    /* The help "i" still decorates the cards (in an idle moment, so a busy machine is given time), and the cards share one description. */
    await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body .tpg-card .le-help-i').length >= 20, null, { timeout: 10000 }).catch(() => {});
    const d = await page.evaluate(() => { const ids = new Set([...document.querySelectorAll('#sx-panel-body .tpg-card')].map((b) => b.getAttribute('aria-describedby'))); return { ids: ids.size, i: document.querySelectorAll('#sx-panel-body .tpg-card .le-help-i').length }; });
    h.assert(d.i >= 20, 'cards carry the help "i": ' + d.i);
    h.assert(d.ids <= 2, 'cards share their description: ' + d.ids + ' different ones');
    await page.evaluate(() => window.LEStudio.closePanel());
    await page.waitForTimeout(200);
  }
  h.assert.noErrors(page);
  await page.context().close();
};

cases['panels do not keep old copies of themselves alive (detached nodes per open and close)'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const nodes = async () => { await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage'); const r = await cdp.send('Performance.getMetrics'); return r.metrics.find((x) => x.name === 'Nodes').value; };
  const cycle = (id, image) => page.evaluate(async ([id, image]) => {
    const C = window.LEStudio;
    if (image) { const l = C.scene.layers().filter((x) => x.type === 'image')[0]; if (l) C.scene.select([l.id]); }
    C.openPanel(id);
    await new Promise((r) => setTimeout(r, 500));
    if (image) C.scene.select([]);
    C.closePanel();
    await new Promise((r) => setTimeout(r, 150));
  }, [id, !!image]);
  const out = [];
  for (const [id, image] of [['templates'], ['elements'], ['text'], ['background'], ['photo', true]]) {
    await cycle(id, image); await cycle(id, image);   /* first opens load modules and fill caches */
    const a = await nodes();
    for (let i = 0; i < 4; i++) await cycle(id, image);
    const per = Math.round(((await nodes()) - a) / 4);
    out.push(id + ' ' + per);
    h.assert(per < DETACHED_NODES_PER_OPEN_MAX, id + ': ' + per + ' more nodes after each open and close (budget ' + DETACHED_NODES_PER_OPEN_MAX + '). All: ' + out.join(', '));
  }
  h.assert.noErrors(page);
  await page.context().close();
};

cases['page start looks up stored files with one listing, not one lookup per file, and after the page is idle'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/', 'desktop');
  await page.waitForFunction(() => window.LE && window.LE.downloads && window.LE.downloads.manifest && window.LE.downloads.manifest());
  /* Count lookups from a fresh refresh with something stored (the page itself has no worker here). */
  const r = await page.evaluate(async () => {
    const c = await caches.open('le-app-test');
    await c.put(new URL('assets/js/app.js', location.href).href, new Response('x'));
    let n = 0; const m = caches.match.bind(caches);
    caches.match = function () { n++; return m.apply(null, arguments); };
    const list = await window.LE.downloads.refresh();
    caches.match = m;
    const parts = window.LE.downloads.parts();
    await caches.delete('le-app-test');
    return { n, packs: list.length, core: parts.filter((p) => p.id === 'core')[0] };
  });
  h.assert(r.packs > 0, 'packs listed');
  h.assert(r.n < 50, 'caches.match calls for one refresh: ' + r.n + ' (it was about 2,000)');
  h.assert(r.core && r.core.stored > 0 && r.core.state === 'partial', 'the one stored file is still seen: ' + JSON.stringify(r.core));
  await page.context().close();
};

module.exports = cases;
