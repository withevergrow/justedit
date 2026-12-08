#!/usr/bin/env node
/* Pictures for the SVG Shape Generator landing page, all drawn by our own shape engine (assets/js/le-shapes.js):
   - assets/photos/shapes/art/<id>.webp       36 floating shapes with a soft lit finish and shadow (hero depth scene)
   - assets/photos/shapes/mixes/<id>.webp     the 12 style mixes
   - assets/photos/shapes/families/<id>.webp  one card per family (its first preset)
   - assets/photos/shapes/bg/<id>.svg         section backgrounds (vector, tiny)
   - assets/data/shapes/art.json              what was made, with sizes
   Rendered in headless Chromium (Playwright): the SVG is drawn to a canvas and saved as WebP, transparent where empty.
   Run from the repo root:  node scripts/gen-media/shape-art.js */
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'assets', 'photos', 'shapes');
global.window = global;
require(path.join(ROOT, 'assets/js/le-shapes-cool.js'));
require(path.join(ROOT, 'assets/js/le-shapes.js'));
const S = global.LE.shapes;

/* Shade a hex colour: k > 0 lighter, k < 0 darker. */
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
}
const C = { cobalt: '#2B50D6', coral: '#FF6B5B', sun: '#FFC145', mint: '#3FC29A', violet: '#7B5CFF', pink: '#FF7AC6', teal: '#17B5B0', navy: '#1B2B6B', orange: '#FF8A3D', lilac: '#B9A6FF', sky: '#6EC1FF' };
const ART = [
  ['star-gold', 'star', { points: 5, inner: 0.5, round: 0.35 }, 'sun'], ['burst-coral', 'star', { points: 18, inner: 0.78, round: 0.3 }, 'coral'],
  ['squircle-violet', 'squircle', { n: 4 }, 'violet'], ['sparkle-sun', 'squircle', { n: 0.7, rotate: 45 }, 'sun'],
  ['flower-pink', 'flower', { petals: 6, depth: 0.6, soft: 1.3, layers: 1, centre: 0 }, 'pink'], ['scallop-mint', 'flower', { petals: 12, depth: 0.15, soft: 1, layers: 1, centre: 0 }, 'mint'],
  ['clover-teal', 'flower', { petals: 4, depth: 0.9, soft: 0.6, layers: 1, centre: 0 }, 'teal'], ['starfish-orange', 'superformula', { m: 5, n1: 0.7, n2: 1.1, n3: 1.1 }, 'orange'],
  ['cloud-sky', 'superformula', { m: 8, n1: 3, n2: 0.6, n3: 0.6 }, 'sky'], ['hexstar-lilac', 'superformula', { m: 6, n1: 6, n2: 9, n3: 9 }, 'lilac'],
  ['gear-cobalt', 'gear', { teeth: 12, hole: 0.28 }, 'cobalt'], ['rose-coral', 'rose', { n: 5, d: 1, offset: 0.5 }, 'coral'],
  ['rose-violet', 'rose', { n: 4, d: 1, offset: 0.25 }, 'violet'], ['blob-mint', 'blob', { points: 6, wobble: 0.35 }, 'mint', 14],
  ['blob-sun', 'blob', { points: 5, wobble: 0.5 }, 'sun', 3], ['drops-pink', 'metaballs', { balls: 5, size: 1.2, spread: 0.7 }, 'pink', 6],
  ['quarter-cobalt', 'pieces', { piece: 'quarter', count: 1 }, 'cobalt'], ['arch-coral', 'pieces', { piece: 'arch', count: 1 }, 'coral'],
  ['dome-sun', 'pieces', { piece: 'half', count: 1, turn: 2 }, 'sun'], ['leaf-mint', 'pieces', { piece: 'leaf', count: 1 }, 'mint'],
  ['drop-violet', 'pieces', { piece: 'drop', count: 1 }, 'violet'], ['pill-orange', 'pieces', { piece: 'pill', count: 1, turn: 1 }, 'orange'],
  ['ring-teal', 'pieces', { piece: 'ring', count: 1 }, 'teal'], ['cool-ellipse5-sky', 'cool', { shape: 'ellipse-5' }, 'sky'],
  ['cool-flower-violet', 'cool', { shape: 'flower-3' }, 'violet'], ['cool-swirl-sun', 'cool', { shape: 'moon-1' }, 'sun'],
  ['cool-wheel-coral', 'cool', { shape: 'wheel-1' }, 'coral'], ['cool-abstract-mint', 'cool', { shape: 'misc-2' }, 'mint'],
  ['cool-polygon-pink', 'cool', { shape: 'polygon-3' }, 'pink'], ['cool-ellipse-sky', 'cool', { shape: 'ellipse-3' }, 'sky'],
  ['cool-triangle-orange', 'cool', { shape: 'triangle-4' }, 'orange'], ['cool-flower-lilac', 'cool', { shape: 'flower-7' }, 'lilac'],
  ['cool-moon-teal', 'cool', { shape: 'moon-5' }, 'teal'], ['snowflake-sky', 'fractal', { type: 'koch', iter: 4 }, 'sky'],
  ['cool-abstract-coral', 'cool', { shape: 'misc-3' }, 'coral'], ['pinwheel-teal', 'star', { points: 8, inner: 0.42, round: 0.12, twist: 22 }, 'teal']
];
/* A soft clay finish: a light from the top left (specular on a blurred height map), then a long soft shadow. */
const LIT = '<filter id="lit" x="-25%" y="-25%" width="150%" height="160%" color-interpolation-filters="sRGB">' +
  '<feGaussianBlur in="SourceAlpha" stdDeviation="16" result="b"/>' +
  '<feSpecularLighting in="b" surfaceScale="7" specularConstant="0.85" specularExponent="18" lighting-color="#FFFFFF" result="s"><fePointLight x="-300" y="-500" z="900"/></feSpecularLighting>' +
  '<feComposite in="s" in2="SourceAlpha" operator="in" result="si"/>' +
  '<feComposite in="SourceGraphic" in2="si" operator="arithmetic" k1="0" k2="1" k3="0.5" k4="0" result="lit"/>' +
  '<feGaussianBlur in="SourceAlpha" stdDeviation="26" result="sh"/><feOffset in="sh" dx="14" dy="40" result="so"/>' +
  '<feFlood flood-color="#0A1030" flood-opacity="0.3"/><feComposite in2="so" operator="in" result="shadow"/>' +
  '<feMerge><feMergeNode in="shadow"/><feMergeNode in="lit"/></feMerge></filter>';
function litSvg(spec) {
  const r = S.render(spec, { noBg: true }), [x, y, w, h] = r.vb, m = Math.max(w, h) * 0.16;
  const vb = [x - m, y - m, w + 2 * m, h + 2 * m + m * 0.4];
  return { svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb.join(' ') + '"><defs>' + LIT + '</defs><g filter="url(#lit)">' + r.inner + '</g></svg>', w: vb[2], h: vb[3] };
}

async function main() {
  ['art', 'mixes', 'families', 'bg'].forEach((d) => fs.mkdirSync(path.join(OUT, d), { recursive: true }));
  fs.mkdirSync(path.join(ROOT, 'assets', 'data', 'shapes'), { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent('<!doctype html><body></body>');
  /* draw an SVG to a canvas of the given longest side and return WebP bytes */
  const toWebp = (svg, size, q) => page.evaluate(async ({ svg, size, q }) => {
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await img.decode();
    const k = size / Math.max(img.naturalWidth, img.naturalHeight), c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/webp', q);
    return { b64: url.slice(url.indexOf(',') + 1), w: c.width, h: c.height };
  }, { svg, size, q });
  const manifest = { art: [], mixes: [], families: [], bg: [] };
  const write = async (dir, id, svg, size, q) => {
    const r = await toWebp(svg, size, q || 0.86);
    const file = path.join(OUT, dir, id + '.webp');
    fs.writeFileSync(file, Buffer.from(r.b64, 'base64'));
    return { id, img: 'assets/photos/shapes/' + dir + '/' + id + '.webp', w: r.w, h: r.h, bytes: fs.statSync(file).size };
  };

  for (const [id, family, p, col, seed] of ART) {
    const base = C[col];
    const spec = S.spec(family, { p, seed: seed || 7, style: { fill: 'linear', angle: 150, colors: [shade(base, 0.28), base, shade(base, -0.22), base], strokeOn: false, bgOn: false } });
    if (family === 'fractal') spec.style.strokeOn = false;
    const L = litSvg(spec);
    const it = await write('art', id, L.svg, 520, 0.84);
    manifest.art.push(Object.assign(it, { family, name: S.byId[family].name, colour: col }));
  }
  for (const m of S.mixes) {
    const it = await write('mixes', m.id, S.svg(m.mix), 900, 0.84);
    manifest.mixes.push(Object.assign(it, { name: m.name, note: m.note }));
  }
  for (const F of S.families) {
    const pr = S.presets.find((p) => p.family === F.id);
    const spec = pr ? S.presetSpec(pr) : S.spec(F.id);
    spec.style.bgOn = true;
    const it = await write('families', F.id, S.svg(spec), 560, 0.84);
    manifest.families.push(Object.assign(it, { name: F.name, group: F.group, preset: pr ? pr.id : null, eq: F.eq }));
  }
  /* Section backgrounds: vector, drawn once, quiet enough to carry text panels */
  const BG = [
    ['tiles-cobalt', S.spec('tiles', { p: { cols: 9, rows: 5, set: 'bauhaus', big: 0.3, backs: 0.3, gap: 0, density: 0.9 }, seed: 21, style: { palette: 'cobalt', fill: 'palette', bgOn: true } })],
    ['topo-night', S.spec('topo', { p: { levels: 16, scale: 1.3, detail: 3, shape: 'square' }, seed: 17, style: { fill: 'none', strokeOn: true, stroke: '#2A3170', sw: 2, bgOn: true, bg: '#0F1024' } })],
    ['phyllo-dusk', S.spec('phyllotaxis', { p: { count: 900, size: 0.55, growth: 0.3, bands: 'rings' }, style: { fill: 'palette', colors: ['#3B2A6B', '#5B3F8C', '#2C2257', '#7A4FB0'], bgOn: true, bg: '#1A1233' } })],
    ['waves-sand', S.spec('interference', { p: { sources: 3, wave: 0.1, spacing: 0.55, shape: 'square' }, style: { fill: 'solid', colors: ['#EFE3CF', '#EFE3CF', '#EFE3CF', '#EFE3CF'], bgOn: true, bg: '#F6EEDF' } })],
    ['moire-ink', S.spec('moire', { p: { type: 'circles', count: 60, offset: 0.14 }, style: { fill: 'none', strokeOn: true, stroke: '#E4E4EA', sw: 1.4, bgOn: true, bg: '#FFFFFF' } })],
    ['quarters-clay', S.spec('pieces', { p: { piece: 'quarter', count: 100, turn: 'shuffle', colour: 'shuffle', gap: 0 }, seed: 9, style: { fill: 'palette', colors: ['#F3D9C4', '#EDCBB0', '#F7E6D6', '#E9BFA0'], bgOn: true, bg: '#F8EBDD' } })]
  ];
  for (const [id, spec] of BG) {
    const svg = S.svg(spec);
    fs.writeFileSync(path.join(OUT, 'bg', id + '.svg'), svg);
    manifest.bg.push({ id, img: 'assets/photos/shapes/bg/' + id + '.svg', bytes: Buffer.byteLength(svg) });
  }
  await browser.close();
  fs.writeFileSync(path.join(ROOT, 'assets', 'data', 'shapes', 'art.json'), JSON.stringify(manifest, null, 1));
  const total = [].concat(manifest.art, manifest.mixes, manifest.families, manifest.bg).reduce((n, x) => n + x.bytes, 0);
  console.log('art ' + manifest.art.length + ', mixes ' + manifest.mixes.length + ', families ' + manifest.families.length + ', backgrounds ' + manifest.bg.length + '; ' + (total / 1024).toFixed(0) + ' KB in all');
}
main().catch((e) => { console.error(e); process.exit(1); });
