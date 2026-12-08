'use strict';
/* Frames, borders, corners & dividers: drawn for JustEdit (tools/illustrations/graphics/kit.js). The inside of every frame is left empty. */
const K = require('../kit');
const { svg, path, rect, circle, ellipse, g, poly, shade, mix, PAL, f, pt, polar, rad, stroke, smooth, rrect, around, tr, rot, line, circ } = K;

const items = [];
const add = (id, title, tags, s) => items.push({ id: 'gx-frm-' + id, title, tags, svg: s });

/* ---------- helpers ---------- */
const MX = (cx) => 'matrix(-1 0 0 1 ' + f(2 * cx) + ' 0)';
const MY = (cy) => 'matrix(1 0 0 -1 0 ' + f(2 * cy) + ')';
const MXY = (cx, cy) => 'matrix(-1 0 0 -1 ' + f(2 * cx) + ' ' + f(2 * cy) + ')';
/* one corner drawn at the top left, repeated into all four corners of a w x h frame */
const four = (body, w, h) => body + g(body, { transform: MX(w / 2) }) + g(body, { transform: MY(h / 2) }) + g(body, { transform: MXY(w / 2, h / 2) });
/* the same body reflected over the diagonal x = y (makes the second arm of a corner) */
const diag = (body) => g(body, { transform: 'matrix(0 1 1 0 0 0)' });
const leaf = (x, y, len, w, ang, fill, a) => path('M0 0Q' + f(len * 0.45) + ' ' + f(-w) + ' ' + f(len) + ' 0Q' + f(len * 0.45) + ' ' + f(w) + ' 0 0Z', fill, Object.assign({ transform: tr(x, y) + ' ' + rot(ang) }, a));
function spiral(cx, cy, r0, r1, a0, turns, n) {
  const p = [];
  for (let i = 0; i <= n; i++) { const t = i / n; p.push(polar(cx, cy, r0 + (r1 - r0) * t, a0 + turns * 360 * t)); }
  return p;
}
/* an arm that runs right and ends in a downward curl; returns { d, end } */
function curlArm(pts, r0, r1, turns) {
  const last = pts[pts.length - 1];
  const sp = spiral(last[0], last[1] + r0, r0, r1, -90, turns, Math.round(turns * 14));
  sp.shift();
  const all = pts.concat(sp);
  return { d: smooth(all, false), end: sp[sp.length - 1] };
}
/* the sine wave as cubic half waves: n halves of length h, amplitude A, first half goes up when sign is -1 */
function sineD(x0, y0, n, h, A, sign) {
  let d = 'M' + pt(x0, y0), s = sign;
  for (let i = 0; i < n; i++) { const dy = s * 4 * A / 3; d += 'c' + f(0.36 * h) + ' ' + f(dy) + ' ' + f(0.64 * h) + ' ' + f(dy) + ' ' + f(h) + ' 0'; s = -s; }
  return d;
}
/* rosette: ring of petals round a centre */
function rosette(cx, cy, r, c1, c2, n) {
  n = n || 8;
  return around(n, cx, cy, () => ellipse(cx, cy - r * 0.62, r * 0.27, r * 0.38, c1)) +
    circle(cx, cy, r * 0.42, c2) + circle(cx, cy, r * 0.22, c1);
}
/* a stepped (staircase) rectangle outline path */
function stepped(x, y, w, h, s, n) {
  const tl = [[x, y + n * s]];
  for (let i = 1; i <= n; i++) { tl.push([x + i * s, y + (n - i + 1) * s]); tl.push([x + i * s, y + (n - i) * s]); }
  const rx = (p) => [2 * x + w - p[0], p[1]], ry = (p) => [p[0], 2 * y + h - p[1]], rxy = (p) => [2 * x + w - p[0], 2 * y + h - p[1]];
  const pts = tl.concat(tl.slice().reverse().map(rx), tl.map(rxy), tl.slice().reverse().map(ry));
  return poly(pts);
}
/* a corner scroll drawn at the top left corner (0,0), arms along the top and left edges, about 140 units long */
function scroll(c, a, sw) {
  const a1 = curlArm([[14, 14], [34, 7], [70, 4], [100, 5], [118, 6]], 17, 3, 1.4);
  const a2 = curlArm([[22, 22], [44, 22], [62, 25], [70, 27]], 9, 2.5, 1.25);
  const one = stroke(a1.d, c, sw) + circle(a1.end[0], a1.end[1], sw * 0.75, c) + stroke(a2.d, c, sw * 0.7) + circle(a2.end[0], a2.end[1], sw * 0.6, c);
  return one + diag(one) + leaf(14, 14, 62, 13, 45, a) + circle(14, 14, 7.5, c);
}

const GOLD = PAL.gold, NAVY = PAL.navy;

/* ================= 1. Certificate double-line border with corner rosettes ================= */
const certRosette = (c, a, id, title) => {
  const W = 640, H = 460;
  let body = rect(10, 10, W - 20, H - 20, 'none', { stroke: c, 'stroke-width': 6, 'stroke-linejoin': 'round' }) +
    rect(26, 26, W - 52, H - 52, 'none', { stroke: c, 'stroke-width': 2 });
  const corner = circle(28, 28, 26, c) + rosette(28, 28, 22, a, shade(a, -14));
  const mid = (cx, cy) => circle(cx, cy, 11, c) + circle(cx, cy, 5, a);
  body += four(corner, W, H) + mid(W / 2, 18) + mid(W / 2, H - 18) + mid(18, H / 2) + mid(W - 18, H / 2);
  add(id, title, 'certificate border frame double line rosette award diploma formal gold navy', svg(W, H, body, '0 0 ' + W + ' ' + H));
};
certRosette(NAVY, GOLD, 'cert-rosette', 'Certificate border with corner rosettes');
certRosette(shade(PAL.red, -16), GOLD, 'cert-rosette-maroon', 'Certificate border with corner rosettes, maroon');


/* ================= 2. Guilloche wavy band border ================= */
(function () {
  const W = 668, H = 476, c = PAL.teal, bw = 40, off = 6, A = 12, P = 48, h = P / 2;
  const x0 = off + bw, nx = (W - 2 * x0) / h, ny = (H - 2 * x0) / h;
  const cy1 = off + bw / 2, cy2 = H - off - bw / 2, cx1 = off + bw / 2, cx2 = W - off - bw / 2;
  const dk = shade(c, -14);
  let b = '';
  [cy1, cy2].forEach(y => { b += stroke(sineD(x0, y, nx, h, A, -1), c, 3) + stroke(sineD(x0, y, nx, h, A, 1), dk, 3); });
  [cx1, cx2].forEach(x => { b += diag(stroke(sineD(x0, x, ny, h, A, -1), c, 3) + stroke(sineD(x0, x, ny, h, A, 1), dk, 3)); });
  b += rect(off, off, W - 2 * off, H - 2 * off, 'none', { stroke: c, 'stroke-width': 3 }) +
    rect(x0, x0, W - 2 * x0, H - 2 * x0, 'none', { stroke: c, 'stroke-width': 3 });
  const tile = (x, y) => rect(x, y, bw, bw, shade(c, 46), { stroke: c, 'stroke-width': 3 }) +
    around(12, x + bw / 2, y + bw / 2, () => ellipse(x + bw / 2, y + bw / 2 - 10, 3, 7.5, 'none', { stroke: c, 'stroke-width': 2 })) + circle(x + bw / 2, y + bw / 2, 4, c);
  b += tile(off, off) + tile(W - off - bw, off) + tile(off, H - off - bw) + tile(W - off - bw, H - off - bw);
  add('guilloche-band', 'Guilloche wavy band border', 'guilloche border band wave woven certificate banknote security frame teal interlaced', svg(W, H, b, '0 0 ' + W + ' ' + H));
})();

/* ================= 3. Art deco frame ================= */
(function () {
  const W = 640, H = 460, c = GOLD, ink = NAVY, x = 10, y = 10, d = 16;
  let b = path(stepped(x, y, W - 20, H - 20, 14, 3), 'none', { stroke: c, 'stroke-width': 6, 'stroke-linejoin': 'miter' }) +
    path(stepped(x + d, y + d, W - 20 - 2 * d, H - 20 - 2 * d, 14, 3), 'none', { stroke: c, 'stroke-width': 2, 'stroke-linejoin': 'miter' });
  const fan = (r) => {
    let s = path('M' + pt(-r, 0) + 'A' + f(r) + ' ' + f(r) + ' 0 0 0 ' + pt(r, 0) + 'Z', c);
    for (let i = 1; i < 8; i++) { const p = polar(0, 0, r, i * 22.5); s += line(0, 0, p[0], p[1], ink, 2, {}); }
    s += path('M' + pt(-r * 0.4, 0) + 'A' + f(r * 0.4) + ' ' + f(r * 0.4) + ' 0 0 0 ' + pt(r * 0.4, 0) + 'Z', ink);
    s += path('M' + pt(-r * 0.2, 0) + 'A' + f(r * 0.2) + ' ' + f(r * 0.2) + ' 0 0 0 ' + pt(r * 0.2, 0) + 'Z', c);
    return s + rect(-r - 12, -3.5, 2 * r + 24, 7, c);
  };
  const ix = x + d, iy = y + d;
  b += g(fan(44), { transform: tr(W / 2, iy) }) + g(fan(44), { transform: tr(W / 2, H - iy) + ' ' + rot(180) }) +
    g(fan(44), { transform: tr(ix, H / 2) + ' ' + rot(-90) }) + g(fan(44), { transform: tr(W - ix, H / 2) + ' ' + rot(90) });
  /* a short double rule each side of the fans */
  add('art-deco-fan', 'Art deco frame with fans and stepped corners', 'art deco frame border gatsby gold stepped corners fan 1920s elegant invitation certificate', svg(W, H, b, '0 0 ' + W + ' ' + H));
})();

/* ================= 4. Classic gold frame with corner flourishes ================= */
(function () {
  const W = 640, H = 460, c = GOLD, d = shade(c, -16);
  let b = rect(8, 8, W - 16, H - 16, 'none', { stroke: c, 'stroke-width': 8, 'stroke-linejoin': 'round' }) +
    rect(26, 26, W - 52, H - 52, 'none', { stroke: d, 'stroke-width': 2 });
  b += four(g(scroll(d, c, 4.2), { transform: tr(28, 28) + ' scale(1.05)' }), W, H);
  add('gold-flourish', 'Classic gold frame with corner flourishes', 'gold frame border flourish scroll corner classic wedding invitation certificate ornate', svg(W, H, b, '0 0 ' + W + ' ' + H));
})();

/* ================= 6. Simple line-art corner ================= */
(function () {
  const c = PAL.teal;
  const b = stroke('M4 190V24Q4 4 24 4H190', c, 4) + stroke('M22 190V40Q22 22 40 22H190', c, 1.8) +
    path(poly([[40, 40], [48, 48], [40, 56], [32, 48]]), c) + circle(70, 13, 3, c) + circle(13, 70, 3, c) + circle(100, 13, 2, c) + circle(13, 100, 2, c);
  add('line-corner', 'Simple line-art corner', 'corner line simple minimal border bracket modern clean single corner piece', svg(200, 200, b));
})();

/* ================= 7. Geometric corner ================= */
(function () {
  const c = PAL.indigo, a = PAL.coral;
  const L = (len, t, o, fill) => path('M' + pt(o, o) + 'H' + f(o + len) + 'V' + f(o + t) + 'H' + f(o + t) + 'V' + f(o + len) + 'H' + f(o) + 'Z', fill);
  let b = L(194, 24, 3, c) + L(150, 10, 38, a) + L(116, 10, 56, c) + L(86, 6, 74, a);
  b += path(poly([[3, 3], [27, 3], [3, 27]]), shade(c, -16));
  [102, 128, 154, 180].forEach(p => { b += path(poly([[p, 15], [p + 8, 6], [p + 16, 15], [p + 8, 24]]), shade(c, 10)) + path(poly([[15, p], [6, p + 8], [15, p + 16], [24, p + 8]]), shade(c, 10)); });
  add('geometric-corner', 'Geometric corner with stepped bars', 'corner geometric modern bars stepped border memphis bold single corner piece indigo', svg(200, 200, b));
})();

/* ================= 8. Mandala quarter corner ================= */
(function () {
  const c = PAL.violet, a = PAL.gold;
  const arc = (r) => 'M' + pt(r, 0) + 'A' + f(r) + ' ' + f(r) + ' 0 0 1 ' + pt(0, r);
  const ring = (n, r, len, w, fill, stk) => { let s = ''; for (let i = 0; i < n; i++) { const ang = (i + 0.5) * 90 / n; const p = polar(0, 0, r, ang); s += leaf(p[0], p[1], len, w, ang, fill, stk); } return s; };
  let b = path('M0 0H30A30 30 0 0 1 0 30Z', c) + ring(5, 34, 32, 9, a) + stroke(arc(72), c, 3) +
    ring(8, 76, 34, 8, 'none', { stroke: c, 'stroke-width': 2.4 }) + ring(8, 76, 22, 4, c) + stroke(arc(118), c, 2);
  for (let i = 0; i < 14; i++) { const p = polar(0, 0, 124, (i + 0.5) * 90 / 14); b += circle(p[0], p[1], 3.4, a); }
  b += ring(7, 134, 40, 11, c) + ring(7, 134, 24, 5, a) + stroke(arc(186), a, 3) + stroke(arc(196), c, 1.8);
  for (let i = 0; i < 22; i++) { const p = polar(0, 0, 208, (i + 0.5) * 90 / 22); b += circle(p[0], p[1], 2.4, c); }
  add('mandala-corner', 'Mandala quarter corner', 'mandala corner ornament rangoli quarter circle indian boho decorative single corner piece violet gold', svg(220, 220, b, '-3 -3 226 226'));
})();

/* ================= 9. Four corner set ================= */
(function () {
  const W = 640, H = 460, c = PAL.emerald;
  const one = stroke('M4 70V22Q4 4 22 4H70', c, 4) + stroke('M18 56V30Q18 18 30 18H56', c, 2) + circle(36, 36, 5, c);
  add('four-corners', 'Four line corners set', 'corners four set frame border brackets photo corners minimal green simple', svg(W, H, four(g(one, { transform: tr(8, 8) }), W, H)));
})();

/* ---------- shape helpers ---------- */
const arch = (x, y, w, h) => 'M' + pt(x, y + h) + 'V' + f(y + w / 2) + 'A' + f(w / 2) + ' ' + f(w / 2) + ' 0 0 1 ' + pt(x + w, y + w / 2) + 'V' + f(y + h) + 'Z';
const PAPER = '#fffaf0';
const TERRA = mix(PAL.coral, PAL.brown, 0.45);

/* ================= 10. Scalloped frame ================= */
const scalloped = (c, a, id, title) => {
  const W = 640, H = 480, s = 40, r = 21;
  let b = rect(s / 2, s / 2, W - s, H - s, c);
  let dots = '';
  const put = (x, y) => { b += circle(x, y, r, c); dots += circle(x, y, 4.5, '#ffffff', { opacity: 0.9 }); };
  for (let i = 0; i < W / s; i++) { put(s / 2 + i * s, s / 2); put(s / 2 + i * s, H - s / 2); }
  for (let j = 1; j < H / s - 1; j++) { put(s / 2, s / 2 + j * s); put(W - s / 2, s / 2 + j * s); }
  b += dots + rect(58, 58, W - 116, H - 116, PAPER, { rx: 10 }) + rect(58, 58, W - 116, H - 116, 'none', { rx: 10, stroke: shade(c, -12), 'stroke-width': 3 });
  add(id, title, 'scalloped frame border bunting cute pink photo invitation baby shower bakery menu edge', svg(W, H, b));
};
scalloped(PAL.pink, 0, 'scalloped', 'Scalloped frame');
scalloped(PAL.teal, 0, 'scalloped-teal', 'Scalloped frame, teal');


/* ================= 11. Rounded double-line frame ================= */
(function () {
  const W = 640, H = 460, c = PAL.coral;
  let b = path(rrect(5, 5, W - 10, H - 10, 44), 'none', { stroke: c, 'stroke-width': 6 }) + path(rrect(22, 22, W - 44, H - 44, 30), 'none', { stroke: shade(c, -10), 'stroke-width': 2 });
  [[40, 40], [W - 40, 40], [40, H - 40], [W - 40, H - 40]].forEach(p => { b += circle(p[0], p[1], 4.5, c); });
  add('rounded-double', 'Rounded double-line frame', 'rounded frame double line border simple modern card invitation photo coral', svg(W, H, b));
})();

/* ================= 12. Stitched dashed frame ================= */
(function () {
  const W = 640, H = 460, c = PAL.blue;
  const b = path(rrect(0, 0, W, H, 40), c) + path(rrect(36, 36, W - 72, H - 72, 16), PAPER) +
    path(rrect(36, 36, W - 72, H - 72, 16), 'none', { stroke: shade(c, -14), 'stroke-width': 3 }) +
    path(rrect(17, 17, W - 34, H - 34, 26), 'none', { stroke: '#ffffff', 'stroke-width': 3.4, 'stroke-dasharray': '11 8', 'stroke-linecap': 'round' });
  add('stitched', 'Stitched patch frame', 'stitched frame dashed stitch patch denim label craft sewing border badge blue', svg(W, H, b));
})();

/* ================= 13. Boho arch frame ================= */
const boho = (c, a, id, title) => {
  const W = 420, H = 560;
  const b = path(arch(0, 0, W, H), c) + path(arch(34, 34, W - 68, H - 68), PAPER) +
    path(arch(14, 14, W - 28, H - 28), 'none', { stroke: '#ffffff', 'stroke-width': 3, opacity: 0.85 }) +
    path(arch(34, 34, W - 68, H - 68), 'none', { stroke: shade(c, -12), 'stroke-width': 3 });
  add(id, title, 'arch frame boho window doorway terracotta wedding invitation photo trendy neutral', svg(W, H, b));
};
boho(TERRA, TERRA, 'boho-arch', 'Boho arch frame');
boho(mix(PAL.green, '#9aa88a', 0.55), 0, 'boho-arch-sage', 'Boho arch frame, sage');


/* ================= 14. Nested arches ================= */
const nested = (c, id, title) => {
  const W = 420, H = 560;
  const b = path(arch(0, 0, W, H), shade(c, -22)) + path(arch(28, 28, W - 56, H - 56), shade(c, -6)) + path(arch(56, 56, W - 112, H - 112), shade(c, 14)) +
    path(arch(84, 84, W - 168, H - 168), PAPER);
  add(id, title, 'nested arches rainbow arch frame boho layered neutral tan baby nursery wedding photo', svg(W, H, b));
};
nested(PAL.tan, 'nested-arches', 'Nested arches frame');
nested(mix(PAL.green, '#9aa88a', 0.5), 'nested-arches-sage', 'Nested arches frame, sage');


/* ================= 15. Circle frame with leaf wreath ================= */
(function () {
  const S = 400, C = 200, R = 150, c = PAL.emerald, a = PAL.coral;
  let b = circle(C, C, R, 'none', { stroke: shade(c, -14), 'stroke-width': 3 });
  const n = 22;
  for (let i = 0; i < n; i++) {
    const th = i * 360 / n - 90, p = polar(C, C, R, th), tan = th + 90;
    b += leaf(p[0], p[1], 40, 10.5, tan - 38, c) + leaf(p[0], p[1], 40, 10.5, tan + 38, shade(c, 12));
  }
  for (let i = 0; i < 11; i++) { const p = polar(C, C, R, i * 360 / 11 - 90 + 360 / 22); b += circle(p[0], p[1], 5.5, a); }
  add('leaf-wreath-circle', 'Circle frame with leaf wreath', 'wreath circle frame leaf leaves round laurel nature wedding botanical green berries photo', svg(S, S, b));
})();

/* ================= 16. Hexagon frame ================= */
(function () {
  const R = 205, cx = 219, cy = 198, c = PAL.indigo;
  const hex = (r) => K.ngon(cx, cy, 6, r, 0);
  let b = path(hex(R), 'none', { stroke: c, 'stroke-width': 8, 'stroke-linejoin': 'round' }) + path(hex(R - 22), 'none', { stroke: shade(c, 8), 'stroke-width': 2.4, 'stroke-linejoin': 'round' });
  for (let i = 0; i < 6; i++) { const p = polar(cx, cy, R, i * 60); b += circle(p[0], p[1], 12, c) + circle(p[0], p[1], 5, '#ffffff'); }
  add('hexagon', 'Hexagon frame', 'hexagon frame six sided border geometric tech honeycomb photo badge indigo', svg(438, 396, b));
})();

/* ================= 17. Octagonal label frame ================= */
(function () {
  const r = 205, cx = 190, cy = 190, c = NAVY, a = GOLD;
  const oct = (rr) => K.ngon(cx, cy, 8, rr, -22.5);
  const b = path(oct(r), c) + path(oct(r - 16), 'none', { stroke: a, 'stroke-width': 3 }) + path(oct(r - 26), PAPER);
  add('octagon-label', 'Octagonal label frame', 'octagon label frame stop sign badge seal vintage navy gold sticker border', svg(380, 380, b, '0 0 380 380'));
})();

/* ================= 18. Ticket frame with notched sides ================= */
const ticket = (c, id, title) => {
  const W = 640, H = 300, r = 18, n = 24, m = H / 2;
  const d = 'M' + f(r) + ' 0H' + f(W - r) + 'A' + r + ' ' + r + ' 0 0 0 ' + pt(W, r) + 'V' + f(m - n) + 'A' + n + ' ' + n + ' 0 0 0 ' + pt(W, m + n) + 'V' + f(H - r) +
    'A' + r + ' ' + r + ' 0 0 0 ' + pt(W - r, H) + 'H' + f(r) + 'A' + r + ' ' + r + ' 0 0 0 ' + pt(0, H - r) + 'V' + f(m + n) + 'A' + n + ' ' + n + ' 0 0 0 ' + pt(0, m - n) + 'V' + f(r) + 'A' + r + ' ' + r + ' 0 0 0 ' + pt(r, 0) + 'Z';
  const b = path(d, c) + path(rrect(30, 30, W - 60, H - 60, 8), PAPER) +
    stroke('M' + f(W - 170) + ' 30V' + f(H - 30), c, 3, { 'stroke-dasharray': '3 9' });
  add(id, title, 'ticket frame admit event coupon stub notched cinema concert raffle voucher coral', svg(W, H, b));
};
ticket(PAL.coral, 'ticket', 'Ticket frame with notched sides');
ticket(NAVY, 'ticket-navy', 'Ticket frame with notched sides, navy');


/* ================= 19. Postage stamp frame ================= */
(function () {
  const W = 432, H = 528, p = 24, r = 8, c = PAL.teal;
  let d = 'M0 0';
  for (let i = 0; i < W / p; i++) d += 'H' + f(i * p + (p - 2 * r) / 2) + 'a' + r + ' ' + r + ' 0 0 0 ' + f(2 * r) + ' 0';
  d += 'H' + f(W);
  for (let i = 0; i < H / p; i++) d += 'V' + f(i * p + (p - 2 * r) / 2) + 'a' + r + ' ' + r + ' 0 0 0 0 ' + f(2 * r);
  d += 'V' + f(H);
  for (let i = W / p - 1; i >= 0; i--) d += 'H' + f(i * p + (p + 2 * r) / 2) + 'a' + r + ' ' + r + ' 0 0 0 ' + f(-2 * r) + ' 0';
  d += 'H0';
  for (let i = H / p - 1; i >= 0; i--) d += 'V' + f(i * p + (p + 2 * r) / 2) + 'a' + r + ' ' + r + ' 0 0 0 0 ' + f(-2 * r);
  d += 'Z';
  const inner = rect(40, 40, W - 80, H - 80, 'none', { stroke: c, 'stroke-width': 3 });
  const b = path(d + 'M40 40V' + f(H - 40) + 'H' + f(W - 40) + 'V40Z', '#1f2430', { opacity: 0.16, transform: tr(5, 6), 'fill-rule': 'evenodd' }) + path(d + 'M40 40V' + f(H - 40) + 'H' + f(W - 40) + 'V40Z', mix(c, '#ffffff', 0.86), { 'fill-rule': 'evenodd' }) +
    path(d, 'none', { stroke: c, 'stroke-width': 2 }) + inner;
  add('postage-stamp', 'Postage stamp frame', 'postage stamp frame perforated edge mail vintage post stamp border travel photo', svg(W + 8, H + 8, b, '-2 -2 ' + (W + 10) + ' ' + (H + 10)));
})();

/* ================= 20. Polaroid frame ================= */
(function () {
  const W = 400, H = 480, c = PAL.teal, card = rrect(0, 0, W, H, 8), win = 'M28 28H' + f(W - 28) + 'V' + f(H - 110) + 'H28Z';
  const b = path(rrect(11, 14, W, H, 8) + win, '#1f2430', { opacity: 0.09, 'fill-rule': 'evenodd' }) +
    path(rrect(6, 8, W, H, 8) + win, '#1f2430', { opacity: 0.16, 'fill-rule': 'evenodd' }) +
    path(card + win, '#fbf5e6', { 'fill-rule': 'evenodd' }) + path(card, 'none', { stroke: '#cfc4ad', 'stroke-width': 2 }) + path(win, 'none', { stroke: '#bdb39d', 'stroke-width': 2 }) +
    rect(W / 2 - 60, -14, 120, 34, c, { opacity: 0.85, transform: rot(-3, W / 2, 3) });
  add('polaroid', 'Polaroid instant photo frame', 'polaroid instant photo frame snapshot picture memory scrapbook tape wedding gallery', svg(W + 20, H + 34, b, '-2 -22 ' + (W + 20) + ' ' + (H + 40)));
})();

/* ---------- moulding helpers ---------- */
/* four mitred bars between a rectangle and the same rectangle inset by t, lit from the top left */
function bevel(x, y, w, h, t, cT, cL, cR, cB) {
  const xi = x + t, yi = y + t, xo = x + w, yo = y + h, xe = xo - t, ye = yo - t;
  const P = (pts, c) => path(poly(pts), c, { stroke: c, 'stroke-width': 0.8, 'stroke-linejoin': 'round' });
  return P([[x, y], [xo, y], [xe, yi], [xi, yi]], cT) + P([[x, y], [xi, yi], [xi, ye], [x, yo]], cL) +
    P([[xo, y], [xo, yo], [xe, ye], [xe, yi]], cR) + P([[x, yo], [xi, ye], [xe, ye], [xo, yo]], cB);
}
/* a plain wooden frame with a little grain */
function woodFrame(W, H, t, c) {
  let b = bevel(0, 0, W, H, t, shade(c, 10), shade(c, 3), shade(c, -9), shade(c, -16));
  const gr = shade(c, -20);
  [0.33, 0.66].forEach(k => {
    b += line(t + 6, t * k, W - t - 6, t * k, gr, 1.4, { opacity: 0.35 }) + line(t * k, t + 6, t * k, H - t - 6, gr, 1.4, { opacity: 0.3 }) +
      line(t + 6, H - t * k, W - t - 6, H - t * k, gr, 1.4, { opacity: 0.35 }) + line(W - t * k, t + 6, W - t * k, H - t - 6, gr, 1.4, { opacity: 0.3 });
  });
  return b;
}
/* points spaced evenly along an ellipse by arc length */
function ellipsePts(cx, cy, rx, ry, n) {
  const N = 2000, pts = [], cum = [0];
  for (let i = 0; i <= N; i++) { const a = i / N * 2 * Math.PI; pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); if (i) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); }
  const total = cum[N], out = []; let j = 0;
  for (let k = 0; k < n; k++) { const target = total * k / n; while (cum[j + 1] < target) j++; out.push(pts[j]); }
  return out;
}

/* ================= 21. Film strip frame ================= */
(function () {
  const W = 640, H = 460, c = shade(NAVY, -12);
  let d = 'M0 0H' + W + 'V' + H + 'H0Z' + 'M26 58V' + (H - 58) + 'H' + (W - 26) + 'V58Z';
  for (let i = 0; i < 16; i++) { const x = 9 + i * 40; d += rrectD(x, 15, 22, 28, 5) + rrectD(x, H - 43, 22, 28, 5); }
  function rrectD(x, y, w, h, r) { return rrect(x, y, w, h, r); }
  const b = path(d, c, { 'fill-rule': 'evenodd' }) + rect(26, 58, W - 52, H - 116, 'none', { stroke: shade(c, 22), 'stroke-width': 2 });
  add('filmstrip', 'Film strip frame', 'film strip frame movie cinema 35mm negative photo reel border sprocket video', svg(W, H, b));
})();

/* ================= 22. Chalkboard with wooden frame ================= */
(function () {
  const W = 640, H = 460, t = 30, c = PAL.brown, bd = shade(PAL.green, -22);
  let b = woodFrame(W, H, t, c) + rect(t, t, W - 2 * t, H - 2 * t, bd);
  b += rect(t, t, W - 2 * t, 5, '#000000', { opacity: 0.22 }) + rect(t, t, 5, H - 2 * t, '#000000', { opacity: 0.14 });
  b += ellipse(210, 150, 130, 70, '#ffffff', { opacity: 0.035 }) + ellipse(430, 290, 150, 80, '#ffffff', { opacity: 0.03 });
  b += rect(t + 18, t + 18, W - 2 * t - 36, H - 2 * t - 36, 'none', { stroke: '#ffffff', 'stroke-width': 2.4, opacity: 0.45, rx: 4 });
  b += path('M' + pt(t + 6, H - t - 18) + 'H' + f(W - t - 6), 'none', { stroke: '#ffffff', 'stroke-width': 8, opacity: 0.05 });
  add('chalkboard', 'Chalkboard with wooden frame', 'chalkboard blackboard wooden frame menu school classroom cafe sign slate board chalk', svg(W, H, b));
})();

/* ================= 23. Cork board with wooden frame ================= */
(function () {
  const W = 640, H = 460, t = 30, c = shade(PAL.brown, 6), cork = shade(PAL.tan, -8);
  let b = woodFrame(W, H, t, c) + rect(t, t, W - 2 * t, H - 2 * t, cork);
  const rnd = K.rng(11);
  for (let i = 0; i < 110; i++) {
    const x = t + 4 + rnd() * (W - 2 * t - 8), y = t + 4 + rnd() * (H - 2 * t - 8), r = 1.3 + rnd() * 2.6;
    b += ellipse(x, y, r * 1.25, r, rnd() > 0.5 ? shade(cork, -13) : shade(cork, 11), { opacity: 0.8 });
  }
  b += rect(t, t, W - 2 * t, 6, '#000000', { opacity: 0.2 }) + rect(t, t, 6, H - 2 * t, '#000000', { opacity: 0.12 });
  add('corkboard', 'Cork board with wooden frame', 'cork board bulletin notice board pin up wooden frame office classroom announcements memo', svg(W, H, b));
})();

/* ================= 24. Gallery picture frame with bevelled moulding ================= */
function galleryFrame(c, mat, id, title, tags) {
  const W = 600, H = 460;
  let b = bevel(0, 0, W, H, 20, shade(c, 12), shade(c, 5), shade(c, -9), shade(c, -15));
  b += path('M20 20H' + (W - 20) + 'V' + (H - 20) + 'H20ZM34 34V' + (H - 34) + 'H' + (W - 34) + 'V34Z', c, { 'fill-rule': 'evenodd' });
  b += rect(20, 20, W - 40, 4, shade(c, 18), { opacity: 0.7 }) + rect(20, 20, 4, H - 40, shade(c, 12), { opacity: 0.6 });
  b += bevel(34, 34, W - 68, H - 68, 18, shade(c, -16), shade(c, -9), shade(c, 6), shade(c, 11));
  /* mat with a window */
  const m = 52, w2 = 74;
  b += path('M' + pt(m, m) + 'H' + f(W - m) + 'V' + f(H - m) + 'H' + f(m) + 'Z' + 'M' + pt(w2, w2) + 'V' + f(H - w2) + 'H' + f(W - w2) + 'V' + f(w2) + 'Z', mat, { 'fill-rule': 'evenodd' });
  b += bevel(w2 - 3, w2 - 3, W - 2 * w2 + 6, H - 2 * w2 + 6, 3, shade(mat, -10), shade(mat, -6), shade(mat, 0), shade(mat, 0)).replace(/$/, '');
  add(id, title, tags, svg(W, H, b));
}
galleryFrame(PAL.gold, PAPER, 'gallery-gold', 'Gallery picture frame, gold', 'picture frame gallery gold moulding bevelled mat photo art print certificate wall classic');
galleryFrame(shade(PAL.brown, 8), '#f3efe6', 'gallery-walnut', 'Gallery picture frame, walnut', 'picture frame gallery walnut wood moulding bevelled mat photo art print wall brown');

/* ================= 25. Mirror-style oval frame ================= */
(function () {
  const W = 420, H = 560, cx = W / 2, cy = H / 2, c = PAL.gold;
  let b = ellipse(cx, cy, W / 2, H / 2, shade(c, -16)) + ellipse(cx, cy, W / 2 - 8, H / 2 - 8, c) + ellipse(cx, cy, W / 2 - 34, H / 2 - 34, shade(c, 12));
  ellipsePts(cx, cy, W / 2 - 21, H / 2 - 21, 40).forEach(p => { b += circle(p[0], p[1], 5.6, shade(c, -16)) + circle(p[0] - 1.2, p[1] - 1.2, 2.4, shade(c, 24)); });
  b += ellipse(cx, cy, W / 2 - 40, H / 2 - 40, shade(c, -22));
  const gl = mix(PAL.sky, '#ffffff', 0.82), rx = W / 2 - 46, ry = H / 2 - 46;
  b += ellipse(cx, cy, rx, ry, gl);
  b += '<clipPath id="mir"><ellipse cx="' + cx + '" cy="' + cy + '" rx="' + f(rx) + '" ry="' + f(ry) + '"/></clipPath>' +
    g(path('M60 470L200 70H250L110 470Z', '#ffffff', { opacity: 0.7 }) + path('M280 500L350 320H372L302 500Z', '#ffffff', { opacity: 0.55 }), { 'clip-path': 'url(#mir)' });
  add('mirror-oval', 'Mirror-style oval frame', 'mirror oval frame ornate gold beaded vanity portrait elegant wedding photo vintage glass', svg(W, H, b));
})();

/* ---------- dividers: drawn around the centre (0,0), the right half is mirrored to the left ---------- */
const sym = (half) => half + g(half, { transform: 'matrix(-1 0 0 1 0 0)' });
const place = (W, H, body) => g(body, { transform: tr(W / 2, H / 2) });

/* ================= 26. Flourish divider with a centre ornament ================= */
(function () {
  const W = 600, H = 96, c = PAL.indigo, a = GOLD;
  const lo = curlArm([[22, 0], [40, 6], [66, 11], [92, 12], [112, 12]], 17, 3, 1.5);
  const arm = stroke(lo.d, c, 3.4) + circle(lo.end[0], lo.end[1], 2.8, c);
  const half = arm + g(arm, { transform: 'matrix(1 0 0 -1 0 0)' }) + stroke('M140 0H286', c, 2.6) + circle(292, 0, 4, c);
  const centre = path(poly([[0, -15], [11, 0], [0, 15], [-11, 0]]), c) + path(poly([[0, -7], [5, 0], [0, 7], [-5, 0]]), a);
  add('flourish-divider', 'Flourish divider with centre ornament', 'divider flourish ornament rule separator swirl wedding invitation certificate elegant line break navy gold', svg(W, H, place(W, H, sym(half) + centre)));
})();

/* ================= 27. Diamond divider ================= */
(function () {
  const W = 600, H = 40, c = PAL.teal, a = PAL.gold;
  const dia = (x, r, fill) => path(poly([[x, -r], [x + r, 0], [x, r], [x - r, 0]]), fill);
  const half = stroke('M46 0H292', c, 3) + circle(296, 0, 4, c) + dia(30, 8, a);
  const centre = dia(0, 18, c) + dia(0, 9, a);
  add('diamond-divider', 'Diamond divider', 'divider diamond rule line separator section break simple elegant teal gold', svg(W, H, place(W, H, sym(half) + centre)));
})();

/* ================= 28. Dotted divider ================= */
(function () {
  const W = 600, H = 28, c = PAL.coral;
  let b = '';
  const n = 12; /* dots each side */
  for (let i = 0; i < n; i++) { const x = 34 + i * 22.4, r = 2.6 + 3.2 * (1 - i / (n - 1)); b += circle(x, 0, r, c) + circle(-x, 0, r, c); }
  b += circle(0, 0, 11, c) + circle(0, 0, 5, '#ffffff');
  add('dotted-divider', 'Dotted divider', 'divider dotted dots rule separator pearls beads line break playful coral', svg(W, H, place(W, H, b)));
})();

/* ================= 29. Wave divider ================= */
(function () {
  const W = 606, H = 46, c = PAL.blue, P = 60, h = P / 2, n = 600 / h;
  const b = stroke(sineD(3, 12, n, h, 8, -1), c, 5) + stroke(sineD(3, 34, n, h, 8, -1), shade(c, 14), 5);
  add('wave-divider', 'Double wave divider', 'divider wave wavy rule separator sea water ripple line break blue', svg(W, H, b));
})();

/* ================= 30. Double rule with centre dot ================= */
(function () {
  const W = 600, H = 28, c = PAL.coral;
  const half = path('M24 -5H292', 'none', { stroke: c, 'stroke-width': 4, 'stroke-linecap': 'round' }) + path('M24 5H292', 'none', { stroke: c, 'stroke-width': 1.8, 'stroke-linecap': 'round' });
  const centre = circle(0, 0, 12, c) + circle(0, 0, 6, '#ffffff') + circle(0, 0, 2.6, c);
  add('double-rule-dot', 'Double rule divider with centre dot', 'divider double rule line separator classic newspaper dot centre simple book chapter coral', svg(W, H, place(W, H, sym(half) + centre)));
})();

/* ================= 31. Leafy vine divider ================= */
(function () {
  const W = 640, H = 70, c = PAL.emerald, a = PAL.coral;
  const h = 40, A = 8;
  let half = stroke(sineD(0, 0, 7, h, A, -1), shade(c, -14), 3);
  const slope = Math.atan(A * Math.PI / h * 1.0) * 180 / Math.PI;
  for (let k = 1; k <= 7; k++) {
    const x = k * h - (k === 7 ? 0 : 0), tan = (k % 2 ? 1 : -1) * 32;
    const y = 0; /* nodes are on the axis */
    if (k < 7) half += leaf(x, y, 32, 8, tan - 44, k % 2 ? c : shade(c, 10)) + leaf(x, y, 32, 8, tan + 44, k % 2 ? shade(c, 10) : c);
  }
  half += circle(280, 0, 5, a) + leaf(280, 0, 26, 7, -26, c) + leaf(280, 0, 26, 7, 26, shade(c, 10));
  const centre = rosette(0, 0, 18, a, shade(a, -14), 8);
  add('vine-divider', 'Leafy vine divider', 'divider vine leaves leaf botanical rule separator nature wedding green floral line break', svg(W, H, place(W, H, sym(half) + centre), '0 0 ' + W + ' ' + H));
})();

/* ================= 32. Art deco divider ================= */
(function () {
  const W = 600, H = 66, c = GOLD, ink = NAVY;
  const dia = (x, r, fill) => path(poly([[x, -r], [x + r, 0], [x, r], [x - r, 0]]), fill);
  const half = stroke('M40 0H292', c, 3) + stroke('M62 -8H250', c, 2) + stroke('M62 8H250', c, 2) + dia(40, 7, ink) + rect(286, -6, 12, 12, c);
  const centre = path('M-30 0A30 30 0 0 1 30 0Z', c, { transform: tr(0, 0) }) + path('M-30 0A30 30 0 0 0 30 0Z', ink) + path('M-14 0A14 14 0 0 1 14 0Z', ink) + path('M-14 0A14 14 0 0 0 14 0Z', c);
  add('deco-divider', 'Art deco divider', 'divider art deco rule separator gold gatsby 1920s elegant line break fan diamond invitation', svg(W, H, place(W, H, sym(half) + centre)));
})();

/* ================= 33. Simple line with star ================= */
(function () {
  const W = 600, H = 36, c = PAL.indigo, a = PAL.gold;
  const half = stroke('M26 0H292', c, 3) + circle(296, 0, 3.6, c);
  add('star-divider', 'Simple line divider with star', 'divider line star rule separator simple clean award review rating section break indigo', svg(W, H, place(W, H, sym(half) + path(K.star(0, 0, 5, 16, 6.8, -90), a))));
})();

/* ---------- more helpers ---------- */
/* evenly spaced stations along a rounded rectangle path: [{ x, y, a }] with a = direction of travel in degrees (clockwise) */
function rrStations(x, y, w, h, r, step) {
  const segs = [
    { len: w - 2 * r, at: (t) => [x + r + t, y, 0] },
    { len: Math.PI * r / 2, at: (t) => { const a = -90 + t / r * 180 / Math.PI; const p = polar(x + w - r, y + r, r, a); return [p[0], p[1], a + 90]; } },
    { len: h - 2 * r, at: (t) => [x + w, y + r + t, 90] },
    { len: Math.PI * r / 2, at: (t) => { const a = t / r * 180 / Math.PI; const p = polar(x + w - r, y + h - r, r, a); return [p[0], p[1], a + 90]; } },
    { len: w - 2 * r, at: (t) => [x + w - r - t, y + h, 180] },
    { len: Math.PI * r / 2, at: (t) => { const a = 90 + t / r * 180 / Math.PI; const p = polar(x + r, y + h - r, r, a); return [p[0], p[1], a + 90]; } },
    { len: h - 2 * r, at: (t) => [x, y + h - r - t, 270] },
    { len: Math.PI * r / 2, at: (t) => { const a = 180 + t / r * 180 / Math.PI; const p = polar(x + r, y + r, r, a); return [p[0], p[1], a + 90]; } }
  ];
  const total = segs.reduce((s, q) => s + q.len, 0), n = Math.round(total / step), st = total / n, out = [];
  for (let i = 0; i < n; i++) {
    let d = i * st, k = 0;
    while (k < segs.length - 1 && d > segs[k].len) { d -= segs[k].len; k++; }
    const p = segs[k].at(d); out.push({ x: p[0], y: p[1], a: p[2] });
  }
  return out;
}
/* a leaf as an absolute path (so many leaves of one colour can share one path element) */
function leafD(x, y, len, w, ang) {
  const c = Math.cos(rad(ang)), s = Math.sin(rad(ang));
  const P = (u, v) => pt(x + u * c - v * s, y + u * s + v * c);
  return 'M' + pt(x, y) + 'Q' + P(len * 0.45, -w) + ' ' + P(len, 0) + 'Q' + P(len * 0.45, w) + ' ' + pt(x, y) + 'Z';
}
const sineSeg = (n, h, A, sign) => { let d = '', s = sign; for (let i = 0; i < n; i++) { const dy = s * 4 * A / 3; d += 'c' + f(0.36 * h) + ' ' + f(dy) + ' ' + f(0.64 * h) + ' ' + f(dy) + ' ' + f(h) + ' 0'; s = -s; } return d; };

/* ================= 34. Greek key border strip ================= */
(function () {
  const s = 9, n = 11, c = PAL.indigo, W = 6 * s * n, H = 5 * s;
  let d = '';
  for (let i = 0; i < n; i++) { const x = i * 6 * s; d += 'M' + pt(x, H) + 'V0H' + f(x + 5 * s) + 'V' + f(4 * s) + 'H' + f(x + 2 * s) + 'V' + f(2 * s) + 'H' + f(x + 3 * s) + 'M' + pt(x, H) + 'H' + f(x + 6 * s); }
  d += 'M' + pt(W, H) + 'V0';
  const b = path(d, 'none', { stroke: c, 'stroke-width': s / 2, 'stroke-linecap': 'butt', 'stroke-linejoin': 'miter' });
  add('greek-key', 'Greek key border strip', 'greek key meander border strip pattern band classic roman certificate trim divider navy', svg(W, H, b, '-2.3 -2.3 ' + f(W + 4.6) + ' ' + f(H + 4.6)));
})();

/* ================= 35. Paisley (mehndi style) border strip ================= */
(function () {
  const W = 640, H = 120, c = PAL.violet, a = PAL.gold;
  const body = 'M0 40C-34 40-40-6-14-26C0-36 20-44 34-52C28-34 36-22 36-4C36 24 22 40 0 40Z';
  const paisley = (x, y, flip) => g(
    path(body, c) + path(body, a, { transform: 'translate(2 6) scale(0.66)' }) + path(body, c, { transform: 'translate(3 12) scale(0.36)' }) +
    circle(-3, 22, 3.2, '#ffffff') + circle(8, 6, 2.6, '#ffffff') + circle(-12, 8, 2.6, '#ffffff'),
    { transform: tr(x, y) + (flip ? ' scale(-1 1)' : '') });
  let b = stroke('M6 14H' + (W - 6), c, 2.6) + stroke('M6 106H' + (W - 6), c, 2.6);
  const n = 8, pitch = (W - 20) / n;
  for (let i = 0; i < n; i++) {
    const x = 10 + pitch * (i + 0.5);
    b += paisley(x - 6, 62, false);
    if (i < n - 1) { const mx = x + pitch / 2; b += circle(mx, 62, 5, a) + circle(mx, 62, 2, c) + circle(mx, 40, 3, c) + circle(mx, 84, 3, c); }
  }
  for (let i = 0; i < 31; i++) { const x = 20 + i * 20; b += circle(x, 4, 2.4, a) + circle(x, 116, 2.4, a); }
  add('paisley-border', 'Paisley border strip', 'paisley mehndi henna indian border strip pattern band wedding diwali rangoli traditional violet gold', svg(W, H, b));
})();

/* ================= 36. Scallop lace edge strip ================= */
(function () {
  const W = 600, n = 15, r = 20, c = PAL.rose;
  let d = 'M0 0H' + W + 'V30';
  for (let i = 0; i < n; i++) d += 'a' + r + ' ' + r + ' 0 0 1 ' + f(-2 * r) + ' 0';
  d += 'Z';
  let b = path(d, c), eyes = '', ring = '';
  for (let i = 0; i < n; i++) { const x = W - r - i * 2 * r; eyes += circ(x, 30, 5.5); ring += circ(x, 30, 12); }
  b += path(eyes, '#ffffff') + path(ring, 'none', { stroke: '#ffffff', 'stroke-width': 1.8 });
  let dots = ''; for (let i = 0; i < n * 2; i++) dots += circ(10 + i * r, 10, 2.4);
  b += path(dots, '#ffffff') + rect(0, 0, W, 3, shade(c, -12));
  add('lace-edge', 'Scallop lace edge strip', 'lace edge scallop strip border trim doily bakery wedding vintage delicate bottom edge pink', svg(W, 50, b));
})();

/* ================= 37. Zigzag strip ================= */
(function () {
  const W = 600, n = 20, p = W / n, c = PAL.coral, a = PAL.amber;
  const zz = (y0, amp) => { let d = 'M0 ' + f(y0 + amp); for (let i = 0; i < n; i++) d += 'l' + f(p / 2) + ' ' + f(-amp) + 'l' + f(p / 2) + ' ' + f(amp); return d; };
  const b = path(zz(6, 22), 'none', { stroke: c, 'stroke-width': 9, 'stroke-linejoin': 'miter', 'stroke-miterlimit': 4 }) + path(zz(34, 22), 'none', { stroke: a, 'stroke-width': 9, 'stroke-linejoin': 'miter', 'stroke-miterlimit': 4 });
  add('zigzag-strip', 'Double zigzag strip', 'zigzag chevron strip border band pattern retro party fun divider trim kids coral yellow', svg(W, 66, b, '0 -4 600 66'));
})();

/* ================= 38. Rope border frame ================= */
(function () {
  const W = 640, H = 460, t = 17, c = PAL.tan;
  const x = t / 2 + 2, y = t / 2 + 2, w = W - t - 4, h = H - t - 4, r = 36;
  let b = path(rrect(x, y, w, h, r), 'none', { stroke: shade(c, -26), 'stroke-width': t + 3 }) + path(rrect(x, y, w, h, r), 'none', { stroke: c, 'stroke-width': t });
  const st = rrStations(x, y, w, h, r, 12);
  let tw = '', hi = '';
  st.forEach(q => {
    const ang = rad(q.a + 58), l = t * 0.62;
    const px = q.x - Math.cos(ang) * l / 2, py = q.y - Math.sin(ang) * l / 2;
    tw += 'M' + pt(px, py) + 'l' + pt(Math.cos(ang) * l, Math.sin(ang) * l);
    const hx = q.x - Math.cos(ang) * l / 2 + 3, hy = q.y - Math.sin(ang) * l / 2 - 1.5;
    hi += 'M' + pt(hx, hy) + 'l' + pt(Math.cos(ang) * l * 0.5, Math.sin(ang) * l * 0.5);
  });
  b += path(tw, 'none', { stroke: shade(c, -28), 'stroke-width': 3.4, 'stroke-linecap': 'round' }) + path(hi, 'none', { stroke: shade(c, 18), 'stroke-width': 1.6, 'stroke-linecap': 'round', opacity: 0.8 });
  add('rope-frame', 'Twisted rope frame', 'rope frame border nautical sailing marine twisted cord rustic beach sea boat sign', svg(W, H, b));
})();

/* ================= 39. Wave edges for a flyer (top and bottom) ================= */
/* a filled band whose free edge is a sine wave; side 'top' fills from y = 0 down to the wave, 'bottom' from the wave down to hgt */
function waveBand(W, y0, A, P, ph, side, hgt) {
  const p = [], n = Math.round(W / 8);
  for (let i = 0; i <= n; i++) { const x = W * i / n; p.push([x, y0 + A * Math.sin(x / P * 2 * Math.PI + ph)]); }
  const d = smooth(p, false);
  return side === 'top' ? d + 'V0H0Z' : d + 'V' + f(hgt) + 'H0Z';
}
(function () {
  const W = 480, H = 680, c = PAL.sky, L = (k) => mix(c, '#ffffff', k);
  const top = path(waveBand(W, 84, 14, 260, 0.6, 'top'), L(0.6)) + path(waveBand(W, 66, 13, 210, 1.7, 'top'), L(0.32)) + path(waveBand(W, 46, 11, 170, 0.2, 'top'), c);
  add('wave-edges-flyer', 'Wave edges, top and bottom', 'wave edge header footer flyer poster page border layered waves sea water top bottom blue', svg(W, H, top + g(top, { transform: MXY(W / 2, H / 2) })));
})();
(function () {
  const W = 640, H = 120, c = PAL.teal, L = (k) => mix(c, '#ffffff', k);
  const b = path(waveBand(W, 40, 16, 280, 0.2, 'bottom', H), L(0.6)) + path(waveBand(W, 62, 14, 220, 1.3, 'bottom', H), L(0.3)) + path(waveBand(W, 86, 12, 170, 2.4, 'bottom', H), c);
  add('wave-footer', 'Layered wave footer edge', 'wave footer edge bottom border layered waves flyer website banner sea teal ocean', svg(W, H, b));
})();

/* ================= 40. Floral vine border ================= */
(function () {
  const W = 640, H = 460, c = PAL.emerald, a = PAL.coral, m = 34;
  const x = m, y = m, w = W - 2 * m, h = H - 2 * m, r = 30;
  let b = path(rrect(x, y, w, h, r), 'none', { stroke: shade(c, -16), 'stroke-width': 3 });
  const st = rrStations(x, y, w, h, r, 20);
  let l1 = '', l2 = '', bd = '';
  st.forEach((q, i) => {
    if (i % 2 === 0) { const k = (i / 2) % 2; l1 += leafD(q.x, q.y, 34, 10, q.a - 42); l2 += leafD(q.x, q.y, 34, 10, q.a + 42); } else bd += circ(q.x, q.y, 4);
  });
  b += path(l1, c) + path(l2, shade(c, 12)) + path(bd, a);
  add('floral-vine', 'Leafy vine rectangle border', 'vine border frame leaves leaf berries rectangle botanical garden wedding invitation spring nature green', svg(W, H, b));
})();

/* ================= 41. Round beaded seal frame ================= */
(function () {
  const S = 400, C = 200, c = PAL.indigo, a = GOLD;
  let b = circle(C, C, 193, 'none', { stroke: c, 'stroke-width': 7 }) + circle(C, C, 150, 'none', { stroke: c, 'stroke-width': 2.4 });
  let beads = '';
  for (let i = 0; i < 64; i++) { if (i % 16 === 0) continue; const p = polar(C, C, 171.5, i * 360 / 64 - 90); beads += circ(p[0], p[1], 4.6); }
  b += path(beads, a);
  for (let k = 0; k < 4; k++) { const p = polar(C, C, 171.5, k * 90 - 90); b += path(poly([[p[0], p[1] - 17], [p[0] + 11, p[1]], [p[0], p[1] + 17], [p[0] - 11, p[1]]]), a, { transform: rot(k * 90 + 90 - 90, p[0], p[1]) }); }
  add('seal-ring', 'Round beaded frame', 'round circle frame beaded ring seal badge medal certificate emblem border navy gold photo avatar', svg(S, S, b));
})();

/* ================= 42. Scalloped circle frame ================= */
(function () {
  const S = 400, C = 200, c = PAL.orange;
  const b = path(K.scallop(C, C, 187, 28, 7), c) + circle(C, C, 148, PAPER) + circle(C, C, 148, 'none', { stroke: shade(c, -12), 'stroke-width': 3 }) +
    circle(C, C, 167, 'none', { stroke: '#ffffff', 'stroke-width': 3.4, 'stroke-dasharray': '2 10', 'stroke-linecap': 'round' });
  add('scallop-circle', 'Scalloped circle frame', 'scalloped circle frame round badge stamp seal sticker label cookie bakery avatar photo orange', svg(S, S, b));
})();

/* ================= 43. Heart frame ================= */
(function () {
  const c = PAL.rose, h = 'M200 336C62 238 22 150 22 100C22 50 62 12 112 12C152 12 186 36 200 70C214 36 248 12 288 12C338 12 378 50 378 100C378 150 338 238 200 336Z';
  const b = path(h, 'none', { stroke: c, 'stroke-width': 8, 'stroke-linejoin': 'round' }) +
    path(h, 'none', { stroke: shade(c, -8), 'stroke-width': 2.6, 'stroke-linejoin': 'round', transform: 'translate(200 150) scale(0.87) translate(-200 -150)' });
  add('heart-double', 'Double-line heart frame', 'heart frame love valentine wedding anniversary romantic border photo couple pink double line', svg(400, 346, b, '14 4 372 340'));
})();

/* ================= 44. Photo corners ================= */
(function () {
  const W = 640, H = 460, c = shade(PAL.brown, -6), t = 78;
  const one = path(poly([[0, 0], [t, 0], [0, t]]), c) + path(poly([[5, 5], [t - 14, 5], [5, t - 14]]), shade(c, 10), { opacity: 0.9 }) + path(poly([[0, 0], [t, 0], [0, t]]), 'none', { stroke: shade(c, -14), 'stroke-width': 1.6, 'stroke-linejoin': 'round' });
  add('photo-corners', 'Photo corner mounts', 'photo corners mounts album scrapbook picture frame vintage memory brown four corners set', svg(W, H, four(one, W, H)));
})();

/* ================= 45. Chamfered double-line frame ================= */
(function () {
  const W = 640, H = 460, c = PAL.teal, d = 16, cut = 44;
  const ch = (x, y, w, h, k) => poly([[x + k, y], [x + w - k, y], [x + w, y + k], [x + w, y + h - k], [x + w - k, y + h], [x + k, y + h], [x, y + h - k], [x, y + k]]);
  let b = path(ch(5, 5, W - 10, H - 10, cut), 'none', { stroke: c, 'stroke-width': 6, 'stroke-linejoin': 'round' }) + path(ch(5 + d, 5 + d, W - 10 - 2 * d, H - 10 - 2 * d, cut - 0.586 * d), 'none', { stroke: c, 'stroke-width': 2.2, 'stroke-linejoin': 'round' });
  const dia = (x, y) => path(poly([[x, y - 8], [x + 8, y], [x, y + 8], [x - 8, y]]), c);
  b += dia(W / 2, 5 + d / 2) + dia(W / 2, H - 5 - d / 2) + dia(5 + d / 2, H / 2) + dia(W - 5 - d / 2, H / 2);
  add('chamfer-double', 'Cut-corner double-line frame', 'chamfer cut corner frame double line border label diploma certificate bevel octagon teal modern', svg(W, H, b));
})();

/* ================= 46. Art deco corner ================= */
(function () {
  const S = 232, c = GOLD, ink = NAVY, o = 5, R = 76;
  let fan = path('M' + o + ' ' + o + 'H' + (o + R) + 'A' + R + ' ' + R + ' 0 0 1 ' + o + ' ' + (o + R) + 'Z', c);
  for (let i = 1; i < 6; i++) { const p = polar(o, o, R, i * 15), q = polar(o, o, 34, i * 15); fan += line(q[0], q[1], p[0], p[1], ink, 2, {}); }
  fan += path('M' + o + ' ' + o + 'H' + (o + 34) + 'A34 34 0 0 1 ' + o + ' ' + (o + 34) + 'Z', ink) + path('M' + o + ' ' + o + 'H' + (o + 15) + 'A15 15 0 0 1 ' + o + ' ' + (o + 15) + 'Z', c);
  const dia = (x, y) => path(poly([[x + 7, y], [x, y + 5], [x - 7, y], [x, y - 5]]), ink);
  const one = stroke('M' + (o + R) + ' ' + o + 'H218', c, 5) + stroke('M' + (o + R + 6) + ' 19H190', c, 2.2) + stroke('M' + (o + R + 6) + ' 31H162', c, 2.2) + dia(222, o) + dia(194, 19) + dia(166, 31);
  add('deco-corner', 'Art deco corner with fan', 'art deco corner fan ornament gold navy gatsby 1920s elegant single corner piece sunburst', svg(S, S, fan + one + diag(one), '0 0 229 229'));
})();

module.exports = { pack: { id: 'gfx-frames', title: 'Frames & borders', group: 'design', tags: 'frame border corner divider ornament' }, items };
