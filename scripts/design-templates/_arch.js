/* Layout families shared by many templates. Each takes the page size and a few choices (copy, palette, fonts, photo)
   and returns { bg, layers }. They branch on the shape of the page: tall, portrait, square, landscape. */
'use strict';
const { T, th, R, RR, E, LINE, VLINE, FRAME, IMG, ICON, SCRIM, BTN, shape, lin, rad, rgba } = require('./lib');

function geo(W, H) {
  const ar = W / H;
  /* Landscape pages read from further away relative to their height: type is set against a 760 px tall page. */
  const k = ar >= 1.25 ? H / 760 : Math.min(W, H) / 1080;
  return { k, m: Math.round(Math.min(W, H) * 0.075), ar, land: ar >= 1.25, tall: ar <= 0.62, portrait: ar < 0.95, square: ar >= 0.95 && ar < 1.25 };
}
const lines = (s) => String(s).split('\n').length;

/* 1. Editorial cover: full-bleed photo, a masthead across the top, cover lines at the bottom. */
function cover(W, H, p) {
  const g = geo(W, H), k = g.k, m = g.m;
  const ink = p.ink || '#FFFFFF', accent = p.accent || ink;
  const L = [];
  if (g.land) {
    const pw = Math.round(W * 0.56);
    L.push(R('panel', 0, 0, W - pw, H, p.panel || '#111111', { name: 'Panel' }));
    L.push(IMG('photo', p.photo, W - pw, 0, pw, H, { name: 'Cover photo', adjust: p.adjust }));
    const x = m, w = W - pw - m * 2;
    const ms = Math.min(w / (p.mastW || 3.6), H * 0.24);
    L.push(T('masthead', p.masthead, x, m * 0.8, w, { s: ms, f: p.mastFont || 'Bodoni Moda', wt: p.mastWt || 700, c: ink, lh: 0.95, ls: p.mastLs == null ? -0.01 : p.mastLs, it: p.mastIt }));
    L.push(T('issue', p.issue, x, m * 0.8 + th(p.masthead, ms, 0.95) + 4 * k, w, { s: 18 * k, f: 'Inter', wt: 600, c: rgba(ink.length === 7 ? ink : '#FFFFFF', 0.8), ls: 0.3 }));
    const hs = (p.hs || 72) * k;
    let y = H - m - th(p.deck, 24 * k, 1.35) - 18 * k - th(p.headline, hs, 1.02);
    L.push(T('kicker', p.kicker, x, y - th(p.kicker, 20 * k) - 12 * k, w, { s: 20 * k, f: 'Inter', wt: 700, c: accent, ls: 0.24 }));
    L.push(T('headline', p.headline, x, y, w, { s: hs, f: p.hf || 'Playfair Display', wt: p.hw || 400, it: p.hit !== false, c: ink, lh: 1.02 }));
    L.push(T('deck', p.deck, x, H - m - th(p.deck, 24 * k, 1.35), w, { s: 24 * k, f: 'Inter', wt: 400, c: rgba('#FFFFFF', 0.82), lh: 1.35 }));
    return { bg: p.panel || '#111111', layers: L };
  }
  L.push(IMG('photo', p.photo, 0, 0, W, H, { name: 'Cover photo', adjust: p.adjust }));
  L.push(SCRIM('shade-top', 0, 0, W, H * 0.34, p.shade || '#000000', 'up', 0, 0.42));
  L.push(SCRIM('shade-bottom', 0, H * 0.5, W, H * 0.5, p.shade || '#000000', 'down', 0, 0.72));
  const ms = (W - m * 1.6) / (p.mastW || String(p.masthead).length * 0.78);
  L.push(T('masthead', p.masthead, m * 0.6, m * 0.55, W - m * 1.2, { s: ms, f: p.mastFont || 'Bodoni Moda', wt: p.mastWt || 700, c: ink, al: 'center', lh: 0.95, ls: p.mastLs == null ? -0.01 : p.mastLs, it: p.mastIt }));
  L.push(T('issue', p.issue, m, m * 0.55 + th(p.masthead, ms, 0.95) - 2 * k, W - 2 * m, { s: 19 * k, f: 'Inter', wt: 600, c: ink, al: 'center', ls: 0.32 }));
  const hs = (p.hs || (g.tall ? 104 : 88)) * k;
  const deckH = th(p.deck, 27 * k, 1.35);
  const yHead = H - m * (g.tall ? 2.2 : 1) - deckH - 22 * k - th(p.headline, hs, 1.02);
  L.push(T('kicker', p.kicker, m, yHead - th(p.kicker, 22 * k) - 14 * k, W - 2 * m, { s: 22 * k, f: 'Inter', wt: 700, c: accent, ls: 0.24 }));
  L.push(T('headline', p.headline, m, yHead, W - 2 * m, { s: hs, f: p.hf || 'Playfair Display', wt: p.hw || 400, it: p.hit !== false, c: ink, lh: 1.02 }));
  L.push(T('deck', p.deck, m, yHead + th(p.headline, hs, 1.02) + 22 * k, W * 0.78, { s: 27 * k, f: 'Inter', wt: 400, c: rgba('#FFFFFF', 0.86), lh: 1.35 }));
  if (p.price) L.push(T('price', p.price, W - m - 260 * k, yHead - th(p.kicker, 22 * k) - 14 * k, 260 * k, { s: 22 * k, f: 'Inter', wt: 600, c: ink, al: 'right', ls: 0.2 }));
  return { bg: '#111111', layers: L };
}

/* 2. Gallery frame: a quiet ivory page, the photo set in like a print, a serif line under it. */
function gallery(W, H, p) {
  const g = geo(W, H), k = g.k, m = g.m;
  const bg = p.bg || '#F4EFE7', ink = p.ink || '#1D1A16', muted = p.muted || '#7D7366';
  const L = [];
  const bf = p.brandFont || 'Cinzel';
  if (g.land) {
    const pw = Math.round(W * (p.photoShare || 0.5));
    L.push(IMG('photo', p.photo, p.photoRight ? W - pw : 0, 0, pw, H, { adjust: p.adjust }));
    const x0 = p.photoRight ? 0 : pw, cw = W - pw, cx = x0 + m, w = cw - 2 * m;
    L.push(T('brand', p.brand, cx, m, w, { s: 24 * k, f: bf, wt: 500, c: ink, al: 'center', ls: 0.42 }));
    const hs = (p.hs || 78) * k;
    const block = th(p.headline, hs, 1.08) + 26 * k + th(p.sub, 18 * k);
    const y = (H - block) / 2;
    L.push(T('headline', p.headline, cx, y, w, { s: hs, f: p.hf || 'Cormorant Garamond', wt: p.hw || 400, it: p.hit !== false, c: ink, al: 'center', lh: 1.08 }));
    L.push(LINE('rule', x0 + cw / 2 - 30 * k, y + th(p.headline, hs, 1.08) + 6 * k, 60 * k, p.accent || muted, Math.max(1, 1.5 * k)));
    L.push(T('sub', p.sub, cx, y + th(p.headline, hs, 1.08) + 26 * k, w, { s: 18 * k, f: 'Inter', wt: 500, c: muted, al: 'center', ls: 0.3 }));
    L.push(T('url', p.url, cx, H - m - th('x', 15 * k), w, { s: 15 * k, f: 'Inter', wt: 500, c: muted, al: 'center', ls: 0.3 }));
    return { bg, layers: L };
  }
  const top = m * 0.95;
  L.push(T('brand', p.brand, m, top, W - 2 * m, { s: 26 * k, f: bf, wt: 500, c: ink, al: 'center', ls: 0.42 }));
  const py = top + th(p.brand, 26 * k) + m * 0.55;
  const ph = Math.round(H * (p.photoH || (g.tall ? 0.56 : g.portrait ? 0.55 : 0.5)));
  L.push(IMG('photo', p.photo, m, py, W - 2 * m, ph, { adjust: p.adjust, radius: p.radius }));
  if (p.frameLine) L.push(FRAME('photo-line', m - 14 * k, py - 14 * k, W - 2 * m + 28 * k, ph + 28 * k, p.accent || muted, Math.max(1, 1.2 * k)));
  const hs = (p.hs || (g.tall ? 92 : 80)) * k;
  const hy = py + ph + m * (g.tall ? 0.9 : 0.62);
  L.push(T('headline', p.headline, m, hy, W - 2 * m, { s: hs, f: p.hf || 'Cormorant Garamond', wt: p.hw || 400, it: p.hit !== false, c: ink, al: 'center', lh: 1.08 }));
  const sy = hy + th(p.headline, hs, 1.08) + 22 * k;
  L.push(LINE('rule', W / 2 - 30 * k, sy - 8 * k, 60 * k, p.accent || muted, Math.max(1, 1.5 * k)));
  L.push(T('sub', p.sub, m, sy + 10 * k, W - 2 * m, { s: 19 * k, f: 'Inter', wt: 500, c: muted, al: 'center', ls: 0.3 }));
  L.push(T('url', p.url, m, H - m * 0.85 - th('x', 15 * k), W - 2 * m, { s: 15 * k, f: 'Inter', wt: 500, c: muted, al: 'center', ls: 0.34 }));
  return { bg, layers: L };
}

/* 3. Lifestyle: full-bleed photo, a soft shade, a confident sans headline and one action. */
function lifestyle(W, H, p) {
  const g = geo(W, H), k = g.k, m = g.m;
  const ink = p.ink || '#FFFFFF';
  const L = [IMG('photo', p.photo, 0, 0, W, H, { adjust: p.adjust })];
  const hs = (p.hs || (g.land ? 76 : g.tall ? 112 : 96)) * k;
  const hf = p.hf || 'Inter Tight', hw = p.hw || 700;
  const bodyS = (g.land ? 24 : 29) * k;
  if (g.land) L.push(SCRIM('shade', 0, 0, W * 0.72, H, p.shade || '#000000', 'left', 0, 0.74));
  else L.push(SCRIM('shade', 0, H * 0.36, W, H * 0.64, p.shade || '#000000', 'down', 0, 0.8));
  L.push(T('brand', p.brand, m, m * 0.9, W * 0.5, { s: 24 * k, f: p.brandFont || 'Inter Tight', wt: 700, c: ink, ls: 0.16 }));
  const w = g.land ? W * 0.52 : W - 2 * m;
  const btnH = 74 * k;
  const ctaBlock = p.cta ? btnH + 34 * k : 0;
  let y = H - m * (g.tall ? 2.4 : 1.05) - ctaBlock - th(p.body, bodyS, 1.4) - 22 * k - th(p.headline, hs, 1.0);
  if (g.land) y = (H - (th(p.eyebrow, 20 * k) + 24 * k + th(p.headline, hs, 1.0) + 22 * k + th(p.body, bodyS, 1.4) + ctaBlock)) / 2 + th(p.eyebrow, 20 * k) + 24 * k;
  L.push(T('eyebrow', p.eyebrow, m, y - th(p.eyebrow, 20 * k) - 24 * k, w, { s: 20 * k, f: 'Inter', wt: 700, c: p.accent || ink, ls: 0.24 }));
  L.push(T('headline', p.headline, m, y, w, { s: hs, f: hf, wt: hw, c: ink, lh: 1.0, ls: p.hls == null ? -0.025 : p.hls, it: p.hit }));
  y += th(p.headline, hs, 1.0) + 22 * k;
  L.push(T('body', p.body, m, y, w * 0.92, { s: bodyS, f: 'Inter', wt: 400, c: rgba('#FFFFFF', 0.86), lh: 1.4 }));
  y += th(p.body, bodyS, 1.4) + 34 * k;
  if (p.cta) L.push(BTN('cta', p.cta, m, y, Math.max(260 * k, p.cta.length * 17 * k + 90 * k), btnH, { bg: p.btnBg || '#FFFFFF', c: p.btnInk || '#111111', s: 22 * k, wt: 700 }));
  return { bg: '#111111', layers: L };
}

/* 4. Swiss: a big number or word, one accent, a hard rule, a photo on the grid, small text in columns. */
function swiss(W, H, p) {
  const g = geo(W, H), k = g.k, m = g.m;
  const bg = p.bg || '#EEECE7', ink = p.ink || '#111111', accent = p.accent || '#E4322B';
  const L = [];
  const f = p.font || 'Inter Tight';
  if (g.land) {
    const bw = W * 0.5 - m * 1.8 - 90 * k;
    const bs = Math.min(H * 0.5 / (lines(p.big) * 0.94), bw / (p.bigW || 1.6));
    L.push(T('big', p.big, m * 0.8, m * 0.5, bw, { s: bs, f, wt: 800, c: ink, lh: 0.9, ls: -0.05 }));
    L.push(R('accent', W * 0.5 - m - 60 * k, m, 60 * k, 60 * k, accent, { name: 'Accent' }));
    L.push(IMG('photo', p.photo, W * 0.5, m, W * 0.5 - m, H - 2 * m, { adjust: p.adjust }));
    const ty = H - m - th(p.body, 21 * k, 1.4) - 16 * k - th(p.title, 44 * k, 1.05);
    L.push(LINE('rule', m, ty - 34 * k, W * 0.5 - 2 * m, ink, 3 * k));
    L.push(T('label', p.label, m, ty - 34 * k - th(p.label, 16 * k) - 12 * k, W * 0.4, { s: 16 * k, f: 'Inter', wt: 600, c: ink, ls: 0.12 }));
    L.push(T('title', p.title, m, ty, W * 0.5 - 2 * m, { s: 44 * k, f, wt: 700, c: ink, lh: 1.05, ls: -0.02 }));
    L.push(T('body', p.body, m, H - m - th(p.body, 21 * k, 1.4), W * 0.5 - 2 * m, { s: 21 * k, f: 'Inter', wt: 400, c: ink, lh: 1.4 }));
    return { bg, layers: L };
  }
  const ry = H * (g.tall ? 0.46 : g.portrait ? 0.5 : 0.52);
  const bs = Math.min((W - m * 1.6) / (p.bigW || 1.75), (ry - m * 0.6 - m * 0.4 - 30 * k) / (lines(p.big) * 0.86 * 1.04 + 0.08));
  L.push(T('big', p.big, m * 0.8, m * 0.6, W - m * 1.6, { s: bs, f, wt: 800, c: ink, lh: 0.86, ls: -0.055 }));
  L.push(LINE('rule', m, ry, W - 2 * m, ink, 3 * k));
  L.push(R('accent', W - m - 64 * k, ry - 64 * k - 22 * k, 64 * k, 64 * k, accent, { name: 'Accent' }));
  L.push(T('label', p.label, m, ry + 22 * k, W * 0.42, { s: 17 * k, f: 'Inter', wt: 600, c: ink, ls: 0.12 }));
  const ts = (g.tall ? 58 : 50) * k;
  L.push(T('title', p.title, m, ry + 22 * k + th(p.label, 17 * k) + 18 * k, W * 0.46 - m, { s: ts, f, wt: 700, c: ink, lh: 1.05, ls: -0.02 }));
  L.push(T('body', p.body, m, ry + 22 * k + th(p.label, 17 * k) + 18 * k + th(p.title, ts, 1.05) + 22 * k, W * 0.44 - m, { s: 21 * k, f: 'Inter', wt: 400, c: ink, lh: 1.42 }));
  L.push(IMG('photo', p.photo, W * 0.5, ry + 22 * k, W * 0.5 - m, H - (ry + 22 * k) - m * (g.tall ? 1.6 : 1), { adjust: p.adjust }));
  if (p.foot) L.push(T('foot', p.foot, m, H - m * (g.tall ? 1.6 : 1) - th(p.foot, 16 * k), W * 0.44 - m, { s: 16 * k, f: 'Inter', wt: 600, c: ink, ls: 0.1 }));
  return { bg, layers: L };
}

/* 5. Retail sale: one huge word, a photo cut into a circle, a badge, dates and an action. */
function sale(W, H, p) {
  const g = geo(W, H), k = g.k, m = g.m;
  const bg = p.bg || '#FF5A1F', ink = p.ink || '#FFFFFF', dark = p.dark || '#111111';
  const L = [];
  const wf = p.wordFont || 'Anton';
  if (g.land) {
    const ws = Math.min(H * 0.62, (W * 0.56) / (p.wordW || 1.9));
    L.push(T('brand', p.brand, m, m * 0.8, W * 0.4, { s: 22 * k, f: 'Inter', wt: 800, c: ink, ls: 0.2 }));
    L.push(T('word', p.word, m * 0.85, H * 0.18, W * 0.6, { s: ws, f: wf, wt: 400, c: ink, lh: 0.92, ls: p.wordLs || 0 }));
    const yd = H * 0.18 + th(p.word, ws, 0.92) + 12 * k;
    L.push(T('offer', p.offer, m, yd, W * 0.55, { s: 40 * k, f: 'Inter', wt: 800, c: dark, ls: 0.02 }));
    L.push(T('dates', p.dates, m, yd + th(p.offer, 40 * k) + 10 * k, W * 0.55, { s: 22 * k, f: 'Inter', wt: 600, c: ink, ls: 0.14 }));
    const cs = H * 0.78;
    L.push(E('ring', W - m - cs - 18 * k, (H - cs) / 2 - 18 * k, cs + 36 * k, cs + 36 * k, null, { stroke: { width: 3 * k, color: ink }, name: 'Ring' }));
    L.push(IMG('photo', p.photo, W - m - cs, (H - cs) / 2, cs, cs, { mask: 'ellipse', adjust: p.adjust }));
    const bsz = H * 0.3;
    const bx = W - m - bsz * 0.75, by = H * 0.04;
    L.push(shape('burst', 'badge', bx, by, bsz, bsz, p.badgeBg || dark, { params: { points: 16 }, name: 'Badge' }));
    L.push(T('badge-text', p.badge, bx, by + bsz * 0.27, bsz, { s: bsz * 0.17, f: wf, wt: 400, c: p.badgeInk || ink, al: 'center', lh: 1.0 }));
    return { bg, layers: L };
  }
  L.push(T('brand', p.brand, m, m * 0.8, W * 0.5, { s: 24 * k, f: 'Inter', wt: 800, c: ink, ls: 0.2 }));
  L.push(T('where', p.where || 'ONLINE & IN STORE', W * 0.45, m * 0.8, W * 0.55 - m, { s: 18 * k, f: 'Inter', wt: 700, c: ink, al: 'right', ls: 0.2 }));
  const ws = Math.min((W - m * 1.2) / (p.wordW || 2.05), H * (g.tall ? 0.24 : 0.3));
  const wy = m * (g.tall ? 2.6 : 1.6);
  const wordH = th(p.word, ws, 0.9);
  const cy = wy + wordH * 0.8;
  const below = 46 * k + 22 * k + 60 * k + m * 0.5 + (p.cta ? 76 * k + m * 0.6 : 0) + m * (g.tall ? 2.2 : 0.9);
  const cs = Math.min(W * 0.72, H - cy - below);
  L.push(IMG('photo', p.photo, (W - cs) / 2, cy, cs, cs, { mask: 'ellipse', adjust: p.adjust, border: { width: 10 * k, color: ink } }));
  L.push(T('word', p.word, m * 0.6, wy, W - m * 1.2, { s: ws, f: wf, wt: 400, c: ink, al: 'center', lh: 0.9, ls: p.wordLs || 0, shadow: p.wordShadow }));
  const bsz = cs * 0.42;
  L.push(shape('burst', 'badge', (W + cs) / 2 - bsz * 0.62, cy - bsz * 0.1, bsz, bsz, p.badgeBg || dark, { params: { points: 16 }, name: 'Badge' }));
  L.push(T('badge-text', p.badge, (W + cs) / 2 - bsz * 0.62, cy - bsz * 0.1 + bsz * 0.27, bsz, { s: bsz * 0.17, f: wf, wt: 400, c: p.badgeInk || ink, al: 'center', lh: 1.0 }));
  const oy = cy + cs + m * 0.5;
  L.push(T('offer', p.offer, m, oy, W - 2 * m, { s: 46 * k, f: 'Inter', wt: 800, c: dark, al: 'center', ls: 0.02 }));
  L.push(T('dates', p.dates, m, oy + th(p.offer, 46 * k) + 8 * k, W - 2 * m, { s: 22 * k, f: 'Inter', wt: 600, c: ink, al: 'center', ls: 0.16 }));
  if (p.cta) {
    const bw = 330 * k, bh = 76 * k;
    L.push(BTN('cta', p.cta, (W - bw) / 2, H - m * (g.tall ? 2.2 : 0.9) - bh, bw, bh, { bg: dark, c: ink, s: 22 * k, wt: 800, ls: 0.16 }));
  }
  return { bg, layers: L };
}

/* 6. Tech: deep night, soft glows, a precise sans, the product in a glass frame. */
function tech(W, H, p) {
  const g = geo(W, H), k = g.k, m = g.m;
  const bg = p.bg || '#06081A', a1 = p.a1 || '#6C5CFF', a2 = p.a2 || '#18C8FF';
  const L = [];
  L.push(E('glow-1', W * (g.land ? 0.45 : -0.25), H * (g.land ? -0.6 : -0.12), W * (g.land ? 0.9 : 1.2), W * (g.land ? 0.9 : 1.2), rad([rgba(a1, 0.62), rgba(a1, 0)]), { name: 'Glow' }));
  L.push(E('glow-2', W * (g.land ? 0.7 : 0.35), H * (g.land ? 0.3 : 0.55), W * (g.land ? 0.6 : 1.0), W * (g.land ? 0.6 : 1.0), rad([rgba(a2, 0.38), rgba(a2, 0)]), { name: 'Glow' }));
  const f = p.font || 'Geist';
  const ink = '#F5F7FF', muted = p.muted || '#A3ABC7';
  if (g.land) {
    const w = W * 0.46;
    const hs = (p.hs || 84) * k;
    const block = 52 * k + 30 * k + th(p.headline, hs, 1.02) + 22 * k + th(p.body, 24 * k, 1.45) + (p.cta ? 34 * k + 70 * k : 0);
    let y = (H - block) / 2;
    L.push(RR('chip', m, y, Math.max(200 * k, p.chip.length * 12.5 * k + 56 * k), 52 * k, 26 * k, rgba('#FFFFFF', 0.06), { stroke: { width: 1.5 * k, color: rgba('#FFFFFF', 0.22) }, name: 'Chip' }));
    L.push(T('chip-text', p.chip, m, y + 52 * k / 2 - 17 * k * 0.6, Math.max(200 * k, p.chip.length * 12.5 * k + 56 * k), { s: 17 * k, f, wt: 500, c: ink, al: 'center', ls: 0.06 }));
    y += 52 * k + 30 * k;
    L.push(T('headline', p.headline, m, y, w, { s: hs, f, wt: 700, c: ink, lh: 1.02, ls: -0.035, fill: p.gradText ? lin(['#FFFFFF', '#C9C2FF'], 90) : undefined }));
    y += th(p.headline, hs, 1.02) + 22 * k;
    L.push(T('body', p.body, m, y, w, { s: 24 * k, f: 'Inter', wt: 400, c: muted, lh: 1.45 }));
    y += th(p.body, 24 * k, 1.45) + 34 * k;
    if (p.cta) L.push(BTN('cta', p.cta, m, y, Math.max(240 * k, p.cta.length * 15 * k + 80 * k), 70 * k, { bg: lin([a1, a2], 0), c: '#FFFFFF', s: 21 * k, wt: 600, ls: 0.02 }));
    const pw = W * 0.4, ph = H - 2 * m;
    L.push(IMG('photo', p.photo, W - m - pw, m, pw, ph, { radius: 28 * k, border: { width: 2 * k, color: rgba('#FFFFFF', 0.16) }, shadow: { color: rgba(a1, 0.45), blur: 80 * k, x: 0, y: 30 * k }, adjust: p.adjust }));
    return { bg, layers: L };
  }
  let y = m * 1.1;
  L.push(T('brand', p.brand, m, y, W * 0.6, { s: 24 * k, f, wt: 600, c: ink, ls: 0.02 }));
  y += th(p.brand, 24 * k) + m * (g.tall ? 1.4 : 0.8);
  const cw = Math.max(220 * k, p.chip.length * 13 * k + 60 * k);
  L.push(RR('chip', m, y, cw, 54 * k, 27 * k, rgba('#FFFFFF', 0.06), { stroke: { width: 1.5 * k, color: rgba('#FFFFFF', 0.22) }, name: 'Chip' }));
  L.push(T('chip-text', p.chip, m, y + 54 * k / 2 - 18 * k * 0.62, cw, { s: 18 * k, f, wt: 500, c: ink, al: 'center', ls: 0.06 }));
  y += 54 * k + 34 * k;
  const hs = (p.hs || (g.tall ? 104 : 88)) * k;
  L.push(T('headline', p.headline, m, y, W - 2 * m, { s: hs, f, wt: 700, c: ink, lh: 1.02, ls: -0.04, fill: p.gradText ? lin(['#FFFFFF', '#C9C2FF'], 90) : undefined }));
  y += th(p.headline, hs, 1.02) + 26 * k;
  L.push(T('body', p.body, m, y, W * 0.8, { s: 28 * k, f: 'Inter', wt: 400, c: muted, lh: 1.45 }));
  y += th(p.body, 28 * k, 1.45) + m * 0.7;
  const bottomPad = p.cta ? m + 80 * k + 30 * k : m;
  const ph = H - y - bottomPad - (g.tall ? m * 0.8 : 0);
  if (ph > 120 * k) L.push(IMG('photo', p.photo, m, y, W - 2 * m, ph, { radius: 30 * k, border: { width: 2 * k, color: rgba('#FFFFFF', 0.16) }, shadow: { color: rgba(a1, 0.4), blur: 90 * k, x: 0, y: 30 * k }, adjust: p.adjust }));
  if (p.cta) {
    L.push(BTN('cta', p.cta, m, H - m * (g.tall ? 1.8 : 1) - 80 * k, Math.max(260 * k, p.cta.length * 16 * k + 90 * k), 80 * k, { bg: lin([a1, a2], 0), c: '#FFFFFF', s: 23 * k, wt: 600, ls: 0.02 }));
    if (p.url) L.push(T('url', p.url, W * 0.5, H - m * (g.tall ? 1.8 : 1) - 80 * k + 40 * k - 12 * k, W * 0.5 - m, { s: 20 * k, f, wt: 500, c: muted, al: 'right' }));
  }
  return { bg, layers: L };
}

/* 7. Organic: warm sand, soft blobs, an arched photo rising from the bottom edge, a gentle serif. */
function organic(W, H, p) {
  const g = geo(W, H), k = g.k, m = g.m;
  const bg = p.bg || '#EFE7DA', ink = p.ink || '#2F3A2C', b1 = p.b1 || '#D9CDB8', b2 = p.b2 || '#B8C3A6';
  const L = [];
  L.push(shape('blob', 'blob-1', -W * 0.18, H * (g.land ? 0.45 : 0.62), W * 0.62, W * 0.62, b2, { name: 'Shape', op: 0.9 }));
  L.push(shape('blob-2', 'blob-2', W * 0.62, -W * 0.16, W * 0.56, W * 0.56, b1, { name: 'Shape' }));
  const hf = p.hf || 'Fraunces';
  if (g.land) {
    const aw = H * 0.72;
    L.push(IMG('photo', p.photo, W - m - aw, H * 0.16, aw, H * 1.2, { radius: aw / 2, adjust: p.adjust }));
    const w = W - aw - 3 * m;
    const hs = (p.hs || 76) * k;
    const block = th(p.eyebrow, 19 * k) + 24 * k + th(p.headline, hs, 1.06) + 24 * k + th(p.body, 24 * k, 1.45);
    let y = (H - block) / 2;
    L.push(T('eyebrow', p.eyebrow, m, y, w, { s: 19 * k, f: 'Inter', wt: 600, c: p.accent || '#8A6F4D', ls: 0.26 }));
    y += th(p.eyebrow, 19 * k) + 24 * k;
    L.push(T('headline', p.headline, m, y, w, { s: hs, f: hf, wt: p.hw || 400, it: p.hit, c: ink, lh: 1.06, ls: -0.015 }));
    y += th(p.headline, hs, 1.06) + 24 * k;
    L.push(T('body', p.body, m, y, w * 0.9, { s: 24 * k, f: 'Inter', wt: 400, c: ink, lh: 1.45, op: 0.85 }));
    return { bg, layers: L };
  }
  const hs = (p.hs || (g.tall ? 96 : 84)) * k;
  let y = m * (g.tall ? 1.6 : 1.05);
  L.push(T('eyebrow', p.eyebrow, m, y, W - 2 * m, { s: 20 * k, f: 'Inter', wt: 600, c: p.accent || '#8A6F4D', al: 'center', ls: 0.28 }));
  y += th(p.eyebrow, 20 * k) + 24 * k;
  L.push(T('headline', p.headline, m, y, W - 2 * m, { s: hs, f: hf, wt: p.hw || 400, it: p.hit, c: ink, al: 'center', lh: 1.06, ls: -0.015 }));
  y += th(p.headline, hs, 1.06) + 22 * k;
  if (p.body) { L.push(T('body', p.body, m * 1.4, y, W - 2.8 * m, { s: 26 * k, f: 'Inter', wt: 400, c: ink, al: 'center', lh: 1.45, op: 0.85 })); y += th(p.body, 26 * k, 1.45); }
  const aw = W * (g.square ? 0.5 : 0.62);
  const ay = y + m * 0.7;
  L.push(IMG('photo', p.photo, (W - aw) / 2, ay, aw, Math.max(aw * 1.1, H - ay + aw / 2), { radius: aw / 2, adjust: p.adjust }));
  if (p.badge) {
    const bs = 170 * k;
    L.push(E('badge', (W + aw) / 2 - bs * 0.55, ay + aw * 0.08, bs, bs, p.badgeBg || ink, { name: 'Badge' }));
    L.push(T('badge-text', p.badge, (W + aw) / 2 - bs * 0.55, ay + aw * 0.08 + bs * 0.3, bs, { s: 22 * k, f: 'Inter', wt: 700, c: bg, al: 'center', lh: 1.15, ls: 0.08 }));
  }
  return { bg, layers: L };
}

/* 8. Split: one half colour with the words, the other half photo. */
function split(W, H, p) {
  const g = geo(W, H), k = g.k, m = g.m;
  const panel = p.panel || '#14213D', ink = p.ink || '#FFFFFF', accent = p.accent || '#F2C14E';
  const L = [];
  const hf = p.hf || 'Manrope';
  const hs = (p.hs || (g.land ? 82 : 78)) * k;
  if (g.land) {
    const pw = Math.round(W * 0.5);
    L.push(R('panel', p.flip ? pw : 0, 0, W - pw, H, panel, { name: 'Panel' }));
    L.push(IMG('photo', p.photo, p.flip ? 0 : W - pw, 0, pw, H, { adjust: p.adjust }));
    const x = (p.flip ? pw : 0) + m, w = W - pw - 2 * m;
    const block = th(p.eyebrow, 18 * k) + 20 * k + th(p.headline, hs, 1.04) + 22 * k + th(p.body, 22 * k, 1.45) + (p.cta ? 30 * k + 66 * k : 0);
    let y = (H - block) / 2;
    L.push(T('eyebrow', p.eyebrow, x, y, w, { s: 18 * k, f: 'Inter', wt: 700, c: accent, ls: 0.24 }));
    y += th(p.eyebrow, 18 * k) + 20 * k;
    L.push(T('headline', p.headline, x, y, w, { s: hs, f: hf, wt: p.hw || 800, it: p.hit, c: ink, lh: 1.04, ls: -0.02 }));
    y += th(p.headline, hs, 1.04) + 22 * k;
    L.push(T('body', p.body, x, y, w, { s: 22 * k, f: 'Inter', wt: 400, c: ink, lh: 1.45, op: 0.82 }));
    y += th(p.body, 22 * k, 1.45) + 30 * k;
    if (p.cta) L.push(BTN('cta', p.cta, x, y, Math.max(230 * k, p.cta.length * 14 * k + 80 * k), 66 * k, { bg: accent, c: panel, s: 20 * k, wt: 800, radius: p.square ? 0 : null }));
    return { bg: panel, layers: L };
  }
  const ph = Math.round(H * (p.photoShare || (g.tall ? 0.5 : 0.52)));
  L.push(IMG('photo', p.photo, 0, 0, W, ph, { adjust: p.adjust }));
  L.push(R('panel', 0, ph, W, H - ph, panel, { name: 'Panel' }));
  let y = ph + m * 0.85;
  L.push(T('eyebrow', p.eyebrow, m, y, W - 2 * m, { s: 20 * k, f: 'Inter', wt: 700, c: accent, ls: 0.24 }));
  y += th(p.eyebrow, 20 * k) + 20 * k;
  L.push(T('headline', p.headline, m, y, W - 2 * m, { s: hs, f: hf, wt: p.hw || 800, it: p.hit, c: ink, lh: 1.04, ls: -0.02 }));
  y += th(p.headline, hs, 1.04) + 22 * k;
  L.push(T('body', p.body, m, y, W * 0.78, { s: 26 * k, f: 'Inter', wt: 400, c: ink, lh: 1.45, op: 0.82 }));
  if (p.cta) {
    const bh = 72 * k;
    L.push(BTN('cta', p.cta, m, H - m * (g.tall ? 1.8 : 0.85) - bh, Math.max(250 * k, p.cta.length * 15 * k + 90 * k), bh, { bg: accent, c: panel, s: 22 * k, wt: 800, radius: p.square ? 0 : null }));
    if (p.url) L.push(T('url', p.url, W * 0.45, H - m * (g.tall ? 1.8 : 0.85) - bh / 2 - 12 * k, W * 0.55 - m, { s: 20 * k, f: 'Inter', wt: 600, c: ink, al: 'right', op: 0.8, ls: 0.04 }));
  }
  if (p.tag) {
    const tw = Math.max(160 * k, p.tag.length * 14 * k + 50 * k);
    L.push(RR('tag-box', W - m - tw, ph - 30 * k, tw, 60 * k, 30 * k, accent, { name: 'Tag' }));
    L.push(T('tag', p.tag, W - m - tw, ph - 30 * k + 30 * k - 11 * k, tw, { s: 18 * k, f: 'Inter', wt: 800, c: panel, al: 'center', ls: 0.14 }));
  }
  return { bg: panel, layers: L };
}

/* 9. Quote: a typographic card with one big mark. */
function quote(W, H, p) {
  const g = geo(W, H), k = g.k, m = g.m;
  const bg = p.bg || '#1F3A2E', ink = p.ink || '#F3EDE2', accent = p.accent || '#C8A96A';
  const L = [];
  if (p.frame !== false) L.push(FRAME('frame', m * 0.5, m * 0.5, W - m, H - m, rgba(ink.length === 7 ? ink : '#FFFFFF', 0.22), Math.max(1, 1.5 * k)));
  const qs = (p.qs || (g.land ? 58 : 66)) * k;
  const qf = p.qf || 'Cormorant Garamond';
  const markS = (g.land ? 260 : 320) * k;
  const block = markS * 0.5 + th(p.quote, qs, 1.22) + 46 * k + th(p.author, 20 * k);
  let y = (H - block) / 2 - (g.tall ? m : 0);
  L.push(T('mark', '“', m * 1.2, y - markS * 0.32, markS, { s: markS, f: p.markFont || 'Playfair Display', wt: 700, c: accent, lh: 1, al: g.land ? 'left' : 'left' }));
  y += markS * 0.5;
  L.push(T('quote', p.quote, m * 1.2, y, W - m * 2.4, { s: qs, f: qf, wt: p.qw || 500, it: p.qit, c: ink, lh: 1.22, al: p.al || 'left' }));
  y += th(p.quote, qs, 1.22) + 34 * k;
  L.push(LINE('rule', m * 1.2, y, 56 * k, accent, Math.max(1, 2 * k)));
  L.push(T('author', p.author, m * 1.2, y + 14 * k, W - m * 2.4, { s: 20 * k, f: 'Inter', wt: 600, c: ink, ls: 0.24, op: 0.9 }));
  L.push(T('brand', p.brand, m * 1.2, H - m * 1.2 - th('x', 16 * k), W - m * 2.4, { s: 16 * k, f: 'Inter', wt: 600, c: ink, al: 'right', ls: 0.3, op: 0.7 }));
  return { bg, layers: L };
}

/* 10. Brutalist: raw grid, heavy rules, mono labels, grey photo, one acid block. */
function brut(W, H, p) {
  const g = geo(W, H), k = g.k, m = Math.round(g.m * 0.6);
  const bg = p.bg || '#E9E9E4', ink = p.ink || '#0A0A0A', acid = p.acid || '#D7FF3A';
  const t = Math.max(2, 5 * k);
  const L = [];
  L.push(FRAME('frame', m, m, W - 2 * m, H - 2 * m, ink, t));
  const mono = p.mono || 'JetBrains Mono';
  const hf = p.hf || 'Archivo Black';
  if (g.land) {
    const cx = W * 0.5;
    L.push(VLINE('v-rule', cx, m, H - 2 * m, ink, t));
    L.push(LINE('h-rule', m, m + 70 * k, cx - m, ink, t));
    L.push(T('label', p.label, m + 22 * k, m + 22 * k, cx - m - 44 * k, { s: 20 * k, f: mono, wt: 700, c: ink, ls: 0.04 }));
    const hs = (p.hs || 96) * k;
    L.push(T('headline', p.headline, m + 22 * k, m + 100 * k, cx - m - 44 * k, { s: hs, f: hf, wt: 400, c: ink, lh: 0.92, ls: -0.02, up: true }));
    L.push(R('acid', m + t, H - m - 120 * k, cx - m - t, 120 * k - t, acid, { name: 'Accent block' }));
    L.push(T('cta', p.cta, m + 22 * k, H - m - 120 * k + 60 * k - 16 * k, cx - m - 44 * k, { s: 26 * k, f: mono, wt: 700, c: ink }));
    L.push(IMG('photo', p.photo, cx + t, m + t, W - cx - m - 2 * t, H - 2 * m - 2 * t, { adjust: Object.assign({ saturation: -100, contrast: 18 }, p.adjust) }));
    return { bg, layers: L };
  }
  const topH = 84 * k;
  L.push(LINE('h-rule-1', m, m + topH, W - 2 * m, ink, t));
  L.push(T('label', p.label, m + 24 * k, m + topH / 2 - 13 * k, W * 0.6, { s: 21 * k, f: mono, wt: 700, c: ink, ls: 0.04 }));
  L.push(T('index', p.index || 'NO. 001', W * 0.5, m + topH / 2 - 13 * k, W * 0.5 - m - 24 * k, { s: 21 * k, f: mono, wt: 700, c: ink, al: 'right' }));
  const hs = (p.hs || (g.tall ? 150 : 128)) * k;
  const hy = m + topH + 24 * k;
  L.push(T('headline', p.headline, m + 24 * k, hy, W - 2 * m - 48 * k, { s: hs, f: hf, wt: 400, c: ink, lh: 0.9, ls: -0.025, up: true }));
  const py = hy + th(p.headline, hs, 0.9) + 20 * k;
  L.push(LINE('h-rule-2', m, py, W - 2 * m, ink, t));
  const bottom = 130 * k;
  L.push(IMG('photo', p.photo, m + t, py + t, W - 2 * m - 2 * t, H - m - bottom - py - 2 * t, { adjust: Object.assign({ saturation: -100, contrast: 18 }, p.adjust) }));
  L.push(LINE('h-rule-3', m, H - m - bottom, W - 2 * m, ink, t));
  L.push(R('acid', W * 0.52, H - m - bottom + t, W * 0.48 - m - t / 2, bottom - t * 1.5, acid, { name: 'Accent block' }));
  L.push(T('cta', p.cta, W * 0.52 + 24 * k, H - m - bottom / 2 - 15 * k, W * 0.48 - m - 48 * k, { s: 28 * k, f: mono, wt: 700, c: ink }));
  L.push(T('meta', p.meta, m + 24 * k, H - m - bottom / 2 - th(p.meta, 19 * k, 1.3) / 2, W * 0.46 - 48 * k, { s: 19 * k, f: mono, wt: 400, c: ink, lh: 1.3 }));
  return { bg, layers: L };
}

/* 11. Retro: cream, a rainbow arch of warm bands, a fat display face. */
function retro(W, H, p) {
  const g = geo(W, H), k = g.k, m = g.m;
  const bg = p.bg || '#F4E4C1', ink = p.ink || '#3B2416';
  const bands = p.bands || ['#E2572B', '#F0A23B', '#F6C863', '#3F7F6E'];
  const L = [];
  const aw = g.land ? H * 1.3 : W * 1.06;
  const ax = g.land ? W - aw * 0.78 : (W - aw) / 2, ay = H - aw * 0.5;
  bands.forEach((c, i) => {
    const s = aw * (1 - i * 0.16);
    L.push(shape('half-circle', 'band-' + (i + 1), ax + (aw - s) / 2, ay + (aw - s) / 2, s, s / 2, c, { name: 'Band' }));
  });
  L.push(shape('half-circle', 'band-core', ax + aw * 0.32, ay + aw * 0.32, aw * 0.36, aw * 0.18, bg, { name: 'Band' }));
  if (p.photo) {
    const ps = aw * 0.34;
    L.push(IMG('photo', p.photo, ax + (aw - ps) / 2, ay + aw * 0.5 - ps * 0.5, ps, ps, { mask: 'ellipse', border: { width: 8 * k, color: bg } }));
  }
  const hf = p.hf || 'Shrikhand';
  const hs = (p.hs || (g.land ? 96 : 118)) * k;
  const w = g.land ? W * 0.52 : W - 2 * m;
  const al = g.land ? 'left' : 'center';
  let y = g.land ? (H - (th(p.headline, hs, 1.0) + th(p.sub, 30 * k, 1.3) + 90 * k)) / 2 : m * 1.1;
  L.push(T('eyebrow', p.eyebrow, m, y, w, { s: 21 * k, f: 'Inter', wt: 800, c: bands[0], al, ls: 0.26 }));
  y += th(p.eyebrow, 21 * k) + 16 * k;
  L.push(T('headline', p.headline, m, y, w, { s: hs, f: hf, wt: 400, c: ink, al, lh: 1.0, shadow: p.shadow === false ? undefined : { color: rgba(bands[1], 1), blur: 0, x: 5 * k, y: 5 * k } }));
  y += th(p.headline, hs, 1.0) + 18 * k;
  L.push(T('sub', p.sub, m, y, w, { s: 30 * k, f: p.sf || 'Fraunces', wt: 600, it: true, c: ink, al, lh: 1.3 }));
  y += th(p.sub, 30 * k, 1.3) + 24 * k;
  if (p.pill) {
    const pw = Math.max(240 * k, p.pill.length * 15 * k + 70 * k);
    L.push(RR('pill', g.land ? m : (W - pw) / 2, y, pw, 60 * k, 30 * k, ink, { name: 'Pill' }));
    L.push(T('pill-text', p.pill, g.land ? m : (W - pw) / 2, y + 30 * k - 12 * k, pw, { s: 20 * k, f: 'Inter', wt: 800, c: bg, al: 'center', ls: 0.14 }));
  }
  return { bg, layers: L };
}

/* 12. Playful: candy colour, a tilted snapshot, stickers and a round friendly face. */
function playful(W, H, p) {
  const g = geo(W, H), k = g.k, m = g.m;
  const bg = p.bg || '#FFE3EC', ink = p.ink || '#2A1840', pop = p.pop || '#FF5C8A', sun = p.sun || '#FFC94D', sky = p.sky || '#7AD3FF';
  const L = [];
  L.push(E('dot-1', -W * 0.12, H * 0.68, W * 0.42, W * 0.42, sky, { name: 'Shape', op: 0.85 }));
  L.push(shape('star', 'star', W * 0.8, H * 0.04, W * 0.16, W * 0.16, sun, { params: { points: 5, innerRatio: 0.5 }, rot: 12, name: 'Star' }));
  const hf = p.hf || 'Fredoka';
  const hs = (p.hs || (g.land ? 88 : 104)) * k;
  if (g.land) {
    const pw = H * 0.72;
    L.push(IMG('photo', p.photo, W - m - pw, (H - pw * 1.1) / 2, pw, pw * 1.1, { rot: 4, border: { width: 16 * k, color: '#FFFFFF' }, shadow: { color: rgba(ink, 0.22), blur: 30 * k, x: 0, y: 16 * k } }));
    const w = W - pw - 3 * m;
    let y = (H - (th(p.headline, hs, 1.0) + 26 * k + th(p.body, 26 * k, 1.4) + 100 * k)) / 2;
    L.push(T('headline', p.headline, m, y, w, { s: hs, f: hf, wt: 700, c: ink, lh: 1.0, shadow: { color: rgba(pop, 1), blur: 0, x: 5 * k, y: 5 * k } }));
    y += th(p.headline, hs, 1.0) + 26 * k;
    L.push(T('body', p.body, m, y, w, { s: 26 * k, f: 'Nunito', wt: 700, c: ink, lh: 1.4 }));
    y += th(p.body, 26 * k, 1.4) + 28 * k;
    L.push(T('note', p.note, m, y, w, { s: 46 * k, f: 'Caveat', wt: 700, c: pop, rot: -3 }));
    return { bg, layers: L };
  }
  let y = m * 1.05;
  L.push(T('headline', p.headline, m, y, W - 2 * m, { s: hs, f: hf, wt: 700, c: ink, al: 'center', lh: 1.0, shadow: { color: rgba(pop, 1), blur: 0, x: 6 * k, y: 6 * k } }));
  y += th(p.headline, hs, 1.0) + 26 * k;
  L.push(T('body', p.body, m * 1.3, y, W - 2.6 * m, { s: 28 * k, f: 'Nunito', wt: 700, c: ink, al: 'center', lh: 1.4 }));
  y += th(p.body, 28 * k, 1.4) + m * 0.7;
  const pw = W * (g.square ? 0.5 : 0.66), phh = Math.min(pw * 1.12, H - y - m * (g.tall ? 2.6 : 1.4));
  L.push(IMG('photo', p.photo, (W - pw) / 2, y, pw, phh, { rot: -3, border: { width: 18 * k, color: '#FFFFFF' }, shadow: { color: rgba(ink, 0.22), blur: 34 * k, x: 0, y: 18 * k } }));
  const bs = 190 * k;
  L.push(shape('burst', 'sticker', (W + pw) / 2 - bs * 0.55, y - bs * 0.3, bs, bs, pop, { params: { points: 12 }, rot: 10, name: 'Sticker' }));
  L.push(T('sticker-text', p.sticker, (W + pw) / 2 - bs * 0.55, y - bs * 0.3 + bs * 0.33, bs, { s: 30 * k, f: hf, wt: 700, c: '#FFFFFF', al: 'center', lh: 1.0, rot: 10 }));
  L.push(T('note', p.note, m, y + phh + 26 * k, W - 2 * m, { s: 52 * k, f: 'Caveat', wt: 700, c: pop, al: 'center', rot: -2 }));
  return { bg, layers: L };
}

/* 13. Corporate: white, navy, a clear headline, a rounded photo and three numbers. */
function corp(W, H, p) {
  const g = geo(W, H), k = g.k, m = g.m;
  const bg = p.bg || '#FFFFFF', ink = p.ink || '#0E1B3D', accent = p.accent || '#2F6BFF', muted = p.muted || '#5B6478';
  const f = p.font || 'Manrope';
  const L = [];
  const logo = (x, y) => [
    RR('logo-a', x, y, 34 * k, 34 * k, 8 * k, accent, { name: 'Logo' }),
    RR('logo-b', x + 14 * k, y + 14 * k, 34 * k, 34 * k, 8 * k, ink, { name: 'Logo', op: 0.9 }),
    T('logo-name', p.brand, x + 64 * k, y + 8 * k, W * 0.4, { s: 26 * k, f, wt: 800, c: ink, ls: -0.01 })
  ];
  if (g.land) {
    L.push(logo(m, m));
    const pw = W * 0.42;
    L.push(IMG('photo', p.photo, W - m - pw, m, pw, H - 2 * m, { radius: 26 * k, adjust: p.adjust }));
    const w = W - pw - 3 * m;
    const hs = (p.hs || 74) * k;
    let y = m + 110 * k;
    L.push(T('eyebrow', p.eyebrow, m, y, w, { s: 18 * k, f: 'Inter', wt: 700, c: accent, ls: 0.2 }));
    y += th(p.eyebrow, 18 * k) + 18 * k;
    L.push(T('headline', p.headline, m, y, w, { s: hs, f, wt: 800, c: ink, lh: 1.06, ls: -0.025 }));
    y += th(p.headline, hs, 1.06) + 20 * k;
    L.push(T('body', p.body, m, y, w * 0.95, { s: 22 * k, f: 'Inter', wt: 400, c: muted, lh: 1.5 }));
    const sy = H - m - 110 * k;
    (p.stats || []).slice(0, 3).forEach((s, i) => {
      const sx = m + i * (w / 3);
      L.push(LINE('stat-rule-' + (i + 1), sx, sy, w / 3 - 24 * k, rgba(ink, 0.16), Math.max(1, 2 * k)));
      L.push(T('stat-' + (i + 1), s[0], sx, sy + 16 * k, w / 3 - 24 * k, { s: 44 * k, f, wt: 800, c: ink, ls: -0.02 }));
      L.push(T('stat-label-' + (i + 1), s[1], sx, sy + 16 * k + th(s[0], 44 * k) + 2 * k, w / 3 - 24 * k, { s: 16 * k, f: 'Inter', wt: 500, c: muted }));
    });
    return { bg, layers: L };
  }
  L.push(logo(m, m));
  const hs = (p.hs || (g.tall ? 84 : 70)) * k;
  let y = m + 34 * k + m * (g.tall ? 1.3 : 0.8);
  L.push(T('eyebrow', p.eyebrow, m, y, W - 2 * m, { s: 20 * k, f: 'Inter', wt: 700, c: accent, ls: 0.2 }));
  y += th(p.eyebrow, 20 * k) + 18 * k;
  L.push(T('headline', p.headline, m, y, W - 2 * m, { s: hs, f, wt: 800, c: ink, lh: 1.06, ls: -0.03 }));
  y += th(p.headline, hs, 1.06) + 22 * k;
  L.push(T('body', p.body, m, y, W * 0.8, { s: 26 * k, f: 'Inter', wt: 400, c: muted, lh: 1.5 }));
  y += th(p.body, 26 * k, 1.5) + m * 0.6;
  const statsH = p.stats ? 150 * k : 0;
  const ph = H - y - m - statsH - (g.tall ? m : 0);
  L.push(IMG('photo', p.photo, m, y, W - 2 * m, ph, { radius: 26 * k, adjust: p.adjust }));
  const sy = H - m - statsH + 30 * k - (g.tall ? m : 0);
  (p.stats || []).slice(0, 3).forEach((s, i) => {
    const cw = (W - 2 * m) / 3;
    const sx = m + i * cw;
    L.push(T('stat-' + (i + 1), s[0], sx, sy, cw - 20 * k, { s: 50 * k, f, wt: 800, c: ink, ls: -0.02 }));
    L.push(T('stat-label-' + (i + 1), s[1], sx, sy + th(s[0], 50 * k) + 2 * k, cw - 20 * k, { s: 18 * k, f: 'Inter', wt: 500, c: muted }));
  });
  return { bg, layers: L };
}

/* 14. Wedding: ivory, a fine double frame, script names and classical capitals. */
function wedding(W, H, p) {
  const g = geo(W, H), k = g.k, m = g.m;
  const bg = p.bg || '#FBF7F0', ink = p.ink || '#3A3329', accent = p.accent || '#A88B5A';
  const L = [];
  L.push(FRAME('frame-out', m * 0.55, m * 0.55, W - m * 1.1, H - m * 1.1, accent, Math.max(1, 2.5 * k)));
  L.push(FRAME('frame-in', m * 0.55 + 14 * k, m * 0.55 + 14 * k, W - m * 1.1 - 28 * k, H - m * 1.1 - 28 * k, accent, Math.max(1, 1 * k)));
  const cap = (id, text, y, s, o) => T(id, text, m * 1.2, y, W - m * 2.4, Object.assign({ s, f: 'Cormorant Garamond', wt: 600, c: ink, al: 'center', ls: 0.3 }, o));
  let y = m * 1.6;
  if (p.photo) {
    const ps = W * 0.3;
    L.push(IMG('photo', p.photo, (W - ps) / 2, y, ps, ps, { mask: 'ellipse', adjust: p.adjust }));
    y += ps + m * 0.55;
  }
  L.push(cap('intro', p.intro, y, 24 * k));
  y += th(p.intro, 24 * k) + 26 * k;
  const ns = (p.ns || (g.land ? 120 : 150)) * k;
  L.push(T('names', p.names, m, y, W - 2 * m, { s: ns, f: p.nf || 'Pinyon Script', wt: 400, c: ink, al: 'center', lh: 1.05 }));
  y += th(p.names, ns, 1.05) + 24 * k;
  L.push(cap('date', p.date, y, 30 * k, { wt: 700, ls: 0.24 }));
  y += th(p.date, 30 * k) + 12 * k;
  L.push(LINE('rule', W / 2 - 50 * k, y + 8 * k, 100 * k, accent, Math.max(1, 1.5 * k)));
  y += 34 * k;
  L.push(T('venue', p.venue, m * 1.2, y, W - m * 2.4, { s: 34 * k, f: 'Cormorant Garamond', wt: 500, it: true, c: ink, al: 'center', lh: 1.3 }));
  y += th(p.venue, 34 * k, 1.3) + 26 * k;
  if (p.rsvp) L.push(cap('rsvp', p.rsvp, H - m * 1.55 - th(p.rsvp, 18 * k, 1.5), 18 * k, { wt: 600, ls: 0.26, lh: 1.5, f: 'Inter', c: accent }));
  return { bg, layers: L };
}

/* 15. Noir: black, champagne capitals, the product lit in the middle. */
function noir(W, H, p) {
  const g = geo(W, H), k = g.k, m = g.m;
  const bg = p.bg || '#0B0B0C', gold = p.gold || '#CDB88A', ink = p.ink || '#F2EEE6';
  const L = [];
  const bf = p.brandFont || 'Bodoni Moda';
  if (g.land) {
    const pw = W * 0.5;
    L.push(IMG('photo', p.photo, W - pw, 0, pw, H, { adjust: p.adjust }));
    L.push(SCRIM('shade', W - pw, 0, pw * 0.5, H, bg, 'left', 0, 1));
    const w = W - pw - 2 * m;
    L.push(T('brand', p.brand, m, m, w, { s: 26 * k, f: bf, wt: 500, c: gold, ls: 0.5 }));
    const hs = (p.hs || 84) * k;
    const block = th(p.headline, hs, 1.02) + 30 * k + th(p.sub, 20 * k, 1.5);
    let y = (H - block) / 2;
    L.push(T('headline', p.headline, m, y, w, { s: hs, f: p.hf || 'Bodoni Moda', wt: 400, it: p.hit !== false, c: ink, lh: 1.02 }));
    y += th(p.headline, hs, 1.02) + 30 * k;
    L.push(T('sub', p.sub, m, y, w, { s: 20 * k, f: 'Inter', wt: 500, c: gold, ls: 0.3, lh: 1.5 }));
    L.push(LINE('rule', m, H - m - 30 * k, 80 * k, gold, Math.max(1, 1.5 * k)));
    L.push(T('cities', p.cities, m + 100 * k, H - m - 30 * k - 9 * k, w - 100 * k, { s: 15 * k, f: 'Inter', wt: 500, c: ink, ls: 0.36, op: 0.7 }));
    return { bg, layers: L };
  }
  L.push(T('brand', p.brand, m, m * 1.05, W - 2 * m, { s: 30 * k, f: bf, wt: 500, c: gold, al: 'center', ls: 0.55 }));
  L.push(LINE('rule-top', W / 2 - 40 * k, m * 1.05 + th(p.brand, 30 * k) + 18 * k, 80 * k, gold, Math.max(1, 1.5 * k)));
  const py = m * 1.05 + th(p.brand, 30 * k) + 60 * k;
  const ph = H * (g.tall ? 0.52 : g.portrait ? 0.5 : 0.44);
  L.push(IMG('photo', p.photo, m * 1.4, py, W - m * 2.8, ph, { adjust: p.adjust }));
  const hs = (p.hs || (g.tall ? 96 : 84)) * k;
  let y = py + ph + m * (g.tall ? 0.9 : 0.6);
  L.push(T('headline', p.headline, m, y, W - 2 * m, { s: hs, f: p.hf || 'Bodoni Moda', wt: 400, it: p.hit !== false, c: ink, al: 'center', lh: 1.02 }));
  y += th(p.headline, hs, 1.02) + 26 * k;
  L.push(T('sub', p.sub, m, y, W - 2 * m, { s: 19 * k, f: 'Inter', wt: 500, c: gold, al: 'center', ls: 0.32, lh: 1.5 }));
  L.push(T('cities', p.cities, m, H - m * (g.tall ? 1.6 : 0.9) - th('x', 15 * k), W - 2 * m, { s: 15 * k, f: 'Inter', wt: 500, c: ink, al: 'center', ls: 0.42, op: 0.65 }));
  return { bg, layers: L };
}

/* 16. Magazine grid: three photos in an asymmetric grid with a title band. */
function mag(W, H, p) {
  const g = geo(W, H), k = g.k, m = Math.round(g.m * 0.7);
  const bg = p.bg || '#F7F4EE', ink = p.ink || '#141414', accent = p.accent || '#B4442F';
  const gap = 14 * k;
  const L = [];
  const hf = p.hf || 'Playfair Display';
  if (g.land) {
    const cw = W * 0.36;
    const gx = m + cw + m;
    const gw = W - gx - m, gh = H - 2 * m;
    L.push(IMG('photo-1', p.photos[0], gx, m, gw * 0.58 - gap / 2, gh, {}));
    L.push(IMG('photo-2', p.photos[1], gx + gw * 0.58 + gap / 2, m, gw * 0.42 - gap / 2, gh * 0.5 - gap / 2, {}));
    L.push(IMG('photo-3', p.photos[2], gx + gw * 0.58 + gap / 2, m + gh * 0.5 + gap / 2, gw * 0.42 - gap / 2, gh * 0.5 - gap / 2, {}));
    L.push(T('kicker', p.kicker, m, m + 6 * k, cw, { s: 18 * k, f: 'Inter', wt: 700, c: accent, ls: 0.26 }));
    const hs = (p.hs || 76) * k;
    L.push(T('title', p.title, m, m + 50 * k, cw, { s: hs, f: hf, wt: 700, c: ink, lh: 1.0, ls: -0.02 }));
    L.push(T('body', p.body, m, H - m - th(p.body, 21 * k, 1.5), cw, { s: 21 * k, f: 'Lora', wt: 400, c: ink, lh: 1.5 }));
    return { bg, layers: L };
  }
  const titleH = (p.hs || (g.tall ? 120 : 96)) * k;
  let y = m;
  L.push(T('kicker', p.kicker, m, y, W - 2 * m, { s: 20 * k, f: 'Inter', wt: 700, c: accent, ls: 0.26 }));
  y += th(p.kicker, 20 * k) + 10 * k;
  L.push(T('title', p.title, m, y, W - 2 * m, { s: titleH, f: hf, wt: 700, c: ink, lh: 0.98, ls: -0.025 }));
  y += th(p.title, titleH, 0.98) + 18 * k;
  L.push(LINE('rule', m, y, W - 2 * m, ink, Math.max(1, 2 * k)));
  y += 24 * k;
  const bodyH = th(p.body, 22 * k, 1.5) + 20 * k;
  const gh = H - y - m - bodyH - (g.tall ? m : 0);
  const gw = W - 2 * m;
  L.push(IMG('photo-1', p.photos[0], m, y, gw * 0.6 - gap / 2, gh, {}));
  L.push(IMG('photo-2', p.photos[1], m + gw * 0.6 + gap / 2, y, gw * 0.4 - gap / 2, gh * 0.55 - gap / 2, {}));
  L.push(IMG('photo-3', p.photos[2], m + gw * 0.6 + gap / 2, y + gh * 0.55 + gap / 2, gw * 0.4 - gap / 2, gh * 0.45 - gap / 2, {}));
  L.push(T('body', p.body, m, y + gh + 20 * k, gw * 0.82, { s: 22 * k, f: 'Lora', wt: 400, c: ink, lh: 1.5 }));
  L.push(T('folio', p.folio || '', W * 0.6, y + gh + 20 * k, W * 0.4 - m, { s: 16 * k, f: 'Inter', wt: 700, c: ink, al: 'right', ls: 0.2 }));
  return { bg, layers: L };
}

module.exports = { geo, cover, gallery, lifestyle, swiss, sale, tech, organic, split, quote, brut, retro, playful, corp, wedding, noir, mag };
