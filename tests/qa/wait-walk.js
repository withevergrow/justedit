'use strict';
/* Whose wait is it (docs/FEEDBACK.md): the moments of loading-strips.js tapped on a phone with the CPU slowed 6x, a slow 3G
   link and a cold cache. For each it prints what every wait said, when each began and ended, when a result showed (a
   panel, a dialog, a change in the design, a file), and when two pills were up. Read it for a wait that outlives its
   result by over 500 ms, or words about something else. node tests/qa/wait-walk.js [--only regex] [--shard i/n] */
const path = require('path');
const h = require('../lib/harness');
const { moments } = require('./loading-strips');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const ONLY = arg('only', '') ? new RegExp(arg('only', '')) : null, SH = arg('shard', '0/1').split('/').map(Number);
const probe = () => {
  const L = window.__log = [], t0 = () => Math.round(performance.now() - (window.__T || 0)), say = (k, v) => L.push([t0(), k, v]);
  let pend = [], note = '', panel = '', hist = '', dlg = 0, two = 0, down = 0;
  document.addEventListener('click', (e) => { if (/blob:/.test((e.target || {}).href || '')) say('file', ''); }, true);
  setInterval(() => {
    if (!window.__T || !window.LE || !LE.fb) return;
    const p = LE.fb.pending();
    p.filter((x) => !pend.includes(x)).forEach((x) => say('WAIT', (x.getAttribute('data-cmd') || x.id || x.className || x.tagName).toString().slice(0, 30)));
    pend.filter((x) => !p.includes(x)).forEach((x) => say('END', (x.getAttribute('data-cmd') || x.id || x.className || x.tagName).toString().slice(0, 30)));
    pend = p;
    const ns = [...document.querySelectorAll('.le-fb-note:not(.is-sr), .le-wave-pill.is-on')], t = ns.map((x) => (x.matches('.le-wave-pill') ? 'OWN:' : '') + x.textContent).join(' & ').replace(/\d+ ?%/g, 'N%');
    if (t !== note) { note = t; if (t) say('says', t); }
    if (ns.length > 1 && !two) { two = 1; say('TWO PILLS', ''); }
    const c = window.LEStudio, P = window.PS, pl = (c && c.S && c.S.panel || P && P.S && P.S.panel || '') + (document.querySelector('.le-load-wait') ? '(loading)' : '');
    if (pl !== panel) { panel = pl; say('panel', pl); }
    const hs = c && c.scene && c.scene.layers ? c.scene.layers().length + '' : '';
    if (hs !== hist) { hist = hs; say('layers', hs); }
    const d = [...document.querySelectorAll('dialog[open],[role="dialog"]')].filter((x) => x.getClientRects().length).length;
    if (d !== dlg) { dlg = d; say('dialogs', d); }
    const dn = document.querySelectorAll('.sx-toast:not([hidden]), .toast.show').length;
    if (dn !== down) { down = dn; if (dn) say('toast', ''); }
  }, 40);
};
(async () => {
  const s = await h.serve(), b = await require('playwright').chromium.launch(), big = await h.makeJpeg(b, s.base, 4000, 3000, 'qa-12mp.jpg'), vp = h.VIEWPORTS.phone;
  for (const m of moments(big).filter((x) => !x.cold && !x.nav && (!ONLY || ONLY.test(x.name))).filter((_, i) => i % SH[1] === SH[0])) {
    const ctx = await b.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: true, hasTouch: true, serviceWorkers: 'block', colorScheme: 'light' });
    await ctx.addInitScript(() => { try { localStorage.setItem('le-makers-mode', '{"*":"full"}'); localStorage.setItem('le-photo-setup', '"seen"'); localStorage.setItem('le-welcome', '1'); } catch (e) {} });
    await ctx.addInitScript(probe);
    /* what each wait is made of, for the report */
    await ctx.route('**/le-feedback.js*', async (r) => { const t = require('fs').readFileSync(path.join(__dirname, '../../assets/js/le-feedback.js'), 'utf8').replace("    P.n++;\n", "    P.n++;\n    if (w.__log) { var st = (new Error().stack || '').split('\\n').slice(2, 6).map(function (x) { return x.replace(/.*\\/([^\\/]+\\.js[^)]*).*/, '$1').replace(/.*at /, ''); }).join('<'), q0 = now(); var id = ++w.__nn || (w.__nn = 1); w.__log.push([Math.round(q0 - (w.__T || 0)), 'ADD' + id, (kind || (mine ? 'own' : soft ? 'soft' : '?')) + ' ' + st]); var q1 = function () { w.__log.push([Math.round(now() - (w.__T || 0)), 'SET' + id, '']); }; p.then(q1, q1); }\n"); await r.fulfill({ contentType: 'text/javascript', body: t }); });
    const p = await ctx.newPage();
    p.on('dialog', (d) => d.dismiss().catch(() => {}));
    p.setDefaultTimeout(15000);
    try {
      const cdp = await ctx.newCDPSession(p);
      await p.goto(s.base + m.url, { waitUntil: 'load', timeout: 90000 });
      await p.waitForTimeout(700);
      if (m.prep) await m.prep(p);
      if (m.pre && m.files) { const inp = await p.$('main input[type=file]'); if (inp) { await inp.setInputFiles(m.files); await p.waitForTimeout(2500); } }
      let pt = null;
      if (typeof m.tap !== 'function') {
        const loc = typeof m.tap === 'string' ? p.locator(m.tap).filter({ visible: true }).first() : p.locator(m.tap.in).filter({ hasText: m.tap.text }).filter({ visible: true }).first();
        if (!(await loc.count())) { console.log('## ' + m.name + ': no control'); await ctx.close(); continue; }
        await loc.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {});
        await p.waitForTimeout(250);
        const q = await loc.boundingBox();
        pt = { x: q.x + Math.min(q.width / 2, 300), y: q.y + Math.min(q.height / 2, 200) };
      }
      await p.waitForFunction(() => window.LE && LE.fb, null, { timeout: 10000 }).catch(() => {});
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 400, downloadThroughput: 1e5, uploadThroughput: 5e4 });
      const fc = m.file ? p.waitForEvent('filechooser', { timeout: 20000 }).catch(() => null) : null;
      await p.evaluate(() => { window.__T = performance.now(); });
      if (pt) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt] }); await p.waitForTimeout(60); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } else m.tap(p).catch(() => {});
      if (fc) { const c = await fc; if (c) { await c.setFiles(m.file); await p.evaluate(() => { window.__T = performance.now(); }); } }
      await p.waitForTimeout(Math.max(m.ms || 0, 16000));
      const r = await p.evaluate(() => ({ log: window.__log, left: LE.fb.pending().length, dog: LE.fb.stats.dog }));
      console.log('## ' + m.name + (r.left ? ' STILL WAITING ' + r.left : '') + (r.dog ? ' DOG' : '') + '\n   ' + r.log.map((x) => x.join(' ')).join(' | '));
    } catch (e) { console.log('## ' + m.name + ' ERROR ' + String(e.message).slice(0, 120)); }
    await ctx.close().catch(() => {});
  }
  await b.close(); s.server.close();
})();
