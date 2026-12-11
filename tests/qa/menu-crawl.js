#!/usr/bin/env node
/* The menu crawl (tests/lib/menu-crawl.js): every menu, sheet, dialog, popover, drawer, dropdown, accordion and tab outside
   the Design Studio, opened by a real touch on a phone-sized screen and judged by pixels and by fingers.

     node tests/qa/menu-crawl.js                                  one page of every kind, 390x844, light, Chromium, every check
     node tests/qa/menu-crawl.js --browser webkit --depth open    the iPhone engine: open, pixels, close (no touch drags there)
     node tests/qa/menu-crawl.js --size 390x844,390x664,375x667,360x740,844x390 --theme light,dark
     node tests/qa/menu-crawl.js --pages home,recipes/,pdf-studio/ --depth full
     node tests/qa/menu-crawl.js --all                            every page of sitemap.xml (hours)
     --base http://127.0.0.1:8765   a server that is already up (else one is started)
     --out ../menushots             screenshots (one per surface, plus turned, keyboard and reopened), a contact sheet per
                                    page and report.json; look at the sheets, the numbers are only half of it
     --max 30 --per 2               controls tried per page, and of one kind
     --jobs 3                       pages at a time

   WebKit needs `npx playwright install webkit` (PLAYWRIGHT_BROWSERS_PATH=0 if it lives in node_modules). */
'use strict';
const fs = require('fs');
const path = require('path');
const mc = require('../lib/menu-crawl');
const h = require('../lib/harness');

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : (process.argv[i + 1] && !/^--/.test(process.argv[i + 1]) ? process.argv[i + 1] : true); };

/* Pages that are not in the sitemap, or that need a second visit with a file in hand. */
const EXTRA = ['/gallery/', '/gradient-maker/', '/storage-manager/', '/install/', '/404.html', '/offline.html', '/help/', '/ai-agents/', '/agent-cli/', '/agent-mode/'];
const WITH_FILE = ['/pdf-studio/', '/image-compressor/', '/merge-pdf/', '/compress-pdf/', '/background-remover/', '/photo-privacy/', '/recipes/studio/', '/convert-to-pdf/', '/convert-pdf/', '/upscale-image/', '/gallery/'];

async function sheet(browser, files, out, cols) {
  if (!files.length) return;
  const p = await browser.newPage({ viewport: { width: (cols || 6) * 250 + 16, height: 600 } });
  await p.setContent('<body style="margin:8px;background:#777;font:10px sans-serif;display:grid;grid-template-columns:repeat(' + (cols || 6) + ',1fr);gap:6px">' + files.map((f) => '<figure style="margin:0;background:#fff;padding:2px"><img style="width:100%;display:block" src="data:image/png;base64,' + fs.readFileSync(f).toString('base64') + '"><figcaption style="word-break:break-all">' + path.basename(f, '.png').replace(/__/g, ' ') + '</figcaption></figure>').join('') + '</body>');
  await p.waitForTimeout(200);
  await p.screenshot({ path: out, fullPage: true });
  await p.close();
}

(async () => {
  const pw = require('playwright');
  const engine = arg('browser', 'chromium');
  const sizes = String(arg('size', '390x844')).split(',').map((s) => s.split('x').map(Number));
  const themes = String(arg('theme', 'light')).split(',');
  const depth = arg('depth', 'full');
  const out = path.resolve(arg('out', path.join(mc.ROOT, '..', 'menushots')));
  fs.mkdirSync(out, { recursive: true });
  let base = arg('base', ''), server = null;
  if (!base) { const s = await h.serve(); base = s.base; server = s.server; }
  const k = mc.kinds();
  /* 'home' is / (Git Bash on Windows rewrites a bare / in an argument); a name without its slash gets one */
  let pages = arg('pages', '') ? String(arg('pages')).split(',').map((u) => u === 'home' ? '/' : u.charAt(0) === '/' ? u : '/' + u) : arg('all', false) ? k.urls.concat(EXTRA) : k.kinds.map((g) => g[0]).concat(EXTRA);
  pages = pages.filter((u, i) => pages.indexOf(u) === i && !/^\/studio\/?$/.test(u));
  const jobs = [];
  pages.forEach((u) => themes.forEach((t) => sizes.forEach((sz) => {
    jobs.push({ url: u, theme: t, size: sz });
    if (WITH_FILE.indexOf(u) >= 0 && !arg('nofile', false)) jobs.push({ url: u, theme: t, size: sz, file: true });
  })));
  const browser = await pw[engine].launch();
  const lab = await mc.lab(pw.chromium);
  const sheets = await pw.chromium.launch();
  const all = [];
  let next = 0;
  const n = Math.max(1, +arg('jobs', 2));
  async function worker() {
    for (;;) {
      const j = jobs[next++];
      if (!j) return;
      const lines = [];
      const r = await mc.crawlPage({ browser, engine, base, url: j.url, size: j.size, theme: j.theme, depth, lab, out, file: j.file, max: +arg('max', 30), per: +arg('per', 2), log: (s) => lines.push(s) });
      console.log(lines.join('\n') + (r.errors.length ? '\n    errors: ' + r.errors.slice(0, 3).join(' | ') : ''));
      all.push(Object.assign({ file: !!j.file }, r));
      const tag = mc.slug(j.url) + (j.file ? '+file' : '') + '__' + j.size.join('x') + '-' + j.theme + '-' + engine;
      const shots = fs.readdirSync(out).filter((f) => f.indexOf(tag + '__') === 0 && /\.png$/.test(f)).sort().map((f) => path.join(out, f));
      await sheet(sheets, shots, path.join(out, '_sheet-' + tag + '.png')).catch(() => {});
    }
  }
  await Promise.all(Array.from({ length: n }, worker));
  await browser.close(); await lab.close(); await sheets.close();
  if (server) server.close();
  const surfaces = all.reduce((a, r) => a + r.surfaces.length, 0), faults = all.reduce((a, r) => a + r.faults.length, 0);
  const rep = path.join(out, 'report-' + engine + '-' + depth + '-' + Date.now() + '.json');
  fs.writeFileSync(rep, JSON.stringify(all, null, 1));
  console.log('\n' + all.length + ' page visits, ' + surfaces + ' surfaces opened, ' + faults + ' faults');
  const seen = {};
  all.forEach((r) => r.faults.forEach((f) => { const key = r.url + ' | ' + f.surface + ' | ' + f.what; (seen[key] = seen[key] || []).push(r.size + ' ' + r.theme + (f.detail ? ' (' + f.detail + ')' : '')); }));
  Object.keys(seen).sort().forEach((key) => console.log('FAULT ' + key + '\n      ' + seen[key].slice(0, 3).join('\n      ') + (seen[key].length > 3 ? '\n      and ' + (seen[key].length - 3) + ' more' : '')));
  const notes = {};
  all.forEach((r) => r.notes.forEach((f) => { const key = f.what; (notes[key] = notes[key] || {})[r.url + ' ' + f.surface] = 1; }));
  Object.keys(notes).sort().forEach((key) => console.log('note  ' + key + ': ' + Object.keys(notes[key]).length + ' (' + Object.keys(notes[key]).slice(0, 4).join('; ') + ')'));
  console.log('report: ' + rep + '\npictures and contact sheets: ' + out);
  process.exit(faults ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
