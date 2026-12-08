/* Cards and invitations: a centred typographic stack with a frame, an ornament, an optional photo and vector decoration.
   Used by the Christmas, wedding and party collections. Every part is an ordinary layer (shapes, icons, text). */
'use strict';
const { T, th, R, RR, E, LINE, VLINE, FRAME, IMG, ICON, SCRIM, shape, lin, rad, rgba } = require('./lib');

const FOIL = {
  gold: lin(['#A87C2F', '#F1D58C', '#B88A3A', '#F6E2A6', '#9E7128'], 0),
  champagne: lin(['#B49563', '#F3E3BF', '#C4A574', '#EFDDB5'], 0),
  silver: lin(['#8E98A3', '#F4F6F9', '#A5AEB8', '#E9EDF2', '#88929C'], 0),
  rose: lin(['#B07A6A', '#F3D2C4', '#C08B7A', '#EBC7B8'], 0),
  /* a deeper gold that still reads on ivory paper and pale flowers */
  deep: lin(['#6E4A12', '#B08A3A', '#7E5718', '#C29A4A', '#634210'], 0)
};

/* Deterministic scatter so a template always draws the same. */
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function decor(kind, W, H, k, p) {
  const out = [];
  const rand = rng(p.seed || 7);
  const cols = p.decorColors || ['#F2C14E', '#E0668E', '#4FB3BF', '#7457F0'];
  if (kind === 'confetti') {
    for (let i = 0; i < (p.count || 46); i++) {
      const band = rand() < 0.55 ? rand() * 0.2 : 0.82 + rand() * 0.18;
      const x = rand() * W, y = band * H, s = (10 + rand() * 18) * k, c = cols[i % cols.length];
      if (i % 3 === 0) out.push(E('confetti-' + i, x, y, s, s, c, { name: 'Confetti' }));
      else out.push(R('confetti-' + i, x, y, s * 0.5, s * 1.4, c, { name: 'Confetti', rot: Math.round(rand() * 180) }));
    }
  } else if (kind === 'snow') {
    for (let i = 0; i < (p.count || 70); i++) {
      const s = (4 + rand() * 14) * k;
      out.push(E('snow-' + i, rand() * W, rand() * H, s, s, p.snowColor || '#FFFFFF', { name: 'Snow', op: Math.round((0.25 + rand() * 0.6) * 100) / 100 }));
    }
  } else if (kind === 'stars') {
    for (let i = 0; i < (p.count || 26); i++) {
      const s = (12 + rand() * 30) * k;
      const y = rand() < 0.5 ? rand() * H * 0.22 : H * (0.8 + rand() * 0.18);
      out.push(shape('star', 'star-' + i, rand() * W, y, s, s, cols[i % cols.length], { params: { points: 4, innerRatio: 0.32 }, name: 'Sparkle', op: Math.round((0.5 + rand() * 0.5) * 100) / 100 }));
    }
  } else if (kind === 'bokeh') {
    for (let i = 0; i < (p.count || 14); i++) {
      const s = (80 + rand() * 260) * k, c = cols[i % cols.length];
      out.push(E('bokeh-' + i, rand() * W - s / 2, rand() * H - s / 2, s, s, rad([rgba(c, 0.55), rgba(c, 0)]), { name: 'Light' }));
    }
  } else if (kind === 'balloons') {
    [[0.08, 0.06, 0], [0.2, 0.0, 1], [0.76, 0.03, 2], [0.86, 0.1, 3]].forEach(([fx, fy, ci], i) => {
      const bw = 150 * k, bh = 180 * k, x = W * fx - bw / 2, y = H * fy;
      out.push(VLINE('balloon-string-' + i, x + bw / 2, y + bh, 220 * k, rgba(p.ink || '#333333', 0.4), Math.max(1, 2 * k)));
      out.push(shape('triangle', 'balloon-knot-' + i, x + bw / 2 - 10 * k, y + bh - 4 * k, 20 * k, 16 * k, cols[ci % cols.length], { name: 'Balloon' }));
      out.push(E('balloon-' + i, x, y, bw, bh, cols[ci % cols.length], { name: 'Balloon' }));
      out.push(E('balloon-shine-' + i, x + bw * 0.22, y + bh * 0.14, bw * 0.18, bh * 0.22, rgba('#FFFFFF', 0.45), { name: 'Balloon' }));
    });
  }
  return out;
}

/* Holly: two leaves and three berries, centred on (cx, cy). */
function holly(id, cx, cy, s, leaf, berry) {
  return [
    E(id + '-leaf-1', cx - s * 1.05, cy - s * 0.32, s * 1.1, s * 0.5, leaf, { rot: -24, name: 'Holly' }),
    E(id + '-leaf-2', cx - 0.05 * s, cy - s * 0.32, s * 1.1, s * 0.5, leaf, { rot: 24, name: 'Holly' }),
    E(id + '-berry-1', cx - s * 0.2, cy - s * 0.12, s * 0.28, s * 0.28, berry, { name: 'Holly' }),
    E(id + '-berry-2', cx - s * 0.04, cy - s * 0.3, s * 0.26, s * 0.26, berry, { name: 'Holly' }),
    E(id + '-berry-3', cx + s * 0.02, cy - s * 0.06, s * 0.24, s * 0.24, berry, { name: 'Holly' })
  ];
}
/* A rangoli-style motif: layered petals and rings (centred on cx, cy, diameter d). */
function rangoli(id, cx, cy, d, cols) {
  const c = cols || ['#C2185B', '#F4A300', '#0E7C66', '#FFF4E0', '#7B1E3A'];
  return [
    shape('star', id + '-1', cx - d / 2, cy - d / 2, d, d, c[0], { params: { points: 16, innerRatio: 0.78 }, name: 'Motif' }),
    E(id + '-2', cx - d * 0.4, cy - d * 0.4, d * 0.8, d * 0.8, c[1], { name: 'Motif' }),
    shape('star', id + '-3', cx - d * 0.36, cy - d * 0.36, d * 0.72, d * 0.72, c[2], { params: { points: 8, innerRatio: 0.62 }, name: 'Motif' }),
    E(id + '-4', cx - d * 0.2, cy - d * 0.2, d * 0.4, d * 0.4, c[3], { name: 'Motif' }),
    shape('star', id + '-5', cx - d * 0.15, cy - d * 0.15, d * 0.3, d * 0.3, c[4], { params: { points: 8, innerRatio: 0.5 }, name: 'Motif' }),
    E(id + '-6', cx - d * 0.05, cy - d * 0.05, d * 0.1, d * 0.1, c[1], { name: 'Motif' })
  ];
}
/* A small diya (oil lamp): bowl and flame. */
function diya(id, cx, cy, s, bowl, flame) {
  return [
    E(id + '-glow', cx - s * 0.9, cy - s * 1.5, s * 1.8, s * 1.8, rad([rgba(flame, 0.55), rgba(flame, 0)]), { name: 'Diya' }),
    shape('half-circle', id + '-bowl', cx - s * 0.6, cy - s * 0.05, s * 1.2, s * 0.5, bowl, { name: 'Diya', rot: 180 }),
    E(id + '-flame', cx - s * 0.12, cy - s * 0.62, s * 0.24, s * 0.5, flame, { name: 'Diya' })
  ];
}
/* Fine frames. */
function frames(kind, W, H, k, m, color) {
  const t = Math.max(1, 2.5 * k), t2 = Math.max(1, 1 * k);
  if (kind === 'none' || !kind) return [];
  if (kind === 'single') return [FRAME('frame', m, m, W - 2 * m, H - 2 * m, color, t)];
  const out = [FRAME('frame-out', m, m, W - 2 * m, H - 2 * m, color, t), FRAME('frame-in', m + 16 * k, m + 16 * k, W - 2 * m - 32 * k, H - 2 * m - 32 * k, color, t2)];
  if (kind === 'deco') {
    const d = 26 * k;
    [[m, m], [W - m, m], [m, H - m], [W - m, H - m]].forEach(([x, y], i) => out.push(shape('diamond', 'corner-' + (i + 1), x - d / 2, y - d / 2, d, d, color, { name: 'Ornament' })));
  }
  if (kind === 'pill') return [RR('frame-arch', m, m, W - 2 * m, H - 2 * m, (Math.min(W, H) - 2 * m) / 2, null, { stroke: { width: t, color }, name: 'Arch frame' })];
  return out;
}

/* The card. p: { bg, ink, accent, foil, frame, ornament, decor, photo: { ref, shape }, intro, title, tf, tw, tit, ts, sub, lines, foot, ... } */
function card(W, H, p) {
  /* With a photographed backdrop the vector washes, bands and scatter step aside (unless asked to stay) and the colours
     can be re-set for the photo (media.over). */
  if (p.media) {
    p = Object.assign({}, p, { frame: p.media.frame || 'none' }, p.media.over || {});
    if (!p.media.keepDecor) { p.bgLayer = null; p.decor = null; }
  }
  const k = Math.min(W, H) / 1500, m = Math.round(Math.min(W, H) * 0.055);
  const ink = p.ink || '#2B2620', accent = p.accent || '#A88B5A';
  const L = [];
  const land = W / H > 1.2;
  /* media: a photographed backdrop (a styled flat lay whose middle is empty) under everything; the words sit in its
     clear middle. { ref, inset: { t, b, l, r } as fractions of the card, veil, panel: { color, radius, pad, shadow } } */
  const md = p.media;
  if (md) {
    L.push(IMG('photo', md.ref, 0, 0, W, H, { name: 'Backdrop photo', adjust: md.adjust }));
    if (md.veil) L.push(R('veil', 0, 0, W, H, md.veil, { name: 'Shade' }));
  }
  if (p.bgLayer) L.push(p.bgLayer(W, H, k));
  if (p.decor) L.push(decor(p.decor, W, H, k, p));
  /* photo */
  let x0 = m * 1.6, x1 = W - m * 1.6, y0 = m * 2.2, y1 = H - m * 2.2;
  if (md) {
    const ins = Object.assign({ t: 0.2, b: 0.2, l: 0.14, r: 0.14 }, md.inset || {});
    x0 = W * ins.l; x1 = W * (1 - ins.r); y0 = H * ins.t; y1 = H * (1 - ins.b);
    if (md.panel) {
      const pp = md.panel, pad = (pp.pad || 50) * k;
      L.push(RR('panel', x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad, (pp.radius || 0) * k, pp.color || rgba('#FFFFFF', 0.86),
        { name: 'Card', shadow: pp.shadow, stroke: pp.stroke }));
    }
  }
  if (p.photo) {
    const ph = p.photo;
    if (land) {
      const pw = W * 0.44;
      L.push(IMG('photo', ph.ref, 0, 0, pw, H, { name: 'Photo', adjust: ph.adjust }));
      x0 = pw + m * 1.4;
    } else if (ph.shape === 'band') {
      const bh = H * (ph.h || 0.42);
      L.push(IMG('photo', ph.ref, 0, 0, W, bh, { name: 'Photo', adjust: ph.adjust }));
      y0 = bh + m * 1.2;
    } else if (ph.shape === 'full') {
      L.unshift(IMG('photo', ph.ref, 0, 0, W, H, { name: 'Photo', adjust: ph.adjust }));
      L.splice(1, 0, R('veil', 0, 0, W, H, ph.veil || rgba('#000000', 0.45), { name: 'Shade' }));
    } else if (ph.shape === 'arch') {
      const aw = W * 0.5;
      L.push(IMG('photo', ph.ref, (W - aw) / 2, m * 2.2, aw, H * 0.36, { radius: aw / 2, name: 'Photo', adjust: ph.adjust }));
      y0 = m * 2.2 + H * 0.36 + m * 0.8;
    } else {
      const d = W * (ph.d || 0.32);
      L.push(E('photo-ring', (W - d) / 2 - 14 * k, m * 2.2 - 14 * k, d + 28 * k, d + 28 * k, null, { stroke: { width: Math.max(1, 1.5 * k), color: accent }, name: 'Ring' }));
      L.push(IMG('photo', ph.ref, (W - d) / 2, m * 2.2, d, d, { mask: 'ellipse', name: 'Photo', adjust: ph.adjust }));
      y0 = m * 2.2 + d + m * 0.9;
    }
  }
  L.push(frames(p.frame, W, H, k, m * (p.frameInset || 1), p.frameColor || accent));
  const cx = (x0 + x1) / 2, w = x1 - x0;
  /* the stack */
  const items = [];
  const add = (id, text, s, o, gap) => { if (text) items.push({ id, text, s, o, gap: gap || 0 }); };
  if (p.ornament === 'diamond') items.push({ id: 'ornament', orn: 'diamond', h: 30 * k, gap: 0 });
  else if (p.ornament === 'holly') items.push({ id: 'ornament', orn: 'holly', h: 90 * k, gap: 0 });
  else if (p.ornament === 'rangoli') items.push({ id: 'ornament', orn: 'rangoli', h: 210 * k, gap: 0 });
  else if (p.ornament === 'diya') items.push({ id: 'ornament', orn: 'diya', h: 130 * k, gap: 0 });
  else if (p.ornament && p.ornament.svg) items.push({ id: 'ornament', orn: 'svg', svg: p.ornament.svg, h: (p.ornament.h || 170) * k, gap: 0 });
  else if (p.ornament && p.ornament.indexOf(':') > 0) items.push({ id: 'ornament', orn: 'icon', icon: p.ornament, h: (p.iconSize || 84) * k, gap: 0 });
  const capsF = p.capsFont || 'Cormorant Garamond', capsW = p.capsW || 600, bodyF = p.bodyFont || 'Cormorant Garamond';
  add('intro', p.intro, (p.introS || 26) * k, { f: capsF, wt: capsW, c: p.introC || accent, ls: p.introLs || 0.32, up: p.introUp }, items.length ? 34 * k : 0);
  const ts = (p.ts || 170) * k;
  add('title', p.title, ts, { f: p.tf || 'Pinyon Script', wt: p.tw || 400, it: p.tit, c: p.titleC || ink, fill: p.foil ? FOIL[p.foil] : undefined, lh: p.tlh || 1.05, ls: p.tls || 0, shadow: p.tshadow }, 26 * k);
  add('sub', p.sub, (p.subS || 40) * k, { f: p.subF || bodyF, wt: p.subW || 500, it: p.subIt !== false, c: ink, lh: 1.3 }, 24 * k);
  if (p.rule !== false && (p.lines || []).length) items.push({ id: 'rule', rule: true, h: 2 * k, gap: 34 * k });
  (p.lines || []).forEach((ln, i) => {
    const caps = typeof ln === 'string' ? false : !!ln.caps;
    const text = typeof ln === 'string' ? ln : ln.t;
    add('line-' + (i + 1), text, (caps ? (p.capsS || 30) : (p.lineS || 38)) * k * (ln.scale || 1),
      caps ? { f: capsF, wt: 700, c: ln.c || accent, ls: 0.24, lh: 1.35 } : { f: bodyF, wt: ln.wt || 500, it: !!ln.it, c: ln.c || ink, lh: 1.35 }, i ? 14 * k : 30 * k);
  });
  let total = 0;
  const measure = () => { total = 0; items.forEach((it) => { it.hh = it.text ? th(it.text, it.s, (it.o && it.o.lh) || 1.2) : it.h; total += it.gap + it.hh; }); };
  measure();
  const footH = p.foot ? th(p.foot, 20 * k) + 30 * k : 0;
  /* Grow (or shrink) the whole stack so it fills the card the way a printed invitation does. */
  const z = Math.max(0.55, Math.min(p.maxScale || 1.9, (y1 - y0 - footH) * (p.fill || 0.8) / total));
  items.forEach((it) => { if (it.s) it.s *= z; if (it.h) it.h *= z; it.gap *= z; });
  measure();
  const kz = k * z;
  let y = y0 + Math.max(0, (y1 - y0 - footH - total) / 2);
  items.forEach((it) => {
    y += it.gap;
    if (it.orn === 'diamond') { L.push(LINE('orn-l', cx - 90 * kz, y + 14 * kz, 70 * kz, accent, Math.max(1, 1.5 * kz)), shape('diamond', 'orn-d', cx - 10 * kz, y + 5 * kz, 20 * kz, 20 * kz, accent, { name: 'Ornament' }), LINE('orn-r', cx + 20 * kz, y + 14 * kz, 70 * kz, accent, Math.max(1, 1.5 * kz))); }
    else if (it.orn === 'holly') L.push(holly('holly', cx, y + 60 * kz, 80 * kz, p.leaf || '#1F5A3A', p.berry || '#B3202D'));
    else if (it.orn === 'rangoli') L.push(rangoli('rangoli', cx, y + it.hh / 2, it.hh, p.motifColors));
    else if (it.orn === 'diya') L.push(diya('diya', cx, y + it.hh * 0.85, 110 * kz, p.bowl || '#B5651D', p.flame || '#FFC845'));
    else if (it.orn === 'svg') L.push({ id: 'ornament', type: 'svg', name: 'Emblem', svg: it.svg, x: Math.round(cx - it.hh / 2), y: Math.round(y), w: Math.round(it.hh), h: Math.round(it.hh) });
    else if (it.orn === 'icon') L.push(ICON('ornament', it.icon, cx - it.hh / 2, y, it.hh, accent, { sw: 1.3 }));
    else if (it.rule) L.push(LINE('rule', cx - 50 * kz, y, 100 * kz, accent, Math.max(1, 1.5 * kz)));
    else L.push(T(it.id, it.text, x0, y, w, Object.assign({ s: it.s, al: 'center' }, it.o)));
    y += it.hh;
  });
  if (p.foot) L.push(T('foot', p.foot, x0, y1 + m * 0.6 - th(p.foot, 20 * k), w, { s: 20 * k, f: 'Inter', wt: 600, c: p.footC || accent, al: 'center', ls: 0.26 }));
  return { bg: p.bg || '#FBF7F0', layers: L };
}

/* Gift tag: a punched hole, a frame, To / From lines and a small motif. */
function tag(W, H, p) {
  const k = W / 600, ink = p.ink || '#FFFFFF', accent = p.accent || '#D6BE86';
  const L = [];
  if (p.media) {
    L.push(IMG('photo', p.media.ref, 0, 0, W, H, { name: 'Backdrop photo' }));
    if (p.media.veil) L.push(R('veil', 0, 0, W, H, p.media.veil, { name: 'Shade' }));
  }
  if (p.decor) L.push(decor(p.decor, W, H, k, p));
  L.push(FRAME('frame', 28 * k, 28 * k, W - 56 * k, H - 56 * k, accent, 2 * k));
  L.push(E('hole-ring', W / 2 - 40 * k, 70 * k, 80 * k, 80 * k, null, { stroke: { width: 3 * k, color: accent }, name: 'Hole' }));
  L.push(E('hole', W / 2 - 26 * k, 84 * k, 52 * k, 52 * k, p.holeColor || '#FFFFFF', { name: 'Hole' }));
  if (p.motif === 'holly') L.push(holly('holly', W / 2, 260 * k, 70 * k, p.leaf || '#2E7D4F', p.berry || '#D7263D'));
  else if (p.motif) L.push(ICON('motif', p.motif, W / 2 - 50 * k, 200 * k, 100 * k, accent, { sw: 1.3 }));
  L.push(T('title', p.title, 40 * k, 360 * k, W - 80 * k, { s: (p.ts || 96) * k, f: p.tf || 'Pinyon Script', wt: 400, c: ink, fill: p.foil ? FOIL[p.foil] : undefined, al: 'center', lh: 1.05 }));
  L.push(T('to', 'To:', 70 * k, 700 * k, 120 * k, { s: 34 * k, f: 'Cormorant Garamond', wt: 600, it: true, c: ink }));
  L.push(LINE('to-line', 150 * k, 740 * k, W - 220 * k, accent, 2 * k));
  L.push(T('from', 'From:', 70 * k, 800 * k, 140 * k, { s: 34 * k, f: 'Cormorant Garamond', wt: 600, it: true, c: ink }));
  L.push(LINE('from-line', 170 * k, 840 * k, W - 240 * k, accent, 2 * k));
  L.push(T('foot', p.foot, 40 * k, H - 130 * k, W - 80 * k, { s: 18 * k, f: 'Inter', wt: 700, c: accent, al: 'center', ls: 0.3 }));
  return { bg: p.bg || '#1F3A2E', layers: L };
}

module.exports = { card, tag, decor, holly, rangoli, diya, frames, FOIL };
