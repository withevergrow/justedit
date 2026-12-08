#!/usr/bin/env node
/* JustEdit: the "Christmas & winter" element collection (Elements panel, le-studio-xmas.js).
   Writes assets/data/xmas/elements.json (every element's SVG, fetched on demand) and assets/data/xmas/index.json
   (names and search tags only, for search outside the season). Run: node scripts/build-xmas.js

   Every element is drawn here from original geometry (no traced or downloaded art). One drawing of a subject is
   rendered in several art styles by the renderers below, so a designer can keep one style across a whole design:
     line   elegant line art, one stroke weight, two colours
     gold   gold foil look: gradients whose stops are named colours (rose gold, silver and copper are one swap away)
     flat   flat modern colour with a quiet shade side
     wash   watercolour feel: soft translucent layers that pool where they overlap (no raster, no filters)
     folk   Scandinavian folk: symmetric motifs, red on cream with cut-out details (its own drawings)
     doodle playful hand-drawn: wobbly ink outline over an off-register fill
   Colour model: every painted node carries data-role="<role>" next to its real colour (fill, stroke or stop-color), so
   Replace all and brand kits see ordinary colours while the studio can recolour by role (primary, secondary, ...). */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'assets', 'data', 'xmas');

/* ---------- numbers and paths (absolute M L C Q Z only, so the wobble renderers can move every point) ---------- */
const K = 0.5523;
const f1 = (n) => { const v = Math.round(n * 10) / 10; return String(Object.is(v, -0) ? 0 : v); };
function dstr(cmds) {
  let s = '';
  for (const c of cmds) {
    if (c[0] === 'Z') { s += 'Z'; continue; }
    let nums = '';
    for (let i = 1; i < c.length; i++) { const t = f1(c[i]); nums += (i > 1 && t.charAt(0) !== '-' ? ' ' : '') + t; }
    s += c[0] + nums;
  }
  return s;
}
const mapPts = (cmds, fn) => cmds.map((c) => { if (c[0] === 'Z') return c; const o = [c[0]]; for (let i = 1; i < c.length; i += 2) { const p = fn(c[i], c[i + 1]); o.push(p[0], p[1]); } return o; });
const move = (cmds, dx, dy) => mapPts(cmds, (x, y) => [x + dx, y + dy]);
const scaleAt = (cmds, k, cx, cy, ky) => mapPts(cmds, (x, y) => [cx + (x - cx) * k, cy + (y - cy) * (ky == null ? k : ky)]);
function rot(cmds, deg, cx, cy) { const a = deg * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a); return mapPts(cmds, (x, y) => [cx + (x - cx) * cs - (y - cy) * sn, cy + (x - cx) * sn + (y - cy) * cs]); }
const flipX = (cmds, cx) => mapPts(cmds, (x, y) => [2 * cx - x, y]);
const join = (...list) => [].concat(...list);
function ellipse(cx, cy, rx, ry) { const kx = rx * K, ky = ry * K; return [['M', cx + rx, cy], ['C', cx + rx, cy + ky, cx + kx, cy + ry, cx, cy + ry], ['C', cx - kx, cy + ry, cx - rx, cy + ky, cx - rx, cy], ['C', cx - rx, cy - ky, cx - kx, cy - ry, cx, cy - ry], ['C', cx + kx, cy - ry, cx + rx, cy - ky, cx + rx, cy], ['Z']]; }
const circle = (cx, cy, r) => ellipse(cx, cy, r, r);
function rect(x, y, w, h, r) {
  r = Math.min(r || 0, w / 2, h / 2);
  if (!r) return [['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']];
  const k = r * (1 - K);
  return [['M', x + r, y], ['L', x + w - r, y], ['C', x + w - k, y, x + w, y + k, x + w, y + r], ['L', x + w, y + h - r], ['C', x + w, y + h - k, x + w - k, y + h, x + w - r, y + h],
    ['L', x + r, y + h], ['C', x + k, y + h, x, y + h - k, x, y + h - r], ['L', x, y + r], ['C', x, y + k, x + k, y, x + r, y], ['Z']];
}
function poly(pts, closed) { const c = pts.map((p, i) => [i ? 'L' : 'M', p[0], p[1]]); if (closed !== false) c.push(['Z']); return c; }
/* Catmull-Rom through the points, as cubic curves. */
function smooth(pts, closed, t) {
  t = t == null ? 1 : t;
  const n = pts.length, out = [['M', pts[0][0], pts[0][1]]];
  const P = (i) => closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    out.push(['C', p1[0] + (p2[0] - p0[0]) / 6 * t, p1[1] + (p2[1] - p0[1]) / 6 * t, p2[0] - (p3[0] - p1[0]) / 6 * t, p2[1] - (p3[1] - p1[1]) / 6 * t, p2[0], p2[1]]);
  }
  if (closed) out.push(['Z']);
  return out;
}
function starPts(cx, cy, R, r, n, rotDeg) { const pts = []; const a0 = (rotDeg == null ? -90 : rotDeg) * Math.PI / 180; for (let i = 0; i < n * 2; i++) { const a = a0 + i * Math.PI / n, rr = i % 2 ? r : R; pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]); } return pts; }
const star = (cx, cy, R, r, n, rotDeg) => poly(starPts(cx, cy, R, r, n, rotDeg));
/* A star whose tips are softly rounded: each tip is a quadratic through a point just short of it. */
function softStar(cx, cy, R, r, n, round, rotDeg) {
  const pts = starPts(cx, cy, R, r, n, rotDeg), out = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], prev = pts[(i - 1 + pts.length) % pts.length], next = pts[(i + 1) % pts.length];
    if (i % 2) { out.push([out.length ? 'L' : 'M', p[0], p[1]]); continue; }
    const a = [p[0] + (prev[0] - p[0]) * round, p[1] + (prev[1] - p[1]) * round], b = [p[0] + (next[0] - p[0]) * round, p[1] + (next[1] - p[1]) * round];
    out.push([out.length ? 'L' : 'M', a[0], a[1]]); out.push(['Q', p[0], p[1], b[0], b[1]]);
  }
  out.push(['Z']);
  return out;
}
/* A leaf from a to b: two cubic sides bulging by w (asym shifts the widest point). */
function leaf(ax, ay, bx, by, w, asym) {
  asym = asym || 0;
  const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  const t1 = 0.25 + asym, t2 = 0.72 + asym;
  const p = (t, s) => [ax + dx * t + nx * w * s, ay + dy * t + ny * w * s];
  const a1 = p(t1, 1.05), a2 = p(t2, 0.75), b1 = p(t2, -0.75), b2 = p(t1, -1.05);
  return [['M', ax, ay], ['C', a1[0], a1[1], a2[0], a2[1], bx, by], ['C', b1[0], b1[1], b2[0], b2[1], ax, ay], ['Z']];
}
/* A holly leaf: scalloped edge with sharp points between concave arcs. */
function holly(ax, ay, bx, by, W, n) {
  const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
  const side = (s) => { const pts = []; for (let i = 0; i <= n; i++) { const t = i / n; const w = Math.sin(Math.PI * Math.min(0.92, Math.max(0.08, t))) * W * (i === 0 || i === n ? 0 : 1); pts.push([ax + dx * t + nx * w * s, ay + dy * t + ny * w * s, t]); } return pts; };
  const up = side(1), dn = side(-1).reverse();
  const out = [['M', ax, ay]];
  const arc = (p, q, s) => { const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2; const pull = 0.34 * Math.hypot(q[0] - p[0], q[1] - p[1]); out.push(['Q', mx - nx * pull * s, my - ny * pull * s, q[0], q[1]]); };
  for (let i = 1; i < up.length; i++) arc(up[i - 1], up[i], 1);
  for (let i = 1; i < dn.length; i++) arc(dn[i - 1], dn[i], -1);
  out.push(['Z']);
  return out;
}
/* A circular arc from angle a0 to a1 (degrees), as cubics of 90 degrees or less. */
function arc(cx, cy, r, a0, a1, cont) {
  const out = [];
  const segs = Math.max(1, Math.ceil(Math.abs(a1 - a0) / 90));
  const step = (a1 - a0) / segs * Math.PI / 180;
  let a = a0 * Math.PI / 180;
  const k = 4 / 3 * Math.tan(step / 4);
  if (!cont) out.push(['M', cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  for (let i = 0; i < segs; i++) {
    const b = a + step;
    out.push(['C', cx + r * (Math.cos(a) - k * Math.sin(a)), cy + r * (Math.sin(a) + k * Math.cos(a)), cx + r * (Math.cos(b) + k * Math.sin(b)), cy + r * (Math.sin(b) - k * Math.cos(b)), cx + r * Math.cos(b), cy + r * Math.sin(b)]);
    a = b;
  }
  return out;
}
const line = (x1, y1, x2, y2) => [['M', x1, y1], ['L', x2, y2]];
const curve = (x1, y1, cx1, cy1, cx2, cy2, x2, y2) => [['M', x1, y1], ['C', cx1, cy1, cx2, cy2, x2, y2]];
const qline = (x1, y1, cx, cy, x2, y2) => [['M', x1, y1], ['Q', cx, cy, x2, y2]];
/* A ring band (two circles) for the even-odd rule. */
const ring = (cx, cy, r1, r2) => join(circle(cx, cy, r1), arcRev(cx, cy, r2));
function arcRev(cx, cy, r) { const c = circle(cx, cy, r); return mapPts(c, (x, y) => [x, 2 * cy - y]); }

/* deterministic noise */
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function wobble(cmds, amp, seed) { const r = rng(seed); return mapPts(cmds, (x, y) => [x + (r() - 0.5) * 2 * amp, y + (r() - 0.5) * 2 * amp]); }
/* Wobble that keeps a closed shape closed: the same offset for a point seen twice. */
function wobbleShape(cmds, amp, seed) {
  const r = rng(seed), memo = {};
  return mapPts(cmds, (x, y) => { const key = f1(x) + ',' + f1(y); if (!memo[key]) memo[key] = [(r() - 0.5) * 2 * amp, (r() - 0.5) * 2 * amp]; return [x + memo[key][0], y + memo[key][1]]; });
}
/* More points along a shape (lines cut every `step`, curves halved), so a wobble makes an organic edge. */
function subdivide(cmds, step) {
  const out = [];
  let x = 0, y = 0, sx = 0, sy = 0;
  const lerp = (a, b, t) => a + (b - a) * t;
  cmds.forEach((c) => {
    if (c[0] === 'M') { x = sx = c[1]; y = sy = c[2]; out.push(c); return; }
    if (c[0] === 'Z') { const n = Math.floor(Math.hypot(sx - x, sy - y) / step); for (let i = 1; i <= n; i++) out.push(['L', lerp(x, sx, i / (n + 1)), lerp(y, sy, i / (n + 1))]); out.push(c); x = sx; y = sy; return; }
    if (c[0] === 'L') { const n = Math.floor(Math.hypot(c[1] - x, c[2] - y) / step); for (let i = 1; i <= n; i++) out.push(['L', lerp(x, c[1], i / (n + 1)), lerp(y, c[2], i / (n + 1))]); out.push(c); x = c[1]; y = c[2]; return; }
    if (c[0] === 'C') {
      const p0 = [x, y], p1 = [c[1], c[2]], p2 = [c[3], c[4]], p3 = [c[5], c[6]];
      if (Math.hypot(p3[0] - p0[0], p3[1] - p0[1]) < step * 1.5) { out.push(c); x = c[5]; y = c[6]; return; }
      const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const a = m(p0, p1), b = m(p1, p2), cc = m(p2, p3), d = m(a, b), e = m(b, cc), mid = m(d, e);
      out.push(['C', a[0], a[1], d[0], d[1], mid[0], mid[1]], ['C', e[0], e[1], cc[0], cc[1], p3[0], p3[1]]);
      x = p3[0]; y = p3[1]; return;
    }
    if (c[0] === 'Q') { out.push(c); x = c[3]; y = c[4]; }
  });
  return out;
}
function bbox(cmds) { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; mapPts(cmds, (x, y) => { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); return [x, y]; }); return [a, b, c, d]; }

/* ---------- palettes: role -> colour, per style ---------- */
const PAL = {
  line: { ink: '#24392F', accent: '#B4873C' },
  gold: { 'gold-hi': '#F6E3AE', gold: '#D2A85A', 'gold-lo': '#9A7032' },
  flat: { primary: '#C8373D', 'primary-2': '#9A2A31', secondary: '#1F6A4B', 'secondary-2': '#154C36', accent: '#E8B24C', 'accent-2': '#C48A2C', light: '#F8F1E6', 'light-2': '#D9E3EA', frost: '#6E9DC5', dark: '#3A2A24', tan: '#C98B4E', 'tan-2': '#A56A34' },
  wash: { primary: '#C65A5D', 'primary-2': '#9C3F46', secondary: '#6F9C80', 'secondary-2': '#40705D', accent: '#D8A65A', 'accent-2': '#B8843E', light: '#F5EBDF', 'light-2': '#C8D8E2', frost: '#86AECB', dark: '#5D4538', tan: '#C89A6B', 'tan-2': '#A3764A' },
  doodle: { primary: '#E5543F', 'primary-2': '#C23F2E', secondary: '#3FA06F', 'secondary-2': '#2C7C54', accent: '#F4B63F', 'accent-2': '#EE8A3A', light: '#FFF7EA', 'light-2': '#BFE0F2', frost: '#5FA8E0', dark: '#2B2624', tan: '#D99559', 'tan-2': '#B8743C' },
  folk: { primary: '#B3352F', light: '#F4ECDD', secondary: '#2F5C45', accent: '#C99A3E', dark: '#2A2D3A' }
};
/* Shade of a role (flat/wash/doodle): primary -> primary-2. */
const shadeOf = (role) => /-2$/.test(role) || !/^(primary|secondary|accent|light|tan)$/.test(role) ? role : role + '-2';

/* ---------- renderers ---------- */
const SW = 2.1;              /* the line style's single weight, per 100 units of the element's longer side */
function attrs(o) { return Object.keys(o).filter((k) => o[k] != null && o[k] !== '').map((k) => k + '="' + o[k] + '"').join(' '); }
function node(tag, o) { return '<' + tag + ' ' + attrs(o) + '/>'; }
function paint(style, role) { const c = PAL[style][role]; if (!c) throw new Error('No colour for ' + style + '/' + role); return c; }

/* parts: { k: 'fill' | 'shade' | 'hi' | 'line' | 'dot', r: role, d: cmds, sw, o, dash, cap, ev (even-odd), only: [styles], not: [styles] } */
function render(style, item) {
  const parts = item.parts.filter((p) => (!p.only || p.only.indexOf(style) >= 0) && (!p.not || p.not.indexOf(style) < 0));
  let all = [];
  parts.forEach((p) => { all = all.concat(p.clip || p.d); });
  const bb = bbox(all);
  const span = Math.max(bb[2] - bb[0], bb[3] - bb[1]);
  const pad = style === 'line' || style === 'doodle' ? span * 0.03 + 1.5 : style === 'wash' ? span * 0.025 + 1 : span * 0.012 + 0.6;
  const ox = bb[0] - pad, oy = bb[1] - pad;
  const W = Math.ceil(bb[2] - bb[0] + pad * 2), H = Math.ceil(bb[3] - bb[1] + pad * 2);
  const at = (cmds) => move(cmds, -ox, -oy);
  const seed = hash(item.id + style);
  const sc = span / 100;
  const body = [];
  const defs = [];
  const gid = 'g' + (hash(item.id) % 46656).toString(36);
  let clips = 0;
  /* A part may be clipped to a shape (candy cane stripes): the clip path goes in defs. */
  const clip = (p, d) => { if (!p.clip) return null; const id = gid + 'c' + (clips++); defs.push('<clipPath id="' + id + '"><path d="' + dstr(at(d || p.clip)) + '"/></clipPath>'); return 'url(#' + id + ')'; };
  const op = (v) => v != null ? f1(v) : null;
  if (style === 'line') {
    const sw = f1(SW * sc * (item.lineK || 1));
    parts.forEach((p) => {
      if (p.k === 'shade' || p.k === 'hi' || p.lineSkip) return;
      const role = p.r === 'accent' || p.r === 'accent-2' || p.lineAccent ? 'accent' : 'ink';
      if (p.k === 'dot') { body.push(node('path', { d: dstr(at(p.d)), fill: paint('line', role), 'data-role': role })); return; }
      if (p.clip && p.k === 'fill') return;
      body.push(node('path', { d: dstr(at(p.d)), fill: 'none', stroke: paint('line', role), 'stroke-width': p.k === 'line' && p.thin ? f1(SW * sc * 0.7) : sw, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-dasharray': p.dash && p.k === 'line' ? p.dash : null, 'clip-path': clip(p), 'data-role': role }));
    });
  } else if (style === 'gold') {
    defs.push('<linearGradient id="' + gid + '" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="' + W + '" y2="' + H + '">' +
      [[0, 'gold-hi'], [0.3, 'gold'], [0.52, 'gold-lo'], [0.74, 'gold'], [1, 'gold-hi']].map((s) => node('stop', { offset: s[0], 'stop-color': paint('gold', s[1]), 'data-role': s[1] })).join('') +
      '</linearGradient><linearGradient id="' + gid + 'b" gradientUnits="userSpaceOnUse" x1="' + W + '" y1="0" x2="0" y2="' + H + '">' +
      [[0, 'gold-lo'], [0.5, 'gold'], [1, 'gold-lo']].map((s) => node('stop', { offset: s[0], 'stop-color': paint('gold', s[1]), 'data-role': s[1] })).join('') + '</linearGradient>');
    parts.forEach((p) => {
      const d = dstr(at(p.d));
      if (p.k === 'fill' || p.k === 'dot') body.push(node('path', { d: d, fill: 'url(#' + (p.clip ? gid + 'b' : gid) + ')', 'fill-rule': p.ev ? 'evenodd' : null, 'fill-opacity': op(p.o), 'clip-path': clip(p) }));
      else if (p.k === 'shade') body.push(node('path', { d: d, fill: 'url(#' + gid + 'b)', 'fill-opacity': op(p.o) }));
      else if (p.k === 'hi') body.push(node('path', { d: d, fill: paint('gold', 'gold-hi'), 'fill-opacity': f1(p.o != null ? p.o : 0.5), 'data-role': 'gold-hi' }));
      else if (p.k === 'line') {
        const onFill = p.r === 'cut';
        body.push(node('path', { d: d, fill: 'none', stroke: onFill ? paint('gold', 'gold-lo') : 'url(#' + gid + ')', 'stroke-width': f1((p.sw || 1.6) * (onFill ? 0.8 : 1) * (p.swAbs ? 1 : sc)), 'stroke-linecap': p.cap || 'round', 'stroke-linejoin': 'round', 'stroke-dasharray': p.dash || null, 'stroke-opacity': onFill ? '.85' : null, 'clip-path': clip(p), 'data-role': onFill ? 'gold-lo' : null }));
      }
    });
  } else if (style === 'flat' || style === 'folk') {
    parts.forEach((p) => {
      const d = dstr(at(p.d));
      if (p.k === 'fill' || p.k === 'dot') body.push(node('path', { d: d, fill: paint(style, p.r), 'fill-rule': p.ev ? 'evenodd' : null, 'fill-opacity': op(p.o), 'clip-path': clip(p), 'data-role': p.r }));
      else if (p.k === 'shade') { const r = p.sr || shadeOf(p.r); body.push(node('path', { d: d, fill: paint(style, r), 'fill-opacity': op(p.o), 'clip-path': clip(p), 'data-role': r })); }
      else if (p.k === 'hi') body.push(node('path', { d: d, fill: paint(style, p.r || 'light'), 'fill-opacity': f1(p.o != null ? p.o : 0.35), 'data-role': p.r || 'light' }));
      else if (p.k === 'line') { const r = p.r === 'cut' ? (p.cut || 'light') : p.r; body.push(node('path', { d: d, fill: 'none', stroke: paint(style, r), 'stroke-width': f1((p.sw || 1.6) * (p.swAbs ? 1 : sc)), 'stroke-linecap': p.cap || 'round', 'stroke-linejoin': 'round', 'stroke-dasharray': p.dash || null, 'stroke-opacity': op(p.o), 'clip-path': clip(p), 'data-role': r })); }
    });
  } else if (style === 'wash') {
    /* Watercolour: each shape is laid twice with an organic edge; the first coat has a darker rim (pigment dries at the
       edge), the second, smaller coat pools inside. fill-opacity is per shape, so overlaps deepen like glazes. */
    let n = 0;
    parts.forEach((p) => {
      n++;
      if (p.k === 'fill' || p.k === 'dot') {
        const b = bbox(p.d), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, sz = Math.max(b[2] - b[0], b[3] - b[1]);
        if (p.k === 'dot' || sz < 7) { body.push(node('path', { d: dstr(at(wobbleShape(p.d, 0.25 * sc, seed + n))), fill: paint('wash', p.r), 'fill-opacity': '.85', 'clip-path': clip(p), 'data-role': p.r })); return; }
        const amp = Math.min(1.5, 0.3 + sz * 0.018) * sc;
        if (sz < 18) {
          /* small shapes (leaves, berries): one coat with a rim, so a wreath stays light */
          body.push(node('path', { d: dstr(at(wobbleShape(p.d, amp * 0.8, seed + n * 7))), fill: paint('wash', p.r), stroke: paint('wash', p.r), 'fill-opacity': '.62', 'stroke-opacity': '.55', 'stroke-width': f1(0.6 * sc), 'stroke-linejoin': 'round', 'fill-rule': p.ev ? 'evenodd' : null, 'clip-path': clip(p), 'data-role': p.r }));
          return;
        }
        const base = subdivide(p.d, Math.max(4, sz / 7));
        const a = wobbleShape(base, amp, seed + n * 7), b2 = scaleAt(wobbleShape(base, amp * 1.3, seed + n * 13), 0.82, cx + (seed % 3 - 1) * sz * 0.03, cy - sz * 0.02);
        body.push(node('path', { d: dstr(at(a)), fill: paint('wash', p.r), stroke: paint('wash', p.r), 'fill-opacity': '.5', 'stroke-opacity': '.55', 'stroke-width': f1(0.7 * sc), 'stroke-linejoin': 'round', 'fill-rule': p.ev ? 'evenodd' : null, 'clip-path': clip(p), 'data-role': p.r }));
        body.push(node('path', { d: dstr(at(b2)), fill: paint('wash', p.r), 'fill-opacity': '.32', 'fill-rule': p.ev ? 'evenodd' : null, 'clip-path': clip(p), 'data-role': p.r }));
      } else if (p.k === 'shade') {
        const r = p.sr || shadeOf(p.r);
        const b = bbox(p.d), sz = Math.max(b[2] - b[0], b[3] - b[1]);
        body.push(node('path', { d: dstr(at(wobbleShape(subdivide(p.d, Math.max(4, sz / 6)), 0.9 * sc, seed + n * 5))), fill: paint('wash', r), 'fill-opacity': '.38', 'clip-path': clip(p), 'data-role': r }));
      } else if (p.k === 'hi') {
        body.push(node('path', { d: dstr(at(p.d)), fill: paint('wash', p.r || 'light'), 'fill-opacity': '.5', 'data-role': p.r || 'light' }));
      } else if (p.k === 'line') {
        const r = p.r === 'cut' ? (p.cut || 'light') : p.r;
        body.push(node('path', { d: dstr(at(wobble(p.d, 0.35 * sc, seed + n))), fill: 'none', stroke: paint('wash', r), 'stroke-width': f1((p.sw || 1.6) * 0.85 * (p.swAbs ? 1 : sc)), 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-dasharray': p.dash || null, 'stroke-opacity': '.75', 'clip-path': clip(p), 'data-role': r }));
      }
    });
  } else if (style === 'doodle') {
    const sw = f1(2.5 * sc);
    let n = 0;
    const outlines = [];
    parts.forEach((p) => {
      n++;
      if (p.k === 'fill' || p.k === 'dot') {
        const off = p.k === 'dot' ? 0.6 * sc : 1.9 * sc;
        body.push(node('path', { d: dstr(at(move(wobbleShape(p.d, 0.5 * sc, seed + n), off, off))), fill: paint('doodle', p.r), 'fill-rule': p.ev ? 'evenodd' : null, 'fill-opacity': op(p.o), 'clip-path': clip(p, p.clip ? move(p.clip, off, off) : null), 'data-role': p.r }));
        if (!p.noOutline && !p.clip && p.k !== 'dot') outlines.push(node('path', { d: dstr(at(wobbleShape(p.d, 0.9 * sc, seed + n * 31))), fill: 'none', stroke: paint('doodle', 'dark'), 'stroke-width': sw, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'data-role': 'dark' }));
      } else if (p.k === 'line') {
        const r = p.r === 'cut' ? 'dark' : (p.inkLine === false ? p.r : 'dark');
        outlines.push(node('path', { d: dstr(at(wobble(p.d, 0.6 * sc, seed + n * 17))), fill: 'none', stroke: paint('doodle', r), 'stroke-width': p.thin ? f1(1.6 * sc) : p.inkLine === false ? f1((p.sw || 2.5) * sc) : sw, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-dasharray': p.dash || null, 'data-role': r }));
      } else if (p.k === 'shade' && p.doodle) {
        const r = p.sr || shadeOf(p.r);
        body.push(node('path', { d: dstr(at(move(p.d, 1.9 * sc, 1.9 * sc))), fill: paint('doodle', r), 'data-role': r }));
      }
    });
    body.push.apply(body, outlines);
  }
  const defStr = defs.length ? '<defs>' + defs.join('') + '</defs>' : '';
  return { svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '">' + defStr + tidy(body) + '</svg>', w: W, h: H };
}
/* Small output: neighbouring paths that paint alike share one set of attributes. Plain strokes become one path;
   fills go in a <g> (each keeps its own subpath, so overlaps and winding stay exactly as drawn). */
function tidy(nodes) {
  const parsed = nodes.map((s) => { const m = /^<path d="([^"]*)" ?(.*)\/>$/.exec(s); return m ? { d: m[1], rest: m[2] } : { raw: s }; });
  const out = [];
  for (let i = 0; i < parsed.length;) {
    const a = parsed[i];
    if (a.raw) { out.push(a.raw); i++; continue; }
    let j = i + 1;
    while (j < parsed.length && !parsed[j].raw && parsed[j].rest === a.rest) j++;
    const run = parsed.slice(i, j);
    if (run.length === 1) out.push('<path d="' + a.d + '" ' + a.rest + '/>');
    else if (/fill="none"/.test(a.rest) && !/dasharray/.test(a.rest)) out.push('<path d="' + run.map((r) => r.d).join('') + '" ' + a.rest + '/>');
    else out.push('<g ' + a.rest + '>' + run.map((r) => '<path d="' + r.d + '"/>').join('') + '</g>');
    i = j;
  }
  return out.join('');
}

/* ---------- part shorthands ---------- */
const F = (r, d, o) => Object.assign({ k: 'fill', r: r, d: d }, o || {});
const S = (r, d, o) => Object.assign({ k: 'shade', r: r, d: d }, o || {});
const HI = (d, o) => Object.assign({ k: 'hi', r: 'light', d: d }, o || {});
const L = (r, d, sw, o) => Object.assign({ k: 'line', r: r, d: d, sw: sw }, o || {});
const DOT = (r, d, o) => Object.assign({ k: 'dot', r: r, d: d }, o || {});
const dots = (r, pts, rad, o) => DOT(r, join(...pts.map((p) => circle(p[0], p[1], p[2] || rad))), o);

/* ---------- subjects (shared drawings) ---------- */
const SUB = {};

/* Classic fir: three tiers with soft scalloped hems, a star, a few lights. */
function tier(apex, bottom, half, cx) {
  cx = cx || 50;
  const h = bottom - apex;
  return [['M', cx, apex], ['C', cx + half * 0.22, apex + h * 0.36, cx + half * 0.62, bottom - h * 0.22, cx + half, bottom],
    ['Q', cx + half * 0.74, bottom + 4.2, cx + half * 0.5, bottom + 1.6], ['Q', cx + half * 0.25, bottom + 4.6, cx, bottom + 1.8],
    ['Q', cx - half * 0.25, bottom + 4.6, cx - half * 0.5, bottom + 1.6], ['Q', cx - half * 0.74, bottom + 4.2, cx - half, bottom],
    ['C', cx - half * 0.62, bottom - h * 0.22, cx - half * 0.22, apex + h * 0.36, cx, apex], ['Z']];
}
function tierShade(apex, bottom, half, cx) {
  cx = cx || 50;
  const h = bottom - apex;
  return [['M', cx, apex], ['C', cx + half * 0.22, apex + h * 0.36, cx + half * 0.62, bottom - h * 0.22, cx + half, bottom],
    ['Q', cx + half * 0.74, bottom + 4.2, cx + half * 0.5, bottom + 1.6], ['Q', cx + half * 0.25, bottom + 4.6, cx, bottom + 1.8], ['Z']];
}
SUB.tree = { name: 'Fir tree', tags: 'christmas tree fir evergreen pine', cat: 'trees', parts: [
  F('dark', rect(45, 82, 10, 11, 1.5)),
  F('secondary', tier(46, 82, 34)), S('secondary', tierShade(46, 82, 34)),
  F('secondary', tier(30, 63, 26)), S('secondary', tierShade(30, 63, 26)),
  F('secondary', tier(15, 44, 18)), S('secondary', tierShade(15, 44, 18)),
  L('accent', curve(33, 50, 42, 56, 58, 56, 70, 47), 1.6, { dash: '0.1 4.2', sw: 2.6, lineSkip: false }),
  L('accent', curve(26, 70, 38, 78, 62, 78, 77, 68), 1.6, { dash: '0.1 4.2', sw: 2.6 }),
  dots('primary', [[40, 38], [57, 33], [33, 60], [62, 56], [47, 66], [28, 80], [52, 84], [72, 79]], 2.4),
  F('accent', softStar(50, 13, 8.5, 3.6, 5, 0.18))
] };
/* A slim modern cone with swooping garlands. */
SUB.treeSlim = { name: 'Slim tree', tags: 'christmas tree minimal modern cone', cat: 'trees', parts: [
  F('dark', rect(46.5, 86, 7, 8, 1)),
  F('secondary', [['M', 50, 10], ['C', 55, 30, 66, 66, 71, 86], ['Q', 50, 91, 29, 86], ['C', 34, 66, 45, 30, 50, 10], ['Z']]),
  S('secondary', [['M', 50, 10], ['C', 55, 30, 66, 66, 71, 86], ['Q', 60, 89, 50, 89], ['Z']]),
  L('accent', qline(42, 37, 52, 41, 58, 33), 1.5), L('accent', qline(37, 55, 50, 62, 63, 50), 1.5), L('accent', qline(33, 72, 50, 81, 67, 68), 1.5),
  dots('light', [[46, 46], [55, 59], [41, 64], [59, 76], [49, 70]], 1.6),
  F('accent', softStar(50, 9, 6, 2.6, 5, 0.2))
] };
/* Round bauble with a cap, a band and a highlight. */
SUB.bauble = { name: 'Bauble', tags: 'ornament bauble ball decoration christmas', cat: 'ornaments', parts: [
  L('accent', [['M', 50, 22], ['C', 46, 14, 54, 10, 52, 5]], 1.4, { lineSkip: false }),
  F('primary', circle(50, 60, 32)),
  S('primary', [['M', 79.5, 47], ['C', 85, 66, 74, 92, 50, 92], ['C', 37, 92, 27, 85, 22, 74], ['C', 36, 86, 70, 84, 79.5, 47], ['Z']]),
  F('accent', [['M', 18.6, 54], ['Q', 50, 64, 81.4, 54], ['L', 81.6, 64], ['Q', 50, 75, 18.4, 64], ['Z']]),
  L('cut', qline(18.8, 59, 50, 69.4, 81.2, 59), 1.2, { dash: '0.1 3.4', sw: 1.6, cut: 'primary', lineSkip: true }),
  HI([['M', 30, 44], ['C', 33, 36, 40, 31, 47, 30], ['C', 41, 34, 36, 39, 34, 46], ['Z']], { o: 0.55 }),
  F('accent', rect(43, 23, 14, 7.5, 1.6)), S('accent', rect(50, 23, 7, 7.5, 1.2))
] };
/* Drop finial ornament. */
SUB.drop = { name: 'Drop ornament', tags: 'ornament finial drop teardrop decoration', cat: 'ornaments', parts: [
  L('accent', [['M', 50, 13], ['C', 47, 9, 53, 6, 50, 3]], 1.4),
  F('secondary', [['M', 50, 20], ['C', 64, 30, 76, 44, 74, 60], ['C', 72, 74, 60, 80, 50, 97], ['C', 40, 80, 28, 74, 26, 60], ['C', 24, 44, 36, 30, 50, 20], ['Z']]),
  S('secondary', [['M', 50, 20], ['C', 64, 30, 76, 44, 74, 60], ['C', 72, 74, 60, 80, 50, 97], ['C', 56, 78, 64, 66, 62, 52], ['C', 60, 38, 54, 28, 50, 20], ['Z']]),
  F('accent', [['M', 27.4, 50], ['Q', 50, 56, 72.6, 50], ['L', 73.8, 57], ['Q', 50, 63.5, 26.2, 57], ['Z']]),
  L('accent', qline(31, 70, 50, 75, 69, 70), 1.4),
  HI([['M', 36, 42], ['C', 38, 35, 42, 31, 46, 28], ['C', 43, 33, 40, 38, 39.5, 44], ['Z']], { o: 0.5 }),
  F('accent', rect(44.5, 13, 11, 7.5, 1.4))
] };
/* Eight-point north star with faceted rays. */
function facetStar(cx, cy, R, r, n, inner, rotDeg) {
  const pts = starPts(cx, cy, R, r, n, rotDeg);
  const lit = [], dark = [];
  for (let i = 0; i < pts.length; i += 2) {
    const t = pts[i], a = pts[(i - 1 + pts.length) % pts.length], b = pts[(i + 1) % pts.length];
    lit.push(['M', cx, cy], ['L', a[0], a[1]], ['L', t[0], t[1]], ['Z']);
    dark.push(['M', cx, cy], ['L', t[0], t[1]], ['L', b[0], b[1]], ['Z']);
  }
  return { lit: lit, dark: dark, outline: poly(pts) };
}
const NS = facetStar(50, 50, 46, 10, 4, 0, -90), NS2 = facetStar(50, 50, 27, 7, 4, 0, -45);
SUB.northStar = { name: 'North star', tags: 'star north star polaris compass sparkle', cat: 'stars', parts: [
  F('accent', NS2.outline), S('accent', NS2.dark),
  F('accent', NS.outline), S('accent', NS.dark),
  L('accent', join(line(50, 4, 50, 96), line(4, 50, 96, 50)), 0.8, { only: ['line'], thin: true })
] };
const S5 = facetStar(50, 52, 46, 19, 5, 0, -90);
SUB.star = { name: 'Star', tags: 'star christmas star topper', cat: 'stars', parts: [F('accent', S5.outline), S('accent', S5.dark)] };
/* Holly: two scalloped leaves and three berries. */
SUB.holly = { name: 'Holly', tags: 'holly leaves berries botanical', cat: 'botanicals', parts: [
  F('secondary', holly(48, 58, 10, 38, 12, 4)), L('cut', qline(48, 58, 30, 50, 12, 39), 1.1, { cut: 'secondary-2', lineSkip: false, sw: 1.2 }),
  F('secondary', holly(52, 56, 88, 30, 12, 4)), L('cut', qline(52, 56, 70, 46, 86, 31.5), 1.1, { cut: 'secondary-2', sw: 1.2 }),
  F('secondary', holly(50, 60, 60, 92, 9, 3)), L('cut', qline(50, 60, 56, 76, 59.5, 90), 1.1, { cut: 'secondary-2', sw: 1.2 }),
  F('primary', circle(44, 60, 7)), F('primary', circle(56.5, 62, 6.5)), F('primary', circle(49, 50.5, 6.2)),
  HI(circle(42, 57.5, 1.8), { o: 0.7 }), HI(circle(54.5, 59.6, 1.6), { o: 0.7 }), HI(circle(47, 48.2, 1.6), { o: 0.7 })
] };
/* Mistletoe: forked stems, paired leaves, pearl berries, a small bow. */
SUB.mistletoe = { name: 'Mistletoe', tags: 'mistletoe sprig berries kiss botanical', cat: 'botanicals', parts: [
  L('secondary-2', join(curve(50, 20, 50, 34, 46, 46, 34, 62), curve(50, 20, 51, 36, 56, 48, 68, 64), curve(49, 40, 46, 56, 50, 72, 50, 84)), 1.8),
  F('secondary', leaf(34, 62, 14, 74, 7, 0.02)), F('secondary', leaf(34, 62, 26, 86, 6.5)),
  F('secondary', leaf(68, 64, 88, 74, 7)), F('secondary', leaf(68, 64, 76, 88, 6.5)),
  F('secondary', leaf(50, 84, 40, 98, 5.5)), F('secondary', leaf(50, 84, 61, 97, 5.5)),
  S('secondary', leaf(34, 62, 14, 74, 3, 0.02)), S('secondary', leaf(68, 64, 88, 74, 3)),
  F('light', circle(44, 60, 4.6)), F('light', circle(51, 63, 4.6)), F('light', circle(57, 58, 4.4)), F('light', circle(50, 55.5, 4.2)),
  dots('dark', [[44, 60], [51, 63], [57, 58], [50, 55.5]], 0.9, { lineSkip: true }),
  F('primary', [['M', 50, 20], ['C', 40, 10, 30, 14, 34, 21], ['C', 37, 26, 45, 24, 50, 20], ['Z']]),
  F('primary', [['M', 50, 20], ['C', 60, 10, 70, 14, 66, 21], ['C', 63, 26, 55, 24, 50, 20], ['Z']]),
  F('primary', [['M', 49, 21], ['L', 43, 33], ['L', 46.5, 32], ['L', 48.5, 35], ['L', 51, 22], ['Z']]),
  F('primary', [['M', 51, 21], ['L', 57, 32], ['L', 53.6, 31.5], ['L', 52, 34.5], ['L', 49.5, 22], ['Z']]),
  S('primary', circle(50, 20.5, 3.2))
] };
/* Poinsettia: eight pointed bracts, five inner, a cluster of buds. */
function bracts(cx, cy, n, R, w, rot0) { const out = []; for (let i = 0; i < n; i++) { const a = (rot0 + i * 360 / n) * Math.PI / 180; out.push(leaf(cx, cy, cx + R * Math.cos(a), cy + R * Math.sin(a), w, -0.04)); } return out; }
function veins(cx, cy, n, R, rot0) { const out = []; for (let i = 0; i < n; i++) { const a = (rot0 + i * 360 / n) * Math.PI / 180; out.push(line(cx + 7 * Math.cos(a), cy + 7 * Math.sin(a), cx + R * Math.cos(a), cy + R * Math.sin(a))); } return join(...out); }
SUB.poinsettia = { name: 'Poinsettia', tags: 'poinsettia flower christmas star botanical', cat: 'botanicals', parts: [
  ...bracts(50, 50, 4, 44, 9, 45).map((d) => F('secondary', d)),
  ...bracts(50, 50, 8, 44, 10.5, 0).map((d) => F('primary', d)),
  L('cut', veins(50, 50, 8, 34, 0), 1, { cut: 'primary-2', sw: 1.1 }),
  ...bracts(50, 50, 5, 27, 7.5, -90 + 36).map((d) => S('primary', d)),
  dots('accent', [[50, 46], [54, 49.5], [52.5, 54], [47.5, 54], [46, 49.5]], 2.4), dots('secondary', [[50, 50.5]], 2.1)
] };
/* Pine branch with a cone. */
function needles(pts, len, ang, every, side) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i], q = pts[i + 1], dx = q[0] - p[0], dy = q[1] - p[1], L0 = Math.hypot(dx, dy), steps = Math.max(1, Math.round(L0 / every));
    for (let s = 0; s < steps; s++) {
      const t = s / steps, x = p[0] + dx * t, y = p[1] + dy * t, base = Math.atan2(dy, dx);
      const k = len * (0.55 + 0.45 * Math.sin(Math.PI * (i + t) / (pts.length - 1)));
      [1, -1].forEach((sg) => { if (side && side !== sg) return; const a = base + sg * ang; out.push(line(x, y, x + Math.cos(a) * k, y + Math.sin(a) * k)); });
    }
  }
  return join(...out);
}
const branchPts = [[10, 86], [28, 70], [48, 54], [66, 38], [86, 16]];
function cone(cx, cy, rx, ry, rotDeg) {
  const body = rot(ellipse(cx, cy, rx, ry), rotDeg, cx, cy);
  const sc = [];
  for (let j = 0; j < 4; j++) { const y = cy - ry + ry * 0.45 + j * ry * 0.42, w = rx * (0.95 - Math.abs(j - 1.4) * 0.18); sc.push(qline(cx - w, y, cx, y + ry * 0.3, cx + w, y)); }
  sc.push(line(cx, cy - ry * 0.7, cx, cy + ry * 0.85));
  return { body: body, scales: rot(join(...sc), rotDeg, cx, cy) };
}
const PC = cone(34, 76, 9, 14, -35);
SUB.pineBranch = { name: 'Pine branch', tags: 'pine branch fir sprig evergreen pinecone botanical', cat: 'botanicals', lineK: 0.8, parts: [
  L('secondary', needles(branchPts, 15, 0.62, 3.1), 2.1, { not: ['line'] }), L('secondary', needles(branchPts, 14, 0.6, 6.2), 2.1, { only: ['line'] }),
  L('secondary-2', smooth(branchPts, false), 2.2),
  F('tan', PC.body), S('tan', rot(ellipse(37, 78, 5, 11), -35, 34, 76)), L('cut', PC.scales, 1.1, { cut: 'tan-2' })
] };
/* Wreath: a ring of leaves, berries and a bow. Line art gets a calmer laurel. */
function laurel(cx, cy, R, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.3, x = cx + R * Math.cos(a), y = cy + R * Math.sin(a), tx = -Math.sin(a), ty = Math.cos(a);
    if (Math.abs(a % (Math.PI * 2) - Math.PI / 2) < 0.35) continue;
    [1, -1].forEach((s) => out.push(leaf(x, y, x + tx * 10 + Math.cos(a) * s * 5, y + ty * 10 + Math.sin(a) * s * 5, 3)));
  }
  return out;
}
function wreathLeaves(cx, cy, R, n, len, w) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, r1 = R + (i % 2 ? 5 : -5);
    const x = cx + r1 * Math.cos(a), y = cy + r1 * Math.sin(a), t = a + Math.PI / 2 + (i % 2 ? 0.5 : -0.5);
    out.push({ d: leaf(x, y, x + Math.cos(t) * len, y + Math.sin(t) * len, w), alt: i % 3 === 0 });
  }
  return out;
}
function bowAt(cx, cy, s) {
  const T = (d) => mapPts(d, (x, y) => [cx + (x - 50) * s, cy + (y - 50) * s]);
  return {
    loops: [T([['M', 50, 50], ['C', 40, 34, 20, 30, 18, 42], ['C', 16, 54, 34, 58, 50, 50], ['Z']]), T([['M', 50, 50], ['C', 60, 34, 80, 30, 82, 42], ['C', 84, 54, 66, 58, 50, 50], ['Z']])],
    inner: [T([['M', 50, 50], ['C', 42, 42, 30, 39, 26, 44], ['C', 34, 46, 42, 49, 50, 50], ['Z']]), T([['M', 50, 50], ['C', 58, 42, 70, 39, 74, 44], ['C', 66, 46, 58, 49, 50, 50], ['Z']])],
    tails: [T([['M', 48, 52], ['C', 44, 62, 38, 72, 32, 82], ['L', 38, 80], ['L', 40, 86], ['C', 46, 74, 50, 64, 52, 53], ['Z']]), T([['M', 52, 52], ['C', 56, 62, 62, 72, 68, 82], ['L', 62, 80], ['L', 60, 86], ['C', 54, 74, 50, 64, 48, 53], ['Z']])],
    knot: T(rect(45, 45, 10, 10, 3))
  };
}
const WL = wreathLeaves(50, 50, 34, 30, 15, 4.6);
const WB = bowAt(50, 86, 0.46);
SUB.wreath = { name: 'Wreath', tags: 'wreath door ring garland holly frame', cat: 'wreaths', lineK: 0.75, parts: [
  F('secondary-2', ring(50, 50, 37, 31), { ev: true, lineSkip: true, not: ['line', 'doodle'] }),
  ...WL.map((l) => F(l.alt ? 'secondary-2' : 'secondary', l.d, { not: ['line'] })),
  L('secondary', circle(50, 50, 34), 1.4, { only: ['line'] }), ...laurel(50, 50, 34, 18).map((d) => F('secondary', d, { only: ['line'] })),
  dots('primary', [[50, 14.5], [53.5, 17], [46.5, 17.2], [16, 46], [17.5, 52.5], [84, 46], [82.6, 52.6], [27, 25], [73, 25]], 2.8),
  F('primary', WB.loops[0]), F('primary', WB.loops[1]), S('primary', WB.inner[0]), S('primary', WB.inner[1]), F('primary', WB.tails[0]), F('primary', WB.tails[1]), F('primary-2', WB.knot, { r: 'primary' })
] };
/* Bow */
const BW = bowAt(50, 44, 1.08);
SUB.bow = { name: 'Bow', tags: 'bow ribbon gift present tie', cat: 'gifts', parts: [
  F('primary', BW.tails[0]), F('primary', BW.tails[1]), S('primary', mapPts(BW.tails[1], (x, y) => [x, y])),
  F('primary', BW.loops[0]), F('primary', BW.loops[1]), S('primary', BW.inner[0]), S('primary', BW.inner[1]),
  F('primary', BW.knot), S('primary', rect(50, 39.6, 5.4, 10.8, 2))
] };
/* Gift box with ribbon and bow. */
const GB = bowAt(50, 27, 0.62);
SUB.gift = { name: 'Gift', tags: 'gift present box parcel ribbon', cat: 'gifts', parts: [
  F('primary', rect(19, 46, 62, 46, 2)), S('primary', rect(56, 46, 25, 46, 2)),
  F('primary', rect(14, 33, 72, 15, 2.5)), S('primary', rect(56, 33, 30, 15, 2.5)),
  F('accent', rect(44.5, 46, 11, 46)), F('accent', rect(43.5, 33, 13, 15)), S('accent', rect(50, 33, 6.5, 59), { o: 0.5 }),
  F('accent', GB.loops[0]), F('accent', GB.loops[1]), S('accent', GB.inner[0]), S('accent', GB.inner[1]), F('accent', GB.knot)
] };
/* Candy cane: the cane shape, diagonal stripes clipped to it (recolourable bands, not a pattern). */
const CANE = [['M', 32, 94], ['L', 32, 36], ['C', 32, 7, 76, 7, 76, 36], ['L', 76, 42], ['C', 76, 50, 64, 50, 64, 42], ['L', 64, 36], ['C', 64, 22, 44, 22, 44, 36], ['L', 44, 94], ['C', 44, 102, 32, 102, 32, 94], ['Z']];
const caneBands = (w, gap, off) => { const out = []; for (let x = -80 + (off || 0); x < 90; x += gap) out.push(poly([[x, 104], [x + w, 104], [x + w + 66, 4], [x + 66, 4]])); return join(...out); };
const caneEdges = () => { const out = []; for (let x = -80; x < 90; x += 13) out.push(line(x, 104, x + 66, 4)); return join(...out); };
SUB.cane = { name: 'Candy cane', tags: 'candy cane sweet treat peppermint stripe', cat: 'treats', parts: [
  F('light', CANE), S('light', rect(39, 0, 60, 110), { sr: 'light-2', clip: CANE, not: ['line', 'doodle'] }),
  F('primary', caneBands(6, 13), { clip: CANE }), F('secondary', caneBands(1.6, 13, 8.2), { clip: CANE, not: ['line'] }),
  L('ink', caneEdges(), 1, { only: ['line'], clip: CANE }),
  S('light', [['M', 40, 94], ['L', 40, 36], ['C', 40, 18, 64, 16, 70, 30], ['C', 74, 20, 44, 12, 38, 26], ['L', 38, 94], ['Z']], { sr: 'light-2', o: 0.0001, only: ['none'] }),
  HI([['M', 34.6, 90], ['L', 34.6, 38], ['C', 34.6, 26, 40, 17, 50, 14.6], ['C', 42, 19, 37.4, 27, 37.4, 38], ['L', 37.4, 90], ['Z']], { o: 0.6 })
] };
/* Stocking */
const STOCK = [['M', 30, 26], ['L', 64, 26], ['L', 64, 58], ['C', 64, 66, 68, 70, 76, 74], ['C', 88, 80, 88, 96, 74, 96], ['L', 46, 96], ['C', 34, 96, 26, 88, 28, 76], ['C', 29, 68, 30, 64, 30, 58], ['Z']];
SUB.stocking = { name: 'Stocking', tags: 'stocking sock fireplace santa gift', cat: 'gifts', parts: [
  L('dark', [['M', 32, 13], ['C', 30, 5, 22, 5, 22, 11], ['C', 22, 15, 26, 16, 30, 14]], 1.3, { not: ['gold'] }),
  L('accent', [['M', 32, 13], ['C', 30, 5, 22, 5, 22, 11], ['C', 22, 15, 26, 16, 30, 14]], 1.3, { only: ['gold'] }),
  F('primary', STOCK), S('primary', [['M', 52, 26], ['L', 64, 26], ['L', 64, 58], ['C', 64, 66, 68, 70, 76, 74], ['C', 88, 80, 88, 96, 74, 96], ['L', 64, 96], ['C', 76, 92, 78, 82, 66, 76], ['C', 56, 70, 52, 64, 52, 56], ['Z']]),
  F('secondary', circle(88, 90, 15), { clip: STOCK, lineSkip: true }), F('secondary', circle(28, 98, 15), { clip: STOCK, lineSkip: true }),
  L('light', join(line(35, 46, 59, 46), line(35, 53, 59, 53)), 1.2, { dash: '0.1 3.4', sw: 2.2, not: ['line', 'doodle'] }),
  F('accent', softStar(47, 66, 6, 2.4, 5, 0.15), { not: ['line'] }),
  F('light', [['M', 30, 12], ['L', 64, 12], ['C', 68, 12, 70, 14, 70, 18], ['L', 70, 24], ['C', 70, 28, 68, 30, 64, 30], ['L', 30, 30], ['C', 26, 30, 24, 28, 24, 24], ['L', 24, 18], ['C', 24, 14, 26, 12, 30, 12], ['Z']]),
  S('light', [['M', 24, 20], ['C', 34, 24, 60, 24, 70, 20], ['L', 70, 24], ['C', 70, 28, 68, 30, 64, 30], ['L', 30, 30], ['C', 26, 30, 24, 28, 24, 24], ['Z']], { sr: 'light-2' })
] };
/* Bell with a holly sprig. */
const BELL = [['M', 50, 18], ['C', 62, 18, 70, 26, 71, 42], ['C', 72, 60, 74, 70, 84, 78], ['C', 86, 80, 85, 84, 82, 84], ['L', 18, 84], ['C', 15, 84, 14, 80, 16, 78], ['C', 26, 70, 28, 60, 29, 42], ['C', 30, 26, 38, 18, 50, 18], ['Z']];
SUB.bell = { name: 'Bell', tags: 'bell jingle ring christmas sound', cat: 'ornaments', parts: [
  F('accent', circle(50, 87, 6.5)),
  F('accent', BELL), S('accent', [['M', 50, 18], ['C', 62, 18, 70, 26, 71, 42], ['C', 72, 60, 74, 70, 84, 78], ['C', 86, 80, 85, 84, 82, 84], ['L', 62, 84], ['C', 66, 74, 64, 60, 63, 44], ['C', 62, 30, 58, 22, 50, 18], ['Z']]),
  L('cut', qline(22, 76, 50, 72, 78, 76), 1.1, { cut: 'accent-2', sw: 1.4 }),
  HI([['M', 36, 40], ['C', 37, 32, 41, 26, 46, 24], ['C', 43, 30, 41, 36, 41, 44], ['Z']], { o: 0.5 }),
  F('secondary', holly(50, 18, 30, 9, 6, 3)), F('secondary', holly(50, 18, 70, 9, 6, 3)), F('primary', circle(50, 17, 4.3)), F('primary', circle(45.5, 20, 3.6))
] };
/* Candle with a flame and glow. */
SUB.candle = { name: 'Candle', tags: 'candle flame light advent warm glow', cat: 'home', parts: [
  F('accent', circle(50, 22, 15), { o: 0.18, lineSkip: true, not: ['doodle', 'gold'] }),
  F('light', [['M', 38, 42], ['C', 38, 39, 44, 38, 50, 38], ['C', 56, 38, 62, 39, 62, 42], ['L', 62, 86], ['L', 38, 86], ['Z']]),
  S('light', rect(52, 40, 10, 46), { sr: 'light-2' }),
  F('light', [['M', 38, 42], ['C', 38, 39, 44, 38, 50, 38], ['C', 56, 38, 62, 39, 62, 42], ['L', 62, 46], ['C', 60, 49, 58, 49, 58, 52], ['C', 58, 55, 54, 55, 54, 50], ['C', 54, 47, 50, 47, 49, 49], ['C', 47, 52, 44, 50, 43, 47], ['C', 42, 45, 39, 46, 38, 48], ['Z']], { lineSkip: true }),
  L('dark', line(50, 38, 50, 32), 1.3),
  F('accent', [['M', 50, 10], ['C', 56, 18, 58, 24, 56, 28], ['C', 54, 32, 46, 32, 44, 28], ['C', 42, 24, 44, 18, 50, 10], ['Z']]),
  F('primary', [['M', 50, 17], ['C', 53.5, 22, 54, 25, 53, 27], ['C', 52, 29.5, 48, 29.5, 47, 27], ['C', 46, 25, 46.5, 22, 50, 17], ['Z']], { lineSkip: true, not: ['gold'] }),
  F('secondary', [['M', 20, 88], ['C', 26, 84, 74, 84, 80, 88], ['C', 78, 93, 22, 93, 20, 88], ['Z']]),
  F('secondary', holly(38, 88, 18, 80, 5, 3)), F('secondary', holly(62, 88, 82, 80, 5, 3)), dots('primary', [[44, 87], [49, 88.5]], 2.8)
] };
/* Gingerbread person */
const GING = [['M', 50, 8], ['C', 58.5, 8, 64, 14, 64, 21.5], ['C', 64, 26, 62, 29.5, 59, 31.5], ['C', 65, 32, 72, 33, 77, 35.5], ['C', 83, 38.5, 81, 47, 74.5, 46.5], ['C', 70, 46, 66, 45, 62.5, 44.5],
  ['C', 62.5, 51, 63, 57, 65, 62], ['C', 68, 70, 72, 77, 74, 82], ['C', 76.5, 89, 68.5, 93.5, 64, 87.5], ['C', 60, 82, 55, 74, 50, 69], ['C', 45, 74, 40, 82, 36, 87.5], ['C', 31.5, 93.5, 23.5, 89, 26, 82],
  ['C', 28, 77, 32, 70, 35, 62], ['C', 37, 57, 37.5, 51, 37.5, 44.5], ['C', 34, 45, 30, 46, 25.5, 46.5], ['C', 19, 47, 17, 38.5, 23, 35.5], ['C', 28, 33, 35, 32, 41, 31.5], ['C', 38, 29.5, 36, 26, 36, 21.5], ['C', 36, 14, 41.5, 8, 50, 8], ['Z']];
SUB.gingerbread = { name: 'Gingerbread', tags: 'gingerbread cookie biscuit baking treat', cat: 'treats', parts: [
  F('tan', GING), S('tan', [['M', 50, 69], ['C', 55, 74, 60, 82, 64, 87.5], ['C', 68.5, 93.5, 76.5, 89, 74, 82], ['C', 72, 77, 68, 70, 65, 62], ['C', 63, 57, 62.5, 51, 62.5, 44.5], ['C', 66, 45, 70, 46, 74.5, 46.5], ['C', 81, 47, 83, 38.5, 77, 35.5], ['C', 80, 40, 76, 43, 70, 41], ['C', 64, 40, 58, 40, 58, 46], ['C', 58, 56, 60, 64, 56, 66], ['Z']], { o: 0.9 }),
  L('light', join(qline(24, 37, 21, 41, 24, 45), qline(76, 37, 79, 41, 76, 45), qline(29, 84, 31, 88, 35, 87), qline(71, 84, 69, 88, 65, 87)), 1.6, { not: ['line'] }),
  L('light', qline(44, 24, 50, 28.5, 56, 24), 1.5, { not: ['line'] }), L('ink', qline(44, 24, 50, 28.5, 56, 24), 1.5, { only: ['line'] }),
  dots('dark', [[45, 19], [55, 19]], 1.8),
  dots('primary', [[50, 42], [50, 51]], 2.6), F('secondary', circle(50, 60, 2.6))
] };
/* Reindeer head, front view, with antlers. */
function antler(sgn) {
  const m = (d) => sgn > 0 ? d : flipX(d, 50);
  return m(join(curve(58, 30, 62, 20, 72, 14, 76, 4), curve(64, 20, 70, 20, 76, 18, 82, 12), curve(69, 15, 72, 12, 72, 8, 70, 3), curve(60, 25, 66, 27, 72, 27, 78, 24)));
}
SUB.reindeer = { name: 'Reindeer', tags: 'reindeer deer antlers rudolph animal winter', cat: 'animals', parts: [
  L('dark', join(antler(1), antler(-1)), 2.6, { r: 'dark' }),
  F('tan', [['M', 37, 36], ['C', 30, 30, 20, 30, 14, 36], ['C', 20, 42, 30, 44, 38, 42], ['Z']]), F('tan', [['M', 63, 36], ['C', 70, 30, 80, 30, 86, 36], ['C', 80, 42, 70, 44, 62, 42], ['Z']]),
  S('tan', [['M', 36, 38], ['C', 30, 35, 24, 35, 19, 37], ['C', 25, 40, 31, 40, 36, 39.5], ['Z']], { sr: 'light' }), S('tan', [['M', 64, 38], ['C', 70, 35, 76, 35, 81, 37], ['C', 75, 40, 69, 40, 64, 39.5], ['Z']], { sr: 'light' }),
  F('tan', [['M', 50, 26], ['C', 62, 26, 66, 36, 65, 48], ['C', 64, 58, 62, 66, 62, 74], ['C', 62, 86, 56, 92, 50, 92], ['C', 44, 92, 38, 86, 38, 74], ['C', 38, 66, 36, 58, 35, 48], ['C', 34, 36, 38, 26, 50, 26], ['Z']]),
  F('light', [['M', 50, 66], ['C', 57, 66, 61, 72, 61, 78], ['C', 61, 87, 56, 92, 50, 92], ['C', 44, 92, 39, 87, 39, 78], ['C', 39, 72, 43, 66, 50, 66], ['Z']], { lineSkip: true }),
  dots('dark', [[43, 50], [57, 50]], 2.3), HI(join(circle(43.7, 49.2, 0.7), circle(57.7, 49.2, 0.7)), { o: 0.9 }),
  F('primary', ellipse(50, 80, 6.5, 5.4)), HI(circle(48, 78.4, 1.5), { o: 0.6 })
] };
/* Standing reindeer, side view. */
SUB.reindeerSide = { name: 'Reindeer standing', tags: 'reindeer deer standing animal sleigh winter', cat: 'animals', parts: [
  L('dark', join(curve(85, 24, 83, 14, 78, 8, 70, 5), curve(81, 14, 85, 10, 87, 6, 86, 2), curve(77, 9, 76, 5, 77, 2, 79, 0), curve(87, 24, 90, 16, 96, 12, 102, 10), curve(92, 15, 96, 11, 97, 7, 96, 3)), 2.4),
  F('tan', join(rect(31, 60, 6, 32, 3), rect(70, 60, 6, 32, 3))), S('tan', join(rect(39, 60, 6, 31, 3), rect(78, 58, 6, 33, 3)), { o: 1 }),
  F('tan', [['M', 26, 54], ['C', 26, 44, 40, 42, 56, 42], ['C', 66, 42, 72, 40, 76, 34], ['L', 82, 22], ['C', 84, 19, 92, 19, 95, 23], ['L', 104, 30], ['C', 107, 32, 105, 36, 101, 36], ['L', 92, 35], ['C', 89, 40, 87, 48, 86, 56], ['C', 84, 64, 74, 68, 56, 68], ['C', 40, 68, 26, 66, 26, 54], ['Z']]),
  F('tan', [['M', 27, 50], ['C', 22, 46, 20, 42, 22, 40], ['C', 25, 41, 28, 45, 29, 48], ['Z']]),
  F('light', [['M', 40, 66], ['C', 50, 69, 66, 69, 78, 63], ['C', 70, 66, 56, 66, 40, 63], ['Z']], { lineSkip: true }),
  F('tan', leaf(86, 23, 78, 18, 2.8)),
  F('primary', [['M', 80, 32], ['C', 84, 36, 90, 37, 93, 34], ['L', 92, 40], ['C', 88, 42, 82, 40, 79, 37], ['Z']]),
  F('primary', [['M', 84, 38], ['L', 82, 50], ['L', 87, 49], ['L', 88, 39], ['Z']]),
  dots('dark', [[94, 26]], 1.4), F('dark', circle(104, 31.5, 2.2)),
  F('dark', join(rect(30.5, 89, 7, 3.5, 1.2), rect(38.5, 88.5, 7, 3.5, 1.2), rect(69.5, 89, 7, 3.5, 1.2), rect(77.5, 88.5, 7, 3.5, 1.2)))
] };
/* Sleigh */
SUB.sleigh = { name: 'Sleigh', tags: 'sleigh sled santa ride snow winter', cat: 'winter', parts: [
  L('dark', join([['M', 8, 84], ['L', 92, 84], ['C', 104, 84, 108, 74, 102, 70], ['C', 98, 68, 95, 72, 98, 75]], line(30, 76, 30, 84), line(76, 76, 76, 84)), 2.6, { r: 'dark' }),
  F('accent', rect(36, 22, 14, 22, 1.5)), F('secondary', rect(52, 28, 15, 16, 1.5)), F('primary', rect(42, 30, 12, 14, 1.2), { r: 'primary' }), L('light', join(line(43, 22, 43, 44), line(36, 32, 50, 32)), 1.2, { not: ['line'] }),
  F('primary', [['M', 14, 46], ['C', 14, 40, 20, 40, 26, 42], ['L', 82, 42], ['C', 90, 42, 92, 36, 90, 30], ['C', 88, 26, 92, 22, 96, 24], ['C', 102, 28, 100, 40, 94, 50], ['C', 88, 62, 80, 76, 62, 76], ['L', 30, 76], ['C', 20, 76, 14, 66, 14, 56], ['Z']]),
  S('primary', [['M', 62, 76], ['C', 80, 76, 88, 62, 94, 50], ['C', 100, 40, 102, 28, 96, 24], ['C', 98, 34, 92, 48, 84, 58], ['C', 78, 66, 70, 70, 62, 70], ['Z']]),
  L('accent', [['M', 20, 50], ['L', 78, 50], ['C', 84, 50, 88, 46, 88, 40]], 1.6),
  L('accent', [['M', 24, 64], ['C', 32, 58, 40, 70, 48, 62], ['C', 54, 56, 60, 66, 66, 60]], 1.6)
] };
/* Snowman */
SUB.snowman = { name: 'Snowman', tags: 'snowman snow winter scarf hat', cat: 'winter', parts: [
  L('dark', join(curve(30, 56, 22, 52, 16, 48, 10, 42), line(16, 48, 14, 40), curve(70, 56, 78, 52, 84, 48, 90, 42), line(84, 48, 88, 40)), 2.2, { r: 'dark' }),
  F('light', circle(50, 74, 21)), S('light', [['M', 68, 63], ['C', 73, 74, 68, 92, 50, 95], ['C', 62, 90, 67, 78, 63, 64], ['Z']], { sr: 'light-2' }),
  F('light', circle(50, 41, 15)), S('light', [['M', 62, 32], ['C', 67, 41, 62, 54, 50, 56], ['C', 58, 51, 61, 42, 58, 33], ['Z']], { sr: 'light-2' }),
  F('dark', join(rect(37, 25, 26, 4.5, 2), rect(41, 6, 18, 21, 2))), F('primary', rect(41, 20, 18, 4.5), { r: 'primary' }),
  F('primary', [['M', 36, 52], ['C', 44, 57, 56, 57, 64, 52], ['L', 65, 58], ['C', 56, 62, 44, 62, 35, 58], ['Z']]), F('primary', [['M', 56, 57], ['L', 62, 74], ['L', 67, 72], ['L', 62, 56], ['Z']]),
  S('primary', [['M', 56, 57], ['L', 62, 74], ['L', 64.5, 73], ['L', 60, 57], ['Z']]),
  F('accent-2', [['M', 50, 42], ['L', 64, 45.5], ['L', 50, 46.5], ['Z']], { r: 'accent-2' }),
  dots('dark', [[45, 37.5], [55, 37.5], [50, 69], [50, 79], [50, 89]], 1.8)
] };
/* Mittens on a string */
const MIT = [['M', 34, 92], ['L', 34, 60], ['C', 26, 62, 17, 56, 16, 47], ['C', 15, 40, 21, 35, 27, 37], ['C', 30, 38, 32, 41, 33.5, 44], ['C', 34, 29, 42, 18, 54, 18], ['C', 66, 18, 74, 28, 74, 43], ['L', 74, 92], ['Z']];
const MCUFF = rect(31, 74, 46, 18, 3.5);
const mitAt = (d, side) => side < 0 ? move(rot(d, -10, 45, 60), -4, 0) : move(rot(flipX(d, 45), 10, 45, 60), 70, 0);
const ribs = () => join(...[37, 42, 47, 52, 57, 62, 67, 72].map((x) => line(x, 77, x, 89)));
const knit = () => join(line(37, 60, 71, 60), line(37, 66, 71, 66));
SUB.mittens = { name: 'Mittens', tags: 'mittens gloves knit warm winter wool', cat: 'winter', parts: [
  L('dark', [['M', 40, 92], ['C', 54, 112, 96, 112, 108, 92]], 1.4, { not: ['gold'] }), L('accent', [['M', 40, 92], ['C', 54, 112, 96, 112, 108, 92]], 1.4, { only: ['gold'] }),
  F('primary', mitAt(MIT, -1)), S('primary', mitAt(rect(31, 74, 46, 18, 3.5), -1)), L('cut', mitAt(ribs(), -1), 1.2, { cut: 'primary', not: ['line', 'doodle'] }),
  L('light', mitAt(knit(), -1), 1.4, { dash: '0.1 4', sw: 2.4, not: ['line'] }), F('light', mitAt(softStar(54, 40, 6.5, 2.4, 6, 0.1), -1), { not: ['line'] }),
  F('secondary', mitAt(MIT, 1)), S('secondary', mitAt(rect(31, 74, 46, 18, 3.5), 1)), L('cut', mitAt(ribs(), 1), 1.2, { cut: 'secondary', not: ['line', 'doodle'] }),
  L('light', mitAt(knit(), 1), 1.4, { dash: '0.1 4', sw: 2.4, not: ['line'] }), F('light', mitAt(softStar(54, 40, 6.5, 2.4, 6, 0.1), 1), { not: ['line'] }),
  L('ink', join(mitAt(line(31, 74, 77, 74), -1), mitAt(line(31, 74, 77, 74), 1)), 1, { only: ['line'] })
] };
/* Hot cocoa */
SUB.cocoa = { name: 'Hot cocoa', tags: 'hot cocoa chocolate mug cup drink warm marshmallow', cat: 'home', parts: [
  L('light-2', join(curve(40, 26, 34, 20, 46, 14, 40, 6), curve(54, 26, 48, 20, 60, 14, 54, 6)), 2.2, { r: 'light-2', not: ['line', 'doodle'] }),
  L('dark', join(curve(40, 26, 34, 20, 46, 14, 40, 6), curve(54, 26, 48, 20, 60, 14, 54, 6)), 2, { only: ['line', 'doodle'] }),
  L('primary', [['M', 72, 44], ['C', 92, 42, 92, 72, 70, 70]], 6.5, { r: 'primary' }),
  F('primary', [['M', 24, 34], ['L', 76, 34], ['L', 73, 82], ['C', 72.5, 88, 68, 92, 62, 92], ['L', 38, 92], ['C', 32, 92, 27.5, 88, 27, 82], ['Z']]),
  S('primary', [['M', 60, 34], ['L', 76, 34], ['L', 73, 82], ['C', 72.5, 88, 68, 92, 62, 92], ['L', 56, 92], ['C', 62, 88, 64, 82, 64, 76], ['Z']]),
  F('dark', ellipse(50, 35, 26, 5.5)),
  F('light', rect(36, 29, 9, 8, 2.4)), F('light', rect(48, 27, 9, 8, 2.4)), F('light', rect(56, 31, 8, 7, 2.2)),
  L('light', join(line(30, 58, 70, 58)), 1.6, { dash: '0.1 4.6', sw: 2.6, not: ['line'] }),
  L('light', join(line(30, 66, 70, 66)), 1.6, { dash: '0.1 4.6', sw: 2.6, not: ['line'] })
] };
/* Fireplace with stockings */
SUB.fireplace = { name: 'Fireplace', tags: 'fireplace hearth mantel cosy stockings fire home', cat: 'home', parts: [
  F('primary', rect(8, 22, 104, 74, 2)), S('primary', rect(8, 22, 104, 74, 2), { o: 0 }),
  L('cut', join(line(8, 40, 112, 40), line(8, 58, 112, 58), line(8, 76, 112, 76), line(30, 22, 30, 40), line(70, 22, 70, 40), line(50, 40, 50, 58), line(90, 40, 90, 58), line(20, 58, 20, 76), line(100, 58, 100, 76), line(40, 76, 40, 96), line(80, 76, 80, 96)), 1, { cut: 'primary-2', only: ['flat', 'wash'] }),
  F('light', rect(2, 14, 116, 10, 1.5)), S('light', rect(2, 21, 116, 3), { sr: 'light-2' }),
  F('dark', [['M', 30, 96], ['L', 30, 60], ['C', 30, 46, 42, 40, 60, 40], ['C', 78, 40, 90, 46, 90, 60], ['L', 90, 96], ['Z']]),
  F('tan', join(rect(38, 84, 44, 6, 3), rot(rect(40, 82, 40, 6, 3), -8, 60, 85))),
  F('primary', [['M', 60, 84], ['C', 46, 82, 44, 70, 52, 60], ['C', 52, 68, 56, 68, 58, 62], ['C', 60, 56, 58, 52, 56, 48], ['C', 66, 52, 72, 64, 70, 74], ['C', 69, 80, 66, 84, 60, 84], ['Z']]),
  F('accent', [['M', 60, 84], ['C', 52, 83, 51, 76, 55, 70], ['C', 56, 74, 58, 75, 60, 72], ['C', 62, 69, 62, 66, 61, 63], ['C', 66, 66, 68, 74, 66, 79], ['C', 65, 82, 63, 84, 60, 84], ['Z']]),
  F('secondary', move(scaleAt(STOCK, 0.28, 0, 0), 10, 16)), F('light', move(scaleAt(rect(26, 12, 42, 16, 5), 0.28, 0, 0), 10, 16)),
  F('secondary', move(scaleAt(STOCK, 0.28, 0, 0), 92, 16)), F('light', move(scaleAt(rect(26, 12, 42, 16, 5), 0.28, 0, 0), 92, 16)),
  L('secondary', [['M', 4, 14], ['C', 30, 24, 46, 24, 60, 14], ['C', 74, 24, 90, 24, 116, 14]], 3.2), dots('accent', [[20, 19], [40, 20.5], [60, 15.5], [80, 20.5], [100, 19]], 2.2)
] };
/* Winter cottage */
function cottage(o) {
  const x = o.x, y = o.y, w = o.w, h = o.h, rh = o.rh;
  const roof = [['M', x - 5, y], ['L', x + w / 2, y - rh], ['L', x + w + 5, y], ['Z']];
  const snow = [['M', x - 6, y + 1], ['L', x + w / 2, y - rh - 1.5], ['L', x + w + 6, y + 1], ['C', x + w + 4, y + 5, x + w, y + 3, x + w - 2, y + 2], ['C', x + w - 5, y + 6, x + w - 10, y + 2, x + w * 0.62, y - rh * 0.4], ['C', x + w * 0.55, y - rh * 0.1, x + w * 0.45, y - rh * 0.6, x + w * 0.38, y - rh * 0.45], ['C', x + w * 0.28, y - rh * 0.2, x + w * 0.2, y + 5, x + 4, y + 2], ['C', x, y + 6, x - 4, y + 5, x - 6, y + 1], ['Z']];
  return { walls: rect(x, y, w, h), roof: roof, snow: snow };
}
const CA = cottage({ x: 24, y: 46, w: 52, h: 44, rh: 30 });
SUB.cottage = { name: 'Winter cottage', tags: 'house cottage home village snow winter cabin', cat: 'village', parts: [
  F('primary', rect(60, 18, 9, 22)), F('light', rect(58.5, 15, 12, 5, 2)),
  F('primary', CA.walls), S('primary', rect(50, 46, 26, 44)),
  F('secondary', CA.roof), F('light', CA.snow),
  F('dark', rect(42, 66, 16, 24, 7)), F('secondary', ring(50, 74, 4.4, 2.4), { ev: true }),
  F('accent', rect(29, 58, 10, 10, 1.5)), F('accent', rect(61, 58, 10, 10, 1.5)), L('cut', join(line(34, 58, 34, 68), line(29, 63, 39, 63), line(66, 58, 66, 68), line(61, 63, 71, 63)), 1, { cut: 'primary-2', not: ['line'] }),
  L('light-2', join(curve(64, 13, 60, 9, 68, 6, 64, 2)), 1.6, { not: ['line', 'gold', 'doodle'] }),
  F('light', [['M', 14, 92], ['C', 30, 86, 70, 86, 86, 92], ['L', 86, 94], ['L', 14, 94], ['Z']])
] };
const CB = cottage({ x: 34, y: 40, w: 34, h: 52, rh: 26 });
SUB.townhouse = { name: 'Tall house', tags: 'house townhouse village snow winter street', cat: 'village', parts: [
  F('secondary', CB.walls), S('secondary', rect(51, 40, 17, 52)), F('primary', CB.roof), F('light', CB.snow),
  F('accent', rect(39, 48, 9, 12, 4.5)), F('accent', rect(54, 48, 9, 12, 4.5)), F('accent', rect(39, 66, 9, 10, 1.4)), F('accent', rect(54, 66, 9, 10, 1.4)),
  F('dark', rect(45, 80, 12, 12, 1.5)), F('accent', circle(51, 28, 3.2)),
  F('light', [['M', 26, 94], ['C', 38, 89, 64, 89, 76, 94], ['L', 76, 95], ['L', 26, 95], ['Z']])
] };
/* Snow globe */
SUB.globe = { name: 'Snow globe', tags: 'snow globe winter keepsake gift snow', cat: 'winter', parts: [
  F('light-2', circle(50, 44, 34), { o: 0.55, r: 'light-2' }),
  F('secondary', [['M', 50, 24], ['L', 62, 46], ['L', 56, 46], ['L', 64, 60], ['L', 36, 60], ['L', 44, 46], ['L', 38, 46], ['Z']]), F('dark', rect(48, 60, 4, 6)),
  F('light', [['M', 20, 62], ['C', 32, 56, 68, 56, 80, 62], ['C', 76, 70, 64, 76, 50, 78], ['C', 36, 76, 24, 70, 20, 62], ['Z']]),
  dots('light', [[32, 30], [62, 22], [70, 38], [28, 46], [44, 18], [58, 34], [74, 52], [38, 36]], 1.5),
  HI([['M', 26, 34], ['C', 30, 22, 40, 14, 52, 12], ['C', 42, 18, 34, 26, 31, 38], ['Z']], { o: 0.7 }),
  F('primary', [['M', 22, 76], ['L', 78, 76], ['L', 84, 94], ['L', 16, 94], ['Z']]), S('primary', [['M', 50, 76], ['L', 78, 76], ['L', 84, 94], ['L', 50, 94], ['Z']]),
  F('accent', rect(20, 80, 60, 3.4))
] };
/* Lantern */
SUB.lantern = { name: 'Lantern', tags: 'lantern lamp light candle winter glow', cat: 'home', parts: [
  L('dark', [['M', 40, 14], ['C', 40, 2, 60, 2, 60, 14]], 2.2),
  F('dark', [['M', 34, 24], ['L', 50, 12], ['L', 66, 24], ['Z']]),
  F('accent', rect(36, 26, 28, 54, 2), { o: 0.35, lineSkip: true }),
  F('light', [['M', 46, 70], ['L', 46, 54], ['L', 54, 54], ['L', 54, 70], ['Z']]), F('accent', [['M', 50, 40], ['C', 54, 45, 55, 48, 53.5, 50.5], ['C', 52, 53, 48, 53, 46.5, 50.5], ['C', 45, 48, 46, 45, 50, 40], ['Z']]),
  L('dark', join(rect(34, 24, 32, 58, 2), line(42, 24, 42, 82), line(58, 24, 58, 82)), 2.2),
  F('dark', rect(31, 80, 38, 7, 2))
] };
/* Ice skate */
SUB.skate = { name: 'Ice skate', tags: 'ice skate skating winter sport', cat: 'winter', parts: [
  L('dark', [['M', 12, 88], ['L', 86, 88], ['C', 94, 88, 96, 80, 90, 78]], 2.4),
  L('dark', join(line(26, 80, 26, 88), line(72, 80, 72, 88)), 2),
  F('light', [['M', 24, 12], ['L', 50, 12], ['L', 52, 46], ['C', 62, 50, 76, 54, 82, 62], ['C', 86, 68, 84, 80, 76, 80], ['L', 22, 80], ['C', 18, 80, 18, 76, 19, 72], ['C', 22, 54, 24, 34, 24, 12], ['Z']]),
  S('light', [['M', 22, 80], ['L', 76, 80], ['C', 84, 80, 86, 70, 83, 64], ['C', 76, 72, 40, 72, 19, 72], ['C', 18, 76, 18, 80, 22, 80], ['Z']], { sr: 'light-2' }),
  F('primary', [['M', 23, 12], ['L', 51, 12], ['L', 51.4, 20], ['L', 23.4, 20], ['Z']]),
  L('primary', join(line(36, 26, 46, 30), line(34, 34, 47, 38), line(34, 42, 48, 46), line(46, 30, 34, 34), line(47, 38, 34, 42)), 1.4)
] };
/* Moon and stars (winter night, any faith) */
SUB.moon = { name: 'Moon and stars', tags: 'moon crescent stars night winter sky', cat: 'night', parts: [
  F('accent', [['M', 54, 10], ['C', 30, 12, 14, 32, 16, 54], ['C', 18, 78, 40, 94, 64, 90], ['C', 74, 88, 82, 82, 86, 76], ['C', 60, 80, 40, 62, 40, 42], ['C', 40, 28, 46, 16, 54, 10], ['Z']]),
  S('accent', [['M', 54, 10], ['C', 30, 12, 14, 32, 16, 54], ['C', 18, 78, 40, 94, 64, 90], ['C', 40, 86, 26, 68, 26, 50], ['C', 26, 32, 38, 18, 54, 10], ['Z']], { o: 0.6 }),
  F('accent', softStar(72, 30, 10, 3.6, 4, 0.15)), F('accent', softStar(86, 52, 6, 2.2, 4, 0.15)), F('accent', softStar(60, 56, 4.6, 1.7, 4, 0.15))
] };
/* Sparkle cluster */
const spark = (cx, cy, R) => softStar(cx, cy, R, R * 0.22, 4, 0.1);
SUB.sparkles = { name: 'Sparkles', tags: 'sparkle sparkles shine glitter magic new year twinkle', cat: 'sparkle', parts: [
  F('accent', spark(40, 44, 30)), F('accent', spark(76, 22, 14)), F('accent', spark(76, 74, 10)), F('accent', spark(18, 84, 7)),
  dots('accent', [[88, 46], [56, 90], [14, 22]], 2.2)
] };
/* New Year burst */
function burst(cx, cy, R, n, rr) {
  const lines = [], ends = [];
  for (let i = 0; i < n; i++) { const a = i * Math.PI * 2 / n; lines.push(line(cx + Math.cos(a) * R * 0.3, cy + Math.sin(a) * R * 0.3, cx + Math.cos(a) * R * 0.82, cy + Math.sin(a) * R * 0.82)); ends.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R, rr]); }
  return { lines: join(...lines), ends: ends };
}
const FW1 = burst(40, 42, 34, 16, 2.2), FW2 = burst(78, 70, 20, 12, 1.6);
SUB.firework = { name: 'Fireworks', tags: 'fireworks new year celebration burst party night', cat: 'sparkle', parts: [
  L('accent', FW1.lines, 2), dots('accent', FW1.ends, 2.2), L('primary', FW2.lines, 1.6), dots('primary', FW2.ends, 1.6),
  F('accent', spark(84, 20, 7)), F('accent', spark(14, 86, 6))
] };
/* Confetti scatter (New Year) */
SUB.confetti = { name: 'Confetti', tags: 'confetti party new year celebration scatter', cat: 'sparkle', parts: [
  F('primary', rot(rect(14, 16, 6, 12, 1), 24, 17, 22)), F('accent', rot(rect(60, 10, 6, 12, 1), -30, 63, 16)), F('secondary', rot(rect(80, 50, 6, 12, 1), 50, 83, 56)),
  F('accent', rot(rect(30, 72, 6, 12, 1), -12, 33, 78)), F('primary', rot(rect(66, 82, 6, 12, 1), 70, 69, 88)),
  dots('secondary', [[40, 30, 3.4], [88, 18, 2.6], [12, 56, 2.8], [52, 60, 3], [86, 88, 2.4]], 3),
  L('accent', curve(20, 44, 26, 38, 30, 50, 36, 44), 2.2), L('primary', curve(66, 40, 72, 34, 76, 46, 82, 40), 2.2), L('secondary', curve(44, 88, 48, 82, 54, 92, 58, 86), 2.2),
  F('accent', spark(50, 44, 6)), F('primary', spark(26, 92, 4.6))
] };
/* Champagne coupes (New Year toast) */
SUB.toast = { name: 'Toast', tags: 'champagne glasses toast cheers new year celebration', cat: 'sparkle', parts: [
  L('accent', join(rot(line(36, 50, 36, 84), -14, 36, 50), rot(line(64, 50, 64, 84), 14, 64, 50)), 2.2),
  F('accent', rot(join(ellipse(36, 86, 10, 2.5)), -14, 36, 50)), F('accent', rot(ellipse(64, 86, 10, 2.5), 14, 64, 50)),
  F('accent', rot([['M', 20, 30], ['L', 52, 30], ['C', 52, 42, 46, 50, 36, 50], ['C', 26, 50, 20, 42, 20, 30], ['Z']], -14, 36, 50)),
  F('accent', rot([['M', 48, 30], ['L', 80, 30], ['C', 80, 42, 74, 50, 64, 50], ['C', 54, 50, 48, 42, 48, 30], ['Z']], 14, 64, 50)),
  S('accent', rot([['M', 22, 36], ['L', 50, 36], ['C', 49, 44, 44, 48, 36, 48], ['C', 28, 48, 23, 44, 22, 36], ['Z']], -14, 36, 50), { o: 0.7 }),
  S('accent', rot([['M', 50, 36], ['L', 78, 36], ['C', 77, 44, 72, 48, 64, 48], ['C', 56, 48, 51, 44, 50, 36], ['Z']], 14, 64, 50), { o: 0.7 }),
  F('accent', spark(50, 12, 8)), F('accent', spark(30, 10, 4)), F('accent', spark(72, 14, 5))
] };
/* Pinecone */
const CONE = [['M', 50, 16], ['C', 66, 16, 74, 34, 73, 52], ['C', 72, 70, 62, 86, 50, 96], ['C', 38, 86, 28, 70, 27, 52], ['C', 26, 34, 34, 16, 50, 16], ['Z']];
const coneScales = () => { const out = []; for (let j = 0; j < 8; j++) { const y = 24 + j * 9, half = 23 * Math.sin(Math.PI * (0.18 + j * 0.095)) * (j > 5 ? 0.8 : 1), step = 9.5, x0 = 50 - half + (j % 2 ? step / 2 : 0); for (let x = x0; x + step <= 50 + half + 0.5; x += step) out.push(qline(x, y, x + step / 2, y + 8, x + step, y)); } return join(...out); };
SUB.pinecone = { name: 'Pinecone', tags: 'pinecone pine cone forest woodland autumn winter', cat: 'botanicals', parts: [
  L('secondary-2', curve(50, 16, 50, 10, 54, 6, 60, 4), 2.2),
  F('tan', CONE), S('tan', [['M', 50, 16], ['C', 66, 16, 74, 34, 73, 52], ['C', 72, 70, 62, 86, 50, 96], ['C', 58, 82, 64, 68, 64, 52], ['C', 64, 36, 58, 22, 50, 16], ['Z']]),
  L('cut', coneScales(), 1.5, { cut: 'tan-2', clip: CONE })
] };
/* Snowflakes: six arms, each a little different. */
function flake(p) {
  const R = 46, cx = 50, cy = 50, segs = [], fills = [];
  for (let a = 0; a < 6; a++) {
    const ang = (a * 60 - 90) * Math.PI / 180;
    const P = (t, side, len, spread) => { const bx = cx + Math.cos(ang) * R * t, by = cy + Math.sin(ang) * R * t; const s = ang + side * spread; return [bx, by, bx + Math.cos(s) * R * len, by + Math.sin(s) * R * len]; };
    segs.push(line(cx + Math.cos(ang) * R * (p.core || 0), cy + Math.sin(ang) * R * (p.core || 0), cx + Math.cos(ang) * R * (p.tipAt || 1), cy + Math.sin(ang) * R * (p.tipAt || 1)));
    (p.br || []).forEach((b) => { [1, -1].forEach((sd) => { const q = P(b[0], sd, b[1], (b[2] || 55) * Math.PI / 180); segs.push(line(q[0], q[1], q[2], q[3])); }); });
    if (p.vee) p.vee.forEach((v) => { const l1 = P(v[0], 1, v[1], 60 * Math.PI / 180), l2 = P(v[0], -1, v[1], 60 * Math.PI / 180); segs.push([['M', l1[2], l1[3]], ['L', cx + Math.cos(ang) * R * (v[0] + v[2]), cy + Math.sin(ang) * R * (v[0] + v[2])], ['L', l2[2], l2[3]]]); });
    const tx = cx + Math.cos(ang) * R * (p.tipAt || 1), ty = cy + Math.sin(ang) * R * (p.tipAt || 1);
    if (p.tip === 'dot') fills.push(circle(tx, ty, p.tipR || 3));
    if (p.tip === 'diamond') { const r = p.tipR || 4; fills.push(rot(poly([[tx, ty - r * 1.4], [tx + r, ty], [tx, ty + r * 1.4], [tx - r, ty]]), a * 60, tx, ty)); }
    if (p.mid === 'diamond') { const mx = cx + Math.cos(ang) * R * p.midAt, my = cy + Math.sin(ang) * R * p.midAt, r = p.midR || 3.4; fills.push(rot(poly([[mx, my - r * 1.6], [mx + r, my], [mx, my + r * 1.6], [mx - r, my]]), a * 60, mx, my)); }
  }
  const hex = (r) => { const pts = []; for (let i = 0; i < 6; i++) { const a = (i * 60 - 90 + (p.hexRot || 0)) * Math.PI / 180; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return poly(pts); };
  if (p.hex) segs.push(hex(p.hex));
  if (p.hex2) segs.push(hex(p.hex2));
  if (p.ring) segs.push(circle(cx, cy, p.ring));
  if (p.coreDot) fills.push(circle(cx, cy, p.coreDot));
  return { lines: join(...segs), fills: fills.length ? join(...fills) : null };
}
const FLAKES = [
  { id: 'a', name: 'Snowflake fern', p: { br: [[0.42, 0.24], [0.66, 0.18]], tip: 'dot', tipR: 2.6, hex: 8 } },
  { id: 'b', name: 'Snowflake crystal', p: { br: [[0.32, 0.18, 60], [0.55, 0.26, 60], [0.78, 0.14, 60]], hex: 12, hexRot: 30 } },
  { id: 'c', name: 'Snowflake star', p: { vee: [[0.5, 0.22, 0.18]], tip: 'diamond', tipR: 3.6, coreDot: 5, core: 0.2 } },
  { id: 'd', name: 'Snowflake lace', p: { br: [[0.35, 0.28, 45], [0.6, 0.2, 45]], ring: 10, tip: 'dot', tipR: 2, mid: 'diamond', midAt: 0.82, midR: 2.4, tipAt: 0.95 } },
  { id: 'e', name: 'Snowflake plate', p: { br: [[0.7, 0.2, 60]], hex: 22, hex2: 14, tip: 'dot', tipR: 2.8 } },
  { id: 'f', name: 'Snowflake dendrite', p: { br: [[0.26, 0.14, 60], [0.42, 0.22, 60], [0.6, 0.26, 60], [0.78, 0.16, 60]], coreDot: 4 } },
  { id: 'g', name: 'Snowflake simple', p: { vee: [[0.62, 0.2, 0.16]], core: 0.14, coreDot: 3.4, tip: 'dot', tipR: 2.4 } },
  { id: 'h', name: 'Snowflake twin', p: { vee: [[0.36, 0.18, 0.16], [0.64, 0.18, 0.16]], hex: 9, hexRot: 30 } },
  { id: 'i', name: 'Snowflake gem', p: { br: [[0.5, 0.22, 45]], mid: 'diamond', midAt: 0.3, midR: 3, tip: 'diamond', tipR: 3.4, tipAt: 0.92, ring: 6 } },
  { id: 'j', name: 'Snowflake frost', p: { br: [[0.3, 0.32, 30], [0.55, 0.24, 30], [0.76, 0.14, 30]], coreDot: 3 } },
  { id: 'k', name: 'Snowflake bloom', p: { vee: [[0.28, 0.26, 0.24], [0.62, 0.18, 0.14]], tip: 'dot', tipR: 3.4, tipAt: 0.94 } },
  { id: 'l', name: 'Snowflake pinwheel', p: { br: [[0.48, 0.3, 70]], hex: 16, hexRot: 30, tip: 'diamond', tipR: 3 } }
];
FLAKES.forEach((fl) => {
  const g = flake(fl.p);
  SUB['flake-' + fl.id] = { name: fl.name, tags: 'snowflake snow winter frost ice crystal', cat: 'snow', flake: true, parts: [L('frost', g.lines, 3.2, { inkLine: false }), g.fills ? DOT('frost', g.fills) : null].filter(Boolean) };
});
/* Snowfall overlay */
(function () {
  const r = rng(7), pts = [];
  for (let i = 0; i < 26; i++) pts.push([r() * 140, r() * 100, 0.8 + r() * 2.4]);
  const fl = flake({ vee: [[0.6, 0.22, 0.16]], core: 0.12 });
  const minis = [[20, 20, 0.12], [96, 34, 0.1], [60, 78, 0.13], [124, 80, 0.09], [44, 52, 0.08]].map((m) => mapPts(fl.lines, (x, y) => [m[0] + (x - 50) * m[2], m[1] + (y - 50) * m[2]]));
  SUB.snowfall = { name: 'Snowfall', tags: 'snow snowfall overlay winter flurry flakes', cat: 'snow', parts: [dots('frost', pts, 1), L('frost', join(...minis), 1.2)] };
})();

/* ---------- decor: dividers, corners, frames, borders, banners, tags ---------- */
const sprig = (x, y, dir, s) => { const T = (d) => mapPts(d, (px, py) => [x + (px - 50) * s * dir, y + (py - 50) * s]); return { leaves: [T(leaf(50, 50, 14, 42, 6)), T(leaf(50, 50, 22, 62, 5.4)), T(leaf(50, 50, 6, 54, 4.6))], berry: T(circle(52, 50, 4.4)) }; };
const SL = sprig(80, 20, -1, 0.56), SR = sprig(160, 20, 1, 0.56);
SUB.divider = { name: 'Divider', tags: 'divider separator rule line ornament', cat: 'decor', lineK: 0.6, parts: [
  L('accent', join(line(6, 20, 64, 20), line(176, 20, 234, 20)), 1.1, { lineAccent: false }),
  ...SL.leaves.map((d) => F('secondary', d)), ...SR.leaves.map((d) => F('secondary', d)), F('primary', SL.berry), F('primary', SR.berry),
  F('accent', softStar(120, 20, 13, 4.6, 5, 0.12)), dots('accent', [[100, 20], [140, 20]], 1.8)
] };
SUB.dividerFlake = { name: 'Snow divider', tags: 'divider separator snowflake rule winter', cat: 'decor', lineK: 0.6, parts: [
  L('frost', join(line(8, 20, 92, 20), line(148, 20, 232, 20)), 1.1),
  L('frost', mapPts(flake(FLAKES[6].p).lines, (x, y) => [120 + (x - 50) * 0.34, 20 + (y - 50) * 0.34]), 1.6),
  dots('frost', [[100, 20], [140, 20], [60, 20, 1.2], [180, 20, 1.2]], 1.8)
] };
function cornerSprig() {
  const p = [];
  const stem = [[4, 4], [30, 10], [56, 14], [84, 14]], stem2 = [[4, 4], [10, 30], [14, 56], [14, 84]];
  [stem, stem2].forEach((st, k) => {
    p.push(L('secondary-2', smooth(st, false), 1.6));
    for (let i = 1; i < st.length; i++) {
      const a = st[i - 1], b = st[i], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], dx = b[0] - a[0], dy = b[1] - a[1], Ln = Math.hypot(dx, dy), nx = -dy / Ln, ny = dx / Ln;
      [1, -1].forEach((s) => p.push(F(i % 2 ? 'secondary' : 'secondary-2', leaf(m[0], m[1], m[0] + nx * s * 12 + dx * 0.3, m[1] + ny * s * 12 + dy * 0.3, 3.8))));
    }
    p.push(F('secondary', leaf(st[3][0], st[3][1], st[3][0] + (k ? 0 : 12), st[3][1] + (k ? 12 : 0), 3.6)));
  });
  p.push(F('secondary', leaf(8, 8, 34, 26, 5.5)), F('secondary-2', leaf(8, 8, 26, 34, 5.5)));
  p.push(dots('primary', [[12, 12, 5], [21, 10, 4.2], [10, 21, 4.2]], 4));
  return p;
}
SUB.corner = { name: 'Corner sprig', tags: 'corner ornament holly frame border decoration', cat: 'decor', lineK: 0.8, parts: cornerSprig() };
SUB.frame = { name: 'Frame', tags: 'frame border card photo frame holly', cat: 'decor', lineK: 0.55, parts: (function () {
  const out = [L('accent', rect(10, 10, 140, 180, 2), 1.4), L('accent', rect(16, 16, 128, 168, 1), 0.7, { thin: true })];
  const c = cornerSprig();
  [[0, 0, 1, 1], [160, 200, -1, -1]].forEach((q) => c.forEach((p) => out.push(Object.assign({}, p, { d: mapPts(p.d, (x, y) => [q[0] + x * q[2] * 0.8, q[1] + y * q[3] * 0.8]) }))));
  return out;
})() };
SUB.frameRound = { name: 'Round frame', tags: 'frame round circle wreath badge photo', cat: 'decor', lineK: 0.6, parts: (function () {
  const out = [L('accent', circle(50, 50, 44), 1.3), L('accent', circle(50, 50, 40), 0.6, { thin: true })];
  const l = sprig(36, 92, -1, 0.5), r = sprig(64, 92, 1, 0.5);
  l.leaves.concat(r.leaves).forEach((d) => out.push(F('secondary', d)));
  out.push(F('primary', l.berry), F('primary', r.berry), F('accent', softStar(50, 6, 6, 2.2, 5, 0.12)), F('accent', softStar(50, 93, 5, 1.9, 5, 0.12)));
  return out;
})() };
/* Ribbon banner, shape only (type goes on top as text). */
SUB.banner = { name: 'Ribbon banner', tags: 'ribbon banner label title scroll shape', cat: 'decor', parts: [
  F('primary', [['M', 4, 34], ['L', 34, 34], ['L', 34, 64], ['L', 4, 64], ['L', 14, 49], ['Z']]), F('primary', [['M', 216, 34], ['L', 186, 34], ['L', 186, 64], ['L', 216, 64], ['L', 206, 49], ['Z']]),
  S('primary', [['M', 24, 58], ['L', 40, 64], ['L', 40, 52], ['Z']]), S('primary', [['M', 196, 58], ['L', 180, 64], ['L', 180, 52], ['Z']]),
  F('primary', [['M', 24, 22], ['Q', 110, 6, 196, 22], ['L', 196, 58], ['Q', 110, 42, 24, 58], ['Z']]),
  HI([['M', 28, 26], ['Q', 110, 11, 192, 26], ['L', 192, 29], ['Q', 110, 14, 28, 29], ['Z']], { o: 0.25 })
] };
SUB.tag = { name: 'Gift tag', tags: 'gift tag label to from card shape', cat: 'decor', parts: [
  L('dark', [['M', 26, 20], ['C', 14, 12, 8, 2, 16, 0]], 1.4, { r: 'dark' }),
  F('light', [['M', 18, 10], ['L', 88, 10], ['C', 92, 10, 94, 12, 94, 16], ['L', 94, 54], ['C', 94, 58, 92, 60, 88, 60], ['L', 18, 60], ['L', 4, 35], ['Z']]),
  S('light', [['M', 18, 52], ['L', 88, 52], ['C', 92, 52, 94, 50, 94, 48], ['L', 94, 54], ['C', 94, 58, 92, 60, 88, 60], ['L', 18, 60], ['L', 13.6, 52], ['Z']], { sr: 'light-2' }),
  F('primary', ring(20, 35, 5, 2.6), { ev: true }),
  L('primary', [['M', 32, 16], ['L', 88, 16], ['L', 88, 54], ['L', 32, 54]], 1.1, { dash: '3 3' })
] };
SUB.border = { name: 'Holly border', tags: 'border strip edge holly garland repeat', cat: 'decor', parts: (function () {
  const out = [L('secondary-2', [['M', 2, 22], ['C', 40, 14, 60, 30, 100, 22], ['C', 140, 14, 160, 30, 200, 22], ['C', 240, 14, 260, 30, 300, 22]], 1.6)];
  for (let i = 0; i < 6; i++) {
    const x = 25 + i * 50;
    out.push(F('secondary', holly(x, 22, x - 20, 10, 6, 3)), F('secondary', holly(x, 22, x + 18, 34, 6, 3)), dots('primary', [[x, 22, 3.4], [x + 5, 19, 2.8]], 3));
  }
  return out;
})() };
SUB.garland = { name: 'Garland', tags: 'garland swag pine bunting mantel decoration', cat: 'wreaths', lineK: 0.45, parts: (function () {
  const sw = [[6, 12], [40, 34], [80, 44], [120, 46], [160, 44], [200, 34], [234, 12]];
  const out = [L('secondary', needles(sw, 9, 0.9, 3.4), 1.6, { not: ['line'] }), L('secondary-2', needles(sw, 6, 1.3, 4.6), 1.4, { not: ['line'] }), L('secondary', needles(sw, 9, 0.75, 7), 1.6, { only: ['line'] }), L('secondary-2', smooth(sw, false), 1.6, { only: ['line'] })];
  [[60, 41, 'primary'], [120, 46, 'accent'], [180, 41, 'primary']].forEach((b) => {
    out.push(L('accent', line(b[0], b[1], b[0], b[1] + 10), 1, { thin: true }), F(b[2], circle(b[0], b[1] + 18, 8)), F('accent', rect(b[0] - 3, b[1] + 8, 6, 3.4, 1)), HI(circle(b[0] - 2.6, b[1] + 15.2, 2), { o: 0.6 }));
  });
  const bl = bowAt(8, 12, 0.32), br = bowAt(232, 12, 0.32);
  [bl, br].forEach((b) => { out.push(F('primary', b.loops[0]), F('primary', b.loops[1]), F('primary', b.tails[0]), F('primary', b.tails[1]), F('primary', b.knot)); });
  return out;
})() };
/* Berries sprig (watercolour favourite) */
SUB.berries = { name: 'Winter berries', tags: 'berries sprig botanical winter red holly branch', cat: 'botanicals', parts: [
  L('tan-2', join(curve(20, 92, 30, 70, 44, 50, 62, 30), curve(38, 58, 30, 48, 26, 40, 22, 30), curve(52, 42, 62, 44, 72, 44, 82, 40)), 1.8),
  F('secondary', leaf(28, 76, 10, 66, 5.5)), F('secondary', leaf(46, 54, 58, 62, 5)), F('secondary', leaf(62, 30, 72, 18, 5)), F('secondary', leaf(30, 46, 18, 46, 4)),
  dots('primary', [[62, 28, 4.6], [68, 32, 4.2], [58, 22, 3.8], [22, 28, 4.2], [27, 32, 3.6], [82, 40, 4.6], [86, 34, 3.6], [78, 34, 3.2]], 4)
] };

/* ---------- folk motifs (their own drawings, symmetric) ---------- */
const mirror = (d) => join(d, flipX(d, 50));
const FOLK = {};
FOLK.heart = { name: 'Folk heart', tags: 'folk heart love scandinavian nordic', cat: 'folk', parts: [
  F('primary', [['M', 50, 92], ['C', 30, 76, 8, 60, 8, 38], ['C', 8, 22, 20, 12, 32, 12], ['C', 40, 12, 46, 16, 50, 24], ['C', 54, 16, 60, 12, 68, 12], ['C', 80, 12, 92, 22, 92, 38], ['C', 92, 60, 70, 76, 50, 92], ['Z']]),
  F('light', mirror([['M', 50, 76], ['C', 44, 70, 42, 62, 50, 54], ['C', 58, 62, 56, 70, 50, 76], ['Z']])),
  F('light', mirror(leaf(46, 60, 26, 44, 5))), F('light', mirror(leaf(54, 60, 74, 44, 5))),
  F('light', [['M', 50, 50], ['C', 44, 44, 44, 36, 50, 30], ['C', 56, 36, 56, 44, 50, 50], ['Z']]),
  dots('light', [[22, 30], [78, 30], [36, 24], [64, 24]], 2.4)
] };
FOLK.star = { name: 'Folk star', tags: 'folk star rosette scandinavian nordic', cat: 'folk', parts: [
  F('primary', softStar(50, 50, 46, 26, 8, 0.12, -90)),
  F('light', softStar(50, 50, 30, 18, 8, 0.1, -67.5)),
  F('primary', circle(50, 50, 14)), F('light', softStar(50, 50, 10, 4, 8, 0.1, -90)),
  dots('primary', starPts(50, 50, 38, 38, 8, -67.5).filter((p, i) => i % 2 === 0).map((p) => [p[0], p[1], 2.2]), 2.2)
] };
FOLK.bird = { name: 'Folk bird', tags: 'folk bird dove peace scandinavian nordic', cat: 'folk', parts: [
  F('primary', [['M', 16, 60], ['C', 22, 44, 36, 36, 50, 38], ['C', 58, 30, 66, 22, 78, 24], ['C', 86, 26, 88, 32, 94, 34], ['L', 86, 38], ['C', 86, 54, 76, 66, 60, 72], ['C', 46, 78, 30, 76, 20, 70], ['L', 4, 76], ['L', 12, 64], ['Z']]),
  F('light', [['M', 32, 56], ['C', 40, 44, 56, 42, 66, 50], ['C', 58, 62, 44, 66, 32, 56], ['Z']]),
  F('primary', leaf(40, 54, 60, 52, 4)), dots('light', [[80, 30], [26, 64], [33, 66]], 1.8), dots('primary', [[48, 51], [56, 52]], 1.2),
  F('secondary', leaf(50, 76, 40, 92, 4.4)), F('secondary', leaf(54, 76, 64, 92, 4.4)), F('primary', circle(52, 94, 3))
] };
FOLK.deer = { name: 'Folk reindeer', tags: 'folk reindeer deer scandinavian nordic animal', cat: 'folk', parts: [
  L('primary', join(curve(70, 22, 66, 12, 62, 8, 56, 4), line(66, 13, 72, 6), line(63, 9, 62, 2), curve(74, 22, 78, 12, 84, 8, 90, 6), line(79, 13, 82, 6)), 2.6),
  F('primary', [['M', 14, 52], ['C', 14, 42, 26, 40, 40, 40], ['L', 58, 40], ['L', 66, 22], ['L', 80, 22], ['L', 88, 32], ['L', 80, 34], ['L', 74, 50], ['L', 74, 64], ['L', 78, 92], ['L', 72, 92], ['L', 66, 66], ['L', 30, 66], ['L', 26, 92], ['L', 20, 92], ['L', 20, 64], ['C', 16, 62, 14, 58, 14, 52], ['Z']]),
  F('light', mirror([])),
  F('light', [['M', 44, 62], ['C', 36, 57, 31, 53, 31, 48.5], ['C', 31, 45, 34, 43, 37, 43], ['C', 40, 43, 42.5, 45, 44, 47.5], ['C', 45.5, 45, 48, 43, 51, 43], ['C', 54, 43, 57, 45, 57, 48.5], ['C', 57, 53, 52, 57, 44, 62], ['Z']]),
  dots('light', [[64, 46], [66, 54], [24, 52], [60, 32, 1.4]], 1.8),
  dots('light', [[76, 28]], 1.6), F('primary', leaf(14, 50, 8, 42, 2.6))
] };
FOLK.tree = { name: 'Folk tree', tags: 'folk tree of life scandinavian nordic christmas', cat: 'folk', parts: [
  F('primary', rect(46, 80, 8, 14, 1)),
  F('primary', poly([[50, 6], [64, 26], [58, 26], [72, 46], [64, 46], [80, 68], [70, 68], [88, 84], [12, 84], [30, 68], [20, 68], [36, 46], [28, 46], [42, 26], [36, 26]])),
  F('light', mirror(poly([[50, 34], [54, 40], [50, 46], [46, 40]]))),
  F('light', poly([[50, 54], [56, 62], [50, 70], [44, 62]])),
  dots('light', [[38, 58], [62, 58], [30, 76], [50, 78], [70, 76], [44, 36], [56, 36]], 2.2),
  F('light', softStar(50, 18, 4.6, 1.8, 4, 0.1))
] };
FOLK.flake = { name: 'Folk snowflake', tags: 'folk snowflake scandinavian nordic winter', cat: 'folk', parts: (function () {
  const out = [];
  for (let i = 0; i < 8; i++) { const a = i * 45; out.push(F('primary', rot([['M', 50, 50], ['L', 46, 30], ['L', 50, 6], ['L', 54, 30], ['Z']], a, 50, 50))); out.push(F('primary', rot(poly([[50, 22], [56, 16], [50, 10], [44, 16]]), a + 22.5, 50, 50))); }
  out.push(F('primary', circle(50, 50, 13)), F('light', softStar(50, 50, 9, 3.4, 8, 0.1, -90)));
  return out;
})() };
FOLK.bauble = { name: 'Folk bauble', tags: 'folk ornament bauble scandinavian nordic', cat: 'folk', parts: [
  L('primary', [['M', 50, 14], ['C', 46, 8, 54, 6, 50, 2]], 1.6),
  F('primary', rect(44, 14, 12, 8, 1.4)), F('primary', circle(50, 58, 36)),
  F('light', rect(14, 50, 72, 16), { o: 0 }),
  F('light', [['M', 16, 50], ['L', 84, 50], ['L', 85.6, 56], ['L', 14.4, 56], ['Z']]), F('light', [['M', 14.6, 62], ['L', 85.4, 62], ['L', 84, 68], ['L', 16, 68], ['Z']]),
  F('light', join(...[24, 36, 48, 60, 72].map((x) => poly([[x + 2, 56], [x + 5, 59], [x + 2, 62], [x - 1, 59]])))),
  F('light', mirror(leaf(50, 42, 34, 30, 4))), F('light', [['M', 50, 44], ['C', 46, 38, 46, 32, 50, 26], ['C', 54, 32, 54, 38, 50, 44], ['Z']]),
  F('light', [['M', 50, 76], ['C', 46, 80, 46, 86, 50, 90], ['C', 54, 86, 54, 80, 50, 76], ['Z']]), dots('light', [[38, 80], [62, 80]], 2.2)
] };
FOLK.tulip = { name: 'Folk tulip', tags: 'folk tulip flower scandinavian nordic botanical', cat: 'folk', parts: [
  L('secondary', line(50, 50, 50, 94), 2.6),
  F('secondary', leaf(50, 92, 22, 64, 7)), F('secondary', leaf(50, 92, 78, 64, 7)),
  F('primary', [['M', 50, 56], ['C', 32, 56, 26, 40, 28, 22], ['L', 38, 32], ['L', 44, 12], ['L', 50, 26], ['L', 56, 12], ['L', 62, 32], ['L', 72, 22], ['C', 74, 40, 68, 56, 50, 56], ['Z']]),
  F('light', [['M', 50, 50], ['C', 44, 46, 44, 38, 50, 32], ['C', 56, 38, 56, 46, 50, 50], ['Z']]),
  dots('light', [[38, 42], [62, 42]], 2)
] };
FOLK.horse = { name: 'Folk horse', tags: 'folk horse carved toy scandinavian nordic', cat: 'folk', parts: [
  F('primary', [['M', 22, 46], ['C', 22, 38, 30, 36, 40, 36], ['L', 62, 36], ['C', 64, 28, 66, 18, 74, 12], ['L', 78, 6], ['L', 80, 12], ['C', 88, 14, 94, 24, 96, 32], ['C', 97, 36, 93, 38, 90, 35], ['L', 84, 30], ['C', 80, 36, 78, 44, 78, 52], ['L', 80, 92], ['L', 70, 92], ['L', 66, 62], ['L', 36, 62], ['L', 32, 92], ['L', 22, 92], ['L', 24, 56], ['C', 16, 56, 10, 62, 8, 70], ['C', 4, 60, 10, 48, 22, 46], ['Z']]),
  F('light', [['M', 30, 44], ['C', 40, 40, 56, 40, 64, 44], ['C', 58, 56, 38, 56, 30, 44], ['Z']]),
  F('secondary', [['M', 36, 46], ['C', 42, 44, 52, 44, 58, 46], ['C', 54, 52, 40, 52, 36, 46], ['Z']]),
  L('light', join(curve(66, 34, 68, 26, 72, 20, 76, 16), curve(70, 36, 72, 28, 76, 22, 80, 20)), 1.6, { dash: '0.1 3.6', sw: 2.4 }),
  dots('light', [[86, 22]], 1.6), F('accent', rect(30, 62, 6, 3), { o: 0 })
] };
FOLK.mitten = { name: 'Folk mitten', tags: 'folk mitten knit pattern scandinavian nordic winter', cat: 'folk', parts: [
  F('primary', MIT), F('light', rect(31, 76, 46, 14, 3)),
  F('light', join(...[0, 1, 2, 3].map((i) => poly([[38 + i * 10, 80], [42 + i * 10, 83], [38 + i * 10, 86], [34 + i * 10, 83]])))).d ? F('primary', join(...[0, 1, 2, 3].map((i) => poly([[39 + i * 10, 80], [43 + i * 10, 83], [39 + i * 10, 86], [35 + i * 10, 83]])))) : null,
  F('light', softStar(54, 46, 12, 4.6, 8, 0.1)), F('primary', circle(54, 46, 3)),
  F('light', join(...[38, 46, 54, 62, 70].map((x) => rect(x - 1.5, 64, 3, 3)))), F('light', join(...[42, 50, 58, 66].map((x) => rect(x - 1.5, 28, 3, 3))))
].filter(Boolean) };
FOLK.cookie = { name: 'Folk cookie', tags: 'folk cookie biscuit gingerbread scandinavian nordic', cat: 'folk', parts: [
  F('primary', softStar(50, 50, 46, 40, 12, 0.3)), F('light', circle(50, 50, 34), { o: 0 }),
  L('cut', circle(50, 50, 34), 1.6, { cut: 'light', dash: '0.1 4', sw: 2.6 }),
  L('cut', join(...[0, 1, 2, 3, 4, 5].map((i) => rot(qline(50, 44, 46, 30, 50, 22), i * 60, 50, 50))), 1.6, { cut: 'light', sw: 2 }),
  dots('light', [0, 1, 2, 3, 4, 5].map((i) => { const a = (i * 60 + 30 - 90) * Math.PI / 180; return [50 + 22 * Math.cos(a), 50 + 22 * Math.sin(a), 2.2]; }), 2.2),
  F('light', circle(50, 50, 4))
] };
FOLK.candle = { name: 'Folk candle', tags: 'folk candle advent light scandinavian nordic', cat: 'folk', parts: [
  F('accent', [['M', 50, 6], ['C', 56, 14, 58, 20, 56, 24], ['C', 54, 28, 46, 28, 44, 24], ['C', 42, 20, 44, 14, 50, 6], ['Z']]),
  F('primary', rect(38, 32, 24, 52, 2)), F('light', join(...[40, 52, 64, 76].map((y) => poly([[50, y - 4], [56, y], [50, y + 4], [44, y]])))),
  F('secondary', [['M', 16, 92], ['C', 26, 82, 74, 82, 84, 92], ['Z']]), F('secondary', mirror(leaf(36, 86, 14, 78, 4.6)))
] };
FOLK.house = { name: 'Folk house', tags: 'folk house cottage village scandinavian nordic', cat: 'folk', parts: [
  F('primary', [['M', 50, 8], ['L', 88, 44], ['L', 80, 44], ['L', 80, 92], ['L', 20, 92], ['L', 20, 44], ['L', 12, 44], ['Z']]),
  F('light', [['M', 50, 18], ['L', 76, 42], ['L', 24, 42], ['Z']]), F('primary', circle(50, 32, 5)), F('light', softStar(50, 32, 3.6, 1.4, 4, 0.1)),
  F('light', rect(42, 66, 16, 26, 8)), F('light', rect(26, 52, 12, 12, 2)), F('light', rect(62, 52, 12, 12, 2)),
  F('primary', join(rect(31, 52, 2, 12), rect(26, 57, 12, 2), rect(67, 52, 2, 12), rect(62, 57, 12, 2))),
  dots('light', [[26, 76], [26, 84], [74, 76], [74, 84]], 2)
] };
FOLK.wreath = { name: 'Folk wreath', tags: 'folk wreath ring scandinavian nordic', cat: 'folk', parts: (function () {
  const out = [L('secondary', circle(50, 50, 36), 2.4)];
  laurel(50, 50, 36, 20).forEach((d) => out.push(F('secondary', d)));
  const heart = (x, y, s) => mapPts([['M', 0, 6], ['C', -6, 2, -8, -1, -8, -3.5], ['C', -8, -6, -6, -7.5, -4, -7.5], ['C', -2, -7.5, -0.6, -6.2, 0, -5], ['C', 0.6, -6.2, 2, -7.5, 4, -7.5], ['C', 6, -7.5, 8, -6, 8, -3.5], ['C', 8, -1, 6, 2, 0, 6], ['Z']], (px, py) => [x + px * s, y + py * s]);
  [[50, 14], [86, 50], [14, 50]].forEach((q) => out.push(F('primary', heart(q[0], q[1], 1.2))));
  out.push(F('primary', [['M', 50, 86], ['C', 40, 76, 28, 80, 30, 88], ['C', 32, 94, 44, 92, 50, 86], ['C', 56, 92, 68, 94, 70, 88], ['C', 72, 80, 60, 76, 50, 86], ['Z']]), F('light', circle(50, 86, 2.4)));
  return out;
})() };
FOLK.border = { name: 'Folk border', tags: 'folk border strip pattern scandinavian nordic', cat: 'decor', parts: (function () {
  const out = [F('primary', rect(0, 0, 300, 4)), F('primary', rect(0, 36, 300, 4))];
  for (let i = 0; i < 10; i++) { const x = 15 + i * 30; out.push(F(i % 2 ? 'secondary' : 'primary', i % 2 ? softStar(x, 20, 9, 3.4, 8, 0.1) : [['M', x, 28], ['C', x - 9, 22, x - 9, 12, x - 4, 11], ['C', x - 2, 11, x, 13, x, 15], ['C', x, 13, x + 2, 11, x + 4, 11], ['C', x + 9, 12, x + 9, 22, x, 28], ['Z']])); }
  for (let i = 0; i < 10; i++) out.push(F('primary', poly([[30 + i * 30, 16], [33 + i * 30, 20], [30 + i * 30, 24], [27 + i * 30, 20]])));
  return out;
})() };
FOLK.corner = { name: 'Folk corner', tags: 'folk corner ornament scandinavian nordic', cat: 'decor', parts: [
  F('primary', [['M', 4, 4], ['L', 60, 4], ['L', 60, 9], ['L', 9, 9], ['L', 9, 60], ['L', 4, 60], ['Z']]),
  F('primary', softStar(26, 26, 14, 6, 8, 0.1)), F('light', circle(26, 26, 3.4)),
  F('secondary', leaf(40, 18, 60, 22, 4)), F('secondary', leaf(18, 40, 22, 60, 4)), F('primary', leaf(40, 40, 56, 56, 5)),
  dots('primary', [[70, 6.5], [78, 6.5], [6.5, 70], [6.5, 78]], 2)
] };
FOLK.divider = { name: 'Folk divider', tags: 'folk divider separator scandinavian nordic', cat: 'decor', parts: [
  F('primary', join(rect(6, 19, 80, 2), rect(154, 19, 80, 2))),
  F('primary', softStar(120, 20, 16, 7, 8, 0.1)), F('light', circle(120, 20, 4)),
  F('primary', mirror([])), F('primary', leaf(100, 20, 86, 12, 4)), F('primary', leaf(100, 20, 86, 28, 4)), F('primary', leaf(140, 20, 154, 12, 4)), F('primary', leaf(140, 20, 154, 28, 4)),
  dots('primary', [[92, 20], [148, 20], [20, 20, 2.6], [220, 20, 2.6]], 2.2)
] };
FOLK.banner = { name: 'Folk banner', tags: 'folk banner ribbon label scandinavian nordic shape', cat: 'decor', parts: [
  F('primary', [['M', 4, 20], ['L', 216, 20], ['L', 204, 40], ['L', 216, 60], ['L', 4, 60], ['L', 16, 40], ['Z']]),
  L('cut', [['M', 22, 26], ['L', 198, 26], ['L', 198, 54], ['L', 22, 54], ['Z']], 1.2, { cut: 'light', dash: '0.1 3.4', sw: 1.8 })
] };
/* Remove empty placeholders the drawings above used while being written. */
Object.keys(FOLK).forEach((k) => { FOLK[k].parts = FOLK[k].parts.filter((p) => p && p.d && p.d.length && !(p.o === 0)); });
Object.keys(SUB).forEach((k) => { SUB[k].parts = SUB[k].parts.filter((p) => p && p.d && p.d.length && !(p.o === 0) && !(p.only && p.only[0] === 'none')); });

/* ---------- the collection: which subjects each style carries, and the shelf picks ---------- */
const STYLES = [
  { id: 'line', name: 'Line art', blurb: 'Elegant single-weight line drawings in two colours. Calm and refined on any background.', tile: 'light' },
  { id: 'gold', name: 'Gold foil', blurb: 'Foil-look gradients for luxury cards and invitations. Swap to rose gold, silver or copper.', tile: 'dark' },
  { id: 'flat', name: 'Flat colour', blurb: 'Crisp modern shapes with a quiet shade side. Bold for social posts and shop banners.', tile: 'light' },
  { id: 'wash', name: 'Watercolour', blurb: 'Soft painted layers that pool where they overlap. Gentle and handmade.', tile: 'paper' },
  { id: 'folk', name: 'Nordic folk', blurb: 'Symmetric Scandinavian motifs, red on cream with cut-out details.', tile: 'paper' },
  { id: 'doodle', name: 'Hand-drawn', blurb: 'Playful wobbly ink over off-register colour. Friendly for kids, cafes and parties.', tile: 'light' }
];
const LINE = ['tree', 'treeSlim', 'bauble', 'drop', 'northStar', 'star', 'flake-a', 'flake-b', 'flake-c', 'flake-d', 'flake-e', 'flake-f', 'holly', 'mistletoe', 'poinsettia', 'pineBranch', 'pinecone', 'wreath', 'garland', 'bow', 'gift', 'cane', 'stocking', 'bell', 'candle', 'gingerbread', 'reindeer', 'sleigh', 'snowman', 'mittens', 'cocoa', 'cottage', 'lantern', 'skate', 'moon', 'sparkles', 'divider', 'corner', 'frame', 'frameRound', 'banner'];
const GOLD = ['tree', 'treeSlim', 'bauble', 'drop', 'northStar', 'star', 'flake-b', 'flake-g', 'flake-h', 'flake-i', 'flake-l', 'holly', 'mistletoe', 'poinsettia', 'pineBranch', 'wreath', 'bow', 'bell', 'candle', 'reindeer', 'moon', 'sparkles', 'firework', 'confetti', 'toast', 'divider', 'dividerFlake', 'corner', 'frame', 'frameRound', 'banner'];
const FLAT = ['tree', 'treeSlim', 'bauble', 'drop', 'northStar', 'star', 'flake-c', 'flake-j', 'flake-k', 'holly', 'mistletoe', 'poinsettia', 'pineBranch', 'pinecone', 'berries', 'wreath', 'garland', 'bow', 'gift', 'cane', 'stocking', 'bell', 'candle', 'gingerbread', 'reindeer', 'reindeerSide', 'sleigh', 'snowman', 'mittens', 'cocoa', 'fireplace', 'cottage', 'townhouse', 'globe', 'lantern', 'skate', 'moon', 'firework', 'confetti', 'toast', 'snowfall', 'banner', 'tag', 'border', 'divider', 'dividerFlake'];
const WASH = ['tree', 'bauble', 'drop', 'star', 'flake-a', 'flake-d', 'holly', 'mistletoe', 'poinsettia', 'pineBranch', 'pinecone', 'berries', 'wreath', 'garland', 'bow', 'gift', 'stocking', 'bell', 'candle', 'snowman', 'mittens', 'cocoa', 'cottage', 'reindeer', 'moon', 'snowfall', 'corner', 'border'];
const DOODLE = ['tree', 'treeSlim', 'bauble', 'star', 'flake-c', 'flake-g', 'holly', 'gift', 'cane', 'stocking', 'bell', 'candle', 'gingerbread', 'reindeer', 'snowman', 'mittens', 'cocoa', 'cottage', 'skate', 'sparkles', 'confetti', 'banner', 'tag'];
const FOLKS = Object.keys(FOLK);
/* Most-used first: these lead each style's grid and fill the seasonal shelf. */
const TOP = { line: ['wreath', 'tree', 'holly', 'flake-a', 'bauble', 'northStar'], gold: ['northStar', 'bauble', 'wreath', 'flake-b', 'frame', 'sparkles'], flat: ['tree', 'gift', 'bauble', 'cane', 'snowman', 'holly'],
  wash: ['wreath', 'holly', 'poinsettia', 'berries', 'mistletoe', 'tree'], folk: ['heart', 'star', 'tree', 'deer', 'flake', 'bird'], doodle: ['gingerbread', 'tree', 'snowman', 'cocoa', 'gift', 'mittens'] };
const SHELF = ['gold:northStar', 'flat:tree', 'wash:wreath', 'line:wreath', 'folk:heart', 'flat:gift', 'gold:bauble', 'doodle:gingerbread', 'wash:poinsettia', 'line:flake-a', 'flat:snowman', 'folk:star'];
const CATS = [['trees', 'Trees & stars'], ['stars', 'Trees & stars'], ['ornaments', 'Ornaments & bells'], ['botanicals', 'Botanicals'], ['wreaths', 'Wreaths & garlands'], ['gifts', 'Gifts & ribbons'], ['treats', 'Sweets & treats'],
  ['animals', 'Animals'], ['winter', 'Winter fun'], ['home', 'Cosy home'], ['village', 'Winter village'], ['snow', 'Snow & frost'], ['night', 'Night & New Year'], ['sparkle', 'Night & New Year'], ['folk', 'Folk motifs'], ['decor', 'Borders, frames & banners']];
const CAT_NAME = {}; CATS.forEach((c) => { CAT_NAME[c[0]] = c[1]; });

/* ---------- patterns: motif presets built from the elements (le-motif.js draws them) ---------- */
function patterns(byId) {
  const m = (id) => ({ ref: 'xmas:' + id, mono: false, svg: byId[id].svg });
  return [
    { id: 'xmas-snowfall', name: 'Midnight snowfall', spec: { layout: 'scatter', size: 0.07, spacing: 1.1, rotation: 0, jitter: { rotate: 40, scale: 0.35 }, seed: 12, bg: '#14223A', colors: ['#FFFFFF'], tint: true, opacity: 0.9, motifs: [m('line-flake-a'), m('line-flake-b'), m('line-flake-c'), m('line-flake-f')] } },
    { id: 'xmas-folk-forest', name: 'Folk forest', spec: { layout: 'brick', size: 0.1, spacing: 0.7, rotation: 0, jitter: { rotate: 0, scale: 0 }, seed: 3, bg: '#F4ECDD', colors: ['#B3352F'], tint: false, opacity: 1, motifs: [m('folk-tree'), m('folk-star'), m('folk-heart')] } },
    { id: 'xmas-gold-stars', name: 'Gold stars on green', spec: { layout: 'scatter', size: 0.07, spacing: 1.2, rotation: 0, jitter: { rotate: 30, scale: 0.4 }, seed: 9, bg: '#16352A', colors: ['#D2A85A'], tint: false, opacity: 1, motifs: [m('gold-northStar'), m('gold-sparkles'), m('gold-star')] } },
    { id: 'xmas-candy-lane', name: 'Candy cane lane', spec: { layout: 'diagonal', size: 0.075, spacing: 0.9, rotation: -18, jitter: { rotate: 0, scale: 0 }, seed: 5, bg: '#FBF6EF', colors: ['#C8373D'], tint: false, opacity: 1, motifs: [m('flat-cane'), m('flat-holly'), m('flat-star')] } },
    { id: 'xmas-holly-jolly', name: 'Holly jolly', spec: { layout: 'halfdrop', size: 0.09, spacing: 0.8, rotation: 0, jitter: { rotate: 20, scale: 0.08 }, seed: 21, bg: '#F8F1E6', colors: ['#1F6A4B'], tint: false, opacity: 1, motifs: [m('wash-holly'), m('wash-berries'), m('wash-mistletoe')] } },
    { id: 'xmas-nordic-snow', name: 'Nordic snow', spec: { layout: 'grid', size: 0.08, spacing: 0.9, rotation: 0, jitter: { rotate: 0, scale: 0 }, seed: 1, bg: '#B3352F', colors: ['#F4ECDD'], tint: true, opacity: 1, motifs: [m('folk-flake'), m('folk-star')] } },
    { id: 'xmas-gingerbread', name: 'Gingerbread bakery', spec: { layout: 'scatter', size: 0.085, spacing: 1, rotation: 0, jitter: { rotate: 35, scale: 0.15 }, seed: 17, bg: '#FBE9E2', colors: ['#3A2A24'], tint: false, opacity: 1, motifs: [m('doodle-gingerbread'), m('doodle-cane'), m('doodle-star'), m('doodle-gift')] } },
    { id: 'xmas-village', name: 'Winter village', spec: { layout: 'brick', size: 0.1, spacing: 0.6, rotation: 0, jitter: { rotate: 0, scale: 0.05 }, seed: 4, bg: '#DDE8F0', colors: ['#24392F'], tint: false, opacity: 1, motifs: [m('flat-cottage'), m('flat-tree'), m('flat-townhouse'), m('flat-treeSlim')] } },
    { id: 'xmas-baubles', name: 'Bauble parade', spec: { layout: 'halfdrop', size: 0.08, spacing: 1, rotation: 0, jitter: { rotate: 0, scale: 0 }, seed: 2, bg: '#0F2A22', colors: ['#D2A85A'], tint: false, opacity: 1, motifs: [m('gold-bauble'), m('gold-drop'), m('gold-bell')] } },
    { id: 'xmas-new-year', name: 'New Year confetti', spec: { layout: 'scatter', size: 0.07, spacing: 1.1, rotation: 0, jitter: { rotate: 90, scale: 0.4 }, seed: 31, bg: '#111827', colors: ['#D2A85A'], tint: false, opacity: 1, motifs: [m('gold-confetti'), m('gold-sparkles'), m('gold-firework')] } }
  ].map((p) => ({ id: p.id, name: p.name, spec: Object.assign({ kind: 'motif', id: p.id, name: p.name, cycle: 'sequence' }, p.spec) }));
}

/* ---------- build ---------- */
function build() {
  const items = [];
  const add = (style, key, sub) => {
    const id = style + '-' + key;
    const r = render(style, Object.assign({ id: id }, sub));
    const extra = { line: 'line art outline minimal elegant', gold: 'gold foil luxury metallic elegant', flat: 'flat modern colour', wash: 'watercolour watercolor painted soft', folk: 'folk scandinavian nordic', doodle: 'hand drawn doodle playful cute' }[style];
    const top = (TOP[style] || []).indexOf(key);
    items.push({ id: id, style: style, key: key, name: sub.name, cat: CAT_NAME[sub.cat] || 'More', tags: (sub.tags + ' christmas xmas holiday festive ' + (/(snow|winter|night|sparkle|village)/.test(sub.cat) ? 'winter seasonal ' : '') + extra).split(' ').filter((t, i, a) => t && a.indexOf(t) === i).join(' '), w: r.w, h: r.h, top: top >= 0 ? top + 1 : 0, svg: r.svg });
  };
  LINE.forEach((k) => add('line', k, SUB[k]));
  GOLD.forEach((k) => add('gold', k, SUB[k]));
  FLAT.forEach((k) => add('flat', k, SUB[k]));
  WASH.forEach((k) => add('wash', k, SUB[k]));
  FOLKS.forEach((k) => add('folk', k, FOLK[k]));
  DOODLE.forEach((k) => add('doodle', k, SUB[k]));
  /* sort: within a style, the picks first, then the category order */
  const catOrder = [...new Set(CATS.map((c) => c[1]))];
  items.sort((a, b) => STYLES.findIndex((s) => s.id === a.style) - STYLES.findIndex((s) => s.id === b.style) || (a.top ? a.top : 99) - (b.top ? b.top : 99) || catOrder.indexOf(a.cat) - catOrder.indexOf(b.cat));
  const byId = {}; items.forEach((it) => { if (byId[it.id]) throw new Error('Duplicate id ' + it.id); byId[it.id] = it; });
  SHELF.forEach((s) => { const id = s.replace(':', '-'); if (!byId[id]) throw new Error('Shelf pick missing ' + id); });
  /* Patterns name their motifs by element id; the studio puts the SVG in when it applies one. */
  const pats = patterns(byId).map((p) => { const s = JSON.parse(JSON.stringify(p.spec)); s.motifs = s.motifs.map((m) => m.ref.slice(5)); return { id: p.id, name: p.name, spec: s }; });
  const shelf = SHELF.map((s) => s.replace(':', '-'));
  const inTop = (it) => it.top || shelf.indexOf(it.id) >= 0;
  /* Files (all fetched on demand, docs/LOADING.md): index.json (names, tags, sizes, styles, palettes, patterns),
     top.json (the pictures of the shelf and of each style's first row), <style>.json (every picture of one style). */
  const index = {
    version: 1, name: 'Christmas & winter', about: 'Original holiday elements for the studio, built by scripts/build-xmas.js. Every painted node has data-role so it can be recoloured by role.',
    season: { from: '11-15', to: '01-06' }, count: items.length, styles: STYLES, palettes: PAL, shelf: shelf,
    items: items.map((it) => [it.id, it.style, it.name, it.cat, it.tags, it.w, it.h, it.top || 0]),
    patterns: pats
  };
  const top = { version: 1, svg: {} };
  items.filter(inTop).forEach((it) => { top.svg[it.id] = it.svg; });
  fs.mkdirSync(OUT, { recursive: true });
  fs.readdirSync(OUT).filter((f) => /\.json$/.test(f)).forEach((f) => fs.unlinkSync(path.join(OUT, f)));
  const zlib = require('zlib');
  const sizes = [];
  const write = (name, obj) => { const raw = Buffer.from(JSON.stringify(obj)); fs.writeFileSync(path.join(OUT, name), raw); sizes.push(name + ' ' + Math.round(raw.length / 1024) + '/' + Math.round(zlib.gzipSync(raw, { level: 9 }).length / 1024)); };
  write('index.json', index);
  write('top.json', top);
  STYLES.forEach((st) => { const o = { version: 1, style: st.id, svg: {} }; items.filter((it) => it.style === st.id).forEach((it) => { o.svg[it.id] = it.svg; }); write(st.id + '.json', o); });
  /* The Background panel's ready-made patterns (assets/data/motif-presets.json, le-studio-patterns.js) get the lighter
     holiday patterns too, with their pictures inline (that file carries self-contained motifs). */
  const MP = path.join(ROOT, 'assets', 'data', 'motif-presets.json');
  if (fs.existsSync(MP)) {
    const mp = JSON.parse(fs.readFileSync(MP, 'utf8'));
    mp.presets = (mp.presets || []).filter((p) => !/^xmas-/.test(p.id));
    patterns(byId).filter((p) => ['xmas-snowfall', 'xmas-folk-forest', 'xmas-gold-stars', 'xmas-candy-lane', 'xmas-nordic-snow', 'xmas-holly-jolly'].indexOf(p.id) >= 0)
      .forEach((p) => mp.presets.push({ id: p.id, name: p.name, group: 'Christmas & winter', spec: p.spec }));
    fs.writeFileSync(MP, JSON.stringify(mp));
    sizes.push('motif-presets.json ' + Math.round(fs.statSync(MP).size / 1024));
  }
  const counts = {}; items.forEach((it) => { counts[it.style] = (counts[it.style] || 0) + 1; });
  console.log('xmas: ' + items.length + ' elements ' + JSON.stringify(counts) + ', ' + pats.length + ' patterns. KB raw/gzip: ' + sizes.join(', '));
  return { index: index, items: items };
}
if (require.main === module) build();
module.exports = { build: build };
