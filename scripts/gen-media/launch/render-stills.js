#!/usr/bin/env node
/* Launch stills from real-app screenshots (shots.js): social previews, Product Hunt gallery.
     node scripts/gen-media/launch/render-stills.js [target ...]
   Targets: og github gallery-hero gallery-studio gallery-pdf gallery-privacy gallery-tools gallery-themes (need shots-tools.js). */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const L = require('./lib');
const SH = '/.benchtmp/launch/shots/';
const TMP = path.join(L.ROOT, '.benchtmp', 'launch', 'stills'); fs.mkdirSync(TMP, { recursive: true });
const NAVY = 'linear-gradient(135deg,#222C63 0%,#151D45 48%,#0D1331 100%)';
const FULL = { x: 0, y: 0, w: 2880, h: 1800 };

/* A screenshot window: shown width w, source crop c (source px), placed at x,y. */
function win(name, x, y, w, c, o) {
  c = c || FULL; o = o || {};
  return Object.assign({ win: true, src: SH + name + '.png', imgW: 2880, x, y, w, h: Math.round(w * c.h / c.w), crop: c }, o);
}
const T = (text, style, cls) => ({ text, style, cls });

function brandCard(w, h) {
  const dx = w - 1200, dy = (h - 630) / 2;
  return {
    w, h, bg: NAVY, els: [
      { style: { left: 0, top: 0, width: w, height: h, background: 'radial-gradient(60% 70% at 86% 6%, rgba(243,210,127,.30), transparent 62%), radial-gradient(50% 60% at 4% 100%, rgba(120,110,255,.20), transparent 70%)' } },
      { style: { left: 62, top: 58 + dy / 2, width: 84, height: 84, borderRadius: '50%', boxShadow: '0 0 0 3px rgba(243,210,127,.65), 0 10px 30px rgba(0,0,0,.35)' } },
      { tag: 'img', src: '/assets/icons/logo-2026.svg', style: { left: 64, top: 60 + dy / 2, width: 80, height: 80 } },
      T('justedit', { left: 162, top: 66 + dy / 2, fontFamily: '"LE Wordmark","Plus Jakarta Sans",sans-serif', fontSize: 58, fontWeight: 700, color: '#F5ECD9', letterSpacing: '-0.01em', lineHeight: 1.2 }),
      T('A Design Studio that runs on your device', { left: 64, top: 222 + dy / 2, width: 480, fontSize: 50, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-0.02em', color: '#fff' }),
      { style: { left: 64, top: 452 + dy / 2, width: 84, height: 6, borderRadius: 3, background: 'linear-gradient(90deg,#F3D27F,#D9A845)' } },
      T('Free  \u00B7  No account  \u00B7  Works offline', { left: 64, top: 492 + dy / 2, fontSize: 25, fontWeight: 600, color: 'rgba(245,236,217,.78)', letterSpacing: '0.01em' }),
      win('home', 690 + dx, 34 + dy, 640, { x: 0, y: 0, w: 2880, h: 1800 }, { rot: 4, r: 16 }),
      win('pdf', 560 + dx, 318 + dy, 470, FULL, { rot: -5, r: 14 }),
      win('studio', 770 + dx, 262 + dy, 500, FULL, { rot: 2, r: 14 }),
    ]
  };
}

const TARGETS = {
  og: { spec: () => brandCard(1200, 630), out: '.benchtmp/launch/og-launch.png', png: 300 /* the site card is scripts/screenshots.js (assets/icons/og.jpg) */ },
  github: { spec: () => brandCard(1280, 640), out: 'docs/launch/github-social.png', png: 1000 },
};


/* Product Hunt gallery, 1270 x 760: a headline top left, the real app big on the right and bottom, soft colour behind. */
function gallery(o) {
  const ink = o.ink || '#121017';
  return {
    w: 1270, h: 760, bg: o.bg, els: [
      { style: { left: 0, top: 0, width: 1270, height: 760, background: o.glow || 'none' } },
      { tag: 'img', src: '/assets/icons/logo-2026.svg', style: { left: 72, top: 60, width: 44, height: 44 } },
      T('justedit', { left: 128, top: 62, fontFamily: '"LE Wordmark","Plus Jakarta Sans",sans-serif', fontSize: 32, fontWeight: 700, color: o.brand || '#151D45', letterSpacing: '-0.01em', lineHeight: 1.3 }),
      { html: o.head, style: { left: 72, top: 150, width: 440, fontSize: o.headSize || 56, fontWeight: 800, lineHeight: 1.06, letterSpacing: '-0.025em', color: ink } },
      T(o.sub, { left: 72, top: o.subTop || 410, width: 420, fontSize: 24, fontWeight: 500, lineHeight: 1.38, color: o.subInk || 'rgba(18,16,23,.68)' }),
      T('Free  \u00B7  No account  \u00B7  Works offline', { left: 72, top: 682, fontSize: 20, fontWeight: 600, color: o.chip || 'rgba(18,16,23,.55)' }),
    ].concat(o.wins)
  };
}
const SOFT = (c) => '0 40px 80px -24px rgba(' + c + ',.45), 0 0 0 1px rgba(' + c + ',.10)';
const SOFT2 = (c) => '0 40px 80px -20px rgba(' + c + ',.5), 0 0 0 1px rgba(' + c + ',.12)';
const COUNTER = { x: 1660, y: 296, w: 980, h: 1380 };
Object.assign(TARGETS, {
  badge: { out: '.benchtmp/launch/badge.png', transparent: true, spec: () => ({ w: 76, h: 76, bg: 'transparent', els: [{ style: { left: 6, top: 6, width: 64, height: 64, borderRadius: '50%', boxShadow: '0 0 0 2.5px rgba(243,210,127,.9), 0 6px 16px rgba(10,14,40,.45)' } }, { tag: 'img', src: '/assets/icons/logo-2026.svg', style: { left: 6, top: 6, width: 64, height: 64 } }] }) },
  'gallery-hero': { out: 'docs/launch/ph/gallery-1-hero.jpg', spec: () => gallery({
    bg: 'linear-gradient(135deg,#E3EEFF 0%,#F1E8FB 55%,#FFE6EF 100%)',
    glow: 'radial-gradient(50% 60% at 90% 0%, rgba(255,255,255,.9), transparent 70%)',
    head: 'The Design Studio that <span style="color:#0B63E5">stays on your device.</span>', sub: 'Photos, PDFs and 30 tools in one private studio.',
    wins: [win('home', 560, 70, 820, FULL, { r: 18, shadow: SOFT('30,40,90') }),
           win('studio', 640, 430, 560, FULL, { rot: -2, r: 16, shadow: SOFT2('30,40,90') })] }) },
  'gallery-studio': { out: 'docs/launch/ph/gallery-2-studio.jpg', spec: () => gallery({
    bg: 'linear-gradient(135deg,#FFE9D6 0%,#FFD9E4 52%,#EBDDFB 100%)',
    glow: 'radial-gradient(50% 60% at 92% 4%, rgba(255,255,255,.85), transparent 70%)',
    head: 'Pick a template. <span style="color:#D6336C">Make it yours.</span>', headSize: 60, sub: 'Change the words and the photo, then download.',
    wins: [win('studio', 540, 70, 880, FULL, { r: 18, shadow: SOFT('90,30,60') }),
           win('cutout', 600, 440, 540, FULL, { rot: -3, r: 16, shadow: SOFT2('90,30,60') })] }) },
  'gallery-pdf': { out: 'docs/launch/ph/gallery-3-pdf.jpg', spec: () => gallery({
    bg: 'linear-gradient(135deg,#DDF4EE 0%,#E3F0FB 55%,#EDE7FB 100%)',
    glow: 'radial-gradient(50% 60% at 92% 4%, rgba(255,255,255,.85), transparent 70%)',
    head: 'Sign and merge PDFs, <span style="color:#0E7C6B">no upload.</span>', headSize: 58, sub: 'Draw a signature, combine files and save. It all happens on your device.',
    wins: [win('pdf', 560, 70, 840, FULL, { r: 18, shadow: SOFT('20,60,70') }),
           win('pdfhome', 600, 440, 520, FULL, { rot: -3, r: 16, shadow: SOFT2('20,60,70') })] }) },
  'gallery-privacy': { out: 'docs/launch/ph/gallery-4-privacy.jpg', spec: () => gallery({
    bg: NAVY, ink: '#fff', brand: '#F5ECD9', subInk: 'rgba(245,236,217,.82)', chip: 'rgba(245,236,217,.6)',
    glow: 'radial-gradient(55% 65% at 90% 0%, rgba(243,210,127,.28), transparent 65%), radial-gradient(45% 55% at 0% 100%, rgba(120,110,255,.22), transparent 70%)',
    head: 'Nothing leaves <span style="color:#F3D27F">your device.</span>', headSize: 62, sub: 'Watch the counter: zero requests to other sites while you edit.',
    wins: [win('studio', 560, 300, 700, FULL, { rot: 2, r: 16 }),
           win('privacy', 700, 60, 420, COUNTER, { rot: -2, r: 18, shadow: '0 40px 80px -20px rgba(0,0,0,.6), 0 0 0 1px rgba(255,255,255,.2)' })] }) },
});


/* Gallery 5 (tool pages, mixed themes) and gallery 6 (the same page in every theme). Shots come from shots-tools.js. */
const TOOLC = { x: 240, y: 0, w: 2400, h: 1500 };
const THEMEC = { x: 300, y: 0, w: 2280, h: 1750 };
const THEMES = [['aqua', 'Aqua'], ['clear', 'Clear'], ['lapis', 'Lapis'], ['graphite', 'Graphite'], ['paper', 'Paper'], ['contrast', 'Contrast'], ['lumen', 'Lumen'], ['folio', 'Folio']];
function themesSpec() {
  const cw = 283, ch = Math.round(cw * THEMEC.h / THEMEC.w), gap = 16, x0 = 44, y0 = 150, els = [
    { style: { left: 0, top: 0, width: 1270, height: 760, background: 'radial-gradient(50% 60% at 92% 0%, rgba(255,255,255,.9), transparent 70%)' } },
    { tag: 'img', src: '/assets/icons/logo-2026.svg', style: { left: 44, top: 38, width: 40, height: 40 } },
    T('justedit', { left: 96, top: 38, fontFamily: '"LE Wordmark","Plus Jakarta Sans",sans-serif', fontSize: 30, fontWeight: 700, color: '#151D45', letterSpacing: '-0.01em', lineHeight: 1.3 }),
    { html: 'Eight themes. <span style="color:#6A3DE8">Same tools.</span>', style: { left: 520, top: 30, width: 700, fontSize: 48, fontWeight: 800, letterSpacing: '-0.025em', color: '#121017', lineHeight: 1.1, textAlign: 'right' } },
    T('Pick a look in the menu. It stays on your device.', { left: 520, top: 92, width: 700, fontSize: 21, fontWeight: 500, color: 'rgba(18,16,23,.62)', textAlign: 'right' }),
  ];
  THEMES.forEach(([k, name], i) => {
    const x = x0 + (i % 4) * (cw + gap), y = y0 + Math.floor(i / 4) * (ch + 56);
    els.push(win('theme-' + k, x, y, cw, THEMEC, { r: 12, shadow: '0 18px 34px -14px rgba(30,30,70,.45), 0 0 0 1px rgba(30,30,70,.10)' }));
    els.push(T(name, { left: x, top: y + ch + 12, width: cw, textAlign: 'center', fontSize: 22, fontWeight: 700, color: '#151D45', letterSpacing: '-0.01em' }));
  });
  return { w: 1270, h: 760, bg: 'linear-gradient(135deg,#F6F1E6 0%,#ECEEF8 55%,#F3E9F5 100%)', els };
}
Object.assign(TARGETS, {
  'gallery-tools': { out: 'docs/launch/ph/gallery-5-tools.jpg', spec: () => gallery({
    bg: 'linear-gradient(135deg,#FFF3D8 0%,#FFE4EC 50%,#E4E6FF 100%)',
    glow: 'radial-gradient(50% 60% at 92% 4%, rgba(255,255,255,.85), transparent 70%)',
    head: 'Every small job, <span style="color:#6A3DE8">done on your device.</span>', headSize: 50, sub: '30 tools for photos, PDFs, text and code. Pick the look you like.',
    wins: [win('t-split', 60, 392, 420, TOOLC, { rot: -3, r: 14, shadow: SOFT('60,40,90') }),
           win('t-json', 470, 44, 410, TOOLC, { rot: 2, r: 14, shadow: SOFT('60,40,90') }),
           win('t-compress', 850, 96, 400, TOOLC, { rot: -2, r: 14, shadow: SOFT('60,40,90') }),
           win('t-words', 510, 340, 410, TOOLC, { rot: 2, r: 14, shadow: SOFT2('60,40,90') }),
           win('t-password', 850, 410, 390, TOOLC, { rot: -2, r: 14, shadow: SOFT2('60,40,90') })] }) },
  'gallery-themes': { out: 'docs/launch/ph/gallery-6-themes.jpg', spec: themesSpec },
});

/* Product video title and end cards, 1920 x 1080. */
function videoCard(o) {
  return { w: 1920, h: 1080, bg: NAVY, els: [
    { style: { left: 0, top: 0, width: 1920, height: 1080, background: 'radial-gradient(55% 65% at 80% 8%, rgba(243,210,127,.30), transparent 62%), radial-gradient(50% 60% at 6% 100%, rgba(120,110,255,.22), transparent 70%)' } },
    { style: { left: 840, top: 190, width: 240, height: 240, borderRadius: '50%', boxShadow: '0 0 0 6px rgba(243,210,127,.65), 0 24px 60px rgba(0,0,0,.45)' } },
    { tag: 'img', src: '/assets/icons/logo-2026.svg', style: { left: 846, top: 196, width: 228, height: 228 } },
    T('justedit', { left: 0, top: 470, width: 1920, textAlign: 'center', fontFamily: '"LE Wordmark","Plus Jakarta Sans",sans-serif', fontSize: 120, fontWeight: 700, color: '#F5ECD9', letterSpacing: '-0.01em', lineHeight: 1.2 }),
    T(o.line, { left: 360, top: 650, width: 1200, textAlign: 'center', fontSize: 58, fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.02em', color: '#fff' }),
    T(o.small, { left: 0, top: 860, width: 1920, textAlign: 'center', fontSize: 36, fontWeight: 600, color: 'rgba(245,236,217,.8)' }),
  ] };
}
Object.assign(TARGETS, {
  'video-intro': { out: '.benchtmp/launch/video-intro.png', spec: () => videoCard({ line: 'A Design Studio that runs on your device', small: 'Photos \u00B7 PDFs \u00B7 30 tools' }) },
  'video-outro': { out: '.benchtmp/launch/video-outro.png', spec: () => videoCard({ line: 'Free. No account. Works offline.', small: 'justedit.io' }) },
});


(async () => {
  const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(TARGETS);
  const b = await L.chromium.launch();
  for (const n of names) {
    const t = TARGETS[n]; if (!t) { console.log('skip', n); continue; }
    const spec = t.spec();
    const ctx = await b.newContext({ viewport: { width: spec.w, height: spec.h }, deviceScaleFactor: 1, serviceWorkers: 'block' });
    const p = await ctx.newPage();
    await p.goto(L.BASE + '/scripts/gen-media/scenes/launch.html', { waitUntil: 'networkidle' });
    await p.waitForSelector('body[data-ready]', { state: 'attached' });
    if (t.transparent) await p.addStyleTag({ content: 'html,body{background:transparent!important}' });
    await p.evaluate((s) => window.build(s), spec);
    const raw = path.join(TMP, n + '.png');
    await p.locator('#stage').screenshot({ path: raw, omitBackground: !!t.transparent });
    await ctx.close();
    const out = path.join(L.ROOT, t.out); fs.mkdirSync(path.dirname(out), { recursive: true });
    if (t.png) { const r = spawnSync('python', [path.join(__dirname, 'pngq.py'), raw, out, String(t.png)], { stdio: 'inherit' }); if (r.status) throw new Error('pngq failed'); }
    else if (/\.jpe?g$/.test(out)) L.ff(['-i', raw, '-q:v', '3', out]);
    else fs.copyFileSync(raw, out);
    console.log(n, '->', t.out, L.kb(out) + ' KB');
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
