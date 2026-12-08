/* Wedding stationery: invitations (portrait and landscape), save the dates, RSVP and details cards, a menu, a welcome sign
   and thank-you cards. Six showpieces, the rest modern, rustic, boho, minimal, garden and destination. */
'use strict';
const { add, E, R, ICON, shape, rgba } = require('./lib');
const I = require('./_invite');
const { S } = require('./lib');
const { menu } = require('./print');
const WC = ['wedding', 'invitations'];

/* Soft watercolour washes and leaves behind a card. */
const wash = (cols) => (W, H, k) => [
  shape('blob', 'wash-1', -W * 0.18, -H * 0.08, W * 0.7, W * 0.6, cols[0], { op: 0.45, name: 'Wash' }),
  shape('blob-2', 'wash-2', W * 0.52, H * 0.72, W * 0.7, W * 0.6, cols[1], { op: 0.45, name: 'Wash' }),
  shape('blob-3', 'wash-3', W * 0.62, -H * 0.04, W * 0.42, W * 0.36, cols[2] || cols[0], { op: 0.35, name: 'Wash' }),
  ICON('leaf-1', 'lucide:leaf', W * 0.06, H * 0.05, 150 * k, '#6F8C6A', { sw: 1, rot: -30, op: 0.8 }),
  ICON('leaf-2', 'lucide:leaf', W * 0.8, H * 0.83, 170 * k, '#6F8C6A', { sw: 1, rot: 150, op: 0.8 }),
  ICON('sprig', 'lucide:sprout', W * 0.78, H * 0.06, 120 * k, '#8BA58A', { sw: 1, rot: 20, op: 0.8 })
];

/* ---------- Showpieces ---------- */
add({ id: 'wed-letterpress', name: 'Letterpress ivory invitation', size: 'invite', ultra: true, style: 'luxury', cats: WC.concat(['luxury']), tags: ['letterpress', 'classic', 'ivory'], brand: '',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-pressed-flowers'), inset: { t: 0.16, b: 0.16, l: 0.16, r: 0.16 } }, bg: '#F5F1E8', ink: '#2F2B25', accent: '#9C9184', frame: 'single', frameInset: 1.2, ornament: 'diamond', capsFont: 'Cormorant Garamond',
    intro: 'TOGETHER WITH THEIR FAMILIES', title: 'Eleanor\nand\nThomas', tf: 'Cormorant Garamond', tw: 300, tit: true, ts: 190, tlh: 1.0, sub: 'request the honour of your presence at their marriage', subS: 36,
    lines: [{ caps: true, t: 'SATURDAY · THE TWELFTH OF JUNE' }, { caps: true, t: 'TWO THOUSAND TWENTY-SEVEN' }, 'at three o’clock in the afternoon', 'Ashcombe House, Wiltshire'], foot: 'RECEPTION TO FOLLOW' }) });
add({ id: 'wed-gold-foil', name: 'Gold foil script invitation', size: 'invite', ultra: true, style: 'luxury', cats: WC.concat(['luxury']), tags: ['gold foil', 'script', 'formal'], brand: '',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-orchid-champagne'), inset: { t: 0.2, b: 0.2, l: 0.16, r: 0.16 }, over: { foil: 'deep' } }, bg: '#FBF8F2', ink: '#2B2620', accent: '#B4934F', frame: 'deco', ornament: 'diamond',
    intro: 'THE PLEASURE OF YOUR COMPANY IS REQUESTED', title: 'Isabella\n& James', foil: 'gold', ts: 220, sub: 'as they begin their life together', lines: [{ caps: true, t: 'SATURDAY 18 SEPTEMBER 2027 · 4PM' }, 'The Orangery, Kensington Gardens'], foot: 'BLACK TIE · DINNER & DANCING' }) });
add({ id: 'wed-botanical', name: 'Botanical watercolour invitation', size: 'invite', ultra: true, style: 'organic', cats: WC.concat(['luxury']), tags: ['watercolour', 'garden', 'sage'], brand: '',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-sage-ranunculus'), inset: { t: 0.2, b: 0.2, l: 0.16, r: 0.16 } }, bg: '#FAF7F1', bgLayer: wash(['#DCE5D3', '#F1D8CF', '#E8E0C9']), ink: '#33402F', accent: '#7D8F6E', frame: 'none',
    intro: 'PLEASE JOIN US FOR THE WEDDING OF', title: 'Rosa\n& Felix', tf: 'Great Vibes', ts: 230, sub: 'in the walled garden', lines: [{ caps: true, t: 'SATURDAY 5 JUNE 2027' }, 'Hollins Hall, Cumbria · two o’clock'], foot: 'GARDEN PARTY TO FOLLOW' }) });
add({ id: 'wed-black-tie', name: 'Black-tie monochrome invitation', size: 'invite', ultra: true, style: 'luxury', cats: WC.concat(['luxury']), tags: ['black', 'monochrome', 'formal'], brand: '',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-orchid-black'), inset: { t: 0.2, b: 0.2, l: 0.16, r: 0.16 } }, bg: '#0E0E0E', ink: '#F2EFEA', accent: '#BDBAB4', frame: 'double', ornament: 'diamond', capsFont: 'Inter', capsW: 500,
    intro: 'MR AND MRS ADEYEMI REQUEST THE PLEASURE OF YOUR COMPANY', introS: 22, title: 'CLAIRE\n&\nOLIVER', tf: 'Bodoni Moda', tw: 400, ts: 170, tls: 0.18, tlh: 1.05, sub: 'at the marriage of their daughter', lines: [{ caps: true, t: 'SATURDAY 9 OCTOBER 2027 · SIX O’CLOCK', c: '#F2EFEA' }, 'The Grand Hall, Edinburgh'], foot: 'BLACK TIE' }) });
add({ id: 'wed-mediterranean', name: 'Mediterranean invitation', size: 'invite', ultra: true, style: 'luxury', cats: WC.concat(['luxury', 'travel']), tags: ['destination', 'italy', 'azure'], brand: '',
  build: (W, H) => I.card(W, H, { bg: '#F6F1E7', ink: '#1C3F72', accent: '#C9A227', frame: 'none', photo: { ref: 'travel-landscape#5', shape: 'band', h: 0.38 },
    intro: 'SAVE YOUR SUMMER FOR', title: 'Sofia & Marco', tf: 'Italiana', ts: 150, sub: 'three days of sun, lemons and love', lines: [{ caps: true, t: '17 — 19 JUNE 2027' }, 'Villa Limoncello, Positano'], foot: 'WELCOME DINNER · WEDDING · BEACH BRUNCH' }) });
add({ id: 'wed-indian', name: 'Indian wedding invitation', size: 'invite', ultra: true, style: 'luxury', cats: WC.concat(['luxury']), tags: ['indian', 'mehndi', 'sangeet', 'maroon', 'gold'], brand: '', trad: 'hindu-north',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-marigold-toran'), inset: { t: 0.23, b: 0.24, l: 0.16, r: 0.16 }, over: { ink: '#4A1424', accent: '#781530', foil: null, titleC: '#781530', motifColors: ['#E0951C', '#C2185B', '#1F6F5C', '#FBE8CC', '#781530'] } }, bg: '#6B1530', bgLayer: (W2, H2) => R('light', 0, 0, W2, H2, { type: 'radial', colors: [rgba('#93244A', 0.9), rgba('#6B1530', 0)] }, { name: 'Light' }), ink: '#FCEFD8', accent: '#E8B84A', frame: 'deco', ornament: 'rangoli', motifColors: ['#E8B84A', '#C2185B', '#0E7C66', '#FCEFD8', '#6B1530'],
    intro: 'WITH THE BLESSINGS OF OUR FAMILIES', title: 'Ananya & Rohan', foil: 'gold', ts: 160, sub: 'invite you to celebrate their wedding', lines: [{ caps: true, t: 'MEHNDI · FRIDAY 10 DECEMBER · 4PM' }, { caps: true, t: 'SANGEET · SATURDAY 11 DECEMBER · 7PM' }, { caps: true, t: 'WEDDING · SUNDAY 12 DECEMBER · 10AM' }, 'Rajmahal Gardens, Jaipur'], capsS: 28, foot: 'KINDLY RSVP TO THE SHARMA AND IYER FAMILIES' }) });

/* ---------- Invitations ---------- */
add({ id: 'wed-modern', name: 'Modern minimal invitation', size: 'invite', style: 'minimal', cats: WC, tags: ['modern', 'sans', 'white'], brand: '',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-tulips-minimal'), inset: { t: 0.12, b: 0.26 } }, bg: '#FFFFFF', ink: '#111111', accent: '#111111', frame: 'none', capsFont: 'Inter', capsW: 600, bodyFont: 'Inter',
    intro: 'YOU ARE INVITED TO THE WEDDING OF', introS: 22, title: 'Mia + Noah', tf: 'Inter Tight', tw: 300, ts: 160, maxScale: 2.8, tls: -0.03, rule: true, lines: ['Saturday 14 August 2027, 2pm', 'Kraftwerk Hall, Berlin', { caps: true, t: 'DINNER, DRINKS AND DANCING' }], lineS: 36, subIt: false }) });
add({ id: 'wed-rustic', name: 'Rustic barn invitation', size: 'invite', style: 'organic', cats: WC, tags: ['rustic', 'kraft', 'barn'], brand: '',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-kraft-wheat'), inset: { t: 0.18, b: 0.18, l: 0.16, r: 0.16 } }, bg: '#EFE6D6', ink: '#4A3A2A', accent: '#8C6A43', frame: 'single', ornament: 'lucide:wheat', capsFont: 'Inter', capsW: 700,
    intro: 'COME CELEBRATE WITH', title: 'Hannah\n& Luke', tf: 'Allura', ts: 230, sub: 'good food, good folk, a long table', lines: [{ caps: true, t: 'SATURDAY 11 SEPTEMBER 2027 · 1PM' }, 'Oakridge Farm Barn, Somerset'], foot: 'BOOTS WELCOME' }) });
add({ id: 'wed-boho', name: 'Boho sunset invitation', size: 'invite', style: 'organic', cats: WC, tags: ['boho', 'terracotta', 'arch'], brand: '',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-pampas-boho'), inset: { t: 0.12, b: 0.3 } }, bg: '#F3E4D7', ink: '#5A2E1E', accent: '#B5603C', frame: 'pill', ornament: 'lucide:sun', capsFont: 'Inter', capsW: 700,
    intro: 'UNDER THE OPEN SKY', title: 'Luna\n& River', tf: 'Fraunces', tw: 400, tit: true, ts: 190, sub: 'are getting married', lines: [{ caps: true, t: '21 · 05 · 2027 · GOLDEN HOUR' }, 'Joshua Ridge, California'], foot: 'BAREFOOT RECEPTION TO FOLLOW' }) });
add({ id: 'wed-garden-land', name: 'Garden invitation, landscape', size: 'invite-land', style: 'serif', cats: WC, tags: ['garden', 'photo', 'landscape'], brand: '',
  build: (W, H) => I.card(W, H, { bg: '#F7F4EE', ink: '#33402F', accent: '#7D8F6E', frame: 'none', photo: { ref: 'wedding#1' },
    intro: 'TOGETHER WITH THEIR FAMILIES', title: 'Grace\n& Daniel', tf: 'Great Vibes', ts: 200, sub: 'invite you to their garden wedding', lines: [{ caps: true, t: 'SATURDAY 26 JUNE 2027 · 3PM' }, 'Wisteria House, Kent'] }) });
add({ id: 'wed-destination', name: 'Destination invitation', size: 'invite', style: 'minimal', cats: WC.concat(['travel']), tags: ['destination', 'beach', 'photo'], brand: '',
  build: (W, H) => I.card(W, H, { bg: '#FFFFFF', ink: '#0F3B57', accent: '#3E8FB0', frame: 'none', photo: { ref: 'travel-landscape#6', shape: 'band', h: 0.45 }, capsFont: 'Inter', capsW: 700,
    intro: 'PACK YOUR BAGS', title: 'Join us in\nthe Maldives', tf: 'Playfair Display', tw: 400, tit: true, ts: 140, sub: 'Zoe & Nikos are getting married', lines: [{ caps: true, t: '2 — 4 SEPTEMBER 2027' }, 'Baa Atoll · details at zoeandnikos.com'] }) });

/* ---------- Save the date ---------- */
add({ id: 'wed-std-card', name: 'Save the date card', size: 'postcard', style: 'serif', cats: WC, tags: ['save the date', 'photo'], brand: '',
  build: (W, H) => I.card(W, H, { bg: '#FBF7F0', ink: '#3A3329', accent: '#A88B5A', frame: 'none', photo: { ref: 'wedding#2' },
    intro: 'SAVE THE DATE', title: 'Amelia\n& Julian', ts: 210, lines: [{ caps: true, t: '14 · 06 · 2027' }, 'Hartwell Manor, Oxfordshire'], sub: 'formal invitation to follow' }) });
add({ id: 'wed-std-story', name: 'Save the date story', size: 'story', style: 'minimal', cats: WC, tags: ['save the date', 'story', 'photo'], brand: '',
  build: (W, H) => I.card(W, H, { bg: '#111111', ink: '#FFFFFF', accent: '#F1E3C6', frame: 'single', photo: { ref: 'wedding#0', shape: 'full', veil: 'rgba(10,8,6,.42)' },
    intro: 'SAVE THE DATE', title: 'Priya\n& Arjun', ts: 330, sub: 'are getting married', subS: 60, lines: [{ caps: true, t: '20 · 12 · 2027' }, 'Udaipur, India'], lineS: 56, capsS: 44, introS: 36 }) });

/* ---------- RSVP, details, menu, sign, thanks ---------- */
add({ id: 'wed-rsvp', name: 'RSVP card', size: 'rsvp', style: 'serif', cats: WC, tags: ['rsvp', 'reply card'], brand: '',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-pressed-flowers'), inset: { t: 0.15, b: 0.15, l: 0.14, r: 0.14 } }, bg: '#FBF8F2', ink: '#2B2620', accent: '#B4934F', frame: 'double', capsFont: 'Cormorant Garamond',
    title: 'Kindly reply', ts: 150, sub: 'by the first of May', lines: ['M ________________________', '○ Joyfully accepts', '○ Regretfully declines', { caps: true, t: 'NUMBER ATTENDING ____' }, 'Dietary needs ____________'], lineS: 44, capsS: 32 }) });
add({ id: 'wed-details', name: 'Details card', size: 'rsvp', style: 'minimal', cats: WC, tags: ['details', 'info', 'schedule'], brand: '',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-sage-ranunculus'), inset: { t: 0.16, b: 0.16, l: 0.16, r: 0.16 } }, bg: '#F5F1E8', ink: '#2F2B25', accent: '#8C7656', frame: 'single', capsFont: 'Inter', capsW: 700,
    title: 'The details', tf: 'Cormorant Garamond', tw: 500, tit: true, ts: 130, lines: [{ caps: true, t: 'CEREMONY' }, '3pm · Ashcombe chapel', { caps: true, t: 'RECEPTION' }, '5pm · The long barn', { caps: true, t: 'STAY' }, 'Rooms held at The Swan until 1 May', { caps: true, t: 'DRESS' }, 'Garden formal'], lineS: 40, capsS: 28 }) });
add({ id: 'wed-menu', ownPhotos: true, name: 'Wedding menu', size: 'menu', style: 'serif', cats: ['wedding', 'food'], tags: ['menu', 'dinner'], brand: '',
  build: (W, H) => menu(W, H, { photo: S('wedding-009'), bg: '#FBF8F2', ink: '#2B2620', accent: '#B4934F', brand: 'Amelia\n& Julian', hf: 'Pinyon Script', bw: 400, tagline: 'WEDDING BREAKFAST · 14 JUNE 2027', frame: true, sections: [
    ['TO BEGIN', [['Heritage tomatoes', 'burrata, basil, aged balsamic', ''], ['Chilled pea soup', 'mint crème fraîche', '']]],
    ['MAIN', [['Herb-crusted lamb', 'dauphinoise, spring greens', ''], ['Wild mushroom risotto', 'truffle, parmesan', '']]],
    ['DESSERT', [['Elderflower panna cotta', 'strawberries, shortbread', ''], ['Wedding cake', 'lemon and raspberry', '']]]], foot: 'WITH LOVE AND THANKS FOR SHARING OUR DAY' }) });
add({ id: 'wed-welcome-sign', name: 'Welcome sign', size: 'a3', style: 'organic', cats: ['wedding'], tags: ['sign', 'poster', 'botanical'], brand: '',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-sage-ranunculus'), inset: { t: 0.2, b: 0.2, l: 0.16, r: 0.16 } }, bg: '#FAF7F1', bgLayer: wash(['#DCE5D3', '#F1D8CF', '#E8E0C9']), ink: '#33402F', accent: '#7D8F6E', frame: 'none',
    intro: 'WELCOME TO THE WEDDING OF', title: 'Rosa\n& Felix', tf: 'Great Vibes', ts: 260, sub: 'we’re so glad you’re here', lines: [{ caps: true, t: '5 · JUNE · 2027' }], foot: 'PLEASE FIND YOUR SEAT · UNPLUGGED CEREMONY' }) });
add({ id: 'wed-thank-you', name: 'Wedding thank-you card', size: 'postcard', style: 'minimal', cats: ['wedding', 'personal'], tags: ['thank you', 'photo'], brand: '',
  build: (W, H) => I.card(W, H, { bg: '#FFFFFF', ink: '#2B2620', accent: '#9C9184', frame: 'none', photo: { ref: 'wedding#0' },
    title: 'Thank you', ts: 230, sub: 'for celebrating with us and for\nyour kind and generous gifts', lines: [{ caps: true, t: 'WITH LOVE, PRIYA & ARJUN' }] }) });
