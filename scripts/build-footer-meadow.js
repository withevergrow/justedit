#!/usr/bin/env node
/* The footer meadow (le-footer.css): flat, risograph-style landscape art for the footer stage, drawn by this script so
   nothing is traced or downloaded. Writes assets/img/footer/meadow-<skin>-<mode>.svg (cream cloud cut-outs, a blossom
   tree and a blue tree, orange hedges, striped fields; the night versions add stars and a moon) and grass-edge.svg (the
   band of grass blades the copyright bar sits under). The sky itself is a CSS colour behind the transparent top of the art.
   Usage: node scripts/build-footer-meadow.js */
'use strict';
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, '..', 'assets/img/footer');
const W = 1600, H = 700;

const PAL = {
  'aqua-day': { cloud: '#FBF3E4', streak: '#78ACE0', far: '#B9CF8C', hedge: '#EE7A4A', hedge2: '#F59A62', field: '#93B266', stripe: '#F3EBD3', tree: '#5B8FD6', tree2: '#4A7CC4', bloom: '#F4A6BA', bloom2: '#E7849E', trunk: '#7A5640', flower: '#FFF8EC', flower2: '#F4A6BA' },
  'aqua-night': { cloud: '#3A4479', streak: '#1E2756', far: '#34503F', hedge: '#8E4A34', hedge2: '#A35A3E', field: '#2F4B38', stripe: '#41614A', tree: '#2D467E', tree2: '#25396A', bloom: '#8C5A86', bloom2: '#74496F', trunk: '#3E2C26', flower: '#D9D2F0', flower2: '#B98AB5', stars: '#F6F0DA' },
  'lapis-day': { cloud: '#F6EFDF', streak: '#4468B0', far: '#9DB98A', hedge: '#D99A3E', hedge2: '#E6B25C', field: '#7EA06A', stripe: '#EFE6CC', tree: '#2F4F96', tree2: '#263F7C', bloom: '#F2B8A8', bloom2: '#DE9583', trunk: '#6A4A36', flower: '#FFF8EA', flower2: '#E6B25C' },
  'lapis-night': { cloud: '#28325E', streak: '#121A3C', far: '#2C4536', hedge: '#7D6430', hedge2: '#937638', field: '#273F31', stripe: '#385443', tree: '#1F2F5E', tree2: '#18264E', bloom: '#6E5470', bloom2: '#5A445D', trunk: '#35281F', flower: '#E9DDB4', flower2: '#B8964E', stars: '#F2E6C0' }
};

/* Seeded random, so the art is the same on every run. */
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const f = (n) => String(Math.round(n * 10) / 10);

/* A cloud: a flat bottom and a row of round bumps on top, like a paper cut-out. */
function cloud(x, y, w, h, r, fill) {
  const n = Math.max(4, Math.round(w / (h * 0.7)));
  let d = 'M' + f(x) + ' ' + f(y);
  const step = w / n;
  for (let i = 0; i < n; i++) {
    const bh = h * (0.32 + r() * 0.42) * (i === 0 || i === n - 1 ? 0.7 : 1);
    const x1 = x + step * (i + 1);
    d += ' C' + f(x + step * i + step * 0.05) + ' ' + f(y - bh) + ' ' + f(x1 - step * 0.05) + ' ' + f(y - bh) + ' ' + f(x1) + ' ' + f(y);
  }
  return '<path d="' + d + 'Z" fill="' + fill + '"/>';
}
/* A long cloud wisp: a thin lens. */
function wisp(x, y, w, t, fill) { return '<path d="M' + f(x) + ' ' + f(y) + ' Q' + f(x + w / 2) + ' ' + f(y - t * 2) + ' ' + f(x + w) + ' ' + f(y + t * 0.6) + ' Q' + f(x + w / 2) + ' ' + f(y - t * 0.3) + ' ' + f(x) + ' ' + f(y) + 'Z" fill="' + fill + '"/>'; }
/* A bumpy band (hedge, foliage): circles along a line. */
function bumps(r, x0, x1, y, rad, fill, jitter) {
  let s = '';
  for (let x = x0; x < x1; x += rad * (0.8 + r() * 0.5)) s += '<circle cx="' + f(x) + '" cy="' + f(y + (r() - 0.5) * jitter) + '" r="' + f(rad * (0.7 + r() * 0.5)) + '"/>';
  return '<g fill="' + fill + '">' + s + '</g>';
}
/* A tree: a trunk and a canopy of overlapping circles in two tones, with dots of blossom. */
function tree(r, cx, base, size, p, bloom) {
  let s = '<path d="M' + f(cx - size * 0.06) + ' ' + f(base) + ' L' + f(cx - size * 0.03) + ' ' + f(base - size * 0.55) + ' L' + f(cx + size * 0.03) + ' ' + f(base - size * 0.55) + ' L' + f(cx + size * 0.07) + ' ' + f(base) + 'Z" fill="' + p.trunk + '"/>';
  const c1 = bloom ? p.bloom : p.tree, c2 = bloom ? p.bloom2 : p.tree2;
  let g1 = '', g2 = '';
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * size * 0.42;
    const x = cx + Math.cos(a) * d * 1.15, y = base - size * 0.78 + Math.sin(a) * d * 0.8, rr = size * (0.12 + r() * 0.1);
    const cc = '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(rr) + '"/>'; if (i % 3) g1 += cc; else g2 += cc;
  }
  s += '<g fill="' + c2 + '">' + g2 + '</g><g fill="' + c1 + '">' + g1 + '</g>';
  if (bloom) {
    let dots = '';
    for (let i = 0; i < 22; i++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * size * 0.46; dots += '<circle cx="' + f(cx + Math.cos(a) * d * 1.15) + '" cy="' + f(base - size * 0.78 + Math.sin(a) * d * 0.8) + '" r="' + f(2 + r() * 2.5) + '"/>'; }
    s += '<g fill="' + p.flower + '" opacity=".85">' + dots + '</g>';
  }
  return s;
}

function meadow(key) {
  const p = PAL[key], r = rng(20261126);
  const night = /night/.test(key);
  let s = '';
  if (night) {
    let st = '';
    for (let i = 0; i < 70; i++) st += '<circle cx="' + f(r() * W) + '" cy="' + f(r() * 300) + '" r="' + f(0.8 + r() * 1.6) + '"/>';
    s += '<g fill="' + p.stars + '" opacity=".8">' + st + '</g>';
    s += '<circle cx="1330" cy="120" r="34" fill="' + p.stars + '"/><circle cx="1346" cy="110" r="30" fill="' + p.streak + '"/>';
  }
  /* high wisps */
  s += wisp(150, 250, 220, 10, p.cloud) + wisp(520, 300, 90, 6, p.cloud) + wisp(1120, 270, 160, 8, p.cloud) + wisp(1380, 330, 120, 7, p.cloud);
  /* the cloud bank: a few big cut-outs, then the sky-coloured streaks cut across them */
  s += cloud(-40, 520, 560, 150, r, p.cloud) + cloud(380, 540, 420, 110, r, p.cloud) + cloud(760, 520, 520, 170, r, p.cloud) + cloud(1180, 530, 480, 140, r, p.cloud);
  s += '<rect x="-10" y="500" width="' + (W + 20) + '" height="80" fill="' + p.cloud + '"/>';
  s += wisp(140, 470, 260, 7, p.streak) + wisp(900, 455, 300, 8, p.streak) + wisp(1300, 480, 200, 6, p.streak) + wisp(560, 500, 180, 5, p.streak);
  /* far hills */
  s += '<path d="M0 575 C220 548 420 560 640 572 C900 586 1120 552 1360 560 C1480 564 1560 570 1600 574 L1600 700 L0 700Z" fill="' + p.far + '"/>';
  /* trees on the far hills */
  s += tree(r, 250, 590, 190, p, true) + tree(r, 1410, 584, 140, p, false);
  /* hedges */
  s += bumps(r, -20, 700, 598, 18, p.hedge2, 10) + bumps(r, 860, 1640, 592, 20, p.hedge2, 12);
  s += bumps(r, -20, 680, 606, 15, p.hedge, 8) + bumps(r, 880, 1640, 600, 17, p.hedge, 10);
  /* the field, with furrows that sweep toward the middle */
  s += '<path d="M0 604 C300 598 620 606 800 612 C1000 606 1300 596 1600 600 L1600 700 L0 700Z" fill="' + p.field + '"/>';
  let fur = '';
  for (let i = 0; i < 9; i++) {
    const y0 = 618 + i * 10;
    fur += '<path d="M' + f(-40 - i * 30) + ' ' + f(y0 + i * 6) + ' Q 420 ' + f(y0 - 4) + ' 810 ' + f(y0 + 2 + i * 2) + '" stroke="' + p.stripe + '" stroke-width="' + f(2 + i * 0.7) + '" fill="none" stroke-linecap="round" opacity=".55"/>';
    fur += '<path d="M' + f(W + 40 + i * 30) + ' ' + f(y0 + i * 5) + ' Q 1180 ' + f(y0 - 6) + ' 790 ' + f(y0 + 3 + i * 2) + '" stroke="' + p.stripe + '" stroke-width="' + f(2 + i * 0.7) + '" fill="none" stroke-linecap="round" opacity=".55"/>';
  }
  s += fur;
  /* flowers in the grass */
  let fl = '', fl2 = '';
  for (let i = 0; i < 46; i++) {
    const x = r() * W, y = 622 + r() * 72;
    if (x > 620 && x < 980 && y < 676) continue; /* the pet's patch stays clear */
    const ff = '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(2.2 + r() * 2.4) + '"/>'; if (i % 3) fl += ff; else fl2 += ff;
  }
  s += '<g fill="' + p.flower + '">' + fl + '</g><g fill="' + p.flower2 + '">' + fl2 + '</g>';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMax slice">' + s + '</svg>\n';
}

/* The grass edge: a band of rounded cartoon grass blades in the meadow's greens (sampled from the footer scene's meadow),
   with the copyright bar tucked under it. 256 px tile, seamless across its left and right edges. */
function grassEdge() {
  const W2 = 256, H2 = 64, base = 44, r = rng(11);
  const C = ['#A9D845', '#95CB37', '#B9DE4C'], LINE = '#679D1E';
  let blades = '';
  const xs = [];
  for (let x = 4; x < W2; x += 9 + r() * 6) xs.push(x);
  const one = (x, h, lean, fill) => {
    const w = 7 + r() * 4, tipX = x + lean, tipY = base - h;
    return '<path d="M' + f(x - w / 2) + ' ' + (base + 2) + ' C' + f(x - w / 2) + ' ' + f(base - h * 0.45) + ' ' + f(tipX - 2) + ' ' + f(tipY + 6) + ' ' + f(tipX) + ' ' + f(tipY) +
      ' C' + f(tipX + 2) + ' ' + f(tipY + 6) + ' ' + f(x + w / 2) + ' ' + f(base - h * 0.45) + ' ' + f(x + w / 2) + ' ' + (base + 2) + 'Z" fill="' + fill + '" stroke="' + LINE + '" stroke-width="1.6" stroke-linejoin="round"/>';
  };
  xs.forEach((x, i) => {
    const h = 18 + r() * 24, lean = (r() - 0.5) * 12, fill = C[i % 3];
    blades += one(x, h, lean, fill);
    if (x < 20) blades += one(x + W2, h, lean, fill);
    if (x > W2 - 20) blades += one(x - W2, h, lean, fill);
  });
  /* the band under the blades, a soft lighter rim along its top, and a darker lip where it meets the bar */
  const band = '<rect x="0" y="' + base + '" width="' + W2 + '" height="' + (H2 - base) + '" fill="#95CB37"/>' +
    '<rect x="0" y="' + (H2 - 4) + '" width="' + W2 + '" height="4" fill="#7DB52E"/>';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W2 + ' ' + H2 + '" width="' + W2 + '" height="' + H2 + '">' + band + blades + '</svg>\n';
}

fs.mkdirSync(OUT, { recursive: true });
const wrote = [];
for (const k of Object.keys(PAL)) { fs.writeFileSync(path.join(OUT, 'meadow-' + k + '.svg'), meadow(k)); wrote.push('meadow-' + k + '.svg'); }
fs.writeFileSync(path.join(OUT, 'grass-edge.svg'), grassEdge());
wrote.push('grass-edge.svg');
for (const old of ['quilt-day.svg', 'quilt-night.svg']) if (fs.existsSync(path.join(OUT, old))) fs.unlinkSync(path.join(OUT, old));
for (const w of wrote) console.log(w, fs.statSync(path.join(OUT, w)).size);
