/* Campaign posters for roofers, electricians and a lock and garage door company: seasonal offers, holidays, a new
   service area and a grand opening for local businesses. Brands, phone numbers and web addresses are invented.
   Photos are campaign-trades (scripts/stock-plan-trades.js). */
'use strict';
const { L, part, BLEED, PIMG, MARK, addC } = require('./_campaign-lib');
const { T, R, RR, SCRIM, BTN, LINE, VLINE, FRAME, ICON } = L;

/* Small caps label */
const CAP = (id, text, x, y, w, k, o) => T(id, text, x, y, w, Object.assign({ s: 20 * k, f: 'Inter', wt: 700, c: '#FFFFFF', ls: 0.24, up: true, name: 'Label' }, o || {}));
/* Numbered details in columns: a hairline, a number, a short title and a note under it. */
function COLS(id, items, x, y, w, k, o) {
  o = o || {};
  const n = items.length, gap = (o.gap || 36) * k, cw = (w - gap * (n - 1)) / n, ts = (o.ts || 30) * k, c = o.c || '#FFFFFF';
  return items.map((it, i) => { const cx = x + i * (cw + gap); return [
    LINE(id + '-rule' + i, cx, y, cw, o.rule || c, Math.max(1, 1.5 * k), { op: o.ruleOp == null ? 0.45 : o.ruleOp, name: 'Rule' }),
    T(id + '-n' + i, it[0], cx, y + 22 * k, cw, { s: 17 * k, f: 'Space Mono', wt: 700, c: o.accent || c, ls: 0.06, name: 'Number' }),
    T(id + '-t' + i, it[1], cx, y + 54 * k, cw, { s: ts, f: o.tf || 'Fraunces', wt: o.tw || 600, c, lh: 1.1, ls: o.tls || 0, name: 'Detail' }),
    T(id + '-d' + i, it[2], cx, y + 54 * k + ts * 1.3, cw, { s: (o.ds || 20) * k, f: 'Inter', wt: 500, c, op: 0.78, lh: 1.4, name: 'Note' })]; });
}
/* A footer: a fine rule, then a line on the left and one on the right. */
function FOOT(id, left, right, x, y, w, k, o) {
  o = o || {};
  const c = o.c || '#FFFFFF', s = (o.s || 24) * k;
  return [LINE(id + '-rule', x, y, w, c, Math.max(1, 1.5 * k), { op: o.ruleOp == null ? 0.4 : o.ruleOp, name: 'Rule' }),
    T(id + '-l', left, x, y + 24 * k, w * 0.55, { s, f: o.f || 'Inter Tight', wt: o.wt || 700, c, ls: 0.01, name: 'Contact' }),
    right ? T(id + '-r', right, x + w * 0.4, y + 24 * k + s * 0.12, w * 0.6, { s: s * 0.86, f: 'Inter', wt: 500, c, al: 'right', op: 0.85, name: 'Web address' }) : null];
}

/* ---------- Roofing ---------- */
const GOLD = '#F2C48A';
/* Spring roof event: the roofer at sunset, a serif headline in the quiet sky, the offer on the dark shingles */
addC({ id: 'tr-roof-spring', name: 'Roofing spring discount', size: 'ig-portrait', style: 'editorial', cats: ['sale', 'campaign'],
  tags: ['roofing', 'roofer', 'new roof', 'roof replacement', 'spring', 'discount', 'shingles', 'local business', 'sunset', 'serif'], brand: 'Ridgeline Roofing',
  build: (W, H) => { const k = W / 1080, x = 72 * k;
    return { bg: '#2A1A10', layers: [BLEED('photo', 'trades-07', W, H),
      SCRIM('shade-top', 0, 0, W, 640 * k, '#1A0E07', 'up', 0, 0.5), SCRIM('shade-foot', 0, H - 640 * k, W, 640 * k, '#0B0908', 'down', 0, 0.9),
      MARK('brand', 'RIDGELINE', x, 66 * k, 400 * k, { s: 26 * k, ls: 0.32 }),
      CAP('brand-2', 'Roofing Co.  ·  Since 1998', W - x - 420 * k, 72 * k, 420 * k, k, { s: 17 * k, al: 'right', op: 0.85 }),
      LINE('rule', x, 118 * k, W - 2 * x, '#FFFFFF', 1.5 * k, { op: 0.35, name: 'Rule' }),
      CAP('label', 'The spring roof event', x, 176 * k, 600 * k, k, { c: GOLD }),
      T('head', 'A new roof\nbefore the\nspring rain.', x - 4 * k, 212 * k, 620 * k, { s: 104 * k, f: 'Instrument Serif', wt: 400, c: '#FFFFFF', lh: 0.98, name: 'Headline' }),
      CAP('offer-label', 'The offer', x, H - 476 * k, 400 * k, k, { c: GOLD }),
      T('offer', '$1,000 off', x - 4 * k, H - 446 * k, 640 * k, { s: 124 * k, f: 'Instrument Serif', wt: 400, c: '#FFFFFF', lh: 1.0, name: 'Offer' }),
      T('line', 'any full roof replacement\nbooked by April 30.', x, H - 300 * k, 620 * k, { s: 30 * k, f: 'Inter', wt: 500, c: '#FFFFFF', lh: 1.35, op: 0.9, name: 'Line' }),
      part('badge', { x: W - x - 230 * k, y: H - 470 * k, w: 230 * k, ring: '50 YEAR SHINGLE WARRANTY • 50 YEAR SHINGLE WARRANTY • ', center: '50\nYR', bg: GOLD, ink: '#1A0E07', rs: 17.5, cs: 64, cf: 'Instrument Serif', cw: 400, rot: -8 }),
      FOOT('foot', '(555) 014-7731', 'ridgelineroofco.com', x, H - 150 * k, W - 2 * x, k)] }; } });

/* Free storm damage inspection: the house under clearing clouds, everything set low on the wet driveway */
addC({ id: 'tr-roof-storm', name: 'Free storm damage inspection', size: 'story', style: 'editorial', cats: ['campaign', 'corporate'],
  tags: ['roofing', 'storm damage', 'roof inspection', 'free inspection', 'hail', 'insurance claim', 'metal roof', 'local business'], brand: 'Northgate Roofing',
  build: (W, H) => { const k = W / 1080, x = 72 * k, sand = '#E9C27C';
    return { bg: '#14161A', layers: [BLEED('photo', 'trades-08', W, H),
      SCRIM('shade-top', 0, 0, W, 460 * k, '#090B0F', 'up', 0, 0.6),
      SCRIM('shade-mid', 0, H - 1080 * k, W, 420 * k, '#07090C', 'down', 0, 0.86), R('shade-foot', 0, H - 662 * k, W, 662 * k, 'rgba(7,9,12,0.86)', { name: 'Shade' }),
      MARK('brand', 'NORTHGATE', x, 96 * k, 500 * k, { s: 30 * k, ls: 0.32 }),
      CAP('brand-2', 'Roofing  ·  Exteriors', x, 140 * k, 500 * k, k, { s: 17 * k, op: 0.8 }),
      part('badge', { x: W - x - 240 * k, y: 80 * k, w: 240 * k, ring: 'NO COST • NO OBLIGATION • NO COST • NO OBLIGATION • ', center: '$0', bg: sand, ink: '#101418', rs: 19, cs: 92, cf: 'Fraunces', cw: 600, rot: 8 }),
      CAP('label', 'After the storm', x, H - 880 * k, 600 * k, k, { c: sand }),
      T('head', 'Free storm damage\ninspection.', x - 4 * k, H - 842 * k, W - 2 * x, { s: 96 * k, f: 'Fraunces', wt: 600, c: '#FFFFFF', lh: 1.0, ls: -0.01, name: 'Headline' }),
      T('line', 'Hail, wind or a fallen limb. We check every inch\nand email you a photo report the same day.', x, H - 622 * k, W - 2 * x, { s: 27 * k, f: 'Inter', wt: 500, c: '#FFFFFF', lh: 1.45, op: 0.88, name: 'Line' }),
      COLS('steps', [['01', 'Photo report', 'in your inbox\nthe same day'], ['02', 'Claim help', 'we meet your\ninsurance adjuster'], ['03', 'Fast repairs', 'crews out\nwithin the week']], x, H - 480 * k, W - 2 * x, k, { accent: sand, ts: 34 }),
      FOOT('foot', 'Call (555) 018-4471', 'northgateroofing.com', x, H - 200 * k, W - 2 * x, k, { s: 30 })] }; } });

/* Fall gutter clean and roof check: type straight on the dark slate, copper accents to match the flashing */
addC({ id: 'tr-roof-fall-gutters', name: 'Fall gutter and roof check special', size: 'ig-post', style: 'editorial', cats: ['sale', 'campaign'],
  tags: ['roofing', 'gutters', 'gutter cleaning', 'roof check', 'fall', 'autumn', 'slate', 'copper', 'local business', 'special'], brand: 'Copper & Slate',
  build: (W, H) => { const k = W / 1080, x = 72 * k, cu = '#E3A271';
    return { bg: '#16191C', layers: [BLEED('photo', 'trades-09', W, H),
      SCRIM('shade', 0, 0, 760 * k, H, '#0C0E10', 'left', 0, 0.55),
      MARK('brand', 'COPPER & SLATE', x, 70 * k, 500 * k, { s: 24 * k, ls: 0.3 }),
      CAP('brand-2', 'Roofing  ·  Gutters', x, 108 * k, 500 * k, k, { s: 16 * k, c: cu }),
      CAP('label', 'Autumn special', x, 236 * k, 500 * k, k, { c: cu }),
      T('head', 'Leaves down.\nRoof checked.', x - 3 * k, 272 * k, 600 * k, { s: 84 * k, f: 'Fraunces', wt: 600, c: '#FFFFFF', lh: 1.02, ls: -0.01, name: 'Headline' }),
      LINE('accent', x, 488 * k, 90 * k, cu, 3 * k, { name: 'Rule' }),
      T('price', '$149', x - 6 * k, 516 * k, 460 * k, { s: 168 * k, f: 'Fraunces', wt: 600, c: cu, lh: 1.0, ls: -0.02, name: 'Price' }),
      T('what', 'Gutter clean and\n21 point roof check', x, 712 * k, 420 * k, { s: 28 * k, f: 'Inter', wt: 600, c: '#FFFFFF', lh: 1.3, name: 'Line' }),
      T('was', 'Usually $229. Book by November 30.', x, 800 * k, 440 * k, { s: 19 * k, f: 'Inter', wt: 500, c: '#FFFFFF', op: 0.72, name: 'Note' }),
      LINE('foot-rule', x, 900 * k, 380 * k, '#FFFFFF', 1.5 * k, { op: 0.4, name: 'Rule' }),
      T('phone', '(555) 013-7720', x, 924 * k, 380 * k, { s: 28 * k, f: 'Inter Tight', wt: 700, c: '#FFFFFF', name: 'Contact' }),
      T('url', 'copperandslate.com', x, 966 * k, 380 * k, { s: 19 * k, f: 'Inter', wt: 500, c: '#FFFFFF', op: 0.8, name: 'Web address' })] }; } });

/* Veterans Day: misty dawn, navy ink on a soft cream wash, three stars, the offer and a navy band */
addC({ id: 'tr-roof-veterans', name: 'Veterans Day roofing discount', size: 'ig-portrait', style: 'serif', cats: ['holiday', 'sale', 'campaign'],
  tags: ['roofing', 'veterans day', 'veterans', 'military', 'first responders', 'thank you', 'november', 'discount', 'local business', 'navy'], brand: 'Ironwood Roofing',
  build: (W, H) => { const k = W / 1080, x = 72 * k, navy = '#15233B', red = '#9E3A30', cream = '#F4EEE3';
    return { bg: '#C9C3B4', layers: [BLEED('photo', 'trades-10', W, H),
      SCRIM('wash', 0, 0, W, 860 * k, cream, 'up', 0, 0.78),
      [0, 1, 2].map((i) => ICON('star-' + i, 'lucide:star', x + i * 34 * k, 86 * k, 24 * k, navy, { sw: 2 })),
      CAP('label', 'Veterans Day  ·  November 11', x + 120 * k, 88 * k, 600 * k, k, { c: navy }),
      T('head', 'For those\nwho served,\nthank you.', x - 4 * k, 150 * k, 600 * k, { s: 100 * k, f: 'Cormorant Garamond', wt: 600, c: navy, lh: 0.98, name: 'Headline' }),
      LINE('accent', x, 500 * k, 90 * k, red, 3 * k, { name: 'Rule' }),
      T('offer', '15% off', x - 4 * k, 524 * k, 560 * k, { s: 132 * k, f: 'Cormorant Garamond', wt: 600, c: navy, lh: 1.0, name: 'Offer' }),
      T('line', 'roof repairs and replacements\nfor veterans, active military\nand first responders.', x, 690 * k, 560 * k, { s: 26 * k, f: 'Inter', wt: 500, c: navy, lh: 1.45, name: 'Line' }),
      R('band', 0, H - 150 * k, W, 150 * k, navy, { name: 'Band' }),
      MARK('brand', 'IRONWOOD ROOFING', x, H - 112 * k, 560 * k, { s: 24 * k, ls: 0.28, c: cream }),
      T('fine', 'All November. Any service ID at the estimate.', x, H - 70 * k, 560 * k, { s: 18 * k, f: 'Inter', wt: 500, c: cream, op: 0.72, name: 'Fine print' }),
      T('phone', '(555) 019-4470', W - x - 400 * k, H - 114 * k, 400 * k, { s: 28 * k, f: 'Inter Tight', wt: 700, c: cream, al: 'right', name: 'Contact' }),
      T('url', 'ironwoodroof.com', W - x - 400 * k, H - 70 * k, 400 * k, { s: 18 * k, f: 'Inter', wt: 500, c: cream, al: 'right', op: 0.72, name: 'Web address' })] }; } });

/* Get winter ready: copper gutter, first snow, ink on the pale sky and a cream panel with the visit and its price */
addC({ id: 'tr-roof-winter-ready', name: 'Get winter ready roof and gutters', size: 'story', style: 'minimal', cats: ['holiday', 'campaign', 'sale'],
  tags: ['roofing', 'gutters', 'winter', 'winter prep', 'ice dam', 'book before the holidays', 'copper', 'snow', 'local business'], brand: 'Whitlow Roofing',
  build: (W, H) => { const k = W / 1080, x = 72 * k, ink = '#1C2530', cu = '#A95C33', paper = '#F6F2EC';
    const py = H - 520 * k;
    return { bg: '#DCE3EA', layers: [BLEED('photo', 'trades-11', W, H),
      MARK('brand', 'WHITLOW', x, 92 * k, 400 * k, { s: 30 * k, ls: 0.32, c: ink }),
      CAP('brand-2', 'Roofing & Gutters', x, 136 * k, 400 * k, k, { s: 17 * k, c: ink, op: 0.8 }),
      CAP('label', 'Book before the holidays', x, 540 * k, 520 * k, k, { c: cu }),
      T('head', 'Get\nwinter\nready.', x - 6 * k, 578 * k, 540 * k, { s: 160 * k, f: 'Fraunces', wt: 600, c: ink, lh: 0.94, ls: -0.02, name: 'Headline' }),
      T('line', 'Gutters cleared, flashing\nsealed and ice dam spots\nchecked before the first\nhard freeze.', x, 1100 * k, 500 * k, { s: 29 * k, f: 'Inter', wt: 500, c: ink, lh: 1.45, name: 'Line' }),
      R('panel', 0, py, W, H - py, paper, { name: 'Panel' }), LINE('panel-rule', 0, py, W, cu, 3 * k, { name: 'Rule' }),
      CAP('offer-label', 'The winter ready visit', x, py + 52 * k, 600 * k, k, { c: cu }),
      T('price', '$189', x - 4 * k, py + 84 * k, 330 * k, { s: 120 * k, f: 'Fraunces', wt: 600, c: ink, lh: 1.0, name: 'Price' }),
      [['01', 'Gutter and downspout flush'], ['02', 'Flashing and seal check'], ['03', 'Ice dam risk report']].map((it, i) => [
        T('n' + i, it[0], 420 * k, py + 96 * k + i * 44 * k, 60 * k, { s: 17 * k, f: 'Space Mono', wt: 700, c: cu, name: 'Number' }),
        T('d' + i, it[1], 474 * k, py + 92 * k + i * 44 * k, W - x - 474 * k, { s: 24 * k, f: 'Inter', wt: 500, c: ink, name: 'Detail' })]),
      LINE('foot-rule', x, py + 256 * k, W - 2 * x, ink, 1.5 * k, { op: 0.25, name: 'Rule' }),
      BTN('cta', 'Book by December 15', x, py + 296 * k, 420 * k, 88 * k, { bg: ink, c: paper, f: 'Inter', wt: 700, s: 24 * k, ls: 0.04 }),
      T('phone', '(555) 016-3381', W - x - 420 * k, py + 298 * k, 420 * k, { s: 32 * k, f: 'Inter Tight', wt: 700, c: ink, al: 'right', name: 'Contact' }),
      T('url', 'whitlowroofing.com', W - x - 420 * k, py + 346 * k, 420 * k, { s: 20 * k, f: 'Inter', wt: 500, c: ink, al: 'right', op: 0.75, name: 'Web address' })] }; } });

/* New year, new roof: text-led on paper, the slate and copper photo small in a fine frame, 0% financing */
addC({ id: 'tr-roof-new-year', name: 'New year, new roof financing', size: 'ig-portrait', style: 'editorial', cats: ['holiday', 'sale', 'campaign', 'finance'],
  tags: ['roofing', 'new year', 'financing', '0% apr', 'new roof', 'roof replacement', 'january', 'local business', 'serif', 'paper'], brand: 'Slate & Summit',
  build: (W, H) => { const k = W / 1080, x = 72 * k, ink = '#1A2228', cu = '#B0612E';
    const fx = 600 * k, fy = 600 * k, fw = W - x - 14 * k - fx, fh = 400 * k;
    return { bg: '#F2EDE4', layers: [
      MARK('brand', 'SLATE & SUMMIT', x, 70 * k, 500 * k, { s: 24 * k, ls: 0.3, c: ink }),
      CAP('brand-2', 'Roofing  ·  Est. 2004', W - x - 400 * k, 76 * k, 400 * k, k, { s: 17 * k, c: ink, al: 'right', op: 0.75 }),
      LINE('rule', x, 120 * k, W - 2 * x, ink, 1.5 * k, { op: 0.8, name: 'Rule' }),
      CAP('label', 'New year financing  ·  2027', x, 166 * k, 600 * k, k, { c: cu }),
      T('head', 'New year,\nnew roof.', x - 8 * k, 214 * k, W - 2 * x, { s: 176 * k, f: 'Instrument Serif', wt: 400, c: ink, lh: 0.9, name: 'Headline' }),
      T('rate', '0%', x - 8 * k, fy - 18 * k, 480 * k, { s: 220 * k, f: 'Fraunces', wt: 600, c: cu, lh: 1.0, ls: -0.03, name: 'Offer' }),
      CAP('rate-label', 'APR for 18 months', x, fy + 232 * k, 480 * k, k, { s: 22 * k, c: ink }),
      T('line', 'Spread a full replacement\nover 18 months, interest free.', x, fy + 276 * k, 480 * k, { s: 25 * k, f: 'Inter', wt: 500, c: ink, lh: 1.45, op: 0.85, name: 'Line' }),
      FRAME('frame', fx - 14 * k, fy - 14 * k, fw + 28 * k, fh + 28 * k, ink, 1.5 * k, { name: 'Frame' }),
      PIMG('photo', 'trades-09', fx, fy, fw, fh, { crop: { x: 0.44, y: 0.26, w: 0.5, h: 0.5 * (fh / fw) } }),
      COLS('steps', [['01', 'Free estimate', 'within 48 hours'], ['02', '50 year warranty', 'on every new roof'], ['03', 'No payments', 'until April 2027']], x, 1060 * k, W - 2 * x, k, { c: ink, accent: cu, ts: 30, ruleOp: 0.3 }),
      FOOT('foot', '(555) 010-6624', 'slateandsummit.com', x, 1206 * k, W - 2 * x, k, { c: ink, ruleOp: 0.8 }),
      T('fine', 'Financing on approved credit. Offer ends January 31, 2027.', x, 1282 * k, W - 2 * x, { s: 16 * k, f: 'Inter', wt: 500, c: ink, op: 0.6, name: 'Fine print' })] }; } });

/* ---------- Electrical ---------- */
/* Holiday light installation: the lit house at blue hour, a serif headline in the open sky, a booking badge, the price
   and the details on a deep night band */
addC({ id: 'tr-elec-holiday-lights', name: 'Holiday light installation', size: 'ig-portrait', style: 'luxury', cats: ['holiday', 'christmas', 'campaign'],
  tags: ['electrician', 'holiday lights', 'christmas lights', 'light installation', 'christmas', 'winter', 'local business', 'blue hour', 'serif'], brand: 'Brightwire Electric',
  build: (W, H) => { const k = W / 1080, x = 72 * k, cream = '#F8EBD0', gold = '#E8C47A', night = '#050B17';
    return { bg: '#0B1730', layers: [BLEED('photo', 'trades-22', W, H),
      SCRIM('shade-top', 0, 0, W, 560 * k, '#050C1A', 'up', 0, 0.45),
      SCRIM('shade-foot', 0, H - 560 * k, W, 260 * k, night, 'down', 0, 0.9), R('band', 0, H - 300 * k, W, 300 * k, 'rgba(5,11,23,0.9)', { name: 'Shade' }),
      CAP('brand', 'Brightwire Electric', x, 84 * k, 600 * k, k, { s: 19 * k, c: cream, ls: 0.4 }),
      LINE('rule', x, 128 * k, 60 * k, gold, 2 * k, { name: 'Rule' }),
      T('head', 'Lights up.\nLadders off.', x - 4 * k, 160 * k, 640 * k, { s: 112 * k, f: 'Instrument Serif', wt: 400, c: cream, lh: 0.98, name: 'Headline' }),
      T('line', 'Designed, hung and taken down\nby licensed electricians.', x, 412 * k, 520 * k, { s: 26 * k, f: 'Inter', wt: 500, c: cream, lh: 1.45, op: 0.9, name: 'Line' }),
      part('badge', { x: x, y: 540 * k, w: 200 * k, ring: 'BOOK BY DECEMBER 10 • BOOK BY DECEMBER 10 • ', center: '10%\nOFF', bg: gold, ink: '#0A1426', rs: 19, cs: 50, cf: 'Inter Tight', cw: 800, rot: -8 }),
      CAP('offer-label', 'Installed from', x, H - 282 * k, 400 * k, k, { c: gold }),
      T('price', '$399', x - 4 * k, H - 252 * k, 300 * k, { s: 100 * k, f: 'Instrument Serif', wt: 400, c: cream, lh: 1.0, name: 'Price' }),
      VLINE('divider', 332 * k, H - 270 * k, 110 * k, cream, 1.5 * k, { op: 0.35, name: 'Rule' }),
      T('details', 'Warm white LEDs, clips instead of nails,\ntake down and storage in January.', 372 * k, H - 254 * k, W - x - 372 * k, { s: 24 * k, f: 'Inter', wt: 500, c: cream, lh: 1.45, op: 0.88, name: 'Details' }),
      FOOT('foot', '(555) 012-8890', 'brightwire-electric.com', x, H - 124 * k, W - 2 * x, k, { c: cream, ruleOp: 0.3 })] }; } });

/* EV charger install: dark ink on the calm garage wall, the price and the rebate beside the cable, then a night panel
   with three numbered details and the call to action */
addC({ id: 'tr-elec-ev-charger', name: 'EV charger install with rebate', size: 'story', style: 'tech', cats: ['sale', 'campaign', 'tech'],
  tags: ['electrician', 'ev charger', 'electric car', 'level 2', 'rebate', 'install', 'home charging', 'local business'], brand: 'Halden Electric',
  build: (W, H) => { const k = W / 1080, x = 72 * k, ink = '#12171E', blue = '#1C64C8', ice = '#9EDCFF', py = H - 540 * k;
    return { bg: '#D9D2C8', layers: [BLEED('photo', 'trades-23', W, H),
      SCRIM('wash', 0, 0, 760 * k, py, '#EFEAE3', 'left', 0, 0.35),
      MARK('brand', 'HALDEN ELECTRIC', x, 96 * k, 600 * k, { s: 28 * k, ls: 0.28, c: ink }),
      CAP('brand-2', 'Licensed  ·  Insured  ·  Local', x, 140 * k, 600 * k, k, { s: 17 * k, c: ink, op: 0.7 }),
      ICON('bolt', 'lucide:plug-zap', x, 256 * k, 32 * k, blue, { sw: 2 }),
      CAP('label', 'EV charger install', x + 48 * k, 262 * k, 600 * k, k, { c: blue }),
      T('head', 'Charge at\nhome tonight.', x - 4 * k, 304 * k, 820 * k, { s: 118 * k, f: 'Inter Tight', wt: 800, c: ink, lh: 0.98, ls: -0.04, name: 'Headline' }),
      CAP('price-label', 'Installed from', x, 896 * k, 400 * k, k, { c: blue }),
      T('price', '$899', x - 6 * k, 926 * k, 420 * k, { s: 150 * k, f: 'Inter Tight', wt: 800, c: ink, lh: 1.0, ls: -0.04, name: 'Price' }),
      LINE('accent', x, 1112 * k, 60 * k, blue, 3 * k, { name: 'Rule' }),
      CAP('rebate-label', 'Utility rebate', x, 1138 * k, 400 * k, k, { c: blue, s: 18 * k }),
      T('rebate', 'Up to $500 back from\nClearwater Power. We file\nthe paperwork for you.', x, 1174 * k, 400 * k, { s: 26 * k, f: 'Inter', wt: 500, c: ink, lh: 1.4, name: 'Rebate line' }),
      R('panel', 0, py, W, H - py, '#0E1319', { name: 'Panel' }), LINE('panel-rule', 0, py, W, ice, 3 * k, { name: 'Rule' }),
      COLS('specs', [['01', '48 amp Level 2', 'about 40 miles\nof range an hour'], ['02', 'Permit handled', 'we file it and meet\nthe inspector'], ['03', 'One visit', 'most installs are\ndone in a day']], x, py + 70 * k, W - 2 * x, k, { accent: ice, tf: 'Inter Tight', tw: 800, ts: 28, tls: -0.01, ruleOp: 0.3 }),
      BTN('cta', 'Get a free quote', x, H - 196 * k, 400 * k, 92 * k, { bg: ice, c: '#05080D', f: 'Inter Tight', wt: 800, s: 28 * k, ls: 0 }),
      T('phone', '(555) 017-6620', W - x - 440 * k, H - 192 * k, 440 * k, { s: 32 * k, f: 'Inter Tight', wt: 700, c: '#FFFFFF', al: 'right', name: 'Contact' }),
      T('url', 'haldenelectric.com', W - x - 440 * k, H - 142 * k, 440 * k, { s: 20 * k, f: 'Inter', wt: 500, c: '#FFFFFF', al: 'right', op: 0.75, name: 'Web address' })] }; } });

/* Now serving a new area: a dark panel with the headline and the neighbourhoods, the photo on the right */
addC({ id: 'tr-elec-new-area', name: 'Electrician new service area', size: 'ig-post', style: 'swiss', cats: ['launch', 'campaign', 'corporate'],
  tags: ['electrician', 'new service area', 'now serving', 'new location', 'launch', 'breaker panel', 'local business', 'neighbourhood'], brand: 'Fairbank Electric',
  build: (W, H) => { const k = W / 1080, x = 64 * k, pw = 500 * k, amber = '#F4B740', panel = '#0F1720';
    return { bg: panel, layers: [
      PIMG('photo', 'trades-24', pw, 0, W - pw, H),
      R('panel', 0, 0, pw, H, panel, { name: 'Panel' }), R('edge', pw, 0, 6 * k, H, amber, { name: 'Accent' }),
      MARK('brand', 'FAIRBANK', x, 64 * k, 400 * k, { s: 26 * k, ls: 0.3 }),
      CAP('brand-2', 'Electric', x, 100 * k, 400 * k, k, { s: 16 * k, c: amber }),
      ICON('pin', 'lucide:map-pin', x, 236 * k, 30 * k, amber, { sw: 2 }),
      CAP('label', 'New service area', x + 42 * k, 240 * k, 360 * k, k, { s: 18 * k, c: amber }),
      T('head', 'Now\nserving\nMaple\nHeights.', x - 3 * k, 286 * k, pw - 2 * x + 10 * k, { s: 86 * k, f: 'Fraunces', wt: 600, c: '#FFFFFF', lh: 0.98, ls: -0.01, name: 'Headline' }),
      T('areas', 'Also Brookside, Linden Park\nand Old Mill.', x, 668 * k, pw - 2 * x, { s: 21 * k, f: 'Inter', wt: 500, c: '#FFFFFF', lh: 1.45, op: 0.78, name: 'Line' }),
      LINE('accent', x, 776 * k, 60 * k, amber, 3 * k, { name: 'Rule' }),
      T('offer', '$75 off your first\nservice call', x, 800 * k, pw - 2 * x, { s: 32 * k, f: 'Inter Tight', wt: 800, c: '#FFFFFF', lh: 1.15, ls: -0.01, name: 'Offer' }),
      LINE('foot-rule', x, 922 * k, pw - 2 * x, '#FFFFFF', 1.5 * k, { op: 0.3, name: 'Rule' }),
      T('phone', '(555) 015-2048', x, 946 * k, pw - 2 * x, { s: 28 * k, f: 'Inter Tight', wt: 700, c: '#FFFFFF', name: 'Contact' }),
      T('url', 'fairbankelectric.com', x, 988 * k, pw - 2 * x, { s: 19 * k, f: 'Inter', wt: 500, c: '#FFFFFF', op: 0.75, name: 'Web address' })] }; } });

/* ---------- Locks and garage doors ---------- */
/* Grand opening flyer (A5): the doors at dusk above, a charcoal panel with brass type, three opening offers */
addC({ id: 'tr-lock-grand-opening', name: 'Locksmith and garage door grand opening', size: 'a5', style: 'luxury', cats: ['launch', 'event', 'campaign'],
  tags: ['locksmith', 'garage door', 'doors', 'grand opening', 'now open', 'new location', 'flyer', 'local business', 'brass'], brand: 'Keystone Lock & Door',
  build: (W, H) => { const k = W / 1080, x = 80 * k, brass = '#CDA86C', cream = '#F3EBDD', py = 820 * k;
    return { bg: '#15120F', layers: [PIMG('photo', 'trades-40', 0, 0, W, py),
      SCRIM('shade-top', 0, 0, W, 300 * k, '#000000', 'up', 0, 0.5),
      MARK('brand', 'KEYSTONE', x, 70 * k, 500 * k, { s: 30 * k, ls: 0.32 }),
      CAP('brand-2', 'Lock & Door', x, 112 * k, 500 * k, k, { s: 17 * k, c: brass }),
      R('panel', 0, py, W, H - py, '#15120F', { name: 'Panel' }),
      part('badge', { x: W - x - 250 * k, y: py - 140 * k, w: 250 * k, ring: 'GRAND OPENING • NOW OPEN • GRAND OPENING • NOW OPEN • ', center: 'NOW\nOPEN', bg: brass, ink: '#15120F', rs: 19, cs: 50, cf: 'Fraunces', cw: 600, rot: -8 }),
      CAP('label', 'Grand opening  ·  Saturday, March 6', x, py + 64 * k, 700 * k, k, { c: brass }),
      T('head', 'Now open\non Elm Street.', x - 4 * k, py + 100 * k, W - 2 * x, { s: 96 * k, f: 'Fraunces', wt: 600, c: cream, lh: 1.0, ls: -0.01, name: 'Headline' }),
      T('line', 'Locks, keys and garage doors, all under one roof.', x, py + 318 * k, W - 2 * x, { s: 26 * k, f: 'Inter', wt: 500, c: cream, op: 0.8, name: 'Line' }),
      COLS('offers', [['01', 'Free tune-up', 'on any garage door\nwith a lock rekey'], ['02', '20% off', 'smart locks during\nopening week'], ['03', 'Lockouts', 'same day help,\nseven days a week']], x, py + 400 * k, W - 2 * x, k, { c: cream, accent: brass, ts: 34 }),
      FOOT('foot', '214 Elm Street  ·  10 AM to 4 PM', '(555) 011-5307  ·  keystonelockdoor.com', x, H - 112 * k, W - 2 * x, k, { c: cream, s: 22, f: 'Inter', wt: 600 })] }; } });

module.exports = {};
