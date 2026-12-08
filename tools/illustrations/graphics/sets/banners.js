'use strict';
/* Banners & ribbons: drawn for JustEdit (tools/illustrations/graphics/kit.js). Empty on purpose: people put their own text on top. */
const K = require('../kit');
const { svg, path, rect, circle, g, poly, shade, mix, PAL, star, softStar, stroke, tr, rot, f, pt, polar, rrect, smooth } = K;

const items = [];
const add = (id, title, tags, s) => items.push({ id: 'gx-ban-' + id, title, tags, svg: s });

/* tonal set for one colour */
const T = (c) => { const l = K.hsl(c).l * 100, a = Math.min(14, l * 0.25), b = Math.min(28, l * 0.5); return { c, d: shade(c, -a), dd: shade(c, -b), hi: shade(c, Math.min(12, (100 - l) * 0.4)), lt: shade(c, Math.min(24, (100 - l) * 0.6)) }; };
/* svg whose viewBox hugs the drawing (x0 y0 x1 y1) with a small margin */
function S(x0, y0, x1, y1, body) {
  const w = x1 - x0, h = y1 - y0, m = Math.round(Math.max(w, h) * 0.025 * 10) / 10;
  return svg(0, 0, body, f(x0 - m) + ' ' + f(y0 - m) + ' ' + f(w + 2 * m) + ' ' + f(h + 2 * m));
}
const mir = (body, cx) => K.mirrorX(body, cx);
const stitch = (d, c, sw) => stroke(d, c, sw || 2.4, { 'stroke-dasharray': '9 7', opacity: 0.8 });
const GOLD = PAL.gold;

/* the classic folded ribbon: a front band with tails folded behind it.
   o: c colour, W width, bh band height, inset where the band starts, drop how far the tails sit lower, th tail height,
      fw fold width, end 'swallow' | 'point' | 'straight', nd notch depth */
function folded(o) {
  const t = T(o.c), W = o.W || 600, bh = o.bh || 110, inset = o.inset || 82, drop = o.drop == null ? 40 : o.drop, th = o.th || 90;
  const fw = o.fw || 30, nd = o.nd || 32, y0 = 0, top = y0 + drop, bot = top + th, xr = inset + fw, mid = (top + bot) / 2;
  const pts = o.end === 'point' ? [[26, top], [xr, top], [xr, bot], [26, bot], [0, mid]] :
    o.end === 'straight' ? [[0, top], [xr, top], [xr, bot], [0, bot]] :
      [[0, top], [xr, top], [xr, bot], [0, bot], [nd, mid]];
  const half = path(poly(pts), t.d) + path(poly([[inset, y0 + bh], [xr, bot], [xr, y0 + bh]]), t.dd);
  const hl = o.hl === false ? '' : rect(inset, y0, W - 2 * inset, Math.max(8, bh * 0.1), t.hi);
  const st = o.stitch === false ? '' : stitch('M' + pt(inset + 14, y0 + bh * 0.2) + 'H' + f(W - inset - 14) + 'M' + pt(inset + 14, y0 + bh * 0.8) + 'H' + f(W - inset - 14), t.lt);
  let em = '', ya = y0, yb = Math.max(bot, y0 + bh);
  if (o.emblem) { const R = o.R || bh * 0.6; em = o.emblem(inset - 4, y0 + bh / 2, R) + o.emblem(W - inset + 4, y0 + bh / 2, R); ya = Math.min(ya, y0 + bh / 2 - R); yb = Math.max(yb, y0 + bh / 2 + R); }
  if (o.disc) { const R = bh * 0.78, cx = W / 2, cy = y0 + bh / 2, gd = T(GOLD); em = circle(cx, cy, R, gd.c) + circle(cx, cy, R - 7, 'none', { stroke: gd.hi, 'stroke-width': 3 }) + circle(cx, cy, R - 12, gd.lt, { opacity: 0.35 }); ya = Math.min(ya, cy - R); yb = Math.max(yb, cy + R); }
  return S(0, ya, W, yb, half + mir(half, W / 2) + rect(inset, y0, W - 2 * inset, bh, t.c) + hl + st + rect(inset, y0 + bh - Math.max(8, bh * 0.08), W - 2 * inset, Math.max(8, bh * 0.08), t.d, { opacity: 0.45 }) + em);
}
add('folded-red', 'Folded ribbon banner, red', 'ribbon banner title header label sale announcement red classic swallowtail', folded({ c: PAL.red }));
add('folded-navy', 'Folded ribbon banner, navy', 'ribbon banner title header label navy blue classic swallowtail', folded({ c: PAL.navy }));
add('folded-pointed', 'Folded ribbon banner with pointed ends, emerald', 'ribbon banner title header label green pointed arrow ends folded', folded({ c: PAL.emerald, end: 'point', inset: 90, bh: 104, th: 84, drop: 36 }));
add('folded-straight', 'Folded ribbon banner with straight ends, purple', 'ribbon banner title header label purple straight cut ends folded', folded({ c: PAL.purple, end: 'straight', inset: 76, bh: 112, th: 92, drop: 38, fw: 26 }));
add('folded-gold', 'Folded ribbon banner, gold', 'ribbon banner title header label gold yellow premium award', folded({ c: GOLD, nd: 28 }));

/* extra long thin ribbon */
add('long-thin', 'Long thin ribbon banner, coral', 'ribbon banner long thin strip divider header slim coral', folded({ c: PAL.coral, W: 760, bh: 52, inset: 70, drop: 22, th: 44, fw: 22, nd: 20 }));

/* two layers: a gold ribbon behind a front band */
function layered(c) {
  const t = T(c), a = T(GOLD), W = 620;
  const back = poly([[0, 34], [W, 34], [W - 34, 84], [W, 134], [0, 134], [34, 84]]);
  const backHi = rect(0, 34, W, 8, a.hi);
  return S(0, 0, W, 134, path(back, a.c) + backHi +
    rect(52, 0, W - 104, 114, t.c) + rect(52, 0, W - 104, 10, t.hi) +
    stitch('M66 18H' + (W - 66) + 'M66 96H' + (W - 66), t.lt));
}
add('layered-gold-red', 'Layered ribbon banner, red and gold', 'ribbon banner layered two tone red gold title header sale festive', layered(PAL.red));

/* inline outlined ribbon with trim lines and gentle fold */
function trimmed(c, W, bh) {
  const t = T(c), inset = 70, drop = 28, th = bh - 14, fw = 24, top = drop, bot = top + th, xr = inset + fw, mid = (top + bot) / 2;
  const half = path(poly([[0, top], [xr, top], [xr, bot], [0, bot], [26, mid]]), t.d) + path(poly([[inset, bh], [xr, bot], [xr, bh]]), t.dd);
  const wband = W - 2 * inset;
  return S(0, 0, W, bot, half + mir(half, W / 2) + rect(inset, 0, wband, bh, t.c) +
    rect(inset, 0, wband, 6, t.hi) + rect(inset, bh - 6, wband, 6, t.d) +
    stroke('M' + pt(inset, 14) + 'H' + f(inset + wband) + 'M' + pt(inset, bh - 14) + 'H' + f(inset + wband), GOLD, 3));
}
add('trimmed-navy', 'Ribbon banner with gold trim, navy', 'ribbon banner gold trim lines elegant formal certificate title navy', trimmed(PAL.navy, 600, 100));

/* ---------------------------------------------------------------- curved, wavy and scroll banners */
const P_ = (cx, cy, r, a) => { const p = polar(cx, cy, r, a); return pt(p[0], p[1]); };
const arcD = (cx, cy, r, a, b) => 'M' + P_(cx, cy, r, a) + 'A' + f(r) + ' ' + f(r) + ' 0 0 ' + (b > a ? 1 : 0) + ' ' + P_(cx, cy, r, b);
const sector = (cx, cy, ra, rb, aA, aB) => 'M' + P_(cx, cy, rb, aA) + 'A' + f(rb) + ' ' + f(rb) + ' 0 0 1 ' + P_(cx, cy, rb, aB) + 'L' + P_(cx, cy, ra, aB) + 'A' + f(ra) + ' ' + f(ra) + ' 0 0 0 ' + P_(cx, cy, ra, aA) + 'Z';

/* a ribbon that follows an arc, with the tails folded behind and dropped lower */
function arch(c, o) {
  o = o || {};
  const t = T(c), cx = 300, cy = 430, r2 = o.r2 || 360, th = o.th || 84, r1 = r2 - th, half = o.half || 40, a0 = -90 - half, a1 = -90 + half;
  const dy = o.dy || 24, aT = a0 - (o.span || 11), dl = o.dl || 10, nd = 9, rm = (r1 + r2) / 2;
  const tail = 'M' + P_(cx, cy + dy, r2, aT) + 'A' + f(r2) + ' ' + f(r2) + ' 0 0 1 ' + P_(cx, cy + dy, r2, a0 + dl) + 'L' + P_(cx, cy + dy, r1, a0 + dl) +
    'A' + f(r1) + ' ' + f(r1) + ' 0 0 0 ' + P_(cx, cy + dy, r1, aT) + 'L' + P_(cx, cy + dy, rm, aT + nd) + 'Z';
  const fold = 'M' + P_(cx, cy, r1, a0) + 'L' + P_(cx, cy, r1, a0 + dl) + 'L' + P_(cx, cy + dy, r1, a0 + dl) + 'Z';
  const hf = path(tail, t.d) + path(fold, t.dd);
  const pts = [polar(cx, cy + dy, r2, aT), polar(cx, cy + dy, r1, aT), polar(cx, cy + dy, r1, a0 + dl)];
  const x0 = Math.min.apply(null, pts.map(p => p[0])), y1 = Math.max.apply(null, pts.map(p => p[1]));
  const body = hf + mir(hf, cx) + path(sector(cx, cy, r1, r2, a0, a1), t.c) + path(sector(cx, cy, r2 - 9, r2, a0, a1), t.hi) +
    path(sector(cx, cy, r1, r1 + 7, a0, a1), t.d, { opacity: 0.45 }) +
    stitch(arcD(cx, cy, r2 - 20, a0 + 3, a1 - 3) + arcD(cx, cy, r1 + 18, a0 + 3, a1 - 3), t.lt);
  return S(x0, cy - r2, 2 * cx - x0, y1, body);
}
add('arch-blue', 'Arched ribbon banner, blue', 'ribbon banner curved arch arc rainbow title header label blue curve', arch(PAL.blue));
add('arch-gold', 'Wide arched ribbon banner, gold', 'ribbon banner curved arch arc title header award gold curve wide', arch(GOLD, { r2: 520, th: 78, half: 28, dy: 28, span: 10 }));

/* a wavy ribbon flowing in an S: the ends turn over and show the darker reverse side */
function ribPath(wav, h, xa, xb, endL, endR, sa, sb) {
  const nd = 26, top = [], bot = [];
  const n1 = Math.max(2, Math.round((xb - xa) / 40));
  for (let i = 0; i <= n1; i++) { const x = xa + (xb - xa) * i / n1; top.push([x, wav(x)]); }
  const ba = xa + sa, bb = xb + sb, n2 = Math.max(2, Math.round((bb - ba) / 40));
  for (let i = 0; i <= n2; i++) { const x = ba + (bb - ba) * i / n2; bot.push([x, wav(x) + h]); }
  let d = smooth(top, false);
  if (endR) d += 'L' + pt(xb - nd, wav(xb) + h / 2);
  d += 'L' + pt(bot[bot.length - 1][0], bot[bot.length - 1][1]) + smooth(bot.slice().reverse(), false).replace(/^M[^C]*/, '');
  if (endL) d += 'L' + pt(xa + nd, wav(xa) + h / 2);
  return d + 'Z';
}
function wavy(c) {
  const t = T(c), W = 600, A = 26, h = 82, P = 440;
  const wav = (x) => -A * Math.cos(2 * Math.PI * (x - 300) / P);
  const x1 = 300 - P / 2 + 20, x2 = 300 + P / 2 - 20;
  const body = path(ribPath(wav, h, 0, W, true, true, 0, 0), t.c) +
    path(ribPath(wav, h, 0, x1, true, false, 0, -20), t.d) + path(ribPath(wav, h, x2, W, false, true, 20, 0), t.d);
  return S(0, -A, W, A + h, body);
}
add('wavy-orange', 'Wavy flowing ribbon banner, orange', 'ribbon banner wavy wave flowing twist title header label orange', wavy(PAL.orange));

/* rolled paper: a vertical cylinder with a spiral on its open end */
function spiral(cx, cy, rx, ry, turns, col, sw) {
  const p = [], n = Math.round(turns * 12);
  for (let i = 0; i <= n; i++) { const a = i / n * turns * 360, r = 0.92 - 0.8 * i / n; p.push([cx + rx * r * Math.cos(K.rad(a)), cy + ry * r * Math.sin(K.rad(a))]); }
  return stroke(smooth(p, false), col, sw || 1.6, { opacity: 0.85 });
}
function grad(id, vert, stops) {
  return '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="' + (vert ? 0 : 1) + '" y2="' + (vert ? 1 : 0) + '">' +
    stops.map((s) => '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"/>').join('') + '</linearGradient></defs>';
}
function vroll(id, x, y, w, h, t) {
  const rx = w / 2, ry = Math.min(9, w * 0.22), cx = x + rx;
  const body = 'M' + pt(x, y) + 'V' + f(y + h) + 'A' + f(rx) + ' ' + f(ry) + ' 0 0 0 ' + pt(x + w, y + h) + 'V' + f(y) + 'Z';
  return grad(id, false, [[0, t.dd], [0.22, t.d], [0.42, t.hi], [0.7, t.c], [1, t.dd]]) + path(body, 'url(#' + id + ')') +
    K.ellipse(cx, y, rx, ry, t.lt) + spiral(cx, y, rx, ry, 1.6, t.dd, 1.6);
}
function hroll(id, x, y, w, h, t) {
  const rx = Math.min(9, h * 0.22), ry = h / 2, cy = y + ry, xl = x + rx, xr = x + w - rx;
  const body = 'M' + pt(xl, y) + 'H' + f(xr) + 'A' + f(rx) + ' ' + f(ry) + ' 0 0 1 ' + pt(xr, y + h) + 'H' + f(xl) + 'A' + f(rx) + ' ' + f(ry) + ' 0 0 1 ' + pt(xl, y) + 'Z';
  return grad(id, true, [[0, t.dd], [0.22, t.d], [0.42, t.hi], [0.7, t.c], [1, t.dd]]) + path(body, 'url(#' + id + ')') +
    K.ellipse(xl, cy, rx, ry, t.lt) + spiral(xl, cy, rx, ry, 1.6, t.dd, 1.6);
}
const PAPER = '#f6e7cc';
/* parchment banner with a roll at each end */
function scroll(c, paper) {
  const t = T(c), p = T(paper), W = 600, H = 170, rw = 46;
  const sheet = 'M' + pt(rw / 2, 18) + 'Q' + pt(W / 2, 30) + ' ' + pt(W - rw / 2, 18) + 'V' + f(H - 18) + 'Q' + pt(W / 2, H - 6) + ' ' + pt(rw / 2, H - 18) + 'Z';
  return S(0, 0, W, H, path(sheet, p.c) +
    path('M' + pt(rw / 2, 18) + 'Q' + pt(W / 2, 30) + ' ' + pt(W - rw / 2, 18) + 'V34Q' + pt(W / 2, 46) + ' ' + pt(rw / 2, 34) + 'Z', p.d, { opacity: 0.55 }) +
    path('M' + pt(rw / 2, H - 18) + 'Q' + pt(W / 2, H - 6) + ' ' + pt(W - rw / 2, H - 18) + 'V' + f(H - 34) + 'Q' + pt(W / 2, H - 22) + ' ' + pt(rw / 2, H - 34) + 'Z', p.d, { opacity: 0.55 }) +
    vroll('sa', 0, 10, rw, H - 20, t) + vroll('sb', W - rw, 10, rw, H - 20, t));
}
add('scroll-parchment', 'Parchment scroll banner', 'scroll parchment banner rolled paper old vintage certificate proclamation title', scroll('#e2c48f', PAPER));

/* a vertical parchment page between two rolls, like an unrolled proclamation */
function scrollPage(c, paper) {
  const t = T(c), p = T(paper), W = 520, H = 400, rh = 42;
  return S(0, 0, W, H, rect(46, rh / 2, W - 92, H - rh, p.c) + rect(46, rh / 2, 22, H - rh, p.d, { opacity: 0.35 }) + rect(W - 68, rh / 2, 22, H - rh, p.d, { opacity: 0.35 }) +
    hroll('sc', 0, 0, W, rh, t) + hroll('sd', 0, H - rh, W, rh, t));
}
add('scroll-vertical', 'Vintage parchment scroll', 'scroll parchment vintage old paper rolled proclamation menu invitation certificate decree', scrollPage('#b9824b', PAPER));

/* ---------------------------------------------------------------- hanging and standing banners */
const INK = '#2b3140';
const dashed = (d, c, sw) => stroke(d, c, sw || 2.4, { 'stroke-dasharray': '8 6', opacity: 0.75 });
/* a rod with round knobs and a cord up to a ring */
function rodAndCord(y, x0, x1, apexY, cordInset) {
  const gd = T(GOLD), cx = (x0 + x1) / 2;
  return stroke('M' + pt(x0 + cordInset, y) + 'L' + pt(cx, apexY + 8) + 'L' + pt(x1 - cordInset, y), gd.dd, 3) +
    circle(cx, apexY + 3, 7, 'none', { stroke: gd.c, 'stroke-width': 4 }) +
    K.rect(x0, y - 5, x1 - x0, 10, gd.c, { rx: 5 }) + K.rect(x0, y - 5, x1 - x0, 4, gd.hi, { rx: 2 }) +
    circle(x0, y, 11, gd.c) + circle(x1, y, 11, gd.c) + circle(x0 - 2, y - 3, 3.5, gd.lt) + circle(x1 - 2, y - 3, 3.5, gd.lt);
}
/* hanging banner on a rod, with cords */
function hanging(c, cut) {
  const t = T(c), W = 360, y = 40, fx0 = 48, fx1 = 312, fb = 400;
  const shape = cut === 'v' ? poly([[fx0, y], [fx1, y], [fx1, fb], [180, fb - 56], [fx0, fb]]) :
    cut === 'point' ? poly([[fx0, y], [fx1, y], [fx1, fb - 50], [180, fb + 10], [fx0, fb - 50]]) :
      poly([[fx0, y], [fx1, y], [fx1, fb], [fx0, fb]]);
  const inner = cut === 'v' ? 'M62 66V374L180 316L298 374V66' : cut === 'point' ? 'M62 66V338L180 384L298 338V66' : 'M62 66V386H298V66';
  const y1 = cut === 'point' ? fb + 10 : fb;
  return S(0, -4, W, y1, rodAndCord(y, 4, W - 4, 0, 34) + path(shape, t.c) + rect(fx0, y, 24, fb - y - (cut === 'v' ? 56 : cut === 'point' ? 50 : 0), t.hi, { opacity: 0.35 }) +
    rect(fx0, y, fx1 - fx0, 34, t.d, { opacity: 0.6 }) + dashed(inner, t.lt) +
    K.rect(fx0, y - 5, fx1 - fx0, 10, T(GOLD).c, { rx: 5 }) + circle(4, y, 11, T(GOLD).c) + circle(W - 4, y, 11, T(GOLD).c) + circle(2, y - 3, 3.5, T(GOLD).lt) + circle(W - 6, y - 3, 3.5, T(GOLD).lt));
}
add('hanging-rod-v', 'Hanging banner on a rod with a V cut, red', 'hanging banner rod cord fabric vertical wall hanging pennant v cut red sign', hanging(PAL.red, 'v'));
add('hanging-rod-flat', 'Hanging banner on a rod, teal', 'hanging banner rod cord fabric vertical wall hanging scroll sign teal straight', hanging(PAL.teal, 'flat'));

/* tall pennant with a V cut, hung from a thin rod */
function pennant(c) {
  const t = T(c), W = 200, H = 520, fx0 = 24, fx1 = 176;
  const shape = poly([[fx0, 26], [fx1, 26], [fx1, 430], [100, 500], [fx0, 430]]);
  return S(0, 0, W, H, K.rect(2, 20, W - 4, 10, T(GOLD).c, { rx: 5 }) + circle(4, 25, 8, T(GOLD).c) + circle(W - 4, 25, 8, T(GOLD).c) +
    path(shape, t.c) + rect(fx0, 26, 20, 404, t.hi, { opacity: 0.3 }) + rect(fx0, 26, fx1 - fx0, 26, t.d, { opacity: 0.6 }) +
    path(poly([[fx0, 410], [fx1, 410], [fx1, 430], [100, 500], [fx0, 430]]), t.d) +
    stroke('M' + pt(fx0 + 12, 66) + 'V396M' + pt(fx1 - 12, 66) + 'V396', t.lt, 2.4, { 'stroke-dasharray': '8 6', opacity: 0.75 }) +
    K.rect(2, 20, W - 4, 10, T(GOLD).c, { rx: 5 }) + circle(4, 25, 8, T(GOLD).c) + circle(W - 4, 25, 8, T(GOLD).c) + circle(100, 6, 6, 'none', { stroke: T(GOLD).c, 'stroke-width': 3.5 }) +
    stroke('M' + pt(26, 22) + 'L100 10L174 22', T(GOLD).dd, 2.6));
}
add('pennant-vertical', 'Vertical pennant banner with a V cut, navy', 'pennant banner vertical hanging v cut flag wall sign navy narrow tall', pennant(PAL.navy));

/* roll-up banner stand, the kind used at shop entrances and events */
function rollup(c) {
  const t = T(c), k = T(INK), W = 300, H = 640;
  return S(0, 0, W, H,
    K.rect(38, 4, 224, 18, k.c, { rx: 9 }) + K.rect(38, 4, 224, 5, k.hi, { rx: 2.5 }) +
    rect(50, 18, 200, 520, t.c) + rect(50, 18, 18, 520, t.hi, { opacity: 0.3 }) + rect(50, 18, 200, 12, t.d, { opacity: 0.5 }) +
    path(poly([[50, 480], [250, 412], [250, 538], [50, 538]]), t.d, { opacity: 0.5 }) +
    K.rect(20, 524, 260, 64, k.c, { rx: 22 }) + K.rect(20, 524, 260, 14, k.hi, { rx: 7 }) + rect(34, 538, 232, 4, k.dd, { opacity: 0.7 }) +
    K.rect(20, 568, 260, 20, k.d, { rx: 10, opacity: 0.6 }) +
    K.rect(52, 588, 36, 14, k.dd, { rx: 5 }) + K.rect(212, 588, 36, 14, k.dd, { rx: 5 }));
}
add('rollup-stand', 'Roll-up banner stand, blue', 'roll up banner stand pull up display shop entrance event exhibition retractable standee blue', rollup(PAL.blue));

/* a waving flag on a pole */
function flagWave(c) {
  const t = T(c), x0 = 54, W = 500, A0 = 4, A1 = 18, P = 220, h = 250, y0 = 40;
  const wav = (x) => y0 + (A0 + (A1 - A0) * (x - x0) / (W - x0)) * Math.sin(2 * Math.PI * (x - x0) / P);
  const gr = grad('fw', false, [[0, t.c], [0.1, K.mix(t.c, t.hi, 0.5)], [0.27, t.d], [0.5, t.c], [0.6, K.mix(t.c, t.hi, 0.5)], [0.77, t.d], [1, t.c]]);
  return S(30, 0, W, 600, rect(42, 10, 10, 590, T(GOLD).c) + rect(42, 10, 3.5, 590, T(GOLD).hi) + circle(47, 10, 11, T(GOLD).c) + circle(43.5, 6.5, 3.5, T(GOLD).lt) +
    gr + path(ribPath(wav, h, x0, W, false, false, 0, 0), 'url(#fw)') + K.rect(x0 - 4, wav(x0), 6, h, t.dd, { opacity: 0.5 }));
}
add('flag-wave', 'Waving flag banner on a pole, green', 'flag banner pole waving pennant sign green event', flagWave(PAL.emerald));

/* a feather flag: a curved blade of cloth on a tall pole */
function feather(c) {
  const t = T(c), W = 260, H = 600;
  const shape = 'M62 56C112 46 164 34 214 22C250 130 236 340 62 500Z';
  const dk = 'M62 40C84 36 104 40 122 48C118 200 100 330 62 436Z';
  return S(0, 0, W, H, rect(58, 26, 8, 560, T(GOLD).c) + rect(58, 26, 3, 560, T(GOLD).hi) + circle(62, 22, 9, T(GOLD).c) + circle(59.5, 19.5, 3, T(GOLD).lt) +
    path(shape, t.c) + path('M62 56C84 52 104 48 124 44C124 200 104 400 62 500Z', t.d, { opacity: 0.55 }) +
    
    path(poly([[62, 586], [48, 560], [76, 560]]), T(GOLD).dd) + K.rect(34, 560, 56, 8, INK, { rx: 4 }));
}

/* a vinyl banner with eyelets and ties */
function grommet(c) {
  const t = T(c), W = 600, H = 220, x = 20, y = 24, w = W - 40, h = H - 24 - 8;
  const eyelet = (cx, cy) => circle(cx, cy, 9, '#aeb6c6') + circle(cx, cy, 5.5, t.dd) + circle(cx - 2, cy - 2.5, 1.8, '#e9edf4');
  const eps = [[x + 24, y + 22], [x + w - 24, y + 22], [x + 24, y + h - 22], [x + w - 24, y + h - 22], [W / 2, y + 22], [W / 2, y + h - 22]];
  const ties = stroke('M' + pt(x + 24, y + 22) + 'C' + pt(x + 24, y - 20) + ' ' + pt(x - 4, y - 14) + ' ' + pt(x - 4, y + 4), T(GOLD).d, 3.2) +
    stroke('M' + pt(x + w - 24, y + 22) + 'C' + pt(x + w - 24, y - 20) + ' ' + pt(x + w + 4, y - 14) + ' ' + pt(x + w + 4, y + 4), T(GOLD).d, 3.2);
  return S(x, y, x + w, y + h, K.rect(x, y, w, h, t.c, { rx: 6 }) + K.rect(x, y, w, 12, t.hi, { rx: 6, opacity: 0.5 }) +
    dashed('M' + pt(x + 12, y + 8) + 'H' + f(x + w - 12) + 'V' + f(y + h - 8) + 'H' + f(x + 12) + 'Z', t.lt) + eps.map(p => eyelet(p[0], p[1])).join(''));
}
add('vinyl-grommets', 'Banner with eyelets and ties, purple', 'banner vinyl eyelets grommets rope ties hanging event shop outdoor sign purple', grommet(PAL.purple));

/* ---------------------------------------------------------------- corners, sashes, bookmarks and tabs */
/* a ribbon band cut by the corner of a page (top left) */
function corner(c, a, b, trim, flip) {
  const t = T(c), sh = (v) => 'M' + pt(0, v) + 'L' + pt(v, 0);
  const band = poly([[0, a], [a, 0], [b, 0], [0, b]]);
  const strip = (u, w) => poly([[0, u], [u, 0], [u + w, 0], [0, u + w]]);
  const body = (path(band, t.c) + path(strip(a, 9), t.hi) + path(strip(b - 9, 9), t.d, { opacity: 0.5 }) +
    (trim ? path(strip(a + (b - a) * 0.5 - 3, 6), trim) : '') +
    dashed(sh(a + 17) + sh(b - 17), t.lt, 2.4));
  return S(0, 0, b, b, flip ? mir(body, b / 2) : body);
}
add('corner-top-left', 'Corner ribbon, top left, red', 'corner ribbon banner top left sale new page flag label sticker red', corner(PAL.red, 90, 190));
add('corner-top-right', 'Corner ribbon, top right, navy', 'corner ribbon banner top right sale new page flag label sticker navy', corner(PAL.navy, 100, 200, GOLD, true));

/* a ribbon laid across at an angle, ends notched, pointed or cut */
function diag(c, o) {
  const t = T(c), L = o.L, th = o.th, a = o.a, nd = o.nd || 26, e = o.end;
  const x = L / 2, y = th / 2;
  const pts = e === 'point' ? [[-x + nd, -y], [x - nd, -y], [x, 0], [x - nd, y], [-x + nd, y], [-x, 0]] :
    e === 'cut' ? [[-x, -y], [x, -y], [x, y], [-x, y]] :
      [[-x, -y], [x, -y], [x - nd, 0], [x, y], [-x, y], [-x + nd, 0]];
  const cs = Math.cos(K.rad(a)), sn = Math.sin(K.rad(a));
  const rp = pts.map(p => [p[0] * cs - p[1] * sn, p[0] * sn + p[1] * cs]);
  const xs = rp.map(p => p[0]), ys = rp.map(p => p[1]);
  const x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
  const lo = e === 'cut' ? -x : e === 'point' ? -x + nd : -x + nd + 4, hi = e === 'cut' ? x : e === 'point' ? x - nd : x - nd - 4;
  let body = path(poly(pts), t.c);
  if (o.trim) body += stroke('M' + pt(lo + 10, -y + th * 0.26) + 'H' + f(hi - 10) + 'M' + pt(lo + 10, y - th * 0.26) + 'H' + f(hi - 10), o.trim, 3);
  else body += dashed('M' + pt(lo + 14, -y + th * 0.22) + 'H' + f(hi - 14) + 'M' + pt(lo + 14, y - th * 0.22) + 'H' + f(hi - 14), t.lt);
  return S(x0, y0, x1, y1, g(body, { transform: 'rotate(' + f(a) + ')' }));
}
add('sash-diagonal', 'Diagonal sash banner, emerald', 'sash diagonal banner ribbon slanted pageant winner award title emerald gold trim', diag(PAL.emerald, { L: 540, th: 84, a: -24, end: 'notch', nd: 30, trim: GOLD }));
add('ribbon-slanted', 'Slanted ribbon with notched ends, pink', 'ribbon banner slanted diagonal angled title label notched tail pink', diag(PAL.pink, { L: 560, th: 96, a: -10, end: 'notch', nd: 34 }));

/* a bookmark ribbon hanging down from a bar */
function bookmark(c, v) {
  const t = T(c), W = 120, H = 500, x0 = 16, x1 = 104, bar = 20, gd = T(GOLD);
  const tip = v === 'point' ? [60, 480] : [60, 420], sh = v === 'point' ? 410 : 480;
  const shape = poly([[x0, bar - 2], [x1, bar - 2], [x1, sh], tip, [x0, sh]]);
  const e = (x) => sh + ((x < 60 ? 60 - x : x - 60) - 44) * ((sh - tip[1]) / 44);
  const lx = x0 + 15, rx = x1 - 15;
  const sl = poly([[x0, bar], [lx, bar], [lx, e(lx)], [x0, sh]]), sr = poly([[rx, bar], [x1, bar], [x1, sh], [rx, e(rx)]]);
  const st = (x) => stroke('M' + pt(x, 60) + 'V' + f(e(x) - 22), t.lt, 2.4, { 'stroke-dasharray': '8 6', opacity: 0.7 });
  return S(0, 0, W, H, path(shape, t.c) + path(sl, t.hi, { opacity: 0.35 }) + path(sr, t.d, { opacity: 0.4 }) + rect(x0, bar, x1 - x0, 26, t.dd, { opacity: 0.3 }) +
    st(x0 + 14) + st(x1 - 14) + K.rect(0, 0, W, bar, gd.c, { rx: 6 }) + K.rect(0, 0, W, 6, gd.hi, { rx: 3 }));
}
add('bookmark-v', 'Bookmark ribbon with a V end, red', 'bookmark ribbon hanging page marker tab vertical v cut red divider', bookmark(PAL.red, 'v'));
add('bookmark-point', 'Bookmark ribbon with a pointed end, teal', 'bookmark ribbon hanging page marker tab vertical pointed teal divider', bookmark(PAL.teal, 'point'));

/* side tab labels: a tab that sticks out from the edge of a page or card */
function sideTab(c, mirrored) {
  const t = T(c), W = 300, H = 96, cap = 22, rr = H / 2;
  const body = path(rrect(0, 0, W, H, [rr, 0, 0, rr]), t.c) + path(rrect(W - cap, 0, cap, H, 0), t.d) + rect(W - cap, 0, 3, H, t.dd, { opacity: 0.5 }) +
    dashed('M' + pt(rr, 14) + 'H' + f(W - cap - 14) + 'M' + pt(rr, H - 14) + 'H' + f(W - cap - 14), t.lt, 2.4);
  return S(0, 0, W, H, mirrored ? mir(body, W / 2) : body);
}
add('tab-right', 'Side tab label, right, orange', 'tab label side tab edge index divider chapter sticker orange', sideTab(PAL.orange, false));
add('tab-left', 'Side tab label, left, indigo', 'tab label side tab edge index divider chapter sticker indigo', sideTab(PAL.indigo, true));

/* ---------------------------------------------------------------- emblems, bows and headline bars */
const starEmblem = (cx, cy, R) => { const gd = T(GOLD); return path(softStar(cx, cy, 5, R, R * 0.5, -90, 0.12), gd.c) + path(softStar(cx, cy, 5, R * 0.56, R * 0.28, -90, 0.12), gd.hi); };
const heartPath = (cx, cy, s) => 'M' + pt(cx, cy + 0.95 * s) + 'C' + pt(cx - 1.5 * s, cy - 0.1 * s) + ' ' + pt(cx - 0.9 * s, cy - 1.0 * s) + ' ' + pt(cx, cy - 0.35 * s) + 'C' + pt(cx + 0.9 * s, cy - 1.0 * s) + ' ' + pt(cx + 1.5 * s, cy - 0.1 * s) + ' ' + pt(cx, cy + 0.95 * s) + 'Z';
const heartEmblem = (cx, cy, R) => circle(cx, cy, R, '#ffffff') + circle(cx, cy, R - 5, 'none', { stroke: PAL.rose, 'stroke-width': 3 }) + path(heartPath(cx, cy + 1, R * 0.5), PAL.pink);
add('folded-stars-red', 'Ribbon banner with stars at both ends, red', 'ribbon banner stars gold award winner best rated premium title red', folded({ c: PAL.red, emblem: starEmblem, R: 64, bh: 104, inset: 96, W: 640, th: 84, drop: 36 }));
add('folded-hearts-pink', 'Ribbon banner with hearts at both ends, pink', 'ribbon banner hearts love valentine wedding anniversary romantic title pink', folded({ c: PAL.pink, emblem: heartEmblem, R: 50, bh: 100, inset: 96, W: 640, th: 80, drop: 34 }));
add('folded-number', 'Ribbon banner with a centre disc for a number, blue', 'ribbon banner number circle disc step rank first place price badge title blue', folded({ c: PAL.blue, disc: true, W: 640, bh: 96, inset: 110, th: 78, drop: 32 }));

/* a bow sitting on top of a ribbon banner */
function bowBanner(c) {
  const t = T(c), gd = T(GOLD), W = 600, bh = 100, inset = 84, drop = 34, th = 82, fw = 28, nd = 30, top = drop, bot = top + th, xr = inset + fw, mid = (top + bot) / 2;
  const half = path(poly([[0, top], [xr, top], [xr, bot], [0, bot], [nd, mid]]), t.d) + path(poly([[inset, bh], [xr, bot], [xr, bh]]), t.dd);
  const loop = 'M0 0C-18-56-92-58-92-14C-92 30-30 28 0 0Z', inner = 'M-10-2C-24-34-68-36-68-14C-68 8-30 12-10-2Z';
  const bw = path(loop, gd.c) + path(inner, gd.d, { opacity: 0.55 });
  const bowAt = (cx, cy) => g(bw + mir(bw, 0) + path('M-14 -4C-18 14-16 40-30 62L-8 52L0 66L8 52L30 62C16 40 18 14 14 -4Z', gd.d, { transform: 'translate(0 8)' }) + K.rect(-15, -17, 30, 34, gd.c, { rx: 11 }) + K.rect(-15, -17, 30, 9, gd.lt, { rx: 4.5, opacity: 0.7 }), { transform: tr(cx, cy) + ' scale(1.25)' });
  return S(0, -75, W, bot, half + mir(half, W / 2) + rect(inset, 0, W - 2 * inset, bh, t.c) + rect(inset, 0, W - 2 * inset, 10, t.hi) + rect(inset, bh - 8, W - 2 * inset, 8, t.d, { opacity: 0.45 }) +
    stitch('M' + pt(inset + 14, 22) + 'H' + f(W - inset - 14) + 'M' + pt(inset + 14, bh - 22) + 'H' + f(W - inset - 14), t.lt) + bowAt(W / 2, 0));
}
add('folded-bow', 'Ribbon banner with a bow, purple', 'ribbon banner bow gift present celebration birthday holiday title purple tied', bowBanner(PAL.purple));

/* headline bars */
function barAngled(c, W, H, sk) {
  const t = T(c), gd = T(GOLD);
  return S(0, 0, W, H, path(poly([[0, H], [sk, 0], [sk + 40, 0], [40, H]]), gd.c) + path(poly([[sk + 54, 0], [W, 0], [W - sk, H], [54, H]]), t.c) +
    path(poly([[sk + 54, 0], [W, 0], [W - 2, 12], [sk + 54 - 4, 12]]), t.hi, { opacity: 0.4 }) + path(poly([[W - sk - 8, H - 10], [60, H - 10], [54, H], [W - sk, H]]), t.d, { opacity: 0.5 }));
}
add('bar-angled', 'Headline bar with angled ends and a gold tab, navy', 'headline bar title modern angled slanted header label heading gold accent navy', barAngled(PAL.navy, 600, 92, 30));
add('bar-angled-coral', 'Headline bar with angled ends and a gold tab, coral', 'headline bar title modern angled slanted header label heading gold accent coral', barAngled(PAL.coral, 600, 92, 30));

function stacked(c) {
  const t = T(c), gd = T(GOLD), W = 600;
  return S(0, 0, W, 166, path(poly([[34, 0], [W, 0], [W - 34, 100], [0, 100]]), t.c) + path(poly([[34, 0], [W, 0], [W - 4, 10], [30, 10]]), t.hi, { opacity: 0.4 }) +
    path(poly([[120, 112], [W - 40, 112], [W - 40 - 24, 166], [96, 166]]), gd.c));
}
add('bar-stacked', 'Title bar with a subtitle bar below, indigo and gold', 'headline title subtitle two tone stacked bars heading banner modern indigo gold', stacked(PAL.indigo));

function tagStrip(c) {
  const t = T(c), gd = T(GOLD), W = 600, H = 104, h2 = H / 2, hx = 52;
  const body = K.roundPoly([[34, 0], [W, 0], [W, H], [34, H], [0, h2]], 0.08) + K.circ(hx, h2, 18);
  return S(0, 0, W, H, path(body, t.c, { 'fill-rule': 'evenodd' }) + path(K.circ(hx, h2, 18) + K.circ(hx, h2, 9.5), gd.c, { 'fill-rule': 'evenodd' }) +
    dashed('M' + pt(100, 14) + 'H' + f(W - 16) + 'M' + pt(100, H - 14) + 'H' + f(W - 16), t.lt));
}
add('tag-strip', 'Long tag strip with an eyelet, green', 'tag strip label price tag long hole eyelet header title shop hang green', tagStrip(PAL.emerald));

function arrowBar(c) {
  const t = T(c), gd = T(GOLD), W = 600, H = 108;
  return S(0, 0, W, H, path(poly([[0, 0], [38, 0], [38, H], [0, H]]), gd.c) + path(poly([[50, 0], [500, 0], [W, H / 2], [500, H], [50, H]]), t.c) +
    path(poly([[50, 0], [500, 0], [517, 11], [50, 11]]), t.hi, { opacity: 0.4 }) + path(poly([[50, H - 10], [506, H - 10], [500, H], [50, H]]), t.d, { opacity: 0.5 }));
}
add('arrow-right', 'Arrow banner pointing right, orange', 'arrow banner pointing right next step direction header title label orange pentagon', arrowBar(PAL.orange));

function chevron(c, two) {
  const t = T(c), gd = T(GOLD), W = 600, H = 108, n = 58;
  let b = '';
  if (two) b += path(poly([[0, 0], [30, 0], [30 + n, H / 2], [30, H], [0, H], [n, H / 2]]), gd.c);
  const x0 = two ? 50 : 0;
  b += path(poly([[x0, 0], [W - n, 0], [W, H / 2], [W - n, H], [x0, H], [x0 + n, H / 2]]), t.c);
  return S(0, 0, W, H, b);
}
add('chevron-bar', 'Chevron banner, teal', 'chevron banner arrow process step timeline header title label teal notched', chevron(PAL.teal, false));
add('chevron-double', 'Chevron banner with a gold chevron, purple', 'chevron banner arrow process step timeline header title label purple gold double', chevron(PAL.purple, true));

function ticket(c) {
  const t = T(c), W = 560, H = 150, r = 20, m = H / 2;
  const d = 'M12 0H' + f(W - 12) + 'A12 12 0 0 1 ' + f(W) + ' 12V' + f(m - r) + 'A' + r + ' ' + r + ' 0 0 0 ' + f(W) + ' ' + f(m + r) + 'V' + f(H - 12) + 'A12 12 0 0 1 ' + f(W - 12) + ' ' + H + 'H12A12 12 0 0 1 0 ' + f(H - 12) + 'V' + f(m + r) + 'A' + r + ' ' + r + ' 0 0 0 0 ' + f(m - r) + 'V12A12 12 0 0 1 12 0Z';
  return S(0, 0, W, H, path(d, t.c) + stroke('M60 20V' + (H - 20) + 'M' + f(W - 60) + ' 20V' + (H - 20), t.lt, 3, { 'stroke-dasharray': '2 9', opacity: 0.8 }));
}
add('ticket-banner', 'Ticket banner with notches, gold', 'ticket coupon voucher banner label notched perforated event admit pass gold', ticket(PAL.gold));

function numberPill(c) {
  const t = T(c), gd = T(GOLD), W = 580, H = 120;
  return S(0, 0, W, H, K.rect(50, 17, 530, 86, t.c, { rx: 43 }) +     circle(60, 60, 60, gd.c) + circle(60, 60, 50, 'none', { stroke: '#ffffff', 'stroke-width': 4, opacity: 0.85 }) + circle(60, 60, 44, gd.hi, { opacity: 0.5 }));
}
add('pill-number', 'Rounded banner with a number circle, red', 'banner pill rounded number circle step list heading title label rank red numbered', numberPill(PAL.red));

/* ---------------------------------------------------------------- more forms and a few colour variants */
/* a barrel ribbon: the band bulges up and down, tails folded behind */
function barrel(c) {
  const t = T(c), W = 620, inset = 86, bh = 96, y0 = 18, bulge = 20, drop = 34, th = 84, fw = 28, nd = 30;
  const top = y0 + drop, bot = top + th, xr = inset + fw, mid = (top + bot) / 2;
  const half = path(poly([[0, top], [xr, top], [xr, bot], [0, bot], [nd, mid]]), t.d) + path(poly([[inset, y0 + bh], [xr, bot], [xr, y0 + bh]]), t.dd);
  const band = 'M' + pt(inset, y0) + 'Q' + pt(W / 2, y0 - 2 * bulge) + ' ' + pt(W - inset, y0) + 'V' + f(y0 + bh) + 'Q' + pt(W / 2, y0 + bh + 2 * bulge) + ' ' + pt(inset, y0 + bh) + 'Z';
  const hi = 'M' + pt(inset, y0) + 'Q' + pt(W / 2, y0 - 2 * bulge) + ' ' + pt(W - inset, y0) + 'V' + f(y0 + 10) + 'Q' + pt(W / 2, y0 - 2 * bulge + 10) + ' ' + pt(inset, y0 + 10) + 'Z';
  const st = (dy, sg) => 'M' + pt(inset + 14, y0 + dy) + 'Q' + pt(W / 2, y0 + dy + sg * 2 * bulge * 0.8) + ' ' + pt(W - inset - 14, y0 + dy);
  return S(0, y0 - bulge, W, Math.max(bot, y0 + bh + bulge), half + mir(half, W / 2) + path(band, t.c) + path(hi, t.hi, { opacity: 0.6 }) +
    stitch(st(24, -1) + st(bh - 24, 1), t.lt));
}
add('folded-barrel', 'Bulging ribbon banner, teal', 'ribbon banner curved bulge barrel arched title header label teal swallowtail', barrel(PAL.teal));

/* a flag on a pole with a swallowtail, and a triangular pennant */
function poleFlag(c, tri) {
  const t = T(c), gd = T(GOLD), W = 460, H = 560, px = 46;
  const flag = tri ? poly([[px + 4, 38], [420, 150], [px + 4, 262]]) : poly([[px + 4, 38], [420, 38], [346, 130], [420, 222], [px + 4, 222]]);
  const lower = tri ? poly([[px + 4, 150], [420, 150], [px + 4, 262]]) : poly([[px + 4, 130], [346, 130], [420, 222], [px + 4, 222]]);
  return S(30, 0, W, H, rect(px - 5, 10, 10, 550, gd.c) + rect(px - 5, 10, 3.5, 550, gd.hi) + circle(px, 10, 11, gd.c) + circle(px - 3.5, 6.5, 3.5, gd.lt) +
    path(flag, t.c) + path(lower, t.d, { opacity: tri ? 0.55 : 0 }) + rect(px + 4, 38, 14, tri ? 224 : 184, t.dd, { opacity: tri ? 0 : 0.3 }) +
    (tri ? '' : path(poly([[px + 4, 38], [420, 38], [415, 50], [px + 4, 50]]), t.hi, { opacity: 0.45 })));
}
add('flag-swallow', 'Swallowtail flag on a pole, indigo', 'flag banner pole swallowtail event sign pennant indigo', poleFlag(PAL.indigo, false));
add('flag-triangle', 'Triangular pennant on a pole, orange', 'pennant flag triangle pole banner event sports team orange', poleFlag(PAL.orange, true));

/* a scalloped banner like an awning, with a darker layer behind */
function scalloped(c) {
  const t = T(c), W = 600, n = 8, r = W / n / 2, y1 = 96;
  const sc = (yb) => { let d = 'M0 0H' + W + 'V' + yb; for (let i = 0; i < n; i++) d += 'A' + f(r) + ' ' + f(r) + ' 0 0 1 ' + f(W - (i + 1) * 2 * r) + ' ' + yb; return d + 'Z'; };
  return S(0, 0, W, y1 + r + 12, path(sc(y1 + 12), t.d) + path(sc(y1), t.c) + rect(0, 0, W, 12, t.hi, { opacity: 0.6 }));
}
add('scalloped-awning', 'Scalloped awning banner, red', 'scalloped banner awning shop store cafe bakery header edge bunting title red', scalloped(PAL.red));

/* a title plate with chamfered corners and a gold inner line */
function plate(c) {
  const t = T(c), gd = T(GOLD), W = 580, H = 120, k = 24;
  const oct = (m, kk) => poly([[m + kk, m], [W - m - kk, m], [W - m, m + kk], [W - m, H - m - kk], [W - m - kk, H - m], [m + kk, H - m], [m, H - m - kk], [m, m + kk]]);
  return S(0, 0, W, H, path(oct(0, k), t.c) + path(oct(12, k - 8), 'none', { stroke: gd.c, 'stroke-width': 3, 'stroke-linejoin': 'round' }) +
    path(poly([[k, 0], [W - k, 0], [W - k - 6, 10], [k + 6, 10]]), t.hi, { opacity: 0.35 }));
}
add('plate-chamfer', 'Title plate with cut corners and a gold line, navy', 'title plate banner chamfered cut corners frame heading label gold line navy formal', plate(PAL.navy));

/* a label with a folded corner */
function curl(c) {
  const t = T(c), W = 520, H = 190, k = 52;
  return S(0, 0, W, H, path(poly([[0, 0], [W - k, 0], [W, k], [W, H], [0, H]]), t.c) + path(poly([[0, 0], [W - k, 0], [W - k + 9, 9], [0, 9]]), t.hi, { opacity: 0.4 }) +
    path(poly([[W - k, 0], [W - k, k], [W, k]]), t.d));
}

/* a crescent swoosh banner */
function swoosh(c) {
  const t = T(c), W = 600;
  return S(0, 5, W, 80, path('M0 80Q300 -70 600 80Q300 50 0 80Z', t.c));
}

/* variants of the best forms */
add('hanging-point-navy', 'Hanging banner on a rod with a pointed end, navy', 'hanging banner rod cord fabric vertical wall hanging pointed navy sign', hanging(PAL.navy, 'point'));
add('scroll-parchment-red', 'Parchment scroll banner with red rolls', 'scroll parchment banner rolled paper red rolls certificate proclamation title', scroll('#c8423f', PAPER));
add('folded-emerald', 'Folded ribbon banner, emerald', 'ribbon banner title header label emerald green classic swallowtail', folded({ c: PAL.emerald }));

/*__END__*/
module.exports = { pack: { id: 'gfx-banners', title: 'Banners & ribbons', group: 'design', tags: 'banner ribbon title header label' }, items };
