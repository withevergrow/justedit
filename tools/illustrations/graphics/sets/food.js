'use strict';
/* Food & café: drawn for JustEdit (tools/illustrations/graphics/kit.js). Flat vector with tonal shading, light from the top left.
   Made for menus, food flyers and social posts, so the colours stay warm and appetising and print well. */
const K = require('../kit');
const { svg, path, circle, ellipse, g, poly, shade, mix, smooth, polar, stroke, tr, rot, rrect, f, pt, rng, line } = K;

const items = [];
const add = (id, title, tags, s) => items.push({ id: 'gx-fd-' + id, title, tags, svg: s });

/* ---------------------------------------------------------------- local helpers */
const P = (p) => pt(p[0], p[1]);
const vb = (x, y, w, h) => f(x) + ' ' + f(y) + ' ' + f(w) + ' ' + f(h);
/* rings for cylinders: [cy, cx, rx, ry]; ept = a point on the front arc at u (0 = left edge, 1 = right edge) */
function ept(r, u) { const k = 2 * u - 1; return [r[1] - r[2] + 2 * r[2] * u, r[0] + r[3] * Math.sqrt(Math.max(0, 1 - k * k))]; }
/* the band of a (tapered) cylinder between two rings, from u0 to u1 across: exact elliptical arcs */
function slab(top, bot, u0, u1) {
  u0 = u0 == null ? 0 : u0; u1 = u1 == null ? 1 : u1;
  const a = ept(top, u0), b = ept(top, u1), c = ept(bot, u1), d = ept(bot, u0);
  return 'M' + P(a) + 'A' + f(top[2]) + ' ' + f(top[3]) + ' 0 0 0 ' + P(b) + 'L' + P(c) + 'A' + f(bot[2]) + ' ' + f(bot[3]) + ' 0 0 1 ' + P(d) + 'Z';
}
/* a shaded cylinder side: lit band on the left, shadow on the right */
function cyl(top, bot, c, o) {
  o = o || {};
  return path(slab(top, bot), c) +
    path(slab(top, bot, 0.6, 1), shade(c, o.sh == null ? -8 : o.sh)) +
    path(slab(top, bot, 0.84, 1), shade(c, o.dk == null ? -15 : o.dk)) +
    path(slab(top, bot, 0.08, 0.2), shade(c, o.hi == null ? 10 : o.hi), o.hiOp ? { opacity: o.hiOp } : null);
}
/* a bowl-shaped body of revolution: rim centre (cx, y0), rim half-width rx, bottom at yb; k1 and k2 shape the side curve.
   bowlBand(b, s0, s1) is the strip between two meridians (s = -1 left edge, 0 centre, 1 right edge), exact for shading. */
const bowl = (cx, y0, rx, yb, k1, k2) => ({ cx, y0, rx, yb, k1, k2 });
function bowlSide(b, s, rev) {
  const a = [b.cx + b.rx * s, b.y0], c1 = [b.cx + b.rx * s, b.y0 + b.k1], c2 = [b.cx + b.rx * b.k2 * s, b.yb], e = [b.cx, b.yb];
  return rev ? 'C' + P(c2) + ' ' + P(c1) + ' ' + P(a) : 'M' + P(a) + 'C' + P(c1) + ' ' + P(c2) + ' ' + P(e);
}
const bowlD = (b) => bowlSide(b, -1) + bowlSide(b, 1, true) + 'Z';
const bowlBand = (b, s0, s1) => bowlSide(b, s1) + bowlSide(b, s0, true) + 'Z';
function bowlShaded(b, c, o) {
  o = o || {};
  return path(bowlD(b), c) + path(bowlBand(b, 0.5, 1), shade(c, o.sh == null ? -9 : o.sh)) + path(bowlBand(b, 0.8, 1), shade(c, o.dk == null ? -17 : o.dk)) +
    path(bowlBand(b, -0.86, -0.7), shade(c, o.hi == null ? 12 : o.hi));
}
/* a body of revolution seen from a little above: prof = [[y, r], ...] top to bottom, tilt = how open the ellipses are (ry = r * tilt).
   revBand(cx, prof, tilt, s0, s1) is the strip between two meridians (s = -1 left edge, 1 right edge), with true elliptical ends. */
const sm = (pts) => smooth(pts, false).replace(/^M[^C]*/, '');
function revM(cx, prof, tilt, s) { const k = Math.sqrt(Math.max(0, 1 - s * s)); return prof.map(q => [cx + q[1] * s, q[0] + q[1] * tilt * k]); }
function revBand(cx, prof, tilt, s0, s1) {
  const a = revM(cx, prof, tilt, s1), b = revM(cx, prof, tilt, s0).reverse(), rt = prof[0][1], rb = prof[prof.length - 1][1];
  return 'M' + P(a[0]) + sm(a) + (rb > 0.5 ? 'A' + f(rb) + ' ' + f(rb * tilt) + ' 0 0 1 ' : 'L') + P(b[0]) + sm(b) + (rt > 0.5 ? 'A' + f(rt) + ' ' + f(rt * tilt) + ' 0 0 0 ' + P(a[0]) : '') + 'Z';
}
function revShaded(cx, prof, tilt, c, o) {
  o = o || {};
  return path(revBand(cx, prof, tilt, -1, 1), c) + path(revBand(cx, prof, tilt, 0.45, 1), shade(c, o.sh == null ? -8 : o.sh)) +
    path(revBand(cx, prof, tilt, 0.78, 1), shade(c, o.dk == null ? -16 : o.dk)) + path(revBand(cx, prof, tilt, -0.8, -0.6), shade(c, o.hi == null ? 12 : o.hi), o.hiOp ? { opacity: o.hiOp } : null);
}
/* dots around a body of revolution at height y, radius r, foreshortened at the sides */
function revDots(cx, y, r, tilt, n, rad, c) {
  let s = '';
  for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + Math.PI * (i + 0.5) / n, sn = Math.sin(a), k = Math.cos(a); s += ellipse(cx + r * sn, y + r * tilt * k, rad * Math.max(0.25, k), rad, c); }
  return s;
}
const ringE =(r, c, a) => ellipse(r[1], r[0], r[2], r[3], c, a);
/* a ribbon of varying width along a smooth centre line: pts [[x,y]...], ws widths per point */
function taper(pts, ws) {
  const n = pts.length, L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1]; const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
    const w = ws[i] / 2;
    L.push([pts[i][0] - dy * w, pts[i][1] + dx * w]); R.push([pts[i][0] + dy * w, pts[i][1] - dx * w]);
  }
  return smooth(L.concat(R.reverse()), true);
}
/* a steam wisp rising from (x, y), height h, swing a */
function wisp(x, y, h, a) {
  const pts = [[x, y], [x + a, y - h * 0.25], [x - a * 0.6, y - h * 0.52], [x + a * 0.7, y - h * 0.78], [x, y - h]];
  return taper(pts, [2, h * 0.07, h * 0.08, h * 0.055, 1.5]);
}
/* a heart, w by h, centred */
function heart(cx, cy, w, h) {
  const m = (x, y) => pt(cx + x * w / 2, cy + y * h / 2);
  return 'M' + m(0, 1) + 'C' + m(-1.3, 0.2) + ' ' + m(-1, -1) + ' ' + m(-0.5, -1) + 'C' + m(-0.22, -1) + ' ' + m(-0.04, -0.82) + ' ' + m(0, -0.58) +
    'C' + m(0.04, -0.82) + ' ' + m(0.22, -1) + ' ' + m(0.5, -1) + 'C' + m(1, -1) + ' ' + m(1.3, 0.2) + ' ' + m(0, 1) + 'Z';
}
/* a leaf: base, tip, half-width; with a midrib */
function leafD(x0, y0, x1, y1, w) {
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy), nx = -dy / len * w, ny = dx / len * w;
  const a = [x0 + dx * 0.3 + nx * 1.25, y0 + dy * 0.3 + ny * 1.25], b = [x0 + dx * 0.75 + nx * 0.8, y0 + dy * 0.75 + ny * 0.8];
  const c = [x0 + dx * 0.75 - nx * 0.8, y0 + dy * 0.75 - ny * 0.8], d = [x0 + dx * 0.3 - nx * 1.25, y0 + dy * 0.3 - ny * 1.25];
  return 'M' + pt(x0, y0) + 'C' + P(a) + ' ' + P(b) + ' ' + pt(x1, y1) + 'C' + P(c) + ' ' + P(d) + ' ' + pt(x0, y0) + 'Z';
}
function leaf(x0, y0, x1, y1, w, c) {
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy), nx = -dy / len * w, ny = dx / len * w;
  /* the half facing away from the light is darker */
  const half = 'M' + pt(x0, y0) + 'C' + pt(x0 + dx * 0.3 - nx * 1.25, y0 + dy * 0.3 - ny * 1.25) + ' ' + pt(x0 + dx * 0.75 - nx * 0.8, y0 + dy * 0.75 - ny * 0.8) + ' ' + pt(x1, y1) + 'Z';
  return path(leafD(x0, y0, x1, y1, w), c) + path(half, shade(c, -7)) +
    stroke('M' + pt(x0, y0) + 'Q' + pt(x0 + dx * 0.5 + nx * 0.08, y0 + dy * 0.5 + ny * 0.08) + ' ' + pt(x0 + dx * 0.9, y0 + dy * 0.9), shade(c, 14), Math.max(1.5, w * 0.12));
}

/* ---------------------------------------------------------------- colours */
const C = {
  coffee: '#6b4026', crema: '#c98a52', foam: '#fbf0df', kraft: '#c98b4e', cup: '#fbf6ef',
  terracotta: '#df7650', teal: '#2a9d8f', tea: '#b8611d', chai: '#c98c55',
  mustard: '#e9a23b', brass: '#d49a35', orange: '#f7901e', lemon: '#ffd23f', pink: '#ff7aa0', red: '#e63946',
  steam: '#cfc5ba', crust: '#d98b35', bun: '#e9a440', green: '#6cab3c', choc: '#5a3423', cream: '#fff4e0'
};

/* ================= batch 1: drinks ================= */

/* takeaway coffee cup: cream cup, kraft sleeve, dark lid */
(function () {
  const T = [104, 160, 98, 10], B = [508, 160, 64, 8];
  const lid = '#5a3b2a';
  const body = cyl(T, B, C.cup, { sh: -6, dk: -13 }) +
    path(slab([498, 160, 65.5, 8], [508, 160, 64, 8]), shade(C.cup, -10)) +
    cyl([214, 160, 92, 10], [396, 160, 77, 11], C.kraft) +
    path(slab([214, 160, 92, 10], [222, 160, 91.3, 10]), shade(C.kraft, 8)) +
    cyl([56, 160, 84, 8], [96, 160, 101, 9], lid, { hi: 12 }) +
    ringE([56, 160, 84, 8], shade(lid, 9));
  const sip = path(rrect(104, 50, 40, 9, 4.5), shade(lid, -6)) + path(rrect(110, 52, 28, 4, 2), '#2b1c14');
  const rim = cyl([94, 160, 105, 9], [112, 160, 105, 9], shade(lid, 4), { hi: 14 });
  add('takeaway-coffee', 'Takeaway coffee cup with sleeve', 'coffee cup takeaway takeout to go paper cup sleeve lid cafe drink hot', svg(0, 0,
    body + rim + sip, vb(46, 38, 228, 486)));
})();

/* latte on a saucer with a heart in the foam */
(function () {
  const c = C.terracotta, d = shade(c, -10), dd = shade(c, -20);
  const cb = bowl(250, 128, 150, 282, 86, 0.667);
  add('latte-heart', 'Latte cup with heart foam', 'latte coffee cappuccino cup saucer heart foam art cafe drink hot love', svg(0, 0,
    ellipse(260, 304, 238, 62, dd) + ellipse(260, 296, 238, 58, c) + ellipse(260, 294, 222, 50, shade(c, 6)) + ellipse(258, 294, 150, 34, d) +
    ellipse(252, 288, 84, 16, dd) +
    stroke('M392 160C474 148 474 244 368 238', d, 26) + stroke('M398 166C456 160 456 230 378 228', shade(c, 8), 6, { opacity: 0.7 }) +
    bowlShaded(cb, c) +
    ellipse(250, 128, 150, 44, '#fff6ec') + ellipse(250, 131, 138, 38, '#8a5230') + ellipse(250, 134, 128, 33, C.crema) +
    ellipse(250, 134, 112, 27, 'none', { stroke: '#e3bb8b', 'stroke-width': 4, opacity: 0.7 }) +
    path(heart(250, 133, 112, 46), C.foam) +
    path('M250 156C246 148 244 142 247 136', 'none', { stroke: '#e8c9a0', 'stroke-width': 3, 'stroke-linecap': 'round' }),
    vb(14, 76, 510, 296)));
})();

/* tea cup with a tea bag tag over the rim */
(function () {
  const c = C.teal, d = shade(c, -10), dd = shade(c, -18);
  const cb = bowl(210, 110, 120, 262, 90, 0.58);
  add('tea-cup', 'Tea cup with tea bag', 'tea cup teabag tag saucer hot drink cafe chai morning breakfast', svg(0, 0,
    ellipse(210, 290, 190, 32, dd) + ellipse(210, 282, 190, 30, c) + ellipse(210, 280, 176, 24, shade(c, 6)) + ellipse(210, 280, 110, 16, d) +
    ellipse(210, 268, 56, 11, dd) +
    stroke('M322 142C394 132 396 220 300 214', d, 20) + stroke('M328 148C380 142 382 206 312 206', shade(c, 10), 5, { opacity: 0.7 }) +
    bowlShaded(cb, c) +
    ellipse(210, 110, 120, 18, '#ffffff') + ellipse(210, 113, 110, 13, shade(C.tea, -8)) + ellipse(212, 116, 100, 9, C.tea) +
    ellipse(186, 115, 30, 3, shade(C.tea, 16), { opacity: 0.8 }) +
    stroke('M176 114Q124 94 94 108Q84 150 80 190', '#f3ead9', 2.5) +
    g(path(rrect(56, 186, 46, 56, 5), '#f2b632') + path(rrect(56, 186, 46, 14, [5, 5, 0, 0]), shade('#f2b632', -10)) +
      circle(79, 193, 3, '#fff7e0'), { transform: rot(6, 79, 190) }),
    vb(14, 82, 392, 244)));
})();

/* cutting chai: a small fluted glass of milky tea */
(function () {
  const glassD = 'M50 50L78 300A72 12 0 0 0 222 300L250 50A100 16 0 0 0 50 50Z';
  const teaT = [78, 150, 93, 14], teaB = [274, 150, 71, 11];
  let flutes = '';
  for (let i = 0; i < 16; i++) { const u0 = i / 16, u1 = (i + 0.5) / 16; flutes += path(slab([156, 150, 88, 13], [300, 150, 72, 12], u0, u1), i < 7 ? '#ffffff' : '#5a3218', { opacity: i < 7 ? 0.2 : 0.1 }); }
  add('cutting-chai', 'Cutting chai glass', 'chai tea cutting chai glass masala tea indian tapri hot drink milk tea', svg(0, 0,
    path(wisp(122, 24, 96, 10), C.steam) + path(wisp(176, 20, 120, 13), C.steam) +
    path(glassD, '#e6f0f1', { opacity: 0.9 }) +
    path(slab(teaT, teaB), C.chai) + path(slab(teaT, teaB, 0.62, 1), shade(C.chai, -7)) + path(slab(teaT, teaB, 0.86, 1), shade(C.chai, -14)) +
    path(slab(teaT, teaB, 0.1, 0.19), shade(C.chai, 9)) +
    ringE(teaT, '#e2b37f') + ellipse(150, 80, 80, 10, '#d9a46c') + ellipse(128, 78, 32, 4, '#ecc799', { opacity: 0.9 }) +
    flutes +
    path(slab([274, 150, 71, 11], [300, 150, 72, 12]), '#d5e6e9', { opacity: 0.9 }) +
    ellipse(150, 300, 72, 12, 'none', { stroke: '#b9d0d6', 'stroke-width': 3 }) +
    ellipse(150, 50, 100, 16, 'none', { stroke: '#b9d0d6', 'stroke-width': 4 }) +
    stroke('M62 72L86 282', '#ffffff', 6, { opacity: 0.75 }) + stroke('M238 70L216 284', '#9fb9c0', 3, { opacity: 0.6 }), vb(20, -110, 260, 440)));
})();

/* teapot: round red pot with a cream band */
(function () {
  const c = '#d9503f', cx = 280, t = 0.13;
  const prof = [[128, 72], [150, 120], [196, 150], [252, 158], [312, 144], [354, 112], [372, 74]];
  add('teapot', 'Round teapot', 'teapot tea pot kettle brew hot drink cafe tea party ceramic', svg(0, 0,
    stroke('M418 186C504 174 524 304 404 322', shade(c, -14), 26) + stroke('M426 196C490 190 504 292 414 308', shade(c, 4), 6, { opacity: 0.8 }) +
    path(taper([[180, 300], [128, 290], [96, 254], [74, 206], [56, 162]], [60, 42, 32, 26, 22]), shade(c, -12)) +
    path(taper([[176, 294], [128, 284], [94, 250], [72, 204], [54, 162]], [44, 30, 22, 16, 12]), c) +
    ellipse(56, 160, 13, 6, shade(c, -26), { transform: rot(-28, 56, 160) }) +
    path(slab([370, cx, 76, 10], [386, cx, 80, 10.4]), shade(c, -14)) +
    revShaded(cx, prof, t, c) +
    revShaded(cx, [[236, 156], [266, 157]], t, C.cream, { sh: -6, dk: -12, hi: 2 }) + revDots(cx, 251, 157, t, 9, 5.5, shade(c, -6)) +
    path(slab([124, cx, 80, 10.4], [134, cx, 80, 10.4]), shade(c, -10)) +
    revShaded(cx, [[86, 8], [96, 40], [112, 66], [126, 80]], t, c) +
    path(slab([78, cx, 8, 1], [92, cx, 10, 1.3]), shade(c, -12)) + circle(cx, 70, 16, shade(c, -4)) + circle(274, 64, 6, shade(c, 14)),
    vb(20, 40, 520, 360)));
})();

/* chai kettle: brass kettle with a top handle and steam from the spout */
(function () {
  const c = C.brass, cx = 260, t = 0.12;
  const prof = [[190, 58], [214, 86], [252, 124], [300, 150], [362, 162], [420, 160], [448, 146], [456, 128]];
  add('chai-kettle', 'Brass chai kettle with steam', 'chai kettle tea pot brass indian tapri hot steam masala chai drink', svg(0, 0,
    stroke('M152 272C136 40 384 40 368 272', '#4a3122', 16) + stroke('M158 250C146 80 374 80 362 250', '#6b4a35', 4, { opacity: 0.8 }) +
    path(taper([[150, 412], [104, 398], [74, 352], [56, 292], [42, 228]], [56, 38, 28, 22, 18]), shade(c, -14)) +
    path(taper([[146, 406], [104, 392], [72, 348], [54, 290], [40, 228]], [40, 26, 18, 14, 10]), c) +
    ellipse(42, 226, 10, 5, shade(c, -30), { transform: rot(-14, 42, 226) }) +
    path(wisp(40, 206, 120, 14), C.steam) + path(wisp(70, 196, 86, 10), C.steam, { opacity: 0.85 }) +
    revShaded(cx, prof, t, c, { hi: 16 }) +
    path(revBand(cx, [[302, 151], [310, 153]], t, -1, 1), shade(c, -14)) + path(revBand(cx, [[402, 162], [410, 162]], t, -1, 1), shade(c, -14)) +
    path(slab([186, cx, 62, 7.4], [196, cx, 62, 7.4]), shade(c, -12)) +
    revShaded(cx, [[150, 8], [160, 34], [176, 54], [188, 62]], t, c, { hi: 16 }) +
    circle(cx, 142, 13, '#4a3122') + circle(256, 138, 4, '#7a5a44'),
    vb(10, 50, 440, 440)));
})();

/* iced coffee: layered milk and coffee with ice and a straw */
(function () {
  const cx = 150, r = (y) => 110 - (y - 70) * 30 / 430;
  const ring = (y, inset) => [y, cx, r(y) - (inset || 0), (r(y) - (inset || 0)) * 0.1];
  const layer = (y0, y1, col) => path(slab(ring(y0, 5), ring(y1, 5)), col) + path(slab(ring(y0, 5), ring(y1, 5), 0.62, 1), shade(col, -6)) + path(slab(ring(y0, 5), ring(y1, 5), 0.86, 1), shade(col, -12));
  const milk = '#f1e0c8', mid = '#c99467', cof = '#5b3420';
  const cube = (x, y, a, s) => g(path(rrect(-s / 2, -s / 2, s, s, s * 0.18), '#ffffff', { opacity: 0.55 }) + path(rrect(-s / 2 + 5, -s / 2 + 5, s * 0.36, s * 0.14, 3), '#ffffff', { opacity: 0.9 }) +
    path(rrect(-s / 2, -s / 2, s, s, s * 0.18), 'none', { stroke: '#ffffff', 'stroke-width': 2.5, opacity: 0.8 }), { transform: tr(x, y) + ' ' + rot(a) });
  add('iced-coffee', 'Iced coffee with straw', 'iced coffee cold coffee latte ice cubes straw glass summer drink cafe frappe', svg(0, 0,
    path(slab(ring(70), ring(500)), '#e8f1f2', { opacity: 0.85 }) +
    layer(112, 206, milk) + layer(200, 226, mix(milk, mid, 0.5)) + layer(220, 318, mid) + layer(312, 340, mix(mid, cof, 0.5)) + layer(334, 480, cof) +
    ringE(ring(112, 5), shade(milk, 5)) +
    stroke('M182 128L238 -24', shade(C.teal, -8), 18, { 'stroke-linecap': 'butt' }) + stroke('M178 127L232 -24', C.teal, 9, { 'stroke-linecap': 'butt' }) +
    ellipse(238, -24, 9, 3.5, shade(C.teal, -22), { transform: rot(20, 238, -24) }) +
    cube(108, 118, -14, 50) + cube(160, 132, 10, 46) + cube(118, 168, 22, 42) +
    path(slab(ring(480, 5), ring(500)), '#d3e4e7', { opacity: 0.9 }) +
    ellipse(cx, 500, 80, 8, 'none', { stroke: '#b9d0d6', 'stroke-width': 3 }) + ellipse(cx, 70, 110, 11, 'none', { stroke: '#b9d0d6', 'stroke-width': 4 }) +
    stroke('M56 92L80 470', '#ffffff', 7, { opacity: 0.7 }) + stroke('M244 92L222 474', '#9fb9c0', 3, { opacity: 0.6 }),
    vb(20, -50, 260, 570)));
})();

/* orange juice with a striped bent straw and a lemon wheel on the rim */
(function () {
  const cx = 170, t = 0.1, j = C.orange;
  const glass = [[80, 104], [200, 101], [340, 96], [440, 90], [472, 78]];
  const juice = [[116, 98], [200, 96], [340, 91], [436, 85], [460, 72]];
  const straw = 'M150 150L118 30Q112 6 88 4L44 4';
  let segs = '';
  for (let i = 0; i < 8; i++) { const a = i * 45 + 22.5; segs += path('M' + pt(318, 78) + 'L' + P(polar(318, 78, 46, a - 19)) + 'A46 46 0 0 1 ' + P(polar(318, 78, 46, a + 19)) + 'Z', '#fff3b0'); }
  add('orange-juice', 'Orange juice with straw and lemon', 'juice orange juice glass straw lemon slice fresh summer drink breakfast cold healthy', svg(0, 0,
    stroke(straw, '#ffd9dc', 16, { 'stroke-linecap': 'butt' }) + stroke(straw, C.red, 16, { 'stroke-linecap': 'butt', 'stroke-dasharray': '12 12' }) +
    path(revBand(cx, glass, t, -1, 1), '#e8f1f2', { opacity: 0.85 }) +
    revShaded(cx, juice, t, j, { sh: -6, dk: -12, hi: 10 }) +
    ellipse(cx, 116, 98, 9.8, shade(j, 10)) + ellipse(150, 118, 52, 4, shade(j, 18), { opacity: 0.8 }) +
    circle(130, 260, 5, '#ffd8a0', { opacity: 0.8 }) + circle(150, 330, 4, '#ffd8a0', { opacity: 0.7 }) + circle(210, 220, 6, '#ffd8a0', { opacity: 0.6 }) + circle(196, 390, 3.5, '#ffd8a0', { opacity: 0.7 }) +
    ellipse(cx, 80, 104, 10.4, 'none', { stroke: '#b9d0d6', 'stroke-width': 4 }) +
    stroke('M78 110C76 240 82 380 104 458', '#ffffff', 7, { opacity: 0.7 }) +
    circle(318, 78, 60, shade(C.lemon, -6)) + circle(318, 78, 54, '#fff8dc') + segs + circle(318, 78, 6, '#fff8dc'),
    vb(30, -20, 360, 520)));
})();

/* steam wisps: three rising curls */
add('steam', 'Steam wisps', 'steam hot smoke vapour aroma rising heat coffee tea cooking fresh', svg(0, 0,
  path(wisp(70, 330, 250, 26), C.steam) + path(wisp(150, 330, 320, 30), C.steam) + path(wisp(230, 330, 230, 24), C.steam),
  vb(30, 0, 240, 340)));

/* milkshake: fluted soda glass, whipped cream, cherry and a striped straw */
(function () {
  const cx = 170, t = 0.1, pk = C.pink;
  const glass = [[200, 114], [250, 102], [310, 78], [370, 50], [410, 34], [430, 26]];
  const shake = [[204, 106], [250, 96], [310, 72], [366, 46], [400, 30], [414, 20]];
  const straw = 'M214 150L282 -40';
  const cream = '#fff8ee', creamD = '#f0dcc6';
  const puffs = tier(48, 292, 178, 50, cream, creamD) + tier(76, 264, 136, 48, cream, creamD) + tier(104, 236, 96, 46, cream, creamD) +
    path('M126 102C128 70 158 50 170 26C178 50 208 70 210 102Z', creamD) + path('M122 100C124 68 154 50 168 24C174 50 204 70 206 100Z', cream) +
    stroke('M144 84C150 66 160 52 166 40', '#ffffff', 7);
  add('milkshake', 'Milkshake with cream and cherry', 'milkshake shake strawberry pink whipped cream cherry straw glass dessert drink diner', svg(0, 0,
    stroke(straw, '#ffd1dc', 18, { 'stroke-linecap': 'butt' }) + stroke(straw, shade(pk, -6), 18, { 'stroke-linecap': 'butt', 'stroke-dasharray': '14 14' }) +
    path(revBand(cx, glass, t, -1, 1), '#e8f1f2', { opacity: 0.85 }) +
    revShaded(cx, shake, t, pk, { sh: -7, dk: -14, hi: 9 }) +
    path(slab([430, cx, 18, 2], [478, cx, 14, 1.6]), '#dcebee') + path(slab([430, cx, 18, 2], [478, cx, 14, 1.6], 0.6, 1), '#c5d9de') +
    path(slab([476, cx, 76, 9], [488, cx, 80, 9.6]), '#c9dce1') + ellipse(cx, 476, 76, 9, '#e3eff1') +
    stroke('M70 222C78 300 110 360 150 410', '#ffffff', 7, { opacity: 0.7 }) +
    puffs +
    stroke('M176 30C178 6 188 -12 206 -24', '#6b3a22', 4) +
    circle(174, 40, 22, '#c8102e') + circle(171, 37, 19, C.red) + circle(164, 30, 6, '#ffb3b8'),
    vb(40, -60, 300, 560)));
})();
/* a piped roll of frosting or cream: shadow below right, highlight above left */
function tier(x0, x1, y, h, c, d) { return path(rrect(x0 + 4, y + 6, x1 - x0, h, h / 2), d || shade(c, -14)) + path(rrect(x0, y, x1 - x0, h, h / 2), c) + path(rrect(x0 + h * 0.4, y + h * 0.16, (x1 - x0) * 0.42, h * 0.26, h * 0.13), d ? '#ffffff' : shade(c, 14)); }
/* a cream puff: shadowed rim lower right, highlight upper left */
function puff(cx, cy, r, c, d) { return circle(cx, cy, r, d) + circle(cx - r * 0.1, cy - r * 0.12, r * 0.86, c) + circle(cx - r * 0.38, cy - r * 0.4, r * 0.22, '#ffffff', { opacity: 0.9 }); }

/* ================= batch 2: bakery ================= */

/* an ellipse as a path (for even-odd holes) */
const ellD = (cx, cy, rx, ry) => 'M' + pt(cx - rx, cy) + 'A' + f(rx) + ' ' + f(ry) + ' 0 1 0 ' + pt(cx + rx, cy) + 'A' + f(rx) + ' ' + f(ry) + ' 0 1 0 ' + pt(cx - rx, cy) + 'Z';
/* clip the line through p with direction d to a convex polygon (Cyrus-Beck); [a, b] or null */
function clipLine(p, d, pg) {
  let t0 = -1e9, t1 = 1e9, area = 0; const n = pg.length;
  for (let i = 0; i < n; i++) { const a = pg[i], b = pg[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  for (let i = 0; i < n; i++) {
    const a = pg[i], b = pg[(i + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1];
    const nx = area > 0 ? -ey : ey, ny = area > 0 ? ex : -ex;
    const num = nx * (p[0] - a[0]) + ny * (p[1] - a[1]), den = nx * d[0] + ny * d[1];
    if (Math.abs(den) < 1e-9) { if (num < 0) return null; continue; }
    const tt = -num / den; if (den > 0) t0 = Math.max(t0, tt); else t1 = Math.min(t1, tt);
  }
  return t0 < t1 ? [[p[0] + d[0] * t0, p[1] + d[1] * t0], [p[0] + d[0] * t1, p[1] + d[1] * t1]] : null;
}
/* strawberry, local height 100, centred, then moved, turned and scaled */
function strawberry(x, y, s, a) {
  const body = 'M0 50C-20 45 -48 10 -46 -18C-44 -42 -20 -50 0 -44C20 -50 44 -42 46 -18C48 10 20 45 0 50Z';
  let seeds = '';
  [[-26, -24], [-6, -28], [16, -26], [34, -18], [-34, -6], [-16, -8], [4, -10], [24, -4], [-24, 12], [-4, 10], [16, 14], [-12, 28], [6, 30]].forEach(q => { seeds += ellipse(q[0], q[1], 2.4, 3.8, '#ffe39a'); });
  const leaves = path(K.softStar(0, 0, 6, 30, 9, -90, 0.12), '#4e9a3a', { transform: tr(0, -44) + ' scale(1 0.55)' }) + path(K.softStar(0, 0, 6, 24, 7, -60, 0.12), '#6bb84a', { transform: tr(-2, -48) + ' scale(1 0.5)' });
  return g(path(body, '#c62a35') + path(body, '#e8424c', { transform: 'translate(-5 -5) scale(0.88)' }) + ellipse(-22, -22, 9, 14, '#ff7a82', { transform: rot(30, -22, -22) }) + seeds + leaves +
    stroke('M0 -50Q2 -60 6 -64', '#4e9a3a', 5), { transform: tr(x, y) + ' ' + rot(a || 0) + ' scale(' + f(s / 100) + ')' });
}

/* croissant: pillow-shaped segments along a crescent, thin curled tips */
(function () {
  const cx = 300, cy = 300, ax = 230, ay = 165, R = K.rad;
  const C0 = (th) => [cx + ax * Math.cos(R(th)), cy + ay * Math.sin(R(th))];
  const N = (th) => { const nx = ay * Math.cos(R(th)), ny = ax * Math.sin(R(th)), l = Math.hypot(nx, ny); return [nx / l, ny / l]; };
  const Tg = (th) => { const n = N(th); return [-n[1], n[0]]; };
  const H = (th) => 13 + 80 * Math.pow(Math.cos(R((th - 270) / 84 * 90)), 1.3);
  const off = (th, k) => { const c = C0(th), n = N(th), h = H(th) * k; return [c[0] + n[0] * h, c[1] + n[1] * h]; };
  const add2 = (p, v, k) => [p[0] + v[0] * k, p[1] + v[1] * k];
  function seg(a, b) {
    const m = (a + b) / 2, oa = off(a, 1), ob = off(b, 1), ib = off(b, -1), ia = off(a, -1);
    const mb = [(ob[0] + ib[0]) / 2, (ob[1] + ib[1]) / 2], ma = [(oa[0] + ia[0]) / 2, (oa[1] + ia[1]) / 2];
    const d = 'M' + P(oa) + 'Q' + P(off(m, 1.2)) + ' ' + P(ob) + 'Q' + P(add2(mb, Tg(b), H(b) * 0.55)) + ' ' + P(ib) + 'Q' + P(off(m, -1.16)) + ' ' + P(ia) + 'Q' + P(add2(ma, Tg(a), -H(a) * 0.55)) + ' ' + P(oa) + 'Z';
    const k = -(m - 270) / 84 * 7, c = shade(C.crust, 2 + k), cm = C0(m);
    const hi = 'M' + P(off(a + (b - a) * 0.22, 0.5)) + 'Q' + P(off(m, 0.66)) + ' ' + P(off(b - (b - a) * 0.22, 0.5));
    return path(d, shade(c, -14)) + path(d, c, { transform: 'translate(' + f(cm[0] * 0.14 - 3) + ' ' + f(cm[1] * 0.14 - 5) + ') scale(0.86)' }) +
      stroke(hi, shade(c, 14), Math.max(4, H(m) * 0.24), { opacity: 0.9 });
  }
  const cuts = [188, 212, 234, 255, 285, 306, 328, 352];
  add('croissant', 'Croissant', 'croissant pastry bakery breakfast french butter bread cafe brunch', svg(0, 0,
    seg(cuts[0], cuts[1]) + seg(cuts[6], cuts[7]) + seg(cuts[1], cuts[2]) + seg(cuts[5], cuts[6]) + seg(cuts[2], cuts[3]) + seg(cuts[4], cuts[5]) + seg(cuts[3], cuts[4]),
    vb(40, 100, 520, 260)));
})();

/* artisan bread loaf with scored top */
(function () {
  const c = '#cf8436';
  const loaf = 'M40 250C40 170 140 108 300 108C460 108 560 170 560 250C560 274 542 288 518 288L82 288C58 288 40 274 40 250Z';
  const score = (x, y, a) => g(path(leafD(-66, 0, 66, 0, 14), shade(c, -14)) + path(leafD(-58, 2, 58, 2, 9), '#f1cf94') + path(leafD(-40, 0, 30, -2, 3), '#fbe6bf'), { transform: tr(x, y) + ' ' + rot(a) });
  let flour = '';
  const R = rng(7); for (let i = 0; i < 26; i++) { const x = 120 + R() * 360, y = 150 + R() * 40 - Math.abs(x - 300) * 0.05; flour += circle(x, y, 1.6 + R() * 2.2, '#fff6e6', { opacity: 0.55 }); }
  add('bread-loaf', 'Artisan bread loaf', 'bread loaf sourdough bakery artisan baked fresh crust baker breakfast', svg(0, 0,
    path(loaf, shade(c, -18)) + path('M52 244C52 172 148 118 300 118C452 118 548 172 548 244C548 258 540 266 520 266L80 266C60 266 52 258 52 244Z', c) +
    path('M80 210C96 160 180 128 300 126C230 136 140 160 104 214Z', shade(c, 12)) +
    score(190, 168, -28) + score(300, 140, -24) + score(410, 160, -20) + flour,
    vb(30, 90, 540, 210)));
})();

/* glazed donut with sprinkles */
(function () {
  const cx = 220, dough = '#e0a256', icing = C.pink;
  const icingD = (dy) => {
    const out = [], inn = [];
    for (let i = 0; i < 44; i++) {
      const th = i / 44 * Math.PI * 2, deg = th * 180 / Math.PI;
      let drip = 0;
      [[30, 20], [62, 34], [96, 18], [128, 30], [156, 16]].forEach(q => { drip += q[1] * Math.exp(-Math.pow((deg - q[0]) / 9, 2)); });
      const k = 1 + 0.018 * Math.sin(th * 9);
      out.push([cx + 182 * k * Math.cos(th), 168 + dy + 104 * k * Math.sin(th) + drip]);
      inn.push([cx + 74 * (1 + 0.03 * Math.sin(th * 6)) * Math.cos(th), 164 + dy + 44 * (1 + 0.03 * Math.sin(th * 6)) * Math.sin(th)]);
    }
    return smooth(out, true) + smooth(inn.reverse(), true);
  };
  const R = rng(11), cols = ['#ffffff', '#ffd23f', '#3a86ff', '#2a9d8f', '#ff9f1c'];
  let sp = '';
  const placed = [];
  for (let i = 0, n = 0; i < 400 && n < 40; i++) {
    const x = cx + (R() * 2 - 1) * 170, y = 166 + (R() * 2 - 1) * 96, e1 = Math.pow((x - cx) / 160, 2) + Math.pow((y - 168) / 88, 2), e2 = Math.pow((x - cx) / 92, 2) + Math.pow((y - 164) / 56, 2);
    if (e1 > 1 || e2 < 1 || placed.some(q => Math.hypot(q[0] - x, q[1] - y) < 20)) continue;
    placed.push([x, y]);
    const a = R() * Math.PI, dx = Math.cos(a) * 6.5, dy = Math.sin(a) * 6.5; n++;
    sp += line(x - dx, y - dy, x + dx, y + dy, cols[n % cols.length], 5.2);
  }
  add('donut', 'Donut with pink icing and sprinkles', 'donut doughnut sprinkles icing glazed pink sweet dessert bakery snack treat', svg(0, 0,
    path(ellD(cx, 192, 204, 140) + ellD(cx, 166, 56, 32), shade(dough, -14), { 'fill-rule': 'evenodd' }) +
    path(ellD(cx - 4, 184, 198, 130) + ellD(cx, 166, 56, 32), dough, { 'fill-rule': 'evenodd' }) +
    path('M166.3 175A56 32 0 1 1 273.7 175A56 32 0 0 0 166.3 175Z', shade(dough, -20)) +
    path(icingD(6), shade(icing, -14), { 'fill-rule': 'evenodd' }) + path(icingD(0), icing, { 'fill-rule': 'evenodd' }) +
    stroke('M68 150C86 108 140 84 196 76', shade(icing, 14), 12, { opacity: 0.8 }) + stroke('M262 196C240 206 204 206 180 198', shade(icing, 12), 6, { opacity: 0.6 }) + sp,
    vb(10, 40, 420, 310)));
})();

/* cupcake: pleated liner, swirled frosting and a cherry */
(function () {
  const cx = 180, lin = C.teal, fr = C.pink;
  const T = [262, cx, 108, 14], B = [430, cx, 74, 10];
  let pleats = '';
  for (let i = 0; i < 14; i++) pleats += path(slab(T, B, i / 14, (i + 0.5) / 14), shade(lin, 6));
  add('cupcake', 'Cupcake with pink frosting', 'cupcake muffin frosting cherry pink dessert bakery birthday sweet treat cake', svg(0, 0,
    path(slab(T, B), lin) + pleats + path(slab(T, B, 0.62, 1), '#000000', { opacity: 0.08 }) + path(slab(T, B, 0.84, 1), '#000000', { opacity: 0.08 }) +
    ringE(T, shade(lin, -14)) + path('M74 262C76 232 284 232 286 262Z', '#e8b25e') +
    tier(64, 296, 222, 50, fr) + tier(88, 272, 178, 48, fr) + tier(116, 246, 136, 46, fr) +
    path('M138 142C140 104 170 80 182 52C190 82 222 104 222 142Z', shade(fr, -14)) + path('M134 140C136 102 166 80 180 50C186 80 216 102 216 140Z', fr) +
    path('M156 120C160 100 170 86 178 70', 'none', { stroke: shade(fr, 14), 'stroke-width': 8, 'stroke-linecap': 'round' }) +
    stroke('M196 54C198 34 208 18 224 8', '#6b3a22', 4) + circle(196, 62, 22, '#c8102e') + circle(193, 59, 19, C.red) + circle(186, 52, 6, '#ffb3b8'),
    vb(40, -20, 280, 470)));
})();

/* layered cake slice with a strawberry */
(function () {
  const T = [40, 190], B2 = [470, 150];
  const layers = [[0, 14, '#ffaebf'], [14, 60, '#f4c77d'], [60, 72, '#d7263d'], [72, 86, '#fff1de'], [86, 132, '#f4c77d'], [132, 142, '#e3aa5e']];
  let face = '';
  layers.forEach(q => { face += path(poly([[T[0], T[1] + q[0]], [B2[0], B2[1] + q[0]], [B2[0], B2[1] + q[1]], [T[0], T[1] + q[1]]]), q[2]); });
  const R = rng(5);
  let holes = '';
  [[14, 60], [86, 132]].forEach(b => { for (let i = 0; i < 12; i++) { const u = 0.06 + R() * 0.9, y = b[0] + 8 + R() * (b[1] - b[0] - 16); holes += ellipse(T[0] + (B2[0] - T[0]) * u, T[1] + (B2[1] - T[1]) * u + y, 3 + R() * 3, 2 + R() * 1.5, '#e2a95a'); } });
  let drips = '';
  [[0.12, 18], [0.3, 26], [0.5, 14], [0.68, 30], [0.86, 20]].forEach(q => { const x = T[0] + (B2[0] - T[0]) * q[0], y = T[1] + (B2[1] - T[1]) * q[0]; drips += path(rrect(x - 9, y + 4, 18, q[1], 9), '#ffaebf'); });
  add('cake-slice', 'Layered cake slice with strawberry', 'cake slice piece layer sponge jam cream strawberry dessert bakery birthday sweet', svg(0, 0,
    face + holes + drips +
    path('M40 190L330 92Q415 95 470 150Z', '#ffc4d0') + path('M92 176L322 100Q344 98 356 104L126 178Z', '#ffdde4') +
    puff(300, 120, 26, '#fffaf2', '#f0dcc6') + strawberry(340, 104, 84, 24),
    vb(20, 40, 470, 280)));
})();

/* whole cake on a stand: pink sponge, chocolate drip, cream rosettes and cherries */
(function () {
  const cx = 240, cake = '#ffb3c1', choc = '#5a3423', stand = '#f4ece2';
  const top = [140, cx, 172, 38], bot = [360, cx, 172, 38];
  const st = path(slab([452, cx, 90, 20], [468, cx, 96, 21]), shade(stand, -16)) + ellipse(cx, 452, 90, 20, shade(stand, -4)) +
    cyl([386, cx, 28, 6], [452, cx, 22, 5], stand, { sh: -8, dk: -16, hi: 4 }) +
    path(slab([366, cx, 214, 47], [380, cx, 212, 46.6]), shade(stand, -16)) + ellipse(cx, 366, 214, 47, stand) + ellipse(cx, 368, 196, 40, shade(stand, -5));
  const drips = [[0.08, 22], [0.19, 52], [0.3, 30], [0.41, 66], [0.53, 38], [0.64, 74], [0.76, 34], [0.86, 56], [0.95, 18]];
  const pts = [];
  for (let i = 0; i <= 72; i++) { const u = i / 72, p = ept(top, u); let d = 14; drips.forEach(q => { d += q[1] * Math.exp(-Math.pow((u - q[0]) / 0.026, 2)); }); pts.push([p[0], p[1] + d * Math.sin(Math.PI * Math.min(1, Math.max(0.12, u < 0.5 ? u * 6 : (1 - u) * 6)) / 2)]); }
  const rev = pts.slice().reverse();
  const chocD = 'M' + pt(cx - 172, 140) + 'A172 38 0 0 1 ' + pt(cx + 172, 140) + 'L' + P(rev[0]) + sm(rev) + 'Z';
  let piping = '';
  for (let i = 0; i < 15; i++) { const p = ept(bot, 0.04 + i * 0.92 / 14); piping += puff(p[0], p[1] - 4, 13, '#fff8ee', '#efd9c3'); }
  const ros = [];
  for (let i = 0; i < 8; i++) { const a = i * 45 + 22.5, x = cx + 134 * Math.cos(K.rad(a)), y = 136 + 26 * Math.sin(K.rad(a)); ros.push([y, rosette(x, y - 8, 19)]); }
  ros.sort((p, q) => p[0] - q[0]);
  const cherry = (x, y) => stroke('M' + pt(x, y - 14) + 'Q' + pt(x + 4, y - 34) + ' ' + pt(x + 16, y - 44), '#6b3a22', 3.5) + circle(x, y, 17, '#c8102e') + circle(x - 2, y - 2, 14.5, C.red) + circle(x - 7, y - 7, 4.5, '#ffb3b8');
  add('whole-cake', 'Whole cake on a stand', 'cake birthday chocolate drip cherry cream stand bakery dessert celebration party patisserie', svg(0, 0,
    st + cyl(top, bot, cake, { hi: 8 }) + piping +
    path(chocD, shade(choc, -4)) + ellipse(cx, 140, 168, 36, shade(choc, 6)) + stroke('M110 128C140 116 180 110 220 109', shade(choc, 22), 6, { opacity: 0.7 }) +
    ros.filter(r => r[0] < 136).map(r => r[1]).join('') + cherry(204, 122) + cherry(270, 118) + cherry(236, 138) + ros.filter(r => r[0] >= 136).map(r => r[1]).join(''),
    vb(10, 60, 460, 420)));
})();

/* a piped cream dollop with a curled tip */
function rosette(x, y, r) {
  const d = 'M' + pt(x - r, y) + 'C' + pt(x - r, y - r * 0.9) + ' ' + pt(x - r * 0.2, y - r * 1.05) + ' ' + pt(x + r * 0.15, y - r * 1.7) +
    'C' + pt(x + r * 0.25, y - r * 1.1) + ' ' + pt(x + r, y - r * 0.9) + ' ' + pt(x + r, y) + 'Q' + pt(x, y + r * 0.4) + ' ' + pt(x - r, y) + 'Z';
  return path(d, '#ecd6c0', { transform: 'translate(2 3)' }) + path(d, '#fff8ee') + stroke('M' + pt(x - r * 0.55, y - r * 0.2) + 'Q' + pt(x - r * 0.4, y - r * 0.8) + ' ' + pt(x + r * 0.05, y - r * 1.2), '#ffffff', r * 0.22) +
    stroke('M' + pt(x + r * 0.5, y - r * 0.05) + 'Q' + pt(x + r * 0.55, y - r * 0.55) + ' ' + pt(x + r * 0.2, y - r * 0.95), '#efdcc8', r * 0.16);
}

/* chocolate chip cookie with a bite out of it */
(function () {
  const cx = 200, cy = 200, Rr = 180, a0 = -66, a1 = -14, R = rng(3);
  const pts = [];
  for (let i = 0; i <= 40; i++) { const a = a1 + (a0 + 360 - a1) * i / 40, r = (i === 0 || i === 40) ? Rr : Rr + (R() - 0.5) * 8; pts.push(polar(cx, cy, r, a)); }
  const c1 = polar(cx, cy, Rr - 24, a0 + (a1 - a0) / 3), c2 = polar(cx, cy, Rr - 24, a0 + (a1 - a0) * 2 / 3);
  const d = 'M' + P(pts[0]) + sm(pts) + 'A34 34 0 0 0 ' + P(c1) + 'A34 34 0 0 0 ' + P(c2) + 'A34 34 0 0 0 ' + P(pts[0]) + 'Z';
  const c = '#d99b52';
  const chip = (x, y, r, seed) => { const q = rng(seed), p = []; for (let i = 0; i < 6; i++) p.push(polar(x, y, r * (0.75 + q() * 0.4), i * 60 + q() * 20)); return path(smooth(p, true), '#4a2a1a') + ellipse(x - r * 0.25, y - r * 0.3, r * 0.32, r * 0.2, '#7b4b31'); };
  let chips = '';
  [[120, 120, 20], [210, 96, 16], [96, 220, 18], [180, 190, 22], [270, 170, 17], [150, 290, 19], [250, 270, 21], [320, 250, 15], [60, 150, 12], [230, 340, 13], [300, 320, 12]].forEach((q, i) => { chips += chip(q[0], q[1], q[2], i + 5); });
  add('cookie', 'Chocolate chip cookie', 'cookie biscuit chocolate chip bakery snack sweet dessert cafe treat baked', svg(0, 0,
    path(d, shade(c, -14)) + path(d, c, { transform: 'translate(' + f(cx * 0.05 - 4) + ' ' + f(cy * 0.05 - 5) + ') scale(0.95)' }) +
    ellipse(160, 150, 110, 86, shade(c, 5), { opacity: 0.55 }) + ellipse(140, 128, 60, 42, shade(c, 8), { opacity: 0.5 }) +
    stroke('M100 260Q130 250 150 262', shade(c, -10), 3) + stroke('M250 120Q270 136 296 132', shade(c, -10), 3) + stroke('M170 230Q190 250 214 246', shade(c, -10), 3) +
    chips + circle(386, 60, 7, c) + circle(404, 96, 5, shade(c, -6)) + circle(372, 34, 4, c),
    vb(0, 0, 420, 400)));
})();

/* ice cream cone: waffle cone, strawberry and chocolate scoops, a cherry */
(function () {
  const cx = 160, cone = '#e3a65a', tri = [[94, 262], [226, 262], [160, 520]];
  let waffle = '';
  for (let k = -12; k <= 12; k++) {
    const s1 = clipLine([cx + k * 24, 262], [1, 1.25], tri); if (s1) waffle += 'M' + P(s1[0]) + 'L' + P(s1[1]);
    const s2 = clipLine([cx + k * 24, 262], [-1, 1.25], tri); if (s2) waffle += 'M' + P(s2[0]) + 'L' + P(s2[1]);
  }
  const scoop = (yb, w, h, c, drips) => {
    const l = cx - w / 2, r = cx + w / 2, n = drips.length, q = [];
    const sw = w / n;
    q.push([r, yb]);
    for (let i = 0; i < n; i++) { const xc = r - (i + 0.5) * sw, dd = drips[i]; q.push([xc + sw * 0.3, yb + dd * 0.7], [xc, yb + dd], [xc - sw * 0.3, yb + dd * 0.7]); if (i < n - 1) q.push([xc - sw * 0.5, yb + 5]); }
    q.push([l, yb]);
    const d = 'M' + pt(l, yb) + 'C' + pt(l - 6, yb - h * 1.3) + ' ' + pt(r + 6, yb - h * 1.3) + ' ' + pt(r, yb) + sm(q) + 'Z';
    return path(d, shade(c, -14), { transform: 'translate(3 6)' }) + path(d, c) + ellipse(cx - w * 0.2, yb - h * 0.62, w * 0.18, h * 0.16, shade(c, 14), { transform: rot(-24, cx - w * 0.2, yb - h * 0.62) });
  };
  add('ice-cream-cone', 'Ice cream cone, two scoops', 'ice cream cone scoop gelato strawberry chocolate dessert summer sweet cherry waffle', svg(0, 0,
    path(poly(tri), cone) + path(poly([[176, 262], [226, 262], [160, 520]]), shade(cone, -8)) +
    path(waffle, 'none', { stroke: shade(cone, -20), 'stroke-width': 4, 'stroke-linecap': 'round' }) +
    path(rrect(86, 246, 148, 30, 15), shade(cone, -6)) + path(rrect(86, 246, 148, 14, [15, 15, 0, 0]), shade(cone, 6)) +
    scoop(184, 150, 96, '#6b3d26', [16, 26, 12, 22, 14]) +
    scoop(262, 176, 104, C.pink, [18, 30, 14, 34, 12, 24]) +
    stroke('M166 56C168 36 178 22 194 12', '#6b3a22', 4) + circle(164, 70, 19, '#c8102e') + circle(161, 67, 16, C.red) + circle(155, 61, 5, '#ffb3b8'),
    vb(40, -10, 240, 540)));
})();

/* ================= batch 3: meals ================= */

/* burger: sesame bun, lettuce, tomato, cheese, patty */
(function () {
  const bun = C.bun;
  const top = 'M50 236C50 120 140 72 250 72C360 72 450 120 450 236Q450 252 434 252L66 252Q50 252 50 236Z';
  let seeds = '';
  [[150, 116, -30], [204, 94, 10], [262, 88, -12], [320, 100, 24], [374, 128, -20], [118, 158, 20], [178, 138, -8], [238, 126, 30], [298, 134, -24], [354, 160, 12], [408, 182, -10], [90, 200, -26], [214, 168, 4], [276, 170, -18]].forEach(q => { seeds += ellipse(q[0], q[1], 7.5, 3.6, '#fff3d6', { transform: rot(q[2], q[0], q[1]) }); });
  let lt = 'M40 240L460 240L466 262', lx = 466;
  [[34, 26], [28, 20], [40, 30], [30, 22], [36, 28], [26, 18], [38, 30], [32, 22], [36, 28], [28, 20], [40, 30], [32, 24], [30, 22]].forEach(q => { const x1 = Math.max(34, lx - q[0]); lt += 'C' + pt(lx - 2, 262 + q[1] * 1.3) + ' ' + pt(x1 + 2, 262 + q[1] * 1.3) + ' ' + pt(x1, 262); lx = x1; });
  lt += 'Z';
  const cheese = K.roundPoly([[56, 294], [444, 294], [446, 314], [412, 314], [396, 342], [380, 314], [302, 314], [286, 334], [270, 314], [182, 314], [162, 348], [142, 314], [92, 314], [54, 316]], 0.22);
  const bottom = 'M70 352L430 352Q448 352 448 370L448 386Q448 414 420 414L80 414Q52 414 52 386L52 370Q52 352 70 352Z';
  let patty = '';
  const R = rng(9); for (let i = 0; i < 26; i++) patty += circle(70 + R() * 360, 322 + R() * 30, 2 + R() * 2.5, i % 2 ? '#4a2615' : '#8c5636');
  add('burger', 'Cheeseburger', 'burger cheeseburger hamburger fast food sesame bun lettuce tomato cheese patty meal restaurant', svg(0, 0,
    path(bottom, shade(bun, -14)) + path('M70 352L430 352Q448 352 448 370L448 380Q448 398 424 398L76 398Q52 398 52 380L52 370Q52 352 70 352Z', bun) +
    path(rrect(52, 306, 396, 56, 28), '#5e331f') + path(rrect(60, 308, 380, 22, 11), '#7a4529') + patty +
    path(cheese, '#e8a317', { transform: 'translate(2 4)' }) + path(cheese, '#ffc533') +
    path(rrect(62, 268, 376, 32, 16), '#c8303a') + path(rrect(70, 272, 360, 14, 7), '#ef5a5f') +
    path(lt, '#4f9a2f', { transform: 'translate(0 4)' }) + path(lt, '#7cc242') +
    path(top, shade(bun, -12)) + path(top, bun, { transform: 'translate(4.5 -2.2) scale(0.985 0.98)' }) +
    path('M78 196C82 130 150 92 230 86C170 106 112 140 100 200Z', shade(bun, 12)) + seeds,
    vb(30, 60, 440, 345)));
})();

/* pizza slice with pepperoni and a cheese drip */
(function () {
  const A = [58, 126], B = [442, 126], T = [250, 512];
  const body = 'M58 126Q250 78 442 126L258 504Q250 520 242 504Z';
  const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const nL = [0.895, -0.445], nR = [-0.895, -0.445];
  const edge = (P0, n, ts, drips) => {
    const out = [];
    ts.forEach(t => { const p = lerp(P0, T, t), dr = drips[t]; if (dr) { out.push([p[0] + n[0] * 4, p[1] + n[1] * 4 - 8]); out.push([p[0] - n[0] * 6, p[1] + dr]); out.push([p[0] + n[0] * 4, p[1] + n[1] * 4 + 14]); } else out.push([p[0] + n[0] * 12, p[1] + n[1] * 12]); });
    return out;
  };
  const left = edge(A, nL, [0.06, 0.2, 0.34, 0.5, 0.64, 0.8], { 0.34: 30, 0.64: 22 });
  const right = edge(B, nR, [0.06, 0.2, 0.36, 0.5, 0.66, 0.8], { 0.5: 34 }).reverse();
  const ch = [[70, 118]].concat(left, [[240, 486], [242, 524], [250, 540], [258, 524], [260, 486]], right, [[430, 118], [250, 96]]);
  const pep = (x, y, r) => circle(x, y, r, '#9e2a20') + circle(x - 2, y - 2, r - 3, '#c8342a') + circle(x - r * 0.3, y - r * 0.35, r * 0.22, '#e2584a') +
    circle(x + r * 0.3, y + r * 0.1, r * 0.12, '#8a221a') + circle(x - r * 0.1, y + r * 0.4, r * 0.1, '#8a221a');
  add('pizza-slice', 'Pizza slice with pepperoni', 'pizza slice pepperoni cheese italian fast food restaurant takeaway party meal', svg(0, 0,
    path(body, '#f0c27a') + path('M70 128Q250 86 430 128L254 486Q250 494 246 486Z', '#d9442b') +
    path(smooth(ch, true), '#f2b630', { transform: 'translate(2 4)' }) + path(smooth(ch, true), '#ffd04d') +
    ellipse(190, 200, 40, 16, '#ffe07a', { transform: rot(-20, 190, 200), opacity: 0.8 }) +
    pep(170, 184, 30) + pep(320, 178, 28) + pep(246, 268, 30) + pep(206, 360, 24) + pep(298, 346, 22) + pep(250, 440, 18) +
    leaf(120, 232, 148, 270, 9, '#3f8f3a') + leaf(352, 250, 378, 226, 8, '#3f8f3a') + leaf(236, 330, 262, 316, 8, '#3f8f3a') +
    path('M50 136Q36 118 46 102Q250 34 454 102Q464 118 450 136Q250 84 50 136Z', '#c9782f') +
    path('M50 128Q40 114 48 102Q250 40 452 102Q460 114 450 128Q250 78 50 128Z', '#e39b4a') +
    stroke('M70 104Q250 52 430 104', '#f4bd6c', 8, { opacity: 0.9 }) +
    circle(130, 96, 4, '#b8692a') + circle(310, 78, 3.5, '#b8692a') + circle(390, 92, 4, '#b8692a') + circle(220, 80, 3, '#b8692a'),
    vb(20, 40, 460, 520)));
})();

/* whole pizza from above, cut into six */
(function () {
  const cx = 260, cy = 260, R = rng(4);
  let top = '';
  const pep = (x, y, r) => circle(x, y, r, '#9e2a20') + circle(x - 1.5, y - 1.5, r - 2.5, '#c8342a') + circle(x - r * 0.3, y - r * 0.35, r * 0.22, '#e2584a') + circle(x + r * 0.3, y + r * 0.15, r * 0.12, '#8a221a');
  [[180, 150], [300, 130], [380, 220], [150, 260], [260, 230], [340, 320], [200, 360], [290, 400], [110, 340], [400, 380], [230, 100]].forEach(q => { top += pep(q[0], q[1], 24); });
  [[230, 300], [320, 200], [160, 200], [360, 280], [260, 360], [190, 420], [350, 410], [110, 220], [270, 170]].forEach(q => { top += circle(q[0], q[1], 10, '#2b2b2b') + circle(q[0], q[1], 4.5, '#ffd04d') + circle(q[0] - 3, q[1] - 3, 2.4, '#5a5a5a'); });
  [[205, 240, 30], [330, 150, -40], [140, 300, 70], [300, 290, 10], [240, 420, -20]].forEach(q => { const p = polar(q[0], q[1], 22, q[2]); top += leaf(q[0], q[1], p[0], p[1], 8, '#3f8f3a'); });
  let cuts = '';
  for (let i = 0; i < 6; i++) { const p = polar(cx, cy, 214, i * 60 - 90); cuts += 'M' + pt(cx, cy) + 'L' + P(p); }
  let spots = '';
  for (let i = 0; i < 18; i++) { const p = polar(cx, cy, 226 + R() * 8, R() * 360); spots += circle(p[0], p[1], 2.5 + R() * 2.5, '#b8692a'); }
  add('pizza-whole', 'Whole pizza from above', 'pizza whole round pepperoni olives cheese italian top view restaurant party sliced', svg(0, 0,
    circle(cx, cy, 244, '#c9782f') + circle(cx - 3, cy - 4, 236, '#e39b4a') + K.stroke(K.circ(cx, cy, 222), '#f4bd6c', 6, { opacity: 0.7 }) + spots +
    circle(cx, cy, 208, '#d9442b') + path(K.wavyCircle(cx, cy, 196, 14, 5), '#ffd04d') +
    path(cuts, 'none', { stroke: '#e3a53a', 'stroke-width': 4, 'stroke-linecap': 'round' }) + top,
    vb(0, 0, 520, 520)));
})();

/* french fries in a red carton */
(function () {
  const red = C.red, R = rng(13);
  let fries = '';
  const fry = (x, y, h, a) => g(path(rrect(-13, 0, 26, h, 4), '#f2b42b') + path(rrect(-13, 0, 15, h, [4, 0, 0, 4]), '#ffd24a') + path(rrect(-13, 0, 6, h, [4, 0, 0, 4]), '#ffe07f') + path(rrect(-13, 0, 26, 10, [4, 4, 0, 0]), '#e39b20'), { transform: tr(x, y) + ' ' + rot(a) });
  [[132, 118, -9], [168, 84, -5], [204, 104, -2], [240, 70, 2], [276, 96, 5], [310, 80, 9], [150, 150, -6], [190, 132, -3], [226, 120, 1], [262, 136, 4], [296, 140, 7], [332, 132, 11]].forEach(q => { fries += fry(q[0], q[1], 220, q[2]); });
  add('fries', 'French fries in a carton', 'fries french fries chips potato fast food snack carton takeaway meal side', svg(0, 0,
    path(poly([[92, 196], [348, 196], [318, 470], [122, 470]]), shade(red, -18)) + fries +
    path('M82 210Q220 300 358 210L324 476Q220 490 116 476Z', red) + path('M262 268Q320 246 358 210L324 476Q300 480 280 482Z', shade(red, -8)) +
    path('M330 236Q346 226 358 210L324 476Q314 478 304 479Z', shade(red, -14)) + path('M96 222Q104 230 112 236L140 470Q130 470 122 468Z', shade(red, 10)) +
    stroke('M86 214Q220 302 354 214', shade(red, 14), 4, { opacity: 0.8 }),
    vb(60, 40, 320, 460)));
})();

/* taco: folded shell with lettuce, meat, tomato and cheese */
(function () {
  const cx = 250, cy = 330, shell = '#f2c14e';
  let lettuce = '', meat = '', tom = '', chz = '';
  const lp = [];
  for (let i = 0; i <= 30; i++) { const a = 180 + i * 6, r = 214 + (i % 2 ? 18 : 2); lp.push(polar(cx + 8, cy - 4, r, a)); }
  lettuce = path('M' + pt(cx - 200, cy) + 'L' + P(lp[0]) + sm(lp) + 'L' + pt(cx + 216, cy) + 'Z', '#7cc242');
  for (let a = 196; a <= 344; a += 15) { const p = polar(cx + 8, cy - 4, 212, a); meat += circle(p[0], p[1], 15, '#7a3f22') + circle(p[0] - 4, p[1] - 4, 7, '#9a5530'); }
  for (let a = 204; a <= 336; a += 24) { const p = polar(cx + 8, cy - 4, 222, a + 6); tom += g(path(rrect(-11, -11, 22, 22, 5), '#e63946') + path(rrect(-8, -8, 10, 8, 3), '#ff7a7f'), { transform: tr(p[0], p[1]) + ' ' + rot(a) }); }
  const Rc = rng(23);
  for (let a = 196; a <= 346; a += 13) { const p = polar(cx + 8, cy - 4, 214 + Rc() * 16, a), an = Rc() * Math.PI, dx = Math.cos(an) * 8, dy = Math.sin(an) * 8; chz += line(p[0] - dx, p[1] - dy, p[0] + dx, p[1] + dy, '#ffd23f', 5); }
  let spots = '';
  const R = rng(17); for (let i = 0; i < 22; i++) { const p = polar(cx, cy, 30 + R() * 150, 186 + R() * 168); spots += ellipse(p[0], p[1], 4 + R() * 4, 3 + R() * 2, '#d99a2b', { opacity: 0.8 }); }
  add('taco', 'Taco', 'taco mexican tortilla shell lettuce tomato cheese meat street food fast food', svg(0, 0,
    path('M' + pt(cx - 188, cy - 6) + 'A206 206 0 0 1 ' + pt(cx + 224, cy - 6) + 'Z', shade(shell, -14)) +
    lettuce + path('M' + pt(cx - 200, cy) + 'L' + P(lp[0]) + sm(lp) + 'L' + pt(cx + 216, cy) + 'Z', '#4f9a2f', { opacity: 0.35, transform: 'translate(3 5)' }) + meat + chz + tom +
    path('M' + pt(cx - 200, cy) + 'A200 200 0 0 1 ' + pt(cx + 200, cy) + 'Z', shade(shell, -10)) +
    path('M' + pt(cx - 192, cy - 6) + 'A194 194 0 0 1 ' + pt(cx + 194, cy - 6) + 'L' + pt(cx + 194, cy - 2) + 'L' + pt(cx - 192, cy - 2) + 'Z', shell) + spots +
    path('M' + pt(cx - 170, cy - 30) + 'A170 170 0 0 1 ' + pt(cx - 60, cy - 160), 'none', { stroke: shade(shell, 14), 'stroke-width': 10, 'stroke-linecap': 'round', opacity: 0.8 }),
    vb(20, 70, 470, 270)));
})();

/* noodle bowl with chopsticks, egg and spring onion */
(function () {
  const bw = '#c8452c', cb = bowl(250, 230, 210, 420, 120, 0.55);
  let nd = '';
  for (let i = 0; i < 6; i++) nd += stroke(K.wave(96 + i * 6, 404 - i * 8, 214 + i * 8, 5, 34 + i * 3), i % 2 ? '#f0cf82' : '#f8e0a2', 7);
  let onion = '';
  [[150, 218], [176, 232], [330, 236], [352, 220], [300, 248], [196, 250]].forEach(q => { onion += circle(q[0], q[1], 7, '#5aa83c') + circle(q[0], q[1], 3, '#c6e8a8'); });
  add('noodle-bowl', 'Noodle bowl with chopsticks', 'noodles ramen bowl chopsticks soup egg asian chinese japanese food restaurant', svg(0, 0,
    stroke('M300 222L470 40', '#8a5a36', 12) + stroke('M330 230L496 66', '#a8703f', 12) +
    stroke('M330 120C326 150 338 170 330 214', '#f0cf82', 7) + stroke('M346 104C344 140 356 170 352 216', '#f8e0a2', 7) + stroke('M362 96C364 130 368 170 370 212', '#f0cf82', 7) +
    path(bowlD(cb), bw) + path(bowlBand(cb, 0.5, 1), shade(bw, -9)) + path(bowlBand(cb, 0.8, 1), shade(bw, -17)) + path(bowlBand(cb, -0.86, -0.7), shade(bw, 12)) +
    path(bowlD(bowl(250, 230, 210, 420, 120, 0.55)), 'none') +
    stroke('M70 300C110 330 170 346 250 348C330 346 390 330 430 300', '#ffffff', 5, { opacity: 0.85, 'stroke-dasharray': '1 16' }) +
    path(slab([420, 250, 70, 12], [438, 250, 74, 13]), shade(bw, -20)) +
    ellipse(250, 230, 210, 50, shade(bw, 10)) + ellipse(250, 232, 194, 42, '#e3a148') + ellipse(250, 236, 180, 34, '#eab25a') + nd +
    path(rrect(150, 150, 70, 90, 6), '#24332b', { transform: rot(-14, 185, 195) }) + path(rrect(156, 154, 20, 80, 4), '#355045', { transform: rot(-14, 185, 195) }) +
    ellipse(280, 222, 44, 28, '#ffffff') + ellipse(280, 224, 22, 15, '#f7a823') + ellipse(274, 219, 7, 4, '#ffd58a') +
    ellipse(210, 240, 36, 16, '#f2a7a0') + ellipse(210, 240, 26, 10, '#fbd3cd') + onion +
    stroke('M302 224L472 42', '#8a5a36', 12) + stroke('M332 232L498 68', '#a8703f', 12),
    vb(20, 20, 500, 440)));
})();

/* ================= batch 4: Indian food ================= */

/* small round bowl (katori) seen from the front, filled; returns the drawing */
function katori(cx, y0, rx, c, fill) {
  const b = bowl(cx, y0, rx, y0 + rx * 0.62, rx * 0.4, 0.55), st = '#c9cfd6';
  return path(bowlD(b), st) + path(bowlBand(b, 0.5, 1), shade(st, -8)) + path(bowlBand(b, 0.8, 1), shade(st, -16)) + path(bowlBand(b, -0.86, -0.7), '#eef1f4') +
    ellipse(cx, y0, rx, rx * 0.24, '#dfe3e8') + ellipse(cx, y0 + 1, rx - 6, rx * 0.24 - 4, c) + (fill || '');
}

/* samosas: two golden pastries with green chutney */
(function () {
  const sam = (cx, by, w, h) => {
    const A = [cx + w * 0.03, by - h], BL = [cx - w / 2, by - h * 0.13], BR = [cx + w / 2, by - h * 0.17], F = [cx - w * 0.05, by];
    const out = 'M' + P(A) + 'C' + pt(A[0] - w * 0.14, A[1] + h * 0.22) + ' ' + pt(BL[0] - w * 0.04, BL[1] - h * 0.36) + ' ' + P(BL) +
      'C' + pt(BL[0] + w * 0.02, BL[1] + h * 0.1) + ' ' + pt(F[0] - w * 0.26, F[1] + h * 0.02) + ' ' + P(F) +
      'C' + pt(F[0] + w * 0.26, F[1] - h * 0.01) + ' ' + pt(BR[0] - w * 0.01, BR[1] + h * 0.1) + ' ' + P(BR) +
      'C' + pt(BR[0] + w * 0.04, BR[1] - h * 0.36) + ' ' + pt(A[0] + w * 0.16, A[1] + h * 0.22) + ' ' + P(A) + 'Z';
    const lf = 'M' + P(A) + 'C' + pt(A[0] - w * 0.14, A[1] + h * 0.22) + ' ' + pt(BL[0] - w * 0.04, BL[1] - h * 0.36) + ' ' + P(BL) +
      'C' + pt(BL[0] + w * 0.02, BL[1] + h * 0.1) + ' ' + pt(F[0] - w * 0.26, F[1] + h * 0.02) + ' ' + P(F) +
      'C' + pt(F[0] + w * 0.05, F[1] - h * 0.4) + ' ' + pt(A[0] + w * 0.02, A[1] + h * 0.42) + ' ' + P(A) + 'Z';
    const R = rng(Math.round(cx));
    let bl = '';
    for (let i = 0; i < 10; i++) { const u = 0.15 + R() * 0.7, v = R() * (1 - u) * 0.8; const x = A[0] * (1 - u - v) + BL[0] * u + F[0] * v, y = A[1] * (1 - u - v) + BL[1] * u + F[1] * v; bl += ellipse(x + w * 0.04, y, 3 + R() * 4, 2.5 + R() * 2, '#f7cc7c', { opacity: 0.9 }); }
    for (let i = 0; i < 8; i++) { const u = 0.15 + R() * 0.7, v = R() * (1 - u) * 0.8; const x = A[0] * (1 - u - v) + BR[0] * u + F[0] * v, y = A[1] * (1 - u - v) + BR[1] * u + F[1] * v; bl += ellipse(x - w * 0.04, y, 3 + R() * 3, 2.5 + R() * 2, '#b8702a', { opacity: 0.7 }); }
    return path(out, '#b8702a', { transform: 'translate(3 5)' }) + path(out, '#d38c36') + path(lf, '#eaa94c') + bl +
      stroke('M' + pt(A[0] - w * 0.01, A[1] + h * 0.12) + 'C' + pt(A[0] + w * 0.01, A[1] + h * 0.45) + ' ' + pt(F[0] + w * 0.04, F[1] - h * 0.38) + ' ' + pt(F[0] + w * 0.01, F[1] - h * 0.1), '#f8d08a', 5, { opacity: 0.85 }) +
      stroke('M' + pt(A[0] - w * 0.08, A[1] + h * 0.14) + 'C' + pt(A[0] - w * 0.18, A[1] + h * 0.3) + ' ' + pt(BL[0] + w * 0.04, BL[1] - h * 0.4) + ' ' + pt(BL[0] + w * 0.06, BL[1] - h * 0.12), '#f8d08a', 6, { opacity: 0.6 });
  };
  add('samosa', 'Samosas with green chutney', 'samosa samosas indian snack fried pastry chutney street food chaat tea time', svg(0, 0,
    sam(390, 280, 230, 230) + sam(230, 330, 280, 280) +
    katori(470, 300, 70, '#5aa83c', circle(452, 298, 4, '#8fd06a') + circle(480, 304, 3, '#3f8a2a') + circle(496, 296, 3, '#8fd06a')),
    vb(70, 30, 480, 320)));
})();

/* thali from above: rice, roti, dal, curry, raita, sabzi */
(function () {
  const cx = 270, cy = 270, R = rng(41);
  const kat = (x, y, c, extra) => circle(x + 4, y + 6, 66, '#000000', { opacity: 0.08 }) + circle(x, y, 66, '#c4cad2') + circle(x, y, 60, '#e9ecef') + circle(x, y, 52, c) + (extra || '');
  const specks = (x, y, n, cols, rr) => { let s = ''; for (let i = 0; i < n; i++) { const p = polar(x, y, R() * 40, R() * 360); s += circle(p[0], p[1], rr || 3, cols[i % cols.length]); } return s; };
  let paneer = ''; for (let i = 0; i < 5; i++) { const p = polar(370, 120, 16 + R() * 22, i * 72 + 20); paneer += path(rrect(-8, -8, 16, 16, 3), '#fff3dc', { transform: tr(p[0], p[1]) + ' ' + rot(R() * 90) }); }
  let rice = ''; const rp = [];
  for (let i = 0; i < 14; i++) rp.push(polar(170, 370, 66 + (i % 2 ? 8 : 0) + R() * 4, i * 360 / 14));
  for (let i = 0; i < 34; i++) { const p = polar(170, 370, R() * 62, R() * 360); rice += ellipse(p[0], p[1], 5, 2.2, '#efe6d2', { transform: rot(R() * 180, p[0], p[1]) }); }
  let roti = ''; for (let i = 0; i < 16; i++) { const p = polar(370, 380, R() * 62, R() * 360); roti += ellipse(p[0], p[1], 3 + R() * 5, 2 + R() * 3, '#a86424', { opacity: 0.8 }); }
  add('thali', 'Indian thali from above', 'thali indian meal plate dal rice roti curry paneer raita lunch veg restaurant top view', svg(0, 0,
    circle(cx, cy, 262, '#b7bec7') + circle(cx, cy, 254, '#d9dde2') + circle(cx, cy, 226, '#c9ced5') + circle(cx, cy, 222, '#e3e6ea') +
    stroke('M60 200A220 220 0 0 1 200 60', '#ffffff', 6, { opacity: 0.8 }) +
    kat(170, 122, '#f2b632', specks(170, 122, 8, ['#c0392b', '#5aa83c', '#7a3e12'])) +
    kat(372, 122, '#e0682a', paneer + specks(372, 122, 5, ['#5aa83c'])) +
    kat(440, 268, '#f7f1e1', specks(440, 268, 9, ['#5aa83c', '#9fd16f'], 2.6)) +
    path(smooth(rp, true), '#e9dfc9', { transform: 'translate(3 5)' }) + path(smooth(rp, true), '#fbf8ef') + rice + leaf(180, 330, 200, 312, 7, '#4e9a3a') +
    circle(374, 388, 76, '#c98a3a') + circle(370, 380, 76, '#e9b061') + circle(366, 374, 62, '#efbd70', { opacity: 0.6 }) + roti +
    kat(274, 258, '#d98a2b', circle(256, 248, 20, '#5a2412') + circle(252, 244, 17, '#7a3318') + circle(246, 238, 5, '#c0703a') + circle(292, 268, 20, '#5a2412') + circle(288, 264, 17, '#7a3318') + circle(282, 258, 5, '#c0703a')) +
    circle(98, 270, 30, '#ffffff') + circle(98, 270, 30, 'none', { stroke: '#c98fb5', 'stroke-width': 6 }) + circle(98, 270, 16, 'none', { stroke: '#c98fb5', 'stroke-width': 4 }) +
    path('M80 312A26 26 0 0 0 128 312Z', '#ffd23f') + path('M86 312A20 20 0 0 0 122 312Z', '#fff3a6'),
    vb(0, 0, 540, 540)));
})();

/* biryani in a copper handi */
(function () {
  const cu = '#c46a32', cx = 260, t = 0.14, R = rng(51);
  const prof = [[244, 150], [266, 160], [310, 196], [360, 206], [410, 184], [442, 140], [452, 112]];
  let grains = '';
  const gc = ['#fff8e6', '#f6e1b0', '#f29e1f', '#fff8e6', '#ffd27a'];
  for (let i = 0; i < 70; i++) { const x = 130 + R() * 260, top = 236 - 96 * Math.sqrt(Math.max(0, 1 - Math.pow((x - cx) / 136, 2))), y = top + 8 + R() * (244 - top); grains += ellipse(x, y, 7, 2.6, gc[i % gc.length], { transform: rot(R() * 180 - 90, x, y) }); }
  const mint = leaf(214, 160, 240, 142, 9, '#3f8f3a') + leaf(290, 150, 316, 162, 9, '#4e9a3a') + leaf(252, 172, 262, 146, 8, '#3f8f3a');
  let onion = ''; for (let i = 0; i < 8; i++) { const x = 170 + R() * 180, y = 190 + R() * 34; onion += stroke('M' + pt(x, y) + 'q8 -6 16 0', '#8a4a1c', 3.5); }
  add('biryani-handi', 'Biryani in a copper handi', 'biryani handi pot rice indian dum biryani hyderabadi saffron restaurant copper', svg(0, 0,
    stroke('M74 292C34 292 34 356 76 356', shade(cu, -16), 16) + stroke('M446 292C486 292 486 356 444 356', shade(cu, -16), 16) + stroke('M70 298C46 300 46 348 74 350', shade(cu, 6), 4) +
    revShaded(cx, prof, t, cu, { hi: 16 }) +
    path(revBand(cx, [[330, 204], [338, 205]], t, -1, 1), shade(cu, -12)) + path(revBand(cx, [[346, 205], [352, 205]], t, -1, 1), shade(cu, -12)) +
    path('M' + pt(118, 248) + 'C' + pt(122, 116) + ' ' + pt(398, 116) + ' ' + pt(402, 248) + 'Z', '#f6e7c4') +
    path('M150 200C170 150 230 136 270 140C220 152 180 180 166 214Z', '#f29e1f', { opacity: 0.55 }) + path('M300 150C340 160 370 190 378 220C350 200 320 180 300 170Z', '#f29e1f', { opacity: 0.5 }) +
    grains + onion + mint +
    path(slab([232, cx, 156, 21.8], [250, cx, 156, 21.8]), shade(cu, -4)) + path(slab([232, cx, 156, 21.8], [250, cx, 156, 21.8], 0.62, 1), shade(cu, -12)) +
    path(slab([232, cx, 156, 21.8], [250, cx, 156, 21.8], 0.1, 0.2), shade(cu, 14)),
    vb(30, 90, 460, 390)));
})();

/* masala dosa on a plate with chutneys and sambar */
(function () {
  const d = '#e6a23c', R = rng(61);
  let tex = '';
  for (let i = 0; i < 16; i++) { const x = 140 + i * 24 + R() * 8; tex += stroke('M' + pt(x, 172 + R() * 8) + 'q' + f(4 + R() * 6) + ' ' + f(40 + R() * 20) + ' 0 ' + f(70 + R() * 10), '#c98024', 2.5, { opacity: 0.6 }); }
  for (let i = 0; i < 18; i++) tex += ellipse(140 + R() * 380, 180 + R() * 60, 4 + R() * 5, 2 + R() * 2, '#b86f1f', { opacity: 0.6 });
  add('dosa', 'Dosa with chutneys and sambar', 'dosa masala dosa south indian breakfast chutney sambar plate crispy restaurant tiffin', svg(0, 0,
    ellipse(310, 268, 292, 112, '#d8dde3') + ellipse(310, 262, 292, 108, '#f6f7f9') + ellipse(310, 262, 250, 88, '#eceff2') +
    path(rrect(84, 166, 456, 96, 48), shade(d, -14)) + path(rrect(84, 162, 452, 90, 45), d) + path(rrect(120, 170, 380, 18, 9), shade(d, 14), { opacity: 0.8 }) + tex +
    ellipse(108, 208, 30, 46, shade(d, -22)) + ellipse(110, 208, 24, 40, '#f5cf7a') + stroke('M110 208m-2 -26a14 26 0 1 1 -1 52a10 18 0 1 1 1 -36', '#d08f2e', 4) +
    katori(190, 300, 58, '#f6f1df', circle(176, 298, 3, '#5aa83c') + circle(204, 302, 3, '#5aa83c')) +
    katori(320, 316, 58, '#e8641f', circle(306, 314, 4, '#ff9a5a')) +
    katori(450, 300, 58, '#e09a2a', path(rrect(-7, -5, 14, 10, 3), '#e63946', { transform: tr(436, 300) + ' ' + rot(20) }) + circle(460, 302, 5, '#f6e7b0') + circle(450, 294, 3.5, '#5aa83c')),
    vb(10, 140, 600, 260)));
})();

/* jalebi: three glossy orange spirals */
(function () {
  const jal = (x, y, s, a, seed) => {
    const R = rng(seed), pts = [];
    for (let i = 0; i <= 34; i++) { const th = i / 34 * Math.PI * 4.6, r = (8 + 15 * th / Math.PI) * s * (1 + (R() - 0.5) * 0.08); pts.push([x + r * Math.cos(th + a), y + r * Math.sin(th + a) * 0.82]); }
    const d = smooth(pts, false), w = 24 * s;
    return stroke(d, '#b8560c', w + 6, { transform: 'translate(2 4)' }) + stroke(d, '#f0861a', w) + stroke(d, '#ffb64a', w * 0.3, { transform: 'translate(-2 -3)', opacity: 0.8 });
  };
  add('jalebi', 'Jalebi', 'jalebi indian sweet mithai dessert syrup orange festival diwali sweet shop', svg(0, 0,
    jal(170, 150, 0.9, 0.5, 3) + jal(330, 160, 0.85, 2.4, 5) + jal(250, 250, 1, 1.2, 9),
    vb(40, 30, 420, 360)));
})();

/* ================= batch 5: fruit and vegetables ================= */

/* mango with a leaf */
(function () {
  const sc = (k) => 'translate(' + f(100 * (1 - k) - 6) + ' ' + f(344 * (1 - k) - 6) + ') scale(' + k + ')';
  const m = smooth([[196, 70], [272, 84], [326, 146], [338, 236], [304, 318], [236, 368], [168, 372], [118, 330], [100, 256], [112, 168], [140, 104]], true);
  add('mango', 'Mango with leaf', 'mango fruit summer tropical alphonso yellow orange fresh juice lassi india', svg(0, 0,
    path(m, '#d9661a') + path(m, '#f0602a', { transform: 'translate(-6 -6)' }) + path(m, '#fa8a2a', { transform: sc(0.93) }) + path(m, '#ffb02e', { transform: sc(0.85) }) +
    ellipse(150, 210, 22, 62, '#ffd27a', { transform: rot(12, 150, 210), opacity: 0.9 }) + ellipse(146, 172, 8, 16, '#fff0c4', { transform: rot(12, 146, 172) }) +
    stroke('M196 78C194 58 198 44 206 32', '#6b4226', 7) + leaf(204, 44, 330, 24, 26, '#3f8f3a'),
    vb(80, 10, 280, 380)));
})();

/* banana bunch: three bananas from one stem */
(function () {
  const ban = (a, dx, dy, s) => {
    const pts = [[0, 0], [44, 22], [116, 44], [196, 42], [262, 16], [304, -26]], ws = [16, 40, 54, 52, 38, 12];
    const lo = pts.map(p => [p[0] + 2, p[1] + 5]);
    return g(path(taper(lo, ws), '#d9a514') + path(taper(pts, ws), '#ffd23f') + path(taper(pts.slice(1, 5).map(p => [p[0], p[1] - 9]), [10, 16, 14, 8]), '#fff09a', { opacity: 0.9 }) +
      ellipse(304, -26, 8, 6, '#5a3b1e', { transform: rot(-40, 304, -26) }) + path(rrect(-14, -9, 26, 18, 6), '#8a6a2a'), { transform: tr(110 + dx, 120 + dy) + ' ' + rot(a) + ' scale(' + s + ')' });
  };
  add('banana-bunch', 'Banana bunch', 'banana bananas bunch fruit yellow fresh healthy breakfast tropical smoothie', svg(0, 0,
    ban(-34, 0, -6, 0.96) + ban(-6, 2, 4, 1) + ban(22, 0, 10, 0.98) + path(rrect(68, 92, 58, 34, 10), '#6b5220', { transform: rot(-30, 97, 109) }) + path(rrect(72, 94, 30, 14, 6), '#8a6a2a', { transform: rot(-30, 97, 109) }),
    vb(50, 0, 400, 400)));
})();

/* strawberry, large */
add('strawberry', 'Strawberry', 'strawberry berry fruit red fresh summer dessert sweet smoothie healthy', svg(0, 0, strawberry(200, 220, 360, 0), vb(20, 20, 360, 400)));

/* watermelon slice with seeds */
(function () {
  const t = [220, 40], sec = (r, a0, a1) => 'M' + P(t) + 'L' + P(polar(t[0], t[1], r, a0)) + 'A' + f(r) + ' ' + f(r) + ' 0 0 1 ' + P(polar(t[0], t[1], r, a1)) + 'Z';
  let seeds = '';
  [[150, 84], [200, 96], [130, 106], [240, 100], [180, 74], [220, 82], [160, 118], [210, 112], [118, 92], [254, 86], [190, 128], [140, 70]].forEach(q => { const p = polar(t[0], t[1], q[0], q[1]); seeds += ellipse(p[0], p[1], 5, 9, '#2b1d14', { transform: rot(q[1] - 90, p[0], p[1]) }) + ellipse(p[0] - 1.5, p[1] - 2.5, 1.6, 2.8, '#6b5444', { transform: rot(q[1] - 90, p[0], p[1]) }); });
  add('watermelon-slice', 'Watermelon slice', 'watermelon slice fruit summer red green fresh juicy seeds healthy picnic', svg(0, 0,
    path(sec(300, 52, 128), '#2f7d32') + path(sec(290, 52, 128), '#5aa83c') + path(sec(276, 52, 128), '#d8efb0') + path(sec(266, 53, 127), '#ef3e4a') +
    path(sec(266, 53, 70), '#d92f3d') + path(sec(250, 108, 120), '#ff6b74') + seeds,
    vb(30, 20, 380, 340)));
})();

/* lemon half, cut face */
(function () {
  const cx = 200, cy = 200, n = 9;
  let segs = '';
  for (let i = 0; i < n; i++) {
    const a0 = i * 360 / n + 3, a1 = (i + 1) * 360 / n - 3, d = 'M' + P(polar(cx, cy, 20, a0 + 4)) + 'L' + P(polar(cx, cy, 116, a0)) + 'A116 116 0 0 1 ' + P(polar(cx, cy, 116, a1)) + 'L' + P(polar(cx, cy, 20, a1 - 4)) + 'Z';
    segs += path(d, '#ffd84a', { stroke: '#ffd84a', 'stroke-width': 8, 'stroke-linejoin': 'round' }) + path('M' + P(polar(cx, cy, 44, (a0 + a1) / 2 - 6)) + 'L' + P(polar(cx, cy, 100, (a0 + a1) / 2 - 10)) + 'L' + P(polar(cx, cy, 100, (a0 + a1) / 2 + 2)) + 'Z', '#ffeb8c', { stroke: '#ffeb8c', 'stroke-width': 6, 'stroke-linejoin': 'round', opacity: 0.9 });
  }
  add('lemon-half', 'Lemon half', 'lemon lime half citrus fruit yellow fresh sour juice drink cocktail slice', svg(0, 0,
    circle(cx + 4, cy + 7, 160, '#d8a200') + circle(cx, cy, 160, '#f6c615') + circle(cx, cy, 146, '#fff6cc') + segs + circle(cx, cy, 12, '#fff6cc') +
    ellipse(156, 268, 6, 10, '#fffbe6', { transform: rot(30, 156, 268) }) + ellipse(250, 150, 5, 9, '#fffbe6', { transform: rot(-40, 250, 150) }) +
    stroke('M70 150A140 140 0 0 1 150 66', '#fff2a0', 7, { opacity: 0.9 }),
    vb(30, 30, 350, 350)));
})();

/* orange with a leaf */
(function () {
  const R = rng(71);
  let dots = '';
  for (let i = 0; i < 30; i++) { const p = polar(200, 230, 30 + R() * 120, R() * 360); dots += circle(p[0], p[1], 2.2, '#e57b10', { opacity: 0.7 }); }
  add('orange', 'Orange with leaf', 'orange fruit citrus fresh juice healthy vitamin round breakfast', svg(0, 0,
    circle(204, 236, 160, '#d86c0c') + circle(198, 230, 156, '#f7901e') + ellipse(146, 166, 52, 38, '#ffae4a', { transform: rot(-30, 146, 166) }) + ellipse(130, 152, 16, 10, '#ffd59a', { transform: rot(-30, 130, 152) }) + dots +
    path(K.softStar(200, 78, 5, 14, 6, -90, 0.2), '#3f6f2a') + stroke('M200 78C198 62 202 50 210 40', '#5a3b1e', 6) + leaf(206, 50, 320, 40, 26, '#3f8f3a'),
    vb(30, 20, 340, 380)));
})();

/* red chilli pod: local, stem cap at the origin, pod hanging down and right */
function chilli(x, y, s, a, c) {
  c = c || '#d62828';
  const pts = [[0, 0], [30, 12], [80, 34], [138, 66], [192, 114], [224, 170], [230, 220], [214, 250]], ws = [46, 50, 48, 42, 34, 24, 12, 3];
  return g(path(taper(pts.map(p => [p[0] + 3, p[1] + 5]), ws), shade(c, -14)) + path(taper(pts, ws), c) +
    path(taper([[28, 0], [80, 22], [136, 52], [184, 96], [210, 140]], [8, 14, 13, 9, 3]), shade(c, 20), { opacity: 0.9 }) +
    path('M-26 -4C-28 -24 -6 -30 10 -22C24 -16 30 -2 26 12C14 24 -20 18 -26 -4Z', '#3f8f3a') + path('M-20 -8C-20 -20 -6 -24 6 -18', 'none', { stroke: '#6bb84a', 'stroke-width': 5, 'stroke-linecap': 'round' }) +
    stroke('M-8 -20C-14 -40 -30 -56 -48 -62', '#3f8f3a', 9), { transform: tr(x, y) + ' ' + rot(a) + ' scale(' + f(s) + ')' });
}

/* basil sprig */
(function () {
  const st = 'M210 460C206 380 196 280 190 200C186 140 190 90 200 50';
  add('herb-sprig', 'Basil sprig', 'basil herb sprig leaves green fresh garnish italian cooking pizza pesto', svg(0, 0,
    stroke(st, '#3f7f2e', 8) +
    leaf(206, 390, 110, 350, 34, '#3f8f3a') + leaf(204, 372, 300, 320, 34, '#4e9a3a') + leaf(196, 280, 104, 230, 32, '#4e9a3a') + leaf(194, 262, 290, 206, 32, '#3f8f3a') +
    leaf(190, 180, 120, 130, 26, '#5aa83c') + leaf(190, 166, 266, 118, 26, '#4e9a3a') + leaf(198, 90, 160, 30, 20, '#5aa83c') + leaf(200, 84, 246, 34, 18, '#6bb84a'),
    vb(80, 10, 260, 460)));
})();

/* ================= batch 6: menu helpers ================= */

/* chef hat */
(function () {
  const w = '#fffdf8', sd = '#e2d6c5', md = '#efe7db';
  const puffs = [[132, 168, 76], [356, 168, 76], [190, 120, 84], [300, 120, 84], [244, 96, 92]];
  let back = '', mid = '', front = '';
  puffs.forEach(q => { back += circle(q[0] + 6, q[1] + 8, q[2], sd); mid += circle(q[0], q[1], q[2], md); front += circle(q[0] - q[2] * 0.08, q[1] - q[2] * 0.1, q[2] * 0.86, w); });
  add('chef-hat', 'Chef hat', 'chef hat toque cook kitchen restaurant menu cooking baker uniform', svg(0, 0,
    back + mid + front + stroke('M136 128C146 92 180 70 214 66', '#ffffff', 10) +
    path(rrect(118, 222, 258, 112, 16), sd) + path(rrect(112, 214, 258, 110, 16), md) + path(rrect(112, 214, 200, 104, [16, 0, 0, 16]), w) +
    stroke('M166 234V306M216 236V308M266 236V308M316 234V306', sd, 6) + path(rrect(112, 214, 258, 16, [16, 16, 0, 0]), sd, { opacity: 0.7 }),
    vb(30, 0, 420, 350)));
})();

/* crossed fork and knife */
(function () {
  const st = '#c3cad2', lt = '#eef1f4', dk = '#959fab';
  const fork = path('M-44 0Q-48 0 -48 6L-48 92Q-48 130 -12 140L-12 150L12 150L12 140Q48 130 48 92L48 6Q48 0 44 0Q40 0 40 6L40 84L30 84L30 6Q30 0 25 0Q20 0 20 6L20 84L10 84L10 6Q10 0 5 0Q0 0 -0 6L0 84L-10 84L-10 6Q-10 0 -15 0Q-20 0 -20 6L-20 84L-30 84L-30 6Q-30 0 -35 0Q-40 0 -40 6L-40 84Z'.replace(/-0 /g, '0 '), st) +
    path(rrect(-16, 146, 32, 270, 16), st) + path(rrect(-12, 156, 10, 248, 5), lt) + path(rrect(6, 156, 6, 248, 3), dk, { opacity: 0.7 }) + path('M-44 90Q-40 126 -12 134L-12 140Q-44 132 -48 96Z', lt);
  const knife = path('M-20 230L-20 40Q-20 0 10 -10Q26 -14 26 20L22 230Z', st) + path('M-20 230L-20 40Q-20 8 -2 -4L-4 230Z', lt) + path('M14 230L18 30Q22 -6 26 20L22 230Z', dk, { opacity: 0.6 }) +
    path(rrect(-24, 226, 50, 18, 6), dk) + path(rrect(-18, 240, 38, 196, 19), st) + path(rrect(-12, 252, 10, 172, 5), lt);
  add('fork-knife', 'Crossed fork and knife', 'fork knife cutlery crossed restaurant menu dining food eat lunch dinner', svg(0, 0,
    g(fork, { transform: tr(150, 40) + ' ' + rot(-36, 0, 220) }) + g(knife, { transform: tr(250, 40) + ' ' + rot(36, 0, 220) }),
    vb(0, 0, 420, 520)));
})();

/* serving cloche on a plate */
(function () {
  const cx = 260, t = 0.12, s = '#c9d0d8';
  const prof = [[140, 3], [150, 62], [176, 128], [222, 180], [290, 208], [364, 214]];
  add('cloche', 'Serving cloche on a plate', 'cloche dome plate serving silver restaurant fine dining menu chef dish hotel', svg(0, 0,
    path(slab([370, cx, 250, 42], [384, cx, 246, 41]), '#9aa3ae') + ellipse(cx, 370, 250, 42, '#e6e9ed') + ellipse(cx, 372, 224, 34, '#d6dbe1') +
    revShaded(cx, prof, t, s, { hi: 16, sh: -8, dk: -18 }) +
    path(slab([360, cx, 216, 26], [372, cx, 218, 26.2]), '#a9b2bd') +
    stroke('M96 300C104 230 150 178 214 158', '#ffffff', 12, { opacity: 0.85 }) + stroke('M108 334C110 324 112 316 116 308', '#ffffff', 10, { opacity: 0.85 }) +
    path(slab([124, cx, 14, 1.7], [140, cx, 10, 1.2]), '#a9b2bd') + circle(cx, 112, 22, '#b6bec8') + circle(cx - 3, 109, 19, '#d3d9df') + circle(cx - 9, 103, 6, '#ffffff'),
    vb(0, 80, 520, 330)));
})();

/* A-frame chalkboard sign, blank */
(function () {
  const wd = '#b7793e', bd = '#2f3a35';
  add('chalkboard-sign', 'A-frame chalkboard sign', 'chalkboard blackboard a-frame sign menu board specials cafe restaurant sandwich board blank', svg(0, 0,
    stroke('M150 60L176 540', shade(wd, -22), 18) + stroke('M310 60L284 540', shade(wd, -22), 18) +
    path(poly([[120, 70], [340, 70], [366, 470], [94, 470]]), bd) + path(poly([[120, 70], [340, 70], [342, 100], [118, 100]]), '#3c4a44') +
    stroke('M150 160C190 150 230 160 260 150M140 380C200 372 270 386 320 374', '#ffffff', 6, { opacity: 0.08 }) +
    stroke('M118 36L76 544', wd, 24) + stroke('M342 36L384 544', wd, 24) + stroke('M114 40L72 540', shade(wd, 14), 6) + stroke('M338 40L380 540', shade(wd, 14), 6) +
    path(rrect(104, 44, 252, 30, 6), wd) + path(rrect(104, 44, 252, 8, 4), shade(wd, 14)) + path(rrect(86, 462, 288, 28, 6), wd) + path(rrect(86, 462, 288, 8, 4), shade(wd, 14)) +
    path(rrect(196, 52, 68, 14, 7), shade(wd, -26)),
    vb(50, 20, 360, 540)));
})();

/* Indian veg and non-veg symbols */
add('veg-mark', 'Veg symbol, green dot', 'veg vegetarian symbol mark green dot india food label menu fssai pure veg', svg(0, 0,
  path(rrect(14, 14, 272, 272, 18), '#ffffff', { stroke: '#138a36', 'stroke-width': 24 }) + circle(150, 150, 72, '#138a36'),
  vb(0, 0, 300, 300)));
add('non-veg-mark', 'Non-veg symbol, brown triangle', 'non veg non-vegetarian symbol mark brown triangle india food label menu fssai meat egg', svg(0, 0,
  path(rrect(14, 14, 272, 272, 18), '#ffffff', { stroke: '#7b3f1d', 'stroke-width': 24 }) + path(K.roundPoly([[150, 70], [232, 212], [68, 212]], 0.1), '#7b3f1d'),
  vb(0, 0, 300, 300)));

/* spice level: one, two and three chillies */
add('spice-1', 'Spice level, one chilli', 'spice level mild chilli spicy hot menu indicator one chilli', svg(0, 0, chilli(90, 70, 0.9, 20), vb(20, 0, 260, 290)));
add('spice-2', 'Spice level, two chillies', 'spice level medium chilli spicy hot menu indicator two chillies', svg(0, 0, chilli(80, 70, 0.85, 22) + chilli(250, 70, 0.85, 22), vb(10, 0, 440, 280)));
add('spice-3', 'Spice level, three chillies', 'spice level very hot extra spicy chilli menu indicator three chillies', svg(0, 0, chilli(70, 70, 0.8, 22) + chilli(220, 70, 0.8, 22) + chilli(370, 70, 0.8, 22), vb(0, 0, 580, 270)));

/* viewBoxes measured from the rendered drawing (3 percent margin) */
const FIT = {
/* FIT-START */
  'gx-fd-takeaway-coffee': '40 33 240 498',
  'gx-fd-latte-heart': '7 69 506 312',
  'gx-fd-tea-cup': '8 80 404 254',
  'gx-fd-cutting-chai': '35 -117 230 444',
  'gx-fd-teapot': '29 39 487 372',
  'gx-fd-chai-kettle': '14 70 422 415',
  'gx-fd-iced-coffee': '21 -46 258 573',
  'gx-fd-orange-juice': '29 -19 364 514',
  'gx-fd-steam': '34 -9 239 360',
  'gx-fd-milkshake': '31 -60 283 575',
  'gx-fd-croissant': '42 23 516 274',
  'gx-fd-bread-loaf': '23 92 554 213',
  'gx-fd-donut': '3 39 434 306',
  'gx-fd-cupcake': '50 -8 264 462',
  'gx-fd-cake-slice': '26 41 458 305',
  'gx-fd-whole-cake': '12 58 456 445',
  'gx-fd-cookie': '8 8 414 386',
  'gx-fd-ice-cream-cone': '56 -6 212 542',
  'gx-fd-burger': '22 55 458 373',
  'gx-fd-pizza-slice': '27 53 446 506',
  'gx-fd-pizza-whole': '0 0 520 520',
  'gx-fd-fries': '69 56 302 440',
  'gx-fd-taco': '12 79 495 271',
  'gx-fd-noodle-bowl': '25 19 494 447',
  'gx-fd-samosa': '75 36 479 322',
  'gx-fd-thali': '-9 -9 558 558',
  'gx-fd-biryani-handi': '22 125 476 357',
  'gx-fd-dosa': '-1 136 622 263',
  'gx-fd-jalebi': '100 87 303 249',
  'gx-fd-mango': '83 2 268 385',
  'gx-fd-banana-bunch': '56 -89 377 407',
  'gx-fd-strawberry': '21 -33 358 446',
  'gx-fd-watermelon-slice': '23 29 394 323',
  'gx-fd-lemon-half': '29 29 346 348',
  'gx-fd-orange': '30 13 346 395',
  'gx-fd-herb-sprig': '90 16 224 462',
  'gx-fd-chef-hat': '44 -8 406 354',
  'gx-fd-fork-knife': '-30 42 443 411',
  'gx-fd-cloche': '-6 74 532 367',
  'gx-fd-chalkboard-sign': '47 7 366 566',
  'gx-fd-veg-mark': '-8 -8 316 316',
  'gx-fd-non-veg-mark': '-8 -8 316 316',
  'gx-fd-spice-1': '-31 -13 346 380',
  'gx-fd-spice-2': '-48 -13 522 384',
  'gx-fd-spice-3': '-44 -9 613 350',
/* FIT-END */
};
items.forEach(it => { const v = FIT[it.id]; if (v) it.svg = it.svg.replace(/viewBox="[^"]*"/, 'viewBox="' + v + '"'); });

module.exports = { pack: { id: 'gfx-food', title: 'Food & café', group: 'objects', tags: 'food cafe restaurant menu drink' }, items };
