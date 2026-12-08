/* Campaign posters: skincare and beauty, drinks and water. Brands are invented. */
'use strict';
const { L, STACK, BIG, CALL, part, STK, BLEED, PIMG, BAND, MARK, addC } = require('./_campaign-lib');
const { T, R, RR, E, SCRIM, BTN, LINE } = L;
const LIME = '#D4FF3A';

/* ---------- Skincare ---------- */
/* Hand-held serum in the sky, floating review cards, a small italic condensed line at the bottom */
addC({ id: 'cp-serum-reviews', name: 'Serum in the sky, reviews', size: 'ig-portrait', style: 'minimal', cats: ['beauty', 'launch'], tags: ['skincare', 'serum', 'reviews', 'testimonial', 'sky', 'ugc'], brand: 'Solenne',
  build: (W, H) => { const k = W / 1080; return { bg: '#7FB2E5', layers: [BLEED('photo', 'beauty-01', W, H),
    part('review', { x: 50 * k, y: 140 * k, w: 430 * k, theme: 'glass', name: 'Priya S.', quote: 'Two weeks in and my skin finally looks rested.', photo: 'stock:campaign-people#6', qs: 24, rot: -3 }),
    part('review', { x: W - 470 * k, y: 470 * k, w: 420 * k, theme: 'glass', name: 'Leo M.', quote: 'Sinks in fast. No sticky finish at all.', photo: 'stock:campaign-people#3', qs: 24, rot: 3 }),
    part('chat', { x: 60 * k, y: 760 * k, w: 360 * k, text: 'ok this serum is actually unreal', s: 26 }),
    T('line', 'the serum your skin keeps asking for', 0, H - 120 * k, W, { s: 44 * k, f: 'Barlow Condensed', wt: 700, it: true, c: '#FFFFFF', al: 'center', up: true, ls: 0.02, shadow: { color: 'rgba(0,30,70,.25)', blur: 20, x: 0, y: 4 } }),
    MARK('brand', 'SOLENNE', 0, 60 * k, W, { s: 34 * k, al: 'center', f: 'Inter Tight', wt: 800, ls: 0.3 })] }; } });

/* Sunscreen in hand, centred serif title, review cards left and right */
addC({ id: 'cp-sun-sorted', name: 'Sun, sorted', size: 'ig-portrait', style: 'serif', cats: ['beauty', 'launch'], tags: ['sunscreen', 'spf', 'reviews', 'chat', 'sky', 'summer'], brand: 'Daybreak',
  build: (W, H) => { const k = W / 1080; return { bg: '#A9C9E6', layers: [BLEED('photo', 'beauty-02', W, H),
    T('title', 'Sun, sorted.', 0, 80 * k, W, { s: 116 * k, f: 'Fraunces', wt: 600, it: true, c: '#FFFFFF', al: 'center', ls: -0.02, shadow: { color: 'rgba(20,40,70,.2)', blur: 24, x: 0, y: 6 } }),
    T('sub', 'DAYBREAK SPF 50 · INVISIBLE FINISH', 0, 230 * k, W, { s: 26 * k, f: 'Inter', wt: 700, c: '#FFFFFF', al: 'center', ls: 0.14 }),
    part('review', { x: 40 * k, y: 640 * k, w: 380 * k, name: 'Hana T.', quote: 'Zero white cast on my skin. Finally.', photo: 'stock:campaign-people#9', qs: 22 }),
    part('review', { x: W - 420 * k, y: 900 * k, w: 380 * k, name: 'Marco D.', quote: 'Wore it to the beach all day. No burn.', photo: 'stock:campaign-people#1', qs: 22 }),
    part('chat', { x: W - 400 * k, y: 470 * k, w: 340 * k, text: 'which one is this??', side: 'right', bg: '#2F6BFF', ink: '#FFFFFF', s: 26 })] }; } });

/* DEWY SKIN SUN PROOF — tennis-court flat lay, stacked condensed white, lime script, a wavy badge */
addC({ id: 'cp-dewy-court', name: 'Dewy skin, sun proof', size: 'ig-post', style: 'bold', cats: ['beauty', 'launch'], tags: ['skincare', 'spf', 'tennis', 'badge', 'script', 'summer'], brand: 'Daybreak',
  build: (W, H) => { const k = W / 1080; const head = STACK('headline', 'DEWY SKIN\nSUN PROOF', 60 * k, 60 * k, 560 * k, { c: '#FFFFFF', al: 'left' });
    return { bg: '#2C6B45', layers: [BLEED('photo', 'beauty-03', W, H), head,
      T('script', 'Spray-on → zero hassle', 60 * k, head.y + head.h + 14 * k, 640 * k, { s: 64 * k, f: 'Yellowtail', c: LIME, rot: -4 }),
      part('badge', { x: W - 330 * k, y: H - 340 * k, w: 280 * k, ring: 'GLOBAL STANDARD • SKINCARE • ', center: 'SPF\n50', bg: LIME, ink: '#1E3D2A', rs: 23, cs: 58, cf: 'Anton', cw: 400, rot: -12 }),
      T('url', 'daybreak.skin', 60 * k, H - 100 * k, 500 * k, { s: 30 * k, f: 'Inter', wt: 700, c: '#FFFFFF' })] }; } });

/* Routine story: social stickers around a moisturiser moment */
addC({ id: 'cp-routine-story', name: 'Two-minute routine story', size: 'story', style: 'playful', cats: ['beauty', 'personal'], tags: ['skincare', 'men', 'question box', 'emoji slider', 'link sticker', 'social'], brand: 'Base Layer',
  build: (W, H) => { const k = W / 1080; return { bg: '#DCE7EC', layers: [BLEED('photo', 'beauty-07', W, H),
    part('question', { x: 60 * k, y: H - 880 * k, w: 520 * k, title: 'What’s your 2-minute routine?', photo: 'stock:campaign-beauty#6', colors: ['#3BA7FF', '#6C5CFF'] }),
    part('slider', { x: W - 560 * k, y: H - 560 * k, w: 500 * k, title: 'How fresh do you feel?', value: 0.8 }),
    part('link', { x: W / 2 - 250 * k, y: H - 300 * k, w: 500 * k, text: 'BASELAYER.CO/ROUTINE' })] }; } });

/* Barrier cream — quiet luxury with benefit pills */
addC({ id: 'cp-barrier-cream', name: 'Barrier cream', size: 'ig-post', style: 'luxury', cats: ['beauty', 'luxury', 'launch'], tags: ['skincare', 'cream', 'jar', 'minimal', 'benefits'], brand: 'Maison Mirel',
  build: (W, H) => { const k = W / 1080; const pills = ['CERAMIDES', 'NO FRAGRANCE', '72H MOISTURE'];
    return { bg: '#EEDDD8', layers: [BLEED('photo', 'beauty-04', W, H), SCRIM('shade', 0, 0, W, 420 * k, '#FFFFFF', 'up', 0, 0.55),
      T('brand', 'MAISON MIREL', 0, 70 * k, W, { s: 24 * k, f: 'Inter', wt: 600, c: '#4A2F2A', al: 'center', ls: 0.4 }),
      T('head', 'Barrier Cream', 0, 120 * k, W, { s: 96 * k, f: 'Fraunces', wt: 600, c: '#4A2F2A', al: 'center', ls: -0.02 }),
      pills.map((p, i) => { const w = 250 * k, x = W / 2 - (3 * w + 40 * k) / 2 + i * (w + 20 * k); return BTN('pill-' + i, p, x, 250 * k, w, 56 * k, { outline: 2 * k, c: '#4A2F2A', s: 18 * k, f: 'Inter', wt: 700, ls: 0.12 }); })] }; } });

/* THE TRIO — three serums, numbered */
addC({ id: 'cp-the-trio', name: 'The trio', size: 'ig-portrait', style: 'editorial', cats: ['beauty', 'luxury'], tags: ['serum', 'dropper', 'set', 'gift', 'amber'], brand: 'Solenne',
  build: (W, H) => { const k = W / 1080; const head = STACK('headline', 'THE\nTRIO', 60 * k, 60 * k, 330 * k, { c: '#5A3A1C', al: 'left' });
    const items = [['01', 'Vitamin C', 'brightens'], ['02', 'Niacinamide', 'balances'], ['03', 'Retinal', 'renews']];
    return { bg: '#F2E3CF', layers: [BLEED('photo', 'beauty-06', W, H), head,
      items.map((it, i) => [T('n' + i, it[0], 440 * k + i * 205 * k, 80 * k, 190 * k, { s: 22 * k, f: 'Space Mono', wt: 700, c: '#5A3A1C' }),
        T('t' + i, it[1], 440 * k + i * 205 * k, 112 * k, 195 * k, { s: 28 * k, f: 'Fraunces', wt: 600, c: '#5A3A1C' }),
        T('d' + i, it[2], 440 * k + i * 205 * k, 152 * k, 190 * k, { s: 22 * k, f: 'Inter', c: '#5A3A1C', op: 0.75 })]),
      T('offer', 'The set, £68 — save 20% this month', 0, H - 110 * k, W, { s: 32 * k, f: 'Inter', wt: 600, c: '#3B2612', al: 'center' })] }; } });

/* Glow quote — big serif quote, stars, review count */
addC({ id: 'cp-glow-quote', name: 'Glow review quote', size: 'ig-portrait', style: 'serif', cats: ['beauty', 'quote'], tags: ['review', 'testimonial', 'stars', 'portrait', 'glow'], brand: 'Solenne',
  build: (W, H) => { const k = W / 1080; return { bg: '#9CC0E4', layers: [BLEED('photo', 'beauty-05', W, H), SCRIM('shade', 0, H * 0.48, W, H * 0.52, '#0D2238', 'down', 0, 0.75),
    STK('stars', 'stars-5', 70 * k, H - 470 * k, 230 * k, ['#FFD23F']),
    T('quote', '“I stopped wearing foundation. That’s the review.”', 70 * k, H - 410 * k, W - 140 * k, { s: 64 * k, f: 'Fraunces', wt: 600, it: true, c: '#FFFFFF', lh: 1.12 }),
    T('who', 'AMARA, 29 · VERIFIED BUYER', 70 * k, H - 180 * k, 600 * k, { s: 22 * k, f: 'Inter', wt: 700, c: '#FFFFFF', ls: 0.12 }),
    T('count', '4.9 from 12,400 reviews', W - 470 * k, H - 180 * k, 400 * k, { s: 22 * k, f: 'Inter', wt: 600, c: '#FFFFFF', al: 'right' }),
    MARK('brand', 'SOLENNE', 70 * k, 70 * k, 400 * k, { s: 30 * k, f: 'Inter Tight', wt: 800, ls: 0.3 })] }; } });

/* Skin has no expiry date — mature skincare story */
addC({ id: 'cp-no-expiry', name: 'No expiry date', size: 'story', style: 'serif', cats: ['beauty', 'wellness'], tags: ['mature', 'skincare', 'review', 'serif', 'inclusive'], brand: 'Maison Mirel',
  build: (W, H) => { const k = W / 1080; return { bg: '#EFE6DC', layers: [BLEED('photo', 'beauty-11', W, H),
    T('head', 'Skin has\nno expiry\ndate.', W - 470 * k, 150 * k, 420 * k, { s: 96 * k, al: 'right', f: 'Instrument Serif', wt: 400, c: '#2E241C', lh: 1.0 }),
    part('review', { x: 70 * k, y: H - 470 * k, w: 560 * k, name: 'Celine, 61', quote: 'Kind to my skin and it shows. My daughter stole a jar.', photo: 'stock:campaign-beauty#10', qs: 25 }),
    MARK('brand', 'MAISON MIREL', 70 * k, H - 140 * k, 500 * k, { s: 26 * k, f: 'Inter', wt: 700, c: '#2E241C', ls: 0.35 })] }; } });

/* RED ALERT — lipstick sale with a band and a burst */
addC({ id: 'cp-red-alert', name: 'Red alert sale', size: 'ig-post', style: 'retail', cats: ['beauty', 'sale'], tags: ['lipstick', 'makeup', 'red', 'sale', 'marquee', 'burst'], brand: 'Rouge Club',
  build: (W, H) => { const k = W / 1080; const head = STACK('headline', 'RED\nALERT', 60 * k, 80 * k, 420 * k, { c: '#FFFFFF', al: 'left' });
    return { bg: '#C8102E', layers: [BLEED('photo', 'beauty-09', W, H), head,
      BAND('band', 'THE RED EDIT — 30% OFF', H - 100 * k, W, 100 * k, '#FFFFFF', '#C8102E'),
      part('burst', { x: W - 330 * k, y: 70 * k, w: 270 * k, text: '30%\nOFF', bg: '#FFE14D', s: 70, f: 'Anton', wt: 400, rot: 12 })] }; } });

/* Pool-proof body SPF — link banner */
addC({ id: 'cp-pool-proof', name: 'Pool-proof SPF banner', size: 'web-og', style: 'minimal', cats: ['beauty', 'travel'], tags: ['bodycare', 'spf', 'pool', 'summer', 'banner'], brand: 'Daybreak',
  build: (W, H) => { const k = H / 628; return { bg: '#58C6D9', layers: [BLEED('photo', 'beauty-10', W, H),
    T('head', 'Pool-proof\nbody SPF', 60 * k, 150 * k, 520 * k, { s: 84 * k, f: 'Inter Tight', wt: 800, c: '#FFFFFF', lh: 0.98, ls: -0.03, shadow: { color: 'rgba(0,60,80,.3)', blur: 20, x: 0, y: 4 } }),
    T('sub', '80 minutes water resistant', 60 * k, 350 * k, 520 * k, { s: 28 * k, f: 'Inter', wt: 600, c: '#FFFFFF' }),
    part('badge', { x: W - 260 * k, y: 40 * k, w: 210 * k, ring: 'WATER RESISTANT • REEF CONSCIOUS • ', mark: 'drop', markColors: ['#2F80FF'], bg: '#FFFFFF', ink: '#0B4B5C', rs: 15 })] }; } });

/* Texture you can feel — a pin */
addC({ id: 'cp-texture-pin', name: 'Texture you can feel', size: 'pin', style: 'minimal', cats: ['beauty'], tags: ['texture', 'swatch', 'gel', 'macro', 'pink'], brand: 'Solenne',
  build: (W, H) => { const k = W / 1000; return { bg: '#F4E1E4', layers: [BLEED('photo', 'beauty-08', W, H),
    T('head', 'Texture\nyou can feel.', 60 * k, 80 * k, W - 120 * k, { s: 100 * k, f: 'Fraunces', wt: 600, c: '#3F1F2A', lh: 1.0, ls: -0.02 }),
    T('sub', 'Pink clay gel cleanser', 60 * k, H - 140 * k, 600 * k, { s: 34 * k, f: 'Inter', wt: 600, c: '#3F1F2A' }),
    STK('sparkle', 'sparkle', W - 180 * k, H - 200 * k, 110 * k, ['#FFFFFF'])] }; } });

/* ---------- Drinks ---------- */
/* BIG FLAVOR ENERGY — coral can in the sky, rounded serif */
addC({ id: 'cp-big-flavor', name: 'Big flavor energy', size: 'ig-portrait', style: 'playful', cats: ['food', 'launch'], tags: ['soda', 'can', 'sky', 'drink', 'rounded serif'], brand: 'Fizzwell',
  build: (W, H) => { const k = W / 1080; const head = STACK('headline', 'big\nflavor\nenergy', 70 * k, 70 * k, 520 * k, { f: 'Shrikhand', c: '#FFFFFF', al: 'left', lh: 1.0, shadow: { color: 'rgba(190,60,40,.35)', blur: 0, x: 8, y: 8 } });
    return { bg: '#5E9FE0', layers: [BLEED('photo', 'drinks-01', W, H), head,
      part('burst', { x: W - 320 * k, y: H - 360 * k, w: 260 * k, text: '0g\nSUGAR', bg: '#FF6F59', ink: '#FFFFFF', s: 56, f: 'Shrikhand', wt: 400, rot: -10 }),
      T('flav', 'GRAPEFRUIT CORAL · NEW', 70 * k, H - 110 * k, 600 * k, { s: 28 * k, f: 'Inter', wt: 800, c: '#FFFFFF', ls: 0.1 })] }; } });

/* Colour-block grid: two photos, two panels of type */
addC({ id: 'cp-flavor-blocks', name: 'Flavor colour blocks', size: 'ig-post', style: 'playful', cats: ['food', 'launch'], tags: ['soda', 'colour block', 'grid', 'drink', 'retro'], brand: 'Fizzwell',
  build: (W, H) => { const k = W / 1080, h2 = H / 2, w2 = W / 2; return { bg: '#FFFFFF', layers: [
    PIMG('p1', 'drinks-03', 0, 0, w2, h2), R('b1', w2, 0, w2, h2, '#FF6FA8', { name: 'Panel' }),
    R('b2', 0, h2, w2, h2, '#FF7A1A', { name: 'Panel' }), PIMG('p2', 'drinks-04', w2, h2, w2, h2),
    T('t1', 'big\nflavor\nenergy', w2 + 40 * k, 70 * k, w2 - 80 * k, { s: 104 * k, f: 'Shrikhand', c: '#FFF4D6', lh: 0.98 }),
    T('t2', 'Lime, grapefruit\n& a little bit loud.', 40 * k, h2 + 60 * k, w2 - 80 * k, { s: 42 * k, f: 'Fraunces', wt: 900, c: '#FFF4D6', lh: 1.05 }),
    T('t3', 'FIZZWELL', 40 * k, H - 100 * k, w2 - 80 * k, { s: 40 * k, f: 'Shrikhand', c: '#FFF4D6' }),
    STK('spark', 'sparkles-3', w2 + w2 - 170 * k, h2 - 190 * k, 140 * k, ['#FFF4D6'])] }; } });

/* Water from somewhere quieter — almost nothing on the page */
addC({ id: 'cp-quiet-water', name: 'Quiet water', size: 'ig-portrait', style: 'minimal', cats: ['food', 'wellness'], tags: ['water', 'bottle', 'sky', 'minimal', 'calm'], brand: 'Altura',
  build: (W, H) => { const k = W / 1080; return { bg: '#CFE0EF', layers: [BLEED('photo', 'drinks-02', W, H),
    T('line', 'Water, from somewhere quieter.', 0, 140 * k, W, { s: 44 * k, f: 'Instrument Serif', wt: 400, it: true, c: '#20374F', al: 'center' }),
    T('brand', 'ALTURA', 0, 80 * k, W, { s: 24 * k, f: 'Inter', wt: 700, c: '#20374F', al: 'center', ls: 0.5 })] }; } });

/* NO CRASH. JUST GO. — dark energy drink */
addC({ id: 'cp-no-crash', name: 'No crash energy', size: 'story', style: 'tech', cats: ['food', 'fitness', 'launch'], tags: ['energy drink', 'dark', 'electric', 'can', 'lightning'], brand: 'Voltline',
  build: (W, H) => { const k = W / 1080; const head = STACK('headline', 'NO CRASH.\nJUST GO.', 60 * k, 140 * k, W - 120 * k, { c: '#3DF2FF', tfx: { skew: -8 } });
    return { bg: '#05070D', layers: [BLEED('photo', 'drinks-07', W, H), head,
      CALL('c1', '160 MG CAFFEINE', 'from green tea', 60 * k, H - 330 * k, 440 * k, { s: 24 * k, c: '#FFFFFF' }),
      CALL('c2', 'ZERO SUGAR', 'zero excuses', W - 500 * k, H - 330 * k, 440 * k, { s: 24 * k, al: 'right', c: '#FFFFFF' }),
      STK('bolt', 'lightning', W / 2 - 50 * k, H - 260 * k, 100 * k, ['#3DF2FF', '#05070D']),
      MARK('brand', 'VOLTLINE', 0, H - 110 * k, W, { s: 40 * k, al: 'center', f: 'Anton', wt: 400, ls: 0.2 })] }; } });

/* Summer is back — friends, a band, landscape */
addC({ id: 'cp-summer-picnic-banner', name: 'Summer picnic banner', size: 'banner-hd', style: 'playful', cats: ['food', 'event'], tags: ['friends', 'summer', 'banner', 'marquee', 'drink'], brand: 'Fizzwell',
  build: (W, H) => { const k = H / 1080; return { bg: '#F5B841', layers: [BLEED('photo', 'drinks-05', W, H), SCRIM('shade', 0, 0, W * 0.6, H, '#3A1C00', 'left', 0, 0.6),
    T('head', 'Summer\ntastes\nlouder.', 90 * k, 120 * k, 800 * k, { s: 170 * k, f: 'Shrikhand', c: '#FFF4D6', lh: 0.98 }),
    BAND('band', 'SUMMER IS BACK', H - 120 * k, W, 120 * k, '#FF6FA8', '#FFF4D6', { f: 'Shrikhand' })] }; } });

/* Cold brew season */
addC({ id: 'cp-cold-brew', name: 'Cold brew season', size: 'ig-portrait', style: 'serif', cats: ['food'], tags: ['coffee', 'iced', 'cafe', 'serif', 'price'], brand: 'Morrow Coffee',
  build: (W, H) => { const k = W / 1080; return { bg: '#3B2416', layers: [BLEED('photo', 'drinks-06', W, H), SCRIM('shade', 0, 0, W, H * 0.45, '#1E1009', 'up', 0, 0.7),
    T('head', 'Cold brew\nseason', 70 * k, 90 * k, W - 140 * k, { s: 130 * k, f: 'Young Serif', c: '#FFF1E0', lh: 1.0 }),
    part('badge', { x: W - 330 * k, y: H - 360 * k, w: 270 * k, art: 'scallop-stamp', ring: 'MORROW COFFEE • ICED • ', center: '£3', bg: '#FFF1E0', ink: '#3B2416', colors: ['#FFF1E0', '#3B2416'], rs: 21, cs: 80, cf: 'Young Serif', cw: 400, rot: 8 })] }; } });

/* FIZZ — arched word over sparkling orange */
addC({ id: 'cp-fizz-arch', name: 'Fizz arch', size: 'ig-post', style: 'playful', cats: ['food', 'launch'], tags: ['orange', 'sparkling', 'arch', 'warp', 'drink'], brand: 'Fizzwell',
  build: (W, H) => { const k = W / 1080; return { bg: '#FF8A1F', layers: [BLEED('photo', 'drinks-09', W, H),
    BIG('headline', 'FIZZ', 190 * k, 90 * k, 700 * k, { f: 'Shrikhand', c: '#FFF4D6', h: 320 * k, max: 300 * k, tfx: { warp: { kind: 'arch', amount: 0.35 } } }),
    T('sub', 'Sparkling orange · real fruit · 45 kcal', 0, H - 100 * k, W, { s: 32 * k, f: 'Inter', wt: 700, c: '#FFF4D6', al: 'center' })] }; } });

/* Single origin no. 7 — a coffee bag launch */
addC({ id: 'cp-single-origin', name: 'Single origin no. 7', size: 'ig-post', style: 'minimal', cats: ['food', 'launch'], tags: ['coffee', 'bag', 'kraft', 'minimal', 'roastery'], brand: 'Morrow Coffee',
  build: (W, H) => { const k = W / 1080; return { bg: '#F3EBDD', layers: [BLEED('photo', 'drinks-10', W, H),
    T('no', 'No. 7', 70 * k, 70 * k, 400 * k, { s: 96 * k, f: 'Fraunces', wt: 600, it: true, c: '#3B2416' }),
    T('origin', 'HUILA, COLOMBIA\nWASHED · 1,750 M\nCHERRY, CACAO, PANELA', 70 * k, 200 * k, 500 * k, { s: 22 * k, f: 'Space Mono', c: '#3B2416', lh: 1.6 }),
    T('brand', 'MORROW COFFEE ROASTERS', 70 * k, H - 100 * k, 600 * k, { s: 22 * k, f: 'Inter', wt: 700, c: '#3B2416', ls: 0.2 })] }; } });

/* Refill. Repeat. — hydration story with an emoji slider */
addC({ id: 'cp-refill-repeat', name: 'Refill, repeat', size: 'story', style: 'playful', cats: ['fitness', 'wellness'], tags: ['water', 'bottle', 'hydrate', 'emoji slider', 'social'], brand: 'Altura',
  build: (W, H) => { const k = W / 1080; return { bg: '#CFE6F5', layers: [BLEED('photo', 'drinks-08', W, H), SCRIM('shade', 0, 0, W, H * 0.35, '#0B2A44', 'up', 0, 0.55),
    T('head', 'Refill.\nRepeat.', 70 * k, 140 * k, W - 140 * k, { s: 150 * k, f: 'Inter Tight', wt: 900, c: '#FFFFFF', lh: 0.95, ls: -0.04 }),
    part('slider', { x: W / 2 - 290 * k, y: H - 470 * k, w: 580 * k, title: 'How much water today?', value: 0.55, colors: ['#3BA7FF', '#2FE0C8'] }),
    part('mention', { x: W / 2 - 180 * k, y: H - 220 * k, w: 360 * k, text: '@alturawater', colors: ['#2F80FF', '#2FE0C8'] })] }; } });
