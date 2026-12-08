/* "Made in the editor" designs: a cut-out person breaking out of a colour-panel card, with the editor's own parts floating
   round it as graphics (a Filters card with live photo thumbnails, a Stickers grid, Effects and Stickers buttons, a text
   caption in its selection frame, a timeline strip, colour swatches, layers). Posters, posts, stories, a thumbnail, an
   invitation and sale promos. Every word is text, every photo (the big cut-out and each thumbnail) is a photo slot, and
   the UI parts are plain shapes, so the whole design can be recoloured or rearranged. Names and offers are invented. */
'use strict';
const B = require('./_banner-lib');
const { L, CUT, CHIP, RING, STAR, SPARK, RICH, HANDLES, tw } = B;
const { T, R, RR, E, ICON, shape, lin, rad } = L;

const P = (n) => 'people-photo-' + n;
function addM(t) {
  t.ownPhotos = true;
  t.tags = Array.from(new Set((t.tags || []).concat(['cut-out', 'editor ui', 'stickers', 'filters', 'made with justedit', 'colour panels', 'maker'])));
  return L.add(t);
}
const SH = (blur, a) => ({ color: 'rgba(40,24,90,' + (a || 0.16) + ')', blur, x: 0, y: blur * 0.35 });
function SVG(id, name, markup, x, y, w, h, o) {
  const l = { id, name, type: 'svg', svg: markup, x: B.r(x), y: B.r(y), w: B.r(w), h: B.r(h) };
  if (o && o.rot) l.rotation = o.rot;
  return l;
}
const POINTER = (fill) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4.5 2.5 19.5 11l-6.6 1.9-3.3 6.6z" fill="' + (fill || '#FFC93C') + '" stroke="#2A1B4A" stroke-width="1.3" stroke-linejoin="round"/></svg>';

/* Soft pastel page with grain. */
function PASTEL(colors, seed) {
  return { type: 'gradient', kind: 'linear', colors, angle: 0, spec: RICH('mesh', colors, { seed: seed || 5, soft: 0.95, grain: 0.12 }).gradient };
}
/* The colour-panel card: panels side by side ('v') or stacked ('h'), rounded outside corners, grainy fills. */
function CARD(id, x, y, w, h, rr, colors, dir) {
  const n = colors.length, out = [];
  const fill = (c) => RICH('linear', [c, c], { grain: 0.22, angle: 90, seed: 3 });
  out.push(RR(id, x, y, w, h, rr, fill(colors[n - 1]), { name: 'Card' }));
  for (let i = 0; i < n - 1; i++) {
    if (dir === 'h') {
      const ph = h / n, py = y + i * ph;
      if (i === 0) { out.push(RR(id + '-p0', x, py, w, ph + rr, rr, fill(colors[0]), { name: 'Panel' })); out.push(R(id + '-p0b', x, py + ph, w, rr, fill(colors[1]), { name: 'Panel' })); }
      else out.push(R(id + '-p' + i, x, py, w, ph, fill(colors[i]), { name: 'Panel' }));
    } else {
      const pw = w / n, px = x + i * pw;
      if (i === 0) { out.push(RR(id + '-p0', px, y, pw + rr, h, rr, fill(colors[0]), { name: 'Panel' })); out.push(R(id + '-p0b', px + pw, y, rr, h, fill(colors[1]), { name: 'Panel' })); }
      else out.push(R(id + '-p' + i, px, y, pw, h, fill(colors[i]), { name: 'Panel' }));
    }
  }
  return out;
}
/* The Filters card: four live thumbnails of the same person, one picked. */
function FILTERS(id, x, y, k, pid, crop, o) {
  o = o || {};
  const tw0 = 150 * k, th0 = 160 * k, gap = 14 * k, pad = 22 * k;
  const looks = o.looks || [['Original', null, ['#FF9BC8', '#B79BFF']], ['Golden', { warmth: 40, saturation: 20 }, ['#FFE9A8', '#FFC78A']], ['Mono', { saturation: -100, contrast: 15 }, ['#D9D9D9', '#9C9C9C']], ['Cool', { hue: 30, saturation: 30 }, ['#9EF0D9', '#8FB7FF']]];
  const n = o.n || looks.length, W0 = pad * 2 + n * tw0 + (n - 1) * gap, H0 = pad + 40 * k + th0 + 46 * k;
  const out = [RR(id + '-card', x, y, W0, H0, 26 * k, 'rgba(255,255,255,0.94)', { name: 'Filters card', shadow: SH(40 * k) }),
    T(id + '-title', o.title || 'Filters', x + pad, y + pad - 4 * k, 300 * k, { s: 26 * k, f: 'Inter', wt: 700, c: '#1E1B2E' })];
  looks.slice(0, n).forEach((lk, i) => {
    const tx = x + pad + i * (tw0 + gap), ty = y + pad + 40 * k;
    out.push(RR(id + '-tile-' + i, tx, ty, tw0, th0, 16 * k, lin(lk[2], 0), { name: 'Thumbnail', stroke: i === (o.sel == null ? 1 : o.sel) ? { width: 4 * k, color: '#8E6CFF' } : null }));
    out.push(CUT(id + '-ph-' + i, pid, 0, 0, th0 - 8 * k, { cx: tx + tw0 / 2, bottom: ty + th0 - 4 * k, crop, adjust: lk[1] || undefined, name: 'Photo (thumbnail)' }));
    out.push(T(id + '-l-' + i, lk[0], tx - 10 * k, ty + th0 + 8 * k, tw0 + 20 * k, { s: 21 * k, f: 'Inter', wt: 500, c: '#4A4560', al: 'center' }));
  });
  out._w = W0; out._h = H0;
  return out;
}
/* The Stickers panel: tabs and a 3 × 3 grid of emoji, one picked. */
function STICKERS(id, x, y, k, emoji, o) {
  o = o || {};
  const cell = 104 * k, gap = 14 * k, pad = 22 * k, W0 = pad * 2 + 3 * cell + 2 * gap, H0 = pad + 98 * k + 3 * cell + 2 * gap + pad;
  const out = [RR(id + '-card', x, y, W0, H0, 28 * k, 'rgba(255,255,255,0.95)', { name: 'Stickers panel', shadow: SH(44 * k) }),
    T(id + '-title', o.title || 'Stickers', x + pad, y + pad - 4 * k, 300 * k, { s: 26 * k, f: 'Inter', wt: 700, c: '#1E1B2E' }),
    CHIP(id + '-tab1', o.tab1 || 'Popular', x + pad, y + pad + 42 * k, { s: 20 * k, bg: '#8E6CFF', c: '#FFFFFF', px: 14 * k, py: 6 * k, f: 'Inter Tight', wt: 700 }),
    CHIP(id + '-tab2', o.tab2 || 'Shapes', x + pad + 100 * k, y + pad + 42 * k, { s: 20 * k, bg: '#EEEAF8', c: '#5A5570', px: 14 * k, py: 6 * k, f: 'Inter Tight', wt: 700 })];
  emoji.slice(0, 9).forEach((em, i) => {
    const cx = x + pad + (i % 3) * (cell + gap), cy = y + pad + 98 * k + Math.floor(i / 3) * (cell + gap);
    out.push(RR(id + '-cell-' + i, cx, cy, cell, cell, 20 * k, '#F6F4FB', { name: 'Sticker cell', stroke: i === (o.sel == null ? 5 : o.sel) ? { width: 4 * k, color: '#8E6CFF' } : null }));
    out.push(ICON(id + '-em-' + i, 'emoji:' + em, cx + 18 * k, cy + 18 * k, cell - 36 * k, '#000000'));
  });
  out._w = W0; out._h = H0;
  return out;
}
/* A floating button: gradient pill, icon and label. */
function BUTTON(id, label, icon, x, y, k, colors) {
  const s = 30 * k, h = 76 * k, w = tw('Inter', 700, label, s) + 120 * k;
  return [RR(id + '-pill', x, y, w, h, h / 2, lin(colors, 90), { name: 'Button', shadow: { color: 'rgba(60,30,120,0.28)', blur: 30 * k, x: 0, y: 10 * k }, stroke: { width: 3 * k, color: 'rgba(255,255,255,0.55)' } }),
    ICON(id + '-icon', icon, x + 30 * k, y + 21 * k, 34 * k, '#FFFFFF', { sw: 2.4 }),
    T(id, label, x + 78 * k, y + (h - s * 1.2) / 2, w - 90 * k, { s, f: 'Inter', wt: 700, c: '#FFFFFF', name: 'Button label' })];
}
/* A caption in its selection frame: heavy italic words, slanted. */
function CAPTION(id, text, x, y, w, s, k, o) {
  o = o || {};
  const rot = o.rot == null ? -6 : o.rot, lines = String(text).split('\n').length, h = lines * s * 1.12 + 28 * k;
  return [T(id, text, x, y + 14 * k, w, { s, f: o.f || 'Inter Tight', wt: 900, it: true, c: o.c || '#FFFFFF', al: 'center', lh: 1.08, rot, shadow: o.shadow || { color: 'rgba(30,10,60,0.35)', blur: 18 * k, x: 0, y: 6 * k }, name: 'Caption' }),
    HANDLES(id + '-sel', x - 10 * k, y, w + 20 * k, h, { k, rot, c: o.hc || '#FFFFFF', hc: '#8E6CFF' })];
}
/* A timeline strip of thumbnails with a playhead. */
function STRIP(id, x, y, w, k, pid, crop, colors) {
  const n = colors.length, pad = 10 * k, tw0 = (w - pad * 2 - (n - 1) * 8 * k) / n, th0 = 110 * k, out = [];
  out.push(RR(id + '-bar', x, y, w, th0 + pad * 2, 18 * k, '#FFFFFF', { name: 'Timeline', shadow: SH(30 * k) }));
  colors.forEach((c, i) => {
    const tx = x + pad + i * (tw0 + 8 * k);
    out.push(RR(id + '-t-' + i, tx, y + pad, tw0, th0, 10 * k, lin(c, 0), { name: 'Frame' }));
    out.push(CUT(id + '-ph-' + i, pid, 0, 0, th0 - 4 * k, { cx: tx + tw0 / 2, bottom: y + pad + th0, crop, name: 'Photo (frame)' }));
  });
  const hx = x + w * 0.56;
  out.push(R(id + '-head', hx - 2 * k, y - 20 * k, 4 * k, th0 + pad * 2 + 60 * k, '#1E1B2E', { name: 'Playhead' }), E(id + '-knob', hx - 12 * k, y - 32 * k, 24 * k, 24 * k, '#1E1B2E', { name: 'Playhead' }));
  return out;
}
/* Colour swatches in a white card. */
function SWATCHES(id, x, y, k, colors, sel) {
  const d = 58 * k, gap = 16 * k, pad = 20 * k, W0 = pad * 2 + colors.length * d + (colors.length - 1) * gap;
  const out = [RR(id + '-card', x, y, W0, d + pad * 2 + 44 * k, 24 * k, 'rgba(255,255,255,0.95)', { name: 'Colours card', shadow: SH(36 * k) }),
    T(id + '-title', 'Colour', x + pad, y + pad - 6 * k, 200 * k, { s: 22 * k, f: 'Inter', wt: 700, c: '#1E1B2E' })];
  colors.forEach((c, i) => out.push(E(id + '-c-' + i, x + pad + i * (d + gap), y + pad + 36 * k, d, d, c, { name: 'Swatch', stroke: i === sel ? { width: 5 * k, color: '#1E1B2E' } : { width: 3 * k, color: '#FFFFFF' } })));
  out._w = W0;
  return out;
}
/* A layers list (thumb, name, eye). */
function LAYERS(id, x, y, k, rows) {
  const rh = 64 * k, pad = 18 * k, W0 = 330 * k, out = [RR(id + '-card', x, y, W0, pad * 2 + 40 * k + rows.length * rh, 24 * k, 'rgba(255,255,255,0.95)', { name: 'Layers panel', shadow: SH(36 * k) }),
    T(id + '-title', 'Layers', x + pad, y + pad - 4 * k, 200 * k, { s: 22 * k, f: 'Inter', wt: 700, c: '#1E1B2E' })];
  rows.forEach((r, i) => {
    const ry = y + pad + 40 * k + i * rh;
    if (i === 0) out.push(RR(id + '-on', x + 8 * k, ry, W0 - 16 * k, rh - 6 * k, 14 * k, '#EFEAFF', { name: 'Selected row' }));
    out.push(RR(id + '-sw-' + i, x + pad, ry + 10 * k, 40 * k, 40 * k, 10 * k, r[1], { name: 'Layer thumb' }));
    out.push(ICON(id + '-ic-' + i, r[2], x + pad + 9 * k, ry + 19 * k, 22 * k, '#FFFFFF', { sw: 2.4 }));
    out.push(T(id + '-n-' + i, r[0], x + pad + 56 * k, ry + 16 * k, 190 * k, { s: 21 * k, f: 'Inter', wt: 600, c: '#1E1B2E' }));
    out.push(ICON(id + '-eye-' + i, 'lucide:eye', x + W0 - pad - 28 * k, ry + 17 * k, 26 * k, '#8A84A3', { sw: 2 }));
  });
  return out;
}

/* ================= 1. Instagram post: jump into the weekend ================= */
addM({ id: 'mk-jump-weekend-post', name: 'Jump into the weekend, editor cut-out', size: 'ig-post', style: 'playful', cats: ['personal', 'party'], brand: '',
  tags: ['instagram post', 'weekend', 'jump', 'fun', 'pink', 'purple', 'teal', 'caption'],
  build: (W, H) => { const k = W / 1080, cx = 150 * k, cy = 230 * k, cw = 780 * k, ch = 600 * k;
    return { bg: PASTEL(['#F7DCEB', '#E3E4FB', '#D7F0F4', '#F3E4F7'], 8), layers: [
      CARD('card', cx, cy, cw, ch, 90 * k, ['#F0457E', '#7B4DFF', '#22C3C9'], 'v'),
      CUT('photo', P(71), 0, 0, 760 * k, { cx: 560 * k, bottom: 900 * k }),
      FILTERS('flt', 40 * k, 420 * k, 0.62 * k, P(71), null, { sel: 1 }),
      STICKERS('stk', 735 * k, 120 * k, 0.72 * k, ['red-heart', 'star', 'sparkles', 'rainbow', 'high-voltage', 'smiling-face-with-heart-eyes', 'cloud', 'sunflower', 'musical-note']),
      ICON('emoji', 'emoji:smiling-face-with-heart-eyes', 520 * k, 60 * k, 130 * k, '#000000'),
      CAPTION('caption', 'Jump into\nthe weekend', 250 * k, 630 * k, 560 * k, 66 * k, k),
      BUTTON('fx', 'Effects', 'lucide:wand-sparkles', 110 * k, 820 * k, k, ['#FFB347', '#FF7A3D']),
      BUTTON('st', 'Stickers', 'lucide:smile', 760 * k, 790 * k, k, ['#B79BFF', '#7B4DFF']),
      SVG('pointer', 'Pointer', POINTER(), 900 * k, 470 * k, 70 * k, 70 * k),
      STRIP('strip', 190 * k, 930 * k, 700 * k, 0.8 * k, P(71), null, [['#F0457E', '#7B4DFF'], ['#7B4DFF', '#22C3C9'], ['#22C3C9', '#F0457E'], ['#F0457E', '#7B4DFF'], ['#7B4DFF', '#22C3C9'], ['#22C3C9', '#F0457E']])] }; } });

/* ================= 2. Story: big news ================= */
addM({ id: 'mk-big-news-story', name: 'Big news story, editor cut-out', size: 'story', style: 'playful', cats: ['launch', 'personal'], brand: '',
  tags: ['story', 'announcement', 'big news', 'excited', 'orange', 'yellow', 'blue', 'caption', 'swatches'],
  build: (W, H) => { const k = W / 1080, cx = 110 * k, cy = 560 * k, cw = 860 * k, ch = 980 * k;
    return { bg: PASTEL(['#FFF1DC', '#FDE7F1', '#E2ECFF', '#FFF6D9'], 21), layers: [
      T('kick', 'NEW SEASON · OUT FRIDAY', 0, 150 * k, W, { s: 34 * k, f: 'Inter Tight', wt: 800, c: '#2A1B4A', al: 'center', ls: 0.2 }),
      CARD('card', cx, cy, cw, ch, 100 * k, ['#FF8A3D', '#FFC93C', '#3D7BFF'], 'h'),
      CUT('photo', P(73), 0, 0, 1000 * k, { cx: W / 2, bottom: cy + ch }),
      CAPTION('caption', 'Big news!', 200 * k, 1260 * k, 680 * k, 120 * k, k, { rot: -7 }),
      SWATCHES('sw', 600 * k, 300 * k, 0.9 * k, ['#FF8A3D', '#FFC93C', '#3D7BFF', '#22C3C9', '#F0457E'], 1),
      BUTTON('st', 'Stickers', 'lucide:smile', 90 * k, 420 * k, k, ['#B79BFF', '#7B4DFF']),
      ICON('emoji', 'emoji:party-popper', 820 * k, 520 * k, 160 * k, '#000000'),
      ICON('emoji2', 'emoji:star-struck', 70 * k, 1130 * k, 130 * k, '#000000'),
      SVG('pointer', 'Pointer', POINTER(), 770 * k, 470 * k, 74 * k, 74 * k),
      T('cta', 'Swipe up to see it first', 0, 1640 * k, W, { s: 42 * k, f: 'Inter', wt: 800, c: '#2A1B4A', al: 'center' }),
      BUTTON('fx', 'Effects', 'lucide:wand-sparkles', 380 * k, 1730 * k, k, ['#FFB347', '#FF7A3D'])] }; } });

/* ================= 3. YouTube thumbnail: tried every editor ================= */
addM({ id: 'mk-reaction-thumbnail', name: 'Reaction thumbnail, editor cut-out', size: 'yt-thumb', style: 'bold', cats: ['tech', 'personal'], brand: '',
  tags: ['youtube thumbnail', 'reaction', 'surprised', 'tutorial', 'review', 'red', 'yellow', 'caption'],
  build: (W, H) => { const k = W / 1280;
    return { bg: PASTEL(['#FFE7D6', '#FBE3F0', '#E5E8FF', '#FFF3CF'], 13), layers: [
      CARD('card', 470 * k, 90 * k, 760 * k, 560 * k, 70 * k, ['#FF3D57', '#FFC93C'], 'v'),
      CUT('photo', P(70), 0, 0, 660 * k, { cx: 850 * k, bottom: 650 * k, crop: { x0: 0, x1: 0.76, y0: 0.08, y1: 1 } }),
      T('h1', 'I TRIED', 50 * k, 90 * k, 520 * k, { s: 110 * k, f: 'Anton', c: '#1E1B2E', lh: 1 }),
      RR('cap-bg', 40 * k, 222 * k, 540 * k, 118 * k, 20 * k, '#7B4DFF', { name: 'Caption block', rot: -6 }),
      CAPTION('caption', 'every editor', 40 * k, 220 * k, 520 * k, 92 * k, k, { c: '#FFFFFF', rot: -6, shadow: { color: 'rgba(0,0,0,0)', blur: 0, x: 0, y: 0 } }),
      BUTTON('cut', 'Remove background', 'lucide:scissors', 60 * k, 420 * k, 0.95 * k, ['#22C3C9', '#3D7BFF']),
      FILTERS('flt', 40 * k, 530 * k, 0.48 * k, P(70), { x0: 0, x1: 0.76, y0: 0.08, y1: 0.7 }, { n: 3, sel: 2 }),
      ICON('emoji', 'emoji:exploding-head', 1120 * k, 40 * k, 130 * k, '#000000'),
      SVG('pointer', 'Pointer', POINTER(), 420 * k, 470 * k, 60 * k, 60 * k)] }; } });

/* ================= 4. A4 poster: mega sale ================= */
addM({ id: 'mk-mega-sale-poster', name: 'Mega sale poster, editor cut-out', size: 'a4', style: 'retail', cats: ['sale', 'fashion'], brand: 'Parade',
  tags: ['poster', 'flyer', 'sale', 'shopping', 'discount', 'print', 'pink', 'yellow', 'caption'],
  build: (W, H) => { const k = W / 1080, cx = 120 * k, cy = 420 * k, cw = 840 * k, ch = 900 * k;
    return { bg: PASTEL(['#FFE3EE', '#FFF4CC', '#E5F1FF', '#FCE6FF'], 34), layers: [
      T('brand', 'PARADE · SUMMER EDIT', 0, 66 * k, W, { s: 34 * k, f: 'Inter Tight', wt: 800, c: '#2A1B4A', al: 'center', ls: 0.24 }),
      T('h1', 'MEGA SALE', 0, 150 * k, W, { s: 190 * k, f: 'Anton', c: '#2A1B4A', al: 'center', lh: 1 }),
      CARD('card', cx, cy, cw, ch, 90 * k, ['#FF4F8B', '#FFC93C', '#7B4DFF'], 'v'),
      CUT('photo', P(72), 0, 0, 1000 * k, { cx: W / 2, bottom: cy + ch }),
      shape('burst', 'burst', 760 * k, 330 * k, 260 * k, 260 * k, '#22C3C9', { params: { points: 20, innerRatio: 0.82 }, name: 'Badge', rot: 10 }),
      T('burst-t', 'UP TO\n50%\nOFF', 760 * k, 380 * k, 260 * k, { s: 50 * k, f: 'Anton', c: '#FFFFFF', al: 'center', lh: 0.98, rot: 10 }),
      CAPTION('caption', 'this weekend only', 170 * k, 1080 * k, 740 * k, 76 * k, k),
      STICKERS('stk', 40 * k, 620 * k, 0.6 * k, ['handbag', 'red-heart', 'sparkles', 'money-bag', 'fire', 'smiling-face-with-heart-eyes', 'star', 'hundred-points', 'party-popper'], { tab1: 'Sale', tab2: 'Fun' }),
      BUTTON('fx', 'Effects', 'lucide:wand-sparkles', 760 * k, 960 * k, k, ['#FFB347', '#FF7A3D']),
      ICON('emoji', 'emoji:smiling-face-with-heart-eyes', 830 * k, 640 * k, 120 * k, '#000000'),
      T('when', 'Fri 4 – Sun 6 July · in store and online', 0, 1380 * k, W, { s: 40 * k, f: 'Inter', wt: 700, c: '#2A1B4A', al: 'center' }),
      T('where', 'parade.shop · 14 Market Street', 0, 1440 * k, W, { s: 32 * k, f: 'Inter', wt: 500, c: '#5A5570', al: 'center' })] }; } });

/* ================= 5. Invitation: dance night ================= */
addM({ id: 'mk-dance-night-invite', name: 'Dance night invitation, editor cut-out', size: 'invite', style: 'playful', cats: ['invitations', 'party', 'event'], brand: '',
  tags: ['invitation', 'party', 'dance', 'birthday', 'night', 'purple', 'lime', 'caption'],
  build: (W, H) => { const k = W / 1080, cx = 120 * k, cy = 400 * k, cw = 840 * k, ch = 760 * k;
    return { bg: PASTEL(['#EDE3FF', '#FFE2F1', '#E3FFF0', '#F3EAFF'], 19), layers: [
      T('kick', 'YOU’RE INVITED TO', 0, 90 * k, W, { s: 34 * k, f: 'Inter Tight', wt: 800, c: '#2A1B4A', al: 'center', ls: 0.24 }),
      T('h1', 'Dance Night', 0, 136 * k, W, { s: 150 * k, f: 'Bricolage Grotesque', wt: 800, c: '#2A1B4A', al: 'center', lh: 1 }),
      CARD('card', cx, cy, cw, ch, 90 * k, ['#7B4DFF', '#FF4F8B', '#B6F23C'], 'v'),
      CUT('photo', P(77), 0, 0, 900 * k, { cx: 560 * k, bottom: cy + ch + 30 * k }),
      CAPTION('caption', 'bring your best moves', 160 * k, 1010 * k, 760 * k, 64 * k, k),
      BUTTON('st', 'Stickers', 'lucide:smile', 80 * k, 340 * k, 0.9 * k, ['#B79BFF', '#7B4DFF']),
      ICON('emoji', 'emoji:musical-note', 840 * k, 320 * k, 120 * k, '#000000'), ICON('emoji2', 'emoji:party-popper', 60 * k, 1080 * k, 120 * k, '#000000'),
      LAYERS('layers', 700 * k, 500 * k, 0.8 * k, [['Dancer', '#FF4F8B', 'lucide:user'], ['Caption', '#7B4DFF', 'lucide:type'], ['Panels', '#B6F23C', 'lucide:square']]),
      T('when', 'Saturday 18 October · 9 PM till late', 0, 1262 * k, W, { s: 46 * k, f: 'Inter', wt: 800, c: '#2A1B4A', al: 'center' }),
      T('where', 'The Glasshouse, 7 Mill Lane · RSVP to Zoe by 10 Oct', 0, 1336 * k, W, { s: 32 * k, f: 'Inter', wt: 500, c: '#5A5570', al: 'center' }),
      STAR('s1', 60 * k, 50 * k, 70 * k, '#FFC93C', { points: 4, inner: 0.3 }), STAR('s2', 960 * k, 1400 * k, 60 * k, '#7B4DFF', { points: 4, inner: 0.3 })] }; } });

/* ================= 6. Facebook post: flash sale ================= */
addM({ id: 'mk-flash-sale-post', name: 'Flash sale post, editor cut-out', size: 'fb-post', style: 'retail', cats: ['sale', 'tech'], brand: 'Volt Mobile',
  tags: ['facebook post', 'flash sale', 'phone', 'discount', 'promo', 'blue', 'pink', 'caption'],
  build: (W, H) => { const k = W / 1200;
    return { bg: PASTEL(['#E3ECFF', '#FDE6F2', '#E6FBF5', '#EFE7FF'], 27), layers: [
      CARD('card', 610 * k, 50 * k, 540 * k, 530 * k, 60 * k, ['#3D7BFF', '#FF4F8B'], 'v'),
      CUT('photo', P(74), 0, 0, 560 * k, { cx: 880 * k, bottom: 580 * k, crop: { y0: 0, y1: 0.82 } }),
      T('kick', 'VOLT MOBILE · 48 HOURS', 60 * k, 70 * k, 520 * k, { s: 24 * k, f: 'Inter Tight', wt: 800, c: '#2A1B4A', ls: 0.2 }),
      T('h1', 'Flash\nsale', 56 * k, 106 * k, 520 * k, { s: 128 * k, f: 'Bricolage Grotesque', wt: 800, c: '#2A1B4A', lh: 0.92 }),
      CAPTION('caption', '40% off phones', 60 * k, 360 * k, 460 * k, 54 * k, k, { c: '#3D7BFF', hc: '#3D7BFF', shadow: { color: 'rgba(0,0,0,0)', blur: 0, x: 0, y: 0 } }),
      BUTTON('cta', 'Shop now', 'lucide:shopping-bag', 60 * k, 480 * k, 0.9 * k, ['#FF7AB0', '#FF4F8B']),
      FILTERS('flt', 350 * k, 462 * k, 0.4 * k, P(74), { y0: 0, y1: 0.6 }, { n: 3, sel: 0 }),
      ICON('emoji', 'emoji:high-voltage', 1080 * k, 20 * k, 100 * k, '#000000'),
      SVG('pointer', 'Pointer', POINTER(), 560 * k, 300 * k, 52 * k, 52 * k)] }; } });

/* ================= 7. X post / event: creator summit ================= */
addM({ id: 'mk-creator-summit-event', name: 'Creator summit event, editor cut-out', size: 'x-post', style: 'tech', cats: ['event', 'education'], brand: 'Makers Week',
  tags: ['event', 'conference', 'summit', 'speaker', 'talk', 'x post', 'twitter', 'violet', 'layers'],
  build: (W, H) => { const k = W / 1600;
    return { bg: PASTEL(['#EEE6FF', '#E0F2FF', '#FFE9F3', '#F1EBFF'], 41), layers: [
      CARD('card', 820 * k, 110 * k, 640 * k, 680 * k, 80 * k, ['#22C3C9', '#7B4DFF', '#FF8A3D'], 'v'),
      CUT('photo', P(64), 0, 0, 760 * k, { cx: 1140 * k, bottom: 790 * k, crop: { y0: 0, y1: 0.86 } }),
      T('kick', 'MAKERS WEEK · 12–13 MARCH · LISBON', 90 * k, 120 * k, 700 * k, { s: 28 * k, f: 'Inter Tight', wt: 800, c: '#7B4DFF', ls: 0.16 }),
      T('h1', 'Creator\nSummit 2027', 84 * k, 170 * k, 720 * k, { s: 124 * k, f: 'Bricolage Grotesque', wt: 800, c: '#1E1B2E', lh: 0.95 }),
      T('sub', 'Two days of talks on making, editing\nand growing an audience on your own terms.', 90 * k, 440 * k, 680 * k, { s: 32 * k, f: 'Inter', wt: 500, c: '#4A4560', lh: 1.35 }),
      CAPTION('caption', 'Keynote: Sofia Marin', 90 * k, 590 * k, 560 * k, 50 * k, k, { c: '#1E1B2E', hc: '#7B4DFF', shadow: { color: 'rgba(0,0,0,0)', blur: 0, x: 0, y: 0 } }),
      BUTTON('cta', 'Get tickets', 'lucide:ticket', 90 * k, 730 * k, k, ['#FFB347', '#FF7A3D']),
      LAYERS('layers', 1300 * k, 520 * k, 0.9 * k, [['Speaker', '#7B4DFF', 'lucide:user'], ['Title', '#FF8A3D', 'lucide:type'], ['Panels', '#22C3C9', 'lucide:square']]),
      ICON('emoji', 'emoji:microphone', 1400 * k, 40 * k, 110 * k, '#000000'),
      SVG('pointer', 'Pointer', POINTER(), 1260 * k, 640 * k, 60 * k, 60 * k)] }; } });

/* ================= 8. Portrait post: paint your weekend ================= */
addM({ id: 'mk-art-workshop-post', name: 'Art workshop post, editor cut-out', size: 'ig-portrait', style: 'playful', cats: ['education', 'event'], brand: 'Studio Nine',
  tags: ['instagram', 'workshop', 'art class', 'painting', 'creative', 'colourful', 'swatches', 'caption'],
  build: (W, H) => { const k = W / 1080, cx = 120 * k, cy = 330 * k, cw = 840 * k, ch = 760 * k;
    return { bg: PASTEL(['#FFF0E0', '#FDE3F0', '#E2F6FF', '#FFF8D6'], 52), layers: [
      T('h1', 'Paint your weekend', 0, 100 * k, W, { s: 92 * k, f: 'Bricolage Grotesque', wt: 800, c: '#2A1B4A', al: 'center', lh: 1 }),
      T('kick', 'STUDIO NINE · BEGINNER ART WORKSHOP', 0, 214 * k, W, { s: 28 * k, f: 'Inter Tight', wt: 800, c: '#FF4F8B', al: 'center', ls: 0.16 }),
      CARD('card', cx, cy, cw, ch, 90 * k, ['#FFC93C', '#FF4F8B', '#3D7BFF', '#22C3C9'], 'v'),
      CUT('photo', P(58), 0, 0, 840 * k, { cx: W / 2, bottom: cy + ch, crop: { y0: 0, y1: 0.86 } }),
      SWATCHES('sw', 80 * k, 1000 * k, 0.9 * k, ['#FFC93C', '#FF4F8B', '#3D7BFF', '#22C3C9', '#2A1B4A'], 1),
      CAPTION('caption', 'no experience needed', 400 * k, 930 * k, 560 * k, 50 * k, k, { rot: -5 }),
      ICON('emoji', 'emoji:artist-palette', 860 * k, 270 * k, 130 * k, '#000000'),
      T('when', 'Sat 9 Nov · 10 AM – 1 PM · materials included', 0, 1220 * k, W, { s: 34 * k, f: 'Inter', wt: 700, c: '#2A1B4A', al: 'center' }),
      T('where', 'studionine.art · 22 Canal Yard', 0, 1272 * k, W, { s: 28 * k, f: 'Inter', wt: 500, c: '#5A5570', al: 'center' })] }; } });

/* ================= 9. Pin: 30-day challenge ================= */
addM({ id: 'mk-fitness-challenge-pin', name: '30-day challenge pin, editor cut-out', size: 'pin', style: 'bold', cats: ['fitness', 'wellness'], brand: '',
  tags: ['pinterest', 'pin', 'fitness', 'challenge', 'workout', 'checklist', 'lime', 'caption'],
  build: (W, H) => { const k = W / 1000, cx = 90 * k, cy = 360 * k, cw = 820 * k, ch = 740 * k;
    const checks = ['Day 1 · 10 squats', 'Day 2 · plank 30 s', 'Day 3 · 20 lunges'];
    const out = [RR('list', 520 * k, 1000 * k, 420 * k, 260 * k, 26 * k, 'rgba(255,255,255,0.96)', { name: 'Checklist', shadow: SH(36 * k) })];
    checks.forEach((c, i) => { out.push(RR('box-' + i, 548 * k, 1036 * k + i * 70 * k, 40 * k, 40 * k, 10 * k, i < 2 ? '#22C3C9' : '#EEEAF8', { name: 'Tick box' }));
      if (i < 2) out.push(ICON('tick-' + i, 'lucide:check', 554 * k, 1042 * k + i * 70 * k, 28 * k, '#FFFFFF', { sw: 3.5 }));
      out.push(T('item-' + i, c, 604 * k, 1040 * k + i * 70 * k, 320 * k, { s: 26 * k, f: 'Inter', wt: 600, c: '#1E1B2E' })); });
    return { bg: PASTEL(['#EFFFD6', '#E2F3FF', '#FFF0E0', '#F2FFE8'], 61), layers: [
      T('h1', '30-DAY', 0, 80 * k, W, { s: 150 * k, f: 'Anton', c: '#1E1B2E', al: 'center', lh: 1 }),
      T('h2', 'home workout challenge', 0, 236 * k, W, { s: 52 * k, f: 'Bricolage Grotesque', wt: 800, c: '#1E1B2E', al: 'center' }),
      CARD('card', cx, cy, cw, ch, 80 * k, ['#B6F23C', '#22C3C9', '#7B4DFF'], 'v'),
      CUT('photo', P(68), 0, 0, 770 * k, { cx: W / 2, bottom: cy + ch, crop: { y0: 0, y1: 0.78 } }),
      CAPTION('caption', 'start today', 120 * k, 860 * k, 420 * k, 70 * k, k),
      BUTTON('fx', 'Effects', 'lucide:wand-sparkles', 80 * k, 1150 * k, 0.9 * k, ['#FFB347', '#FF7A3D']),
      ICON('emoji', 'emoji:flexed-biceps', 800 * k, 300 * k, 130 * k, '#000000'),
      T('save', 'Save this pin for later', 0, 1400 * k, W, { s: 32 * k, f: 'Inter', wt: 700, c: '#5A5570', al: 'center' })].concat(out) }; } });

/* ================= 10. LinkedIn / square post: new episode ================= */
addM({ id: 'mk-new-episode-post', name: 'New episode post, editor cut-out', size: 'li-post', style: 'playful', cats: ['personal', 'education'], brand: 'Side Quest',
  tags: ['linkedin post', 'podcast', 'episode', 'audio', 'waveform', 'orange', 'teal', 'caption'],
  build: (W, H) => { const k = W / 1080, cx = 120 * k, cy = 250 * k, cw = 840 * k, ch = 640 * k;
    const wave = [];
    for (let i = 0; i < 26; i++) { const hh = (20 + Math.abs(Math.sin(i * 0.9) * 60) + (i % 3) * 10) * k; wave.push(RR('w-' + i, 330 * k + i * 18 * k, 990 * k - hh / 2, 10 * k, hh, 5 * k, i < 15 ? '#7B4DFF' : '#CFC6F5', { name: 'Wave' })); }
    return { bg: PASTEL(['#FFEEDD', '#E3F7F4', '#F0E8FF', '#FFF5DA'], 73), layers: [
      T('kick', 'SIDE QUEST · THE PODCAST', 0, 56 * k, W, { s: 30 * k, f: 'Inter Tight', wt: 800, c: '#2A1B4A', al: 'center', ls: 0.2 }),
      T('h1', 'Episode 42 is out', 0, 98 * k, W, { s: 76 * k, f: 'Bricolage Grotesque', wt: 800, c: '#2A1B4A', al: 'center' }),
      CARD('card', cx, cy, cw, ch, 90 * k, ['#FF8A3D', '#22C3C9', '#FFC93C'], 'v'),
      CUT('photo', P(66), 0, 0, 676 * k, { cx: W / 2, bottom: cy + ch, crop: { y0: 0, y1: 0.72 } }),
      CAPTION('caption', 'Quitting to build', 220 * k, 730 * k, 640 * k, 70 * k, k),
      RR('player', 200 * k, 930 * k, 680 * k, 120 * k, 60 * k, 'rgba(255,255,255,0.96)', { name: 'Player', shadow: SH(36 * k) }),
      E('play-bg', 220 * k, 945 * k, 90 * k, 90 * k, '#7B4DFF', { name: 'Play button' }), ICON('play', 'lucide:play', 246 * k, 970 * k, 40 * k, '#FFFFFF', { sw: 3 }),
      T('time', '38:12', 810 * k, 975 * k, 60 * k, { s: 22 * k, f: 'Inter', wt: 600, c: '#5A5570', al: 'right' }),
      BUTTON('st', 'Stickers', 'lucide:smile', 760 * k, 210 * k, 0.85 * k, ['#B79BFF', '#7B4DFF']),
      ICON('emoji', 'emoji:headphone', 70 * k, 600 * k, 120 * k, '#000000')].concat(wave) }; } });
