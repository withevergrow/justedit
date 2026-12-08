'use strict';
/* JustEdit: drawing kit for the design graphics (Elements → Graphics: banners, badges, frames, garlands, shop, school ...).
   Every graphic is drawn here as plain geometry, with no outside source. A set file (sets/*.js) exports
     { pack: { id, title, group, tags }, items: [{ id, title, tags, svg }] }
   where svg is a complete <svg viewBox="..."> string. tools/illustrations/build-graphics.js sanitises it with the same
   convert() as the other packs, which maps the colours to recolourable roles (primary, accent, ink).

   Colour rule (so Edit → Colours recolours well): one main hue family (primary) in tonal shades, at most one second hue
   family (accent), plus neutrals (white highlights, dark ink). Shades of a hue are made with shade(hex, ±lightness%). */

const f = (v) => { let s = (Math.round(v * 10) / 10).toString(); if (s === '-0') s = '0'; return s; };
const pt = (x, y) => f(x) + ' ' + f(y);
const rad = (deg) => deg * Math.PI / 180;
const polar = (cx, cy, r, deg) => [cx + r * Math.cos(rad(deg)), cy + r * Math.sin(rad(deg))];

function hsl(hex) {
  const r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  let h = 0, s = 0;
  if (d) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
  return { h, s, l };
}
function hex(h, s, l) {
  h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; } else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
  return '#' + [r, g, b].map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
}
/* the same hue and saturation, lightness moved by dl percent (negative = darker) */
function shade(c, dl) { const o = hsl(c); return hex(o.h, o.s, o.l + dl / 100); }
/* mix two colours, t = 0..1 */
function mix(a, b, t) {
  const p = (c, i) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
  return '#' + [0, 1, 2].map(i => Math.round(p(a, i) * (1 - t) + p(b, i) * t).toString(16).padStart(2, '0')).join('');
}

/* a curated poster palette: rich, print-friendly, works on white and on dark */
const PAL = {
  red: '#e63946', coral: '#ff6b5b', orange: '#f77f00', amber: '#fcbf49', gold: '#f2b632', yellow: '#ffd23f',
  lime: '#8ac926', green: '#2a9d8f', emerald: '#1b9e5a', teal: '#169c9c', sky: '#4cc9f0', blue: '#3a86ff',
  navy: '#1d3557', indigo: '#4b3fbf', purple: '#7b2cbf', violet: '#9d4edd', pink: '#ff4d8d', rose: '#f28ab2',
  brown: '#8d5524', tan: '#d4a373', cream: '#fff4e0', paper: '#fffaf0', white: '#ffffff', ink: '#1f2430', grey: '#9aa3b2'
};

function svg(w, h, body, vb) { return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + (vb || ('0 0 ' + f(w) + ' ' + f(h))) + '">' + body + '</svg>'; }
/* element helpers: attrs is an object, null/undefined values are skipped */
function attrs(a) { return Object.keys(a || {}).filter(k => a[k] != null && a[k] !== false).map(k => ' ' + k + '="' + (typeof a[k] === 'number' ? f(a[k]) : a[k]) + '"').join(''); }
const path = (d, fill, a) => '<path d="' + d + '"' + attrs(Object.assign({ fill }, a)) + '/>';
const circle = (cx, cy, r, fill, a) => '<circle' + attrs(Object.assign({ cx, cy, r, fill }, a)) + '/>';
const ellipse = (cx, cy, rx, ry, fill, a) => '<ellipse' + attrs(Object.assign({ cx, cy, rx, ry, fill }, a)) + '/>';
const rect = (x, y, w, h, fill, a) => '<rect' + attrs(Object.assign({ x, y, width: w, height: h, fill }, a)) + '/>';
const line = (x1, y1, x2, y2, stroke, sw, a) => '<line' + attrs(Object.assign({ x1, y1, x2, y2, stroke, 'stroke-width': sw, 'stroke-linecap': 'round' }, a)) + '/>';
const g = (body, a) => '<g' + attrs(a) + '>' + body + '</g>';
/* a stroked path with round caps and joins, no fill */
const stroke = (d, color, sw, a) => path(d, 'none', Object.assign({ stroke: color, 'stroke-width': sw, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, a));

/* ---------------------------------------------------------------- path builders (return a d string) */
function poly(points, closed) { return points.map((p, i) => (i ? 'L' : 'M') + pt(p[0], p[1])).join('') + (closed === false ? '' : 'Z'); }
function rrect(x, y, w, h, r) {
  const rr = Array.isArray(r) ? r : [r, r, r, r];   /* tl tr br bl */
  const [a, b, c, d] = rr.map(v => Math.max(0, Math.min(v, w / 2, h / 2)));
  return 'M' + pt(x + a, y) + 'H' + f(x + w - b) + (b ? 'A' + f(b) + ' ' + f(b) + ' 0 0 1 ' + pt(x + w, y + b) : '') + 'V' + f(y + h - c) +
    (c ? 'A' + f(c) + ' ' + f(c) + ' 0 0 1 ' + pt(x + w - c, y + h) : '') + 'H' + f(x + d) + (d ? 'A' + f(d) + ' ' + f(d) + ' 0 0 1 ' + pt(x, y + h - d) : '') +
    'V' + f(y + a) + (a ? 'A' + f(a) + ' ' + f(a) + ' 0 0 1 ' + pt(x + a, y) : '') + 'Z';
}
function circ(cx, cy, r) { return 'M' + pt(cx - r, cy) + 'a' + f(r) + ' ' + f(r) + ' 0 1 0 ' + f(2 * r) + ' 0a' + f(r) + ' ' + f(r) + ' 0 1 0 ' + f(-2 * r) + ' 0Z'; }
/* regular star / burst: n points, outer r1, inner r2, rotation in degrees (−90 = point up) */
function star(cx, cy, n, r1, r2, rot) {
  rot = rot == null ? -90 : rot;
  const p = [];
  for (let i = 0; i < n * 2; i++) p.push(polar(cx, cy, i % 2 ? r2 : r1, rot + i * 180 / n));
  return poly(p);
}
/* a star with rounded tips: same as star, corners softened by k (0..0.5) */
function softStar(cx, cy, n, r1, r2, rot, k) {
  rot = rot == null ? -90 : rot; k = k == null ? 0.18 : k;
  const p = [];
  for (let i = 0; i < n * 2; i++) p.push(polar(cx, cy, i % 2 ? r2 : r1, rot + i * 180 / n));
  return roundPoly(p, k);
}
/* polygon with every corner rounded: k is the share of each edge used by the curve (0..0.5) */
function roundPoly(p, k) {
  const m = p.length, L = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  let d = '';
  for (let i = 0; i < m; i++) {
    const prev = p[(i - 1 + m) % m], cur = p[i], next = p[(i + 1) % m];
    const a = L(cur, prev, k), b = L(cur, next, k);
    d += (i ? 'L' : 'M') + pt(a[0], a[1]) + 'Q' + pt(cur[0], cur[1]) + ' ' + pt(b[0], b[1]);
  }
  return d + 'Z';
}
function ngon(cx, cy, n, r, rot) { const p = []; for (let i = 0; i < n; i++) p.push(polar(cx, cy, r, (rot == null ? -90 : rot) + i * 360 / n)); return poly(p); }
/* scalloped circle: n bumps on radius r, each bump reaching depth outwards */
function scallop(cx, cy, r, n, depth) {
  let d = '';
  for (let i = 0; i < n; i++) {
    const a0 = i * 360 / n, a1 = (i + 1) * 360 / n, am = (a0 + a1) / 2;
    const p0 = polar(cx, cy, r, a0), p1 = polar(cx, cy, r, a1), c = polar(cx, cy, r + depth * 2, am);
    d += (i ? '' : 'M' + pt(p0[0], p0[1])) + 'Q' + pt(c[0], c[1]) + ' ' + pt(p1[0], p1[1]);
  }
  return d + 'Z';
}
/* wavy circle (sine edge): n waves of amplitude amp */
function wavyCircle(cx, cy, r, n, amp, steps) {
  steps = steps || n * 8;
  const p = [];
  for (let i = 0; i < steps; i++) { const a = i * 360 / steps; p.push(polar(cx, cy, r + amp * Math.cos(rad(a * n)), a)); }
  return smooth(p, true);
}
/* Catmull-Rom spline through points → cubic Béziers (tension 0..1, 0.5 is natural) */
function smooth(p, closed, t) {
  t = t == null ? 0.5 : t;
  const n = p.length; if (n < 2) return '';
  const get = (i) => closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))];
  let d = 'M' + pt(p[0][0], p[0][1]);
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    const c1 = [p1[0] + (p2[0] - p0[0]) * t / 3, p1[1] + (p2[1] - p0[1]) * t / 3];
    const c2 = [p2[0] - (p3[0] - p1[0]) * t / 3, p2[1] - (p3[1] - p1[1]) * t / 3];
    d += 'C' + pt(c1[0], c1[1]) + ' ' + pt(c2[0], c2[1]) + ' ' + pt(p2[0], p2[1]);
  }
  return d + (closed ? 'Z' : '');
}
/* a horizontal sine wave line from x0 to x1 around y */
function wave(x0, x1, y, amp, period) {
  const p = []; const n = Math.max(2, Math.round((x1 - x0) / (period / 8)));
  for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; p.push([x, y + amp * Math.sin((x - x0) / period * Math.PI * 2)]); }
  return smooth(p, false);
}
/* points along a quadratic sag (a hanging string) from (x0,y0) to (x1,y1) dropping by sag at the middle; returns [{x,y,angle}] */
function sagPoints(x0, y0, x1, y1, sag, n) {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 + sag * 2;
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : (i + 0.5) / n;
    const x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x1;
    const y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y1;
    const dx = 2 * (1 - t) * (cx - x0) + 2 * t * (x1 - cx), dy = 2 * (1 - t) * (cy - y0) + 2 * t * (y1 - cy);
    out.push({ x, y, angle: Math.atan2(dy, dx) * 180 / Math.PI });
  }
  return out;
}
function sagPath(x0, y0, x1, y1, sag) { const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 + sag * 2; return 'M' + pt(x0, y0) + 'Q' + pt(cx, cy) + ' ' + pt(x1, y1); }
/* transform helpers */
const tr = (x, y) => 'translate(' + f(x) + ' ' + f(y) + ')';
const rot = (a, x, y) => 'rotate(' + f(a) + (x != null ? ' ' + f(x) + ' ' + f(y) : '') + ')';
/* the same body repeated around a centre n times */
function around(n, cx, cy, fn, start) { let s = ''; for (let i = 0; i < n; i++) s += g(fn(i), { transform: rot((start || 0) + i * 360 / n, cx, cy) }); return s; }
/* the same body mirrored left-right around x = cx */
const mirrorX = (body, cx) => g(body, { transform: 'matrix(-1 0 0 1 ' + f(2 * cx) + ' 0)' });
const mirrorY = (body, cy) => g(body, { transform: 'matrix(1 0 0 -1 0 ' + f(2 * cy) + ')' });
/* a soft ground shadow under an object (dark ink at low opacity) */
const groundShadow = (cx, cy, rx, ry, op) => ellipse(cx, cy, rx, ry, '#1f2430', { opacity: op == null ? 0.12 : op });
/* a deterministic random (seeded), for confetti and scatter */
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

module.exports = { f, pt, rad, polar, hsl, hex, shade, mix, PAL, svg, attrs, path, circle, ellipse, rect, line, g, stroke, poly, rrect, circ, star, softStar, roundPoly, ngon, scallop, wavyCircle, smooth, wave, sagPoints, sagPath, tr, rot, around, mirrorX, mirrorY, groundShadow, rng };
