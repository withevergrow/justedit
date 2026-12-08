/* Editorial scene posters (round 8): photo-led social posters built around a staged scene, in the manner of agency
   holiday and property campaigns. A festive desk with a chat window, Santa reading a paper whose pages are ours, a gift
   handed across a coloured table, a tree of instant photos, a tilted card over a blurred copy of its own photo, a
   newspaper ad held up on a balcony, and a sharp slot cut through a blurred street.
   Photos: the "scenes" category (scripts/stock-plan-stationery.js, OpenAI gpt-image-2) and the seasonal library. Where
   type or a picture sits on something in the photo (a newspaper page, a gift box), its place is given as fractions of
   that photo and mapped through the same cover crop the studio uses, so it lands on the paper at every size.
   Every word is editable text and every picture an ordinary replaceable slot. Names, brands and numbers are invented. */
'use strict';
const L = require('./lib');
const { add, S, SIZE, T, R, RR, E, LINE, VLINE, FRAME, IMG, ICON, rgba } = L;
const K = require('../../assets/js/le-campaign-parts.js');

/* Map fractions of photo `id` (shown full-bleed with a cover crop on a W × H page) to page pixels. */
function cover(id, W, H) {
  const z = SIZE(id), s = Math.max(W / z.w, H / z.h), ox = (z.w * s - W) / 2, oy = (z.h * s - H) / 2;
  const f = (fx, fy) => ({ x: fx * z.w * s - ox, y: fy * z.h * s - oy });
  f.rect = (fx, fy, fw, fh) => { const a = f(fx, fy), b = f(fx + fw, fy + fh); return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y }; };
  return f;
}
/* The crop (fractions of the photo) that shows exactly page rectangle r of a full-bleed cover-cropped photo. */
function cropFor(id, W, H, r) {
  const z = SIZE(id), s = Math.max(W / z.w, H / z.h), ox = (z.w * s - W) / 2, oy = (z.h * s - H) / 2;
  return { x: (r.x + ox) / (z.w * s), y: (r.y + oy) / (z.h * s), w: r.w / (z.w * s), h: r.h / (z.h * s) };
}
/* Rotate point (dx, dy) about (cx, cy) by deg; used to keep a frame and the photo in it turning as one. */
function turn(cx, cy, dx, dy, deg) {
  const a = deg * Math.PI / 180;
  return { x: cx + dx * Math.cos(a) - dy * Math.sin(a), y: cy + dx * Math.sin(a) + dy * Math.cos(a) };
}
/* A box of size w × h whose centre sits at (dx, dy) from (cx, cy) in a frame turned by deg. */
function inTurn(cx, cy, dx, dy, w, h, deg) { const c = turn(cx, cy, dx, dy, deg); return { x: c.x - w / 2, y: c.y - h / 2, w, h }; }
const P = (id) => S(id);
const own = (t) => add(Object.assign({ ownPhotos: true, brand: '' }, t));

/* ---------- 1. Santa’s chat: festive desk flat lay, a glass chat window, three bubbles ---------- */
own({ id: 'xmas-santa-chat', name: 'Santa’s chat, festive desk', size: 'ig-portrait', style: 'playful', cats: ['christmas', 'holiday', 'campaign'], tags: ['santa', 'chat', 'message', 'keyboard', 'red', 'agency', 'greeting', 'flat lay'],
  build: (W, H) => {
    const k = W / 1080, x0 = 200 * k, w = W - 400 * k, y0 = 200 * k, h = 630 * k;
    /* the kit scales a bubble's type with its width (s × w / 420): ask for 36 px whatever the width */
    const bubble = (n, text, y, bw) => K.part('chat', { id: 'msg-' + n, x: x0 + 40 * k, y, w: bw * k, text, bg: '#FFFFFF', ink: '#C8102E', f: 'Poppins', wt: 600, s: 36 * 420 / bw, cpl: Math.floor((bw - 60) / (0.58 * 36)), shadow: false });
    return { bg: '#C8102E', layers: [
      IMG('photo', P('sc-santa-desk'), 0, 0, W, H, { name: 'Photo' }),
      RR('window', x0, y0, w, h, 70 * k, rgba('#FFFFFF', 0.07), { stroke: { width: 3 * k, color: rgba('#FFFFFF', 0.4) }, name: 'Chat window' }),
      LINE('window-rule', x0, y0 + 150 * k, w, rgba('#FFFFFF', 0.4), 3 * k),
      E('avatar-ring', x0 + 40 * k, y0 + 33 * k, 94 * k, 94 * k, '#FFFFFF', { name: 'Avatar ring' }),
      IMG('avatar', P('sc-santa-portrait'), x0 + 44 * k, y0 + 37 * k, 86 * k, 86 * k, { mask: 'ellipse', name: 'Avatar' }),
      T('name', 'Santa Claus', x0 + 160 * k, y0 + 38 * k, w - 200 * k, { s: 44 * k, f: 'Poppins', wt: 700, c: '#FFFFFF' }),
      T('seen', 'Last seen: 25 December, 2027', x0 + 160 * k, y0 + 94 * k, w - 200 * k, { s: 22 * k, f: 'Poppins', wt: 400, c: '#FFFFFF', op: 0.9 }),
      bubble(1, 'Hey,', y0 + 185 * k, 200),
      bubble(2, 'Merry Christmas', y0 + 290 * k, 380),
      bubble(3, 'Sorry, this year’s been busy. We’ve been checking the list twice.', y0 + 410 * k, 580),
      T('brand', 'northlight.studio', W - 470 * k, 60 * k, 420 * k, { s: 28 * k, f: 'Poppins', wt: 600, c: '#FFFFFF', al: 'right' })
    ] };
  } });

/* ---------- 2. The Holly Times: Santa behind a broadsheet whose pages are ours ---------- */
own({ id: 'xmas-times-paper', name: 'Santa reads the paper', size: 'ig-portrait', style: 'editorial', cats: ['christmas', 'holiday', 'food', 'campaign'], tags: ['santa', 'newspaper', 'headline', 'breakfast', 'cafe', 'red', 'agency'],
  build: (W, H) => {
    const id = 'sc-santa-paper', c = cover(id, W, H);
    /* the open paper in the photo: left page and right page, as fractions of the photo */
    const pl = c.rect(0.205, 0.335, 0.275, 0.33), pr = c.rect(0.51, 0.335, 0.275, 0.33);
    const ink = '#1B1A17', grey = '#4A4740';
    const col = (pid, x, y, w, n) => Array.from({ length: n }, (_, i) => R(pid + '-' + i, x, y + i * pl.h * 0.024, w * (i % 5 === 4 ? 0.6 : 1), Math.max(1, pl.h * 0.009), rgba(grey, 0.5), { name: 'Column text' }));
    const m = pl.w * 0.06;
    return { bg: '#C8102E', layers: [
      IMG('photo', P(id), 0, 0, W, H, { name: 'Photo' }),
      /* left page */
      T('l-mast', 'NORTH POLE CHRISTMAS', pl.x + m, pl.y + pl.h * 0.05, pl.w - 2 * m, { s: pl.w * 0.072, f: 'Playfair Display', wt: 700, c: ink, al: 'center' }),
      LINE('l-rule', pl.x + m, pl.y + pl.h * 0.15, pl.w - 2 * m, ink, Math.max(1, pl.h * 0.004)),
      T('l-kicker', 'COMMUNITY NEWS', pl.x + m, pl.y + pl.h * 0.16, pl.w - 2 * m, { s: pl.w * 0.03, f: 'Inter', wt: 700, c: grey, al: 'center', ls: 0.2 }),
      T('l-h1', 'LOCAL MARKET\nLIGHTS UP', pl.x + m, pl.y + pl.h * 0.22, pl.w * 0.36, { s: pl.w * 0.042, f: 'Oswald', wt: 700, c: ink, lh: 1.05 }),
      col('l-col', pl.x + m, pl.y + pl.h * 0.33, pl.w * 0.34, 10),
      IMG('l-photo', P('seasonal-holiday-108'), pl.x + pl.w * 0.44, pl.y + pl.h * 0.22, pl.w * 0.5, pl.h * 0.34, { name: 'News photo', adjust: { saturation: -100, contrast: 12 } }),
      T('l-h2', 'WINTER FESTIVAL PREPARATIONS', pl.x + m, pl.y + pl.h * 0.6, pl.w - 2 * m, { s: pl.w * 0.05, f: 'Oswald', wt: 700, c: ink, al: 'center' }),
      IMG('l-photo2', P('seasonal-holiday-105'), pl.x + pl.w * 0.44, pl.y + pl.h * 0.69, pl.w * 0.5, pl.h * 0.22, { name: 'News photo', adjust: { saturation: -100, contrast: 12 } }),
      col('l-col2', pl.x + m, pl.y + pl.h * 0.69, pl.w * 0.34, 9),
      /* right page */
      T('r-mast', 'The Holly Times', pr.x + m, pr.y + pr.h * 0.04, pr.w - 2 * m, { s: pr.w * 0.1, f: 'UnifrakturMaguntia', wt: 400, c: ink, al: 'center' }),
      LINE('r-rule', pr.x + m, pr.y + pr.h * 0.155, pr.w - 2 * m, ink, Math.max(1, pr.h * 0.004)),
      T('r-date', 'NO. 25 · CHRISTMAS EDITION · ONE PENNY', pr.x + m, pr.y + pr.h * 0.165, pr.w - 2 * m, { s: pr.w * 0.026, f: 'Inter', wt: 700, c: grey, al: 'center', ls: 0.12 }),
      T('r-headline', 'THE ELVES\nTOOK CHRISTMAS', pr.x + m, pr.y + pr.h * 0.22, pr.w - 2 * m, { s: pr.w * 0.105, f: 'Oswald', wt: 700, c: ink, al: 'center', lh: 1.0 }),
      IMG('r-photo', P('seasonal-holiday-104'), pr.x + m, pr.y + pr.h * 0.48, pr.w - 2 * m, pr.h * 0.46, { name: 'News photo', adjust: { saturation: -100, contrast: 14 } }),
      /* the offer under the paper */
      T('brand', 'HOLLY & HEARTH CAFÉ', 0, H * 0.035, W, { s: 26 * W / 1080, f: 'Inter', wt: 800, c: '#FFFFFF', al: 'center', ls: 0.3 }),
      T('offer', 'Festive breakfast, all December', 0, H * 0.075, W, { s: 40 * W / 1080, f: 'Playfair Display', wt: 700, it: true, c: '#FFFFFF', al: 'center' })
    ] };
  } });

/* ---------- 3. Give more joy: a gift passed across a green table ---------- */
function giftPost(o) {
  return (W, H) => {
    const k = W / 1080;
    return { bg: o.bg, layers: [
      IMG('photo', P(o.photo), 0, 0, W, H, { name: 'Photo' }),
      T('headline', o.headline, 60 * k, H * o.hy, W - 120 * k, { s: o.hs * k, f: 'Outfit', wt: 500, c: '#FFFFFF', al: 'center', ls: -0.02, shadow: { color: 'rgba(0,0,0,.18)', blur: 24, x: 0, y: 4 } }),
      T('sub', o.sub, 60 * k, H * o.hy + o.hs * 1.25 * k * o.hl, W - 120 * k, { s: 28 * k, f: 'Inter', wt: 600, c: '#FFFFFF', al: 'center', ls: 0.14, op: 0.9 }),
      T('brand', o.mark, W * 0.3, H - 150 * k, W * 0.4, { s: 54 * k, f: 'Fraunces', wt: 600, it: true, c: '#FFFFFF', al: 'center', name: 'Brand' })
    ] };
  };
}
own({ id: 'xmas-give-joy', name: 'Give more joy, gift on green', size: 'ig-portrait', style: 'minimal', cats: ['christmas', 'holiday', 'campaign', 'sale'], tags: ['gift', 'hands', 'green', 'chocolate', 'brand', 'flat lay', 'agency'],
  build: giftPost({ photo: 'sc-gift-green', bg: '#0E8A3E', mark: 'merriweather', headline: 'give more joy', hs: 110, hl: 1, hy: 0.55, sub: 'GIFT BOXES FROM £18 · WRAPPED BY HAND' }) });
own({ id: 'xmas-wrap-kindness', name: 'Wrap up kindness, gift on red', size: 'story', style: 'minimal', cats: ['christmas', 'holiday', 'campaign'], tags: ['gift', 'hands', 'red', 'kraft', 'brand', 'flat lay'],
  build: giftPost({ photo: 'sc-gift-red', bg: '#B3121F', mark: 'kindred', headline: 'wrap up\nkindness', hs: 130, hl: 2, hy: 0.5, sub: 'THE KINDRED GIFT SHOP · OPEN LATE TILL 24 DEC' }) });

/* ---------- 4. A tree of instant photos ---------- */
own({ id: 'xmas-polaroid-tree', name: 'Photo tree, happy holidays', size: 'ig-portrait', style: 'editorial', cats: ['christmas', 'holiday', 'personal', 'corporate'], tags: ['polaroid', 'instant photo', 'tree', 'collage', 'family', 'greeting', 'burgundy'],
  build: (W, H) => {
    const k = W / 1080, pw = 230 * k, ph = 270 * k, cream = '#E9C9A0';
    const snaps = [
      ['seasonal-holiday-106', 540, 400, 4], ['seasonal-holiday-003', 420, 610, -6], ['seasonal-holiday-107', 660, 620, 5],
      ['seasonal-holiday-105', 300, 840, -4], ['seasonal-holiday-101', 540, 850, 3], ['seasonal-holiday-104', 780, 830, -2]
    ];
    const L2 = [];
    snaps.forEach(([ref, cx0, cy0, rot], i) => {
      const cx = cx0 * k, cy = cy0 * k, n = i + 1, inset = 14 * k, iw = pw - 2 * inset, ih = iw;
      L2.push(R('snap-' + n, cx - pw / 2, cy - ph / 2, pw, ph, '#F7F4EC', { rot, shadow: { color: 'rgba(0,0,0,.35)', blur: 18, x: 0, y: 8 }, name: 'Instant photo' }));
      const b = inTurn(cx, cy, 0, -ph / 2 + inset + ih / 2, iw, ih, rot);
      L2.push(IMG('photo-' + n, P(ref), b.x, b.y, b.w, b.h, { rot, name: 'Photo', adjust: { warmth: 12, fade: 8 } }));
    });
    return { bg: '#6E0B0B', layers: [
      VLINE('star-stem', W / 2 - 1.5 * k, 170 * k, 110 * k, cream, 3 * k),
      R('star-1', W / 2 - 85 * k, 118 * k, 170 * k, 4 * k, cream, { rot: 0, name: 'Star' }),
      R('star-2', W / 2 - 85 * k, 118 * k, 170 * k, 4 * k, cream, { rot: 60, name: 'Star' }),
      R('star-3', W / 2 - 85 * k, 118 * k, 170 * k, 4 * k, cream, { rot: -60, name: 'Star' }),
      L2,
      T('greeting', 'happy holidays from', 0, 1040 * k, W, { s: 62 * k, f: 'Homemade Apple', wt: 400, c: cream, al: 'center' }),
      T('brand', 'THE HEARTH\nCOMPANY', 0, 1150 * k, W, { s: 50 * k, f: 'Inter', wt: 900, c: '#F7E7C6', al: 'center', ls: 0.08, lh: 1.05 })
    ] };
  } });

/* ---------- 5. Still searching? A tilted card over a blurred copy of its photo ---------- */
own({ id: 'cp-search-no-more', name: 'Tilted card over its own photo', size: 'ig-portrait', style: 'bold', cats: ['campaign', 'launch', 'tech', 'personal'], tags: ['friends', 'community', 'app', 'lavender', 'card', 'blur', 'people'],
  build: (W, H) => {
    const k = W / 1080, id = 'sc-friends-sky', rot = -5, cx = W / 2 + 10 * k, cy = H * 0.5, cw = 820 * k, ch = 1020 * k, lav = '#D8CCFF', ink = '#3B1D8F';
    const pb = inTurn(cx, cy, 0, -ch / 2 + 30 * k + 330 * k, cw - 60 * k, 660 * k, rot);
    const hb = inTurn(cx, cy, 0, 300 * k, cw - 110 * k, 200 * k, rot);
    const sb = inTurn(cx, cy, 0, 440 * k, cw - 110 * k, 50 * k, rot);
    return { bg: '#7FB6E6', layers: [
      IMG('photo-blur', P(id), -120 * k, -150 * k, W + 240 * k, H + 300 * k, { name: 'Background photo', adjust: { blur: 30, brightness: 4 } }),
      RR('card', cx - cw / 2, cy - ch / 2, cw, ch, 40 * k, lav, { rot, shadow: { color: 'rgba(20,10,60,.25)', blur: 50, x: 0, y: 20 }, name: 'Card' }),
      IMG('photo', P(id), pb.x, pb.y, pb.w, pb.h, { rot, radius: 26 * k, name: 'Photo' }),
      T('headline', 'Still searching for\nyour kind?', hb.x, hb.y, hb.w, { s: 76 * k, f: 'Poppins', wt: 700, c: ink, lh: 1.05, rot, h: hb.h }),
      T('sub', 'Search no more', sb.x, sb.y, sb.w, { s: 34 * k, f: 'Poppins', wt: 500, c: '#2A2A3A', rot, h: sb.h }),
      ICON('logo-mark', 'lucide:circle-dot', 60 * k, H - 110 * k, 54 * k, '#FFFFFF', { sw: 2 }),
      T('logo', 'Kinfolk', 128 * k, H - 108 * k, 300 * k, { s: 40 * k, f: 'Poppins', wt: 500, c: '#FFFFFF' }),
      T('url', 'kinfolk.app', W - 460 * k, H - 108 * k, 400 * k, { s: 40 * k, f: 'Poppins', wt: 600, c: '#FFFFFF', al: 'right' })
    ] };
  } });

/* ---------- 6. A property ad printed on the paper someone is holding up ---------- */
own({ id: 're-paper-ad', name: 'Property ad in a held-up paper', size: 'ig-portrait', style: 'luxury', cats: ['real-estate', 'luxury', 'campaign'], tags: ['newspaper', 'apartment', 'tower', 'sunset', 'balcony', 'property', 'ad'],
  build: (W, H) => {
    const k = W / 1080, id = 'sc-balcony-paper', c = cover(id, W, H);
    const sh = c.rect(0.177, 0.14, 0.668, 0.64);  /* the blank sheet in the photo (the fingers overlap its sides) */
    const m = sh.w * 0.1, ink = '#2A2622', ad = { x: sh.x + m, y: sh.y + sh.h * 0.09, w: sh.w - 2 * m, h: sh.h * 0.86 };
    const tw = ad.w * 0.48, s = ad.w / 900;
    return { bg: '#C98B5B', layers: [
      IMG('photo', P(id), 0, 0, W, H, { name: 'Photo' }),
      T('paper-mast', 'ARCHITECTURAL NEWS', sh.x, sh.y + sh.h * 0.018, sh.w, { s: sh.w * 0.04, f: 'Cinzel', wt: 700, c: ink, al: 'center', ls: 0.1 }),
      T('paper-sub', 'A GUIDE TO ELEGANT LIVING · SPECIAL EDITION', sh.x, sh.y + sh.h * 0.058, sh.w, { s: sh.w * 0.014, f: 'Inter', wt: 600, c: '#6B645A', al: 'center', ls: 0.2 }),
      IMG('ad-photo', P('sc-tower-render'), ad.x, ad.y, ad.w, ad.h, { name: 'Ad photo' }),
      R('ad-wash', ad.x, ad.y, ad.w * 0.62, ad.h, { type: 'linear', colors: ['rgba(246,238,226,.92)', 'rgba(246,238,226,.75)', 'rgba(246,238,226,0)'], angle: 0 }, { name: 'Shade' }),
      T('ad-brand', 'HALDEN ESTATES', ad.x + 40 * s, ad.y + 40 * s, tw, { s: 26 * s, f: 'Cinzel', wt: 700, c: ink, ls: 0.12 }),
      T('ad-title', 'The\nSand\nStory', ad.x + 40 * s, ad.y + 120 * s, tw, { s: 104 * s, f: 'Italiana', wt: 400, c: ink, lh: 0.95, up: true }),
      T('ad-size-k', 'APARTMENT SIZE', ad.x + 40 * s, ad.y + 470 * s, tw, { s: 20 * s, f: 'Inter', wt: 700, c: ink, ls: 0.12 }),
      T('ad-size', '2,850 SQ. FT.', ad.x + 40 * s, ad.y + 500 * s, tw, { s: 54 * s, f: 'Cormorant Garamond', wt: 700, c: ink }),
      T('ad-rooms', '4 bedrooms · 5 baths · 5 balconies', ad.x + 40 * s, ad.y + 580 * s, tw, { s: 20 * s, f: 'Inter', wt: 500, c: ink }),
      ICON('ad-pin', 'lucide:map-pin', ad.x + 40 * s, ad.y + 650 * s, 30 * s, ink, { sw: 2 }),
      T('ad-where', 'RIVERBEND QUARTER', ad.x + 80 * s, ad.y + 652 * s, tw, { s: 24 * s, f: 'Inter', wt: 700, c: ink, ls: 0.06 }),
      RR('ad-cta-box', ad.x + 40 * s, ad.y + ad.h - 150 * s, 330 * s, 100 * s, 12 * s, null, { stroke: { width: Math.max(1, 2 * s), color: ink }, name: 'Button' }),
      T('ad-cta', 'SCHEDULE YOUR VISIT', ad.x + 40 * s, ad.y + ad.h - 140 * s, 330 * s, { s: 18 * s, f: 'Inter', wt: 700, c: ink, al: 'center', ls: 0.1 }),
      T('ad-phone', '0800 555 0142', ad.x + 40 * s, ad.y + ad.h - 108 * s, 330 * s, { s: 38 * s, f: 'Cormorant Garamond', wt: 700, c: ink, al: 'center' }),
      T('brand', 'HALDEN ESTATES', 50 * k, 44 * k, 500 * k, { s: 30 * k, f: 'Cinzel', wt: 700, c: '#FFFFFF', ls: 0.12, shadow: { color: 'rgba(0,0,0,.3)', blur: 12, x: 0, y: 2 } })
    ] };
  } });

/* ---------- 7. A smarter way to buy: one sharp slot through a blurred street ---------- */
own({ id: 're-smarter-way', name: 'Sharp slot through a blurred photo', size: 'pin', style: 'minimal', cats: ['real-estate', 'travel', 'luxury'], tags: ['window', 'blur', 'slot', 'palms', 'canal', 'property', 'minimal'],
  build: (W, H) => {
    const k = W / 1000, id = 'sc-canal-tower';
    const slot = { x: 432 * k, y: 155 * k, w: 132 * k, h: 1050 * k };  /* centred on the tower in the photo */
    return { bg: '#5F86A8', layers: [
      IMG('photo-blur', P(id), 0, 0, W, H, { name: 'Background photo', adjust: { blur: 45 } }),
      IMG('photo', P(id), slot.x, slot.y, slot.w, slot.h, { name: 'Sharp slot', crop: cropFor(id, W, H, slot) }),
      FRAME('slot-frame', slot.x, slot.y, slot.w, slot.h, rgba('#FFFFFF', 0.85), 2 * k),
      T('logo', 'NORDA', 155 * k, 160 * k, 300 * k, { s: 40 * k, f: 'Josefin Sans', wt: 700, c: '#FFFFFF', ls: 0.3 }),
      T('h-1a', 'A', 607 * k, 765 * k, 80 * k, { s: 46 * k, f: 'Poppins', wt: 400, c: '#FFFFFF' }),
      T('h-1b', 'smarter', 652 * k, 765 * k, 300 * k, { s: 46 * k, f: 'Poppins', wt: 700, it: true, c: '#FFFFFF' }),
      T('h-2a', 'way to', 607 * k, 820 * k, 160 * k, { s: 46 * k, f: 'Poppins', wt: 400, c: '#FFFFFF' }),
      T('h-2b', 'buy', 772 * k, 820 * k, 160 * k, { s: 46 * k, f: 'Poppins', wt: 700, it: true, c: '#FFFFFF' }),
      T('sub', 'Norda Real Estate', 607 * k, 885 * k, 380 * k, { s: 22 * k, f: 'Poppins', wt: 400, c: '#FFFFFF', op: 0.9 }),
      T('handle', '@nordahomes', 290 * k, 1080 * k, 220 * k, { s: 20 * k, f: 'Poppins', wt: 400, c: '#FFFFFF', rot: -90 }),
      T('follow', 'Follow Norda for curated coastal\nproperty insights and opportunities.', 432 * k, 1225 * k, 500 * k, { s: 24 * k, f: 'Poppins', wt: 400, c: '#FFFFFF', lh: 1.35, op: 0.92 })
    ] };
  } });

module.exports = { cover, cropFor, turn, inTurn };
