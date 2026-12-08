#!/usr/bin/env node
/* Pictures for the three comparison pages' showcase sections (/canva-alternative/, /photoshop-alternative/, /ilovepdf-alternative/),
   made with the real app's own engines in installed Chrome, the same way scripts/record-alt-clips.js records its clips.

     node scripts/render-alt-visuals.js            everything: cut-outs, the looks mosaic, the UI chips, the maker cards
     node scripts/render-alt-visuals.js looks      only the looks mosaic (needs the cut-outs)
     node scripts/render-alt-visuals.js cuts       only the cut-outs (BEN2; cached in .benchtmp/alt/cut/, not shipped)
     node scripts/render-alt-visuals.js chips      only the UI chips (screenshots of real panels; cached in .benchtmp/alt/chip/)
     node scripts/render-alt-visuals.js makers     only the maker cards (needs cut-outs and chips)

   The looks mosaic: one campaign photo (assets/photos/stock/campaign-people/campaign-people-05.webp, CC0, made for
   JustEdit; docs/licenses/campaign-kit.md) cut into the tiles of ALT_MOSAIC below. Every tile is the same photo with a
   different look from the app (LE.looks, rendered by LE.fx.apply, the renderer the studio exports with), or the subject cut out
   by the "Best for people" model (BEN2 with soft hair edges, LE.bgRemove.cutout { model: 'ben2', matte: true }) over a new
   background. The tiles line up, so on the page the photo carries on across them.

   The maker cards: a coloured card, a real result from the app (the quick makers' own sample pictures in assets/img/makers/,
   template previews, and screenshots of real panels), a person cut out by BEN2 breaking out of the top of the card, and
   floating chips cut from screenshots of the real studio and PDF Studio. Composited in a small HTML scene and screenshot
   with a transparent background.

   Needs: installed Chrome (LE_CHANNEL=chrome, or msedge) with WebGPU, the BEN2 model in assets/models/pro/ of this or the
   main checkout (docs/DOWNLOADS.md; served the same way as record-alt-clips.js), and ffmpeg on the PATH (WebP encoding).
   Writes assets/photos/pages/alt/*.webp (not precached: assets/photos is ON_DEMAND in scripts/build.js). */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { chromium } = require('playwright');
const { serve } = require('./record-alt-clips');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'assets', 'photos', 'pages', 'alt');
const TMP = path.join(ROOT, '.benchtmp', 'alt');
const CUT = path.join(TMP, 'cut');
const CHIP = path.join(TMP, 'chip');

/* ---------- The looks mosaic ----------
   Units: a 400 x 500 board with 10-unit gutters. The photo (933 x 1400) is cropped to 4:5 from SRC_Y down, so the board maps
   onto 933 x 1166 photo pixels. `look` is an LE.looks id; `cut` puts the cut-out subject over `bg` (a colour, a CSS-like
   gradient [from, to], or `look:<id>`, the same photo graded with that look); `subjectLook` grades the subject too. */
const SRC = 'assets/photos/stock/campaign-people/campaign-people-05.webp';
const SRC_Y = 96;
const ALT_MOSAIC = [
  { id: 'a', x: 0, y: 0, w: 190, h: 120, look: 'late-sun' },
  { id: 'b', x: 200, y: 0, w: 200, h: 200, look: 'teal-amber' },
  { id: 'c', x: 0, y: 130, w: 90, h: 250, look: 'silver-gelatin' },
  { id: 'd', x: 100, y: 130, w: 90, h: 170, cut: true, bg: '#ff7a59' },
  { id: 'e', x: 200, y: 210, w: 200, h: 120, look: 'vivid-voyage' },
  { id: 'f', x: 100, y: 310, w: 90, h: 190, cut: true, bg: ['#a78bfa', '#fbcfe8'], subjectLook: 'luminous-skin' },
  { id: 'g', x: 0, y: 390, w: 90, h: 110, look: 'classic-print' },
  { id: 'h', x: 200, y: 340, w: 95, h: 160, cut: true, bg: 'look:silver-gelatin' },
  { id: 'i', x: 305, y: 340, w: 95, h: 160, look: 'editorial-matte' },
];

/* People cut out for the maker cards (campaign photos, CC0). */
const PEOPLE = ['campaign-people-05', 'campaign-people-03', 'campaign-people-04', 'campaign-people-07', 'campaign-people-12', 'campaign-people-13', 'campaign-sport-02', 'campaign-people-11', 'campaign-people-14', 'campaign-people-10', 'campaign-people-09', 'campaign-beauty-05', 'campaign-people-08'];
const stockFile = (id) => 'assets/photos/stock/' + id.replace(/-\d+$/, '') + '/' + id + '.webp';

function ffmpeg(args) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y'].concat(args), { stdio: 'inherit' });
  if (r.status !== 0) throw new Error('ffmpeg failed: ' + args.join(' '));
}
/* PNG (data URL or file) -> WebP. Alpha is kept when the picture has any. */
function webp(pngFile, out, q, alpha) {
  ffmpeg(['-i', pngFile].concat(alpha ? ['-pix_fmt', 'yuva420p'] : []).concat(['-c:v', 'libwebp', '-quality', String(q || 80), '-compression_level', '6', out]));
  return Math.round(fs.statSync(out).size / 1024);
}
function saveData(dataUrl, file) { fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64')); return file; }

async function launch() {
  const browser = await chromium.launch({ channel: process.env.LE_CHANNEL || 'chrome', args: ['--enable-unsafe-webgpu'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await ctx.route(/huggingface\.co|agents\.(?:justedit\.io|justedit\.io)/, (r) => r.abort());
  await ctx.addInitScript(() => { try { localStorage.setItem('le-studio-coach', '"done"'); localStorage.setItem('le-photo-setup', '"seen"'); localStorage.setItem('le-makers-mode', '{"*":"full"}'); } catch (e) { /* storage blocked */ } });
  return { browser, ctx };
}
/* The studio page with the renderer, the looks and the background remover ready. */
async function enginePage(ctx, base) {
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('  pageerror', e.message.slice(0, 160)));
  await p.goto(base + '/studio/', { waitUntil: 'networkidle' });
  await p.waitForFunction(() => window.LEStudio && window.LE && window.LE.modules);
  await p.evaluate(async () => {
    await LE.fxBoot.load();
    await LE.fx.ready;
    if (LE.fx._load) await LE.fx._load('analyze');
    await LE.modules.need('lookslib');
    await LE.modules.needAll(['cutout']);
    await LE.lazy('../assets/js/le-bgremove.js'); await LE.lazy('../assets/js/le-bgremove-pro.js');
  });
  return p;
}

/* ---------- Cut-outs (BEN2) ---------- */
async function cuts(p, ids) {
  fs.mkdirSync(CUT, { recursive: true });
  for (const id of ids) {
    const file = path.join(CUT, id + '.png');
    if (fs.existsSync(file) && !process.env.ALT_FRESH) continue;
    const r = await p.evaluate(async (src) => {
      const img = new Image(); img.src = src; await img.decode();
      const t0 = performance.now();
      let m;
      try { m = await LE.bgRemove.cutout(img, { model: 'ben2', matte: true }); } catch (e) { return { err: e.message }; }
      const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
      const x = c.getContext('2d'); x.drawImage(m.mask, 0, 0, c.width, c.height);
      x.globalCompositeOperation = 'source-in'; x.drawImage(img, 0, 0);
      return { url: c.toDataURL('image/png'), ms: Math.round(performance.now() - t0), model: m.model };
    }, '/' + stockFile(id));
    if (r.err) throw new Error('cut-out of ' + id + ' failed: ' + r.err + ' (is assets/models/pro/ben2-1024-fp16.onnx available and WebGPU on?)');
    saveData(r.url, file);
    console.log('  cut', id, r.model, r.ms + ' ms');
  }
}

/* ---------- The looks mosaic ---------- */
async function looks(p) {
  fs.mkdirSync(OUT, { recursive: true });
  const cut = 'data:image/png;base64,' + fs.readFileSync(path.join(CUT, 'campaign-people-05.png')).toString('base64');
  const tiles = await p.evaluate(async ([src, cutUrl, srcY, tiles]) => {
    const load = (u) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = u; });
    const img = await load(src), sub = await load(cutUrl);
    const W = img.naturalWidth, H = Math.round(W * 5 / 4), k = W / 400;
    const crop = (im) => { const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(im, 0, -srcY); return c; };
    const base = crop(img), subject = crop(sub);
    const graded = {};
    const look = (id, from) => {
      const key = id + (from === subject ? ':s' : '');
      if (!graded[key]) graded[key] = LE.fx.apply(from || base, { fx: LE.looks.entries(id, { box: { w: W, h: H } }) });
      return graded[key];
    };
    const out = [];
    for (const t of tiles) {
      const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
      if (t.look) x.drawImage(look(t.look), 0, 0);
      else if (t.cut) {
        if (Array.isArray(t.bg)) { const g = x.createLinearGradient(0, 0, W * 0.3, H); g.addColorStop(0, t.bg[0]); g.addColorStop(1, t.bg[1]); x.fillStyle = g; x.fillRect(0, 0, W, H); }
        else if (/^look:/.test(t.bg)) x.drawImage(look(t.bg.slice(5)), 0, 0);
        else { x.fillStyle = t.bg; x.fillRect(0, 0, W, H); }
        x.drawImage(t.subjectLook ? look(t.subjectLook, subject) : subject, 0, 0);
      }
      const tc = document.createElement('canvas'); tc.width = Math.round(t.w * k); tc.height = Math.round(t.h * k);
      tc.getContext('2d').drawImage(c, Math.round(t.x * k), Math.round(t.y * k), tc.width, tc.height, 0, 0, tc.width, tc.height);
      out.push({ id: t.id, url: tc.toDataURL('image/png'), w: tc.width, h: tc.height });
    }
    return out;
  }, ['/' + SRC, cut, SRC_Y, ALT_MOSAIC]);
  for (const t of tiles) {
    const png = path.join(TMP, 'look-' + t.id + '.png');
    saveData(t.url, png);
    console.log('  look', t.id, t.w + 'x' + t.h, webp(png, path.join(OUT, 'look-' + t.id + '.webp'), 80) + ' KB');
  }
}

module.exports = { ALT_MOSAIC, SRC };

if (require.main === module) {
  (async () => {
    const what = process.argv[2] || 'all';
    fs.mkdirSync(TMP, { recursive: true });
    const { server, base } = await serve();
    const { browser, ctx } = await launch();
    try {
      const p = await enginePage(ctx, base);
      if (what === 'all' || what === 'cuts') await cuts(p, PEOPLE);
      if (what === 'all' || what === 'looks') { await cuts(p, ['campaign-people-05']); await looks(p); }
      if (what === 'all' || what === 'chips') await require('./alt-visuals-makers').chips(ctx, base, { CHIP, TMP });
      if (what === 'all' || what === 'makers') await require('./alt-visuals-makers').makers(ctx, base, { CUT, CHIP, OUT, TMP, webp });
    } finally { await browser.close(); server.close(); }
  })().catch((e) => { console.error(e); process.exit(1); });
}
