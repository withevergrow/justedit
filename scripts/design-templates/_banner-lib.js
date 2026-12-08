/* Helpers for the job-role banners (role-banners.js, yt-banners.js) and the cut-out maker designs (maker-cutouts.js).
   People are transparent cut-outs in the stock library (people-photo-40 and up, scripts/build-people-cutouts.js), named by
   id, so every person is an ordinary photo slot: Replace keeps the frame, crop and look. Chip widths come from measured
   advance widths (_widths.json) so a row of chips never overlaps. Names, brands and numbers are invented. */
'use strict';
const L = require('./lib');
const C = require('./_campaign-lib');
const { T, R, RR, E, IMG, ICON, shape } = L;
const r = (n) => Math.round(n * 100) / 100;

/* Width of one line of text at a size. Faces without a measured table use the closest measured one. */
const WIDTHS = require('./_widths.json');
/* Unmeasured faces: [measured face, how much wider they set]. */
const NEAR = { Inter: ['Inter Tight', 1.07], 'Plus Jakarta Sans': ['Inter Tight', 1.1], Manrope: ['Inter Tight', 1.1], Outfit: ['Inter Tight', 1.02], 'DM Sans': ['Inter Tight', 1.06],
  Sora: ['Space Grotesk', 1.08], Geist: ['Inter Tight', 1.05], Urbanist: ['Inter Tight', 1.0], Poppins: ['Space Grotesk', 1.12], 'Instrument Sans': ['Inter Tight', 1.03], 'Space Mono': ['Space Grotesk', 1.25] };
function tw(font, wt, text, size, ls) {
  let f = font, w = wt, k = 1;
  if (!WIDTHS[f + ' ' + w]) {
    const n = NEAR[font] || ['Inter Tight', 1.08];
    f = n[0]; k = n[1];
    if (!WIDTHS[f + ' ' + w]) w = f === 'Inter Tight' ? (wt >= 850 ? 900 : wt >= 700 ? 800 : 600) : Object.keys(WIDTHS).find((x) => x.indexOf(f + ' ') === 0).split(' ').pop();
  }
  return C.em(f, Number(w), text, ls || 0) * size * k;
}

/* A cut-out person by stock id. h is the height on the page; w follows the picture (or its crop).
   o.crop { y0, y1, x0, x1 } as shares of the picture keeps part of it (the head and shoulders, say).
   o.cx centres it on x; o.bottom puts its foot at that y (a person standing on the edge). */
function CUT(id, sid, x, y, h, o) {
  o = o || {};
  const sz = L.SIZE(sid);
  const c = Object.assign({ x0: 0, x1: 1, y0: 0, y1: 1 }, o.crop || {});
  const w = h * (sz.w * (c.x1 - c.x0)) / (sz.h * (c.y1 - c.y0));
  if (o.cx != null) x = o.cx - w / 2;
  if (o.bottom != null) y = o.bottom - h;
  const opt = { name: o.name || 'Photo' };
  if (o.crop) opt.crop = { x: c.x0, y: c.y0, w: c.x1 - c.x0, h: c.y1 - c.y0 };
  ['adjust', 'shadow', 'rot', 'op', 'filter', 'mask', 'radius', 'border'].forEach((k) => { if (o[k] != null) opt[k] = o[k]; });
  const l = IMG(id, L.S(sid), x, y, w, h, opt);
  if (o.flipX) l.flipX = true;
  return l;
}
const MONO = { saturation: -100, contrast: 14, brightness: 4 };

/* A chip: a one-line label in a pill hugging the words (text background, so it stays one editable layer).
   Returns the layer with ._w (outer width) and ._h (outer height) for laying out rows. (x, y) is the pill's top left. */
function CHIP(id, text, x, y, o) {
  o = o || {};
  const s = o.s || 22, f = o.f || 'Inter Tight', wt = o.wt || 600, px = o.px == null ? Math.round(s * 0.75) : o.px, py = o.py == null ? Math.round(s * 0.42) : o.py;
  const lh = 1.2, w = tw(f, wt, o.up ? String(text).toUpperCase() : text, s, o.ls || 0);
  const ph = s * lh * 0.76 + py * 2;
  const l = T(id, text, x + px, y + py - s * lh * 0.12, w * 1.12 + 6, { s, f, wt, c: o.c || '#111111', lh, ls: o.ls, up: o.up, name: o.name || 'Label', rot: o.rot });
  l.background = { color: o.bg || '#FFFFFF', radius: o.radius == null ? 999 : o.radius, padding: px, padY: py, shape: 'line' };
  if (o.bgop != null) l.background.opacity = o.bgop;
  l._w = w + px * 2; l._h = ph;
  return l;
}
/* Chips in a row from x (left), wrapping at maxW; o as for CHIP plus gap. Returns { layers, w, h }. */
function CHIPS(id, list, x, y, o) {
  o = o || {};
  const gap = o.gap == null ? 12 : o.gap, maxW = o.maxW || 1e9;
  let cx = x, cy = y, rowH = 0, wmax = 0;
  const out = [];
  list.forEach((t, i) => {
    const one = Array.isArray(t) ? t : [t, {}];
    const c = CHIP(id + '-' + (i + 1), one[0], 0, 0, Object.assign({}, o, one[1]));
    if (cx > x && cx + c._w > x + maxW) { cx = x; cy += rowH + gap; rowH = 0; }
    const c2 = CHIP(id + '-' + (i + 1), one[0], cx, cy, Object.assign({}, o, one[1]));
    out.push(c2);
    cx += c2._w + gap; rowH = Math.max(rowH, c2._h); wmax = Math.max(wmax, cx - gap - x);
  });
  return { layers: out, w: wmax, h: cy - y + rowH };
}
/* Chips in a row right-aligned so the row ends at x1. */
function CHIPS_R(id, list, x1, y, o) {
  const probe = CHIPS(id, list, 0, 0, o);
  return CHIPS(id, list, x1 - probe.w, y, o);
}
/* A chip with an icon in front: a pill box, the icon and the label (three layers). */
function ICHIP(id, icon, text, x, y, o) {
  o = o || {};
  const s = o.s || 22, f = o.f || 'Inter Tight', wt = o.wt || 600, h = o.h || Math.round(s * 2.1), is = o.is || Math.round(s * 1.05);
  const w = tw(f, wt, text, s) + h * 0.5 + is + s * 0.55 + h * 0.45;
  const out = [RR(id + '-box', x, y, w, h, o.radius == null ? h / 2 : o.radius, o.bg || '#FFFFFF', { name: 'Chip', stroke: o.stroke, op: o.op, shadow: o.shadow })];
  out.push(ICON(id + '-icon', icon, x + h * 0.42, y + (h - is) / 2, is, o.ic || o.c || '#111111', { sw: o.sw || 2 }));
  out.push(T(id, text, x + h * 0.42 + is + s * 0.5, y + (h - s * 1.2) / 2, tw(f, wt, text, s) * 1.12 + 6, { s, f, wt, c: o.c || '#111111', lh: 1.2, name: 'Label' }));
  out._w = w; out._h = h;
  return out;
}
function ICHIPS(id, list, x, y, o) {
  o = o || {};
  const gap = o.gap == null ? 12 : o.gap;
  let cx = x;
  const out = [];
  list.forEach((p, i) => { const c = ICHIP(id + '-' + (i + 1), p[0], p[1], cx, y, o); out.push(c); cx += c._w + gap; });
  return { layers: out, w: cx - gap - x };
}
/* A rounded tile with an icon in the middle. */
function TILE(id, icon, x, y, s, bg, fg, o) {
  o = o || {};
  return [RR(id + '-tile', x, y, s, s, o.radius == null ? s * 0.28 : o.radius, bg, { name: 'Tile', stroke: o.stroke, shadow: o.shadow, op: o.op }),
    ICON(id + '-icon', icon, x + s * 0.24, y + s * 0.24, s * 0.52, fg, { sw: o.sw || 2 })];
}
/* A ring (outline circle). */
const RING = (id, x, y, d, color, t, o) => E(id, x, y, d, d, null, Object.assign({ stroke: { width: t, color }, name: 'Ring' }, o || {}));
/* A star / sparkle from the shape set. */
const STAR = (id, x, y, d, fill, o) => shape('star', id, x, y, d, d, fill, Object.assign({ params: { points: (o && o.points) || 8, innerRatio: (o && o.inner) || 0.42 }, name: 'Star' }, o || {}));
const SPARK = (id, x, y, d, fill, o) => shape('sparkle-star', id, x, y, d, d, fill, Object.assign({ name: 'Sparkle' }, o || {}));
const ARCH = (id, x, y, w, h, fill, o) => shape('arch', id, x, y, w, h, fill, Object.assign({ name: 'Arch' }, o || {}));
const ARROW = (id, x, y, w, h, fill, o) => shape('arrow-right', id, x, y, w, h, fill, Object.assign({ name: 'Arrow', params: { arrowHead: 0.42 } }, o || {}));
/* A rich gradient fill for a shape (docs/FORMAT-DESIGN.md "Rich gradients"). */
function RICH(type, colors, o) {
  o = o || {};
  return { type: 'rich', color: colors[Math.floor(colors.length / 2)], gradient: Object.assign({ kind: 'rich', type, colors, angle: 0, spread: 0.5, soft: 0.6, grain: 0.04, scale: 1, seed: 7 }, o) };
}
/* A rich gradient page background (with the plain fallback a reader without the engine draws). */
function RICHBG(type, colors, o) {
  return { type: 'gradient', kind: 'linear', colors, angle: (o && o.fallbackAngle) || 0, spec: RICH(type, colors, o).gradient };
}
/* A stat: a big number with a small label under it. */
function STAT(id, num, label, x, y, o) {
  o = o || {};
  const s = o.s || 64, ls = o.ls || 20;
  return [T(id + '-n', num, x, y, o.w || 260, { s, f: o.f || 'Inter Tight', wt: o.wt || 800, c: o.c || '#111111', lh: 1, ls: -0.02, al: o.al, name: 'Number' }),
    T(id + '-l', label, x, y + s * 1.02, o.w || 260, { s: ls, f: o.lf || 'Inter', wt: 500, c: o.lc || o.c || '#111111', lh: 1.25, op: o.lop == null ? 0.75 : o.lop, al: o.al, name: 'Label' })];
}
/* Words in a page box. */
const TX = (id, text, x, y, w, o) => T(id, text, x, y, w, o);

/* Laurel-ish award mark: two leaves and a word between, made of shapes and text. */
function AWARD(id, top, bottom, x, y, c) {
  return [ICON(id + '-l', 'lucide:award', x, y, 34, c, { sw: 1.8 }),
    T(id + '-t', top, x + 42, y - 2, 150, { s: 15, f: 'Inter Tight', wt: 800, c, lh: 1.15, ls: 0.08, up: true, name: 'Award' }),
    T(id + '-b', bottom, x + 42, y + 17, 150, { s: 12, f: 'Inter', wt: 500, c, lh: 1.15, op: 0.75, name: 'Award note' })];
}

/* A selection frame as drawn by an editor: a dashed box with square handles at the corners and mid-sides. */
function HANDLES(id, x, y, w, h, o) {
  o = o || {};
  const k = o.k || 1, c = o.c || '#FFFFFF', hs = 14 * k, rot = o.rot || 0;
  const out = [shape('rectangle', id + '-frame', x, y, w, h, null, { stroke: { width: 2.5 * k, color: c, dash: [10 * k, 8 * k] }, name: 'Selection', rot })];
  /* Handle centres follow the frame's rotation about its middle. */
  const cx = x + w / 2, cy = y + h / 2, a = rot * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
  [[0, 0], [w, 0], [0, h], [w, h]].concat(o.mid ? [[0, h / 2], [w, h / 2]] : []).forEach((p, i) => {
    const dx = x + p[0] - cx, dy = y + p[1] - cy, px = cx + dx * ca - dy * sa, py = cy + dx * sa + dy * ca;
    out.push(R(id + '-h' + i, px - hs / 2, py - hs / 2, hs, hs, '#FFFFFF', { stroke: { width: 2.5 * k, color: o.hc || '#7C5CFF' }, name: 'Handle', rot }));
  });
  return out;
}

module.exports = { L, C, r, tw, CUT, MONO, CHIP, CHIPS, CHIPS_R, ICHIP, ICHIPS, TILE, RING, STAR, SPARK, ARCH, ARROW, RICH, RICHBG, STAT, TX, AWARD, HANDLES };
