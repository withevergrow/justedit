/* Campaign posters: sportswear, sneakers and fitness. Brands are invented. */
'use strict';
const { L, STACK, BIG, CALL, part, STK, BLEED, PIMG, BAND, MARK, addC } = require('./_campaign-lib');
const { T, R, RR, E, SCRIM, BTN, LINE } = L;
const LIME = '#D4FF3A';

/* JOG. PLAY. RUN. REPEAT. — leaning, worn lime type over a runner, mono callouts in the corners */
addC({ id: 'cp-jog-play-run', name: 'Jog. Play. Run.', size: 'ig-portrait', style: 'bold', cats: ['fitness', 'fashion', 'launch'], tags: ['sneakers', 'running', 'grunge', 'lime', 'sportswear', 'text behind subject'], brand: 'Stridewell',
  build: (W, H) => { const k = W / 1080; const head = STACK('headline', 'JOG. PLAY.\nRUN. REPEAT.', 50 * k, 0, W - 100 * k, { c: LIME, tfx: { skew: -10, rough: { amount: 0.42, size: 1.1, seed: 11 } }, rot: -6 });
    head.y = H * 0.5 - head.h / 2;
    return { bg: '#111111', layers: [BLEED('photo', 'sport-01', W, H), SCRIM('shade', 0, H * 0.55, W, H * 0.45, '#000000', 'down', 0, 0.55), head,
      CALL('c1', 'ZERO DROP PLATFORM', 'your body, aligned', 56 * k, 56 * k, 460 * k, { s: 22 * k }), CALL('c2', 'CUSHION 03', 'soft where it counts', W - 516 * k, 56 * k, 460 * k, { s: 22 * k, al: 'right' }),
      MARK('brand', 'STRIDEWELL', 56 * k, H - 104 * k, 500 * k, { s: 40 * k, f: 'Anton', wt: 400, ls: 0.04 }), CALL('c3', 'SS27 / RUN COLLECTION', null, W - 516 * k, H - 92 * k, 460 * k, { s: 22 * k, al: 'right' })] }; } });

/* "failure." — a sneaker in the sky, one quiet line above one big word */
addC({ id: 'cp-failure', name: 'Failure, in the sky', size: 'ig-portrait', style: 'minimal', cats: ['fitness', 'fashion'], tags: ['sneakers', 'sky', 'motivation', 'manifesto', 'typographic'], brand: 'Stridewell',
  build: (W, H) => { const k = W / 1080; return { bg: '#6BA8E6', layers: [BLEED('photo', 'sport-03', W, H),
    T('kicker', 'every great run starts with', 0, H - 440 * k, W, { s: 34 * k, f: 'Inter', wt: 500, c: '#FFFFFF', al: 'center', name: 'Line above' }),
    BIG('word', 'failure.', 90 * k, H - 270 * k, W - 180 * k, { f: 'Inter Tight', wt: 900, c: '#FFFFFF', ls: -0.04, max: 230 * k }),
    MARK('brand', 'stridewell', 0, 60 * k, W, { s: 34 * k, al: 'center', f: 'Inter Tight', wt: 800, c: '#FFFFFF' })] }; } });

/* FRESH RUN — orange, giant cream type, the photo in a tall pill that cuts into the letters */
addC({ id: 'cp-fresh-run', name: 'Fresh run', size: 'story', style: 'bold', cats: ['fitness', 'launch'], tags: ['running', 'orange', 'pill', 'event', 'club'], brand: 'Volta Run Club',
  build: (W, H) => { const k = W / 1080; const head = STACK('headline', 'FRESH\nRUN', 40 * k, 150 * k, W - 80 * k, { c: '#FFF1DC' });
    return { bg: '#FF5A1F', layers: [head,
      PIMG('photo', 'sport-01', W * 0.22, head.y + head.h * 0.42, W * 0.56, 900 * k, { radius: 280 * k, name: 'Photo' }),
      T('when', 'SUNDAYS 7:00 AM', 60 * k, H - 330 * k, W - 120 * k, { s: 54 * k, f: 'Anton', c: '#111111', al: 'center', ls: 0.02 }),
      T('where', '5 K from the old harbour · all paces welcome', 60 * k, H - 255 * k, W - 120 * k, { s: 32 * k, f: 'Inter', wt: 500, c: '#111111', al: 'center' }),
      BTN('cta', 'JOIN THE CLUB', W / 2 - 230 * k, H - 180 * k, 460 * k, 96 * k, { bg: '#111111', c: '#FFF1DC', f: 'Inter Tight', wt: 800, s: 30 * k }),
      STK('spark', 'sparkles-3', W - 200 * k, H - 470 * k, 130 * k, ['#111111'])] }; } });

/* SPRINT — outline echoes stacked above the solid word, over a starting-block photo */
addC({ id: 'cp-sprint-echo', name: 'Sprint echo', size: 'ig-portrait', style: 'bold', cats: ['fitness', 'event'], tags: ['athletics', 'track', 'echo', 'outline', 'race'], brand: 'Northpace',
  build: (W, H) => { const k = W / 1080; const word = BIG('headline', 'SPRINT', 50 * k, H - 470 * k, W - 100 * k, { f: 'Anton', c: '#FFFFFF', tfx: { echo: { count: 4, dx: 0, dy: -0.32, outline: true, fade: true, color: '#FFFFFF' } } });
    return { bg: '#B8361E', layers: [BLEED('photo', 'sport-07', W, H), SCRIM('shade', 0, H * 0.3, W, H * 0.7, '#120402', 'down', 0, 0.82), word,
      T('sub', 'CITY 100 M · TRIALS · 14 JUNE', 50 * k, H - 150 * k, W - 100 * k, { s: 34 * k, f: 'Space Mono', wt: 700, c: '#FFFFFF', al: 'center', ls: 0.06 }),
      MARK('brand', 'NORTHPACE', 0, 60 * k, W, { s: 32 * k, al: 'center', f: 'Anton', wt: 400, ls: 0.12 })] }; } });

/* MATCH POINT CLUB — tennis court flat lay, white stacked type, a wavy members badge */
addC({ id: 'cp-match-point', name: 'Match point club', size: 'ig-post', style: 'bold', cats: ['fitness', 'event'], tags: ['tennis', 'court', 'badge', 'club', 'summer'], brand: 'Match Point',
  build: (W, H) => { const k = W / 1080; return { bg: '#2F5FA8', layers: [BLEED('photo', 'sport-06', W, H),
    STACK('headline', 'MATCH\nPOINT\nCLUB', 70 * k, 70 * k, 560 * k, { c: '#FFFFFF', al: 'left' }),
    part('badge', { x: W - 330 * k, y: H - 360 * k, w: 280 * k, ring: 'MEMBERS ONLY • SINCE 2019 • ', center: 'MP', bg: LIME, ink: '#14325E', rs: 24, cs: 70, cf: 'Anton', cw: 400, rot: 12 }),
    T('info', 'Open courts every evening · matchpoint.club', 70 * k, H - 110 * k, 640 * k, { s: 28 * k, f: 'Inter', wt: 600, c: '#FFFFFF' })] }; } });

/* NEW DROP — sneaker on orange, marquee bands top and bottom, a price burst */
addC({ id: 'cp-new-drop', name: 'New drop bands', size: 'ig-post', style: 'bold', cats: ['fashion', 'launch', 'sale'], tags: ['sneakers', 'marquee', 'drop', 'streetwear', 'price'], brand: 'Airloop',
  build: (W, H) => { const k = W / 1080; return { bg: '#FF6B1A', layers: [BLEED('photo', 'sport-04', W, H),
    BAND('top', 'NEW DROP', 0, W, 110 * k, '#111111', LIME), BAND('bottom', 'AIRLOOP 2 — OUT NOW', H - 110 * k, W, 110 * k, LIME, '#111111', { shift: 0.4 }),
    T('name', 'AIRLOOP 2', 60 * k, 160 * k, 600 * k, { s: 110 * k, f: 'Anton', c: '#111111' }),
    T('line', 'Lighter. Louder. Yours on Friday.', 60 * k, 290 * k, 600 * k, { s: 34 * k, f: 'Inter', wt: 600, c: '#111111' }),
    part('burst', { x: W - 330 * k, y: 150 * k, w: 270 * k, text: '£120', bg: LIME, s: 66, f: 'Anton', wt: 400, rot: -10 })] }; } });

/* FITNESS MATS — lime ground, a scribble swoosh, the product in a rounded card */
addC({ id: 'cp-fitness-mats', name: 'Fitness mats', size: 'ig-portrait', style: 'playful', cats: ['fitness', 'wellness', 'launch'], tags: ['yoga', 'mat', 'lime', 'swoosh', 'product'], brand: 'Groundwork',
  build: (W, H) => { const k = W / 1080; const head = STACK('headline', 'FITNESS\nMATS', 60 * k, 70 * k, W - 120 * k, { c: '#111111' });
    return { bg: LIME, layers: [head,
      PIMG('photo', 'sport-12', 60 * k, head.y + head.h + 40 * k, W - 120 * k, H - head.h - 330 * k, { radius: 44 * k }),
      STK('swoosh', 'swoosh', W - 470 * k, head.y + head.h - 70 * k, 420 * k, ['#111111'], { rot: -8 }),
      T('line', 'Grip that holds. Cushion that forgives.', 60 * k, H - 150 * k, 700 * k, { s: 34 * k, f: 'Inter', wt: 600, c: '#111111' }),
      T('brand', 'GROUNDWORK', W - 460 * k, H - 150 * k, 400 * k, { s: 34 * k, f: 'Anton', c: '#111111', al: 'right', ls: 0.06 })] }; } });

/* SUMMER TIME — flag-waved giant letters over a jumper in the sky */
addC({ id: 'cp-summer-time', name: 'Summer time flag', size: 'story', style: 'bold', cats: ['fitness', 'fashion', 'travel'], tags: ['summer', 'flag', 'warp', 'sky', 'wave', 'text behind subject'], brand: 'Stridewell',
  build: (W, H) => { const k = W / 1080; const head = STACK('headline', 'SUMMER\nTIME', 40 * k, 0, W - 80 * k, { c: '#FFE14D', tfx: { warp: { kind: 'flag', amount: 0.7, waves: 1.2 } }, shadow: { color: 'rgba(0,40,90,.25)', blur: 30, x: 0, y: 12 } });
    head.y = H * 0.42 - head.h / 2;
    return { bg: '#5FA3E8', layers: [BLEED('photo', 'sport-02', W, H), head,
      T('sub', 'THE SUMMER COLLECTION · IN STORES 1 JUNE', 60 * k, H - 200 * k, W - 120 * k, { s: 30 * k, f: 'Space Mono', wt: 700, c: '#FFFFFF', al: 'center', ls: 0.04 }),
      MARK('brand', 'stridewell', 0, H - 130 * k, W, { s: 40 * k, al: 'center' })] }; } });

/* Lilac. Lifted. — a calm product poster, Apple-like */
addC({ id: 'cp-lilac-lifted', name: 'Lilac high-top', size: 'ig-post', style: 'minimal', cats: ['fashion', 'launch'], tags: ['sneakers', 'pastel', 'minimal', 'product', 'yellow'], brand: 'Airloop',
  build: (W, H) => { const k = W / 1080; return { bg: '#F7E7A1', layers: [BLEED('photo', 'sport-16', W, H),
    T('name', 'Airloop High', 0, 80 * k, W, { s: 64 * k, f: 'Inter Tight', wt: 700, c: '#1D1D1F', al: 'center', ls: -0.02 }),
    T('line', 'Lilac. Lifted.', 0, 160 * k, W, { s: 40 * k, f: 'Inter Tight', wt: 500, c: '#1D1D1F', al: 'center', op: 0.8 }),
    T('price', 'From $140', 0, 222 * k, W, { s: 30 * k, f: 'Inter', wt: 500, c: '#1D1D1F', al: 'center' }),
    T('links', 'Learn more  ›      Buy  ›', 0, 268 * k, W, { s: 30 * k, f: 'Inter', wt: 500, c: '#0A66D9', al: 'center' })] }; } });

/* PLAY LOUDER — landscape split: photo left, colour panel right with stacked type and specs */
addC({ id: 'cp-play-louder-banner', name: 'Play louder banner', size: 'banner-hd', style: 'bold', cats: ['fitness', 'fashion', 'launch'], tags: ['tennis', 'banner', 'split', 'landscape', 'ad'], brand: 'Match Point',
  build: (W, H) => { const k = H / 1080; const px = W * 0.52, pw = W - px; const head = STACK('headline', 'PLAY\nLOUDER', px + 90 * k, 120 * k, pw - 180 * k, { c: '#1B2B5C' });
    return { bg: LIME, layers: [PIMG('photo', 'sport-05', 0, 0, px, H), R('panel', px, 0, pw, H, LIME, { name: 'Panel' }), head,
      LINE('rule', px + 90 * k, head.y + head.h + 50 * k, pw - 180 * k, '#1B2B5C', 3 * k),
      CALL('s1', 'COURT PRO 2', 'grip in every direction', px + 90 * k, head.y + head.h + 90 * k, 380 * k, { c: '#1B2B5C', s: 26 * k }),
      CALL('s2', '240 G', 'lightest we have made', px + 90 * k + (pw - 180 * k) / 2, head.y + head.h + 90 * k, 380 * k, { c: '#1B2B5C', s: 26 * k }),
      BTN('cta', 'SHOP THE COURT', px + 90 * k, H - 200 * k, 420 * k, 100 * k, { bg: '#1B2B5C', c: LIME, f: 'Inter Tight', wt: 800, s: 30 * k })] }; } });

/* CLIMB EVERY DAY — A3 club poster */
addC({ id: 'cp-climb-poster', name: 'Climb every day poster', size: 'a3', style: 'bold', cats: ['fitness', 'event'], tags: ['cycling', 'mountain', 'poster', 'club', 'ride'], brand: 'Altitude CC',
  build: (W, H) => { const k = W / 1080; const head = STACK('headline', 'CLIMB\nEVERY\nDAY', 70 * k, 90 * k, W - 140 * k, { c: '#FFFFFF', shadow: { color: 'rgba(0,30,80,.25)', blur: 40, x: 0, y: 10 } });
    return { bg: '#3D7FD1', layers: [BLEED('photo', 'sport-14', W, H), head,
      R('foot', 0, H - 300 * k, W, 300 * k, '#111111', { name: 'Footer' }),
      T('ride', 'SATURDAY SUMMIT RIDE', 70 * k, H - 250 * k, 640 * k, { s: 44 * k, f: 'Anton', c: '#FFE14D', ls: 0.02 }),
      T('det', '62 KM · 1,240 M CLIMBING · CAFÉ STOP AT KM 40\nMEET 7:30 AM AT THE BRIDGE', 70 * k, H - 180 * k, 700 * k, { s: 22 * k, f: 'Space Mono', c: '#FFFFFF', lh: 1.5 }),
      part('badge', { x: W - 290 * k, y: H - 280 * k, w: 230 * k, ring: 'ALTITUDE CYCLING CLUB • ', mark: 'lightning', markColors: ['#FFE14D', '#111111'], bg: '#FFE14D', ink: '#111111', rs: 20 })] }; } });

/* HIT HARDER — boxing class, worn red type */
addC({ id: 'cp-hit-harder', name: 'Hit harder', size: 'ig-portrait', style: 'brutalist', cats: ['fitness'], tags: ['boxing', 'gym', 'grunge', 'class', 'schedule'], brand: 'Ironside Boxing',
  build: (W, H) => { const k = W / 1080; const head = STACK('headline', 'HIT\nHARDER', W - 670 * k, 0, 620 * k, { c: '#FF2B2B', al: 'right', tfx: { rough: { amount: 0.5, size: 1.2, seed: 5 } } });
    head.y = H - head.h - 210 * k;
    return { bg: '#111111', layers: [BLEED('photo', 'sport-13', W, H), SCRIM('shade', 0, H * 0.35, W, H * 0.65, '#000000', 'down', 0, 0.85), head,
      T('sched', 'MON · WED · FRI  6:30 PM\nBEGINNERS SAT 10:00 AM', 50 * k, H - 170 * k, 760 * k, { s: 26 * k, f: 'Space Mono', wt: 700, c: '#FFFFFF', lh: 1.45 }),
      MARK('brand', 'IRONSIDE', 50 * k, 56 * k, 500 * k, { s: 38 * k, f: 'Anton', wt: 400, ls: 0.1 }),
      part('burst', { x: W - 290 * k, y: 50 * k, w: 240 * k, text: 'FIRST\nCLASS\nFREE', bg: '#FF2B2B', ink: '#FFFFFF', s: 40, f: 'Anton', wt: 400, art: 'starburst-bold', rot: 10 })] }; } });

/* Sunrise mobility — a calm class story */
addC({ id: 'cp-sunrise-mobility', name: 'Sunrise mobility', size: 'story', style: 'minimal', cats: ['fitness', 'wellness'], tags: ['stretch', 'yoga', 'rooftop', 'class', 'calm'], brand: 'Groundwork',
  build: (W, H) => { const k = W / 1080; return { bg: '#E9D9C3', layers: [BLEED('photo', 'sport-09', W, H), SCRIM('shade', 0, 0, W, H * 0.4, '#1B2A33', 'up', 0, 0.55),
    T('head', 'Sunrise\nmobility', 70 * k, 140 * k, W - 140 * k, { s: 150 * k, f: 'Fraunces', wt: 600, c: '#FFFFFF', lh: 0.95, ls: -0.02 }),
    T('sub', '30 minutes on the roof. Every weekday, 6:15.', 70 * k, 470 * k, 700 * k, { s: 36 * k, f: 'Inter', wt: 500, c: '#FFFFFF' }),
    part('link', { x: W / 2 - 240 * k, y: H - 220 * k, w: 480 * k, text: 'BOOK A MAT' })] }; } });

/* OFF THE GROUND — arched headline over a jump */
addC({ id: 'cp-off-the-ground', name: 'Off the ground', size: 'ig-post', style: 'playful', cats: ['fitness', 'fashion'], tags: ['basketball', 'jump', 'arch', 'youth', 'warp'], brand: 'Bounce',
  build: (W, H) => { const k = W / 1080; return { bg: '#9CC8EE', layers: [BLEED('photo', 'people-11', W, H),
    BIG('headline', 'OFF THE GROUND', 60 * k, 120 * k, W - 120 * k, { f: 'Anton', c: '#FF5A1F', h: 230 * k, tfx: { warp: { kind: 'arch', amount: 0.45 } } }),
    T('sub', 'Youth hoops camp · July · ages 12–17', 0, H - 110 * k, W, { s: 32 * k, f: 'Inter', wt: 700, c: '#111111', al: 'center' })] }; } });

/* Never too late — an inclusive running poster */
addC({ id: 'cp-never-too-late', name: 'Never too late', size: 'ig-portrait', style: 'editorial', cats: ['fitness', 'wellness'], tags: ['running', 'senior', 'sea', 'motivation', 'serif'], brand: 'Northpace',
  build: (W, H) => { const k = W / 1080; return { bg: '#CFE3EE', layers: [BLEED('photo', 'sport-15', W, H), SCRIM('shade', 0, 0, W, H * 0.42, '#0E2433', 'up', 0, 0.5),
    T('head', 'Never too late\nto start.', 70 * k, 90 * k, W - 140 * k, { s: 104 * k, f: 'Instrument Serif', wt: 400, it: true, c: '#FFFFFF', lh: 1.0 }),
    T('sub', 'The 0 to 5 K club.\nEight weeks, one kind coach.', 70 * k, 330 * k, 540 * k, { s: 32 * k, f: 'Inter', wt: 500, c: '#FFFFFF' }),
    MARK('brand', 'NORTHPACE', 70 * k, H - 110 * k, 500 * k, { s: 32 * k, f: 'Anton', wt: 400, ls: 0.12, c: '#0E2433' })] }; } });
