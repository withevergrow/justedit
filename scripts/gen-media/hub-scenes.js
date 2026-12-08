/* The patchwork strip of the /photo/, /pdf/ and /tools/ tops (quilt.svg), and the first, SVG versions of their section
   scenes (now replaced by OpenAI renders and a Pixabay photo: scripts/gen-media/hub-scenes-ai.py). Drawn here as seeded SVG (nothing downloaded, nothing from an
   image model) and rendered to WebP (and AVIF for the two first-paint scenes) by headless Chromium:

     node scripts/gen-media/hub-scenes.js      writes assets/photos/pages/hub/scenes/<name>-{1920,960}.webp (+ .avif)

     meadow-day, meadow-dusk   rolling pastel hills of wildflowers under an empty sky (the /photo/ hero)
     riso-day, riso-night      a flat print-style landscape: cream cloud cut-outs, a tree, hedges, ploughed fields (/pdf/)
     clouds-day, clouds-dusk   big cumulus clouds over green hills (the studio sections)
     golden                    glowing sunset clouds with three birds (the dark listing band)
     dreamy                    soft out-of-focus blossoms at the edges of a pale blue sky (a soft listing band)
     blossom                   two flowering branches hanging from the top corners, on transparent (the closing section)
     quilt.svg                 a patchwork strip, kept as SVG (it repeats sideways)

   Every scene is composed on 1600 x 900 and leaves calm space where the page puts words; the page adds its own scrims.
   Colours are fixed (they are pictures). Seeds are fixed, so a re-run draws the same pictures. */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'assets/photos/pages/hub/scenes');
const W = 1600, H = 900;

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const f1 = (n) => Math.round(n * 10) / 10;

/* A smooth ridge: points along the width, joined by Catmull-Rom as cubic Béziers, closed to the bottom. */
function ridge(r, y0, amp, n, closeTo) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const x = -60 + (W + 120) * i / n; pts.push([x, y0 + (r() - 0.5) * 2 * amp]); }
  let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    d += ` C${f1(p1[0] + (p2[0] - p0[0]) / 6)} ${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)} ${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])} ${f1(p2[1])}`;
  }
  return { d: d + ` L${W + 60} ${closeTo || H + 20} L-60 ${closeTo || H + 20}Z`, pts };
}
const yAt = (pts, x) => { for (let i = 0; i < pts.length - 1; i++) if (x >= pts[i][0] && x <= pts[i + 1][0]) { const t = (x - pts[i][0]) / (pts[i + 1][0] - pts[i][0]); return pts[i][1] + (pts[i + 1][1] - pts[i][1]) * (t * t * (3 - 2 * t)); } return pts[0][1]; };
const grain = (id, o) => `<filter id="${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 ${o} 0"/></filter>`;
const svgDoc = (body, defs, bg) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice"><defs>${defs || ''}</defs>${bg ? `<rect width="${W}" height="${H}" fill="${bg}"/>` : ''}${body}</svg>`;

/* ---------- Meadow: layered hills, each sown with flowers along its slope ---------- */
function meadow(dusk) {
  const r = rng(dusk ? 211 : 112);
  const sky = dusk ? ['#0d1330', '#1d2450', '#3a3c6b'] : ['#dfeaf7', '#eef3f8', '#f8f3ec'];
  const layers = dusk
    ? [['#2c3060', '#3a3a6c', 0.9], ['#38405f', '#4b4a72', 1], ['#4a3f66', '#5c4a72', 1], ['#3c4a5a', '#4f5c62', 1], ['#2f3d45', '#3d4b4d', 1]]
    : [['#d8d3ec', '#e6e0f2', 0.85], ['#cfe0c4', '#dfe9d2', 1], ['#f1d3db', '#f6e2e6', 1], ['#f3e6bc', '#f7eed1', 1], ['#b9d2a6', '#cfe0bc', 1]];
  const flowers = dusk ? ['#a99bd8', '#d6a6c4', '#cfc6a0', '#8fb3c2', '#e6d9f2'] : ['#b9a4e6', '#f2a9bf', '#f7d36b', '#ffffff', '#9fc7e8', '#f4b48e'];
  let defs = `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">${sky.map((c, i) => `<stop offset="${i / (sky.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>` + grain('gr', dusk ? 0.06 : 0.05);
  defs += '<filter id="far"><feGaussianBlur stdDeviation="3"/></filter><filter id="mid"><feGaussianBlur stdDeviation="1.2"/></filter>';
  let body = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
  const tops = [470, 540, 610, 690, 790];
  layers.forEach(([a, b, op], i) => {
    const { d, pts } = ridge(r, tops[i], 34 + i * 6, 6 + i);
    defs += `<linearGradient id="h${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${b}"/><stop offset="0.35" stop-color="${a}"/><stop offset="1" stop-color="${a}"/></linearGradient><clipPath id="c${i}"><path d="${d}"/></clipPath>`;
    let dots = '';
    const n = 260 + i * 260, size = 1.6 + i * 1.3;
    for (let k = 0; k < n; k++) {
      const x = r() * W, top = yAt(pts, x), y = top + Math.pow(r(), 1.6) * (H - top);
      const c = flowers[Math.floor(r() * flowers.length)], s = size * (0.6 + r() * 0.9) * (1 + (y - top) / 500);
      dots += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(s)}" ry="${f1(s * 0.72)}" fill="${c}" opacity="${f1(0.55 + r() * 0.45)}"/>`;
    }
    let grass = '';
    for (let k = 0; k < 90 + i * 70; k++) {
      const x = r() * W, top = yAt(pts, x), y = top + Math.pow(r(), 1.4) * (H - top), l = 6 + i * 4 + r() * 8;
      grass += `<path d="M${f1(x)} ${f1(y)} q${f1((r() - 0.5) * 6)} ${f1(-l / 2)} ${f1((r() - 0.5) * 10)} ${f1(-l)}" stroke="${dusk ? '#56617a' : '#9db98a'}" stroke-width="${f1(0.8 + i * 0.3)}" fill="none" opacity="0.55"/>`;
    }
    body += `<g${i < 2 ? ' filter="url(#far)"' : i < 3 ? ' filter="url(#mid)"' : ''} opacity="${op}"><path d="${d}" fill="url(#h${i})"/><g clip-path="url(#c${i})">${grass}${dots}</g></g>`;
  });
  body += `<rect width="${W}" height="${H}" filter="url(#gr)"/>`;
  return svgDoc(body, defs);
}

/* ---------- Clouds over hills ---------- */
/* A cumulus: a flat, shaded base and many round puffs piled into a dome, lit from above, softly blurred. */
function cloud(r, cx, cy, w, h, light, shade, id) {
  let s = `<g filter="url(#soft)"><ellipse cx="${cx}" cy="${f1(cy + h * 0.3)}" rx="${f1(w * 0.5)}" ry="${f1(h * 0.2)}" fill="${shade}"/>`;
  const puffs = [];
  for (let i = 0; i < 46; i++) {
    const t = r(), x = cx + (t - 0.5) * w * 0.92, dome = Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.5) * 2, 2)));
    const rad = h * (0.14 + dome * 0.26) * (0.7 + r() * 0.6), y = cy + h * 0.18 - dome * h * 0.55 * r();
    puffs.push([y, `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rad)}" fill="url(#${id})"/>`]);
  }
  puffs.sort((a, b) => b[0] - a[0]).forEach((p) => { s += p[1]; });
  return s + '</g>';
}
function clouds(dusk) {
  const r = rng(dusk ? 404 : 303);
  const sky = dusk ? ['#141a3a', '#2b2f5e', '#5a4d78'] : ['#5f9be0', '#8fbdea', '#d4e8f8'];
  const light = dusk ? '#c9c3e6' : '#ffffff', shade = dusk ? '#55588a' : '#b8c9e0';
  let defs = `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">${sky.map((c, i) => `<stop offset="${i / 2}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  defs += `<radialGradient id="cl" cx="0.45" cy="0.3" r="0.75"><stop offset="0" stop-color="${light}"/><stop offset="0.6" stop-color="${light}"/><stop offset="1" stop-color="${shade}"/></radialGradient>`;
  defs += '<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="7"/></filter>' + grain('gr', 0.05);
  let body = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
  [[1180, 330, 760, 300], [360, 420, 640, 240], [820, 560, 1100, 260], [1450, 600, 520, 180]].forEach(([x, y, w, h]) => { body += cloud(r, x, y, w, h, light, shade, 'cl'); });
  const hills = dusk ? [['#26304a', '#35425a'], ['#1d2a38', '#2b3a44']] : [['#7fbf6a', '#a6d98c'], ['#5ea653', '#86c46f']];
  [[760, 30], [820, 26]].forEach(([y, a], i) => {
    const { d } = ridge(r, y, a, 5);
    defs += `<linearGradient id="g${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hills[i][1]}"/><stop offset="1" stop-color="${hills[i][0]}"/></linearGradient>`;
    body += `<path d="${d}" fill="url(#g${i})"/>`;
  });
  body += `<rect width="${W}" height="${H}" filter="url(#gr)"/>`;
  return svgDoc(body, defs);
}

/* ---------- Print-style landscape: flat shapes, a speckled print texture ---------- */
function riso(night) {
  const r = rng(night ? 909 : 808);
  const C = night
    ? { sky: '#1a2547', cloud: '#c9c2a8', tree: '#5b7fc4', hedge: '#c76a4a', field: '#2d4a3a', line: '#3f6150', far: '#24345a' }
    : { sky: '#79a9e6', cloud: '#f6eedb', tree: '#3d6fd0', hedge: '#f08a5d', field: '#a9c98e', line: '#8fb276', far: '#c7dcef' };
  let defs = `<filter id="tex" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="1" seed="3"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 ${night ? 0.1 : 0.16} -0.02"/></filter>`;
  let body = `<rect width="${W}" height="${H}" fill="${C.sky}"/>`;
  /* A paper cut-out cloud: overlapping circles of different sizes on a flat base. */
  const puff = (x, y, w, h) => {
    let p = `<rect x="${x}" y="${f1(y + h * 0.55)}" width="${w}" height="${f1(h * 0.45)}" rx="${f1(h * 0.22)}" fill="${C.cloud}"/>`;
    const n = 3 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, rad = h * (0.3 + Math.sin(t * Math.PI) * 0.35) * (0.85 + r() * 0.3); p += `<circle cx="${f1(x + t * w)}" cy="${f1(y + h - rad * 0.9)}" r="${f1(rad)}" fill="${C.cloud}"/>`; }
    return `<g>${p}</g>`;
  };
  [[160, 300, 260, 70], [560, 220, 200, 56], [980, 330, 300, 80], [1320, 250, 180, 50], [60, 520, 340, 90], [1130, 500, 420, 110]].forEach((c) => { body += puff(...c); });
  body += `<path d="M-20 650 C 300 600 500 640 800 615 S 1300 590 1620 630 L1620 920 L-20 920Z" fill="${C.far}"/>`;
  let hedge = '';
  for (let x = -20; x < W + 40; x += 22 + r() * 14) hedge += `<circle cx="${f1(x)}" cy="${f1(668 + r() * 10)}" r="${f1(16 + r() * 12)}" fill="${C.hedge}"/>`;
  body += hedge;
  body += `<path d="M-20 680 C 400 660 900 700 1620 670 L1620 920 L-20 920Z" fill="${C.field}"/>`;
  let lines = '';
  for (let i = 0; i < 9; i++) { const y = 700 + i * 24; lines += `<path d="M-20 ${y} C 400 ${y - 12 + i} 900 ${y + 14} 1620 ${y - 6}" stroke="${C.line}" stroke-width="${2 + i * 0.6}" fill="none"/>`; }
  body += lines;
  /* the tree: a round crown of stippled lobes on a short trunk */
  let tree = `<rect x="318" y="560" width="14" height="110" fill="${C.tree}"/>`;
  for (let i = 0; i < 26; i++) { const a = r() * Math.PI * 2, d = r() * 70; tree += `<circle cx="${f1(325 + Math.cos(a) * d * 1.2)}" cy="${f1(510 + Math.sin(a) * d * 0.8)}" r="${f1(26 + r() * 22)}" fill="${C.tree}"/>`; }
  body += tree;
  body += `<rect width="${W}" height="${H}" filter="url(#tex)"/>`;
  return svgDoc(body, defs);
}

/* ---------- Golden sunset clouds ---------- */
function golden() {
  const r = rng(505);
  let defs = '<radialGradient id="sun" cx="0.62" cy="0.55" r="0.75"><stop offset="0" stop-color="#ffd58a"/><stop offset="0.35" stop-color="#f2a24a"/><stop offset="0.7" stop-color="#9a4a3a"/><stop offset="1" stop-color="#3a1f2c"/></radialGradient>';
  defs += '<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>' + grain('gr', 0.07);
  let body = `<rect width="${W}" height="${H}" fill="url(#sun)"/>`;
  const tones = ['#ffe3a8', '#ffc978', '#f4a257', '#d9774a', '#9c4f45', '#6a3440'];
  for (let i = 0; i < 70; i++) {
    const x = r() * W, y = 120 + r() * 700, rx = 120 + r() * 260, ry = 40 + r() * 80, c = tones[Math.min(tones.length - 1, Math.floor((Math.abs(x - 990) / 900 + Math.abs(y - 500) / 600) * 3 + r() * 1.5))];
    body += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(rx)}" ry="${f1(ry)}" fill="${c}" opacity="${f1(0.35 + r() * 0.4)}" filter="url(#soft)"/>`;
  }
  const bird = (x, y, s, rot) => `<path transform="translate(${x} ${y}) rotate(${rot}) scale(${s})" d="M0 0 C 10 -14 26 -16 38 -6 C 30 -8 22 -4 16 4 C 22 2 30 4 34 10 C 24 8 14 8 6 12 C 4 8 2 4 0 0Z M16 4 C 4 -20 -18 -26 -36 -20 C -22 -14 -10 -6 0 0Z" fill="#fffaf0"/>`;
  body += bird(1180, 250, 1.6, -8) + bird(1320, 330, 1.1, 6) + bird(1080, 380, 0.8, -14);
  body += `<rect width="${W}" height="${H}" filter="url(#gr)"/>`;
  return svgDoc(body, defs);
}

/* ---------- Dreamy blossoms at the edges of a pale sky ---------- */
function flower(x, y, s, rot, petal, centre) {
  let p = '';
  for (let i = 0; i < 5; i++) p += `<ellipse cx="0" cy="${f1(-s * 0.55)}" rx="${f1(s * 0.38)}" ry="${f1(s * 0.6)}" fill="${petal}" transform="rotate(${i * 72})"/>`;
  return `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(rot)})">${p}<circle r="${f1(s * 0.18)}" fill="${centre}"/></g>`;
}
function dreamy() {
  const r = rng(606);
  let defs = '<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a9c8ee"/><stop offset="1" stop-color="#dbe9f7"/></linearGradient>';
  defs += '<filter id="b1" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="16"/></filter><filter id="b2" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6"/></filter>' + grain('gr', 0.05);
  let body = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
  const petals = ['#ffe3d4', '#ffd0c2', '#fff4ea', '#f8c6cf'];
  [[0, 'b1'], [1, 'b2']].forEach(([layer, f]) => {
    let g = '';
    for (let i = 0; i < (layer ? 9 : 14); i++) {
      const left = r() < 0.5, x = left ? r() * 380 : W - r() * 380, y = 80 + r() * 760, s = layer ? 70 + r() * 70 : 110 + r() * 120;
      g += `<path d="M${f1(x)} ${H + 40} C ${f1(x + (r() - 0.5) * 120)} ${f1((H + y) / 2)} ${f1(x + (r() - 0.5) * 80)} ${f1(y + 60)} ${f1(x)} ${f1(y)}" stroke="#7fa37a" stroke-width="${layer ? 4 : 7}" fill="none" opacity="0.7"/>`;
      g += flower(x, y, s, r() * 72, petals[Math.floor(r() * petals.length)], '#f2b36a');
    }
    body += `<g filter="url(#${f})" opacity="${layer ? 0.95 : 0.8}">${g}</g>`;
  });
  body += `<rect width="${W}" height="${H}" filter="url(#gr)"/>`;
  return svgDoc(body, defs);
}

/* ---------- Flowering branches from the top corners (transparent) ---------- */
function blossom() {
  const r = rng(707);
  let body = '';
  const branch = (x0, dir) => {
    let g = '', x = x0, y = -10;
    const pts = [[x, y]];
    for (let i = 0; i < 6; i++) { x += dir * (70 + r() * 50); y += 40 + r() * 45; pts.push([x, y]); }
    g += `<path d="M${pts.map((p) => f1(p[0]) + ' ' + f1(p[1])).join(' L')}" stroke="#5a3b35" stroke-width="12" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    for (let i = 1; i < pts.length; i++) {
      const [px, py] = pts[i], tx = px + dir * (30 + r() * 50), ty = py + 40 + r() * 50;
      g += `<path d="M${f1(px)} ${f1(py)} Q ${f1((px + tx) / 2)} ${f1(py + 6)} ${f1(tx)} ${f1(ty)}" stroke="#5a3b35" stroke-width="4" fill="none" stroke-linecap="round"/>`;
      for (let k = 0; k < 4; k++) {
        const fx = px + (tx - px) * r() + (r() - 0.5) * 30, fy = py + (ty - py) * r() + (r() - 0.5) * 30;
        g += flower(fx, fy, 22 + r() * 16, r() * 72, r() < 0.5 ? '#f7b8c8' : '#fbd6e0', '#e0607e');
      }
      if (r() < 0.6) g += `<ellipse cx="${f1(tx)}" cy="${f1(ty)}" rx="11" ry="5" fill="#7fae6a" transform="rotate(${f1(dir * 30)} ${f1(tx)} ${f1(ty)})"/>`;
    }
    return g;
  };
  body += branch(-20, 1) + branch(W + 20, -1);
  return svgDoc(body, '');
}

/* ---------- Patchwork strip (kept as SVG) ---------- */
function quilt() {
  const C = ['#2448f0', '#e8462a', '#0a8a5f', '#d27a00', '#6233e6', '#f2b8c8', '#ffd166', '#9fc7e8'];
  const r = rng(808), size = 48;
  let cells = '';
  for (let i = 0; i < 16; i++) {
    const x = i * size, a = C[Math.floor(r() * C.length)], b = C[Math.floor(r() * C.length)], c = '#fbf7ef', kind = i % 4;
    cells += `<rect x="${x}" y="0" width="${size}" height="${size}" fill="${c}"/>`;
    if (kind === 0) cells += `<path d="M${x} 0h${size / 2}v${size / 2}h-${size / 2}zM${x + size / 2} ${size / 2}h${size / 2}v${size / 2}h-${size / 2}z" fill="${a}"/>`;
    if (kind === 1) cells += `<path d="M${x + size / 2} 2 L${x + size - 2} ${size / 2} L${x + size / 2} ${size - 2} L${x + 2} ${size / 2}Z" fill="${a}"/><circle cx="${x + size / 2}" cy="${size / 2}" r="6" fill="${b}"/>`;
    if (kind === 2) cells += `<path d="M${x} 0 L${x + size} 0 L${x} ${size}Z" fill="${a}"/><path d="M${x + size} ${size} L${x + size} 0 L${x} ${size}Z" fill="${b}"/>`;
    if (kind === 3) cells += `<path d="M${x} 0 L${x + size / 2} ${size / 2} L${x} ${size}Z M${x + size} 0 L${x + size / 2} ${size / 2} L${x + size} ${size}Z" fill="${a}"/><path d="M${x} 0 L${x + size / 2} ${size / 2} L${x + size} 0Z" fill="${b}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${16 * size} ${size}" width="${16 * size}" height="${size}">${cells}</svg>`;
}

const SCENES = { 'meadow-day': () => meadow(false), 'meadow-dusk': () => meadow(true), 'riso-day': () => riso(false), 'riso-night': () => riso(true), 'clouds-day': () => clouds(false), 'clouds-dusk': () => clouds(true), golden, dreamy, blossom };
const AVIF = { 'meadow-day': 1, 'meadow-dusk': 1, 'riso-day': 1, 'riso-night': 1 };

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'quilt.svg'), quilt());
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const tmp = path.join(ROOT, '.benchtmp', 'scenes');
  fs.mkdirSync(tmp, { recursive: true });
  /* The scenes are now OpenAI renders and a Pixabay photo (hub-scenes-ai.py); by default only the patchwork strip is
     written here. Name a scene to redraw the SVG version (written as -1920/-960 files beside the others, unused). */
  const names = process.argv.slice(2);
  if (!names.length) { console.log('quilt.svg written'); return; }
  for (const name of names) {
    const svg = SCENES[name]();
    const clear = name === 'blossom';
    await page.setContent(`<html><body style="margin:0;background:${clear ? 'transparent' : '#fff'}">${svg.replace('<svg ', '<svg style="display:block;width:1920px;height:1080px" ')}</body></html>`);
    await page.waitForTimeout(300);
    const png = path.join(tmp, name + '.png');
    await page.screenshot({ path: png, omitBackground: clear, clip: { x: 0, y: 0, width: 1920, height: 1080 } });
    console.log('rendered', name);
  }
  await browser.close();
  /* WebP at 1920 and 960 (AVIF for the first-paint heroes), by Pillow. */
  const py = `
import sys, os
from PIL import Image
tmp, out, avif = sys.argv[1], sys.argv[2], set(sys.argv[3].split(','))
for n in sys.argv[4].split(','):
    im = Image.open(os.path.join(tmp, n + '.png'))
    im = im.convert('RGBA' if n == 'blossom' else 'RGB')
    for w in (1920, 960):
        x = im.resize((w, round(im.size[1] * w / im.size[0])), Image.LANCZOS)
        x.save(os.path.join(out, '%s-%d.webp' % (n, w)), 'WEBP', quality=(74 if w == 1920 else 72), method=6)
        if n in avif: x.save(os.path.join(out, '%s-%d.avif' % (n, w)), 'AVIF', quality=58)
        print(n, w, os.path.getsize(os.path.join(out, '%s-%d.webp' % (n, w))))
`;
  require('child_process').execFileSync('python', ['-c', py, tmp, OUT, Object.keys(AVIF).join(','), names.join(',')], { stdio: 'inherit' });
}
if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { SCENES, quilt };
