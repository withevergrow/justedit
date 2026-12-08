/* Layout families for thumbnails, wide banners and small web units. */
'use strict';
const { T, th, R, RR, E, LINE, VLINE, FRAME, IMG, ICON, SCRIM, BTN, shape, lin, rad, rgba } = require('./lib');

/* YouTube-style thumbnail. v: 'face' (a person and shouting type), 'clean' (a number and a product), 'dark' (moody finance/tech). */
function thumb(W, H, p) {
  const k = H / 720, m = 44 * k;
  const L = [];
  const v = p.v || 'face';
  const hf = p.hf || 'Anton';
  if (v === 'clean') {
    const bg = p.bg || '#F3F1EC', ink = p.ink || '#111111', accent = p.accent || '#FF4D2E';
    L.push(R('panel', W * 0.56, 0, W * 0.44, H, p.panel || accent, { name: 'Panel' }));
    L.push(IMG('photo', p.photo, W * 0.6, H * 0.12, W * 0.36, H * 0.76, { radius: 26 * k, shadow: { color: 'rgba(0,0,0,.28)', blur: 40 * k, x: 0, y: 20 * k } }));
    L.push(T('number', p.number, m, m * 0.6, W * 0.5, { s: 300 * k, f: hf, wt: 400, c: accent, lh: 0.95 }));
    L.push(T('headline', p.headline, m, H * 0.5, W * 0.52, { s: 92 * k, f: hf, wt: 400, c: ink, lh: 1.0, up: true }));
    L.push(T('sub', p.sub, m, H - m - th(p.sub, 30 * k), W * 0.5, { s: 30 * k, f: 'Inter', wt: 700, c: ink, op: 0.75 }));
    return { bg, layers: L };
  }
  if (v === 'dark') {
    const bg = p.bg || '#0B0F14', accent = p.accent || '#22E07A';
    L.push(IMG('photo', p.photo, W * 0.42, 0, W * 0.58, H, { adjust: p.adjust }));
    L.push(SCRIM('shade', W * 0.42, 0, W * 0.3, H, bg, 'left', 0, 1));
    L.push(E('glow', -W * 0.2, H * 0.3, W * 0.7, W * 0.7, rad([rgba(accent, 0.3), rgba(accent, 0)]), { name: 'Glow' }));
    L.push(T('headline', p.headline, m, H * 0.14, W * 0.6, { s: 112 * k, f: hf, wt: 400, c: '#FFFFFF', lh: 0.98, up: true }));
    L.push(T('highlight', p.highlight, m, H * 0.14 + th(p.headline, 112 * k, 0.98) + 10 * k, W * 0.6, { s: 112 * k, f: hf, wt: 400, c: accent, lh: 0.98, up: true }));
    L.push(shape('arrow-right', 'arrow', m, H - m - 70 * k, 120 * k, 70 * k, accent, { name: 'Arrow', rot: -24 }));
    L.push(T('sub', p.sub, m + 150 * k, H - m - 52 * k, W * 0.45, { s: 34 * k, f: 'Inter', wt: 800, c: '#FFFFFF', ls: 0.04 }));
    return { bg, layers: L };
  }
  const bg = p.bg || '#FFD23F', ink = p.ink || '#111111', pop = p.pop || '#FF3B30';
  L.push(R('back', 0, 0, W, H, lin([bg, p.bg2 || bg], 0), { name: 'Background' }));
  L.push(E('halo', W * 0.5, -H * 0.2, H * 1.4, H * 1.4, rad([rgba('#FFFFFF', 0.55), rgba('#FFFFFF', 0)]), { name: 'Glow' }));
  L.push(IMG('photo', p.photo, W * 0.5, 0, W * 0.5, H, { adjust: p.adjust }));
  L.push(SCRIM('edge', W * 0.5, 0, W * 0.16, H, bg, 'left', 0, 1));
  const hs = (p.hs || 128) * k;
  L.push(T('headline', p.headline, m, m * 0.8, W * 0.62, { s: hs, f: hf, wt: 400, c: '#FFFFFF', lh: 0.96, up: true, stroke: { width: 9 * k, color: ink }, shadow: { color: ink, blur: 0, x: 8 * k, y: 8 * k } }));
  const hy = m * 0.8 + th(p.headline, hs, 0.96) + 14 * k;
  if (p.highlight) {
    L.push(T('highlight', p.highlight, m, hy, W * 0.62, { s: hs * 0.82, f: hf, wt: 400, c: '#FFFFFF', lh: 1.0, up: true, bgc: { color: pop, radius: 12 * k, padding: 14 * k }, rot: -2 }));
  }
  if (p.badge) {
    L.push(RR('badge-box', m, H - m - 76 * k, 220 * k, 76 * k, 14 * k, ink, { name: 'Badge' }));
    L.push(T('badge', p.badge, m, H - m - 76 * k + 38 * k - 17 * k, 220 * k, { s: 28 * k, f: 'Inter', wt: 900, c: bg, al: 'center', ls: 0.06 }));
  }
  if (p.arrow !== false) L.push(shape('arrow-curved', 'arrow', W * 0.36, H * 0.5, 190 * k, 190 * k, pop, { name: 'Arrow', rot: 8, stroke: { width: 6 * k, color: ink } }));
  return { bg, layers: L };
}

/* Wide banner (cover photos, headers, email). Profile photos sit bottom-left on these networks, so the words go right.
   v: 'photo' (photo left, words right), 'full' (photo across with a shade), 'type' (colour and shapes only). */
function banner(W, H, p) {
  const k = H / 400, m = Math.max(10, 36 * k);
  const L = [];
  const v = p.v || 'photo';
  const bg = p.bg || '#101828', ink = p.ink || '#FFFFFF', accent = p.accent || '#F2C14E', muted = p.muted || rgba(ink, 0.78);
  const hf = p.hf || 'Inter Tight';
  const tw = W * (p.textShare || 0.5);
  const tx = W - m * 1.6 - tw;
  if (v === 'photo') {
    const pw = W - tw - m * 2.4;
    L.push(IMG('photo', p.photo, 0, 0, pw, H, { adjust: p.adjust }));
    L.push(SCRIM('edge', pw * 0.6, 0, pw * 0.4 + 2, H, bg, 'right', 0, 1));
  } else if (v === 'full') {
    L.push(IMG('photo', p.photo, 0, 0, W, H, { adjust: p.adjust }));
    L.push(SCRIM('shade', W * 0.3, 0, W * 0.7, H, bg, 'right', 0, 0.86));
  } else {
    (p.shapes || ['ring']).forEach((s, i) => {
      if (s === 'ring') L.push(E('ring-' + i, -H * 0.4 + i * H * 0.5, -H * 0.3, H * 1.6, H * 1.6, null, { stroke: { width: 2 * k, color: rgba(accent, 0.5) }, name: 'Ring' }));
      if (s === 'glow') L.push(E('glow-' + i, -H * 0.6 + i * W * 0.2, -H * 0.8, H * 2.2, H * 2.2, rad([rgba(accent, 0.45), rgba(accent, 0)]), { name: 'Glow' }));
      if (s === 'bars') for (let j = 0; j < 6; j++) L.push(R('bar-' + j, m + j * 34 * k, H * 0.18 + (j % 3) * 20 * k, 16 * k, H * 0.64 - (j % 3) * 40 * k, j % 2 ? accent : rgba(ink, 0.18), { name: 'Bar' }));
    });
  }
  const hs = (p.hs || 74) * k;
  const block = th(p.eyebrow, 17 * k) + 14 * k + th(p.headline, hs, 1.02) + (p.sub ? 14 * k + th(p.sub, 22 * k, 1.35) : 0);
  let y = (H - block) / 2;
  const al = p.align || 'right';
  L.push(T('eyebrow', p.eyebrow, tx, y, tw, { s: 17 * k, f: 'Inter', wt: 700, c: accent, al, ls: 0.24 }));
  y += th(p.eyebrow, 17 * k) + 14 * k;
  L.push(T('headline', p.headline, tx, y, tw, { s: hs, f: hf, wt: p.hw || 700, it: p.hit, c: ink, al, lh: 1.02, ls: p.hls == null ? -0.02 : p.hls }));
  y += th(p.headline, hs, 1.02) + 14 * k;
  L.push(T('sub', p.sub, tx, y, tw, { s: 22 * k, f: 'Inter', wt: 500, c: muted, al, lh: 1.35 }));
  return { bg, layers: L };
}

/* Medium rectangle 300 × 250. */
function mrec(W, H, p) {
  const L = [];
  const bg = p.bg || '#111111', ink = p.ink || '#FFFFFF', accent = p.accent || '#F2C14E';
  if (p.photo) {
    L.push(IMG('photo', p.photo, 0, 0, W, p.v === 'top' ? 130 : H, { adjust: p.adjust }));
    if (p.v !== 'top') L.push(SCRIM('shade', 0, H * 0.3, W, H * 0.7, bg, 'down', 0, 0.86));
  }
  const y0 = p.v === 'top' ? 144 : p.photo ? 108 : 34;
  L.push(T('eyebrow', p.eyebrow, 18, p.v === 'top' ? y0 : 18, W - 36, { s: 11, f: 'Inter', wt: 700, c: accent, ls: 0.2 }));
  const hy = p.v === 'top' ? y0 + 20 : p.photo ? y0 : 44;
  L.push(T('headline', p.headline, 18, hy, W - 36, { s: p.hs || 30, f: p.hf || 'Inter Tight', wt: p.hw || 800, it: p.hit, c: ink, lh: 1.02, ls: -0.02 }));
  const bw = Math.max(110, p.cta.length * 8 + 40);
  L.push(BTN('cta', p.cta, 18, H - 18 - 36, bw, 36, { bg: accent, c: p.ctaInk || bg, s: 13, wt: 800, ls: 0.06 }));
  if (p.brand) L.push(T('brand', p.brand, W - 18 - 120, H - 18 - 36 + 18 - 8, 120, { s: 12, f: p.brandFont || 'Inter', wt: 800, c: ink, al: 'right', ls: 0.12 }));
  return { bg, layers: L };
}

/* Leaderboard 728 × 90. */
function leader(W, H, p) {
  const L = [];
  const bg = p.bg || '#0E1B3D', ink = p.ink || '#FFFFFF', accent = p.accent || '#2F6BFF';
  if (p.photo) L.push(IMG('photo', p.photo, 0, 0, 150, H, { adjust: p.adjust }));
  const x = p.photo ? 170 : 22;
  L.push(T('brand', p.brand, x, 14, 200, { s: 11, f: p.brandFont || 'Inter', wt: 800, c: accent, ls: 0.2 }));
  L.push(T('headline', p.headline, x, 32, W - x - 200, { s: p.hs || 26, f: p.hf || 'Inter Tight', wt: p.hw || 800, it: p.hit, c: ink, lh: 1.05, ls: -0.015 }));
  L.push(BTN('cta', p.cta, W - 22 - 150, (H - 42) / 2, 150, 42, { bg: p.ctaBg || accent, c: p.ctaInk || '#FFFFFF', s: 14, wt: 800, ls: 0.06, radius: p.square ? 4 : 21 }));
  return { bg, layers: L };
}

/* Email header 600 × 200: a wordmark, a line and a photo strip. */
function email(W, H, p) {
  const L = [];
  const bg = p.bg || '#F5F0E8', ink = p.ink || '#1D1A16', accent = p.accent || '#9C7A3C';
  if (p.photo) L.push(IMG('photo', p.photo, W * 0.56, 0, W * 0.44, H, { adjust: p.adjust }));
  const tw = p.photo ? W * 0.5 : W - 60;
  const al = p.photo ? 'left' : 'center';
  const x = p.photo ? 32 : 30;
  L.push(T('brand', p.brand, x, 28, tw, { s: 14, f: p.brandFont || 'Cinzel', wt: 600, c: ink, al, ls: 0.36 }));
  L.push(T('headline', p.headline, x, 66, tw, { s: p.hs || 36, f: p.hf || 'Cormorant Garamond', wt: p.hw || 500, it: p.hit !== false, c: ink, al, lh: 1.05 }));
  L.push(T('sub', p.sub, x, H - 28 - 14, tw, { s: 11, f: 'Inter', wt: 600, c: accent, al, ls: 0.24 }));
  return { bg, layers: L };
}

module.exports = { thumb, banner, mrec, leader, email };
