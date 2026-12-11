'use strict';
/* Loading strips (docs/FEEDBACK.md): what a person sees in the slow moments, as rows of frames.

   For each moment (opening the studio, opening a photo, a tapped template, an AI job, a download, a PDF page turn, ...)
   on a phone (390x844, touch) or a desktop (1440x900), with the CPU slowed 6x, a slow 3G link and a cold cache, it taps
   the real control and keeps every frame the browser drew for the next seconds (Chromium: the screencast, so a frame is a
   real change on screen; WebKit: a screenshot every 150 ms, no throttle there). It writes one picture per moment (frames
   at 0, 150, 300 ms ... after the tap) and a line of numbers: when the first frame after the tap came, how many frames
   came, and the longest stretch in which nothing on screen moved while the page still said it was working.

   node tests/qa/loading-strips.js [--base http://127.0.0.1:8936] [--vp phone|desktop] [--browser chromium|webkit]
        [--only regex] [--out dir] [--tag before|after] [--cpu 6] [--net slow3g|none] [--shard i/n]
   Not part of tests/run.js. */
const fs = require('fs');
const path = require('path');
const h = require('../lib/harness');

const ROOT = path.resolve(__dirname, '..', '..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] && !/^--/.test(process.argv[i + 1]) ? process.argv[i + 1] : true); };
const VP = arg('vp', 'phone'), WK = arg('browser', 'chromium') === 'webkit', CPU = +arg('cpu', 6), NET = arg('net', 'slow3g');
const ONLY = arg('only', '') ? new RegExp(arg('only', '')) : null, TAG = arg('tag', 'after');
const OUT = arg('out', path.join(ROOT, '..', 'loadshots', 'strips'));
const OLD = arg('old', '');   /* a folder with earlier copies of files (same paths): served instead, for the "before" */
const SHARD = String(arg('shard', '0/1')).split('/').map(Number);
const AT = [0, 150, 300, 450, 600, 900, 1200, 1800, 2400, 3200, 4000, 6000];

const studio = (p) => p.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LEStudio.S, null, { timeout: 90000 });
const sample = async (p) => {
  await studio(p);
  await p.evaluate(() => window.LEStudio.useSample());
  await p.waitForFunction(() => window.LEStudio.scene.layers().length > 0, null, { timeout: 30000 });
  await p.waitForTimeout(500);
  await p.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); });
  await p.waitForTimeout(300);
};
const pickPhoto = (p) => p.evaluate(() => { const c = window.LEStudio, t = c.scene.layers().filter((l) => l.type === 'image')[0]; if (t) c.scene.select([t.id]); });
const panel = (id, photo) => async (p) => { await sample(p); if (photo) await pickPhoto(p); await h.openPanel(p, id); await p.waitForTimeout(900); };
const pdf = async (p) => {
  await p.waitForFunction(() => window.PS && window.LE && window.LE.pdf && window.PS.addFiles, null, { timeout: 90000 });
  const b64 = fs.readFileSync(h.FIXTURE('sample.pdf')).toString('base64');
  await p.evaluate(async (b) => { const bin = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)); await window.PS.addFiles([new File([bin], 'Sample.pdf', { type: 'application/pdf' })]); }, b64);
  await p.waitForSelector('canvas', { timeout: 60000 }).catch(() => {});
  await p.waitForTimeout(1500);
};
/* A moment: { name, url, prep (unthrottled), tap: selector | { text, in } | fn(page, T) , file, ms, cold } */
function moments(big) {
  const M = [];
  const add = (name, url, prep, tap, o) => M.push(Object.assign({ name, url, prep, tap }, o || {}));
  add('studio-open', '/studio/', null, null, { cold: true, ms: 30000 });
  add('studio-open-design', '/studio/', null, null, { cold: true, ms: 30000, last: true });
  add('home-open', '/', null, null, { cold: true, ms: 16000 });
  add('home-to-tool', '/', null, 'main a[href*="image-compressor"], main a[href*="compress"]', { nav: true });
  add('home-to-studio', '/', null, 'a[href$="studio/"], a[href*="/studio/"]', { nav: true, ms: 9000 });
  add('open-photo-12mp', '/studio/', studio, '[data-s=open]', { file: big, ms: 9000 });
  add('add-photo-12mp', '/studio/', sample, (p) => p.evaluate(() => { window.LEStudio.pickFiles('add'); }), { file: big, ms: 9000 });
  add('ai-remove-background', '/studio/', panel('ai', true), { text: 'Remove background', in: '#sx-panel .ai-go' }, { ms: 12000 });
  add('ai-remove-background-download', '/studio/', async (p) => { await panel('ai', true)(p); await p.locator('#sx-panel .ai-go', { hasText: 'Remove background' }).first().click(); await p.waitForSelector('text=Not now', { timeout: 30000 }); await p.waitForTimeout(1200); }, { text: /^Download$/, in: '.sx-modal button, dialog[open] button, .sx-pop button' }, { ms: 14000 });
  add('ai-remove-objects', '/studio/', panel('ai', true), { text: 'Remove objects', in: '#sx-panel .ai-go' }, { ms: 9000 });
  add('ai-enhance', '/studio/', panel('ai', true), { text: 'Enhance', in: '#sx-panel .ai-go' }, { ms: 12000 });
  add('ai-upscale', '/studio/', panel('ai', true), { text: 'bigger and sharper', in: '#sx-panel .ai-go' }, { ms: 12000 });
  add('filter-tap', '/studio/', panel('filters', true), '#sx-panel .sx-filter:nth-of-type(4)');
  add('look-tap', '/studio/', panel('filters', true), '#sx-panel .lk-card:not(.is-ready)');
  add('adjust-auto', '/studio/', panel('adjust', true), { text: 'Auto', in: '#sx-panel .sx-quick-btn' });
  ['Templates', 'Elements', 'Text', 'Photos'].forEach((t) => add('panel-' + t.toLowerCase(), '/studio/', sample, { text: t, in: '#sx-tabs .sx-rail-btn, #sx-rail .sx-rail-btn' }));
  add('panel-ai', '/studio/', async (p) => { await sample(p); await pickPhoto(p); }, (p) => p.evaluate(() => { window.LEStudio.openPanel('ai', {}); }), {});
  add('panel-apps', '/studio/', sample, (p) => p.evaluate(() => { window.LEStudio.openPanel('apps', {}); }), {});
  add('panel-fonts', '/studio/', panel('text'), '#sx-panel .sx-fonts-row');
  add('download-button', '/studio/', sample, '#sx-head [data-cmd=export]');
  add('template-tap', '/studio/', panel('templates'), '#sx-panel .tpg-card', { ms: 9000 });
  add('template-use', '/studio/', async (p) => { await panel('templates')(p); await p.locator('#sx-panel .tpg-card').first().click(); await p.waitForSelector('text=Replace this page', { timeout: 20000 }); await p.waitForTimeout(1500); }, { text: 'Replace this page', in: 'button' }, { ms: 12000 });
  add('element-tap', '/studio/', panel('elements'), '#sx-panel .sx-tile.el-item');
  add('element-category', '/studio/', panel('elements'), '#sx-panel .el-tile');
  add('element-3d', '/studio/', panel('elements'), '#sx-panel .sx-el-3d', { ms: 9000 });
  add('text-heading', '/studio/', panel('text'), '#sx-panel .sx-ta-h');
  add('text-layout', '/studio/', panel('text'), '#sx-panel .tl-card');
  add('text-combo', '/studio/', panel('text'), '#sx-panel .sx-combo');
  add('font-tap', '/studio/', async (p) => { await sample(p); await p.evaluate(() => { const c = window.LEStudio, t = c.scene.layers().filter((l) => l.type === 'text')[0] || c.scene.add({ type: 'text', text: 'Hello', x: 100, y: 100, size: 64 }); c.scene.select([t.id]); }); await h.openPanel(p, 'fonts'); await p.waitForTimeout(900); }, '#sx-panel .sf-pick:nth-of-type(6), #sx-panel .sf-pick');
  add('stock-photo-tap', '/studio/', panel('uploads'), '#sx-panel .ph-cell:nth-of-type(3), #sx-panel .ph-cell');
  add('photo-topic', '/studio/', panel('uploads'), '#sx-panel .pk-chip');
  add('background-tile', '/studio/', panel('background'), '#sx-panel .pk-tile');
  add('effect-tap', '/studio/', panel('effects', true), '#sx-panel .sx-fx:nth-of-type(3), #sx-panel .sx-fx');
  ['Word art', 'Mockup', 'Shape', 'Pattern', 'Collage', 'Maps', 'QR'].forEach((t) => add('app-' + t.toLowerCase().replace(/\W+/g, ''), '/studio/', panel('apps'), { text: t, in: '#sx-panel .sxm-app' }, { ms: 9000 }));
  add('wordart-style', '/studio/?tool=word-art', async (p) => { await studio(p); await p.waitForTimeout(3500); }, 'dialog[open] button[class*="style"], dialog[open] [class*="tile"], dialog[open] [class*="card"], .sl-lab [class*="tile"], .sl-lab [class*="card"]');
  add('shape-style', '/studio/?tool=shape-studio', async (p) => { await studio(p); await p.waitForTimeout(3500); }, 'dialog[open] [class*="tile"], dialog[open] [class*="card"], .sl-lab [class*="tile"], .sl-lab [class*="card"]');
  add('mockup-style', '/studio/?tool=mockup', async (p) => { await studio(p); await p.waitForTimeout(3500); }, 'dialog[open] [class*="tile"], dialog[open] [class*="card"], .sl-lab [class*="tile"], .sl-lab [class*="card"]');
  add('maker-open', '/studio/', studio, (p) => p.evaluate(() => { location.href = '?make=quote'; }), { nav: true, ms: 9000 });
  add('maker-make', '/studio/?make=quote', async (p) => { await studio(p); await p.waitForTimeout(3000); }, { text: 'Make it', in: 'button' }, { ms: 9000 });
  add('export-png', '/studio/', panel('export'), '#sx-panel .btn-gold', { ms: 9000 });
  add('export-pdf', '/studio/', async (p) => { await panel('export')(p); const b = p.locator('#sx-panel button', { hasText: /^PDF$/ }).first(); if (await b.count()) { await b.click().catch(() => {}); await p.waitForTimeout(800); } }, '#sx-panel .btn-gold', { ms: 9000 });
  add('export-video', '/studio/', async (p) => { await panel('export')(p); const b = p.locator('#sx-panel button', { hasText: /^Video$/ }).first(); if (await b.count()) { await b.click().catch(() => {}); await p.waitForTimeout(1500); } }, '#sx-panel .btn-gold', { ms: 12000 });
  add('saved-design-open', '/studio/', async (p) => { await sample(p); await p.evaluate(() => window.LEStudio.saveNow && window.LEStudio.saveNow()); await p.waitForTimeout(800); await h.openPanel(p, 'projects'); await p.waitForTimeout(900); }, '#sx-panel .sx-proj-art', { ms: 9000 });
  add('your-designs', '/studio/', sample, '#sx-head [data-cmd=yourDesigns]');
  add('pdf-open', '/pdf-studio/', (p) => p.waitForFunction(() => window.PS && window.PS.addFiles, null, { timeout: 90000 }), { text: /Open|Choose|Add/, in: '#ps-empty button, #ps-empty label, .ps-empty button' }, { file: h.FIXTURE('sample.pdf'), ms: 9000 });
  add('pdf-panel', '/pdf-studio/', pdf, { text: 'Tools', in: '#ps-rail button, .ps-rail button, nav button' });
  add('pdf-page-turn', '/pdf-studio/', pdf, '#ps-thumb-list > *:nth-child(2), .ps-thumb:nth-child(2)');
  add('pdf-compress', '/pdf-studio/?panel=tools', pdf, { text: 'Compress', in: 'button' }, { ms: 9000 });
  add('pdf-save', '/pdf-studio/', pdf, { text: /Download|Save|Export/, in: 'header button, .ps-top button, .ps-bar button' }, { ms: 9000 });
  add('pdf-convert', '/pdf-studio/?panel=convert', pdf, { text: 'Word', in: '.ps-panel button, #ps-panel button, button' }, { ms: 9000 });
  add('merge-pdf-go', '/merge-pdf/', null, { text: /Merge|Combine|Download/, in: 'main button' }, { files: [h.FIXTURE('sample.pdf'), h.FIXTURE('sample.pdf')], pre: true, ms: 9000 });
  add('compress-image-drop', '/image-compressor/', null, { text: /Choose/, in: 'main button, main label' }, { file: big, ms: 9000 });
  add('pdf-to-jpg-drop', '/pdf-to-jpg/', null, { text: /Choose/, in: 'main button, main label' }, { file: h.FIXTURE('sample.pdf'), ms: 9000 });
  add('gallery-card', '/gallery/', null, 'main a[href*="studio"], main button, main a[href]', { nav: true });
  add('recipes-card', '/recipes/', null, 'main [class*="card"] button, main [class*="card"], main button');
  return M;
}

async function strip(helper, shots, label, w) {
  const scale = w > 600 ? 0.25 : 0.46;
  await helper.setContent('<body style="margin:0;background:#111;font:12px system-ui;color:#fff"><div style="padding:6px 8px;font-size:14px">' + label + '</div><div style="display:flex;gap:4px;padding:0 4px 4px">' +
    shots.map((s) => '<figure style="margin:0"><img src="data:image/jpeg;base64,' + s.data + '" style="display:block;width:' + Math.round(w * scale) + 'px;outline:' + (s.fresh ? '2px solid #3d9bff' : '1px solid #444') + '"><figcaption style="padding:2px 0;text-align:center">' + s.at + ' ms' + (s.fresh ? '' : ' =') + '</figcaption></figure>').join('') + '</div></body>');
  return (await helper.locator('body').screenshot({ type: 'jpeg', quality: 72 }));
}

async function main() {
  let base = arg('base', ''), server = null;
  if (!base) { const s = await h.serve(); base = s.base; server = s.server; }
  const pw = require('playwright');
  const browser = await (WK ? pw.webkit : pw.chromium).launch();
  const chrom = WK ? await pw.chromium.launch() : browser;
  const helper = await (await chrom.newContext({ viewport: { width: 2600, height: 600 } })).newPage();
  const big = await h.makeJpeg(chrom, base, 4000, 3000, 'qa-12mp.jpg');
  const vp = h.VIEWPORTS[VP];
  fs.mkdirSync(OUT, { recursive: true });
  const rows = [];
  const list = moments(big).filter((m) => !ONLY || ONLY.test(m.name)).filter((_, i) => i % SHARD[1] === SHARD[0]);
  for (const m of list) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: !WK && vp.isMobile, hasTouch: vp.hasTouch, deviceScaleFactor: 1, serviceWorkers: 'block', colorScheme: 'light' });
    await ctx.addInitScript(() => { try { if (!localStorage.getItem('le-makers-mode')) localStorage.setItem('le-makers-mode', '{"*":"full"}'); localStorage.setItem('le-photo-setup', '"seen"'); localStorage.setItem('le-welcome', '1'); } catch (e) {} window.LE_LOAD_NO_WARM = true; });
    if (m.last) await ctx.addInitScript(() => { try { localStorage.setItem('le-studio-last', 'x'); } catch (e) {} });
    if (OLD) await ctx.route(/\/(assets|studio|pdf-studio)\/[^?]*\.(js|css|html)(\?|$)|\/(studio|pdf-studio)\/(\?|$)/, (r) => { let f = new URL(r.request().url()).pathname; if (f.endsWith('/')) f += 'index.html'; f = path.join(OLD, f); return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fallback(); });
    const page = await ctx.newPage();
    page.on('dialog', (d) => d.dismiss().catch(() => {}));
    page.setDefaultTimeout(15000);
    const cdp = WK ? null : await ctx.newCDPSession(page);
    const slow = async (on) => {
      if (!cdp) return;
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: on ? CPU : 1 }).catch(() => {});
      if (NET !== 'none') await cdp.send('Network.emulateNetworkConditions', on ? { offline: false, latency: 400, downloadThroughput: 5e4 * (m.cold || m.nav ? 4 : 1), uploadThroughput: 5e4 }   /* page loads: the local server sends files uncompressed (about 4x), so the link is 4x */ : { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }).catch(() => {});
    };
    const frames = [];
    let rec = false, loop = null;
    const row = { name: m.name, vp: VP, browser: WK ? 'webkit' : 'chromium', tag: TAG };
    try {
      if (cdp) {
        cdp.on('Page.screencastFrame', (f) => { cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); if (rec) frames.push({ t: Date.now(), data: f.data }); });
      }
      const startRec = async () => {
        rec = true;
        if (cdp) await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 55, everyNthFrame: 1 });
        else loop = (async () => { while (rec) { const t = Date.now(); try { frames.push({ t, data: (await page.screenshot({ type: 'jpeg', quality: 55 })).toString('base64') }); } catch (e) { /* mid navigation */ } await new Promise((r) => setTimeout(r, Math.max(10, 150 - (Date.now() - t)))); } })();
      };
      let T = 0;
      if (m.cold) {
        await page.goto('about:blank');
        await slow(true);
        await startRec();
        T = Date.now();
        page.goto(base + m.url, { waitUntil: 'load', timeout: 120000 }).catch(() => {});
      } else {
        await page.goto(base + m.url, { waitUntil: 'load', timeout: 90000 });
        await page.waitForTimeout(700);
        if (m.prep) await m.prep(page);
        if (m.pre && m.files) { const inp = await page.$('main input[type=file]'); if (inp) { await inp.setInputFiles(m.files); await page.waitForTimeout(2500); } }
        await page.waitForLoadState('networkidle', { timeout: 12000 }).catch(() => {});
        let pt = null;
        if (typeof m.tap !== 'function') {
          const loc = typeof m.tap === 'string' ? page.locator(m.tap).filter({ visible: true }).first() : page.locator(m.tap.in).filter({ hasText: m.tap.text }).filter({ visible: true }).first();
          if (!(await loc.count())) { row.skip = 'no control'; rows.push(row); console.log(m.name + ': skip (no control)'); await ctx.close(); continue; }
          await loc.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {});
          await page.waitForTimeout(250);
          const b = await loc.boundingBox();
          pt = { x: b.x + Math.min(b.width / 2, 300), y: b.y + Math.min(b.height / 2, 200) };
          row.box = b;
          row.text = ((await loc.getAttribute('aria-label')) || (await loc.textContent()) || '').trim().replace(/\s+/g, ' ').slice(0, 40);
        }
        await slow(true);
        await startRec();
        await page.waitForTimeout(350);
        frames.length = 0;
        if (!cdp) frames.push({ t: Date.now(), data: (await page.screenshot({ type: 'jpeg', quality: 55 })).toString('base64') });
        else frames.push({ t: Date.now(), data: (await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 55 })).data });
        const fc = m.file ? page.waitForEvent('filechooser', { timeout: 20000 }).catch(() => null) : null;
        if (pt) {
          if (cdp && vp.hasTouch) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt] }); await page.waitForTimeout(60); T = Date.now(); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
          else { await page.mouse.move(pt.x, pt.y); await page.mouse.down(); await page.waitForTimeout(60); T = Date.now(); await page.mouse.up(); }
        } else { T = Date.now(); m.tap(page).catch(() => {}); }
        if (fc) { const c = await fc; if (c) { await c.setFiles(m.file); T = Date.now(); } else row.note = 'no file chooser'; }
      }
      const ms = m.ms || 6000;
      /* how long the page says it is working (aria-busy, an overlay, a skeleton), sampled every 200 ms */
      let busyUntil = 0, sawBusy = false;
      while (Date.now() - T < ms) {
        await new Promise((r) => setTimeout(r, 200));
        const b = await Promise.race([page.evaluate(() => !!(document.querySelector('[aria-busy="true"], .le-fb:not(.is-out):not(.is-ok):not(.is-new), .le-load-wait, .skel, .le-fb-pill') || (window.LE && window.LE.fb && window.LE.fb.pending().length))).catch(() => null), new Promise((r) => setTimeout(() => r(null), 1500))]);
        if (b) { sawBusy = true; busyUntil = Date.now() - T; }
      }
      rec = false;
      if (cdp) await cdp.send('Page.stopScreencast').catch(() => {});
      if (loop) await loop;
      const after = frames.filter((f) => f.t > T);
      row.first = after.length ? after[0].t - T : null;
      row.frames = after.length;
      row.busy = sawBusy ? busyUntil : 0;
      /* the longest stretch without a new frame up to the end of the work (a still screen while busy is the thing to find) */
      let gap = 0, prev = T;
      after.filter((f) => f.t - T <= Math.max(row.busy, 600)).forEach((f) => { gap = Math.max(gap, f.t - prev); prev = f.t; });
      if (row.busy) gap = Math.max(gap, T + row.busy - prev);
      row.still = gap;
      const AT2 = m.cold ? AT.map((a) => Math.round(a * ms / 6000)) : ms > 6000 ? AT.concat([ms]) : AT;
      const shots = AT2.filter((a) => a <= ms).map((a) => { let f = frames[0], fresh = false; frames.forEach((x) => { if (x.t - T <= a) f = x; }); const prevAt = AT2[AT2.indexOf(a) - 1]; fresh = a === 0 || frames.some((x) => x.t - T <= a && x.t - T > (prevAt == null ? -1 : prevAt)); return { at: a, data: f.data, fresh }; });
      if (frames.length) {
        const label = TAG.toUpperCase() + ' · ' + m.name + ' · ' + VP + ' ' + row.browser + (row.text ? ' · tap "' + row.text.replace(/[<&]/g, '') + '"' : '') + ' · first frame ' + row.first + ' ms · ' + row.frames + ' frames · busy ' + row.busy + ' ms · longest still ' + row.still + ' ms';
        const file = path.join(OUT, m.name + '--' + VP + (WK ? '-webkit' : '') + '--' + TAG + '.jpg');
        fs.writeFileSync(file, await strip(helper, shots, label, vp.width));
      }
      console.log(m.name + ': first ' + row.first + ' ms, ' + row.frames + ' frames, busy ' + row.busy + ' ms, still ' + row.still + ' ms' + (row.note ? ' (' + row.note + ')' : ''));
    } catch (e) {
      row.error = String(e.message || e).slice(0, 160);
      console.log(m.name + ': ERROR ' + row.error);
    }
    rec = false;
    rows.push(row);
    await ctx.close().catch(() => {});
    fs.writeFileSync(path.join(OUT, 'rows-' + VP + (WK ? '-webkit' : '') + '-' + TAG + (SHARD[1] > 1 ? '.' + SHARD[0] : '') + '.json'), JSON.stringify(rows, null, 1));
  }
  await browser.close();
  if (chrom !== browser) await chrom.close();
  if (server) server.close();
}
if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { moments };
