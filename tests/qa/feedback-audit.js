'use strict';
/* Feedback audit (docs/FEEDBACK.md): presses every button it can find and reports the ones that look dead.

   For each surface (studio start, every studio panel, apps, makers, labs, the PDF Studio and its panels, tool pages, home,
   recipes, gallery, gradient maker) at 390x844 with touch and at 1440x900, with the CPU slowed 6x and a slow 3G link
   (set once the surface is ready, so the audit is about presses and not about page loads), it:
     1. holds the pointer down on the control for 70 ms and reads whether the control looks pressed,
     2. releases, and looks at the 150 ms after the click: did anything visible change, or did the control say it is busy,
     3. waits for any busy state to end.
   It flags: no press look ("press"), nothing within 150 ms ("dead"), a busy state that the watchdog had to end or that
   outlived the wait ("stuck"). Flagged controls are pressed once more with a screenshot before and 150 ms after, to catch
   changes that are pixels only (a canvas); those that still show nothing stay flagged and their pictures are kept.

   node tests/qa/feedback-audit.js [--base http://127.0.0.1:8925] [--vp phone|desktop] [--cpu 6] [--net slow3g|none]
        [--only regex] [--cap 3] [--tools 30] [--shard i/n] [--out file.json] [--shots dir] [--lean] [--off]   (--off: without le-feedback, the "before")
   Not part of tests/run.js; tests/feedback.test.js is the fast version. */
const fs = require('fs');
const path = require('path');
const h = require('../lib/harness');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] && !/^--/.test(process.argv[i + 1]) ? process.argv[i + 1] : true); };
let VP = arg('vp', 'phone');
let CPU = +arg('cpu', 6);
let NET = arg('net', 'slow3g');
let CAP = +arg('cap', 3);
let ONLY = arg('only', '') ? new RegExp(arg('only', '')) : null;
const SHARD = String(arg('shard', '0/1')).split('/').map(Number);
const OFF = !!arg('off', false);
let OUT = arg('out', path.join(ROOT, '..', 'feedbackshots', 'audit-' + VP + (OFF ? '-off' : '') + '.json'));
let SHOTS = arg('shots', path.join(ROOT, '..', 'feedbackshots', 'audit-' + VP + (OFF ? '-off' : '')));
const TOOLS = +arg('tools', 30);
let PER = +arg('per', 60);   /* at most this many controls per surface */

const TAP = 'button,a[href],summary,[role="button"],[role="tab"],[role="menuitem"],[role="menuitemradio"],[role="option"],[role="switch"],[data-cmd],[data-act],[data-fb],input[type="button"],input[type="submit"],label';

/* ---------- In the page ---------- */
function instrument() {
  window.print = function () {};
  try { if (!localStorage.getItem('le-makers-mode')) localStorage.setItem('le-makers-mode', '{"*":"full"}'); if (!localStorage.getItem('le-photo-setup')) localStorage.setItem('le-photo-setup', '"seen"'); } catch (e) {}
  window.LE_LOAD_NO_WARM = true;
  var PROPS = ['scale', 'transform', 'opacity', 'backgroundColor', 'boxShadow', 'filter', 'color', 'borderTopColor', 'translate', 'outlineColor'];
  var rec = null;
  function look(el) {
    var out = [], list = [el].concat([].slice.call(el.querySelectorAll('*'), 0, 6));
    list.forEach(function (n) { var cs = getComputedStyle(n); out.push(PROPS.map(function (p) { return cs[p]; }).join('|')); });
    return out.join('#');
  }
  function fbNode(n) { return n && n.nodeType === 1 && n.closest && n.closest('.le-fb, .le-fb-note'); }
  var mo = new MutationObserver(function (list) {
    if (!rec) return;
    var t = performance.now();
    for (var i = 0; i < list.length; i++) {
      var r = list[i], n = r.target.nodeType === 1 ? r.target : r.target.parentElement;
      if (r.type === 'childList') {
        for (var j = 0; j < r.addedNodes.length; j++) {
          var a = r.addedNodes[j];
          if (a.nodeType === 1 && a.classList && a.classList.contains('le-fb')) rec.ov.push({ t: t, d: parseFloat(a.style.getPropertyValue('--d')) || 0, cls: a.className, n: a });
        }
        for (j = 0; j < r.removedNodes.length; j++) {
          var b = r.removedNodes[j];
          rec.ov.forEach(function (o) { if (o.n === b) o.gone = t; });
        }
      }
      if (!n || fbNode(n)) continue;
      if (r.type === 'attributes' && (r.attributeName === 'aria-busy' || r.attributeName === 'data-le-fb')) { if (n.getAttribute('aria-busy') === 'true' && !rec.busyAt) rec.busyAt = t; continue; }
      if (n === document.documentElement || n === document.body && r.type === 'attributes') continue;
      if (n.closest('head')) continue;
      if (r.type === 'childList' && !r.removedNodes.length && [].every.call(r.addedNodes, function (x) { return fbNode(x) || (x.nodeType === 1 && /^(SCRIPT|LINK|STYLE)$/.test(x.tagName)); })) continue;
      if (rec.muts.length < 40) rec.muts.push({ t: t, n: n });
    }
  });
  function start() { mo.observe(document, { subtree: true, childList: true, attributes: true, characterData: true }); }
  if (document.documentElement) start(); else document.addEventListener('readystatechange', start, { once: true });
  window.addEventListener('pointerdown', function () { if (rec && !rec.td) { rec.td = performance.now(); var r0 = rec, rd = function () { if (rec === r0 && !rec.tc && (rec.b == null || rec.b === rec.a)) { rec.frame = 1; rec.b = look(rec.el); rec.active = rec.el.matches(':active'); } }; requestAnimationFrame(rd); setTimeout(rd, 45); /* a 60 ms ease has not moved in its first frame */ } }, true);
  window.addEventListener('click', function () { if (rec && !rec.tc) rec.tc = performance.now(); }, true);
  window.addEventListener('pagehide', function () { if (rec) rec.left = performance.now(); }, true);
  window.__fa = {
    before: function (el) { rec = { el: el, a: look(el), muts: [], ov: [], t0: performance.now(), focus: document.activeElement }; },
    during: function () { if (rec) { rec.b = look(rec.el); rec.active = rec.el.matches(':active'); } },
    after: function () {
      if (!rec) return null;
      var r = rec, vw = innerWidth, vh = innerHeight, first = null;
      r.muts.forEach(function (m) {
        if (first != null) return;
        var n = m.n;
        if (!n.isConnected) { first = m.t; return; }   /* something was taken away */
        var q = n.getBoundingClientRect();
        if (q.width > 0 && q.height > 0 && q.bottom > 0 && q.right > 0 && q.top < vh && q.left < vw && getComputedStyle(n).visibility !== 'hidden') first = m.t;
      });
      var ov = r.ov.map(function (o) { return { at: o.t + o.d, gone: o.gone || null, cls: o.cls }; });
      var shown = null;
      /* (a hold longer than 120 ms pauses the fade until the release) */
      ov.forEach(function (o) { var at = r.tc && r.td && r.tc - r.td > 120 ? Math.max(o.at, r.tc + 30) : o.at; if (!/is-new/.test(o.cls) && (o.gone == null || o.gone > at) && (shown == null || at < shown)) shown = at; });
      return { land: window.LE && LE.fb ? LE.fb.stats.land : 0, eaten: window.LE && LE.fb ? LE.fb.stats.eaten : 0, td: r.td || null, tc: r.tc || null, frame: !!r.frame, press: r.b != null && r.a !== r.b, active: !!r.active, first: first, shown: shown, busyAt: r.busyAt || null,
        focus: document.activeElement !== r.focus, now: performance.now(), dog: window.LE && LE.fb ? LE.fb.stats.dog : 0 };
    },
    idle: function () { return !(window.LE && LE.fb && LE.fb.pending().length) && !document.querySelector('.le-fb:not(.is-out):not(.is-ok):not(.is-new):not(.is-bad)'); },
    stop: function () { rec = null; },
    /* Every control on screen, with a key that survives a redraw: what it is, and which one of its kind. */
    list: function (sel, rootSel, cap, per) {
      var roots = rootSel ? [].slice.call(document.querySelectorAll(rootSel)) : [document.body], seen = {}, out = [];
      roots.forEach(function (root) {
        [].forEach.call(root.querySelectorAll(sel), function (el) {
          if (el.disabled || el.getAttribute('aria-disabled') === 'true' || el.closest('[data-fb="off"], .le-fb-note')) return;
          if (/^(skip|sr-only|visually-hidden)/.test(el.className)) return;
          if (el.tagName === 'LABEL' && !(el.control && /file|checkbox|radio/.test(el.control.type))) return;
          var r = el.getBoundingClientRect();
          if (r.width < 6 || r.height < 6 || r.right + scrollX <= 0 || r.bottom + scrollY <= 0) return;
          var cs = getComputedStyle(el);
          if (cs.visibility === 'hidden' || cs.pointerEvents === 'none') return;
          if (el.parentElement && el.parentElement.closest(sel) && el.parentElement.closest(sel).tagName !== 'LABEL' && !el.matches('button,a[href]')) return;
          var cmd = (el.getAttribute('data-cmd') || el.getAttribute('data-act') || el.getAttribute('data-s') || '').split(':')[0];
          var sig = el.tagName.toLowerCase() + '.' + [].slice.call(el.classList, 0, 2).join('.') + (cmd ? '[' + cmd + ']' : '') + (el.getAttribute('role') ? '@' + el.getAttribute('role') : '');
          var k = seen[sig] = (seen[sig] || 0) + 1;
          if (k > cap) return;
          el.setAttribute('data-fa-key', sig + '#' + k);
          out.push({ key: sig + '#' + k, text: (el.getAttribute('aria-label') || el.textContent || el.value || '').trim().replace(/\s+/g, ' ').slice(0, 40), href: el.getAttribute('href') || '' });
        });
      });
      return out.slice(0, per);
    },
    mark: function (sel, rootSel, cap) { this.list(sel, rootSel, cap, 1e9); }
  };
}

/* ---------- Surfaces ---------- */
const studioReady = (page) => page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LEStudio.S, null, { timeout: 60000 });
async function blankDesign(page) {
  await studioReady(page);
  await page.evaluate(() => { const c = window.LEStudio; if (c.useSample) c.useSample(); });
  await page.waitForFunction(() => window.LEStudio.scene.layers().length > 0, null, { timeout: 30000 });
  await page.waitForTimeout(400);
  await page.evaluate(() => { const c = window.LEStudio; if (c.S.panel && c.closePanel) c.closePanel(); });
}
const PANELS = ['design', 'elements', 'text', 'uploads', 'photos', 'draw', 'ai', 'adjust', 'filters', 'effects', 'edit', 'apps', 'background', 'layers', 'fonts', 'recipes', 'projects', 'history', 'export', 'settings', 'animate', 'pages', 'position', 'brand', 'fields', 'trace', 'collage', 'chart'];
const TOOLS_Q = ['shape-studio', 'word-art', 'mockup', 'collage', 'batch', 'chart', 'trace', 'pen', 'object-remover', 'photo-enhancer'];
const PDF_PANELS = ['pages', 'edit', 'sign', 'forms', 'tools', 'convert', 'export', 'security', 'office', 'bulk', 'docs', 'scan', 'edittext'];
function toolPages() {
  const must = ['image-compressor', 'image-resizer', 'image-converter', 'merge-pdf', 'split-pdf', 'compress-pdf', 'qr-code-generator', 'background-remover', 'password-generator', 'json-formatter', 'word-counter', 'color-picker', 'jpg-to-pdf', 'pdf-to-jpg', 'watermark-image', 'image-cropper', 'favicon-generator', 'passport-size-photo-maker', 'unit-converter', 'text-diff', 'upscale-image', 'rotate-pdf', 'invoice-maker', 'bingo-card-maker', 'resume-builder', 'convert-pdf', 'convert-to-pdf', 'photo-privacy', 'storage-manager', 'font-library'];
  const all = fs.readdirSync(ROOT).filter((d) => { try { return /tl-app|dropzone|tl-drop/.test(fs.readFileSync(path.join(ROOT, d, 'index.html'), 'utf8')); } catch (e) { return false; } });
  const rest = all.filter((d) => must.indexOf(d) < 0);
  const step = Math.max(1, Math.floor(rest.length / Math.max(1, TOOLS - must.length)));
  return must.filter((d) => fs.existsSync(path.join(ROOT, d, 'index.html'))).concat(rest.filter((_, i) => i % step === 0)).slice(0, TOOLS);
}
function surfaces() {
  const S = [];
  S.push({ name: 'home', url: '/' });
  S.push({ name: 'tools-dir', url: '/tools/' });
  S.push({ name: 'recipes', url: '/recipes/' });
  S.push({ name: 'gallery', url: '/gallery/' });
  S.push({ name: 'gradient-maker', url: '/gradient-maker/' });
  S.push({ name: 'help', url: '/help/' });
  S.push({ name: 'ai-agents', url: '/ai-agents/' });
  S.push({ name: 'studio-start', url: '/studio/', prep: studioReady });
  S.push({ name: 'studio-agent', url: '/studio/?agent', prep: studioReady });
  S.push({ name: 'studio-shell', url: '/studio/', prep: blankDesign, root: '#sx-head, #sx-tool, #sx-foot, #sx-rail, .sx-tabs, #sx-chips' });
  S.push({ name: 'studio-text-selected', url: '/studio/', prep: async (p) => { await blankDesign(p); await p.evaluate(() => { const c = window.LEStudio, t = c.scene.layers().filter((l) => l.type === 'text')[0] || c.scene.add({ type: 'text', text: 'Hello', x: 100, y: 100, size: 64 }); c.scene.select([t.id]); }); await p.waitForTimeout(500); }, reset: (p) => p.evaluate(() => { const c = window.LEStudio, t = c.scene.layers().filter((l) => l.type === 'text')[0]; if (t) c.scene.select([t.id]); }), root: '#sx-tool, .sx-mini, .sx-pop' });
  S.push({ name: 'studio-photo-selected', url: '/studio/', prep: async (p) => { await blankDesign(p); await p.evaluate(() => { const c = window.LEStudio, t = c.scene.layers().filter((l) => l.type === 'image')[0]; if (t) c.scene.select([t.id]); }); await p.waitForTimeout(500); }, reset: (p) => p.evaluate(() => { const c = window.LEStudio, t = c.scene.layers().filter((l) => l.type === 'image')[0]; if (t) c.scene.select([t.id]); }), root: '#sx-tool, .sx-mini, .sx-pop' });
  PANELS.forEach((id) => S.push({
    name: 'studio-panel-' + id, url: '/studio/', prep: async (p) => { await blankDesign(p); await h.openPanel(p, id); },
    reset: (p) => p.evaluate((i) => { const c = window.LEStudio; if (c.S.panel !== i) c.openPanel(i, {}); }, id).then(() => p.waitForTimeout(150)), root: '#sx-panel, .sx-pop, dialog[open]'
  }));
  TOOLS_Q.forEach((id) => S.push({ name: 'studio-tool-' + id, url: '/studio/?tool=' + id, prep: async (p) => { await studioReady(p); await p.waitForTimeout(2500); }, root: 'dialog[open], .sl-lab, .lab, #sx-panel, .sx-pop, .bw, .bn' }));
  let makers = [];
  try { makers = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/makers-index.json'), 'utf8')).map((m) => m.id); } catch (e) {}
  makers.filter((_, i) => arg('lean', false) ? i % 8 === 0 : true).forEach((id) => S.push({ name: 'studio-maker-' + id, url: '/studio/?make=' + id, prep: async (p) => { await studioReady(p); await p.waitForTimeout(2500); }, root: '#sx-panel, dialog[open], .mk, .sx-pop' }));
  S.push({ name: 'pdf-start', url: '/pdf-studio/', prep: (p) => p.waitForFunction(() => window.PS || window.LEPdfStudio, null, { timeout: 60000 }).catch(() => {}) });
  const pdfOpen = async (p) => {
    await p.waitForFunction(() => window.PS && window.LE && window.LE.pdf && window.PS.addFiles, null, { timeout: 60000 });
    const b64 = fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'pdf-bulk', 'form-template.pdf')).toString('base64');
    await p.evaluate(async (b) => { const bin = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)); await PS.addFiles([new File([bin], 'Form.pdf', { type: 'application/pdf' })]); }, b64);
    await p.waitForSelector('.ps-page canvas, .ps-pages canvas, canvas', { timeout: 60000 }).catch(() => {});
    await p.waitForTimeout(1500);
  };
  S.push({ name: 'pdf-shell', url: '/pdf-studio/', prep: pdfOpen });
  PDF_PANELS.forEach((id) => S.push({ name: 'pdf-panel-' + id, url: '/pdf-studio/?panel=' + id, prep: pdfOpen, root: '.ps-panel, #ps-panel, .ps-side, dialog[open]' }));
  toolPages().forEach((d) => {
    S.push({ name: 'tool-' + d, url: '/' + d + '/' });
    S.push({ name: 'tool-' + d + '-file', url: '/' + d + '/', root: 'main', prep: async (p) => {
      const inp = await p.$('main input[type=file]');
      if (!inp) return 'skip';
      const acc = (await inp.getAttribute('accept')) || '';
      await inp.setInputFiles(/pdf/.test(acc) && !/image/.test(acc) ? h.FIXTURE('sample.pdf') : h.PHOTO(0)).catch(() => {});
      await p.waitForTimeout(2500);
    } });
  });
  /* --lean: a third of the surfaces, for a before and after in one sitting */
  if (arg('lean', false)) {
    const keep = /^(home|tools-dir|recipes|gallery|gradient-maker|studio-start|studio-shell|studio-text-selected|studio-photo-selected|studio-panel-(design|elements|text|uploads|photos|adjust|filters|effects|apps|background|export|layers)|studio-tool-(shape-studio|word-art|collage|batch)|pdf-start|pdf-shell|pdf-panel-(pages|edit|sign|tools|convert|export)|tool-(image-compressor|merge-pdf|qr-code-generator|password-generator|image-resizer|jpg-to-pdf)(-file)?)$/;
    return S.filter((s, i) => keep.test(s.name) || /^studio-maker-/.test(s.name) && i % 3 === 0);
  }
  return S;
}

/* ---------- The run ---------- */
async function throttle(cdp, on) {
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: on ? CPU : 1 }).catch(() => {});
  if (NET !== 'none') {
    const slow = NET === 'fast3g' ? { latency: 150, down: 1.6e6 / 8, up: 750e3 / 8 } : { latency: 400, down: 400e3 / 8, up: 400e3 / 8 };
    await cdp.send('Network.emulateNetworkConditions', on ? { offline: false, latency: slow.latency, downloadThroughput: slow.down, uploadThroughput: slow.up } : { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }).catch(() => {});
  }
}
async function diffShots(helper, a, b, box) {
  return helper.evaluate(async ([a, b, box]) => {
    const load = (s) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = 'data:image/png;base64,' + s; });
    const [ia, ib] = await Promise.all([load(a), load(b)]);
    const c = document.createElement('canvas'); c.width = ia.width; c.height = ia.height;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(ia, 0, 0); const da = x.getImageData(0, 0, c.width, c.height).data;
    x.drawImage(ib, 0, 0); const db = x.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let yy = 0; yy < c.height; yy++) for (let xx = 0; xx < c.width; xx++) {
      if (box && xx >= box.x - 4 && xx <= box.x + box.width + 4 && yy >= box.y - 4 && yy <= box.y + box.height + 4) continue;
      const i = (yy * c.width + xx) * 4;
      if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > 24) n++;
    }
    return n;
  }, [a, b, box]);
}

/* run({ base, browser, vp, cpu, net, only, per, cap, quiet }) -> { tested, flagged: [{ surface, key, text, flag }] }; the test calls it. */
async function run(o) {
  o = o || {};
  if (o.vp) VP = o.vp;
  if (o.cpu) CPU = o.cpu;
  if (o.net) NET = o.net;
  if (o.only) ONLY = o.only;
  if (o.per) PER = o.per;
  if (o.cap) CAP = o.cap;
  if (o.out) OUT = o.out;
  if (o.shots) SHOTS = o.shots;
  const say = (t) => { if (!o.quiet) process.stdout.write(t); };
  let base = o.base || arg('base', ''), server = null;
  if (!base) { const s = await h.serve(); base = s.base; server = s.server; }
  fs.mkdirSync(SHOTS, { recursive: true });
  /* --browser webkit: the same presses in WebKit. It has no CPU or network throttle and no held touch, so the press is a
     held mouse button at the same point and the page runs at full speed. */
  const WK = (o.browserName || arg('browser', 'chromium')) === 'webkit';
  const browser = o.browser || await (WK ? require('playwright').webkit : chromium).launch();
  const vp = h.VIEWPORTS[VP];
  const helper = await (await browser.newContext()).newPage();
  const list = surfaces().filter((s) => !ONLY || ONLY.test(s.name)).filter((_, i) => i % SHARD[1] === SHARD[0]);
  const results = [];
  const t00 = Date.now();
  for (const S of list) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.isMobile, hasTouch: vp.hasTouch, deviceScaleFactor: 1, serviceWorkers: 'block', colorScheme: 'light' });
    await ctx.addInitScript(instrument);
    if (OFF) await ctx.route(/le-feedback\.(js|css)/, (r) => r.abort());
    let page = await ctx.newPage();
    /* A press that would leave the page: the request is refused, so the old page stays and can be measured. */
    let guard = false, navs = 0, flying = 0, lastNet = 0;
    page.on('request', () => { flying++; lastNet = Date.now(); });
    const landed = () => { flying = Math.max(0, flying - 1); lastNet = Date.now(); };
    page.on('requestfinished', landed);
    page.on('requestfailed', landed);
    await ctx.route('**/*', (r) => { const q = r.request(); let main = false; try { main = q.isNavigationRequest() && q.frame() === page.mainFrame(); } catch (e) { return r.abort('aborted'); } if (guard && main) { navs++; return r.abort('aborted'); } return r.fallback(); });
    ctx.on('page', (p) => { if (p !== page) p.close().catch(() => {}); });
    page.on('dialog', (d) => d.dismiss().catch(() => {}));
    page.on('filechooser', () => {});
    page.setDefaultTimeout(15000);
    const cdp = !WK ? await ctx.newCDPSession(page) : { send: async (m, a) => {
      if (m === 'Page.captureScreenshot') return { data: (await page.screenshot()).toString('base64') };
      if (m === 'Input.dispatchTouchEvent') { if (a.type === 'touchStart') { await page.mouse.move(a.touchPoints[0].x, a.touchPoints[0].y); await page.mouse.down(); } else if (a.type === 'touchEnd') await page.mouse.up(); }
      return {};
    } };
    const sres = { surface: S.name, url: S.url, items: [], skipped: '' };
    results.push(sres);
    const load = async () => {
      guard = false;
      await throttle(cdp, false);
      await page.goto(base + S.url, { waitUntil: 'load', timeout: 60000 });
      await page.waitForTimeout(600);
      const r = S.prep ? await S.prep(page) : null;
      await page.waitForLoadState('networkidle', { timeout: 12000 }).catch(() => {});
      await page.waitForTimeout(300);
      await throttle(cdp, true);
      guard = true;
      return r;
    };
    const samePage = () => { try { const u = new URL(page.url()); return (u.pathname + u.search) === S.url || u.pathname === S.url.split('?')[0]; } catch (e) { return false; } };
    try {
      if ((await load()) === 'skip') { sres.skipped = 'no file input'; await ctx.close(); continue; }
      const keys = await page.evaluate(([sel, root, cap, per]) => window.__fa.list(sel, root, cap, per), [TAP, S.root || '', CAP, PER]);
      say(S.name + ' (' + keys.length + ') ');
      const dbg = (t) => { if (process.env.FA_DEBUG) console.log('   ', Date.now() % 100000, t); };
      const pressOne = async (k, shots) => {
        dbg('start ' + k.key);
        if (!samePage() || !(await page.evaluate(() => !!window.__fa).catch(() => false))) await load();
        else if (S.reset) await S.reset(page).catch(() => {});
        let el = null;
        for (let tries = 0; tries < 12 && !el; tries++) {   /* a panel opened again may still be drawing */
          if (tries) await page.waitForTimeout(400);
          await page.evaluate(([sel, root, cap]) => window.__fa.mark(sel, root, cap), [TAP, S.root || '', CAP]);
          el = await page.$('[data-fa-key="' + k.key.replace(/"/g, '\\"') + '"]');
        }
        dbg('found');
        if (!el) return { key: k.key, text: k.text, gone: true };
        await el.scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {});
        const box = await el.boundingBox();
        if (!box || box.width < 4) return { key: k.key, text: k.text, gone: true };
        const x = box.x + Math.min(box.width / 2, 300), y = box.y + Math.min(box.height / 2, 200);
        const hit = await page.evaluate(([x, y, key]) => { const t = document.elementFromPoint(x, y), el = document.querySelector('[data-fa-key="' + key + '"]'); return !!(t && el && (el.contains(t) || t.contains(el) && t.tagName === 'LABEL')); }, [x, y, k.key.replace(/"/g, '\\"')]);
        if (!hit) return { key: k.key, text: k.text, covered: true };
        let a = null, b = null;
        if (!vp.hasTouch) { await page.mouse.move(x, y); await page.waitForTimeout(60); }
        if (shots) a = (await cdp.send('Page.captureScreenshot', { format: 'png' })).data;
        await el.evaluate((n) => window.__fa.before(n));
        const nav0 = navs;
        dbg('before');
        if (vp.hasTouch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); else await page.mouse.down();
        await page.waitForTimeout(70);
        if (vp.hasTouch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.mouse.up();
        const tUp = Date.now();
        dbg('up');
        await page.waitForTimeout(160);
        if (shots) b = (await cdp.send('Page.captureScreenshot', { format: 'png' }).catch(() => ({ data: null }))).data;
        let r = await page.evaluate(() => window.__fa.after()).catch(() => null);
        dbg('after');
        const item = { key: k.key, text: k.text };
        if (navs > nav0) item.nav = true;
        if (!r) { item.left = true; item.ms = Date.now() - tUp; }
        else {
          const ref = r.tc || r.td || 0;
          item.press = r.press; item.land = r.land; item.eaten = r.eaten;
          item.frame = r.frame;
          item.change = r.first != null ? Math.round(r.first - ref) : null;
          item.busy = r.shown != null ? Math.round(r.shown - ref) : null;
          item.clicked = r.tc != null;
          /* settle */
          const t1 = Date.now(), lim = navs > nav0 ? 400 : NET === 'none' ? 15000 : 45000;
          let idle = false;
          /* on the slow link a download still in flight is work, not a stuck wait: only quiet time counts */
          while (Date.now() - Math.max(t1, navs > nav0 ? 0 : lastNet) < lim && Date.now() - t1 < 240000) {
            idle = await page.evaluate(() => window.__fa.idle()).catch(() => true);
            if (idle) break;
            await page.waitForTimeout(250);
          }
          item.settle = Date.now() - t1;
          const dog = await page.evaluate(() => (window.LE && LE.fb ? LE.fb.stats.dog : 0)).catch(() => 0);
          if (!idle || dog > r.dog) item.stuck = true;
        }
        if (shots && a && b) { item.pixels = await diffShots(helper, a, b, box).catch(() => -1); item.shotB = b; }
        if (navs > nav0) { item.nav = true; item.stuck = false; }
        await page.evaluate(() => { if (window.__fa) window.__fa.stop(); if (window.LE && LE.fb) LE.fb.clear(); }).catch(() => {});
        dbg('settled');
        await page.keyboard.press('Escape').catch(() => {});
        await page.keyboard.press('Escape').catch(() => {});
        dbg('escaped');
        return item;
      };
      const judge = (it) => {
        if (it.gone || it.covered || it.error) return '';
        const f = [];
        if (!it.left) {
          if (!it.press && it.frame) f.push('press');
          if (it.clicked && !(it.change != null && it.change <= 150) && !(it.busy != null && it.busy <= 160)) f.push('dead');
          if (it.stuck) f.push('stuck');
        }
        return f.join(',');
      };
      for (const k of keys) {
        let it;
        const t9 = Date.now();
        const timed = (shots) => Promise.race([pressOne(k, shots), new Promise((_, rej) => setTimeout(() => rej(new Error('took over 45 s')), 45000))]);
        try { it = await timed(false); } catch (e) { it = { key: k.key, text: k.text, error: String(e.message || e).slice(0, 120) }; await load().catch(() => {}); }
        it.ms = Date.now() - t9;
        it.flag = judge(it);
        if (/dead/.test(it.flag)) {
          /* once more with pictures: a change that is pixels only counts */
          let v;
          try { v = await timed(true); } catch (e) { v = null; }
          if (v && !v.gone && !v.covered) {
            it.pixels = v.pixels;
            if (v.left || (v.change != null && v.change <= 150) || (v.busy != null && v.busy <= 160) || v.pixels > 60) { it.flag = it.flag.replace(/,?dead/, '').replace(/^,/, ''); it.second = true; }
            else if (v.shotB) fs.writeFileSync(path.join(SHOTS, (S.name + '--' + k.key).replace(/[^\w.-]+/g, '_').slice(0, 120) + '.png'), Buffer.from(v.shotB, 'base64'));
          }
        }
        sres.items.push(it);
        say(it.error ? 'E' : it.flag ? (/dead/.test(it.flag) ? 'D' : /stuck/.test(it.flag) ? 'S' : 'p') : '.');
      }
      say('\n');
    } catch (e) {
      sres.error = String(e.message || e).slice(0, 200);
      say(' ERROR ' + sres.error + '\n');
    }
    await ctx.close().catch(() => {});
    if (!o.quiet) fs.writeFileSync(OUT.replace(/\.json$/, SHARD[1] > 1 ? '.' + SHARD[0] + '.json' : '.json'), JSON.stringify({ vp: VP, cpu: CPU, net: NET, off: OFF, results }, null, 1));
  }
  const all = [].concat(...results.map((r) => r.items.map((i) => Object.assign({ surface: r.surface }, i))));
  const tested = all.filter((i) => !i.gone && !i.covered && !i.error);
  const n = (re) => tested.filter((i) => re.test(i.flag || '')).length;
  const flagged = tested.filter((i) => /dead|stuck/.test(i.flag));
  await helper.context().close();
  if (!o.browser) await browser.close();
  if (server) server.close();
  if (o.quiet) return { tested: tested.length, flagged, results };
  console.log('\n' + VP + (OFF ? ' (feedback off)' : '') + ': ' + tested.length + ' controls pressed on ' + results.length + ' surfaces in ' + Math.round((Date.now() - t00) / 1000) + ' s');
  console.log('  no press look: ' + n(/press/) + '   nothing within 150 ms: ' + n(/dead/) + '   busy that never ended: ' + n(/stuck/));
  tested.filter((i) => /dead|stuck/.test(i.flag)).slice(0, 80).forEach((i) => console.log('  ' + i.flag + '  ' + i.surface + '  ' + i.key + '  "' + i.text + '"  change ' + i.change + ' busy ' + i.busy));
  return { tested: tested.length, flagged, results };
}
module.exports = { run, surfaces };
if (require.main === module) run().catch((e) => { console.error(e); process.exit(1); });
