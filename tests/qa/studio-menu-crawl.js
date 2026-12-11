/* Every menu of the Design Studio on a phone, opened by a finger and looked at. See tests/lib/studio-menu-crawl.js for what is
   checked. Not part of the regression run (it takes a long time); tests/studio-menus.test.js is the short version.

     node tests/qa/studio-menu-crawl.js [--browser chromium|webkit] [--size 390x844] [--theme light|dark]
          [--from photo,text,shape,none,start] [--only <regexp on the first tap>] [--depth 3] [--level full|scroll|look]
          [--max N] [--out dir] [--base http://127.0.0.1:8952] [--replay found.json] [--part k/n] [--minutes N]

   --replay visits the surfaces an earlier run found (its found.json) instead of searching again: the way to look at the
   same menus at another size, in the dark or in the other engine.
   Writes into --out: one screenshot per surface (and of its end, turned, keyboard), found.json (the taps to each),
   report.json and report.txt, and sheet-N.png contact sheets to look at.
   Sizes: 390x844 (iPhone 13), 390x664 (the same with Safari's bars), 375x667 (SE), 360x740, 844x390 (turned). */
'use strict';
const fs = require('fs');
const path = require('path');
if (!process.env.PLAYWRIGHT_BROWSERS_PATH && fs.existsSync(path.join(__dirname, '..', '..', 'node_modules', 'playwright-core', '.local-browsers'))) process.env.PLAYWRIGHT_BROWSERS_PATH = '0';
const h = require('../lib/harness');
const mc = require('../lib/studio-menu-crawl');

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const engine = arg('browser', 'chromium'), size = arg('size', '390x844'), theme = arg('theme', 'light');
const OUT = path.resolve(arg('out', path.join(__dirname, '..', '..', '..', 'menushots', engine + '-' + size + '-' + theme)));
fs.mkdirSync(OUT, { recursive: true });

/* Contact sheets: the screenshots side by side, with their names and faults, for a person to look at. */
async function sheets(browser, results, per) {
  const shots = [];
  results.forEach((s) => { ['shot', 'endShot', 'kbShot', 'turnShot'].forEach((k) => { if (s[k] && fs.existsSync(s[k])) shots.push({ f: s[k], t: (k === 'shot' ? '' : k.replace('Shot', '') + ': ') + s.key, bad: s.faults.length }); }); });
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  const page = await ctx.newPage();
  let n = 0;
  for (let i = 0; i < shots.length; i += per) {
    const part = shots.slice(i, i + per);
    const html = '<body style="margin:0;background:#888;font:11px/1.2 sans-serif"><div style="display:flex;flex-wrap:wrap;gap:6px;padding:6px">' + part.map((s) =>
      '<div style="width:' + (/turn/.test(s.t) ? 380 : 190) + 'px;background:' + (s.bad ? '#fdd' : '#fff') + '"><img src="data:image/png;base64,' + fs.readFileSync(s.f).toString('base64') + '" style="width:100%;display:block"><div style="padding:2px 3px;height:26px;overflow:hidden">' + path.basename(s.f).slice(0, 3) + ' ' + s.t.replace(/</g, '&lt;') + '</div></div>').join('') + '</div></body>';
    await page.setContent(html);
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(OUT, 'sheet-' + String(++n).padStart(2, '0') + '.png'), fullPage: true });
  }
  await ctx.close();
  return n;
}

(async () => {
  let server = null, base = arg('base', '');
  if (!base) { const s = await h.serve(); server = s.server; base = s.base; }
  const bt = engine === 'webkit' ? require('playwright').webkit : h.chromium;
  const browser = await bt.launch();
  const t0 = Date.now(), minutes = Number(arg('minutes', 0));
  const lines = [];
  const log = (m) => { console.log(m); lines.push(m); };
  const c = new mc.Crawler({ engine, size, theme, base, out: OUT, depth: Number(arg('depth', 3)), level: arg('level', 'full'), max: Number(arg('max', 0)), only: arg('only', '') ? new RegExp(arg('only', ''), 'i') : null, log });
  /* --part k/n without --replay: this process takes every n-th way in from the resting editor, and --claims <dir> lets the
     processes agree on who looks at a surface that several ways lead to. */
  const partArg = arg('part', ''), claims = arg('claims', '');
  if (partArg && !arg('replay', '')) c.o.part = partArg.split('/').map(Number);
  if (claims) {
    fs.mkdirSync(claims, { recursive: true });
    c.o.claim = (key) => { try { fs.writeFileSync(path.join(claims, require('crypto').createHash('md5').update(key).digest('hex')), key, { flag: 'wx' }); return true; } catch (e) { return false; } };
  }
  c.stop = () => minutes && Date.now() - t0 > minutes * 60000;
  const save = () => {
    fs.writeFileSync(path.join(OUT, 'found.json'), JSON.stringify(c.results.map((s) => ({ key: s.key, ctx: s.ctx, path: s.path, from: s.from, depth: s.depth })), null, 1));
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(c.results, null, 1));
  };
  c.o.onResult = save;
  await c.open(browser);
  const replay = arg('replay', '');
  if (replay) {
    let list = JSON.parse(fs.readFileSync(replay, 'utf8'));
    if (c.o.only) list = list.filter((s) => c.o.only.test(s.key));
    const part = arg('part', '');   /* --part 2/3: the second third of the list, to share the work between processes */
    if (part) { const [k, n] = part.split('/').map(Number); list = list.filter((s, i) => i % n === k - 1); }
    if (c.o.max) list = list.slice(0, c.o.max);
    await c.visit(list);
  } else {
    let from = arg('from', 'photo,text,shape,none,start').split(',');
    if (from.indexOf('deep') >= 0) {
      /* "deep": every panel, every tool name the studio knows (LEStudio.toolMap) and every app, opened straight from the
         code's own lists, and the search goes on by finger from inside each. So nothing is missed because the way to it is long. */
      const deep = await c.page.evaluate(() => {
        const C = window.LEStudio, P = window.LEStudioPanels, out = [], seen = {};
        const add = (base, id, o) => { const js = 'LEStudio.openPanel(' + JSON.stringify(id) + ',' + JSON.stringify(o || {}) + ')'; if (!seen[base + js]) { seen[base + js] = 1; out.push(base + '|' + js); } };
        Object.keys(P).filter((k) => !/^_/.test(k) && P[k] && typeof P[k] === 'object' && (P[k].render || P[k].alias || P[k].title)).forEach((k) => add('photo', k));
        const tm = typeof C.toolMap === 'function' ? C.toolMap() : C.toolMap || {};
        Object.keys(tm).forEach((k) => { const v = tm[k]; if (typeof v === 'string') add('photo', v); else add('photo', v[0], v[1]); });
        (P._apps || []).forEach((a) => add('photo', 'apps', { app: a[0] }));
        ['text', 'fonts', 'effects', 'edit', 'layers', 'animate'].forEach((k) => { add('text', k); add('shape', k); });
        add('none', 'edit'); add('none', 'background'); add('none', 'pages'); add('none', 'layers');
        return out;
      });
      from = from.filter((x) => x !== 'deep').concat(deep);
    }
    const partC = arg('part', '');
    if (partC && from.length > 8) { const [k, n] = partC.split('/').map(Number); from = from.filter((x, i) => i % n === k - 1); c.o.part = null; }
    await c.crawl(from);
  }
  save();
  const bad = c.results.filter((s) => s.faults.length), miss = c.results.filter((s) => s.missing);
  const txt = [engine + ' ' + size + ' ' + theme + ': ' + c.results.length + ' surfaces, ' + bad.length + ' with faults, ' + miss.length + ' not opened, ' + Math.round((Date.now() - t0) / 1000) + ' s', '']
    .concat(c.results.map((s, i) => (i + 1) + '. ' + s.key + '\n   taps: ' + s.ctx + ' > ' + s.path.map((p) => p.label || p.sig).join(' > ') + (s.missing ? '\n   NOT OPENED: ' + s.missing : '') + s.faults.map((f) => '\n   FAULT ' + f).join('') + s.notes.map((f) => '\n   note  ' + f).join('')));
  fs.writeFileSync(path.join(OUT, 'report.txt'), txt.join('\n'));
  const n = await sheets(await h.chromium.launch(), c.results, 40).catch((e) => { console.log('contact sheets: ' + e.message); return 0; });
  console.log('\n' + txt[0] + '\n' + n + ' contact sheets, report.txt and found.json in ' + OUT);
  await browser.close();
  if (server) server.close();
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
