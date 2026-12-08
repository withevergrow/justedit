/* Christmas and the holiday season: posts, stories, cards, flyers, a dinner menu, gift tags, an email header, opening hours. */
'use strict';
const { add, T, R, E, rad, rgba } = require('./lib');
const A = require('./_arch');
const I = require('./_invite');
const { S } = require('./lib');
const { menu } = require('./print');

const glow = (c) => (W, H) => R('light', 0, 0, W, H, rad([rgba(c, 0.9), rgba(c, 0)]), { name: 'Light' });
const XC = ['christmas', 'holiday'];

/* ---------- The five showpieces ---------- */
add({ id: 'xmas-noel-emerald', ownPhotos: true, name: 'Joyeux Noël, emerald and gold', size: 'ig-post', ultra: true, style: 'luxury', cats: XC.concat(['luxury']), tags: ['green', 'gold foil', 'greeting'], brand: 'Maison Ardent',
  build: (W, H) => I.card(W, H, { media: { ref: S('seasonal-holiday-023'), veil: 'rgba(8,28,19,.62)', inset: { t: 0.16, b: 0.16 } }, bg: '#0F2E21', bgLayer: glow('#1C4D37'), ink: '#F3EAD7', accent: '#D6BE86', frame: 'deco', ornament: 'holly', leaf: '#2F7A52', berry: '#C9283A',
    intro: 'MAISON ARDENT WISHES YOU', title: 'Joyeux Noël', foil: 'gold', ts: 190, sub: 'and a year of quiet wonder', lines: [{ caps: true, t: 'WITH WARMEST WISHES FOR 2028' }], decor: 'stars', decorColors: ['#D6BE86', '#F3EAD7'], count: 18, seed: 3 }) });
add({ id: 'xmas-card-burgundy', name: 'Season’s greetings, burgundy', size: 'invite', ultra: true, style: 'luxury', cats: XC.concat(['luxury', 'corporate']), tags: ['card', 'champagne', 'foil'], brand: 'Northwind Private',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-xmas-burgundy'), inset: { t: 0.2, b: 0.2 } }, bg: '#4E1219', bgLayer: glow('#7A2632'), ink: '#F4E9DA', accent: '#E3CDA4', frame: 'double', ornament: 'diamond',
    intro: 'NORTHWIND PRIVATE', title: 'Season’s\nGreetings', tf: 'Bodoni Moda', tit: true, ts: 200, tlh: 1.0, foil: 'champagne', sub: 'Thank you for a remarkable year.\nWe wish you peace, health and joy.', subS: 42, lines: [{ caps: true, t: 'FROM ALL OF US · CHRISTMAS 2027' }] }) });
add({ id: 'xmas-silent-night', name: 'Silent night, midnight and silver', size: 'story', ultra: true, style: 'luxury', cats: XC.concat(['luxury', 'event']), tags: ['carols', 'silver foil', 'snow'], brand: 'St. Aldric’s',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-xmas-midnight'), inset: { t: 0.16, b: 0.16 } }, bg: '#0A1330', bgLayer: glow('#1E2E66'), ink: '#EEF1F8', accent: '#C9D1DE', frame: 'pill', decor: 'snow', snowColor: '#DCE3EE', count: 90, seed: 11, ornament: 'lucide:star', iconSize: 96,
    intro: 'AN EVENING OF CAROLS', title: 'Silent\nNight', tf: 'Bodoni Moda', tit: true, ts: 300, tlh: 0.98, foil: 'silver', sub: 'by candlelight', subS: 56, lines: [{ caps: true, t: 'SATURDAY 20 DECEMBER · 7PM' }, 'St. Aldric’s, Old Market Square'], lineS: 50, capsS: 36 }) });
add({ id: 'xmas-card-ivory', name: 'Merry Christmas, ivory and gold', size: 'invite', ultra: true, style: 'luxury', cats: XC.concat(['luxury', 'personal']), tags: ['card', 'gold foil', 'script'], brand: '',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-xmas-ivory'), inset: { t: 0.2, b: 0.2 }, over: { foil: 'deep' } }, bg: '#F8F3E8', ink: '#2E2A22', accent: '#B4934F', frame: 'deco', ornament: 'holly', leaf: '#2C5B3F', berry: '#B3202D',
    intro: 'WISHING YOU', title: 'Merry\nChristmas', foil: 'gold', ts: 230, sub: 'and every happiness in the New Year', lines: [{ caps: true, t: 'WITH LOVE FROM THE HARTLEYS' }] }) });
add({ id: 'xmas-winter-white', name: 'Winter white editorial', size: 'postcard', ultra: true, style: 'editorial', cats: XC.concat(['luxury', 'fashion']), tags: ['editorial', 'white', 'serif'], brand: 'Atelier Sable',
  build: (W, H) => I.card(W, H, { bg: '#F3F2EE', ink: '#1E1D1A', accent: '#8E8A80', frame: 'none', photo: { ref: 'seasonal-holiday#2' },
    intro: 'ATELIER SABLE · THE WINTER EDIT', introC: '#6E6A62', title: 'Winter\nLight', tf: 'Bodoni Moda', tit: true, ts: 230, tlh: 0.95, sub: 'Cashmere, candlelight and long evenings in.', subS: 38, lines: [{ caps: true, t: 'IN BOUTIQUE FROM 1 DECEMBER', c: '#1E1D1A' }] }) });

/* ---------- Posts and stories ---------- */
add({ id: 'xmas-sale-post', name: 'Christmas sale', size: 'ig-post', style: 'retail', cats: XC.concat(['sale']), tags: ['red', 'discount', 'gifts'], brand: 'Harlow & Finch',
  build: (W, H) => A.sale(W, H, { photo: 'seasonal-holiday#0', bg: '#B3202D', ink: '#FFFFFF', dark: '#0F3D2E', badgeBg: '#F2C14E', badgeInk: '#0F3D2E', brand: 'HARLOW & FINCH', word: 'SALE', offer: 'UP TO 40% OFF GIFTS', dates: 'LAST ORDERS FOR CHRISTMAS · 20 DEC', badge: 'UP TO\n40%\nOFF', where: 'XMAS SEASON' }) });
add({ id: 'xmas-holiday-hours', name: 'Holiday opening hours', size: 'ig-post', style: 'serif', cats: XC.concat(['food', 'corporate']), tags: ['notice', 'hours', 'closed'], brand: 'Ember & Oak',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-xmas-bakery'), inset: { t: 0.18, b: 0.18, l: 0.2, r: 0.2 } }, bg: '#F6F1E7', ink: '#1F3A2E', accent: '#B3202D', frame: 'single', ornament: 'holly', capsFont: 'Inter', capsW: 700, bodyFont: 'Fraunces',
    intro: 'EMBER & OAK', title: 'Holiday hours', tf: 'Fraunces', tw: 600, ts: 120, lines: ['24 Dec · 8am – 2pm', '25 & 26 Dec · Closed', '31 Dec · 8am – 4pm', '1 Jan · Closed', { caps: true, t: 'BACK AS USUAL FROM 2 JANUARY' }], lineS: 46 }) });
add({ id: 'xmas-gift-guide', name: 'Gift guide story', size: 'story', style: 'minimal', cats: XC.concat(['sale', 'launch']), tags: ['gift guide', 'photo'], brand: 'Fleur & Co',
  build: (W, H) => A.lifestyle(W, H, { photo: 'seasonal-holiday#1', brand: 'FLEUR & CO', eyebrow: 'THE HOLIDAY GIFT GUIDE', headline: 'Gifts they’ll\nkeep for years.', body: 'Wrapped by hand, delivered by\n22 December.', cta: 'Shop gifts', btnBg: '#F2C14E', accent: '#F2C14E', hf: 'Fraunces', hw: 600, hls: -0.01 }) });
add({ id: 'xmas-advent-giveaway', name: 'Advent giveaway', size: 'story', style: 'playful', cats: XC.concat(['launch']), tags: ['giveaway', 'advent', 'fun'], brand: '',
  build: (W, H) => A.playful(W, H, { photo: 'seasonal-holiday#3', headline: '12 days of\ngiveaways', body: 'A new surprise every morning.\nFollow, share and win.', sticker: 'DAY 1', note: 'starts 1 December', bg: '#E9F4EC', ink: '#123524', pop: '#D7263D', sun: '#F2C14E', sky: '#BFE3CF', hs: 130 }) });
add({ id: 'xmas-market-post', name: 'Christmas market', size: 'fb-post', style: 'retro', cats: XC.concat(['event', 'food']), tags: ['market', 'community'], brand: 'Old Quay',
  build: (W, H) => A.retro(W, H, { bands: ['#B3202D', '#1F5A3A', '#E9C46A', '#F3E9DC'], bg: '#F7EFE2', ink: '#2B1B17', eyebrow: 'OLD QUAY', headline: 'Christmas\nMarket', sub: 'mulled wine, makers & carols', pill: '6–22 DECEMBER · DAILY', photo: 'seasonal-holiday#4', hs: 110 }) });
add({ id: 'xmas-family-card', name: 'Family photo card', size: 'invite', style: 'serif', cats: XC.concat(['personal']), tags: ['card', 'photo', 'family'], brand: '',
  build: (W, H) => I.card(W, H, { bg: '#FBF7F0', ink: '#1F3A2E', accent: '#B3202D', frame: 'none', photo: { ref: 'kids-family#0', shape: 'arch' }, capsFont: 'Inter', capsW: 700,
    title: 'Merry & Bright', tf: 'Fraunces', tw: 600, tit: true, ts: 140, sub: 'Wishing you a cosy Christmas and\na very happy New Year', subS: 40, lines: [{ caps: true, t: 'LOVE, THE OKAFOR FAMILY' }] }) });

/* ---------- Flyers ---------- */
add({ id: 'xmas-market-a4', name: 'Christmas market poster', size: 'a4', style: 'retro', cats: XC.concat(['event', 'food']), tags: ['market', 'poster'], brand: 'Old Quay',
  build: (W, H) => A.retro(W, H, { bands: ['#B3202D', '#1F5A3A', '#E9C46A', '#F3E9DC'], bg: '#F7EFE2', ink: '#2B1B17', eyebrow: 'OLD QUAY · HARBOUR SQUARE', headline: 'Christmas\nMarket', sub: '60 makers, mulled wine, carols at six', pill: '6–22 DECEMBER · 11AM–9PM', photo: 'seasonal-holiday#5', hs: 150 }) });
add({ id: 'xmas-sale-letter', name: 'Holiday sale flyer', size: 'letter', style: 'retail', cats: XC.concat(['sale']), tags: ['flyer', 'green', 'gadgets', 'power bank'], brand: 'Volt Store',
  build: (W, H) => A.sale(W, H, { photo: 'product-tech#2', bg: '#0F3D2E', ink: '#FFFFFF', dark: '#F2C14E', badgeBg: '#B3202D', badgeInk: '#FFFFFF', brand: 'VOLT STORE', word: 'HOLIDAY\nSALE', wordW: 3.0, offer: 'GIFTS FROM $19', dates: 'FREE GIFT WRAP · UNTIL 24 DECEMBER', badge: 'GIFT\nWRAP\nFREE', where: 'IN STORE & ONLINE' }) });
add({ id: 'xmas-office-party', name: 'Office holiday party', size: 'a4', style: 'corporate', cats: XC.concat(['event', 'corporate', 'party', 'invitations']), tags: ['party', 'work', 'invite'], brand: 'Northwind',
  build: (W, H) => I.card(W, H, { media: { ref: S('st-xmas-office'), inset: { t: 0.18, b: 0.18 } }, bg: '#0D1B3A', ink: '#F5F1E8', accent: '#E3C27A', frame: 'single', decor: 'bokeh', decorColors: ['#E3C27A', '#7FA3FF', '#F5F1E8'], count: 16, seed: 5, ornament: 'lucide:sparkles', capsFont: 'Inter', capsW: 700, bodyFont: 'Inter',
    intro: 'NORTHWIND PRESENTS', title: 'The Office\nHoliday Party', tf: 'Playfair Display', tw: 700, tit: true, ts: 210, tlh: 1.0, sub: 'Dinner, drinks and dancing to close the year.', subF: 'Inter', subIt: false, subW: 400, lines: [{ caps: true, t: 'FRIDAY 19 DECEMBER · 7PM' }, 'The Glasshouse, 4th floor'], foot: 'RSVP TO PEOPLE@NORTHWIND.COM BY 10 DECEMBER' }) });

/* ---------- Dinner menu, gift tags, email ---------- */
add({ id: 'xmas-dinner-menu', ownPhotos: true, name: 'Christmas dinner menu', size: 'menu', style: 'luxury', cats: XC.concat(['food', 'event']), tags: ['menu', 'dinner', 'green'], brand: 'The Linden Arms',
  build: (W, H) => menu(W, H, { photo: S('seasonal-holiday-102'), bg: '#123524', ink: '#F3EAD7', accent: '#D6BE86', brand: 'Christmas\nDinner', hf: 'Pinyon Script', bw: 400, tagline: 'THE LINDEN ARMS · 25 DECEMBER', frame: true, sections: [
    ['TO BEGIN', [['Roast parsnip soup', 'chestnut cream, sage', ''], ['Smoked salmon', 'pickled cucumber, rye', '']]],
    ['THE MAIN EVENT', [['Roast turkey', 'pigs in blankets, cranberry, all the trimmings', ''], ['Wild mushroom wellington', 'red wine jus', '']]],
    ['TO FINISH', [['Christmas pudding', 'brandy custard', ''], ['Clementine posset', 'ginger shortbread', '']]]], foot: 'FOUR COURSES · £75 · CHILDREN £35' }) });
add({ id: 'xmas-tag-evergreen', ownPhotos: true, name: 'Gift tag, evergreen', size: 'gift-tag', style: 'luxury', cats: XC, tags: ['tag', 'gold'], brand: '',
  build: (W, H) => I.tag(W, H, { media: { ref: S('seasonal-holiday-023'), veil: 'rgba(8,28,19,.6)' }, bg: '#123524', ink: '#F3EAD7', accent: '#D6BE86', holeColor: '#F8F3E8', motif: 'holly', title: 'Merry\nChristmas', foil: 'gold', foot: 'CHRISTMAS 2027' }) });
add({ id: 'xmas-tag-kraft', name: 'Gift tag, kraft', size: 'gift-tag', style: 'organic', cats: XC, tags: ['tag', 'kraft', 'rustic'], brand: '',
  build: (W, H) => I.tag(W, H, { media: { ref: S('st-xmas-kraft'), veil: 'rgba(200,165,122,.25)' }, bg: '#C8A57A', ink: '#3A2A1C', accent: '#8B1E2D', holeColor: '#F4EBDD', motif: 'lucide:gift', title: 'Happy\nHolidays', foot: 'DO NOT OPEN TILL 25.12' }) });
add({ id: 'xmas-email', name: 'Holiday email header', size: 'email-header', style: 'luxury', cats: XC.concat(['sale']), tags: ['newsletter', 'snow'], brand: 'Maison Ardent',
  build: (W, H) => ({ bg: '#123524', layers: [
    I.decor('snow', W, H, 0.4, { count: 40, seed: 9 }),
    T('brand', 'MAISON ARDENT', 30, 30, W - 60, { s: 13, f: 'Cinzel', wt: 600, c: '#D6BE86', al: 'center', ls: 0.4 }),
    T('headline', 'The Holiday Edit', 30, 62, W - 60, { s: 54, f: 'Pinyon Script', wt: 400, c: '#D6BE86', fill: I.FOIL.gold, al: 'center' }),
    T('sub', 'GIFTS · COMPLIMENTARY WRAPPING · LAST ORDERS 20 DEC', 30, 152, W - 60, { s: 10, f: 'Inter', wt: 600, c: '#F3EAD7', al: 'center', ls: 0.22 })
  ] }) });
