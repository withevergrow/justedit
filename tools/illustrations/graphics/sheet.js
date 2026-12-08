#!/usr/bin/env node
/* JustEdit: contact sheets for reviewing the design graphics by eye.

     node tools/illustrations/graphics/sheet.js <set> [outDir] [--dark] [--only=id1,id2] [--big]

   <set> is a file name in sets/ without .js (or "all"). Every item goes through the real build's convert(), so the sheet shows
   exactly what users get. Writes <outDir>/<set>-<n>.png (24 per sheet, 6 x 4 cells; --big: 6 per sheet, 3 x 2) and prints
   the paths, plus any item that fails conversion, has a loose viewBox, or is over the size cap. The dashed box is the viewBox. */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { convert } = require('../build.js');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const setArg = args.find(a => !a.startsWith('--'));
const outDir = args.filter(a => !a.startsWith('--'))[1] || path.join(os.tmpdir(), 'le-gfx-sheets');
const dark = args.includes('--dark');
const big = args.includes('--big');
const only = (args.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
if (!setArg) { console.error('usage: node tools/illustrations/graphics/sheet.js <set|all> [outDir] [--dark] [--only=ids] [--big]'); process.exit(1); }
const SETS = path.join(__dirname, 'sets');
const names = setArg === 'all' ? fs.readdirSync(SETS).filter(n => n.endsWith('.js')).map(n => n.slice(0, -3)) : [setArg];
const MAX_BYTES = 24000;

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 1 });
  for (const name of names) {
    delete require.cache[require.resolve(path.join(SETS, name + '.js'))];
    const set = require(path.join(SETS, name + '.js'));
    let items = set.items;
    if (only.length) items = items.filter(i => only.includes(i.id));
    const cells = [];
    const problems = [];
    items.forEach(it => {
      let r;
      try { r = convert(it.svg, {}); } catch (e) { r = { skip: 'threw ' + e.message }; }
      if (r.skip) { problems.push(it.id + ': ' + r.skip); return; }
      const bytes = Buffer.byteLength(r.text);
      if (bytes > MAX_BYTES) problems.push(it.id + ': ' + bytes + ' bytes (cap ' + MAX_BYTES + ')');
      /* gradient and clip ids are a1, a2 ... in every file: prefix them per tile so tiles on one sheet don't borrow each other's (the app does the same) */
      const pre = 't' + cells.length + '_';
      const text = r.text.replace(/\bid="([^"]+)"/g, 'id="' + pre + '$1"').replace(/url\(#([^)]+)\)/g, 'url(#' + pre + '$1)');
      cells.push({ id: it.id, title: it.title, text, bytes, roles: Object.keys(r.roles || {}).join(',') });
    });
    const per = big ? 6 : 24, cols = big ? 3 : 6, cw = big ? 480 : 240, ch = big ? 420 : 230;
    for (let s = 0; s * per < cells.length; s++) {
      const chunk = cells.slice(s * per, s * per + per);
      const html = '<!doctype html><meta charset="utf-8"><style>body{margin:0;background:' + (dark ? '#1b1e27' : '#eef0f4') + ';font:12px system-ui;color:' + (dark ? '#ccd' : '#333') + '}' +
        '.grid{display:grid;grid-template-columns:repeat(' + cols + ',' + cw + 'px);gap:10px;padding:10px}.c{background:' + (dark ? '#262a36' : '#fff') + ';height:' + ch + 'px;display:flex;flex-direction:column;align-items:center;border-radius:6px;overflow:hidden}' +
        '.b{flex:1;width:100%;display:flex;align-items:center;justify-content:center;padding:10px;box-sizing:border-box;min-height:0}.b svg{max-width:100%;max-height:100%;outline:1px dashed ' + (dark ? '#556' : '#c8ccd6') + '}' +
        '.l{padding:4px 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}</style><div class="grid">' +
        chunk.map(c => '<div class="c"><div class="b">' + c.text.replace('<svg ', '<svg width="' + (cw - 20) + '" height="' + (ch - 44) + '" ') + '</div><div class="l">' + c.id + ' · ' + (c.bytes / 1024).toFixed(1) + 'k · ' + c.roles + '</div></div>').join('') + '</div>';
      await page.setContent(html);
      const out = path.join(outDir, name + (dark ? '-dark' : '') + (big ? '-big' : '') + '-' + (s + 1) + '.png');
      await page.screenshot({ path: out, fullPage: true });
      console.log(out);
    }
    /* loose viewBox check: the drawing should fill its viewBox (a margin over ~8% on every side looks like a mistake) */
    const loose = await page.evaluate((list) => {
      const host = document.createElement('div'); document.body.appendChild(host);
      const bad = [];
      list.forEach(c => {
        host.innerHTML = c.text; const s = host.firstChild; s.setAttribute('width', 400); s.setAttribute('height', 400);
        const vb = s.viewBox.baseVal; let b; try { b = s.getBBox(); } catch (e) { return; }
        const mx = Math.min(b.x - vb.x, vb.x + vb.width - (b.x + b.width)) / vb.width, my = Math.min(b.y - vb.y, vb.y + vb.height - (b.y + b.height)) / vb.height;
        if (mx > 0.08 && my > 0.08) bad.push(c.id + ' (margin ' + Math.round(mx * 100) + '% / ' + Math.round(my * 100) + '%)');
        if (b.x < vb.x - 1 || b.y < vb.y - 1 || b.x + b.width > vb.x + vb.width + 1 || b.y + b.height > vb.y + vb.height + 1) bad.push(c.id + ' (drawing spills outside the viewBox)');
      });
      return bad;
    }, cells);
    loose.forEach(l => problems.push('viewBox: ' + l));
    const ids = {}; set.items.forEach(i => { if (ids[i.id]) problems.push('duplicate id ' + i.id); ids[i.id] = 1; if (!/^[a-z0-9-]+$/.test(i.id)) problems.push('bad id ' + i.id); if (!i.title || !i.tags) problems.push('title/tags missing ' + i.id); });
    console.log(name + ': ' + set.items.length + ' items, ' + cells.length + ' rendered, avg ' + (cells.reduce((a, c) => a + c.bytes, 0) / Math.max(1, cells.length) / 1024).toFixed(1) + ' KB');
    problems.forEach(p => console.log('  PROBLEM ' + p));
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
