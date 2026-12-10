/* Campaign posters for home and auto services: lawn care and landscaping, house cleaning, auto repair, pest control and
   painting. Holidays, seasonal offers, discounts and new locations for local businesses. Brands, phone numbers and web
   addresses are invented. Photos are campaign-trades (scripts/stock-plan-trades.js). */
'use strict';
const { L, STACK, BIG, CALL, part, STK, BLEED, PIMG, BAND, MARK, addC } = require('./_campaign-lib');
const { T, R, RR, E, SCRIM, BTN, LINE, VLINE, FRAME, ICON } = L;

/* Small caps label */
const CAPS = (id, text, x, y, w, k, o) => T(id, text, x, y, w, Object.assign({ s: 20 * k, f: 'Inter', wt: 600, c: '#FFFFFF', ls: 0.28, up: true, name: 'Label' }, o || {}));
/* A footer: a fine rule, then a left and a right line of small caps */
function FOOT(id, left, right, x, y, w, k, o) {
  o = o || {};
  const c = o.c || '#FFFFFF', s = o.s || 19 * k;
  return [LINE(id + '-rule', x, y, w, c, Math.max(1, 1.5 * k), { op: o.ruleOp == null ? 0.45 : o.ruleOp, name: 'Rule' }),
    CAPS(id + '-l', left, x, y + 24 * k, w * 0.5, k, { s, c, ls: 0.16, wt: o.wt || 600 }),
    right ? CAPS(id + '-r', right, x + w * 0.4, y + 24 * k, w * 0.6, k, { s, c, ls: 0.16, wt: o.wt || 600, al: 'right' }) : null];
}
/* Numbered details: a mono number, a line of text, a fine rule under each */
function LIST(id, items, x, y, w, k, o) {
  o = o || {};
  const c = o.c || '#FFFFFF', gap = o.gap || 72 * k, s = o.s || 28 * k, nc = o.nc || c;
  return items.map((t, i) => [
    T(id + '-n' + i, String(i + 1).padStart(2, '0'), x, y + i * gap + s * 0.24, 60 * k, { s: s * 0.62, f: 'Space Mono', wt: 700, c: nc, name: 'Number' }),
    T(id + '-t' + i, t, x + (o.indent || 64 * k), y + i * gap, w - (o.indent || 64 * k), { s, f: o.f || 'Inter', wt: o.wt || 500, c, name: 'Detail' }),
    o.rules === false ? null : LINE(id + '-r' + i, x, y + i * gap + gap - 16 * k, w, c, Math.max(1, 1.2 * k), { op: o.ruleOp || 0.3, name: 'Rule' })]);
}
/* A fine round seal: a disc (or a thin outline), a thin inner ring, words around and a word in the middle */
function SEAL(id, x, y, d, ring, center, o) {
  o = o || {};
  const k = d / 300, ink = o.ink || '#FFFFFF';
  const ringT = T(id + '-ring', ring, x + d * 0.07, y + d * 0.07, d * 0.86, { s: (o.rs || 21) * k, h: d * 0.86, f: o.rf || 'Inter', wt: 600, c: ink, al: 'center', ls: 0.12, up: true, name: 'Ring text' });
  ringT.tfx = { ring: true }; delete ringT.fit;
  const n = String(center).split('\n').length, cs = (o.cs || 64) * k;
  const out = [
    E(id + '-disc', x, y, d, d, o.bg || null, { stroke: o.bg ? null : { width: 1.5 * k, color: ink }, name: 'Seal' }),
    E(id + '-inner', x + d * 0.2, y + d * 0.2, d * 0.6, d * 0.6, null, { stroke: { width: 1.2 * k, color: ink }, op: 0.7, name: 'Seal ring' }),
    ringT,
    T(id + '-mid', center, x + d * 0.22, y + d / 2 - n * cs * 0.56, d * 0.56, { s: cs, h: n * cs * 1.12, f: o.cf || 'Fraunces', wt: o.cw || 600, c: ink, al: 'center', lh: 1.0, name: 'Seal word' })];
  if (o.rot) out.forEach((l) => { l.rotation = o.rot; });
  return out;
}
/* The crop that shows a frame of fw × fh from a photo of aspect pa (w / h), centred on (cx, cy) as fractions of the photo */
function COVER(fw, fh, pa, cx, cy) {
  const fa = fw / fh, w = fa > pa ? 1 : fa / pa, h = fa > pa ? pa / fa : 1;
  const cl = (v, m) => Math.max(0, Math.min(m, v));
  return { x: cl(cx - w / 2, 1 - w), y: cl(cy - h / 2, 1 - h), w, h };
}
const P23 = 2 / 3;

/* ---------- Lawn care and landscaping ---------- */
/* Spring cleanup: a striped lawn, a deep green serif in the clear sky and a cream offer card with the first mow free */
addC({ id: 'tr-lawn-first-mow-free', name: 'Lawn care spring cleanup', size: 'ig-portrait', style: 'editorial', cats: ['sale', 'launch'],
  tags: ['lawn care', 'landscaping', 'spring', 'spring cleanup', 'mowing', 'first mow free', 'local business', 'garden', 'tulips', 'green'], brand: 'Fairway & Fern',
  build: (W, H) => { const k = W / 1080, x = 72 * k, G = '#173A24', CR = '#F6F1E4';
    return { bg: '#9CC3E0', layers: [BLEED('photo', 'trades-25', W, H),
      CAPS('label', 'Fairway & Fern  ·  Lawn care', x, 92 * k, 600 * k, k, { c: G, wt: 700 }),
      LINE('rule', x, 134 * k, 56 * k, G, 2 * k, { name: 'Rule' }),
      T('head', 'Spring, in\nstraight lines.', x - 4 * k, 160 * k, 640 * k, { s: 104 * k, f: 'Instrument Serif', wt: 400, c: G, lh: 0.98, ls: -0.01, name: 'Headline' }),
      RR('card', x, H - 452 * k, 560 * k, 380 * k, 6 * k, CR, { name: 'Offer card', shadow: { color: 'rgba(10,30,15,.25)', blur: 40, x: 0, y: 14 } }),
      CAPS('card-label', 'The spring cleanup', x + 44 * k, H - 408 * k, 460 * k, k, { c: G, wt: 700, s: 18 * k }),
      T('offer', 'Your first\nmow is free.', x + 40 * k, H - 368 * k, 480 * k, { s: 64 * k, f: 'Instrument Serif', c: G, lh: 1.0, name: 'Offer' }),
      T('note', 'With any spring cleanup booked by April 30.\nBeds edged, debris hauled, first cut on us.', x + 44 * k, H - 222 * k, 480 * k, { s: 19 * k, f: 'Inter', c: G, lh: 1.5, op: 0.85, name: 'Line' }),
      LINE('card-rule', x + 44 * k, H - 152 * k, 472 * k, G, 1.2 * k, { op: 0.3, name: 'Rule' }),
      CAPS('cta', '(555) 013-2486  ·  fairwayfern.com', x + 44 * k, H - 130 * k, 472 * k, k, { c: G, wt: 700, s: 17 * k, ls: 0.12 })] }; } });

/* Fall leaf removal: a backlit maple, the headline on the dark trees, a stamp badge and numbered inclusions over the lawn */
addC({ id: 'tr-fall-leaf-removal', name: 'Fall leaf removal special', size: 'story', style: 'serif', cats: ['sale', 'holiday'],
  tags: ['lawn care', 'landscaping', 'fall', 'autumn', 'leaf removal', 'cleanup', 'seasonal', 'local business', 'copper', 'discount'], brand: 'Copper Maple Grounds',
  build: (W, H) => { const k = W / 1080, x = 80 * k, CR = '#FBEBD3', CU = '#F0AE62';
    return { bg: '#6B3A17', layers: [BLEED('photo', 'trades-26', W, H),
      SCRIM('shade-top', 0, 0, W, 360 * k, '#1E0F05', 'up', 0, 0.55),
      SCRIM('shade-left', 0, 0, 760 * k, H, '#120A04', 'left', 0, 0.55),
      SCRIM('shade-foot', 0, H - 860 * k, W, 860 * k, '#140A03', 'down', 0, 0.94),
      CAPS('label', 'Copper Maple Grounds', x, 120 * k, 600 * k, k, { c: CR, wt: 700 }),
      CAPS('label-r', 'Est. 2009', W - x - 300 * k, 120 * k, 300 * k, k, { c: CR, wt: 600, al: 'right' }),
      T('head', 'Leave the\nleaves\nto us.', x - 4 * k, 470 * k, 640 * k, { s: 136 * k, f: 'Fraunces', wt: 600, c: '#FFFFFF', lh: 0.95, ls: -0.02, name: 'Headline' }),
      T('line', 'One visit. A clear lawn\nby the weekend.', x, 880 * k, 560 * k, { s: 36 * k, f: 'Fraunces', wt: 600, it: true, c: CU, lh: 1.2, name: 'Line' }),
      part('badge', { x: x, y: 1040 * k, w: 230 * k, art: 'scallop-stamp', ring: 'FALL LEAF REMOVAL • BOOK BY NOV 15 • ', center: '20%\nOFF', colors: [CU, '#1A0C04'], ink: '#1A0C04', rs: 19, cs: 54, cf: 'Fraunces', cw: 600, rot: -6 }),
      LIST('inc', ['Full yard raked, blown and bagged', 'Gutters and beds cleared', 'Haul away included, always'], x, H - 600 * k, W - 2 * x, k, { c: CR, nc: CU, s: 30 * k, gap: 78 * k }),
      BTN('cta', 'Book a free quote  ·  (555) 018-4471', x, H - 330 * k, W - 2 * x, 96 * k, { outline: 2 * k, c: CR, s: 26 * k, f: 'Inter', wt: 600, ls: 0.08, radius: 0 }),
      CAPS('url', 'coppermaplegrounds.com', 0, H - 190 * k, W, k, { c: CR, al: 'center', op: 0.8 })] }; } });

/* Memorial Day patio sale: a paver patio at dusk, a serif in the sky above the string lights, the offer on the pavers */
addC({ id: 'tr-memorial-day-patio', name: 'Memorial Day patio sale', size: 'ig-post', style: 'luxury', cats: ['sale', 'holiday'],
  tags: ['landscaping', 'patio', 'pavers', 'fire pit', 'hardscape', 'memorial day', 'summer', 'outdoor living', 'local business', 'dusk'], brand: 'Stonecrest Outdoor Living',
  build: (W, H) => { const k = W / 1080, x = 70 * k, CR = '#F4EBDC', GOLD = '#EBC07C';
    return { bg: '#1C2333', layers: [BLEED('photo', 'trades-27', W, H),
      SCRIM('shade-top', 0, 0, W, 300 * k, '#0B1020', 'up', 0, 0.6),
      SCRIM('shade-foot', 0, H - 460 * k, W, 460 * k, '#08090D', 'down', 0, 0.88),
      SCRIM('shade-left', 0, H - 460 * k, 640 * k, 460 * k, '#08090D', 'left', 0, 0.5),
      CAPS('label', 'Stonecrest  ·  Memorial Day', x, 62 * k, 600 * k, k, { c: GOLD, wt: 700, s: 18 * k }),
      T('head', 'Summer starts out here.', x - 3 * k, 94 * k, W - 2 * x, { s: 80 * k, f: 'Cormorant Garamond', wt: 600, c: '#FFFFFF', ls: -0.01, name: 'Headline' }),
      CAPS('kicker', 'The patio sale', x, H - 400 * k, 500 * k, k, { c: GOLD, wt: 700, s: 18 * k }),
      T('offer', '$1,000 off', x - 3 * k, H - 368 * k, 520 * k, { s: 96 * k, f: 'Cormorant Garamond', wt: 600, it: true, c: '#FFFFFF', name: 'Offer' }),
      T('line', 'any paver patio over 300 sq ft,\ndesigned and booked by May 31.', x, H - 252 * k, 520 * k, { s: 23 * k, f: 'Inter', c: CR, lh: 1.5, op: 0.9, name: 'Line' }),
      FOOT('foot', 'Patios · fire pits · lighting', 'stonecrestoutdoor.com  ·  (555) 017-3390', x, H - 112 * k, W - 2 * x, k, { c: CR, s: 17 * k })] }; } });

/* ---------- House cleaning ---------- */
/* Spring cleaning: a sunlit room, the type on the bare white wall, a numbered checklist and a paper footer */
addC({ id: 'tr-spring-cleaning-special', name: 'Spring cleaning special', size: 'ig-portrait', style: 'editorial', cats: ['sale'],
  tags: ['house cleaning', 'cleaning service', 'spring cleaning', 'deep clean', 'maid service', 'home', 'local business', 'checklist', 'bright'], brand: 'Linen & Light',
  build: (W, H) => { const k = W / 1080, x = 72 * k, INK = '#1F2A33', P = '#FAF8F3', ACC = '#A8743F';
    return { bg: P, layers: [BLEED('photo', 'trades-28', W, H),
      CAPS('label', 'Linen & Light  ·  Home care', x, 88 * k, 520 * k, k, { c: ACC, wt: 700, s: 18 * k }),
      T('head', 'Spring\ncleaning,\ndone properly.', x - 3 * k, 128 * k, 640 * k, { s: 84 * k, f: 'Bodoni Moda', wt: 500, c: INK, lh: 1.02, ls: -0.01, name: 'Headline' }),
      T('offer', '$50 off your first deep clean', x, 416 * k, 520 * k, { s: 34 * k, f: 'Bodoni Moda', wt: 500, c: ACC, name: 'Offer' }),
      LINE('rule', x, 482 * k, 56 * k, INK, 1.5 * k, { op: 0.5, name: 'Rule' }),
      LIST('list', ['Baseboards and blinds', 'Inside the oven', 'Windows, inside', 'Behind the sofa'], x, 512 * k, 300 * k, k, { c: INK, nc: ACC, s: 21 * k, gap: 54 * k, indent: 48 * k, ruleOp: 0.18 }),
      R('foot-bg', 0, H - 130 * k, W, 130 * k, P, { name: 'Footer' }),
      CAPS('foot-l', '(555) 016-7720', x, H - 78 * k, 400 * k, k, { c: INK, wt: 700, s: 18 * k, ls: 0.14 }),
      CAPS('foot-m', 'Booking through May 31', 0, H - 78 * k, W, k, { c: ACC, wt: 600, s: 16 * k, ls: 0.16, al: 'center' }),
      CAPS('foot-r', 'linenandlight.com', W - x - 400 * k, H - 78 * k, 400 * k, k, { c: INK, wt: 700, s: 18 * k, ls: 0.14, al: 'right' })] }; } });

/* New Year deep clean: eco products on marble, a deep green serif on the wall and a round seal */
addC({ id: 'tr-new-year-deep-clean', name: 'New Year deep clean', size: 'ig-post', style: 'organic', cats: ['sale', 'holiday'],
  tags: ['house cleaning', 'cleaning service', 'new year', 'january', 'deep clean', 'eco', 'plant based', 'non toxic', 'local business', 'eucalyptus', 'marble'], brand: 'Juniper Clean Co.',
  build: (W, H) => { const k = W / 1080, x = 72 * k, G = '#24412F', SAGE = '#DCE6D8';
    return { bg: '#EEEDE8', layers: [BLEED('photo', 'trades-29', W, H),
      CAPS('label', 'Juniper Clean Co.  ·  New Year', x, 78 * k, 600 * k, k, { c: G, wt: 700, s: 18 * k }),
      T('head', 'A clean slate\nfor the new year.', x - 3 * k, 116 * k, 700 * k, { s: 70 * k, f: 'Fraunces', wt: 600, c: G, lh: 1.04, ls: -0.02, name: 'Headline' }),
      T('line', 'Deep cleans with plant-based\nproducts only. All of January.', x, 290 * k, 560 * k, { s: 24 * k, f: 'Inter', c: G, lh: 1.5, op: 0.85, name: 'Line' }),
      SEAL('seal', x, 420 * k, 220 * k, 'Plant based  •  Non toxic  •  Pet safe  •  ', '25%\noff', { bg: G, ink: SAGE, rs: 17, cs: 66, rot: -8 }),
      R('foot-bg', 0, H - 110 * k, W, 110 * k, G, { name: 'Footer' }),
      CAPS('foot-l', 'Book your January clean', x, H - 66 * k, 500 * k, k, { c: SAGE, wt: 700, s: 17 * k }),
      CAPS('foot-r', 'juniperclean.co  ·  (555) 012-9054', W - x - 600 * k, H - 66 * k, 600 * k, k, { c: SAGE, wt: 600, s: 17 * k, ls: 0.14, al: 'right' })] }; } });

/* Move-out clean flyer: the empty flat and the boxes by the door, a white panel, the guarantee seal riding the seam */
addC({ id: 'tr-move-out-clean-flyer', name: 'Move-out cleaning flyer', size: 'a5', style: 'minimal', cats: ['sale', 'real-estate'],
  tags: ['house cleaning', 'move out', 'move-out cleaning', 'end of tenancy', 'deposit back', 'guarantee', 'moving', 'rental', 'apartment', 'local business', 'flyer', 'print'], brand: 'Keyturn Cleaning',
  build: (W, H) => { const k = W / 1080, x = 80 * k, top = H * 0.48, INK = '#1C2430', BL = '#2E5B8A';
    return { bg: '#FFFFFF', layers: [PIMG('photo', 'trades-30', 0, 0, W, top, { crop: COVER(W, top, 933 / 1400, 0.5, 0.45) }),
      R('panel', 0, top, W, H - top, '#FFFFFF', { name: 'Panel' }),
      SEAL('seal', W - x - 260 * k, top - 130 * k, 260 * k, 'Deposit back guarantee  •  Deposit back  •  ', '100%', { bg: BL, ink: '#FFFFFF', rs: 18, cs: 58, cf: 'Inter Tight', cw: 800 }),
      CAPS('label', 'Keyturn Cleaning  ·  Move-out', x, top + 64 * k, 560 * k, k, { c: BL, wt: 700, s: 18 * k }),
      T('head', 'Moving out?\nGet the deposit back.', x - 3 * k, top + 104 * k, W - 2 * x, { s: 70 * k, f: 'Inter Tight', wt: 800, c: INK, lh: 1.04, ls: -0.03, name: 'Headline' }),
      T('line', 'A landlord-ready clean, top to bottom. If your inspection\nflags anything we cleaned, we come back for free.', x, top + 270 * k, W - 2 * x, { s: 23 * k, f: 'Inter', c: INK, lh: 1.5, op: 0.8, name: 'Line' }),
      LIST('list', ['Kitchen, oven and fridge, inside', 'Bathrooms scrubbed and descaled', 'Floors, walls and baseboards', 'Windows and tracks'], x, top + 380 * k, W - 2 * x, k, { c: INK, nc: BL, s: 25 * k, gap: 60 * k, ruleOp: 0.15 }),
      R('foot-bg', 0, H - 140 * k, W, 140 * k, INK, { name: 'Footer' }),
      T('phone', '(555) 019-3348', x, H - 100 * k, 500 * k, { s: 38 * k, f: 'Inter Tight', wt: 800, c: '#FFFFFF', name: 'Phone' }),
      CAPS('url', 'keyturnclean.com  ·  Free quote in 60 seconds', W - x - 560 * k, H - 86 * k, 560 * k, k, { c: '#FFFFFF', wt: 600, s: 16 * k, ls: 0.12, al: 'right' })] }; } });

/* ---------- Auto repair ---------- */
/* Auto shop grand opening: a car on a lift, the brand on the dark wall, a big "Now open." and three offers on the floor */
addC({ id: 'tr-auto-shop-grand-opening', name: 'Auto repair grand opening', size: 'story', style: 'tech', cats: ['launch', 'event'],
  tags: ['auto repair', 'mechanic', 'garage', 'car service', 'grand opening', 'new location', 'now open', 'local business', 'workshop', 'dark'], brand: 'Northline Auto Works',
  build: (W, H) => { const k = W / 1080, x = 80 * k, ICE = '#9FD4FF', WH = '#F4F7FA';
    return { bg: '#0D1116', layers: [BLEED('photo', 'trades-31', W, H),
      SCRIM('shade-foot', 0, H - 940 * k, W, 940 * k, '#05080C', 'down', 0, 0.96),
      CAPS('label', 'Northline Auto Works', x, 330 * k, 460 * k, k, { c: WH, wt: 700, s: 22 * k }),
      LINE('rule-top', x, 376 * k, 64 * k, ICE, 2 * k, { name: 'Rule' }),
      CAPS('kicker', 'Grand opening', x, 404 * k, 440 * k, k, { c: ICE, wt: 600, s: 20 * k }),
      T('date', 'Saturday, May 9\n8 am to 4 pm', x, 444 * k, 420 * k, { s: 30 * k, f: 'Inter', wt: 400, c: WH, lh: 1.4, op: 0.85, name: 'Date' }),
      T('head', 'Now open.', x - 6 * k, H - 700 * k, W - 2 * x, { s: 150 * k, f: 'Inter Tight', wt: 600, c: WH, ls: -0.05, name: 'Headline' }),
      T('line', 'Honest repairs in a shop you could eat off the floor of.', x, H - 520 * k, W - 2 * x, { s: 27 * k, f: 'Inter', c: WH, op: 0.8, name: 'Line' }),
      LIST('offers', ['Free 27-point inspection', '20% off labor through June', 'Loaner cars on request'], x, H - 450 * k, W - 2 * x, k, { c: WH, nc: ICE, s: 30 * k, gap: 74 * k, ruleOp: 0.22 }),
      CAPS('foot-l', '1180 Foundry Road', x, H - 160 * k, 440 * k, k, { c: WH, wt: 600, s: 19 * k, ls: 0.16 }),
      CAPS('foot-r', 'northlineauto.com  ·  (555) 014-6612', W - x - 560 * k, H - 160 * k, 560 * k, k, { c: ICE, wt: 600, s: 19 * k, ls: 0.12, al: 'right' })] }; } });

/* Oil change deal: golden oil on black, the offer in the empty dark, a big gold price */
addC({ id: 'tr-oil-change-deal', name: 'Oil change deal', size: 'ig-post', style: 'luxury', cats: ['sale'],
  tags: ['auto repair', 'oil change', 'synthetic oil', 'car service', 'mechanic', 'deal', 'price', 'local business', 'gold', 'black'], brand: 'Ridgeway Motor Care',
  build: (W, H) => { const k = W / 1080, x = 72 * k, GOLD = '#E9B949', WH = '#F5EFE2';
    return { bg: '#050505', layers: [BLEED('photo', 'trades-32', W, H),
      CAPS('label', 'Ridgeway Motor Care', x, 76 * k, 500 * k, k, { c: GOLD, wt: 700, s: 18 * k }),
      T('head', 'Full synthetic\noil change.', x - 3 * k, 120 * k, 520 * k, { s: 64 * k, f: 'Bodoni Moda', wt: 500, c: WH, lh: 1.06, name: 'Headline' }),
      T('inc', 'UP TO 5 QT  ·  NEW FILTER\nFLUID TOP-OFF  ·  TIRE CHECK\nIN AND OUT IN 20 MINUTES', x, 290 * k, 480 * k, { s: 17 * k, f: 'Space Mono', wt: 400, c: WH, lh: 1.8, op: 0.8, name: 'Included' }),
      T('price', '$39', x - 8 * k, H - 470 * k, 420 * k, { s: 250 * k, f: 'Bodoni Moda', wt: 500, c: GOLD, ls: -0.03, name: 'Price' }),
      T('cents', '.99', x + 352 * k, H - 438 * k, 160 * k, { s: 84 * k, f: 'Bodoni Moda', wt: 500, c: GOLD, name: 'Price cents' }),
      T('was', 'Usually $69. All of March.', x, H - 190 * k, 480 * k, { s: 22 * k, f: 'Inter', c: WH, op: 0.8, name: 'Line' }),
      FOOT('foot', '(555) 015-0391', 'ridgewaymotor.com', x, H - 116 * k, W - 2 * x, k, { c: GOLD, ruleOp: 0.5, s: 17 * k })] }; } });

/* Winter tires: a tire on fresh snow under a night sky, the deadline as the hook, a thin round seal */
addC({ id: 'tr-winter-tire-swap', name: 'Winter tire swap', size: 'ig-portrait', style: 'minimal', cats: ['sale', 'holiday'],
  tags: ['auto repair', 'tires', 'tyres', 'winter tires', 'tire swap', 'snow', 'winter', 'seasonal', 'local business', 'blue'], brand: 'Halden Tire & Service',
  build: (W, H) => { const k = W / 1080, x = 72 * k, WH = '#FFFFFF', ICE = '#CFE6FF', NV = '#0E2236';
    return { bg: '#1E3550', layers: [BLEED('photo', 'trades-33', W, H),
      SCRIM('shade-top', 0, 0, W, 420 * k, '#071425', 'up', 0, 0.6),
      CAPS('label', 'Halden Tire & Service', x, 70 * k, 600 * k, k, { c: ICE, wt: 700, s: 18 * k }),
      T('head', 'Beat the first snow.', x - 4 * k, 104 * k, W - 2 * x, { s: 96 * k, f: 'Inter Tight', wt: 800, c: WH, ls: -0.045, name: 'Headline' }),
      T('line', 'Winter tire swap,\nbalanced and torqued.\nYour summer set\nstored until spring.', x, 420 * k, 420 * k, { s: 27 * k, f: 'Inter', c: ICE, lh: 1.45, name: 'Line' }),
      SEAL('seal', x, 630 * k, 250 * k, 'Book before December 15  •  ', '$79', { ink: WH, rs: 24, cs: 72, cf: 'Inter Tight', cw: 800 }),
      SCRIM('shade-foot', 0, H - 330 * k, W, 190 * k, '#071425', 'down', 0, 0.9),
      R('foot-bg', 0, H - 140 * k, W, 140 * k, 'rgba(7,20,37,0.9)', { name: 'Footer' }),
      LINE('foot-rule', x, H - 140 * k, W - 2 * x, ICE, 1.5 * k, { op: 0.35, name: 'Rule' }),
      CAPS('foot-l', 'haldentire.com', x, H - 86 * k, 500 * k, k, { c: WH, wt: 700, s: 24 * k, ls: 0.16 }),
      CAPS('foot-r', '(555) 011-8870', W - x - 500 * k, H - 86 * k, 500 * k, k, { c: ICE, wt: 700, s: 24 * k, ls: 0.16, al: 'right' })] }; } });

/* ---------- Pest control ---------- */
/* Fourth of July mosquito season: a lantern-lit table at dusk, a serif promise in the sky, the price on the lawn */
addC({ id: 'tr-mosquito-fourth-of-july', name: 'Mosquito season, Fourth of July', size: 'story', style: 'serif', cats: ['sale', 'holiday'],
  tags: ['pest control', 'mosquito', 'mosquito control', 'fourth of july', 'independence day', 'summer', 'backyard', 'local business', 'dusk', 'bbq'], brand: 'Greenway Pest & Mosquito',
  build: (W, H) => { const k = W / 1080, x = 80 * k, CR = '#FFF3DE', AMB = '#F2B55C';
    return { bg: '#1A2430', layers: [BLEED('photo', 'trades-34', W, H),
      R('shade-top', 0, 0, W, 1000 * k, L.lin(['rgba(8,13,21,0.9)', 'rgba(8,13,21,0.86)', 'rgba(8,13,21,0.78)', 'rgba(8,13,21,0.45)', 'rgba(8,13,21,0)'], 90), { name: 'Shade' }),
      SCRIM('shade-foot', 0, H - 820 * k, W, 820 * k, '#070B0A', 'down', 0, 0.94),
      SCRIM('shade-left', 0, H - 820 * k, 760 * k, 820 * k, '#070B0A', 'left', 0, 0.55),
      CAPS('label', 'Greenway Pest & Mosquito', x, 150 * k, 700 * k, k, { c: CR, wt: 700, s: 22 * k }),
      LINE('rule', x, 198 * k, 64 * k, AMB, 2.5 * k, { name: 'Rule' }),
      CAPS('kicker', 'Ready for the Fourth', x, 232 * k, 600 * k, k, { c: AMB, wt: 700, s: 24 * k }),
      T('head', 'Take back\nthe backyard.', x - 4 * k, 284 * k, W - 2 * x, { s: 128 * k, f: 'Fraunces', wt: 600, it: true, c: '#FFFFFF', lh: 0.98, ls: -0.02, name: 'Headline' }),
      T('line', 'One barrier treatment keeps the yard\nbite free for up to 21 days. Just in\ntime for the fireworks.', x, 570 * k, W - 2 * x, { s: 34 * k, f: 'Inter', wt: 500, c: CR, lh: 1.42, name: 'Line', shadow: { color: 'rgba(0,0,0,.55)', blur: 16, x: 0, y: 2 } }),
      CAPS('offer-label', 'New this summer', x, H - 540 * k, 600 * k, k, { c: AMB, wt: 700, s: 22 * k }),
      T('offer', 'First treatment $49', x - 3 * k, H - 504 * k, 760 * k, { s: 72 * k, f: 'Fraunces', wt: 600, c: '#FFFFFF', name: 'Offer' }),
      T('offer-note', 'Book by July 1  ·  Kid and pet safe once dry', x, H - 400 * k, 760 * k, { s: 28 * k, f: 'Inter', wt: 500, c: CR, name: 'Offer note' }),
      BTN('cta', 'Call (555) 012-4417', x, H - 320 * k, 520 * k, 96 * k, { bg: AMB, c: '#1A1206', s: 30 * k, f: 'Inter', wt: 700, ls: 0.04, radius: 0 }),
      CAPS('url', 'greenwaypest.com', x, H - 182 * k, 600 * k, k, { c: CR, wt: 700, s: 22 * k })] }; } });

/* New customer offer: a technician at the foundation, a deep panel with a big $100 and three promises */
addC({ id: 'tr-pest-new-customer', name: 'Pest control new customer offer', size: 'ig-post', style: 'corporate', cats: ['sale'],
  tags: ['pest control', 'exterminator', 'new customer', 'first year', 'inspection', 'home protection', 'local business', 'discount'], brand: 'Sentinel Home Pest',
  build: (W, H) => { const k = W / 1080, x = 64 * k, pw = 470 * k, NV = '#16303A', MINT = '#BFE3C8', WH = '#F2F6F4';
    return { bg: NV, layers: [PIMG('photo', 'trades-35', pw, 0, W - pw, H, { crop: COVER(W - pw, H, 1, 0.62, 0.5) }),
      R('panel', 0, 0, pw, H, NV, { name: 'Panel' }),
      ICON('icon', 'lucide:shield-check', x, 70 * k, 52 * k, MINT, { sw: 1.6 }),
      CAPS('label', 'Sentinel Home Pest', x, 148 * k, pw - 2 * x, k, { c: WH, wt: 700, s: 18 * k }),
      CAPS('kicker', 'New customers', x, 290 * k, pw - 2 * x, k, { c: MINT, wt: 700, s: 18 * k }),
      T('amount', '$100', x - 6 * k, 320 * k, pw - x, { s: 150 * k, f: 'Inter Tight', wt: 800, c: WH, ls: -0.05, name: 'Offer' }),
      T('head', 'off your first\nyear of protection.', x, 494 * k, pw - 2 * x, { s: 34 * k, f: 'Inter Tight', wt: 600, c: WH, lh: 1.18, ls: -0.01, name: 'Headline' }),
      LIST('list', ['Free home inspection', 'Quarterly visits', 'Free re-treats'], x, 640 * k, pw - 2 * x, k, { c: WH, nc: MINT, s: 22 * k, gap: 58 * k, indent: 52 * k, ruleOp: 0.2 }),
      CAPS('phone', '(555) 016-2203', x, H - 130 * k, pw - 2 * x, k, { c: WH, wt: 700, s: 22 * k, ls: 0.1 }),
      CAPS('url', 'sentinelhomepest.com', x, H - 90 * k, pw - 2 * x, k, { c: MINT, wt: 600, s: 16 * k, ls: 0.12 })] }; } });

/* ---------- Painting ---------- */
/* Exterior painting summer sale flyer: a white editorial column and the painter rolling navy, full height */
addC({ id: 'tr-exterior-painting-summer', name: 'Exterior painting summer sale', size: 'letter', style: 'editorial', cats: ['sale'],
  tags: ['painting', 'house painting', 'exterior painting', 'painters', 'summer sale', 'navy', 'curb appeal', 'local business', 'flyer', 'print'], brand: 'Harbor & Hue Painting',
  build: (W, H) => { const k = W / 1080, x = 66 * k, cw = W * 0.5, NV = '#1B2A44', P = '#FFFFFF', RED = '#B8432C', iw = cw - x - 56 * k;
    return { bg: P, layers: [PIMG('photo', 'trades-36', cw, 0, W - cw, H, { crop: COVER(W - cw, H, P23, 0.6, 0.5) }),
      CAPS('label', 'Harbor & Hue Painting', x, 78 * k, iw, k, { c: NV, wt: 700, s: 21 * k, ls: 0.24 }),
      LINE('rule', x, 122 * k, 56 * k, RED, 2.5 * k, { name: 'Rule' }),
      CAPS('kicker', 'The summer sale', x, 214 * k, iw, k, { c: RED, wt: 700, s: 22 * k, ls: 0.24 }),
      T('head', 'A fresh\nface for\nthe house.', x - 4 * k, 254 * k, iw, { s: 100 * k, f: 'Fraunces', wt: 600, c: NV, lh: 0.98, ls: -0.025, name: 'Headline' }),
      T('pct', '15% off', x - 6 * k, 582 * k, iw, { s: 146 * k, f: 'Fraunces', wt: 600, it: true, c: RED, lh: 1.0, ls: -0.03, name: 'Offer' }),
      T('line', 'Every exterior booked by\nJune 30. Full prep, two coats,\ntrim and doors included.', x, 760 * k, iw, { s: 27 * k, f: 'Inter', c: NV, lh: 1.45, name: 'Line' }),
      LIST('list', ['Free color consult', 'Five-year warranty', 'Done in a week'], x, 920 * k, iw, k, { c: NV, nc: RED, s: 28 * k, gap: 66 * k, indent: 56 * k, ruleOp: 0.2 }),
      LINE('foot-rule', x, H - 222 * k, iw, NV, 1.5 * k, { op: 0.3, name: 'Rule' }),
      T('phone', '(555) 013-7705', x, H - 196 * k, iw, { s: 50 * k, f: 'Fraunces', wt: 600, c: NV, name: 'Phone' }),
      CAPS('url', 'harborandhue.com', x, H - 116 * k, iw, k, { c: NV, wt: 700, s: 21 * k, ls: 0.18 })] }; } });

/* Painting company new location: paint tins in soft light, the news on the bare wall, the address on the drop cloth */
addC({ id: 'tr-painting-new-location', name: 'Painting company new location', size: 'ig-post', style: 'serif', cats: ['launch'],
  tags: ['painting', 'painters', 'interior painting', 'paint', 'new location', 'now open', 'grand opening', 'color consult', 'local business', 'terracotta', 'sage'], brand: 'Terra & Sage Painting Co.',
  build: (W, H) => { const k = W / 1080, x = 72 * k, BR = '#3B2418', TC = '#A9472B', CR = '#F6EEE3', cy = H - 262 * k;
    return { bg: '#E9E2D8', layers: [BLEED('photo', 'trades-37', W, H),
      CAPS('label', 'Terra & Sage Painting Co.', x, 72 * k, 640 * k, k, { c: BR, wt: 700, s: 21 * k, ls: 0.24 }),
      RR('kicker-bg', x, 124 * k, 214 * k, 46 * k, 23 * k, TC, { name: 'Tag' }),
      CAPS('kicker', 'New studio', x, 135 * k, 214 * k, k, { c: '#FFFFFF', wt: 700, s: 20 * k, ls: 0.22, al: 'center' }),
      T('head', 'Now open on\nLarch Avenue.', x - 3 * k, 190 * k, 720 * k, { s: 92 * k, f: 'Cormorant Garamond', wt: 600, c: BR, lh: 1.0, ls: -0.01, name: 'Headline' }),
      T('line', 'Come in for a free color consultation,\nall of December. Coffee is on us.', x, 400 * k, 600 * k, { s: 27 * k, f: 'Inter', wt: 500, c: BR, lh: 1.45, name: 'Line' }),
      R('card', x, cy, 340 * k, 190 * k, BR, { name: 'Address card', shadow: { color: 'rgba(40,22,12,.28)', blur: 30, x: 0, y: 10 } }),
      LINE('card-rule', x + 30 * k, cy + 30 * k, 40 * k, '#E58A63', 2.5 * k, { name: 'Rule' }),
      T('addr', '62 Larch Avenue', x + 28 * k, cy + 46 * k, 290 * k, { s: 38 * k, f: 'Cormorant Garamond', wt: 600, c: CR, name: 'Address' }),
      CAPS('url', 'terraandsage.com', x + 30 * k, cy + 106 * k, 290 * k, k, { c: CR, wt: 700, s: 20 * k, ls: 0.12 }),
      CAPS('phone', '(555) 018-2260', x + 30 * k, cy + 140 * k, 290 * k, k, { c: CR, wt: 600, s: 20 * k, ls: 0.12 })] }; } });

module.exports = {};
