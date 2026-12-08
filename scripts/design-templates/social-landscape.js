/* Landscape social sizes: Facebook post and cover, YouTube thumbnail, LinkedIn banner, X post and header; presentations. */
'use strict';
const { add } = require('./lib');
const A = Object.assign({}, require('./_arch'), require('./_arch2'));
const use = (arch, p) => (W, H) => A[arch](W, H, p);

/* ---------- Facebook post 1200 × 630 ---------- */
add({ id: 'fb-street-festival', name: 'Street festival', size: 'fb-post', style: 'bold', cats: ['event'], tags: ['community', 'summer'], brand: 'Old Town',
  build: use('split', { photo: 'events-celebration#0', panel: '#0E3B43', accent: '#FFB547', eyebrow: 'SAT 21 JUNE · OLD TOWN', headline: 'Summer street\nfestival', body: 'Live music, food stalls and late-night\nmarkets. Free for everyone.', cta: 'Add to calendar' }) });
add({ id: 'fb-season-sale', name: 'End of season sale', size: 'fb-post', style: 'retail', cats: ['sale', 'fashion'], tags: ['yellow', 'discount'], brand: 'Harlow & Finch',
  build: use('sale', { photo: 'fashion#10', bg: '#E8FF59', ink: '#111111', dark: '#111111', badgeBg: '#111111', badgeInk: '#E8FF59', brand: 'HARLOW & FINCH', word: 'SALE', offer: '30–70% OFF', dates: 'END OF SEASON · IN STORE & ONLINE', badge: 'LAST\nCHANCE' }) });
add({ id: 'fb-slow-mornings', name: 'Slow mornings café', size: 'fb-post', style: 'luxury', cats: ['food'], tags: ['coffee', 'minimal'], brand: 'Ember & Oak',
  build: use('gallery', { photo: 'drinks-coffee#0', brand: 'EMBER & OAK', headline: 'Slow mornings\nstart here', sub: 'OPEN DAILY FROM 7AM', url: 'EMBERANDOAK.CAFE', bg: '#F1EADF', hs: 70 }) });
add({ id: 'fb-workshop-corp', name: 'Free workshop', size: 'fb-post', style: 'corporate', cats: ['education', 'corporate', 'finance'], tags: ['webinar', 'small business'], brand: 'Ledgerly',
  build: use('corp', { photo: 'business-office#3', brand: 'Ledgerly', eyebrow: 'FREE WORKSHOP · 6 MARCH', headline: 'Budgeting for\nsmall teams', body: 'One practical hour with our finance\nleads. Templates included.', stats: [['60', 'Minutes'], ['Free', 'To join'], ['Live', 'Q&A']], accent: '#0F8A6C' }) });
add({ id: 'fb-homestead-cover', name: 'Homestead feature', size: 'fb-post', style: 'editorial', cats: ['real-estate'], tags: ['interiors', 'magazine'], brand: 'Homestead',
  build: use('cover', { photo: 'interiors#33', masthead: 'HOMESTEAD', issue: 'THE INTERIORS ISSUE', kicker: 'AT HOME WITH', headline: 'A country house,\ngently restored', deck: 'Bouclé, travertine and light.', panel: '#2A2520', accent: '#E3C9A0', hs: 56 }) });

/* ---------- Facebook cover 1640 × 624 ---------- */
add({ id: 'fbc-bakery', name: 'Bakery cover', size: 'fb-cover', style: 'serif', cats: ['food'], tags: ['bakery', 'warm'], brand: 'Crumb & Co',
  build: use('banner', { v: 'photo', photo: 'food#12', bg: '#3A2418', accent: '#F2B880', eyebrow: 'CRUMB & CO · BAKERY', headline: 'Baked fresh\nat dawn.', sub: 'Sourdough, pastries and good coffee · 12 Mill Lane', hf: 'Fraunces', hw: 600, hs: 84 }) });
add({ id: 'fbc-agency', name: 'Agency cover', size: 'fb-cover', style: 'tech', cats: ['corporate', 'tech'], tags: ['studio', 'dark', 'gradient'], brand: 'Parallel',
  build: use('banner', { v: 'type', shapes: ['glow', 'ring'], bg: '#0A0A14', accent: '#7C6CFF', eyebrow: 'PARALLEL · BRAND & PRODUCT STUDIO', headline: 'We build brands\npeople remember.', sub: 'Strategy, identity and digital products since 2014.', hs: 80 }) });
add({ id: 'fbc-gym', name: 'Gym cover', size: 'fb-cover', style: 'bold', cats: ['fitness'], tags: ['training', 'dark', 'running', 'athletic'], brand: 'Ironhouse',
  build: use('banner', { v: 'full', photo: 'wellness-fitness#2', bg: '#000000', accent: '#FF5A1F', eyebrow: 'IRONHOUSE · OPEN 24/7', headline: 'STRONGER\nEVERY DAY.', sub: 'Strength, conditioning and coaching for every level.', hf: 'Anton', hw: 400, hls: 0.01, hs: 96 }) });
add({ id: 'fbc-realtor', name: 'Estate agent cover', size: 'fb-cover', style: 'serif', cats: ['real-estate', 'luxury'], tags: ['property', 'green'], brand: 'Linden & Vale',
  build: use('banner', { v: 'photo', photo: 'real-estate#1', bg: '#1E2B26', accent: '#CDB892', eyebrow: 'LINDEN & VALE · PRIVATE OFFICE', headline: 'Finding homes worth\ncoming home to.', sub: 'Exceptional properties across London and the Cotswolds.', hf: 'Cormorant Garamond', hw: 600, hs: 84 }) });

/* ---------- YouTube thumbnail 1280 × 720 ---------- */
add({ id: 'yt-no-sugar', name: 'Challenge vlog', size: 'yt-thumb', style: 'bold', cats: ['wellness', 'personal'], tags: ['vlog', 'challenge', 'yellow', 'woman'], brand: '',
  build: use('thumb', { v: 'face', photo: 'portrait-lifestyle#0', headline: '30 days\nno sugar', highlight: 'RESULTS', badge: 'EP. 12' }) });
add({ id: 'yt-five-habits', name: 'Five habits', size: 'yt-thumb', style: 'minimal', cats: ['education', 'personal'], tags: ['list', 'tips', 'clean', 'reading'], brand: '',
  build: use('thumb', { v: 'clean', photo: 'product-tech#22', number: '5', headline: 'Habits of\nfocused people', sub: 'The science-backed list', accent: '#FF4D2E', panel: '#FFD9CF' }) });
add({ id: 'yt-market-signal', name: 'Market briefing', size: 'yt-thumb', style: 'tech', cats: ['finance', 'tech'], tags: ['stocks', 'dark', 'green', 'portrait', 'man'], brand: '',
  build: use('thumb', { v: 'dark', photo: 'portrait-business#14', headline: 'The market\nis sending', highlight: 'a signal', sub: 'WEEKLY BRIEFING', accent: '#22E07A' }) });
add({ id: 'yt-desk-setup', name: 'Desk setup tour', size: 'yt-thumb', style: 'playful', cats: ['tech'], tags: ['setup', 'blue'], brand: '',
  build: use('thumb', { v: 'face', photo: 'product-tech#28', headline: 'My desk\nsetup 2027', highlight: 'FULL TOUR', bg: '#7AD3FF', bg2: '#4F8CFF', pop: '#FF3B7F', badge: 'NEW' }) });
add({ id: 'yt-pasta-dinners', name: 'Recipe thumbnail', size: 'yt-thumb', style: 'bold', cats: ['food'], tags: ['recipe', 'cooking'], brand: '',
  build: use('thumb', { v: 'clean', photo: 'food#38', number: '15', headline: 'Minute power\nbowls', sub: 'Weeknight recipes, no stress', accent: '#E2572B', panel: '#F2C14E', bg: '#FBF6EC' }) });
add({ id: 'yt-iceland-vlog', name: 'Travel vlog', size: 'yt-thumb', style: 'minimal', cats: ['travel'], tags: ['vlog', 'cinematic'], brand: '',
  build: use('lifestyle', { photo: 'travel-landscape#4', brand: 'NORTHBOUND', eyebrow: 'TRAVEL FILM · EPISODE 04', headline: 'Iceland\nin winter', body: 'Ten days, one camper van and\nthe northern lights.', hs: 120, hf: 'Inter Tight', hw: 800 }) });

/* ---------- LinkedIn banner 1584 × 396 ---------- */
add({ id: 'lib-advisor', name: 'Advisor banner', size: 'li-banner', style: 'corporate', cats: ['corporate', 'personal'], tags: ['profile', 'navy'], brand: '',
  build: use('banner', { v: 'photo', photo: 'business-office#0', bg: '#0E1B3D', accent: '#8FB3FF', eyebrow: 'PRODUCT STRATEGY · ADVISORY', headline: 'Helping teams ship\nbetter products.', sub: 'Former VP Product · Speaker · Angel investor', hs: 76, textShare: 0.52 }) });
add({ id: 'lib-designer', name: 'Designer banner', size: 'li-banner', style: 'swiss', cats: ['personal', 'tech'], tags: ['profile', 'light'], brand: '',
  build: use('banner', { v: 'type', shapes: ['bars'], bg: '#F3F1EC', ink: '#111111', accent: '#E4322B', muted: '#4A4A4A', eyebrow: 'PRINCIPAL DESIGNER', headline: 'Design systems\nthat scale.', sub: 'Typography, components and the people behind them.', hs: 80 }) });
add({ id: 'lib-hiring', name: 'Hiring banner', size: 'li-banner', style: 'corporate', cats: ['hiring', 'corporate'], tags: ['careers', 'photo'], brand: 'Northwind',
  build: use('banner', { v: 'full', photo: 'business-office#1', bg: '#0B1530', accent: '#FFC94D', eyebrow: 'JOIN NORTHWIND', headline: 'We’re hiring across\nEngineering & Design.', sub: '24 open roles · Remote-friendly · northwind.com/careers', hs: 70 }) });
add({ id: 'lib-climate', name: 'Founder banner', size: 'li-banner', style: 'serif', cats: ['finance', 'personal'], tags: ['climate', 'green'], brand: 'Verdant',
  build: use('banner', { v: 'type', shapes: ['glow', 'glow'], bg: '#06231C', accent: '#3DDC97', eyebrow: 'FOUNDER · VERDANT CAPITAL', headline: 'Building the future\nof climate finance.', sub: 'Backing the companies that make clean energy ordinary.', hf: 'Newsreader', hw: 400, hs: 80 }) });

/* ---------- X post 1600 × 900 ---------- */
add({ id: 'xp-lumen-release', name: 'Release announcement', size: 'x-post', style: 'tech', cats: ['tech', 'launch'], tags: ['changelog', 'product'], brand: 'Lumen',
  build: use('tech', { photo: 'product-tech#9', chip: 'CHANGELOG · v3.0', headline: 'Lumen 3.0\nis here.', body: 'Faster search, shared spaces and a\nbrand new editor. Rolling out today.', cta: 'Read the notes', gradText: true }) });
add({ id: 'xp-work-report', name: 'Big number', size: 'x-post', style: 'swiss', cats: ['corporate', 'education'], tags: ['statistic', 'report'], brand: 'Fieldnote',
  build: use('swiss', { photo: 'business-office#4', big: '87%', bigW: 1.9, label: 'THE 2027 WORK REPORT', title: 'of teams want\nfewer meetings.', body: 'We asked 6,000 people how they work.\nThe full report is free to read.', accent: '#1E4BFF' }) });
add({ id: 'xp-quote-warm', name: 'Quote, warm', size: 'x-post', style: 'serif', cats: ['quote', 'personal'], tags: ['typographic', 'orange'], brand: 'Studio Notes',
  build: use('quote', { bg: '#FFF4E6', ink: '#1B1B1B', accent: '#FF5A1F', quote: 'Make the important thing\nthe easy thing.', author: 'STUDIO NOTES · ON PRODUCT', brand: '@STUDIONOTES', qs: 76, qf: 'Fraunces', qw: 500 }) });
add({ id: 'xp-gallery-evening', name: 'Gallery evening', size: 'x-post', style: 'luxury', cats: ['event', 'luxury'], tags: ['art', 'invitation'], brand: 'Galerie Noir',
  build: use('noir', { photo: 'luxury-backdrop#0', brand: 'GALERIE NOIR', headline: 'An evening of\nart and wine', sub: 'PRIVATE VIEW · THURSDAY 9 OCTOBER · 7PM', cities: 'RUE DE SEINE · PARIS', hs: 82 }) });

/* ---------- X header 1500 × 500 ---------- */
add({ id: 'xh-essays', name: 'Writer header', size: 'x-header', style: 'serif', cats: ['personal', 'education'], tags: ['newsletter', 'green'], brand: '',
  build: use('banner', { v: 'photo', photo: 'nature-botanical#0', bg: '#1F2A24', accent: '#C9B98F', eyebrow: 'A WEEKLY NEWSLETTER', headline: 'Essays on craft, calm\nand good work.', sub: 'Every Sunday · 40,000 readers', hf: 'Newsreader', hw: 400, hit: true, hs: 78 }) });
add({ id: 'xh-studio', name: 'Studio header', size: 'x-header', style: 'brutalist', cats: ['corporate', 'personal'], tags: ['studio', 'acid'], brand: 'Halbe',
  build: use('banner', { v: 'type', shapes: ['ring', 'ring', 'ring'], bg: '#111111', accent: '#D7FF3A', eyebrow: 'HALBE — INDEPENDENT STUDIO', headline: 'Type, identity\n& motion. Berlin.', sub: 'Taking on new work for 2028.', hf: 'Space Grotesk', hs: 82 }) });
add({ id: 'xh-photographer', name: 'Photographer header', size: 'x-header', style: 'minimal', cats: ['travel', 'personal'], tags: ['landscape', 'photo', 'sunset', 'sky'], brand: '',
  build: use('banner', { v: 'full', photo: 'travel-landscape#5', bg: '#0C1218', accent: '#E8D5B0', eyebrow: 'LANDSCAPE PHOTOGRAPHY', headline: 'Light, land &\nlong exposures.', sub: 'Prints and workshops · Scotland & Norway', hf: 'Cormorant Garamond', hw: 500, hit: true, hs: 90 }) });

/* ---------- Presentation 1920 × 1080 ---------- */
add({ id: 'sl-annual-review', name: 'Annual review title', size: 'slide', style: 'luxury', cats: ['corporate', 'finance'], tags: ['title slide', 'board', 'dark', 'pavilion', 'columns'], brand: 'Northwind',
  build: use('noir', { photo: 'architecture#3', brand: 'NORTHWIND', headline: 'Annual Review\n2027', sub: 'BOARD PRESENTATION · 14 JANUARY 2028', cities: 'CONFIDENTIAL · FOR BOARD MEMBERS', hs: 110, hit: false, hf: 'Playfair Display', gold: '#C8B68E' }) });
add({ id: 'sl-agenda', name: 'Agenda, Swiss', size: 'slide', style: 'swiss', cats: ['corporate', 'education'], tags: ['agenda', 'grid', 'facade', 'concrete'], brand: '',
  build: use('swiss', { photo: 'architecture#0', big: '01', bigW: 1.2, label: 'AGENDA', title: 'Where we are,\nwhere we go next', body: '1. The year in numbers   2. Customers\n3. Product roadmap   4. Hiring plan', accent: '#E4322B' }) });
add({ id: 'sl-strategy', name: 'Strategy section', size: 'slide', style: 'corporate', cats: ['corporate'], tags: ['section', 'navy'], brand: '',
  build: use('split', { photo: 'business-office#2', panel: '#0E1B3D', accent: '#8FB3FF', eyebrow: 'SECTION 02', headline: 'Our strategy\nfor 2028', body: 'Three bets, one platform, and the\nteam to deliver them.', hs: 92 }) });
add({ id: 'sl-growth', name: 'Growth at a glance', size: 'slide', style: 'corporate', cats: ['corporate', 'finance'], tags: ['numbers', 'kpi'], brand: 'Meridian',
  build: use('corp', { photo: 'portrait-business#30', brand: 'Meridian', eyebrow: 'FY2027 HIGHLIGHTS', headline: 'Growth at\na glance', body: 'Every region grew. Retention reached\nan all-time high.', stats: [['+34%', 'Revenue'], ['96%', 'Retention'], ['12', 'New markets']], hs: 84 }) });
add({ id: 'sl-product-intro', name: 'Product introduction', size: 'slide', style: 'tech', cats: ['tech', 'launch'], tags: ['keynote', 'dark'], brand: 'Lumen',
  build: use('tech', { photo: 'product-tech#1', chip: 'KEYNOTE 2027', headline: 'Introducing\nLumen Pro', body: 'Everything your team knows, in one\nplace, answered in seconds.', cta: 'Available today', hs: 96, gradText: true }) });
add({ id: 'sl-brand-story', name: 'Brand story', size: 'slide', style: 'luxury', cats: ['luxury', 'corporate'], tags: ['brand book', 'ivory'], brand: 'Maison Ardent',
  build: use('gallery', { photo: 'interiors#4', brand: 'MAISON ARDENT', headline: 'A house built\non patience', sub: 'OUR STORY · 1958 – TODAY', url: 'BRAND BOOK · CHAPTER ONE', hs: 92, photoRight: true, photoShare: 0.52 }) });
add({ id: 'sl-quote', name: 'Quote slide', size: 'slide', style: 'serif', cats: ['quote', 'corporate'], tags: ['testimonial'], brand: '',
  build: use('quote', { bg: '#14213D', ink: '#F4F1EA', accent: '#F2C14E', quote: 'They didn’t just redesign our product.\nThey changed how we make decisions.', author: 'DANA REYES, COO, HARBOUR GROUP', brand: 'CLIENT STORIES', qs: 70, qf: 'Newsreader', qw: 400 }) });
add({ id: 'sl-case-study', name: 'Case study', size: 'slide', style: 'editorial', cats: ['corporate', 'travel'], tags: ['portfolio', 'collage', 'hotel', 'living room', 'bathroom', 'dining'], brand: '',
  build: use('mag', { photos: ['interiors#14', 'interiors#5', 'food#23'], kicker: 'CASE STUDY · HOSPITALITY', title: 'Harbour\nHotel', body: 'A new identity, website and guest\nexperience for a 1920s seafront hotel.\nBookings up 41% in the first year.', hs: 120 }) });
