/* Shape posters: eight poster and social designs that pair real cut-out people from the stock library with shapes drawn
   by the shape engine (assets/js/le-shapes.js, LE.shapes; docs/SHAPES.md). Each design is an ordinary gallery template
   (Design → Templates): every shape is an `svg` layer holding the engine's clean SVG, every person a photo slot
   ("stock:people-photo#n", the cut-outs listed in assets/data/stock-local.json), every word
   live text in a font the studio ships. Names, places and offers are invented.

   Two uses:
     require('./shape-posters').register(L)   adds the eight templates to the gallery list (scripts/design-templates/shape-posters.js
                                              does this, so scripts/build-design-templates.js picks them up)
     node scripts/gen-media/shape-posters.js  rebuilds the gallery (build-design-templates.js, which also writes the catalog),
                                              draws the gallery thumbnails of these eight (render-template-previews.js --only),
                                              then renders each design through the studio's own engine in headless Chromium:
                                                assets/photos/shapes/posters/<id>.webp      1080 wide
                                                assets/photos/shapes/posters/<id>-540.webp  540 wide
                                              and writes assets/data/shapes/posters.json for the landing page.
       --no-build      skip the gallery rebuild (render only)
       --only=id,id    render only these */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');

/* The shape engine in its own context, so loading it never touches this process's globals. */
let ENGINE = null;
function shapes() {
  if (ENGINE) return ENGINE;
  const box = { window: {} };
  box.window.window = box.window;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'assets/js/le-shapes.js'), 'utf8'), box, { filename: 'le-shapes.js' });
  ENGINE = box.window.LE.shapes;
  return ENGINE;
}
/* One engine drawing: { svg, aspect } (aspect = width / height of its viewBox). */
function draw(family, p, seed, style) {
  const S = shapes();
  const markup = S.svg(S.spec(family, { p, seed, style }));
  const vb = /viewBox="([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+)"/.exec(markup);
  if (!vb) throw new Error('shape ' + family + ' has no viewBox');
  if (markup.length > 195000) throw new Error('shape ' + family + ' is ' + markup.length + ' characters (studio keeps svg layers up to 200 KB)');
  return { svg: markup, aspect: Number(vb[3]) / Number(vb[4]), family };
}
const rr = (n) => Math.round(n * 100) / 100;
/* Places a drawing as an svg layer. Its box keeps the drawing's own proportions (the studio stretches an svg to its box).
   at: { x, y, w } top-left and width; { cx, cy, w } centred; or { cover: [x, y, w, h] } covering that box, centred. */
function SHP(id, name, d, at, o) {
  o = o || {};
  let w, h, x, y;
  if (at.cover) {
    const [bx, by, bw, bh] = at.cover;
    if (bw / bh > d.aspect) { w = bw; h = bw / d.aspect; } else { h = bh; w = bh * d.aspect; }
    x = bx + (bw - w) / 2; y = by + (bh - h) / 2;
  } else {
    w = at.w; h = w / d.aspect;
    x = at.cx != null ? at.cx - w / 2 : at.x;
    y = at.cy != null ? at.cy - h / 2 : at.bottom != null ? at.bottom - h : at.y;
  }
  const l = { id, name, type: 'svg', svg: d.svg, x: rr(x), y: rr(y), w: rr(w), h: rr(h) };
  if (o.rot) l.rotation = o.rot;
  if (o.op != null) l.opacity = o.op;
  if (o.blend) l.blend = o.blend;
  if (o.lock) l.locked = true;
  return l;
}

/* The eight designs. `families` lists the shape families each one uses (for posters.json). */
const DESIGNS = [];
function register(L) {
  const B = require('../design-templates/_banner-lib');
  const { T, R, RR, E } = L;
  const CUT = B.CUT;
  const P = (n) => 'people-photo-' + n;
  const SH = (c, blur, y) => ({ color: c, blur, x: 0, y: y == null ? blur * 0.3 : y });
  const add = (t, kind, families) => {
    t.ownPhotos = true;
    t.tags = Array.from(new Set((t.tags || []).concat(['shapes', 'shape poster', 'generative', 'cut-out', 'geometric'])));
    DESIGNS.push({ id: t.id, title: t.name, kind, size: t.size, families });
    return L.add(t);
  };

  /* ================= 1. Event poster: Bauhaus tile grid, a speaker breaking out of it ================= */
  add({ id: 'shp-bauhaus-talks', name: 'Bauhaus week talks poster', size: 'ig-portrait', style: 'swiss', cats: ['event', 'education'], brand: 'Kunsthalle Nord',
    tags: ['event poster', 'bauhaus', 'tiles', 'grid', 'talk', 'conference', 'design week', 'speaker', 'cobalt', 'blue', 'yellow', 'microphone'],
    build: (W, H) => {
      const grid = draw('tiles', { cols: 5, rows: 4, set: 'bauhaus', density: 0.92, big: 0.3, backs: 0.4, gap: 0 }, 19, { palette: 'cobalt', bgOn: true });
      const sun = draw('squircle', { n: 2, aspect: 1, rotate: 0 }, 1, { palette: 'cobalt', fill: 'solid', colors: ['#F2C14E', '#0A1640', '#7C95FF', '#FFFFFF'] });
      /* The speaker fills three of the five tile columns exactly, on a plain block: the photo's cut sides fall on the
         block's edges, and her head breaks out above the grid into the headline's space. */
      const gy = H - W / grid.aspect, cell = W / 5, pw = cell * 3, px = W - pw;
      return { bg: '#F4EFE6', layers: [
        SHP('grid', 'Bauhaus tiles', grid, { x: 0, y: gy, w: W }, { lock: true }),
        R('block', px, gy, pw, H - gy, '#1A3DB8', { name: 'Tile block' }),
        SHP('sun', 'Sun disc', sun, { cx: px + pw / 2 + 10, cy: gy + 10, w: 500 }),
        CUT('photo', P(64), px, 0, pw * 1210 / 853, { bottom: H }),
        T('kicker', 'BAUHAUS WEEK  ·  14—16 MARCH', 64, 60, 620, { s: 25, f: 'Inter Tight', wt: 800, c: '#1A3DB8', ls: 0.16 }),
        T('h1', 'FORM\nHAS A\nVOICE.', 60, 112, 520, { s: 116, f: 'Archivo Black', c: '#0A1640', lh: 0.92 }),
        R('info-bg', 0, H - 230, px, 230, '#0A1640', { name: 'Info panel' }),
        T('info', 'Twelve talks, four\nworkshops and a\nnight market.', 40, H - 202, px - 70, { s: 30, f: 'Inter Tight', wt: 700, c: '#FFFFFF', lh: 1.18 }),
        T('where', 'Kunsthalle Nord · free entry', 40, H - 74, px - 60, { s: 21, f: 'Inter Tight', wt: 600, c: '#F2C14E', ls: 0.02 })] };
    } }, 'Event poster', ['tiles', 'squircle']);

  /* ================= 2. Wellness: a sunflower of dots, a painter, a soft serif ================= */
  add({ id: 'shp-paint-unwind', name: 'Paint and unwind art class', size: 'ig-portrait', style: 'serif', cats: ['wellness', 'event'], brand: 'Slow Studio',
    tags: ['wellness', 'art class', 'workshop', 'painting', 'sunflower', 'phyllotaxis', 'dots', 'warm', 'orange', 'serif', 'weekend'],
    build: (W, H) => {
      const sunflower = draw('phyllotaxis', { count: 620, angle: 137.5, size: 0.95, growth: 0.55, bands: 'spiral' }, 5,
        { palette: 'sorbet', fill: 'palette', colors: ['#E8833A', '#F2B84B', '#C8553D', '#F7CF8A'] });
      const petals = draw('flower', { petals: 12, depth: 0.42, soft: 1.6, layers: 1, centre: 0 }, 3, { palette: 'clay', fill: 'solid', colors: ['#FFFFFF', '#C8553D', '#F2A65A', '#5A8F8B'] });
      const bud = draw('flower', { petals: 5, depth: 0.55, soft: 1.1, layers: 2, centre: 0.16 }, 3, { palette: 'clay', fill: 'palette', colors: ['#5A8F8B', '#86B3AE', '#F2B84B', '#F2B84B'] });
      return { bg: '#F7EDE0', layers: [
        SHP('halo', 'Petal halo', petals, { cx: 680, cy: 820, w: 900 }, { op: 0.9 }),
        SHP('sunflower', 'Sunflower dots', sunflower, { cx: 680, cy: 820, w: 790 }),
        CUT('photo', P(58), 0, 0, 890, { cx: 700, bottom: H, shadow: SH('rgba(80,40,20,0.22)', 36, 8) }),
        T('kicker', 'SLOW STUDIO  ·  SUNDAY 10 AM', 64, 70, 700, { s: 24, f: 'Inter Tight', wt: 700, c: '#8C3B2E', ls: 0.18 }),
        T('h1', 'Paint &\nunwind', 58, 108, 640, { s: 132, f: 'Fraunces', wt: 600, it: true, c: '#3B2A2D', lh: 0.94 }),
        T('sub', 'A gentle, messy art class.\nNo skills needed,\ntea included.', 64, 372, 420, { s: 29, f: 'Inter', wt: 500, c: '#5B4547', lh: 1.35 }),
        SHP('bud', 'Flower', bud, { cx: 140, cy: 1080, w: 150 }, { rot: -12 }),
        RR('cta-bg', 64, H - 120, 330, 70, 35, '#3B2A2D', { name: 'Button' }),
        T('cta', 'Book a seat · £24', 64, H - 120 + 19, 330, { s: 26, f: 'Inter', wt: 700, c: '#FFFFFF', al: 'center' })] };
    } }, 'Workshop poster', ['phyllotaxis', 'flower']);

  /* ================= 3. Product launch: a big squircle, the person rising out of it, a scalloped NEW badge ================= */
  add({ id: 'shp-squircle-launch', name: 'Squircle app launch post', size: 'ig-post', style: 'playful', cats: ['launch', 'tech'], brand: 'Pocket',
    tags: ['product launch', 'app', 'new', 'squircle', 'superellipse', 'badge', 'scallop', 'phone', 'purple', 'coral', 'announcement'],
    build: (W, H) => {
      const sq = draw('squircle', { n: 4.2, aspect: 1, rotate: 0 }, 1, { palette: 'sorbet', fill: 'linear', angle: 160, colors: ['#6C4CF5', '#FF6F6F', '#FF8F6B', '#FFB84D'] });
      const ring = draw('squircle', { n: 4.2, aspect: 1, rotate: 0 }, 1, { palette: 'sorbet', fill: 'none', strokeOn: true, stroke: '#6C4CF5', sw: 5 });
      const badge = draw('flower', { petals: 18, depth: 0.12, soft: 1.4, layers: 1, centre: 0 }, 2, { palette: 'sorbet', fill: 'solid', colors: ['#FFB84D', '#6C4CF5', '#FF6F6F', '#22B8A7'] });
      const star = draw('star', { points: 4, inner: 0.3, round: 0.3, twist: 0 }, 1, { palette: 'sorbet', fill: 'solid', colors: ['#22B8A7', '#6C4CF5', '#FF6F6F', '#FFB84D'] });
      return { bg: '#FFF3EE', layers: [
        SHP('ring', 'Squircle outline', ring, { x: 496, y: 262, w: 600 }),
        SHP('frame', 'Squircle', sq, { x: 468, y: 236, w: 600 }),
        CUT('photo', P(74), 0, 0, 900, { cx: 790, bottom: H + 64, flipX: true, shadow: SH('rgba(60,30,120,0.28)', 40, 12) }),
        SHP('badge', 'NEW badge', badge, { cx: 950, cy: 150, w: 200 }, { rot: 8 }),
        T('badge-t', 'NEW', 950 - 100, 150 - 34, 200, { s: 56, f: 'Archivo Black', c: '#2A1B4A', al: 'center', rot: 8 }),
        T('kicker', 'INTRODUCING', 64, 92, 360, { s: 24, f: 'Inter Tight', wt: 800, c: '#6C4CF5', ls: 0.22 }),
        T('h1', 'Pocket\nStudio', 58, 130, 400, { s: 104, f: 'Unbounded', wt: 800, c: '#2A1B4A', lh: 0.98 }),
        T('sub', 'Edit a photo in one\ntap. Share it in two.', 64, 372, 360, { s: 30, f: 'Inter', wt: 500, c: '#4A3F63', lh: 1.32 }),
        RR('cta-bg', 64, 500, 260, 70, 35, '#2A1B4A', { name: 'Button' }),
        T('cta', 'Get it free', 64, 519, 260, { s: 26, f: 'Inter', wt: 700, c: '#FFFFFF', al: 'center' }),
        SHP('spark', 'Sparkle', star, { cx: 380, cy: 760, w: 90 }),
        SHP('spark2', 'Sparkle', star, { cx: 300, cy: 860, w: 46 })] };
    } }, 'Product launch', ['squircle', 'flower', 'star']);

  /* ================= 4. Travel story: contour lines, a photographer, little rose curves ================= */
  add({ id: 'shp-contour-travel', name: 'Contour field notes travel story', size: 'story', style: 'editorial', cats: ['travel'], brand: 'Field Notes',
    tags: ['travel', 'story', 'photo walk', 'topographic', 'contour', 'map', 'outdoors', 'trip', 'green', 'moss', 'camera', 'photographer'],
    build: (W, H) => {
      const topo = draw('topo', { levels: 16, scale: 1.4, detail: 3, shape: 'square' }, 17, { palette: 'moss', fill: 'none', strokeOn: true, stroke: '#9DB37A', sw: 2.2 });
      const rose = draw('rose', { n: 5, d: 3, offset: 0 }, 1, { palette: 'moss', fill: 'solid', colors: ['#D7A13F', '#2F4B26', '#86A35A', '#8C3B2E'] });
      const rose2 = draw('rose', { n: 4, d: 1, offset: 0.2 }, 1, { palette: 'moss', fill: 'solid', colors: ['#8C3B2E', '#2F4B26', '#86A35A', '#D7A13F'] });
      return { bg: '#EFEBE0', layers: [
        SHP('topo', 'Contour lines', topo, { cover: [0, 0, W, H] }, { lock: true }),
        E('sun', 640 - 330, 1010, 660, 660, '#D7A13F', { name: 'Disc' }),
        CUT('photo', P(57), 0, 0, 1060, { cx: 650, bottom: H, crop: { x0: 0, x1: 1, y0: 0, y1: 0.93 }, shadow: SH('rgba(30,45,20,0.3)', 40, 10) }),
        T('kicker', 'FIELD NOTES  ·  ISSUE 07', 72, 120, 700, { s: 28, f: 'Inter Tight', wt: 800, c: '#2F4B26', ls: 0.2 }),
        T('h1', 'Walk the\nedge of\nthe map', 66, 170, 900, { s: 150, f: 'Fraunces', wt: 900, c: '#2F4B26', lh: 0.92 }),
        T('sub', 'Five days, eight seats, one camera\neach: a slow photo walk across the\nFaroe Islands.', 72, 680, 560, { s: 32, f: 'Inter', wt: 500, c: '#3E4A33', lh: 1.38 }),
        SHP('rose', 'Rose curve', rose, { cx: 930, cy: 560, w: 150 }, { rot: 10 }),
        SHP('rose2', 'Rose curve', rose2, { cx: 860, cy: 690, w: 70 }),
        RR('date-bg', 72, H - 250, 560, 150, 24, '#2F4B26', { name: 'Date panel', shadow: SH('rgba(20,30,10,0.25)', 30, 8) }),
        T('date', '12—17 JUNE 2027', 104, H - 226, 500, { s: 44, f: 'Archivo Black', c: '#F2E6C8' }),
        T('cta', 'Swipe up to save a seat', 104, H - 160, 500, { s: 28, f: 'Inter', wt: 600, c: '#D7A13F' })] };
    } }, 'Travel story', ['topo', 'rose']);

  /* ================= 5. Music night: harmonograph and spirograph line art behind a portrait ================= */
  add({ id: 'shp-pendulum-night', name: 'Pendulum music night flyer', size: 'ig-portrait', style: 'bold', cats: ['party', 'event'], brand: 'Room 4',
    tags: ['music', 'club night', 'dj', 'flyer', 'harmonograph', 'spirograph', 'line art', 'night', 'neon', 'purple', 'pink', 'headphones'],
    build: (W, H) => {
      const harmo = draw('harmonograph', { ratio: '3:2', detune: 0.004, damping: 0.0035, phase: 70 }, 4, { palette: 'neon', fill: 'none', strokeOn: true, stroke: '#B48CFF', sw: 1.5 });
      const spiro = draw('spiro', { ring: 96, wheel: 36, pen: 0.85, mode: 'in' }, 1, { palette: 'neon', fill: 'none', strokeOn: true, stroke: '#FF5FD0', sw: 2.2 });
      const spiro2 = draw('spiro', { ring: 60, wheel: 24, pen: 0.9, mode: 'out' }, 1, { palette: 'neon', fill: 'none', strokeOn: true, stroke: '#2FF0DC', sw: 2.4 });
      return { bg: '#0F1024', layers: [
        E('glow', 40, 60, 1000, 1000, { type: 'radial', colors: ['rgba(108,76,245,0.55)', 'rgba(15,16,36,0)'] }, { name: 'Glow' }),
        SHP('harmo', 'Harmonograph', harmo, { cx: 560, cy: 600, w: 1040 }),
        E('disc', 560 - 290, 600 - 290, 580, 580, { type: 'linear', colors: ['#FF5FD0', '#6C4CF5'], angle: 135 }, { name: 'Disc' }),
        SHP('spiro', 'Spirograph', spiro, { cx: 560, cy: 600, w: 700 }, { op: 0.85 }),
        /* the portrait dissolves into the night at its edges (a soft radial layer mask), so the cut shoulders never show */
        Object.assign(CUT('photo', P(69), 0, 0, 880, { cx: 560, bottom: H - 200, crop: { x0: 0, x1: 1, y0: 0, y1: 0.9 } }),
          { layerMask: { on: true, invert: false, parts: [{ kind: 'radial', mode: 'add', cx: 0.5, cy: 0.36, rx: 0.56, ry: 0.68, feather: 0.42 }] } }),
        SHP('spiro2', 'Spirograph', spiro2, { cx: 950, cy: 150, w: 150 }),
        T('kicker', 'ROOM 4 PRESENTS', 64, 64, 600, { s: 26, f: 'Inter Tight', wt: 800, c: '#2FF0DC', ls: 0.22 }),
        T('h1', 'DEEP\nHOURS', 58, 118, 600, { s: 170, f: 'Anton', c: '#F5EFE3', lh: 0.92 }),
        T('lineup', 'MIRA VOSS  ·  KAITO  ·  LOW TIDE', 0, H - 190, W, { s: 40, f: 'Anton', c: '#F5EFE3', al: 'center', ls: 0.04 }),
        T('when', 'FRI 21 FEB  ·  22:00 TILL LATE  ·  ROOM 4, DOCK STREET', 0, H - 124, W, { s: 24, f: 'Inter Tight', wt: 700, c: '#FF5FD0', al: 'center', ls: 0.12 }),
        T('tix', 'Tickets £12 at the door', 0, H - 80, W, { s: 22, f: 'Inter', wt: 500, c: '#B9B3D6', al: 'center' })] };
    } }, 'Music flyer', ['harmonograph', 'spiro']);

  /* ================= 6. Food promo: Voronoi pebbles, an organic blob, the chef ================= */
  add({ id: 'shp-pebble-supper', name: 'Pebble supper club menu post', size: 'ig-post', style: 'organic', cats: ['food', 'event'], brand: 'Ember & Leek',
    tags: ['menu', 'supper club', 'chef', 'restaurant', 'tasting menu', 'voronoi', 'pebbles', 'blob', 'organic', 'terracotta', 'food promo'],
    build: (W, H) => {
      const pebbles = draw('voronoi', { cells: 44, gap: 14, round: 1, relax: 4, shape: 'square' }, 9, { palette: 'clay', fill: 'palette', colors: ['#D46A4F', '#B9472F', '#DE7E60', '#C65A40'] });
      const blob = draw('blob', { points: 7, wobble: 0.35, layers: 1, stretch: 0.9 }, 12, { palette: 'clay', fill: 'solid', colors: ['#F2A65A', '#2D3047', '#F2A65A', '#5A8F8B'] });
      const leaf = draw('blob', { points: 5, wobble: 0.5, layers: 1, stretch: 0.6 }, 4, { palette: 'clay', fill: 'solid', colors: ['#5A8F8B', '#2D3047', '#F2A65A', '#C8553D'] });
      /* Right half: a terracotta block paved with pebbles. The chef's photo is exactly the block's width, so its cut
         sides fall on the block's edge and the page edge. */
      const bx = W / 2, cw = W - bx;
      return { bg: '#F4EADB', layers: [
        R('block', bx, 0, cw, H, '#C8553D', { name: 'Block' }),
        SHP('pebbles', 'Voronoi pebbles', pebbles, { x: bx, y: 0, w: H }, { lock: true }),
        SHP('blob', 'Blob', blob, { cx: bx + cw / 2, cy: 470, w: 470 }),
        SHP('leaf', 'Blob accent', leaf, { cx: 980, cy: 200, w: 120 }, { rot: 20 }),
        CUT('photo', P(67), bx, 0, cw * 1238 / 942, { bottom: H }),
        T('kicker', 'EMBER & LEEK SUPPER CLUB', 64, 72, 520, { s: 22, f: 'Inter Tight', wt: 800, c: '#C8553D', ls: 0.18 }),
        T('h1', 'Sunday\nsupper', 60, 108, 520, { s: 104, f: 'Young Serif', c: '#2D3047', lh: 0.98 }),
        R('rule', 64, 340, 64, 4, '#C8553D', { name: 'Rule' }),
        T('menu', 'Charred leeks, hazelnut\nWild garlic gnocchi\nSlow lamb, salsa verde\nRhubarb & custard tart', 64, 372, 460, { s: 30, f: 'Inter', wt: 500, c: '#2D3047', lh: 1.6 }),
        T('price', 'Six courses · £38', 64, 610, 460, { s: 34, f: 'Young Serif', c: '#C8553D' }),
        RR('cta-bg', 64, 900, 300, 70, 35, '#2D3047', { name: 'Button' }),
        T('cta', 'Book a table', 64, 919, 300, { s: 26, f: 'Inter', wt: 700, c: '#FFFFFF', al: 'center' }),
        T('when', 'Every Sunday · 7 pm', 64, 990, 460, { s: 24, f: 'Inter', wt: 500, c: '#6B5A4E' })] };
    } }, 'Menu promo', ['voronoi', 'blob']);

  /* ================= 7. App promo: wave interference bands, a metaball blob, a support agent ================= */
  add({ id: 'shp-wave-app', name: 'Wave interference app promo', size: 'ig-portrait', style: 'tech', cats: ['tech', 'launch'], brand: 'Hello Desk',
    tags: ['app promo', 'support', 'customer service', 'saas', 'tech', 'interference', 'waves', 'metaballs', 'blob', 'blue', 'headset', 'ad'],
    build: (W, H) => {
      const waves = draw('interference', { sources: 2, wave: 0.16, spacing: 0.5, shape: 'square' }, 3, { palette: 'cobalt', fill: 'solid', colors: ['#D7DEFF', '#0A1640', '#7C95FF', '#F2C14E'] });
      const goo = draw('metaballs', { balls: 6, size: 1, spread: 0.55, goo: 1.2 }, 8, { palette: 'cobalt', fill: 'solid', colors: ['#3D5BFF', '#0A1640', '#7C95FF', '#F2C14E'] });
      const dot = draw('metaballs', { balls: 3, size: 0.9, spread: 0.4, goo: 1.2 }, 2, { palette: 'cobalt', fill: 'solid', colors: ['#F2C14E', '#0A1640', '#7C95FF', '#F2C14E'] });
      /* The metaball melts into a block of the same blue that starts exactly at the photo's left side, so her cut
         shoulder lies on the block's edge. */
      const ph = 900, pw = ph * 760 / 1102, px = W - pw - 40;
      return { bg: '#F2F4FF', layers: [
        SHP('waves', 'Wave interference', waves, { cover: [0, 0, W, H] }, { lock: true }),
        SHP('goo', 'Metaballs', goo, { cx: px + pw / 2 + 10, cy: 740, w: 680 }),
        R('block', px, 960, W - px, H - 960, '#3D5BFF', { name: 'Block' }),
        CUT('photo', P(61), px, 0, ph, { bottom: H }),
        SHP('dot', 'Metaball accent', dot, { cx: 960, cy: 470, w: 130 }),
        T('kicker', 'HELLO DESK  ·  FOR SMALL TEAMS', 64, 72, 700, { s: 24, f: 'Inter Tight', wt: 800, c: '#3D5BFF', ls: 0.18 }),
        T('h1', 'Help that\npicks up.', 60, 108, 760, { s: 112, f: 'Space Grotesk', wt: 700, c: '#0A1640', lh: 0.96 }),
        T('sub', 'Every chat, call and email in one\ninbox. Answered in under a minute.', 64, 350, 600, { s: 30, f: 'Inter', wt: 500, c: '#2A3560', lh: 1.35 }),
        RR('stat-bg', 64, 880, 300, 170, 28, '#FFFFFF', { name: 'Stat card', shadow: SH('rgba(10,22,64,0.16)', 36, 10) }),
        T('stat', '58 s', 96, 900, 240, { s: 72, f: 'Space Grotesk', wt: 700, c: '#3D5BFF' }),
        T('stat-l', 'average first reply', 96, 990, 250, { s: 24, f: 'Inter', wt: 500, c: '#4A5378' }),
        RR('cta-bg', 64, H - 140, 340, 76, 38, '#0A1640', { name: 'Button' }),
        T('cta', 'Try it free for 14 days', 64, H - 140 + 22, 340, { s: 25, f: 'Inter', wt: 700, c: '#FFFFFF', al: 'center' })] };
    } }, 'App promo', ['interference', 'metaballs']);

  /* ================= 8. Sale poster: arches tile set, flower shapes, a shopper ================= */
  add({ id: 'shp-arches-sale', name: 'Arches spring sale poster', size: 'ig-portrait', style: 'retro', cats: ['sale', 'fashion'], brand: 'Maison Ardo',
    tags: ['sale', 'fashion', 'spring', 'shopping', 'discount', 'arches', 'mid century', 'flowers', 'terracotta', 'retro', 'poster'],
    build: (W, H) => {
      const arches = draw('tiles', { cols: 5, rows: 3, set: 'arches', density: 1, big: 0.2, backs: 0.3, gap: 0 }, 23, { palette: 'clay', bgOn: true, bg: '#F4EADB', colors: ['#C8553D', '#2D3047', '#F2A65A', '#5A8F8B'] });
      const daisy = draw('flower', { petals: 8, depth: 0.7, soft: 1.3, layers: 1, centre: 0.2 }, 3, { palette: 'clay', fill: 'palette', colors: ['#FFFFFF', '#F2A65A', '#F2A65A', '#F2A65A'] });
      const bloom = draw('flower', { petals: 6, depth: 0.5, soft: 0.9, layers: 2, centre: 0.14 }, 3, { palette: 'clay', fill: 'palette', colors: ['#C8553D', '#F2A65A', '#2D3047', '#2D3047'] });
      const big = draw('squircle', { n: 2, aspect: 1, rotate: 0 }, 1, { palette: 'clay', fill: 'solid', colors: ['#F2A65A', '#2D3047', '#C8553D', '#5A8F8B'] });
      const ay = H - W / arches.aspect;
      return { bg: '#F4EADB', layers: [
        SHP('arches', 'Arches tiles', arches, { x: 0, y: ay, w: W }, { lock: true }),
        SHP('arch-sun', 'Sun', big, { cx: 740, cy: ay + 10, w: 420 }),
        CUT('photo', P(72), 0, 0, 1000, { cx: 730, bottom: H, shadow: SH('rgba(60,30,20,0.3)', 40, 10) }),
        T('kicker', 'MAISON ARDO  ·  SPRING EDIT', 64, 60, 600, { s: 24, f: 'Inter Tight', wt: 800, c: '#C8553D', ls: 0.2 }),
        T('h1', 'The\nspring\nsale', 58, 128, 520, { s: 128, f: 'Bodoni Moda', wt: 900, c: '#2D3047', lh: 0.92 }),
        T('off', 'up to 40% off', 64, 500, 440, { s: 44, f: 'Bodoni Moda', wt: 900, it: true, c: '#C8553D' }),
        SHP('daisy', 'Daisy', daisy, { cx: 100, cy: 640, w: 120 }, { rot: 14 }),
        SHP('bloom', 'Flower', bloom, { cx: 1000, cy: 120, w: 110 }, { rot: -8 }),
        R('info-bg', 64, H - 210, 400, 150, '#2D3047', { name: 'Info panel' }),
        T('when', '20—23 MARCH', 92, H - 188, 360, { s: 40, f: 'Archivo Black', c: '#F4EADB' }),
        T('where', 'In store and at maisonardo.shop', 92, H - 128, 360, { s: 22, f: 'Inter', wt: 600, c: '#F2A65A' })] };
    } }, 'Sale poster', ['tiles', 'flower', 'squircle']);
}

const IDS = ['shp-bauhaus-talks', 'shp-paint-unwind', 'shp-squircle-launch', 'shp-contour-travel', 'shp-pendulum-night', 'shp-pebble-supper', 'shp-wave-app', 'shp-arches-sale'];
module.exports = { register, DESIGNS, IDS, draw, shapes };

/* ---------- Command line: build, render, write posters.json ---------- */
if (require.main === module) {
  const { execFileSync } = require('child_process');
  const arg = (k, d) => { const a = process.argv.find((x) => x.indexOf('--' + k + '=') === 0); return a ? a.slice(k.length + 3) : d; };
  const ONLY = (arg('only', '') || '').split(',').filter(Boolean);
  const OUT = path.join(ROOT, 'assets/photos/shapes/posters');
  const DATA = path.join(ROOT, 'assets/data/shapes/posters.json');
  (async () => {
    if (process.argv.indexOf('--no-build') < 0) {
      execFileSync(process.execPath, [path.join(ROOT, 'scripts/build-design-templates.js')], { stdio: 'inherit', cwd: ROOT });
      execFileSync(process.execPath, [path.join(ROOT, 'scripts/render-template-previews.js'), '--only=' + IDS.join(',')], { stdio: 'inherit', cwd: ROOT });
    }
    /* What the gallery index says about each (size, rev), and the families from the designs themselves. */
    if (!DESIGNS.length) register(Object.assign({}, require('../design-templates/lib'), { add: (t) => t }));
    const index = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/templates/gallery/index.json'), 'utf8'));
    const sizes = {};
    index.sizes.forEach((s) => { sizes[s.id] = s; });
    const h = require('../../tests/lib/harness');
    fs.mkdirSync(OUT, { recursive: true });
    const { server, base } = await h.serve();
    const browser = await h.chromium.launch();
    try {
      const page = await h.open(browser, base, '/studio/', 'desktop');
      await page.waitForFunction(() => window.LEStudio && window.LE && window.LE.modules);
      await page.evaluate(() => window.LE.modules.needAll(['templates', 'design']));
      for (const d of DESIGNS) {
        if (ONLY.length && ONLY.indexOf(d.id) < 0) continue;
        if (!index.templates.some((t) => t.id === d.id)) throw new Error(d.id + ' is not in the gallery index (run without --no-build)');
        const s = sizes[d.size];
        for (const width of [1080, 540]) {
          const edge = Math.round(Math.max(s.w, s.h) * width / s.w);
          const b64 = await page.evaluate(async ([id, e]) => {
            /* fonts first, so the first draw already has them */
            const res = await window.LE.templates.parse(id);
            const texts = res.project.pages[0].layers.filter((l) => l.type === 'text' && l.font);
            if (window.LE.fonts && window.LE.fonts.load) await Promise.all(texts.map((l) => Promise.resolve(window.LE.fonts.load(l.font, l.weight, !!l.italic)).catch(() => null)));
            await document.fonts.ready;
            const blob = await window.LE.templates.render(id, e, 'image/webp', 0.82);
            const buf = new Uint8Array(await blob.arrayBuffer());
            let str = '';
            for (let i = 0; i < buf.length; i += 8192) str += String.fromCharCode.apply(null, buf.subarray(i, i + 8192));
            return btoa(str);
          }, [d.id, edge]);
          const file = path.join(OUT, d.id + (width === 540 ? '-540' : '') + '.webp');
          fs.writeFileSync(file, Buffer.from(b64, 'base64'));
          const info = h.imageInfo(Buffer.from(b64, 'base64'));
          console.log('  ' + path.relative(ROOT, file) + '  ' + info.w + ' × ' + info.h + '  ' + Math.round(fs.statSync(file).size / 1024) + ' KB');
        }
      }
      const errs = page.errors.filter((e) => !/favicon/.test(e));
      if (errs.length) console.warn('Console: ' + errs.slice(0, 5).join(' | '));
    } finally {
      await browser.close();
      server.close();
    }
    const list = DESIGNS.map((d) => {
      const s = sizes[d.size];
      return { id: d.id, title: d.title, kind: d.kind, w: s.w, h: s.h, img: 'assets/photos/shapes/posters/' + d.id + '.webp',
        img540: 'assets/photos/shapes/posters/' + d.id + '-540.webp', families: d.families, template: d.id };
    });
    fs.mkdirSync(path.dirname(DATA), { recursive: true });
    fs.writeFileSync(DATA, JSON.stringify(list, null, 2) + '\n');
    console.log('Wrote ' + path.relative(ROOT, DATA) + ' (' + list.length + ' designs)');
  })().catch((e) => { console.error(e); process.exit(1); });
}
