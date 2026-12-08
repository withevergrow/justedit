/* Campaign posters: fashion and streetwear, festive sales, creators and social. Brands are invented. */
'use strict';
const { L, STACK, BIG, CALL, part, STK, BLEED, PIMG, BAND, MARK, addC } = require('./_campaign-lib');
const { T, R, RR, E, SCRIM, BTN, LINE } = L;
const YEL = '#FFD400';

/* ---------- Fashion and streetwear ---------- */
/* BASICS — huge yellow type behind a hoodie, a rotated red sticker */
addC({ id: 'cp-basics', name: 'Basics drop', size: 'ig-portrait', style: 'bold', cats: ['fashion', 'launch'], tags: ['streetwear', 'hoodie', 'sticker', 'yellow', 'text behind subject'], brand: 'Common Thread',
  build: (W, H) => { const k = W / 1080; return { bg: '#E8E8E6', layers: [BLEED('photo', 'people-02', W, H),
    BIG('headline', 'BASICS', 30 * k, 240 * k, W - 60 * k, { f: 'Anton', c: YEL, h: 420 * k }),
    part('burst', { x: W - 360 * k, y: 120 * k, w: 300 * k, art: 'starburst-bold', text: 'FRESH\nDROP', bg: '#E8202A', ink: '#FFFFFF', s: 52, f: 'Anton', wt: 400, rot: -14 }),
    CALL('c1', 'HEAVYWEIGHT 400 GSM', 'made to be lived in', 50 * k, H - 150 * k, 520 * k, { s: 22 * k, c: '#111111' }),
    T('brand', 'COMMON THREAD', W - 560 * k, H - 140 * k, 510 * k, { s: 40 * k, f: 'Anton', c: '#111111', al: 'right', ls: 0.06 })] }; } });

/* DOIN DAMAGE — marquee bands top and bottom, giant yellow letters behind two friends */
addC({ id: 'cp-doin-damage', name: 'Doin damage bands', size: 'ig-portrait', style: 'brutalist', cats: ['fashion', 'launch'], tags: ['streetwear', 'tracksuit', 'marquee', 'bands', 'text behind subject'], brand: 'Damage Dept.',
  build: (W, H) => { const k = W / 1080; return { bg: '#BDBDB8', layers: [BLEED('photo', 'people-06', W, H),
    STACK('headline', 'DOIN\nDAMAGE', 40 * k, 220 * k, W - 80 * k, { c: YEL, op: 0.95 }),
    BAND('top', 'DOIN DAMAGE', 0, W, 110 * k, '#111111', YEL), BAND('bottom', 'DAMAGE DEPT. SS27', H - 110 * k, W, 110 * k, YEL, '#111111', { shift: 0.5 })] }; } });

/* POWER DRESSING — outline echoes, mono callouts */
addC({ id: 'cp-power-dressing', name: 'Power dressing', size: 'story', style: 'editorial', cats: ['fashion'], tags: ['suit', 'red', 'echo', 'outline', 'editorial'], brand: 'Maison Rive',
  build: (W, H) => { const k = W / 1080; const head = STACK('headline', 'POWER\nDRESSING', 50 * k, 0, W - 100 * k, { c: '#E3262E', tfx: { echo: { count: 3, dx: 0.03, dy: 0.03, outline: true, fade: true, color: '#E3262E' } } });
    head.y = H - head.h - 240 * k;
    return { bg: '#A9CBEB', layers: [BLEED('photo', 'people-03', W, H), head,
      CALL('c1', 'THE TAILORING EDIT', 'wool, sharply cut', 60 * k, 80 * k, 520 * k, { s: 26 * k, c: '#111111' }),
      CALL('c2', 'MAISON RIVE', 'autumn / winter', W - 580 * k, 80 * k, 520 * k, { s: 26 * k, c: '#111111', al: 'right' }),
      T('cta', 'IN STORES AND ONLINE FROM 2 SEPTEMBER', 0, H - 150 * k, W, { s: 28 * k, f: 'Space Mono', wt: 700, c: '#111111', al: 'center', ls: 0.04 })] }; } });

/* COLD PROOF — puffer with a price tag */
addC({ id: 'cp-cold-proof', name: 'Cold proof puffer', size: 'ig-post', style: 'bold', cats: ['fashion', 'sale'], tags: ['puffer', 'winter', 'jacket', 'price tag', 'orange'], brand: 'Northfold',
  build: (W, H) => { const k = W / 1080; const head = STACK('headline', 'COLD\nPROOF', W - 470 * k, 70 * k, 410 * k, { c: '#FFFFFF', al: 'right' });
    return { bg: '#E0571B', layers: [BLEED('photo', 'people-09', W, H), head,
      STK('tag', 'price-tag', W - 400 * k, H - 260 * k, 330 * k, ['#111111', '#E0571B'], { rot: -8 }),
      T('price', '£189', W - 330 * k, H - 228 * k, 240 * k, { s: 76 * k, f: 'Anton', c: '#FFFFFF', al: 'center', rot: -8 }),
      MARK('brand', 'NORTHFOLD', W - 470 * k, head.y + head.h + 20 * k, 410 * k, { s: 32 * k, f: 'Anton', wt: 400, al: 'right', ls: 0.12 })] }; } });

/* Quiet confidence — an A4 lookbook cover */
addC({ id: 'cp-quiet-confidence', name: 'Quiet confidence lookbook', size: 'a4', style: 'editorial', cats: ['fashion', 'personal'], tags: ['lookbook', 'magazine', 'cover', 'green', 'portrait'], brand: 'Verde',
  build: (W, H) => { const k = W / 1080; return { bg: '#1F3B2D', layers: [BLEED('photo', 'people-10', W, H),
    BIG('mast', 'VERDE', 60 * k, 60 * k, W - 120 * k, { f: 'Bodoni Moda', wt: 900, c: '#F4EFE6', ls: 0.02, h: 300 * k }),
    T('issue', 'ISSUE 07 · AUTUMN', 60 * k, 380 * k, 500 * k, { s: 22 * k, f: 'Inter', wt: 700, c: '#F4EFE6', ls: 0.2 }),
    T('cover', 'Quiet\nconfidence', 60 * k, H - 420 * k, 700 * k, { s: 120 * k, f: 'Instrument Serif', it: true, c: '#F4EFE6', lh: 0.95 }),
    T('deck', 'Twelve looks that say less and mean more.', 60 * k, H - 150 * k, 700 * k, { s: 30 * k, f: 'Inter', wt: 500, c: '#F4EFE6' })] }; } });

/* New season, new rules — landscape, two photos */
addC({ id: 'cp-new-rules-banner', name: 'New rules banner', size: 'banner-hd', style: 'bold', cats: ['fashion', 'launch', 'sale'], tags: ['streetwear', 'banner', 'two photos', 'sale', 'landscape'], brand: 'Common Thread',
  build: (W, H) => { const k = H / 1080, pw = W * 0.3; return { bg: YEL, layers: [PIMG('p1', 'people-02', 0, 0, pw, H), PIMG('p2', 'people-06', W - pw, 0, pw, H),
    STACK('headline', 'NEW SEASON\nNEW RULES', pw + 70 * k, 170 * k, W - pw * 2 - 140 * k, { c: '#111111' }),
    T('sub', 'Up to 40% off last season · this weekend only', pw + 70 * k, H - 260 * k, W - pw * 2 - 140 * k, { s: 40 * k, f: 'Inter', wt: 700, c: '#111111', al: 'center' }),
    BTN('cta', 'SHOP THE DROP', W / 2 - 220 * k, H - 180 * k, 440 * k, 96 * k, { bg: '#111111', c: YEL, f: 'Anton', wt: 400, s: 40 * k, ls: 0.04 })] }; } });

/* ---------- Festive sales ---------- */
/* SAVE UP TO 50 HOURS — ornate gold numerals on bokeh */
addC({ id: 'cp-fifty-hours', name: 'Save up to 50 hours', size: 'ig-portrait', style: 'luxury', cats: ['sale', 'christmas', 'holiday'], tags: ['festive', 'gold', 'numerals', 'bokeh', 'holiday sale', 'gift'], brand: 'Ledgerly',
  build: (W, H) => { const k = W / 1080; const gold = { type: 'linear', colors: ['#FFF1C1', '#E7B04A', '#A8741D'], angle: 90 };
    return { bg: '#0A1330', layers: [BLEED('photo', 'sky-05', W, H),
      T('top', 'SAVE UP TO', 0, 150 * k, W, { s: 64 * k, f: 'Bodoni Moda', wt: 900, c: '#E7B04A', fill: gold, al: 'center', ls: 0.12 }),
      BIG('num', '50', 190 * k, 230 * k, 700 * k, { f: 'Bodoni Moda', wt: 900, c: '#E7B04A', fill: gold, h: 600 * k, max: 640 * k, shadow: { color: 'rgba(231,176,74,.35)', blur: 60, x: 0, y: 0 } }),
      T('bottom', 'HOURS', 0, 850 * k, W, { s: 64 * k, f: 'Bodoni Moda', wt: 900, c: '#E7B04A', fill: gold, al: 'center', ls: 0.3 }),
      T('sub', 'of bookkeeping this holiday season.\nLedgerly, 3 months free.', 0, 990 * k, W, { s: 34 * k, f: 'Inter', wt: 500, c: '#F4E9D0', al: 'center', lh: 1.4 }),
      STK('s1', 'sparkle', 140 * k, 260 * k, 90 * k, ['#FFF1C1']), STK('s2', 'sparkle', W - 230 * k, 680 * k, 120 * k, ['#FFF1C1']), STK('s3', 'sparkle', 200 * k, 760 * k, 60 * k, ['#FFF1C1'])] }; } });

/* 1 DAY LEFT. — cardboard tunnel, receipt sticker, band */
addC({ id: 'cp-one-day-left', name: 'One day left', size: 'ig-portrait', style: 'bold', cats: ['sale', 'holiday'], tags: ['delivery', 'boxes', 'last chance', 'receipt', 'countdown'], brand: 'Parcelo',
  build: (W, H) => { const k = W / 1080; return { bg: '#B98A55', layers: [BLEED('photo', 'sky-04', W, H),
    STACK('headline', '1 DAY\nLEFT.', 60 * k, 110 * k, 700 * k, { c: '#FFFFFF', al: 'left', shadow: { color: 'rgba(60,30,0,.35)', blur: 30, x: 0, y: 10 } }),
    part('receipt', { x: W - 360 * k, y: H - 650 * k, w: 300 * k, title: 'PARCELO', lines: ['FREE DELIVERY', 'ORDER BY  23:59', 'ARRIVES   FRIDAY'], total: 'LAST CALL  →', rot: 7 }),
    BAND('band', 'ORDER BY MIDNIGHT FOR FRIDAY DELIVERY', H - 100 * k, W, 100 * k, '#111111', '#FFFFFF')] }; } });

/* Gifts they'll actually use */
addC({ id: 'cp-gifts-they-use', name: 'Gifts they will use', size: 'story', style: 'retail', cats: ['sale', 'christmas', 'holiday'], tags: ['gift', 'festive', 'red', 'burst', 'sale'], brand: 'Common Thread',
  build: (W, H) => { const k = W / 1080; return { bg: '#9E1B22', layers: [BLEED('photo', 'people-12', W, H), SCRIM('shade', 0, 0, W, H * 0.35, '#3A0508', 'up', 0, 0.6),
    T('head', 'Gifts they’ll\nactually use.', 70 * k, 150 * k, W - 140 * k, { s: 120 * k, f: 'Fraunces', wt: 900, c: '#FFF1E0', lh: 0.98 }),
    part('burst', { x: W - 360 * k, y: H - 520 * k, w: 300 * k, text: 'UP TO\n40%\nOFF', bg: '#FFD23F', ink: '#9E1B22', s: 56, f: 'Anton', wt: 400, rot: 10 }),
    part('link', { x: W / 2 - 250 * k, y: H - 200 * k, w: 500 * k, text: 'GIFT GUIDE' })] }; } });

/* WEEKEND SALE — flag-waved */
addC({ id: 'cp-weekend-sale', name: 'Weekend sale flag', size: 'ig-post', style: 'retail', cats: ['sale', 'fashion'], tags: ['shopping', 'bags', 'flag', 'warp', 'weekend'], brand: 'Parade',
  build: (W, H) => { const k = W / 1080; const head = STACK('headline', 'WEEKEND SALE', 60 * k, 70 * k, W - 120 * k, { c: '#FF3B6B', tfx: { warp: { kind: 'flag', amount: 0.55, waves: 1 } }, stroke: { width: 6 * k, color: '#FFFFFF' } });
    return { bg: '#F2E9DF', layers: [BLEED('photo', 'people-13', W, H), head,
      part('burst', { x: 60 * k, y: H - 320 * k, w: 260 * k, text: '50%\nOFF', bg: '#FFD23F', s: 64, f: 'Anton', wt: 400, rot: -10 }),
      T('when', 'SAT + SUN ONLY', W - 520 * k, H - 110 * k, 460 * k, { s: 36 * k, f: 'Anton', c: '#FFFFFF', al: 'right', ls: 0.06 })] }; } });

/* The holiday edit — link banner */
addC({ id: 'cp-holiday-edit', name: 'Holiday edit banner', size: 'web-og', style: 'luxury', cats: ['sale', 'christmas', 'holiday'], tags: ['festive', 'gold', 'banner', 'gift guide'], brand: 'Maison Rive',
  build: (W, H) => { const k = H / 628; return { bg: '#0A1330', layers: [BLEED('photo', 'sky-05', W, H),
    T('head', 'The holiday edit', 0, 200 * k, W, { s: 96 * k, f: 'Instrument Serif', it: true, c: '#F4E2B8', al: 'center' }),
    T('sub', 'GIFTS FOR EVERYONE ON YOUR LIST', 0, 340 * k, W, { s: 24 * k, f: 'Inter', wt: 700, c: '#F4E2B8', al: 'center', ls: 0.3 }),
    STK('s1', 'sparkle', 180 * k, 150 * k, 70 * k, ['#F4E2B8']), STK('s2', 'sparkle', W - 260 * k, 360 * k, 90 * k, ['#F4E2B8'])] }; } });

/* ---------- Creators and social ---------- */
/* CREATE — giant blue textured letters behind a creator, floating social stickers */
addC({ id: 'cp-creator-chair', name: 'Creator in a chair', size: 'ig-portrait', style: 'playful', cats: ['personal', 'launch'], tags: ['creator', 'social', 'stickers', 'emoji slider', 'question box', 'search', 'text behind subject'], brand: 'Maya Creates',
  build: (W, H) => { const k = W / 1080; return { bg: '#CFCBC6', layers: [BLEED('photo', 'people-01', W, H),
    BIG('headline', 'CREATE', 30 * k, 360 * k, W - 60 * k, { f: 'Anton', c: '#2B59FF', h: 400 * k, tfx: { rough: { amount: 0.3, size: 0.9, seed: 21 } } }),
    part('search', { x: 60 * k, y: 70 * k, w: 600 * k, text: 'how to grow on social in 2027' }),
    part('slider', { x: W - 480 * k, y: 190 * k, w: 420 * k, title: 'New series?', value: 0.85 }),
    part('question', { x: 60 * k, y: H - 400 * k, w: 420 * k, title: 'Ask me anything', photo: 'stock:campaign-people#0' }),
    part('mention', { x: W - 420 * k, y: H - 300 * k, w: 360 * k, text: '@mayacreates' }),
    part('link', { x: W - 420 * k, y: H - 180 * k, w: 360 * k, text: 'MAYA.LINK' }),
    STK('hearts', 'heart-stream', W - 170 * k, 520 * k, 120 * k, null)] }; } });

/* Podcast episode thumbnail */
addC({ id: 'cp-podcast-ep', name: 'Podcast episode thumbnail', size: 'yt-thumb', style: 'bold', cats: ['personal', 'education'], tags: ['podcast', 'youtube', 'episode', 'creator', 'thumbnail'], brand: 'Quiet Growth',
  build: (W, H) => { const k = H / 720; return { bg: '#0E1A3A', layers: [PIMG('photo', 'people-14', W * 0.48, 0, W * 0.52, H),
    R('fade', W * 0.44, 0, 200 * k, H, { type: 'linear', colors: ['rgba(14,26,58,1)', 'rgba(14,26,58,0)'], angle: 0 }, { name: 'Fade' }),
    T('ep', 'EP. 42', 60 * k, 60 * k, 300 * k, { s: 40 * k, f: 'Anton', c: YEL, ls: 0.06 }),
    STACK('headline', 'THE QUIET\nGROWTH\nPLAYBOOK', 56 * k, 120 * k, 560 * k, { c: '#FFFFFF', al: 'left' }),
    part('mention', { x: 60 * k, y: H - 130 * k, w: 330 * k, text: '@quietgrowth' })] }; } });

/* Chat stream story */
addC({ id: 'cp-dm-story', name: 'DMs story', size: 'story', style: 'playful', cats: ['personal', 'beauty'], tags: ['creator', 'chat', 'bubbles', 'dm', 'social', 'pink'], brand: 'Maya Creates',
  build: (W, H) => { const k = W / 1080; return { bg: '#F6C9D3', layers: [BLEED('photo', 'people-07', W, H),
    part('chat', { x: 60 * k, y: 200 * k, w: 560 * k, text: 'ok WHERE is your top from', s: 32 }),
    part('chat', { x: W - 620 * k, y: 400 * k, w: 560 * k, side: 'right', bg: '#FF3B6B', ink: '#FFFFFF', text: 'linked it in my bio!', s: 32 }),
    part('chat', { x: 60 * k, y: 600 * k, w: 560 * k, text: 'you’re a legend', s: 32 }),
    part('question', { x: W / 2 - 280 * k, y: H - 470 * k, w: 560 * k, title: 'Ask me about my fits', photo: 'stock:campaign-people#6', colors: ['#FF3B6B', '#FF8A00'] })] }; } });

/* LET'S COLLAB */
addC({ id: 'cp-lets-collab', name: 'Let’s collab', size: 'ig-post', style: 'bold', cats: ['personal', 'corporate'], tags: ['creator', 'collab', 'brand deal', 'link', 'yellow'], brand: 'Theo Makes',
  build: (W, H) => { const k = W / 1080; const head = STACK('headline', 'LET’S\nCOLLAB', W - 400 * k, 60 * k, 340 * k, { c: '#111111', al: 'right' });
    return { bg: '#FFC21A', layers: [BLEED('photo', 'people-04', W, H), head,
      T('sub', 'Brand partnerships\nfor 2027 are open.\n240K across platforms.', W - 400 * k, head.y + head.h + 30 * k, 340 * k, { s: 28 * k, f: 'Inter', wt: 700, c: '#111111', lh: 1.3, al: 'right' }),
      part('link', { x: W - 460 * k, y: H - 160 * k, w: 400 * k, text: 'THEO.STUDIO/WORK' })] }; } });

/* MOVE YOUR WAY — an inclusive city campaign */
addC({ id: 'cp-move-your-way', name: 'Move your way', size: 'ig-portrait', style: 'bold', cats: ['fitness', 'personal', 'fashion'], tags: ['inclusive', 'city', 'wheelchair', 'campaign', 'stacked'], brand: 'Northpace',
  build: (W, H) => { const k = W / 1080; const head = STACK('headline', 'MOVE\nYOUR WAY', 50 * k, 0, W - 100 * k, { c: '#FFFFFF' });
    head.y = H - head.h - 140 * k;
    return { bg: '#6B4FA0', layers: [BLEED('photo', 'people-08', W, H), SCRIM('shade', 0, H * 0.45, W, H * 0.55, '#120A24', 'down', 0, 0.75), head,
      T('foot', 'NORTHPACE · EVERY BODY IN MOTION', 0, H - 100 * k, W, { s: 26 * k, f: 'Space Mono', wt: 700, c: '#FFFFFF', al: 'center', ls: 0.06 })] }; } });
