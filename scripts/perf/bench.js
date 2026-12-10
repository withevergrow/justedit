#!/usr/bin/env node
/* JustEdit speed benchmark: load cost and interaction smoothness of the studios, on throttled CPU and network.

   Usage (from the repo root; Playwright's Chromium is in node_modules):

     PLAYWRIGHT_BROWSERS_PATH=0 node scripts/perf/bench.js [suite ...] [options]

   Suites (default: load design pdf):
     load     cold and warm page loads of every studio (bytes, requests, FCP, LCP, usable, long tasks, blocking time, shift)
     design   Design Studio editing: size card, template apply, select, drag, zoom, panels, add photo, undo, download
     pdf      PDF Studio: open a 30-page PDF, scroll, zoom, panels, rotate, undo, save
     memory   a long scripted Design Studio session: heap, nodes, listeners, canvas pixels before and after
     sw       first visit with the offline worker allowed: what it downloads and when, next to the page's own work

   Options:
     --out <dir>        where JSON and CPU profiles go (default: <os tmp>/justedit-perf/<label>)
     --label <name>     a name for this run, e.g. before, after-ws1 (default: run)
     --cpu 4,6          CPU slowdown rates (default 4,6; 1 = none)
     --net fast3g,slow4g  network profiles for the load suite (default both; also: none, fast4g)
     --vp phone,desktop viewports (default both)
     --pages a,b        load suite only: page keys (design, pdf, looks, expert, to-pdf, from-pdf, invoice, collage)
     --modes cold,warm  load suite only (default both). warm = offline worker installed, second visit
     --runs 3           load suite: runs per cell, the median by "usable" is reported (default 1)
     --profile          save .cpuprofile files for the heaviest steps and print their top functions
     --base <url>       measure a server that is already running (e.g. node scripts/serve.js 8901). Without it the bench
                        starts its own static server that gzips text the way CloudFront does, so throttled transfer
                        times are comparable with production. scripts/serve.js sends files uncompressed.
     --compare a.json b.json   print a before/after table of two summary.json files and exit

   What the numbers mean:
     usable     the moment the page's first real action works (per page, see PAGES below), ms from navigation start
     tbt        total blocking time: the part of every main-thread task beyond 50 ms, summed
     latency    ms from the input to the state the person is waiting for, measured in the page
     frames     requestAnimationFrame gaps while the step runs: p50, p95, max, and "dropped" (60 Hz frames missed)
     inp        longest Event Timing duration in the step (the browser's own input-to-next-paint number, 8 ms steps)

   The bench never writes inside the site folder except --out, and changes no app state on disk. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '..', '..');
const argv = process.argv.slice(2);
function opt(name, dflt) { const i = argv.indexOf('--' + name); if (i < 0) return dflt; const v = argv[i + 1]; return v === undefined || /^--/.test(v) ? true : v; }
function flag(name) { return argv.indexOf('--' + name) >= 0; }
const VALUE_OPTS = ['out', 'label', 'cpu', 'net', 'vp', 'pages', 'modes', 'runs', 'base'];
const suites = []; for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a === '--compare') { i += 2; continue; } if (/^--/.test(a)) { if (VALUE_OPTS.indexOf(a.slice(2)) >= 0) i++; continue; } suites.push(a); }
const LABEL = String(opt('label', 'run'));
const OUT = path.resolve(String(opt('out', path.join(os.tmpdir(), 'justedit-perf', LABEL))));
const CPUS = String(opt('cpu', '4,6')).split(',').map(Number);
const NETS = String(opt('net', 'fast3g,slow4g')).split(',');
const VPS = String(opt('vp', 'phone,desktop')).split(',');
const MODES = String(opt('modes', 'cold,warm')).split(',');
const RUNS = Math.max(1, Number(opt('runs', 1)) || 1);
const PROFILE = flag('profile');

/* Network profiles for CDP Network.emulateNetworkConditions (bytes per second, ms).
   fast3g: the WebPageTest "3G Fast" / Lighthouse mobile link: 1.6 Mbit down, 768 kbit up, 150 ms round trip.
   slow4g: Chrome DevTools' "Slow 4G" preset (the renamed "Fast 3G"): 1.44 Mbit down, 675 kbit up, 562 ms per request.
   fast4g: DevTools "Fast 4G": 9 Mbit down, 1.5 Mbit up, 165 ms. */
const NET = {
  none: null,
  fast3g: { offline: false, downloadThroughput: 1.6e6 / 8, uploadThroughput: 768e3 / 8, latency: 150 },
  slow4g: { offline: false, downloadThroughput: 1.6e6 * 0.9 / 8, uploadThroughput: 750e3 * 0.9 / 8, latency: 562.5 },
  fast4g: { offline: false, downloadThroughput: 9e6 / 8, uploadThroughput: 1.5e6 / 8, latency: 165 }
};
const VIEW = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
  desktop: { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 }
};

/* The pages of the load suite. usable = a test run in the page; true when the first real action works. */
const PAGES = {
  design: { url: '/studio/', usable: () => !!(window.LEStudio && window.LEStudio.scene && document.querySelector('[data-s=open]') && document.querySelector('[data-s=open]').offsetParent) },
  pdf: { url: '/pdf-studio/', usable: () => !!(window.PS && window.LE && window.LE.pdf && window.PS.addFiles && document.getElementById('ps-empty') && document.getElementById('ps-empty').offsetParent) },
  looks: { url: '/recipes/studio/', usable: () => !!(window.LE && document.querySelectorAll('#rx-looks > *').length > 0 && document.querySelector('.rx-drop, .rx-dropzone')) },
  /* Expert is offered from tablet width up; on a phone the link opens the simple studio. */
  expert: { url: '/studio/?mode=expert', usable: () => !!(window.LEStudio && window.LEStudio.scene && document.querySelector('[data-s=open]') && (innerWidth < 700 || (document.querySelector('.is-expert') && document.querySelectorAll('[class^="xp-"]').length > 20))) },
  /* The cheap tests come first: offsetParent on a page that has not been laid out yet forces a full layout, and asked on
     every frame before DOMContentLoaded it was itself part of the long task this step reports (WS3's finding, 10 Dec). */
  'to-pdf': { url: '/convert-to-pdf/', usable: () => !!(window.LE && document.readyState !== 'loading' && performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd > 0 && document.querySelector('.cv-drop') && document.querySelector('.cv-drop').offsetParent) },
  'from-pdf': { url: '/convert-pdf/', usable: () => !!(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd > 0 && document.querySelector('.cv-drop') && document.querySelector('.cv-drop').offsetParent) },
  /* The invoice maker's own button: the PDF Studio's Documents panel with the kinds list. */
  invoice: { url: '/pdf-studio/?panel=documents', usable: () => !!(window.PS && window.PS.S.panel === 'documents' && document.querySelector('#ps-panel-body .pdm-kinds')) },
  collage: { url: '/studio/?tool=collage', usable: () => !!(window.LEStudio && window.LEStudio.S && window.LEStudio.S.panel && document.querySelector('#sx-panel-body .sx-cl-root')) }
};
const PAGE_KEYS = String(opt('pages', Object.keys(PAGES).join(','))).split(',').filter((k) => PAGES[k]);

/* ---------- a static server that compresses text (CloudFront does; scripts/serve.js does not) ---------- */
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.wasm': 'application/wasm',
  '.onnx': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.pdf': 'application/pdf',
  '.webm': 'video/webm', '.mp4': 'video/mp4', '.ico': 'image/x-icon', '.gif': 'image/gif'
};
const GZ = /\.(html|js|css|json|svg|webmanifest|txt|xml|wasm|ttf)$/;
function startServer() {
  const cache = new Map();
  const log = [];
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0].split('#')[0]);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(ROOT, p);
    if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404); res.end('Not found'); return; }
      const ext = path.extname(file).toLowerCase();
      const head = { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' };
      let body = buf;
      if (GZ.test(ext) && /gzip/.test(req.headers['accept-encoding'] || '') && buf.length > 256) {
        const key = file + ':' + buf.length;
        body = cache.get(key);
        if (!body) { body = zlib.gzipSync(buf, { level: 6 }); cache.set(key, body); }
        head['Content-Encoding'] = 'gzip';
      }
      head['Content-Length'] = body.length;
      log.push({ t: Date.now(), url: p, bytes: body.length, sw: req.headers['service-worker'] === 'script' || /serviceworker/i.test(req.headers['sec-fetch-dest'] || ''), dest: req.headers['sec-fetch-dest'] || '' });
      res.writeHead(200, head);
      res.end(body);
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, log, base: 'http://127.0.0.1:' + server.address().port })));
}

/* ---------- in-page instruments ---------- */
function instruments() {
  const B = window.__b = { long: [], ev: [], shifts: [], lcp: 0, frames: null, t0: 0 };
  const obs = (type, fn, extra) => { try { new PerformanceObserver((l) => l.getEntries().forEach(fn)).observe(Object.assign({ type, buffered: true }, extra || {})); } catch (e) { /* not supported */ } };
  obs('longtask', (e) => B.long.push([e.startTime, e.duration]));
  obs('event', (e) => B.ev.push([e.name, e.startTime, e.duration, e.processingStart - e.startTime, e.processingEnd - e.processingStart]), { durationThreshold: 16 });
  obs('layout-shift', (e) => { if (!e.hadRecentInput) B.shifts.push([e.startTime, e.value]); });
  obs('largest-contentful-paint', (e) => { B.lcp = e.startTime; });
  B.begin = function () {
    B.t0 = performance.now();
    const f = B.frames = { gaps: [], last: 0, on: true };
    const tick = (t) => { if (!f.on) return; if (f.last) f.gaps.push(t - f.last); f.last = t; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  };
  B.end = function () {
    const f = B.frames; if (f) f.on = false;
    const t0 = B.t0, gaps = (f ? f.gaps : []).slice().sort((a, b) => a - b);
    const q = (p) => gaps.length ? Math.round(gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * p))] * 10) / 10 : 0;
    const long = B.long.filter((x) => x[0] + x[1] >= t0);
    const ev = B.ev.filter((x) => x[1] >= t0 - 1);
    let worst = null; ev.forEach((x) => { if (!worst || x[2] > worst[2]) worst = x; });
    return {
      frames: { n: gaps.length, p50: q(0.5), p95: q(0.95), max: q(1), dropped: gaps.reduce((s, g) => s + Math.max(0, Math.round(g / 16.67) - 1), 0), over50: gaps.filter((g) => g > 50).length },
      long: { n: long.length, max: Math.round(long.reduce((m, x) => Math.max(m, x[1]), 0)), tbt: Math.round(long.reduce((s, x) => s + Math.max(0, x[1] - 50), 0)) },
      inp: worst ? { event: worst[0], ms: Math.round(worst[2]), delay: Math.round(worst[3]), handler: Math.round(worst[4]) } : null,
      shift: Math.round(B.shifts.filter((x) => x[0] >= t0).reduce((s, x) => s + x[1], 0) * 1000) / 1000
    };
  };
  /* Resolves with the ms from now until test() is true (checked every frame, so within one frame of the paint). */
  B.until = function (src, timeout) {
    const test = new Function('return (' + src + ')()');
    const s = performance.now();
    return new Promise((resolve) => {
      const tick = () => {
        let ok = false; try { ok = test(); } catch (e) { /* not yet */ }
        if (ok) { requestAnimationFrame(() => resolve(Math.round(performance.now() - s))); return; }
        if (performance.now() - s > (timeout || 60000)) { resolve(-1); return; }
        requestAnimationFrame(tick);
      };
      tick();
    });
  };
}
const SEED = () => {
  try {
    const set = (k, v) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); };
    set('le-makers-mode', '{"*":"full"}'); set('le-photo-setup', '"seen"'); set('le-studio-coach', '"done"');
  } catch (e) { /* storage blocked */ }
  window.LE_LOAD_NO_WARM = window.__benchNoWarm === true;
};

/* ---------- CPU profile helpers ---------- */
function topFunctions(profile, n) {
  const self = new Map(); const byId = new Map();
  profile.nodes.forEach((nd) => byId.set(nd.id, nd));
  const dt = profile.timeDeltas || []; let total = 0;
  (profile.samples || []).forEach((id, i) => {
    const nd = byId.get(id); if (!nd) return; const d = (dt[i] || 0) / 1000; total += d;
    const cf = nd.callFrame; const name = cf.functionName || '(anonymous)';
    if (name === '(idle)' || name === '(program)' || name === '(root)') { const k0 = name; self.set(k0, (self.get(k0) || 0) + d); return; }
    const k = name + ' ' + (cf.url ? cf.url.replace(/^https?:\/\/[^/]+/, '') + ':' + (cf.lineNumber + 1) : '(native)');
    self.set(k, (self.get(k) || 0) + d);
  });
  const busy = total - (self.get('(idle)') || 0);
  const list = [...self.entries()].filter((e) => e[0] !== '(idle)').sort((a, b) => b[1] - a[1]).slice(0, n || 15).map((e) => ({ fn: e[0], ms: Math.round(e[1]), pct: Math.round(e[1] / Math.max(1, busy) * 100) }));
  /* self time by script file */
  const files = new Map();
  [...self.entries()].forEach((e) => { const m = / (\/[^ :]+):\d+$/.exec(e[0]); const k = m ? m[1] : e[0].split(' ')[0]; files.set(k, (files.get(k) || 0) + e[1]); });
  const byFile = [...files.entries()].filter((e) => e[0] !== '(idle)').sort((a, b) => b[1] - a[1]).slice(0, 10).map((e) => ({ file: e[0], ms: Math.round(e[1]) }));
  return { busyMs: Math.round(busy), totalMs: Math.round(total), top: list, byFile };
}
async function withProfile(cdp, name, fn) {
  if (!PROFILE) return fn();
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start');
  let r;
  try { r = await fn(); } finally {
    const { profile } = await cdp.send('Profiler.stop');
    fs.writeFileSync(path.join(OUT, name + '.cpuprofile'), JSON.stringify(profile));
    const top = topFunctions(profile, 15);
    fs.writeFileSync(path.join(OUT, name + '.top.json'), JSON.stringify(top, null, 1));
    if (r && typeof r === 'object') r.profile = { busyMs: top.busyMs, top: top.top.slice(0, 6) };
  }
  return r;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor((s.length - 1) / 2)]; };
let chromium;
/* One browser for the run. The first page of a fresh browser process paints up to a second late (the GPU process starts),
   so a throwaway page is loaded first. A page that crashes the browser is reported and the browser is started again. */
const BR = { b: null, base: '' };
async function getBrowser() {
  if (BR.b && BR.b.isConnected()) return BR.b;
  BR.b = await chromium.launch({ channel: process.env.BENCH_CHANNEL || undefined, args: ['--enable-precise-memory-info'] });
  const ctx = await BR.b.newContext({ serviceWorkers: 'block' });
  const p = await ctx.newPage();
  await p.goto(BR.base + '/offline.html', { waitUntil: 'load' }).catch(() => {});
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))).catch(() => {});
  await p.waitForTimeout(1200);
  await ctx.close();
  return BR.b;
}
function tag(o) { return [o.page || o.suite, o.vp, 'cpu' + o.cpu, o.net || '', o.mode || ''].filter(Boolean).join('.'); }

/* ---------- load suite ---------- */
async function installWorker(ctx, base, url) {
  const p = await ctx.newPage();
  await p.goto(base + url, { waitUntil: 'load' });
  const ok = await p.evaluate(() => new Promise((resolve) => {
    if (!('serviceWorker' in navigator)) { resolve(false); return; }
    const t = setTimeout(() => resolve(false), 240000);
    const done = () => { clearTimeout(t); resolve(true); };
    const poll = () => { if (navigator.serviceWorker.controller) done(); else setTimeout(poll, 250); };
    poll();
  }));
  await p.waitForTimeout(1500);
  await p.close();
  return ok;
}
async function loadOnce(browser, base, key, vp, cpu, net, mode) {
  const P = PAGES[key];
  browser = await getBrowser();
  const ctx = await browser.newContext(Object.assign({ serviceWorkers: mode === 'warm' ? 'allow' : 'block', colorScheme: 'light' }, VIEW[vp]));
  await ctx.addInitScript(SEED);
  await ctx.addInitScript(instruments);
  try {
    if (mode === 'warm' && !(await installWorker(ctx, base, P.url))) return { error: 'the offline worker did not take control' };
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    if (mode === 'cold') await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    if (NET[net]) await cdp.send('Network.emulateNetworkConditions', NET[net]);
    if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    const reqs = new Map(); let tNav = 0;
    cdp.on('Network.requestWillBeSent', (e) => { if (!tNav && e.type === 'Document') tNav = e.timestamp; reqs.set(e.requestId, { url: e.request.url.replace(base, ''), type: e.type, start: e.timestamp, decoded: 0 }); });
    cdp.on('Network.responseReceived', (e) => { const r = reqs.get(e.requestId); if (r) { r.sw = !!e.response.fromServiceWorker; r.mime = e.response.mimeType; } });
    cdp.on('Network.dataReceived', (e) => { const r = reqs.get(e.requestId); if (r) r.decoded += e.dataLength; });
    cdp.on('Network.loadingFinished', (e) => { const r = reqs.get(e.requestId); if (r) { r.end = e.timestamp; r.wire = e.encodedDataLength; } });
    const run = async () => {
      await page.goto(base + P.url, { waitUntil: 'commit', timeout: 180000 });
      const usable = await page.evaluate(([src]) => window.__b.until(src, 170000).then(() => Math.round(performance.now())), [P.usable.toString()]);
      const tUsable = tNav + usable / 1000;
      const snap = () => {
        const done = [...reqs.values()].filter((r) => r.end && r.end <= tUsable + 0.001);
        const kind = (r) => r.type === 'Script' ? 'js' : r.type === 'Stylesheet' ? 'css' : r.type === 'Font' ? 'font' : r.type === 'Image' ? 'img' : r.type === 'Document' ? 'html' : 'data';
        const by = {};
        done.forEach((r) => { const k = kind(r); by[k] = by[k] || { n: 0, wireKB: 0, rawKB: 0 }; by[k].n++; by[k].wireKB += (r.wire || 0) / 1024; by[k].rawKB += r.decoded / 1024; });
        Object.keys(by).forEach((k) => { by[k].wireKB = Math.round(by[k].wireKB); by[k].rawKB = Math.round(by[k].rawKB); });
        return { requests: done.length, started: [...reqs.values()].filter((r) => r.start <= tUsable).length, wireKB: Math.round(done.reduce((s, r) => s + (r.wire || 0), 0) / 1024), rawKB: Math.round(done.reduce((s, r) => s + r.decoded, 0) / 1024), fromWorker: done.filter((r) => r.sw).length, by };
      };
      const before = snap();
      await page.waitForLoadState('load', { timeout: 180000 }).catch(() => {});
      await page.waitForTimeout(4000);
      const m = await page.evaluate(() => {
        const B = window.__b, n = performance.getEntriesByType('navigation')[0] || {}, paint = performance.getEntriesByType('paint');
        const fcp = (paint.find((x) => x.name === 'first-contentful-paint') || {}).startTime || 0;
        return {
          fcp: Math.round(fcp), lcp: Math.round(B.lcp), dcl: Math.round(n.domContentLoadedEventEnd || 0), load: Math.round(n.loadEventEnd || 0),
          cls: Math.round(B.shifts.reduce((s, x) => s + x[1], 0) * 1000) / 1000,
          long: { n: B.long.length, max: Math.round(B.long.reduce((mx, x) => Math.max(mx, x[1]), 0)), tbt: Math.round(B.long.reduce((s, x) => s + Math.max(0, x[1] - 50), 0)), list: B.long.map((x) => [Math.round(x[0]), Math.round(x[1])]).slice(0, 40) },
          heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576 * 10) / 10 : null
        };
      });
      const all = [...reqs.values()].filter((r) => r.end);
      return Object.assign({ usable, beforeUsable: before, after4s: { requests: all.length, wireKB: Math.round(all.reduce((s, r) => s + (r.wire || 0), 0) / 1024), rawKB: Math.round(all.reduce((s, r) => s + r.decoded, 0) / 1024) } }, m, {
        scriptsRawKB: Math.round(all.filter((r) => r.type === 'Script').reduce((s, r) => s + r.decoded, 0) / 1024),
        biggest: all.slice().sort((a, b) => b.decoded - a.decoded).slice(0, 8).map((r) => [r.url, Math.round(r.decoded / 1024), Math.round((r.wire || 0) / 1024)])
      });
    };
    return await withProfile(cdp, 'load.' + tag({ page: key, vp, cpu, net, mode }), run);
  } catch (e) { return { error: String(e && e.message || e).split('\n')[0].slice(0, 200) }; } finally { await ctx.close().catch(() => {}); }
}
async function suiteLoad(browser, base, out) {
  for (const key of PAGE_KEYS) for (const vp of VPS) for (const cpu of CPUS) for (const net of NETS) for (const mode of MODES) {
    const runs = [];
    for (let i = 0; i < RUNS; i++) runs.push(await loadOnce(browser, base, key, vp, cpu, net, mode));
    const good = runs.filter((r) => !r.error);
    const pick = good.length ? good.find((r) => r.usable === median(good.map((x) => x.usable))) : runs[0];
    const row = Object.assign({ suite: 'load', page: key, vp, cpu, net, mode, runs: good.map((r) => r.usable) }, pick);
    out.push(row);
    console.log(tag(row).padEnd(38), row.error ? 'ERROR ' + row.error : 'usable ' + row.usable + '  fcp ' + row.fcp + '  lcp ' + row.lcp + '  tbt ' + row.long.tbt + '  longest ' + row.long.max + '  req ' + row.beforeUsable.requests + '  wire ' + row.beforeUsable.wireKB + 'KB  raw ' + row.beforeUsable.rawKB + 'KB  cls ' + row.cls);
  }
}

/* ---------- interaction helpers ---------- */
async function openPage(browser, base, url, vp, cpu, opts) {
  browser = await getBrowser();
  const ctx = await browser.newContext(Object.assign({ serviceWorkers: 'block', colorScheme: 'light', acceptDownloads: true }, VIEW[vp]));
  if (opts && opts.noWarm) await ctx.addInitScript(() => { window.__benchNoWarm = true; });
  await ctx.addInitScript(SEED);
  await ctx.addInitScript(instruments);
  const page = await ctx.newPage();
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
  const cdp = await ctx.newCDPSession(page);
  if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  await page.goto(base + url, { waitUntil: 'load' });
  return { ctx, page, cdp, errors, vp, touch: !!VIEW[vp].hasTouch };
}
/* One measured step. fn does the input and may return { latency }. */
async function step(S, steps, name, fn, o) {
  o = o || {};
  const { page, cdp } = S;
  try {
    await page.evaluate(() => window.__b.begin());
    const run = async () => (await fn()) || {};
    const r = o.profile && S.tag ? await withProfile(cdp, S.tag + '.' + name.replace(/[^a-z0-9]+/gi, '-').replace(/-$/, ''), run) : await run();
    await page.waitForTimeout(o.settle == null ? 350 : o.settle);
    const m = await page.evaluate(() => window.__b.end());
    const row = Object.assign({ step: name }, r, m);
    steps.push(row);
    console.log('  ' + name.padEnd(34), (row.latency != null ? 'latency ' + String(row.latency).padStart(5) + ' ms  ' : ''.padEnd(19)) + 'frames p95 ' + String(m.frames.p95).padStart(6) + ' max ' + String(m.frames.max).padStart(6) + ' dropped ' + String(m.frames.dropped).padStart(3) + '  long ' + m.long.n + '/' + m.long.max + ' ms  inp ' + (m.inp ? m.inp.ms + ' (' + m.inp.event + ')' : '-'));
    return row;
  } catch (e) {
    await page.evaluate(() => { try { window.__b.end(); } catch (x) { /* */ } }).catch(() => {});
    steps.push({ step: name, error: String(e && e.message || e).slice(0, 240) });
    console.log('  ' + name.padEnd(34), 'ERROR', String(e && e.message || e).slice(0, 160));
    return null;
  }
}
/* Starts a watcher in the page, runs the input, answers the ms until the page reached the state. */
async function until(page, test, arg, act, timeout) {
  const src = '() => (' + test.toString() + ')(' + JSON.stringify(arg === undefined ? null : arg) + ')';
  const w = page.evaluate(([s, t]) => window.__b.until(s, t), [src, timeout || 60000]);
  await act();
  const ms = await w;
  if (ms < 0) throw new Error('timed out waiting for: ' + test.toString().slice(0, 80));
  return ms;
}
async function tapAt(S, x, y) { if (S.touch) await S.page.touchscreen.tap(x, y); else await S.page.mouse.click(x, y); }
async function tapSel(S, sel) { const l = S.page.locator(sel).first(); if (S.touch) await l.tap(); else await l.click(); }
async function dragPath(S, from, to, n, gap) {
  const { page, cdp } = S;
  const at = (i) => ({ x: from.x + (to.x - from.x) * i / n, y: from.y + (to.y - from.y) * i / n });
  if (S.touch) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from.x, y: from.y, id: 1 }] });
    for (let i = 1; i <= n; i++) { const p = at(i); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: p.x, y: p.y, id: 1 }] }); await sleep(gap || 12); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.mouse.move(from.x, from.y); await page.mouse.down();
    for (let i = 1; i <= n; i++) { const p = at(i); await page.mouse.move(p.x, p.y); await sleep(gap || 12); }
    await page.mouse.up();
  }
}
async function zoomGesture(S, at, dir, n) {
  const { page, cdp } = S;
  if (S.touch) {
    const d0 = dir > 0 ? 40 : 140, d1 = dir > 0 ? 140 : 40;
    const pts = (d) => [{ x: at.x - d, y: at.y, id: 1 }, { x: at.x + d, y: at.y, id: 2 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(d0) });
    for (let i = 1; i <= n; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(d0 + (d1 - d0) * i / n) }); await sleep(12); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.mouse.move(at.x, at.y);
    await page.keyboard.down('Control');
    for (let i = 0; i < n; i++) { await page.mouse.wheel(0, dir > 0 ? -60 : 60); await sleep(14); }
    await page.keyboard.up('Control');
  }
}
async function pageStats(S) {
  const { page, cdp } = S;
  await cdp.send('HeapProfiler.enable').catch(() => {});
  await cdp.send('HeapProfiler.collectGarbage').catch(() => {});
  await sleep(200);
  await cdp.send('Performance.enable').catch(() => {});
  const pm = {}; ((await cdp.send('Performance.getMetrics')).metrics || []).forEach((m) => { pm[m.name] = m.value; });
  const dom = await page.evaluate(() => {
    const cs = [...document.querySelectorAll('canvas')];
    const out = { canvases: cs.length, canvasMP: Math.round(cs.reduce((s, c) => s + c.width * c.height, 0) / 1e4) / 100, imgs: document.images.length };
    try { const mem = window.LEStudio && window.LEStudio.mem; if (mem) { const v = Object.values(mem); out.memAssets = v.length; out.memMP = Math.round(v.reduce((s, m) => s + (m && m.canvas ? m.canvas.width * m.canvas.height : 0), 0) / 1e4) / 100; } } catch (e) { /* */ }
    return out;
  });
  return Object.assign({ heapMB: Math.round(pm.JSHeapUsedSize / 1048576 * 10) / 10, nodes: pm.Nodes, listeners: pm.JSEventListeners, layoutCount: pm.LayoutCount, styleCount: pm.RecalcStyleCount }, dom);
}
async function bigPhoto(page, w, h, name) {
  const b64 = await page.evaluate(async ([W, H]) => {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    for (let i = 0; i < 300; i++) { x.fillStyle = 'hsl(' + (i * 37 % 360) + ',70%,' + (30 + i % 40) + '%)'; x.fillRect((i * 97) % W, (i * 53) % H, W / 10 + (i % 7) * 40, H / 10 + (i % 5) * 50); }
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
    const buf = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode.apply(null, buf.subarray(i, i + 8192)); return btoa(s);
  }, [w, h]);
  const file = path.join(os.tmpdir(), name);
  fs.writeFileSync(file, Buffer.from(b64, 'base64'));
  return file;
}

/* ---------- Design Studio ---------- */
const ST = {
  layers: () => window.LEStudio.scene.layers().length,
  panelReady: (id) => { const c = window.LEStudio; return !!c.S.panel && (!id || c.homeOf(c.S.panel, c.S.panelOpts) === id || c.S.panel === id) && !document.querySelector('#sx-panel-body .le-load-wait') && document.querySelector('#sx-panel-body').children.length > 0 && !document.getElementById('sx-panel').hidden; },
  panelClosed: () => !window.LEStudio.S.panel
};
async function pickLayer(page) {
  return page.evaluate(() => {
    const sc = window.LEStudio.scene, ls = sc.layers().filter((l) => l.type !== 'group' && !l.locked && l.visible !== false);
    const vw = innerWidth, vh = innerHeight;
    const stage = document.getElementById('sx-stage') || document.querySelector('.le-scene');
    const sr = stage.getBoundingClientRect();
    /* the top-most layer whose centre is on the visible canvas and is hit first there */
    for (let i = ls.length - 1; i >= 0; i--) {
      const r = sc.screenRect(ls[i].id); if (!r || r.width < 24 || r.height < 16) continue;
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (x < sr.left + 8 || x > Math.min(vw, sr.right) - 8 || y < sr.top + 8 || y > Math.min(vh, sr.bottom) - 8) continue;
      const el = document.elementFromPoint(x, y);
      if (!el || !stage.contains(el)) continue;
      return { id: ls[i].id, type: ls[i].type, x, y, w: r.width, h: r.height };
    }
    return null;
  });
}
async function suiteDesign(browser, base, out, vp, cpu) {
  const S = await openPage(browser, base, '/studio/', vp, cpu);
  S.tag = 'design.' + vp + '.cpu' + cpu;
  const { page } = S, steps = [];
  console.log('design ' + vp + ' cpu ' + cpu + 'x');
  try {
    await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
    await page.waitForTimeout(1500);
    const start = await pageStats(S);
    await step(S, steps, 'start: open the size list', async () => ({ latency: await until(page, () => !!document.querySelector('.sx-size-card') && !!document.querySelector('.sx-size-card').offsetParent, null, () => tapSel(S, '[data-s=sizes]')) }));
    await step(S, steps, 'start: size card to editor + templates', async () => ({ latency: await until(page, () => document.getElementById('sx-start').hidden && !!document.querySelector('#sx-panel-body .tpg-card'), null, () => tapSel(S, '.sx-size-card')) }), { settle: 1200, profile: true });
    await step(S, steps, 'template: apply the first card', async () => {
      const n = await page.evaluate(ST.layers);
      const ms = await until(page, (n0) => window.LEStudio.scene.layers().length > n0, n, async () => {
        await tapSel(S, '#sx-panel-body .tpg-card');
        const ask = page.locator('.tpg-ask [data-m="replace"], .tpg-ask [data-m]').first();
        if (await ask.isVisible({ timeout: 800 }).catch(() => false)) { if (S.touch) await ask.tap(); else await ask.click(); }
      }, 90000);
      return { latency: ms, layers: await page.evaluate(ST.layers) };
    }, { settle: 2500, profile: true });
    await step(S, steps, 'panel: close (templates)', async () => ({ latency: await until(page, ST.panelClosed, null, () => page.evaluate(() => window.LEStudio.closePanel())) }), { settle: 600 });
    await page.evaluate(() => { const sc = window.LEStudio.scene; if (sc.fit) sc.fit(); });
    await page.waitForTimeout(800);
    let L = await pickLayer(page);
    if (!L) {
      await page.evaluate(() => window.LEStudio.addText({ text: 'Bench title' }));
      await page.waitForTimeout(500); await page.keyboard.press('Escape'); await page.evaluate(() => window.LEStudio.scene.select([])); L = await pickLayer(page);
    }
    await page.evaluate(() => window.LEStudio.scene.select([]));
    await page.waitForTimeout(300);
    await step(S, steps, 'select: tap a layer', async () => ({ latency: await until(page, () => window.LEStudio.scene.selection().length > 0, null, () => tapAt(S, L.x, L.y)), layer: L.type }), { settle: 900 });
    L = (await pickLayer(page)) || L;
    await step(S, steps, 'drag: move the layer (60 moves)', async () => { await dragPath(S, { x: L.x, y: L.y }, { x: L.x + 70, y: L.y + 90 }, 60); }, { profile: true });
    await step(S, steps, 'drag: move it back (60 moves)', async () => { await dragPath(S, { x: L.x + 70, y: L.y + 90 }, { x: L.x, y: L.y }, 60); });
    const mid = await page.evaluate(() => { const r = (document.getElementById('sx-stage') || document.querySelector('.le-scene')).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + Math.min(r.height, innerHeight - r.top) / 2 }; });
    await page.evaluate(() => window.LEStudio.scene.select([]));
    const dz = () => page.evaluate(() => Math.round(window.LEStudio.scene.zoom() * 100));
    await step(S, steps, 'zoom: in (' + (S.touch ? 'pinch' : 'ctrl+wheel') + ', 30 steps)', async () => { const a = await dz(); await zoomGesture(S, mid, 1, 30); return { zoom: a + ' to ' + await dz() }; }, { profile: true });
    await step(S, steps, 'zoom: out (30 steps)', async () => { const a = await dz(); await zoomGesture(S, mid, -1, 30); return { zoom: a + ' to ' + await dz() }; });
    await page.evaluate(() => { const sc = window.LEStudio.scene; if (sc.fit) sc.fit(); });
    await page.waitForTimeout(500);
    const openBtn = (id) => (S.touch ? '#sx-tabs' : '#sx-rail') + ' [data-panel-btn=' + id + ']';
    for (const id of ['text', 'elements']) {
      const has = await page.locator(openBtn(id)).first().isVisible().catch(() => false);
      const open = () => has ? tapSel(S, openBtn(id)) : page.evaluate((i) => { window.LEStudio.openPanel(i); }, id);
      await step(S, steps, 'panel: open ' + id + ' (first time)', async () => ({ latency: await until(page, ST.panelReady, id, open), by: has ? 'tap' : 'api' }), { settle: 900, profile: id === 'elements' });
      await step(S, steps, 'panel: close ' + id, async () => ({ latency: await until(page, ST.panelClosed, null, () => page.evaluate(() => window.LEStudio.closePanel())) }), { settle: 600 });
      await step(S, steps, 'panel: open ' + id + ' (again)', async () => ({ latency: await until(page, ST.panelReady, id, open) }), { settle: 900 });
      await step(S, steps, 'panel: close ' + id + ' (again)', async () => ({ latency: await until(page, ST.panelClosed, null, () => page.evaluate(() => window.LEStudio.closePanel())) }), { settle: 600 });
    }
    if (S.touch) {
      /* drag the bottom sheet's grip up and down: the drawer follows the finger */
      await page.evaluate(() => window.LEStudio.openPanel('text')); await page.waitForTimeout(900);
      const grip = await page.evaluate(() => { const g = document.querySelector('#sx-panel .sx-sheet-grip, #sx-panel [class*="grip"], #sx-sheet-handle'); if (!g) return null; const r = g.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      if (grip) {
        await step(S, steps, 'sheet: drag the grip up (40 moves)', async () => { await dragPath(S, grip, { x: grip.x, y: Math.max(90, grip.y - 300) }, 40); }, { settle: 700, profile: true });
        const g2 = await page.evaluate(() => { const g = document.querySelector('#sx-panel .sx-sheet-grip, #sx-panel [class*="grip"], #sx-sheet-handle'); const r = g.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
        await step(S, steps, 'sheet: drag the grip down (40 moves)', async () => { await dragPath(S, g2, { x: g2.x, y: g2.y + 220 }, 40); }, { settle: 700 });
      }
      await page.evaluate(() => window.LEStudio.closePanel()); await page.waitForTimeout(500);
    }
    const photo = path.join(ROOT, 'assets', 'photos', 'collage', 'arch-01.jpg');
    const addPhoto = async (file) => {
      const n = await page.evaluate(ST.layers);
      return until(page, (n0) => window.LEStudio.scene.layers().length > n0, n, async () => {
        const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.evaluate(() => { window.LEStudio.pickFiles('add'); })]);
        await fc.setFiles(file);
      }, 120000);
    };
    await step(S, steps, 'photo: add a 1 MP photo', async () => ({ latency: await addPhoto(photo) }), { settle: 1500 });
    const big = await bigPhoto(page, 4000, 3000, 'bench-4000x3000.jpg');
    await step(S, steps, 'photo: add a 12 MP photo', async () => ({ latency: await addPhoto(big) }), { settle: 2500, profile: true });
    await page.evaluate(() => window.LEStudio.closePanel && window.LEStudio.S.panel && window.LEStudio.closePanel()); await page.waitForTimeout(400);
    const P2 = await page.evaluate(() => { const sc = window.LEStudio.scene, id = sc.selection()[0] || sc.layers().slice(-1)[0].id; sc.select([id]); const r = sc.screenRect(id); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await page.waitForTimeout(600);
    await step(S, steps, 'drag: move the 12 MP photo (60 moves)', async () => { await dragPath(S, P2, { x: P2.x + 60, y: P2.y + 60 }, 60); }, { profile: true });
    await step(S, steps, 'undo x5', async () => { const t = Date.now(); for (let i = 0; i < 5; i++) { await page.evaluate(() => window.LEStudio.scene.undo()); await sleep(60); } return { latency: Math.round((Date.now() - t - 300) / 5) }; }, { settle: 600, profile: true });
    await step(S, steps, 'redo x5', async () => { const t = Date.now(); for (let i = 0; i < 5; i++) { await page.evaluate(() => window.LEStudio.scene.redo()); await sleep(60); } return { latency: Math.round((Date.now() - t - 300) / 5) }; }, { settle: 600 });
    await step(S, steps, 'download: open the panel', async () => ({ latency: await until(page, ST.panelReady, null, () => page.evaluate(() => { window.LEStudio.openPanel('export', { tab: 'image' }); })) }), { settle: 1200 });
    await step(S, steps, 'download: PNG', async () => {
      const t = Date.now();
      const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), tapSel(S, '#sx-panel-body .sxe-actions [data-act="download"]')]);
      const p = await dl.path();
      return { latency: Date.now() - t, fileKB: Math.round(fs.statSync(p).size / 1024) };
    }, { settle: 800, profile: true });
    const end = await pageStats(S);
    out.push({ suite: 'design', vp, cpu, steps, start, end, errors: S.errors.slice(0, 8) });
  } catch (e) {
    out.push({ suite: 'design', vp, cpu, steps, error: String(e && e.message || e).slice(0, 300), errors: S.errors.slice(0, 8) });
    console.log('  design stopped:', String(e && e.message || e).slice(0, 200));
  } finally { await S.ctx.close().catch(() => {}); }
}

/* ---------- PDF Studio ---------- */
async function suitePdf(browser, base, out, vp, cpu) {
  const S = await openPage(browser, base, '/pdf-studio/', vp, cpu);
  S.tag = 'pdf.' + vp + '.cpu' + cpu;
  const { page } = S, steps = [];
  console.log('pdf ' + vp + ' cpu ' + cpu + 'x');
  const file = path.join(ROOT, 'tests', 'fixtures', 'pdf-bulk', 'payslips-30.pdf');
  try {
    await page.waitForFunction(() => window.PS && window.LE && window.LE.pdf);
    await page.waitForTimeout(1000);
    const start = await pageStats(S);
    const b64 = fs.readFileSync(file).toString('base64');
    await page.evaluate((b) => { window.__pdfBytes = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)); }, b64);
    const painted = () => { const cs = [...document.querySelectorAll('#ps-viewer canvas')]; return cs.some((c) => c.width > 50 && c.offsetParent); };
    await step(S, steps, 'open: 30-page PDF to first page drawn', async () => {
      const t = Date.now();
      const first = await until(page, painted, null, () => page.evaluate(() => { window.PS.addFiles([new File([window.__pdfBytes], 'Payslips.pdf', { type: 'application/pdf' })]); }), 120000);
      return { latency: first, pages: await page.evaluate(() => window.PS.S.pages.length), wall: Date.now() - t };
    }, { settle: 3000, profile: true });
    const opened = await pageStats(S);
    const box = await page.evaluate(() => { const r = document.getElementById('ps-viewer').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + Math.min(r.height, innerHeight - r.top) / 2, h: r.height }; });
    const scroll = async (dir, n) => {
      if (S.touch) {
        /* finger swipes through Chromium's own input pipeline (native scrolling and touch-action apply); one touch point with the
           default id, 16 ms apart: with an explicit id the viewer did not scroll in headless Chromium 1255 */
        for (let k = 0; k < Math.ceil(n / 6); k++) {
          const y0 = box.y + dir * 200;
          await S.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x - 60, y: y0 }] });
          for (let i = 1; i <= 12; i++) { await S.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x - 60, y: y0 - dir * 400 * i / 12 }] }); await sleep(16); }
          await S.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          await sleep(120);
        }
      }
      else { await page.mouse.move(box.x, box.y); for (let i = 0; i < n; i++) { await page.mouse.wheel(0, dir * 240); await sleep(16); } }
    };
    await step(S, steps, 'scroll: down through the pages', async () => { await scroll(1, 60); return { scrollTop: await page.evaluate(() => Math.round(document.getElementById('ps-viewer').scrollTop)) }; }, { settle: 1500, profile: true });
    await step(S, steps, 'scroll: jump to the last page', async () => ({ latency: await until(page, () => { const v = document.getElementById('ps-viewer'); const cs = [...v.querySelectorAll('canvas')].filter((c) => { const r = c.getBoundingClientRect(); return c.width > 50 && r.bottom > 0 && r.top < innerHeight; }); return v.scrollTop > v.scrollHeight - v.clientHeight - 4 && cs.length > 0; }, null, () => page.evaluate(() => { const v = document.getElementById('ps-viewer'); v.scrollTop = v.scrollHeight; }), 60000) }), { settle: 1500 });
    await step(S, steps, 'scroll: back up', async () => { await scroll(-1, 60); return { scrollTop: await page.evaluate(() => Math.round(document.getElementById('ps-viewer').scrollTop)) }; }, { settle: 1200 });
    const pz = () => page.evaluate(() => Math.round(window.PS.S.zoom * 100));
    await step(S, steps, 'zoom: in (' + (S.touch ? 'pinch' : 'ctrl+wheel') + ')', async () => { const a = await pz(); await zoomGesture(S, box, 1, 20); return { zoom: a + ' to ' + await pz() }; }, { settle: 1500, profile: true });
    await step(S, steps, 'zoom: out', async () => { const a = await pz(); await zoomGesture(S, box, -1, 20); return { zoom: a + ' to ' + await pz() }; }, { settle: 1500 });
    const panels = await page.evaluate(() => [...document.querySelectorAll('#ps-rail [data-panel], #ps-rail [data-panel-btn], #ps-tabs [data-panel], .ps-tabs [data-panel]')].filter((e) => e.offsetParent).map((e) => e.getAttribute('data-panel') || e.getAttribute('data-panel-btn')));
    for (const id of panels.slice(0, 3)) {
      const sel = '[data-panel="' + id + '"], [data-panel-btn="' + id + '"]';
      const vis = async () => { const all = page.locator(sel); const n = await all.count(); for (let i = 0; i < n; i++) if (await all.nth(i).isVisible()) return all.nth(i); return null; };
      await step(S, steps, 'panel: open ' + id, async () => { const b = await vis(); return { latency: await until(page, (p) => window.PS.S.panel === p && document.getElementById('ps-panel-body').children.length > 0 && !document.querySelector('#ps-panel-body .le-load-wait'), id, () => S.touch ? b.tap() : b.click(), 30000) }; }, { settle: 800, profile: id === panels[0] });
      await step(S, steps, 'panel: close ' + id, async () => { await page.evaluate(() => { window.PS.openPanel(''); }); }, { settle: 600 });
    }
    await step(S, steps, 'rotate page 1', async () => ({ latency: await until(page, () => (window.PS.S.pages[0].rotation || 0) % 360 !== 0, null, () => page.evaluate(() => { window.PS.rotatePages([window.PS.S.pages[0].uid], 90); }), 15000) }), { settle: 900 });
    await step(S, steps, 'undo', async () => { await page.evaluate(() => window.PS.undo()); }, { settle: 900 });
    await step(S, steps, 'save: download the PDF', async () => {
      const t = Date.now();
      const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.evaluate(() => { window.PS.save(); })]);
      const p = await dl.path();
      return { latency: Date.now() - t, fileKB: Math.round(fs.statSync(p).size / 1024) };
    }, { settle: 800, profile: true });
    const end = await pageStats(S);
    out.push({ suite: 'pdf', vp, cpu, steps, start, opened, end, errors: S.errors.slice(0, 8) });
  } catch (e) {
    out.push({ suite: 'pdf', vp, cpu, steps, error: String(e && e.message || e).slice(0, 300), errors: S.errors.slice(0, 8) });
    console.log('  pdf stopped:', String(e && e.message || e).slice(0, 200));
  } finally { await S.ctx.close().catch(() => {}); }
}

/* ---------- memory: a long scripted session ---------- */
async function suiteMemory(browser, base, out, vp) {
  const S = await openPage(browser, base, '/studio/', vp, 1);
  const { page } = S; const marks = [];
  console.log('memory ' + vp);
  try {
    await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
    await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Bench'));
    await page.waitForTimeout(1500);
    await page.evaluate(() => window.LEStudio.S.panel && window.LEStudio.closePanel());
    const photo = path.join(ROOT, 'assets', 'photos', 'collage', 'arch-01.jpg');
    const big = await bigPhoto(page, 4000, 3000, 'bench-4000x3000.jpg');
    const add = async (f) => { const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.evaluate(() => { window.LEStudio.pickFiles('add'); })]); await fc.setFiles(f); await page.waitForTimeout(1200); };
    const ids = await page.evaluate(async () => { const ix = await window.LE.modules.need('templates').then(() => window.LE.templates.index()).catch(() => []); const list = (ix && ix.templates) || (Array.isArray(ix) ? ix : []); return list.slice(0, 40).map((t) => t.id); });
    marks.push(Object.assign({ at: 'start' }, await pageStats(S)));
    const ROUNDS = 8;
    for (let r = 0; r < ROUNDS; r++) {
      /* every round is a new design: a template on a design that has content asks "replace or add a page?" and waits */
      await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Bench'));
      await page.waitForTimeout(700);
      await page.evaluate(() => window.LEStudio.S.panel && window.LEStudio.closePanel());
      if (ids[r]) await Promise.race([page.evaluate((id) => Promise.resolve(window.LE.templates.apply(id)).catch(() => {}), ids[r]), sleep(20000)]);
      await page.waitForTimeout(1200);
      await add(r % 2 ? big : photo);
      for (const id of ['text', 'elements', 'design', 'uploads', 'filters', 'adjust']) { await page.evaluate((i) => { window.LEStudio.openPanel(i); }, id); await page.waitForTimeout(450); }
      await page.evaluate(() => window.LEStudio.closePanel());
      const c = await page.evaluate(() => { const sc = window.LEStudio.scene, l = sc.layers().slice(-1)[0]; sc.select([l.id]); const q = sc.screenRect(l.id); return { x: q.left + q.width / 2, y: q.top + q.height / 2 }; });
      await page.waitForTimeout(250);
      await dragPath(S, c, { x: c.x + 40, y: c.y + 30 }, 20, 8);
      for (let i = 0; i < 3; i++) await page.evaluate(() => window.LEStudio.scene.undo());
      for (let i = 0; i < 2; i++) await page.evaluate(() => window.LEStudio.scene.redo());
      await page.waitForTimeout(400);
      if (r === 0 || r === 3 || r === ROUNDS - 1) { marks.push(Object.assign({ at: 'round ' + (r + 1) }, await pageStats(S))); console.log('  round', r + 1, JSON.stringify(marks[marks.length - 1])); }
    }
    await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Empty'));
    await page.waitForTimeout(2500);
    marks.push(Object.assign({ at: 'after a new empty design' }, await pageStats(S)));
    console.log('  end', JSON.stringify(marks[marks.length - 1]));
    out.push({ suite: 'memory', vp, marks, errors: S.errors.slice(0, 8) });
  } catch (e) { out.push({ suite: 'memory', vp, marks, error: String(e && e.message || e).slice(0, 300) }); console.log('  memory stopped:', String(e && e.message || e).slice(0, 200)); } finally { await S.ctx.close().catch(() => {}); }
}

/* ---------- first visit with the offline worker: what it fetches next to the page ---------- */
async function suiteSw(browser, srv, out, vp, cpu) {
  if (!srv) { console.log('sw: needs the built-in server (no --base)'); return; }
  browser = await getBrowser();
  const ctx = await browser.newContext(Object.assign({ serviceWorkers: 'allow', colorScheme: 'light' }, VIEW[vp]));
  await ctx.addInitScript(SEED); await ctx.addInitScript(instruments);
  try {
    const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
    if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    const mark = srv.log.length, t0 = Date.now();
    await page.goto(srv.base + '/studio/', { waitUntil: 'commit' });
    const usable = await page.evaluate(([src]) => window.__b.until(src, 120000).then(() => Math.round(performance.now())), [PAGES.design.usable.toString()]);
    await page.waitForTimeout(30000);
    const m = await page.evaluate(() => { const B = window.__b; return { long: { n: B.long.length, max: Math.round(B.long.reduce((mx, x) => Math.max(mx, x[1]), 0)), tbt: Math.round(B.long.reduce((s, x) => s + Math.max(0, x[1] - 50), 0)) } }; });
    const log = srv.log.slice(mark).map((r) => ({ t: r.t - t0, url: r.url, bytes: r.bytes, dest: r.dest }));
    const sw = log.filter((r) => r.dest === 'empty' || r.dest === 'serviceworker');
    const bucket = (a, b) => { const x = log.filter((r) => r.t >= a && r.t < b); return { requests: x.length, MB: Math.round(x.reduce((s, r) => s + r.bytes, 0) / 1048576 * 10) / 10 }; };
    const row = { suite: 'sw', vp, cpu, usable, first30s: bucket(0, 30000), untilUsable: bucket(0, usable), by5s: [0, 5, 10, 15, 20, 25].map((s) => Object.assign({ from: s }, bucket(s * 1000, s * 1000 + 5000))), workerRegisteredAt: (log.find((r) => r.url === '/sw.js') || {}).t, fetchRequests: sw.length, long: m.long };
    out.push(row); console.log('sw ' + vp + ' cpu' + cpu, JSON.stringify(row));
  } catch (e) { out.push({ suite: 'sw', vp, cpu, error: String(e && e.message || e).slice(0, 300) }); } finally { await ctx.close().catch(() => {}); }
}

/* ---------- compare two runs ---------- */
function compare(a, b) {
  const A = JSON.parse(fs.readFileSync(a, 'utf8')), Bq = JSON.parse(fs.readFileSync(b, 'utf8'));
  const pct = (x, y) => (x ? (y - x) / x * 100 : 0).toFixed(0).padStart(5) + '%';
  console.log('LOAD'.padEnd(40), 'usable before -> after'.padEnd(26), 'tbt before -> after');
  A.results.filter((r) => r.suite === 'load' && !r.error).forEach((r) => {
    const o = Bq.results.find((x) => x.suite === 'load' && tag(x) === tag(r) && !x.error); if (!o) return;
    console.log(tag(r).padEnd(40), (r.usable + ' -> ' + o.usable + ' ' + pct(r.usable, o.usable)).padEnd(26), r.long.tbt + ' -> ' + o.long.tbt);
  });
  A.results.filter((r) => r.steps).forEach((r) => {
    const o = Bq.results.find((x) => x.suite === r.suite && x.vp === r.vp && x.cpu === r.cpu); if (!o) return;
    console.log('\n' + r.suite + ' ' + r.vp + ' cpu' + r.cpu + ' (latency ms | frame p95 ms | dropped | longest task ms)');
    r.steps.forEach((s) => { const t = (o.steps || []).find((x) => x.step === s.step); if (!t || s.error || t.error) return; console.log('  ' + s.step.padEnd(40), String(s.latency == null ? '-' : s.latency + ' -> ' + t.latency).padEnd(18), (s.frames.p95 + ' -> ' + t.frames.p95).padEnd(18), (s.frames.dropped + ' -> ' + t.frames.dropped).padEnd(12), s.long.max + ' -> ' + t.long.max); });
  });
}

(async function main() {
  if (flag('compare')) { const i = argv.indexOf('--compare'); compare(argv[i + 1], argv[i + 2]); return; }
  try { chromium = require('playwright').chromium; } catch (e) { chromium = require(path.join(ROOT, 'node_modules', 'playwright')).chromium; }
  fs.mkdirSync(OUT, { recursive: true });
  const want = suites.length ? suites : ['load', 'design', 'pdf'];
  let srv = null, base = opt('base', '');
  if (!base || base === true) { srv = await startServer(); base = srv.base; }
  BR.base = base;
  const browser = await getBrowser();
  const results = [];
  const save = () => fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify({ label: LABEL, at: new Date().toISOString(), machine: { cpu: os.cpus()[0].model, cores: os.cpus().length, memGB: Math.round(os.totalmem() / 1073741824) }, chromium: browser.version(), server: srv ? 'built-in, gzip' : base, cpus: CPUS, nets: NETS, results }, null, 1));
  const t0 = Date.now();
  try {
    if (want.indexOf('load') >= 0) { await suiteLoad(browser, base, results); save(); }
    if (want.indexOf('design') >= 0) for (const vp of VPS) for (const cpu of CPUS) { await suiteDesign(browser, base, results, vp, cpu); save(); }
    if (want.indexOf('pdf') >= 0) for (const vp of VPS) for (const cpu of CPUS) { await suitePdf(browser, base, results, vp, cpu); save(); }
    if (want.indexOf('memory') >= 0) for (const vp of VPS) { await suiteMemory(browser, base, results, vp); save(); }
    if (want.indexOf('sw') >= 0) for (const vp of VPS) { await suiteSw(browser, srv, results, vp, CPUS[0]); save(); }
  } finally {
    save();
    if (BR.b) await BR.b.close().catch(() => {});
    if (srv) srv.server.close();
  }
  console.log('\nWrote ' + path.join(OUT, 'summary.json') + ' in ' + Math.round((Date.now() - t0) / 1000) + ' s');
})().catch((e) => { console.error(e); process.exit(1); });
