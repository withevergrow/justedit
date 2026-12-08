'use strict';
/* Shop, sale & delivery: drawn for JustEdit (tools/illustrations/graphics/kit.js).
   Flat vector with tonal shading, light from the top left. Boards, tags, signs and cards are left blank for the user's text. */
const K = require('../kit');
const { svg, path, rect, circle, ellipse, g, poly, rrect, shade, mix, PAL, star, scallop, stroke, tr, rot, mirrorX } = K;
const sh = shade;
const W = '#ffffff', INK = '#2b2f3a';
const tint = (c, t) => mix(c, '#ffffff', t);

const items = [];
const add = (id, title, tags, s) => items.push({ id: 'gx-shp-' + id, title, tags, svg: s });
const lerp = (a, b, t) => a + (b - a) * t;

/* ================================================================ helpers */

/* ---- affine helpers: bake a transform into the coordinates, so rotated parts keep a tight bounding box */
const mmul = (A, B) => [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
const tM = (x, y) => [1, 0, 0, 1, x, y];
const rM = (a, cx, cy) => { const c = Math.cos(K.rad(a)), s = Math.sin(K.rad(a)); cx = cx || 0; cy = cy || 0; return [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy]; };
const sM = (x, y) => [x, 0, 0, y == null ? x : y, 0, 0];
function xf(d, m) {
  const [a, b, c, dd, e, f0] = m, det = a * dd - b * c, sc = Math.sqrt(Math.abs(det)), ang = Math.atan2(b, a) * 180 / Math.PI;
  const P = (x, y) => K.pt(a * x + c * y + e, b * x + dd * y + f0);
  const tok = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g);
  let i = 0, cmd = 'M', cx = 0, cy = 0, sx = 0, sy = 0, out = '';
  const n = () => parseFloat(tok[i++]);
  while (i < tok.length) {
    if (/[a-zA-Z]/.test(tok[i])) cmd = tok[i++];
    const C = cmd.toUpperCase(), r = cmd !== C, ox = r ? cx : 0, oy = r ? cy : 0;
    if (C === 'Z') { out += 'Z'; cx = sx; cy = sy; continue; }
    if (C === 'M') { const x = n() + ox, y = n() + oy; out += 'M' + P(x, y); cx = sx = x; cy = sy = y; cmd = r ? 'l' : 'L'; }
    else if (C === 'L' || C === 'T') { const x = n() + ox, y = n() + oy; out += C + P(x, y); cx = x; cy = y; }
    else if (C === 'H') { const x = n() + ox; out += 'L' + P(x, cy); cx = x; }
    else if (C === 'V') { const y = n() + oy; out += 'L' + P(cx, y); cy = y; }
    else if (C === 'C') { const p = [n() + ox, n() + oy, n() + ox, n() + oy, n() + ox, n() + oy]; out += 'C' + P(p[0], p[1]) + ' ' + P(p[2], p[3]) + ' ' + P(p[4], p[5]); cx = p[4]; cy = p[5]; }
    else if (C === 'S' || C === 'Q') { const p = [n() + ox, n() + oy, n() + ox, n() + oy]; out += C + P(p[0], p[1]) + ' ' + P(p[2], p[3]); cx = p[2]; cy = p[3]; }
    else if (C === 'A') { const rx = n(), ry = n(), ra = n(), la = n(), sw = n(), x = n() + ox, y = n() + oy; out += 'A' + K.f(rx * sc) + ' ' + K.f(ry * sc) + ' ' + K.f(ra + ang) + ' ' + la + ' ' + (det < 0 ? 1 - sw : sw) + ' ' + P(x, y); cx = x; cy = y; }
    else i++;
  }
  return out;
}
const ellD = (cx, cy, rx, ry) => 'M' + K.pt(cx - rx, cy) + 'A' + K.f(rx) + ' ' + K.f(ry) + ' 0 1 0 ' + K.pt(cx + rx, cy) + 'A' + K.f(rx) + ' ' + K.f(ry) + ' 0 1 0 ' + K.pt(cx - rx, cy) + 'Z';
/* rewrite the plain shapes of a fragment with matrix m baked in (a translate() on an element is honoured; no nested groups) */
function bake(body, m) {
  return body.replace(/<(path|circle|rect|ellipse|line)\b([^>]*?)\/>/g, (all, tn, at) => {
    const A = {};
    at.replace(/([\w-]+)="([^"]*)"/g, (_, k, v) => { A[k] = v; });
    let mm = m;
    if (A.transform) { const t = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(A.transform); if (t) mm = mmul(m, tM(+t[1], +t[2])); delete A.transform; }
    const N = (k) => +(A[k] || 0);
    const d = tn === 'path' ? A.d : tn === 'circle' ? K.circ(N('cx'), N('cy'), N('r')) : tn === 'ellipse' ? ellD(N('cx'), N('cy'), N('rx'), N('ry')) :
      tn === 'rect' ? rrect(N('x'), N('y'), N('width'), N('height'), N('rx')) : 'M' + A.x1 + ' ' + A.y1 + 'L' + A.x2 + ' ' + A.y2;
    ['d', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'width', 'height', 'x1', 'y1', 'x2', 'y2'].forEach(k => delete A[k]);
    const sc = Math.sqrt(Math.abs(mm[0] * mm[3] - mm[1] * mm[2]));
    if (A['stroke-width'] && sc !== 1) A['stroke-width'] = K.f(A['stroke-width'] * sc);
    return '<path d="' + xf(d, mm) + '"' + Object.keys(A).map(k => ' ' + k + '="' + A[k] + '"').join('') + '/>';
  });
}
let clipN = 0;
/* children clipped to the path d */
const clip = (d, body) => { const id = 'c' + (++clipN); return '<defs><clipPath id="' + id + '"><path d="' + d + '"/></clipPath></defs>' + g(body, { 'clip-path': 'url(#' + id + ')' }); };

/* a 3/4 shopping bag: front face at (x, y) W x H, side gusset going back to the right by D.
   opts.handle: 'twist' | 'ribbon' | 'rope' | 'none'; opts.hc handle colour; opts.front extra front art; opts.mid art between back and front */
function bag(x, y, Wd, H, D, c, o) {
  o = o || {};
  const dx = D, dy = -D * 0.32, hc = o.hc || sh(c, -10);
  const inner = sh(c, -34), side = sh(c, -14);
  const hx1 = x + Wd * 0.3, hx2 = x + Wd * 0.7, hh = o.hh || H * 0.42;
  const arc = (a, b, yy, h) => 'M' + K.pt(a, yy) + 'C' + K.pt(a - 6, yy - h * 1.32) + ' ' + K.pt(b + 6, yy - h * 1.32) + ' ' + K.pt(b, yy);
  const handle = (d, back) => {
    const col = back ? sh(hc, -16) : hc;
    if (o.handle === 'twist') return stroke(d, col, 11) + stroke(d, sh(col, -14), 11, { 'stroke-dasharray': '3 6', 'stroke-linecap': 'butt' }) + stroke(d, sh(col, 16), 2.5, { opacity: back ? 0.3 : 0.7 });
    if (o.handle === 'ribbon') return stroke(d, col, 12) + stroke(d, sh(col, 14), 4, { opacity: 0.8 });
    if (o.handle === 'rope') return stroke(d, col, 9) + stroke(d, sh(col, 14), 3, { opacity: 0.6 });
    return '';
  };
  let s = '';
  /* the open top: back panel's inside */
  s += path(poly([[x, y], [x + dx, y + dy], [x + Wd + dx, y + dy], [x + Wd, y]]), inner);
  if (o.mid) s += o.mid;
  if (o.handle && o.handle !== 'none') {
    const by = y + dy + 10;
    s += handle(arc(hx1 + dx, hx2 + dx, by, hh), true);
    if (o.handle === 'twist') s += rect(hx1 + dx - 10, by - 4, 20, 12, sh(c, -24)) + rect(hx2 + dx - 10, by - 4, 20, 12, sh(c, -24));
    if (o.handle !== 'ribbon') s += handle(arc(hx1, hx2, y + 18, hh + 8), false);
  }
  /* side gusset with its inward V fold */
  const gx0 = x + Wd, mx = gx0 + dx / 2;
  s += path(poly([[gx0, y], [gx0 + dx, y + dy], [gx0 + dx, y + dy + H], [gx0, y + H]]), side);
  s += path(poly([[gx0, y], [gx0 + dx, y + dy], [mx, y + dy / 2 + H * 0.13]]), sh(c, -26));
  s += path(poly([[mx, y + dy / 2 + H * 0.13], [gx0 + dx, y + dy], [gx0 + dx, y + dy + H], [mx, y + dy / 2 + H]]), sh(c, -19));
  s += path(poly([[gx0, y + H], [gx0 + dx, y + dy + H], [mx, y + dy / 2 + H - H * 0.07]]), sh(c, -22));
  /* front */
  s += rect(x, y, Wd, H, c);
  s += rect(x, y, Wd, H * 0.075, sh(c, 7));
  s += rect(x, y + H * 0.075, Wd, 3, sh(c, -8), { opacity: 0.6 });
  s += rect(x, y, Wd * 0.045, H, sh(c, 9));
  s += path(poly([[x, y + H * 0.93], [x + Wd, y + H * 0.93], [x + Wd, y + H], [x, y + H]]), sh(c, -6));
  if (o.front) s += o.front;
  if (o.handle === 'ribbon') {
    const ey = y + H * 0.15;
    s += circle(hx1, ey, 9, sh(c, -30)) + circle(hx2, ey, 9, sh(c, -30)) + circle(hx1, ey, 9, 'none', { stroke: o.eyelet || '#f2c94c', 'stroke-width': 4 }) + circle(hx2, ey, 9, 'none', { stroke: o.eyelet || '#f2c94c', 'stroke-width': 4 });
    s += handle(arc(hx1, hx2, ey, hh + H * 0.12), false);
  }
  return s;
}

/* scalloped awning: slanted face from yT to yS, a valance from yS to yV with one scallop per stripe */
function awning(x0, x1, yT, yS, yV, n, c, c2, inset) {
  let s = '';
  const sw = (x1 - x0) / n, r = sw / 2;
  for (let i = 0; i < n; i++) {
    const col = i % 2 ? c2 : c;
    const ta = lerp(x0 + inset, x1 - inset, i / n), tb = lerp(x0 + inset, x1 - inset, (i + 1) / n);
    const ba = x0 + i * sw, bb = ba + sw;
    s += path(poly([[ta, yT], [tb, yT], [bb, yS], [ba, yS]]), col);
    const vcol = i % 2 ? (c2 === W ? '#f4efe9' : sh(c2, -8)) : sh(c, -9);
    s += path('M' + K.pt(ba, yS) + 'H' + K.f(bb) + 'V' + K.f(yV) + 'A' + K.f(r) + ' ' + K.f(r * 0.8) + ' 0 0 1 ' + K.pt(ba, yV) + 'Z', vcol);
  }
  s += path(poly([[x0 + inset, yT], [x1 - inset, yT], [x1 - inset * 0.85, yT + (yS - yT) * 0.15], [x0 + inset * 0.85, yT + (yS - yT) * 0.15]]), sh(c, -30), { opacity: 0.18 });
  s += rect(x0, yS - 2, x1 - x0, 4, sh(c, -30), { opacity: 0.25 });
  return s;
}

/* simple leaf: base at (0,0), pointing up, length l, half width w */
const leafD = (l, w) => 'M0 0C' + K.pt(w * 1.3, -l * 0.3) + ' ' + K.pt(w * 0.8, -l * 0.8) + ' 0 ' + K.f(-l) + 'C' + K.pt(-w * 0.8, -l * 0.8) + ' ' + K.pt(-w * 1.3, -l * 0.3) + ' 0 0Z';

/* ================================================================ bags, carts, baskets */

const KRAFT = '#c98f55';
add('kraft-bag', 'Kraft paper shopping bag', 'shopping bag paper kraft brown carry bag shop store retail purchase eco twisted handle',
  svg(400, 480, bag(40, 150, 250, 310, 80, KRAFT, { handle: 'twist', hc: '#a96f3a', hh: 120 })));

add('boutique-bag', 'Boutique gift bag with ribbon handles', 'shopping bag boutique gift bag luxury fashion pink ribbon handles store present carry',
  svg(400, 480, bag(40, 150, 250, 310, 80, '#e84a7f', { handle: 'ribbon', hc: '#f2c94c', hh: 112, eyelet: '#f2c94c',
    front: path(poly([[50, 150], [130, 150], [60, 460], [40, 460], [40, 190]]), W, { opacity: 0.12 }) + path(poly([[150, 150], [175, 150], [85, 460], [70, 460]]), W, { opacity: 0.08 }) })));

/* canvas tote, straight on */
(function () {
  const c = '#2a9d8f', d = sh(c, -12), dd = sh(c, -22), hi = sh(c, 8);
  let s = '';
  /* back strap */
  s += stroke('M142 210C122 -14 278 -14 258 210', dd, 20);
  /* bag body: slightly flared */
  s += path('M56 196H344L358 470Q359 482 347 482H53Q41 482 42 470Z', c);
  s += path('M56 196H92L82 482H53Q41 482 42 470Z', hi);
  s += path('M306 196H344L358 470Q359 482 347 482H322Z', d, { opacity: 0.7 });
  s += rect(54, 196, 292, 28, sh(c, -6));
  s += stroke('M60 231H340', sh(c, 22), 2.5, { 'stroke-dasharray': '7 6' });
  /* front straps sewn down the body */
  const fs = (x) => {
    let t = rect(x - 10, 196, 20, 70, sh(c, -16)) + rect(x - 10, 196, 6, 70, sh(c, -8));
    t += path(rrect(x - 8, 232, 16, 28, 1), 'none', { stroke: sh(c, 20), 'stroke-width': 2, 'stroke-dasharray': '4 3' });
    t += stroke('M' + K.pt(x - 8, 232) + 'L' + K.pt(x + 8, 260) + 'M' + K.pt(x + 8, 232) + 'L' + K.pt(x - 8, 260), sh(c, 20), 2, { 'stroke-dasharray': '4 3' });
    return t;
  };
  s += stroke('M140 200C120 -20 280 -20 260 200', sh(c, -16), 20) + stroke('M140 200C120 -20 280 -20 260 200', sh(c, -4), 5, { 'stroke-dasharray': '170 900', transform: tr(-5, 0), opacity: 0.8 });
  s += fs(140) + fs(260);
  /* soft fabric folds */
  s += stroke('M118 310Q128 396 110 470', d, 3, { opacity: 0.35 }) + stroke('M292 300Q284 390 302 470', d, 3, { opacity: 0.35 });
  add('tote-bag', 'Canvas tote bag', 'tote bag canvas cloth bag reusable eco shopping carry bag cotton fabric shop', svg(400, 470, s, '0 22 400 470'));
})();

add('bag-stack', 'Two shopping bags together', 'shopping bags pair two bags shopping spree sale retail store purchase carry gift',
  svg(560, 500, bag(210, 150, 230, 320, 74, '#3a86ff', { handle: 'rope', hc: '#1f5fc4', hh: 108 }) +
    bag(30, 230, 210, 250, 64, '#ff8a3d', { handle: 'rope', hc: '#cc5f16', hh: 92 })));

/* shopping trolley: side view with depth */
(function () {
  const c = '#e63946', ink = INK, wire = '#4a5263', wireB = '#7b8394';
  const B = [[118, 122], [486, 122], [452, 300], [150, 300]];
  const o = [30, -24];
  const Bb = B.map(p => [p[0] + o[0], p[1] + o[1]]);
  const grid = (P, col, sw, op) => {
    let t = '';
    for (let i = 1; i < 9; i++) { const u = i / 9; t += 'M' + K.pt(lerp(P[0][0], P[1][0], u), lerp(P[0][1], P[1][1], u)) + 'L' + K.pt(lerp(P[3][0], P[2][0], u), lerp(P[3][1], P[2][1], u)); }
    for (let j = 1; j < 4; j++) { const v = j / 4; t += 'M' + K.pt(lerp(P[0][0], P[3][0], v), lerp(P[0][1], P[3][1], v)) + 'L' + K.pt(lerp(P[1][0], P[2][0], v), lerp(P[1][1], P[2][1], v)); }
    return stroke(t, col, sw, { opacity: op });
  };
  let s = '';
  /* far side */
  s += path(poly(Bb), '#dfe3ea', { opacity: 0.5 });
  s += grid(Bb, wireB, 4, 1) + path(poly(Bb), 'none', { stroke: wireB, 'stroke-width': 7, 'stroke-linejoin': 'round' });
  /* end panels and bottom */
  s += stroke(poly([B[1], Bb[1], Bb[2], B[2]], false), wireB, 6);
  s += stroke(poly([B[3], Bb[3]], false), wireB, 6);
  /* near side */
  s += path(poly(B), '#e9ecf1', { opacity: 0.45 });
  s += grid(B, wire, 5, 1);
  s += path(poly(B), 'none', { stroke: wire, 'stroke-width': 9, 'stroke-linejoin': 'round' });
  /* top rim */
  s += stroke(poly([B[0], Bb[0], Bb[1], B[1]], false), '#5d6678', 8);
  s += stroke(poly([B[0], B[1]], false), '#8e97a8', 3, { opacity: 0.9 });
  /* handle */
  s += stroke('M118 122L84 72', wire, 9);
  s += path(rrect(22, 52, 84, 30, 15), c, { transform: rot(10, 64, 67) }) + path(rrect(28, 56, 60, 8, 4), sh(c, 18), { transform: rot(10, 64, 67) });
  /* chassis */
  s += stroke('M150 300L170 352H446L452 300', wire, 9);
  s += stroke('M178 352L190 380M436 352L428 380', wire, 9);
  /* wheels */
  const wheel = (x) => circle(x, 398, 26, ink) + circle(x, 398, 11, '#9aa3b2') + circle(x - 4, 394, 4, '#ffffff', { opacity: 0.6 });
  s += wheel(196) + wheel(424);
  /* red bumper strip on the top rim */
  s += path(poly([[112, 116], [492, 116], [490, 130], [114, 130]]), c) + rect(114, 116, 376, 4, sh(c, 16));
  add('shopping-cart', 'Shopping trolley', 'shopping cart trolley supermarket grocery store shop buy checkout retail basket wheels', svg(530, 440, s));
})();

/* hand basket with two raised handles */
(function () {
  const c = '#e63946', d = sh(c, -12), dd = sh(c, -24), hi = sh(c, 10);
  let s = '';
  const hd = (dy) => 'M' + K.pt(84, 210 + dy) + 'L' + K.pt(140, 80 + dy) + 'Q' + K.pt(148, 62 + dy) + ' ' + K.pt(168, 62 + dy) + 'H332Q' + K.pt(352, 62 + dy) + ' ' + K.pt(360, 80 + dy) + 'L' + K.pt(416, 210 + dy);
  s += stroke(hd(-14), dd, 16);
  /* opening */
  s += path('M50 186Q50 160 76 160H424Q450 160 450 186V200H50Z', dd);
  s += path('M70 172H430V200H70Z', sh(c, -32));
  /* body */
  s += path('M44 196H456L414 418Q411 432 396 432H104Q89 432 86 418Z', c);
  s += path('M44 196H92L130 432H104Q89 432 86 418Z', hi);
  s += path('M410 196H456L414 418Q411 432 396 432H384Z', d);
  /* slots */
  for (let r = 0; r < 3; r++) {
    const y = 250 + r * 56, t = (y - 196) / 236, xl = lerp(44, 86, t) + 28, xr = lerp(456, 414, t) - 28;
    const n = 6, gap = 14, sw = (xr - xl - gap * (n - 1)) / n;
    for (let i = 0; i < n; i++) s += path(rrect(xl + i * (sw + gap), y, sw, 32, 8), sh(c, -30));
  }
  /* rim */
  s += path(rrect(36, 186, 428, 30, 10), sh(c, 4)) + path(rrect(36, 186, 428, 9, [10, 10, 0, 0]), sh(c, 16));
  s += stroke(hd(0), c, 16) + stroke(hd(0), hi, 4, { opacity: 0.8 });
  s += path(rrect(180, 48, 140, 30, 15), INK) + path(rrect(190, 53, 120, 7, 3.5), '#ffffff', { opacity: 0.25 });
  s += circle(84, 206, 12, sh(c, -20)) + circle(416, 206, 12, sh(c, -20)) + circle(84, 206, 5, sh(c, 10)) + circle(416, 206, 5, sh(c, 10));
  add('shopping-basket', 'Supermarket hand basket', 'shopping basket supermarket grocery hand basket store shop buy market plastic red', svg(500, 450, s));
})();

/* full paper grocery bag */
(function () {
  const c = KRAFT, gr = '#5aa832', bread = '#e0a458';
  let mid = '';
  /* bottle at the back */
  mid += path('M232 150V64Q232 54 240 50H256Q264 54 264 64V150Z', sh(gr, -22)) + rect(236, 56, 6, 90, sh(gr, -8)) + path(rrect(234, 30, 28, 24, 4), sh(gr, -32));
  /* baguette */
  mid += g(path(rrect(-24, -150, 48, 230, 24), bread) + path(rrect(6, -150, 18, 230, [0, 24, 24, 0]), sh(bread, -12)) +
    [-112, -72, -32, 8].map(yy => path('M-12 ' + K.f(yy) + 'Q2 ' + K.f(yy - 18) + ' 14 ' + K.f(yy - 26), 'none', { stroke: sh(bread, 16), 'stroke-width': 7, 'stroke-linecap': 'round' })).join(''),
  { transform: tr(150, 170) + ' ' + rot(-16) });
  /* lettuce leaves */
  const lf = (x, y, a, l, w, col) => g(path(leafD(l, w), col) + stroke('M0 -6V' + K.f(-l * 0.8), sh(col, 18), 3), { transform: tr(x, y) + ' ' + rot(a) });
  mid += lf(300, 190, 28, 150, 46, sh(gr, -14)) + lf(280, 196, 8, 170, 50, gr) + lf(262, 200, -18, 130, 44, sh(gr, 8));
  const s = bag(70, 180, 270, 290, 70, c, { handle: 'none', mid,
    front: path('M70 180L84 194L98 180L112 194L126 180L140 194L154 180L168 194L182 180L196 194L210 180L224 194L238 180L252 194L266 180L280 194L294 180L308 194L322 180L336 194L340 190V180Z', sh(c, -10)) });
  add('grocery-bag', 'Paper grocery bag with bread and greens', 'grocery bag paper bag bread baguette vegetables greens food market shopping kirana supermarket fresh', svg(440, 500, s, '20 20 400 470'));
})();

/* ================================================================ storefronts and signs */

(function () {
  const f = '#2a9d8f', fd = sh(f, -12), fdd = sh(f, -24), fl = sh(f, 8), a = '#e63946';
  let s = '';
  s += rect(30, 40, 540, 500, f);
  s += rect(30, 40, 26, 500, fl) + rect(544, 40, 26, 500, fd);
  /* cornice */
  s += rect(18, 22, 564, 30, fdd) + rect(18, 22, 564, 8, fd);
  /* sign board */
  s += path(rrect(86, 72, 428, 86, 8), fdd) + path(rrect(94, 80, 412, 70, 4), '#fffaf0');
  /* awning */
  s += awning(40, 560, 176, 236, 262, 10, a, W, 26);
  s += rect(40, 170, 520, 8, fdd);
  /* shop window */
  s += rect(62, 300, 280, 196, fdd) + rect(74, 312, 256, 172, sh(f, -20));
  s += rect(74, 440, 256, 44, sh(f, -27));
  [[96, 384, 40, 56], [146, 400, 34, 40], [222, 370, 46, 70], [276, 396, 36, 44]].forEach(([x, y, w, h], i) => { s += path(rrect(x, y, w, h, 4), i % 2 ? tint(a, 0.15) : '#fffaf0') + rect(x, y, w * 0.3, h, W, { opacity: 0.35 }); });
  s += path(poly([[120, 312], [178, 312], [110, 484], [74, 484], [74, 420]]), W, { opacity: 0.18 }) + path(poly([[196, 312], [214, 312], [146, 484], [128, 484]]), W, { opacity: 0.12 });
  s += rect(200, 312, 6, 172, fdd);
  s += rect(54, 492, 296, 14, fl) + rect(54, 502, 296, 6, fd);
  /* door */
  s += rect(386, 290, 140, 250, fdd) + rect(398, 302, 116, 238, sh(a, -8)) + rect(398, 302, 14, 238, a);
  s += path(rrect(414, 318, 84, 110, 6), sh(f, -20)) + path(poly([[426, 318], [452, 318], [426, 360]]), W, { opacity: 0.18 });
  s += rect(414, 446, 84, 70, sh(a, -16)) + rect(420, 452, 72, 58, sh(a, -4));
  s += circle(500, 438, 7, '#f2c94c') + circle(498, 436, 2.5, W, { opacity: 0.7 });
  s += rect(372, 534, 168, 10, fdd);
  /* step */
  s += rect(30, 540, 540, 12, fdd);
  add('storefront', 'Shop front with striped awning', 'storefront shop front store building awning small business local shop retail window door grand opening kirana', svg(600, 570, s));
})();

const awn = (c) => svg(800, 150, awning(6, 794, 10, 92, 124, 14, c, W, 0) + rect(2, 4, 796, 10, sh(c, -28)));
add('awning-red', 'Striped awning border, red', 'awning stripe border header shop store canopy market top edge red white scalloped', awn(PAL.red));
add('awning-teal', 'Striped awning border, teal', 'awning stripe border header shop store canopy cafe top edge teal white scalloped', awn(PAL.teal));

/* market stall: awning on two posts, a counter with crates of fruit, a blank board on the counter front */
(function () {
  const wd = '#b9783f', a = PAL.red, fr = '#f59e1b';
  let s = '';
  s += rect(70, 120, 460, 240, sh(wd, -26));
  for (let i = 1; i < 6; i++) s += rect(70, 120 + i * 40, 460, 3, sh(wd, -34));
  s += rect(52, 100, 24, 440, sh(wd, 4)) + rect(52, 100, 8, 440, sh(wd, 14)) + rect(524, 100, 24, 440, sh(wd, -10)) + rect(524, 100, 8, 440, sh(wd, 0));
  s += awning(22, 578, 44, 112, 142, 10, a, W, 24);
  s += path(rrect(40, 30, 520, 18, 6), sh(a, -26)) + rect(46, 32, 508, 5, sh(a, -10));
  const crate = (x, w) => {
    let t = '';
    const balls = [];
    const n = Math.floor(w / 34);
    for (let i = 0; i < n; i++) balls.push([x + 22 + i * ((w - 44) / (n - 1)), 300]);
    for (let i = 0; i < n - 1; i++) balls.push([x + 22 + (i + 0.5) * ((w - 44) / (n - 1)), 278]);
    balls.forEach(([bx, by]) => { t += circle(bx, by, 17, fr) + circle(bx + 4, by + 4, 13, sh(fr, -8)) + circle(bx - 6, by - 6, 5, W, { opacity: 0.55 }); });
    t += rect(x, 296, w, 40, sh(wd, -4)) + rect(x, 296, w, 6, sh(wd, 10)) + rect(x, 316, w, 3, sh(wd, -18));
    return t;
  };
  s += crate(96, 190) + crate(314, 190);
  s += rect(30, 336, 540, 22, sh(wd, 10)) + rect(30, 352, 540, 6, sh(wd, -12));
  s += rect(44, 358, 512, 182, wd);
  for (let i = 1; i < 5; i++) s += rect(44, 358 + i * 36.4, 512, 3, sh(wd, -12));
  s += rect(44, 358, 512, 10, sh(wd, -20), { opacity: 0.6 });
  s += path(rrect(126, 384, 348, 124, 10), sh(wd, -26)) + path(rrect(134, 392, 332, 108, 6), '#fffaf0');
  add('market-stall', 'Market stall with awning', 'market stall stand kiosk fruit vegetable farmers market haat bazaar street vendor awning counter shop', svg(600, 556, s, '0 16 600 540'));
})();

/* blade sign hanging from a wall bracket */
(function () {
  const c = PAL.navy, gold = '#f2b632';
  let s = '';
  s += path(rrect(14, 20, 26, 150, 8), INK) + circle(27, 40, 4, '#9aa3b2') + circle(27, 150, 4, '#9aa3b2');
  s += stroke('M40 52H424', INK, 12);
  s += stroke('M40 100C92 100 138 58 214 54', INK, 9);
  s += circle(72, 80, 12, 'none', { stroke: INK, 'stroke-width': 6 }) + circle(72, 80, 4, INK);
  s += circle(430, 52, 13, INK) + circle(426, 48, 4, '#9aa3b2');
  const chain = (x) => { let t = ''; for (let i = 0; i < 3; i++) t += ellipse(x, 70 + i * 16, 5, 9, 'none', { stroke: '#5d6678', 'stroke-width': 4 }); return t; };
  s += chain(150) + chain(350);
  s += path(rrect(76, 110, 360, 250, 22), sh(c, -12));
  s += path(rrect(70, 104, 360, 250, 22), c);
  s += path(rrect(70, 104, 360, 20, [22, 22, 0, 0]), sh(c, 10));
  s += path(rrect(90, 128, 320, 206, 12), 'none', { stroke: gold, 'stroke-width': 5 });
  s += circle(150, 118, 6, gold) + circle(350, 118, 6, gold);
  add('blade-sign', 'Hanging blade sign on a bracket', 'blade sign hanging sign wall bracket shop sign cafe pub storefront board blank vintage', svg(450, 370, s, '6 12 438 356'));
})();

/* A-frame pavement sign in a front three-quarter view: two framed boards hinged at the top, legs splayed */
(function () {
  const wd = '#d9a86c', slate = '#34403d', Wb = 200, L = 360, th = K.rad(14), H = L * Math.cos(th), d = L * Math.sin(th);
  const cp = Math.cos(K.rad(30)), sp = Math.sin(K.rad(30));
  const P = (x, y, z) => { const dv = -x * sp + y * cp; return [130 + x * cp + y * sp, 400 - z * 0.97 + dv * 0.25]; };
  /* matrix from flat board art (u across 0..Wb, v down the board 0..L) onto the board whose foot is at depth yb */
  const board = (yb) => { const o = P(0, 0, H), a = P(Wb, 0, H), b = P(0, yb, 0); return [(a[0] - o[0]) / Wb, (a[1] - o[1]) / Wb, (b[0] - o[0]) / L, (b[1] - o[1]) / L, o[0], o[1]]; };
  const quad = (pts) => poly(pts.map(p => P(...p)));
  const t = 12;
  let s = '';
  /* back board: we see its plain inner face through the side of the A */
  s += path(quad([[0, 0, H], [Wb, 0, H], [Wb, -d, 0], [0, -d, 0]]), sh(wd, -26));
  s += path(quad([[-t, 0, H], [0, 0, H], [0, -d, 0], [-t, -d, 0]]), sh(wd, -12));
  s += bake(rect(0, 120, Wb, 14, sh(wd, -34)), board(-d));
  /* side stay between the boards */
  s += stroke(poly([P(-2, d * 0.55, H * 0.45), P(-2, -d * 0.55, H * 0.45)], false), '#7b8394', 6);
  /* front board: edge, frame, slate, handle cut-out */
  s += path(quad([[-t, 0, H], [0, 0, H], [0, d, 0], [-t, d, 0]]), sh(wd, -8));
  const M = board(d);
  s += bake(rect(0, 0, Wb, L, wd) + rect(0, 0, 14, L, sh(wd, 10)) + rect(Wb - 12, 0, 12, L, sh(wd, -10)) +
    rect(20, 66, Wb - 40, L - 104, sh(wd, -22)) + rect(26, 72, Wb - 52, L - 116, slate) + rect(26, 72, Wb - 52, 10, '#232c2a') +
    path(poly([[60, 100], [96, 100], [52, 300], [36, 300], [36, 200]]), W, { opacity: 0.05 }) +
    path(rrect(Wb / 2 - 32, 22, 64, 24, 12), sh(wd, -40)) + rect(0, L - 14, Wb, 14, sh(wd, -14)), M);
  /* hinge along the top */
  s += stroke(poly([P(-t, 0, H + 3), P(Wb, 0, H + 3)], false), '#7b8394', 9) + stroke(poly([P(-t, 0, H + 5), P(Wb, 0, H + 5)], false), '#c5ccd8', 3);
  add('a-frame-sign', 'A-frame chalkboard pavement sign', 'a-frame sign sandwich board chalkboard pavement sign sidewalk cafe menu board shop outside blank', svg(400, 480, s));
})();

/* small hanging sign on a nail and string */
(function () {
  const c = PAL.teal;
  let s = '';
  s += stroke('M200 26L80 146M200 26L320 146', '#6b4a2e', 4);
  s += circle(200, 24, 11, INK) + circle(197, 21, 3.5, '#9aa3b2');
  s += path(rrect(36, 140, 340, 186, 20), sh(c, -16));
  s += path(rrect(30, 132, 340, 186, 20), c);
  s += path(rrect(30, 132, 340, 18, [20, 20, 0, 0]), sh(c, 10));
  s += path(rrect(54, 160, 292, 136, 10), '#fffaf0');
  s += circle(80, 146, 7, sh(c, -30)) + circle(320, 146, 7, sh(c, -30)) + circle(80, 146, 3, '#fffaf0') + circle(320, 146, 3, '#fffaf0');
  add('hanging-sign', 'Hanging door sign on a nail', 'hanging sign door sign open closed board shop door string nail blank welcome cafe', svg(400, 340, s, '18 8 368 328'));
})();

/* wide sale board on two strings */
(function () {
  const c = PAL.red, y0 = 110;
  let s = '';
  s += stroke('M150 12V130M450 12V130', INK, 4);
  s += circle(150, 12, 9, INK) + circle(450, 12, 9, INK);
  s += path(rrect(32, y0 + 8, 548, 224, 24), sh(c, -18));
  s += path(rrect(24, y0, 548, 224, 24), c);
  s += path(rrect(24, y0, 548, 26, [24, 24, 0, 0]), sh(c, 10));
  s += path(rrect(48, y0 + 24, 500, 176, 14), 'none', { stroke: W, 'stroke-width': 4, 'stroke-dasharray': '2 10', 'stroke-linecap': 'round' });
  s += circle(150, y0 + 20, 9, sh(c, -32)) + circle(450, y0 + 20, 9, sh(c, -32));
  add('sale-board', 'Sale board hanging on two strings', 'sale sign hanging board offer discount banner shop window sign strings red blank announcement', svg(600, 350, s, '10 0 584 350'));
})();

/* ================================================================ tags and labels */

/* tag outline pointing left: tip at x=0, body to x=L, half height h */
const tagD = (L, h, r) => 'M' + K.pt(h * 0.9, -h) + 'H' + K.f(L - r) + 'A' + K.f(r) + ' ' + K.f(r) + ' 0 0 1 ' + K.pt(L, -h + r) + 'V' + K.f(h - r) + 'A' + K.f(r) + ' ' + K.f(r) + ' 0 0 1 ' + K.pt(L - r, h) +
  'H' + K.f(h * 0.9) + 'L' + K.pt(8, 10) + 'Q0 0 ' + K.pt(8, -10) + 'Z';
const STRING = '#6b4a2e';
function tag(L, h, c, holeX, ring) {
  const hr = h * 0.15;
  return path(tagD(L, h, 16), sh(c, -18), { transform: tr(4, 6) }) +
    path(tagD(L, h, 16) + K.circ(holeX, 0, hr), c, { 'fill-rule': 'evenodd' }) +
    path('M' + K.pt(h * 0.9, -h) + 'H' + K.f(L - 16) + 'A16 16 0 0 1 ' + K.pt(L, -h + 16) + 'V' + K.f(-h + h * 0.22) + 'H' + K.f(h * 0.9 + h * 0.2) + 'Z', sh(c, 10)) +
    circle(holeX, 0, hr + 3.5, 'none', { stroke: ring || '#f2c94c', 'stroke-width': 6 });
}
/* transform that puts a tag's hole at (hx, hy) with the body pointing along angle a */
const placeTag = (hx, hy, a, holeX, flip) => mmul(tM(hx - holeX * Math.cos(K.rad(a)), hy - holeX * Math.sin(K.rad(a))), mmul(rM(a), sM(1, flip ? -1 : 1)));

add('price-tag', 'Classic price tag with string', 'price tag label sale tag offer price discount shop retail string swing tag mrp',
  svg(520, 340, bake(tag(380, 100, PAL.red, 62), placeTag(150, 250, -24, 62)) +
    stroke('M150 250C104 226 30 196 24 146C20 106 70 100 86 130C102 160 124 226 150 250', STRING, 4), '6 16 494 334'));

add('scalloped-tag', 'Scalloped round price tag', 'scalloped tag round price tag label badge sale offer sticker string shop gift tag',
  svg(400, 420, stroke('M200 132C168 70 176 22 200 18C224 22 232 70 200 132', STRING, 4) +
    path(scallop(204, 268, 140, 22, 6), sh(PAL.amber, -20)) +
    path(scallop(200, 262, 140, 22, 6) + K.circ(200, 138, 11), PAL.amber, { 'fill-rule': 'evenodd' }) +
    circle(200, 138, 15, 'none', { stroke: sh(PAL.amber, -30), 'stroke-width': 6 }) +
    circle(200, 274, 106, 'none', { stroke: W, 'stroke-width': 4, 'stroke-dasharray': '2 10', 'stroke-linecap': 'round' }), '30 8 350 410'));

(function () {
  const c = PAL.teal;
  const d = (x, y, w, h) => 'M' + K.pt(x + 44, y) + 'H' + K.f(x + w - 44) + 'L' + K.pt(x + w, y + 44) + 'V' + K.f(y + h - 20) + 'A20 20 0 0 1 ' + K.pt(x + w - 20, y + h) + 'H' + K.f(x + 20) + 'A20 20 0 0 1 ' + K.pt(x, y + h - 20) + 'V' + K.f(y + 44) + 'Z';
  let s = '';
  s += path(d(46, 106, 220, 330), sh(c, -18));
  s += path(d(40, 100, 220, 330) + K.circ(150, 148, 14), c, { 'fill-rule': 'evenodd' });
  s += path('M84 100H216L238 122H62Z', sh(c, 10));
  s += circle(150, 148, 19, 'none', { stroke: '#f2c94c', 'stroke-width': 7 });
  s += path(rrect(66, 196, 168, 208, 10), '#fffaf0');
  const all = bake(s, rM(8, 150, 266)) + stroke('M168 146C150 80 120 26 140 16C162 8 178 60 170 140', STRING, 4);
  add('rounded-tag', 'Rounded label tag', 'label tag luggage tag price tag gift tag card string blank label shop product tag', svg(330, 460, all, '14 4 302 452'));
})();

(function () {
  const cols = ['#f28ab2', '#f2b632', '#e63946'];
  const holes = [[150, 132, 112], [228, 126, 66], [190, 134, 90]];
  let s = '';
  holes.forEach(([x, y, a]) => { s += stroke('M190 42Q' + K.pt((x + 190) / 2 + (x < 190 ? -10 : x > 190 ? 10 : 0), (y + 42) / 2) + ' ' + K.pt(x, y), STRING, 4); });
  holes.forEach(([x, y, a], i) => { s += bake(tag(250, 62, cols[i], 34, i === 1 ? '#ffffff' : '#f2c94c'), placeTag(x, y, a, 34, true)); });
  s += stroke('M190 42C176 20 160 18 150 26M190 42C204 22 222 18 232 28', STRING, 4) + circle(190, 42, 8, sh(STRING, 6));
  add('tag-bunch', 'Bunch of three price tags', 'price tags bunch three tags sale labels offer discount shop retail gift tags group', svg(380, 440, s));
})();

/* ================================================================ coupons, cards and bills */

/* scissors pointing right, pivot at the origin; m places them */
function scissors(hc, m) {
  const blade = (a, col) => bake(path('M-18 -7C30 -15 110 -9 160 0C110 6 30 9 -18 7Z', col) + path('M-10 -4C40 -10 100 -6 150 -1', 'none', { stroke: W, 'stroke-width': 2.5, opacity: 0.6 }), rM(a));
  const handle = (y, col) => stroke('M0 0L' + K.pt(-46, y * 0.78), col, 16) + path(ellD(-70, y, 30, 23) + ellD(-70, y, 16, 11), col, { 'fill-rule': 'evenodd' }) +
    path('M-96 ' + K.f(y - 6) + 'A30 23 0 0 1 ' + K.pt(-60, y - 22) + 'L' + K.pt(-64, y - 11) + 'A16 11 0 0 0 ' + K.pt(-85, y - 4) + 'Z', W, { opacity: 0.25 });
  return bake(handle(-34, sh(hc, -10)) + blade(11, '#b8c0cc') + handle(34, hc) + blade(-11, '#e3e8ee') + circle(0, 0, 8, '#8e97a8') + circle(-2, -2, 3, W), m);
}
(function () {
  const c = PAL.orange, x = 50, y = 64, w = 500, h = 228, r = 16, sx = 400, nr = 18;
  const d = 'M' + K.pt(x + r, y) + 'H' + K.f(sx - nr) + 'A' + nr + ' ' + nr + ' 0 0 0 ' + K.pt(sx + nr, y) + 'H' + K.f(x + w - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + K.pt(x + w, y + r) + 'V' + K.f(y + h - r) +
    'A' + r + ' ' + r + ' 0 0 1 ' + K.pt(x + w - r, y + h) + 'H' + K.f(sx + nr) + 'A' + nr + ' ' + nr + ' 0 0 0 ' + K.pt(sx - nr, y + h) + 'H' + K.f(x + r) + 'A' + r + ' ' + r + ' 0 0 1 ' + K.pt(x, y + h - r) + 'V' + K.f(y + r) + 'A' + r + ' ' + r + ' 0 0 1 ' + K.pt(x + r, y) + 'Z';
  let s = '';
  s += path(rrect(26, 40, 548, 276, 26), 'none', { stroke: INK, 'stroke-width': 3, 'stroke-dasharray': '12 9', 'stroke-linecap': 'round', opacity: 0.7 });
  s += path(d, sh(c, -16), { transform: tr(4, 6) });
  s += path(d, c);
  s += clip(d, rect(sx, y, x + w - sx, h, sh(c, -7)) + rect(x, y, w, 14, sh(c, 10)));
  s += stroke('M' + K.pt(sx, y + nr + 12) + 'V' + K.f(y + h - nr - 10), W, 4, { 'stroke-dasharray': '2 11', opacity: 0.9 });
  s += path(rrect(78, 96, 292, 170, 10), 'none', { stroke: W, 'stroke-width': 3, opacity: 0.55 });
  s += scissors(PAL.red, mmul(tM(150, 40), sM(0.78)));
  add('coupon', 'Coupon with cut line and scissors', 'coupon voucher cut out discount offer deal clip coupon scissors dashed line sale promo code', svg(600, 340, s, '16 -10 568 336'));
})();

/* gift voucher with a ribbon and bow */
function bow(c) {
  const d = sh(c, -14), dd = sh(c, -26);
  const loop = 'M0 0C-14 -44 -70 -70 -92 -40C-108 -16 -80 12 0 0Z';
  const inner = 'M0 0C-20 -26 -54 -40 -70 -30C-52 -24 -28 -12 0 0Z';
  const tail = poly([[-4, 2], [12, 6], [-20, 76], [-30, 62], [-44, 70]]);
  return path(tail, dd) + mirrorX(path(tail, d), 0) + path(loop, c) + path(inner, d) + mirrorX(path(loop, sh(c, -5)) + path(inner, dd), 0) +
    path(rrect(-15, -17, 30, 32, 10), sh(c, 4)) + path(rrect(-15, -17, 11, 32, [10, 0, 0, 10]), sh(c, 14));
}
(function () {
  const c = PAL.purple, gold = '#f2b632';
  let s = '';
  s += path(rrect(36, 66, 540, 300, 24), sh(c, -18));
  s += path(rrect(30, 58, 540, 300, 24), c);
  s += path('M330 58H546A24 24 0 0 1 570 82V200C500 120 410 90 330 58Z', sh(c, 7));
  s += rect(140, 58, 40, 300, gold) + rect(140, 58, 12, 300, sh(gold, 12)) + rect(170, 58, 10, 300, sh(gold, -10));
  s += g(bow(gold), { transform: tr(160, 132) + ' scale(1.05)' });
  s += path(rrect(222, 100, 314, 218, 14), 'none', { stroke: W, 'stroke-width': 3, 'stroke-dasharray': '2 9', 'stroke-linecap': 'round', opacity: 0.7 });
  add('gift-voucher', 'Gift voucher with ribbon and bow', 'gift voucher gift card present coupon ribbon bow certificate reward offer birthday shop voucher', svg(600, 380, s, '16 26 568 348'));
})();

/* loyalty stamp card: blank band for the shop name, ten stamp circles */
(function () {
  const c = PAL.coral, a = PAL.navy;
  let s = '';
  s += path(rrect(34, 40, 540, 320, 24), mix(c, '#5a1a14', 0.35));
  s += path(rrect(28, 32, 540, 320, 24), c);
  s += path(rrect(28, 32, 540, 22, [24, 24, 0, 0]), mix(c, '#ffffff', 0.18));
  s += path(rrect(56, 60, 484, 86, 12), '#fffaf0');
  for (let r = 0; r < 2; r++) for (let i = 0; i < 5; i++) {
    const x = 102 + i * 98, y = 210 + r * 92, done = r * 5 + i < 6;
    s += circle(x, y, 34, W);
    if (done) s += circle(x, y, 27, a) + circle(x, y, 27, 'none', { stroke: W, 'stroke-width': 2, 'stroke-dasharray': '3 4', opacity: 0.6 }) + path(star(x, y, 5, 16, 7), W);
    else s += circle(x, y, 26, 'none', { stroke: sh(c, 6), 'stroke-width': 3, 'stroke-dasharray': '5 5' });
  }
  add('stamp-card', 'Loyalty stamp card', 'loyalty card stamp card reward card punch card coffee card customer loyalty free offer shop cafe', svg(600, 380, s, '16 20 570 352'));
})();

/* receipt hanging from a till roll */
(function () {
  const ln = '#7f93b2', a = PAL.red;
  let s = '';
  let zig = 'M282 470';
  for (let i = 0; i < 11; i++) zig += 'L' + K.pt(282 - i * 20 - 10, 486) + 'L' + K.pt(282 - (i + 1) * 20, 470);
  s += path('M62 70H282V470' + zig.slice(8) + 'Z', '#d3dbe6', { transform: tr(6, 8) }) + path('M62 70H282V470' + zig.slice(8) + 'Z', W);
  s += path('M262 70H282V470L272 486L262 470Z', '#e3e9f1') + path('M62 70H72V470L62 470Z', '#f4f7fa');
  s += rect(62, 70, 220, 30, '#cfd8e4');
  /* roll */
  s += path(rrect(38, 26, 272, 60, 30), '#d6dee9') + path(rrect(38, 26, 272, 30, [30, 30, 0, 0]), '#eef2f7') + rect(52, 34, 240, 6, W, { opacity: 0.9 }) + ellipse(296, 56, 16, 30, '#f4f7fa') + ellipse(296, 56, 8, 15, '#9fb0c8') + ellipse(296, 56, 3.5, 7, '#5d6678');
  /* lines */
  s += rect(116, 120, 110, 12, ln) + rect(136, 142, 70, 8, ln, { opacity: 0.6 });
  [184, 210, 236, 262, 288].forEach((y, i) => { s += rect(86, y, [100, 76, 120, 88, 64][i], 8, ln, { opacity: 0.75 }) + rect(214 + [8, 22, 0, 14, 26][i] * 0, y, 44, 8, ln, { opacity: 0.75 }); });
  s += stroke('M86 320H258', ln, 3, { 'stroke-dasharray': '6 6' });
  s += rect(86, 342, 80, 14, a) + rect(200, 342, 58, 14, a);
  s += stroke('M86 380H258', ln, 3, { 'stroke-dasharray': '6 6' });
  for (let i = 0; i < 22; i++) s += rect(98 + i * 7.4, 404, [3, 2, 4, 2, 3][i % 5], 40, '#5d6678');
  add('receipt', 'Till receipt with zigzag edge', 'receipt bill invoice till roll cash memo payment shopping total purchase paper slip zigzag', svg(340, 500, s, '24 14 302 486'));
})();

/* bank card (no brand) with a second card behind */
function cardFace(c, w, h) {
  let s = path(rrect(0, 0, w, h, 26), c);
  s += path('M' + K.pt(w * 0.42, h) + 'C' + K.pt(w * 0.6, h * 0.5) + ' ' + K.pt(w * 0.8, h * 0.3) + ' ' + K.pt(w, h * 0.28) + 'V' + K.f(h - 26) + 'A26 26 0 0 1 ' + K.pt(w - 26, h) + 'Z', sh(c, 7));
  s += path('M0 26A26 26 0 0 1 26 0H' + K.f(w - 26) + 'A26 26 0 0 1 ' + K.pt(w, 26) + 'V34H0Z', sh(c, 9));
  return s;
}
(function () {
  const c = PAL.indigo, gold = '#f2c94c';
  const w = 440, h = 276;
  let s = '';
  s += bake(cardFace(sh(c, 22), w, h) + rect(0, 60, w, 44, sh(c, 8)), mmul(rM(-10, 300, 178), tM(80, 40)));
  s += path(rrect(30, 134, w, h, 26), sh(c, -18));
  s += g(cardFace(c, w, h) +
    path(rrect(40, 86, 66, 52, 9), gold) + stroke('M40 104H62M40 120H62M84 104H106M84 120H106M62 86V138M84 86V138', sh(gold, -18), 2.5) + rect(40, 86, 66, 10, sh(gold, 10), { opacity: 0.7 }) +
    stroke('M140 98Q148 112 140 126M154 90Q166 112 154 134M168 82Q184 112 168 142', W, 5, { opacity: 0.85 }) +
    [0, 1, 2, 3].map(i => [0, 1, 2, 3].map(j => circle(46 + i * 92 + j * 17, 186, 5.5, W)).join('')).join('') +
    path(rrect(40, 222, 150, 14, 7), W, { opacity: 0.55 }) + path(rrect(330, 222, 70, 14, 7), W, { opacity: 0.55 }), { transform: tr(24, 128) });
  add('payment-card', 'Bank card with chip', 'credit card debit card bank card payment card chip contactless pay online shopping atm card plastic', svg(540, 416, s, '12 2 536 412'));
})();

/* card machine with a card in the slot */
(function () {
  const body = '#2f3747', c = PAL.blue;
  let s = '';
  /* card in the slot */
  s += g(path(rrect(0, 0, 150, 150, 14), c) + rect(0, 0, 150, 20, sh(c, 10)) + path(rrect(18, 36, 34, 26, 5), '#f2c94c') + rect(0, 90, 150, 16, sh(c, -20)), { transform: tr(86, 22) });
  s += path(rrect(50, 110, 220, 388, 40), sh(body, -6));
  s += path(rrect(50, 110, 212, 384, 40), body);
  s += path(rrect(50, 110, 26, 384, [40, 0, 0, 40]), '#3d475a');
  s += path(rrect(70, 116, 172, 10, 5), '#151a24');
  /* screen */
  s += path(rrect(74, 144, 164, 112, 14), '#151a24');
  s += path(rrect(84, 154, 144, 92, 8), sh(c, 18));
  s += path('M84 222L228 168V238Q228 246 220 246H92Q84 246 84 238Z', sh(c, 12));
  s += circle(156, 200, 30, W) + stroke('M142 200L152 210L171 190', sh(c, -4), 7);
  /* keys */
  for (let r = 0; r < 4; r++) for (let i = 0; i < 3; i++) {
    const x = 78 + i * 54, y = 276 + r * 42;
    s += path(rrect(x, y + 3, 46, 32, 8), '#b4bccb') + path(rrect(x, y, 46, 31, 8), '#eef1f5');
  }
  ['#e63946', '#f2c94c', '#2bb673'].forEach((k, i) => { const x = 78 + i * 54, y = 448; s += path(rrect(x, y + 3, 46, 28, 8), sh(k, -14)) + path(rrect(x, y, 46, 27, 8), k); });
  add('card-machine', 'Card machine with card', 'card machine pos terminal card reader payment terminal swipe machine edc tap to pay checkout billing shop', svg(320, 520, s, '40 14 240 490'));
})();
/* ================================================================ money and payments */

/* retro cash register */
(function () {
  const c = '#1b9e5a', gold = '#f2b632';
  let s = '';
  /* receipt paper from the printer */
  let zz = 'M138 158V84';
  for (let i = 0; i < 8; i++) zz += 'L' + K.pt(138 + i * 10 + 5, 74) + 'L' + K.pt(138 + (i + 1) * 10, 84);
  s += path(zz + 'V158Z', '#f1f4f8') + path('M206 84V158H218V84L213 74Z', '#d9e0ea');
  s += rect(150, 100, 50, 6, '#9fb0c8') + rect(150, 114, 34, 6, '#9fb0c8') + rect(150, 128, 44, 6, '#9fb0c8');
  /* customer display on a post */
  s += rect(350, 112, 22, 40, sh(c, -30)) + path(rrect(296, 44, 132, 74, 14), sh(c, -22)) + path(rrect(296, 44, 132, 14, [14, 14, 0, 0]), sh(c, -12)) + path(rrect(310, 60, 104, 44, 6), tint(c, 0.78));
  /* printer housing */
  s += path(rrect(96, 140, 328, 70, [18, 18, 0, 0]), sh(c, -10)) + path(rrect(96, 140, 328, 14, [18, 18, 0, 0]), sh(c, 2)) + path(rrect(122, 152, 106, 12, 6), sh(c, -34));
  /* sloped keyboard */
  s += path(poly([[96, 206], [424, 206], [470, 352], [50, 352]]), sh(c, 6));
  s += path(poly([[96, 206], [120, 206], [80, 352], [50, 352]]), sh(c, 14));
  s += path(poly([[400, 206], [424, 206], [470, 352], [446, 352]]), sh(c, -6));
  for (let r = 0; r < 4; r++) {
    const t0 = (r * 34 + 16) / 146, t1 = t0 + 24 / 146, y0 = 206 + t0 * 146, y1 = 206 + t1 * 146;
    const xl0 = lerp(96, 50, t0) + 44, xr0 = lerp(424, 470, t0) - 44, xl1 = lerp(96, 50, t1) + 44, xr1 = lerp(424, 470, t1) - 44;
    const n = 6, gp = 0.035;
    for (let i = 0; i < n; i++) {
      const u0 = i / n + gp / 2, u1 = (i + 1) / n - gp / 2;
      const q = [[lerp(xl0, xr0, u0), y0], [lerp(xl0, xr0, u1), y0], [lerp(xl1, xr1, u1), y1], [lerp(xl1, xr1, u0), y1]];
      const kc = i === n - 1 && r > 1 ? gold : '#eef1f5';
      s += path(K.roundPoly(q.map(p => [p[0], p[1] + 4]), 0.2), kc === gold ? sh(gold, -18) : '#aeb7c6') + path(K.roundPoly(q, 0.2), kc);
    }
  }
  /* drawer */
  s += path(rrect(36, 348, 448, 116, [6, 6, 18, 18]), sh(c, -4)) + rect(36, 348, 448, 12, sh(c, -16));
  s += path(rrect(36, 360, 20, 104, [0, 0, 0, 18]), sh(c, 6));
  s += path(rrect(76, 382, 368, 62, 10), sh(c, -14)) + path(rrect(220, 404, 80, 16, 8), sh(c, -34)) + rect(228, 404, 64, 4, sh(c, -42));
  add('cash-register', 'Retro cash register', 'cash register till cash counter billing checkout point of sale shop counter retail cashier money', svg(520, 480, s, '26 34 468 440'));
})();

/* stacks of gold coins */
(function () {
  const c = '#f2b632';
  const coin = (x, y, rx, top) => {
    const ry = rx * 0.32, t = rx * 0.25;
    let s = ellipse(x, y, rx, ry, sh(c, -22)) + rect(x - rx, y - t, rx * 2, t, sh(c, -12)) +
      path('M' + K.pt(x - rx, y - t) + 'H' + K.f(x - rx * 0.6) + 'V' + K.f(y + ry * 0.8) + 'A' + K.f(rx) + ' ' + K.f(ry) + ' 0 0 1 ' + K.pt(x - rx, y) + 'Z', sh(c, -4)) +
      stroke('M' + K.pt(x - rx * 0.4, y - t * 0.2) + 'V' + K.f(y + ry * 0.9) + 'M' + K.pt(x, y - t * 0.2) + 'V' + K.f(y + ry) + 'M' + K.pt(x + rx * 0.4, y - t * 0.2) + 'V' + K.f(y + ry * 0.9) + 'M' + K.pt(x + rx * 0.75, y - t * 0.2) + 'V' + K.f(y + ry * 0.6), sh(c, -26), 2, { opacity: 0.6 }) +
      ellipse(x, y - t, rx, ry, c);
    if (top) s += ellipse(x, y - t, rx * 0.78, ry * 0.78, 'none', { stroke: sh(c, -12), 'stroke-width': 4 }) + bake(path(star(0, 0, 5, rx * 0.36, rx * 0.15), sh(c, -12)), mmul(tM(x, y - t), sM(1, 0.32))) +
      path('M' + K.pt(x - rx * 0.86, y - t - ry * 0.2) + 'A' + K.f(rx * 0.9) + ' ' + K.f(ry * 0.9) + ' 0 0 1 ' + K.pt(x - rx * 0.2, y - t - ry * 0.88), 'none', { stroke: W, 'stroke-width': 4, 'stroke-linecap': 'round', opacity: 0.6 });
    return s;
  };
  const stack = (x, y, n, rx) => { let s = ''; const r = K.rng(n * 7 + x); for (let i = 0; i < n; i++) s += coin(x + (r() - 0.5) * 6, y - i * rx * 0.25, rx, i === n - 1); return s; };
  let s = stack(262, 330, 10, 62) + stack(140, 368, 6, 62) + stack(388, 372, 4, 62) + coin(250, 392, 44, true);
  add('coins-stack', 'Stacks of gold coins', 'coins stack gold coins money savings cash finance wealth earnings payment shop price', svg(520, 420, s, '64 120 392 300'));
})();

/* wallet with cards peeking out */
(function () {
  const c = '#a8612b', b = PAL.blue, gold = '#f2c94c';
  let s = '';
  s += path(rrect(36, 86, 428, 110, 30), sh(c, -20));
  s += bake(path(rrect(0, 0, 200, 140, 14), b) + rect(0, 26, 200, 22, sh(b, -20)) + path(rrect(16, 64, 34, 26, 5), gold), mmul(tM(92, 58), rM(-7)));
  s += bake(path(rrect(0, 0, 200, 140, 14), sh(b, 18)) + rect(0, 26, 200, 22, sh(b, -4)), mmul(tM(206, 52), rM(6)));
  s += path(rrect(36, 128, 428, 260, 32), c);
  s += path(rrect(36, 128, 428, 20, [32, 32, 0, 0]), sh(c, 9));
  s += path(rrect(36, 140, 22, 230, [0, 0, 0, 0]), sh(c, 6));
  s += path(rrect(54, 146, 392, 224, 20), 'none', { stroke: sh(c, 22), 'stroke-width': 3, 'stroke-dasharray': '8 7', opacity: 0.8 });
  /* strap with a snap */
  s += path(rrect(300, 206, 164, 104, [52, 0, 0, 52]), sh(c, -20), { transform: tr(0, 6) });
  s += path(rrect(300, 206, 164, 104, [52, 0, 0, 52]), sh(c, -8));
  s += path('M352 214H464V226H352A40 40 0 0 0 316 240A44 44 0 0 1 352 214Z', sh(c, 2));
  s += circle(354, 258, 22, sh(gold, -14)) + circle(354, 258, 16, gold) + circle(348, 252, 5, W, { opacity: 0.7 });
  add('wallet', 'Leather wallet with cards', 'wallet purse money cards leather payment cash savings shopping pocket finance', svg(500, 400, s, '22 30 456 368'));
})();

/* piggy bank with a coin going in */
(function () {
  const c = '#f28ab2', gold = '#f2b632', d = sh(c, -12), dd = sh(c, -22);
  const body = ellD(270, 250, 190, 140);
  let s = '';
  /* far legs */
  s += path(rrect(160, 330, 46, 70, 16), dd) + path(rrect(340, 330, 46, 70, 16), dd);
  /* tail */
  s += stroke('M456 230C486 222 492 190 472 186C452 184 458 214 488 206', d, 8);
  /* ear behind */
  s += path('M206 140L222 76Q226 66 234 74L272 124Z', dd);
  s += path(body, d) + clip(body, ellipse(254, 232, 180, 128, c) + ellipse(210, 170, 80, 40, W, { opacity: 0.25 }));
  /* near legs */
  s += path(rrect(132, 338, 50, 74, 18), d) + path(rrect(132, 338, 18, 74, [18, 0, 0, 18]), c) + path(rrect(310, 342, 50, 70, 18), d) + path(rrect(310, 342, 18, 70, [18, 0, 0, 18]), c);
  /* ear front */
  s += path('M150 150L156 82Q158 70 168 76L214 126Z', c) + path('M162 128L166 96L196 124Z', dd);
  /* snout */
  s += path(rrect(66, 208, 46, 90, 22), d) + ellipse(72, 253, 24, 44, sh(c, 6)) + ellipse(66, 240, 5, 9, sh(c, -34)) + ellipse(66, 266, 5, 9, sh(c, -34));
  s += circle(150, 200, 11, INK) + circle(146, 196, 3.5, W);
  s += path('M118 228Q130 242 146 236', 'none', { stroke: dd, 'stroke-width': 4, 'stroke-linecap': 'round' });
  /* slot and coin */
  s += path(rrect(236, 118, 96, 14, 7), sh(c, -36));
  s += circle(284, 70, 44, sh(gold, -16)) + circle(280, 66, 44, gold) + circle(280, 66, 32, 'none', { stroke: sh(gold, -14), 'stroke-width': 4 }) + path(star(280, 66, 5, 18, 8), sh(gold, -14)) +
    path('M248 54A34 34 0 0 1 270 34', 'none', { stroke: W, 'stroke-width': 5, 'stroke-linecap': 'round', opacity: 0.6 });
  add('piggy-bank', 'Piggy bank with a coin', 'piggy bank savings money coin save offer cashback kids finance budget deposit', svg(520, 430, s, '30 14 474 410'));
})();

/* QR payment standee: blank header and footer for the shop's own text */
function qr(x, y, size, col, seed) {
  const n = 21, m = size / n, r = K.rng(seed || 7);
  const on = [];
  for (let j = 0; j < n; j++) { on.push([]); for (let i = 0; i < n; i++) on[j].push(r() < 0.5); }
  const finder = (fi, fj) => { for (let j = -1; j < 8; j++) for (let i = -1; i < 8; i++) { const a = fi + i, b = fj + j; if (a < 0 || b < 0 || a >= n || b >= n) continue; const e = Math.max(Math.abs(i - 3), Math.abs(j - 3)); on[b][a] = e !== 2 && e !== 4; } };
  finder(0, 0); finder(n - 7, 0); finder(0, n - 7);
  for (let i = 8; i < n - 8; i++) { on[6][i] = i % 2 === 0; on[i][6] = i % 2 === 0; }
  let d = '';
  for (let j = 0; j < n; j++) { let i = 0; while (i < n) { if (on[j][i]) { let k = i; while (k < n && on[j][k]) k++; d += 'M' + K.pt(x + i * m, y + j * m) + 'h' + K.f((k - i) * m) + 'v' + K.f(m) + 'h' + K.f(-(k - i) * m) + 'z'; i = k; } else i++; } }
  return path(d, col);
}
(function () {
  const c = PAL.indigo;
  let s = '';
  s += path(poly([[66, 470], [294, 470], [316, 496], [44, 496]]), sh(c, -8)) + rect(44, 496, 272, 18, sh(c, -24)) + rect(66, 470, 228, 5, sh(c, 6));
  s += path(rrect(74, 24, 220, 450, 26), sh(c, -18));
  s += path(rrect(68, 20, 220, 450, 26), c);
  s += path(rrect(68, 20, 220, 18, [26, 26, 0, 0]), sh(c, 10));
  s += path(rrect(88, 56, 180, 52, 10), sh(c, 14));
  s += path(rrect(88, 126, 180, 180, 12), W);
  s += qr(98, 136, 160, INK, 11);
  s += path(rrect(156, 194, 44, 44, 8), W) + path(rrect(162, 200, 32, 32, 6), c);
  s += path(rrect(88, 324, 180, 40, 10), sh(c, 14));
  s += path(rrect(88, 382, 180, 70, 10), sh(c, 14));
  add('qr-standee', 'QR code payment standee', 'qr code scan and pay upi payment standee counter display scan to pay shop qr stand digital payment', svg(360, 520, s, '32 10 296 508'));
})();

/* phone helper: body at (x, y) w x h, returns [body, screen rect] */
function phone(x, y, w, h, scr) {
  return path(rrect(x + 5, y + 6, w, h, 40), '#1a1d26') + path(rrect(x, y, w, h, 40), INK) + path(rrect(x, y, 12, h, [40, 0, 0, 40]), '#3a404f') +
    path(rrect(x + 12, y + 14, w - 24, h - 28, 30), scr) + path(rrect(x + w / 2 - 34, y + 24, 68, 16, 8), INK);
}
(function () {
  const a = PAL.red, f = PAL.teal;
  let s = phone(40, 20, 260, 520, '#f4f6fa');
  s += path(rrect(70, 66, 200, 30, 10), tint(f, 0.8));
  s += rect(80, 172, 180, 170, f) + rect(80, 172, 14, 170, sh(f, 8)) + rect(246, 172, 14, 170, sh(f, -10));
  s += awning(70, 270, 112, 164, 182, 6, a, W, 10) + rect(70, 106, 200, 8, sh(f, -24));
  s += rect(96, 214, 74, 66, sh(f, -22)) + path(poly([[110, 214], [128, 214], [104, 280], [96, 280], [96, 250]]), W, { opacity: 0.2 });
  s += rect(186, 210, 58, 132, sh(f, -24)) + rect(192, 216, 46, 126, sh(a, -6)) + circle(230, 282, 4, '#f2c94c');
  s += rect(70, 340, 200, 8, sh(f, -24));
  s += path(rrect(70, 372, 94, 70, 12), tint(a, 0.82)) + path(rrect(176, 372, 94, 70, 12), tint(f, 0.8));
  s += path(rrect(70, 462, 200, 44, 22), a) + path(rrect(70, 462, 200, 12, [22, 22, 0, 0]), sh(a, 10), { opacity: 0.8 });
  add('online-shop-phone', 'Online shop on a phone', 'online shop phone mobile store ecommerce website app shop online order delivery digital store smartphone', svg(340, 560, s, '30 10 286 544'));
})();

/* shopping app: product cards and a cart button */
(function () {
  const a = PAL.orange, b = PAL.indigo;
  let s = phone(40, 20, 260, 520, '#f4f6fa');
  s += path(rrect(70, 64, 140, 24, 12), tint(b, 0.82)) + circle(254, 76, 18, b) + path('M244 70H264L261 82H247Z', W) + circle(249, 87, 2.5, W) + circle(259, 87, 2.5, W) + circle(266, 64, 8, a);
  const card = (x, y, bg, art) => path(rrect(x, y, 96, 150, 14), W) + path(rrect(x + 8, y + 8, 80, 84, 10), bg) + art + path(rrect(x + 10, y + 104, 60, 9, 4.5), '#c5ccd8') + path(rrect(x + 10, y + 122, 38, 11, 5.5), a);
  const bagArt = (x, y, col) => stroke('M' + K.pt(x - 12, y - 14) + 'C' + K.pt(x - 12, y - 34) + ' ' + K.pt(x + 12, y - 34) + ' ' + K.pt(x + 12, y - 14), sh(col, -18), 5) + path(rrect(x - 24, y - 16, 48, 46, 6), col) + rect(x - 24, y - 16, 10, 46, sh(col, 10));
  const shirtArt = (x, y, col) => path('M' + K.pt(x - 10, y - 30) + 'Q' + K.pt(x, y - 22) + ' ' + K.pt(x + 10, y - 30) + 'L' + K.pt(x + 30, y - 22) + 'L' + K.pt(x + 38, y - 4) + 'L' + K.pt(x + 24, y + 2) + 'V' + K.f(y + 30) + 'H' + K.f(x - 24) + 'V' + K.f(y + 2) + 'L' + K.pt(x - 38, y - 4) + 'L' + K.pt(x - 30, y - 22) + 'Z', col);
  const shoeArt = (x, y, col) => path('M' + K.pt(x - 34, y + 14) + 'V' + K.f(y - 14) + 'Q' + K.pt(x - 30, y - 20) + ' ' + K.pt(x - 18, y - 16) + 'Q' + K.pt(x - 4, y - 6) + ' ' + K.pt(x + 6, y - 6) + 'L' + K.pt(x + 28, y) + 'Q' + K.pt(x + 38, y + 4) + ' ' + K.pt(x + 36, y + 14) + 'Z', col) + rect(x - 34, y + 10, 70, 8, W, { opacity: 0.9 });
  const watchArt = (x, y, col) => path(rrect(x - 12, y - 36, 24, 72, 8), sh(col, -14)) + circle(x, y, 22, col) + circle(x, y, 15, W) + stroke('M' + K.pt(x, y - 9) + 'V' + K.f(y) + 'H' + K.f(x + 7), col, 3);
  s += card(68, 112, tint(a, 0.82), bagArt(116, 160, a)) + card(176, 112, tint(b, 0.82), shirtArt(224, 156, b));
  s += card(68, 278, tint(b, 0.82), shoeArt(116, 324, b)) + card(176, 278, tint(a, 0.82), watchArt(224, 320, a));
  s += path(rrect(68, 448, 204, 52, 26), b) + path(rrect(68, 448, 204, 14, [26, 26, 0, 0]), sh(b, 10), { opacity: 0.8 });
  add('shopping-app-phone', 'Shopping app on a phone', 'shopping app phone online shopping ecommerce mobile app products cart buy online order smartphone', svg(340, 560, s, '30 10 286 544'));
})();

/* ================================================================ announcements and symbols */

(function () {
  const c = PAL.red, gold = '#f2b632';
  let m = '';
  m += path(rrect(52, 30, 36, 104, 14), sh(c, -26)) + path('M60 108H84L76 128H64Z', INK);
  m += path(rrect(0, -34, 40, 68, 12), sh(c, -22));
  m += path(poly([[34, -42], [252, -112], [252, 112], [34, 42]]), c);
  m += path(poly([[34, 6], [252, 16], [252, 112], [34, 42]]), sh(c, -10));
  m += path(poly([[34, -42], [252, -112], [252, -92], [34, -30]]), sh(c, 12));
  m += path(poly([[146, -78], [180, -89], [180, 89], [146, 78]]), W) + path(poly([[146, 9], [180, 12], [180, 89], [146, 78]]), '#e4e8ee');
  m += ellipse(252, 0, 34, 114, sh(c, -4)) + ellipse(258, 0, 24, 100, sh(c, -34)) + ellipse(262, 6, 14, 70, sh(c, -42));
  [70, 108].forEach((r) => { const p0 = K.polar(252, 0, r, -30), p1 = K.polar(252, 0, r, 30); m += stroke('M' + K.pt(p0[0], p0[1]) + 'A' + r + ' ' + r + ' 0 0 1 ' + K.pt(p1[0], p1[1]), gold, 12); });
  add('megaphone', 'Megaphone for announcements', 'megaphone loudspeaker announcement bullhorn promotion sale announce shout marketing news attention', svg(520, 420, bake(m, mmul(tM(70, 230), rM(-16))), '44 36 388 320'));
})();

(function () {
  const c = PAL.red;
  const shape = (col) => path('M272.3 46.1L88.3 350.1A23 23 0 0 0 127.7 373.9L311.7 69.9A23 23 0 0 0 272.3 46.1Z', col) + path(K.circ(112, 112, 79) + K.circ(112, 112, 33), col, { 'fill-rule': 'evenodd' }) + path(K.circ(288, 308, 79) + K.circ(288, 308, 33), col, { 'fill-rule': 'evenodd' });
  let s = '';
  for (let i = 12; i > 0; i -= 3) s += g(shape(sh(c, -24)), { transform: tr(i * 0.8, i) });
  s += shape(c);
  s += stroke('M70 96A44 44 0 0 1 108 64M246 292A44 44 0 0 1 284 260', W, 8, { opacity: 0.45 });
  s += stroke('M276 72L250 114', W, 8, { opacity: 0.35 });
  add('percent-sign', 'Percent sign, discount', 'percent sign discount symbol sale offer percentage off deal price cut promo 3d', svg(400, 420, s, '22 22 366 388'));
})();

(function () {
  const c = PAL.blue;
  const lab = 'M50 30H430A20 20 0 0 1 450 50V230L390 290H50A20 20 0 0 1 30 270V50A20 20 0 0 1 50 30Z';
  let s = '';
  s += path(lab, '#d3dbe6', { transform: tr(6, 8) });
  s += path(lab, W);
  s += path('M50 30H430A20 20 0 0 1 450 50V96H30V50A20 20 0 0 1 50 30Z', c) + rect(30, 86, 420, 10, sh(c, -12));
  const r = K.rng(5);
  let x = 72;
  while (x < 400) { const w = [3, 5, 8, 3, 4][Math.floor(r() * 5)]; s += rect(x, 124, w, 98, INK); x += w + [4, 6, 3, 5][Math.floor(r() * 4)]; }
  for (let i = 0; i < 12; i++) s += rect(72 + i * 28 + (i > 5 ? 10 : 0), 234, 18, 10, '#9aa3b2');
  s += path('M390 290L450 230H404Q390 230 390 244Z', '#e3e9f1') + path('M390 290L404 244Q412 262 450 230', 'none', { stroke: '#c5ccd8', 'stroke-width': 2 });
  add('barcode-label', 'Barcode sticker label', 'barcode label sticker product label price label sku stock inventory retail packaging scan', svg(480, 320, s, '20 20 444 284'));
})();

/* ================================================================ delivery */

/* isometric projection: x runs down-right, y down-left, z up */
const ISO = (ox, oy) => (x, y, z) => [ox + (x - y) * 0.866, oy + (x + y) * 0.5 - z];
const BOX = '#d39a5c', TAPE = '#f0d29a';
/* a closed carton a x b x h at (x0, y0, z0); o.tape, o.face(P) extra art on the left face */
function isoBox(P, x0, y0, z0, a, b, h, c, o) {
  o = o || {};
  const Q = (x, y, z) => P(x0 + x, y0 + y, z0 + z);
  let s = path(poly([Q(0, b, 0), Q(a, b, 0), Q(a, b, h), Q(0, b, h)]), c) +
    path(poly([Q(a, 0, 0), Q(a, b, 0), Q(a, b, h), Q(a, 0, h)]), sh(c, -14)) +
    path(poly([Q(0, 0, h), Q(a, 0, h), Q(a, b, h), Q(0, b, h)]), sh(c, 9));
  s += stroke(poly([Q(0, b, h), Q(a, b, h), Q(a, 0, h)], false), sh(c, 16), 2.5);
  if (o.tape !== false) {
    const tw = Math.min(46, b * 0.24), y1 = b / 2 - tw / 2, y2 = b / 2 + tw / 2, td = h * 0.3;
    s += path(poly([Q(0, y1, h), Q(a, y1, h), Q(a, y2, h), Q(0, y2, h)]), o.tape || TAPE, { opacity: 0.95 });
    s += path(poly([Q(a, y1, h), Q(a, y2, h), Q(a, y2, h - td), Q(a, y1, h - td)]), sh(o.tape || TAPE, -12), { opacity: 0.95 });
    s += stroke(poly([Q(0, b / 2, h), Q(a, b / 2, h)], false), sh(c, -10), 1.5, { opacity: 0.5 });
  }
  if (o.face) s += o.face(Q, a, b, h);
  return s;
}
/* matrix that maps flat art (u right, v down from z = 0) onto the left face y = b of a box */
const leftFace = (Q, b) => { const o = Q(0, b, 0), ux = Q(1, b, 0); return [ux[0] - o[0], ux[1] - o[1], 0, 1, o[0], o[1]]; };
const rightFace = (Q, a) => { const o = Q(a, 0, 0), uy = Q(a, 1, 0); return [uy[0] - o[0], uy[1] - o[1], 0, 1, o[0], o[1]]; };

/* shipping label (u, v box) */
const shipLabel = (u, v, w, h) => path(rrect(u, v, w, h, 6), W) + rect(u + 12, v + 14, w * 0.5, 8, '#9aa3b2') + rect(u + 12, v + 30, w * 0.7, 6, '#c5ccd8') + rect(u + 12, v + 42, w * 0.6, 6, '#c5ccd8') +
  (function () { let t = '', x = u + 12; const r = K.rng(3); while (x < u + w - 14) { const bw = 2 + Math.floor(r() * 3); t += rect(x, v + h - 34, bw, 22, INK); x += bw + 2 + Math.floor(r() * 3); } return t; })();

(function () {
  const P = ISO(160, 200);
  const s = isoBox(P, 0, 0, 0, 230, 170, 180, BOX, { face: (Q, a, b) => bake(shipLabel(26, -150, 120, 92), leftFace(Q, b)) + bake([174, 204].map(x => path(poly([[x, -156], [x + 12, -140], [x + 5, -140], [x + 5, -118], [x - 5, -118], [x - 5, -140], [x - 12, -140]]), INK)).join(''), leftFace(Q, b)) });
  add('parcel-box', 'Taped parcel box', 'parcel box carton package delivery shipping courier cardboard box order taped ecommerce dispatch', svg(380, 420, s, '4 12 364 396'));
})();

(function () {
  const P = ISO(190, 220), a = 230, b = 170, h = 150, c = BOX, f = 80;
  const sn = Math.sin(K.rad(38)), cs = Math.cos(K.rad(38)), fs = Math.sin(K.rad(118)), fc = Math.cos(K.rad(118));
  const flap = (e0, e1, off, col) => path(poly([P(...e0), P(...e1), P(e1[0] + off[0], e1[1] + off[1], e1[2] + off[2]), P(e0[0] + off[0], e0[1] + off[1], e0[2] + off[2])]), col);
  let s = '';
  s += flap([0, 0, h], [0, b, h], [-f * sn, 0, f * cs], sh(c, -4));
  s += flap([0, 0, h], [a, 0, h], [0, -f * sn, f * cs], sh(c, 4));
  const top = poly([P(0, 0, h), P(a, 0, h), P(a, b, h), P(0, b, h)]);
  s += clip(top, path(poly([P(0, 0, 0), P(a, 0, 0), P(a, b, 0), P(0, b, 0)]), sh(c, -34)) + path(poly([P(0, 0, h), P(0, b, h), P(0, b, 0), P(0, 0, 0)]), sh(c, -26)) + path(poly([P(0, 0, h), P(a, 0, h), P(a, 0, 0), P(0, 0, 0)]), sh(c, -16)));
  s += path(poly([P(0, b, 0), P(a, b, 0), P(a, b, h), P(0, b, h)]), c) + path(poly([P(a, 0, 0), P(a, b, 0), P(a, b, h), P(a, 0, h)]), sh(c, -14));
  s += flap([0, b, h], [a, b, h], [0, f * fs, f * fc], sh(c, 6));
  s += flap([a, 0, h], [a, b, h], [f * fs, 0, f * fc], sh(c, -20));
  s += stroke(poly([P(0, b, h), P(a, b, h)], false), sh(c, -18), 2) + stroke(poly([P(a, b, h), P(a, 0, h)], false), sh(c, -24), 2);
  add('open-box', 'Open cardboard box', 'open box carton unboxing package parcel delivery moving empty box cardboard packing shipping', svg(420, 400, s, '20 8 396 386'));
})();

(function () {
  const P = ISO(140, 210);
  let s = isoBox(P, 0, 0, 0, 150, 140, 110, BOX) + isoBox(P, 156, 0, 0, 130, 140, 110, sh(BOX, -4));
  s += isoBox(P, 60, 6, 110, 160, 128, 112, sh(BOX, 4), { face: (Q, a, b) => bake(shipLabel(22, -96, 96, 76), leftFace(Q, b)) });
  add('stacked-boxes', 'Stack of parcel boxes', 'stacked boxes parcels packages delivery warehouse shipping cartons stock inventory moving bulk order', svg(400, 420, s, '8 6 386 414'));
})();

(function () {
  const P = ISO(170, 190), red = PAL.red;
  const heart = 'M0 30C-40 0 -70 -24 -70 -52C-70 -76 -50 -90 -32 -90C-16 -90 -6 -80 0 -68C6 -80 16 -90 32 -90C50 -90 70 -76 70 -52C70 -24 40 0 0 30Z';
  const s = isoBox(P, 0, 0, 0, 210, 200, 190, BOX, { tape: sh(red, 16), face: (Q, a, b) => bake(path(heart, red) + path('M-52 -60C-52 -74 -40 -80 -30 -78', 'none', { stroke: W, 'stroke-width': 7, 'stroke-linecap': 'round', opacity: 0.6 }), mmul(leftFace(Q, b), tM(106, -64))) });
  add('heart-parcel', 'Parcel box with a heart', 'parcel with heart gift package love delivery valentine thank you order care package box present', svg(380, 420, s, '0 10 370 400'));
})();

/* delivery van, side view */
(function () {
  const c = PAL.blue, a = '#f2b632';
  let s = '';
  s += stroke('M8 120H58M24 164H64M0 208H52', tint(c, 0.6), 10);
  s += path(rrect(70, 46, 330, 214, 16), c) + path(rrect(70, 46, 330, 20, [16, 16, 0, 0]), sh(c, 10)) + rect(70, 66, 16, 194, sh(c, 6));
  s += path(rrect(92, 80, 286, 150, 10), sh(c, 6));
  s += path('M404 110H498Q518 110 530 128L570 188Q590 194 592 214V262H404Z', sh(c, -4));
  s += path('M404 110H498Q518 110 530 128L540 142H404Z', sh(c, 6));
  s += path('M420 128H494Q504 128 510 136L544 188H420Z', tint(c, 0.7)) + path('M432 128H458L436 188H420V150Z', W, { opacity: 0.45 });
  s += stroke('M470 200V258', sh(c, -16), 3) + path(rrect(478, 206, 24, 8, 4), sh(c, -22));
  s += path(rrect(574, 214, 22, 20, 6), a) + path(rrect(66, 252, 534, 26, 8), '#4a5263') + path(rrect(560, 252, 40, 26, 8), '#8e97a8');
  const wheel = (x) => circle(x, 280, 54, '#4a5263') + circle(x, 280, 44, INK) + circle(x, 280, 20, '#9aa3b2') + circle(x, 280, 7, '#5d6678');
  s += wheel(160) + wheel(486);
  add('delivery-truck', 'Delivery van', 'delivery truck van courier shipping fast delivery transport logistics home delivery free delivery vehicle', svg(610, 340, s, '-2 36 608 302'));
})();

/* delivery scooter, side view, with a box on the rear rack */
(function () {
  const c = PAL.red, bx = '#f2b632';
  let s = '';
  const wheel = (x) => circle(x, 330, 46, INK) + circle(x, 330, 24, '#9aa3b2') + circle(x - 3, 327, 24, '#b8c0cc', { opacity: 0.5 }) + circle(x, 330, 8, '#5d6678') +
    [0, 72, 144, 216, 288].map(a => { const p = K.polar(x, 330, 15, a - 90); return circle(p[0], p[1], 2.5, '#5d6678'); }).join('');
  s += wheel(150) + wheel(472);
  /* front fork */
  s += stroke('M452 290L472 330', '#5d6678', 10);
  /* rear cowl */
  const cowl = 'M64 306C58 252 98 218 170 216H304C334 216 348 240 346 270L342 306Z';
  s += path(cowl, c) + clip(cowl, path('M40 320C40 240 100 200 200 212L60 330Z', sh(c, 10)) + rect(40, 290, 320, 20, sh(c, -12)) + path('M300 200C340 210 360 250 350 320H330Z', sh(c, -8)));
  s += stroke('M214 252H270M210 266H266M206 280H262', sh(c, -16), 5);
  s += path(rrect(56, 252, 16, 26, 6), '#9b1d2a') + path(rrect(58, 256, 8, 12, 3), '#ff8a8a');
  /* rack, struts and box resting on it */
  s += stroke('M76 196L92 234M166 196L172 220', '#4a5263', 7);
  s += path(rrect(52, 186, 140, 12, 4), '#4a5263') + rect(52, 186, 140, 4, '#7b8394');
  s += path(rrect(58, 62, 128, 124, [12, 12, 4, 4]), bx) + path(rrect(58, 62, 128, 22, [12, 12, 0, 0]), sh(bx, 10)) + rect(58, 84, 128, 5, sh(bx, -16)) +
    path(rrect(166, 89, 20, 97, [0, 0, 4, 0]), sh(bx, -10)) + path(rrect(58, 89, 10, 97, [0, 0, 0, 4]), sh(bx, 8));
  /* seat */
  s += path(rrect(176, 194, 150, 30, 15), INK) + path(rrect(186, 197, 120, 8, 4), '#4a5263');
  /* step-through floor */
  s += path(rrect(326, 294, 110, 18, 6), '#3a404f') + stroke('M340 298H424M340 306H424', '#5d6678', 2);
  /* front fender */
  s += path('M424 334C426 292 448 272 474 272C502 272 524 292 526 330L508 332C504 306 490 292 474 292C458 292 444 306 442 334Z', c) +
    path('M424 334C426 292 448 272 474 272C482 272 490 274 496 277C470 278 446 296 442 334Z', sh(c, 10));
  /* leg shield and front apron */
  const apron = 'M392 306C414 262 424 196 422 122H470C476 200 468 270 440 318Z';
  s += path(apron, c) + clip(apron, path('M380 330C404 270 418 200 418 110H436C438 200 426 270 404 330Z', sh(c, 12)) + path('M454 110H480V330H420C450 280 458 200 454 110Z', sh(c, -10)));
  /* headset, headlight, handlebar and mirror */
  s += stroke('M434 72L424 26', '#7b8394', 5) + ellipse(420, 22, 18, 11, '#5d6678') + ellipse(418, 21, 13, 7, '#c5ccd8');
  s += path(rrect(416, 74, 64, 50, 18), c) + path(rrect(416, 74, 22, 50, [18, 0, 0, 18]), sh(c, 10));
  s += circle(482, 98, 15, '#9aa3b2') + circle(484, 98, 11, '#fff3c4') + circle(481, 95, 4, W);
  s += stroke('M396 78H446', INK, 10) + path(rrect(384, 70, 34, 16, 8), '#3a404f');
  add('delivery-scooter', 'Delivery scooter with box', 'delivery scooter bike motorbike food delivery courier rider parcel fast delivery home delivery two wheeler', svg(560, 400, s));
})();

(function () {
  const c = PAL.red;
  const pin = 'M200 470C150 392 60 306 60 172A140 140 0 0 1 340 172C340 306 250 392 200 470Z';
  let s = ellipse(200, 472, 70, 16, INK, { opacity: 0.14 });
  s += path(pin, sh(c, -12)) + clip(pin, path('M60 172A140 140 0 0 1 300 72C180 120 150 300 200 470L60 470Z', c)) + circle(200, 172, 66, sh(c, -22)) + circle(200, 168, 64, W);
  s += path('M100 120A116 116 0 0 1 160 66', 'none', { stroke: W, 'stroke-width': 12, 'stroke-linecap': 'round', opacity: 0.35 });
  add('location-pin', 'Map location pin', 'location pin map marker gps address store location find us directions place navigation shop address', svg(400, 500, s, '48 22 304 470'));
})();

/* fragile label: broken glass and this-way-up arrows */
(function () {
  const c = PAL.red;
  let s = '';
  s += path(rrect(36, 38, 420, 280, 24), sh(c, -18)) + path(rrect(30, 30, 420, 280, 24), c);
  s += path(rrect(50, 50, 220, 240, 14), W);
  /* wine glass */
  s += path('M100 76H220C224 150 196 196 160 200C124 196 96 150 100 76Z', c) + rect(152, 198, 16, 52, c) + path(rrect(114, 246, 92, 16, 8), c);
  s += path('M150 76L170 112L148 134L172 168L160 200', 'none', { stroke: W, 'stroke-width': 7, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
  /* arrows */
  const arrow = (x) => path(poly([[x, 64], [x + 40, 118], [x + 16, 118], [x + 16, 276], [x - 16, 276], [x - 16, 118], [x - 40, 118]]), W);
  s += arrow(314) + arrow(398);
  add('fragile-label', 'Fragile parcel label', 'fragile label handle with care this way up glass parcel shipping sticker delivery warning packaging', svg(480, 340, s, '18 20 446 306'));
})();

/* ================================================================ retail goods */

const WOOD = '#c98f55';
/* wooden coat hanger: hook centre at (cx, top), arm spans w */
function hanger(cx, y, w, steel) {
  const L = cx - w / 2, R = cx + w / 2, arm = 'M' + K.pt(L + 10, y + 94) + 'C' + K.pt(L + 70, y + 66) + ' ' + K.pt(cx - 60, y + 22) + ' ' + K.pt(cx, y + 22) + 'C' + K.pt(cx + 60, y + 22) + ' ' + K.pt(R - 70, y + 66) + ' ' + K.pt(R - 10, y + 94);
  return stroke('M' + K.pt(cx, y + 20) + 'V' + K.f(y - 30) + 'C' + K.pt(cx, y - 62) + ' ' + K.pt(cx + 40, y - 66) + ' ' + K.pt(cx + 44, y - 40) + 'C' + K.pt(cx + 46, y - 26) + ' ' + K.pt(cx + 34, y - 18) + ' ' + K.pt(cx + 26, y - 22), steel || '#8e97a8', 8) +
    stroke('M' + K.pt(L + 12, y + 104) + 'H' + K.f(R - 12), sh(WOOD, -16), 9) +
    stroke(arm, WOOD, 24) + stroke(arm, sh(WOOD, 14), 6, { transform: tr(0, -6), opacity: 0.8 }) + circle(cx, y + 22, 9, '#8e97a8');
}
add('hanger', 'Wooden clothes hanger', 'hanger clothes hanger coat hanger wooden boutique fashion clothing store wardrobe garment shop',
  svg(400, 240, hanger(200, 100, 380), '0 26 400 196'));

/* T-shirt shape, right half drawn and mirrored with a 1 px overlap */
const teeHalf = 'M199 90Q222 90 236 66L298 80Q312 84 318 98L362 160L322 186L300 160V400Q300 410 290 410H199Z';
function tee(c) {
  const half = (col) => path(teeHalf, col);
  let s = path('M164 66H236Q226 82 200 84Q174 82 164 66Z', sh(c, -28));
  s += mirrorX(half(c), 200) + half(c);
  s += path('M101 160V400Q101 410 110 410H136V150L102 112Z', sh(c, 8)) + path('M276 150V410H290Q300 410 300 400V160Z', sh(c, -9));
  s += mirrorX(path('M300 160L322 186L362 160L354 148L318 170Z', sh(c, -2)), 200) + path('M300 160L322 186L362 160L354 148L318 170Z', sh(c, -14)) + path('M318 98L362 160L340 172L304 120Z', sh(c, -7));
  s += stroke('M164 66Q174 90 200 92Q226 90 236 66', sh(c, 16), 7);
  s += stroke('M100 160V404', sh(c, -12), 3, { opacity: 0.3 }) + stroke('M262 220Q250 300 266 400', sh(c, -16), 3, { opacity: 0.35 });
  return s;
}
(function () {
  const c = PAL.blue, t = '#f2b632';
  let s = hanger(200, 40, 280);
  s += tee(c);
  /* tag from the sleeve */
  s += stroke('M350 176C360 200 368 220 366 238', STRING, 3);
  s += path(rrect(340, 234, 54, 84, 10), sh(t, -18), { transform: tr(3, 4) }) + path('M352 234H382L394 246V308Q394 318 384 318H350Q340 318 340 308V246Z' + K.circ(366, 250, 6), t, { 'fill-rule': 'evenodd' }) + rect(348, 270, 36, 8, W, { opacity: 0.7 }) + rect(348, 286, 24, 8, W, { opacity: 0.7 });
  add('tshirt-tag', 'T-shirt on a hanger with price tag', 'tshirt t-shirt tee clothing fashion apparel garment hanger price tag new arrival clothes shop sale', svg(420, 430, s, '30 -30 380 452'));
})();

/* dress, front view */
(function () {
  const c = '#d6336c';
  let s = '';
  s += stroke('M168 28V84M232 28V84', sh(c, -12), 10);
  s += path('M146 76Q170 106 200 108Q230 106 254 76L268 206H132Z', c) + path('M146 76Q160 94 176 102L164 206H132Z', sh(c, 10));
  s += path('M146 76Q170 106 200 108Q230 106 254 76', 'none', { stroke: sh(c, -14), 'stroke-width': 4, 'stroke-linecap': 'round' });
  s += path('M134 216H266L344 452Q200 486 56 452Z', c);
  s += path('M134 216H170L120 466Q86 462 56 452Z', sh(c, 10));
  s += path('M200 222L232 474Q216 476 200 476L196 300Z', sh(c, -9)) + path('M248 222L300 466Q282 470 266 472L238 300Z', sh(c, -12)) + path('M164 222L150 470Q140 470 132 469L156 300Z', sh(c, -4));
  s += path(rrect(128, 198, 144, 24, 8), sh(c, -22)) + circle(200, 210, 13, '#f2c94c') + circle(200, 210, 6, sh(c, -22));
  add('dress', 'Flared summer dress', 'dress frock fashion women clothing boutique apparel party dress garment clothes shop sale', svg(400, 500, s, '44 16 312 474'));
})();

/* handbag with a top handle and clasp */
(function () {
  const c = PAL.navy, gold = '#f2b632';
  let s = '';
  s += stroke('M150 176C150 70 350 70 350 176', sh(c, -10), 20) + stroke('M150 176C150 70 350 70 350 176', sh(c, 12), 5, { 'stroke-dasharray': '120 400', transform: tr(-6, 0), opacity: 0.8 });
  s += circle(150, 178, 14, 'none', { stroke: gold, 'stroke-width': 7 }) + circle(350, 178, 14, 'none', { stroke: gold, 'stroke-width': 7 });
  s += path('M92 182H408L440 400Q442 418 424 418H76Q58 418 60 400Z', c);
  s += path('M92 182H124L102 418H76Q58 418 60 400Z', sh(c, 10)) + path('M380 182H408L440 400Q442 418 424 418H404Z', sh(c, -8));
  s += path('M92 182H408L418 266Q250 304 82 266Z', sh(c, 6)) + path('M92 182H408L410 196H90Z', sh(c, 14));
  s += path('M88 252Q250 290 412 252', 'none', { stroke: sh(c, 24), 'stroke-width': 3, 'stroke-dasharray': '8 7', opacity: 0.8 });
  s += path(rrect(226, 262, 48, 40, 10), sh(gold, -16)) + path(rrect(226, 258, 48, 40, 10), gold) + circle(250, 278, 8, sh(gold, -20));
  add('handbag', 'Ladies handbag', 'handbag purse bag ladies bag fashion accessory leather bag boutique women tote clutch shop', svg(500, 440, s, '42 66 416 362'));
})();

/* perfume bottle with a blank label */
(function () {
  const c = PAL.rose, gold = '#f2b632';
  let s = '';
  s += path(rrect(150, 46, 100, 100, 16), sh(gold, -8)) + path(rrect(150, 46, 30, 100, [16, 0, 0, 16]), sh(gold, 10)) + path(rrect(220, 46, 30, 100, [0, 16, 16, 0]), sh(gold, -20));
  s += rect(170, 140, 60, 36, sh(gold, -14)) + rect(170, 140, 18, 36, sh(gold, 2));
  s += path(rrect(86, 170, 228, 264, 44), tint(c, 0.55));
  s += path(rrect(100, 216, 200, 204, 32), c) + path(rrect(100, 216, 200, 30, [32, 32, 0, 0]), sh(c, 8));
  s += path(rrect(100, 216, 40, 204, [32, 0, 0, 32]), sh(c, 8)) + path(rrect(262, 216, 38, 204, [0, 32, 32, 0]), sh(c, -10));
  s += path('M112 186H160L118 380Q104 360 104 330V200Q104 186 112 186Z', W, { opacity: 0.45 });
  s += path(rrect(140, 270, 120, 90, 12), W) + rect(140, 270, 120, 6, tint(c, 0.6));
  add('perfume-bottle', 'Perfume bottle', 'perfume bottle fragrance scent cosmetics beauty gift luxury attar spray boutique shop', svg(400, 460, s, '74 36 252 410'));
})();

/* lipstick with its cap */
(function () {
  const c = PAL.red, gold = '#f2b632';
  let s = '';
  /* cap */
  s += path(rrect(54, 196, 110, 250, 18), INK) + path(rrect(54, 196, 26, 250, [18, 0, 0, 18]), '#3a404f') + rect(54, 410, 110, 18, sh(gold, -10)) + rect(54, 410, 30, 18, gold);
  /* lipstick */
  s += path('M218 168V82Q218 70 230 64L292 34Q302 30 302 42V168Z', c) + path('M218 168V82Q218 70 230 64L246 56V168Z', sh(c, 12)) + path('M284 40L302 32V168H284Z', sh(c, -14));
  s += rect(204, 160, 112, 80, sh(gold, -6)) + rect(204, 160, 28, 80, sh(gold, 12)) + rect(292, 160, 24, 80, sh(gold, -20));
  s += path(rrect(194, 238, 132, 212, 16), INK) + path(rrect(194, 238, 30, 212, [16, 0, 0, 16]), '#3a404f') + rect(194, 238, 132, 22, sh(gold, -10)) + rect(194, 238, 30, 22, gold);
  add('lipstick', 'Lipstick with cap', 'lipstick makeup cosmetics beauty lip colour salon beauty shop fashion red lipstick', svg(380, 470, s, '40 20 300 440'));
})();

/* sunglasses */
(function () {
  const c = PAL.red, l = '#1d3557';
  const lens = 'M84 104H196Q214 104 212 124L204 182Q198 216 160 216H112Q76 216 70 182L62 124Q60 104 84 104Z';
  const one = path(lens, l) + clip(lens, path('M60 170Q140 150 220 176V230H60Z', '#2f5d8a') + path('M90 100H120L80 220H60Z', W, { opacity: 0.2 }) + path('M130 100H142L102 220H90Z', W, { opacity: 0.12 })) +
    path(lens, 'none', { stroke: c, 'stroke-width': 14, 'stroke-linejoin': 'round' }) + stroke('M84 98H194', sh(c, 16), 4, { opacity: 0.7 }) + path(rrect(40, 100, 26, 24, 6), sh(c, -14));
  let s = one + mirrorX(one, 250);
  s += stroke('M208 120Q250 96 292 120', sh(c, -4), 13);
  add('sunglasses', 'Sunglasses', 'sunglasses shades eyewear glasses summer fashion accessory optical store cool style beach', svg(500, 240, s, '12 78 476 156'));
})();

/* wristwatch */
(function () {
  const c = PAL.teal, gold = '#f2b632';
  let s = '';
  s += path(rrect(150, 14, 100, 420, 30), c) + path(rrect(150, 14, 24, 420, [30, 0, 0, 30]), sh(c, 10)) + path(rrect(226, 14, 24, 420, [0, 30, 30, 0]), sh(c, -10));
  [52, 84, 360, 392].forEach(y => { s += circle(200, y, 6, sh(c, -26)); });
  s += path(rrect(304, 206, 22, 30, 6), sh(gold, -10));
  s += circle(200, 224, 112, sh(gold, -16)) + circle(196, 220, 112, gold) + circle(200, 224, 92, sh(gold, -22)) + circle(200, 224, 88, W);
  for (let i = 0; i < 12; i++) { const a = i * 30, p0 = K.polar(200, 224, 76, a), p1 = K.polar(200, 224, i % 3 ? 70 : 62, a); s += stroke('M' + K.pt(p0[0], p0[1]) + 'L' + K.pt(p1[0], p1[1]), i % 3 ? '#9aa3b2' : INK, i % 3 ? 3 : 6); }
  s += stroke('M200 224L200 168', INK, 7) + stroke('M200 224L246 248', INK, 7) + stroke('M200 236L200 158', c, 3) + circle(200, 224, 8, c);
  s += path('M118 180A92 92 0 0 1 170 140', 'none', { stroke: W, 'stroke-width': 6, 'stroke-linecap': 'round', opacity: 0.55 });
  add('wristwatch', 'Wristwatch', 'watch wristwatch analogue watch fashion accessory time gift men women jewellery shop', svg(400, 450, s, '76 4 260 440'));
})();

/* shop shelf with jars, boxes and bottles */
(function () {
  const sc = PAL.teal, o = PAL.orange, a = '#f2b632';
  let s = '';
  s += rect(40, 20, 440, 410, tint(sc, 0.82));
  const board = (y) => rect(28, y, 464, 22, sh(sc, -6)) + rect(28, y, 464, 6, sh(sc, 10)) + rect(28, y + 22, 464, 8, sh(sc, -26), { opacity: 0.25 });
  /* top shelf: jars and a cereal box */
  const jar = (x, y, w, h, col) => path(rrect(x, y - h, w, h, 14), tint(col, 0.35)) + path(rrect(x + 6, y - h * 0.75, w - 12, h * 0.75 - 6, 10), col) + path(rrect(x - 4, y - h - 22, w + 8, 26, 8), sh(col, -18)) + rect(x + 10, y - h * 0.55, w - 20, h * 0.3, W, { opacity: 0.9 }) + rect(x + 8, y - h + 6, 8, h - 14, W, { opacity: 0.35 });
  const box = (x, y, w, h, col) => path(poly([[x, y - h], [x + w, y - h], [x + w + 18, y - h - 12], [x + 18, y - h - 12]]), sh(col, 12)) + path(poly([[x + w, y - h], [x + w + 18, y - h - 12], [x + w + 18, y - 12], [x + w, y]]), sh(col, -16)) + rect(x, y - h, w, h, col) + path(rrect(x + 12, y - h * 0.62, w - 24, h * 0.36, 8), W, { opacity: 0.9 });
  const bottle = (x, y, col) => path('M' + K.pt(x, y) + 'V' + K.f(y - 96) + 'Q' + K.pt(x, y - 120) + ' ' + K.pt(x + 14, y - 128) + 'V' + K.f(y - 150) + 'H' + K.f(x + 30) + 'V' + K.f(y - 128) + 'Q' + K.pt(x + 44, y - 120) + ' ' + K.pt(x + 44, y - 96) + 'V' + K.f(y) + 'Z', col) + rect(x + 12, y - 164, 20, 16, sh(col, -24)) + rect(x + 6, y - 84, 32, 40, W, { opacity: 0.9 }) + rect(x + 6, y - 116, 7, 100, W, { opacity: 0.3 });
  s += box(64, 200, 92, 140, o) + jar(196, 200, 74, 96, a) + jar(290, 200, 74, 96, o) + bottle(390, 200, sh(o, -8)) + bottle(432, 200, a);
  s += board(200);
  /* bottom shelf: cans and boxes */
  const can = (x, y, col) => rect(x, y - 70, 52, 70, col) + ellipse(x + 26, y - 70, 26, 8, sh(col, 16)) + ellipse(x + 26, y, 26, 8, col) + rect(x, y - 52, 52, 30, W, { opacity: 0.9 }) + rect(x + 6, y - 66, 8, 60, W, { opacity: 0.3 });
  s += can(60, 396, o) + can(118, 396, a) + can(89, 320, o) + box(196, 396, 110, 120, a) + box(332, 396, 76, 160, o) + jar(424, 396, 48, 70, a);
  s += board(396);
  s += rect(22, 14, 22, 420, sh(sc, -14)) + rect(22, 14, 8, 420, sh(sc, -4)) + rect(476, 14, 22, 420, sh(sc, -20));
  add('product-shelf', 'Shop shelf with products', 'shelf products grocery kirana store supermarket shelf stock jars bottles boxes retail display shop', svg(520, 450, s, '14 8 492 432'));
})();

/* electronic counter scale */
(function () {
  const c = PAL.sky, st = '#c5ccd8';
  let s = '';
  /* weighing plate */
  s += path(poly([[100, 92], [420, 92], [466, 150], [54, 150]]), '#e6eaf0') + path(poly([[54, 150], [466, 150], [466, 164], [54, 164]]), '#aeb7c6') + path(poly([[124, 100], [396, 100], [430, 142], [90, 142]]), 'none', { stroke: W, 'stroke-width': 4, opacity: 0.8 });
  s += rect(232, 164, 56, 22, '#7b8394');
  /* body */
  s += path('M60 186H460L486 338Q488 352 474 352H46Q32 352 34 338Z', c);
  s += path('M60 186H96L72 352H46Q32 352 34 338Z', sh(c, 10)) + path('M430 186H460L486 338Q488 352 474 352H452Z', sh(c, -10)) + rect(60, 186, 400, 10, sh(c, 12));
  /* display */
  s += path(rrect(96, 222, 220, 84, 12), sh(c, -36)) + path(rrect(108, 234, 196, 60, 6), '#123c3a');
  [0, 1, 2, 3].forEach(i => { const x = 128 + i * 42; s += stroke('M' + K.pt(x, 246) + 'H' + K.f(x + 22) + 'V' + K.f(282) + 'H' + K.f(x) + 'Z', '#5be0a6', 5, { opacity: i === 3 ? 0.35 : 0.95 }); });
  s += circle(250, 284, 3, '#5be0a6');
  /* buttons */
  [[346, 232], [394, 232], [346, 272], [394, 272]].forEach(([x, y], i) => { s += path(rrect(x, y + 3, 38, 30, 8), sh(c, -26)) + path(rrect(x, y, 38, 30, 8), i === 3 ? '#f2b632' : '#eef1f5'); });
  /* feet */
  s += path(rrect(64, 350, 50, 14, 6), INK) + path(rrect(406, 350, 50, 14, 6), INK);
  add('weighing-scale', 'Shop counter weighing scale', 'weighing scale weight machine electronic scale kirana grocery shop counter kg weigh market', svg(520, 380, s, '22 80 476 296'));
})();

/* viewBoxes measured from the drawn shapes (bounds plus a 2.5 percent margin), so every graphic hugs its box */
const FIT = {
  'kraft-bag': '32 -1 347 472',
  'boutique-bag': '32 6 347 465',
  'tote-bag': '34 14 332 480',
  'bag-stack': '18 14 508 478',
  'shopping-cart': '8 35 525 398',
  'shopping-basket': '25 30 449 412',
  'grocery-bag': '62 8 357 473',
  'storefront': '4 9 592 557',
  'awning-red': '-18 0 836 150',
  'awning-teal': '-18 0 836 150',
  'market-stall': '8 17 584 536',
  'blade-sign': '3 12 450 357',
  'a-frame-sign': '69 19 284 411',
  'hanging-sign': '21 5 363 329',
  'sale-board': '10 -5 584 356',
  'price-tag': '10 27 483 314',
  'scalloped-tag': '49 6 307 417',
  'rounded-tag': '14 2 273 456',
  'tag-bunch': '7 11 376 354',
  'coupon': '11 -12 579 338',
  'gift-voucher': '16 50 573 323',
  'stamp-card': '14 24 573 344',
  'receipt': '31 14 288 491',
  'payment-card': '11 -2 538 422',
  'card-machine': '45 10 231 500',
  'cash-register': '25 34 470 441',
  'coins-stack': '67 149 393 264',
  'wallet': '25 26 449 370',
  'piggy-bank': '37 12 466 410',
  'qr-standee': '37 8 286 519',
  'online-shop-phone': '33 7 278 552',
  'shopping-app-phone': '33 7 278 552',
  'megaphone': '54 38 381 311',
  'percent-sign': '24 24 361 384',
  'barcode-label': '19 23 447 281',
  'parcel-box': '3 11 366 399',
  'open-box': '-30 -29 492 460',
  'stacked-boxes': '8 11 390 422',
  'heart-parcel': '-13 -10 375 415',
  'delivery-truck': '-20 39 635 302',
  'delivery-scooter': '28 2 510 383',
  'location-pin': '53 19 294 481',
  'fragile-label': '19 23 447 302',
  'hanger': '-2 35 403 178',
  'tshirt-tag': '29 -32 377 453',
  'dress': '49 12 302 476',
  'handbag': '50 78 399 348',
  'perfume-bottle': '80 36 239 407',
  'lipstick': '47 22 286 439',
  'sunglasses': '30 93 441 141',
  'wristwatch': '78 4 254 441',
  'product-shelf': '10 4 500 441',
  'weighing-scale': '22 85 475 286'
};
items.forEach(it => { const v = FIT[it.id.slice(7)]; if (v) it.svg = it.svg.replace(/viewBox="[^"]*"/, 'viewBox="' + v + '"'); });

module.exports = { pack: { id: 'gfx-shop', title: 'Shop & sale', group: 'objects', tags: 'shop store sale retail shopping' }, items };
