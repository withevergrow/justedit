'use strict';
/* School & teacher: drawn for JustEdit (tools/illustrations/graphics/kit.js). Flat vector with tonal shading, light from the
   top left, no outlines. Boards, papers and notes are left blank on purpose: teachers put their own text on top. */
const K = require('../kit');
const { f, svg, path, rect, circle, ellipse, g, poly, shade, PAL, star, stroke, tr, rot, rrect, circ, smooth, mirrorX, polar } = K;

const items = [];
const add = (id, title, tags, s) => items.push({ id: 'gx-sch-' + id, title, tags, svg: s });

/* ---------------------------------------------------------------- helpers for this set */
const W = '#ffffff', INK = '#2b2f3a', STEEL = '#c3c9d4', WOOD = '#c98a4b', PAPER = '#fffdf7', CREAM = '#f6ecd9';
let CID = 0;
/* body clipped to the shape d */
function clipTo(d, body, t) {
  const id = 'c' + (++CID);
  return '<defs><clipPath id="' + id + '"><path d="' + d + '"' + (t ? ' transform="' + t + '"' : '') + '/></clipPath></defs>' + g(body, { 'clip-path': 'url(#' + id + ')' });
}
/* a lit solid: shape d in colour c with a darker rim on the bottom-right (d clipped by itself shifted up-left) */
function vol(d, c, dx, dy, dl) { return path(d, shade(c, -(dl || 12))) + clipTo(d, path(d, c), tr(-dx, -dy)); }
/* an arc from p to q on the circle (cx, cy, r) that passes through the point m */
function arcVia(cx, cy, r, p, q, m) {
  const an = (pt) => Math.atan2(pt[1] - cy, pt[0] - cx) * 180 / Math.PI, n = (a) => ((a % 360) + 360) % 360;
  const tq = n(an(q) - an(p)), tm = n(an(m) - an(p)), sweep = tm < tq ? 1 : 0, span = sweep ? tq : 360 - tq;
  return 'A' + f(r) + ' ' + f(r) + ' 0 ' + (span > 180 ? 1 : 0) + ' ' + sweep + ' ' + f(q[0]) + ' ' + f(q[1]);
}
/* the part of circle A (cx, cy, r) outside circle B (centre offset ox, oy, radius r2): a shadow crescent with no clipping */
function crescent(cx, cy, r, ox, oy, r2) {
  const d = Math.hypot(ox, oy), ux = ox / d, uy = oy / d, a = (d * d + r * r - r2 * r2) / (2 * d), h = Math.sqrt(Math.max(0, r * r - a * a));
  const mx = cx + ux * a, my = cy + uy * a, p1 = [mx - uy * h, my + ux * h], p2 = [mx + uy * h, my - ux * h];
  const far = [cx - ux * r, cy - uy * r], inB = [cx + ox - ux * r2, cy + oy - uy * r2];
  return 'M' + f(p1[0]) + ' ' + f(p1[1]) + arcVia(cx, cy, r, p1, p2, far) + arcVia(cx + ox, cy + oy, r2, p2, p1, inB) + 'Z';
}
/* horizontal tone bands clipped to a shape: stops = [[y0, y1, colour, opacity?], ...] */
function hb(d, x0, x1, stops) { return clipTo(d, stops.map(s => rect(x0, s[0], x1 - x0, s[1] - s[0], s[2], s[3] == null ? null : { opacity: s[3] })).join('')); }
function vb(d, y0, y1, stops) { return clipTo(d, stops.map(s => rect(s[0], y0, s[1] - s[0], y1 - y0, s[2], s[3] == null ? null : { opacity: s[3] })).join('')); }
const hi = (d, op) => path(d, W, { opacity: op == null ? 0.45 : op });
const shadeOver = (d, op) => path(d, INK, { opacity: op == null ? 0.14 : op });
/* the viewBox hugs x0..x1, y0..y1 with a small margin */
function box(x0, y0, x1, y1, body, m) {
  const k = m == null ? 0.03 : m, M = Math.max(x1 - x0, y1 - y0), px = Math.max((x1 - x0) * k, M * 0.012), py = Math.max((y1 - y0) * k, M * 0.012);
  return svg(0, 0, body, [x0 - px, y0 - py, x1 - x0 + 2 * px, y1 - y0 + 2 * py].map(f).join(' '));
}
/* how much a bevel facet (centre, o, q) faces the top-left light: -1..1 */
function facetLight(cx, cy, o, q) {
  let nx = q[1] - o[1], ny = -(q[0] - o[0]);
  const mx = (o[0] + q[0]) / 2 - cx, my = (o[1] + q[1]) / 2 - cy;
  if (nx * mx + ny * my < 0) { nx = -nx; ny = -ny; }
  const l = Math.hypot(nx, ny);
  return (nx * -0.7071 + ny * -0.7071) / l;
}

/* ================================================================ batch 1 */

/* red apple with a leaf and a highlight */
function appleArt() {
  const R = PAL.red;
  const body = 'M200 96C232 64 302 60 336 94C372 130 374 212 352 262C332 312 292 352 252 352C232 352 218 342 200 342C182 342 168 352 148 352C108 352 68 312 48 262C26 212 28 130 64 94C98 60 168 64 200 96Z';
  const leaf = 'M210 66C226 22 286 8 324 24C308 66 258 86 210 66Z';
  const leafLow = 'M210 66Q268 50 324 24C308 66 258 86 210 66Z';
  const G = '#5fae2e';
  return (
    stroke('M200 108Q194 66 216 30', '#6b4423', 14) +
    vol(body, R, 26, 20, 14) +
    ellipse(200, 102, 26, 9, shade(R, -20), { opacity: 0.55 }) +
    path(leaf, shade(G, 8)) + path(leafLow, shade(G, -8)) + stroke('M218 63Q268 48 314 28', shade(G, 22), 3) +
    ellipse(108, 166, 19, 44, W, { opacity: 0.5, transform: rot(18, 108, 166) }) + circle(112, 232, 9, W, { opacity: 0.5 }));
}
const apple = () => box(28, 8, 372, 352, appleArt());
add('apple', 'Red apple', 'apple teacher school fruit red healthy back to school classroom food', apple());

/* yellow pencil: eraser, ferrule, hexagonal body, sharpened wood and graphite tip */
function pencil() {
  const Y = PAL.amber;
  const face = (y0, y1, c) => path('M150 ' + y0 + 'H560Q582 ' + f((y0 + y1) / 2) + ' 560 ' + y1 + 'H150Z', c);
  const er = rrect(20, 22, 90, 76, [22, 0, 0, 22]);
  const fe = rrect(100, 16, 56, 88, 5);
  return box(20, 16, 700, 104,
    path(poly([[556, 20], [700, 60], [556, 60]]), '#efcfa4') + path(poly([[556, 60], [700, 60], [556, 100]]), '#d9a66c') +
    path('M650 46.1L700 60L650 73.9Q645 60 650 46.1Z', '#3d4250') + path('M650 46.1L700 60H646.3Q646.5 52 650 46.1Z', '#5d6374') +
    face(20, 46, shade(Y, 9)) + face(46, 74, Y) + face(74, 100, shade(Y, -12)) +
    rect(166, 26, 380, 5, W, { rx: 2.5, opacity: 0.4 }) +
    path(er, PAL.rose) + hb(er, 20, 110, [[22, 40, shade(PAL.rose, 8)], [80, 98, shade(PAL.rose, -10)]]) +
    path(fe, STEEL) + hb(fe, 100, 156, [[16, 36, '#e2e6ed'], [84, 104, '#9ea6b5']]) +
    [112, 126, 140].map(x => rect(x, 16, 4, 88, '#8a92a3', { opacity: 0.55 })).join(''));
}
add('pencil', 'Yellow pencil', 'pencil writing school stationery drawing exam homework yellow write', pencil());

/* stack of three books, spines and fore-edge alternating like a real pile */
function spineBook(x, y, w, h, c) {
  const d = rrect(x, y, w, h, 9);
  return path(d, c) + clipTo(d,
    rect(x + w * 0.07, y, 6, h, CREAM) + rect(x + w * 0.07 + 12, y, 3, h, CREAM) +
    rect(x + w * 0.93 - 6, y, 6, h, CREAM) + rect(x + w * 0.93 - 15, y, 3, h, CREAM) +
    path(rrect(x + w * 0.34, y + h * 0.27, w * 0.32, h * 0.46, 4), CREAM) +
    rect(x, y, w, h * 0.2, W, { opacity: 0.2 }) + rect(x, y + h * 0.78, w, h * 0.22, INK, { opacity: 0.16 }));
}
function edgeBook(x, y, w, h, c) {
  const d = rrect(x, y, w, h, 7), t = h * 0.17;
  return path(d, c) + clipTo(d, rect(x, y, w, t * 0.55, W, { opacity: 0.2 }) + rect(x, y + h - t * 0.6, w, t * 0.6, INK, { opacity: 0.16 })) +
    rect(x + 10, y + t, w - 10, h - 2 * t, PAPER) +
    rect(x + 10, y + t, w - 10, (h - 2 * t) * 0.28, W) +
    [0.42, 0.62, 0.8].map(k => rect(x + 18, y + t + (h - 2 * t) * k, w - 18, 2.2, '#e2d6bf')).join('') +
    rect(x + 10, y + t, 8, h - 2 * t, '#e9dcc3');
}
function booksArt() {
  return (
    spineBook(20, 236, 470, 78, PAL.blue) + rect(50, 236, 422, 7, INK, { opacity: 0.14 }) + edgeBook(46, 168, 430, 68, PAL.red) + rect(76, 168, 358, 6, INK, { opacity: 0.14 }) + spineBook(72, 104, 366, 64, PAL.amber));
}
const books = () => box(20, 104, 490, 314, booksArt());
add('books-stack', 'Stack of three books', 'books stack library reading study school education knowledge pile', books());

/* open book with gently curved pages */
function openBook() {
  const C = PAL.teal;
  const page = (o) => 'M300 78C250 50 150 38 ' + f(40 - o) + ' ' + f(52 + o * 0.4) + 'L' + f(40 - o) + ' ' + f(318 + o) + 'C150 ' + f(304 + o) + ' 250 ' + f(314 + o) + ' 300 ' + f(340 + o) + 'Z';
  let half = path(page(24), C) + path(page(24), shade(C, -12), { transform: tr(0, 6), opacity: 0 }) +
    path(page(12), '#e8dcc4') + path(page(6), '#f3ead8') + path(page(0), PAPER) +
    path('M300 78C288 71 276 66 262 62V325C278 329 290 334 300 340Z', INK, { opacity: 0.05 }) +
    path('M300 78C294 74 288 71 282 69V331C290 334 295 337 300 340Z', INK, { opacity: 0.06 });
  for (let i = 0; i < 7; i++) {
    const y = 104 + i * 28, x0 = 74, x1 = i === 6 ? 180 : 252;
    half += stroke('M' + x0 + ' ' + f(y - 4) + 'C' + f(x0 + 60) + ' ' + f(y - 8) + ' ' + f(x1 - 50) + ' ' + f(y - 4) + ' ' + x1 + ' ' + f(y + 8), '#d9cfbd', 4);
  }
  return box(16, 38, 584, 364, half + mirrorX(half, 300) + path('M300 340C296 344 296 352 300 364C304 352 304 344 300 340Z', shade(C, -16)));
}
add('book-open', 'Open book', 'open book reading story library study school literature pages learn', openBook());

/* blank chalkboard: wooden frame and a chalk tray */
function chalkboard() {
  const GR = '#2f6b55';
  const outer = rrect(0, 0, 600, 384, 14);
  const frame = clipTo(outer,
    path(poly([[0, 0], [600, 0], [570, 30], [30, 30]]), shade(WOOD, 10)) + path(poly([[0, 0], [30, 30], [30, 354], [0, 384]]), shade(WOOD, 4)) +
    path(poly([[600, 0], [600, 384], [570, 354], [570, 30]]), shade(WOOD, -8)) + path(poly([[0, 384], [30, 354], [570, 354], [600, 384]]), shade(WOOD, -14)));
  return box(0, 0, 600, 404,
    frame + rect(30, 30, 540, 324, GR) + rect(30, 30, 540, 10, INK, { opacity: 0.22 }) + rect(30, 40, 10, 314, INK, { opacity: 0.16 }) +
    stroke('M120 120Q200 96 300 110M380 250Q440 236 500 248', W, 14, { opacity: 0.05 }) +
    path(poly([[42, 358], [558, 358], [572, 376], [28, 376]]), shade(WOOD, 8)) + path(rrect(24, 374, 552, 30, [3, 3, 8, 8]), shade(WOOD, -12)) +
    rect(24, 374, 552, 5, shade(WOOD, -4)) +
    path(rrect(96, 362, 64, 11, 5.5), W) + rect(96, 368, 64, 5, '#e3e6ec', { rx: 2.5 }) + path(rrect(176, 363, 44, 10, 5), '#ffe8a3') +
    path(rrect(430, 330, 92, 26, [6, 6, 2, 2]), shade(WOOD, -26)) + rect(430, 330, 92, 8, shade(WOOD, -12), { rx: 4 }) +
    path(rrect(426, 354, 100, 16, 3), '#9aa3b2') + rect(426, 364, 100, 6, '#7f8898'));
}
add('chalkboard', 'Blank chalkboard', 'chalkboard blackboard green board classroom teacher lesson notice school blank', chalkboard());

/* ------- globe: real coastlines in an orthographic projection, tilted on its axis */
const LAND = {
  africa: [[-17, 21], [-16, 27], [-10, 30], [-9, 33], [-6, 35.8], [-1, 35.5], [3, 36.8], [10, 37.2], [11, 33.5], [15, 32.4], [20, 30.6], [20.5, 32.8], [25, 32], [30, 31.3], [32.3, 31.2], [32.6, 29.9], [33.5, 27.5], [35.5, 24], [37.2, 21], [38.5, 18], [39.7, 15.5], [41.7, 13.5], [43.3, 12.4], [44, 10.6], [51.2, 11.8], [50.5, 9], [48, 5], [44.5, 1.5], [41, -2], [39.5, -6], [40, -10.5], [40.5, -15], [36, -19], [35.3, -23], [32.8, -26], [31, -29.5], [27.5, -33.5], [22, -34], [18.5, -34.3], [17.9, -31], [15.2, -26.5], [12, -18], [12, -12.5], [13, -7], [12, -5], [9, -1], [9.5, 3.5], [6, 4.3], [2, 6.3], [-2, 4.8], [-7.5, 4.4], [-12, 7.5], [-15.5, 11.2], [-17.3, 14.7], [-16.4, 19]],
  madagascar: [[44, -16.5], [47, -14], [49.5, -12], [50.4, -15.5], [47.2, -25], [44.2, -24], [43.5, -20]],
  eurasia: [[-9, 37], [-8.8, 42], [-9.3, 43.2], [-1.8, 43.4], [-1.2, 46], [-4.6, 47.9], [-1.5, 48.7], [1.5, 50.3], [4, 51.5], [5, 53.3], [8.2, 53.6], [8.2, 56.5], [10.5, 57.7], [7, 58], [5, 59.5], [5.2, 62], [10, 64], [14, 67.5], [18, 69.8], [25, 71], [31, 70], [33, 69], [41, 67], [44, 68.5], [54, 68.5], [60, 69.8], [68, 72], [80, 73], [100, 76], [120, 72], [120, 30], [80, 20], [66, 25], [61.5, 25.2], [57.5, 25.8], [56.4, 27], [52, 27.8], [50.5, 29.5], [48.5, 30], [48, 29], [50, 26.5], [51.5, 25], [51.6, 24], [54, 24.2], [56.3, 26.2], [56.5, 24.5], [59.8, 22.5], [58, 20.5], [55, 17.5], [52, 16], [45, 13], [43.3, 12.7], [42.6, 15.5], [39, 21.5], [38, 24], [35, 28], [34.5, 29.5], [34.2, 31.3], [35, 32.8], [35.9, 35.8], [36, 36.8], [32.5, 36.1], [30, 36.3], [27.3, 37], [26.5, 39.5], [26.2, 40.6], [24, 40.7], [22.8, 40.4], [24, 38], [22.5, 36.5], [21.2, 37.8], [19.5, 40.5], [19.4, 42], [16, 43.5], [13.7, 45.6], [12.3, 45.3], [12.5, 44], [14, 42], [16, 41.5], [18.5, 40.2], [17, 39], [16.5, 38.4], [15.7, 37.9], [15.7, 40], [14, 40.8], [12.5, 41.8], [11, 42.5], [10.2, 43.9], [8.8, 44.4], [7.5, 43.8], [5, 43.3], [3.1, 43.1], [3.2, 41.9], [0.9, 41], [-0.3, 39.5], [0, 38.8], [-0.7, 37.6], [-2.2, 36.7], [-5.5, 36], [-6.3, 36.8], [-7.5, 37.1]],
  britain: [[-5.5, 50], [-3, 50.6], [1.4, 51.2], [1.7, 52.7], [0, 53.5], [-0.5, 54.5], [-1.8, 55.6], [-2, 57], [-3.5, 58.6], [-5, 58.6], [-6.2, 57], [-5.5, 55.5], [-4.8, 54.8], [-3, 54], [-3, 53.3], [-4.6, 52.8], [-4.2, 51.6], [-5.3, 51.7]],
  ireland: [[-6, 52.1], [-6, 53.9], [-5.5, 54.6], [-7.3, 55.3], [-8.5, 54.4], [-10, 53.5], [-9.8, 51.6], [-8, 51.6]],
  iceland: [[-24, 65.5], [-22, 66.4], [-16, 66.5], [-13.5, 65.2], [-15, 64.3], [-18.7, 63.4], [-22.5, 63.8]],
  greenland: [[-73, 78], [-60, 82], [-30, 83], [-20, 80], [-18, 76], [-22, 70], [-30, 68], [-40, 65], [-44, 60], [-50, 62], [-53, 66], [-55, 70], [-58, 75], [-68, 77]],
  samerica: [[-77, 8.5], [-72, 12], [-63, 10.7], [-60, 8.5], [-52, 5], [-50, 0], [-44, -2.5], [-35, -5.5], [-35, -9], [-39, -13.5], [-39, -18], [-41, -22], [-48, -25.7], [-53, -34], [-57.5, -38], [-62, -39], [-65, -42], [-66, -47], [-68.5, -50.5], [-68.5, -53], [-72, -54], [-75, -50], [-73.5, -43], [-73.5, -37], [-71.5, -30], [-70.3, -18], [-75, -15], [-81, -6], [-80, -2], [-79, 1.5], [-77.5, 4], [-77.5, 7]],
  namerica: [[-77.5, 8.5], [-80, 9.3], [-83.5, 10.9], [-83.3, 15], [-88, 15.8], [-88, 18.5], [-87, 21.5], [-90.3, 21.1], [-91.5, 18.5], [-94.5, 18.2], [-97.3, 21], [-97.5, 25.5], [-97, 28], [-94, 29.6], [-90, 29.1], [-89, 30.3], [-85.5, 29.8], [-83, 29], [-82.7, 27], [-81, 25.2], [-80, 26.7], [-81, 30.5], [-81.2, 32], [-76, 35], [-76, 37], [-74, 40.5], [-70, 41.5], [-70.5, 43.5], [-66, 44.8], [-61, 45.5], [-64.5, 48.5], [-60, 47.5], [-56, 51.5], [-61, 56], [-64.5, 60], [-70, 59], [-78, 62.5], [-82, 64], [-92, 64], [-95, 72], [-115, 74], [-125, 70], [-125, 48], [-117, 32], [-110, 23], [-105, 20], [-97, 16], [-92, 14.5], [-87.5, 13], [-85.5, 11], [-83.5, 8.5], [-80, 7.5]]
};
const WATER = {
  baltic: [[10.6, 54.4], [14, 54], [19, 54.4], [21, 55.5], [21, 57], [24, 57.2], [23.5, 58.5], [24, 59.4], [30, 60], [29, 60.6], [22.8, 60.2], [21.5, 61], [21.3, 63], [25, 65.2], [24.2, 65.9], [22, 65.7], [18.5, 63], [17.2, 61], [18.8, 59.6], [16.5, 57], [14.3, 55.5], [12.7, 56.3], [11.5, 57.8], [8.5, 58.2], [9, 57.3], [10.6, 57], [10.8, 55.6]],
  black: [[28, 41.3], [28.5, 43.5], [30, 45.5], [31.5, 46.6], [33.5, 44.5], [36.5, 45.3], [38, 47], [39.5, 47], [38, 45], [41.5, 41.5], [38, 40.9], [35, 42], [33, 42], [29.5, 41.1]],
  caspian: [[47, 45.5], [49, 46.5], [53, 47], [53, 45], [51, 44.5], [53, 42], [53, 40.5], [54, 37.5], [50.5, 37], [49, 38], [49.5, 40.5], [47.5, 42.5]]
};
function proj(lon, lat, r, lon0) {
  const l = (lon - lon0) * Math.PI / 180, p = lat * Math.PI / 180;
  let x = r * Math.cos(p) * Math.sin(l);
  if (Math.cos(l) < 0) x = (Math.sin(l) < 0 ? -1 : 1) * r * Math.cos(p);
  return [x, -r * Math.sin(p)];
}
function globeBall(cx, cy, r, lon0, tilt, sea, land) {
  const ca = Math.cos(tilt * Math.PI / 180), sa = Math.sin(tilt * Math.PI / 180);
  const rp = (p) => [cx + p[0] * ca - p[1] * sa, cy + p[0] * sa + p[1] * ca], M = (p) => f(p[0]) + ' ' + f(p[1]);
  const disc = circ(cx, cy, r);
  const map = Object.keys(LAND).map(k => path(smooth(LAND[k].map(q => rp(proj(q[0], q[1], r, lon0))), true, 0.45), land)).join('') +
    Object.keys(WATER).map(k => path(smooth(WATER[k].map(q => rp(proj(q[0], q[1], r, lon0))), true, 0.45), sea)).join('');
  let grid = '';
  [-60, -30, 0, 30, 60].forEach(la => { const y = -r * Math.sin(la * Math.PI / 180), x = r * Math.cos(la * Math.PI / 180); grid += 'M' + M(rp([-x, y])) + 'L' + M(rp([x, y])); });
  const n = rp([0, -r]), s = rp([0, r]);
  [15, 45, 75].forEach(a => { const rx = r * Math.sin(a * Math.PI / 180); grid += 'M' + M(n) + 'A' + f(rx) + ' ' + f(r) + ' ' + tilt + ' 0 0 ' + M(s) + 'A' + f(rx) + ' ' + f(r) + ' ' + tilt + ' 0 0 ' + M(n); });
  grid += 'M' + M(n) + 'L' + M(s);
  return path(disc, sea) + clipTo(disc, map + stroke(grid, W, r * 0.012, { opacity: 0.28 }) +
    path(crescent(cx, cy, r, -r * 0.16, -r * 0.16, r * 1.02), INK, { opacity: 0.2 }) +
    ellipse(cx - r * 0.42, cy - r * 0.46, r * 0.26, r * 0.15, W, { opacity: 0.28, transform: rot(-40, cx - r * 0.42, cy - r * 0.46) }));
}
function globe() {
  const cx = 200, cy = 182, r = 150, Ra = 172, tilt = 23, ARM = '#4a5163';
  const a0 = -90 + tilt, a1 = 90 + tilt;
  const N = polar(cx, cy, Ra, a0), S = polar(cx, cy, Ra, a1);
  const arm = 'M' + f(N[0]) + ' ' + f(N[1]) + 'A' + Ra + ' ' + Ra + ' 0 0 1 ' + f(S[0]) + ' ' + f(S[1]);
  const base = 'M110 432C110 404 150 390 200 390C250 390 290 404 290 432Z';
  const n2 = polar(cx, cy, r - 4, a0), s2 = polar(cx, cy, r - 4, a1);
  return box(50, 14, 370, 432,
    path(rrect(190, 350, 20, 46, 3), shade(ARM, -6)) + rect(190, 350, 7, 46, shade(ARM, 12)) +
    path(base, ARM) + clipTo(base, path(base, shade(ARM, 12), { transform: tr(-14, -6) })) + rect(110, 426, 180, 6, shade(ARM, -10)) +
    path(rrect(178, 382, 44, 14, 6), shade(ARM, 6)) +
    stroke(arm, ARM, 14) + stroke(arm, shade(ARM, 18), 4, { transform: tr(-3, -3), opacity: 0.8 }) +
    stroke('M' + f(N[0]) + ' ' + f(N[1]) + 'L' + f(n2[0]) + ' ' + f(n2[1]) + 'M' + f(S[0]) + ' ' + f(S[1]) + 'L' + f(s2[0]) + ' ' + f(s2[1]), '#8a92a3', 7) +
    globeBall(cx, cy, r, -22, tilt, PAL.blue, '#4caf6a') +
    circle(N[0], N[1], 10, ARM) + circle(N[0] - 2, N[1] - 2, 4, shade(ARM, 22)) + circle(S[0], S[1], 10, ARM) + circle(S[0] - 2, S[1] - 2, 4, shade(ARM, 22)));
}
add('globe', 'Globe on a stand', 'globe world earth geography map planet school classroom continents atlas', globe());

/* yellow school bus, side view */
function bus() {
  const Y = '#fbb829';
  const body = 'M40 222V74Q40 40 74 40H540Q558 40 562 58L576 122H636Q668 124 670 156V222Z';
  const glass = '#cfe7f6';
  const win = (x, y, w, h) => path(rrect(x - 4, y - 4, w + 8, h + 8, 10), shade(Y, -10)) + path(rrect(x, y, w, h, 7), glass) +
    path(poly([[x + w * 0.25, y], [x + w * 0.62, y], [x + w * 0.2, y + h], [x, y + h], [x, y + h * 0.7]]), W, { opacity: 0.5 });
  const wheel = (cx) => circle(cx, 222, 41, INK) + circle(cx, 222, 23, STEEL) + circle(cx, 222, 23, '#9aa3b2', { opacity: 0 }) +
    path('M' + f(cx - 23) + ' 222A23 23 0 0 1 ' + f(cx + 16.3) + ' 205.7L' + cx + ' 222Z', W, { opacity: 0.35 }) + circle(cx, 222, 9, '#7f8898');
  let wins = '';
  for (let i = 0; i < 6; i++) wins += win(72 + i * 64, 60, 52, 56);
  return box(28, 38, 686, 263,
    path(body, Y) + clipTo(body,
      rect(40, 40, 640, 16, W, { opacity: 0.22 }) + rect(40, 192, 640, 34, INK, { opacity: 0.1 }) +
      rect(40, 140, 640, 8, INK) + rect(40, 166, 640, 8, INK) +
      path('M108 222A52 52 0 0 1 212 222ZM548 222A52 52 0 0 1 652 222Z', '#3a3f4b')) +
    wins + path(rrect(468, 56, 54, 150, 8), shade(Y, -10)) + path(rrect(474, 62, 42, 66, 5), glass) + path(rrect(474, 134, 42, 66, 5), glass) +
    rect(494, 62, 2, 138, shade(Y, -10)) + path(poly([[482, 62], [500, 62], [478, 110], [474, 110], [474, 80]]), W, { opacity: 0.5 }) +
    path('M536 56H548Q554 56 556 62L568 116Q569 120 564 120H536Q532 120 532 116V60Q532 56 536 56Z', glass) +
    path(poly([[536, 60], [548, 60], [536, 92]]), W, { opacity: 0.5 }) +
    stroke('M566 90L592 78', INK, 4) + path(rrect(588, 62, 12, 32, 5), INK) +
    path(rrect(658, 160, 14, 22, 5), '#fff3c4') + path(rrect(36, 164, 10, 24, 4), PAL.red) +
    path(rrect(28, 206, 46, 20, 7), '#5a6172') + path(rrect(640, 204, 46, 22, 7), '#5a6172') + rect(644, 206, 40, 6, '#8a92a3', { rx: 3 }) +
    wheel(160) + wheel(600));
}
add('school-bus', 'Yellow school bus', 'school bus yellow transport trip children van ride back to school travel', bus());

/* graduation cap (mortarboard) with a gold tassel */
function gradCap() {
  const B = '#2c4a7c', GD = PAL.gold;
  const skull = 'M120 120V232C176 262 324 262 380 232V120Z';
  return box(30, 30, 470, 292,
    path(skull, shade(B, -6)) + clipTo(skull, rect(250, 100, 140, 170, INK, { opacity: 0.2 }) + rect(110, 100, 40, 170, W, { opacity: 0.08 })) +
    path(poly([[30, 100], [250, 170], [470, 100], [470, 112], [250, 184], [30, 112]]), shade(B, -16)) +
    path(poly([[250, 170], [470, 100], [470, 112], [250, 184]]), INK, { opacity: 0.18 }) +
    path(poly([[250, 30], [470, 100], [250, 170], [30, 100]]), B) +
    path(poly([[250, 30], [470, 100], [250, 100], [30, 100]]), W, { opacity: 0.07 }) +
    path(poly([[250, 30], [30, 100], [250, 100]]), W, { opacity: 0.05 }) +
    stroke('M250 100Q352 108 440 116', shade(GD, -10), 6) + stroke('M440 116Q446 160 442 206', shade(GD, -10), 6) +
    circle(250, 100, 14, GD) + circle(246, 96, 5, W, { opacity: 0.5 }) +
    path(rrect(432, 200, 20, 18, 6), shade(GD, -6)) +
    path('M434 216H450L462 286Q442 296 422 286Z', GD) + path('M442 216H450L462 286Q452 291 442 291Z', shade(GD, -12)) +
    stroke('M432 232L426 282M438 232L436 286M446 232L448 287M452 232L458 284', shade(GD, -22), 2, { opacity: 0.6 }));
}
add('graduation-cap', 'Graduation cap with tassel', 'graduation cap mortarboard convocation degree passing out ceremony graduate college school tassel', gradCap());

/* gold trophy cup on a plinth */
function trophy() {
  const GD = PAL.gold, D = shade(GD, -14), NV = '#2c4a7c';
  const bowl = 'M100 46H300C300 150 272 214 200 230C128 214 100 150 100 46Z';
  const handle = stroke('M106 74C40 70 36 160 128 178', D, 16);
  const foot = 'M168 300H232L254 334H146Z';
  return box(50, 30, 350, 410,
    handle + mirrorX(handle, 200) +
    path(bowl, GD) + clipTo(bowl, rect(200, 30, 120, 220, shade(GD, -12)) + rect(126, 30, 20, 220, W, { opacity: 0.35 }) + rect(158, 30, 8, 220, W, { opacity: 0.25 })) +
    ellipse(200, 46, 100, 16, shade(GD, 12)) + ellipse(200, 47, 88, 11, shade(GD, -22)) +
    path(K.softStar(200, 126, 5, 38, 17, -90, 0.12), shade(GD, 14)) +
    path(rrect(188, 226, 24, 76, 6), D) + rect(188, 226, 8, 76, shade(GD, 6)) +
    ellipse(200, 262, 22, 10, GD) + ellipse(200, 262, 22, 10, W, { opacity: 0 }) +
    path(foot, GD) + path('M200 300H232L254 334H200Z', D) +
    path(rrect(120, 332, 160, 78, 6), NV) + rect(200, 332, 80, 78, INK, { opacity: 0.2 }) + rect(120, 332, 160, 8, W, { opacity: 0.15 }) +
    path(rrect(146, 352, 108, 38, 4), GD) + rect(146, 352, 108, 10, W, { opacity: 0.25 }));
}
add('trophy', 'Gold trophy cup', 'trophy cup award winner prize champion first sports day competition gold achievement', trophy());

/* bevelled gold star reward */
function goldStar() {
  const GD = PAL.gold, cx = 200, cy = 206, r1 = 196, r2 = 84;
  let s = path(star(cx, cy, 5, r1, r2), GD);
  for (let i = 0; i < 10; i++) {
    const a = -90 + i * 36, b = a + 36;
    const o = polar(cx, cy, i % 2 ? r2 : r1, a), q = polar(cx, cy, i % 2 ? r1 : r2, b);
    s += path(poly([[cx, cy], o, q]), shade(GD, facetLight(cx, cy, o, q) * 13));
  }
  return box(cx - 187, cy - 196, cx + 187, cy + 160, s + ellipse(130, 120, 10, 26, W, { opacity: 0 }));
}
add('gold-star', 'Gold star reward', 'gold star reward good work well done excellent praise sticker merit achievement', goldStar());

/* twin bell alarm clock showing ten past ten */
function alarmClock() {
  const R = PAL.red, cx = 210, cy = 246, r = 150;
  const bell = (a) => g(path('M-56 0A56 50 0 0 1 56 0Z', R) + path('M0 -50A56 50 0 0 1 56 0H0Z', shade(R, -12)) + ellipse(-24, -26, 12, 18, W, { opacity: 0.35, transform: rot(-35, -24, -26) }) +
    path(rrect(-62, -4, 124, 14, 6), shade(R, -20)) + circle(0, -54, 10, shade(R, -10)), { transform: rot(a, cx, cy) + ' ' + tr(cx, cy - r - 14) });
  const leg = (a) => g(path('M-14 0H14L22 38Q22 44 14 44H-14Q-22 44 -22 38Z', INK), { transform: rot(a, cx, cy) + ' ' + tr(cx, cy + r - 16) });
  const outer = circ(cx, cy, r);
  let ticks = '';
  for (let i = 0; i < 12; i++) {
    const big = i % 3 === 0, p0 = polar(cx, cy, 104, i * 30), p1 = polar(cx, cy, big ? 84 : 92, i * 30);
    ticks += stroke('M' + f(p0[0]) + ' ' + f(p0[1]) + 'L' + f(p1[0]) + ' ' + f(p1[1]), big ? INK : '#8a92a3', big ? 8 : 5);
  }
  const hand = (deg, len, w) => { const p = polar(cx, cy, len, deg - 90); return stroke('M' + cx + ' ' + cy + 'L' + f(p[0]) + ' ' + f(p[1]), INK, w); };
  const sec = polar(cx, cy, 96, 190 - 90), sb = polar(cx, cy, 24, 10 - 90);
  return box(16, 31, 404, 400,
    leg(-38) + leg(38) + bell(-40) + bell(40) +
    stroke('M' + cx + ' ' + (cy - r + 4) + 'V' + (cy - r - 26), shade(R, -20), 10) + path(rrect(cx - 30, cy - r - 40, 60, 16, 8), shade(R, -14)) +
    vol(outer, R, 22, 22, 14) + circle(cx, cy, 124, shade(R, -20)) + circle(cx, cy, 120, W) +
    path(crescent(cx, cy, 120, 9, 9, 120), INK, { opacity: 0.1 }) +
    ellipse(cx - 98, cy - 64, 14, 34, W, { opacity: 0.35, transform: rot(40, cx - 98, cy - 64) }) +
    ticks + hand(305, 58, 11) + hand(60, 82, 8) +
    stroke('M' + f(sb[0]) + ' ' + f(sb[1]) + 'L' + f(sec[0]) + ' ' + f(sec[1]), R, 3.5) + circle(cx, cy, 11, R) + circle(cx, cy, 4, W));
}
add('alarm-clock', 'Red alarm clock', 'alarm clock time morning wake up school timetable schedule bell punctual', alarmClock());

/* light bulb with rays: an idea */
function bulb() {
  const Y = PAL.yellow, O = '#f29e1f';
  const glass = 'M146 296C146 258 92 238 92 172A108 108 0 1 1 308 172C308 238 254 258 254 296Z';
  let rays = '';
  [-180, -150, -120, -90, -60, -30, 0].forEach(a => { const p0 = polar(200, 172, 140, a), p1 = polar(200, 172, 172, a); rays += 'M' + f(p0[0]) + ' ' + f(p0[1]) + 'L' + f(p1[0]) + ' ' + f(p1[1]); });
  return box(21, -7, 379, 380,
    stroke(rays, O, 14) +
    vol(glass, Y, 22, 18, 10) +
    path('M118 160A86 86 0 0 1 174 92', 'none', { stroke: W, 'stroke-width': 14, 'stroke-linecap': 'round', opacity: 0.7 }) +
    stroke('M176 296V226M224 296V226', shade(O, -6), 6) + stroke('M176 226Q176 200 186 210Q194 222 200 200Q206 222 214 210Q224 200 224 226', shade(O, -6), 6) +
    path(rrect(140, 292, 120, 22, 8), '#8a92a3') + path(rrect(146, 314, 108, 18, 8), STEEL) + path(rrect(146, 334, 108, 18, 8), STEEL) +
    rect(146, 318, 108, 5, W, { opacity: 0.45, rx: 2.5 }) + rect(146, 338, 108, 5, W, { opacity: 0.45, rx: 2.5 }) +
    path('M160 352H240Q236 380 200 380Q164 380 160 352Z', '#5a6172'));
}
add('lightbulb', 'Light bulb idea', 'light bulb idea think creative bright smart innovation tip brainstorm science', bulb());

/* ================================================================ batch 2: stationery */

/* a vertical coloured pencil, tip up, bottom end at (0, 0) */
function cpencil(c, len, w) {
  const cone = w * 1.7, top = -(len - cone), h = w / 2, t = w / 6, gY = top - cone * 0.66, gW = h * 0.34;
  const face = (x0, x1, col) => path('M' + f(x0) + ' 0V' + f(top) + 'Q' + f((x0 + x1) / 2) + ' ' + f(top - w * 0.34) + ' ' + f(x1) + ' ' + f(top) + 'V0Z', col);
  return path(poly([[-h, top], [0, -len], [0, top]]), '#efcfa4') + path(poly([[0, top], [0, -len], [h, top]]), '#d9a66c') +
    path(poly([[-gW, gY], [0, -len], [gW, gY]]), shade(c, -6)) + path(poly([[0, gY], [0, -len], [gW, gY]]), shade(c, -18)) +
    face(-h, -t, shade(c, 10)) + face(-t, t, c) + face(t, h, shade(c, -12)) + rect(-h + 3, top + 4, w * 0.12, -top - 8, W, { opacity: 0.3, rx: 2 });
}

/* pencils standing in a cup */
function pencilCup() {
  const C = PAL.teal, cx = 220, ry = 20, rx = 96;
  const bodyD = 'M' + (cx - rx) + ' 214A' + rx + ' ' + ry + ' 0 0 0 ' + (cx + rx) + ' 214V392A' + rx + ' ' + ry + ' 0 0 1 ' + (cx - rx) + ' 392Z';
  const pens = [[-46, -13, PAL.red, 300], [-16, -4, PAL.amber, 336], [14, 5, PAL.blue, 316], [44, 14, PAL.emerald, 290]];
  return box(92, -6, 349, 412,
    ellipse(cx, 214, rx, ry, shade(C, -22)) +
    pens.map(p => g(cpencil(p[2], p[3], 30), { transform: tr(cx + p[0], 330) + ' ' + rot(p[1]) })).join('') +
    path(bodyD, C) + clipTo(bodyD, rect(cx - rx, 190, 34, 222, W, { opacity: 0.16 }) + rect(cx + rx - 50, 190, 50, 222, INK, { opacity: 0.16 }) +
      path('M' + (cx - rx) + ' 300A' + rx + ' ' + ry + ' 0 0 0 ' + (cx + rx) + ' 300V326A' + rx + ' ' + ry + ' 0 0 1 ' + (cx - rx) + ' 326Z', W, { opacity: 0.9 })) +
    stroke('M' + (cx - rx) + ' 214A' + rx + ' ' + ry + ' 0 0 0 ' + (cx + rx) + ' 214', shade(C, 16), 6));
}
add('pencil-cup', 'Pencils in a cup', 'pencil cup holder stationery desk colour pencils school art supplies organiser', pencilCup());

/* a wax crayon, tip up, bottom at (0, 0) */
function crayon(c, len, w) {
  const h = w / 2, tipH = w * 1.1, bare = w * 0.32, wt = -(len - tipH - bare), bt = -(len - tipH), x = h * 0.88;
  const sil = 'M' + f(-h) + ' 0V' + f(wt) + 'H' + f(-x) + 'V' + f(bt) + 'L' + f(-w * 0.17) + ' ' + f(-len + 3) + 'Q0 ' + f(-len - 2) + ' ' + f(w * 0.17) + ' ' + f(-len + 3) + 'L' + f(x) + ' ' + f(bt) + 'V' + f(wt) + 'H' + f(h) + 'V0Z';
  return path(sil, c) + clipTo(sil,
    rect(-h, wt - 1, w, -wt + 1, shade(c, -6)) + rect(-h, wt + 10, w, 5, shade(c, -26)) + rect(-h, wt + 20, w, 3, shade(c, -26)) +
    rect(-h, -34, w, 3, shade(c, -26)) + rect(-h, -26, w, 5, shade(c, -26)) +
    stroke(K.wave(-h, h, (wt) / 2 - 10, 5, w * 0.7), shade(c, 14), 3) +
    rect(-h, -len - 4, w * 0.3, len + 4, W, { opacity: 0.22 }) + rect(h - w * 0.28, -len - 4, w * 0.28, len + 4, INK, { opacity: 0.16 }));
}
/* crayons standing in an open box */
function crayonBox() {
  const B = '#2f6fd6';
  const cols = [PAL.red, PAL.orange, PAL.yellow, PAL.lime, PAL.sky, PAL.purple];
  const lens = [262, 292, 274, 300, 280, 266];
  let cr = '';
  cols.forEach((c, i) => { cr += g(crayon(c, lens[i], 36), { transform: tr(250 + (i - 2.5) * 40, 380) }); });
  const front = 'M120 214L250 188L380 214V392Q380 404 368 404H132Q120 404 120 392Z';
  return box(120, 76, 380, 404,
    path(rrect(128, 150, 244, 120, 6), shade(B, -24)) + cr + path(front, B) +
    clipTo(front, rect(120, 180, 34, 230, W, { opacity: 0.14 }) + rect(346, 180, 34, 230, INK, { opacity: 0.16 }) + path('M120 214L250 188L380 214V226L250 200L120 226Z', W, { opacity: 0.25 })) +
    path(rrect(150, 262, 200, 96, 12), W) + rect(150, 344, 200, 14, INK, { opacity: 0.06 }));
}
add('crayon-box', 'Box of crayons', 'crayons box colours drawing art kids colouring wax kindergarten nursery school', crayonBox());

/* a row of colour pencils, tips in an arch */
function pencilRow() {
  const cols = [PAL.red, PAL.orange, PAL.yellow, PAL.lime, PAL.emerald, PAL.sky, PAL.blue, PAL.purple];
  let s = '';
  cols.forEach((c, i) => {
    const k = (i - 3.5) / 3.5, len = 370 - 70 * k * k;
    s += g(cpencil(c, len, 44) + rect(-22, -16, 44, 16, shade(c, -18)), { transform: tr(40 + i * 50, 390) });
  });
  return box(18, 20, 412, 390, s);
}
add('colour-pencils', 'Row of colour pencils', 'colour pencils rainbow drawing art set crayons colouring school stationery', pencilRow());

/* wooden ruler with centimetre and millimetre ticks */
function ruler() {
  const Wd = '#ecc278';
  const d = rrect(20, 20, 660, 104, 8);
  let mm = '', half = '', cm = '';
  for (let i = 0; i <= 150; i++) {
    const x = 44 + i * 4.06;
    if (i % 10 === 0) cm += 'M' + f(x) + ' 34V74'; else if (i % 5 === 0) half += 'M' + f(x) + ' 34V62'; else mm += 'M' + f(x) + ' 34V50';
  }
  return box(20, 20, 680, 124,
    path(d, Wd) + clipTo(d, rect(20, 20, 660, 12, shade(Wd, 10)) + rect(20, 110, 660, 14, shade(Wd, -14)) +
      stroke('M60 96Q200 90 330 98T640 94', shade(Wd, -8), 3, { opacity: 0.6 }) + stroke('M40 86Q160 80 300 84', shade(Wd, -6), 2, { opacity: 0.5 })) +
    stroke(mm, '#5a4632', 1.6) + stroke(half, '#5a4632', 2.2) + stroke(cm, '#3e2f22', 3) +
    circle(664, 72, 8, shade(Wd, -22)) + circle(665, 73, 5, shade(Wd, -34)));
}
add('ruler', 'Wooden ruler', 'ruler scale measure centimetre maths geometry school stationery wooden', ruler());

/* 45 degree set square, see-through plastic */
function setSquare() {
  const C = PAL.teal, t = K.mix(C, '#ffffff', 0.55);
  const outer = [[40, 30], [40, 420], [430, 420]], inner = [[90, 148], [90, 370], [312, 370]];
  const d = K.roundPoly(outer, 0.04) + K.roundPoly(inner, 0.08);
  let ticks = '';
  for (let i = 1; i < 36; i++) { const y = 420 - i * 10; if (y > 80) ticks += 'M40 ' + y + 'H' + (i % 5 ? 52 : 62); }
  for (let i = 1; i < 36; i++) { const x = 40 + i * 10; if (x < 380) ticks += 'M' + x + ' 420V' + (i % 5 ? 408 : 398); }
  return box(40, 30, 430, 420,
    path(d, t, { 'fill-rule': 'evenodd', opacity: 0.92 }) +
    clipTo(K.roundPoly(outer, 0.04), stroke('M40 30L430 420', W, 14, { opacity: 0.4 }) + stroke('M40 30V420', W, 12, { opacity: 0.35 }) + stroke('M40 420H430', C, 12, { opacity: 0.5 })) +
    path(K.roundPoly(inner, 0.08), 'none', { stroke: shade(C, 6), 'stroke-width': 4 }) +
    stroke(ticks, shade(C, -30), 2));
}
add('set-square', 'Set square', 'set square triangle geometry maths drawing instrument ruler angle school', setSquare());

/* protractor with degree ticks */
function protractor() {
  const C = PAL.blue, cx = 320, cy = 320, R = 300, r = 168;
  const d = 'M' + (cx - R) + ' ' + (cy + 30) + 'V' + cy + 'A' + R + ' ' + R + ' 0 0 1 ' + (cx + R) + ' ' + cy + 'V' + (cy + 30) + 'Z' +
    'M' + (cx - r) + ' ' + (cy - 26) + 'A' + r + ' ' + r + ' 0 0 1 ' + (cx + r) + ' ' + (cy - 26) + 'Z';
  let t1 = '', t5 = '', t10 = '';
  for (let a = 0; a <= 180; a++) {
    const len = a % 10 === 0 ? 34 : a % 5 === 0 ? 22 : 12, p0 = polar(cx, cy, R - 4, -a), p1 = polar(cx, cy, R - 4 - len, -a);
    const s = 'M' + f(p0[0]) + ' ' + f(p0[1]) + 'L' + f(p1[0]) + ' ' + f(p1[1]);
    if (a % 10 === 0) t10 += s; else if (a % 5 === 0) t5 += s; else t1 += s;
  }
  let inner = '';
  for (let a = 10; a < 180; a += 10) { const p0 = polar(cx, cy, r + 6, -a), p1 = polar(cx, cy, r + 26, -a); inner += 'M' + f(p0[0]) + ' ' + f(p0[1]) + 'L' + f(p1[0]) + ' ' + f(p1[1]); }
  return box(20, 20, 620, 350,
    path(d, shade(C, 30), { 'fill-rule': 'evenodd', opacity: 0.92 }) +
    stroke('M' + (cx - R + 8) + ' ' + cy + 'A' + (R - 8) + ' ' + (R - 8) + ' 0 0 1 ' + (cx - R * 0.5) + ' ' + f(cy - R * 0.84), W, 8, { opacity: 0.5 }) +
    rect(cx - R, cy + 22, 2 * R, 8, C, { opacity: 0.35 }) +
    stroke(t1, shade(C, -30), 1.6) + stroke(t5, shade(C, -30), 2.4) + stroke(t10, shade(C, -38), 3) + stroke(inner, shade(C, -20), 2) +
    stroke('M' + (cx - R + 12) + ' ' + cy + 'H' + (cx - 14) + 'M' + (cx + 14) + ' ' + cy + 'H' + (cx + R - 12), shade(C, -30), 2) +
    stroke('M' + cx + ' ' + (cy - 14) + 'V' + (cy + 18) + 'M' + (cx - 14) + ' ' + cy + 'H' + (cx + 14), shade(C, -38), 3));
}
add('protractor', 'Protractor', 'protractor angle degrees geometry maths instrument measure semicircle school', protractor());

/* a tapered bar from p0 (width w0) to p1 (width w1) */
function bar(p0, p1, w0, w1) {
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1], l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l;
  return poly([[p0[0] + nx * w0 / 2, p0[1] + ny * w0 / 2], [p1[0] + nx * w1 / 2, p1[1] + ny * w1 / 2], [p1[0] - nx * w1 / 2, p1[1] - ny * w1 / 2], [p0[0] - nx * w0 / 2, p0[1] - ny * w0 / 2]]);
}
/* drawing compass with a pencil */
function compass() {
  const S = '#aab2c0', B = PAL.blue, H = [200, 96];
  const L = [74, 452], Rk = [312, 372];
  const lu = (k) => [H[0] + (L[0] - H[0]) * k, H[1] + (L[1] - H[1]) * k], ru = (k) => [H[0] + (Rk[0] - H[0]) * k, H[1] + (Rk[1] - H[1]) * k];
  const dir = [Rk[0] - H[0], Rk[1] - H[1]], dl = Math.hypot(dir[0], dir[1]), u = [dir[0] / dl, dir[1] / dl];
    const ang = Math.atan2(u[1], u[0]) * 180 / Math.PI - 90;
  return box(69, 6, 364, 478,
    path(bar(H, L, 26, 10), S) + path(bar([H[0] - 4, H[1]], [L[0] + 3, L[1] - 6], 8, 3), W, { opacity: 0.45 }) +
    path(bar(lu(0.86), [L[0] - 4, L[1] + 26], 7, 1.5), '#6b7383') +
    g(cpencil(PAL.amber, 124, 22), { transform: tr(Rk[0] - u[0] * 14, Rk[1] - u[1] * 14) + ' ' + rot(ang + 180) }) +
    path(bar(H, Rk, 26, 16), S) + path(bar([H[0] - 3, H[1] + 2], [Rk[0] - 6, Rk[1] - 2], 8, 5), W, { opacity: 0.45 }) +
    g(path(rrect(-18, -26, 36, 52, 8), shade(B, -8)) + rect(-18, -26, 10, 52, W, { opacity: 0.25 }) + rect(-18, -6, 36, 4, shade(B, -26)) + rect(-18, 4, 36, 4, shade(B, -26)), { transform: tr(Rk[0], Rk[1]) + ' ' + rot(ang) }) +
    stroke('M' + f(lu(0.5)[0]) + ' ' + f(lu(0.5)[1]) + 'L' + f(ru(0.5)[0]) + ' ' + f(ru(0.5)[1]), '#6b7383', 5) + circle(ru(0.5)[0], ru(0.5)[1], 8, '#6b7383') +
    path(rrect(188, 6, 24, 62, 9), shade(B, -8)) + [18, 28, 38, 48].map(y => rect(188, y, 24, 3, shade(B, -28))).join('') + rect(190, 8, 6, 58, W, { opacity: 0.3, rx: 3 }) +
    circle(200, 92, 30, B) + path(crescent(200, 92, 30, -6, -6, 30), shade(B, -16)) + circle(200, 92, 11, S) + circle(197, 89, 4, W, { opacity: 0.7 }));
}
add('compass', 'Drawing compass', 'compass geometry maths circle drawing instrument divider school stationery', compass());

/* two-tone eraser */
function eraser() {
  const A = PAL.red, Bc = PAL.blue, dx = 44, dy = -46;
  const face = (pts, c) => path(poly(pts), c, { stroke: c, 'stroke-width': 6, 'stroke-linejoin': 'round' });
  return box(57, 111, 505, 283,
    face([[60, 160], [60 + dx, 160 + dy], [262 + dx, 160 + dy], [262, 160]], shade(A, 12)) +
    face([[262, 160], [262 + dx, 160 + dy], [458 + dx, 160 + dy], [458, 160]], shade(Bc, 12)) +
    face([[458, 160], [458 + dx, 160 + dy], [458 + dx, 280 + dy], [458, 280]], shade(Bc, -16)) +
    face([[60, 160], [262, 160], [262, 280], [60, 280]], A) + face([[262, 160], [458, 160], [458, 280], [262, 280]], Bc) +
    rect(64, 166, 194, 10, W, { opacity: 0.25 }) + rect(266, 166, 188, 10, W, { opacity: 0.25 }) +
    path(rrect(110, 196, 104, 48, 6), W, { opacity: 0.9 }) + path(rrect(306, 196, 104, 48, 6), W, { opacity: 0.9 }));
}
add('eraser', 'Two-tone eraser', 'eraser rubber stationery school correct mistake pencil red blue', eraser());

/* pencil sharpener: a block with a conical hole and a screwed blade */
function sharpener() {
  const C = PAL.violet, dv = [130, -90];
  const F = [[80, 200], [250, 200], [250, 330], [80, 330]];
  const top = [[80, 200], [80 + dv[0], 200 + dv[1]], [250 + dv[0], 200 + dv[1]], [250, 200]];
  const side = [[250, 200], [250 + dv[0], 200 + dv[1]], [250 + dv[0], 330 + dv[1]], [250, 330]];
  const face = (pts, c) => path(poly(pts), c, { stroke: c, 'stroke-width': 8, 'stroke-linejoin': 'round' });
  const bl = [[118, 186], [214, 186], [316, 116], [220, 116]];
  return box(76, 106, 384, 334,
    face(top, shade(C, 14)) + face(side, shade(C, -14)) + face(F, C) +
    path(poly(bl), '#cfd5df') + path(poly([[118, 186], [214, 186], [216, 180], [122, 180]]), '#eef1f5') + stroke('M214 186L316 116', '#8a92a3', 2) +
    circle(240, 150, 11, '#8a92a3') + circle(240, 150, 7, '#b4bbc8') + stroke('M234 150H246', '#6b7383', 2.5) +
    circle(165, 266, 44, shade(C, -30)) + circle(171, 271, 32, '#3b2f45') + circle(176, 275, 14, '#1f1a26') +
    path(crescent(165, 266, 44, 7, 7, 44), INK, { opacity: 0.25 }) +
    rect(84, 206, 162, 8, W, { opacity: 0.18 }));
}
add('sharpener', 'Pencil sharpener', 'sharpener pencil stationery school blade desk sharpen', sharpener());

/* open scissors */
function scissors() {
  const R = PAL.red;
  const half = (flip) => {
    const ring = 'M-46 172A46 56 0 1 0 46 172A46 56 0 1 0 -46 172Z';
    return g(path('M-15 10C-19 -80 -15 -168 1 -248Q6 -258 10 -248L13 10Z', '#b9c0cc') + path('M-15 10C-19 -80 -15 -168 1 -248Q4 -252 4 -246L1 10Z', '#e6e9ef') +
      stroke('M10 -246L12 8', '#8a92a3', 2) +
      path(bar([0, 0], [0, 110], 26, 18), '#9aa3b2') + rect(-13, 0, 8, 108, W, { opacity: 0.35 }) +
      stroke(ring, shade(R, -16), 22) + stroke(ring, R, 15, { transform: tr(-2.5, -2.5) }) +
      stroke('M-40 150A46 56 0 0 1 -10 117', W, 5, { opacity: 0.45 }) + path(rrect(-15, 96, 30, 26, 8), shade(R, -6)) + rect(-15, 100, 30, 6, W, { opacity: 0.2 }),
      { transform: rot(flip ? -16 : 16) + (flip ? ' matrix(-1 0 0 1 0 0)' : '') });
  };
  return box(-114, -257, 114, 232, half(true) + half(false) + circle(0, 0, 13, '#6b7383') + circle(-3, -3, 5, '#d3d8e0'));
}
add('scissors', 'Scissors', 'scissors cut craft paper art school stationery cutting tool', scissors());

/* white glue bottle with an orange cap */
function glue() {
  const O = PAL.orange, bodyD = 'M128 392V204Q128 154 178 148H242Q292 154 292 204V392Q292 408 276 408H144Q128 408 128 392Z';
  const cap = 'M178 126H242L220 40Q210 26 200 40Z';
  return box(128, 22, 292, 408,
    path(cap, O) + path('M210 126H242L220 40Q215 33 210 34Z', shade(O, -12)) + path(rrect(202, 22, 16, 22, 5), shade(O, -6)) +
    path(rrect(174, 104, 72, 30, 6), shade(O, -8)) + [184, 196, 208, 220, 232].map(x => rect(x, 106, 4, 26, shade(O, -24))).join('') +
    rect(186, 132, 48, 20, '#e6e9ef') +
    path(bodyD, '#f4f6f9') + clipTo(bodyD, rect(250, 140, 42, 268, '#d5dae3') + rect(140, 160, 16, 240, W)) +
    path(rrect(128, 240, 164, 110, 0), O) + rect(250, 240, 42, 110, INK, { opacity: 0.14 }) + rect(128, 240, 164, 10, W, { opacity: 0.2 }) +
    path(rrect(156, 262, 108, 66, 8), W));
}
add('glue-bottle', 'Glue bottle', 'glue bottle craft paste stick art school stationery adhesive project', glue());

/* paper clip */
function paperClip() {
  const d = 'M66 112V316A24 24 0 0 0 114 316V74A46 46 0 0 0 22 74V350A34 34 0 0 0 90 350V150';
  return box(14.5, 20.5, 120.5, 390.5, stroke(d, '#8a92a3', 13) + stroke(d, '#d3d8e0', 7) + stroke(d, W, 2.5, { transform: tr(-1.5, -1.5), opacity: 0.8 }));
}
add('paper-clip', 'Paper clip', 'paper clip paperclip office attach stationery document school', paperClip());

/* push pin, tilted */
function pushPin() {
  const R = PAL.red;
  const body = path('M-50 -150V-122Q-28 -112 -24 -96V-74Q-58 -66 -60 -54V-46H60V-54Q58 -66 24 -74V-96Q28 -112 50 -122V-150Z', R) +
    path('M14 -150H50V-122Q28 -112 24 -96V-74Q58 -66 60 -54V-46H20Z', shade(R, -14)) +
    rect(-44, -148, 10, 30, W, { opacity: 0.3, rx: 5 }) +
    ellipse(0, -150, 50, 15, shade(R, 14)) + ellipse(-14, -154, 18, 5, W, { opacity: 0.4 }) +
    ellipse(0, -48, 60, 14, shade(R, -26));
  const needle = path('M-6 -40H6L1 76Q0 80 -1 76Z', '#aab2c0') + path('M-6 -40H0V78L-1 76Z', '#d3d8e0');
  return box(-90, -174, 130, 97, g(needle + body, { transform: rot(28) }));
}
add('push-pin', 'Push pin', 'push pin thumbtack drawing pin notice board cork board office school', pushPin());

/* ================================================================ batch 3: paper, boards, bags and buildings */

/* points rotated by deg around (cx, cy) */
const rotP = (pts, deg, cx, cy) => { const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180); return pts.map(p => [cx + (p[0] - cx) * c - (p[1] - cy) * s, cy + (p[0] - cx) * s + (p[1] - cy) * c]); };
/* a bevelled wooden frame: outer box x, y, w, h and rail width t (light on the top and left rails) */
function woodFrame(x, y, w, h, t, c, r) {
  const o = rrect(x, y, w, h, r == null ? 12 : r), X = x + w, Y = y + h;
  return clipTo(o,
    path(poly([[x, y], [X, y], [X - t, y + t], [x + t, y + t]]), shade(c, 10)) + path(poly([[x, y], [x + t, y + t], [x + t, Y - t], [x, Y]]), shade(c, 4)) +
    path(poly([[X, y], [X, Y], [X - t, Y - t], [X - t, y + t]]), shade(c, -8)) + path(poly([[x, Y], [x + t, Y - t], [X - t, Y - t], [X, Y]]), shade(c, -14)));
}

/* spiral notebook with ruled lines and a margin */
function spiralNotebook() {
  const C = PAL.orange, page = rrect(60, 60, 340, 420, 10);
  let lines = '', holes = '', rings = '';
  for (let y = 144; y <= 456; y += 26) lines += 'M60 ' + y + 'H400';
  for (let i = 0; i < 11; i++) { const x = 82 + i * 29.6; holes += circ(x, 90, 7); rings += 'M' + f(x) + ' 90V48A9 9 0 0 1 ' + f(x + 18) + ' 48V60'; }
  return box(60, 36, 412, 492,
    path(rrect(72, 72, 340, 420, 12), shade(C, -6)) + path(rrect(66, 66, 340, 420, 11), '#e9e2d3') +
    path(page, PAPER) + clipTo(page, stroke(lines, '#a9cdf0', 2.5) + stroke('M114 60V480', '#f29a9a', 2.5) + rect(330, 60, 70, 420, INK, { opacity: 0.03 })) +
    path(holes, '#4a5163') + stroke(rings, '#7f8898', 7) + stroke(rings, '#dde1e8', 2.5, { transform: tr(-1.5, -1) }));
}
add('spiral-notebook', 'Spiral notebook', 'spiral notebook ruled lines notes homework diary jotter school stationery writing', spiralNotebook());

/* school exercise book with a name label */
function exerciseBook() {
  const C = PAL.emerald, cover = rrect(60, 40, 320, 420, [4, 14, 14, 4]);
  return box(60, 40, 390, 470,
    path(rrect(66, 50, 324, 420, [4, 14, 14, 4]), '#e2d6bf') + path(rrect(64, 46, 320, 418, [4, 13, 13, 4]), PAPER) +
    path(cover, C) + clipTo(cover, rect(60, 40, 44, 420, shade(C, -12)) + rect(104, 40, 4, 420, INK, { opacity: 0.15 }) + rect(108, 40, 272, 12, W, { opacity: 0.16 }) + rect(336, 40, 44, 420, INK, { opacity: 0.08 })) +
    stroke('M82 58V444', W, 2.5, { 'stroke-dasharray': '8 8', opacity: 0.45 }) +
    path(rrect(138, 118, 206, 160, 14), W) + rect(138, 264, 206, 14, INK, { opacity: 0.04 }) +
    stroke('M166 172H316M166 208H316M166 244H316', '#c9ced8', 3) +
    rect(108, 398, 272, 14, W, { opacity: 0.28 }) + rect(108, 418, 272, 5, W, { opacity: 0.28 }));
}
add('exercise-book', 'Exercise book with name label', 'exercise book notebook copy name label class subject homework school student cover', exerciseBook());

/* closed hardback book with a ribbon bookmark */
function bookmarkBook() {
  const C = PAL.red, GD = PAL.gold, cover = rrect(60, 36, 300, 404, [6, 12, 12, 6]);
  let edge = '';
  for (let y = 60; y < 440; y += 9) edge += 'M362 ' + y + 'H372';
  return box(60, 36, 378, 506,
    path('M300 420H334V500L317 484L300 500Z', shade(GD, -4)) + path('M317 420H334V500L317 484Z', shade(GD, -16)) +
    path(rrect(70, 48, 304, 400, 8), '#efe3cc') + stroke(edge, '#d9cbb0', 2) +
    path(cover, C) + clipTo(cover, rect(60, 36, 38, 404, shade(C, -12)) + rect(98, 36, 5, 404, INK, { opacity: 0.18 }) + rect(103, 36, 257, 12, W, { opacity: 0.18 }) + rect(320, 36, 40, 404, INK, { opacity: 0.1 })) +
    path(rrect(128, 80, 196, 316, 10), 'none', { stroke: GD, 'stroke-width': 5 }) + path(rrect(142, 94, 168, 288, 6), 'none', { stroke: GD, 'stroke-width': 2, opacity: 0.8 }) +
    path(rrect(160, 150, 132, 84, 8), GD) + rect(160, 150, 132, 10, W, { opacity: 0.25 }) +
    path(K.softStar(226, 320, 5, 22, 10, -90, 0.12), GD));
}
add('book-bookmark', 'Book with a bookmark', 'book bookmark ribbon hardback reading library novel story school literature', bookmarkBook());

/* clipboard with a blank sheet */
function clipboard() {
  const Bd = '#b97a42', board = rrect(50, 50, 340, 440, 18);
  return box(50, 22, 390, 490,
    vol(board, Bd, 12, 10, 10) + rect(62, 62, 316, 6, W, { opacity: 0.14 }) +
    rect(86, 106, 280, 360, INK, { opacity: 0.14 }) + rect(80, 98, 280, 360, PAPER) +
    path('M150 82Q150 60 172 60H182Q186 22 220 22Q254 22 258 60H268Q290 60 290 82V112Q290 120 282 120H158Q150 120 150 112Z', '#aab2c0') +
    path('M150 82Q150 60 172 60H182Q186 22 220 22Q254 22 258 60H268Q290 60 290 82V88H150Z', '#d3d8e0') +
    ellipse(220, 48, 16, 11, shade(Bd, -16)) + rect(158, 106, 124, 8, '#8a92a3', { rx: 4 }));
}
add('clipboard', 'Clipboard with paper', 'clipboard paper checklist form register attendance notes teacher office blank', clipboard());

/* three sticky notes, the front one with a curled corner */
function stickyNotes() {
  const note = (cx, cy, s, deg, c, curl) => {
    const h = s / 2, k = s * 0.22;
    const P0 = [[cx - h, cy - h], [cx + h, cy - h]];
    let body, extra = '';
    if (curl) {
      const pts = P0.concat([[cx + h, cy + h - k], [cx + h - k, cy + h], [cx - h, cy + h]]);
      body = path(poly(rotP(pts, deg, cx, cy)), c);
      extra = path(poly(rotP([[cx + h, cy + h - k], [cx + h - k, cy + h], [cx + h - k * 1.1, cy + h - k * 1.1]], deg, cx, cy)), INK, { opacity: 0.12, transform: tr(4, 5) }) +
        path(poly(rotP([[cx + h, cy + h - k], [cx + h - k, cy + h], [cx + h - k * 1.08, cy + h - k * 1.08]], deg, cx, cy)), shade(c, -14)) +
        path(poly(rotP([[cx + h, cy + h - k], [cx + h - k * 0.4, cy + h - k * 0.4 - 4], [cx + h - k * 1.08, cy + h - k * 1.08]], deg, cx, cy)), shade(c, 8), { opacity: 0.6 });
    } else body = path(poly(rotP(P0.concat([[cx + h, cy + h], [cx - h, cy + h]]), deg, cx, cy)), c);
    const band = path(poly(rotP([[cx - h, cy - h], [cx + h, cy - h], [cx + h, cy - h + s * 0.14], [cx - h, cy - h + s * 0.14]], deg, cx, cy)), shade(c, -6));
    const sh = path(poly(rotP([[cx - h, cy - h], [cx + h, cy - h], [cx + h, cy + h], [cx - h, cy + h]], deg, cx, cy)), INK, { opacity: 0.1, transform: tr(5, 7) });
    return (curl ? '' : sh) + body + band + extra;
  };
  return box(27, 17, 444, 425,
    note(170, 160, 250, -9, PAL.rose) + note(300, 190, 250, 7, PAL.sky) + note(220, 290, 260, -2, PAL.yellow, true));
}
add('sticky-notes', 'Sticky notes', 'sticky notes post memo reminder note paper office school yellow pink blue blank', stickyNotes());


/* whiteboard on an easel stand */
function easelBoard() {
  const ST = '#8a92a3';
  const leg = (x0, y0, x1, y1, c) => stroke('M' + x0 + ' ' + y0 + 'L' + x1 + ' ' + y1, c, 16);
  return box(70, 20, 530, 568,
    leg(300, 80, 300, 548, '#6b7383') + leg(150, 90, 94, 566, ST) + leg(450, 90, 506, 566, ST) +
    stroke('M150 90L94 566', W, 4, { opacity: 0.35, transform: tr(-4, 0) }) + stroke('M450 90L506 566', W, 4, { opacity: 0.35, transform: tr(-4, 0) }) +
    stroke('M108 450H492', '#6b7383', 8) +
    path(rrect(280, 20, 40, 30, 6), '#6b7383') +
    path(rrect(70, 40, 460, 330, 10), '#c3c9d4') + rect(70, 40, 460, 8, W, { opacity: 0.5, rx: 4 }) + rect(70, 360, 460, 10, '#9aa3b2', { rx: 4 }) +
    rect(86, 56, 428, 298, W) + path(poly([[380, 56], [440, 56], [300, 354], [240, 354]]), '#eef2f7') + path(poly([[460, 56], [480, 56], [340, 354], [320, 354]]), '#eef2f7') +
    path(rrect(86, 372, 428, 20, 6), '#aab2c0') + rect(86, 372, 428, 6, '#d3d8e0', { rx: 3 }) +
    path(rrect(140, 360, 70, 13, 6.5), PAL.blue) + rect(140, 360, 22, 13, '#2b2f3a', { rx: 6 }) +
    path(rrect(226, 360, 70, 13, 6.5), PAL.red) + rect(226, 360, 22, 13, '#2b2f3a', { rx: 6 }));
}
add('whiteboard-easel', 'Whiteboard on an easel', 'whiteboard easel stand board presentation classroom teacher lesson blank marker', easelBoard());

/* cork notice board */
function corkBoard() {
  const CK = '#d9a066', rnd = K.rng(7);
  let dk = '', lt = '';
  for (let i = 0; i < 150; i++) { const x = 42 + rnd() * 516, y = 42 + rnd() * 316, r = 1.4 + rnd() * 2; if (i % 2) dk += circ(x, y, r); else lt += circ(x, y, r * 0.8); }
  return box(0, 0, 600, 400,
    woodFrame(0, 0, 600, 400, 30, WOOD, 12) + rect(30, 30, 540, 340, CK) + path(dk, shade(CK, -14), { opacity: 0.7 }) + path(lt, shade(CK, 12), { opacity: 0.8 }) +
    rect(30, 30, 540, 10, INK, { opacity: 0.18 }) + rect(30, 40, 10, 330, INK, { opacity: 0.12 }));
}
add('cork-board', 'Cork notice board', 'cork board notice board pin board bulletin display classroom announcement blank', corkBoard());

/* school backpack */
function backpack() {
  const C = PAL.blue, A = PAL.amber;
  const body = 'M60 430V160C60 90 112 56 180 56C248 56 300 90 300 160V430Q300 452 278 452H82Q60 452 60 430Z';
  const pocket = rrect(92, 276, 176, 150, 34);
  const zipA = 'M84 214C84 128 124 90 180 90C236 90 276 128 276 214';
  return box(34, 14, 326, 452,
    stroke('M150 64V44Q150 24 170 24H190Q210 24 210 44V64', shade(C, -20), 12) +
    path(rrect(34, 250, 44, 176, 16), shade(C, -18)) + path(rrect(282, 250, 44, 176, 16), shade(C, -22)) +
    vol(body, C, 22, 16, 12) + clipTo(body, rect(60, 418, 240, 40, INK, { opacity: 0.16 })) +
    stroke(zipA, shade(C, -26), 10) + stroke(zipA, '#e9ecf1', 5, { 'stroke-dasharray': '3 4', 'stroke-linecap': 'butt' }) +
    vol(pocket, shade(C, 8), 10, 8, 12) +
    stroke('M118 306Q180 296 242 306', shade(C, -26), 9) + stroke('M118 306Q180 296 242 306', '#e9ecf1', 4.5, { 'stroke-dasharray': '3 4', 'stroke-linecap': 'butt' }) +
    path(rrect(150, 340, 60, 30, 8), A) + rect(150, 340, 60, 8, W, { opacity: 0.25 }) +
    path(rrect(234, 304, 12, 34, 6), A) + path(rrect(266, 170, 12, 36, 6), A) + rect(266, 170, 5, 36, W, { opacity: 0.3, rx: 2.5 }));
}
add('backpack', 'School backpack', 'backpack school bag rucksack student kids back to school satchel', backpack());

/* school building with a bell tower */
function schoolBuilding() {
  const BR = '#cf5a3c', TR = '#fff7ec', GL = '#bfe0f2', RF = '#4a5163';
  const win = (x, y, w, h) => rect(x - 5, y - 5, w + 10, h + 10, TR) + rect(x, y, w, h, GL) + path(poly([[x, y + h * 0.55], [x + w * 0.55, y], [x + w * 0.8, y], [x, y + h * 0.85]]), W, { opacity: 0.5 }) +
    stroke('M' + f(x + w / 2) + ' ' + y + 'V' + (y + h) + 'M' + x + ' ' + f(y + h * 0.45) + 'H' + (x + w), TR, 4) + rect(x - 8, y + h + 4, w + 16, 6, TR);
  let mortar = '';
  for (let y = 248; y < 440; y += 16) mortar += 'M50 ' + y + 'H200M400 ' + y + 'H550';
  for (let y = 176; y < 440; y += 16) mortar += 'M200 ' + y + 'H400';
  let wins = '';
  [70, 116, 162].forEach(x => { wins += win(x, 262, 30, 52) + win(x, 346, 30, 52) + win(600 - x - 30, 262, 30, 52) + win(600 - x - 30, 346, 30, 52); });
  wins += win(222, 196, 34, 56) + win(344, 196, 34, 56) + win(222, 290, 34, 56) + win(344, 290, 34, 56);
  return box(20, 6, 580, 458,
    path(poly([[250, 58], [300, 8], [350, 58]]), RF) + path(poly([[300, 8], [350, 58], [300, 58]]), INK, { opacity: 0.2 }) +
    rect(262, 56, 76, 96, BR) + rect(254, 52, 92, 10, TR) + path('M282 128V88A18 18 0 0 1 318 88V128Z', '#5a2c22') +
    path('M288 116C290 104 290 92 300 90C310 92 310 104 312 116Z', PAL.gold) + rect(286, 114, 28, 5, shade(PAL.gold, -14), { rx: 2.5 }) + circle(300, 121, 3.5, shade(PAL.gold, -14)) +
    rect(50, 232, 150, 208, shade(BR, -6)) + rect(400, 232, 150, 208, shade(BR, -6)) + rect(200, 160, 200, 280, BR) +
    stroke(mortar, W, 1.5, { opacity: 0.13 }) +
    rect(400, 234, 14, 206, INK, { opacity: 0.12 }) +
    rect(44, 224, 162, 10, TR) + rect(394, 224, 162, 10, TR) + rect(50, 234, 150, 6, INK, { opacity: 0.12 }) + rect(400, 234, 150, 6, INK, { opacity: 0.12 }) +
    path(poly([[186, 168], [300, 92], [414, 168]]), TR) + path(poly([[204, 160], [300, 102], [396, 160]]), BR) + rect(196, 160, 208, 10, TR) + rect(200, 170, 200, 6, INK, { opacity: 0.12 }) +
    circle(300, 136, 21, TR) + circle(300, 136, 16, W) + stroke('M300 136V125M300 136L308 140', INK, 3) +
    wins +
    path('M268 440V378A32 32 0 0 1 332 378V440Z', TR) + path('M274 440V380A26 26 0 0 1 326 380V440Z', '#8d5524') + rect(299, 360, 2, 80, '#6b3f1a') +
    circle(292, 410, 3, PAL.gold) + circle(308, 410, 3, PAL.gold) +
    rect(250, 440, 100, 8, '#c3c9d4') + rect(238, 448, 124, 8, '#aab2c0') + rect(20, 448, 560, 10, '#9aa3b2', { rx: 3 }));
}
add('school-building', 'School building with bell tower', 'school building schoolhouse bell tower campus education classroom admission college institute', schoolBuilding());

/* brass hand bell with a wooden handle */
function handBell() {
  const GD = PAL.gold, WD = '#9a5b2a';
  const body = 'M150 146C110 146 100 190 98 240C96 290 86 318 54 342H246C214 318 204 290 202 240C200 190 190 146 150 146Z';
  return box(44, 12, 256, 390,
    circle(150, 370, 18, shade(GD, -26)) +
    vol(circ(150, 38, 26), WD, 6, 6, 12) + path(rrect(137, 58, 26, 84, 10), WD) + rect(137, 58, 9, 84, W, { opacity: 0.18, rx: 4 }) + rect(155, 58, 8, 84, INK, { opacity: 0.18 }) +
    path(rrect(122, 132, 56, 18, 8), shade(WD, -10)) +
    path(body, GD) + vb(body, 140, 350, [[160, 210, shade(GD, -14)], [118, 130, W, 0.35], [136, 142, W, 0.25]]) +
    path(rrect(42, 336, 216, 24, 12), shade(GD, -10)) + rect(48, 338, 204, 6, W, { opacity: 0.35, rx: 3 }) + rect(150, 336, 108, 24, INK, { opacity: 0.1 }));
}
add('hand-bell', 'Hand bell', 'hand bell school bell ring class period assembly break time gold brass', handBell());

/* student microscope */
function microscope() {
  const C = '#2c4a7c', CH = '#c3c9d4';
  const arm = 'M226 424V340C226 300 268 286 274 240C280 194 258 160 226 132L196 156C220 178 234 204 230 238C226 270 190 290 190 336V424Z';
  return box(50, 22, 300, 464,
    path(rrect(50, 420, 250, 44, 14), C) + rect(50, 420, 250, 10, W, { opacity: 0.15, rx: 5 }) + rect(50, 452, 250, 12, INK, { opacity: 0.2 }) +
    ellipse(140, 420, 28, 7, '#fff3c4') +
    vol(arm, C, 8, 6, 12) +
    path(rrect(124, 316, 32, 26, 5), '#5a6172') + path(rrect(118, 338, 44, 10, 4), CH) +
    path(rrect(60, 298, 204, 18, 5), INK) + rect(60, 298, 204, 5, '#5a6172', { rx: 2.5 }) +
    stroke('M82 294L132 290M168 290L218 294', CH, 5) +
    path(rrect(148, 116, 84, 50, 16), C) + rect(148, 116, 84, 10, W, { opacity: 0.15, rx: 5 }) +
    path(rrect(116, 96, 48, 124, 9), C) + rect(116, 96, 14, 124, W, { opacity: 0.16, rx: 6 }) + rect(150, 96, 14, 124, INK, { opacity: 0.16 }) +
    path(rrect(124, 34, 32, 70, 6), CH) + rect(124, 34, 10, 70, W, { opacity: 0.45, rx: 4 }) + path(rrect(119, 22, 42, 16, 6), INK) +
    path('M108 216H172L180 238H100Z', '#3a3f4b') +
    path(rrect(130, 236, 20, 42, 4), CH) + rect(130, 236, 7, 42, W, { opacity: 0.45 }) + rect(130, 266, 20, 5, PAL.red) +
    g(path(rrect(-8, 0, 16, 32, 4), CH) + rect(-8, 0, 5, 32, W, { opacity: 0.45 }) + rect(-8, 22, 16, 4, PAL.amber), { transform: tr(108, 234) + ' ' + rot(28) }) +
    circle(234, 252, 26, '#3a3f4b') + circle(234, 252, 20, '#5a6172') + circle(234, 252, 11, CH) + circle(231, 249, 4, W, { opacity: 0.7 }));
}
add('microscope', 'Microscope', 'microscope science biology lab laboratory experiment cells research school study', microscope());

/* ================================================================ batch 4: maths, art, science, lunch */

/* stroke digits in a 10 x 16 box (round caps), for keys and small labels */
const DIG = {
  0: 'M5 0C1 0 0 4 0 8C0 12 1 16 5 16C9 16 10 12 10 8C10 4 9 0 5 0Z',
  1: 'M2 3.5L6 0V16',
  2: 'M0.5 4C0.5 1.5 2.5 0 5 0C7.5 0 9.5 1.5 9.5 4.2C9.5 7.5 0 11 0 16H10',
  3: 'M0.5 2.5C1.5 0.8 3 0 5 0C7.6 0 9.3 1.6 9.3 4C9.3 6.4 7.4 7.6 4.6 7.6C7.8 7.6 10 9.2 10 11.8C10 14.5 7.8 16 5 16C2.8 16 1 15 0 13.2',
  4: 'M7.5 16V0L0 11H10',
  5: 'M9 0H1.5L0.8 7C2 6.2 3.4 5.8 5 5.8C8 5.8 10 7.8 10 10.8C10 14 7.8 16 4.8 16C2.6 16 1 15 0 13.5',
  6: 'M8.5 1C7.6 0.3 6.5 0 5.3 0C2 0 0 3.5 0 9C0 13.5 2 16 5 16C8 16 10 14 10 11C10 8 8 6.2 5.2 6.2C3 6.2 1 7.4 0.2 9.5',
  7: 'M0 0H10L3.5 16',
  8: 'M5 7.4C2.4 7.4 0.8 6 0.8 3.8C0.8 1.5 2.6 0 5 0C7.4 0 9.2 1.5 9.2 3.8C9.2 6 7.6 7.4 5 7.4C2.2 7.4 0 9 0 11.7C0 14.4 2.2 16 5 16C7.8 16 10 14.4 10 11.7C10 9 7.8 7.4 5 7.4Z',
  9: 'M1.5 15C2.4 15.7 3.5 16 4.7 16C8 16 10 12.5 10 7C10 2.5 8 0 5 0C2 0 0 2 0 5C0 8 2 9.8 4.8 9.8C7 9.8 9 8.6 9.8 6.5'
};
const digit = (n, cx, cy, s, c, sw) => g(stroke(DIG[n], c, sw / s), { transform: tr(cx - 5 * s, cy - 8 * s) + ' scale(' + f(s) + ')' });

/* wooden abacus with coloured beads */
function abacus() {
  const WD = '#b5703a', cols = [PAL.red, PAL.orange, PAL.yellow, PAL.emerald, PAL.blue], left = [3, 7, 5, 2, 8];
  let rods = '', beads = '';
  cols.forEach((c, i) => {
    const y = 58 + (i + 0.5) * 286 / 5;
    rods += 'M74 ' + f(y) + 'H426';
    for (let k = 0; k < 10; k++) {
      const x = k < left[i] ? 90 + k * 31 : 410 - (9 - k) * 31;
      beads += ellipse(x, y, 15, 22, shade(c, -16)) + ellipse(x - 2, y - 2.5, 12.5, 19, c) + ellipse(x - 5, y - 10, 3.5, 5.5, W, { opacity: 0.55 });
    }
  });
  const post = (x) => vol(rrect(x, 24, 34, 386, 8), WD, 6, 0, 12);
  return box(28, 24, 472, 418,
    post(40) + post(426) + stroke(rods, '#9aa3b2', 5) + beads +
    path(rrect(36, 22, 428, 34, 9), WD) + rect(36, 22, 428, 9, W, { opacity: 0.2, rx: 4 }) + rect(36, 48, 428, 8, INK, { opacity: 0.15 }) +
    path(rrect(36, 344, 428, 34, 9), WD) + rect(36, 344, 428, 9, W, { opacity: 0.2, rx: 4 }) + rect(36, 370, 428, 8, INK, { opacity: 0.15 }) +
    path(rrect(28, 400, 58, 18, 7), shade(WD, -14)) + path(rrect(414, 400, 58, 18, 7), shade(WD, -14)));
}
add('abacus', 'Wooden abacus', 'abacus counting beads maths numbers kids learning frame school arithmetic', abacus());

/* pocket calculator */
function calculator() {
  const C = '#34446a', KY = '#e9ecf1', OP = PAL.orange, RD = PAL.red;
  const key = (x, y, w, c, sym) => path(rrect(x, y, w, 46, 11), shade(c, -16)) + path(rrect(x, y, w, 41, 11), c) + rect(x + 6, y + 4, w - 12, 5, W, { opacity: 0.3, rx: 2.5 }) + (sym || '');
  const X = [70, 126, 182, 238], Y = [178, 236, 294, 352, 410];
  const cx = (i) => X[i] + 22, cy = (j) => Y[j] + 20.5;
  const sw = 4.5, wc = W, dk = '#3a3f4b';
  const plus = (i, j, c) => stroke('M' + (cx(i) - 9) + ' ' + cy(j) + 'H' + (cx(i) + 9) + 'M' + cx(i) + ' ' + (cy(j) - 9) + 'V' + (cy(j) + 9), c, sw);
  let keys = key(X[0], Y[0], 44, RD, stroke('M' + (cx(0) + 6) + ' ' + (cy(0) - 6) + 'A9 9 0 1 0 ' + (cx(0) + 6) + ' ' + (cy(0) + 6), wc, sw)) +
    key(X[1], Y[0], 44, '#b8c0cc', stroke('M' + (cx(1) - 8) + ' ' + (cy(0) - 3) + 'H' + (cx(1) + 8) + 'M' + cx(1) + ' ' + (cy(0) - 11) + 'V' + (cy(0) + 5) + 'M' + (cx(1) - 8) + ' ' + (cy(0) + 10) + 'H' + (cx(1) + 8), dk, 3.5)) +
    key(X[2], Y[0], 44, '#b8c0cc', stroke('M' + (cx(2) + 8) + ' ' + (cy(2 - 2) - 9) + 'L' + (cx(2) - 8) + ' ' + (cy(0) + 9), dk, 3.5) + circle(cx(2) - 6, cy(0) - 6, 3.2, dk) + circle(cx(2) + 6, cy(0) + 6, 3.2, dk)) +
    key(X[3], Y[0], 44, OP, stroke('M' + (cx(3) - 9) + ' ' + cy(0) + 'H' + (cx(3) + 9), wc, sw) + circle(cx(3), cy(0) - 8, 3, wc) + circle(cx(3), cy(0) + 8, 3, wc)) +
    key(X[3], Y[1], 44, OP, stroke('M' + (cx(3) - 7) + ' ' + (cy(1) - 7) + 'L' + (cx(3) + 7) + ' ' + (cy(1) + 7) + 'M' + (cx(3) + 7) + ' ' + (cy(1) - 7) + 'L' + (cx(3) - 7) + ' ' + (cy(1) + 7), wc, sw)) +
    key(X[3], Y[2], 44, OP, stroke('M' + (cx(3) - 9) + ' ' + cy(2) + 'H' + (cx(3) + 9), wc, sw)) +
    key(X[3], Y[3], 44, OP, plus(3, 3, wc)) +
    key(X[3], Y[4], 44, OP, stroke('M' + (cx(3) - 9) + ' ' + (cy(4) - 5) + 'H' + (cx(3) + 9) + 'M' + (cx(3) - 9) + ' ' + (cy(4) + 5) + 'H' + (cx(3) + 9), wc, sw));
  [[7, 8, 9], [4, 5, 6], [1, 2, 3]].forEach((row, j) => row.forEach((n, i) => { keys += key(X[i], Y[j + 1], 44, KY, digit(n, cx(i), cy(j + 1), 1.05, dk, 3.2)); }));
  keys += key(X[0], Y[4], 100, KY, digit(0, 98, cy(4), 1.05, dk, 3.2)) + key(X[2], Y[4], 44, KY, circle(cx(2), cy(4) + 6, 3.5, dk));
  const body = rrect(40, 20, 280, 470, 30);
  return box(40, 20, 320, 490,
    vol(body, C, 10, 8, 10) + rect(56, 26, 248, 8, W, { opacity: 0.12, rx: 4 }) +
    path(rrect(66, 56, 228, 98, 14), '#222b40') + path(rrect(78, 68, 204, 74, 8), '#cfe3d4') + path(poly([[78, 68], [282, 68], [282, 80], [78, 100]]), W, { opacity: 0.25 }) +
    digit(0, 262, 105, 1.9, '#3c4a40', 3.6) + keys);
}
add('calculator', 'Calculator', 'calculator maths sums arithmetic numbers accounts exam school office', calculator());

/* path d rotated by deg around (cx, cy): absolute M L H V C Q A Z only, so the rotation is baked into the coordinates */
function xf(d, deg, cx, cy) {
  const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180);
  const pp = (X, Y) => f(cx + (X - cx) * c - (Y - cy) * s) + ' ' + f(cy + (X - cx) * s + (Y - cy) * c);
  const tk = d.match(/[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?/g);
  let i = 0, out = '', cmd = '', x = 0, y = 0, sx = 0, sy = 0;
  const n = () => parseFloat(tk[i++]);
  while (i < tk.length) {
    if (/[A-Za-z]/.test(tk[i])) cmd = tk[i++];
    if (cmd === 'M') { x = n(); y = n(); sx = x; sy = y; out += 'M' + pp(x, y); cmd = 'L'; }
    else if (cmd === 'L') { x = n(); y = n(); out += 'L' + pp(x, y); }
    else if (cmd === 'H') { x = n(); out += 'L' + pp(x, y); }
    else if (cmd === 'V') { y = n(); out += 'L' + pp(x, y); }
    else if (cmd === 'C') { const a = [n(), n(), n(), n(), n(), n()]; out += 'C' + pp(a[0], a[1]) + ' ' + pp(a[2], a[3]) + ' ' + pp(a[4], a[5]); x = a[4]; y = a[5]; }
    else if (cmd === 'Q') { const a = [n(), n(), n(), n()]; out += 'Q' + pp(a[0], a[1]) + ' ' + pp(a[2], a[3]); x = a[2]; y = a[3]; }
    else if (cmd === 'A') { const a = [n(), n(), n(), n(), n(), n(), n()]; out += 'A' + f(a[0]) + ' ' + f(a[1]) + ' ' + f(a[2] + deg) + ' ' + a[3] + ' ' + a[4] + ' ' + pp(a[5], a[6]); x = a[5]; y = a[6]; }
    else if (cmd === 'Z' || cmd === 'z') { out += 'Z'; x = sx; y = sy; }
    else throw new Error('xf: unsupported command ' + cmd);
  }
  return out;
}
const ellD = (cx, cy, rx, ry) => 'M' + f(cx - rx) + ' ' + f(cy) + 'A' + f(rx) + ' ' + f(ry) + ' 0 1 0 ' + f(cx + rx) + ' ' + f(cy) + 'A' + f(rx) + ' ' + f(ry) + ' 0 1 0 ' + f(cx - rx) + ' ' + f(cy) + 'Z';
const rectD = (x, y, w, h) => 'M' + f(x) + ' ' + f(y) + 'H' + f(x + w) + 'V' + f(y + h) + 'H' + f(x) + 'Z';

/* rolled diploma tied with a ribbon (drawn level, then turned with xf) */
function diploma() {
  const PA = '#f6ead0', R = PAL.red, X = (d) => xf(d, -18, 260, 220);
  const tail = (x, dir) => path(X('M' + x + ' 236L' + (x + dir * 30) + ' 330L' + (x + dir * 14) + ' 318L' + (x + dir * 6) + ' 340L' + (x - dir * 14) + ' 246Z'), shade(R, -8));
  return box(53, 102, 459, 340,
    path(X(rrect(70, 160, 380, 96, 8)), PA) + path(X(rectD(78, 160, 364, 16)), W, { opacity: 0.6 }) + path(X(rectD(78, 230, 364, 26)), '#d8c49c', { opacity: 0.8 }) +
    path(X(ellD(70, 208, 16, 48)), '#e6d0a4') +
    path(X(ellD(450, 208, 16, 48)), '#efdcb5') + stroke(X('M447 226A7 20 0 1 1 457 198') + X('M449 214A3.5 10 0 1 1 454 202'), '#cbb385', 3) +
    tail(250, -1) + tail(270, 1) +
    path(X(rectD(244, 156, 32, 104)), R) + path(X(rectD(244, 156, 32, 10)), W, { opacity: 0.2 }) + path(X(rectD(266, 156, 10, 104)), INK, { opacity: 0.12 }) +
    path(X('M260 196C240 160 196 160 200 192C204 220 240 214 260 204Z'), R) + path(X('M260 196C280 160 324 160 320 192C316 220 280 214 260 204Z'), shade(R, -10)) +
    stroke(X('M258 198C244 178 218 176 216 190'), shade(R, 12), 5) +
    path(X(rrect(246, 186, 28, 26, 9)), shade(R, -16)));
}
add('diploma', 'Diploma scroll with ribbon', 'diploma scroll certificate degree graduation award ribbon convocation achievement school college', diploma());

/* an irregular paint dab */
function blobD(x, y, r, seed) {
  const rnd = K.rng(seed), pts = [];
  for (let i = 0; i < 7; i++) pts.push(polar(x, y, r * (0.84 + rnd() * 0.24), i * 360 / 7 + rnd() * 18));
  return smooth(pts, true, 0.5);
}
/* artist palette with paint and a brush */
function palette() {
  const WD = '#e2ad6b', cx = 260, cy = 210;
  const pts = [];
  for (let i = 0; i < 24; i++) {
    const a = i * 15, k = a === 15 ? 0.8 : a === 30 ? 0.62 : a === 45 ? 0.8 : 1;
    const p = polar(0, 0, 1, a);
    pts.push([cx + p[0] * 228 * k, cy + p[1] * 162 * k]);
  }
  const outer = smooth(pts, true, 0.5), hole = circ(336, 244, 22);
  const blob = (x, y, r, c, seed) => { const d = blobD(x, y, r, seed); return path(d, shade(c, -12)) + clipTo(d, path(d, c), tr(-3, -3)) + ellipse(x - r * 0.32, y - r * 0.36, r * 0.22, r * 0.13, W, { opacity: 0.55, transform: rot(-30, x - r * 0.32, y - r * 0.36) }); };
  const P0 = [128, 412], P1 = [420, 112], L = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]), d = [(P1[0] - P0[0]) / L, (P1[1] - P0[1]) / L];
  const at = (t) => [P0[0] + d[0] * t, P0[1] + d[1] * t];
  const ang = Math.atan2(d[1], d[0]) * 180 / Math.PI, tipBase = at(330);
  return box(28, 44, 492, 418,
    path(outer + hole, shade(WD, -14), { 'fill-rule': 'evenodd' }) + clipTo(outer, path(outer + hole, WD, { 'fill-rule': 'evenodd' }), tr(-14, -12)) +
    path(circ(336, 244, 25) + hole, shade(WD, -24), { 'fill-rule': 'evenodd' }) +
    blob(118, 196, 34, PAL.red, 3) + blob(176, 114, 32, PAL.yellow, 5) + blob(268, 86, 33, PAL.blue, 9) + blob(364, 118, 30, PAL.emerald, 11) + blob(140, 290, 30, PAL.purple, 13) + blob(232, 334, 27, W, 17) +
    path(bar(P0, at(270), 16, 26), '#c0392b') + path(bar(at(8), at(262), 5, 8), W, { opacity: 0.3, transform: tr(-4, -3) }) +
    path(bar(at(266), at(318), 22, 20), '#c3c9d4') + path(bar(at(270), at(316), 6, 6), W, { opacity: 0.6, transform: tr(-4, -4) }) +
    g(path('M0 -11C22 -12 44 -8 62 0C44 8 22 12 0 11Z', '#8d5524') + path('M30 -11C42 -10 52 -6 62 0C52 6 42 10 30 11Z', PAL.blue), { transform: tr(tipBase[0], tipBase[1]) + ' ' + rot(ang) }));
}
add('paint-palette', 'Paint palette with brush', 'paint palette brush art painting colours drawing craft artist school class', palette());

/* three open paint pots with a brush */
function paintPots() {
  const JW = '#f1f3f7';
  const pot = (cx, c, h) => {
    const top = 330 - h, body = rrect(cx - 56, top, 112, h, 16);
    const drip = (x, w, len) => 'M' + x + ' ' + (top + 2) + 'H' + (x + w) + 'V' + (top + len) + 'A' + (w / 2) + ' ' + (w / 2) + ' 0 0 1 ' + x + ' ' + (top + len) + 'Z';
    return path(body, JW) + clipTo(body, rect(cx - 56, top + h * 0.46, 112, h * 0.36, c) + rect(cx + 30, top, 26, h, INK, { opacity: 0.1 }) + rect(cx - 50, top, 12, h, W, { opacity: 0.8 })) +
      ellipse(cx, top + 2, 56, 14, '#dde1e8') + ellipse(cx, top + 3, 47, 9.5, c) + ellipse(cx - 12, top + 1, 18, 3.5, W, { opacity: 0.35 }) +
      path(drip(cx + 6, 20, 42), c) + path(drip(cx - 30, 14, 22), c) + path(drip(cx + 32, 12, 16), c);
  };
  return box(24, 22, 396, 330,
    pot(80, PAL.red, 130) + path(bar([210, 182], [262, 50], 12, 9), '#8d5524') + path(bar([259, 58], [267, 36], 14, 14), '#c3c9d4') + path(bar([266, 38], [272, 22], 12, 2), PAL.yellow) + pot(210, PAL.yellow, 150) + pot(340, PAL.blue, 120));
}
add('paint-pots', 'Paint pots', 'paint pots poster colours art craft painting jars kids school activity', paintPots());




/* smiley reward sticker */
function smiley() {
  const GD = PAL.amber, BR = '#6b3f1a';
  return box(18, 18, 382, 382,
    path(K.scallop(200, 200, 170, 22, 6), shade(GD, -10)) + circle(200, 200, 158, W) + circle(200, 200, 146, PAL.yellow) +
    path(crescent(200, 200, 146, -14, -14, 146), shade(PAL.yellow, -8)) +
    ellipse(148, 168, 14, 22, BR) + ellipse(252, 168, 14, 22, BR) + ellipse(144, 160, 4.5, 7, W) + ellipse(248, 160, 4.5, 7, W) +
    stroke('M118 226Q200 306 282 226', BR, 14) +
    ellipse(112, 240, 20, 12, PAL.coral, { opacity: 0.45 }) + ellipse(288, 240, 20, 12, PAL.coral, { opacity: 0.45 }) +
    path('M96 140A112 112 0 0 1 150 84', 'none', { stroke: W, 'stroke-width': 12, 'stroke-linecap': 'round', opacity: 0.5 }));
}
add('smiley-sticker', 'Smiley reward sticker', 'smiley sticker reward happy face good job well done praise kids merit badge', smiley());

/* scatter of shiny star stickers */
function starStickers() {
  const st = (x, y, r, c, a) => {
    const d = K.softStar(x, y, 5, r, r * 0.5, -90 + a, 0.2);
    return path(d, INK, { opacity: 0.12, transform: tr(4, 6) }) + path(d, W, { stroke: W, 'stroke-width': r * 0.22, 'stroke-linejoin': 'round' }) +
      vol(d, c, r * 0.1, r * 0.1, 12) + ellipse(x - r * 0.22, y - r * 0.3, r * 0.14, r * 0.08, W, { opacity: 0.6, transform: rot(-30, x - r * 0.22, y - r * 0.3) });
  };
  return box(28, 16, 476, 394,
    st(150, 140, 120, PAL.gold, -6) + st(360, 110, 82, PAL.red, 10) + st(390, 300, 92, PAL.blue, -12) + st(190, 320, 70, PAL.emerald, 14) + st(296, 214, 46, PAL.pink, 4));
}
add('star-stickers', 'Star stickers', 'star stickers reward gold star merit kids praise good work shiny school', starStickers());

/* magnifying glass */
function magnifier() {
  const RM = shade(PAL.teal, -8), H = '#a0612f';
  return box(64, 64, 436, 436,
    stroke('M318 318L414 414', shade(H, -14), 44) + stroke('M318 318L414 414', H, 32, { transform: tr(-4, -4) }) + stroke('M326 322L404 400', W, 6, { opacity: 0.3, transform: tr(-10, -4) }) +
    stroke('M286 286L320 320', '#4a5163', 36) +
    circle(200, 200, 110, '#dff1fb', { opacity: 0.85 }) +
    path('M126 172A82 82 0 0 1 176 120', 'none', { stroke: W, 'stroke-width': 14, 'stroke-linecap': 'round', opacity: 0.85 }) + path('M120 204A82 82 0 0 1 122 192', 'none', { stroke: W, 'stroke-width': 14, 'stroke-linecap': 'round', opacity: 0.85 }) +
    path(K.circ(200, 200, 136) + K.circ(200, 200, 110), RM, { 'fill-rule': 'evenodd' }) +
    path('M80 170A124 124 0 0 1 170 76', 'none', { stroke: W, 'stroke-width': 6, 'stroke-linecap': 'round', opacity: 0.3 }));
}
add('magnifying-glass', 'Magnifying glass', 'magnifying glass search find explore investigate science lens zoom detective', magnifier());

/* conical flask and beaker */
function labGlass() {
  const GL = '#e3f1f8', ED = '#b6d0df';
  const flask = 'M128 64V178L62 342Q52 374 92 374H208Q248 374 238 342L172 178V64Z';
  const beaker = 'M258 156H404V356Q404 374 386 374H276Q258 374 258 356V176Q246 166 244 156Z';
  let ticks = '';
  [200, 240, 280, 320].forEach((y, i) => { ticks += 'M404 ' + y + 'H' + (i % 2 ? 384 : 374); });
  return box(54, 46, 408, 377,
    path(beaker, GL, { opacity: 0.9 }) + clipTo(beaker, rect(244, 248, 162, 128, PAL.blue) + ellipse(331, 248, 80, 10, shade(PAL.blue, 18)) + circle(300, 320, 7, W, { opacity: 0.5 }) + circle(340, 296, 5, W, { opacity: 0.5 }) + circle(366, 340, 4, W, { opacity: 0.5 })) +
    path(beaker, 'none', { stroke: ED, 'stroke-width': 6, 'stroke-linejoin': 'round' }) + stroke(ticks, shade(ED, -16), 3) + stroke('M274 186V340', W, 8, { opacity: 0.8 }) +
    path(flask, GL, { opacity: 0.9 }) + clipTo(flask, rect(52, 262, 196, 114, PAL.lime) + ellipse(150, 262, 70, 9, shade(PAL.lime, 16)) + circle(120, 330, 8, W, { opacity: 0.5 }) + circle(160, 300, 6, W, { opacity: 0.5 }) + circle(190, 340, 5, W, { opacity: 0.5 })) +
    path(flask, 'none', { stroke: ED, 'stroke-width': 6, 'stroke-linejoin': 'round' }) + path(rrect(118, 52, 64, 16, 8), ED) +
    stroke('M140 80V178L84 318', W, 8, { opacity: 0.8 }) +
    circle(160, 236, 7, PAL.lime, { opacity: 0.6 }) + circle(146, 206, 5, PAL.lime, { opacity: 0.5 }) + circle(156, 180, 3.5, PAL.lime, { opacity: 0.4 }));
}
add('beaker-flask', 'Beaker and flask', 'beaker flask science lab chemistry experiment laboratory test liquid school', labGlass());

/* kids water bottle with a flip spout */
function waterBottle() {
  const C = PAL.sky, LD = '#eef1f5';
  const body = 'M112 150Q112 128 134 128H226Q248 128 248 150V196Q236 214 236 240V420Q236 452 204 452H156Q124 452 124 420V240Q124 214 112 196Z';
  return box(100, 24, 278, 452,
    stroke('M232 98C282 98 286 40 240 40', '#c3c9d4', 12) +
    path(rrect(150, 24, 40, 60, 14), LD) + rect(150, 24, 12, 60, W, { opacity: 0.6, rx: 6 }) + rect(178, 24, 12, 60, '#c3c9d4', { opacity: 0.6, rx: 6 }) +
    path(rrect(118, 74, 124, 60, 14), LD) + rect(118, 120, 124, 14, '#c3c9d4') + rect(220, 74, 22, 60, '#c3c9d4', { opacity: 0.6, rx: 8 }) +
    vol(body, C, 14, 0, 14) + clipTo(body, path(K.wave(100, 260, 330, 10, 80) + 'V380H100Z', W, { opacity: 0.9 }) + path(K.wave(100, 260, 344, 10, 80) + 'V360H100Z', shade(C, -6), { opacity: 0.5 }) + rect(136, 150, 14, 280, W, { opacity: 0.3 })));
}
add('water-bottle', 'Water bottle', 'water bottle drink sipper kids school lunch hydration sports flask', waterBottle());

/* steel tiffin carrier (lunch box) */
function tiffin() {
  const S = '#c3c9d4', D = '#8a92a3', L = '#eef1f5';
  const tier = (y, h) => {
    const d = 'M74 ' + y + 'H286V' + (y + h - 8) + 'Q286 ' + (y + h) + ' 278 ' + (y + h) + 'H82Q74 ' + (y + h) + ' 74 ' + (y + h - 8) + 'Z';
    return path(d, S) + clipTo(d, rect(74, y, 36, h, L) + rect(118, y, 10, h, L, { opacity: 0.7 }) + rect(246, y, 40, h, D, { opacity: 0.7 })) +
      path(rrect(66, y - 6, 228, 14, 7), '#d3d8e0') + rect(66, y - 6, 228, 5, W, { opacity: 0.6, rx: 2.5 });
  };
  return box(42, 30, 318, 428,
    stroke('M52 400V156Q52 54 180 54Q308 54 308 156V400', D, 13) + stroke('M49 396V156Q49 51 180 51', W, 3, { opacity: 0.5 }) +
    path(rrect(150, 40, 60, 24, 10), '#5a6172') +
    path('M74 146Q74 110 180 110Q286 110 286 146Z', S) + path('M74 146Q74 110 180 110Q200 110 214 112Q150 118 120 146Z', L, { opacity: 0.7 }) + rect(170, 96, 20, 20, D, { rx: 4 }) +
    tier(148, 88) + tier(242, 88) + tier(336, 88) +
    [160, 254, 348].map(y => path(rrect(40, y - 4, 26, 22, 5), D) + path(rrect(294, y - 4, 26, 22, 5), D)).join(''));
}
add('tiffin-box', 'Steel tiffin box', 'tiffin box lunch box dabba steel carrier food school office lunch india', tiffin());

/* ================================================================ batch 5: blocks, symbols, grading, mascot, furniture */

/* bold letter and number shapes in a 100 x 120 box (fill-rule evenodd for the counters) */
const GLYPH = {
  A: 'M0 120L37 0H63L100 120H75L67 94H33L25 120ZM39 73H61L50 35Z',
  B: 'M4 0H56C80 0 94 12 94 31C94 45 86 54 74 58C90 62 100 74 100 89C100 109 84 120 60 120H4ZM28 21V50H52C64 50 70 44 70 35.5C70 27 64 21 52 21ZM28 70V99H56C68 99 75 93.5 75 84.5C75 75.5 68 70 56 70Z',
  C: 'M94 30C85 11 70 0 52 0C22 0 2 25 2 60C2 95 22 120 52 120C70 120 85 109 94 90L72 79C67 91 61 97 52 97C37 97 27 83 27 60C27 37 37 23 52 23C61 23 67 29 72 41Z',
  1: 'M20 30L54 0H77V97H98V120H22V97H52V33L35 47Z',
  2: 'M8 36C10 14 28 0 52 0C78 0 94 15 94 37C94 56 82 68 62 83L42 98H96V120H6V101L50 66C64 55 69 48 69 38C69 28 62 22 52 22C41 22 33 29 32 41Z',
  3: 'M8 30C14 11 31 0 52 0C78 0 94 13 94 33C94 47 86 56 74 59C89 63 98 74 98 89C98 108 80 120 52 120C28 120 12 109 4 90L27 80C31 92 40 98 52 98C66 98 74 92 74 84C74 74 66 70 52 70H42V50H52C63 50 70 45 70 37C70 29 62 22 52 22C42 22 35 28 31 38Z'
};
const glyph = (ch, cx, cy, hgt, c, a) => g(path(GLYPH[ch], c, Object.assign({ 'fill-rule': 'evenodd' }, a)), { transform: tr(cx - 50 * hgt / 120, cy - hgt / 2) + ' scale(' + f(hgt / 120) + ')' });

/* a wooden toy block with a coloured panel and a letter on the front */
function toyBlock(x, y, s, c, ch) {
  const WDL = '#f3d7a7', dx = s * 0.3, dy = -s * 0.24, m = s * 0.1;
  const face = (pts, col) => path(poly(pts), col, { stroke: col, 'stroke-width': 5, 'stroke-linejoin': 'round' });
  const top = [[x, y], [x + dx, y + dy], [x + s + dx, y + dy], [x + s, y]], side = [[x + s, y], [x + s + dx, y + dy], [x + s + dx, y + s + dy], [x + s, y + s]];
  const inset = (pts) => { const cx = pts.reduce((a, p) => a + p[0], 0) / 4, cy = pts.reduce((a, p) => a + p[1], 0) / 4; return pts.map(p => [cx + (p[0] - cx) * 0.74, cy + (p[1] - cy) * 0.7]); };
  return face(top, shade(WDL, 6)) + face(side, shade(WDL, -14)) + face([[x, y], [x + s, y], [x + s, y + s], [x, y + s]], WDL) +
    path(poly(inset(top)), shade(c, 7)) + path(poly(inset(side)), shade(c, -14)) +
    path(rrect(x + m, y + m, s - 2 * m, s - 2 * m, s * 0.06), c) + rect(x + m, y + m, s - 2 * m, s * 0.06, W, { opacity: 0.18 }) +
    glyph(ch, x + s / 2 + 3, y + s / 2 + 4, s * 0.5, INK, { opacity: 0.2 }) + glyph(ch, x + s / 2, y + s / 2, s * 0.5, W);
}
function alphaBlocks() {
  return box(28, 50, 384, 392, toyBlock(30, 240, 150, PAL.red, 'A') + toyBlock(186, 240, 150, PAL.blue, 'B') + toyBlock(108, 90, 150, PAL.emerald, 'C'));
}
add('abc-blocks', 'Alphabet blocks A B C', 'alphabet blocks abc letters kids nursery kindergarten preschool toy learning reading', alphaBlocks());

function numberBlocks() {
  return box(30, 74, 621, 260, toyBlock(30, 110, 150, PAL.orange, '1') + toyBlock(228, 110, 150, PAL.teal, '2') + toyBlock(426, 110, 150, PAL.purple, '3'));
}
add('123-blocks', 'Number blocks 1 2 3', 'number blocks 123 counting maths kids nursery kindergarten toy numbers learning', numberBlocks());

/* chunky maths symbols: plus, minus, times, divide, equals */
function mathSymbols() {
  const sym = (d, c, dots) => stroke(d, shade(c, -20), 34, { transform: tr(0, 7) }) + (dots || []).map(p => circle(p[0], p[1] + 7, 16, shade(c, -20))).join('') +
    stroke(d, c, 34) + (dots || []).map(p => circle(p[0], p[1], 16, c)).join('');
  const hl = (d) => stroke(d, W, 7, { opacity: 0.35 });
  return box(21, 16, 649, 135,
    sym('M38 72H114M76 34V110', PAL.red) + hl('M40 64H58M68 42V52') +
    sym('M168 72H244', PAL.orange) + hl('M170 64H190') +
    sym('M304 40L364 100M364 40L304 100', PAL.emerald) + hl('M306 34L316 44') +
    sym('M422 72H498', PAL.blue, [[460, 32], [460, 112]]) + hl('M424 64H444') + circle(455, 27, 4, W, { opacity: 0.45 }) +
    sym('M556 52H632M556 92H632', PAL.purple) + hl('M558 44H578'));
}
add('maths-symbols', 'Maths symbols', 'maths symbols plus minus times divide equals add subtract multiply arithmetic sums numbers', mathSymbols());

/* marked test paper with an A+ grade */
function testPaper() {
  const R = PAL.red, GR = '#d5dae3';
  let rows = '';
  [168, 236, 304, 372].forEach((y, i) => {
    rows += path(rrect(122, y, i % 2 ? 190 : 220, 11, 5.5), GR) + path(rrect(122, y + 24, i % 2 ? 150 : 120, 11, 5.5), GR) +
      stroke('M80 ' + (y + 12) + 'L91 ' + (y + 23) + 'L110 ' + (y - 2), R, 7);
  });
  return box(58, 30, 388, 456,
    rect(66, 40, 320, 416, INK, { opacity: 0.12 }) + rect(58, 30, 320, 416, PAPER) +
    path(rrect(84, 62, 110, 12, 6), '#aab2c0') + stroke('M84 100H220', GR, 3) + stroke('M84 128H190', GR, 3) +
    rows +
    path(rrect(70, 40, 30, 8, 3), '#9aa3b2', { transform: rot(-35, 85, 44) }) +
    glyph('A', 270, 96, 72, R) + stroke('M318 82H344M331 69V95', R, 8.5) +
    stroke('M248 56C282 34 354 42 362 88C368 130 308 146 264 138C226 128 212 94 236 64C242 58 250 54 258 52', R, 5));
}
add('test-paper-a-plus', 'Test paper with A+ grade', 'test paper exam result a plus grade marks top score report card worksheet correct teacher', testPaper());

/* stack of books with an apple on top */
function booksApple() {
  return box(20, -40, 490, 314, booksArt() + g(appleArt(), { transform: tr(171, -40) + ' scale(0.42)' }));
}
add('books-apple', 'Books with an apple', 'books apple teacher stack school reading education knowledge back to school', booksApple());

/* wise owl with glasses on a book */
function owl() {
  const B = '#9a6a44', BL = '#e9d3b0', OR = PAL.orange, GL = '#2c3550';
  const body = 'M200 72C292 72 330 150 330 250C330 350 282 404 200 404C118 404 70 350 70 250C70 150 108 72 200 72Z';
  const tuft = 'M98 150L82 44Q124 66 160 100Z';
  const wing = 'M84 214C44 264 52 336 108 380C118 320 120 256 84 214Z';
  const belly = 'M200 222C262 222 292 280 288 332C284 382 250 400 200 400C150 400 116 382 112 332C108 280 138 222 200 222Z';
  let chev = '';
  [[170, 270], [230, 270], [140, 310], [200, 310], [260, 310], [170, 350], [230, 350]].forEach(p => { chev += 'M' + (p[0] - 14) + ' ' + p[1] + 'Q' + p[0] + ' ' + (p[1] + 14) + ' ' + (p[0] + 14) + ' ' + p[1]; });
  const eye = (x) => circle(x, 172, 50, shade(B, 22)) + circle(x, 172, 40, W) + circle(x + 4, 176, 22, '#6b3f1a') + circle(x + 4, 176, 13, INK) + circle(x - 4, 166, 6, W);
  return box(56, 44, 344, 456,
    path(tuft, shade(B, -10)) + mirrorX(path(tuft, shade(B, -10)), 200) +
    vol(body, B, 20, 14, 10) +
    path(belly, BL) + stroke(chev, shade(BL, -14), 4) +
    path(wing, shade(B, -14)) + mirrorX(path(wing, shade(B, -18)), 200) +
    eye(150) + eye(250) +
    path(K.circ(150, 172, 52) + K.circ(150, 172, 44), GL, { 'fill-rule': 'evenodd' }) + path(K.circ(250, 172, 52) + K.circ(250, 172, 44), GL, { 'fill-rule': 'evenodd' }) +
    stroke('M190 160Q200 150 210 160', GL, 7) + stroke('M98 166L84 158M302 166L316 158', GL, 7) +
    path('M200 206L218 226L200 256L182 226Z', OR) + path('M200 206L218 226L200 256Z', shade(OR, -12)) +
    spineBook(56, 398, 288, 58, PAL.blue) +
    [170, 230].map(x => path('M' + (x - 22) + ' 404Q' + (x - 22) + ' 390 ' + (x - 12) + ' 390H' + (x + 12) + 'Q' + (x + 22) + ' 390 ' + (x + 22) + ' 404Z', OR) +
      stroke('M' + (x - 8) + ' 392V404M' + (x + 8) + ' 392V404', shade(OR, -16), 3)).join(''));
}
add('owl-glasses', 'Wise owl with glasses', 'owl glasses wise teacher mascot reading book knowledge school library bird study', owl());

/* classroom desk with a chair tucked behind */
function deskChair() {
  const WD = '#d9a066', M = PAL.blue;
  const legM = (x0, y0, x1, y1) => stroke('M' + x0 + ' ' + y0 + 'L' + x1 + ' ' + y1, shade(M, -10), 14) + stroke('M' + x0 + ' ' + y0 + 'L' + x1 + ' ' + y1, W, 3, { opacity: 0.35, transform: tr(-3, 0) });
  return box(60, 88, 480, 428,
    stroke('M204 112V200M336 112V200', shade(M, -10), 12) +
    path(rrect(184, 88, 172, 74, 14), WD) + rect(184, 88, 172, 12, W, { opacity: 0.25, rx: 6 }) + rect(184, 148, 172, 14, INK, { opacity: 0.12 }) +
    legM(206, 300, 200, 420) + legM(334, 300, 340, 420) +
    path(rrect(184, 286, 172, 20, 7), shade(WD, -8)) + rect(184, 286, 172, 6, W, { opacity: 0.25, rx: 3 }) +
    legM(92, 226, 92, 418) + legM(448, 226, 448, 418) + stroke('M92 380H448', shade(M, -18), 10) +
    path(rrect(78, 414, 30, 14, 6), INK) + path(rrect(434, 414, 30, 14, 6), INK) + path(rrect(186, 416, 28, 12, 5), INK) + path(rrect(326, 416, 28, 12, 5), INK) +
    path(rrect(84, 224, 372, 60, 6), M) + rect(84, 224, 372, 10, INK, { opacity: 0.18 }) + rect(84, 270, 372, 14, INK, { opacity: 0.1 }) +
    path(rrect(60, 196, 420, 32, 9), WD) + rect(60, 196, 420, 10, W, { opacity: 0.3, rx: 5 }) + rect(60, 220, 420, 8, shade(WD, -16)) +
    g(spineBook(0, 40, 130, 26, PAL.red) + spineBook(10, 14, 112, 26, PAL.amber), { transform: tr(92, 142) }) +
    g(appleArt(), { transform: tr(338, 132) + ' scale(0.2)' }));
}
add('desk-chair', 'Classroom desk and chair', 'desk chair classroom furniture student table study school bench seat', deskChair());

module.exports = { pack: { id: 'gfx-school', title: 'School & teacher', group: 'objects', tags: 'school teacher classroom education student' }, items };
