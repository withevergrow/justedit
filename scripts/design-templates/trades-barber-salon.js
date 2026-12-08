/* Campaign posters for barbershops and salons: openings, holidays and offers for local businesses. Brands, phone numbers
   and web addresses are invented. Photos are campaign-trades (scripts/stock-plan-trades.js). */
'use strict';
const { L, part, BLEED, PIMG, addC, em } = require('./_campaign-lib');
const { T, R, RR, E, SCRIM, BTN, LINE, VLINE, FRAME } = L;

/* Small caps label */
const CAPS = (id, text, x, y, w, k, o) => T(id, text, x, y, w, Object.assign({ s: 20 * k, f: 'Inter', wt: 600, c: '#FFFFFF', ls: 0.3, up: true, name: 'Label' }, o || {}));
/* A footer: a fine rule, then a left and a right line of small caps */
function FOOT(id, left, right, x, y, w, k, o) {
  o = o || {};
  const c = o.c || '#FFFFFF', s = o.s || 19 * k;
  return [LINE(id + '-rule', x, y, w, c, Math.max(1, 1.5 * k), { op: o.ruleOp == null ? 0.5 : o.ruleOp, name: 'Rule' }),
    CAPS(id + '-l', left, x, y + 26 * k, w * 0.5, k, { s, c, ls: 0.16, wt: o.wt || 600 }),
    right ? CAPS(id + '-r', right, x + w * 0.3, y + 26 * k, w * 0.7, k, { s, c, ls: 0.16, wt: o.wt || 600, al: 'right' }) : null];
}
const GOLD = { type: 'linear', colors: ['#F6E3B0', '#D4AE5E', '#A97D2C'], angle: 90 };

/* ---------- Barbershop ---------- */
/* Grand opening: green walls and brass, a serif headline on the quiet wall, an opening-day offer and a ruled footer */
addC({ id: 'tr-barber-grand-opening', name: 'Barbershop grand opening', size: 'ig-portrait', style: 'luxury', cats: ['launch', 'event', 'luxury'],
  tags: ['barbershop', 'barber', 'grand opening', 'new location', 'opening day', 'local business', 'brass', 'green', 'serif'], brand: 'Hollis & Grey',
  build: (W, H) => { const k = W / 1080, x = 72 * k, BRASS = '#C9A45C', CREAM = '#F3EBDD';
    const head = T('head', 'Grand\nOpening', x - 4 * k, 168 * k, 640 * k, { s: 156 * k, f: 'Cormorant Garamond', wt: 600, c: CREAM, lh: 0.9, name: 'Headline' });
    const y1 = head.y + head.h + 10 * k;
    return { bg: '#0E1A14', layers: [BLEED('photo', 'trades-12', W, H),
      SCRIM('shade-top', 0, 0, W, 720 * k, '#08110C', 'up', 0, 0.6), SCRIM('shade-foot', 0, H - 460 * k, W, 460 * k, '#070605', 'down', 0, 0.9),
      CAPS('label', 'Hollis & Grey  ·  Barbers', x, 96 * k, 600 * k, k, { c: BRASS, wt: 700 }),
      LINE('rule', x, 140 * k, 64 * k, BRASS, 2 * k, { name: 'Rule' }),
      head,
      T('date', 'Saturday, December 5', x, y1, 600 * k, { s: 46 * k, f: 'Cormorant Garamond', wt: 500, it: true, c: BRASS, name: 'Date' }),
      T('line', 'A new home for the classic cut,\nthe hot towel shave and\nthe good conversation.', x, y1 + 78 * k, 520 * k, { s: 25 * k, f: 'Inter', wt: 400, c: CREAM, lh: 1.5, op: 0.88, name: 'Line' }),
      R('offer-box', x, H - 360 * k, 420 * k, 150 * k, 'rgba(10,14,11,0.72)', { stroke: { width: 1.5 * k, color: BRASS }, name: 'Offer box' }),
      CAPS('offer-label', 'Opening day', x + 30 * k, H - 334 * k, 360 * k, k, { s: 17 * k, c: BRASS, wt: 700 }),
      T('offer', 'First cut on the house', x + 30 * k, H - 302 * k, 370 * k, { s: 38 * k, f: 'Cormorant Garamond', wt: 600, c: CREAM, name: 'Offer' }),
      T('offer-note', 'for our first 50 guests, 9 am to 6 pm', x + 30 * k, H - 254 * k, 370 * k, { s: 19 * k, f: 'Inter', wt: 400, c: CREAM, op: 0.75, name: 'Offer note' }),
      FOOT('foot', '214 Elm Street', 'hollisandgrey.com  ·  (555) 014-2290', x, H - 140 * k, W - 2 * x, k, { c: CREAM })] }; } });

/* New client fades: a modern sans headline in the dark space above the cut, an oversized 20% and a booking footer */
addC({ id: 'tr-barber-fade-offer', name: 'New client fade offer', size: 'ig-portrait', style: 'editorial', cats: ['sale', 'beauty'],
  tags: ['barbershop', 'barber', 'fade', 'skin fade', 'haircut', 'new client', 'discount', '20% off', 'local business'], brand: 'Sharp Line Barber Co.',
  build: (W, H) => { const k = W / 1080, x = 72 * k, COPPER = '#D9A066', CREAM = '#F4ECE2';
    const head = T('head', 'The fade,\nfinished\nproperly.', x - 3 * k, 150 * k, 700 * k, { s: 112 * k, f: 'Inter Tight', wt: 800, c: CREAM, lh: 0.96, ls: -0.035, name: 'Headline' });
    const oy = head.y + head.h + 44 * k, ns = 168 * k, nw = em('Inter Tight', 800, '20%', -0.04) * ns;
    return { bg: '#1A110B', layers: [BLEED('photo', 'trades-13', W, H),
      SCRIM('shade-foot', 0, H - 380 * k, W, 380 * k, '#0B0705', 'down', 0, 0.92),
      CAPS('label', 'Sharp Line Barber Co.', x, 92 * k, 600 * k, k, { c: COPPER, wt: 700 }),
      head,
      LINE('rule', x, oy, 120 * k, COPPER, 2 * k, { name: 'Rule' }),
      T('num', '20%', x - 6 * k, oy + 22 * k, nw + 20 * k, { s: ns, f: 'Inter Tight', wt: 800, c: COPPER, lh: 1.0, ls: -0.04, name: 'Offer number' }),
      CAPS('num-note', 'Off your\nfirst fade', x + nw + 28 * k, oy + 22 * k + ns * 0.3, 260 * k, k, { s: 24 * k, c: CREAM, ls: 0.18, wt: 700, lh: 1.35 }),
      T('line', 'New clients only. Mention this post when you book.', x, oy + 22 * k + ns * 1.08, 640 * k, { s: 23 * k, f: 'Inter', wt: 400, c: CREAM, op: 0.78, name: 'Line' }),
      FOOT('foot', 'Book at sharplinebarber.co', '(555) 016-7781', x, H - 140 * k, W - 2 * x, k, { c: CREAM })] }; } });

/* Holiday gift cards: tools on walnut to the right, a serif headline and a drawn gift card on the quiet wood */
addC({ id: 'tr-barber-gift-cards', name: 'Barber holiday gift cards', size: 'ig-post', style: 'luxury', cats: ['holiday', 'christmas', 'sale'],
  tags: ['barbershop', 'barber', 'gift card', 'holiday', 'christmas', 'gift', 'shave', 'walnut', 'local business'], brand: 'The Gentry Room',
  build: (W, H) => { const k = W / 1080, x = 72 * k, BRASS = '#CFA862', CREAM = '#F2E9DB', GREEN = '#15271E';
    const cy = 600 * k, cw = 430 * k, ch = 250 * k;
    return { bg: '#2A1D15', layers: [BLEED('photo', 'trades-14', W, H),
      SCRIM('shade', 0, 0, W * 0.7, H, '#120C08', 'left', 0, 0.62),
      CAPS('label', 'The Gentry Room  ·  Holiday', x, 82 * k, 600 * k, k, { c: BRASS, wt: 700, s: 19 * k }),
      T('head', 'Give the gift\nof a proper\nshave.', x - 3 * k, 128 * k, 560 * k, { s: 84 * k, f: 'Cormorant Garamond', wt: 600, c: CREAM, lh: 0.98, name: 'Headline' }),
      T('line', 'Cuts, hot towel shaves and beard trims.\nAny amount, and they never expire.', x, 430 * k, 520 * k, { s: 22 * k, f: 'Inter', wt: 400, c: CREAM, lh: 1.5, op: 0.85, name: 'Line' }),
      RR('card', x, cy, cw, ch, 16 * k, GREEN, { shadow: { color: 'rgba(0,0,0,.45)', blur: 40 * k, x: 0, y: 16 * k }, name: 'Gift card' }),
      RR('card-rule', x + 14 * k, cy + 14 * k, cw - 28 * k, ch - 28 * k, 10 * k, null, { stroke: { width: 1.5 * k, color: BRASS }, name: 'Card rule' }),
      CAPS('card-label', 'Gift card', x + 40 * k, cy + 42 * k, 200 * k, k, { s: 16 * k, c: BRASS, wt: 700 }),
      T('card-value', '$50', x + cw - 250 * k, cy + 26 * k, 210 * k, { s: 96 * k, f: 'Bodoni Moda', wt: 400, c: CREAM, al: 'right', name: 'Card value' }),
      T('card-brand', 'The Gentry Room', x + 40 * k, cy + ch - 84 * k, 300 * k, { s: 34 * k, f: 'Cormorant Garamond', wt: 600, it: true, c: CREAM, name: 'Card brand' }),
      CAPS('card-note', 'Barbers since 2009', x + 40 * k, cy + ch - 44 * k, 300 * k, k, { s: 13 * k, c: BRASS, ls: 0.24 }),
      T('offer', 'Buy $100 in gift cards, get $20 on us.', x, cy + ch + 34 * k, 560 * k, { s: 32 * k, f: 'Cormorant Garamond', wt: 600, it: true, c: BRASS, name: 'Offer' }),
      CAPS('foot', 'gentryroom.com  ·  (555) 018-4417', x, H - 92 * k, 600 * k, k, { s: 18 * k, c: CREAM, ls: 0.18 })] }; } });

/* Father's Day: dad and son side by side, a serif line on the warm wall, a stamp with the price and a cream footer */
addC({ id: 'tr-barber-fathers-day', name: 'Father and son cuts', size: 'ig-portrait', style: 'serif', cats: ['holiday', 'sale', 'event'],
  tags: ['barbershop', 'barber', 'fathers day', 'father and son', 'kids haircut', 'family', 'occasion', 'local business'], brand: 'Oak & Son Barbers',
  build: (W, H) => { const k = W / 1080, x = 72 * k, INK = '#2A1912', OX = '#7A2620', CREAM = '#F3E9DA';
    const head = T('head', 'Like father,\nlike son.', x - 3 * k, 150 * k, 520 * k, { s: 96 * k, f: 'Cormorant Garamond', wt: 600, it: true, c: INK, lh: 0.96, name: 'Headline' });
    return { bg: '#B79A72', layers: [BLEED('photo', 'trades-15', W, H),
      SCRIM('shade', 0, 0, W, 760 * k, '#F2E4CC', 'up', 0, 0.5),
      CAPS('label', 'Father’s Day  ·  Sunday, June 20', x, 92 * k, 560 * k, k, { c: OX, wt: 700, s: 19 * k }),
      head,
      LINE('rule', x, head.y + head.h + 18 * k, 64 * k, OX, 2 * k, { name: 'Rule' }),
      T('line', 'Two chairs, side by side.\nA cut for dad and one for\nthe kid, booked together.', x, head.y + head.h + 46 * k, 440 * k, { s: 24 * k, f: 'Inter', wt: 500, c: INK, lh: 1.45, name: 'Line' }),
      T('offer', 'Dad and kid, $45', x, head.y + head.h + 170 * k, 480 * k, { s: 50 * k, f: 'Cormorant Garamond', wt: 600, it: true, c: OX, name: 'Offer' }),
      R('foot-band', 0, H - 132 * k, W, 132 * k, CREAM, { name: 'Footer band' }),
      LINE('foot-rule', x, H - 132 * k + 20 * k, W - 2 * x, OX, 1.5 * k, { op: 0.5, name: 'Rule' }),
      T('foot-brand', 'Oak & Son Barbers', x, H - 92 * k, 420 * k, { s: 36 * k, f: 'Cormorant Garamond', wt: 600, c: INK, name: 'Brand' }),
      CAPS('foot-r', 'oakandson.com  ·  (555) 012-3380', W - x - 520 * k, H - 80 * k, 520 * k, k, { s: 18 * k, c: INK, ls: 0.16, al: 'right' })] }; } });

/* New Year's Eve: steam and black and gold, a gold Bodoni headline, a priced package and an outlined button */
addC({ id: 'tr-barber-nye-shave', name: 'New Year’s Eve hot towel shave', size: 'story', style: 'luxury', cats: ['holiday', 'event', 'luxury'],
  tags: ['barbershop', 'barber', 'new years eve', 'hot towel shave', 'shave', 'trim', 'package', 'gold', 'occasion', 'local business'], brand: 'Ashford & Vane',
  build: (W, H) => { const k = W / 1080, x = 72 * k, GOLDC = '#D4AE5E', CREAM = '#F4ECDD';
    const by = H - 640 * k;
    return { bg: '#0B0806', layers: [BLEED('photo', 'trades-16', W, H),
      SCRIM('shade-left', 0, 0, W * 0.7, H * 0.6, '#070504', 'left', 0, 0.55), SCRIM('shade-foot', 0, H - 900 * k, W, 900 * k, '#050403', 'down', 0, 0.96),
      CAPS('label', 'New Year’s Eve  ·  December 31', x, 220 * k, 700 * k, k, { c: GOLDC, wt: 700, s: 22 * k }),
      LINE('rule', x, 270 * k, 72 * k, GOLDC, 2 * k, { name: 'Rule' }),
      T('head', 'Sharp\nfor\nmidnight.', x - 4 * k, 300 * k, 600 * k, { s: 132 * k, f: 'Bodoni Moda', wt: 400, c: GOLDC, fill: GOLD, lh: 0.98, name: 'Headline' }),
      CAPS('pkg-label', 'The New Year’s Eve package', x, by, 700 * k, k, { c: GOLDC, wt: 700, s: 20 * k }),
      T('pkg', 'Hot towel shave\nand a sharp trim', x, by + 44 * k, 640 * k, { s: 60 * k, f: 'Bodoni Moda', wt: 400, c: CREAM, lh: 1.08, name: 'Package' }),
      T('price', '$55', W - x - 260 * k, by + 40 * k, 260 * k, { s: 120 * k, f: 'Bodoni Moda', wt: 400, c: GOLDC, fill: GOLD, al: 'right', name: 'Price' }),
      LINE('rule2', x, by + 200 * k, W - 2 * x, GOLDC, 1.5 * k, { op: 0.55, name: 'Rule' }),
      T('line', 'Chairs from 10 am to 7 pm, with a glass of something\ncold while you wait. Walk out ready for midnight.', x, by + 228 * k, W - 2 * x, { s: 24 * k, f: 'Inter', wt: 400, c: CREAM, lh: 1.5, op: 0.82, name: 'Line' }),
      BTN('cta', 'RESERVE YOUR CHAIR', x, by + 350 * k, 460 * k, 84 * k, { outline: 1.5 * k, c: GOLDC, radius: 0, s: 20 * k, f: 'Inter', wt: 700, ls: 0.24 }),
      T('phone', '(555) 019-2026', W - x - 400 * k, by + 372 * k, 400 * k, { s: 32 * k, f: 'Bodoni Moda', wt: 400, c: CREAM, al: 'right', name: 'Phone' }),
      CAPS('brand', 'Ashford & Vane  ·  Barbers', 0, H - 140 * k, W, k, { c: CREAM, al: 'center', s: 18 * k, ls: 0.4, op: 0.7 })] }; } });

/* Black Friday: the shop at night, a white Bodoni headline against the dark wall, a red ring badge and a booking footer */
addC({ id: 'tr-barber-black-friday', name: 'Barbershop Black Friday', size: 'ig-portrait', style: 'editorial', cats: ['sale', 'holiday'],
  tags: ['barbershop', 'barber', 'black friday', 'sale', 'book ahead', 'barber pole', 'night', 'discount', 'local business'], brand: 'Mercer Street Barbers',
  build: (W, H) => { const k = W / 1080, x = 72 * k, RED = '#D8343A', CREAM = '#F5EFE6';
    const head = T('head', 'Black\nFriday.', x - 4 * k, 300 * k, 460 * k, { s: 128 * k, f: 'Bodoni Moda', wt: 900, c: CREAM, lh: 0.95, name: 'Headline' });
    const y1 = head.y + head.h + 26 * k;
    return { bg: '#0D0C10', layers: [BLEED('photo', 'trades-17', W, H),
      SCRIM('shade-left', 0, 0, W * 0.62, H, '#07070A', 'left', 0, 0.55), SCRIM('shade-foot', 0, H - 360 * k, W, 360 * k, '#050506', 'down', 0, 0.92),
      CAPS('label', 'Mercer Street Barbers', x, 250 * k, 460 * k, k, { c: CREAM, wt: 700, s: 18 * k, op: 0.85 }),
      head,
      LINE('rule', x, y1, 64 * k, RED, 3 * k, { name: 'Rule' }),
      T('offer', 'Every service\n25% off.', x, y1 + 28 * k, 440 * k, { s: 46 * k, f: 'Bodoni Moda', wt: 400, it: true, c: CREAM, lh: 1.1, name: 'Offer' }),
      T('line', 'Friday, November 27 only.\nBook ahead, chairs go fast.', x, y1 + 150 * k, 440 * k, { s: 23 * k, f: 'Inter', wt: 400, c: CREAM, lh: 1.5, op: 0.82, name: 'Line' }),
      part('badge', { x: 72 * k, y: H - 470 * k, w: 210 * k, art: 'wavy-ring', ring: 'ONE DAY ONLY  •  BLACK FRIDAY  •  ', center: '25%\nOFF', colors: [RED, CREAM], ink: CREAM, rs: 19, cs: 46, cf: 'Bodoni Moda', cw: 900, rot: -10 }),
      FOOT('foot', 'Book at mercerbarbers.com', '(555) 013-7712', x, H - 140 * k, W - 2 * x, k, { c: CREAM })] }; } });

/* ---------- Salon and nails ---------- */
/* Valentine's blowout: blush wall and pink velvet, an italic serif headline in deep rose, a blush badge and a soft footer */
addC({ id: 'tr-salon-valentine-blowout', name: 'Salon Valentine’s blowout', size: 'ig-portrait', style: 'serif', cats: ['beauty', 'holiday', 'sale'],
  tags: ['hair salon', 'salon', 'blowout', 'valentines day', 'valentine', 'pink', 'roses', 'occasion', 'local business'], brand: 'Atelier Rosine',
  build: (W, H) => { const k = W / 1080, x = 72 * k, ROSE = '#4A1C26', BLUSH = '#F3DCD6', CREAM = '#FBF3EE';
    const head = T('head', 'Love at\nfirst\nblowout.', x - 4 * k, 140 * k, 520 * k, { s: 128 * k, f: 'Instrument Serif', wt: 400, it: true, c: ROSE, lh: 0.92, name: 'Headline' });
    const y1 = head.y + head.h + 24 * k;
    return { bg: '#E9D6CB', layers: [BLEED('photo', 'trades-38', W, H),
      SCRIM('shade', 0, 0, W * 0.7, H, CREAM, 'left', 0, 0.5), SCRIM('shade-foot', 0, H - 300 * k, W, 300 * k, CREAM, 'down', 0, 0.92),
      CAPS('label', 'Atelier Rosine  ·  Valentine’s week', x, 92 * k, 600 * k, k, { c: ROSE, wt: 700, s: 18 * k }),
      head,
      T('line', 'A blowout and gloss for the big night,\nFebruary 10 to 14.', x, y1, 480 * k, { s: 24 * k, f: 'Inter', wt: 500, c: ROSE, lh: 1.45, name: 'Line' }),
      T('offer', '$45, usually $65', x, y1 + 92 * k, 480 * k, { s: 44 * k, f: 'Instrument Serif', wt: 400, c: ROSE, name: 'Offer' }),
      part('badge', { x: 150 * k, y: 760 * k, w: 220 * k, art: 'wavy-badge', ring: 'BE MY BLOWOUT  •  BE MY BLOWOUT  •  ', mark: 'heart', markColors: [ROSE], colors: [BLUSH], ink: ROSE, rs: 18, rot: -8 }),
      FOOT('foot', 'Book at atelierrosine.com', '(555) 017-1402', x, H - 140 * k, W - 2 * x, k, { c: ROSE, ruleOp: 0.35, wt: 700 })] }; } });

/* Mother's Day gift sets: an A5 flyer, a serif headline above the manicure, three priced sets on a cream panel */
addC({ id: 'tr-nails-mothers-day', name: 'Nail salon Mother’s Day gift sets', size: 'a5', style: 'serif', cats: ['beauty', 'holiday', 'sale'],
  tags: ['nail salon', 'nails', 'manicure', 'mothers day', 'gift set', 'gift', 'flyer', 'peonies', 'occasion', 'local business'], brand: 'Lumière Nail Studio',
  build: (W, H) => { const k = W / 1080, Hk = H / k, PLUM = '#4B2233', ROSE = '#A4506A', CREAM = '#F7EFE9';
    const py = 1100 * k, cw = (1080 - 144) / 3;
    const sets = [['The Classic', '$45', 'Manicure, cuticle oil\nand a hand massage'], ['The Ritual', '$75', 'Gel manicure, hand mask\nand a scented candle'], ['The Full Day', '$120', 'Manicure and pedicure,\nfresh peonies to take home']];
    return { bg: '#E8D9CF', layers: [BLEED('photo', 'trades-39', W, H),
      SCRIM('shade', 0, 0, W, 480 * k, '#FBF4EE', 'up', 0, 0.7),
      CAPS('label', 'Lumière Nail Studio  ·  Mother’s Day', 0, 78 * k, W, k, { c: PLUM, wt: 700, s: 18 * k, al: 'center' }),
      T('head', 'Made for Mom.', 0, 112 * k, W, { s: 118 * k, f: 'Cormorant Garamond', wt: 600, it: true, c: PLUM, al: 'center', name: 'Headline' }),
      T('line', 'Gift sets for the woman who does it all.\nSunday, May 9.', 0, 262 * k, W, { s: 24 * k, f: 'Inter', wt: 500, c: PLUM, al: 'center', lh: 1.45, name: 'Line' }),
      R('panel', 0, py, W, H - py, CREAM, { name: 'Panel' }),
      CAPS('sets-label', 'Mother’s Day gift sets', 0, py + 40 * k, W, k, { c: ROSE, wt: 700, s: 18 * k, al: 'center' }),
      sets.map((s, i) => { const cx = (72 + i * cw) * k; return [
        i ? VLINE('div-' + i, cx, py + 100 * k, 150 * k, PLUM, 1.2 * k, { op: 0.25, name: 'Divider' }) : null,
        T('set-name-' + i, s[0], cx, py + 96 * k, cw * k, { s: 34 * k, f: 'Cormorant Garamond', wt: 600, c: PLUM, al: 'center', name: 'Set' }),
        T('set-price-' + i, s[1], cx, py + 138 * k, cw * k, { s: 52 * k, f: 'Cormorant Garamond', wt: 600, it: true, c: ROSE, al: 'center', name: 'Price' }),
        T('set-desc-' + i, s[2], cx + 14 * k, py + 208 * k, cw * k - 28 * k, { s: 17 * k, f: 'Inter', wt: 400, c: PLUM, al: 'center', lh: 1.45, op: 0.85, name: 'Set details' })]; }),
      FOOT('foot', 'Gift cards in the studio', 'lumierenails.com  ·  (555) 015-0509', 72 * k, (Hk - 116) * k, W - 144 * k, k, { c: PLUM, ruleOp: 0.3, wt: 700, s: 17 * k })] }; } });

/* ---------- Text-led ---------- */
/* Back to school: paper and navy, a stacked sans headline, the fade as a framed inset, a short price list */
addC({ id: 'tr-barber-back-to-school', name: 'Back to school kids cuts', size: 'story', style: 'editorial', cats: ['sale', 'education', 'event'],
  tags: ['barbershop', 'barber', 'back to school', 'kids haircut', 'kids cuts', 'school', 'price list', 'local business'], brand: 'Sharp Line Barber Co.',
  build: (W, H) => { const k = W / 1080, x = 72 * k, NAVY = '#1B2A44', MUST = '#D9A43A', PAPER = '#F2ECE1';
    const head = T('head', 'Back to\nschool,\nsharp.', x - 6 * k, 230 * k, W - 2 * x, { s: 150 * k, f: 'Inter Tight', wt: 900, c: NAVY, lh: 0.92, ls: -0.03, name: 'Headline' });
    const iy = 740 * k, ih = 600 * k;
    const rows = [['Kids cut, 12 and under', '$20'], ['Kids fade and line-up', '$24'], ['Teen cut, 13 to 17', '$26']];
    const ly = iy + ih + 64 * k;
    return { bg: PAPER, layers: [
      CAPS('label', 'Sharp Line Barber Co.', x, 150 * k, 600 * k, k, { c: NAVY, wt: 700 }),
      CAPS('label-r', 'All of August', W - x - 400 * k, 150 * k, 400 * k, k, { c: NAVY, wt: 700, al: 'right' }),
      LINE('top-rule', x, 190 * k, W - 2 * x, NAVY, 2 * k, { name: 'Rule' }),
      head,
      FRAME('inset-frame', x + 16 * k, iy + 16 * k, W - 2 * x, ih, NAVY, 2 * k, { name: 'Frame' }),
      PIMG('photo', 'trades-13', x, iy, W - 2 * x, ih, { crop: { x: 0.28, y: 0.34, w: 0.72, h: 0.44 } }),
      part('badge', { x: W - x - 230 * k, y: iy - 120 * k, w: 230 * k, art: 'wavy-badge', ring: 'KIDS CUTS  •  BACK TO SCHOOL  •  ', center: '$20', colors: [MUST], ink: NAVY, rs: 19, cs: 70, cf: 'Inter Tight', cw: 900, rot: 10 }),
      rows.map((r, i) => { const y = ly + i * 74 * k; return [
        T('row-' + i, r[0], x, y, 700 * k, { s: 32 * k, f: 'Inter', wt: 600, c: NAVY, name: 'Service' }),
        T('price-' + i, r[1], W - x - 200 * k, y, 200 * k, { s: 32 * k, f: 'Inter', wt: 800, c: NAVY, al: 'right', name: 'Price' }),
        LINE('row-rule-' + i, x, y + 56 * k, W - 2 * x, NAVY, 1.5 * k, { op: 0.25, name: 'Rule' })]; }),
      R('foot-band', 0, H - 200 * k, W, 200 * k, NAVY, { name: 'Footer band' }),
      T('foot', 'Walk-ins welcome after school', 0, H - 166 * k, W, { s: 32 * k, f: 'Inter', wt: 700, c: PAPER, al: 'center', name: 'Footer' }),
      CAPS('foot-2', 'sharplinebarber.co  ·  (555) 016-7781', 0, H - 108 * k, W, k, { c: MUST, al: 'center', s: 20 * k, ls: 0.2, wt: 700 })] }; } });

/* Loyalty card: cream and bottle green, a serif headline, the tools as an inset and a stamp card with six marks */
addC({ id: 'tr-barber-loyalty-card', name: 'Barber loyalty card', size: 'ig-post', style: 'minimal', cats: ['sale', 'luxury'],
  tags: ['barbershop', 'barber', 'loyalty card', 'loyalty', 'stamp card', 'free haircut', 'rewards', 'local business'], brand: 'The Gentry Room',
  build: (W, H) => { const k = W / 1080, x = 72 * k, GREEN = '#173126', BRASS = '#B58E48', CREAM = '#EFE7D9';
    const px = 640 * k, pw = W - x - px, ph = 540 * k;
    const cy = 690 * k, ch = 250 * k, cwid = W - 2 * x, d = 100 * k, gap = (cwid - 80 * k - 6 * d) / 5;
    return { bg: CREAM, layers: [
      FRAME('inset-frame', px + 16 * k, x + 16 * k, pw, ph, BRASS, 1.5 * k, { name: 'Frame' }),
      PIMG('photo', 'trades-14', px, x, pw, ph, { crop: { x: 0.55, y: 0.08, w: 0.42, h: 0.6 } }),
      CAPS('label', 'The Gentry Room  ·  Loyalty', x, 86 * k, 520 * k, k, { c: BRASS, wt: 700, s: 18 * k }),
      LINE('rule', x, 126 * k, 64 * k, BRASS, 2 * k, { name: 'Rule' }),
      T('head', 'Every sixth\ncut is\non us.', x - 3 * k, 152 * k, 540 * k, { s: 100 * k, f: 'Cormorant Garamond', wt: 600, c: GREEN, lh: 0.94, name: 'Headline' }),
      T('line', 'A stamp with every cut. Your sixth\nis free. No expiry, no fine print.', x, 480 * k, 520 * k, { s: 22 * k, f: 'Inter', wt: 500, c: GREEN, lh: 1.5, op: 0.85, name: 'Line' }),
      RR('card', x, cy, cwid, ch, 18 * k, GREEN, { name: 'Loyalty card' }),
      CAPS('card-label', 'Loyalty card', x + 40 * k, cy + 34 * k, 400 * k, k, { c: BRASS, wt: 700, s: 16 * k }),
      CAPS('card-no', 'No. 0142', x + cwid - 440 * k, cy + 34 * k, 400 * k, k, { c: CREAM, s: 16 * k, al: 'right', op: 0.6 }),
      [0, 1, 2, 3, 4, 5].map((i) => { const cx = x + 40 * k + i * (d + gap), yy = cy + 92 * k, last = i === 5; return [
        E('stamp-' + i, cx, yy, d, d, last ? BRASS : null, { stroke: last ? null : { width: 1.5 * k, color: BRASS }, name: last ? 'Free stamp' : 'Stamp' }),
        last ? CAPS('stamp-free', 'Free', cx, yy + d / 2 - 12 * k, d, k, { s: 20 * k, c: GREEN, wt: 800, al: 'center', ls: 0.12 })
          : T('stamp-n-' + i, String(i + 1), cx, yy + d / 2 - 30 * k, d, { s: 44 * k, f: 'Cormorant Garamond', wt: 500, it: true, c: CREAM, al: 'center', name: 'Stamp number' })]; }),
      CAPS('foot', 'Ask at the chair  ·  gentryroom.com  ·  (555) 018-4417', x, H - 104 * k, cwid, k, { c: GREEN, s: 17 * k, ls: 0.16, wt: 700 })] }; } });
