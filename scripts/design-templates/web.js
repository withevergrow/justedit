/* Brand & web: logos, email headers, link banners (1200 × 628), medium rectangles, leaderboards. */
'use strict';
const { add, T, th, R, RR, E, LINE, FRAME, IMG, ICON, shape, lin, rad, rgba } = require('./lib');
const A = Object.assign({}, require('./_arch'), require('./_arch2'));
const use = (arch, p) => (W, H) => A[arch](W, H, p);

/* ---------- Logo 500 × 500 ---------- */
add({ id: 'logo-maison-seal', name: 'Monogram seal', size: 'logo', style: 'luxury', cats: ['luxury', 'fashion', 'beauty'], tags: ['monogram', 'emblem', 'gold'], brand: 'Maison Ardent',
  build: () => ({ bg: '#F4EFE6', layers: [
    E('ring-outer', 70, 70, 360, 360, null, { stroke: { width: 3, color: '#9C7A3C' }, name: 'Ring' }),
    E('ring-inner', 92, 92, 316, 316, null, { stroke: { width: 1, color: '#9C7A3C' }, name: 'Ring' }),
    T('monogram', 'A', 100, 138, 300, { s: 200, f: 'Bodoni Moda', wt: 400, it: true, c: '#1D1A16', al: 'center', lh: 1 }),
    T('brand', 'MAISON ARDENT', 60, 448, 380, { s: 20, f: 'Cinzel', wt: 600, c: '#1D1A16', al: 'center', ls: 0.4 }),
    T('est', 'PARIS · 1958', 100, 106, 300, { s: 11, f: 'Inter', wt: 600, c: '#9C7A3C', al: 'center', ls: 0.4 })
  ] }) });
add({ id: 'logo-halbe-wordmark', name: 'Swiss wordmark', size: 'logo', style: 'swiss', cats: ['corporate', 'personal'], tags: ['wordmark', 'minimal'], brand: 'Halbe',
  build: () => ({ bg: '#111111', layers: [
    T('wordmark', 'halbe', 40, 190, 420, { s: 140, f: 'Inter Tight', wt: 800, c: '#F4F2EE', al: 'center', lh: 1, ls: -0.06 }),
    E('dot', 398, 266, 30, 30, '#E4322B', { name: 'Dot' }),
    T('line', 'DESIGN STUDIO — BERLIN', 40, 370, 420, { s: 13, f: 'Inter', wt: 600, c: rgba('#F4F2EE', 0.6), al: 'center', ls: 0.3 })
  ] }) });
add({ id: 'logo-coffee-badge', name: 'Roastery badge', size: 'logo', style: 'retro', cats: ['food'], tags: ['badge', 'coffee', 'vintage'], brand: 'Ember & Oak',
  build: () => ({ bg: '#F3E6D2', layers: [
    E('badge', 50, 50, 400, 400, '#3B2416', { name: 'Badge' }),
    E('badge-ring', 70, 70, 360, 360, null, { stroke: { width: 2, color: '#E8B67A' }, name: 'Ring' }),
    ICON('icon', 'lucide:coffee', 210, 110, 80, '#E8B67A', { sw: 1.6 }),
    T('name', 'EMBER\n& OAK', 90, 196, 320, { s: 62, f: 'Shrikhand', wt: 400, c: '#F3E6D2', al: 'center', lh: 0.95 }),
    LINE('rule', 170, 340, 160, '#E8B67A', 2),
    T('sub', 'COFFEE ROASTERS', 90, 352, 320, { s: 15, f: 'Inter', wt: 700, c: '#E8B67A', al: 'center', ls: 0.3 }),
    T('est', 'EST. 2019', 90, 380, 320, { s: 12, f: 'Inter', wt: 600, c: rgba('#F3E6D2', 0.7), al: 'center', ls: 0.3 })
  ] }) });
add({ id: 'logo-lumen-mark', name: 'Tech app mark', size: 'logo', style: 'tech', cats: ['tech', 'launch'], tags: ['app icon', 'gradient'], brand: 'Lumen',
  build: () => ({ bg: '#FFFFFF', layers: [
    RR('tile', 150, 80, 200, 200, 52, lin(['#6C5CFF', '#18C8FF'], 45), { name: 'App tile', shadow: { color: 'rgba(108,92,255,.35)', blur: 40, x: 0, y: 18 } }),
    E('core', 205, 135, 90, 90, '#FFFFFF', { name: 'Mark' }),
    E('core-cut', 232, 135, 63, 63, lin(['#6C5CFF', '#18C8FF'], 45), { name: 'Mark' }),
    T('wordmark', 'lumen', 60, 318, 380, { s: 76, f: 'Geist', wt: 700, c: '#0B0D1A', al: 'center', lh: 1, ls: -0.04 })
  ] }) });
add({ id: 'logo-botanical', name: 'Botanical logo', size: 'logo', style: 'organic', cats: ['beauty', 'wellness'], tags: ['leaf', 'serif'], brand: 'Terre & Lys',
  build: () => ({ bg: '#EFE7DA', layers: [
    shape('blob', 'blob', 120, 70, 260, 240, '#D9CDB8', { name: 'Shape' }),
    ICON('leaf', 'lucide:sprout', 200, 120, 100, '#4E5D3F', { sw: 1.4 }),
    T('name', 'Terre & Lys', 40, 300, 420, { s: 66, f: 'Fraunces', wt: 400, it: true, c: '#2F3A2C', al: 'center', lh: 1 }),
    T('sub', 'BOTANICAL SKINCARE', 40, 384, 420, { s: 14, f: 'Inter', wt: 600, c: '#8A6F4D', al: 'center', ls: 0.34 })
  ] }) });
add({ id: 'logo-estate', name: 'Estate agency logo', size: 'logo', style: 'serif', cats: ['real-estate', 'luxury'], tags: ['house', 'classic'], brand: 'Linden & Vale',
  build: () => ({ bg: '#1E2B26', layers: [
    ICON('house', 'lucide:house', 205, 110, 90, '#CDB892', { sw: 1.2 }),
    LINE('rule-l', 100, 250, 110, '#CDB892', 1.5),
    LINE('rule-r', 290, 250, 110, '#CDB892', 1.5),
    shape('diamond', 'diamond', 242, 243, 16, 16, '#CDB892', { name: 'Ornament' }),
    T('name', 'LINDEN & VALE', 30, 284, 440, { s: 36, f: 'Cinzel', wt: 600, c: '#F2EEE6', al: 'center', ls: 0.14 }),
    T('sub', 'PRIVATE OFFICE · LONDON', 30, 342, 440, { s: 13, f: 'Inter', wt: 600, c: '#CDB892', al: 'center', ls: 0.34 })
  ] }) });

/* ---------- Email header 600 × 200 ---------- */
add({ id: 'em-maison-letter', name: 'Luxury newsletter', size: 'email-header', style: 'luxury', cats: ['luxury', 'fashion'], tags: ['newsletter', 'ivory'], brand: 'Maison Ardent',
  build: use('email', { photo: 'product-luxury#1', brand: 'MAISON ARDENT', headline: 'The Autumn Letter', sub: 'NEW ARRIVALS · PRIVATE APPOINTMENTS' }) });
add({ id: 'em-weekend-sale', name: 'Sale email', size: 'email-header', style: 'retail', cats: ['sale'], tags: ['discount', 'bold'], brand: 'Harlow & Finch',
  build: () => ({ bg: '#FF5A1F', layers: [
    T('brand', 'HARLOW & FINCH', 30, 22, 300, { s: 12, f: 'Inter', wt: 800, c: '#FFFFFF', ls: 0.24 }),
    T('word', 'WEEKEND SALE', 30, 48, 420, { s: 64, f: 'Anton', wt: 400, c: '#FFFFFF', lh: 1 }),
    T('offer', 'UP TO 50% OFF · ENDS SUNDAY', 30, 140, 400, { s: 15, f: 'Inter', wt: 800, c: '#111111', ls: 0.12 }),
    shape('burst', 'badge', 448, 30, 130, 130, '#111111', { params: { points: 16 }, name: 'Badge' }),
    T('badge-text', '50%\nOFF', 448, 66, 130, { s: 28, f: 'Anton', wt: 400, c: '#FFFFFF', al: 'center', lh: 1 })
  ] }) });
add({ id: 'em-cafe-news', name: 'Café newsletter', size: 'email-header', style: 'serif', cats: ['food'], tags: ['coffee', 'warm'], brand: 'Ember & Oak',
  build: use('email', { photo: 'drinks-coffee#4', bg: '#2B1D16', ink: '#F3E6D2', accent: '#E8B67A', brand: 'EMBER & OAK', brandFont: 'Inter', headline: 'This month at the roastery', hf: 'Fraunces', hw: 500, hs: 30, sub: 'NEW BEANS · LATTE ART CLASS · OPENING HOURS' }) });
add({ id: 'em-product-update', name: 'Product update', size: 'email-header', style: 'tech', cats: ['tech', 'launch'], tags: ['saas', 'changelog'], brand: 'Lumen',
  build: () => ({ bg: '#06081A', layers: [
    E('glow', 300, -220, 520, 520, rad([rgba('#6C5CFF', 0.6), rgba('#6C5CFF', 0)]), { name: 'Glow' }),
    E('glow-2', 420, 40, 300, 300, rad([rgba('#18C8FF', 0.4), rgba('#18C8FF', 0)]), { name: 'Glow' }),
    T('brand', 'lumen', 32, 30, 200, { s: 18, f: 'Geist', wt: 700, c: '#F5F7FF' }),
    T('headline', 'What’s new in November', 32, 74, 420, { s: 36, f: 'Geist', wt: 700, c: '#F5F7FF', ls: -0.03 }),
    T('sub', 'SHARED SPACES · FASTER SEARCH · 12 FIXES', 32, 150, 420, { s: 11, f: 'Inter', wt: 600, c: '#A3ABC7', ls: 0.2 })
  ] }) });

/* ---------- Link banner 1200 × 628 ---------- */
add({ id: 'og-article', name: 'Article share image', size: 'web-og', style: 'editorial', cats: ['education', 'personal'], tags: ['blog', 'link preview', 'fern', 'green'], brand: 'Field Journal',
  build: use('split', { photo: 'nature-botanical#3', panel: '#F4EFE6', ink: '#1D1A16', accent: '#9C4A2E', eyebrow: 'FIELD JOURNAL · ESSAY', headline: 'The case for\nslower gardens', body: 'Why the best gardens are the ones\nwe leave a little wild.', hf: 'Newsreader', hw: 500, hs: 64 }) });
add({ id: 'og-saas', name: 'Product share image', size: 'web-og', style: 'tech', cats: ['tech', 'launch'], tags: ['link preview', 'saas'], brand: 'Stackwise',
  build: use('tech', { photo: 'product-tech#12', chip: 'STACKWISE', headline: 'Deploy on Friday.\nSleep on Friday.', body: 'Previews, rollbacks and observability\nin one calm dashboard.', a1: '#3D5AFE', a2: '#00E0B8', hs: 80 }) });
add({ id: 'og-boutique', name: 'Shop share image', size: 'web-og', style: 'luxury', cats: ['fashion', 'luxury'], tags: ['link preview', 'shop'], brand: 'Atelier Sable',
  build: use('gallery', { photo: 'fashion#28', brand: 'ATELIER SABLE', headline: 'Made slowly,\nworn for years', sub: 'THE NEW COLLECTION', url: 'ATELIERSABLE.COM', hs: 66 }) });

/* ---------- Medium rectangle 300 × 250 ---------- */
add({ id: 'mrec-sale', name: 'Sale ad', size: 'web-mrec', style: 'retail', cats: ['sale', 'fashion'], tags: ['display ad'], brand: 'Harlow & Finch',
  build: use('mrec', { photo: 'fashion#17', bg: '#111111', accent: '#FFD23F', eyebrow: 'WEEKEND ONLY', headline: '50% off\nknitwear', cta: 'Shop now', brand: 'HARLOW & FINCH' }) });
add({ id: 'mrec-saas', name: 'Free trial ad', size: 'web-mrec', style: 'tech', cats: ['tech'], tags: ['display ad', 'trial'], brand: 'Lumen',
  build: () => ({ bg: '#06081A', layers: [
    E('glow', 80, -140, 340, 340, rad([rgba('#6C5CFF', 0.65), rgba('#6C5CFF', 0)]), { name: 'Glow' }),
    T('brand', 'lumen', 18, 18, 120, { s: 14, f: 'Geist', wt: 700, c: '#F5F7FF' }),
    T('headline', 'Your team’s\nsecond brain.', 18, 64, 264, { s: 32, f: 'Geist', wt: 700, c: '#F5F7FF', lh: 1.02, ls: -0.03 }),
    T('sub', 'Free for teams up to 10.', 18, 146, 264, { s: 13, f: 'Inter', wt: 500, c: '#A3ABC7' }),
    RR('cta-box', 18, 196, 140, 36, 18, lin(['#6C5CFF', '#18C8FF'], 0), { name: 'Button' }),
    T('cta', 'Start free', 18, 205, 140, { s: 13, f: 'Inter', wt: 700, c: '#FFFFFF', al: 'center' })
  ] }) });
add({ id: 'mrec-hotel', name: 'Hotel ad', size: 'web-mrec', style: 'luxury', cats: ['travel', 'luxury'], tags: ['display ad', 'hotel'], brand: 'Hôtel Marigold',
  build: use('mrec', { v: 'top', photo: 'travel-landscape#7', bg: '#F4EFE6', ink: '#1D1A16', accent: '#9C7A3C', ctaInk: '#FFFFFF', eyebrow: 'HÔTEL MARIGOLD · RIVIERA', headline: 'Three nights, one view', hf: 'Cormorant Garamond', hw: 600, hit: true, hs: 26, cta: 'Book' }) });

/* ---------- Leaderboard 728 × 90 ---------- */
add({ id: 'lb-webinar', name: 'Webinar leaderboard', size: 'web-leader', style: 'corporate', cats: ['event', 'corporate', 'education'], tags: ['display ad'], brand: 'Meridian',
  build: use('leader', { brand: 'MERIDIAN · LIVE WEBINAR', headline: 'The 2028 private markets outlook', cta: 'Register free', hs: 22 }) });
add({ id: 'lb-sale', name: 'Sale leaderboard', size: 'web-leader', style: 'retail', cats: ['sale'], tags: ['display ad'], brand: 'Volt Store',
  build: use('leader', { photo: 'product-tech#2', bg: '#D7FF3A', ink: '#0A0A0A', accent: '#0A0A0A', brand: 'VOLT STORE', headline: 'Black Friday: up to 60% off', hf: 'Anton', hw: 400, hs: 30, cta: 'SHOP DEALS', ctaBg: '#0A0A0A', ctaInk: '#D7FF3A', square: true }) });
add({ id: 'lb-travel', name: 'Travel leaderboard', size: 'web-leader', style: 'serif', cats: ['travel'], tags: ['display ad', 'hotel'], brand: 'Hôtel Marigold',
  build: use('leader', { photo: 'travel-landscape#8', bg: '#F4EFE6', ink: '#1D1A16', accent: '#9C7A3C', brand: 'HÔTEL MARIGOLD', headline: 'Summer on the Riviera, from €340', hf: 'Cormorant Garamond', hw: 600, hit: true, hs: 28, cta: 'Book now', ctaBg: '#1D1A16', ctaInk: '#F4EFE6' }) });
