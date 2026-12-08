/* Campaign posters: snacks and food, tech product launches (minimal, Apple-like), startup launches (launch day,
   waitlist, funding, features, hiring, changelog, metrics, demo day). Brands, investors and numbers are invented. */
'use strict';
const { L, STACK, BIG, CALL, part, STK, BLEED, PIMG, BAND, MARK, addC, fitSize } = require('./_campaign-lib');
const { T, R, RR, E, SCRIM, BTN, LINE, VLINE } = L;

/* ---------- Snacks and food ---------- */
/* THE TRUTH — magenta, huge pink words split around the bar, three round benefit badges */
addC({ id: 'cp-the-truth', name: 'The truth bar', size: 'ig-portrait', style: 'bold', cats: ['food', 'wellness', 'launch'], tags: ['snack bar', 'nuts', 'berries', 'benefits', 'badges', 'magenta'], brand: 'Truthbar',
  build: (W, H) => { const k = W / 1080; const pink = '#FF8FD0';
    const badges = [['100%\nNATURAL', 'NATURAL INGREDIENTS • '], ['1 OF\nYOUR 5', 'ONE OF YOUR FIVE A DAY • '], ['NO\nADDED\nSUGAR', 'NO ADDED SUGAR • NONE • ']];
    return { bg: '#B0145E', layers: [BLEED('photo', 'snacks-01', W, H),
      BIG('the', 'THE', 60 * k, 60 * k, W - 120 * k, { f: 'Anton', c: pink, h: 340 * k, max: 420 * k }),
      BIG('truth', 'TRUTH', 40 * k, H - 640 * k, W - 80 * k, { f: 'Anton', c: pink, h: 330 * k }),
      badges.map((b, i) => part('badge', { x: 45 * k + i * 345 * k, y: H - 300 * k, w: 260 * k, ring: b[1], center: b[0], bg: '#FFFFFF', ink: '#B0145E', rs: 17, cs: b[0].split('\n').length > 2 ? 40 : 48, cf: 'Anton', cw: 400, rot: [-8, 4, -4][i] }))] }; } });

/* BACK TO NATURE — landscape colour-block grid with retro type, script, sparkles and stickers */
addC({ id: 'cp-back-to-nature', name: 'Back to nature banner', size: 'banner-hd', style: 'retro', cats: ['food', 'launch'], tags: ['snacks', 'retro', 'colour block', 'stickers', 'peace', 'banner'], brand: 'Sunny Fields',
  build: (W, H) => { const k = H / 1080, c1 = W * 0.36, c2 = W * 0.68, r1 = H * 0.5;
    return { bg: '#FF8A3D', layers: [
      R('b1', 0, 0, c1, H, '#FF8A3D', { name: 'Panel' }), PIMG('p1', 'snacks-02', c1, 0, c2 - c1, r1), R('b2', c1, r1, c2 - c1, H - r1, '#C9B6F2', { name: 'Panel' }),
      R('b3', c2, 0, W - c2, r1, '#FFD84D', { name: 'Panel' }), PIMG('p2', 'snacks-05', c2, r1, W - c2, H - r1),
      T('since', 'Since 1998', 70 * k, 110 * k, c1 - 140 * k, { s: 72 * k, f: 'Yellowtail', c: '#FFF4D6' }),
      T('head', 'BACK TO\nNATURE', 70 * k, 240 * k, c1 - 140 * k, { s: 150 * k, f: 'Righteous', c: '#FFF4D6', lh: 0.95 }),
      T('sub', 'Crunchy, honest snacks\nfrom real farms.', 70 * k, 600 * k, c1 - 140 * k, { s: 40 * k, f: 'Inter', wt: 700, c: '#5A1E00', lh: 1.2 }),
      part('burst', { x: c1 + 40 * k, y: r1 + 60 * k, w: 290 * k, text: 'HAPPY\nDAYS', bg: '#FFD84D', ink: '#5A1E00', s: 56, f: 'Righteous', wt: 400, rot: -10 }),
      part('badge', { x: c2 - 300 * k, y: r1 + 210 * k, w: 260 * k, ring: "KEEPIN' IT REAL • KEEPIN' IT REAL • ", mark: 'peace-hand', markColors: ['#FFD84D', '#5A1E00'], bg: '#FF8A3D', ink: '#FFF4D6', rs: 22, rot: 8 }),
      STK('spark1', 'sparkles-3', c2 + 60 * k, 60 * k, 200 * k, ['#FF8A3D']),
      T('brand', 'SUNNY\nFIELDS', c2 + 60 * k, r1 - 300 * k, W - c2 - 120 * k, { s: 110 * k, f: 'Righteous', c: '#5A1E00', lh: 0.95 }),
      STK('daisy', 'flower-daisy', 60 * k, H - 260 * k, 200 * k, ['#FFF4D6', '#FFD84D'])] }; } });

/* CRUNCH TIME — wavy headline, new flavour burst */
addC({ id: 'cp-crunch-time', name: 'Crunch time', size: 'ig-post', style: 'playful', cats: ['food', 'launch'], tags: ['chips', 'crisps', 'wave', 'warp', 'new flavour', 'lilac'], brand: 'Crunchery',
  build: (W, H) => { const k = W / 1080; return { bg: '#B9A3F0', layers: [BLEED('photo', 'snacks-02', W, H),
    BIG('headline', 'CRUNCH TIME', 50 * k, 70 * k, W - 100 * k, { f: 'Titan One', c: '#FFE14D', h: 230 * k, stroke: { width: 6 * k, color: '#2B145E' }, tfx: { warp: { kind: 'wave', amount: 0.35, waves: 1.5 } } }),
    part('burst', { x: 60 * k, y: H - 340 * k, w: 280 * k, text: 'NEW\nFLAVOR', bg: '#FF5A8A', ink: '#FFFFFF', s: 50, f: 'Titan One', wt: 400, rot: -12 }),
    T('flavor', 'Smoky Lime & Sea Salt', W - 560 * k, H - 110 * k, 500 * k, { s: 36 * k, f: 'Inter', wt: 800, c: '#2B145E', al: 'right' })] }; } });

/* Baked this morning — cookies with a receipt sticker */
addC({ id: 'cp-baked-this-morning', name: 'Baked this morning', size: 'ig-portrait', style: 'serif', cats: ['food'], tags: ['cookies', 'bakery', 'receipt', 'mint', 'order'], brand: 'Crumb & Co',
  build: (W, H) => { const k = W / 1080; return { bg: '#BFE8CF', layers: [BLEED('photo', 'snacks-03', W, H),
    T('head', 'Baked\nthis\nmorning.', 70 * k, 80 * k, 600 * k, { s: 120 * k, f: 'Young Serif', c: '#1F3D2B', lh: 0.98 }),
    part('receipt', { x: W - 330 * k, y: H - 520 * k, w: 270 * k, title: 'CRUMB & CO', lines: ['3 x CHOC CHUNK', '1 x OAT & RAISIN', 'PICKUP     8:00 AM'], total: 'TOTAL      £9.60', rot: 6 })] }; } });

/* Breakfast, but louder — granola story with a question box */
addC({ id: 'cp-breakfast-louder', name: 'Breakfast, but louder', size: 'story', style: 'playful', cats: ['food', 'wellness'], tags: ['granola', 'breakfast', 'question box', 'social', 'orange'], brand: 'Sunny Fields',
  build: (W, H) => { const k = W / 1080; return { bg: '#FF7A1A', layers: [BLEED('photo', 'snacks-04', W, H), SCRIM('shade', 0, 0, W, H * 0.33, '#4A1800', 'up', 0, 0.6),
    T('head', 'Breakfast,\nbut louder.', 70 * k, 150 * k, W - 140 * k, { s: 130 * k, f: 'Fraunces', wt: 900, c: '#FFF4D6', lh: 0.98 }),
    part('question', { x: W / 2 - 280 * k, y: H - 470 * k, w: 560 * k, title: 'Best granola topping?', photo: 'stock:campaign-people#6', colors: ['#FF7A1A', '#FF3B6B'] })] }; } });

/* SMASH SMASH SMASH — echo headline */
addC({ id: 'cp-smash', name: 'Smash Tuesdays', size: 'ig-post', style: 'bold', cats: ['food', 'sale'], tags: ['burger', 'fast food', 'echo', 'red', 'deal'], brand: 'Smash Bros Diner',
  build: (W, H) => { const k = W / 1080; return { bg: '#E3120B', layers: [BLEED('photo', 'snacks-07', W, H),
    BIG('headline', 'SMASH', 60 * k, 360 * k, W - 120 * k, { f: 'Anton', c: '#FFE14D', h: 300 * k, tfx: { echo: { count: 2, dx: 0, dy: -0.36, outline: true, fade: false, color: '#FFE14D' } } }),
    BTN('deal', '2 FOR 1 TUESDAYS', W / 2 - 260 * k, H - 150 * k, 520 * k, 96 * k, { bg: '#111111', c: '#FFE14D', f: 'Anton', wt: 400, s: 44 * k, ls: 0.04 })] }; } });

/* Pistachio season — ice cream with sparkles and a NEW badge */
addC({ id: 'cp-pistachio-season', name: 'Pistachio season', size: 'ig-portrait', style: 'playful', cats: ['food'], tags: ['ice cream', 'dessert', 'pink', 'sparkles', 'summer'], brand: 'Scoopery',
  build: (W, H) => { const k = W / 1080; return { bg: '#F7C9D4', layers: [BLEED('photo', 'snacks-08', W, H),
    T('head', 'Pistachio\nseason', 70 * k, 90 * k, 640 * k, { s: 140 * k, f: 'Shrikhand', c: '#6D9B3A', lh: 0.98 }),
    STK('spark', 'sparkles-3', W - 300 * k, 420 * k, 200 * k, ['#FFFFFF']),
    part('badge', { x: 70 * k, y: H - 350 * k, w: 260 * k, ring: 'NEW • NEW • NEW • NEW • ', center: 'NEW', bg: '#6D9B3A', ink: '#FFF4D6', rs: 24, cs: 52, cf: 'Shrikhand', cw: 400, rot: -10 })] }; } });

/* Treat yourself — doughnut story with a mention and a heart stream */
addC({ id: 'cp-treat-yourself', name: 'Treat yourself', size: 'story', style: 'playful', cats: ['food', 'personal'], tags: ['doughnut', 'sweet', 'mention', 'hearts', 'social'], brand: 'Glaze Theory',
  build: (W, H) => { const k = W / 1080; return { bg: '#F4C8DA', layers: [BLEED('photo', 'snacks-06', W, H),
    T('head', 'Treat\nyourself.', 70 * k, 140 * k, W - 140 * k, { s: 170 * k, f: 'Shrikhand', c: '#FFFFFF', lh: 0.95, shadow: { color: 'rgba(160,40,90,.35)', blur: 0, x: 8, y: 8 } }),
    STK('hearts', 'heart-stream', W - 230 * k, H - 760 * k, 170 * k, null),
    part('mention', { x: W / 2 - 200 * k, y: H - 220 * k, w: 400 * k, text: '@glazetheory' })] }; } });

/* Snack brighter — link banner */
addC({ id: 'cp-snack-brighter', name: 'Snack brighter banner', size: 'web-og', style: 'bold', cats: ['food', 'wellness'], tags: ['berries', 'fruit', 'banner', 'healthy'], brand: 'Truthbar',
  build: (W, H) => { const k = H / 628; return { bg: '#1D2F9E', layers: [BLEED('photo', 'snacks-09', W, H),
    R('panel', 50 * k, 150 * k, 520 * k, 330 * k, '#FFFFFF', { name: 'Panel' }),
    T('head', 'Snack\nbrighter.', 90 * k, 180 * k, 460 * k, { s: 92 * k, f: 'Anton', c: '#1D2F9E', lh: 0.95 }),
    T('sub', 'Real fruit bars · 4 new flavours', 90 * k, 400 * k, 460 * k, { s: 26 * k, f: 'Inter', wt: 700, c: '#1D2F9E' })] }; } });

/* ---------- Tech, minimal ---------- */
function appleish(o) {
  return (W, H) => { const k = W / 1080, ink = o.ink || '#1D1D1F', top = o.top || 90;
    return { bg: o.bg, layers: [BLEED('photo', o.photo, W, H),
      T('name', o.name, 0, top * k, W, { s: (o.ns || 76) * k, f: 'Inter Tight', wt: 700, c: ink, al: 'center', ls: -0.03, fill: o.grad ? { type: 'linear', colors: o.grad, angle: 0 } : null }),
      T('line', o.line, 0, (top + (o.ns || 76) * 1.18) * k, W, { s: 40 * k, f: 'Inter Tight', wt: 500, c: ink, al: 'center', op: 0.82 }),
      T('price', o.price, 0, H - 170 * k, W, { s: 30 * k, f: 'Inter', wt: 500, c: ink, al: 'center', op: 0.85 }),
      T('links', 'Learn more  ›      Buy  ›', 0, H - 118 * k, W, { s: 30 * k, f: 'Inter', wt: 500, c: o.link || '#0A66D9', al: 'center' })] }; };
}
addC({ id: 'cp-halo-buds', name: 'Earbuds launch', size: 'ig-portrait', style: 'minimal', cats: ['tech', 'launch'], tags: ['earbuds', 'audio', 'product', 'apple-like', 'minimal'], brand: 'Nimbus',
  build: appleish({ photo: 'tech-01', bg: '#E9E9EB', name: 'Nimbus Buds', line: 'Quiet, now in colour.', price: 'From $129 or $10.75/mo. for 12 mo.' }) });
addC({ id: 'cp-arc-watch', name: 'Watch launch', size: 'story', style: 'minimal', cats: ['tech', 'launch', 'fitness'], tags: ['watch', 'wearable', 'product', 'apple-like', 'minimal'], brand: 'Arc',
  build: appleish({ photo: 'tech-02', bg: '#ECECEC', name: 'Arc Watch', line: 'Time, well spent.', price: 'From $249', top: 180, ns: 96 }) });
addC({ id: 'cp-ember-speaker', name: 'Speaker launch', size: 'ig-post', style: 'minimal', cats: ['tech', 'launch'], tags: ['speaker', 'audio', 'home', 'terracotta', 'apple-like'], brand: 'Ember',
  build: appleish({ photo: 'tech-04', bg: '#C9684C', ink: '#FFF6EE', link: '#FFF6EE', name: 'Ember Home', line: 'Sound, warm.', price: 'From $199', top: 70 }) });
addC({ id: 'cp-studio-cream', name: 'Headphones launch', size: 'ig-portrait', style: 'minimal', cats: ['tech', 'launch'], tags: ['headphones', 'audio', 'pastel', 'lilac', 'apple-like'], brand: 'Nimbus',
  build: appleish({ photo: 'tech-05', bg: '#DCD3EE', name: 'Nimbus Studio', line: 'Cream, on repeat.', price: 'From $349', grad: ['#5B3FA8', '#C46FA0'] }) });
addC({ id: 'cp-pro-beyond', name: 'Phone launch, dark', size: 'story', style: 'tech', cats: ['tech', 'launch'], tags: ['phone', 'device', 'dark', 'gradient', 'apple-like'], brand: 'Slate',
  build: appleish({ photo: 'tech-06', bg: '#000000', ink: '#F5F5F7', link: '#4AA3FF', name: 'Slate Pro', line: 'Beyond, in every way.', price: 'From $999', top: 180, ns: 110, grad: ['#9EC9FF', '#3D7BFF'] }) });
/* Thin is in — landscape, dark */
addC({ id: 'cp-thin-is-in', name: 'Laptop launch banner', size: 'banner-hd', style: 'tech', cats: ['tech', 'launch'], tags: ['laptop', 'dark', 'banner', 'gradient', 'apple-like'], brand: 'Slate',
  build: (W, H) => { const k = H / 1080; return { bg: '#0B1430', layers: [BLEED('photo', 'tech-03', W, H),
    T('head', 'Thin is in.', 0, 140 * k, W, { s: 140 * k, f: 'Inter Tight', wt: 700, al: 'center', ls: -0.04, c: '#C9D8FF', fill: { type: 'linear', colors: ['#FFFFFF', '#8FB3FF'], angle: 0 } }),
    T('sub', 'Slate Air. 11 mm. 22 hours. One charger for the week.', 0, 320 * k, W, { s: 40 * k, f: 'Inter Tight', wt: 500, c: '#C9D8FF', al: 'center' }),
    T('links', 'Learn more  ›      Buy  ›', 0, H - 140 * k, W, { s: 34 * k, f: 'Inter', wt: 500, c: '#4AA3FF', al: 'center' })] }; } });
/* PLAY ANYWHERE — playful device with a band */
addC({ id: 'cp-play-anywhere', name: 'Handheld play anywhere', size: 'ig-post', style: 'playful', cats: ['tech', 'launch'], tags: ['gadget', 'game', 'handheld', 'orange', 'marquee'], brand: 'Pocketbit',
  build: (W, H) => { const k = W / 1080; const head = STACK('headline', 'PLAY\nANYWHERE', 60 * k, 70 * k, 520 * k, { f: 'Unbounded', wt: 800, c: '#FF5A1F', al: 'left' });
    return { bg: '#BFE0F7', layers: [BLEED('photo', 'tech-09', W, H), head,
      BAND('band', 'POCKETBIT — PRE-ORDER NOW', H - 100 * k, W, 100 * k, '#FF5A1F', '#FFFFFF', { f: 'Unbounded', wt: 800, sep: '  ✦  ' })] }; } });

/* ---------- Startup launches ---------- */
const INK = '#0F0F12', PAPER = '#FAFAF7', ORANGE = '#FF6A1A';
/* Launch day: an upvote card */
addC({ id: 'cp-launch-day', name: 'Launch day upvote', size: 'ig-post', style: 'tech', cats: ['tech', 'launch', 'corporate'], tags: ['startup', 'saas', 'launch day', 'upvote', 'product launch', 'yc'], brand: 'Tallyho',
  build: (W, H) => { const k = W / 1080; return { bg: PAPER, layers: [
    T('eyebrow', 'WE’RE LIVE TODAY', 80 * k, 90 * k, 600 * k, { s: 26 * k, f: 'Space Mono', wt: 700, c: ORANGE, ls: 0.06 }),
    T('head', 'Tallyho launches\non Launch Board.', 80 * k, 140 * k, W - 160 * k, { s: 84 * k, f: 'Inter Tight', wt: 800, c: INK, lh: 1.02, ls: -0.035 }),
    RR('card', 80 * k, 420 * k, W - 160 * k, 300 * k, 36 * k, '#FFFFFF', { stroke: { width: 2 * k, color: '#E6E6E2' }, shadow: { color: 'rgba(15,15,18,.08)', blur: 40, x: 0, y: 16 }, name: 'Card' }),
    RR('logo', 120 * k, 470 * k, 140 * k, 140 * k, 32 * k, { type: 'linear', colors: [ORANGE, '#FFB21A'], angle: 135 }, { name: 'Logo' }),
    T('logo-t', 'T', 120 * k, 488 * k, 140 * k, { s: 92 * k, f: 'Inter Tight', wt: 900, c: '#FFFFFF', al: 'center' }),
    T('pname', 'Tallyho', 300 * k, 476 * k, 420 * k, { s: 48 * k, f: 'Inter Tight', wt: 800, c: INK }),
    T('ptag', 'Expenses that file themselves', 300 * k, 540 * k, 440 * k, { s: 28 * k, f: 'Inter', wt: 500, c: '#5B5B63' }),
    RR('vote', W - 280 * k, 465 * k, 150 * k, 170 * k, 24 * k, '#FFFFFF', { stroke: { width: 3 * k, color: ORANGE }, name: 'Upvote' }),
    { id: 'arrow', type: 'shape', shape: 'triangle', name: 'Upvote arrow', x: W - 235 * k, y: 490 * k, w: 60 * k, h: 46 * k, fill: { type: 'solid', color: ORANGE } },
    T('votes', '1,284', W - 280 * k, 560 * k, 150 * k, { s: 40 * k, f: 'Inter Tight', wt: 800, c: INK, al: 'center' }),
    T('rank', 'TOP LAUNCH OF THE DAY', 120 * k, 650 * k, 600 * k, { s: 22 * k, f: 'Space Mono', wt: 700, c: ORANGE, ls: 0.06 }),
    T('ask', 'An upvote and a comment would make our week.', 80 * k, H - 230 * k, W - 160 * k, { s: 36 * k, f: 'Inter', wt: 600, c: INK }),
    BTN('cta', 'Support us →', 80 * k, H - 150 * k, 360 * k, 84 * k, { bg: INK, c: '#FFFFFF', f: 'Inter Tight', wt: 700, s: 30 * k, ls: 0 })] }; } });

/* Waitlist story */
addC({ id: 'cp-waitlist', name: 'Join the waitlist', size: 'story', style: 'tech', cats: ['tech', 'launch'], tags: ['startup', 'waitlist', 'early access', 'saas', 'gradient', 'yc'], brand: 'Quillstack',
  build: (W, H) => { const k = W / 1080; return { bg: '#0D0B1E', layers: [
    E('glow1', -200 * k, 200 * k, 900 * k, 900 * k, { type: 'radial', colors: ['rgba(124,92,255,.85)', 'rgba(124,92,255,0)'] }, { name: 'Glow' }),
    E('glow2', 400 * k, 900 * k, 900 * k, 900 * k, { type: 'radial', colors: ['rgba(255,106,154,.7)', 'rgba(255,106,154,0)'] }, { name: 'Glow' }),
    T('eyebrow', 'EARLY ACCESS', 90 * k, 300 * k, 600 * k, { s: 28 * k, f: 'Space Mono', wt: 700, c: '#B9A8FF', ls: 0.08 }),
    T('head', 'Write docs\nyour team\nactually reads.', 90 * k, 360 * k, W - 180 * k, { s: 112 * k, f: 'Inter Tight', wt: 800, c: '#FFFFFF', lh: 1.0, ls: -0.035 }),
    T('sub', 'Quillstack turns your code and calls into living docs.', 90 * k, 760 * k, W - 180 * k, { s: 36 * k, f: 'Inter', wt: 500, c: '#CFC8F2' }),
    RR('field', 90 * k, 900 * k, W - 180 * k, 120 * k, 60 * k, 'rgba(255,255,255,.08)', { stroke: { width: 2 * k, color: 'rgba(255,255,255,.25)' }, name: 'Email field' }),
    T('field-t', 'you@company.com', 140 * k, 938 * k, 500 * k, { s: 34 * k, f: 'Inter', c: '#9C95C4' }),
    BTN('cta', 'Join the waitlist', W - 450 * k, 914 * k, 346 * k, 92 * k, { bg: '#FFFFFF', c: '#0D0B1E', f: 'Inter Tight', wt: 700, s: 30 * k, ls: 0 }),
    T('count', '2,481 people ahead of you', 90 * k, 1060 * k, 700 * k, { s: 28 * k, f: 'Inter', wt: 600, c: '#B9A8FF' }),
    T('brand', 'quillstack', 0, H - 160 * k, W, { s: 44 * k, f: 'Inter Tight', wt: 800, c: '#FFFFFF', al: 'center', ls: -0.02 })] }; } });

/* Funding announcement */
addC({ id: 'cp-series-a', name: 'Series A announcement', size: 'ig-portrait', style: 'tech', cats: ['tech', 'finance', 'corporate'], tags: ['startup', 'funding', 'raised', 'series a', 'announcement', 'yc'], brand: 'Ledgerly',
  build: (W, H) => { const k = W / 1080; return { bg: '#F4F1EA', layers: [
    T('eyebrow', 'NEWS · LEDGERLY', 80 * k, 90 * k, 600 * k, { s: 24 * k, f: 'Space Mono', wt: 700, c: '#3F51FF', ls: 0.08 }),
    T('we', 'We raised', 80 * k, 150 * k, 900 * k, { s: 72 * k, f: 'Inter Tight', wt: 700, c: INK, ls: -0.03 }),
    BIG('amount', '$12M', 70 * k, 220 * k, 760 * k, { f: 'Inter Tight', wt: 900, c: '#3F51FF', ls: -0.05, h: 330 * k }),
    T('round', 'Series A, led by Northbeam Ventures\nwith Fieldhouse Capital and 40 founders.', 80 * k, 560 * k, W - 160 * k, { s: 34 * k, f: 'Inter', wt: 500, c: INK, lh: 1.35 }),
    PIMG('photo', 'tech-07', 80 * k, 700 * k, W - 160 * k, 470 * k, { radius: 28 * k }),
    T('next', 'Next: bookkeeping for every small business in Europe.', 80 * k, H - 140 * k, W - 160 * k, { s: 30 * k, f: 'Inter', wt: 600, c: INK })] }; } });

/* Feature launch: a UI card and a pointer */
addC({ id: 'cp-feature-autopilot', name: 'Feature launch', size: 'x-post', style: 'tech', cats: ['tech', 'launch'], tags: ['startup', 'feature', 'product update', 'ui', 'saas'], brand: 'Tallyho',
  build: (W, H) => { const k = H / 900; return { bg: '#111114', layers: [
    T('eyebrow', 'NEW IN TALLYHO', 90 * k, 120 * k, 600 * k, { s: 26 * k, f: 'Space Mono', wt: 700, c: ORANGE, ls: 0.08 }),
    T('head', 'Autopilot\nfor receipts.', 90 * k, 170 * k, 640 * k, { s: 104 * k, f: 'Inter Tight', wt: 800, c: '#FFFFFF', lh: 1.0, ls: -0.035 }),
    T('sub', 'Snap it once. Tallyho reads it, files it\nand matches it to the card spend.', 90 * k, 430 * k, 640 * k, { s: 32 * k, f: 'Inter', c: '#B4B4BE', lh: 1.4 }),
    BTN('cta', 'Try Autopilot →', 90 * k, 600 * k, 340 * k, 84 * k, { bg: ORANGE, c: '#111114', f: 'Inter Tight', wt: 800, s: 30 * k, ls: 0 }),
    RR('ui', 860 * k, 120 * k, 640 * k, 660 * k, 32 * k, '#1D1D22', { stroke: { width: 2 * k, color: '#2C2C33' }, name: 'App window' }),
    [0, 1, 2, 3].map((i) => [RR('row' + i, 900 * k, 200 * k + i * 140 * k, 560 * k, 110 * k, 20 * k, i === 1 ? '#2A2017' : '#25252B', { stroke: i === 1 ? { width: 2 * k, color: ORANGE } : null, name: 'Row' }),
      RR('ic' + i, 924 * k, 226 * k + i * 140 * k, 58 * k, 58 * k, 14 * k, ['#3F51FF', ORANGE, '#2FBF71', '#C24BFF'][i], { name: 'Icon' }),
      T('rt' + i, ['Coffee with client', 'Train to Leeds', 'Team lunch', 'Laptop stand'][i], 1004 * k, 222 * k + i * 140 * k, 300 * k, { s: 28 * k, f: 'Inter', wt: 600, c: '#FFFFFF' }),
      T('rs' + i, ['Filed', 'Matching…', 'Filed', 'Filed'][i], 1004 * k, 262 * k + i * 140 * k, 300 * k, { s: 22 * k, f: 'Inter', c: i === 1 ? ORANGE : '#8C8C96' }),
      T('ra' + i, ['£4.20', '£89.00', '£62.50', '£34.99'][i], 1300 * k, 236 * k + i * 140 * k, 140 * k, { s: 28 * k, f: 'Inter Tight', wt: 700, c: '#FFFFFF', al: 'right' })]),
    STK('cursor', 'cursor-hand', 1380 * k, 420 * k, 70 * k, ['#FFFFFF', '#111114'])] }; } });

/* Hiring: founding engineers */
addC({ id: 'cp-founding-engineers', name: 'Hiring founding engineers', size: 'ig-portrait', style: 'tech', cats: ['hiring', 'tech'], tags: ['startup', 'hiring', 'jobs', 'engineers', 'founding team', 'yc'], brand: 'Quillstack',
  build: (W, H) => { const k = W / 1080; const roles = [['Founding engineer, backend', 'Rust · Postgres'], ['Founding engineer, product', 'TypeScript · React'], ['Design engineer', 'Figma · CSS · motion']];
    return { bg: '#FF6A1A', layers: [
      T('eyebrow', 'QUILLSTACK IS HIRING', 80 * k, 90 * k, 700 * k, { s: 26 * k, f: 'Space Mono', wt: 700, c: INK, ls: 0.08 }),
      STACK('headline', 'BUILD THE\nFIRST TEN', 70 * k, 140 * k, W - 140 * k, { f: 'Inter Tight', wt: 900, c: INK, al: 'left' }),
      roles.map((r, i) => [LINE('rule' + i, 80 * k, 560 * k + i * 170 * k, W - 160 * k, INK, 3 * k),
        T('role' + i, r[0], 80 * k, 590 * k + i * 170 * k, 760 * k, { s: 44 * k, f: 'Inter Tight', wt: 700, c: INK }),
        T('stack' + i, r[1], 80 * k, 650 * k + i * 170 * k, 760 * k, { s: 28 * k, f: 'Space Mono', c: INK }),
        T('go' + i, '→', W - 160 * k, 595 * k + i * 170 * k, 80 * k, { s: 54 * k, f: 'Inter', wt: 700, c: INK, al: 'right' })]),
      T('meta', 'London or remote (UTC±2) · meaningful equity · seed stage', 80 * k, H - 150 * k, W - 160 * k, { s: 28 * k, f: 'Inter', wt: 600, c: INK }),
      T('url', 'quillstack.dev/jobs', 80 * k, H - 100 * k, 600 * k, { s: 28 * k, f: 'Space Mono', wt: 700, c: '#FFFFFF' })] }; } });

/* Shipped this week — changelog */
addC({ id: 'cp-shipped-this-week', name: 'Shipped this week', size: 'li-post', style: 'tech', cats: ['tech', 'corporate'], tags: ['startup', 'changelog', 'product update', 'release notes', 'saas'], brand: 'Ledgerly',
  build: (W, H) => { const k = W / 1200; const items = ['Bank feeds for 14 more banks', 'VAT returns in two clicks', 'Dark mode, finally', 'Exports to your accountant'];
    return { bg: '#FFFFFF', layers: [R('side', 0, 0, 24 * k, H, '#3F51FF', { name: 'Accent' }),
      T('eyebrow', 'CHANGELOG · WEEK 32', 100 * k, 110 * k, 700 * k, { s: 26 * k, f: 'Space Mono', wt: 700, c: '#3F51FF', ls: 0.06 }),
      T('head', 'Shipped\nthis week.', 100 * k, 160 * k, 900 * k, { s: 130 * k, f: 'Inter Tight', wt: 800, c: INK, lh: 0.98, ls: -0.04 }),
      items.map((t, i) => [STK('tick' + i, 'verified', 100 * k, 520 * k + i * 120 * k, 60 * k, ['#3F51FF', '#FFFFFF']),
        T('item' + i, t, 190 * k, 528 * k + i * 120 * k, 900 * k, { s: 40 * k, f: 'Inter', wt: 600, c: INK })]),
      T('brand', 'ledgerly', 100 * k, H - 110 * k, 400 * k, { s: 40 * k, f: 'Inter Tight', wt: 800, c: INK, ls: -0.02 })] }; } });

/* 0 to 10,000 — a metrics milestone */
addC({ id: 'cp-ten-thousand', name: 'Ten thousand users', size: 'ig-post', style: 'tech', cats: ['tech', 'corporate', 'personal'], tags: ['startup', 'milestone', 'growth', 'chart', 'users', 'metrics'], brand: 'Tallyho',
  build: (W, H) => { const k = W / 1080; const bars = [0.08, 0.12, 0.18, 0.26, 0.38, 0.55, 0.78, 1];
    return { bg: INK, layers: [
      T('eyebrow', 'MILESTONE', 80 * k, 90 * k, 500 * k, { s: 26 * k, f: 'Space Mono', wt: 700, c: ORANGE, ls: 0.08 }),
      BIG('num', '10,000', 70 * k, 140 * k, W - 140 * k, { f: 'Inter Tight', wt: 900, c: '#FFFFFF', ls: -0.05, h: 300 * k }),
      T('sub', 'teams file expenses with Tallyho. Thank you.', 80 * k, 450 * k, W - 160 * k, { s: 40 * k, f: 'Inter', wt: 500, c: '#B4B4BE' }),
      bars.map((v, i) => RR('bar' + i, 80 * k + i * 118 * k, H - 120 * k - v * 380 * k, 88 * k, v * 380 * k, 14 * k, i === bars.length - 1 ? ORANGE : '#2C2C33', { name: 'Bar' })),
      T('axis1', 'JAN', 80 * k, H - 90 * k, 200 * k, { s: 20 * k, f: 'Space Mono', c: '#6E6E78' }),
      T('axis2', 'AUG', W - 280 * k, H - 90 * k, 200 * k, { s: 20 * k, f: 'Space Mono', c: '#6E6E78', al: 'right' })] }; } });

/* Demo day invite — link banner */
addC({ id: 'cp-demo-day', name: 'Demo day invite', size: 'web-og', style: 'tech', cats: ['tech', 'event'], tags: ['startup', 'demo day', 'investors', 'event', 'invite', 'yc'], brand: 'Foundry Nine',
  build: (W, H) => { const k = H / 628; return { bg: ORANGE, layers: [
    T('eyebrow', 'FOUNDRY NINE · SPRING 27 BATCH', 60 * k, 60 * k, 700 * k, { s: 22 * k, f: 'Space Mono', wt: 700, c: INK, ls: 0.06 }),
    T('head', 'Demo Day', 54 * k, 100 * k, 800 * k, { s: 150 * k, f: 'Inter Tight', wt: 900, c: INK, ls: -0.05 }),
    T('sub', '42 companies · 3 minutes each · 14 May, 10 AM PT', 60 * k, 300 * k, 800 * k, { s: 32 * k, f: 'Inter', wt: 600, c: INK }),
    BTN('cta', 'Request an invite →', 60 * k, 470 * k, 380 * k, 84 * k, { bg: INK, c: '#FFFFFF', f: 'Inter Tight', wt: 700, s: 28 * k, ls: 0 }),
    part('burst', { x: W - 330 * k, y: 150 * k, w: 280 * k, text: '42\nSTART\nUPS', bg: '#FFFFFF', ink: INK, s: 44, f: 'Inter Tight', wt: 900, rot: 10 })] }; } });
