/* Instagram post (1080 × 1080) and LinkedIn post (1200 × 1200). */
'use strict';
const { add } = require('./lib');
const A = require('./_arch');

const use = (arch, p) => (W, H) => A[arch](W, H, p);

add({ id: 'ig-velour-cover', name: 'Velour magazine cover', size: 'ig-post', style: 'editorial', cats: ['fashion'], tags: ['magazine', 'cover', 'serif'], brand: 'Velour',
  build: use('cover', { photo: 'fashion#1', masthead: 'VELOUR', issue: 'ISSUE 27 · THE AUTUMN COLLECTIONS', kicker: 'THE NEW SILHOUETTE', headline: 'Quiet power,\nperfectly cut', deck: 'Twelve pieces that will define the season.', accent: '#E9D3B0' }) });

add({ id: 'ig-maison-gallery', name: 'Maison gallery', size: 'ig-post', style: 'luxury', cats: ['luxury', 'fashion', 'launch'], tags: ['minimal', 'ivory', 'serif'], brand: 'Maison Ardent',
  build: use('gallery', { photo: 'product-luxury#1', brand: 'MAISON ARDENT', headline: 'The art of the everyday', sub: 'THE AUTUMN EDIT · NOW IN BOUTIQUE', url: 'MAISONARDENT.COM', hs: 66, photoH: 0.54 }) });

add({ id: 'ig-weekend-lifestyle', name: 'Weekend lifestyle', size: 'ig-post', style: 'minimal', cats: ['travel', 'launch'], tags: ['photo', 'modern', 'cta'], brand: 'Alto',
  build: use('lifestyle', { photo: 'travel-landscape#1', brand: 'ALTO', eyebrow: 'NEW · COASTAL COLLECTION', headline: 'Made for slow\nweekends.', body: 'Linen, light and nowhere to be.', cta: 'Shop the edit' }) });

add({ id: 'ig-swiss-design-week', name: 'Swiss design week', size: 'ig-post', style: 'swiss', cats: ['event', 'education'], tags: ['grid', 'typographic', 'red', 'concrete', 'building'], brand: 'Forum Basel',
  build: use('swiss', { photo: 'architecture#1', big: '24', bigW: 1.2, label: '01 — PROGRAMME', title: 'Design Week\nBasel 2027', body: 'Talks, studios and open\nworkshops across the city.', foot: '12–18 APRIL · FORUMBASEL.CH' }) });

add({ id: 'ig-summer-sale', name: 'Summer sale', size: 'ig-post', style: 'retail', cats: ['sale', 'fashion'], tags: ['bold', 'orange', 'discount'], brand: 'Harlow & Finch',
  build: use('sale', { photo: 'fashion#3', brand: 'HARLOW & FINCH', word: 'SALE', offer: 'UP TO 50% OFF EVERYTHING', dates: 'THIS WEEKEND ONLY · FRI–SUN', badge: 'UP TO\n50%\nOFF', bg: '#FF5A1F' }) });

add({ id: 'ig-launch-tech', name: 'Product launch, dark', size: 'ig-post', style: 'tech', cats: ['tech', 'launch'], tags: ['gradient', 'saas', 'dark'], brand: 'Lumen',
  build: use('tech', { photo: 'product-tech#1', brand: 'lumen', chip: 'NEW · LUMEN 2.0', headline: 'Your work,\nat the speed\nof thought.', body: 'The workspace that thinks ahead.', hs: 82, gradText: true }) });

add({ id: 'ig-organic-skincare', name: 'Botanical skincare', size: 'ig-post', style: 'organic', cats: ['beauty', 'wellness'], tags: ['natural', 'sage', 'arch'], brand: 'Terre & Lys',
  build: use('organic', { photo: 'product-beauty#6', eyebrow: 'TERRE & LYS · BOTANICALS', headline: 'Rooted in\nwhat is real', hs: 76, badge: '100%\nPLANT\nBASED' }) });

add({ id: 'ig-cafe-split', name: 'Café opening', size: 'ig-post', style: 'bold', cats: ['food', 'event'], tags: ['coffee', 'split', 'grand opening'], brand: 'Ember & Oak',
  build: use('split', { photo: 'drinks-coffee#1', panel: '#2B1D16', accent: '#E8B67A', eyebrow: 'GRAND OPENING · 14 MARCH', headline: 'Ember & Oak\nCoffee House', body: 'Slow-roasted, small batch, and a\nfree flat white on opening day.', hf: 'Fraunces', hw: 600, tag: 'NOW OPEN' }) });

add({ id: 'ig-quote-forest', name: 'Quote, forest green', size: 'ig-post', style: 'serif', cats: ['quote', 'personal'], tags: ['typographic', 'green', 'motivation'], brand: 'The Long Game',
  build: use('quote', { quote: 'Design is not just\nwhat it looks like.\nIt is how it works\nfor the people\nwho use it.', author: 'MARA OKONKWO, FOUNDER', brand: 'THE LONG GAME', qs: 60 }) });

add({ id: 'ig-brutal-drop', name: 'Brutalist drop', size: 'ig-post', style: 'brutalist', cats: ['fashion', 'launch'], tags: ['streetwear', 'mono', 'acid'], brand: 'Concrete Club',
  build: use('brut', { photo: 'fashion#33', label: 'CONCRETE CLUB / SS27', index: 'DROP 004', headline: 'RAW\nGOODS', meta: 'LIMITED RUN · 300 PCS\nSAT 10:00 CET', cta: 'SHOP NOW →', hs: 150 }) });

add({ id: 'ig-retro-diner', name: 'Retro weekend', size: 'ig-post', style: 'retro', cats: ['food', 'event'], tags: ['70s', 'rainbow', 'warm'], brand: 'Sunny Side',
  build: use('retro', { eyebrow: 'SUNNY SIDE DINER', headline: 'Brunch\nClub', sub: 'every Saturday & Sunday', pill: '9AM – 2PM', hs: 140 }) });

add({ id: 'ig-playful-kids', name: 'Playful workshop', size: 'ig-post', style: 'playful', cats: ['education', 'event'], tags: ['kids', 'colourful', 'fun'], brand: 'Little Makers',
  build: use('playful', { photo: 'kids-family#1', headline: 'Little Makers', body: 'Clay, paint & big ideas for ages 4–9', sticker: 'NEW!', note: 'Saturdays at 10', hs: 92 }) });

add({ id: 'ig-corp-results', name: 'Results announcement', size: 'ig-post', style: 'corporate', cats: ['corporate', 'finance'], tags: ['numbers', 'navy', 'report'], brand: 'Northwind',
  build: use('corp', { photo: 'business-office#1', brand: 'Northwind', eyebrow: 'Q3 2027 RESULTS', headline: 'A record quarter,\nbuilt together.', body: 'Growth across every region we serve.', stats: [['+28%', 'Revenue'], ['4.2M', 'Customers'], ['31', 'Markets']], hs: 62 }) });

add({ id: 'ig-noir-fragrance', name: 'Noir fragrance', size: 'ig-post', style: 'luxury', cats: ['luxury', 'beauty', 'launch'], tags: ['black', 'champagne', 'perfume'], brand: 'Ardent Paris',
  build: use('noir', { photo: 'product-luxury#25', brand: 'ARDENT', headline: 'L’Heure Noire', sub: 'EAU DE PARFUM · THE NEW FRAGRANCE', cities: 'PARIS · MILANO · TOKYO', hs: 74 }) });

/* LinkedIn post 1200 × 1200 */
add({ id: 'li-hiring-swiss', name: 'We are hiring', size: 'li-post', style: 'swiss', cats: ['hiring', 'corporate'], tags: ['jobs', 'careers', 'grid'], brand: 'Fieldnote',
  build: use('swiss', { photo: 'portrait-business#33', big: 'Join\nus.', bigW: 2.05, accent: '#2F6BFF', label: 'CAREERS — 6 OPEN ROLES', title: 'Senior Product\nDesigner', body: 'Remote across Europe. Help us\nbuild tools people love.', foot: 'FIELDNOTE.IO/CAREERS' }) });
add({ id: 'li-insight-corp', name: 'Industry insight', size: 'li-post', style: 'corporate', cats: ['corporate', 'finance'], tags: ['report', 'data', 'thought leadership'], brand: 'Meridian Partners',
  build: use('corp', { photo: 'business-office#2', brand: 'Meridian', eyebrow: 'THE 2027 OUTLOOK', headline: 'Five forces reshaping\nprivate markets.', body: 'Our annual report, now available.', stats: [['$2.4T', 'Assets reviewed'], ['140', 'Firms surveyed'], ['5', 'Key forces']], accent: '#0F8A6C', hs: 60 }) });
add({ id: 'li-quote-leader', name: 'Leadership quote', size: 'li-post', style: 'serif', cats: ['quote', 'corporate', 'personal'], tags: ['ceo', 'typographic'], brand: 'Halden & Co',
  build: use('quote', { bg: '#0F1C3F', accent: '#8FB3FF', quote: 'The best strategy\nis a culture that\nkeeps learning.', author: 'ELENA VOSS, CEO, HALDEN & CO', brand: 'HALDEN & CO', qs: 70, qf: 'Newsreader', qw: 400 }) });
add({ id: 'li-event-webinar', name: 'Webinar invite', size: 'li-post', style: 'tech', cats: ['event', 'tech', 'education'], tags: ['webinar', 'live', 'gradient'], brand: 'Stackwise',
  build: use('tech', { photo: 'portrait-business#2', brand: 'stackwise', chip: 'LIVE WEBINAR · 22 MAY', headline: 'Scaling AI\nwithout the chaos', body: 'A practical hour with our platform team.', cta: 'Save your seat', url: 'stackwise.dev/live', hs: 84, a1: '#3D5AFE', a2: '#00E0B8' }) });
