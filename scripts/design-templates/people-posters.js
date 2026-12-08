/* People posters and invitations: 10 fun invitations and 10 ad posters with real people as the hero. Photos are the
   people-photo category (Pixabay, Pixabay Content License; scripts/fetch-pixabay-people.mjs, credits in the manifest),
   named by number: P(1) → "people-photo#0". Every photo is an ordinary replaceable slot; every word is editable text.
   Type uses the poster features of text layers (tfx stack/warp/echo/ring/skew/rough, background block/marker, curve), the
   same as the Poster & ad styles text layouts. "Text behind the subject" is drawn as a photo window laid over part of a
   giant word, so it survives a photo swap. Names, places and brands are invented. */
'use strict';
const { L, STACK, BIG, part, STK, r } = require('./_campaign-lib');
const PHOTOS = require('./_photos');
const { T, R, RR, E, SCRIM, BTN, LINE, IMG, lin, rad } = L;

const P = (n) => 'people-photo#' + (n - 1);
const PH = (id, n, x, y, w, h, o) => IMG(id, P(n), x, y, w, h, Object.assign({ name: 'Photo' }, o || {}));
const BLEED = (n, W, H, o) => PH('photo', n, 0, 0, W, H, o);
/* Small caps line. */
const CAPS = (id, text, x, y, w, s, c, o) => T(id, text, x, y, w, Object.assign({ s, f: 'Inter', wt: 800, c, ls: 0.16, up: true }, o || {}));
/* A pill label (text with a rounded background block). */
function PILL(id, text, x, y, w, s, bg, ink, o) {
  o = o || {};
  const l = T(id, text, x, y, w, Object.assign({ s, f: 'Inter', wt: 800, c: ink, ls: 0.06, up: true, al: o.al || 'left', name: 'Label' }, o));
  l.background = Object.assign({ color: bg, radius: 999, padding: Math.round(s * 0.7), padY: Math.round(s * 0.35), shape: 'line' }, o.bgx || {});
  return l;
}
/* Confetti scatter (deterministic). */
function CONFETTI(W, H, k, cols, n, seed, band) {
  let s = seed || 7; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const out = [];
  for (let i = 0; i < n; i++) {
    const y = band ? (rnd() < 0.5 ? rnd() * band : H - rnd() * band) : rnd() * H;
    const x = rnd() * W, z = (12 + rnd() * 20) * k, c = cols[i % cols.length];
    if (i % 3 === 0) out.push(E('confetti-' + i, x, y, z, z, c, { name: 'Confetti' }));
    else out.push(R('confetti-' + i, x, y, z * 0.45, z * 1.5, c, { name: 'Confetti', rot: Math.round(rnd() * 180) }));
  }
  return out;
}

function addP(t) {
  const size = L.SIZES.find((s) => s.id === t.size);
  if (!size) throw new Error('unknown size ' + t.size + ' for ' + t.id);
  /* photo picks from the declared numbers (building here would shift the shared sticker id counter) */
  PHOTOS[t.id] = t.ph.map(P);
  t.tags = Array.from(new Set((t.tags || []).concat(['people', 'poster'])));
  return L.add(t);
}
const INV = ['party', 'invitations', 'event'];

/* ================= Invitations ================= */

/* BIRTHDAY BASH — giant butter type, the birthday girl in a tall pill that cuts through it */
addP({ id: 'pp-birthday-bash', ph: [1], name: 'Birthday bash, photo pill', size: 'ig-portrait', style: 'playful', cats: INV, tags: ['birthday', 'balloons', 'party', 'pink', 'text behind subject', 'invitation'], brand: '',
  build: (W, H) => { const k = W / 1080; const head = STACK('headline', 'BIRTHDAY\nBASH', 60 * k, 130 * k, W - 80 * k, { f: 'Anton', c: '#FFE45C', stroke: { width: 0, color: '#000' } });
    return { bg: '#FF4F8B', layers: [
      CONFETTI(W, H, k, ['#FFE45C', '#FFFFFF', '#3A1BD8', '#FF9F1C'], 40, 5),
      head,
      PH('photo', 1, W * 0.3, 560 * k, W * 0.4, 560 * k, { radius: 280 * k, border: { width: 12 * k, color: '#FFFFFF' } }),
      part('burst', { id: 'age', x: W - 330 * k, y: 760 * k, w: 270 * k, art: 'starburst-bold', text: 'SHE’S\n30!', bg: '#3A1BD8', ink: '#FFE45C', s: 60, f: 'Anton', wt: 400, rot: 12 }),
      CAPS('kicker', 'You’re invited to Mia’s', 60 * k, 60 * k, W - 120 * k, 30 * k, '#FFFFFF', { al: 'center' }),
      T('when', 'SAT 12 JULY · 8 PM TILL LATE', 40 * k, H - 200 * k, W - 80 * k, { s: 52 * k, f: 'Anton', c: '#FFFFFF', al: 'center', ls: 0.03 }),
      T('where', 'The Neon Room, 21 Arcade Lane · dress to dance', 40 * k, H - 126 * k, W - 80 * k, { s: 32 * k, f: 'Inter', wt: 600, c: '#FFFFFF', al: 'center' })] }; } });

/* POOL PARTY — puffy wavy type on a turquoise band, a sun sticker, the photo full bleed */
addP({ id: 'pp-pool-party', ph: [2], name: 'Pool party wave', size: 'story', style: 'playful', cats: INV.concat(['travel']), tags: ['pool', 'summer', 'party', 'wave', 'puffy', 'invitation', 'sunglasses'], brand: '',
  build: (W, H) => { const k = W / 1080; return { bg: '#2BC4E8', layers: [
      PH('photo', 2, 0, 0, W, H * 0.6),
      R('band', 0, H * 0.56, W, H * 0.44, '#FFF3D6', { name: 'Panel' }),
      E('dot', W - 300 * k, H * 0.56 - 170 * k, 260 * k, 260 * k, '#FF6B3D', { name: 'Sun' }),
      STK('sun', 'sun', W - 290 * k, H * 0.56 - 160 * k, 240 * k, ['#FFD23F'], { rot: 8 }),
      Object.assign(BIG('headline', 'POOL', 60 * k, H * 0.585, W - 120 * k, { f: 'Titan One', c: '#2BC4E8', h: 260 * k, max: 240 * k, stroke: { width: 8 * k, color: '#0B3954' }, shadow: { color: '#0B3954', blur: 0, x: 0, y: 14 * k } }), { tfx: { warp: { kind: 'wave', amount: 0.35, waves: 1.5 } } }),
      Object.assign(BIG('headline2', 'PARTY', 60 * k, H * 0.585 + 250 * k, W - 120 * k, { f: 'Titan One', c: '#FF6B3D', h: 260 * k, max: 240 * k, stroke: { width: 8 * k, color: '#0B3954' }, shadow: { color: '#0B3954', blur: 0, x: 0, y: 14 * k } }), { tfx: { warp: { kind: 'wave', amount: 0.35, waves: 1.5, phase: 0.5 } } }),
      PILL('when', 'Saturday 9 August · 2 PM', 0, H - 250 * k, W, 34 * k, '#0B3954', '#FFF3D6', { al: 'center' }),
      T('where', 'Casa Azul, 4 Lido Road · bring a towel and your best floatie', 80 * k, H - 160 * k, W - 160 * k, { s: 34 * k, f: 'Inter', wt: 600, c: '#0B3954', al: 'center', lh: 1.3, h: 100 * k }),
      CAPS('kicker', 'Summer’s calling', 0, 90 * k, W, 30 * k, '#FFFFFF', { al: 'center', shadow: { color: 'rgba(0,0,0,.35)', blur: 16, x: 0, y: 2 } })] }; } });

/* SAVE THE DATE — editorial: big italic serif date with outline echoes, couple full bleed under a soft shade */
addP({ id: 'pp-save-the-date', ph: [3], name: 'Save the date, editorial', size: 'invite', style: 'editorial', cats: ['wedding', 'invitations'], tags: ['wedding', 'save the date', 'couple', 'editorial', 'echo', 'invitation'], brand: '',
  build: (W, H) => { const k = W / 1080; const date = BIG('date', '06.14.27', 60 * k, H - 640 * k, W - 120 * k, { f: 'Bodoni Moda', wt: 900, c: '#FFFFFF', h: 300 * k });
    return { bg: '#2E2A24', layers: [BLEED(3, W, H), SCRIM('shade', 0, H * 0.4, W, H * 0.6, '#1A140E', 'down', 0, 0.85), SCRIM('top', 0, 0, W, H * 0.22, '#1A140E', 'up', 0, 0.5),
      T('kicker', 'Save the date', 0, 90 * k, W, { s: 96 * k, f: 'Instrument Serif', it: true, c: '#FFFFFF', al: 'center' }),
      date,
      LINE('rule', W / 2 - 60 * k, H - 300 * k, 120 * k, '#E9D9B8', 3 * k),
      T('names', 'AISHA & DANIEL', 0, H - 270 * k, W, { s: 44 * k, f: 'Inter', wt: 700, c: '#E9D9B8', al: 'center', ls: 0.3 }),
      T('where', 'Lisbon, Portugal · invitation to follow', 0, H - 190 * k, W, { s: 32 * k, f: 'Instrument Serif', it: true, c: '#FFFFFF', al: 'center' })] }; } });

/* OH BABY — sage arch photo, a puffy pastel headline with a marker swipe, ring text badge */
addP({ id: 'pp-baby-shower', ph: [4], name: 'Oh baby shower', size: 'invite', style: 'organic', cats: INV, tags: ['baby shower', 'baby', 'pastel', 'arch', 'mother', 'invitation', 'pregnancy'], brand: '',
  build: (W, H) => { const k = W / 1080; const aw = W * 0.7, ah = H * 0.52;
    return { bg: '#F6EFE6', layers: [
      RR('arch-bg', (W - aw) / 2 - 24 * k, 150 * k - 24 * k, aw + 48 * k, ah + 48 * k, aw / 2 + 24 * k, '#C9D8C5', { name: 'Arch' }),
      PH('photo', 4, (W - aw) / 2, 150 * k, aw, ah, { radius: aw / 2 }),
      part('badge', { id: 'ring', x: W - 330 * k, y: 120 * k + ah - 120 * k, w: 260 * k, art: 'wavy-badge', bg: '#F4B6C2', ink: '#5B3A44', ring: 'A LITTLE ONE IS ON THE WAY • ', rs: 22, center: '♥', cs: 70, rot: -8 }),
      Object.assign(BIG('headline', 'Oh baby!', 80 * k, 150 * k + ah + 40 * k, W - 160 * k, { f: 'Shrikhand', c: '#5B3A44', h: 230 * k }), { background: { color: '#F4B6C2', radius: 0, padding: 20, padY: 0, shape: 'marker', tilt: -2 } }),
      T('sub', 'a baby shower for Grace', 0, 150 * k + ah + 290 * k, W, { s: 58 * k, f: 'Instrument Serif', it: true, c: '#5B3A44', al: 'center' }),
      CAPS('when', 'Sunday 18 May · 1 PM · The Garden House', 0, H - 220 * k, W, 30 * k, '#5B3A44', { al: 'center', ls: 0.12 }),
      T('rsvp', 'RSVP to Laura by 5 May', 0, H - 160 * k, W, { s: 30 * k, f: 'Inter', wt: 500, c: '#5B3A44', al: 'center', op: 0.8 })] }; } });

/* CLASS OF 2027 — navy and gold, varsity curve, the graduate in a circle that sits over the big year */
addP({ id: 'pp-grad-party', ph: [5], name: 'Graduation party varsity', size: 'ig-portrait', style: 'bold', cats: INV.concat(['education']), tags: ['graduation', 'graduate', 'school', 'varsity', 'class of', 'invitation', 'student'], brand: '',
  build: (W, H) => { const k = W / 1080; const year = BIG('year', '2027', 30 * k, 520 * k, W - 60 * k, { f: 'Anton', c: '#F2B705', h: 520 * k, stroke: { width: 6 * k, color: '#0B1F4B' }, tfx: { echo: { count: 3, dx: 0.02, dy: 0.02, color: '#F2B705', outline: true, fade: true } } });
    return { bg: '#0B1F4B', layers: [
      T('arc', 'CLASS OF', 140 * k, 90 * k, W - 280 * k, { s: 110 * k, f: 'Alfa Slab One', c: '#F2B705', al: 'center', curve: 30, stroke: { width: 4 * k, color: '#FFFFFF' } }),
      year,
      PH('photo', 5, W / 2 - 230 * k, 250 * k, 460 * k, 460 * k, { mask: 'ellipse', border: { width: 14 * k, color: '#F2B705' } }),
      PILL('name', 'Congrats, Alex!', 0, H - 330 * k, W, 40 * k, '#F2B705', '#0B1F4B', { al: 'center' }),
      T('when', 'GRAD PARTY · FRIDAY 20 JUNE · 6 PM', 40 * k, H - 220 * k, W - 80 * k, { s: 44 * k, f: 'Anton', c: '#FFFFFF', al: 'center', ls: 0.04 }),
      T('where', '12 Maple Court · food, music and a few tears', 40 * k, H - 150 * k, W - 80 * k, { s: 30 * k, f: 'Inter', wt: 500, c: '#C8D3F0', al: 'center' }),
      STK('s1', 'sparkle', 90 * k, 380 * k, 90 * k, ['#F2B705']), STK('s2', 'sparkle', W - 170 * k, 300 * k, 70 * k, ['#FFFFFF'])] }; } });

/* HALLOWEEN — rough orange stack with a ghost echo over a moody portrait */
addP({ id: 'pp-halloween-bash', ph: [6], name: 'Halloween bash', size: 'ig-portrait', style: 'bold', cats: INV.concat(['holiday']), tags: ['halloween', 'costume', 'spooky', 'night', 'rough', 'invitation', 'october'], brand: '',
  build: (W, H) => { const k = W / 1080; const head = STACK('headline', 'SPOOKY\nSEASON', 50 * k, 0, W - 100 * k, { f: 'Anton', c: '#FF7A00', tfx: { rough: { amount: 0.55, size: 1.2, seed: 13 }, echo: { count: 2, dx: 0.015, dy: 0.02, color: '#7A2E00', fade: true } } });
    head.y = H - head.h - 250 * k;
    return { bg: '#120C10', layers: [BLEED(6, W, H, { adjust: { saturation: -20, contrast: 10 } }), SCRIM('shade', 0, H * 0.3, W, H * 0.7, '#120C10', 'down', 0, 0.92),
      CAPS('kicker', 'Costumes mandatory', 60 * k, 70 * k, 600 * k, 26 * k, '#FFFFFF'),
      PILL('kicker2', '31 · 10 · 27', W - 460 * k, 60 * k, 400 * k, 26 * k, '#FF7A00', '#120C10', { al: 'right', ls: 0.16 }),
      head,
      T('when', 'HALLOWEEN NIGHT · 9 PM · 66 RAVEN STREET', 50 * k, H - 210 * k, W - 100 * k, { s: 40 * k, f: 'Anton', c: '#FFFFFF', al: 'center', ls: 0.04 }),
      T('note', 'best costume wins a very cursed trophy', 50 * k, H - 140 * k, W - 100 * k, { s: 32 * k, f: 'Instrument Serif', it: true, c: '#FFB066', al: 'center' })] }; } });

/* NEW YEAR — black and gold, a giant foil year with a glow, the toast in a tall frame */
addP({ id: 'pp-new-year', ph: [7], name: 'New Year toast story', size: 'story', style: 'luxury', cats: INV.concat(['holiday']), tags: ['new year', 'toast', 'party', 'gold', 'celebration', 'invitation', 'champagne'], brand: '',
  build: (W, H) => { const k = W / 1080; const gold = lin(['#FFF1C1', '#E7B04A', '#A8741D'], 90);
    const yr = BIG('year', '2027', 40 * k, 120 * k, W - 80 * k, { f: 'Bodoni Moda', wt: 900, c: '#E7B04A', fill: gold, h: 470 * k, shadow: { color: 'rgba(231,176,74,.45)', blur: 60, x: 0, y: 0 } });
    return { bg: '#0B0B0D', layers: [
      R('glow', 0, 0, W, H, rad(['rgba(231,176,74,0.28)', 'rgba(231,176,74,0)']), { name: 'Light' }),
      yr,
      PH('photo', 7, 140 * k, 470 * k, W - 280 * k, 1000 * k, { radius: 30 * k, border: { width: 4 * k, color: '#E7B04A' } }),
      T('head', 'Cheers to new beginnings', 60 * k, H - 400 * k, W - 120 * k, { s: 84 * k, f: 'Instrument Serif', it: true, c: '#F6E7C3', al: 'center' }),
      T('when', 'NEW YEAR’S EVE · 9 PM · BLACK TIE, GOLD SPARKLE', 60 * k, H - 270 * k, W - 120 * k, { s: 32 * k, f: 'Inter', wt: 700, c: '#E7B04A', al: 'center', ls: 0.12 }),
      T('where', 'The Glass House, Pier 4', 60 * k, H - 200 * k, W - 120 * k, { s: 34 * k, f: 'Inter', wt: 500, c: '#FFFFFF', al: 'center' }),
      STK('s1', 'sparkles-3', 80 * k, 420 * k, 150 * k, ['#E7B04A']), STK('s2', 'sparkle', W - 200 * k, 1380 * k, 110 * k, ['#FFF1C1'])] }; } });

/* DINNER AT OURS — warm terracotta, landscape photo up top, a chunky serif with a marker swipe */
addP({ id: 'pp-dinner-party', ph: [8], name: 'Dinner at ours', size: 'ig-portrait', style: 'serif', cats: INV.concat(['food']), tags: ['dinner', 'dinner party', 'friends', 'toast', 'table', 'supper', 'invitation'], brand: '',
  build: (W, H) => { const k = W / 1080; return { bg: '#C8553D', layers: [
      PH('photo', 8, 50 * k, 50 * k, W - 100 * k, 640 * k, { radius: 36 * k }),
      part('badge', { id: 'seal', x: W - 290 * k, y: 560 * k, w: 240 * k, art: 'scallop-stamp', bg: '#F6E7C9', ink: '#C8553D', ring: 'GOOD FOOD • GOOD FRIENDS • ', rs: 21, center: '8 PM', cs: 50, cf: 'Anton', cw: 400, rot: 10 }),
      Object.assign(T('headline', 'Dinner\nat ours', 70 * k, 720 * k, W - 140 * k, { s: 190 * k, f: 'Fraunces', wt: 900, c: '#F6E7C9', lh: 0.92 }), {}),
      Object.assign(CAPS('menu', 'Long table · natural wine · too much pasta', 70 * k, 1110 * k, W - 140 * k, 28 * k, '#3B1C14', { ls: 0.08 }), { background: { color: '#F6E7C9', radius: 0, padding: 14, padY: 6, shape: 'marker', tilt: -1.5 } }),
      T('when', 'Friday 3 October · 14 Elm Row, flat 2', 70 * k, H - 140 * k, W - 140 * k, { s: 38 * k, f: 'Inter', wt: 600, c: '#F6E7C9' })] }; } });

/* LET'S PARTY — kids: bubble ring around the photo, puffy headline, confetti */
addP({ id: 'pp-kids-party', ph: [9], name: 'Kids party bubble ring', size: 'ig-portrait', style: 'playful', cats: INV.concat(['personal']), tags: ['kids', 'birthday', 'balloons', 'party', 'ring', 'puffy', 'invitation', 'child'], brand: '',
  build: (W, H) => { const k = W / 1080; const d = 660 * k, cx = W / 2, cy = 520 * k;
    return { bg: '#FFF4D9', layers: [
      CONFETTI(W, H, k, ['#FF5DA2', '#2EC4B6', '#FFB703', '#7B61FF'], 30, 11, 140 * k),
      E('ring-bg', cx - d / 2 - 70 * k, cy - d / 2 - 70 * k, d + 140 * k, d + 140 * k, '#7B61FF', { name: 'Ring' }),
      PH('photo', 9, cx - d / 2, cy - d / 2, d, d, { mask: 'ellipse' }),
      Object.assign(T('ring', 'YOU’RE INVITED • YOU’RE INVITED • YOU’RE INVITED • ', cx - d / 2 - 62 * k, cy - d / 2 - 62 * k, d + 124 * k, { s: 46 * k, f: 'Lilita One', c: '#FFFFFF', al: 'center', h: d + 124 * k }), { tfx: { ring: true }, fit: undefined, name: 'Ring text' }),
      Object.assign(BIG('headline', 'Lily turns 5!', 50 * k, 900 * k, W - 100 * k, { f: 'Titan One', c: '#FF5DA2', h: 190 * k, stroke: { width: 6 * k, color: '#2A1840' }, shadow: { color: '#2A1840', blur: 0, x: 0, y: 10 * k } }), { tfx: { warp: { kind: 'arch', amount: 0.25 } } }),
      T('when', 'SATURDAY 14 JUNE · 11 AM – 2 PM', 50 * k, 1110 * k, W - 100 * k, { s: 40 * k, f: 'Lilita One', c: '#2A1840', al: 'center', ls: 0.04 }),
      T('where', 'Bounce & Co, 8 Willow Park · cake, games and a magic show', 80 * k, 1170 * k, W - 160 * k, { s: 30 * k, f: 'Inter', wt: 600, c: '#2A1840', al: 'center', lh: 1.3, h: 90 * k })] }; } });

/* WE SAID YES — engagement: script over a full-bleed couple, hearts, a pill date */
addP({ id: 'pp-engagement', ph: [10], name: 'We said yes engagement', size: 'invite', style: 'luxury', cats: ['wedding', 'invitations', 'party'], tags: ['engagement', 'couple', 'love', 'script', 'hearts', 'invitation', 'romance'], brand: '',
  build: (W, H) => { const k = W / 1080; return { bg: '#2B1A1F', layers: [BLEED(10, W, H), SCRIM('shade', 0, H * 0.45, W, H * 0.55, '#2B1A1F', 'down', 0, 0.9),
      CAPS('kicker', 'Engagement party', 0, 90 * k, W, 30 * k, '#FFFFFF', { al: 'center', ls: 0.3, shadow: { color: 'rgba(0,0,0,.35)', blur: 18, x: 0, y: 2 } }),
      Object.assign(T('headline', 'We said yes!', 40 * k, H - 700 * k, W - 80 * k, { s: 150 * k, f: 'Pacifico', c: '#FFD6E0', al: 'center', lh: 1.3, shadow: { color: 'rgba(255,90,140,.55)', blur: 40, x: 0, y: 0 } }), { rotation: -6 }),
      STK('h1', 'heart', 120 * k, H - 800 * k, 100 * k, ['#FF5A8C'], { rot: -14 }), STK('h2', 'heart', W - 200 * k, H - 470 * k, 70 * k, ['#FFD6E0'], { rot: 12 }),
      T('names', 'Priya & Sam', 0, H - 400 * k, W, { s: 70 * k, f: 'Instrument Serif', it: true, c: '#FFFFFF', al: 'center' }),
      PILL('when', 'Saturday 21 March · 7 PM', 0, H - 270 * k, W, 32 * k, '#FFD6E0', '#2B1A1F', { al: 'center' }),
      T('where', 'Rosa’s Rooftop, 90 Harbour Street', 0, H - 170 * k, W, { s: 32 * k, f: 'Inter', wt: 500, c: '#FFFFFF', al: 'center' })] }; } });

/* ================= Posters and ads ================= */

/* NO EXCUSES — gym: lime skewed stack behind the cut-out athlete (people-photo 27, a transparent cut-out of 11), burst offer */
addP({ id: 'pp-gym-promo', ph: [27], name: 'No excuses gym promo', size: 'ig-portrait', style: 'bold', cats: ['fitness', 'sale'], tags: ['gym', 'fitness', 'workout', 'training', 'membership', 'lime', 'text behind subject'], brand: 'Ironclad Gym',
  build: (W, H) => { const k = W / 1080; const head = Object.assign(T('headline', 'NO\nEXCUSES.', 40 * k, 140 * k, W - 80 * k, { s: 250 * k, f: 'Anton', c: '#C6FF00', lh: 0.9, h: 470 * k }), { tfx: { skew: -8 } });
    return { bg: '#111111', layers: [head,
      PH('photo', 27, W * 0.3, H - 1006 * k, 756 * k, 1006 * k, { fit: 'contain' }),
      part('burst', { id: 'offer', x: 50 * k, y: 760 * k, w: 330 * k, art: 'starburst-bold', text: 'FIRST\nMONTH\nFREE', bg: '#C6FF00', ink: '#111111', s: 46, f: 'Anton', wt: 400, rot: -10 }),
      CAPS('brand', 'Ironclad Gym', 40 * k, 70 * k, 500 * k, 30 * k, '#FFFFFF', { f: 'Space Mono', wt: 700, ls: 0.1 }),
      CAPS('open', 'Open 24/7', W - 440 * k, 70 * k, 400 * k, 30 * k, '#C6FF00', { f: 'Space Mono', wt: 700, ls: 0.1, al: 'right' }),
      T('cta', 'JOIN BY 30 JUNE · IRONCLAD.GYM', 40 * k, H - 74 * k, W * 0.3 - 60 * k, { s: 22 * k, f: 'Space Mono', wt: 700, c: '#FFFFFF', lh: 1.3, h: 60 * k }),
      T('note', 'strength · HIIT · boxing · coaching', 50 * k, 1120 * k, W * 0.27, { s: 26 * k, f: 'Space Mono', wt: 400, c: '#C6FF00', lh: 1.4, h: 130 * k })] }; } });

/* NOW OPEN — cafe/bakery: arched cream headline, a stamp, the owner as hero */
addP({ id: 'pp-cafe-opening', ph: [12], name: 'Cafe now open', size: 'ig-portrait', style: 'retro', cats: ['food', 'launch'], tags: ['cafe', 'bakery', 'coffee', 'opening', 'pie', 'grand opening', 'stamp'], brand: 'Crumb & Co.',
  build: (W, H) => { const k = W / 1080; return { bg: '#2F4A3A', layers: [BLEED(12, W, H), SCRIM('shade', 0, 0, W, H * 0.45, '#1E2F25', 'up', 0, 0.85), SCRIM('low', 0, H * 0.7, W, H * 0.3, '#1E2F25', 'down', 0, 0.8),
      Object.assign(BIG('headline', 'NOW OPEN', 50 * k, 140 * k, W - 100 * k, { f: 'Shrikhand', c: '#FFE9C7', h: 280 * k, shadow: { color: '#C8553D', blur: 0, x: 8 * k, y: 8 * k } }), { tfx: { warp: { kind: 'arch', amount: 0.4 } } }),
      CAPS('brand', 'Crumb & Co. bakery + coffee', 0, 60 * k, W, 28 * k, '#FFE9C7', { al: 'center', ls: 0.24 }),
      part('badge', { id: 'stamp', x: W - 330 * k, y: H - 560 * k, w: 270 * k, art: 'scallop-stamp', bg: '#C8553D', ink: '#FFE9C7', ring: 'BAKED FRESH EVERY MORNING • ', rs: 21, center: 'FREE\nCOFFEE', cs: 40, cf: 'Anton', cw: 400, rot: -10 }),
      T('when', 'Grand opening Saturday 6 Sept · 8 AM', 60 * k, H - 200 * k, W - 120 * k, { s: 46 * k, f: 'Fraunces', wt: 900, c: '#FFE9C7' }),
      T('where', 'first 50 guests get a free coffee · 7 Mill Street', 60 * k, H - 130 * k, W - 120 * k, { s: 30 * k, f: 'Inter', wt: 500, c: '#FFE9C7', op: 0.9 })] }; } });

/* SALE — huge red echo word behind the shopper's window, a yellow burst */
addP({ id: 'pp-sale-poster', ph: [13], name: 'Big sale shopper', size: 'ig-portrait', style: 'retail', cats: ['sale', 'fashion'], tags: ['sale', 'shopping', 'bags', 'discount', 'echo', 'red', 'text behind subject'], brand: 'Parade',
  build: (W, H) => { const k = W / 1080; const word = BIG('headline', 'SALE', 30 * k, 380 * k, W - 60 * k, { f: 'Anton', c: '#E8202A', h: 640 * k, tfx: { echo: { count: 2, dx: 0, dy: -0.1, outline: true, fade: true, color: '#E8202A' } } });
    return { bg: '#F4EDE4', layers: [word,
      PH('photo', 13, W / 2 - 190 * k, 640 * k, 380 * k, 560 * k, { radius: 190 * k, border: { width: 10 * k, color: '#F4EDE4' } }),
      part('burst', { id: 'off', x: W - 360 * k, y: 330 * k, w: 300 * k, art: 'starburst-bold', text: 'UP TO\n50%\nOFF', bg: '#FFD23F', ink: '#111111', s: 50, f: 'Anton', wt: 400, rot: 12 }),
      CAPS('brand', 'Parade · end of season', 60 * k, 70 * k, W - 120 * k, 28 * k, '#111111'),
      CAPS('when', 'This weekend only', 60 * k, 116 * k, W - 120 * k, 28 * k, '#E8202A'),
      BTN('cta', 'SHOP THE SALE', W / 2 - 230 * k, H - 170 * k, 460 * k, 96 * k, { bg: '#111111', c: '#FFFFFF', f: 'Anton', wt: 400, s: 40 * k, ls: 0.06 })] }; } });

/* TALK LOUD — podcast cover: purple, marker swipes, the hosts in a rounded window */
addP({ id: 'pp-podcast-cover', ph: [14], name: 'Talk loud podcast cover', size: 'ig-post', style: 'bold', cats: ['personal', 'education'], tags: ['podcast', 'microphone', 'cover', 'creator', 'episode', 'hosts', 'marker'], brand: 'Talk Loud',
  build: (W, H) => { const k = W / 1080; return { bg: '#5B2BE0', layers: [
      PH('photo', 14, 40 * k, 40 * k, W - 80 * k, 600 * k, { radius: 40 * k }),
      Object.assign(T('headline', 'TALK\nLOUD', 70 * k, 690 * k, 560 * k, { s: 170 * k, f: 'Anton', c: '#111111', lh: 0.95 }), { background: { color: '#FFE14D', radius: 0, padding: 18, padY: 0, shape: 'line', tilt: -2 } }),
      E('mic-dot', W - 380 * k, 690 * k, 300 * k, 300 * k, '#FF5DA2', { name: 'Dot' }),
      T('ep', 'NEW\nEPISODES\nEVERY TUE', W - 380 * k, 755 * k, 300 * k, { s: 46 * k, f: 'Anton', c: '#FFFFFF', al: 'center', lh: 1.0, h: 170 * k }),
      CAPS('hosts', 'with Jade & Marcus', W - 400 * k, H - 70 * k, 300 * k, 22 * k, '#FFFFFF', { ls: 0.1, al: 'center' })] }; } });

/* SUNDOWN FEST — event flyer: gradient stack over the crowd, lineup, ticket stub */
addP({ id: 'pp-event-flyer', ph: [15], name: 'Sundown fest flyer', size: 'story', style: 'bold', cats: ['event', 'party'], tags: ['festival', 'concert', 'crowd', 'music', 'lineup', 'flyer', 'gradient', 'confetti'], brand: 'Sundown Fest',
  build: (W, H) => { const k = W / 1080; const head = STACK('headline', 'SUNDOWN\nFEST 27', 50 * k, 0, W - 100 * k, { f: 'Anton', c: '#FF7A3D', fill: lin(['#FFD23F', '#FF7A3D', '#E8365D'], 90) });
    head.y = 240 * k;
    return { bg: '#160A2E', layers: [BLEED(15, W, H), SCRIM('shade', 0, 0, W, H, '#160A2E', 'down', 0.25, 0.95),
      CAPS('kicker', 'Two days · three stages · one sunset', 0, 150 * k, W, 30 * k, '#FFFFFF', { al: 'center' }),
      head,
      T('lineup', 'NOVA KAYE · THE PALMS\nDJ ORCHID · LOW TIDE\nMARLO & THE MOONS', 60 * k, H - 720 * k, W - 120 * k, { s: 62 * k, f: 'Anton', c: '#FFFFFF', al: 'center', lh: 1.15, ls: 0.02 }),
      PILL('when', '18 – 19 July · Harbour Fields', 0, H - 360 * k, W, 36 * k, '#FFD23F', '#160A2E', { al: 'center' }),
      T('tix', 'tickets from £45 · sundownfest.live', 0, H - 250 * k, W, { s: 34 * k, f: 'Inter', wt: 600, c: '#FFFFFF', al: 'center' }),
      STK('s1', 'sparkles-3', W - 200 * k, 40 * k, 120 * k, ['#FFD23F'])] }; } });

/* JUST LISTED — real-estate agent: clean navy split, the agent full height, a white details card */
addP({ id: 'pp-realtor', ph: [16], name: 'Agent just listed', size: 'ig-post', style: 'corporate', cats: ['real-estate', 'personal'], tags: ['real estate', 'agent', 'realtor', 'portrait', 'listing', 'business', 'property'], brand: 'Keystone Homes',
  build: (W, H) => { const k = W / 1080; return { bg: '#0F2A44', layers: [
      PH('photo', 16, W * 0.52, 0, W * 0.48, H),
      R('accent', W * 0.52 - 14 * k, 0, 14 * k, H, '#F2B705', { name: 'Accent' }),
      CAPS('brand', 'Keystone Homes', 60 * k, 70 * k, 460 * k, 26 * k, '#F2B705', { ls: 0.2 }),
      STACK('headline', 'JUST\nLISTED', 56 * k, 140 * k, 440 * k, { f: 'Anton', c: '#FFFFFF', al: 'left' }),
      T('home', '4 bed family home\nwith a garden', 60 * k, 640 * k, 460 * k, { s: 44 * k, f: 'Fraunces', wt: 600, c: '#FFFFFF', lh: 1.15 }),
      PILL('price', 'Offers over $585,000', 60 * k, 790 * k, 460 * k, 30 * k, '#F2B705', '#0F2A44'),
      T('agent', 'Helen Ward · your local agent', 60 * k, H - 150 * k, 460 * k, { s: 28 * k, f: 'Inter', wt: 700, c: '#FFFFFF' }),
      T('phone', '555 0142 · keystonehomes.com', 60 * k, H - 100 * k, 460 * k, { s: 26 * k, f: 'Inter', wt: 500, c: '#BFD0E2' })] }; } });

/* WE'RE HIRING — yellow block type, team photo, role chips */
addP({ id: 'pp-hiring', ph: [17], name: 'We are hiring team', size: 'ig-portrait', style: 'bold', cats: ['hiring', 'corporate'], tags: ['hiring', 'jobs', 'team', 'office', 'careers', 'recruiting', 'block'], brand: 'Brightside',
  build: (W, H) => { const k = W / 1080; return { bg: '#F5F2EA', layers: [
      PH('photo', 17, 0, 0, W, 640 * k),
      Object.assign(T('headline', 'WE’RE\nHIRING', 60 * k, 560 * k, W - 120 * k, { s: 220 * k, f: 'Archivo Black', c: '#111111', lh: 0.92 }), { background: { color: '#FFD23F', radius: 0, padding: 24, padY: 6, shape: 'line' } }),
      PILL('r1', 'Product designer', 60 * k, 1030 * k, 400 * k, 28 * k, '#111111', '#FFFFFF'),
      PILL('r2', 'Frontend engineer', 470 * k, 1030 * k, 420 * k, 28 * k, '#111111', '#FFFFFF'),
      PILL('r3', 'Customer lead', 60 * k, 1110 * k, 400 * k, 28 * k, '#111111', '#FFFFFF'),
      STK('arrow', 'arrow-scribble', W - 260 * k, 930 * k, 180 * k, ['#111111'], { rot: 20 }),
      T('cta', 'Remote-friendly · apply at brightside.work/jobs', 60 * k, H - 110 * k, W - 120 * k, { s: 32 * k, f: 'Inter', wt: 700, c: '#111111' }),
      PILL('brand', 'Brightside', 60 * k, 56 * k, 400 * k, 26 * k, '#111111', '#FFFFFF', { ls: 0.16 })] }; } });

/* NEW DROP — fashion: marquee bands, chrome-ish outlined headline over the model */
addP({ id: 'pp-fashion-drop', ph: [18], name: 'New drop fashion story', size: 'story', style: 'brutalist', cats: ['fashion', 'launch'], tags: ['fashion', 'drop', 'streetwear', 'model', 'marquee', 'bands', 'style'], brand: 'Common Thread',
  build: (W, H) => { const k = W / 1080; const head = STACK('headline', 'NEW\nDROP', 60 * k, 0, W - 120 * k, { f: 'Anton', c: '#FFFFFF', tfx: { echo: { count: 3, dx: 0.02, dy: 0.02, color: '#FF3B6B', outline: true, fade: true } } });
    head.y = H - head.h - 260 * k;
    const band = (id, text, y, bg, ink, rot) => { const s = 54 * k; return [R(id + '-strip', -40 * k, y, W + 80 * k, 110 * k, bg, { name: 'Band', rot }),
      { id: id + '-text', name: 'Band words', type: 'text', text, x: -40 * k, y: r(y + 22 * k), w: W + 80 * k, h: r(s * 1.2), font: 'Anton', weight: 400, size: r(s), color: ink, align: 'left', lineHeight: 1.2, rotation: rot, tfx: { repeat: { sep: '  ✦  ', rows: 1, gap: 0, offset: 0 } } }]; };
    return { bg: '#3A2E28', layers: [BLEED(18, W, H), SCRIM('shade', 0, H * 0.5, W, H * 0.5, '#100A08', 'down', 0, 0.75),
      band('top', 'COMMON THREAD SS27', 150 * k, '#FF3B6B', '#FFFFFF', -4), head,
      band('bottom', 'IN STORES FRIDAY', H - 190 * k, '#FFFFFF', '#111111', 3)] }; } });

/* LIVE TONIGHT — music night: neon script over the singer on stage */
addP({ id: 'pp-music-night', ph: [19], name: 'Live tonight music night', size: 'ig-portrait', style: 'retro', cats: ['event', 'party'], tags: ['music', 'singer', 'live', 'gig', 'neon', 'night', 'stage', 'concert'], brand: 'The Blue Lamp',
  build: (W, H) => { const k = W / 1080; return { bg: '#120A1A', layers: [BLEED(19, W, H), SCRIM('shade', 0, H * 0.45, W, H * 0.55, '#120A1A', 'down', 0, 0.92), SCRIM('top', 0, 0, W, 300 * k, '#120A1A', 'up', 0, 0.7),
      CAPS('brand', 'The Blue Lamp presents', 0, 70 * k, W, 28 * k, '#43E8FF', { al: 'center', ls: 0.3, shadow: { color: '#43E8FF', blur: 20, x: 0, y: 0 } }),
      Object.assign(T('headline', 'Live tonight', 40 * k, H - 600 * k, W - 80 * k, { s: 170 * k, f: 'Pacifico', c: '#FFF2FB', al: 'center', lh: 1.3, stroke: { width: 4 * k, color: '#FF2E9A' }, shadow: { color: '#FF2E9A', blur: 50, x: 0, y: 0 } }), { rotation: -5 }),
      T('act', 'ELI MOORE & BAND', 40 * k, H - 330 * k, W - 80 * k, { s: 74 * k, f: 'Anton', c: '#FFFFFF', al: 'center', ls: 0.06 }),
      T('when', 'DOORS 8 PM · SOUL, JAZZ & CHEAP DRINKS', 40 * k, H - 220 * k, W - 80 * k, { s: 32 * k, f: 'Inter', wt: 700, c: '#43E8FF', al: 'center', ls: 0.1 }),
      T('where', '42 Canal Street · free entry before 9', 40 * k, H - 160 * k, W - 80 * k, { s: 30 * k, f: 'Inter', wt: 500, c: '#FFFFFF', al: 'center', op: 0.85 })] }; } });

/* WANDER — travel: giant white word in the sky, behind the mountain and the traveller's window */
addP({ id: 'pp-travel', ph: [20], name: 'Wander more travel', size: 'ig-portrait', style: 'editorial', cats: ['travel'], tags: ['travel', 'adventure', 'mountain', 'backpack', 'trek', 'trip', 'text behind subject'], brand: 'Far Trails',
  build: (W, H) => { const k = W / 1080; return { bg: '#1F5FA8', layers: [
      BIG('headline', 'WANDER', 30 * k, 80 * k, W - 60 * k, { f: 'Anton', c: '#FFFFFF', h: 340 * k }),
      PH('photo', 20, 120 * k, 300 * k, W - 240 * k, 820 * k, { radius: 420 * k }),
      part('badge', { id: 'days', x: W - 310 * k, y: 900 * k, w: 250 * k, art: 'wavy-badge', bg: '#FFD23F', ink: '#1F5FA8', ring: 'HIMALAYA TREK • 14 DAYS • ', rs: 22, center: '14\nDAYS', cs: 46, cf: 'Anton', cw: 400, rot: 10 }),
      T('sub', 'small-group treks to the roof of the world', 60 * k, H - 210 * k, W - 120 * k, { s: 46 * k, f: 'Instrument Serif', it: true, c: '#FFFFFF', al: 'center' }),
      CAPS('cta', 'Far Trails · book for spring 2027', 0, H - 120 * k, W, 28 * k, '#FFD23F', { al: 'center', ls: 0.2 })] }; } });
