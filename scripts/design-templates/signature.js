/* The signature collection: one-off compositions in the manner of luxury houses and private banks. Invented names. */
'use strict';
const { add, T, th, R, RR, E, LINE, VLINE, FRAME, IMG, ICON, SCRIM, shape, lin, rad, rgba } = require('./lib');

const CHAMPAGNE = '#D2BC8E';

/* 1. Haute parfumerie, Instagram portrait */
add({ id: 'sig-ardent-parfum', name: 'Ardent haute parfumerie', size: 'ig-portrait', ultra: true, style: 'luxury', cats: ['luxury', 'beauty', 'launch'], tags: ['perfume', 'noir', 'champagne'], brand: 'Maison Ardent',
  build: (W, H) => ({ bg: '#0B0A09', layers: [
    IMG('photo', 'product-beauty#3', 0, 0, W, H, { name: 'Campaign photo', adjust: { brightness: -6, contrast: 8 } }),
    SCRIM('shade-top', 0, 0, W, 420, '#0B0A09', 'up', 0, 0.82),
    SCRIM('shade-bottom', 0, H * 0.5, W, H * 0.5, '#0B0A09', 'down', 0, 0.94),
    FRAME('frame', 30, 30, W - 60, H - 60, rgba(CHAMPAGNE, 0.45), 1.5),
    T('house', 'ARDENT', 80, 86, W - 160, { s: 132, f: 'Bodoni Moda', wt: 400, c: CHAMPAGNE, al: 'center', ls: 0.32, lh: 1 }),
    T('house-line', 'MAISON DE HAUTE PARFUMERIE · PARIS', 80, 240, W - 160, { s: 17, f: 'Inter', wt: 500, c: rgba('#F2EEE6', 0.82), al: 'center', ls: 0.42 }),
    VLINE('stem', W / 2 - 0.75, 284, 70, CHAMPAGNE, 1.5),
    T('name', 'Rose Obscure', 80, H - 330, W - 160, { s: 104, f: 'Bodoni Moda', wt: 400, it: true, c: '#F4EFE6', al: 'center', lh: 1 }),
    LINE('rule', W / 2 - 46, H - 196, 92, CHAMPAGNE, 1.5),
    T('kind', 'EAU DE PARFUM · 100 ML', 80, H - 170, W - 160, { s: 19, f: 'Inter', wt: 500, c: CHAMPAGNE, al: 'center', ls: 0.42 }),
    T('cities', 'PARIS   ·   LONDON   ·   TOKYO', 80, H - 104, W - 160, { s: 13, f: 'Inter', wt: 500, c: rgba('#F2EEE6', 0.6), al: 'center', ls: 0.5 })
  ] }) });

/* 2. Joaillerie, Story */
add({ id: 'sig-aurelia-or', name: 'Aurelia gold collection', size: 'story', ultra: true, style: 'luxury', cats: ['luxury', 'fashion', 'wedding'], tags: ['jewellery', 'arch', 'ivory'], brand: 'Aurelia',
  build: (W, H) => {
    const aw = 780, ax = (W - aw) / 2, ay = 520;
    return { bg: '#F3EEE6', layers: [
      T('house', 'AURELIA', 60, 150, W - 120, { s: 74, f: 'Cinzel', wt: 500, c: '#1F1B16', al: 'center', ls: 0.48 }),
      T('since', 'JOAILLERIE · DEPUIS 1932', 60, 252, W - 120, { s: 18, f: 'Inter', wt: 500, c: '#8C7656', al: 'center', ls: 0.46 }),
      shape('diamond', 'jewel', W / 2 - 9, 318, 18, 18, '#B49A6A', { name: 'Ornament' }),
      RR('arch-line', ax - 24, ay - 24, aw + 48, H, (aw + 48) / 2, null, { stroke: { width: 1.5, color: '#B49A6A' }, name: 'Arch line' }),
      IMG('photo', 'product-luxury#0', ax, ay, aw, H, { radius: aw / 2, name: 'Jewellery photo', adjust: { contrast: 6 } }),
      SCRIM('shade', ax, H - 760, aw, 760, '#0D0B09', 'down', 0, 0.78),
      T('collection', 'Lumière d’Or', ax, H - 500, aw, { s: 124, f: 'Pinyon Script', wt: 400, c: '#F7F1E6', al: 'center', lh: 1.1 }),
      T('line', 'THE GOLD COLLECTION', ax, H - 330, aw, { s: 20, f: 'Inter', wt: 500, c: '#E6D3AE', al: 'center', ls: 0.48 }),
      T('where', 'PLACE VENDÔME · BY APPOINTMENT', ax, H - 250, aw, { s: 14, f: 'Inter', wt: 500, c: rgba('#F7F1E6', 0.7), al: 'center', ls: 0.42 })
    ] };
  } });

/* 3. Residences brochure cover, A4 */
add({ id: 'sig-koen-residences', name: 'Kōen Residences brochure', size: 'a4', ultra: true, style: 'luxury', cats: ['real-estate', 'luxury'], tags: ['brochure', 'architecture', 'gold', 'facade', 'balconies'], brand: 'Kōen Residences',
  build: (W, H) => {
    const k = W / 1080, ph = H * 0.6;
    return { bg: '#141414', layers: [
      IMG('photo', 'real-estate#6', 0, 0, W, ph, { name: 'Building photo' }),
      SCRIM('shade', 0, 0, W, ph * 0.4, '#000000', 'up', 0, 0.55),
      SCRIM('shade-low', 0, ph * 0.7, W, ph * 0.3 + 2, '#141414', 'down', 0, 1),
      T('name', 'KŌEN', 80 * k, 96 * k, W - 160 * k, { s: 150 * k, f: 'Marcellus', wt: 400, c: '#FFFFFF', al: 'center', ls: 0.4, lh: 1 }),
      T('sub', 'R E S I D E N C E S', 80 * k, 270 * k, W - 160 * k, { s: 24 * k, f: 'Inter', wt: 500, c: CHAMPAGNE, al: 'center', ls: 0.3 }),
      VLINE('rule', W / 2 - 1, ph - 40 * k, 120 * k, CHAMPAGNE, 1.6 * k),
      T('headline', 'A new address\non the river.', 90 * k, ph + 90 * k, W - 180 * k, { s: 86 * k, f: 'Cormorant Garamond', wt: 400, it: true, c: '#F4EFE6', al: 'center', lh: 1.06 }),
      LINE('facts-rule', 90 * k, H - 330 * k, W - 180 * k, rgba(CHAMPAGNE, 0.5), 1.4 * k),
      T('fact-1', '38 RESIDENCES', 90 * k, H - 290 * k, (W - 180 * k) / 3, { s: 20 * k, f: 'Inter', wt: 600, c: '#F4EFE6', al: 'center', ls: 0.26 }),
      T('fact-2', 'FROM £1,850,000', 90 * k + (W - 180 * k) / 3, H - 290 * k, (W - 180 * k) / 3, { s: 20 * k, f: 'Inter', wt: 600, c: '#F4EFE6', al: 'center', ls: 0.26 }),
      T('fact-3', 'COMPLETION 2029', 90 * k + 2 * (W - 180 * k) / 3, H - 290 * k, (W - 180 * k) / 3, { s: 20 * k, f: 'Inter', wt: 600, c: '#F4EFE6', al: 'center', ls: 0.26 }),
      LINE('facts-rule-2', 90 * k, H - 230 * k, W - 180 * k, rgba(CHAMPAGNE, 0.5), 1.4 * k),
      T('foot', 'SALES SUITE NOW OPEN  ·  KOENRESIDENCES.COM', 90 * k, H - 140 * k, W - 180 * k, { s: 17 * k, f: 'Inter', wt: 500, c: CHAMPAGNE, al: 'center', ls: 0.34 })
    ] };
  } });

/* 4. Fashion editorial spread, Instagram portrait */
add({ id: 'sig-velour-editorial', name: 'Velour editorial spread', size: 'ig-portrait', ultra: true, style: 'editorial', cats: ['fashion', 'luxury'], tags: ['magazine', 'oversized type'], brand: 'Velour',
  build: (W, H) => ({ bg: '#E7E0D4', layers: [
    IMG('photo', 'fashion#0', W * 0.4, 0, W * 0.6, H, { name: 'Editorial photo' }),
    T('masthead', 'VEL\nOUR', 46, 40, W * 0.9, { s: 330, f: 'Bodoni Moda', wt: 700, c: '#16130F', lh: 0.84, ls: -0.03 }),
    T('issue', 'NO. 27', 50, H - 420, 300, { s: 22, f: 'Inter', wt: 700, c: '#16130F', ls: 0.3 }),
    LINE('rule', 50, H - 380, 120, '#16130F', 2),
    T('story', 'The Autumn\nIssue', 50, H - 350, W * 0.36, { s: 64, f: 'Bodoni Moda', wt: 400, it: true, c: '#16130F', lh: 1.02 }),
    T('credit', 'Photographed in Milan\nStyled by Inès Laurent\nTwelve looks, page 84', 50, H - 190, W * 0.34, { s: 19, f: 'Inter', wt: 400, c: '#3B352D', lh: 1.55 }),
    T('folio', '27', W - 110, H - 80, 60, { s: 20, f: 'Inter', wt: 700, c: '#FFFFFF', al: 'right' })
  ] }) });

/* 5. Private bank, presentation */
add({ id: 'sig-northwind-private', name: 'Private bank title slide', size: 'slide', ultra: true, style: 'luxury', cats: ['finance', 'corporate', 'luxury'], tags: ['wealth', 'green', 'gold'], brand: 'Northwind Private',
  build: (W, H) => ({ bg: '#0F2A22', layers: [
    R('texture', 0, 0, W, H, rad([rgba('#1C4A3B', 0.9), rgba('#0F2A22', 0)]), { name: 'Light', op: 0.8 }),
    T('house', 'NORTHWIND  PRIVATE', 120, 110, 900, { s: 24, f: 'Cinzel', wt: 600, c: CHAMPAGNE, ls: 0.42 }),
    LINE('house-rule', 120, 160, 60, CHAMPAGNE, 1.5),
    T('headline', 'Wealth, held\nacross generations.', 120, 300, 980, { s: 116, f: 'Newsreader', wt: 400, c: '#F2EDE2', lh: 1.04, ls: -0.015 }),
    T('lede', 'Our approach to stewardship, and the year ahead for our clients.', 120, 590, 900, { s: 30, f: 'Newsreader', wt: 400, it: true, c: rgba('#F2EDE2', 0.78) }),
    LINE('stats-rule', 120, 770, 980, rgba(CHAMPAGNE, 0.45), 1.5),
    T('stat-1', '£42bn', 120, 805, 320, { s: 64, f: 'Newsreader', wt: 400, c: CHAMPAGNE }),
    T('stat-1-label', 'UNDER STEWARDSHIP', 120, 890, 320, { s: 15, f: 'Inter', wt: 600, c: rgba('#F2EDE2', 0.7), ls: 0.3 }),
    T('stat-2', '1871', 450, 805, 320, { s: 64, f: 'Newsreader', wt: 400, c: CHAMPAGNE }),
    T('stat-2-label', 'FOUNDED IN EDINBURGH', 450, 890, 320, { s: 15, f: 'Inter', wt: 600, c: rgba('#F2EDE2', 0.7), ls: 0.3 }),
    T('stat-3', '4th', 780, 805, 320, { s: 64, f: 'Newsreader', wt: 400, c: CHAMPAGNE }),
    T('stat-3-label', 'GENERATION OF CLIENTS', 780, 890, 320, { s: 15, f: 'Inter', wt: 600, c: rgba('#F2EDE2', 0.7), ls: 0.3 }),
    FRAME('photo-line', 1236, 96, 588, 888, rgba(CHAMPAGNE, 0.6), 1.5),
    IMG('photo', 'portrait-business#22', 1260, 120, 540, 840, { name: 'Portrait' }),
    T('confidential', 'PRIVATE & CONFIDENTIAL · JANUARY 2028', 1260, 1000, 540, { s: 13, f: 'Inter', wt: 600, c: rgba('#F2EDE2', 0.55), al: 'right', ls: 0.3 })
  ] }) });

/* 6. Spa and retreat, Pinterest pin */
add({ id: 'sig-solenne-spa', name: 'Solenne spa rituals', size: 'pin', ultra: true, style: 'organic', cats: ['wellness', 'luxury', 'beauty', 'travel'], tags: ['spa', 'retreat', 'arch'], brand: 'Solenne',
  build: (W, H) => {
    const aw = 560, ax = (W - aw) / 2;
    return { bg: '#E9E0D4', layers: [
      RR('arch-line', ax - 18, 92, aw + 36, 760, (aw + 36) / 2, null, { stroke: { width: 1.2, color: '#9B8466' }, name: 'Arch line' }),
      IMG('photo', 'product-beauty#21', ax, 110, aw, 724, { radius: aw / 2, name: 'Spa photo', adjust: { warmth: 6 } }),
      T('name', 'Solenne', 60, 880, W - 120, { s: 150, f: 'Cormorant Garamond', wt: 300, it: true, c: '#3A3127', al: 'center', lh: 1 }),
      T('where', 'SPA & RETREAT · LUBERON', 60, 1050, W - 120, { s: 18, f: 'Inter', wt: 600, c: '#8A6F4D', al: 'center', ls: 0.44 }),
      LINE('rule', W / 2 - 36, 1100, 72, '#9B8466', 1.2),
      T('ritual-1', 'Signature massage  ·  90 min  ·  €180', 60, 1140, W - 120, { s: 26, f: 'Cormorant Garamond', wt: 500, c: '#3A3127', al: 'center' }),
      T('ritual-2', 'Lavender body ritual  ·  60 min  ·  €140', 60, 1188, W - 120, { s: 26, f: 'Cormorant Garamond', wt: 500, c: '#3A3127', al: 'center' }),
      T('ritual-3', 'Thermal garden  ·  half day  ·  €90', 60, 1236, W - 120, { s: 26, f: 'Cormorant Garamond', wt: 500, c: '#3A3127', al: 'center' }),
      T('book', 'RESERVATIONS · SOLENNE-LUBERON.FR', 60, H - 110, W - 120, { s: 14, f: 'Inter', wt: 600, c: '#8A6F4D', al: 'center', ls: 0.36 })
    ] };
  } });

/* 7. Electric grand tourer, X post */
add({ id: 'sig-obsidian-gt', name: 'Obsidian grand tourer', size: 'x-post', ultra: true, style: 'luxury', cats: ['launch', 'luxury', 'tech'], tags: ['automotive', 'dark', 'cinematic'], brand: 'Obsidian',
  build: (W, H) => ({ bg: '#050505', layers: [
    IMG('photo', 'automotive#0', 0, 0, W, H, { name: 'Car photo', adjust: { contrast: 10, brightness: -8 } }),
    SCRIM('shade-top', 0, 0, W, 260, '#000000', 'up', 0, 0.7),
    SCRIM('shade', 0, H * 0.42, W, H * 0.58, '#000000', 'down', 0, 0.92),
    T('brand', 'O B S I D I A N', 80, 70, 700, { s: 22, f: 'Inter', wt: 600, c: '#FFFFFF', ls: 0.34 }),
    T('model', 'THE ELECTRIC GRAND TOURER', W - 780, 70, 700, { s: 16, f: 'Inter', wt: 500, c: rgba('#FFFFFF', 0.7), al: 'right', ls: 0.34 }),
    T('name', 'NOCTURNE', 70, H - 330, W - 140, { s: 230, f: 'Inter Tight', wt: 200, c: '#FFFFFF', lh: 1, ls: 0.08 }),
    LINE('rule', 80, H - 92, W - 160, rgba('#FFFFFF', 0.25), 1.5),
    T('spec-1', '0–100 KM/H  3.1 S', 80, H - 70, 420, { s: 18, f: 'Inter', wt: 600, c: '#FFFFFF', ls: 0.22 }),
    T('spec-2', 'RANGE  640 KM', 560, H - 70, 420, { s: 18, f: 'Inter', wt: 600, c: '#FFFFFF', ls: 0.22 }),
    T('spec-3', 'ARRIVING 2028', W - 500, H - 70, 420, { s: 18, f: 'Inter', wt: 600, c: '#C9A86A', al: 'right', ls: 0.22 })
  ] }) });

/* 8. Château wedding, invitation */
add({ id: 'sig-chateau-wedding', name: 'Château wedding, emerald', size: 'invite', ultra: true, style: 'luxury', cats: ['wedding', 'luxury'], tags: ['invitation', 'emerald', 'gold', 'script'], brand: '',
  build: (W, H) => {
    const g = '#D6BF8C', ink = '#F4EEE2';
    return { bg: '#163126', layers: [
      FRAME('frame-out', 50, 50, W - 100, H - 100, g, 3),
      FRAME('frame-in', 68, 68, W - 136, H - 136, g, 1),
      E('photo-ring', W / 2 - 205, 150, 410, 410, null, { stroke: { width: 1.5, color: g }, name: 'Ring' }),
      IMG('photo', 'wedding#3', W / 2 - 185, 170, 370, 370, { mask: 'ellipse', name: 'Photo' }),
      T('intro', 'TOGETHER WITH THEIR FAMILIES', 120, 640, W - 240, { s: 22, f: 'Cormorant Garamond', wt: 600, c: g, al: 'center', ls: 0.34 }),
      T('names', 'Charlotte\n& Henri', 100, 720, W - 200, { s: 170, f: 'Pinyon Script', wt: 400, c: ink, al: 'center', lh: 1.08 }),
      T('request', 'request the pleasure of your company', 120, 1130, W - 240, { s: 38, f: 'Cormorant Garamond', wt: 500, it: true, c: ink, al: 'center' }),
      LINE('rule-1', W / 2 - 60, 1225, 120, g, 1.5),
      T('date', 'SATURDAY · 19 JUNE 2027', 120, 1260, W - 240, { s: 34, f: 'Cormorant Garamond', wt: 700, c: g, al: 'center', ls: 0.24 }),
      T('time', 'at five o’clock in the evening', 120, 1320, W - 240, { s: 34, f: 'Cormorant Garamond', wt: 500, it: true, c: ink, al: 'center' }),
      T('venue', 'CHÂTEAU LUMIÈRE', 120, 1450, W - 240, { s: 44, f: 'Cinzel', wt: 500, c: ink, al: 'center', ls: 0.22 }),
      T('place', 'Saint-Émilion, Bordeaux', 120, 1515, W - 240, { s: 34, f: 'Cormorant Garamond', wt: 500, it: true, c: ink, al: 'center' }),
      shape('diamond', 'ornament', W / 2 - 10, 1640, 20, 20, g, { name: 'Ornament' }),
      T('rsvp', 'DINNER & DANCING TO FOLLOW · KINDLY REPLY BY 1 MAY', 120, H - 200, W - 240, { s: 18, f: 'Inter', wt: 600, c: g, al: 'center', ls: 0.26 })
    ] };
  } });

/* 9. Riviera hotel, postcard */
add({ id: 'sig-marigold-riviera', name: 'Hôtel Marigold postcard', size: 'postcard', ultra: true, style: 'luxury', cats: ['travel', 'luxury'], tags: ['hotel', 'riviera', 'stationery'], brand: 'Hôtel Marigold',
  build: (W, H) => ({ bg: '#F4EFE6', layers: [
    IMG('photo', 'travel-landscape#1', 0, 0, W, H, { name: 'Riviera photo', adjust: { warmth: 8 } }),
    R('card', W - 720, H - 520, 640, 440, '#F7F2E9', { name: 'Card', shadow: { color: 'rgba(0,0,0,.28)', blur: 50, x: 0, y: 24 } }),
    FRAME('card-line', W - 700, H - 500, 600, 400, '#B08D57', 1.2),
    T('hotel', 'Hôtel Marigold', W - 700, H - 440, 600, { s: 78, f: 'Bodoni Moda', wt: 400, it: true, c: '#1F1B16', al: 'center' }),
    T('where', 'CAP D’ANTIBES · CÔTE D’AZUR', W - 700, H - 330, 600, { s: 17, f: 'Inter', wt: 600, c: '#8C7656', al: 'center', ls: 0.36 }),
    LINE('rule', W - 430, H - 280, 60, '#B08D57', 1.2),
    T('line', 'Wish you were here.', W - 700, H - 250, 600, { s: 38, f: 'Cormorant Garamond', wt: 500, it: true, c: '#1F1B16', al: 'center' }),
    T('est', 'EST. 1926', W - 700, H - 170, 600, { s: 14, f: 'Inter', wt: 600, c: '#8C7656', al: 'center', ls: 0.4 }),
    E('badge', 80, 80, 200, 200, null, { stroke: { width: 2, color: '#FFFFFF' }, name: 'Badge' }),
    T('badge-text', 'RIVIERA\nSUMMER\n2027', 80, 128, 200, { s: 22, f: 'Cinzel', wt: 600, c: '#FFFFFF', al: 'center', lh: 1.3, ls: 0.16 })
  ] }) });

/* 10. Haute couture, Story */
add({ id: 'sig-lune-couture', name: 'Lune haute couture', size: 'story', ultra: true, style: 'editorial', cats: ['fashion', 'luxury', 'event'], tags: ['black and white', 'vertical type'], brand: 'Lune',
  build: (W, H) => ({ bg: '#0E0E0E', layers: [
    IMG('photo', 'fashion#22', 0, 0, W, H, { name: 'Campaign photo', adjust: { saturation: -100, contrast: 22, brightness: -4 } }),
    SCRIM('shade-left', 0, 0, W * 0.5, H, '#000000', 'left', 0, 0.6),
    SCRIM('shade-bottom', 0, H * 0.62, W, H * 0.38, '#000000', 'down', 0, 0.85),
    T('name', 'LUNE', -W * 0.42 + 40, H * 0.5 - 140, H * 0.84, { s: 300, f: 'Bodoni Moda', wt: 400, c: '#FFFFFF', al: 'center', ls: 0.36, rot: -90, lh: 0.9 }),
    T('season', 'HAUTE COUTURE', W * 0.42, H - 420, W * 0.5, { s: 24, f: 'Inter', wt: 600, c: '#FFFFFF', al: 'right', ls: 0.4 }),
    T('season-2', 'Printemps — Été 2028', W * 0.3, H - 370, W * 0.62, { s: 58, f: 'Bodoni Moda', wt: 400, it: true, c: '#FFFFFF', al: 'right' }),
    LINE('rule', W - 160, H - 270, 80, '#FFFFFF', 1.5),
    T('show', 'THE SHOW · 24 JANUARY · PALAIS GALLIERA', W * 0.2, H - 240, W * 0.72, { s: 17, f: 'Inter', wt: 500, c: rgba('#FFFFFF', 0.8), al: 'right', ls: 0.3 })
  ] }) });

/* 11. Atelier card, business card */
add({ id: 'sig-sable-card', name: 'Atelier Sable card', size: 'card', ultra: true, style: 'luxury', cats: ['luxury', 'fashion', 'personal'], tags: ['letterpress', 'ivory', 'minimal'], brand: 'Atelier Sable',
  build: (W, H) => ({ bg: '#EFE9DF', layers: [
    FRAME('frame', 24, 24, W - 48, H - 48, '#B9A27A', 1),
    T('house', 'Atelier Sable', 60, 150, W - 120, { s: 92, f: 'Italiana', wt: 400, c: '#2A241D', al: 'center', lh: 1, ls: 0.04 }),
    LINE('rule', W / 2 - 34, 282, 68, '#B9A27A', 1.2),
    T('craft', 'BESPOKE TAILORING · SAVILE ROW', 60, 308, W - 120, { s: 15, f: 'Inter', wt: 600, c: '#7D6A4F', al: 'center', ls: 0.4 }),
    T('name', 'Édouard Laurent  ·  Master Tailor', 60, H - 140, W - 120, { s: 24, f: 'Cormorant Garamond', wt: 600, it: true, c: '#2A241D', al: 'center' }),
    T('contact', '+44 20 7946 0911  ·  ateliersable.co.uk', 60, H - 96, W - 120, { s: 15, f: 'Inter', wt: 500, c: '#7D6A4F', al: 'center', ls: 0.14 })
  ] }) });

/* 12. Grand cru, Instagram post */
add({ id: 'sig-valcour-cru', name: 'Domaine Valcour grand cru', size: 'ig-post', ultra: true, style: 'luxury', cats: ['food', 'luxury', 'launch'], tags: ['wine', 'label', 'oxblood'], brand: 'Domaine Valcour',
  build: (W, H) => ({ bg: '#4E1419', layers: [
    R('glow', 0, 0, W, H, rad([rgba('#7A2630', 0.9), rgba('#4E1419', 0)]), { name: 'Light' }),
    R('label', 230, 150, 620, 780, '#F3EADB', { name: 'Label', shadow: { color: 'rgba(0,0,0,.35)', blur: 60, x: 0, y: 30 } }),
    FRAME('label-line', 252, 172, 576, 736, '#8E6B3A', 1.5),
    FRAME('label-line-2', 262, 182, 556, 716, '#8E6B3A', 0.8),
    shape('diamond', 'crest', W / 2 - 34, 226, 68, 68, null, { stroke: { width: 1.5, color: '#8E6B3A' }, name: 'Crest' }),
    T('crest-v', 'V', W / 2 - 34, 236, 68, { s: 40, f: 'Bodoni Moda', wt: 400, it: true, c: '#4E1419', al: 'center', lh: 1 }),
    T('domaine', 'DOMAINE', 262, 330, 556, { s: 22, f: 'Cinzel', wt: 600, c: '#4E1419', al: 'center', ls: 0.5 }),
    T('name', 'Valcour', 262, 370, 556, { s: 118, f: 'Bodoni Moda', wt: 400, it: true, c: '#1F1712', al: 'center', lh: 1 }),
    LINE('rule', W / 2 - 60, 520, 120, '#8E6B3A', 1.2),
    T('cru', 'GRAND CRU CLASSÉ', 262, 546, 556, { s: 20, f: 'Cinzel', wt: 600, c: '#4E1419', al: 'center', ls: 0.36 }),
    T('vintage', '2019', 262, 600, 556, { s: 120, f: 'Bodoni Moda', wt: 400, c: '#1F1712', al: 'center', lh: 1 }),
    T('appellation', 'Saint-Julien · Mis en bouteille au domaine', 262, 760, 556, { s: 24, f: 'Cormorant Garamond', wt: 500, it: true, c: '#3B2E25', al: 'center' }),
    T('volume', '750 ML · 13.5% VOL', 262, 830, 556, { s: 14, f: 'Inter', wt: 600, c: '#8E6B3A', al: 'center', ls: 0.36 }),
    T('release', 'EN PRIMEUR · RELEASED 1 MARCH', 60, H - 100, W - 120, { s: 16, f: 'Inter', wt: 600, c: '#E9D2B0', al: 'center', ls: 0.4 })
  ] }) });
