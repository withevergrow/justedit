/* Print: A4, US Letter, A5 flyers, business cards, postcards, invitations, menus, certificates. */
'use strict';
const { add, S, T, th, R, RR, E, LINE, VLINE, FRAME, IMG, ICON, SCRIM, BTN, shape, lin, rad, rgba } = require('./lib');
const A = Object.assign({}, require('./_arch'), require('./_arch2'));
const use = (arch, p) => (W, H) => A[arch](W, H, p);

/* ---------- Dedicated print layouts ---------- */

/* Property flyer: a hero photo, two details, the price, features and the agent. */
function property(W, H, p) {
  const k = W / 1080, m = 70 * k;
  const bg = p.bg || '#FBF9F5', ink = p.ink || '#1F2421', accent = p.accent || '#9C7A3C', band = p.band || '#1F2A24';
  const L = [];
  const gap = 16 * k;
  const by = H - 190 * k;
  let heroH = H * 0.46, sh = H * 0.16;
  /* The words under the photos need their full height above the agent band (a squat page, like US Letter, has less):
     when they would reach the band, the photos get shorter instead. */
  const words = 56 * k + th(p.area, 20 * k) + 12 * k + th(p.title, 74 * k, 1.04) + 24 * k + th(p.body, 23 * k, 1.55) + 34 * k + 70 * k + 48 * k;
  const room = by - words - gap;
  if (heroH + sh > room) { const f = room / (heroH + sh); heroH *= f; sh *= f; }
  L.push(IMG('hero', p.photos[0], 0, 0, W, heroH, { name: 'Main photo' }));
  L.push(R('tag-box', m, m, 330 * k, 64 * k, accent, { name: 'Tag' }));
  L.push(T('tag', p.tag, m, m + 32 * k - 12 * k, 330 * k, { s: 21 * k, f: 'Inter', wt: 800, c: '#FFFFFF', al: 'center', ls: 0.24 }));
  const sy = heroH + gap;
  const sw = (W - gap) / 2;
  L.push(IMG('detail-1', p.photos[1], 0, sy, sw, sh, { name: 'Photo 2' }));
  L.push(IMG('detail-2', p.photos[2], sw + gap, sy, sw, sh, { name: 'Photo 3' }));
  let y = sy + sh + 56 * k;
  L.push(T('eyebrow', p.area, m, y, W - 2 * m, { s: 20 * k, f: 'Inter', wt: 700, c: accent, ls: 0.26 }));
  y += th(p.area, 20 * k) + 12 * k;
  L.push(T('title', p.title, m, y, W * 0.62, { s: 74 * k, f: p.hf || 'Cormorant Garamond', wt: 600, c: ink, lh: 1.04 }));
  L.push(T('price-label', 'GUIDE PRICE', W * 0.62, y + 6 * k, W * 0.38 - m, { s: 16 * k, f: 'Inter', wt: 700, c: accent, al: 'right', ls: 0.24 }));
  L.push(T('price', p.price, W * 0.55, y + 34 * k, W * 0.45 - m, { s: 52 * k, f: p.hf || 'Cormorant Garamond', wt: 700, c: ink, al: 'right' }));
  y += th(p.title, 74 * k, 1.04) + 24 * k;
  L.push(T('body', p.body, m, y, W - 2 * m, { s: 23 * k, f: 'Inter', wt: 400, c: ink, lh: 1.55, op: 0.85 }));
  y += th(p.body, 23 * k, 1.55) + 34 * k;
  const feats = p.features;
  const fw = (W - 2 * m) / feats.length;
  L.push(LINE('feat-rule', m, y, W - 2 * m, rgba(ink, 0.18), Math.max(1, 1.5 * k)));
  feats.forEach((f, i) => {
    const fx = m + i * fw;
    L.push(ICON('feat-icon-' + (i + 1), 'lucide:' + f[0], fx, y + 30 * k, 40 * k, accent, { sw: 1.6 }));
    L.push(T('feat-' + (i + 1), f[1], fx + 54 * k, y + 32 * k, fw - 60 * k, { s: 22 * k, f: 'Inter', wt: 600, c: ink }));
  });
  L.push(R('band', 0, by, W, H - by, band, { name: 'Agent band' }));
  L.push(IMG('agent', p.agentPhoto, m, by + 35 * k, 120 * k, 120 * k, { mask: 'ellipse', name: 'Agent photo' }));
  L.push(T('agent-name', p.agent, m + 150 * k, by + 48 * k, W * 0.4, { s: 30 * k, f: 'Inter', wt: 700, c: '#FFFFFF' }));
  L.push(T('agent-role', p.agentRole, m + 150 * k, by + 92 * k, W * 0.4, { s: 19 * k, f: 'Inter', wt: 500, c: rgba('#FFFFFF', 0.7), ls: 0.08 }));
  L.push(T('contact', p.contact, W * 0.5, by + 48 * k, W * 0.5 - m, { s: 21 * k, f: 'Inter', wt: 600, c: '#FFFFFF', al: 'right', lh: 1.6 }));
  return { bg, layers: L };
}

/* Corporate one-pager: a header band, a lede, two columns, numbers and a footer. */
function onepager(W, H, p) {
  const k = W / 1080, m = 80 * k;
  const ink = p.ink || '#0E1B3D', accent = p.accent || '#2F6BFF', muted = '#56607A';
  const L = [];
  L.push(R('band', 0, 0, W, 420 * k, ink, { name: 'Header band' }));
  L.push(RR('logo-a', m, m, 40 * k, 40 * k, 9 * k, accent, { name: 'Logo' }));
  L.push(RR('logo-b', m + 16 * k, m + 16 * k, 40 * k, 40 * k, 9 * k, '#FFFFFF', { name: 'Logo', op: 0.9 }));
  L.push(T('brand', p.brand, m + 76 * k, m + 10 * k, W * 0.4, { s: 28 * k, f: 'Manrope', wt: 800, c: '#FFFFFF' }));
  L.push(T('doc', p.doc, W * 0.5, m + 14 * k, W * 0.5 - m, { s: 17 * k, f: 'Inter', wt: 700, c: rgba('#FFFFFF', 0.7), al: 'right', ls: 0.22 }));
  L.push(T('headline', p.headline, m, 200 * k, W - 2 * m, { s: 66 * k, f: 'Manrope', wt: 800, c: '#FFFFFF', lh: 1.06, ls: -0.025 }));
  let y = 480 * k;
  L.push(T('lede', p.lede, m, y, W - 2 * m, { s: 30 * k, f: 'Inter', wt: 500, c: ink, lh: 1.45 }));
  y += th(p.lede, 30 * k, 1.45) + 40 * k;
  L.push(IMG('photo', p.photo, m, y, W - 2 * m, H * 0.2, { radius: 18 * k }));
  y += H * 0.2 + 50 * k;
  const cw = (W - 2 * m - 50 * k) / 2;
  p.cols.forEach((c, i) => {
    const x = m + i * (cw + 50 * k);
    L.push(T('col-title-' + (i + 1), c[0], x, y, cw, { s: 30 * k, f: 'Manrope', wt: 800, c: ink }));
    L.push(T('col-body-' + (i + 1), c[1], x, y + 52 * k, cw, { s: 21 * k, f: 'Inter', wt: 400, c: muted, lh: 1.6 }));
  });
  y += 52 * k + Math.max.apply(null, p.cols.map((c) => th(c[1], 21 * k, 1.6))) + 50 * k;
  const sw = (W - 2 * m) / 3;
  L.push(LINE('stats-rule', m, y, W - 2 * m, rgba(ink, 0.15), Math.max(1, 2 * k)));
  p.stats.forEach((s, i) => {
    L.push(T('stat-' + (i + 1), s[0], m + i * sw, y + 30 * k, sw - 20 * k, { s: 64 * k, f: 'Manrope', wt: 800, c: accent, ls: -0.02 }));
    L.push(T('stat-label-' + (i + 1), s[1], m + i * sw, y + 30 * k + th(s[0], 64 * k) + 2 * k, sw - 20 * k, { s: 19 * k, f: 'Inter', wt: 500, c: muted }));
  });
  L.push(LINE('foot-rule', m, H - m - 50 * k, W - 2 * m, rgba(ink, 0.15), Math.max(1, 2 * k)));
  L.push(T('foot', p.foot, m, H - m - 22 * k, W - 2 * m, { s: 17 * k, f: 'Inter', wt: 600, c: muted, ls: 0.1 }));
  return { bg: '#FFFFFF', layers: L };
}

/* Class timetable: a header and rows of day, time and class. */
function schedule(W, H, p) {
  const k = W / 1080, m = 80 * k;
  const bg = p.bg || '#111111', ink = p.ink || '#FFFFFF', accent = p.accent || '#D7FF3A';
  const L = [];
  L.push(IMG('photo', p.photo, 0, 0, W, H * 0.3, { adjust: { saturation: -100, contrast: 15 } }));
  L.push(SCRIM('shade', 0, H * 0.12, W, H * 0.18 + 2, bg, 'down', 0, 1));
  L.push(T('brand', p.brand, m, m, W - 2 * m, { s: 24 * k, f: 'Inter', wt: 800, c: ink, ls: 0.3 }));
  L.push(T('title', p.title, m, H * 0.3 - 40 * k, W - 2 * m, { s: 130 * k, f: 'Anton', wt: 400, c: ink, lh: 0.95, up: true }));
  let y = H * 0.3 - 40 * k + th(p.title, 130 * k, 0.95) + 20 * k;
  L.push(T('sub', p.sub, m, y, W - 2 * m, { s: 24 * k, f: 'Inter', wt: 600, c: accent, ls: 0.16 }));
  y += 80 * k;
  const rowH = (H - y - 200 * k) / p.rows.length;
  p.rows.forEach((row, i) => {
    const ry = y + i * rowH;
    L.push(LINE('row-rule-' + (i + 1), m, ry, W - 2 * m, rgba(ink, 0.22), Math.max(1, 2 * k)));
    L.push(T('row-day-' + (i + 1), row[0], m, ry + rowH / 2 - 15 * k, 200 * k, { s: 24 * k, f: 'JetBrains Mono', wt: 700, c: accent }));
    L.push(T('row-class-' + (i + 1), row[1], m + 220 * k, ry + rowH / 2 - 22 * k, W * 0.5, { s: 38 * k, f: 'Inter Tight', wt: 700, c: ink }));
    L.push(T('row-time-' + (i + 1), row[2], W * 0.62, ry + rowH / 2 - 15 * k, W * 0.38 - m, { s: 24 * k, f: 'JetBrains Mono', wt: 500, c: ink, al: 'right', op: 0.85 }));
  });
  L.push(R('foot-box', 0, H - 160 * k, W, 160 * k, accent, { name: 'Footer' }));
  L.push(T('foot', p.foot, m, H - 80 * k - 16 * k, W - 2 * m, { s: 27 * k, f: 'Inter', wt: 800, c: bg, ls: 0.06 }));
  return { bg, layers: L };
}

/* Business card (front). */
function card(W, H, p) {
  const k = H / 420, m = 52 * k;
  const v = p.v;
  const L = [];
  if (v === 'noir') {
    const gold = '#CDB88A';
    L.push(FRAME('frame', 26 * k, 26 * k, W - 52 * k, H - 52 * k, rgba(gold, 0.55), Math.max(1, 1.5 * k)));
    L.push(T('monogram', p.mono, 0, H * 0.18, W, { s: 150 * k, f: 'Bodoni Moda', wt: 400, it: true, c: gold, al: 'center', lh: 1 }));
    L.push(T('brand', p.brand, 0, H * 0.18 + 170 * k, W, { s: 24 * k, f: 'Cinzel', wt: 500, c: '#F2EEE6', al: 'center', ls: 0.55 }));
    L.push(T('line', p.line, 0, H - 92 * k, W, { s: 15 * k, f: 'Inter', wt: 500, c: rgba('#F2EEE6', 0.7), al: 'center', ls: 0.34 }));
    return { bg: '#0D0D0E', layers: L };
  }
  if (v === 'swiss') {
    L.push(R('bar', 0, 0, 24 * k, H, '#E4322B', { name: 'Accent bar' }));
    L.push(T('name', p.name, m + 20 * k, m, W * 0.7, { s: 46 * k, f: 'Inter Tight', wt: 700, c: '#111111', ls: -0.02 }));
    L.push(T('role', p.role, m + 20 * k, m + 62 * k, W * 0.7, { s: 22 * k, f: 'Inter', wt: 500, c: '#555555' }));
    L.push(T('contact', p.contact, m + 20 * k, H - m - th(p.contact, 20 * k, 1.5), W * 0.6, { s: 20 * k, f: 'Inter', wt: 500, c: '#111111', lh: 1.5 }));
    L.push(T('brand', p.brand, W * 0.5, H - m - th('x', 24 * k), W * 0.5 - m, { s: 24 * k, f: 'Inter Tight', wt: 800, c: '#111111', al: 'right', ls: -0.01 }));
    return { bg: '#F4F2EE', layers: L };
  }
  if (v === 'corp') {
    const navy = '#0E1B3D', accent = '#2F6BFF';
    L.push(R('panel', W * 0.62, 0, W * 0.38, H, navy, { name: 'Panel' }));
    L.push(RR('logo-a', W * 0.62 + (W * 0.38 - 90 * k) / 2, H / 2 - 60 * k, 64 * k, 64 * k, 14 * k, accent, { name: 'Logo' }));
    L.push(RR('logo-b', W * 0.62 + (W * 0.38 - 90 * k) / 2 + 26 * k, H / 2 - 34 * k, 64 * k, 64 * k, 14 * k, '#FFFFFF', { name: 'Logo', op: 0.92 }));
    L.push(T('brand', p.brand, W * 0.62, H / 2 + 60 * k, W * 0.38, { s: 24 * k, f: 'Manrope', wt: 800, c: '#FFFFFF', al: 'center' }));
    L.push(T('name', p.name, m, m, W * 0.55, { s: 40 * k, f: 'Manrope', wt: 800, c: navy, ls: -0.02 }));
    L.push(T('role', p.role, m, m + 56 * k, W * 0.55, { s: 20 * k, f: 'Inter', wt: 600, c: accent, ls: 0.06 }));
    L.push(T('contact', p.contact, m, H - m - th(p.contact, 19 * k, 1.55), W * 0.55, { s: 19 * k, f: 'Inter', wt: 500, c: '#3A4258', lh: 1.55 }));
    return { bg: '#FFFFFF', layers: L };
  }
  if (v === 'organic') {
    L.push(shape('blob', 'blob', W * 0.6, -H * 0.2, W * 0.55, W * 0.55, '#D9CDB8', { name: 'Shape' }));
    L.push(ICON('leaf', 'lucide:leaf', W - m - 70 * k, m * 0.9, 64 * k, '#4E5D3F', { sw: 1.5 }));
    L.push(T('brand', p.brand, m, m, W * 0.6, { s: 44 * k, f: 'Fraunces', wt: 500, it: true, c: '#2F3A2C' }));
    L.push(T('role', p.role, m, m + 64 * k, W * 0.6, { s: 17 * k, f: 'Inter', wt: 600, c: '#8A6F4D', ls: 0.24 }));
    L.push(T('name', p.name, m, H - m - th(p.contact, 18 * k, 1.5) - 52 * k, W * 0.7, { s: 26 * k, f: 'Inter', wt: 700, c: '#2F3A2C' }));
    L.push(T('contact', p.contact, m, H - m - th(p.contact, 18 * k, 1.5), W * 0.7, { s: 18 * k, f: 'Inter', wt: 500, c: '#2F3A2C', lh: 1.5, op: 0.85 }));
    return { bg: '#EFE7DA', layers: L };
  }
  if (v === 'bold') {
    L.push(T('brand', p.brand, m * 0.8, m * 0.6, W - 1.6 * m, { s: 96 * k, f: 'Archivo Black', wt: 400, c: '#111111', lh: 0.95, ls: -0.03 }));
    L.push(LINE('rule', m * 0.8, H - m - 92 * k, W - 1.6 * m, '#111111', 4 * k));
    L.push(T('name', p.name, m * 0.8, H - m - 70 * k, W * 0.5, { s: 24 * k, f: 'Inter', wt: 800, c: '#111111' }));
    L.push(T('contact', p.contact, W * 0.45, H - m - 70 * k, W * 0.55 - m * 0.8, { s: 19 * k, f: 'Inter', wt: 600, c: '#111111', al: 'right', lh: 1.45 }));
    return { bg: p.bg || '#FFB547', layers: L };
  }
  /* photo: an agent card */
  L.push(IMG('photo', p.photo, W * 0.58, 0, W * 0.42, H, { name: 'Portrait' }));
  L.push(T('brand', p.brand, m, m, W * 0.5, { s: 18 * k, f: 'Cinzel', wt: 600, c: '#9C7A3C', ls: 0.36 }));
  L.push(T('name', p.name, m, H * 0.36, W * 0.5, { s: 46 * k, f: 'Cormorant Garamond', wt: 600, c: '#1F2421', lh: 1.05 }));
  L.push(T('role', p.role, m, H * 0.36 + 62 * k, W * 0.5, { s: 18 * k, f: 'Inter', wt: 600, c: '#6B6B66', ls: 0.12 }));
  L.push(T('contact', p.contact, m, H - m - th(p.contact, 18 * k, 1.5), W * 0.5, { s: 18 * k, f: 'Inter', wt: 500, c: '#1F2421', lh: 1.5 }));
  return { bg: '#FBF9F5', layers: L };
}

/* Tall menu: brand, sections, dishes with prices. */
function menu(W, H, p) {
  /* Laid out once to measure, then again with the type and spacing grown to fill the page. */
  const first = menuAt(W, H, p, 1);
  const top = first.start, room = H - 230 * (W / 1275) - top;
  const z = Math.max(1, Math.min(2.3, room / (first.end - top)));
  return menuAt(W, H, p, z).out;
}
function menuAt(W, H, p, z) {
  const k = W / 1275 * z, m = 100 * W / 1275;
  const bg = p.bg || '#F6F1E7', ink = p.ink || '#2A2420', accent = p.accent || '#9A4A2E';
  const hf = p.hf || 'Cormorant Garamond', bf = p.bf || 'Cormorant Garamond';
  const L = [];
  const k0 = W / 1275;
  if (p.frame) L.push(FRAME('frame', 40 * k0, 40 * k0, W - 80 * k0, H - 80 * k0, rgba(accent, 0.6), Math.max(1, 2 * k0)));
  let y = 170 * k0;
  /* backdrop: a full-page photo whose lower part is empty (food along the top edge); the words start below the food. */
  if (p.backdrop) {
    L.unshift(IMG('photo', p.backdrop, 0, 0, W, H, { name: 'Backdrop photo' }));
    if (p.veil) L.splice(1, 0, R('veil', 0, 0, W, H, p.veil, { name: 'Shade' }));
    y = H * (p.backdropTop || 0.3);
  }
  if (p.photo) { L.push(IMG('photo', p.photo, 0, 0, W, 760 * k0)); y = 840 * k0; }
  const start = y;
  L.push(T('brand', p.brand, m, y, W - 2 * m, { s: 96 * k, f: hf, wt: p.bw || 600, it: p.bit, c: ink, al: 'center', lh: 1, ls: p.bls || 0 }));
  y += th(p.brand, 96 * k, 1) + 10 * k;
  L.push(T('tagline', p.tagline, m, y, W - 2 * m, { s: 22 * k, f: 'Inter', wt: 600, c: accent, al: 'center', ls: 0.32 }));
  y += th(p.tagline, 22 * k) + 70 * k;
  p.sections.forEach((sec, si) => {
    L.push(T('section-' + (si + 1), sec[0], m, y, W - 2 * m, { s: 30 * k, f: 'Inter', wt: 700, c: accent, al: 'center', ls: 0.34 }));
    y += th(sec[0], 30 * k) + 8 * k;
    L.push(LINE('section-rule-' + (si + 1), W / 2 - 40 * k, y, 80 * k, accent, Math.max(1, 2 * k)));
    y += 40 * k;
    sec[1].forEach((it, ii) => {
      const id = (si + 1) + '-' + (ii + 1);
      L.push(T('dish-' + id, it[0], m, y, W - 2 * m - 140 * k, { s: 40 * k, f: bf, wt: 600, c: ink }));
      L.push(T('price-' + id, it[2], W - m - 140 * k, y + 4 * k, 140 * k, { s: 34 * k, f: bf, wt: 600, c: ink, al: 'right' }));
      y += th(it[0], 40 * k) + 2 * k;
      L.push(T('desc-' + id, it[1], m, y, W - 2 * m - 140 * k, { s: 22 * k, f: 'Inter', wt: 400, c: ink, op: 0.72, lh: 1.4 }));
      y += th(it[1], 22 * k, 1.4) + 34 * k;
    });
    y += 40 * k;
  });
  const end = y - 40 * k - 34 * k;
  L.push(T('foot', p.foot, m, H - 140 * k0, W - 2 * m, { s: 18 * k0, f: 'Inter', wt: 600, c: ink, al: 'center', ls: 0.24, op: 0.7 }));
  return { start, end, out: { bg, layers: L } };
}

/* Certificate, A4 landscape. */
function certificate(W, H, p) {
  const k = H / 2480, m = 150 * k;
  const v = p.v || 'classic';
  const L = [];
  if (v === 'modern') {
    const navy = '#0E1B3D', accent = '#2F6BFF';
    L.push(R('band', 0, 0, 640 * k, H, navy, { name: 'Band' }));
    L.push(R('band-accent', 640 * k, 0, 24 * k, H, accent, { name: 'Accent' }));
    L.push(T('brand-v', p.brand, 120 * k, 240 * k, 420 * k, { s: 60 * k, f: 'Manrope', wt: 800, c: '#FFFFFF', lh: 1.1 }));
    L.push(T('year', p.year, 120 * k, H - 400 * k, 420 * k, { s: 200 * k, f: 'Manrope', wt: 800, c: rgba('#FFFFFF', 0.12), lh: 1 }));
    const x = 820 * k, w = W - x - m;
    L.push(T('title', 'CERTIFICATE OF COMPLETION', x, 330 * k, w, { s: 60 * k, f: 'Inter', wt: 700, c: accent, ls: 0.26 }));
    L.push(T('pre', 'This is to certify that', x, 520 * k, w, { s: 72 * k, f: 'Inter', wt: 400, c: '#56607A' }));
    L.push(T('name', p.name, x, 660 * k, w, { s: 250 * k, f: 'Manrope', wt: 800, c: navy, ls: -0.03 }));
    L.push(LINE('rule', x, 980 * k, w, rgba(navy, 0.2), 6 * k));
    L.push(T('for', p.for, x, 1060 * k, w * 0.9, { s: 72 * k, f: 'Inter', wt: 400, c: '#3A4258', lh: 1.45 }));
    const sy = H - 520 * k;
    [['sig-1', p.sig1], ['sig-2', p.sig2]].forEach(([id, s], i) => {
      const sx = x + i * (w / 2);
      L.push(T(id, s[0], sx, sy, w / 2 - 80 * k, { s: 130 * k, f: 'Mrs Saint Delafield', wt: 400, c: navy }));
      L.push(LINE(id + '-line', sx, sy + 190 * k, w / 2 - 120 * k, navy, 4 * k));
      L.push(T(id + '-name', s[1], sx, sy + 220 * k, w / 2 - 80 * k, { s: 50 * k, f: 'Inter', wt: 600, c: '#3A4258' }));
    });
    return { bg: '#FFFFFF', layers: L };
  }
  const dark = v === 'award';
  const bg = dark ? '#101418' : '#FBF8F1', ink = dark ? '#F3EEE3' : '#1E2B26', gold = dark ? '#D1B57A' : '#A8873F', soft = dark ? rgba('#F3EEE3', 0.75) : '#4A4A44';
  L.push(FRAME('frame-1', 90 * k, 90 * k, W - 180 * k, H - 180 * k, gold, 14 * k));
  L.push(FRAME('frame-2', 140 * k, 140 * k, W - 280 * k, H - 280 * k, gold, 4 * k));
  [[160, 160], [W / k - 260, 160], [160, H / k - 260], [W / k - 260, H / k - 260]].forEach(([x, y], i) => L.push(shape('diamond', 'corner-' + (i + 1), x * k, y * k, 100 * k, 100 * k, gold, { name: 'Ornament' })));
  L.push(T('title', p.title || 'CERTIFICATE OF EXCELLENCE', m * 2, 420 * k, W - 4 * m, { s: 96 * k, f: 'Cinzel', wt: 600, c: ink, al: 'center', ls: 0.2 }));
  L.push(T('pre', 'proudly presented to', m * 2, 640 * k, W - 4 * m, { s: 86 * k, f: 'Cormorant Garamond', wt: 500, it: true, c: soft, al: 'center' }));
  L.push(T('name', p.name, m * 2, 790 * k, W - 4 * m, { s: 300 * k, f: 'Pinyon Script', wt: 400, c: ink, al: 'center', lh: 1.1 }));
  L.push(LINE('rule', W / 2 - 900 * k, 1180 * k, 1800 * k, gold, 5 * k));
  L.push(T('for', p.for, m * 2.5, 1260 * k, W - 5 * m, { s: 76 * k, f: 'Cormorant Garamond', wt: 500, c: soft, al: 'center', lh: 1.35 }));
  const sy = H - 640 * k;
  L.push(E('seal', W / 2 - 190 * k, sy - 60 * k, 380 * k, 380 * k, gold, { name: 'Seal' }));
  L.push(E('seal-ring', W / 2 - 160 * k, sy - 30 * k, 320 * k, 320 * k, null, { stroke: { width: 6 * k, color: bg }, name: 'Seal ring' }));
  L.push(T('seal-text', p.year, W / 2 - 190 * k, sy + 70 * k, 380 * k, { s: 90 * k, f: 'Cinzel', wt: 700, c: bg, al: 'center' }));
  [['sig-1', p.sig1, 420], ['sig-2', p.sig2, W / k - 420 - 900]].forEach(([id, s, x]) => {
    L.push(T(id, s[0], x * k, sy, 900 * k, { s: 130 * k, f: 'Mrs Saint Delafield', wt: 400, c: ink, al: 'center' }));
    L.push(LINE(id + '-line', x * k + 100 * k, sy + 180 * k, 700 * k, ink, 4 * k));
    L.push(T(id + '-name', s[1], x * k, sy + 210 * k, 900 * k, { s: 48 * k, f: 'Inter', wt: 600, c: soft, al: 'center', ls: 0.14 }));
  });
  return { bg, layers: L };
}

/* ---------- A4 ---------- */
add({ id: 'a4-blue-room', name: 'Jazz night poster', size: 'a4', style: 'swiss', cats: ['event'], tags: ['music', 'poster', 'grid'], brand: 'Blue Room',
  build: use('swiss', { photo: 'events-celebration#1', big: 'Jazz\nNights', bigW: 2.7, accent: '#1E4BFF', label: 'BLUE ROOM SESSIONS — VOL. 3', title: 'Every Thursday\nin October', body: 'Live quartets from 8pm. Small plates,\nnatural wine and the best seats\nin the house.', foot: 'BLUEROOM.CLUB · 18 CANAL STREET' }) });
add({ id: 'a4-property-flyer', name: 'Property flyer', size: 'a4', style: 'serif', cats: ['real-estate', 'luxury'], tags: ['listing', 'brochure', 'portrait'], brand: 'Linden & Vale',
  build: (W, H) => property(W, H, { photos: ['real-estate#2', 'interiors#8', 'real-estate#8'], tag: 'FOR SALE', area: 'HAMPSTEAD · LONDON NW3', title: 'The Orchard House', price: '£3,250,000', body: 'A light-filled Georgian family home with a walled garden, a\nrestored orangery and five generous bedrooms.', features: [['bed-double', '5 bedrooms'], ['bath', '4 bathrooms'], ['ruler', '410 m²'], ['trees', 'Walled garden']], agentPhoto: 'portrait-business#10', agent: 'Clara Whitmore', agentRole: 'SENIOR PARTNER', contact: '+44 20 7946 0102\nlindenvale.co.uk' }) });
add({ id: 'a4-onepager', name: 'Company one-pager', size: 'a4', style: 'corporate', cats: ['corporate', 'finance', 'tech'], tags: ['fact sheet', 'report'], brand: 'Northwind',
  build: (W, H) => onepager(W, H, { brand: 'Northwind', doc: 'COMPANY OVERVIEW · 2027', headline: 'Payments infrastructure\nfor growing businesses.', lede: 'Northwind helps 4,200 companies in 31 markets get paid faster,\nwith fewer failed payments and clearer cash flow.', photo: 'business-office#5', cols: [['What we do', 'Card, bank and local payments through one\nintegration, with reconciliation built in and\nreporting your finance team will enjoy.'], ['Why it matters', 'Fewer failed payments, faster settlement and\none clear view of cash across every market\nyou sell in.']], stats: [['$18B', 'Processed in 2027'], ['99.99%', 'Platform uptime'], ['31', 'Markets live']], foot: 'NORTHWIND PAYMENTS LTD · NORTHWIND.COM · HELLO@NORTHWIND.COM' }) });
add({ id: 'a4-store-sale', name: 'Store window sale', size: 'a4', style: 'retail', cats: ['sale'], tags: ['poster', 'red', 'dress', 'model'], brand: 'Maison Rue',
  build: use('sale', { photo: 'fashion#6', bg: '#D7263D', ink: '#FFFFFF', dark: '#1A0A0D', badgeBg: '#FFFFFF', badgeInk: '#D7263D', brand: 'MAISON RUE', word: 'SALE', offer: 'UP TO 50% OFF', dates: 'STARTS FRIDAY 27 DECEMBER', badge: 'FINAL\nREDUCTIONS', where: 'IN STORE NOW' }) });
add({ id: 'a4-summer-fair', name: 'Summer fair poster', size: 'a4', style: 'retro', cats: ['event', 'food'], tags: ['70s', 'community'], brand: 'Millbrook',
  build: use('retro', { photo: 'events-celebration#2', eyebrow: 'MILLBROOK VILLAGE', headline: 'Summer\nFair', sub: 'music, food & games for all ages', pill: 'SATURDAY 19 JULY · 11–6', hs: 150 }) });
add({ id: 'a4-charity-gala', name: 'Charity gala', size: 'a4', style: 'luxury', cats: ['event', 'luxury'], tags: ['gala', 'black tie'], brand: 'The Aurora Foundation',
  build: use('noir', { photo: 'events-celebration#3', brand: 'THE AURORA FOUNDATION', headline: 'A Winter Gala', sub: 'BLACK TIE · SATURDAY 6 DECEMBER · 7PM\nTHE GRAND BALLROOM, ST. JAMES’S', cities: 'IN SUPPORT OF CHILDREN’S LITERACY', hs: 120 }) });
add({ id: 'a4-farmers-market', name: 'Farmers market', size: 'a4', style: 'organic', cats: ['food', 'event'], tags: ['market', 'local', 'fruit'], brand: 'Greenway',
  build: use('organic', { photo: 'food#14', eyebrow: 'GREENWAY FARMERS MARKET', headline: 'Fresh from\nthe field', body: 'Every Sunday, 8am – 1pm\nTown Square · 40 local growers', badge: 'EVERY\nSUNDAY', hs: 110 }) });
add({ id: 'a4-exhibition', name: 'Exhibition poster', size: 'a4', style: 'brutalist', cats: ['event', 'education'], tags: ['art', 'gallery'], brand: 'Kunsthaus Ost',
  build: use('brut', { photo: 'architecture#5', label: 'KUNSTHAUS OST', index: '04.03—30.06', headline: 'CONCRETE\nPOETRY', meta: 'ARCHITECTURE & TYPE\n1955—1975', cta: 'KUNSTHAUS-OST.DE', hs: 200 }) });
add({ id: 'a4-tech-summit', name: 'Tech summit poster', size: 'a4', style: 'tech', cats: ['event', 'tech'], tags: ['conference', 'gradient'], brand: 'Signal',
  build: use('tech', { photo: 'product-tech#25', brand: 'signal/27', chip: 'AMSTERDAM · 4–5 NOVEMBER', headline: 'The future\nis built\nin public.', body: 'Two days of talks on open source,\nAI and the craft of software.', cta: 'Get your ticket', url: 'signal27.dev', a1: '#00C2A8', a2: '#7B61FF' }) });

/* ---------- US Letter ---------- */
add({ id: 'lt-open-house', name: 'Open house flyer', size: 'letter', style: 'minimal', cats: ['real-estate'], tags: ['listing', 'open house', 'portrait', 'woman'], brand: 'Harbor Realty',
  build: (W, H) => property(W, H, { photos: ['real-estate#21', 'real-estate#3', 'real-estate#9'], tag: 'OPEN HOUSE', area: 'SUNDAY 2–4PM · CAPE ELIZABETH', title: '14 Shore Road', price: '$1,185,000', body: 'A bright coastal home with ocean views, an open kitchen\nand a deck made for long summer evenings.', features: [['bed-double', '4 beds'], ['bath', '3 baths'], ['ruler', '2,900 sq ft'], ['waves', 'Ocean views']], agentPhoto: 'portrait-business#7', agent: 'Hana Park', agentRole: 'LISTING AGENT', contact: '(207) 555-0148\nharborrealty.com', bg: '#FFFFFF', ink: '#14213D', accent: '#2E86AB', band: '#14213D', hf: 'Playfair Display' }) });
add({ id: 'lt-class-schedule', name: 'Class schedule', size: 'letter', style: 'bold', cats: ['fitness'], tags: ['timetable', 'gym'], brand: 'Ironhouse',
  build: (W, H) => schedule(W, H, { photo: 'wellness-fitness#3', brand: 'IRONHOUSE', title: 'Class\nSchedule', sub: 'AUTUMN 2027 · ALL LEVELS', rows: [['MON', 'Strength Foundations', '06:30 · 18:00'], ['TUE', 'HIIT Express', '07:00 · 12:15'], ['WED', 'Mobility & Core', '06:30 · 19:00'], ['THU', 'Power Hour', '07:00 · 18:30'], ['FRI', 'Barbell Club', '06:30 · 17:30'], ['SAT', 'Community WOD', '09:00']], foot: 'BOOK IN THE APP · FIRST CLASS FREE' }) });
add({ id: 'lt-bake-sale', name: 'Bake sale', size: 'letter', style: 'playful', cats: ['food', 'event', 'education'], tags: ['school', 'fundraiser'], brand: '',
  build: use('playful', { photo: 'food#9', headline: 'Bake Sale!', body: 'Cookies, cupcakes & lemonade to\nsupport the Year 5 library fund.', sticker: 'ALL\n£1', note: 'Friday 3:15pm · school gate', bg: '#E7F6FF', pop: '#FF7A59', sun: '#FFD166', sky: '#B8E6C9', hs: 150 }) });
add({ id: 'lt-newsletter', name: 'Newsletter cover', size: 'letter', style: 'editorial', cats: ['education', 'corporate'], tags: ['newsletter', 'school', 'kids'], brand: 'Riverside',
  build: use('mag', { photos: ['education#0', 'education#1', 'kids-family#3'], kicker: 'RIVERSIDE ACADEMY · AUTUMN TERM', title: 'The Riverside\nReview', body: 'Science week, a new library wing and our\nfirst robotics trophy. Plus dates for spring.', folio: 'ISSUE 12', accent: '#2E6F95' }) });

/* ---------- A5 flyer ---------- */
add({ id: 'a5-yoga-retreat', name: 'Retreat flyer', size: 'a5', style: 'organic', cats: ['wellness', 'travel'], tags: ['yoga', 'retreat'], brand: 'Solace',
  build: use('organic', { photo: 'wellness-fitness#4', eyebrow: 'SOLACE RETREATS · MALLORCA', headline: 'Five days\nof stillness', body: 'Yoga, slow food and sea air.\n14–19 May · 12 places', bg: '#F1E9DD', b2: '#C9B79C', b1: '#E2D6C2', hit: true, badge: 'FROM\n€890' }) });
add({ id: 'a5-supper-club', name: 'Supper club', size: 'a5', style: 'bold', cats: ['food', 'event'], tags: ['restaurant', 'dinner'], brand: 'Fig & Fennel',
  build: use('split', { photo: 'food#5', panel: '#1E3B2F', accent: '#E9C46A', eyebrow: 'FIG & FENNEL SUPPER CLUB', headline: 'A long table\nfor twenty', body: 'Six courses of the season, paired\nwines and new friends. Every last\nFriday of the month.', hf: 'Fraunces', hw: 600, cta: 'Book · £65', url: 'figandfennel.co' }) });
add({ id: 'a5-workshop', name: 'Workshop flyer', size: 'a5', style: 'swiss', cats: ['education', 'event'], tags: ['course', 'design'], brand: 'Type Lab',
  build: use('swiss', { photo: 'education#2', big: 'Aa', bigW: 1.3, accent: '#FF5A1F', label: 'TYPE LAB — WORKSHOP 03', title: 'Lettering\nfor beginners', body: 'Two Saturday mornings. Pencils,\npaper and good coffee provided.', foot: '8 & 15 MARCH · £120' }) });
add({ id: 'a5-winter-market', name: 'Winter market', size: 'a5', style: 'retro', cats: ['holiday', 'event', 'food'], tags: ['christmas', 'market'], brand: 'Old Quay',
  build: use('retro', { bands: ['#B23A48', '#2F5D50', '#E9C46A', '#F3E9DC'], bg: '#F7EFE2', ink: '#2B1B17', eyebrow: 'OLD QUAY', headline: 'Winter\nMarket', sub: 'mulled wine, makers & carols', pill: '6–22 DECEMBER', photo: 'seasonal-holiday#0', hs: 130 }) });

/* ---------- Business card 1050 × 600 ---------- */
add({ id: 'bc-noir-monogram', name: 'Noir monogram card', size: 'card', style: 'luxury', cats: ['luxury', 'personal'], tags: ['black', 'gold', 'monogram'], brand: 'Maison Ardent',
  build: (W, H) => card(W, H, { v: 'noir', mono: 'MA', brand: 'MAISON ARDENT', line: 'PARIS · RUE DU FAUBOURG' }) });
add({ id: 'bc-swiss', name: 'Swiss card', size: 'card', style: 'swiss', cats: ['personal', 'corporate'], tags: ['minimal', 'red'], brand: 'Halbe',
  build: (W, H) => card(W, H, { v: 'swiss', name: 'Jonas Albrecht', role: 'Creative Director', contact: '+49 30 5550 1928\njonas@halbe.studio\nhalbe.studio', brand: 'Halbe' }) });
add({ id: 'bc-corporate', name: 'Corporate card', size: 'card', style: 'corporate', cats: ['corporate', 'finance'], tags: ['navy', 'logo'], brand: 'Northwind',
  build: (W, H) => card(W, H, { v: 'corp', name: 'Amara Okafor', role: 'HEAD OF PARTNERSHIPS', contact: '+44 20 7946 0177\namara@northwind.com\nnorthwind.com', brand: 'Northwind' }) });
add({ id: 'bc-botanical', name: 'Botanical card', size: 'card', style: 'organic', cats: ['wellness', 'beauty'], tags: ['natural', 'leaf'], brand: 'Terre & Lys',
  build: (W, H) => card(W, H, { v: 'organic', brand: 'Terre & Lys', role: 'BOTANICAL SKINCARE', name: 'Lucie Moreau', contact: 'lucie@terreetlys.fr · +33 1 55 50 12 34' }) });
add({ id: 'bc-bold', name: 'Bold card', size: 'card', style: 'bold', cats: ['personal', 'food'], tags: ['colour', 'type'], brand: 'Sunday',
  build: (W, H) => card(W, H, { v: 'bold', brand: 'Sunday\nBakery', name: 'Rosa Lindqvist', contact: 'hello@sundaybakery.se\n+46 8 555 019 22' }) });
add({ id: 'bc-agent-photo', name: 'Agent photo card', size: 'card', style: 'serif', cats: ['real-estate', 'personal'], tags: ['portrait', 'agent', 'woman', 'suit'], brand: 'Linden & Vale',
  build: (W, H) => card(W, H, { v: 'photo', photo: 'portrait-business#0', brand: 'LINDEN & VALE', name: 'Adaeze Nwosu', role: 'PROPERTY CONSULTANT', contact: '+44 20 7946 0163\nadaeze@lindenvale.co.uk' }) });

/* ---------- Postcard 1800 × 1200 ---------- */
add({ id: 'pc-lisbon', name: 'Greetings postcard', size: 'postcard', style: 'editorial', cats: ['travel'], tags: ['souvenir', 'photo', 'arched window', 'terracotta'], brand: '',
  build: use('cover', { photo: 'travel-landscape#6', masthead: 'LISBOA', issue: 'GREETINGS FROM PORTUGAL', kicker: 'WISH YOU WERE HERE', headline: 'Trams, tiles\nand sunsets', deck: 'Back soon. Bringing pastéis.', panel: '#123C69', accent: '#F2C14E', hs: 90 }) });
add({ id: 'pc-thank-you', name: 'Thank you card', size: 'postcard', style: 'serif', cats: ['personal', 'wedding'], tags: ['thanks', 'script'], brand: '',
  build: use('gallery', { photo: 'nature-botanical#1', brand: 'WITH LOVE', headline: 'Thank you', sub: 'FOR BEING PART OF OUR DAY', url: 'SOFIA & DANIEL · JUNE 2027', hf: 'Pinyon Script', hw: 400, hit: false, hs: 170 }) });
add({ id: 'pc-season-greetings', name: 'Season’s greetings', size: 'postcard', style: 'luxury', cats: ['holiday', 'corporate'], tags: ['christmas', 'card'], brand: 'Northwind',
  build: use('noir', { photo: 'seasonal-holiday#1', brand: 'NORTHWIND', headline: 'Season’s\ngreetings', sub: 'WITH WARM WISHES FOR 2028\nFROM ALL OF US', cities: 'LONDON · NEW YORK · SINGAPORE', bg: '#0F2A22', gold: '#D6BE86', hs: 120 }) });
add({ id: 'pc-open-studio', name: 'Open studio', size: 'postcard', style: 'swiss', cats: ['event', 'personal'], tags: ['art', 'invite', 'gallery'], brand: 'Studio Weiss',
  build: use('swiss', { photo: 'interiors#10', big: 'Open\nStudio', bigW: 2.6, accent: '#FFB000', label: 'STUDIO WEISS — 11 & 12 MAY', title: 'New paintings,\nopen doors', body: 'Saturday and Sunday, 12–6pm.\nHof 3, Brunnenstraße 9, Berlin.' }) });

/* ---------- Invitation 5 × 7 ---------- */
add({ id: 'inv-wedding-classic', name: 'Classic wedding', size: 'invite', style: 'serif', cats: ['wedding'], tags: ['formal', 'script', 'ivory'], brand: '',
  build: use('wedding', { intro: 'TOGETHER WITH THEIR FAMILIES', names: 'Amelia\n&\nJulian', date: 'SATURDAY · THE FOURTEENTH OF JUNE\nTWO THOUSAND TWENTY-SEVEN', venue: 'at four o’clock in the afternoon\nHartwell Manor, Oxfordshire', rsvp: 'RECEPTION TO FOLLOW · RSVP BY 1 MAY', ns: 210 }) });
add({ id: 'inv-wedding-photo', name: 'Wedding with photo', size: 'invite', style: 'luxury', cats: ['wedding', 'luxury'], tags: ['photo', 'gold'], brand: '',
  build: use('wedding', { photo: 'wedding#1', intro: 'PLEASE JOIN US TO CELEBRATE', names: 'Priya & Arjun', date: '20 · 12 · 2027', venue: 'The Glasshouse, Udaipur\nsix o’clock in the evening', rsvp: 'KINDLY REPLY BY 1 NOVEMBER', bg: '#F7F1E8', accent: '#B08D57', ns: 150 }) });
add({ id: 'inv-birthday', name: 'Birthday party', size: 'invite', style: 'playful', cats: ['event', 'personal'], tags: ['kids', 'party'], brand: '',
  build: use('playful', { photo: 'kids-family#4', headline: 'Leo is\nturning 5!', body: 'Join us for cake, games\nand a dinosaur dig.', sticker: '5!', note: 'Sat 12 April · 1–4pm', bg: '#E3F4E8', pop: '#FF8A3D', sun: '#FFD23F', sky: '#8ECAE6', hs: 150 }) });
add({ id: 'inv-gala', name: 'Gala invitation', size: 'invite', style: 'luxury', cats: ['event', 'luxury', 'corporate'], tags: ['black tie', 'dinner'], brand: 'Galerie Noir',
  build: use('noir', { photo: 'luxury-backdrop#1', brand: 'GALERIE NOIR', headline: 'You are\ninvited', sub: 'THE AUTUMN DINNER · 18 OCTOBER\nEIGHT O’CLOCK · BLACK TIE', cities: 'RSVP · EVENTS@GALERIENOIR.FR', hs: 130 }) });
add({ id: 'inv-baby-shower', name: 'Baby shower', size: 'invite', style: 'organic', cats: ['event', 'personal'], tags: ['baby', 'soft', 'white blooms'], brand: '',
  build: use('organic', { photo: 'nature-botanical#2', eyebrow: 'A BABY SHOWER FOR', headline: 'Hannah', body: 'Sunday 7 September · 2pm\nThe Orangery, Kew', bg: '#F4EDE6', b1: '#E8D8CC', b2: '#C8D5C0', hit: true, hs: 170 }) });

/* ---------- Menu 4.25 × 11 ---------- */
add({ id: 'menu-bistro', name: 'Bistro menu', size: 'menu', style: 'serif', cats: ['food'], tags: ['restaurant', 'dinner'], brand: 'Maison Clément',
  build: (W, H) => menu(W, H, { backdrop: S('st-bistro-table'), backdropTop: 0.37, bg: '#F3EEE4', brand: 'Maison\nClément', bit: true, bw: 500, tagline: 'BISTRO · SINCE 1987', frame: true, sections: [
    ['TO BEGIN', [['French onion soup', 'gruyère crouton, thyme', '12'], ['Burrata', 'heritage tomato, basil oil', '14'], ['Steak tartare', 'cornichon, quail egg, toast', '16']]],
    ['MAINS', [['Duck confit', 'lentils du Puy, cherry jus', '28'], ['Sea bass', 'fennel, beurre blanc', '31'], ['Steak frites', 'bavette, béarnaise, fries', '29']]],
    ['TO FINISH', [['Crème brûlée', 'Tahitian vanilla', '9'], ['Tarte Tatin', 'crème fraîche', '10']]]], foot: '12 RUE DES MARTYRS · RESERVATIONS 01 55 50 12 34' }) });
add({ id: 'menu-noir-cocktail', ownPhotos: true, name: 'Cocktail menu', size: 'menu', style: 'luxury', cats: ['food', 'luxury', 'event'], tags: ['bar', 'drinks', 'dark'], brand: 'The Velvet Room',
  build: (W, H) => menu(W, H, { photo: S('drinks-coffee-008'), bg: '#111111', ink: '#F2EEE6', accent: '#CDB88A', brand: 'THE VELVET\nROOM', hf: 'Cinzel', bw: 500, bls: 0.12, tagline: 'COCKTAILS · AFTER DARK', frame: true, bf: 'Cormorant Garamond', sections: [
    ['SIGNATURES', [['Smoke & Silk', 'mezcal, cacao, orange bitters', '16'], ['Midnight Garden', 'gin, elderflower, cucumber', '15'], ['Gold Rush', 'bourbon, honey, lemon', '15']]],
    ['CLASSICS', [['Negroni', 'gin, Campari, vermouth', '14'], ['Old Fashioned', 'rye, demerara, Angostura', '15'], ['French 75', 'gin, lemon, champagne', '16']]],
    ['ZERO PROOF', [['Garden Spritz', 'verjus, basil, soda', '9'], ['Ginger Fizz', 'ginger, lime, tonic', '8']]]], foot: 'OPEN TUESDAY – SATURDAY · 6PM UNTIL LATE' }) });
add({ id: 'menu-cafe', name: 'Café menu', size: 'menu', style: 'minimal', cats: ['food'], tags: ['coffee', 'brunch', 'photo'], brand: 'Ember & Oak',
  build: (W, H) => menu(W, H, { photo: 'drinks-coffee#0', bg: '#FFFFFF', ink: '#1E1A17', accent: '#B5651D', brand: 'Ember & Oak', hf: 'Fraunces', bw: 600, bf: 'Inter', tagline: 'COFFEE · BRUNCH · BAKERY', sections: [
    ['COFFEE', [['Flat white', 'house blend, oat or whole milk', '3.6'], ['Pour over', 'single origin, rotating', '4.2'], ['Iced latte', 'double shot, cold milk', '4.0']]],
    ['BRUNCH', [['Shakshuka', 'baked eggs, feta, sourdough', '11'], ['Avocado toast', 'chilli, lime, seeds', '9.5'], ['Buttermilk pancakes', 'berries, maple, mascarpone', '10']]]], foot: 'OPEN DAILY 7AM – 4PM · EMBERANDOAK.CAFE' }) });
add({ id: 'menu-sushi', name: 'Modern menu', size: 'menu', style: 'swiss', cats: ['food'], tags: ['japanese', 'minimal'], brand: 'Kumo',
  build: (W, H) => menu(W, H, { backdrop: S('st-sushi-slate'), backdropTop: 0.42, bg: '#1C1D1F', ink: '#F2EFE9', accent: '#E8B4A0', bg: '#F2EFE9', ink: '#141414', accent: '#C8102E', brand: 'KUMO', hf: 'Inter Tight', bw: 800, bls: 0.2, bf: 'Inter Tight', tagline: 'OMAKASE · SUSHI · SAKE', sections: [
    ['NIGIRI', [['Otoro', 'fatty tuna, aged soy', '9'], ['Hamachi', 'yellowtail, yuzu kosho', '6'], ['Hotate', 'scallop, sea salt, lime', '6']]],
    ['ROLLS', [['Spicy tuna', 'cucumber, chilli mayo', '12'], ['Unagi', 'eel, avocado, tare', '14']]],
    ['OMAKASE', [['Chef’s selection', 'twelve pieces, seasonal', '68']]]], foot: 'KUMO · 41 ELDRIDGE STREET · KUMO-NYC.COM' }) });

/* ---------- Certificate A4 landscape ---------- */
add({ id: 'cert-classic', name: 'Classic certificate', size: 'certificate', style: 'serif', cats: ['education', 'corporate'], tags: ['award', 'gold', 'seal'], brand: '',
  build: (W, H) => certificate(W, H, { v: 'classic', name: 'Eleanor Hughes', for: 'in recognition of outstanding leadership and dedication\nthroughout the 2027 academic year', year: '2027', sig1: ['M. Hartley', 'HEAD OF SCHOOL'], sig2: ['J. Osei', 'CHAIR OF GOVERNORS'] }) });
add({ id: 'cert-modern', name: 'Course completion', size: 'certificate', style: 'corporate', cats: ['education', 'corporate', 'tech'], tags: ['course', 'training'], brand: 'Fieldnote Academy',
  build: (W, H) => certificate(W, H, { v: 'modern', brand: 'Fieldnote\nAcademy', year: '2027', name: 'Daniel Moreno', for: 'has successfully completed Product Design Foundations,\na 12-week programme of 48 hours.', sig1: ['A. Lindqvist', 'Programme Director'], sig2: ['R. Chen', 'Lead Instructor'] }) });
add({ id: 'cert-award', name: 'Award of excellence', size: 'certificate', style: 'luxury', cats: ['corporate', 'luxury'], tags: ['award', 'dark', 'gold'], brand: '',
  build: (W, H) => certificate(W, H, { v: 'award', title: 'AWARD OF EXCELLENCE', name: 'Sofia Marchetti', for: 'Salesperson of the Year · for exceptional results and\nthe care she brings to every client', year: '2027', sig1: ['L. Bauer', 'CHIEF EXECUTIVE'], sig2: ['P. Varga', 'SALES DIRECTOR'] }) });
module.exports = { menu, card, certificate, property, schedule };
