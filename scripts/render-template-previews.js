/* Draws the template gallery previews with the real engine (the studio's LE.Scene in headless Chromium):
   assets/data/templates/gallery/previews/<id>.webp, about 400 px on the long edge.
   Idempotent: a preview is drawn again only when its template changed (previews/revs.json) or with --force
   (after the photo library changes, for example).

   Run through the shared browser wrapper:
     bash <le-run.sh> node scripts/render-template-previews.js [--force] [--only=id,id] [--edge=400]
   Full-size proofs for checking by eye (not committed):
     bash <le-run.sh> node scripts/render-template-previews.js --out=<folder> --edge=1600 --type=png --only=id */
'use strict';
const fs = require('fs');
const path = require('path');
const h = require('../tests/lib/harness');

const ROOT = path.resolve(__dirname, '..');
const GALLERY = path.join(ROOT, 'assets/data/templates/gallery');
const arg = (k, d) => { const a = process.argv.find((x) => x.indexOf('--' + k + '=') === 0); return a ? a.slice(k.length + 3) : d; };
const FORCE = process.argv.indexOf('--force') > 0;
const ONLY = (arg('only', '') || '').split(',').filter(Boolean);
const EDGE = Number(arg('edge', 400));
const TYPE = arg('type', 'webp');
const OUTDIR = arg('out', '');
const DEST = OUTDIR ? path.resolve(OUTDIR) : path.join(GALLERY, 'previews');
const REVS = path.join(DEST, 'revs.json');

(async () => {
  const index = JSON.parse(fs.readFileSync(path.join(GALLERY, 'index.json'), 'utf8'));
  fs.mkdirSync(DEST, { recursive: true });
  const revs = !OUTDIR && fs.existsSync(REVS) ? JSON.parse(fs.readFileSync(REVS, 'utf8')) : {};
  const todo = index.templates.filter((t) => (!ONLY.length || ONLY.indexOf(t.id) >= 0) &&
    (OUTDIR || FORCE || revs[t.id] !== t.rev || !fs.existsSync(path.join(DEST, t.id + '.webp'))));
  if (!todo.length) { console.log('All ' + index.templates.length + ' previews are up to date (use --force to redraw).'); return; }
  const { server, base } = await h.serve();
  const browser = await h.chromium.launch();
  let done = 0, failed = 0, bytes = 0;
  try {
    const page = await h.open(browser, base, '/studio/', 'desktop');
    await page.waitForFunction(() => window.LEStudio && window.LE && window.LE.modules);
    await page.evaluate(() => window.LE.modules.needAll(['templates', 'design']));
    for (const t of todo) {
      const out = await page.evaluate(async ([id, edge, type]) => {
        try {
          const blob = await window.LE.templates.render(id, edge, 'image/' + type, type === 'png' ? undefined : 0.82);
          const buf = new Uint8Array(await blob.arrayBuffer());
          let s = '';
          for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode.apply(null, buf.subarray(i, i + 8192));
          return { ok: true, b64: btoa(s) };
        } catch (e) { return { ok: false, err: String(e && e.message || e) }; }
      }, [t.id, EDGE, TYPE]);
      if (!out.ok) { failed++; console.error('  FAIL ' + t.id + ': ' + out.err); continue; }
      const buf = Buffer.from(out.b64, 'base64');
      fs.writeFileSync(path.join(DEST, t.id + '.' + TYPE), buf);
      bytes += buf.length;
      revs[t.id] = t.rev;
      done++;
      if (done % 10 === 0) console.log('  ' + done + ' / ' + todo.length);
    }
    const errs = page.errors.filter((e) => !/favicon/.test(e));
    if (errs.length) console.warn('Console: ' + errs.slice(0, 5).join(' | '));
  } finally {
    await browser.close();
    server.close();
  }
  if (!OUTDIR) {
    const keep = new Set(index.templates.map((t) => t.id));
    Object.keys(revs).forEach((id) => { if (!keep.has(id)) { delete revs[id]; try { fs.unlinkSync(path.join(DEST, id + '.webp')); } catch (e) { /* gone */ } } });
    fs.writeFileSync(REVS, JSON.stringify(revs, null, 0) + '\n');
  }
  console.log('Drew ' + done + ' preview' + (done === 1 ? '' : 's') + ' (' + Math.round(bytes / 1024) + ' KB)' + (failed ? ', ' + failed + ' failed' : '') + ' → ' + path.relative(ROOT, DEST));
  if (failed) process.exitCode = 1;
})();
