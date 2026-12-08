#!/usr/bin/env node
/* The "after" pictures on the recipes landing (/recipes/): each occasion recipe (assets/js/le-recipes-packs.js) applied by
   the app's own engine (LE.recipes.apply at the recipe's default strength) to its cover photo.
     node scripts/serve.js 8773 .   (in another terminal)
     node scripts/gen-media/recipe-afters.js [base-url] [recipe-id ...]
   Reads assets/photos/pages/recipes/rcp-<pack>-NN.webp, writes rcp-<pack>-NN-after.webp beside it (WebP from the
   browser's encoder at quality 0.8). tests/recipes-landing.test.js checks that every after still matches the engine. */
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..', '..');
const BASE = /^https?:/.test(process.argv[2] || '') ? process.argv[2].replace(/\/$/, '') : 'http://127.0.0.1:8773';
const ONLY = process.argv.slice(2).filter((a) => !/^https?:/.test(a));
const OUT = path.join(ROOT, 'assets', 'photos', 'pages', 'recipes');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ serviceWorkers: 'block' });
  await page.goto(BASE + '/recipes/studio/', { waitUntil: 'load' });
  await page.waitForFunction(() => window.LE && window.LE.recipes && window.LE.recipes.packs);
  const ids = await page.evaluate(() => window.LE.recipes.packs.ids);
  /* The landing's signature looks (each on its own stock cover, before and after at 1000 px) and the six moods (one
     occasion photo in six looks). Files: sig-<recipe>.webp, sig-<recipe>-after.webp, mood-<mood>-after.webp. */
  const extra = await page.evaluate(() => {
    const L = window.LE.recipes.packs.landing;
    return L.signature.map((id) => ({ kind: 'sig', id, recipe: id })).concat(L.moods.map((m) => ({ kind: 'mood', id: m.id, recipe: m.recipe, photo: L.moodPhoto })));
  });
  for (const x of extra) {
    if (ONLY.length && ONLY.indexOf(x.id) < 0 && ONLY.indexOf(x.kind) < 0) continue;
    const r = await page.evaluate(async (x) => {
      const LE = window.LE;
      const wf = LE.recipes.find(x.recipe);
      const cover = x.photo || wf.metadata.cover;
      const url = LE.recipes.packs.isCover(cover) ? LE.recipes.packs.coverUrl(cover, '../../') : '../../assets/photos/stock/' + /^([a-z]+(?:-[a-z]+){0,2})-\d{2,3}$/.exec(cover)[1] + '/' + cover + '.webp';
      const blob = await (await fetch(url)).blob();
      let src = await LE.load(new File([blob], 'cover.webp', { type: 'image/webp' }));
      src = LE.fit(src, x.kind === 'sig' ? 1000 : 1200);
      const enc = async (c) => {
        const out = await new Promise((ok) => c.toBlob(ok, 'image/webp', x.kind === 'sig' ? 0.8 : 0.74));
        const buf = new Uint8Array(await out.arrayBuffer());
        let s = '';
        for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
        return btoa(s);
      };
      const res = await LE.recipes.apply(src, wf);
      return { before: x.kind === 'sig' ? await enc(src) : null, after: await enc(res.canvas), w: res.canvas.width, h: res.canvas.height };
    }, x);
    const name = x.kind === 'sig' ? 'sig-' + x.id : 'mood-' + x.id;
    if (r.before) fs.writeFileSync(path.join(OUT, name + '.webp'), Buffer.from(r.before, 'base64'));
    const file = path.join(OUT, name + '-after.webp');
    fs.writeFileSync(file, Buffer.from(r.after, 'base64'));
    console.log(x.kind.padEnd(5), x.id.padEnd(14), path.basename(file), r.w + 'x' + r.h, fs.statSync(file).size + ' B');
  }
  if (ONLY.length && ONLY.every((a) => a === 'sig' || a === 'mood' || extra.some((x) => x.id === a))) { await browser.close(); return; }
  for (const id of ids) {
    if (ONLY.length && ONLY.indexOf(id) < 0) continue;
    const r = await page.evaluate(async (id) => {
      const LE = window.LE;
      const wf = LE.recipes.find(id);
      const url = LE.recipes.packs.coverUrl(wf.metadata.cover, '../../');
      const blob = await (await fetch(url)).blob();
      const src = await LE.load(new File([blob], 'cover.webp', { type: 'image/webp' }));
      const res = await LE.recipes.apply(src, wf);
      const out = await new Promise((ok) => res.canvas.toBlob(ok, 'image/webp', 0.8));
      const buf = new Uint8Array(await out.arrayBuffer());
      let s = '';
      for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
      return { cover: wf.metadata.cover, w: res.canvas.width, h: res.canvas.height, b64: btoa(s), notices: res.notices.map((n) => n.message) };
    }, id);
    const file = path.join(OUT, r.cover + '-after.webp');
    fs.writeFileSync(file, Buffer.from(r.b64, 'base64'));
    console.log(id.padEnd(20), path.basename(file), r.w + 'x' + r.h, fs.statSync(file).size + ' B', r.notices.length ? r.notices.join('; ') : '');
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
