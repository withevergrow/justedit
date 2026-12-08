/* Party invitations: birthdays (adult, milestone, kids), baby shower, engagement, graduation, New Year's Eve, cocktails,
   dinner, house-warming, Diwali, Eid and a holiday party. Square and story where people share them, 5 × 7 for print. */
'use strict';
const { add, R, rad, rgba } = require('./lib');
const I = require('./_invite');
const { S } = require('./lib');
const PC = ['party', 'invitations', 'event'];
const glow = (c) => (W, H) => R('light', 0, 0, W, H, rad([rgba(c, 0.85), rgba(c, 0)]), { name: 'Light' });

/* ---------- Milestones ---------- */
add({ id: 'party-thirty-story', name: 'Thirtieth birthday story', size: 'story', style: 'luxury', cats: PC, tags: ['30th', 'birthday', 'gold'], brand: '',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-gold-streamers'), inset: { t: 0.16, b: 0.16 } }, bg: '#111111', bgLayer: glow('#2A2418'), ink: '#F5EFE3', accent: '#E3C27A', frame: 'single', decor: 'stars', decorColors: ['#E3C27A', '#F5EFE3'], count: 30, seed: 4, capsFont: 'Inter', capsW: 700,
    intro: 'YOU’RE INVITED', introS: 34, title: '30', tf: 'Bodoni Moda', tw: 400, tit: true, ts: 760, tlh: 0.95, foil: 'gold', sub: 'Sam’s birthday soirée', subS: 72, lines: [{ caps: true, t: 'SATURDAY 6 MARCH · 8PM' }, 'The Copper Room, Shoreditch'], lineS: 54, capsS: 40 }) });
add({ id: 'party-forty-post', name: 'Fortieth birthday post', size: 'ig-post', style: 'playful', cats: PC, tags: ['40th', 'birthday', 'pink'], brand: '',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-blush-balloons'), inset: { t: 0.2, b: 0.2, l: 0.18, r: 0.18 } }, bg: '#F6D9DD', ink: '#4A1F2E', accent: '#B83A5E', frame: 'none', decor: 'confetti', decorColors: ['#B83A5E', '#F2C14E', '#4A1F2E', '#FFFFFF'], count: 40, seed: 8, capsFont: 'Inter', capsW: 800,
    intro: 'JOIN US TO CELEBRATE', title: 'Forty &\nFabulous', tf: 'Shrikhand', ts: 190, tlh: 1.0, sub: 'Nadia turns 40', subF: 'Fraunces', lines: [{ caps: true, t: 'FRIDAY 14 MAY · 7PM · ROOFTOP AT NO. 9' }], capsS: 28 }) });
add({ id: 'party-fifty-golden', name: 'Fiftieth golden birthday', size: 'invite', style: 'luxury', cats: PC.concat(['luxury']), tags: ['50th', 'birthday', 'black', 'gold'], brand: '',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-gold-black'), inset: { t: 0.18, b: 0.18 } }, bg: '#0D0D0D', ink: '#F4EEE2', accent: '#D4B26A', frame: 'deco', decor: 'bokeh', decorColors: ['#D4B26A', '#8C6A2E'], count: 12, seed: 21,
    intro: 'PLEASE JOIN US FOR A GOLDEN CELEBRATION', introS: 22, title: '50', tf: 'Bodoni Moda', tw: 400, ts: 520, tlh: 0.95, foil: 'gold', sub: 'in honour of Richard’s fiftieth birthday', lines: [{ caps: true, t: 'SATURDAY 25 SEPTEMBER 2027 · 7PM' }, 'The Belvedere, Bath', { caps: true, t: 'COCKTAIL ATTIRE' }] }) });
add({ id: 'party-birthday-drinks', name: 'Birthday drinks', size: 'ig-post', style: 'minimal', cats: PC, tags: ['birthday', 'drinks', 'adult'], brand: '',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-spritz-terrace'), inset: { t: 0.2, b: 0.2, l: 0.18, r: 0.18 }, over: { ink: '#3A1F10', accent: '#C2410C' } }, bg: '#1E2A3A', ink: '#F4F1EA', accent: '#F2A65A', frame: 'none', ornament: 'lucide:martini', capsFont: 'Inter', capsW: 700, bodyFont: 'Inter',
    intro: 'DRINKS ON THE TERRACE', title: 'Leo’s\nbirthday', tf: 'Playfair Display', tw: 700, tit: true, ts: 200, tlh: 1.0, lines: [{ caps: true, t: 'THURSDAY 3 JULY · FROM 6PM' }, 'Bar Sereno, 14 Wharf Road'], lineS: 40 }) });

/* ---------- Kids ---------- */
add({ id: 'party-kids-balloons', name: 'Kids birthday, balloons', size: 'invite', style: 'playful', cats: PC.concat(['personal']), tags: ['kids', 'birthday', 'balloons'], brand: '',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-balloons-bright'), inset: { t: 0.27, b: 0.15 } }, bg: '#FFF6E5', ink: '#2A1840', accent: '#FF6B6B', frame: 'none', decor: 'balloons', decorColors: ['#FF6B6B', '#4FB3BF', '#FFC94D', '#8E7CF0'], capsFont: 'Inter', capsW: 800, bodyFont: 'Nunito',
    intro: 'HOORAY! YOU’RE INVITED', title: 'Ava is\nturning 6!', tf: 'Fredoka', tw: 700, ts: 210, tlh: 1.0, tshadow: { color: '#FFC94D', blur: 0, x: 8, y: 8 }, sub: 'Cake, games and a bouncy castle', subF: 'Nunito', subW: 700, subIt: false, lines: [{ caps: true, t: 'SATURDAY 12 APRIL · 1–4PM' }, '22 Elm Avenue'] }) });
add({ id: 'party-kids-story', name: 'Kids party story', size: 'story', style: 'playful', cats: PC.concat(['personal']), tags: ['kids', 'birthday', 'confetti'], brand: '',
  build: (W, H) => I.card(W, H, { bg: '#E3F4FF', ink: '#14304A', accent: '#FF8A3D', frame: 'none', decor: 'confetti', decorColors: ['#FF8A3D', '#FFD23F', '#4FB3BF', '#FF6B9A'], count: 60, seed: 13, photo: { ref: 'kids-family#1', shape: 'arch' }, capsFont: 'Inter', capsW: 800,
    intro: 'PARTY TIME', introS: 34, title: 'Theo turns 4!', tf: 'Fredoka', tw: 700, ts: 190, sub: 'Cake, games and a magic show', subF: 'Nunito', subW: 700, subIt: false, subS: 56, lines: [{ caps: true, t: 'SUNDAY 8 JUNE · 11AM' }], capsS: 40 }) });

/* ---------- Life events ---------- */
add({ id: 'party-baby-shower', name: 'Baby shower, sage', size: 'invite', style: 'organic', cats: PC.concat(['personal']), tags: ['baby shower', 'soft'], brand: '',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-baby-sage'), inset: { t: 0.2, b: 0.2 } }, bg: '#EEF2EA', ink: '#3B4A3A', accent: '#8BA58A', frame: 'pill', ornament: 'lucide:baby',
    intro: 'A LITTLE ONE IS ON THE WAY', title: 'Oh baby!', tf: 'Great Vibes', ts: 230, sub: 'a baby shower for Hannah', lines: [{ caps: true, t: 'SUNDAY 7 SEPTEMBER · 2PM' }, 'The Orangery, Kew'], foot: 'GIFTS OPTIONAL · HUGS ESSENTIAL' }) });
add({ id: 'party-engaged', name: 'Engagement party', size: 'ig-post', style: 'luxury', cats: PC.concat(['wedding']), tags: ['engagement', 'photo'], brand: '',
  build: (W, H) => I.card(W, H, { bg: '#111111', ink: '#FFFFFF', accent: '#F1E3C6', frame: 'single', photo: { ref: 'wedding#2', shape: 'full', veil: 'rgba(12,10,8,.5)' },
    intro: 'SHE SAID YES', title: 'We’re\nengaged!', ts: 220, sub: 'Join Maya & Sam to celebrate', lines: [{ caps: true, t: 'SATURDAY 22 MARCH · 7PM' }] }) });
add({ id: 'party-graduation', name: 'Graduation party', size: 'invite', style: 'corporate', cats: PC.concat(['education']), tags: ['graduation', 'navy', 'gold'], brand: '',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-graduation-navy'), inset: { t: 0.2, b: 0.2 } }, bg: '#0F1E3D', ink: '#F4F1EA', accent: '#D9B65C', frame: 'double', ornament: 'lucide:graduation-cap', capsFont: 'Inter', capsW: 700,
    intro: 'CELEBRATE THE CLASS OF 2027', title: 'Maya Chen', tf: 'Playfair Display', tw: 700, ts: 170, sub: 'BSc Architecture, with honours', lines: [{ caps: true, t: 'SATURDAY 28 JUNE · 4PM' }, 'The Chen family home, 9 Park Lane'], foot: 'GARDEN PARTY · BBQ · SPEECHES (SHORT, PROMISE)' }) });
add({ id: 'party-housewarming', name: 'House-warming', size: 'ig-post', style: 'minimal', cats: PC, tags: ['new home', 'keys'], brand: '',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-home-keys'), inset: { t: 0.2, b: 0.2, l: 0.18, r: 0.18 } }, bg: '#E8EFE6', ink: '#24321F', accent: '#C2603C', frame: 'none', ornament: 'lucide:house', capsFont: 'Inter', capsW: 700, bodyFont: 'Inter',
    intro: 'NEW KEYS, NEW HOME', title: 'Come warm\nour house', tf: 'Fraunces', tw: 600, ts: 170, tlh: 1.0, lines: [{ caps: true, t: 'SATURDAY 17 MAY · FROM 3PM' }, '42 Linden Road · bring nothing but yourselves'], lineS: 36 }) });

/* ---------- Evenings ---------- */
add({ id: 'party-nye-story', name: 'New Year’s Eve story', size: 'story', style: 'luxury', cats: PC.concat(['holiday']), tags: ['new year', 'gold', 'midnight'], brand: '',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-nye-sequins'), inset: { t: 0.18, b: 0.18 } }, bg: '#0A0E1F', ink: '#F4EFE4', accent: '#E3C27A', frame: 'none', decor: 'bokeh', decorColors: ['#E3C27A', '#8C9BFF', '#F4EFE4'], count: 18, seed: 31, capsFont: 'Inter', capsW: 700,
    intro: 'NEW YEAR’S EVE', introS: 40, title: '2028', tf: 'Bodoni Moda', tw: 400, ts: 400, foil: 'gold', sub: 'Ring it in with us', subS: 72, lines: [{ caps: true, t: '31 DECEMBER · 9PM UNTIL LATE' }, 'Skyline Bar, 40th floor'], lineS: 54, capsS: 40 }) });
add({ id: 'party-nye-deco', name: 'New Year’s Eve, art deco', size: 'invite', style: 'luxury', cats: PC.concat(['holiday', 'luxury']), tags: ['new year', 'art deco', 'black tie'], brand: '',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-nye-sequins'), inset: { t: 0.2, b: 0.2 }, frame: 'deco' }, bg: '#0E0E0E', ink: '#F4EFE4', accent: '#D4B26A', frame: 'deco', decor: 'stars', decorColors: ['#D4B26A'], count: 22, seed: 17, capsFont: 'Inter', capsW: 600,
    intro: 'YOU ARE CORDIALLY INVITED TO', title: 'A Gatsby\nNew Year', tf: 'Bodoni Moda', tw: 400, tit: true, ts: 170, foil: 'gold', sub: 'champagne, jazz and a midnight toast', lines: [{ caps: true, t: '31 · 12 · 2027 · NINE O’CLOCK' }, 'The Marlowe Hotel ballroom', { caps: true, t: 'BLACK TIE & SEQUINS' }] }) });
add({ id: 'party-cocktails', name: 'Cocktail evening', size: 'ig-portrait', style: 'luxury', cats: PC, tags: ['cocktails', 'evening', 'navy'], brand: '',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-martini-marble'), inset: { t: 0.1, b: 0.3 } }, bg: '#1B1B2F', bgLayer: glow('#2D2D52'), ink: '#F2EEE6', accent: '#E0A96D', frame: 'single', ornament: 'lucide:martini', capsFont: 'Inter', capsW: 600,
    intro: 'AN EVENING OF', title: 'Cocktails\nat Eight', tf: 'Playfair Display', tw: 400, tit: true, ts: 190, sub: 'hosted by Elena & Marcus', lines: [{ caps: true, t: 'FRIDAY 21 NOVEMBER' }, '18 Belgrave Mews'], foot: 'DRESS TO IMPRESS' }) });
add({ id: 'party-dinner', name: 'Dinner party', size: 'invite', style: 'serif', cats: PC.concat(['food']), tags: ['dinner', 'supper', 'terracotta'], brand: '',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-supper-linen'), inset: { t: 0.2, b: 0.2, l: 0.18, r: 0.18 } }, bg: '#F4ECE1', ink: '#3E2A20', accent: '#B5603C', frame: 'single', ornament: 'lucide:utensils-crossed', capsFont: 'Inter', capsW: 700,
    intro: 'PULL UP A CHAIR', title: 'Supper\nat ours', tf: 'Fraunces', tw: 600, tit: true, ts: 200, tlh: 1.0, sub: 'five courses, long candles, good wine', lines: [{ caps: true, t: 'SATURDAY 8 FEBRUARY · 7.30PM' }, '3 Rue des Vignes'], foot: 'PLEASE TELL US ABOUT ANY ALLERGIES' }) });

/* ---------- Festivals ---------- */
add({ id: 'party-diwali', name: 'Diwali celebration', size: 'invite', style: 'luxury', cats: PC.concat(['holiday']), tags: ['diwali', 'diya', 'festival of lights'], brand: '',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-diwali-indigo'), inset: { t: 0.12, b: 0.26 } }, bg: '#1B1446', bgLayer: glow('#3A2A78'), ink: '#FFF4E0', accent: '#F4B740', frame: 'deco', ornament: 'diya', bowl: '#C2603C', flame: '#FFC845', decor: 'stars', decorColors: ['#F4B740', '#FF8FB1'], count: 24, seed: 27,
    intro: 'SHUBH DEEPAVALI', title: 'Diwali', tf: 'Cormorant Garamond', tw: 600, tit: true, ts: 230, foil: 'gold', sub: 'an evening of lights, sweets and family', lines: [{ caps: true, t: 'FRIDAY 29 OCTOBER 2027 · 6PM' }, 'The Kapoor home · 12 Mayfield Road'], foot: 'LAKSHMI PUJA AT 7 · DINNER & SPARKLERS TO FOLLOW' }) });
add({ id: 'party-diwali-story', name: 'Diwali story', size: 'story', style: 'luxury', cats: PC.concat(['holiday']), tags: ['diwali', 'rangoli'], brand: '',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-diwali-indigo'), inset: { t: 0.12, b: 0.26 } }, bg: '#4A0E2B', bgLayer: glow('#7A1E48'), ink: '#FFF4E0', accent: '#F4B740', frame: 'none', ornament: 'rangoli', motifColors: ['#F4B740', '#E8336D', '#14A38B', '#FFF4E0', '#4A0E2B'],
    intro: 'WISHING YOU A HAPPY', introS: 36, title: 'Diwali', tf: 'Cormorant Garamond', tw: 600, tit: true, ts: 300, foil: 'gold', sub: 'may your home be full of light', subS: 60, lines: [{ caps: true, t: 'LOVE, THE MEHTA FAMILY' }], capsS: 40 }) });
add({ id: 'party-eid', name: 'Eid dinner invitation', size: 'invite', style: 'luxury', cats: PC.concat(['holiday']), tags: ['eid', 'crescent', 'dinner'], brand: '',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-eid-teal'), inset: { t: 0.2, b: 0.2 } }, bg: '#0E3B38', bgLayer: glow('#1C5A54'), ink: '#F6EFE1', accent: '#DDB866', frame: 'deco', ornament: 'lucide:moon-star', iconSize: 110, decor: 'stars', decorColors: ['#DDB866', '#F6EFE1'], count: 20, seed: 33,
    intro: 'EID MUBARAK', title: 'Join us for\nEid dinner', tf: 'Playfair Display', tw: 400, tit: true, ts: 160, foil: 'gold', sub: 'to celebrate Eid al-Fitr with family and friends', lines: [{ caps: true, t: 'ON THE EVENING OF EID · 7PM' }, 'The Rahman home · 5 Cedar Close'], foot: 'CHILDREN VERY WELCOME' }) });
add({ id: 'party-holiday-drinks', name: 'Holiday drinks', size: 'ig-post', style: 'serif', cats: PC.concat(['holiday', 'christmas']), tags: ['festive', 'snow', 'drinks'], brand: '',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-xmas-burgundy'), inset: { t: 0.2, b: 0.2, l: 0.18, r: 0.18 } }, bg: '#7A1F2B', ink: '#FBF3E6', accent: '#F0D9A8', frame: 'double', decor: 'snow', count: 60, seed: 41, ornament: 'lucide:snowflake', capsFont: 'Inter', capsW: 700,
    intro: 'YOU’RE INVITED TO', title: 'Festive\nDrinks', tf: 'Playfair Display', tw: 700, tit: true, ts: 190, sub: 'mulled wine, mince pies and good company', lines: [{ caps: true, t: 'FRIDAY 12 DECEMBER · 6PM' }] }) });
