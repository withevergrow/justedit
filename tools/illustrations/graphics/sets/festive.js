'use strict';
/* Festivals & occasions: drawn for JustEdit (tools/illustrations/graphics/kit.js). Objects and symbols only, no figures.
   Flat vector with tonal shading, light from the top left. */
const K = require('../kit');
const { svg, path, rect, circle, ellipse, line, g, poly, shade, mix, PAL, star, softStar, smooth, sagPoints, sagPath, stroke, tr, rot, around, mirrorX, polar, f, pt, rrect, rng } = K;

const items = [];
const add = (id, title, tags, s) => items.push({ id: 'gx-fst-' + id, title, tags, svg: s });

/* ---------------------------------------------------------------- local helpers */
const stopsOf = (list) => list.map(s => '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] != null ? ' stop-opacity="' + s[2] + '"' : '') + '/>').join('');
const lgrad = (id, x1, y1, x2, y2, list) => '<linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + f(x1) + '" y1="' + f(y1) + '" x2="' + f(x2) + '" y2="' + f(y2) + '">' + stopsOf(list) + '</linearGradient>';
const rgradBB = (id, list) => '<radialGradient id="' + id + '">' + stopsOf(list) + '</radialGradient>';
const rgrad = (id, cx, cy, r, list) => '<radialGradient id="' + id + '" gradientUnits="userSpaceOnUse" cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(r) + '">' + stopsOf(list) + '</radialGradient>';
const defs = (s) => '<defs>' + s + '</defs>';
const clipDef = (id, d) => '<clipPath id="' + id + '"><path d="' + d + '"/></clipPath>';
const clip = (id, body) => g(body, { 'clip-path': 'url(#' + id + ')' });
const url = (id) => 'url(#' + id + ')';
const vb = (x, y, w, h, body) => svg(w, h, body, [x, y, w, h].map(f).join(' '));
/* point on a cubic Bézier */
const bz = (a, b, c, d, t) => { const u = 1 - t; return [u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]]; };
/* polished brass: a horizontal metallic sweep, lit on the left */
const brass = (id, x0, x1) => lgrad(id, x0, 0, x1, 0, [[0, '#b7801a'], [0.18, '#f6cf63'], [0.34, '#ffe9a8'], [0.52, '#f2b632'], [0.8, '#c48a1c'], [1, '#9c6a10']]);
/* mirror a right-hand outline (top to bottom) into a closed symmetric path around x = cx */
function lathe(cx, pts, k) {
  const right = pts.map(p => [cx + p[0], p[1]]), left = pts.slice().reverse().map(p => [cx - p[0], p[1]]);
  return smooth(right, false, k) + smooth(left, false, k).replace(/^M/, 'L') + 'Z';
}
/* a leaf along +x from the origin: length len, half width w, bend bends the tip */
function leafD(len, w, bend) {
  bend = bend || 0;
  return 'M0 0C' + pt(len * 0.25, -w * 1.1) + ' ' + pt(len * 0.7, -w * 0.9 + bend) + ' ' + pt(len, bend) + 'C' + pt(len * 0.7, w * 0.8 + bend) + ' ' + pt(len * 0.25, w * 1.05) + ' 0 0Z';
}
function leaf(len, w, c, bend) {
  bend = bend || 0;
  const half = 'M0 0C' + pt(len * 0.25, -w * 1.1) + ' ' + pt(len * 0.7, -w * 0.9 + bend) + ' ' + pt(len, bend) + 'Q' + pt(len * 0.5, bend * 0.6) + ' 0 0Z';
  return path(leafD(len, w, bend), shade(c, -9)) + path(half, shade(c, 5)) + stroke('M' + pt(len * 0.06, 0) + 'Q' + pt(len * 0.5, bend * 0.6) + ' ' + pt(len * 0.92, bend * 0.97), shade(c, 18), Math.max(1.5, w * 0.12), { opacity: 0.8 });
}

/* a candle-like flame: rounded bottom at (cx, by), tip h above, leaning slightly right */
function tear(cx, by, w, h, lean) {
  lean = lean || 0;
  return 'M' + pt(cx, by) + 'C' + pt(cx - w * 0.74, by) + ' ' + pt(cx - w * 0.56, by - h * 0.46) + ' ' + pt(cx + lean, by - h) +
    'C' + pt(cx + w * 0.42 + lean * 0.3, by - h * 0.52) + ' ' + pt(cx + w * 0.74, by) + ' ' + pt(cx, by) + 'Z';
}
function flame(id, x, y, h, glow) {
  const w = h * 0.54;
  let s = '';
  if (glow !== false) { const k = glow || 1; s += defs(rgradBB(id, [[0, '#ffd23f', 0.6], [0.45, '#ffc53d', 0.22], [1, '#ffc53d', 0]])) + ellipse(x, y - h * 0.44, h * 0.6 * k, h * 0.74 * k, url(id)); }
  s += path(tear(x, y, w, h, h * 0.07), '#f77f00');
  s += path(tear(x, y - h * 0.02, w * 0.7, h * 0.74, h * 0.05), '#fcbf49');
  s += path(tear(x, y - h * 0.04, w * 0.38, h * 0.42, h * 0.02), '#fff4d6');
  return s;
}

/* ---------------------------------------------------------------- Diwali */
/* the clay diya: rim centre at 0,0, spout tip at the right (128,-14), bottom at y 64 */
const DIYA_RIM = 'M128 -14C95 -20 60 -26 5 -26C-60 -26 -105 -18 -105 0C-105 18 -60 26 5 26C60 26 95 4 128 -14Z';
const DIYA_BODY = 'M-105 0C-105 18 -60 26 5 26C60 26 95 4 128 -14C110 20 60 64 0 64C-62 64 -105 36 -105 0Z';
const FRONT = [[[-105, 0], [-105, 18], [-60, 26], [5, 26]], [[5, 26], [60, 26], [95, 4], [128, -14]]];
function frontAt(u, dy) { const seg = u < 0.5 ? FRONT[0] : FRONT[1], t = u < 0.5 ? u * 2 : (u - 0.5) * 2; const p = bz(seg[0], seg[1], seg[2], seg[3], t); return [p[0], p[1] + dy]; }
function diya(sfx, c, deco, rimC) {
  const lt = shade(c, 10), dk = shade(c, -11), dd = shade(c, -20);
  rimC = rimC || shade(c, 14);
  let s = defs(clipDef('db' + sfx, DIYA_BODY));
  s += ellipse(4, 70, 84, 8, '#1f2430', { opacity: 0.13 });
  s += path('M-30 54L30 54L26 70L-26 70Z', dd);
  s += path(DIYA_BODY, c);
  let sh = path('M128 -14L128 66L-40 66C10 60 70 40 128 -14Z', dk) + path('M-60 66C0 66 60 50 128 -14L128 66Z', dd, { opacity: 0.55 });
  if (deco) {
    const gold = '#f7c548';
    let d = '';
    for (let i = 0; i <= 60; i++) { const p = frontAt(0.06 + i * 0.86 / 60, 9); d += (i ? 'L' : 'M') + pt(p[0], p[1]); }
    sh += stroke(d, gold, 4.5);
    for (let i = 0; i < 11; i++) { const p = frontAt(0.1 + i * 0.075, 20); sh += circle(p[0], p[1], 3.4, gold); }
    for (let i = 0; i < 7; i++) {
      const p = frontAt(0.2 + i * 0.1, 26);
      sh += path('M' + pt(p[0], p[1]) + 'C' + pt(p[0] - 8, p[1] + 5) + ' ' + pt(p[0] - 4, p[1] + 12) + ' ' + pt(p[0], p[1] + 15) + 'C' + pt(p[0] + 4, p[1] + 12) + ' ' + pt(p[0] + 8, p[1] + 5) + ' ' + pt(p[0], p[1]) + 'Z', '#fff0c2');
    }
  }
  sh += stroke('M-93 16C-86 32 -66 44 -42 50', lt, 7, { opacity: 0.75 });
  s += clip('db' + sfx, sh);
  s += path(DIYA_RIM, rimC);
  s += path(DIYA_RIM, '#5e2410', { transform: 'matrix(0.86 0 0 0.68 0.7 0)' });
  s += path(DIYA_RIM, '#e9a23b', { transform: 'matrix(0.74 0 0 0.5 1.3 4)' });
  s += ellipse(-30, 2, 22, 4, '#ffd98a', { opacity: 0.85 });
  s += stroke('M76 -4Q100 -8 119 -15', '#f4e7d3', 6);
  s += flame('fl' + sfx, 120, -14, 82);
  return s;
}
add('diya-clay', 'Clay diya with flame', 'diya deepam diwali lamp oil lamp clay flame light festival deepavali india',
  vb(-113, -119, 291, 205, diya('a', '#c4622d')));
add('diya-painted', 'Painted diya with gold pattern', 'diya diwali lamp decorated painted gold pattern flame deepavali festival india',
  vb(-113, -119, 291, 205, diya('a', '#c8102e', true, '#f2b632')));

/* row of five diyas */
(function () {
  let s = '';
  const xs = [0, 150, 300, 450, 600];
  xs.forEach((x, i) => { s += g(diya('r' + i, i % 2 ? '#c8102e' : '#c4622d', !!(i % 2), i % 2 ? '#f2b632' : null), { transform: tr(x, 0) + ' scale(0.6)' }); });
  add('diya-row', 'Row of five diyas', 'diyas row diwali lamps border divider festival lights deepavali flame decoration', vb(-80, -72, 798, 125, s));
})();

/* brass lamp on a stand */
(function () {
  const prof = [[100, 0], [86, 22], [44, 42], [16, 50], [15, 58], [30, 70], [14, 84], [11, 130], [32, 146], [13, 162], [13, 190], [24, 202], [70, 222], [104, 238], [106, 252], [100, 258]];
  const out = lathe(0, prof, 0.45);
  let s = defs(brass('br', -106, 106) + clipDef('bc', out));
  s += ellipse(0, 260, 120, 10, '#1f2430', { opacity: 0.13 });
  s += path(out, url('br'));
  s += clip('bc', rect(-120, 236, 240, 30, '#9c6a10', { opacity: 0.35 }) + rect(-120, 14, 240, 8, '#7a520c', { opacity: 0.25 }) +
    stroke('M-120 72H120M-120 148H120', '#fff3c4', 3, { opacity: 0.6 }) + stroke('M-120 210H120', '#9c6a10', 3, { opacity: 0.5 }));
  s += ellipse(0, 0, 100, 18, '#ffe08a');
  s += ellipse(0, 1, 88, 13, '#6b4508');
  s += ellipse(0, 4, 80, 9, '#e9a23b');
  [[-64, 2, 54], [0, 10, 70], [64, 2, 54]].forEach((p, i) => { s += stroke('M' + pt(p[0], p[1] + 4) + 'V' + f(p[1] - 2), '#f4e7d3', 5); s += flame('bf' + i, p[0], p[1] - 2, p[2], i === 1 ? 1.4 : false); });
  add('diya-brass-stand', 'Brass lamp on a stand', 'diya brass lamp stand samai vilakku diwali puja flame light festival india traditional', vb(-131, -106, 262, 387, s));
})();

/* ---------------------------------------------------------------- rangoli (mandala, symmetric) */
function petal(r0, r1, w) { return 'M0 ' + f(-r0) + 'C' + pt(w, -r0 - (r1 - r0) * 0.15) + ' ' + pt(w * 0.9, -r1 + (r1 - r0) * 0.25) + ' 0 ' + f(-r1) + 'C' + pt(-w * 0.9, -r1 + (r1 - r0) * 0.25) + ' ' + pt(-w, -r0 - (r1 - r0) * 0.15) + ' 0 ' + f(-r0) + 'Z'; }
function roundPetal(r0, r1, w) { return 'M0 ' + f(-r0) + 'C' + pt(w * 1.2, -r0 - (r1 - r0) * 0.1) + ' ' + pt(w * 1.1, -r1) + ' 0 ' + f(-r1) + 'C' + pt(-w * 1.1, -r1) + ' ' + pt(-w * 1.2, -r0 - (r1 - r0) * 0.1) + ' 0 ' + f(-r0) + 'Z'; }
(function () {
  const M = '#d6246e', O = '#f77f00', Y = '#ffc93c', G = '#1b9e5a', B = '#2459c4';
  let s = '';
  s += around(16, 0, 0, () => path(petal(150, 196, 22), shade(B, 6)) + circle(0, -204, 5, Y));
  s += circle(0, 0, 152, '#fff4e0');
  s += around(16, 0, 0, () => path(roundPetal(108, 150, 20), G) + path(roundPetal(116, 142, 10), shade(G, 16)), 11.25);
  s += around(8, 0, 0, () => path(petal(54, 132, 34), M) + path(petal(62, 120, 20), shade(M, 14)) + circle(0, -88, 5, '#fff4e0'));
  s += around(8, 0, 0, () => path(petal(54, 112, 24), O) + path(petal(62, 104, 12), Y), 22.5);
  s += circle(0, 0, 58, Y) + circle(0, 0, 46, O) + around(12, 0, 0, () => circle(0, -36, 5, Y)) + circle(0, 0, 24, M) + circle(0, 0, 10, Y);
  add('rangoli-flower', 'Flower rangoli', 'rangoli kolam mandala diwali flower pattern festival floor art india pongal onam colourful', vb(-216, -216, 432, 432, s));
})();
(function () {
  const P = '#e8436f', T = '#0f8b8d', Y = '#ffc93c', W = '#fff4e0';
  let s = '';
  s += around(24, 0, 0, () => path(roundPetal(168, 200, 22), T) + circle(0, -184, 5, Y));
  s += circle(0, 0, 170, shade(T, -10));
  s += circle(0, 0, 160, W);
  s += around(12, 0, 0, () => path(petal(70, 160, 40), shade(P, -8)) + path(petal(80, 146, 26), P) + path(petal(92, 130, 12), shade(P, 22)), 15);
  s += around(12, 0, 0, () => path(petal(50, 128, 34), T) + path(petal(60, 116, 20), shade(T, 14)) + circle(0, -98, 4.5, W));
  s += circle(0, 0, 62, Y) + around(16, 0, 0, () => path(roundPetal(30, 60, 9), '#f77f00')) + circle(0, 0, 32, P) + around(8, 0, 0, () => circle(0, -20, 4, W)) + circle(0, 0, 10, Y);
  add('rangoli-lotus', 'Lotus mandala rangoli', 'rangoli lotus mandala kolam diwali pattern festival floor art india pink teal symmetric', vb(-212, -212, 424, 424, s));
})();
(function () {
  const R = '#c8102e', Y = '#ffb703', G = '#2a9d8f', W = '#fff4e0';
  let s = '';
  s += path(K.star(0, 0, 8, 204, 150, -90), shade(R, -6));
  s += path(K.star(0, 0, 8, 186, 140, -90), Y);
  s += around(8, 0, 0, () => path('M0 -176C14 -150 14 -128 0 -112C-14 -128 -14 -150 0 -176Z', R) + circle(0, -138, 5, W));
  s += circle(0, 0, 122, G);
  s += around(16, 0, 0, () => circle(0, -114, 6, W));
  s += circle(0, 0, 104, W);
  s += around(8, 0, 0, () => path('M0 -100C30 -82 34 -48 0 -22C-34 -48 -30 -82 0 -100Z', R) + path('M0 -84C16 -72 18 -52 0 -36C-18 -52 -16 -72 0 -84Z', Y) + circle(0, -60, 5, R), 0);
  s += around(8, 0, 0, () => path('M0 -84C8 -70 8 -56 0 -46C-8 -56 -8 -70 0 -84Z', G), 22.5);
  s += circle(0, 0, 28, G) + circle(0, 0, 16, Y) + circle(0, 0, 6, R);
  add('rangoli-star', 'Star rangoli', 'rangoli star kolam diwali pattern festival floor art india red yellow symmetric muggu', vb(-212, -212, 424, 424, s));
})();

/* akash kandil: a faceted paper star lantern with tails */
(function () {
  const C = '#e8590c', Y = '#ffc93c';
  const R1 = 124, R2 = 56;
  let s = stroke('M0 -230V-124', '#7a4a1f', 3);
  /* tails */
  const tail = (x, y, len, c, sway) => path('M' + pt(x - 5, y) + 'C' + pt(x - 5 + sway, y + len * 0.4) + ' ' + pt(x - 5 - sway, y + len * 0.7) + ' ' + pt(x - 4, y + len) + 'L' + pt(x + 4, y + len) + 'C' + pt(x + 5 - sway, y + len * 0.7) + ' ' + pt(x + 5 + sway, y + len * 0.4) + ' ' + pt(x + 5, y) + 'Z', c);
  [[-72.9, 95, 1], [0, 52, 0], [72.9, 95, 1]].forEach(([x, y, side]) => {
    s += tail(x - 12, y, side ? 110 : 140, Y, 5) + tail(x + 12, y, side ? 110 : 140, Y, -5) + tail(x, y, side ? 130 : 160, shade(C, -4), 4);
  });
  /* facets */
  const L = [-0.7071, -0.7071];
  for (let i = 0; i < 5; i++) {
    const a = -90 + i * 72;
    const tip = polar(0, 0, R1, a), vl = polar(0, 0, R2, a - 36), vr = polar(0, 0, R2, a + 36);
    [[vl, a - 18], [vr, a + 18]].forEach(([v, fa]) => {
      const n = [Math.cos(K.rad(fa)), Math.sin(K.rad(fa))];
      const dot = n[0] * L[0] + n[1] * L[1];
      s += path(poly([[0, 0], v, tip]), shade(C, Math.round(dot * 12)));
    });
  }
  s += path(K.star(0, 0, 5, R1, R2), 'none', { stroke: Y, 'stroke-width': 4, 'stroke-linejoin': 'round' });
  for (let i = 0; i < 5; i++) { const tip = polar(0, 0, R1 - 6, -90 + i * 72); s += stroke('M0 0L' + pt(tip[0], tip[1]), Y, 2, { opacity: 0.7 }); }
  s += defs(rgrad('kg', 0, 0, 40, [[0, '#fff4d6'], [0.55, '#ffd23f'], [1, '#f7a72b']]));
  s += circle(0, 0, 32, Y) + circle(0, 0, 26, url('kg'));
  add('akash-kandil', 'Star lantern with tails', 'akash kandil star lantern diwali paper lantern hanging decoration festival light christmas star india', vb(-136, -240, 272, 474, s));
})();

/* sparkler */
(function () {
  const r = rng(7);
  const cx = 236, cy = 116;
  let s = defs(rgrad('sg', cx, cy, 120, [[0, '#fff4d6', 0.9], [0.25, '#ffd23f', 0.45], [1, '#ffb703', 0]])) + circle(cx, cy, 120, url('sg'));
  for (let i = 0; i < 34; i++) {
    const a = i * 360 / 34 + (r() - 0.5) * 8, l = 50 + r() * 62;
    const p0 = polar(cx, cy, 14, a), p1 = polar(cx, cy, l, a);
    const c = i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#ffd23f' : '#f7a01b';
    s += stroke('M' + pt(p0[0], p0[1]) + 'L' + pt(p1[0], p1[1]), c, i % 2 ? 3 : 4.5);
    if (i % 4 === 0) { const q = polar(cx, cy, l + 12, a); s += path(K.star(q[0], q[1], 4, 9, 2.6, a), '#ffd23f'); }
    else if (i % 4 === 2) { const q = polar(cx, cy, l + 9, a + 3); s += circle(q[0], q[1], 3, '#ffb703'); }
  }
  s += circle(cx, cy, 16, '#fff4d6');
  s += stroke('M' + pt(cx - 8, cy + 10) + 'L104 290', '#5b5f6b', 9);
  s += stroke('M' + pt(cx - 8, cy + 10) + 'L104 290', '#7c818f', 3, { opacity: 0.9 });
  s += stroke('M104 290L56 354', '#a5abb8', 4);
  add('sparkler', 'Sparkler', 'sparkler phuljhadi diwali firework sparks celebration new year party festival light', vb(45, -22, 330, 387, s));
})();

/* flower pot firecracker (anar) */
(function () {
  const R = '#d62828', Y = '#ffc93c';
  let s = defs(rgradBB('ag', [[0, '#ffd23f', 0.55], [0.5, '#ffc53d', 0.2], [1, '#ffc53d', 0]])) + ellipse(0, 80, 150, 150, url('ag'));
  const r = rng(3);
  const sparks = (side) => {
    let o = '';
    for (let k = 1; k <= 6; k++) {
      const ex = k * 24, ey = 60 + k * 16, cy = -150 + k * 22;
      const c = k % 2 ? '#ffd23f' : '#f7a01b';
      o += stroke('M0 190Q' + pt(k * 7, cy) + ' ' + pt(ex, ey), c, k % 2 ? 4 : 3);
      o += circle(ex + 4, ey + 14, 3.2, c) + circle(ex + 8, ey + 30, 2.2, c);
    }
    for (let i = 0; i < 12; i++) { const x = 16 + r() * 130, y = -40 + r() * 150 + x * 0.25; o += circle(x, y, 1.8 + r() * 2.2, i % 3 ? '#ffd23f' : '#f7a01b'); }
    return o;
  };
  s += sparks() + mirrorX(sparks(), 0);
  s += stroke('M0 190Q0 0 0 -44', '#fff4d6', 5);
  [[-52, -18], [52, -18], [0, -66], [-108, 40], [108, 40]].forEach(([x, y], i) => { s += path(K.star(x, y, 4, i === 2 ? 14 : 10, i === 2 ? 4 : 3), '#fff4d6'); });
  s += ellipse(0, 304, 92, 10, '#1f2430', { opacity: 0.13 });
  const cone = 'M-34 196L34 196L72 296C72 304 -72 304 -72 296Z';
  s += defs(clipDef('ac', cone));
  s += path(cone, R);
  let st = '';
  for (let i = -4; i <= 3; i++) st += path(poly([[i * 26 - 6, 300], [i * 26 + 8, 300], [i * 26 + 42, 190], [i * 26 + 28, 190]]), Y);
  st += path('M20 190L90 190L90 310L60 310Z', '#1f2430', { opacity: 0.16 });
  st += stroke('M-30 206L-58 286', '#ffffff', 6, { opacity: 0.25 });
  s += clip('ac', st);
  s += ellipse(0, 196, 34, 8, shade(R, -18)) + ellipse(0, 196, 14, 4, '#fff4d6');
  add('flower-pot-firecracker', 'Flower pot firecracker', 'anar flower pot firecracker diwali fountain sparks celebration festival new year cracker', vb(-166, -92, 332, 418, s));
})();

/* kalash with coconut and mango leaves */
(function () {
  const G = '#2f9e44';
  const prof = [[56, 0], [58, 8], [42, 16], [40, 30], [64, 48], [104, 92], [112, 128], [100, 168], [70, 194], [58, 200], [66, 206], [68, 216], [62, 222]];
  const pot = lathe(0, prof, 0.45);
  let s = defs(brass('kb', -112, 112) + clipDef('kc', pot));
  s += ellipse(0, 224, 104, 10, '#1f2430', { opacity: 0.13 });
  const angs = [-172, -150, -128, -106];
  angs.forEach((a, i) => { s += g(leaf(132 - i * 6, 22, G, 10), { transform: tr(-6, 4) + ' ' + rot(a) }); s += mirrorX(g(leaf(132 - i * 6, 22, G, 10), { transform: tr(-6, 4) + ' ' + rot(a) }), 0); });
  /* coconut */
  s += path('M0 -112C30 -110 52 -76 50 -40C48 -14 28 6 0 6C-28 6 -48 -14 -50 -40C-52 -76 -30 -110 0 -112Z', '#9a5b2a');
  s += path('M0 -112C30 -110 52 -76 50 -40C48 -14 28 6 0 6C20 -20 26 -80 0 -112Z', '#7d4520');
  s += stroke('M-30 -86C-36 -60 -34 -30 -22 -10M-12 -100C-18 -70 -16 -30 -8 2M14 -100C20 -70 20 -30 12 2', '#b97a45', 3, { opacity: 0.8 });
  s += stroke('M0 -108C-2 -122 -10 -130 -16 -136M0 -108C1 -124 2 -134 6 -144M0 -108C4 -120 12 -126 20 -130', '#7d4520', 4);
  s += path(pot, url('kb'));
  s += clip('kc', stroke('M-120 68H120M-120 150H120', '#9c6a10', 3) +
    Array.from({ length: 13 }, (_, i) => circle(-96 + i * 16, 109, 4.2, '#9c6a10')).join('') +
    rect(-120, 196, 240, 30, '#8a5c0c', { opacity: 0.35 }) + rect(-120, 10, 240, 8, '#7a520c', { opacity: 0.3 }));
  s += ellipse(0, 2, 56, 9, '#ffe08a');
  add('kalash', 'Kalash with coconut and mango leaves', 'kalash kalasha pot coconut mango leaves puja diwali griha pravesh housewarming wedding festival brass auspicious', vb(-150, -155, 300, 401, s));
})();

/* box of sweets: laddoos and kaju katli */
(function () {
  const P = '#d6336c', Y = '#f2b632';
  let s = ellipse(0, 172, 196, 12, '#1f2430', { opacity: 0.13 });
  /* lid behind, leaning back */
  s += path('M-150 -10L-132 -150L132 -150L150 -10Z', shade(P, -6));
  s += path('M-136 -20L-121 -138L121 -138L136 -20Z', shade(P, 12));
  s += path('M-118 -34L-106 -124L106 -124L118 -34Z', 'none', { stroke: Y, 'stroke-width': 4, 'stroke-linejoin': 'round' });
  s += path(K.star(0, -79, 8, 22, 10), Y);
  /* box opening */
  s += path('M-150 -12L150 -12L176 66L-176 66Z', shade(P, -22));
  s += path('M-138 -4L138 -4L160 60L-160 60Z', shade(P, -30));
  /* laddoos, back row */
  const lad = (x, y, r) => {
    let d = path(scallopCup(x, y + r * 0.55, r * 1.1), Y) + circle(x, y, r, '#f39c12') + path('M' + pt(x + r, y) + 'A' + f(r) + ' ' + f(r) + ' 0 0 1 ' + pt(x - r * 0.6, y + r * 0.8) + 'A' + f(r * 1.1) + ' ' + f(r * 1.1) + ' 0 0 0 ' + pt(x + r, y) + 'Z', '#d9800b');
    const rr = rng(Math.round(x + 500));
    for (let i = 0; i < 9; i++) { const a = rr() * 360, q = rr() * r * 0.8; const p = polar(x, y, q, a); d += circle(p[0], p[1], r * 0.07, '#ffc65c'); }
    return d + circle(x - r * 0.38, y - r * 0.4, r * 0.22, '#ffd58a', { opacity: 0.9 });
  };
  [-110, -55, 0, 55, 110].forEach(x => { s += lad(x, 8, 27); });
  /* kaju katli, front row */
  const katli = (x, y) => path(poly([[x - 32, y], [x, y - 15], [x + 32, y], [x, y + 15]]), '#f6ead2') + path(poly([[x - 32, y], [x, y + 15], [x, y + 23], [x - 32, y + 8]]), '#e2c9a0') + path(poly([[x + 32, y], [x, y + 15], [x, y + 23], [x + 32, y + 8]]), '#cdb184') + path(poly([[x - 20, y], [x, y - 9], [x + 20, y], [x, y + 9]]), '#ffffff', { opacity: 0.75 });
  [-120, -60, 0, 60, 120].forEach(x => { s += katli(x, 46); });
  /* front panel */
  s += path('M-176 64L176 64L170 166C170 170 166 172 162 172L-162 172C-166 172 -170 170 -170 166Z', P);
  s += path('M40 64L176 64L170 166C170 170 166 172 162 172L60 172Z', shade(P, -7));
  s += rect(-176, 60, 352, 14, Y, { rx: 3 });
  s += stroke('M-150 100H150M-150 140H150', shade(P, 14), 3, { 'stroke-dasharray': '2 10' });
  s += path(K.star(0, 120, 4, 18, 6), Y) + path(K.star(-70, 120, 4, 9, 3), Y) + path(K.star(70, 120, 4, 9, 3), Y);
  add('sweets-box', 'Box of Indian sweets', 'mithai sweets box laddoo kaju katli diwali gift festival sweet shop rakhi india celebration', vb(-208, -162, 416, 358, s));
})();
function scallopCup(x, y, w) { let d = 'M' + pt(x - w, y - 8); for (let i = 0; i < 6; i++) { const x0 = x - w + i * w / 3; d += 'Q' + pt(x0 + w / 6, y + 10) + ' ' + pt(x0 + w / 3, y - 8); } return d + 'L' + pt(x + w * 0.8, y + 12) + 'L' + pt(x - w * 0.8, y + 12) + 'Z'; }

/* ---------------------------------------------------------------- Eid and Ramadan */
/* crescent: outer circle (0,0,R) minus circle (bx,by,r) */
function crescentD(cx, cy, R, bx, by, r) {
  const d = Math.hypot(bx, by), ux = bx / d, uy = by / d, a = (R * R - r * r + d * d) / (2 * d), h = Math.sqrt(R * R - a * a);
  const p1 = [cx + a * ux - h * uy, cy + a * uy + h * ux], p2 = [cx + a * ux + h * uy, cy + a * uy - h * ux];
  return 'M' + pt(p1[0], p1[1]) + 'A' + f(R) + ' ' + f(R) + ' 0 1 1 ' + pt(p2[0], p2[1]) + 'A' + f(r) + ' ' + f(r) + ' 0 0 0 ' + pt(p1[0], p1[1]) + 'Z';
}
(function () {
  const Gd = '#f2b632', R = 150, bx = 62, by = -40, r = 124;
  const cres = crescentD(0, 0, R, bx, by, r);
  let s = defs(clipDef('cm', cres));
  s += path(cres, shade(Gd, -14));
  s += clip('cm', circle(-8, -8, 146, Gd) + circle(-22, -18, 134, shade(Gd, 9)));
  let dots = '';
  for (let t = 0; t < 360; t += 7) {
    const p = polar(bx * 0.42, by * 0.42, (R + r) / 2 - 6, t);
    const dA = Math.hypot(p[0], p[1]), dB = Math.hypot(p[0] - bx, p[1] - by);
    if (dA < R - 9 && dB > r + 9) dots += circle(p[0], p[1], 3.6, '#fff4d6');
  }
  s += dots;
  s += path(softStar(86, -10, 5, 50, 21, -90, 0.12), shade(Gd, -6)) + path(softStar(84, -12, 5, 46, 19, -90, 0.12), Gd) + path(poly([[84, -12], polar(84, -12, 46, -90), polar(84, -12, 19, -126)]), shade(Gd, 12)) + path(poly([[84, -12], polar(84, -12, 46, 162), polar(84, -12, 19, -126)]), shade(Gd, 6));
  s += path(K.star(-118, -132, 4, 16, 4), Gd) + path(K.star(150, -118, 4, 11, 3), Gd) + path(K.star(136, 96, 4, 13, 3.5), Gd);
  add('crescent-moon-star', 'Crescent moon with star', 'crescent moon star eid ramadan ramzan mubarak islamic night gold festival greeting', vb(-162, -160, 330, 322, s));
})();

/* fanoos: an ornate hanging lantern with glowing glass */
function arch(x0, x1, y0, ya, y1) { const w = x1 - x0, mx = (x0 + x1) / 2; return 'M' + pt(x0, y1) + 'V' + f(ya) + 'Q' + pt(x0, ya - w * 0.5) + ' ' + pt(mx, y0) + 'Q' + pt(x1, ya - w * 0.5) + ' ' + pt(x1, ya) + 'V' + f(y1) + 'Z'; }
function fanoos(sfx, glow, metal) {
  metal = metal || '#f2b632';
  const md = shade(metal, -16), ml = shade(metal, 12);
  let s = defs(brass('fb' + sfx, -82, 82) + rgradBB('fg' + sfx, [[0, '#fff6d8'], [0.45, '#ffd25a'], [1, '#f48c06']]) + rgradBB('fh' + sfx, [[0, '#ffd23f', 0.5], [0.5, '#ffc53d', 0.18], [1, '#ffc53d', 0]]));
  if (glow) s += ellipse(0, 160, 128, 172, url('fh' + sfx));
  s += path(K.circ(0, -22, 15), 'none', { stroke: md, 'stroke-width': 6 });
  s += circle(0, 0, 11, url('fb' + sfx));
  s += path('M-8 8C-30 22 -62 46 -74 72H74C62 46 30 22 8 8Z', url('fb' + sfx));
  s += stroke('M-26 28C-36 44 -40 58 -40 72M26 28C36 44 40 58 40 72M0 10V72', md, 3, { opacity: 0.7 });
  s += rect(-84, 70, 168, 18, url('fb' + sfx), { rx: 4 });
  s += Array.from({ length: 9 }, (_, i) => circle(-64 + i * 16, 79, 3, md)).join('');
  /* body: three visible panels */
  s += rect(-74, 88, 148, 152, md);
  [[-72, -44, 1], [-38, 38, 0], [44, 72, 2]].forEach(([x0, x1, side]) => {
    s += path(arch(x0 + 2, x1 - 2, 98, 130, 234), url('fg' + sfx), side ? { opacity: 0.88 } : null);
    if (side) s += path(arch(x0 + 2, x1 - 2, 98, 130, 234), side === 2 ? '#a0350a' : '#ffffff', { opacity: side === 2 ? 0.25 : 0.12 });
  });
  s += flame('ff' + sfx, 0, 206, 62, false);
  s += path('M-10 206h20v24h-20z', '#fff4d6');
  /* frame bars and fretwork */
  s += stroke('M-74 88V240M74 88V240', md, 6) + stroke('M-41 88V240M41 88V240', url('fb' + sfx), 7);
  s += stroke('M-38 196H38', ml, 2.5, { opacity: 0.8 }) + stroke('M-38 168Q0 150 38 168', ml, 2.5, { opacity: 0.8 });
  s += rect(-84, 238, 168, 18, url('fb' + sfx), { rx: 4 });
  s += Array.from({ length: 9 }, (_, i) => circle(-64 + i * 16, 247, 3, md)).join('');
  s += path('M-70 256H70L34 290H-34Z', url('fb' + sfx));
  s += circle(0, 298, 12, url('fb' + sfx));
  s += path('M-6 308H6L0 330Z', md);
  return s;
}
add('fanoos-lantern', 'Ornate hanging lantern', 'fanoos lantern ramadan ramzan eid mubarak lamp arabic moroccan gold glow islamic festival night decoration',
  vb(-139, -48, 278, 391, fanoos('a', true)));
(function () {
  let s = stroke('M0 4H620', '#7a4a1f', 4);
  [[110, 70, 0.52], [310, 150, 0.68], [510, 50, 0.52]].forEach(([x, len, k], i) => {
    s += stroke('M' + f(x) + ' 4V' + f(4 + len), '#7a4a1f', 2.5);
    s += g(fanoos('h' + i, true), { transform: tr(x, 4 + len + 37 * k) + ' scale(' + k + ')' });
  });
  add('lanterns-row', 'Row of hanging lanterns', 'lanterns hanging ramadan eid ramzan decoration fanoos string festival night border gold islamic', vb(-19, -8, 657, 428, s));
})();

/* bowl of dates */
(function () {
  const T = '#127e86', D = '#6b2a12';
  let s = ellipse(0, 128, 150, 11, '#1f2430', { opacity: 0.13 });
  s += path('M-46 104H46L40 122H-40Z', shade(T, -14));
  s += ellipse(0, 0, 170, 30, shade(T, -22));
  const date = (x, y, a, k) => g(ellipse(0, 0, 34, 17, D) + path('M-34 0A34 17 0 0 0 34 0A34 12 0 0 1 -34 0Z', shade(D, -7)) + stroke('M-20 -6Q-6 -10 8 -6M-12 4Q4 0 18 3', shade(D, 9), 2.2, { opacity: 0.9 }) + ellipse(-14, -8, 10, 3.6, '#c97b52', { opacity: 0.8 }) + circle(-32, 0, 3.5, '#a0662d'), { transform: tr(x, y) + ' ' + rot(a) + (k ? ' scale(' + k + ')' : '') });
  [[-120, -4, -8], [-62, -10, 12], [0, -8, -6], [62, -12, 8], [120, -4, -14],
   [-92, -30, 18], [-30, -36, -10], [34, -38, 14], [92, -28, -16],
   [-60, -60, -4], [4, -66, 10], [64, -56, -12], [-18, -88, 6], [38, -84, -20],
   [-136, 14, 10], [-80, 16, -6], [-22, 18, 4], [36, 18, -10], [94, 16, 8], [140, 12, -12]].forEach(d => { s += date(d[0], d[1], d[2]); });
  const front = 'M-170 0C-170 70 -96 108 0 108C96 108 170 70 170 0C170 18 100 32 0 32C-100 32 -170 18 -170 0Z';
  s += defs(clipDef('bw', front));
  s += path(front, T);
  s += clip('bw', path('M40 30C110 28 172 12 172 0L172 110L-10 110C70 100 130 70 172 0Z', shade(T, -10)) +
    stroke('M-150 52C-90 78 90 78 150 52', '#e8f6f4', 4, { opacity: 0.9 }) + stroke('M-138 66C-84 88 84 88 138 66', '#e8f6f4', 2.5, { 'stroke-dasharray': '1 11', opacity: 0.9 }) +
    stroke('M-152 18C-140 44 -110 64 -80 74', shade(T, 14), 7, { opacity: 0.7 }));
  s += path('M-170 0C-170 18 -100 32 0 32C100 32 170 18 170 0C170 8 100 22 0 22C-100 22 -170 8 -170 0Z', shade(T, 16));
  add('dates-bowl', 'Bowl of dates', 'dates bowl khajur ramadan ramzan iftar eid food fruit fasting snack platter', vb(-180, -112, 360, 252, s));
})();

/* ---------------------------------------------------------------- Holi */
function blob(cx, cy, r, n, seed, jit) {
  const q = rng(seed), p = [];
  for (let i = 0; i < n; i++) p.push(polar(cx, cy, r * (1 - jit + q() * jit * 2), i * 360 / n + q() * 10));
  return smooth(p, true);
}
(function () {
  const cols = ['#e0218a', '#ffc300', '#2bb24c', '#1e88e5', '#ff6d00', '#8e2de2'];
  const q = rng(11);
  let s = '';
  const spots = [[-120, -40, 80, 0], [10, -110, 76, 1], [130, -30, 78, 3], [100, 96, 74, 2], [-60, 104, 76, 5], [0, 0, 70, 4]];
  spots.forEach(([x, y, r, ci], k) => {
    const c = cols[ci], ang = Math.atan2(y, x) * 180 / Math.PI;
    let o = '';
    for (let i = 0; i < 5; i++) {
      const a = (k === 5 ? i * 72 : ang - 50 + i * 25) + (q() - 0.5) * 10, L = r * (1.25 + q() * 0.45);
      const p0 = polar(x, y, r * 0.6, a - 16), p1 = polar(x, y, r * 0.6, a + 16), tip = polar(x, y, L, a);
      o += path('M' + pt(p0[0], p0[1]) + 'C' + pt(...polar(x, y, L * 0.8, a - 10)) + ' ' + pt(...polar(x, y, L, a - 4)) + ' ' + pt(tip[0], tip[1]) + 'C' + pt(...polar(x, y, L, a + 4)) + ' ' + pt(...polar(x, y, L * 0.8, a + 10)) + ' ' + pt(p1[0], p1[1]) + 'Z', c, { opacity: 0.5 });
      o += circle(...polar(x, y, L + 12 + q() * 14, a + (q() - 0.5) * 12), 4 + q() * 4, c);
    }
    for (let i = 0; i < 15; i++) { const p = polar(x, y, r * (0.95 + q() * 0.75), q() * 360); o += circle(p[0], p[1], 2 + q() * 3.4, c, { opacity: 0.55 + q() * 0.45 }); }
    o += path(blob(x, y, r * 1.12, 12, 20 + k, 0.16), c, { opacity: 0.35 });
    o += path(blob(x, y, r, 12, 40 + k, 0.12), c);
    o += path(blob(x - r * 0.22, y - r * 0.24, r * 0.5, 9, 60 + k, 0.15), shade(c, 10), { opacity: 0.8 });
    s += o;
  });
  add('holi-colour-splash', 'Holi colour powder splash', 'holi colours gulal powder splash rang festival of colours india celebration paint burst rainbow', vb(-268, -271, 553, 538, s));
})();

/* gulal bowls */
function gulalBowl(x, y, w, c, seed) {
  const bc = '#b4532a';
  let s = ellipse(x, y + w * 0.62, w * 0.9, w * 0.08, '#1f2430', { opacity: 0.12 });
  s += path('M' + pt(x - w, y) + 'C' + pt(x - w, y + w * 0.5) + ' ' + pt(x - w * 0.55, y + w * 0.62) + ' ' + pt(x, y + w * 0.62) + 'C' + pt(x + w * 0.55, y + w * 0.62) + ' ' + pt(x + w, y + w * 0.5) + ' ' + pt(x + w, y) + 'Z', bc);
  s += path('M' + pt(x + w * 0.2, y + w * 0.6) + 'C' + pt(x + w * 0.6, y + w * 0.56) + ' ' + pt(x + w, y + w * 0.4) + ' ' + pt(x + w, y) + 'L' + pt(x + w * 0.5, y) + 'Z', shade(bc, -10));
  s += ellipse(x, y, w, w * 0.2, shade(bc, 12));
  const mound = 'M' + pt(x - w * 0.9, y) + 'C' + pt(x - w * 0.7, y - w * 0.5) + ' ' + pt(x - w * 0.3, y - w * 0.72) + ' ' + pt(x, y - w * 0.72) + 'C' + pt(x + w * 0.3, y - w * 0.72) + ' ' + pt(x + w * 0.7, y - w * 0.5) + ' ' + pt(x + w * 0.9, y) + 'C' + pt(x + w * 0.5, y + w * 0.14) + ' ' + pt(x - w * 0.5, y + w * 0.14) + ' ' + pt(x - w * 0.9, y) + 'Z';
  s += path(mound, c);
  s += path('M' + pt(x + w * 0.05, y - w * 0.72) + 'C' + pt(x + w * 0.4, y - w * 0.68) + ' ' + pt(x + w * 0.72, y - w * 0.46) + ' ' + pt(x + w * 0.9, y) + 'C' + pt(x + w * 0.6, y + w * 0.1) + ' ' + pt(x + w * 0.3, y + w * 0.12) + ' ' + pt(x + w * 0.1, y + w * 0.12) + 'C' + pt(x + w * 0.4, y - w * 0.2) + ' ' + pt(x + w * 0.3, y - w * 0.56) + ' ' + pt(x + w * 0.05, y - w * 0.72) + 'Z', shade(c, -9));
  s += ellipse(x - w * 0.38, y - w * 0.42, w * 0.18, w * 0.08, shade(c, 16), { transform: rot(-35, x - w * 0.38, y - w * 0.42) });
  const q = rng(seed);
  for (let i = 0; i < 9; i++) s += circle(x - w * 0.6 + q() * w * 1.2, y - w * 0.1 - q() * w * 0.5, 1.6 + q() * 2, shade(c, 18), { opacity: 0.8 });
  return s;
}
(function () {
  let s = '';
  s += gulalBowl(-80, -34, 82, '#ffc300', 1) + gulalBowl(84, -40, 82, '#2bb24c', 2) + gulalBowl(0, 36, 96, '#e0218a', 3);
  const q = rng(5);
  for (let i = 0; i < 24; i++) { const c = ['#e0218a', '#ffc300', '#2bb24c'][i % 3]; s += circle(-160 + q() * 320, 104 + q() * 20, 2 + q() * 3, c, { opacity: 0.85 }); }
  add('gulal-bowls', 'Bowls of gulal colour', 'gulal holi colours bowls powder rang festival of colours pink yellow green india celebration', vb(-178, -112, 356, 252, s));
})();


/* ---------------------------------------------------------------- Makar Sankranti, Pongal, Raksha Bandhan */
(function () {
  const M = '#e0218a', Y = '#ffc300';
  let k = '';
  const T = [0, -150], L = [-140, -26], Rr = [140, -26], Bt = [0, 150], C = [0, -26];
  k += path(poly([T, L, C]), shade(M, 10)) + path(poly([T, C, Rr]), M) + path(poly([L, Bt, C]), shade(M, -2)) + path(poly([C, Bt, Rr]), shade(M, -12));
  k += path(poly([[0, -150], [-52, -104], [0, -58], [52, -104]]), Y) + path(poly([[0, -150], [0, -58], [52, -104]]), shade(Y, -8));
  k += path('M0 150L-30 192L30 192Z', Y) + path('M0 150L0 192L30 192Z', shade(Y, -10));
  k += stroke('M0 -150V150', '#c8945a', 4) + stroke('M-140 -26Q0 -110 140 -26', '#c8945a', 4);
  /* ribbon tail */
  let tail = stroke('M0 192C-20 240 30 280 0 330C-24 370 20 400 -6 440', Y, 4);
  [[-2, 262], [6, 352], [-4, 430]].forEach(([x, y]) => { tail += path('M' + pt(x, y) + 'l-22 -12v24z', M) + path('M' + pt(x, y) + 'l22 -12v24z', shade(M, -10)) + circle(x, y, 4.5, shade(M, -18)); });
  let s = stroke('M-10 10C-80 120 -170 150 -230 300', '#5c6270', 2);
  s += g(k + tail, { transform: rot(-14) });
  add('kite', 'Kite with tail', 'kite patang makar sankranti uttarayan basant panchami flying sky festival wind kite festival', vb(-249, -199, 511, 681, s));
})();
(function () {
  const W = '#d9a066', S = '#e63946';
  let s = ellipse(0, 112, 200, 10, '#1f2430', { opacity: 0.12 });
  const handle = (x0, x1) => rect(Math.min(x0, x1), -13, Math.abs(x1 - x0), 26, shade(W, -14), { rx: 6 }) + rect(Math.min(x0, x1), -13, Math.abs(x1 - x0), 9, shade(W, 6), { rx: 4 });
  s += handle(110, 200) + rect(186, -18, 26, 36, shade(W, -22), { rx: 8 });
  s += ellipse(104, 0, 26, 92, shade(W, -18)) + ellipse(100, 0, 22, 86, shade(W, -8));
  const drum = 'M-100 -74H100A22 74 0 0 1 100 74H-100Z';
  s += defs(clipDef('sd', drum));
  s += path(drum, S);
  let lines = '';
  for (let i = 0; i < 15; i++) { const y = -70 + i * 10; lines += stroke('M-110 ' + f(y) + 'L124 ' + f(y + 6), shade(S, -10), 2, { opacity: 0.8 }); }
  s += clip('sd', lines + rect(-110, -74, 240, 22, shade(S, 14), { opacity: 0.8 }) + rect(-110, 40, 240, 34, shade(S, -14), { opacity: 0.6 }));
  s += stroke('M30 -74C60 -120 140 -150 210 -150', S, 2.5);
  s += handle(-200, -110) + rect(-212, -18, 26, 36, shade(W, -22), { rx: 8 });
  s += ellipse(-104, 0, 28, 94, shade(W, -6)) + ellipse(-104, 0, 22, 80, W);
  s += stroke('M-104 -80V80M-122 -40L-86 40M-122 40L-86 -40', shade(W, -12), 4);
  s += ellipse(-104, 0, 9, 18, shade(W, -24)) + ellipse(-108, -40, 6, 26, shade(W, 14), { opacity: 0.7 });
  add('kite-spool', 'Kite string spool', 'charkhi firki spool manja kite string reel makar sankranti uttarayan patang festival', vb(-222, -162, 444, 290, s));
})();

/* pongal pot with sugarcane */
function cane(x0, y0, x1, y1, c) {
  const len = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI;
  let s = rect(0, -9, len, 18, c, { rx: 9 }) + rect(0, -9, len, 6, shade(c, 12), { rx: 3 }) + rect(0, 3, len, 6, shade(c, -10), { rx: 3 });
  for (let d = 40; d < len - 10; d += 46) s += rect(d, -10, 5, 20, shade(c, 22), { rx: 2 });
  let lv = '';
  const arc = (dir, L, h, c) => 'M0 0Q' + pt(dir * L * 0.35, -h * 1.7) + ' ' + pt(dir * L, h * 0.25) + 'Q' + pt(dir * L * 0.32, -h * 1.25) + ' ' + pt(dir * 6, 4) + 'Z';
  [[-1, 120, 62, -10], [1, 130, 70, -2], [-1, 70, 90, 4], [1, 84, 96, 10]].forEach(([dir, L, h, k]) => { lv += path(arc(dir, L, h), shade('#2f9e44', k)); });
  return g(s, { transform: tr(x0, y0) + ' ' + rot(a) }) + g(lv, { transform: tr(x0 + Math.cos(K.rad(a)) * (len - 4), y0 + Math.sin(K.rad(a)) * (len - 4)) });
}
(function () {
  const C = '#c4622d';
  let s = ellipse(0, 250, 150, 11, '#1f2430', { opacity: 0.13 });
  s += cane(-96, 232, 104, -112, '#6a2c70') + cane(96, 232, -104, -112, '#6a2c70');
  const prof = [[62, 0], [66, 8], [52, 18], [54, 32], [100, 80], [122, 130], [114, 182], [80, 226], [40, 244], [0, 246]];
  const pot = lathe(0, prof, 0.45);
  s += defs(clipDef('pp', pot));
  s += path(pot, C);
  s += clip('pp', path('M10 0H130V250H10C80 220 110 120 40 30Z', shade(C, -10)) + stroke('M-104 120C-100 90 -84 70 -62 54', shade(C, 12), 9, { opacity: 0.8 }) +
    stroke('M-126 126H126M-124 174H124', '#fff4e0', 4) + Array.from({ length: 11 }, (_, i) => circle(-100 + i * 20, 150, 4, '#fff4e0')).join('') +
    Array.from({ length: 6 }, (_, i) => path('M' + pt(-88 + i * 35, 92) + 'l10 14l-10 14l-10 -14z', '#fff4e0')).join(''));
  s += ellipse(0, 4, 68, 11, shade(C, 12)) + ellipse(0, 3, 56, 7, '#5e2410');
  /* turmeric leaves tied at the neck */
  s += g(leaf(110, 22, '#2f9e44', -12), { transform: tr(-30, 24) + ' ' + rot(165) }) + g(leaf(110, 22, '#2f9e44', 12), { transform: tr(30, 24) + ' ' + rot(15) });
  s += rect(-56, 18, 112, 12, '#ffc300', { rx: 6 });
  /* overflowing pongal */
  const foam = 'M-60 4C-78 -14 -62 -40 -38 -36C-32 -62 4 -68 16 -48C34 -66 68 -52 62 -26C82 -22 82 2 62 6' +
    'C66 18 64 34 56 40C48 42 46 30 46 14C40 18 30 16 26 10C24 26 20 38 12 38C4 38 6 22 6 12C-6 16 -18 14 -24 8C-28 22 -34 32 -42 32C-50 30 -48 18 -46 10C-54 12 -58 8 -60 4Z';
  s += path(foam, '#fffaf0');
  s += path('M16 -48C34 -66 68 -52 62 -26C82 -22 82 2 62 6C56 -8 46 -14 30 -14C34 -28 28 -40 16 -48Z', '#ece5d8');
  [[-30, -14, 7], [6, -26, 5], [34, -8, 6], [-50, -10, 4], [20, 2, 4]].forEach(([x, y, r]) => { s += circle(x, y, r, '#f2ece0') + circle(x - r * 0.3, y - r * 0.3, r * 0.35, '#ffffff'); });
  add('pongal-pot', 'Pongal pot with sugarcane', 'pongal pot sugarcane sankranti harvest festival tamil nadu thai pongal rice clay pot india celebration', vb(-240, -198, 481, 473, s));
})();

/* rakhi */
(function () {
  const R = '#d62839', Gd = '#f2b632';
  let s = '';
  /* twisted thread */
  s += stroke('M-236 0H236', R, 9) + stroke('M-236 0H236', Gd, 9, { 'stroke-dasharray': '7 9', 'stroke-linecap': 'butt' });
  const tassel = (x, dir) => {
    let t = circle(x, 0, 9, Gd);
    for (let i = -3; i <= 3; i++) t += stroke('M' + pt(x + dir * 6, 0) + 'Q' + pt(x + dir * 30, i * 4) + ' ' + pt(x + dir * 46, i * 9), i % 2 ? R : shade(R, -12), 3.5);
    return t;
  };
  s += tassel(-236, -1) + tassel(236, 1);
  [-176, -150, -124, 124, 150, 176].forEach((x, i) => { s += circle(x, 0, 10, i % 2 ? '#fffaf0' : Gd) + circle(x - 3, -3, 3, '#ffffff', { opacity: 0.8 }); });
  s += path(K.scallop(0, 0, 96, 18, 6), shade(Gd, -12)) + path(K.scallop(0, 0, 90, 18, 6), Gd);
  s += around(18, 0, 0, () => circle(0, -100, 4, shade(Gd, 10)));
  s += around(10, 0, 0, () => path(roundPetal(36, 84, 20), shade(R, -6)) + path(roundPetal(42, 76, 11), R) + circle(0, -66, 3.5, '#fff4e0'));
  s += around(10, 0, 0, () => path(petal(30, 62, 14), Gd) + path(petal(36, 56, 7), shade(Gd, 14)), 18);
  s += around(12, 0, 0, () => circle(0, -36, 5.5, '#fffaf0'));
  s += circle(0, 0, 28, shade(R, -14)) + path(K.ngon(0, 0, 8, 24, -90), R) + path(poly([[0, -24], [-17, -17], [-8, -6], [0, -10]]), shade(R, 20)) + circle(-7, -9, 4, '#ffffff', { opacity: 0.85 });
  add('rakhi', 'Rakhi', 'rakhi raksha bandhan thread brother sister festival india bracelet gold red celebration', vb(-296, -112, 592, 224, s));
})();

/* ---------------------------------------------------------------- Christmas */
(function () {
  const G = '#1b8a4c', Gd = '#f2b632', R = '#e63946';
  const tier = (yT, yB, w, n) => {
    let d = 'M0 ' + f(yT) + 'Q' + pt(-w * 0.32, yT + (yB - yT) * 0.6) + ' ' + pt(-w, yB);
    for (let i = 0; i < n; i++) { const x0 = -w + i * 2 * w / n, x1 = x0 + 2 * w / n; d += 'Q' + pt((x0 + x1) / 2, yB + 22) + ' ' + pt(x1, yB); }
    return d + 'Q' + pt(w * 0.32, yT + (yB - yT) * 0.6) + ' 0 ' + f(yT) + 'Z';
  };
  let s = ellipse(0, 196, 150, 11, '#1f2430', { opacity: 0.13 });
  s += rect(-24, 120, 48, 70, '#8d5524') + rect(0, 120, 24, 70, '#6e3f17');
  const tiers = [[-50, 120, 170, 7], [-118, 34, 128, 5], [-172, -46, 84, 4]];
  tiers.forEach(([yT, yB, w, n], i) => {
    const d = tier(yT, yB, w, n);
    s += defs(clipDef('tt' + i, d));
    s += path(d, G);
    let o = path('M0 ' + f(yT) + 'L' + pt(w + 4, yT) + 'V' + f(yB + 24) + 'H0Z', shade(G, -8));
    o += path('M' + pt(-w, yB - 6) + 'Q' + pt(0, yB + 10) + ' ' + pt(w, yB - 6) + 'V' + f(yB + 24) + 'H' + f(-w) + 'Z', shade(G, -14), { opacity: 0.6 });
    o += stroke('M' + pt(-w * 0.2, yT + 26) + 'Q' + pt(-w * 0.4, yT + (yB - yT) * 0.6) + ' ' + pt(-w * 0.72, yB - 4), shade(G, 12), 6, { opacity: 0.7 });
    const y0 = yB - (yB - yT) * 0.52, y1 = yB - (yB - yT) * 0.62;
    o += stroke(sagPath(-w * 0.78, y0, w * 0.78, y1, 14), shade(Gd, -10), 2.5);
    sagPoints(-w * 0.78, y0, w * 0.78, y1, 14, 13).forEach(p => { o += circle(p.x, p.y, 4.2, Gd); });
    s += clip('tt' + i, o);
  });
  const ball = (x, y, r, c) => circle(x, y, r, c) + path('M' + pt(x + r, y) + 'A' + f(r) + ' ' + f(r) + ' 0 0 1 ' + pt(x - r * 0.7, y + r * 0.7) + 'A' + f(r * 1.2) + ' ' + f(r * 1.2) + ' 0 0 0 ' + pt(x + r, y) + 'Z', shade(c, -14)) + circle(x - r * 0.35, y - r * 0.35, r * 0.28, '#ffffff', { opacity: 0.75 });
  [[-110, 118, 12, R], [-40, 132, 11, Gd], [40, 130, 12, R], [112, 116, 11, Gd], [-80, 36, 11, Gd], [10, 46, 12, R], [84, 34, 11, Gd], [-36, -42, 10, R], [44, -44, 10, Gd], [0, -110, 9, R]].forEach(b => { s += ball(b[0], b[1], b[2], b[3]); });
  s += path(softStar(0, -190, 5, 42, 18, -90, 0.12), shade(Gd, -10));
  for (let i = 0; i < 5; i++) {
    const a = -90 + i * 72, tip = polar(0, -190, 40, a), vl = polar(0, -190, 17, a - 36), vr = polar(0, -190, 17, a + 36);
    const lit = Math.cos(K.rad(a - 18 + 135)), lit2 = Math.cos(K.rad(a + 18 + 135));
    s += path(poly([[0, -190], vl, tip]), shade(Gd, Math.round(lit * 10))) + path(poly([[0, -190], tip, vr]), shade(Gd, Math.round(lit2 * 10)));
  }
  add('christmas-tree', 'Christmas tree with star', 'christmas tree xmas star baubles ornaments holiday festive winter december decoration pine fir', vb(-182, -240, 364, 450, s));
})();

/* baubles */
(function () {
  const R = '#d62839', Gd = '#f2b632';
  let s = stroke('M0 -168C-26 -168 -26 -132 0 -132C26 -132 26 -168 0 -168', shade(Gd, -16), 5);
  s += defs(brass('bc', -26, 26) + clipDef('bb', K.circ(0, 20, 130)));
  s += circle(0, 20, 130, shade(R, -12));
  let o = circle(-12, 6, 124, R);
  o += rect(-140, -6, 280, 22, Gd) + rect(-140, 62, 280, 22, Gd);
  let zig = 'M-140 39';
  for (let i = 0; i < 14; i++) zig += 'L' + pt(-130 + i * 20, i % 2 ? 26 : 52);
  o += stroke(zig, Gd, 5) + Array.from({ length: 14 }, (_, i) => circle(-130 + i * 20, i % 2 ? 50 : 28, 3.5, '#fff4e0')).join('');
  o += rect(-140, -6, 280, 5, shade(Gd, 12)) + rect(-140, 62, 280, 5, shade(Gd, 12));
  o += path('M-74 -52C-60 -78 -30 -94 0 -98C-34 -84 -56 -66 -66 -40Z', '#ffffff', { opacity: 0.55 }) + circle(-82, -22, 8, '#ffffff', { opacity: 0.55 });
  s += clip('bb', o);
  s += rect(-28, -140, 56, 38, url('bc'), { rx: 6 }) + stroke('M-16 -136V-106M0 -136V-106M16 -136V-106', '#9c6a10', 3, { opacity: 0.6 });
  add('bauble-round', 'Round Christmas bauble', 'bauble ornament christmas xmas ball decoration red gold holiday tree hanging festive', vb(-142, -178, 284, 336, s));
})();
(function () {
  const B = '#1f6fd1', W = '#eaf4ff';
  const body = 'M0 -118C66 -118 104 -64 104 -6C104 54 46 96 0 190C-46 96 -104 54 -104 -6C-104 -64 -66 -118 0 -118Z';
  let s = stroke('M0 -196C-24 -196 -24 -162 0 -162C24 -162 24 -196 0 -196', '#9aa3b2', 5);
  s += defs(lgrad('fc', -24, 0, 24, 0, [[0, '#a7afbd'], [0.35, '#f2f4f8'], [1, '#7c8494']]) + clipDef('fb', body));
  s += path(body, B);
  let o = path('M14 -118C52 -96 66 -40 60 10C54 60 30 110 0 190H104V-118Z', shade(B, -12));
  o += stroke('M-110 -20Q0 10 110 -20', W, 4) + stroke('M-110 30Q0 60 110 30', W, 4);
  for (let i = 0; i < 9; i++) o += path(K.star(-80 + i * 20, 12, 4, 7, 2), W);
  o += Array.from({ length: 7 }, (_, i) => circle(-60 + i * 20, 72, 3.5, W)).join('');
  o += path(softStar(0, -66, 6, 22, 9, -90, 0.1), W);
  o += path('M-62 -86C-50 -102 -30 -110 -10 -112C-34 -98 -50 -82 -58 -60Z', '#ffffff', { opacity: 0.5 });
  s += clip('fb', o);
  s += rect(-24, -170, 48, 56, url('fc'), { rx: 6 }) + path('M-30 -120H30L24 -110H-24Z', '#7c8494');
  add('bauble-drop', 'Drop-shaped Christmas ornament', 'ornament bauble christmas xmas decoration blue drop finial holiday tree hanging festive winter', vb(-114, -206, 228, 406, s));
})();

/* wreath with bow */
(function () {
  const G = '#1b8a4c', R = '#d62839';
  let s = '';
  const lf = (len, w, c) => path(leafD(len, w, 3), shade(c, -8)) + path('M0 0C' + pt(len * 0.25, -w * 1.1) + ' ' + pt(len * 0.7, -w * 0.9 + 3) + ' ' + pt(len, 3) + 'Q' + pt(len * 0.5, 2) + ' 0 0Z', shade(c, 6));
  s += path(K.circ(0, 0, 166) + K.circ(0, 0, 104), shade(G, -20), { 'fill-rule': 'evenodd' });
  s += around(18, 0, 0, () => g(lf(72, 17, shade(G, -4)), { transform: tr(0, -152) + ' ' + rot(160) }));
  s += around(18, 0, 0, () => g(lf(70, 16, G), { transform: tr(0, -116) + ' ' + rot(20) }), 10);
  s += around(18, 0, 0, () => g(lf(64, 15, shade(G, 6)), { transform: tr(0, -136) + ' ' + rot(-20) }), 5);
  const berries = (a) => { const c = polar(0, 0, 140, a); return circle(c[0] - 8, c[1] + 4, 8, R) + circle(c[0] + 8, c[1] + 2, 8, R) + circle(c[0], c[1] - 9, 8, R) + circle(c[0] - 10, c[1] + 1, 2.4, '#ffffff', { opacity: 0.8 }) + circle(c[0] + 6, c[1] - 1, 2.4, '#ffffff', { opacity: 0.8 }) + circle(c[0] - 2, c[1] - 12, 2.4, '#ffffff', { opacity: 0.8 }); };
  [-150, -100, -50, -10, 30, 150, 200, 250].forEach(a => { s += berries(a); });
  s += bow(0, 148, R, 1);
  add('wreath', 'Christmas wreath with bow', 'wreath christmas xmas door decoration holly berries bow holiday festive winter green red', vb(-192, -192, 384, 466, s));
})();
/* clip a polygon to a rectangle (Sutherland-Hodgman), so hidden parts do not widen the drawing's box */
function clipPoly(p, x0, y0, x1, y1) {
  const edges = [[(q) => q[0] >= x0, (a, b) => [x0, a[1] + (b[1] - a[1]) * (x0 - a[0]) / (b[0] - a[0])]], [(q) => q[0] <= x1, (a, b) => [x1, a[1] + (b[1] - a[1]) * (x1 - a[0]) / (b[0] - a[0])]],
    [(q) => q[1] >= y0, (a, b) => [a[0] + (b[0] - a[0]) * (y0 - a[1]) / (b[1] - a[1]), y0]], [(q) => q[1] <= y1, (a, b) => [a[0] + (b[0] - a[0]) * (y1 - a[1]) / (b[1] - a[1]), y1]]];
  edges.forEach(([inside, cut]) => {
    const out = [];
    p.forEach((c, i) => { const pr = p[(i - 1 + p.length) % p.length]; if (inside(c)) { if (!inside(pr)) out.push(cut(pr, c)); out.push(c); } else if (inside(pr)) out.push(cut(pr, c)); });
    p = out;
  });
  return p;
}
/* a ribbon bow centred on (x,y), scale k */
function bow(x, y, c, k) {
  let s = '';
  const T = (d) => g(path(d[0], d[1]), { transform: tr(x, y) + ' scale(' + k + ')' });
  s += T(['M-8 0C-30 40 -46 70 -60 96L-36 90L-28 112C-20 80 -6 40 8 0Z', shade(c, -10)]);
  s += T(['M8 0C30 40 46 70 60 96L36 90L28 112C20 80 6 40 -8 0Z', shade(c, -18)]);
  s += T(['M0 0C-30 -50 -86 -40 -78 -4C-72 26 -30 20 0 0Z', c]);
  s += T(['M0 0C30 -50 86 -40 78 -4C72 26 30 20 0 0Z', shade(c, -10)]);
  s += T(['M-6 -4C-26 -30 -60 -30 -62 -8C-44 -20 -24 -16 -6 -4Z', shade(c, 14)]);
  s += T(['M6 -4C26 -30 60 -30 62 -8C44 -20 24 -16 6 -4Z', shade(c, -2)]);
  s += g(rect(-16, -16, 32, 32, shade(c, -6), { rx: 10 }) + rect(-12, -13, 14, 12, shade(c, 10), { rx: 5 }), { transform: tr(x, y) + ' scale(' + k + ')' });
  return s;
}

/* snowflakes: exactly six-fold */
(function () {
  const B = '#2b8fd6', L = '#d8f1ff';
  const arm = (c, w) => {
    let a = 'M0 -16V-176';
    [[52, 40, 42], [96, 36, 34], [136, 24, 22]].forEach(([r, len, ang]) => { const p = polar(0, -r, len, -90 - ang), q = polar(0, -r, len, -90 + ang); a += 'M0 ' + f(-r) + 'L' + pt(p[0], p[1]) + 'M0 ' + f(-r) + 'L' + pt(q[0], q[1]); });
    return stroke(a, c, w);
  };
  let s = around(6, 0, 0, () => arm(B, 16)) + around(6, 0, 0, () => arm(L, 5));
  s += around(6, 0, 0, () => path('M0 -190L12 -176L0 -162L-12 -176Z', B) + path('M0 -184L5 -176L0 -168L-5 -176Z', L));
  s += path(K.ngon(0, 0, 6, 30, -90), B) + path(K.ngon(0, 0, 6, 16, -90), L);
  add('snowflake-branched', 'Branched snowflake', 'snowflake snow winter christmas xmas ice cold frozen holiday crystal blue decoration', vb(-178, -204, 356, 408, s));
})();
(function () {
  const B = '#1f6fd1', L = '#cfe8ff';
  let s = '';
  s += around(6, 0, 0, () => path('M0 -40L26 -78L18 -130L0 -176L-18 -130L-26 -78Z', B) + path('M0 -70L12 -92L8 -120L0 -142L-8 -120L-12 -92Z', L) +
    stroke('M18 -128L46 -150M-18 -128L-46 -150M20 -90L50 -104M-20 -90L-50 -104', B, 9) + circle(0, -190, 9, B));
  s += around(6, 0, 0, () => path('M0 -96L10 -70L0 -50L-10 -70Z', B), 30);
  s += path(K.ngon(0, 0, 6, 52, -90), B) + path(K.ngon(0, 0, 6, 36, -60), L) + path(K.ngon(0, 0, 6, 18, -90), B);
  add('snowflake-crystal', 'Crystal snowflake', 'snowflake crystal snow winter christmas xmas ice frozen cold holiday blue decoration', vb(-204, -206, 408, 412, s));
})();

/* candy cane with bow */
(function () {
  const R = '#d62839', W = '#fffaf0', G = '#1b8a4c';
  const w = 26, cx = 70, cy = 0, Rr = 70;
  const out = 'M' + pt(-w, 300) + 'V' + f(cy) + 'A' + f(Rr + w) + ' ' + f(Rr + w) + ' 0 0 1 ' + pt(cx + Rr + w, cy) + 'V40A' + f(w) + ' ' + f(w) + ' 0 0 1 ' + pt(cx + Rr - w, 40) + 'V' + f(cy) + 'A' + f(Rr - w) + ' ' + f(Rr - w) + ' 0 0 0 ' + pt(w, cy) + 'V300A' + f(w) + ' ' + f(w) + ' 0 0 1 ' + pt(-w, 300) + 'Z';
  let s = defs(clipDef('cc', out));
  s += path(out, W);
  let st = '';
  for (let i = -4; i < 12; i++) { const q = clipPoly([[-28, 40 + i * 34], [168, -110 + i * 34], [168, -92 + i * 34], [-28, 58 + i * 34]], -27, -97, 167, 327); if (q.length > 2) st += path(poly(q), R); }
  st += stroke('M14 300V0A56 56 0 0 1 126 -8', '#1f2430', 18, { opacity: 0.12, 'stroke-linecap': 'butt' });
  st += stroke('M-14 290V0A84 84 0 0 1 60 -82', '#ffffff', 7, { opacity: 0.55 });
  s += clip('cc', st);
  s += bow(0, 180, G, 0.7);
  add('candy-cane', 'Candy cane with bow', 'candy cane christmas xmas sweet peppermint red white stripes holiday festive treat', vb(-66, -110, 244, 449, s));
})();

/* stocking */
(function () {
  const R = '#d62839', W = '#fffaf0', G = '#1b8a4c';
  const sock = 'M-70 -60H60V96C60 120 80 136 110 150C150 168 160 210 132 236C110 256 70 252 30 234C-10 216 -50 196 -66 160C-74 140 -70 120 -70 96Z';
  let s = stroke('M-46 -70C-60 -130 -10 -130 -20 -70', '#9a5b2a', 6);
  s += defs(clipDef('sk', sock));
  s += path(sock, R);
  let o = path('M20 -60H160V256H-70C40 240 120 200 60 120C40 90 30 40 20 -60Z', shade(R, -10));
  o += path('M60 172C96 166 140 172 160 196V256H80C96 236 90 200 60 172Z', G) + path('M-70 168C-40 192 0 216 30 236L-70 256Z', G);
  o += stroke('M-50 -20V120', shade(R, 12), 8, { opacity: 0.6 });
  [[-30, 10], [20, 40], [-20, 90], [30, 110], [-40, 60]].forEach(([x, y], i) => { o += path(K.star(x, y, i % 2 ? 6 : 5, 11, i % 2 ? 4 : 5), W, { opacity: 0.9 }); });
  s += clip('sk', o);
  s += path('M-86 -66C-92 -82 -80 -100 -62 -96C-56 -112 -34 -114 -24 -100C-14 -114 8 -114 16 -100C26 -112 48 -110 54 -96C70 -102 86 -86 78 -68C92 -58 88 -30 72 -26C76 -8 58 4 44 -4C34 10 12 10 4 -2C-6 10 -28 10 -36 -2C-48 8 -70 4 -70 -14C-90 -14 -98 -48 -86 -66Z', W);
  s += path('M54 -96C70 -102 86 -86 78 -68C92 -58 88 -30 72 -26C76 -8 58 4 44 -4C34 10 12 10 4 -2C30 -10 50 -30 54 -96Z', '#e6e0d6');
  add('christmas-stocking', 'Christmas stocking', 'stocking christmas xmas sock gifts santa fireplace holiday festive red hanging decoration', vb(-104, -134, 274, 400, s));
})();

/* gingerbread house */
(function () {
  const B = '#b8662c', Ch = '#7a3a16', W = '#fffaf0', R = '#d62839', G = '#1b9e5a';
  let s = '';
  s += path('M-196 232C-150 212 -60 216 0 222C70 212 150 210 198 232C200 246 -198 246 -196 232Z', '#eef3f8');
  /* chimney behind the roof */
  s += rect(66, -76, 40, 80, shade(B, -8)) + rect(86, -76, 20, 80, shade(B, -16)) + path('M60 -78C62 -94 110 -94 112 -78C112 -70 60 -70 60 -78Z', W);
  /* gable and walls */
  const wall = 'M-130 230V40L0 -70L130 40V230Z';
  s += defs(clipDef('gw', wall));
  s += path(wall, B);
  let o = rect(0, -80, 140, 320, shade(B, -9));
  for (let y = 60; y < 230; y += 34) o += stroke('M-130 ' + f(y) + 'H130', shade(B, 8), 2, { opacity: 0.5 });
  s += clip('gw', o);
  /* roof slabs with piped icing */
  const roof = 'M-182 76L0 -116L182 76L146 76L0 -70L-146 76Z';
  s += defs(clipDef('gr', roof));
  s += path(roof, Ch);
  let t = '';
  for (let k = 0; k < 8; k++) { const u = (k + 0.5) / 8; t += circle(-164 + 164 * u, 76 - 192 * u + 20, 13, shade(Ch, 10)) + circle(164 - 164 * u, 76 - 192 * u + 20, 13, shade(Ch, 4)); }
  s += clip('gr', t);
  s += stroke('M-186 78L0 -120L186 78', W, 20);
  for (let k = 0; k < 9; k++) {
    const u = (k + 0.5) / 9, xl = -146 + 146 * u, yl = 76 - 146 * u, xr = 146 - 146 * u;
    s += circle(xl, yl + 2, 7.5, W) + circle(xr, yl + 2, 7.5, W);
  }
  [[-170, 80, 18], [-150, 82, 12], [168, 80, 18], [150, 82, 12]].forEach(([x, y, l]) => { s += path('M' + pt(x - 6, y) + 'V' + f(y + l) + 'A6 6 0 0 0 ' + pt(x + 6, y + l) + 'V' + f(y) + 'Z', W); });
  /* gable window */
  s += circle(0, -6, 26, W) + circle(0, -6, 20, '#ffc93c') + stroke('M0 -26V14M-20 -6H20', W, 4);
  /* windows */
  [-84, 84].forEach(x => { s += rect(x - 28, 92, 56, 56, W, { rx: 8 }) + rect(x - 22, 98, 44, 44, '#ffc93c', { rx: 5 }) + rect(x - 22, 98, 44, 10, '#ffe08a', { rx: 5 }) + stroke('M' + f(x) + ' 98V142M' + f(x - 22) + ' 120H' + f(x + 22), W, 4); });
  /* door */
  s += path('M-36 230V136A36 36 0 0 1 36 136V230Z', W) + path('M-29 230V137A29 29 0 0 1 29 137V230Z', Ch) + path('M2 230V109A29 29 0 0 1 29 137V230Z', shade(Ch, -6)) + circle(16, 182, 5, '#ffc93c');
  /* candies */
  const mint = (x, y, r) => { let m = circle(x, y, r, W); for (let i = 0; i < 6; i += 2) m += path('M' + pt(x, y) + 'L' + pt(...polar(x, y, r, i * 60)) + 'A' + f(r) + ' ' + f(r) + ' 0 0 1 ' + pt(...polar(x, y, r, i * 60 + 60)) + 'Z', R); return m + circle(x, y, r * 0.22, W); };
  s += mint(-104, 60, 14) + mint(104, 60, 14) + mint(-58, 200, 11) + mint(58, 200, 11);
  const drop = (x, c) => path('M' + pt(x - 14, 232) + 'C' + pt(x - 14, 210) + ' ' + pt(x + 14, 210) + ' ' + pt(x + 14, 232) + 'Z', c) + circle(x - 4, 220, 3, '#ffffff', { opacity: 0.6 });
  [-116, -86, 86, 116].forEach((x, i) => { s += drop(x, i % 2 ? R : G); });
  add('gingerbread-house', 'Gingerbread house', 'gingerbread house christmas xmas cookie candy icing holiday baking sweet winter festive', vb(-202, -134, 404, 382, s));
})();

/* gift box with bow, three-quarter view */
(function () {
  const C = '#6f3cc3', Gd = '#f2b632';
  const P = (x, y, t) => [x + 70 * t, y - 30 * t];
  const q = (pts, c) => path(poly(pts), c);
  let s = ellipse(10, 166, 150, 12, '#1f2430', { opacity: 0.13 });
  s += q([[-110, 0], [60, 0], [60, 160], [-110, 160]], C) + q([[60, 0], P(60, 0, 1), P(60, 160, 1), [60, 160]], shade(C, -14));
  s += q([[-40, 0], [-10, 0], [-10, 160], [-40, 160]], Gd) + q([[-28, 0], [-22, 0], [-22, 160], [-28, 160]], shade(Gd, 10));
  s += q([P(60, 0, 0.4), P(60, 0, 0.6), P(60, 160, 0.6), P(60, 160, 0.4)], shade(Gd, -14));
  /* lid */
  s += q([[-118, -30], [68, -30], [68, 12], [-118, 12]], shade(C, 4)) + q([[68, -30], P(68, -30, 1), P(68, 12, 1), [68, 12]], shade(C, -10));
  s += q([[-118, -30], P(-118, -30, 1), P(68, -30, 1), [68, -30]], shade(C, 14));
  s += q([[-40, -30], [-10, -30], [-10, 12], [-40, 12]], Gd) + q([P(68, -30, 0.4), P(68, -30, 0.6), P(68, 12, 0.6), P(68, 12, 0.4)], shade(Gd, -12));
  s += q([[-40, -30], [-10, -30], P(-10, -30, 1), P(-40, -30, 1)], shade(Gd, 10)) + q([P(-118, -30, 0.4), P(68, -30, 0.4), P(68, -30, 0.6), P(-118, -30, 0.6)], shade(Gd, 10));
  s += rect(-110, 12, 170, 6, shade(C, -24), { opacity: 0.3 });
  /* bow on top */
  const c = P(-25, -30, 0.5);
  s += g(path('M0 0C-24 -60 -96 -66 -86 -20C-80 6 -36 8 0 0Z', shade(Gd, -6)) + path('M0 0C-22 -44 -70 -50 -70 -22C-54 -36 -30 -26 0 0Z', shade(Gd, 12)) +
    path('M0 0C24 -60 96 -66 86 -20C80 6 36 8 0 0Z', shade(Gd, -16)) + path('M0 0C22 -44 70 -50 70 -22C54 -36 30 -26 0 0Z', shade(Gd, -2)) +
    path('M-6 2C-30 20 -50 26 -66 28L-56 40C-36 34 -16 24 0 8Z', shade(Gd, -12)) + path('M6 2C30 20 50 26 66 28L56 40C36 34 16 24 0 8Z', shade(Gd, -20)) +
    rect(-14, -12, 28, 22, Gd, { rx: 8 }) + rect(-10, -10, 12, 8, shade(Gd, 14), { rx: 4 }), { transform: tr(c[0], c[1]) });
  add('gift-box', 'Gift box with bow', 'gift present box bow ribbon birthday christmas surprise celebration diwali party wrapped purple gold', vb(-149, -104, 318, 291, s));
})();

/* ---------------------------------------------------------------- Halloween */
(function () {
  const O = '#f77f00', Y = '#ffd23f';
  let s = ellipse(0, 150, 160, 12, '#1f2430', { opacity: 0.13 });
  s += path('M-6 -96C-8 -120 -2 -140 14 -150C22 -146 24 -140 20 -136C10 -126 8 -112 10 -96Z', '#5b7a2a') + path('M4 -98C4 -114 8 -128 16 -140C20 -136 22 -134 20 -132C12 -122 12 -110 14 -98Z', '#6f9334');
  s += stroke('M12 -112C40 -128 64 -118 60 -98C56 -84 40 -90 44 -100', '#4f7a2a', 4);
  const lobe = (x, rx, c) => ellipse(x, 30, rx, 120, c);
  s += lobe(-96, 70, shade(O, -14)) + lobe(96, 70, shade(O, -20)) + lobe(-54, 76, shade(O, -6)) + lobe(54, 76, shade(O, -12)) + lobe(0, 74, O);
  s += stroke('M-120 -40C-136 0 -134 60 -112 100', shade(O, 10), 7, { opacity: 0.7 }) + stroke('M-40 -66C-50 -30 -50 40 -38 110', shade(O, 10), 6, { opacity: 0.6 });
  /* carved face, glowing */
  const cut = (d) => path(d, '#b23a00') + path(d, Y, { transform: 'translate(3 4)' });
  s += cut('M-82 -6L-30 -6L-56 -46Z') + cut('M30 -6L82 -6L56 -46Z') + cut('M-14 26L14 26L0 6Z');
  s += cut('M-96 52C-60 64 -30 70 0 70C30 70 60 64 96 52C88 90 50 118 0 118C-50 118 -88 90 -96 52Z'.replace('M-96 52C-60 64 -30 70 0 70C30 70 60 64 96 52', 'M-96 52L-74 60L-64 50L-48 64L-28 66L-18 56L-4 68L12 68L22 56L32 66L52 62L64 50L76 60L96 52'));
  add('jack-o-lantern', 'Carved pumpkin lantern', 'pumpkin jack o lantern halloween carved spooky autumn october fall glow trick or treat', vb(-176, -162, 352, 326, s));
})();
(function () {
  const W = '#f4f7fc';
  const body = 'M-96 40C-100 -60 -60 -126 0 -126C60 -126 100 -60 96 40L100 150C84 136 70 136 58 156C46 136 30 136 18 158C4 138 -10 138 -22 158C-34 138 -50 136 -60 156C-72 136 -86 136 -100 150Z';
  let s = ellipse(0, 198, 90, 10, '#1f2430', { opacity: 0.12 });
  s += defs(clipDef('gh', body));
  s += path('M-94 10C-126 4 -142 26 -134 40C-124 32 -110 34 -96 44Z', shade(W, -6)) + path('M94 10C126 4 142 26 134 40C124 32 110 34 96 44Z', shade(W, -14));
  s += path(body, W);
  s += clip('gh', path('M30 -126C80 -100 100 -40 96 40L100 160H40C70 110 80 0 30 -126Z', '#d5deec') + path('M-60 120C-20 140 40 140 100 110V160H-100Z', '#dfe6f2', { opacity: 0.7 }));
  s += ellipse(-34, -36, 14, 20, '#2b2f3e') + ellipse(34, -36, 14, 20, '#2b2f3e') + circle(-38, -42, 4.5, '#ffffff') + circle(30, -42, 4.5, '#ffffff');
  s += ellipse(0, 10, 13, 17, '#2b2f3e') + ellipse(-58, -6, 12, 7, '#ff8fb1', { opacity: 0.6 }) + ellipse(58, -6, 12, 7, '#ff8fb1', { opacity: 0.6 });
  add('ghost', 'Cute ghost', 'ghost halloween spooky boo cute sheet phantom trick or treat october party kids', vb(-144, -136, 288, 346, s));
})();
(function () {
  const P = '#4a3672';
  const wing = 'M-26 -6C-60 -40 -120 -58 -190 -46C-170 -30 -160 -10 -162 14C-142 2 -120 4 -110 24C-96 8 -74 10 -66 30C-56 14 -36 14 -26 26Z';
  let half = path(wing, P) + stroke('M-28 -4L-162 12M-40 -14L-112 22M-34 -6L-68 28', shade(P, 12), 3, { opacity: 0.8 });
  half += path('M-26 -6C-60 -40 -120 -58 -190 -46C-150 -46 -90 -36 -26 4Z', shade(P, 10));
  let s = half + mirrorX(path(wing, shade(P, -6)) + stroke('M-28 -4L-162 12M-40 -14L-112 22M-34 -6L-68 28', shade(P, 6), 3, { opacity: 0.8 }), 0);
  s += path('M-20 -40L-28 -70L-6 -50ZM20 -40L28 -70L6 -50Z', shade(P, -4));
  s += ellipse(0, 0, 32, 46, P) + ellipse(10, 6, 20, 38, shade(P, -6)) + circle(0, -30, 26, shade(P, 4));
  s += ellipse(-10, -32, 7, 8, '#ffd23f') + ellipse(10, -32, 7, 8, '#ffd23f') + circle(-9, -32, 3, '#1f2430') + circle(11, -32, 3, '#1f2430');
  s += path('M-8 -18L-4 -10L0 -18ZM8 -18L4 -10L0 -18Z', '#ffffff');
  add('bat', 'Flying bat', 'bat halloween spooky night flying wings dark purple october vampire creepy', vb(-201, -76, 403, 128, s));
})();
(function () {
  const P = '#4b2a7a', O = '#f77f00';
  let s = ellipse(0, 130, 200, 46, shade(P, -12)) + ellipse(0, 124, 196, 40, P) + path('M-196 124A196 40 0 0 1 196 124A196 30 0 0 0 -196 124Z', shade(P, 10));
  const cone = 'M-96 120C-84 60 -60 -10 -30 -70C-14 -100 10 -130 50 -150C80 -164 100 -150 120 -130C96 -136 74 -128 56 -110C40 -90 54 0 96 120C40 134 -40 134 -96 120Z';
  s += defs(clipDef('wh', cone));
  s += path(cone, P);
  s += clip('wh', path('M20 -160C40 -60 60 40 110 130H140V-160Z', shade(P, -10)) + stroke('M-70 100C-60 40 -40 -20 -16 -66', shade(P, 12), 8, { opacity: 0.7 }) + path('M-120 64C-40 80 40 80 120 64V108C40 124 -40 124 -120 108Z', O));
  s += rect(-24, 72, 48, 40, '#ffd23f', { rx: 5 }) + rect(-14, 82, 28, 20, P, { rx: 2 });
  s += path(K.star(-30, -30, 4, 10, 3), '#ffd23f') + path(K.star(30, 20, 4, 8, 2.5), '#ffd23f');
  add('witch-hat', 'Witch hat', 'witch hat halloween costume spooky magic purple orange party october fancy dress', vb(-208, -174, 416, 354, s));
})();

/* ---------------------------------------------------------------- Easter */
function eggD(cx, cy, rx, ry) {
  return 'M' + pt(cx, cy - ry) + 'C' + pt(cx + rx * 0.62, cy - ry) + ' ' + pt(cx + rx, cy - ry * 0.25) + ' ' + pt(cx + rx, cy + ry * 0.22) + 'C' + pt(cx + rx, cy + ry * 0.72) + ' ' + pt(cx + rx * 0.56, cy + ry) + ' ' + pt(cx, cy + ry) +
    'C' + pt(cx - rx * 0.56, cy + ry) + ' ' + pt(cx - rx, cy + ry * 0.72) + ' ' + pt(cx - rx, cy + ry * 0.22) + 'C' + pt(cx - rx, cy - ry * 0.25) + ' ' + pt(cx - rx * 0.62, cy - ry) + ' ' + pt(cx, cy - ry) + 'Z';
}
function egg(id, rx, ry, c, c2, style) {
  const d = eggD(0, 0, rx, ry);
  let s = defs(clipDef(id, d)) + path(d, shade(c, -12));
  let o = path(eggD(-rx * 0.08, -ry * 0.05, rx * 0.97, ry * 0.97), c);
  const W = '#ffffff';
  if (style === 0) {
    let z = 'M' + pt(-rx, -4);
    for (let i = 0; i <= 10; i++) z += 'L' + pt(-rx + i * rx / 5, i % 2 ? 12 : -10);
    o += rect(-rx, -ry * 0.42, rx * 2, 12, c2) + rect(-rx, ry * 0.42, rx * 2, 12, c2) + stroke(z, W, 6);
    for (let i = 0; i < 5; i++) o += circle(-rx * 0.8 + i * rx * 0.4, -ry * 0.68, 4, W) + circle(-rx * 0.8 + i * rx * 0.4, ry * 0.7, 4, W);
  } else if (style === 1) {
    o += stroke(K.wave(-rx, rx, -ry * 0.2, 9, rx * 0.7), c2, 12) + stroke(K.wave(-rx, rx, ry * 0.35, 9, rx * 0.7), W, 7);
    [[-0.4, -0.6], [0.3, -0.62], [-0.05, -0.85], [-0.5, 0.75], [0.1, 0.78], [0.55, 0.65]].forEach(([a, b]) => { o += circle(a * rx, b * ry, 6, c2); });
  } else {
    for (let i = -3; i <= 3; i++) o += rect(-rx, i * ry * 0.26 - 5, rx * 2, 10, i % 2 ? c2 : W);
    o += around(5, 0, -ry * 0.62, () => ellipse(0, -ry * 0.62 - 8, 4, 8, W)) + circle(0, -ry * 0.62, 4, c2);
  }
  o += ellipse(-rx * 0.42, -ry * 0.42, rx * 0.14, ry * 0.2, '#ffffff', { opacity: 0.45, transform: rot(20, -rx * 0.42, -ry * 0.42) });
  return s + clip(id, o);
}
function grass(x0, x1, y, h, seed, c) {
  const q = rng(seed);
  let d = 'M' + pt(x0, y);
  const n = Math.round((x1 - x0) / 10);
  for (let i = 0; i < n; i++) { const xa = x0 + i * (x1 - x0) / n, xb = xa + (x1 - x0) / n; d += 'Q' + pt(xa + 2, y - h * (0.5 + q() * 0.5) * 0.6) + ' ' + pt((xa + xb) / 2 + (q() - 0.5) * 8, y - h * (0.5 + q() * 0.5)) + 'Q' + pt(xb - 2, y - h * 0.3) + ' ' + pt(xb, y); }
  return path(d + 'Z', c || '#4caf3a');
}
(function () {
  let s = ellipse(0, 132, 190, 12, '#1f2430', { opacity: 0.12 });
  s += g(egg('e1', 70, 92, '#2ec4b6', '#f72585', 1), { transform: tr(0, -14) });
  s += g(egg('e2', 64, 84, '#ff6fa5', '#ffd23f', 0), { transform: tr(-94, 34) + ' ' + rot(-14) });
  s += g(egg('e3', 64, 84, '#ffc93c', '#7b2cbf', 2), { transform: tr(96, 36) + ' ' + rot(12) });
  s += grass(-186, 186, 132, 40, 4, '#3f9e3a') + grass(-170, 170, 134, 26, 9, '#5cbf4a');
  add('easter-eggs', 'Decorated Easter eggs', 'easter eggs decorated painted spring holiday pastel colourful egg hunt celebration', vb(-198, -120, 396, 272, s));
})();
(function () {
  const T = '#c88a4a';
  let s = ellipse(0, 170, 180, 12, '#1f2430', { opacity: 0.12 });
  s += path('M-150 0C-150 -150 150 -150 150 0', 'none', { stroke: shade(T, -14), 'stroke-width': 18, 'stroke-linecap': 'round' }) + path('M-150 0C-150 -150 150 -150 150 0', 'none', { stroke: shade(T, 4), 'stroke-width': 6, 'stroke-dasharray': '10 12', 'stroke-linecap': 'round' });
  s += grass(-150, 150, 8, 40, 2, '#3f9e3a');
  s += g(egg('b1', 46, 60, '#ff6fa5', '#ffd23f', 0), { transform: tr(-70, -22) + ' ' + rot(-18) });
  s += g(egg('b2', 46, 60, '#2ec4b6', '#f72585', 2), { transform: tr(60, -24) + ' ' + rot(16) });
  s += g(egg('b3', 50, 64, '#ffc93c', '#7b2cbf', 1), { transform: tr(-4, -34) });
  s += grass(-160, 160, 18, 28, 7, '#5cbf4a');
  const body = 'M-168 10H168L144 140C140 158 126 166 108 166H-108C-126 166 -140 158 -144 140Z';
  s += defs(clipDef('bk', body));
  s += path(body, T);
  let o = '';
  for (let r = 0; r < 6; r++) {
    const y = 26 + r * 24;
    o += rect(-160, y, 320, 22, shade(T, r % 2 ? -3 : 3), { rx: 11 });
    let h = '';
    for (let x = -156; x < 150; x += 14) h += r % 2 ? 'M' + pt(x, y + 4) + 'L' + pt(x + 9, y + 18) : 'M' + pt(x + 9, y + 4) + 'L' + pt(x, y + 18);
    o += stroke(h, shade(T, -14), 4);
  }
  o += path('M30 10H168V166H60C120 140 140 60 30 10Z', '#1f2430', { opacity: 0.1 });
  s += clip('bk', o);
  s += rect(-176, 0, 352, 26, shade(T, -10), { rx: 13 }) + rect(-170, 3, 340, 9, shade(T, 8), { rx: 4.5 });
  add('easter-basket', 'Easter basket with eggs', 'easter basket eggs spring holiday wicker grass egg hunt colourful pastel celebration', vb(-186, -123, 372, 306, s));
})();

/* ---------------------------------------------------------------- love and weddings */
function heartD(cx, cy, w) {
  const P = (x, y) => pt(cx + x * w, cy + y * w);
  return 'M' + P(0, 0.95) + 'C' + P(-0.2, 0.72) + ' ' + P(-1, 0.32) + ' ' + P(-1, -0.32) + 'C' + P(-1, -0.72) + ' ' + P(-0.72, -0.98) + ' ' + P(-0.48, -0.98) +
    'C' + P(-0.22, -0.98) + ' ' + P(-0.06, -0.82) + ' ' + P(0, -0.62) + 'C' + P(0.06, -0.82) + ' ' + P(0.22, -0.98) + ' ' + P(0.48, -0.98) +
    'C' + P(0.72, -0.98) + ' ' + P(1, -0.72) + ' ' + P(1, -0.32) + 'C' + P(1, 0.32) + ' ' + P(0.2, 0.72) + ' ' + P(0, 0.95) + 'Z';
}
function glossyHeart(id, cx, cy, w, c) {
  let s = defs(clipDef(id, heartD(cx, cy, w))) + path(heartD(cx, cy, w), shade(c, -14));
  let o = path(heartD(cx - w * 0.05, cy - w * 0.05, w * 0.95), c);
  o += path(heartD(cx - w * 0.1, cy - w * 0.12, w * 0.8), shade(c, 6), { opacity: 0.7 });
  o += path('M' + pt(cx - w * 0.82, cy - w * 0.3) + 'C' + pt(cx - w * 0.84, cy - w * 0.66) + ' ' + pt(cx - w * 0.62, cy - w * 0.84) + ' ' + pt(cx - w * 0.4, cy - w * 0.82) + 'C' + pt(cx - w * 0.58, cy - w * 0.72) + ' ' + pt(cx - w * 0.7, cy - w * 0.56) + ' ' + pt(cx - w * 0.72, cy - w * 0.3) + 'Z', '#ffffff', { opacity: 0.7 });
  o += circle(cx - w * 0.76, cy - w * 0.14, w * 0.05, '#ffffff', { opacity: 0.7 });
  o += stroke('M' + pt(cx + w * 0.86, cy - w * 0.1) + 'C' + pt(cx + w * 0.8, cy + w * 0.24) + ' ' + pt(cx + w * 0.5, cy + w * 0.5) + ' ' + pt(cx + w * 0.24, cy + w * 0.68), shade(c, 10), w * 0.04, { opacity: 0.8 });
  return s + clip(id, o);
}
add('heart-glossy', 'Glossy heart', 'heart love valentine glossy red romance wedding anniversary like favourite shiny', vb(-146, -142, 292, 288, glossyHeart('h', 0, 0, 140, '#e0263c')));
(function () {
  let s = g(glossyHeart('h1', 0, 0, 110, '#ff5c8a'), { transform: tr(-62, -10) + ' ' + rot(-14) });
  s += g(glossyHeart('h2', 0, 0, 110, '#d61f3c'), { transform: tr(70, 26) + ' ' + rot(12) });
  s += path(K.star(-150, -110, 4, 16, 4), '#ff5c8a') + path(K.star(170, -84, 4, 12, 3), '#d61f3c') + path(K.star(150, 150, 4, 10, 3), '#ff5c8a');
  add('two-hearts', 'Two hearts', 'two hearts love couple valentine romance wedding anniversary pink red together pair', vb(-207, -153, 419, 325, s));
})();

/* love letter */
(function () {
  const P = '#f6c6d4', R = '#c8102e';
  let s = ellipse(0, 132, 186, 10, '#1f2430', { opacity: 0.1 });
  s += rect(-180, -110, 360, 236, P, { rx: 12 });
  s += path('M-180 114L-12 0H12L180 114V114C180 120 176 126 168 126H-168C-176 126 -180 120 -180 114Z', shade(P, -6));
  s += path('M-180 114L-30 10L-180 -96Z', shade(P, 3)) + path('M180 114L30 10L180 -96Z', shade(P, -9));
  s += path('M-180 -98C-180 -106 -174 -110 -168 -110H168C174 -110 180 -106 180 -98L12 26C4 32 -4 32 -12 26Z', shade(P, 6));
  s += path('M-176 -104L0 24L176 -104', 'none', { stroke: shade(P, -14), 'stroke-width': 2, opacity: 0.5 });
  /* wax seal */
  s += path(K.wavyCircle(0, 22, 44, 9, 3.5), shade(R, -8)) + circle(0, 22, 34, R) + path(heartD(0, 22, 20), shade(R, -16)) + path(heartD(-1, 20, 18), shade(R, 14));
  s += path(heartD(130, -150, 18), '#ff5c8a') + path(heartD(164, -186, 11), R) + path(heartD(104, -196, 9), '#ff5c8a');
  add('love-letter', 'Love letter with heart seal', 'love letter envelope heart seal valentine mail romance wedding invitation card message', vb(-192, -214, 384, 360, s));
})();

/* wedding rings */
(function () {
  const ring = (id, cx, cy, r, t) => {
    const band = K.circ(cx, cy, r) + K.circ(cx, cy + 5, r - t);
    return defs(brass(id, cx - r, cx + r)) + path(band, url(id), { 'fill-rule': 'evenodd' }) + path(K.circ(cx, cy + 5, r - t) + K.circ(cx, cy + 10, r - t + 2), '#9c6a10', { 'fill-rule': 'evenodd', opacity: 0.55 });
  };
  let s = ellipse(10, 166, 170, 12, '#1f2430', { opacity: 0.12 });
  s += ring('ra', 66, 40, 104, 20);
  s += ring('rb', -60, 52, 112, 26);
  s += defs(clipDef('rk', 'M40 -80H200V40H40Z'));
  s += clip('rk', ring('rc', 66, 40, 104, 20));
  /* diamond */
  const dx = 66, dy = -78;
  s += path(poly([[dx - 20, dy + 10], [dx + 20, dy + 10], [dx + 12, dy + 22], [dx - 12, dy + 22]]), '#c48a1c');
  s += path(poly([[dx - 34, dy - 10], [dx - 20, dy - 28], [dx + 20, dy - 28], [dx + 34, dy - 10], [dx, dy + 22]]), '#bfe6f5');
  s += path(poly([[dx - 34, dy - 10], [dx - 20, dy - 28], [dx - 8, dy - 10]]), '#ffffff') + path(poly([[dx - 8, dy - 10], [dx + 8, dy - 10], [dx, dy - 28], [dx - 20, dy - 28]]), '#e4f6fc');
  s += path(poly([[dx + 8, dy - 10], [dx + 20, dy - 28], [dx + 34, dy - 10]]), '#9fd4ea') + path(poly([[dx - 34, dy - 10], [dx + 34, dy - 10], [dx, dy + 22]]), '#8cc8e2');
  s += path(poly([[dx - 34, dy - 10], [dx - 8, dy - 10], [dx, dy + 22]]), '#b6e1f2') + path(K.star(dx - 30, dy - 38, 4, 12, 3), '#bfe6f5');
  add('wedding-rings', 'Wedding rings', 'wedding rings engagement ring diamond gold marriage proposal anniversary couple bride groom', vb(-184, -139, 372, 320, s));
})();

/* flower helpers for weddings */
function rose(x, y, r, c) {
  return circle(x, y, r, shade(c, -8)) + circle(x - r * 0.08, y - r * 0.08, r * 0.82, c) +
    stroke('M' + pt(x - r * 0.55, y + r * 0.1) + 'A' + f(r * 0.6) + ' ' + f(r * 0.6) + ' 0 0 1 ' + pt(x + r * 0.5, y - r * 0.2) + 'M' + pt(x + r * 0.3, y + r * 0.35) + 'A' + f(r * 0.4) + ' ' + f(r * 0.4) + ' 0 0 1 ' + pt(x - r * 0.3, y - r * 0.15) + 'M' + pt(x - r * 0.12, y + r * 0.1) + 'A' + f(r * 0.18) + ' ' + f(r * 0.18) + ' 0 1 1 ' + pt(x + r * 0.12, y), shade(c, -16), r * 0.1);
}
function bloom(x, y, r, c, n) {
  return around(n || 5, x, y, () => ellipse(x, y - r * 0.55, r * 0.42, r * 0.55, c)) + circle(x, y, r * 0.3, '#ffc93c');
}

/* wedding arch */
(function () {
  const Gd = '#e2b04a', G = '#2f8f52', Pk = '#f28ab2', Rs = '#e0457b', Dr = '#f8dbe6';
  let s = ellipse(0, 316, 214, 12, '#1f2430', { opacity: 0.1 });
  const archD = 'M-160 312V-10A160 160 0 0 1 160 -10V312';
  s += stroke(archD, shade(Gd, -14), 22) + stroke(archD, Gd, 12) + stroke('M-163 300V-10A163 163 0 0 1 -60 -161', shade(Gd, 16), 4);
  s += rect(-186, 300, 52, 16, shade(Gd, -14), { rx: 4 }) + rect(134, 300, 52, 16, shade(Gd, -14), { rx: 4 });
  const drape = 'M-152 -60C-120 -126 -64 -164 0 -170C-40 -120 -96 -40 -142 96C-136 150 -150 230 -176 312H-150C-136 250 -126 170 -136 110C-152 60 -158 0 -152 -60Z';
  const half = path(drape, Dr) + stroke('M-60 -150C-90 -100 -120 -20 -140 80M-30 -160C-70 -100 -110 0 -140 96', '#efc0d1', 3, { opacity: 0.8 }) + stroke('M-142 120C-146 190 -156 250 -166 312', '#efc0d1', 3);
  s += half + mirrorX(half, 0);
  const leaves = (pts) => pts.map(([x, y, a, l]) => g(leaf(l, l * 0.3, G, 4), { transform: tr(x, y) + ' ' + rot(a) })).join('');
  const cluster = (x, y, k, flip) => {
    const P = (a, b) => [x + (flip ? -a : a) * k, y + b * k];
    let c = leaves([[...P(-40, -6), flip ? 20 : 160, 50 * k], [...P(40, 10), flip ? 160 : 20, 50 * k], [...P(0, -30), -90 + (flip ? 30 : -30), 44 * k], [...P(-20, 30), 120, 40 * k], [...P(20, 34), 60, 40 * k]]);
    c += rose(...P(-22, 0), 28 * k, Pk) + rose(...P(20, -10), 22 * k, '#fff4f7') + rose(...P(14, 22), 20 * k, Rs) + rose(...P(-36, 26), 16 * k, '#fff4f7');
    c += bloom(...P(36, 22), 12 * k, '#ffffff') + bloom(...P(-4, -30), 11 * k, '#ffffff');
    return c;
  };
  s += cluster(-128, -92, 1.2) + cluster(-58, -158, 0.9, true) + cluster(146, 200, 1.1, true);
  add('wedding-arch', 'Floral wedding arch', 'wedding arch floral flowers roses ceremony marriage altar decoration bride groom venue drape', vb(-254, -239, 516, 584, s));
})();

/* tiered wedding cake */
(function () {
  const Pk = '#f28ab2', Gd = '#f2b632';
  let s = ellipse(0, 244, 190, 12, '#1f2430', { opacity: 0.12 });
  s += path('M-40 236H40L28 214H-28Z', shade(Gd, -10)) + ellipse(0, 212, 170, 16, shade(Gd, -6)) + ellipse(0, 208, 166, 13, Gd);
  const tier = (y, w, h, id, W) => {
    const d = 'M' + pt(-w, y) + 'V' + f(y + h) + 'A' + f(w) + ' ' + f(w * 0.12) + ' 0 0 0 ' + pt(w, y + h) + 'V' + f(y) + 'Z';
    let t = defs(clipDef(id, d)) + path(d, W);
    t += clip(id, rect(w * 0.35, y - 20, w * 0.7, h + w * 0.2, shade(W, -9)) + rect(-w * 0.82, y, w * 0.1, h, '#ffffff') +
      path(Array.from({ length: 6 }, (_, i) => { const x0 = -w + i * w / 3, x1 = x0 + w / 3; return 'M' + pt(x0, y + 4) + 'Q' + pt((x0 + x1) / 2, y + h * 0.55) + ' ' + pt(x1, y + 4); }).join(''), 'none', { stroke: Pk, 'stroke-width': 3.5, opacity: 0.9 }));
    t += ellipse(0, y, w, w * 0.12, shade(W, 3));
    for (let i = 0; i <= 14; i++) { const x = -w + i * w / 7, yy = y + h + Math.sqrt(Math.max(0, 1 - (x / w) * (x / w))) * w * 0.12; t += circle(x, yy, 4.5, '#fffaf0') + circle(x - 1, yy - 1.5, 1.6, '#ffffff'); }
    return t;
  };
  s += tier(110, 150, 88, 't1', '#fdf1de') + tier(30, 110, 78, 't2', '#fbdce6') + tier(-40, 72, 68, 't3', '#fdf1de');
  /* cascade of roses */
  s += rose(64, -36, 20, Pk) + rose(42, -18, 14, '#fff4f7') + rose(96, 36, 22, Pk) + rose(118, 60, 15, '#e0457b') + rose(-104, 118, 22, Pk) + rose(-128, 140, 16, '#e0457b') + rose(-80, 132, 14, '#fff4f7');
  s += g(leaf(30, 9, '#2f8f52', 3), { transform: tr(76, -22) + ' ' + rot(30) }) + g(leaf(30, 9, '#2f8f52', 3), { transform: tr(110, 48) + ' ' + rot(-20) }) + g(leaf(30, 9, '#2f8f52', -3), { transform: tr(-116, 128) + ' ' + rot(150) });
  /* topper */
  s += stroke('M0 -40V-84', Gd, 3) + path(heartD(0, -104, 24), shade('#e0263c', -6)) + path(heartD(-2, -106, 20), '#e0263c') + circle(-10, -114, 3.5, '#ffffff', { opacity: 0.7 });
  add('wedding-cake', 'Tiered wedding cake', 'wedding cake tiered three tier roses celebration marriage anniversary bakery dessert party white', vb(-192, -136, 384, 392, s));
})();

/* champagne glasses clinking */
function flute(id, fill, ang) {
  const bowl = 'M-30 -170H30C30 -110 26 -60 10 -22C6 -12 4 -6 4 0H-4C-4 -6 -6 -12 -10 -22C-26 -60 -30 -110 -30 -170Z';
  let s = defs(clipDef(id, bowl));
  s += path(bowl, '#d3e6ef', { opacity: 0.95 });
  s += clip(id, g(rect(-40, fill, 80, 126, '#f6c14a') + rect(12, fill, 28, 126, '#e0a52a') + rect(-40, fill, 80, 5, '#ffe08a') +
    [[-8, 0.3, 3], [6, 0.5, 2.5], [-2, 0.7, 2], [10, 0.25, 2], [-12, 0.6, 2.2]].map(([x, t, r]) => circle(x, fill + (-10 - fill) * t, r, '#fff4d6')).join(''), { transform: rot(-ang, 0, fill) }) +
    stroke('M-22 -160C-22 -110 -18 -70 -8 -34', '#ffffff', 4, { opacity: 0.7 }));
  s += rect(-3.5, 0, 7, 92, '#c9dbe5') + rect(-3.5, 0, 3, 92, '#eef6fa');
  s += ellipse(0, 96, 40, 9, '#c9dbe5') + ellipse(-4, 94, 30, 5, '#eef6fa');
  s += ellipse(0, -170, 30, 4, '#ffffff', { opacity: 0.9 });
  return s;
}
(function () {
  let s = g(flute('fa', -112, 18), { transform: tr(-78, 60) + ' ' + rot(18) });
  s += g(flute('fb', -108, -18), { transform: tr(78, 60) + ' ' + rot(-18) });
  [[-14, -116, 6], [6, -132, 4.5], [22, -114, 5], [-30, -134, 3.5], [30, -142, 3.5], [0, -154, 3]].forEach(([x, y, r]) => { s += circle(x, y, r, '#f6c14a'); });
  s += stroke('M-26 -160L-40 -182M0 -172V-198M26 -160L40 -182', '#f2b632', 4);
  add('champagne-glasses', 'Champagne glasses clinking', 'champagne glasses cheers toast clink celebration new year wedding party anniversary drinks bubbly', vb(-160, -209, 320, 405, s));
})();

/* paisley motif */
(function () {
  const M = '#8c1c3a', Gd = '#f2b632', Cr = '#fff1d6';
  const segs = [[[0, 150], [-100, 150], [-132, 60], [-112, -12]], [[-112, -12], [-94, -76], [-36, -108], [20, -132]], [[20, -132], [56, -146], [72, -170], [56, -200]],
    [[56, -200], [110, -170], [126, -100], [112, -30]], [[112, -30], [100, 70], [64, 150], [0, 150]]];
  const D = (k, ox, oy) => { const T = (p) => pt(ox + (p[0] - ox) * k, oy + (p[1] - oy) * k); return 'M' + T(segs[0][0]) + segs.map(s => 'C' + T(s[1]) + ' ' + T(s[2]) + ' ' + T(s[3])).join('') + 'Z'; };
  let s = '';
  /* outer fringe of little petals */
  segs.forEach((sg, i) => {
    for (let j = 0; j < (i === 2 ? 3 : 7); j++) {
      const t = (j + 0.5) / (i === 2 ? 3 : 7), p = bz(sg[0], sg[1], sg[2], sg[3], t), q2 = bz(sg[0], sg[1], sg[2], sg[3], t + 0.01);
      const a = Math.atan2(q2[1] - p[1], q2[0] - p[0]) * 180 / Math.PI - 90;
      s += g(path('M0 0C-9 -4 -10 -16 0 -24C10 -16 9 -4 0 0Z', Gd) + circle(0, -12, 2.5, M), { transform: tr(p[0], p[1]) + ' ' + rot(a + 180) });
    }
  });
  s += path(D(1, 0, 40), M) + path(D(0.88, 4, 46), Cr) + path(D(0.8, 6, 50), M);
  s += path(D(0.56, 10, 60), Gd) + path(D(0.46, 12, 64), M);
  /* flower in the bulb */
  s += around(8, 6, 74, () => ellipse(6, 50, 8, 16, Cr)) + circle(6, 74, 12, Gd) + circle(6, 74, 5, M);
  s += around(16, 6, 74, () => circle(6, 28, 3, Gd));
  /* dotted line and buds in the band */
  let dots = '';
  segs.forEach((sg, i) => { const n = i === 2 ? 3 : 9; for (let j = 0; j < n; j++) { const t = (j + 0.5) / n, p = bz(sg[0], sg[1], sg[2], sg[3], t); dots += circle(6 + (p[0] - 6) * 0.84, 50 + (p[1] - 50) * 0.84, 3, M); } });
  s += dots;
  s += around(6, 6, 74, () => circle(6, 8, 4, Gd), 30) + path(K.star(30, -40, 4, 12, 3.5), Gd) + circle(24, -10, 3.5, Gd) + circle(42, -72, 3, Gd);
  add('paisley', 'Paisley motif', 'paisley mehndi henna motif ornament indian wedding mango boteh traditional pattern decoration', vb(-137, -222, 273, 393, s));
})();

/* ---------------------------------------------------------------- babies and birthdays */
(function () {
  const Bl = '#4aa8e0', Bg = '#f3c49a';
  let s = ellipse(0, 158, 80, 8, '#1f2430', { opacity: 0.12 });
  /* teat */
  s += path('M-40 -118C-40 -140 -18 -150 -14 -170C-12 -186 -8 -194 0 -194C8 -194 12 -186 14 -170C18 -150 40 -140 40 -118Z', Bg);
  s += path('M4 -192C10 -186 12 -178 14 -170C18 -150 40 -140 40 -118H14C20 -140 12 -160 4 -192Z', shade(Bg, -10));
  s += stroke('M-8 -180C-10 -168 -12 -156 -22 -142', '#ffffff', 4, { opacity: 0.6 });
  /* collar */
  s += rect(-60, -124, 120, 44, Bl, { rx: 10 }) + rect(14, -124, 46, 44, shade(Bl, -10), { rx: 10 }) + rect(-60, -124, 120, 8, shade(Bl, 14), { rx: 4 });
  s += stroke('M-40 -112V-90M-24 -112V-90M-8 -112V-90M8 -112V-90M24 -112V-90M40 -112V-90', shade(Bl, -18), 3, { opacity: 0.6 });
  /* bottle body with milk */
  const body = 'M-54 -80H54C60 -60 64 -40 64 -10V120C64 138 50 152 32 152H-32C-50 152 -64 138 -64 120V-10C-64 -40 -60 -60 -54 -80Z';
  s += defs(clipDef('bt', body));
  s += path(body, '#d6ebf7');
  s += clip('bt', rect(-64, -10, 128, 162, '#fffaf0') + ellipse(0, -10, 64, 9, '#ffffff') + rect(22, -80, 42, 232, '#1f2430', { opacity: 0.06 }) + rect(-48, -60, 12, 190, '#ffffff', { opacity: 0.7, rx: 6 }));
  s += stroke('M30 -40H50M38 -10H50M30 20H50M38 50H50M30 80H50M38 110H50', Bl, 4);
  s += path(heartD(-6, 66, 20), '#ff6fa5');
  add('baby-bottle', 'Baby feeding bottle', 'baby bottle feeding milk newborn infant baby shower nursery feeder kids', vb(-88, -205, 176, 382, s));
})();
(function () {
  const C = '#5b8def', Cr = '#fff4e0', I = '#2b2f3e';
  let s = ellipse(0, 250, 200, 10, '#1f2430', { opacity: 0.12 });
  /* chassis */
  s += stroke('M-90 196L60 96M90 196L-60 96', '#7c818f', 8) + stroke('M150 10L232 -96', '#7c818f', 9) + stroke('M222 -96H252', I, 16);
  const wheel = (x) => circle(x, 196, 50, I) + circle(x, 196, 38, '#e9ecf2') + around(8, x, 196, () => stroke('M' + pt(x, 196) + 'V158', '#9aa3b2', 3)) + circle(x, 196, 10, '#7c818f');
  s += wheel(-100) + wheel(100);
  /* body */
  const body = 'M-160 0H160C160 80 100 132 0 132C-100 132 -160 80 -160 0Z';
  s += defs(clipDef('pr', body));
  s += path(body, C);
  s += clip('pr', path('M20 0H170V140H0C80 120 130 70 20 0Z', shade(C, -10)) + stroke('M-140 30C-130 70 -100 100 -60 114', shade(C, 12), 8, { opacity: 0.7 }));
  s += rect(-170, -10, 340, 22, Cr, { rx: 11 }) + rect(-170, 4, 340, 8, shade(Cr, -8), { rx: 4 });
  /* hood */
  const segs = 5;
  for (let i = 0; i < segs; i++) {
    const a0 = 180 + i * 90 / segs, a1 = a0 + 90 / segs, p0 = polar(-6, -10, 156, a0), p1 = polar(-6, -10, 156, a1);
    s += path('M-6 -10L' + pt(p0[0], p0[1]) + 'A156 156 0 0 1 ' + pt(p1[0], p1[1]) + 'Z', i % 2 ? shade(C, -6) : shade(C, 6));
  }
  s += stroke('M-162 -10A156 156 0 0 1 -6 -166', Cr, 8);
  s += path(K.circ(-6, -10, 18), Cr);
  s += path(heartD(60, 64, 24), Cr, { opacity: 0.9 });
  add('baby-pram', 'Baby pram', 'pram baby carriage stroller buggy newborn baby shower infant nursery walk blue', vb(-214, -180, 479, 453, s));
})();
(function () {
  const Y = '#ffc93c', P = '#ff5c93';
  const c30 = Math.cos(K.rad(30)), s30 = Math.sin(K.rad(30));
  const R = (x, y) => [x * c30 - y * s30, x * s30 + y * c30];
  const L = (pts) => poly(pts.map(p => R(p[0], p[1])));
  let s = '';
  s += stroke('M' + pt(...R(0, 60)) + 'L' + pt(...R(0, 206)), P, 28) + stroke('M' + pt(...R(-7, 66)) + 'L' + pt(...R(-7, 200)), shade(P, 14), 7) + stroke('M' + pt(...R(8, 66)) + 'L' + pt(...R(8, 200)), shade(P, -10), 6);
  const rc = R(0, 236);
  s += path(K.circ(rc[0], rc[1], 34) + K.circ(rc[0], rc[1], 20), Y, { 'fill-rule': 'evenodd' });
  const a0 = polar(rc[0], rc[1], 34, -40), a1 = polar(rc[0], rc[1], 34, 100), b0 = polar(rc[0], rc[1], 20, 100), b1 = polar(rc[0], rc[1], 20, -40);
  s += path('M' + pt(a0[0], a0[1]) + 'A34 34 0 0 1 ' + pt(a1[0], a1[1]) + 'L' + pt(b0[0], b0[1]) + 'A20 20 0 0 0 ' + pt(b1[0], b1[1]) + 'Z', shade(Y, -14));
  s += path(K.roundPoly([R(-26, 40), R(26, 40), R(26, 70), R(-26, 70)].map(p => p), 0.18), Y) + path(K.roundPoly([R(6, 40), R(26, 40), R(26, 70), R(6, 70)], 0.2), shade(Y, -12));
  const bc = R(0, -40);
  s += defs(clipDef('rt', K.circ(bc[0], bc[1], 84)));
  s += circle(bc[0], bc[1], 84, shade(Y, -14));
  const lc = R(-6, -46);
  let o = circle(lc[0], lc[1], 78, Y) + path(L([[-86, -62], [86, -62], [86, -32], [-86, -32]]), P) + path(L([[-86, -62], [86, -62], [86, -54], [-86, -54]]), shade(P, 14));
  for (let i = 0; i < 7; i++) o += circle(...R(-60 + i * 20, -82), 4.5, P);
  for (let i = 0; i < 6; i++) o += path(K.star(...R(-50 + i * 20, -6), 5, 7, 3), '#ffffff');
  const hc = R(-40, -86);
  o += ellipse(hc[0], hc[1], 18, 10, '#ffffff', { opacity: 0.6 });
  s += clip('rt', o);
  add('baby-rattle', 'Baby rattle', 'rattle baby toy newborn infant baby shower nursery play kids yellow pink', vb(-163, -132, 279, 381, s));
})();
(function () {
  const Y = '#ffd23f', Pk = '#ff6fa5';
  const half = 'M0 -128C18 -128 34 -140 42 -160L96 -150L144 -104L118 -68L90 -86V40C90 80 60 110 32 120V146H0Z';
  const full = half + 'M0 -128C-18 -128 -34 -140 -42 -160L-96 -150L-144 -104L-118 -68L-90 -86V40C-90 80 -60 110 -32 120V146H0Z';
  let s = defs(clipDef('on', full));
  s += path(half, Y) + mirrorX(path(half, Y), 0);
  s += clip('on', path('M30 -160H144V146H20C60 120 80 40 30 -160Z', shade(Y, -9)) + stroke('M-74 -70V40', shade(Y, 10), 8, { opacity: 0.7 }));
  s += stroke('M-42 -160C-34 -140 -18 -128 0 -128C18 -128 34 -140 42 -160', '#ffffff', 8);
  s += path('M118 -68L144 -104L134 -110L110 -76Z', shade(Y, -18)) + path('M-118 -68L-144 -104L-134 -110L-110 -76Z', shade(Y, -6));
  s += stroke('M-32 122C-24 128 -12 130 0 130C12 130 24 128 32 122', shade(Y, -14), 4);
  s += circle(-16, 138, 4, '#ffffff') + circle(16, 138, 4, '#ffffff');
  s += path(heartD(0, -30, 34), Pk) + path(heartD(-3, -33, 26), shade(Pk, 10)) + circle(-16, -44, 4, '#ffffff', { opacity: 0.7 });
  add('baby-onesie', 'Baby onesie', 'onesie baby bodysuit romper newborn infant clothes baby shower nursery outfit yellow', vb(-153, -169, 306, 324, s));
})();

/* ---------------------------------------------------------------- New Year */
(function () {
  const burst = (x, y, r, cs, n) => {
    const d = cs.map(() => ''), d2 = cs.map(() => '');
    let o = '';
    for (let i = 0; i < n; i++) {
      const a = i * 360 / n, k = i % cs.length, k2 = (i + 1) % cs.length, p0 = polar(x, y, r * 0.3, a), p1 = polar(x, y, r * 0.86, a), p2 = polar(x, y, r, a);
      d[k] += 'M' + pt(p0[0], p0[1]) + 'L' + pt(p1[0], p1[1]);
      o += circle(p2[0], p2[1], r * 0.045, cs[k]);
      const p3 = polar(x, y, r * 0.52, a + 180 / n), p4 = polar(x, y, r * 0.7, a + 180 / n);
      d2[k2] += 'M' + pt(p3[0], p3[1]) + 'L' + pt(p4[0], p4[1]);
    }
    cs.forEach((c, k) => { o = stroke(d[k], c, r * 0.045) + stroke(d2[k], c, r * 0.032) + o; });
    return o + path(K.star(x, y, 4, r * 0.18, r * 0.05), '#fff4d6') + circle(x, y, r * 0.05, '#ffffff');
  };
  let s = burst(0, 0, 160, ['#f2b632', '#e0218a'], 24, 1) + burst(-196, -90, 86, ['#3a86ff', '#4cc9f0'], 16, 2) + burst(190, -70, 96, ['#2bb24c', '#f2b632'], 18, 3) + burst(-150, 120, 58, ['#ff6d00', '#f2b632'], 12, 4) + burst(170, 130, 52, ['#9d4edd', '#e0218a'], 12, 5);
  add('fireworks', 'Fireworks', 'fireworks celebration new year diwali party festival night sky bursts colourful independence day', vb(-303, -197, 611, 399, s));
})();
(function () {
  const N = '#1d3557', Gd = '#f2b632';
  let s = ellipse(0, 196, 140, 10, '#1f2430', { opacity: 0.12 });
  s += stroke('M-90 120L-120 184M90 120L120 184', shade(Gd, -16), 12);
  s += defs(brass('cg', -150, 150) + brass('ch', -40, 40));
  const bell = (x, a) => g(path('M-44 0C-44 -40 -24 -60 0 -60C24 -60 44 -40 44 0Z', url('cg')) + rect(-50, -4, 100, 12, shade(Gd, -14), { rx: 6 }) + circle(0, -64, 8, url('ch')), { transform: tr(x, -116) + ' ' + rot(a, 0, 0) });
  s += bell(-90, -30) + bell(90, 30);
  s += stroke('M-30 -168H30', shade(Gd, -14), 8) + stroke('M0 -168V-150', shade(Gd, -14), 8);
  s += circle(0, 20, 152, url('cg')) + circle(0, 20, 132, shade(Gd, -24)) + circle(0, 20, 128, N);
  s += circle(-10, 10, 120, shade(N, 6));
  for (let i = 0; i < 60; i++) { const p0 = polar(0, 20, i % 5 ? 116 : 104, i * 6), p1 = polar(0, 20, 122, i * 6); s += stroke('M' + pt(p0[0], p0[1]) + 'L' + pt(p1[0], p1[1]), i % 15 ? '#c8d3e6' : Gd, i % 5 ? 2 : 6); }
  [[-56, -30, 7], [60, 70, 6], [-60, 80, 5], [52, -40, 5]].forEach(([x, y, r]) => { s += path(K.star(x, y, 4, r * 1.8, r * 0.5), '#fff4d6'); });
  s += stroke('M0 20V-56', '#ffffff', 12) + stroke('M0 20V-96', Gd, 7) + circle(0, 20, 12, Gd) + circle(0, 20, 5, shade(Gd, -20));
  s += path('M-64 -132C-60 -146 -48 -152 -36 -150C-50 -146 -58 -140 -64 -132Z', '#ffffff', { opacity: 0.6 });
  add('clock-midnight', 'Alarm clock at midnight', 'clock midnight new year countdown alarm clock twelve time celebration eve party', vb(-182, -216, 363, 434, s));
})();

/* Chinese New Year lanterns */
function redLantern(id, x, y, k) {
  const R = '#d62828', Gd = '#f2b632';
  let s = '';
  const T = (b) => g(b, { transform: tr(x, y) + ' scale(' + k + ')' });
  let b = stroke('M0 -100V-74', shade(Gd, -16), 4);
  b += rect(-30, -78, 60, 16, Gd, { rx: 4 }) + rect(-30, 62, 60, 16, Gd, { rx: 4 });
  b += defs(clipDef(id, 'M-96 0C-96 -44 -54 -70 0 -70C54 -70 96 -44 96 0C96 44 54 70 0 70C-54 70 -96 44 -96 0Z'));
  b += path('M-96 0C-96 -44 -54 -70 0 -70C54 -70 96 -44 96 0C96 44 54 70 0 70C-54 70 -96 44 -96 0Z', R);
  b += clip(id, path('M20 -80C70 -60 100 -20 98 10C96 50 60 76 20 80H110V-80Z', shade(R, -12)) + ellipse(-40, -20, 22, 34, shade(R, 12), { opacity: 0.8 }) +
    stroke('M-60 -60C-84 -20 -84 20 -60 60M-26 -70C-40 -24 -40 24 -26 70M26 -70C40 -24 40 24 26 70M60 -60C84 -20 84 20 60 60', shade(R, -18), 3));
  b += stroke('M0 78V100', shade(Gd, -16), 4) + circle(0, 102, 7, Gd);
  for (let i = -3; i <= 3; i++) b += stroke('M' + f(i * 3) + ' 108L' + f(i * 6) + ' 168', i % 2 ? R : shade(R, -12), 4);
  b += rect(-12, 104, 24, 10, Gd, { rx: 3 });
  return s + T(b);
}
(function () {
  let s = stroke('M-170 -60H170', '#7a4a1f', 4);
  s += stroke('M-90 -60V-10', '#7a4a1f', 3) + redLantern('l1', -90, 74, 0.84) + stroke('M90 -60V60', '#7a4a1f', 3) + redLantern('l2', 90, 150, 0.84);
  add('chinese-lanterns', 'Red Chinese lanterns', 'chinese lanterns red lunar new year spring festival hanging decoration asian celebration gold tassel', vb(-181, -71, 374, 372, s));
})();

/* Hanukkah menorah */
(function () {
  const Bl = '#2f6fd6';
  let s = ellipse(0, 236, 140, 9, '#1f2430', { opacity: 0.12 });
  s += defs(brass('mg', -180, 180));
  let arms = '';
  [40, 80, 120, 160].forEach(r => { arms += 'M' + pt(-r, -10) + 'A' + f(r) + ' ' + f(r) + ' 0 0 0 ' + pt(r, -10); });
  s += stroke(arms, shade('#f2b632', -18), 14) + stroke(arms, url('mg'), 9);
  s += rect(-9, -40, 18, 240, url('mg'));
  s += path('M-80 232H80L56 196H-56Z', url('mg')) + rect(-28, 186, 56, 14, shade('#f2b632', -14), { rx: 5 });
  const cup = (x, y) => path('M' + pt(x - 16, y) + 'H' + f(x + 16) + 'L' + pt(x + 10, y + 14) + 'H' + f(x - 10) + 'Z', url('mg'));
  const candle = (x, y, h, id) => rect(x - 8, y - h, 16, h, Bl) + rect(x + 2, y - h, 6, h, shade(Bl, -12)) + rect(x - 6, y - h, 3, h, shade(Bl, 20)) + stroke('M' + pt(x, y - h) + 'V' + f(y - h - 6), '#2b2f3e', 2.5) + flame(id, x, y - h - 4, 34, 0.9);
  [-160, -120, -80, -40, 40, 80, 120, 160].forEach((x, i) => { s += candle(x, -14, 56, 'mf' + i) + cup(x, -16); });
  s += candle(0, -54, 56, 'mfc') + cup(0, -56);
  add('menorah', 'Hanukkah menorah', 'menorah hanukkah chanukah candles festival of lights jewish holiday celebration gold blue', vb(-190, -168, 381, 420, s));
})();

module.exports = { pack: { id: 'gfx-festive', title: 'Festivals & occasions', group: 'objects', tags: 'festival occasion celebration holiday greeting' }, items };
