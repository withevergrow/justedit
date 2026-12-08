/* Instagram portrait (1080 × 1350), Story / Reel (1080 × 1920), Pinterest pin (1000 × 1500). */
'use strict';
const { add } = require('./lib');
const A = require('./_arch');
const use = (arch, p) => (W, H) => A[arch](W, H, p);

/* ---------- Instagram portrait ---------- */
add({ id: 'igp-atelier-cover', name: 'Atelier cover', size: 'ig-portrait', style: 'editorial', cats: ['fashion', 'launch'], tags: ['magazine', 'cover'], brand: 'Atelier',
  build: use('cover', { photo: 'fashion#24', masthead: 'ATELIER', issue: 'NO. 14 · SPRING / SUMMER 2027', kicker: 'INSIDE THE STUDIO', headline: 'The new\nromantics', deck: 'Soft tailoring, hand-finished\nand made to last.', accent: '#F0C9B5' }) });
add({ id: 'igp-skin-gallery', name: 'Serum gallery', size: 'ig-portrait', style: 'luxury', cats: ['beauty', 'luxury', 'launch'], tags: ['skincare', 'ivory'], brand: 'Séraphine',
  build: use('gallery', { photo: 'product-beauty#0', brand: 'SÉRAPHINE', headline: 'Skin, in its finest form', sub: 'THE RENEWAL SERUM · 30 ML', url: 'SERAPHINE-PARIS.COM', hs: 70, bg: '#F2EDE4' }) });
add({ id: 'igp-new-season', name: 'New season', size: 'ig-portrait', style: 'minimal', cats: ['fashion', 'travel', 'launch'], tags: ['lifestyle', 'summer'], brand: 'Costa Alba',
  build: use('lifestyle', { photo: 'portrait-lifestyle#29', brand: 'COSTA ALBA', eyebrow: 'SUMMER 2027 COLLECTION', headline: 'New season.\nNew light.', body: 'Easy dresses for long, bright days.', cta: 'Discover' }) });
add({ id: 'igp-black-friday', name: 'Black Friday', size: 'ig-portrait', style: 'retail', cats: ['sale', 'tech'], tags: ['black friday', 'deal'], brand: 'Volt Store',
  build: use('sale', { photo: 'product-tech#8', bg: '#0A0A0A', ink: '#FFFFFF', dark: '#D7FF3A', badgeBg: '#D7FF3A', badgeInk: '#0A0A0A', brand: 'VOLT STORE', word: 'BLACK\nFRIDAY', wordW: 3.2, offer: 'UP TO 60% OFF TECH', dates: '24–27 NOVEMBER · ONLINE ONLY', badge: 'UP TO\n60%\nOFF', where: 'VOLTSTORE.COM' }) });
add({ id: 'igp-just-listed', name: 'Just listed', size: 'ig-portrait', style: 'serif', cats: ['real-estate', 'luxury'], tags: ['property', 'home'], brand: 'Linden & Vale',
  build: use('split', { photo: 'real-estate#0', panel: '#22302A', accent: '#D8C3A5', eyebrow: 'JUST LISTED · HAMPSTEAD', headline: 'The Linden House', body: '4 bedrooms · 3 bathrooms · 320 m²\nGuide price £2,450,000', hf: 'Cormorant Garamond', hw: 600, hs: 92, url: 'lindenvale.co.uk', cta: 'Book a viewing', square: true }) });
add({ id: 'igp-autumn-table', name: 'Autumn table', size: 'ig-portrait', style: 'editorial', cats: ['food'], tags: ['recipes', 'magazine', 'collage'], brand: 'Table & Thyme',
  build: use('mag', { photos: ['food#17', 'food#0', 'food#19'], kicker: 'RECIPES · ISSUE 08', title: 'The Autumn\nTable', body: 'Roasted squash, brown butter and\nseven slow Sunday dinners.', folio: 'TABLE & THYME' }) });
add({ id: 'igp-train-harder', name: 'Train harder', size: 'ig-portrait', style: 'brutalist', cats: ['fitness'], tags: ['gym', 'mono'], brand: 'Ironhouse',
  build: use('brut', { photo: 'wellness-fitness#1', label: 'IRONHOUSE / CLASS 06', index: 'MON 06:30', headline: 'TRAIN\nHARDER', meta: 'STRENGTH · 45 MIN\nALL LEVELS WELCOME', cta: 'BOOK A SPOT →', acid: '#FF5A1F' }) });
add({ id: 'igp-quote-blush', name: 'Quote, blush', size: 'ig-portrait', style: 'serif', cats: ['quote', 'personal', 'wellness'], tags: ['typographic', 'pink'], brand: 'Soft Hours',
  build: use('quote', { bg: '#F3DCD4', ink: '#3A2520', accent: '#B5574B', quote: 'Rest is not\na reward.\nIt is part\nof the work.', author: 'SOFT HOURS JOURNAL', brand: '@SOFTHOURS', qs: 112, qit: true, qw: 400 }) });
add({ id: 'igp-record-fair', name: 'Record fair', size: 'ig-portrait', style: 'retro', cats: ['event'], tags: ['70s', 'music', 'vinyl'], brand: 'Groove Hall',
  build: use('retro', { bands: ['#D9483B', '#F28C28', '#F6C445', '#2E86AB'], eyebrow: 'GROOVE HALL PRESENTS', headline: 'Record\nFair', sub: 'vinyl, tapes & good company', pill: 'SUN 9 JUNE · FREE ENTRY', hs: 150 }) });
add({ id: 'igp-hiring-corp', name: 'Hiring, corporate', size: 'ig-portrait', style: 'corporate', cats: ['hiring', 'corporate'], tags: ['jobs', 'careers'], brand: 'Brightline',
  build: use('corp', { photo: 'portrait-business#17', brand: 'Brightline', eyebrow: 'CAREERS', headline: 'We’re hiring\ndesigners.', body: 'Three open roles in London and remote.', stats: [['3', 'Open roles'], ['4 days', 'Office week'], ['100%', 'Remote option']], accent: '#7457F0' }) });
add({ id: 'igp-orbit-ai', name: 'AI assistant launch', size: 'ig-portrait', style: 'tech', cats: ['tech', 'launch'], tags: ['ai', 'app', 'gradient'], brand: 'Orbit',
  build: use('tech', { photo: 'product-tech#0', brand: 'orbit', chip: 'INTRODUCING ORBIT', headline: 'The calm AI\nfor busy teams.', body: 'Summaries, drafts and answers,\nright where you work.', cta: 'Try it free', url: 'orbit.app', a1: '#8B5CF6', a2: '#F472B6', gradText: true }) });
add({ id: 'igp-halcyon-watch', name: 'Halcyon cufflinks', size: 'ig-portrait', style: 'luxury', cats: ['luxury', 'launch', 'fashion'], tags: ['cufflinks', 'gold', 'black'], brand: 'Halcyon',
  build: use('noir', { photo: 'product-luxury#3', brand: 'HALCYON', headline: 'Quietly exceptional', sub: 'THE ATELIER CUFFLINKS · 18K GOLD', cities: 'GENÈVE · SINCE 1921', hs: 82, brandFont: 'Cinzel' }) });

/* ---------- Story / Reel ---------- */
add({ id: 'st-wander-cover', name: 'Wander travel cover', size: 'story', style: 'editorial', cats: ['travel'], tags: ['magazine', 'cover'], brand: 'Wander',
  build: use('cover', { photo: 'travel-landscape#0', masthead: 'WANDER', issue: 'THE SLOW TRAVEL ISSUE · 2027', kicker: 'DESTINATION', headline: 'Seven days\nin the\nDolomites', deck: 'Glacier lakes, mountain huts and\nthe best hike of the summer.', accent: '#FFD9A0' }) });
add({ id: 'st-aurelia-ring', name: 'Aurelia engagement', size: 'story', style: 'luxury', cats: ['luxury', 'wedding'], tags: ['jewellery', 'ring'], brand: 'Aurelia',
  build: use('gallery', { photo: 'product-luxury#2', brand: 'AURELIA', headline: 'Forever,\nin a single stone', sub: 'THE SOLITAIRE COLLECTION', url: 'AURELIA-JOAILLERIE.COM', bg: '#F3EEE6', hs: 90, frameLine: true, accent: '#B49A6A' }) });
add({ id: 'st-spring-swipe', name: 'Spring is here', size: 'story', style: 'minimal', cats: ['fashion', 'sale'], tags: ['lifestyle', 'spring'], brand: 'Fleur & Co',
  build: use('lifestyle', { photo: 'portrait-lifestyle#16', brand: 'FLEUR & CO', eyebrow: 'THE SPRING EDIT', headline: 'Spring is\nhere.', body: 'Fresh colours, new shapes,\nand 20% off this week.', cta: 'Shop now' }) });
add({ id: 'st-flash-sale', name: 'Flash sale', size: 'story', style: 'retail', cats: ['sale'], tags: ['24 hours', 'blue', 'perfume', 'beauty'], brand: 'Northline',
  build: use('sale', { photo: 'product-beauty#10', bg: '#1E4BFF', ink: '#FFFFFF', dark: '#0B1033', badgeBg: '#FFD23F', badgeInk: '#0B1033', brand: 'NORTHLINE', word: 'FLASH\nSALE', wordW: 2.6, offer: '40% OFF SITEWIDE', dates: 'ENDS MIDNIGHT · CODE FLASH40', badge: '24\nHOURS\nONLY', cta: 'SHOP NOW', where: 'ONLINE ONLY' }) });
add({ id: 'st-founders-night', name: 'Founders night', size: 'story', style: 'tech', cats: ['event', 'tech'], tags: ['conference', 'tickets'], brand: 'Foundry',
  build: use('tech', { photo: 'product-tech#28', brand: 'foundry', chip: 'LISBON · 18 SEPTEMBER', headline: 'Founders\nNight 2027', body: 'Talks, demos and drinks with\n400 builders from across Europe.', cta: 'Get tickets', url: 'foundry.events', a1: '#FF6B3D', a2: '#FFC93C' }) });
add({ id: 'st-morning-flow', name: 'Morning flow', size: 'story', style: 'organic', cats: ['wellness', 'fitness'], tags: ['yoga', 'calm'], brand: 'Still Studio',
  build: use('organic', { photo: 'wellness-fitness#0', eyebrow: 'STILL STUDIO · DAILY AT 7AM', headline: 'Breathe in.\nSlow down.', body: 'A gentle 40-minute flow\nfor every body.', badge: 'FIRST\nCLASS\nFREE', hit: true }) });
add({ id: 'st-tonight-special', name: 'Tonight’s special', size: 'story', style: 'bold', cats: ['food'], tags: ['restaurant', 'menu'], brand: 'Osteria Rosa',
  build: use('split', { photo: 'food#2', panel: '#6E1A1A', accent: '#F4C27A', eyebrow: 'OSTERIA ROSA · TONIGHT', headline: 'Seared scallops,\npea purée', body: 'Hand-dived scallops, mint and\npea shoots. €24', hf: 'Fraunces', hw: 600, hs: 96, cta: 'Reserve a table', url: 'osteriarosa.it' }) });
add({ id: 'st-quote-night', name: 'Quote, night', size: 'story', style: 'serif', cats: ['quote', 'personal'], tags: ['typographic', 'dark'], brand: 'Daily Pages',
  build: use('quote', { bg: '#121212', ink: '#F5F1EA', accent: '#E1B866', quote: 'Start where\nyou are.\nUse what\nyou have.\nDo what\nyou can.', author: 'DAILY PAGES · NO. 112', brand: '@DAILYPAGES', qs: 104, qf: 'Playfair Display', qw: 400, qit: true }) });
add({ id: 'st-birthday-party', name: 'Birthday party', size: 'story', style: 'playful', cats: ['event', 'personal'], tags: ['kids', 'invite'], brand: '',
  build: use('playful', { photo: 'kids-family#2', headline: 'Party\ntime!', body: 'Come celebrate Maya turning 7\nwith cake, games & glitter.', sticker: 'YAY!', note: 'Sat 3 May · 2pm · our garden', bg: '#FFF1C9', pop: '#FF6B6B', sky: '#9AD8FF', hs: 150 }) });
add({ id: 'st-modernism', name: 'Exhibition, Swiss', size: 'story', style: 'swiss', cats: ['event', 'education'], tags: ['museum', 'grid', 'blue'], brand: 'Kunsthalle Nord',
  build: use('swiss', { photo: 'architecture#17', big: '1972', bigW: 2.25, accent: '#1E4BFF', label: 'EXHIBITION — HALL 2', title: 'Modernism\nRevisited', body: 'Furniture, posters and buildings\nfrom a decade that changed\nhow we live.', foot: 'UNTIL 30 AUG · KUNSTHALLE NORD' }) });
add({ id: 'st-save-date', name: 'Save the date', size: 'story', style: 'serif', cats: ['wedding'], tags: ['invitation', 'script'], brand: '',
  build: use('wedding', { photo: 'wedding#0', intro: 'SAVE THE DATE', names: 'Sofia\n&\nDaniel', date: 'SATURDAY · 12 JUNE 2027', venue: 'Villa Serena, Lake Como', rsvp: 'FORMAL INVITATION TO FOLLOW', ns: 170 }) });
add({ id: 'st-night-bloom', name: 'Night Bloom launch', size: 'story', style: 'luxury', cats: ['beauty', 'luxury', 'launch'], tags: ['perfume', 'black'], brand: 'Vespera',
  build: use('noir', { photo: 'product-beauty#3', brand: 'VESPERA', headline: 'Night Bloom', sub: 'THE NEW EAU DE PARFUM\nAVAILABLE 1 OCTOBER', cities: 'PARIS · NEW YORK · SEOUL', bg: '#120A0C', gold: '#D9B99B', hs: 110 }) });

/* ---------- Pinterest pin ---------- */
add({ id: 'pin-calm-home', name: 'The calm home', size: 'pin', style: 'editorial', cats: ['real-estate'], tags: ['interiors', 'ideas', 'collage', 'reading', 'cushions'], brand: 'Hearth',
  build: use('mag', { photos: ['interiors#0', 'interiors#3', 'interiors#9'], kicker: '12 IDEAS · LIVING ROOMS', title: 'The Calm\nHome', body: 'Soft light, natural texture and\nless of everything else.', folio: 'HEARTH', accent: '#8A6F4D', bg: '#F3EEE6' }) });
add({ id: 'pin-pancakes', name: 'Recipe pin', size: 'pin', style: 'bold', cats: ['food'], tags: ['recipe', 'breakfast'], brand: 'Little Kitchen',
  build: use('split', { photo: 'food#3', panel: '#F7E9C8', ink: '#3B2A12', accent: '#C6532F', eyebrow: '15-MINUTE BREAKFAST', headline: 'Berry yoghurt\nparfait', body: 'Granola, Greek yoghurt and berries,\nready before the coffee is.', hf: 'Fraunces', hw: 700, hs: 92, cta: 'Get the recipe', url: 'littlekitchen.blog' }) });
add({ id: 'pin-escape-cover', name: 'Escape travel', size: 'pin', style: 'editorial', cats: ['travel'], tags: ['cover', 'guide'], brand: 'Escape',
  build: use('cover', { photo: 'travel-landscape#3', masthead: 'ESCAPE', issue: 'A TRAVEL JOURNAL', kicker: 'THE GUIDE', headline: 'The quiet coast\nof Portugal', deck: 'Where to stay, swim and eat.', accent: '#FFE1B3' }) });
add({ id: 'pin-garden-wedding', name: 'Garden wedding', size: 'pin', style: 'organic', cats: ['wedding'], tags: ['moodboard', 'botanical'], brand: 'Bloom & Vow',
  build: use('organic', { photo: 'wedding#2', eyebrow: 'BLOOM & VOW · MOODBOARD', headline: 'Garden wedding\ninspiration', body: 'Wildflowers, linen and long tables.', bg: '#F1EBE1', hit: true }) });
add({ id: 'pin-quote-sage', name: 'Quote, sage', size: 'pin', style: 'serif', cats: ['quote', 'wellness'], tags: ['typographic', 'green'], brand: 'Field Notes',
  build: use('quote', { bg: '#DDE3D3', ink: '#24321F', accent: '#6B7F5A', quote: 'Grow slowly.\nRoots first.', author: 'FIELD NOTES', brand: 'FIELDNOTES.JOURNAL', qs: 128, qit: true, qw: 400 }) });
add({ id: 'pin-evening-ritual', name: 'Evening ritual', size: 'pin', style: 'luxury', cats: ['beauty', 'wellness'], tags: ['skincare', 'routine'], brand: 'Maison Lune',
  build: use('gallery', { photo: 'product-beauty#8', brand: 'MAISON LUNE', headline: 'Your three-step\nevening ritual', sub: 'CLEANSE · RESTORE · REST', url: 'MAISONLUNE.COM', hs: 80, bg: '#EFE8DE' }) });
