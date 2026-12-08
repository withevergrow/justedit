/* Campaign posters for heating, cooling and plumbing companies: seasonal tune-ups, holiday specials, emergency lines,
   financing, new locations and first-visit offers for local businesses. Brands, phone numbers and web addresses are
   invented. Photos are campaign-trades (scripts/stock-plan-trades.js). */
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
    right ? CAPS(id + '-r', right, x + w * 0.38, y + 24 * k, w * 0.62, k, { s, c, ls: 0.16, wt: o.wt || 600, al: 'right' }) : null];
}
/* Numbered details: a mono number over a short line, laid out in columns (dir 'row') or as a list (dir 'col') */
function NUMS(id, items, x, y, w, k, o) {
  o = o || {};
  const c = o.c || '#FFFFFF', nc = o.nc || c, s = o.s || 22 * k, gap = o.gap || 24 * k;
  if (o.dir === 'col') {
    const step = o.step || s * 1.8;
    return items.map((t, i) => [T(id + '-n' + i, String(i + 1).padStart(2, '0'), x, y + i * step + s * 0.12, 60 * k, { s: s * 0.78, f: 'Space Mono', wt: 700, c: nc, name: 'Number' }),
      T(id + '-t' + i, t, x + 58 * k, y + i * step, w - 58 * k, { s, f: o.f || 'Inter', wt: o.wt || 500, c, name: 'Detail' })]);
  }
  const cw = (w - gap * (items.length - 1)) / items.length;
  return items.map((t, i) => [T(id + '-n' + i, String(i + 1).padStart(2, '0'), x + i * (cw + gap), y, cw, { s: s * 0.82, f: 'Space Mono', wt: 700, c: nc, al: o.al || 'left', name: 'Number' }),
    T(id + '-t' + i, t, x + i * (cw + gap), y + s * 1.45, cw, { s, f: o.f || 'Inter', wt: o.wt || 500, c, lh: 1.32, al: o.al || 'left', name: 'Detail' })]);
}

/* ================= Heating and cooling ================= */

/* Summer AC tune-up: a big serif line in the open sky, a white offer card with a numbered checklist and a navy call bar */
addC({ id: 'tr-hvac-summer-tuneup', name: 'AC tune-up summer sale', size: 'ig-portrait', style: 'editorial', cats: ['sale', 'campaign'],
  tags: ['hvac', 'air conditioning', 'ac tune-up', 'summer', 'sale', 'discount', 'heating and cooling', 'local business', 'serif'], brand: 'Northgate Heating & Air',
  build: (W, H) => { const k = W / 1080, x = 72 * k, NAVY = '#0C2748';
    const cy = 836 * k, cw = 520 * k;
    return { bg: '#2E7FD6', layers: [BLEED('photo', 'trades-01', W, H),
      SCRIM('shade-top', 0, 0, W, 560 * k, '#0A3570', 'up', 0, 0.38),
      CAPS('label', 'Northgate Heating & Air', x, 84 * k, 640 * k, k, { wt: 700 }),
      LINE('rule', x, 124 * k, 64 * k, '#FFFFFF', 2 * k, { name: 'Rule' }),
      T('line', 'A spring check now beats a breakdown in July.', x, 148 * k, 560 * k, { s: 24 * k, f: 'Inter', wt: 500, c: '#FFFFFF', op: 0.92, name: 'Line' }),
      T('head', 'Cool\nbefore\nthe heat.', x - 4 * k, 196 * k, 640 * k, { s: 164 * k, f: 'Instrument Serif', wt: 400, c: '#FFFFFF', lh: 0.9, ls: -0.01, name: 'Headline' }),
      R('card', x, cy, cw, 372 * k, '#FFFFFF', { name: 'Offer card', shadow: { color: 'rgba(6,24,48,.22)', blur: 40, x: 0, y: 16 } }),
      CAPS('card-label', 'Summer AC tune-up', x + 36 * k, cy + 34 * k, cw - 72 * k, k, { s: 17 * k, c: NAVY, wt: 700, ls: 0.22 }),
      T('price', '$89', x + 32 * k, cy + 62 * k, 230 * k, { s: 112 * k, f: 'Inter Tight', wt: 800, c: NAVY, lh: 1.0, ls: -0.04, name: 'Price' }),
      T('was', 'Regularly $149\nBook by June 30', x + 262 * k, cy + 84 * k, 230 * k, { s: 21 * k, f: 'Inter', wt: 500, c: NAVY, lh: 1.45, op: 0.7, name: 'Offer note' }),
      LINE('card-rule', x + 36 * k, cy + 196 * k, cw - 72 * k, NAVY, 1.5 * k, { op: 0.18, name: 'Rule' }),
      NUMS('list', ['Coil and condenser clean', 'Refrigerant and pressure check', '21-point safety inspection'], x + 36 * k, cy + 218 * k, cw - 72 * k, k, { dir: 'col', s: 21 * k, step: 38 * k, c: NAVY, nc: '#D08A12' }),
      R('bar', x, cy + 372 * k, cw, 62 * k, NAVY, { name: 'Call bar' }),
      CAPS('call', '(555) 214-0189  ·  northgateair.com', x, cy + 392 * k, cw, k, { s: 18 * k, al: 'center', ls: 0.14, wt: 700 })] }; } });

/* Holiday furnace check: warm italic serif up top, the glowing thermostat left alone, a price block and three numbered checks */
addC({ id: 'tr-hvac-holiday-furnace', name: 'Furnace check before the holidays', size: 'story', style: 'serif', cats: ['holiday', 'christmas', 'sale'],
  tags: ['hvac', 'furnace', 'heating', 'winter', 'holiday special', 'christmas', 'thermostat', 'local business', 'warm'], brand: 'Ember & Pine Heating',
  build: (W, H) => { const k = W / 1080, x = 84 * k, CREAM = '#F6E8D0', AMBER = '#F0A752';
    const py = 1150 * k;
    return { bg: '#1A120C', layers: [BLEED('photo', 'trades-02', W, H),
      SCRIM('shade-top', 0, 0, W, 860 * k, '#0D0906', 'up', 0, 0.62), SCRIM('shade-foot', 0, 1000 * k, W, H - 1000 * k, '#0B0705', 'down', 0, 0.94),
      CAPS('label', 'Ember & Pine Heating', 0, 236 * k, W, k, { c: AMBER, wt: 700, al: 'center', s: 21 * k }),
      T('head', 'Warm by\nthe holidays.', 0, 290 * k, W, { s: 148 * k, f: 'Cormorant Garamond', wt: 500, it: true, c: CREAM, al: 'center', lh: 0.94, name: 'Headline' }),
      T('line', 'Have your furnace checked\nbefore the family arrives.', 0, 616 * k, W, { s: 31 * k, f: 'Inter', wt: 400, c: CREAM, al: 'center', lh: 1.45, op: 0.86, name: 'Line' }),
      CAPS('offer-label', 'Holiday furnace check', x, py, 600 * k, k, { c: AMBER, wt: 700 }),
      T('price', '$79', x - 6 * k, py + 30 * k, 360 * k, { s: 210 * k, f: 'Cormorant Garamond', wt: 600, c: CREAM, lh: 1.0, name: 'Price' }),
      T('was', 'Normally $139.\nBook by December 15.', 420 * k, py + 96 * k, 560 * k, { s: 30 * k, f: 'Inter', wt: 400, c: CREAM, lh: 1.45, op: 0.85, name: 'Offer note' }),
      LINE('rule', x, py + 268 * k, W - 2 * x, CREAM, 1.5 * k, { op: 0.35, name: 'Rule' }),
      NUMS('checks', ['Heat exchanger\ninspection', 'Carbon monoxide\nsafety test', 'New filter\nincluded'], x, py + 296 * k, W - 2 * x, k, { s: 25 * k, c: CREAM, nc: AMBER, gap: 36 * k }),
      FOOT('foot', '(555) 302-7714', 'emberandpine.com', x, py + 470 * k, W - 2 * x, k, { c: CREAM, s: 20 * k })] }; } });

/* 24/7 emergency line: a huge condensed 24/7 in the dusk sky, the promise and the number set low on the dark street */
addC({ id: 'tr-hvac-emergency-247', name: '24/7 emergency heating and cooling', size: 'ig-portrait', style: 'bold', cats: ['corporate', 'campaign'],
  tags: ['hvac', 'emergency', '24/7', 'no heat', 'no ac', 'technician', 'van', 'heating and cooling', 'local business', 'night'], brand: 'Ridgeway Air & Heat',
  build: (W, H) => { const k = W / 1080, x = 64 * k, SIG = '#FF6A3D';
    const big = BIG('big', '24/7', x - 6 * k, 166 * k, 470 * k, { f: 'Anton', c: '#FFFFFF', al: 'left', h: 300 * k, name: 'Headline number' });
    return { bg: '#141C2E', layers: [BLEED('photo', 'trades-03', W, H),
      SCRIM('shade-top', 0, 0, W, 620 * k, '#16203A', 'up', 0, 0.5), SCRIM('shade-foot', 0, 640 * k, W, H - 640 * k, '#07090F', 'down', 0, 0.88),
      CAPS('label', 'Ridgeway Air & Heat', x, 80 * k, 600 * k, k, { wt: 700 }),
      big,
      CAPS('sub', 'Emergency heating and cooling', x, big.y + big.h - 4 * k, 520 * k, k, { s: 19 * k, wt: 700, ls: 0.2 }),
      T('head', 'No heat\nat 2 AM?\nWe pick up.', x, 790 * k, 420 * k, { s: 64 * k, f: 'Inter Tight', wt: 800, c: '#FFFFFF', lh: 1.02, ls: -0.025, name: 'Headline' }),
      T('line', 'Licensed technicians on call\nevery night, weekend and\nholiday. No overtime fees.', x, 1002 * k, 340 * k, { s: 21 * k, f: 'Inter', wt: 400, c: '#FFFFFF', lh: 1.5, op: 0.82, name: 'Line' }),
      ICON('phone-ic', 'lucide:phone', x, 1150 * k, 46 * k, SIG, { sw: 2 }),
      T('phone', '(555) 247-0100', x + 62 * k, 1136 * k, 520 * k, { s: 56 * k, f: 'Inter Tight', wt: 800, c: SIG, ls: -0.02, name: 'Phone' }),
      FOOT('foot', 'ridgewayair.com', 'Lic. HV-55021', x, 1230 * k, 520 * k, k, { s: 17 * k })] }; } });

/* Mini split financing: a quiet Bodoni 0% on the plaster wall, the terms in italics, a stamp badge in the corner */
addC({ id: 'tr-hvac-minisplit-financing', name: 'Mini split 0% financing', size: 'ig-post', style: 'luxury', cats: ['sale', 'finance', 'campaign'],
  tags: ['hvac', 'mini split', 'ductless', 'financing', '0%', 'spring', 'install', 'promo', 'local business', 'minimal'], brand: 'Clearline Comfort',
  build: (W, H) => { const k = W / 1080, x = 240 * k, INK = '#3A2C22', CLAY = '#A65A33';
    return { bg: '#E9DDCB', layers: [BLEED('photo', 'trades-04', W, H),
      CAPS('label', 'Clearline Comfort  ·  Spring install event', x, 404 * k, 640 * k, k, { s: 17 * k, c: INK, wt: 700, ls: 0.22 }),
      T('zero', '0%', x - 10 * k, 446 * k, 440 * k, { s: 290 * k, f: 'Bodoni Moda', wt: 400, c: INK, lh: 1.0, ls: -0.02, name: 'Headline' }),
      T('apr', 'APR\nfor 18\nmonths', 676 * k, 520 * k, 200 * k, { s: 50 * k, f: 'Bodoni Moda', wt: 400, it: true, c: CLAY, lh: 1.02, name: 'Terms' }),
      LINE('rule', x, 790 * k, 560 * k, INK, 1.5 * k, { op: 0.4, name: 'Rule' }),
      T('line', 'Ductless mini splits, installed in a day.\nCool one room or the whole house.', x, 812 * k, 580 * k, { s: 23 * k, f: 'Inter', wt: 400, c: INK, lh: 1.5, name: 'Line' }),
      CAPS('cta', 'Free in-home quote  ·  (555) 640-2218', x, 904 * k, 600 * k, k, { s: 17 * k, c: INK, wt: 700, ls: 0.16 }),
      part('badge', { x: 60 * k, y: 48 * k, w: 210 * k, ring: 'SPRING EVENT • OFFER ENDS • ', center: 'MAY\n31', bg: CLAY, ink: '#F6EEE2', rs: 18, cs: 46, cf: 'Bodoni Moda', cw: 400, rot: -8 })] }; } });

/* Grand opening flyer (US Letter): the headline set on the storefront sign band, an info band with three numbered reasons to come */
addC({ id: 'tr-hvac-grand-opening', name: 'Heating and cooling grand opening flyer', size: 'letter', style: 'editorial', cats: ['launch', 'event', 'campaign'],
  tags: ['hvac', 'grand opening', 'new location', 'showroom', 'opening day', 'flyer', 'print', 'heating and cooling', 'local business'], brand: 'Fairhaven Heating & Cooling',
  build: (W, H) => { const k = W / 1080, Hv = H / k, x = 64 * k, PAPER = '#F5EFE5', INK = '#1C1B1A', BRASS = '#B8873E';
    const by = (Hv - 352) * k;
    return { bg: PAPER, layers: [BLEED('photo', 'trades-05', W, H),
      SCRIM('shade-top', 0, 0, W, 560 * k, '#0E0F12', 'up', 0, 0.45),
      CAPS('label', 'Fairhaven Heating & Cooling', 366 * k, 186 * k, 640 * k, k, { s: 18 * k, c: '#F2DDB7', wt: 700, ls: 0.3, al: 'right' }),
      T('head', 'Now open.', 366 * k, 206 * k, 640 * k, { s: 124 * k, f: 'Cormorant Garamond', wt: 600, c: '#FFFFFF', lh: 1.0, al: 'right', name: 'Headline' }),
      R('band', 0, by, W, H - by, PAPER, { name: 'Info band' }),
      CAPS('when', 'Grand opening  ·  Saturday, March 14  ·  9 am to 4 pm', x, by + 44 * k, W - 2 * x, k, { s: 17 * k, c: BRASS, wt: 700, ls: 0.2 }),
      T('line', 'Come see the new Millbrook showroom.', x, by + 78 * k, 760 * k, { s: 50 * k, f: 'Cormorant Garamond', wt: 600, c: INK, name: 'Line' }),
      NUMS('why', ['A free air filter for\nthe first 100 guests', 'Live heat pump demos\nevery hour', '$250 off any system\nbooked on the day'], x, by + 168 * k, W - 2 * x, k, { s: 21 * k, c: INK, nc: BRASS, gap: 40 * k }),
      FOOT('foot', '1880 Larkspur Avenue, Millbrook', 'fairhavenair.com  ·  (555) 388-1200', x, by + 282 * k, W - 2 * x, k, { c: INK, s: 16 * k, ruleOp: 0.3 }),
      part('badge', { x: W - 250 * k, y: by - 120 * k, w: 190 * k, ring: 'GRAND OPENING • MILLBROOK • ', center: 'MAR\n14', bg: BRASS, ink: '#FFFFFF', rs: 19, cs: 44, cf: 'Cormorant Garamond', cw: 700, rot: 8 })] }; } });

/* Thanksgiving and Black Friday: a paper card with a fine inner rule over the frosted coil; thanks first, then the plan offer */
addC({ id: 'tr-hvac-thankful-plan', name: 'Thanksgiving maintenance plan', size: 'ig-post', style: 'serif', cats: ['holiday', 'sale', 'campaign'],
  tags: ['hvac', 'thanksgiving', 'black friday', 'maintenance plan', 'membership', 'thank you', 'heating and cooling', 'local business', 'card'], brand: 'Silverline Heating & Air',
  build: (W, H) => { const k = W / 1080, INK = '#14243A', COPPER = '#A45C2C', cx = 190 * k, cyy = 140 * k, cw = 700 * k, ch = 800 * k;
    return { bg: '#C9D6E2', layers: [BLEED('photo', 'trades-06', W, H),
      FRAME('frame', 36 * k, 36 * k, W - 72 * k, H - 72 * k, '#FFFFFF', 1.5 * k, { op: 0.8, name: 'Frame' }),
      R('card', cx, cyy, cw, ch, '#FBF8F3', { name: 'Card', shadow: { color: 'rgba(20,36,58,.18)', blur: 50, x: 0, y: 18 } }),
      FRAME('card-rule', cx + 18 * k, cyy + 18 * k, cw - 36 * k, ch - 36 * k, INK, 1 * k, { op: 0.25, name: 'Inner rule' }),
      CAPS('label', 'Silverline Heating & Air', cx, cyy + 64 * k, cw, k, { s: 17 * k, c: INK, wt: 700, al: 'center', ls: 0.3 }),
      T('kicker', 'With thanks, this Thanksgiving', cx, cyy + 100 * k, cw, { s: 30 * k, f: 'Cormorant Garamond', wt: 500, it: true, c: COPPER, al: 'center', name: 'Kicker' }),
      T('head', 'Thankful\nfor you.', cx, cyy + 146 * k, cw, { s: 118 * k, f: 'Cormorant Garamond', wt: 600, c: INK, al: 'center', lh: 0.92, name: 'Headline' }),
      LINE('rule', W / 2 - 40 * k, cyy + 398 * k, 80 * k, COPPER, 2 * k, { name: 'Rule' }),
      CAPS('offer-label', 'Black Friday  ·  Comfort Club', cx, cyy + 426 * k, cw, k, { s: 17 * k, c: COPPER, wt: 700, al: 'center', ls: 0.24 }),
      T('price', '$99', cx, cyy + 452 * k, cw, { s: 96 * k, f: 'Cormorant Garamond', wt: 600, c: INK, al: 'center', lh: 1.0, name: 'Price' }),
      T('note', 'for your first year, normally $189', cx, cyy + 556 * k, cw, { s: 21 * k, f: 'Inter', wt: 400, c: INK, al: 'center', op: 0.75, name: 'Offer note' }),
      NUMS('perks', ['Two tune-ups\na year', 'Priority\nvisits', '15% off\nrepairs'], cx + 70 * k, cyy + 612 * k, cw - 140 * k, k, { s: 18 * k, c: INK, nc: COPPER, al: 'center', gap: 20 * k }),
      CAPS('cta', '(555) 726-4410  ·  silverlineair.com  ·  Ends Nov 30', cx, cyy + ch - 64 * k, cw, k, { s: 14 * k, c: INK, wt: 600, al: 'center', ls: 0.16 })] }; } });

/* ================= Plumbing ================= */

/* Leak detection: dark marble and one falling drop; a thin serif line, a large 15% and a quiet footer */
addC({ id: 'tr-plumb-leak-detection', name: 'Leak detection 15% off', size: 'story', style: 'luxury', cats: ['sale', 'campaign'],
  tags: ['plumbing', 'plumber', 'leak detection', 'drip', 'faucet', 'discount', '15% off', 'water', 'local business', 'dark', 'minimal'], brand: 'Blackstone Plumbing',
  build: (W, H) => { const k = W / 1080, x = 84 * k, STONE = '#EDE7DF', BRASS = '#C8A46A';
    return { bg: '#111214', layers: [BLEED('photo', 'trades-18', W, H),
      SCRIM('shade-foot', 0, 980 * k, W, H - 980 * k, '#08090A', 'down', 0, 0.92),
      CAPS('label', 'Blackstone Plumbing', x, 196 * k, 600 * k, k, { c: BRASS, wt: 700, s: 22 * k }),
      LINE('rule', x, 242 * k, 64 * k, BRASS, 2 * k, { name: 'Rule' }),
      T('head', 'Every drop\nadds up.', x - 6 * k, 272 * k, 800 * k, { s: 148 * k, f: 'Instrument Serif', wt: 400, c: STONE, lh: 0.94, name: 'Headline' }),
      T('pct', '15%', x - 12 * k, 930 * k, 560 * k, { s: 330 * k, f: 'Instrument Serif', wt: 400, c: STONE, lh: 1.0, ls: -0.02, name: 'Offer' }),
      T('pct-note', 'off leak detection', x, 1270 * k, 760 * k, { s: 64 * k, f: 'Instrument Serif', wt: 400, it: true, c: BRASS, lh: 1.0, name: 'Offer note' }),
      CAPS('pct-date', 'Through January 31', x, 1366 * k, 600 * k, k, { c: STONE, wt: 700, s: 22 * k, ls: 0.24 }),
      T('line', 'One drip a second wastes over 3,000 gallons\na year. We find hidden leaks without\nopening your walls.', x, 1440 * k, 800 * k, { s: 30 * k, f: 'Inter', wt: 400, c: STONE, lh: 1.45, op: 0.9, name: 'Line' }),
      FOOT('foot', '(555) 019-3378', 'blackstoneplumbing.com', x, 1662 * k, W - 2 * x, k, { c: STONE, s: 23 * k, wt: 700, ruleOp: 0.35 })] }; } });

/* First visit: navy type set straight on the pale cabinet door, a dashed code ticket, a teal badge on the dark floor */
addC({ id: 'tr-plumb-first-visit', name: 'Plumber first visit discount', size: 'ig-portrait', style: 'retail', cats: ['sale', 'campaign'],
  tags: ['plumbing', 'plumber', 'first visit', 'new customer', 'coupon', 'discount', 'repair', 'local business'], brand: 'Harbor & Sons Plumbing',
  build: (W, H) => { const k = W / 1080, x = 64 * k, NAVY = '#13263B', TEAL = '#1F7A76';
    return { bg: '#D9D8D4', layers: [BLEED('photo', 'trades-19', W, H),
      SCRIM('shade-foot', 0, H - 300 * k, W, 300 * k, '#0E0B09', 'down', 0, 0.85),
      CAPS('label', 'Harbor & Sons Plumbing', x, 176 * k, 460 * k, k, { c: NAVY, wt: 700, s: 18 * k, ls: 0.24 }),
      LINE('rule', x, 214 * k, 64 * k, TEAL, 2.5 * k, { name: 'Rule' }),
      T('head', '$50 off\nyour first\nvisit.', x - 4 * k, 240 * k, 470 * k, { s: 96 * k, f: 'Inter Tight', wt: 800, c: NAVY, lh: 0.98, ls: -0.035, name: 'Headline' }),
      T('line', 'Upfront pricing, tidy work and\na one-year guarantee on every repair.', x, 548 * k, 460 * k, { s: 21 * k, f: 'Inter', wt: 500, c: NAVY, lh: 1.5, op: 0.85, name: 'Line' }),
      R('code-box', x, 652 * k, 400 * k, 116 * k, null, { stroke: { width: 2 * k, color: NAVY, dash: 'dash' }, name: 'Code ticket' }),
      CAPS('code-label', 'New customer code', x + 28 * k, 674 * k, 344 * k, k, { c: TEAL, wt: 700, s: 15 * k, ls: 0.24 }),
      T('code', 'FIRST50', x + 26 * k, 702 * k, 344 * k, { s: 40 * k, f: 'Space Mono', wt: 700, c: NAVY, ls: 0.06, name: 'Code' }),
      part('badge', { x: 700 * k, y: 990 * k, w: 220 * k, ring: 'NEW CUSTOMERS • FIRST VISIT • ', center: '$50\nOFF', bg: TEAL, ink: '#FFFFFF', rs: 19, cs: 48, cf: 'Inter Tight', cw: 800, rot: 8 }),
      FOOT('foot', '(555) 410-7720', 'harborandsons.com', x, H - 108 * k, W - 2 * x, k, { s: 18 * k })] }; } });

/* New location: copper on teal, a big serif place name on the quiet wall, a cream NOW OPEN badge stuck on the pipes */
addC({ id: 'tr-plumb-new-location', name: 'Plumbing new location opening', size: 'ig-post', style: 'editorial', cats: ['launch', 'event', 'campaign'],
  tags: ['plumbing', 'plumber', 'new location', 'now open', 'grand opening', 'copper', 'teal', 'local business', 'serif'], brand: 'Copperline Plumbing',
  build: (W, H) => { const k = W / 1080, x = 72 * k, cw = 620 * k, CREAM = '#F4E8D6', COPPER = '#E4A472';
    return { bg: '#0F4A4C', layers: [BLEED('photo', 'trades-20', W, H),
      CAPS('label', 'Copperline Plumbing  ·  Location no. 3', x, 76 * k, cw, k, { c: CREAM, wt: 700, s: 18 * k, ls: 0.24 }),
      LINE('rule', x, 114 * k, cw, CREAM, 1.5 * k, { op: 0.4, name: 'Rule' }),
      T('kicker', 'Now open in', x, 146 * k, cw, { s: 46 * k, f: 'Cormorant Garamond', wt: 500, it: true, c: COPPER, name: 'Kicker' }),
      T('head', 'Eastbrook', x - 6 * k, 192 * k, cw + 20 * k, { s: 156 * k, f: 'Cormorant Garamond', wt: 600, c: CREAM, lh: 1.0, name: 'Headline' }),
      T('line', 'Same licensed plumbers,\nnow ten minutes closer.', x, 384 * k, cw, { s: 28 * k, f: 'Inter', wt: 400, c: CREAM, lh: 1.45, op: 0.92, name: 'Line' }),
      NUMS('perks', ['24/7 emergency\nline', 'Same-day water\nheaters', 'Free estimates\nall month'], x, 520 * k, cw, k, { s: 20 * k, c: CREAM, nc: COPPER, gap: 28 * k }),
      CAPS('date', 'Doors open Monday, February 2', x, 612 * k, cw, k, { c: COPPER, wt: 700, s: 17 * k, ls: 0.22 }),
      FOOT('foot', '42 Mill Race Road', '(555) 271-9040', x, 660 * k, cw - 40 * k, k, { c: CREAM, s: 17 * k }),
      part('badge', { x: 838 * k, y: 70 * k, w: 190 * k, ring: 'NOW OPEN • EASTBROOK • ', center: 'NOW\nOPEN', bg: CREAM, ink: '#0F4A4C', rs: 18, cs: 38, cf: 'Cormorant Garamond', cw: 700, rot: -10 })] }; } });

/* Frozen pipes over the holidays: a fit-to-width condensed navy headline in the winter sky, a framed offer and a call button */
addC({ id: 'tr-plumb-frozen-pipes', name: 'Frozen pipe holiday emergency', size: 'ig-portrait', style: 'bold', cats: ['holiday', 'christmas', 'campaign'],
  tags: ['plumbing', 'plumber', 'frozen pipes', 'burst pipe', 'winter', 'holiday', 'emergency', 'christmas', 'local business', 'ice'], brand: 'Ironwood Plumbing',
  build: (W, H) => { const k = W / 1080, x = 64 * k, ICE = '#F2F8FC', NAVY = '#0B1E33', RED = '#B8322A';
    const head = STACK('headline', 'FROZEN\nPIPES?', x, 162 * k, 468 * k, { f: 'Anton', c: NAVY, al: 'left', lh: 0.96 });
    return { bg: '#9CC3E4', layers: [BLEED('photo', 'trades-21', W, H),
      CAPS('label', 'Ironwood Plumbing', x, 74 * k, 600 * k, k, { c: NAVY, wt: 700 }),
      head,
      T('line', 'Don’t let a burst pipe spoil\nthe holidays. We thaw, repair\nand protect, day or night.', x, head.y + head.h + 28 * k, 500 * k, { s: 28 * k, f: 'Inter', wt: 500, c: NAVY, lh: 1.45, name: 'Line' }),
      R('offer-card', x, H - 476 * k, 500 * k, 236 * k, ICE, { name: 'Offer card', shadow: { color: 'rgba(11,30,51,.22)', blur: 36, x: 0, y: 12 } }),
      R('offer-bar', x, H - 476 * k, 8 * k, 236 * k, RED, { name: 'Accent' }),
      CAPS('offer-label', 'Holiday emergency special', x + 36 * k, H - 444 * k, 440 * k, k, { s: 20 * k, c: RED, wt: 800, ls: 0.16 }),
      T('offer', '$0 after-hours fee', x + 34 * k, H - 408 * k, 440 * k, { s: 48 * k, f: 'Inter Tight', wt: 800, c: NAVY, ls: -0.02, name: 'Offer' }),
      T('offer-note', 'December 20 to January 2,\non frozen and burst pipe calls.', x + 36 * k, H - 340 * k, 440 * k, { s: 23 * k, f: 'Inter', wt: 500, c: NAVY, lh: 1.4, name: 'Offer note' }),
      BTN('cta', 'Call (555) 600-4512', x, H - 216 * k, 500 * k, 92 * k, { bg: NAVY, c: ICE, f: 'Inter Tight', wt: 800, s: 32 * k, ls: 0, radius: 0 }),
      CAPS('url', 'ironwoodplumbing.com', x, H - 98 * k, 500 * k, k, { s: 20 * k, c: NAVY, ls: 0.2, wt: 700 })] }; } });

module.exports = {};
