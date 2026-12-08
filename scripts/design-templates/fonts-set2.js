/* Specimen templates for the second display set of JustEdit originals (tools/typefoundry/build_set2.py):
   one or two typographic designs per family, no photos, so each face carries the design. Brand names are invented. */
'use strict';
const { add, T, R, RR, E, LINE, FRAME, lin } = require('./lib');

/* ---------------------------------------------------------------- Orbitline */
add({ id: 'ig-orbitline-studio', name: 'Orbitline studio launch', size: 'ig-post', style: 'minimal', cats: ['launch', 'personal'], tags: ['geometric', 'circle', 'typographic', 'orbitline'], brand: 'Halo Studio',
  build: (W, H) => ({ bg: '#F3EFE7', layers: [
    E('ring', W * 0.18, H * 0.12, W * 0.64, W * 0.64, null, { stroke: { width: 3, color: '#1C1B22' }, name: 'Circle' }),
    E('sun', W * 0.62, H * 0.16, W * 0.16, W * 0.16, '#E2572B', { name: 'Sun' }),
    T('t1', 'light', 0, H * 0.25, W, { s: 210, f: 'Orbitline', wt: 100, c: '#1C1B22', al: 'center', lh: 1 }),
    T('t2', 'travels', 0, H * 0.43, W, { s: 210, f: 'Orbitline', wt: 900, c: '#1C1B22', al: 'center', lh: 1 }),
    T('t3', 'in circles', 0, H * 0.61, W, { s: 120, f: 'Orbitline', wt: 400, it: true, c: '#1C1B22', al: 'center', lh: 1 }),
    LINE('rule', W * 0.38, H * 0.84, W * 0.24, '#1C1B22', 2),
    T('t4', 'HALO STUDIO · NEW WORK 2027', 0, H * 0.87, W, { s: 26, f: 'Orbitline', wt: 700, c: '#1C1B22', al: 'center', ls: 0.24 })] }) });

add({ id: 'slide-orbitline-keynote', name: 'Orbitline keynote title', size: 'slide', style: 'corporate', cats: ['corporate', 'tech'], tags: ['keynote', 'geometric', 'orbitline'], brand: 'Northwind',
  build: (W, H) => ({ bg: '#101320', layers: [
    E('glow', W * 0.58, -H * 0.3, W * 0.62, W * 0.62, lin(['#3D5AFE', '#101320'], 120), { op: 0.55, name: 'Glow' }),
    T('k', 'NORTHWIND · ANNUAL KEYNOTE', W * 0.08, H * 0.18, W * 0.6, { s: 30, f: 'Orbitline', wt: 700, c: '#9FB1FF', ls: 0.22 }),
    T('h1', 'Every orbit', W * 0.08, H * 0.30, W * 0.84, { s: 190, f: 'Orbitline', wt: 300, c: '#FFFFFF', lh: 1 }),
    T('h2', 'starts here.', W * 0.08, H * 0.48, W * 0.84, { s: 190, f: 'Orbitline', wt: 900, c: '#FFFFFF', lh: 1 }),
    T('sub', 'What we built this year, and where we go next.', W * 0.08, H * 0.72, W * 0.7, { s: 44, f: 'Orbitline', wt: 400, c: '#C9D0E8' }),
    T('d', '14 MAY 2027', W * 0.08, H * 0.86, W * 0.4, { s: 28, f: 'Orbitline', wt: 700, c: '#9FB1FF', ls: 0.2 })] }) });

/* ---------------------------------------------------------------- Kantgrid */
add({ id: 'a4-kantgrid-symposium', name: 'Kantgrid design symposium', size: 'a4', style: 'swiss', cats: ['event', 'education'], tags: ['swiss', 'grid', 'grotesk', 'kantgrid'], brand: 'Forum Zeile',
  build: (W, H) => ({ bg: '#F4F2EE', layers: [
    R('red', 0, 0, W, H * 0.46, '#E1251B', { name: 'Field' }),
    T('n', '27', W * 0.06, H * 0.02, W * 0.9, { s: 900, f: 'Kantgrid', wt: 900, c: '#F4F2EE', lh: 1 }),
    T('h', 'Form\nfollows\nfunction.', W * 0.06, H * 0.50, W * 0.88, { s: 300, f: 'Kantgrid', wt: 700, c: '#141414', lh: 0.95 }),
    LINE('l1', W * 0.06, H * 0.84, W * 0.88, '#141414', 5),
    T('a', 'Design symposium\nForum Zeile', W * 0.06, H * 0.86, W * 0.42, { s: 70, f: 'Kantgrid', wt: 700, c: '#141414', lh: 1.1 }),
    T('b', '12–14 March 2027\nTalks · Studios · Prints', W * 0.52, H * 0.86, W * 0.42, { s: 70, f: 'Kantgrid', wt: 400, c: '#141414', lh: 1.1 })] }) });

add({ id: 'li-kantgrid-report', name: 'Kantgrid results post', size: 'li-post', style: 'corporate', cats: ['corporate', 'finance'], tags: ['numbers', 'report', 'grotesk', 'kantgrid'], brand: 'Meridian Partners',
  build: (W, H) => ({ bg: '#FFFFFF', layers: [
    T('e', 'MERIDIAN PARTNERS — Q3 2027', W * 0.08, H * 0.08, W * 0.84, { s: 30, f: 'Kantgrid', wt: 700, c: '#0E3B2E', ls: 0.12 }),
    T('n', '+28%', W * 0.07, H * 0.18, W * 0.86, { s: 360, f: 'Kantgrid', wt: 900, c: '#0E3B2E', lh: 1 }),
    T('h', 'Revenue growth across\nevery region we serve.', W * 0.08, H * 0.52, W * 0.84, { s: 70, f: 'Kantgrid', wt: 700, c: '#141414', lh: 1.1 }),
    LINE('l', W * 0.08, H * 0.76, W * 0.84, '#141414', 3),
    T('s1', '4.2M\ncustomers', W * 0.08, H * 0.79, W * 0.26, { s: 46, f: 'Kantgrid', wt: 400, c: '#141414', lh: 1.15 }),
    T('s2', '31\nmarkets', W * 0.37, H * 0.79, W * 0.26, { s: 46, f: 'Kantgrid', wt: 400, c: '#141414', lh: 1.15 }),
    T('s3', '9 years\nof growth', W * 0.66, H * 0.79, W * 0.26, { s: 46, f: 'Kantgrid', wt: 400, c: '#141414', lh: 1.15 })] }) });

/* ---------------------------------------------------------------- Pudgewell */
add({ id: 'ig-pudgewell-snacks', name: 'Pudgewell snack sticker', size: 'ig-post', style: 'playful', cats: ['food', 'launch'], tags: ['sticker', 'rounded', 'kids', 'pudgewell'], brand: 'Crunchy Bun',
  build: (W, H) => ({ bg: '#FFD84A', layers: [
    E('blob', W * 0.08, H * 0.16, W * 0.84, H * 0.62, '#FF8FB1', { name: 'Blob' }),
    T('s', 'YUMMY!', 0 + 12, H * 0.30 + 14, W, { s: 190, f: 'Pudgewell', wt: 900, c: '#2A1640', al: 'center', lh: 1, stroke: { width: 46, color: '#2A1640' }, name: 'Sticker shadow' }),
    T('f', 'YUMMY!', 0, H * 0.30, W, { s: 190, f: 'Pudgewell', wt: 900, c: '#FF5A3C', al: 'center', lh: 1, stroke: { width: 46, color: '#FFFFFF' } }),
    T('t', 'New crunchy buns,\nfresh every morning', 0, H * 0.56, W, { s: 54, f: 'Pudgewell', wt: 700, c: '#2A1640', al: 'center', lh: 1.15 }),
    RR('pill', W * 0.3, H * 0.84, W * 0.4, 84, 42, '#2A1640', { name: 'Button' }),
    T('b', 'Only £2.50', W * 0.3, H * 0.84 + 16, W * 0.4, { s: 42, f: 'Pudgewell', wt: 700, c: '#FFD84A', al: 'center', lh: 1.2 })] }) });

/* ---------------------------------------------------------------- Stiltline */
add({ id: 'story-stiltline-runway', name: 'Stiltline runway story', size: 'story', style: 'editorial', cats: ['fashion', 'event'], tags: ['tall', 'condensed', 'fashion', 'stiltline'], brand: 'Atelier Vane',
  build: (W, H) => ({ bg: '#C9F27B', layers: [
    T('a', 'TALL', 0, H * 0.06, W, { s: 700, f: 'Stiltline', wt: 700, c: '#121212', al: 'center', lh: 0.95 }),
    T('b', 'ORDERS', 0, H * 0.40, W, { s: 430, f: 'Stiltline', wt: 400, c: '#121212', al: 'center', lh: 0.95 }),
    T('c', 'Atelier Vane — the long silhouette', 0, H * 0.70, W, { s: 58, f: 'Stiltline', wt: 400, c: '#121212', al: 'center' }),
    LINE('l', W * 0.3, H * 0.78, W * 0.4, '#121212', 3),
    T('d', 'RUNWAY · 21 SEPT · 8 PM', 0, H * 0.80, W, { s: 64, f: 'Stiltline', wt: 700, c: '#121212', al: 'center', ls: 0.08 })] }) });

/* ---------------------------------------------------------------- Buttonhead */
add({ id: 'ig-buttonhead-bakery', name: 'Buttonhead bakery poster', size: 'ig-post', style: 'bold', cats: ['food', 'sale'], tags: ['black', 'chunky', 'bakery', 'buttonhead'], brand: 'Doughboy',
  build: (W, H) => ({ bg: '#F4EFE6', layers: [
    T('a', 'BIG\nBOLD\nBAKERY', W * 0.06, H * 0.08, W * 0.88, { s: 220, f: 'Buttonhead', wt: 900, c: '#E8432E', lh: 0.95 }),
    R('bar', W * 0.06, H * 0.74, W * 0.88, 6, '#1A1A1A'),
    T('b', 'Doughboy · open 7 till late', W * 0.06, H * 0.77, W * 0.6, { s: 40, f: 'Buttonhead', wt: 700, c: '#1A1A1A' }),
    E('dot', W * 0.72, H * 0.76, 190, 190, '#1A1A1A', { name: 'Badge' }),
    T('c', '2 FOR\n£5', W * 0.72, H * 0.76 + 46, 190, { s: 42, f: 'Buttonhead', wt: 700, c: '#F4EFE6', al: 'center', lh: 1.05 })] }) });

/* ---------------------------------------------------------------- Kerfline */
add({ id: 'a4-kerfline-retro-night', name: 'Kerfline retro night', size: 'a4', style: 'retro', cats: ['event', 'party'], tags: ['retro', '70s', 'poster', 'kerfline'], brand: 'Club Halcyon',
  build: (W, H) => ({ bg: '#B8241C', layers: [
    T('a', 'SUPER', W * 0.05, H * 0.05, W * 0.9, { s: 560, f: 'Kerfline', wt: 700, c: '#F9EBD3', lh: 0.95 }),
    T('b', 'RETRO', W * 0.05, H * 0.22, W * 0.9, { s: 560, f: 'Kerfline', wt: 700, c: '#F9EBD3', lh: 0.95 }),
    T('c', 'NIGHT', W * 0.05, H * 0.39, W * 0.9, { s: 560, f: 'Kerfline', wt: 700, c: '#F9EBD3', lh: 0.95 }),
    LINE('l', W * 0.05, H * 0.60, W * 0.9, '#F9EBD3', 8),
    T('d', 'Club Halcyon · Disco, funk and soul\nFriday 9 June · Doors 9 PM', W * 0.05, H * 0.63, W * 0.9, { s: 96, f: 'Kerfline', wt: 400, c: '#F9EBD3', lh: 1.15 }),
    T('e', 'ALL RECORDS ON VINYL', W * 0.05, H * 0.90, W * 0.9, { s: 70, f: 'Kerfline', wt: 400, c: '#F9EBD3', ls: 0.1 })] }) });

/* ---------------------------------------------------------------- Billbox */
add({ id: 'yt-billbox-matchday', name: 'Billbox matchday thumbnail', size: 'yt-thumb', style: 'bold', cats: ['fitness', 'event'], tags: ['sport', 'boxy', 'caps', 'billbox'], brand: 'Eastgate FC',
  build: (W, H) => ({ bg: '#E7261F', layers: [
    R('band', 0, H * 0.68, W, H * 0.32, '#0F7A3A', { name: 'Band' }),
    T('a', 'BIG STAGE', W * 0.04, H * 0.08, W * 0.92, { s: 250, f: 'Billbox', wt: 700, c: '#FFFFFF', lh: 1 }),
    T('b', 'NIGHT', W * 0.04, H * 0.38, W * 0.92, { s: 200, f: 'Billbox', wt: 400, c: '#FFFFFF', lh: 1 }),
    T('c', 'EASTGATE FC · FINAL · 19:45', W * 0.04, H * 0.76, W * 0.92, { s: 74, f: 'Billbox', wt: 400, c: '#FFFFFF', ls: 0.04 })] }) });

/* ---------------------------------------------------------------- Hewnblock */
add({ id: 'a4-hewnblock-film-night', name: 'Hewnblock film night', size: 'a4', style: 'retro', cats: ['event', 'party'], tags: ['woodcut', 'poster', 'film', 'hewnblock'], brand: 'Old Mill Cinema',
  build: (W, H) => ({ bg: '#E2622A', layers: [
    T('k', 'Good evening', 0, H * 0.06, W, { s: 130, f: 'Hewnblock', wt: 400, c: '#F3E3C8', al: 'center' }),
    T('a', 'MIDNIGHT\nPICTURE\nSHOW', 0, H * 0.14, W, { s: 380, f: 'Hewnblock', wt: 700, c: '#1B1612', al: 'center', lh: 1 }),
    E('moon', W * 0.36, H * 0.56, W * 0.28, W * 0.28, '#1B1612', { name: 'Moon' }),
    T('b', 'Old Mill Cinema · every Friday', 0, H * 0.80, W, { s: 110, f: 'Hewnblock', wt: 400, c: '#1B1612', al: 'center' }),
    T('c', 'DOORS 11 PM · £6', 0, H * 0.88, W, { s: 110, f: 'Hewnblock', wt: 700, c: '#F3E3C8', al: 'center' })] }) });

/* ---------------------------------------------------------------- Tessbit */
add({ id: 'ig-tessbit-arcade', name: 'Tessbit arcade night', size: 'ig-post', style: 'tech', cats: ['event', 'tech', 'party'], tags: ['pixel', 'gaming', '8-bit', 'tessbit'], brand: 'Pixel Pit',
  build: (W, H) => ({ bg: '#101014', layers: [
    FRAME('f', W * 0.05, H * 0.05, W * 0.9, H * 0.9, '#B6FF3B', 6),
    T('a', 'PLAYER 1', W * 0.1, H * 0.12, W * 0.8, { s: 70, f: 'Tessbit Mono', wt: 700, c: '#B6FF3B' }),
    T('b', 'READY', W * 0.1, H * 0.24, W * 0.8, { s: 210, f: 'Tessbit Mono', wt: 700, c: '#FFFFFF', lh: 1 }),
    T('c', 'Retro arcade night\nhigh score wins a crown', W * 0.1, H * 0.52, W * 0.8, { s: 48, f: 'Tessbit Mono', wt: 400, c: '#C8C8D0', lh: 1.3 }),
    T('d', '* SAT 20:00 @ PIXEL PIT_', W * 0.1, H * 0.80, W * 0.8, { s: 44, f: 'Tessbit Mono', wt: 400, c: '#B6FF3B' })] }) });

add({ id: 'fb-tessbit-departures', name: 'Tessbit departure board', size: 'fb-post', style: 'tech', cats: ['travel', 'event'], tags: ['dot matrix', 'led', 'travel', 'tessbit'], brand: 'Northline Rail',
  build: (W, H) => ({ bg: '#0B0B0D', layers: [
    T('h', 'NOW BOARDING', W * 0.05, H * 0.10, W * 0.9, { s: 96, f: 'Tessbit Dot', wt: 400, c: '#FFB21E' }),
    LINE('l', W * 0.05, H * 0.34, W * 0.9, '#2A2A30', 3),
    T('r1', '09:45  LISBON       GATE 12', W * 0.05, H * 0.40, W * 0.9, { s: 52, f: 'Tessbit Dot', wt: 400, c: '#FFB21E' }),
    T('r2', '10:10  COPENHAGEN   GATE 04', W * 0.05, H * 0.56, W * 0.9, { s: 52, f: 'Tessbit Dot', wt: 400, c: '#FFB21E' }),
    T('r3', '10:35  MARRAKESH    DELAYED', W * 0.05, H * 0.72, W * 0.9, { s: 52, f: 'Tessbit Dot', wt: 400, c: '#FF5A4E' })] }) });
