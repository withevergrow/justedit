/* Draws the quick makers' card pictures with the real makers (headless Chromium):
   assets/img/makers/<id>.webp (the card's 4:5 picture, 360 px on the long edge), and writes the THUMBS map (id ->
   [picture hash, name, source hash]) between the thumbs:start / thumbs:end marks in assets/js/le-studio-makers.js. The
   start screen's "Quick makers" row and the makers gallery then draw at once, without each maker's code, fonts and sample
   photos. It also writes assets/data/makers-index.json (id, name, category, summary, keywords of every maker), which the
   start screen's search reads instead of downloading every maker.

   Run after adding a maker or changing a maker's file (or a helper it reads); tests/makers.test.js fails until you do:
     node scripts/maker-thumbs.js [--only=id,id]
   A maker whose picture fails keeps its live drawing (it is left out of THUMBS). */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const h = require('../tests/lib/harness');
const { makerSrcHash } = require('./maker-src');

const ROOT = path.resolve(__dirname, '..');
const DEST = path.join(ROOT, 'assets/img/makers');
const SRC = path.join(ROOT, 'assets/js/le-studio-makers.js');
const INDEX = path.join(ROOT, 'assets/data/makers-index.json');
const arg = (k, d) => { const a = process.argv.find((x) => x.indexOf('--' + k + '=') === 0); return a ? a.slice(k.length + 3) : d; };
const ONLY = (arg('only', '') || '').split(',').filter(Boolean);
const QUALITY = Number(arg('quality', 0.8));

(async () => {
  fs.mkdirSync(DEST, { recursive: true });
  const { server, base } = await h.serve();
  const browser = await h.chromium.launch();
  let bytes = 0;
  try {
    const page = await h.open(browser, base, '/studio/', 'desktop');
    await page.waitForFunction(() => window.LEStudio && window.LE && window.LE.modules);
    await page.evaluate(() => window.LE.modules.need('makers'));
    await page.waitForFunction(() => window.LEStudioMakers && window.LEStudioMakers.thumbCanvas);
    const list = await page.evaluate(() => window.LE.makers.ready().then((l) => l.map((m) => ({ id: m.id, name: m.name, category: m.category, summary: m.summary, keywords: m.keywords, deps: window.LE.makers.deps(m.id) }))));
    const thumbs = await page.evaluate(() => window.LEStudioMakers.thumbs());
    Object.keys(thumbs).forEach((id) => { if (!list.some((m) => m.id === id)) delete thumbs[id]; });   /* a maker that went away */
    for (const m of list) {
      if (ONLY.length && ONLY.indexOf(m.id) < 0) { if (thumbs[m.id]) thumbs[m.id][1] = m.name; continue; }
      const src = makerSrcHash(ROOT, m.id, m.deps);
      const out = await page.evaluate(async ([id, q]) => {
        try {
          const cv = await window.LEStudioMakers.thumbCanvas(id);
          const blob = await new Promise((res) => cv.toBlob(res, 'image/webp', q));
          const buf = new Uint8Array(await blob.arrayBuffer());
          let s = '';
          for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode.apply(null, buf.subarray(i, i + 8192));
          return { ok: true, b64: btoa(s) };
        } catch (e) { return { ok: false, err: String(e && e.message || e) }; }
      }, [m.id, QUALITY]);
      if (!out.ok) { console.error('  FAIL ' + m.id + ': ' + out.err); delete thumbs[m.id]; continue; }
      const buf = Buffer.from(out.b64, 'base64');
      fs.writeFileSync(path.join(DEST, m.id + '.webp'), buf);
      bytes += buf.length;
      thumbs[m.id] = [crypto.createHash('sha1').update(buf).digest('hex').slice(0, 8), m.name, src];
    }
    const errs = page.errors.filter((e) => !/favicon/.test(e));
    if (errs.length) console.warn('Console: ' + errs.slice(0, 5).join(' | '));
    /* The map, one maker per line, sorted, so a change shows as a small diff. */
    const ids = Object.keys(thumbs).sort();
    const src = fs.readFileSync(SRC, 'utf8');
    const nl = /\r\n/.test(src) ? '\r\n' : '\n';   /* keep the file's own line endings */
    const body = '  var THUMBS = {' + nl + ids.map((id) => '    ' + JSON.stringify(id) + ': ' + JSON.stringify(thumbs[id])).join(',' + nl) + nl + '  };' + nl;
    const re = /(\/\* thumbs:start \*\/\r?\n)[\s\S]*?([ \t]*\/\* thumbs:end \*\/)/;
    if (!re.test(src)) throw new Error('No thumbs:start / thumbs:end marks in ' + SRC);
    fs.writeFileSync(SRC, src.replace(re, (all, a, b) => a + body + b));
    /* The search index, one maker per line in the gallery's order. */
    fs.writeFileSync(INDEX, '[\n' + list.map((m) => JSON.stringify({ id: m.id, name: m.name, category: m.category, summary: m.summary, keywords: m.keywords })).join(',\n') + '\n]\n');
    console.log('Drew ' + (ONLY.length || list.length) + ' maker pictures (' + Math.round(bytes / 1024) + ' KB); ' + ids.length + ' in THUMBS.');
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
